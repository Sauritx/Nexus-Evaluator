import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'path';
import { USAGE_LIMITS } from './server/config.ts';
import { requireAuth, type AuthenticatedRequest } from './server/auth.ts';
import {
  assertWithinQuota,
  checkRateLimit,
  getUserUsage,
  syncFloorUsage,
} from './server/usageStore.ts';
import type { UploadedDoc } from './server/services/documentValidator.ts';
import {
  cleanupStagedSession,
  loadStagedSession,
  saveStagedBatch,
  saveStagedChunk,
  SESSION_ID_REGEX,
  VALID_UPLOAD_FIELDS,
} from './server/services/stagingStore.ts';
import {
  runOmrEvaluationCore,
  runSubjectiveEvaluationCore,
} from './server/services/evaluationRunner.ts';
import type { ClassLevel, EducationBoard } from './src/shared/types.ts';

const app = express();
const PORT = Number.parseInt(process.env.PORT || '3000', 10) || 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: USAGE_LIMITS.maxFileSizeBytes,
    files: 250,
  },
});

function runMulter(middleware: express.RequestHandler): express.RequestHandler {
  return (req, res, next) => {
    middleware(req, res, (err: any) => {
      if (err) {
        const msg =
          err instanceof multer.MulterError
            ? `Upload error (${err.code}): ${err.message}`
            : `Upload error: ${err instanceof Error ? err.message : 'Invalid multipart upload payload.'}`;
        res.status(400).json({ error: msg });
        return;
      }
      next();
    });
  };
}

function toUploadedDocs(files: Express.Multer.File[] | undefined): UploadedDoc[] {
  if (!files) return [];
  return files.map((f) => ({
    buffer: f.buffer,
    originalName: f.originalname,
    mimeType: f.mimetype,
    size: f.size,
  }));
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
  const { req, res, onAfter, ...evalParams } = params;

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
  }, 5_000);

  try {
    await runSubjectiveEvaluationCore(evalParams, emit);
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
  runMulter(upload.array('files', 50)),
  async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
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
      const count = await saveStagedBatch({
        uid,
        sessionId,
        field,
        startIndex,
        docs: uploaded,
      });
      res.json({ ok: true, count });
    } catch (err: any) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Batch upload failed.' });
    }
  }
);

app.post(
  '/api/evaluations/subjective/upload-chunk',
  requireAuth,
  runMulter(upload.single('chunk')),
  async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const sessionId = String(req.body?.sessionId || '').trim();
    const field = String(req.body?.field || '').trim();
    const fileIndex = Number.parseInt(String(req.body?.fileIndex ?? '-1'), 10);
    const chunkIndex = Number.parseInt(String(req.body?.chunkIndex ?? '-1'), 10);
    const totalChunks = Number.parseInt(String(req.body?.totalChunks ?? '0'), 10);
    const originalName = String(req.body?.originalName || 'document').slice(0, 200);
    const mimeType = String(req.body?.mimeType || 'application/octet-stream').trim();

    if (!SESSION_ID_REGEX.test(sessionId)) {
      res.status(400).json({ error: 'Invalid upload session identifier.' });
      return;
    }
    if (!VALID_UPLOAD_FIELDS.has(field)) {
      res.status(400).json({ error: 'Invalid document field specified.' });
      return;
    }
    if (
      !Number.isInteger(fileIndex) ||
      fileIndex < 0 ||
      fileIndex >= 200 ||
      !Number.isInteger(totalChunks) ||
      totalChunks < 1 ||
      totalChunks > 100 ||
      !Number.isInteger(chunkIndex) ||
      chunkIndex < 0 ||
      chunkIndex >= totalChunks
    ) {
      res.status(400).json({ error: 'Invalid chunk metadata.' });
      return;
    }
    if (!req.file || !req.file.buffer || req.file.buffer.length === 0) {
      res.status(400).json({ error: 'Missing chunk payload.' });
      return;
    }

    try {
      const result = await saveStagedChunk({
        uid,
        sessionId,
        field,
        fileIndex,
        chunkIndex,
        totalChunks,
        originalName,
        mimeType,
        chunkBuffer: req.file.buffer,
      });
      res.json({ ok: true, completed: result.completed });
    } catch (err: any) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Chunk upload failed.' });
    }
  }
);

app.post('/api/evaluations/subjective/from-session', requireAuth, async (req: AuthenticatedRequest, res) => {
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
  const rawDuration =
    req.body?.durationMinutes !== undefined && req.body?.durationMinutes !== ''
      ? Number(req.body.durationMinutes)
      : undefined;
  const durationMinutes =
    rawDuration !== undefined && Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : undefined;
  const referenceNotes = req.body?.referenceNotes ? String(req.body.referenceNotes).slice(0, 4000) : undefined;

  if (!examName || !subject || !Number.isFinite(maxMarks) || maxMarks <= 0 || maxMarks > 1000) {
    res.status(400).json({ error: 'Please provide valid Examination Name, Subject, and Maximum Marks (1–1000).' });
    return;
  }

  const { qpFiles, asFiles, msFiles, refFiles } = await loadStagedSession(uid, sessionId);

  if (qpFiles.length === 0 || asFiles.length === 0) {
    await cleanupStagedSession(uid, sessionId);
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
      await cleanupStagedSession(uid, sessionId);
    },
  });
});

app.post(
  '/api/evaluations/subjective',
  requireAuth,
  runMulter(
    upload.fields([
      { name: 'questionPaper', maxCount: 50 },
      { name: 'answerSheet', maxCount: 50 },
      { name: 'markingScheme', maxCount: 50 },
      { name: 'referenceMaterial', maxCount: 50 },
    ])
  ),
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
    const rawDuration =
      req.body?.durationMinutes !== undefined && req.body?.durationMinutes !== ''
        ? Number(req.body.durationMinutes)
        : undefined;
    const durationMinutes =
      rawDuration !== undefined && Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : undefined;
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
  runMulter(upload.single('omrSheet')),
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

      const examName = String(req.body?.examName || 'OMR Assessment').trim().slice(0, 160);
      const board = String(req.body?.board || 'CBSE') as EducationBoard;
      const className = String(req.body?.className || 'Class 12') as ClassLevel;
      const subject = String(req.body?.subject || 'General').trim().slice(0, 80);
      const mode = String(req.body?.mode || 'custom');
      const omrTemplateId = req.body?.omrTemplateId ? String(req.body.omrTemplateId).slice(0, 128) : undefined;
      const marksPerCorrect = Math.max(0.25, Math.min(10, Number(req.body?.marksPerCorrect) || 1));
      const negativeMarking = Math.max(0, Math.min(5, Number(req.body?.negativeMarking) || 0));
      const optionsPerQuestion: 4 | 5 = Number(req.body?.optionsPerQuestion) === 5 ? 5 : 4;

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

      const result = await runOmrEvaluationCore({
        uid,
        file: {
          buffer: file.buffer,
          originalName: file.originalname,
          mimeType: file.mimetype,
          size: file.size,
        },
        examName,
        board,
        className,
        subject,
        mode,
        omrTemplateId,
        marksPerCorrect,
        negativeMarking,
        optionsPerQuestion,
        answerKey,
        rawDetectionsJson: req.body?.detections ? String(req.body.detections) : undefined,
      });

      res.json(result);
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
    res.status(400).json({ error: `Upload error (${err.code}): ${err.message}` });
    return;
  }
  if (err?.type === 'entity.parse.failed' || err?.status === 400) {
    res.status(400).json({ error: 'Invalid request payload format.' });
    return;
  }
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    res.status(413).json({ error: 'Request payload too large.' });
    return;
  }
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

export { app };

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    // Loaded lazily so production/Netlify Server bundles never pull in Vite's native bindings.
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

// netlify/server/index.ts sets this and calls app.listen() itself.
if (!process.env.NEXUS_EMBEDDED_SERVER) {
  startServer();
}
