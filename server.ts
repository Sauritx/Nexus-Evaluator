import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { USAGE_LIMITS } from './server/config.ts';
import { requireAuth, type AuthenticatedRequest } from './server/auth.ts';
import {
  assertWithinQuota,
  checkRateLimit,
  getUserUsage,
  incrementUserUsage,
  syncFloorUsage,
} from './server/usageStore.ts';
import { validateUploadedDocument, validateUploadedDocumentGroup, type UploadedDoc } from './server/services/documentValidator.ts';
import { GeminiEvaluatorProvider, detectExistingOmrWithVision } from './server/ai/geminiEvaluator.ts';
import { scoreOmrDeterministically, type OmrBubbleDetectionInput } from './server/services/omrEngine.ts';
import type { ClassLevel, EducationBoard } from './src/shared/types.ts';

const app = express();
const PORT = 3000;
const STAGED_UPLOAD_ROOT = '/tmp/nexus-subjective-uploads';
const VALID_UPLOAD_FIELDS = new Set(['questionPaper', 'answerSheet', 'markingScheme', 'referenceMaterial']);
const SESSION_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: USAGE_LIMITS.maxFileSizeBytes,
    files: 160,
  },
});

const evaluatorProvider = new GeminiEvaluatorProvider();

function toUploadedDocs(files: Express.Multer.File[] | undefined): UploadedDoc[] {
  if (!files) return [];
  return files.map((f) => ({
    buffer: f.buffer,
    originalName: f.originalname,
    mimeType: f.mimetype,
    size: f.size,
  }));
}

async function cleanupExpiredStagedUploads(): Promise<void> {
  try {
    const entries = await fs.readdir(STAGED_UPLOAD_ROOT, { withFileTypes: true });
    const cutoff = Date.now() - 30 * 60 * 1000;
    for (const userEntry of entries) {
      if (!userEntry.isDirectory()) continue;
      const userDir = path.join(STAGED_UPLOAD_ROOT, userEntry.name);
      const sessions = await fs.readdir(userDir, { withFileTypes: true });
      for (const s of sessions) {
        if (!s.isDirectory()) continue;
        const sPath = path.join(userDir, s.name);
        const stat = await fs.stat(sPath);
        if (stat.mtimeMs < cutoff) {
          await fs.rm(sPath, { recursive: true, force: true });
        }
      }
    }
  } catch {
    // Ignore cleanup errors when root does not exist yet
  }
}

async function runSubjectiveEvaluationStream(params: {
  req: AuthenticatedRequest;
  res: express.Response;
  uid: string;
  examName: string;
  board: EducationBoard;
  className: ClassLevel;
  subject: string;
  maxMarks: number;
  durationMinutes?: number;
  referenceNotes?: string;
  qpFiles: UploadedDoc[];
  asFiles: UploadedDoc[];
  msFiles: UploadedDoc[];
  refFiles: UploadedDoc[];
  onAfter?: () => Promise<void>;
}) {
  const {
    req,
    res,
    uid,
    examName,
    board,
    className,
    subject,
    maxMarks,
    durationMinutes,
    referenceNotes,
    qpFiles,
    asFiles,
    msFiles,
    refFiles,
    onAfter,
  } = params;

  req.setTimeout(0);
  res.setTimeout(0);
  res.setHeader('Content-Type', 'application/x-ndjson');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const emit = (payload: Record<string, unknown>) => {
    if (!res.writableEnded) {
      res.write(JSON.stringify(payload) + '\n');
    }
  };

  const heartbeatTimer = setInterval(() => {
    emit({ stage: 'heartbeat' });
  }, 10_000);

  try {
    emit({ stage: 'validating', message: 'Validating document formats, file sizes, and page counts' });

    const questionPaperMeta = await validateUploadedDocumentGroup(
      qpFiles,
      USAGE_LIMITS.maxSubjectivePages,
      'Question Paper'
    );

    const answerSheetMeta = await validateUploadedDocumentGroup(
      asFiles,
      USAGE_LIMITS.maxSubjectivePages,
      'Answer Sheet'
    );

    let markingSchemeMeta;
    if (msFiles.length > 0) {
      markingSchemeMeta = await validateUploadedDocumentGroup(
        msFiles,
        USAGE_LIMITS.maxSubjectivePages,
        'Marking Scheme'
      );
    }

    if (refFiles.length > 0) {
      await validateUploadedDocumentGroup(
        refFiles,
        USAGE_LIMITS.maxSubjectivePages,
        'Reference Material'
      );
    }

    const aiResult = await evaluatorProvider.evaluateSubjectivePaper(
      {
        examName,
        board,
        className,
        subject,
        maxMarks,
        durationMinutes,
        questionPapers: qpFiles,
        answerSheets: asFiles,
        markingSchemes: msFiles.length > 0 ? msFiles : undefined,
        referenceMaterials: refFiles.length > 0 ? refFiles : undefined,
        referenceNotes,
      },
      (stage, message) => emit({ stage, message })
    );

    // Deterministic backend totals computation
    const sumExtractedMax = aiResult.questions.reduce((acc, q) => acc + q.maxMarks, 0);
    const effectiveMax = sumExtractedMax > 0 ? Math.round(sumExtractedMax * 100) / 100 : maxMarks;
    const rawObtained = aiResult.questions.reduce((acc, q) => acc + q.marksAwarded, 0);
    const obtainedMarks = Math.min(effectiveMax, Math.round(rawObtained * 100) / 100);
    const percentage = effectiveMax > 0 ? Math.round((obtainedMarks / effectiveMax) * 1000) / 10 : 0;

    const correctCount = aiResult.questions.filter((q) => q.status === 'correct').length;
    const partialCount = aiResult.questions.filter((q) => q.status === 'partial').length;
    const incorrectCount = aiResult.questions.filter((q) => q.status === 'incorrect').length;
    const skippedCount = aiResult.questions.filter((q) => q.status === 'skipped').length;
    const flaggedCount = aiResult.questions.filter((q) => q.needsReview).length;

    const updatedUsage = incrementUserUsage(uid, 'subjective');

    const evaluationPayload = {
      type: 'subjective' as const,
      examName: examName.slice(0, 160),
      board,
      className,
      subject: subject.slice(0, 80),
      ...(durationMinutes && Number.isFinite(durationMinutes) ? { durationMinutes: Math.round(durationMinutes) } : {}),
      maxMarks: effectiveMax,
      obtainedMarks,
      percentage,
      status: flaggedCount > 0 ? ('needs_review' as const) : ('completed' as const),
      sourcesUsed: aiResult.sourcesUsed,
      summaryFeedback: aiResult.summaryFeedback,
      areasForImprovement: aiResult.areasForImprovement,
      questionPaperMeta,
      answerSheetMeta,
      ...(markingSchemeMeta ? { markingSchemeMeta } : {}),
      questions: aiResult.questions,
      flaggedCount,
      correctCount,
      partialCount,
      incorrectCount,
      skippedCount,
    };

    emit({ stage: 'complete', message: 'Evaluation report ready', evaluation: evaluationPayload, usage: updatedUsage });
    if (!res.writableEnded) res.end();
  } catch (err: any) {
    console.error('Subjective evaluation error:', err);
    const msg = err instanceof Error ? err.message : 'Evaluation failed unexpectedly.';
    emit({ stage: 'error', error: msg });
    if (!res.writableEnded) res.end();
  } finally {
    clearInterval(heartbeatTimer);
    if (onAfter) {
      await onAfter().catch(() => {});
    }
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'nexus-evaluator' });
});

app.get('/api/config/limits', (_req, res) => {
  res.json(USAGE_LIMITS);
});

app.get('/api/usage', requireAuth, (req: AuthenticatedRequest, res) => {
  const uid = req.user!.uid;
  const usage = getUserUsage(uid);
  res.json(usage);
});

app.post('/api/usage/sync', requireAuth, (req: AuthenticatedRequest, res) => {
  const uid = req.user!.uid;
  const subjectiveUsed = Number(req.body?.subjectiveUsed ?? 0);
  const omrUsed = Number(req.body?.omrUsed ?? 0);
  const usage = syncFloorUsage(
    uid,
    Number.isFinite(subjectiveUsed) ? subjectiveUsed : 0,
    Number.isFinite(omrUsed) ? omrUsed : 0
  );
  res.json(usage);
});

app.post(
  '/api/evaluations/subjective/upload-batch',
  requireAuth,
  upload.array('files', 50),
  async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid.replace(/[^a-zA-Z0-9_-]/g, '_');
    const sessionId = String(req.body?.sessionId || '').trim();
    const field = String(req.body?.field || '').trim();
    const startIndex = Math.max(0, Number(req.body?.startIndex) || 0);

    if (!SESSION_ID_REGEX.test(sessionId)) {
      res.status(400).json({ error: 'Invalid upload session identifier.' });
      return;
    }
    if (!VALID_UPLOAD_FIELDS.has(field)) {
      res.status(400).json({ error: 'Invalid document field specified.' });
      return;
    }

    const uploaded = toUploadedDocs(req.files as Express.Multer.File[] | undefined);
    if (uploaded.length === 0) {
      res.status(400).json({ error: 'No files were included in upload batch.' });
      return;
    }

    try {
      await cleanupExpiredStagedUploads();
      const fieldDir = path.join(STAGED_UPLOAD_ROOT, uid, sessionId, field);
      await fs.mkdir(fieldDir, { recursive: true });

      for (let i = 0; i < uploaded.length; i++) {
        const doc = uploaded[i];
        await validateUploadedDocument(doc, USAGE_LIMITS.maxSubjectivePages, doc.originalName);
        const idxPrefix = String(startIndex + i).padStart(4, '0');
        const safeName = doc.originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
        const targetPath = path.join(fieldDir, `${idxPrefix}__${safeName}`);
        const metaPath = `${targetPath}.meta.json`;
        await fs.writeFile(targetPath, doc.buffer);
        await fs.writeFile(
          metaPath,
          JSON.stringify({
            originalName: doc.originalName,
            mimeType: doc.mimeType,
            size: doc.size,
          })
        );
      }

      res.json({ ok: true, count: uploaded.length });
    } catch (err: any) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Batch upload failed.' });
    }
  }
);

app.post('/api/evaluations/subjective/from-session', requireAuth, async (req: AuthenticatedRequest, res) => {
  const uid = req.user!.uid;
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '_');

  if (!checkRateLimit(uid)) {
    res.status(429).json({ error: 'Too many requests. Please wait a minute before starting another evaluation.' });
    return;
  }

  const quota = assertWithinQuota(uid, 'subjective');
  if (!quota.allowed) {
    res.status(429).json({ error: quota.message, usage: quota.usage });
    return;
  }

  const sessionId = String(req.body?.sessionId || '').trim();
  if (!SESSION_ID_REGEX.test(sessionId)) {
    res.status(400).json({ error: 'Invalid upload session identifier.' });
    return;
  }

  const examName = String(req.body?.examName || '').trim();
  const board = String(req.body?.board || 'CBSE') as EducationBoard;
  const className = String(req.body?.className || 'Class 10') as ClassLevel;
  const subject = String(req.body?.subject || '').trim();
  const maxMarks = Number(req.body?.maxMarks);
  const durationMinutes = req.body?.durationMinutes ? Number(req.body.durationMinutes) : undefined;
  const referenceNotes = req.body?.referenceNotes ? String(req.body.referenceNotes).slice(0, 4000) : undefined;

  if (!examName || !subject || !Number.isFinite(maxMarks) || maxMarks <= 0 || maxMarks > 1000) {
    res.status(400).json({ error: 'Please provide valid Examination Name, Subject, and Maximum Marks (1–1000).' });
    return;
  }

  const sessionDir = path.join(STAGED_UPLOAD_ROOT, safeUid, sessionId);

  const loadFieldDocs = async (field: string): Promise<UploadedDoc[]> => {
    const dir = path.join(sessionDir, field);
    let entries: string[] = [];
    try {
      entries = (await fs.readdir(dir)).filter((n) => !n.endsWith('.meta.json')).sort();
    } catch {
      return [];
    }
    const docs: UploadedDoc[] = [];
    for (const fileName of entries) {
      const filePath = path.join(dir, fileName);
      const metaRaw = await fs.readFile(`${filePath}.meta.json`, 'utf8');
      const meta = JSON.parse(metaRaw);
      const buffer = await fs.readFile(filePath);
      docs.push({
        buffer,
        originalName: meta.originalName,
        mimeType: meta.mimeType,
        size: buffer.length,
      });
    }
    return docs;
  };

  const qpFiles = await loadFieldDocs('questionPaper');
  const asFiles = await loadFieldDocs('answerSheet');
  const msFiles = await loadFieldDocs('markingScheme');
  const refFiles = await loadFieldDocs('referenceMaterial');

  if (qpFiles.length === 0 || asFiles.length === 0) {
    await fs.rm(sessionDir, { recursive: true, force: true }).catch(() => {});
    res.status(400).json({ error: 'Uploaded session files expired or are incomplete. Please re-submit.' });
    return;
  }

  await runSubjectiveEvaluationStream({
    req,
    res,
    uid,
    examName,
    board,
    className,
    subject,
    maxMarks,
    durationMinutes,
    referenceNotes,
    qpFiles,
    asFiles,
    msFiles,
    refFiles,
    onAfter: async () => {
      await fs.rm(sessionDir, { recursive: true, force: true });
    },
  });
});

app.post(
  '/api/evaluations/subjective',
  requireAuth,
  upload.fields([
    { name: 'questionPaper', maxCount: 50 },
    { name: 'answerSheet', maxCount: 50 },
    { name: 'markingScheme', maxCount: 50 },
    { name: 'referenceMaterial', maxCount: 50 },
  ]),
  async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;

    if (!checkRateLimit(uid)) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute before starting another evaluation.' });
      return;
    }

    const quota = assertWithinQuota(uid, 'subjective');
    if (!quota.allowed) {
      res.status(429).json({ error: quota.message, usage: quota.usage });
      return;
    }

    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const qpFiles = toUploadedDocs(files?.questionPaper);
    const asFiles = toUploadedDocs(files?.answerSheet);
    const msFiles = toUploadedDocs(files?.markingScheme);
    const refFiles = toUploadedDocs(files?.referenceMaterial);

    if (qpFiles.length === 0 || asFiles.length === 0) {
      res.status(400).json({ error: 'Both Question Paper and Attempted Answer Sheet are required.' });
      return;
    }

    const examName = String(req.body?.examName || '').trim();
    const board = String(req.body?.board || 'CBSE') as EducationBoard;
    const className = String(req.body?.className || 'Class 10') as ClassLevel;
    const subject = String(req.body?.subject || '').trim();
    const maxMarks = Number(req.body?.maxMarks);
    const durationMinutes = req.body?.durationMinutes ? Number(req.body.durationMinutes) : undefined;
    const referenceNotes = req.body?.referenceNotes ? String(req.body.referenceNotes).slice(0, 4000) : undefined;

    if (!examName || !subject || !Number.isFinite(maxMarks) || maxMarks <= 0 || maxMarks > 1000) {
      res.status(400).json({ error: 'Please provide valid Examination Name, Subject, and Maximum Marks (1–1000).' });
      return;
    }

    await runSubjectiveEvaluationStream({
      req,
      res,
      uid,
      examName,
      board,
      className,
      subject,
      maxMarks,
      durationMinutes,
      referenceNotes,
      qpFiles,
      asFiles,
      msFiles,
      refFiles,
    });
  }
);

app.post(
  '/api/evaluations/omr',
  requireAuth,
  upload.single('omrSheet'),
  async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;

    if (!checkRateLimit(uid)) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute before retrying.' });
      return;
    }

    const quota = assertWithinQuota(uid, 'omr');
    if (!quota.allowed) {
      res.status(429).json({ error: quota.message, usage: quota.usage });
      return;
    }

    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please upload a scanned OMR sheet (JPG, PNG, or PDF).' });
        return;
      }

      const sheetMeta = await validateUploadedDocument(
        {
          buffer: file.buffer,
          originalName: file.originalname,
          mimeType: file.mimetype,
          size: file.size,
        },
        USAGE_LIMITS.maxOmrPages,
        'OMR Sheet'
      );

      const examName = String(req.body?.examName || 'OMR Assessment').trim().slice(0, 160);
      const board = String(req.body?.board || 'CBSE') as EducationBoard;
      const className = String(req.body?.className || 'Class 12') as ClassLevel;
      const subject = String(req.body?.subject || 'General').trim().slice(0, 80);
      const mode = String(req.body?.mode || 'custom'); // 'custom' (pixel-detected) or 'existing' (vision + grid)
      const omrTemplateId = req.body?.omrTemplateId ? String(req.body.omrTemplateId).slice(0, 128) : undefined;
      const marksPerCorrect = Math.max(0.25, Math.min(10, Number(req.body?.marksPerCorrect) || 1));
      const negativeMarking = Math.max(0, Math.min(5, Number(req.body?.negativeMarking) || 0));
      const optionsPerQuestion = Number(req.body?.optionsPerQuestion) === 5 ? 5 : 4;

      let answerKey: string[] = [];
      try {
        answerKey = JSON.parse(String(req.body?.answerKey || '[]'));
      } catch {
        res.status(400).json({ error: 'Invalid answer key format.' });
        return;
      }

      if (!Array.isArray(answerKey) || answerKey.length < 1 || answerKey.length > 100) {
        res.status(400).json({ error: 'Answer key must contain between 1 and 100 questions.' });
        return;
      }

      let detections: OmrBubbleDetectionInput[] = [];
      let sourcesUsed: string[] = [];

      if (mode === 'custom' && req.body?.detections) {
        try {
          detections = JSON.parse(String(req.body.detections));
          sourcesUsed = ['Nexus OMR Fiducial Bubble Detection (Computer Vision)', 'Template Answer Key'];
        } catch {
          detections = [];
        }
      }

      // For existing OMR sheets (or PDF OMR sheets without client canvas detections), inspect with Gemini Vision + never guess ambiguous marks
      if (detections.length === 0) {
        detections = await detectExistingOmrWithVision(
          { buffer: file.buffer, mimeType: file.mimetype },
          answerKey.length,
          optionsPerQuestion
        );
        sourcesUsed = ['OMR Optical Bubble Vision Inspection', 'Configured Answer Key'];
      }

      const scored = scoreOmrDeterministically(detections, {
        answerKey,
        marksPerCorrect,
        negativeMarking,
      });

      const areasForImprovement: string[] = [];
      if (scored.flaggedCount > 0) {
        areasForImprovement.push(`${scored.flaggedCount} response(s) flagged as ambiguous or multi-marked—review scanned preview manually.`);
      }
      if (scored.incorrectCount > 0) {
        areasForImprovement.push(`${scored.incorrectCount} incorrect response(s) detected against the answer key.`);
      }
      if (scored.skippedCount > 0) {
        areasForImprovement.push(`${scored.skippedCount} question(s) left unmarked.`);
      }

      const updatedUsage = incrementUserUsage(uid, 'omr');

      const evaluationPayload = {
        type: 'omr' as const,
        examName,
        board,
        className,
        subject,
        maxMarks: scored.maxMarks,
        obtainedMarks: scored.obtainedMarks,
        percentage: scored.percentage,
        status: scored.status,
        sourcesUsed,
        summaryFeedback: `OMR scan evaluated ${answerKey.length} items: ${scored.correctCount} correct, ${scored.incorrectCount} incorrect, ${scored.skippedCount} unmarked, and ${scored.flaggedCount} flagged for manual review.`,
        areasForImprovement,
        answerSheetMeta: sheetMeta,
        ...(omrTemplateId ? { omrTemplateId } : {}),
        questions: scored.questions,
        flaggedCount: scored.flaggedCount,
        correctCount: scored.correctCount,
        partialCount: 0,
        incorrectCount: scored.incorrectCount,
        skippedCount: scored.skippedCount,
      };

      res.json({ evaluation: evaluationPayload, usage: updatedUsage });
    } catch (err: any) {
      console.error('OMR evaluation error:', err);
      res.status(400).json({ error: err instanceof Error ? err.message : 'OMR evaluation failed.' });
    }
  }
);

app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof multer.MulterError) {
    res.status(400).json({ error: `Upload error: ${err.message}` });
    return;
  }
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

export { app };

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nexus Evaluator server running on http://0.0.0.0:${PORT}`);
  });
  httpServer.requestTimeout = 0;
}

// On Netlify the API is started by netlify/server/index.ts (static assets are served by the CDN).
if (!process.env.NEXUS_EMBEDDED_SERVER) {
  startServer();
}
