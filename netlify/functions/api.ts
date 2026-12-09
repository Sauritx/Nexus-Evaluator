import type { Config, Context } from '@netlify/functions';
import { USAGE_LIMITS } from '../../server/config.ts';
import { AuthVerificationError, verifyBearerToken } from '../../server/auth.ts';
import {
  assertWithinQuota,
  checkRateLimit,
  getUserUsage,
  syncFloorUsage,
} from '../../server/usageStore.ts';
import type { UploadedDoc } from '../../server/services/documentValidator.ts';
import {
  cleanupStagedSession,
  loadStagedSession,
  saveStagedBatch,
  saveStagedChunk,
  SESSION_ID_REGEX,
  VALID_UPLOAD_FIELDS,
} from '../../server/services/stagingStore.ts';
import {
  runOmrEvaluationCore,
  runSubjectiveEvaluationCore,
} from '../../server/services/evaluationRunner.ts';
import type { ClassLevel, EducationBoard } from '../../src/shared/types.ts';

export const config: Config = {
  path: '/api/*',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function isFileLike(value: unknown): value is File {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Blob).arrayBuffer === 'function'
  );
}

async function formEntriesToUploadedDocs(formData: FormData, fieldName: string): Promise<UploadedDoc[]> {
  const entries = formData.getAll(fieldName);
  const docs: UploadedDoc[] = [];

  for (const entry of entries) {
    if (!isFileLike(entry)) continue;
    const arrayBuf = await entry.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    if (buffer.length > USAGE_LIMITS.maxFileSizeBytes) {
      const maxMb = Math.round(USAGE_LIMITS.maxFileSizeBytes / (1024 * 1024));
      throw new Error(`${entry.name || 'File'}: Exceeds ${maxMb} MB per-file size limit.`);
    }
    docs.push({
      buffer,
      originalName: entry.name || 'document',
      mimeType: entry.type || 'application/octet-stream',
      size: buffer.length,
    });
  }

  return docs;
}

function getFormString(formData: FormData, key: string, fallback = ''): string {
  const val = formData.get(key);
  return typeof val === 'string' ? val : fallback;
}

function createNdjsonEvaluationStream(
  work: (emit: (payload: Record<string, unknown>) => void) => Promise<void>,
  onAfter?: () => Promise<void>
): Response {
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const emit = (payload: Record<string, unknown>) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(payload) + '\n'));
        } catch {
          closed = true;
        }
      };

      const heartbeatTimer = setInterval(() => {
        emit({ stage: 'heartbeat' });
      }, 5_000);

      // Flush initial event immediately so Netlify Functions v2 starts streaming right away
      emit({ stage: 'validating', message: 'Preparing evaluation workspace' });

      try {
        await work(emit);
      } catch (err: any) {
        console.error('Netlify subjective evaluation error:', err);
        const msg = err instanceof Error ? err.message : 'Evaluation failed unexpectedly.';
        emit({ stage: 'error', error: msg });
      } finally {
        clearInterval(heartbeatTimer);
        if (onAfter) {
          await onAfter().catch(() => {});
        }
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            // Stream already closed
          }
        }
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}

async function authenticateRequest(req: Request) {
  try {
    return {
      user: await verifyBearerToken(req.headers.get('authorization')),
      errorResponse: null,
    };
  } catch (err) {
    if (err instanceof AuthVerificationError) {
      return {
        user: null,
        errorResponse: jsonResponse(
          {
            error: err.message,
            ...(err.code ? { code: err.code } : {}),
          },
          err.status
        ),
      };
    }
    return {
      user: null,
      errorResponse: jsonResponse(
        { error: 'Authentication required. Please sign in to continue.' },
        401
      ),
    };
  }
}

export default async function handler(req: Request, _context: Context): Promise<Response> {
  const url = new URL(req.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  if (method === 'GET' && pathname === '/api/health') {
    return jsonResponse({ status: 'ok', service: 'nexus-evaluator', runtime: 'netlify-functions' });
  }

  if (method === 'GET' && pathname === '/api/config/limits') {
    return jsonResponse(USAGE_LIMITS);
  }

  const auth = await authenticateRequest(req);
  if (auth.errorResponse || !auth.user) {
    return auth.errorResponse!;
  }
  const uid = auth.user.uid;

  if (method === 'GET' && pathname === '/api/usage') {
    return jsonResponse(getUserUsage(uid));
  }

  if (method === 'POST' && pathname === '/api/usage/sync') {
    let body: any;
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    const subjectiveUsed = Number(body?.subjectiveUsed ?? 0);
    const omrUsed = Number(body?.omrUsed ?? 0);
    const usage = syncFloorUsage(
      uid,
      Number.isFinite(subjectiveUsed) ? subjectiveUsed : 0,
      Number.isFinite(omrUsed) ? omrUsed : 0
    );
    return jsonResponse(usage);
  }

  if (method === 'POST' && pathname === '/api/evaluations/subjective/upload-batch') {
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return jsonResponse({ error: 'Invalid multipart batch upload payload.' }, 400);
    }

    const sessionId = getFormString(formData, 'sessionId').trim();
    const field = getFormString(formData, 'field').trim();
    const startIndex = Math.max(0, Number(getFormString(formData, 'startIndex', '0')) || 0);

    if (!SESSION_ID_REGEX.test(sessionId)) {
      return jsonResponse({ error: 'Invalid upload session identifier.' }, 400);
    }
    if (!VALID_UPLOAD_FIELDS.has(field)) {
      return jsonResponse({ error: 'Invalid document field specified.' }, 400);
    }

    try {
      const uploaded = await formEntriesToUploadedDocs(formData, 'files');
      if (uploaded.length === 0) {
        return jsonResponse({ error: 'No files were included in upload batch.' }, 400);
      }
      if (uploaded.length > 50) {
        return jsonResponse({ error: 'Too many files in a single upload batch.' }, 400);
      }

      const count = await saveStagedBatch({
        uid,
        sessionId,
        field,
        startIndex,
        docs: uploaded,
      });
      return jsonResponse({ ok: true, count });
    } catch (err: any) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Batch upload failed.' },
        400
      );
    }
  }

  if (method === 'POST' && pathname === '/api/evaluations/subjective/upload-chunk') {
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return jsonResponse({ error: 'Invalid multipart chunk upload payload.' }, 400);
    }

    const sessionId = getFormString(formData, 'sessionId').trim();
    const field = getFormString(formData, 'field').trim();
    const fileIndex = Number.parseInt(getFormString(formData, 'fileIndex', '-1'), 10);
    const chunkIndex = Number.parseInt(getFormString(formData, 'chunkIndex', '-1'), 10);
    const totalChunks = Number.parseInt(getFormString(formData, 'totalChunks', '0'), 10);
    const originalName = getFormString(formData, 'originalName', 'document').slice(0, 200);
    const mimeType = getFormString(formData, 'mimeType', 'application/octet-stream').trim();

    if (!SESSION_ID_REGEX.test(sessionId)) {
      return jsonResponse({ error: 'Invalid upload session identifier.' }, 400);
    }
    if (!VALID_UPLOAD_FIELDS.has(field)) {
      return jsonResponse({ error: 'Invalid document field specified.' }, 400);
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
      return jsonResponse({ error: 'Invalid chunk metadata.' }, 400);
    }

    const chunkEntry = formData.get('chunk');
    if (!isFileLike(chunkEntry)) {
      return jsonResponse({ error: 'Missing chunk payload.' }, 400);
    }

    const chunkBuffer = Buffer.from(await chunkEntry.arrayBuffer());
    if (chunkBuffer.length === 0) {
      return jsonResponse({ error: 'Missing chunk payload.' }, 400);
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
        chunkBuffer,
      });
      return jsonResponse({ ok: true, completed: result.completed });
    } catch (err: any) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Chunk upload failed.' },
        400
      );
    }
  }

  if (method === 'POST' && pathname === '/api/evaluations/subjective/from-session') {
    if (!checkRateLimit(uid)) {
      return jsonResponse(
        { error: 'Too many requests. Please wait a minute before starting another evaluation.' },
        429
      );
    }

    const quota = assertWithinQuota(uid, 'subjective');
    if (!quota.allowed) {
      return jsonResponse({ error: quota.message, usage: quota.usage }, 429);
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }

    const sessionId = String(body?.sessionId || '').trim();
    if (!SESSION_ID_REGEX.test(sessionId)) {
      return jsonResponse({ error: 'Invalid upload session identifier.' }, 400);
    }

    const examName = String(body?.examName || '').trim();
    const board = String(body?.board || 'CBSE') as EducationBoard;
    const className = String(body?.className || 'Class 10') as ClassLevel;
    const subject = String(body?.subject || '').trim();
    const maxMarks = Number(body?.maxMarks);
    const rawDuration =
      body?.durationMinutes !== undefined && body?.durationMinutes !== ''
        ? Number(body.durationMinutes)
        : undefined;
    const durationMinutes =
      rawDuration !== undefined && Number.isFinite(rawDuration) && rawDuration > 0
        ? rawDuration
        : undefined;
    const referenceNotes = body?.referenceNotes ? String(body.referenceNotes).slice(0, 4000) : undefined;

    if (!examName || !subject || !Number.isFinite(maxMarks) || maxMarks <= 0 || maxMarks > 1000) {
      return jsonResponse(
        { error: 'Please provide valid Examination Name, Subject, and Maximum Marks (1–1000).' },
        400
      );
    }

    const { qpFiles, asFiles, msFiles, refFiles } = await loadStagedSession(uid, sessionId);
    if (qpFiles.length === 0 || asFiles.length === 0) {
      await cleanupStagedSession(uid, sessionId);
      return jsonResponse(
        { error: 'Uploaded session files expired or are incomplete. Please re-submit.' },
        400
      );
    }

    return createNdjsonEvaluationStream(
      (emit) =>
        runSubjectiveEvaluationCore(
          {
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
          },
          emit
        ),
      async () => {
        await cleanupStagedSession(uid, sessionId);
      }
    );
  }

  if (method === 'POST' && pathname === '/api/evaluations/subjective') {
    if (!checkRateLimit(uid)) {
      return jsonResponse(
        { error: 'Too many requests. Please wait a minute before starting another evaluation.' },
        429
      );
    }

    const quota = assertWithinQuota(uid, 'subjective');
    if (!quota.allowed) {
      return jsonResponse({ error: quota.message, usage: quota.usage }, 429);
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return jsonResponse({ error: 'Invalid multipart subjective evaluation payload.' }, 400);
    }

    let qpFiles: UploadedDoc[];
    let asFiles: UploadedDoc[];
    let msFiles: UploadedDoc[];
    let refFiles: UploadedDoc[];
    try {
      [qpFiles, asFiles, msFiles, refFiles] = await Promise.all([
        formEntriesToUploadedDocs(formData, 'questionPaper'),
        formEntriesToUploadedDocs(formData, 'answerSheet'),
        formEntriesToUploadedDocs(formData, 'markingScheme'),
        formEntriesToUploadedDocs(formData, 'referenceMaterial'),
      ]);
    } catch (err: any) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Invalid document payload.' },
        400
      );
    }

    if (qpFiles.length === 0 || asFiles.length === 0) {
      return jsonResponse(
        { error: 'Both Question Paper and Attempted Answer Sheet are required.' },
        400
      );
    }

    const examName = getFormString(formData, 'examName').trim();
    const board = getFormString(formData, 'board', 'CBSE') as EducationBoard;
    const className = getFormString(formData, 'className', 'Class 10') as ClassLevel;
    const subject = getFormString(formData, 'subject').trim();
    const maxMarks = Number(getFormString(formData, 'maxMarks'));
    const rawDurationStr = getFormString(formData, 'durationMinutes').trim();
    const rawDuration = rawDurationStr ? Number(rawDurationStr) : undefined;
    const durationMinutes =
      rawDuration !== undefined && Number.isFinite(rawDuration) && rawDuration > 0
        ? rawDuration
        : undefined;
    const notesStr = getFormString(formData, 'referenceNotes');
    const referenceNotes = notesStr ? notesStr.slice(0, 4000) : undefined;

    if (!examName || !subject || !Number.isFinite(maxMarks) || maxMarks <= 0 || maxMarks > 1000) {
      return jsonResponse(
        { error: 'Please provide valid Examination Name, Subject, and Maximum Marks (1–1000).' },
        400
      );
    }

    return createNdjsonEvaluationStream((emit) =>
      runSubjectiveEvaluationCore(
        {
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
        },
        emit
      )
    );
  }

  if (method === 'POST' && pathname === '/api/evaluations/omr') {
    if (!checkRateLimit(uid)) {
      return jsonResponse(
        { error: 'Too many requests. Please wait a minute before retrying.' },
        429
      );
    }

    const quota = assertWithinQuota(uid, 'omr');
    if (!quota.allowed) {
      return jsonResponse({ error: quota.message, usage: quota.usage }, 429);
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return jsonResponse({ error: 'Invalid multipart OMR upload payload.' }, 400);
    }

    try {
      const omrDocs = await formEntriesToUploadedDocs(formData, 'omrSheet');
      const file = omrDocs[0];
      if (!file) {
        return jsonResponse(
          { error: 'Please upload a scanned OMR sheet (JPG, PNG, or PDF).' },
          400
        );
      }

      const examName = getFormString(formData, 'examName', 'OMR Assessment').trim().slice(0, 160);
      const board = getFormString(formData, 'board', 'CBSE') as EducationBoard;
      const className = getFormString(formData, 'className', 'Class 12') as ClassLevel;
      const subject = getFormString(formData, 'subject', 'General').trim().slice(0, 80);
      const mode = getFormString(formData, 'mode', 'custom');
      const omrTemplateIdRaw = getFormString(formData, 'omrTemplateId');
      const omrTemplateId = omrTemplateIdRaw ? omrTemplateIdRaw.slice(0, 128) : undefined;
      const marksPerCorrect = Math.max(
        0.25,
        Math.min(10, Number(getFormString(formData, 'marksPerCorrect', '1')) || 1)
      );
      const negativeMarking = Math.max(
        0,
        Math.min(5, Number(getFormString(formData, 'negativeMarking', '0')) || 0)
      );
      const optionsPerQuestion: 4 | 5 =
        Number(getFormString(formData, 'optionsPerQuestion', '4')) === 5 ? 5 : 4;

      let answerKey: string[] = [];
      try {
        answerKey = JSON.parse(getFormString(formData, 'answerKey', '[]'));
      } catch {
        return jsonResponse({ error: 'Invalid answer key format.' }, 400);
      }

      if (!Array.isArray(answerKey) || answerKey.length < 1 || answerKey.length > 100) {
        return jsonResponse({ error: 'Answer key must contain between 1 and 100 questions.' }, 400);
      }

      const rawDetectionsJson = getFormString(formData, 'detections') || undefined;

      const result = await runOmrEvaluationCore({
        uid,
        file,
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
        rawDetectionsJson,
      });

      return jsonResponse(result);
    } catch (err: any) {
      console.error('Netlify OMR evaluation error:', err);
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'OMR evaluation failed.' },
        400
      );
    }
  }

  return jsonResponse({ error: 'API endpoint not found.' }, 404);
}
