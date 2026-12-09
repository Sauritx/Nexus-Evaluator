import fs from 'node:fs/promises';
import path from 'node:path';
import { getStore } from '@netlify/blobs';
import { USAGE_LIMITS } from '../config.ts';
import { validateUploadedDocument, type UploadedDoc } from './documentValidator.ts';

const STAGED_UPLOAD_ROOT = '/tmp/nexus-subjective-uploads';
const BLOB_STORE_NAME = 'nexus-subjective-staging';

export const VALID_UPLOAD_FIELDS = new Set([
  'questionPaper',
  'answerSheet',
  'markingScheme',
  'referenceMaterial',
]);

export const SESSION_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

interface StagedMeta {
  originalName: string;
  mimeType: string;
  size: number;
}

function sanitizeUid(uid: string): string {
  return uid.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function shouldUseNetlifyBlobs(): boolean {
  return Boolean(process.env.NETLIFY_BLOBS_CONTEXT || process.env.NETLIFY);
}

function resolveConfinedPath(baseDir: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, ...segments);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Invalid upload path.');
  }
  return resolvedTarget;
}

async function cleanupExpiredLocalUploads(): Promise<void> {
  try {
    const entries = await fs.readdir(STAGED_UPLOAD_ROOT, { withFileTypes: true });
    const cutoff = Date.now() - 30 * 60 * 1000;
    for (const userEntry of entries) {
      if (!userEntry.isDirectory()) continue;
      const userDir = resolveConfinedPath(STAGED_UPLOAD_ROOT, userEntry.name);
      const sessions = await fs.readdir(userDir, { withFileTypes: true });
      for (const s of sessions) {
        if (!s.isDirectory()) continue;
        const sPath = resolveConfinedPath(userDir, s.name);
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

export function assertValidSessionAndField(sessionId: string, field?: string): void {
  if (!SESSION_ID_REGEX.test(sessionId)) {
    throw new Error('Invalid upload session identifier.');
  }
  if (field !== undefined && !VALID_UPLOAD_FIELDS.has(field)) {
    throw new Error('Invalid document field specified.');
  }
}

export async function saveStagedBatch(params: {
  uid: string;
  sessionId: string;
  field: string;
  startIndex: number;
  docs: UploadedDoc[];
}): Promise<number> {
  const { uid, sessionId, field, startIndex, docs } = params;
  assertValidSessionAndField(sessionId, field);

  const safeUid = sanitizeUid(uid);
  const useBlobs = shouldUseNetlifyBlobs();
  const blobStore = useBlobs ? getStore(BLOB_STORE_NAME) : null;

  if (!useBlobs) {
    await cleanupExpiredLocalUploads();
  }

  for (let i = 0; i < docs.length; i++) {
    const doc = docs[i];
    await validateUploadedDocument(doc, USAGE_LIMITS.maxSubjectivePages, doc.originalName);
    const idxPrefix = String(startIndex + i).padStart(6, '0');
    const safeName =
      (doc.originalName || 'document').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'document';
    const meta: StagedMeta = {
      originalName: doc.originalName,
      mimeType: doc.mimeType,
      size: doc.size,
    };

    if (blobStore) {
      const fileKey = `${safeUid}/${sessionId}/files/${field}/${idxPrefix}__${safeName}`;
      await blobStore.set(fileKey, new Uint8Array(doc.buffer).buffer);
      await blobStore.setJSON(`${fileKey}.meta.json`, meta);
    } else {
      const fieldDir = resolveConfinedPath(STAGED_UPLOAD_ROOT, safeUid, sessionId, field);
      await fs.mkdir(fieldDir, { recursive: true });
      const targetPath = resolveConfinedPath(fieldDir, `${idxPrefix}__${safeName}`);
      await fs.writeFile(targetPath, doc.buffer);
      await fs.writeFile(`${targetPath}.meta.json`, JSON.stringify(meta));
    }
  }

  return docs.length;
}

export async function saveStagedChunk(params: {
  uid: string;
  sessionId: string;
  field: string;
  fileIndex: number;
  chunkIndex: number;
  totalChunks: number;
  originalName: string;
  mimeType: string;
  chunkBuffer: Buffer;
}): Promise<{ completed: boolean }> {
  const {
    uid,
    sessionId,
    field,
    fileIndex,
    chunkIndex,
    totalChunks,
    originalName,
    mimeType,
    chunkBuffer,
  } = params;

  assertValidSessionAndField(sessionId, field);
  const safeUid = sanitizeUid(uid);
  const useBlobs = shouldUseNetlifyBlobs();
  const blobStore = useBlobs ? getStore(BLOB_STORE_NAME) : null;
  const idxPrefix = String(fileIndex).padStart(6, '0');
  const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'document';

  if (blobStore) {
    const chunkPrefix = `${safeUid}/${sessionId}/chunks/${field}/${idxPrefix}`;
    await blobStore.set(
      `${chunkPrefix}/part_${String(chunkIndex).padStart(4, '0')}`,
      new Uint8Array(chunkBuffer).buffer
    );

    if (chunkIndex < totalChunks - 1) {
      return { completed: false };
    }

    const partBuffers: Buffer[] = [];
    let assembledBytes = 0;
    const chunkKeysToDelete: string[] = [];

    for (let c = 0; c < totalChunks; c++) {
      const key = `${chunkPrefix}/part_${String(c).padStart(4, '0')}`;
      chunkKeysToDelete.push(key);
      const ab = await blobStore.get(key, { type: 'arrayBuffer' });
      if (!ab) {
        throw new Error(`Missing chunk ${c + 1} for ${originalName}. Please retry.`);
      }
      const buf = Buffer.from(ab);
      assembledBytes += buf.length;
      if (assembledBytes > USAGE_LIMITS.maxFileSizeBytes) {
        await Promise.allSettled(chunkKeysToDelete.map((k) => blobStore.delete(k)));
        const maxMb = Math.round(USAGE_LIMITS.maxFileSizeBytes / (1024 * 1024));
        throw new Error(`${originalName}: Exceeds ${maxMb} MB per-file size limit.`);
      }
      partBuffers.push(buf);
    }

    const assembledBuffer = Buffer.concat(partBuffers);
    const doc: UploadedDoc = {
      buffer: assembledBuffer,
      originalName,
      mimeType,
      size: assembledBuffer.length,
    };
    await validateUploadedDocument(doc, USAGE_LIMITS.maxSubjectivePages, originalName);

    const fileKey = `${safeUid}/${sessionId}/files/${field}/${idxPrefix}__${safeName}`;
    await blobStore.set(fileKey, new Uint8Array(assembledBuffer).buffer);
    await blobStore.setJSON(`${fileKey}.meta.json`, {
      originalName: doc.originalName,
      mimeType: doc.mimeType,
      size: doc.size,
    } satisfies StagedMeta);
    await Promise.allSettled(chunkKeysToDelete.map((k) => blobStore.delete(k)));
    return { completed: true };
  }

  await cleanupExpiredLocalUploads();
  const chunkDir = resolveConfinedPath(STAGED_UPLOAD_ROOT, safeUid, sessionId, '_chunks', field, idxPrefix);
  await fs.mkdir(chunkDir, { recursive: true });
  const chunkPath = resolveConfinedPath(chunkDir, `part_${String(chunkIndex).padStart(4, '0')}`);
  await fs.writeFile(chunkPath, chunkBuffer);

  if (chunkIndex < totalChunks - 1) {
    return { completed: false };
  }

  const partBuffers: Buffer[] = [];
  let assembledBytes = 0;
  for (let c = 0; c < totalChunks; c++) {
    const p = resolveConfinedPath(chunkDir, `part_${String(c).padStart(4, '0')}`);
    const buf = await fs.readFile(p);
    assembledBytes += buf.length;
    if (assembledBytes > USAGE_LIMITS.maxFileSizeBytes) {
      await fs.rm(chunkDir, { recursive: true, force: true }).catch(() => {});
      const maxMb = Math.round(USAGE_LIMITS.maxFileSizeBytes / (1024 * 1024));
      throw new Error(`${originalName}: Exceeds ${maxMb} MB per-file size limit.`);
    }
    partBuffers.push(buf);
  }

  const assembledBuffer = Buffer.concat(partBuffers);
  const doc: UploadedDoc = {
    buffer: assembledBuffer,
    originalName,
    mimeType,
    size: assembledBuffer.length,
  };
  await validateUploadedDocument(doc, USAGE_LIMITS.maxSubjectivePages, originalName);

  const fieldDir = resolveConfinedPath(STAGED_UPLOAD_ROOT, safeUid, sessionId, field);
  await fs.mkdir(fieldDir, { recursive: true });
  const targetPath = resolveConfinedPath(fieldDir, `${idxPrefix}__${safeName}`);
  await fs.writeFile(targetPath, assembledBuffer);
  await fs.writeFile(
    `${targetPath}.meta.json`,
    JSON.stringify({
      originalName: doc.originalName,
      mimeType: doc.mimeType,
      size: doc.size,
    } satisfies StagedMeta)
  );
  await fs.rm(chunkDir, { recursive: true, force: true }).catch(() => {});
  return { completed: true };
}

export async function loadStagedSession(
  uid: string,
  sessionId: string
): Promise<{
  qpFiles: UploadedDoc[];
  asFiles: UploadedDoc[];
  msFiles: UploadedDoc[];
  refFiles: UploadedDoc[];
}> {
  assertValidSessionAndField(sessionId);
  const safeUid = sanitizeUid(uid);
  const useBlobs = shouldUseNetlifyBlobs();
  const blobStore = useBlobs ? getStore(BLOB_STORE_NAME) : null;

  const loadField = async (field: string): Promise<UploadedDoc[]> => {
    if (blobStore) {
      const prefix = `${safeUid}/${sessionId}/files/${field}/`;
      const listed = await blobStore.list({ prefix });
      const dataKeys = listed.blobs
        .map((b) => b.key)
        .filter((k) => !k.endsWith('.meta.json'))
        .sort();

      const docs: UploadedDoc[] = [];
      for (const key of dataKeys) {
        const [ab, meta] = await Promise.all([
          blobStore.get(key, { type: 'arrayBuffer' }),
          blobStore.get(`${key}.meta.json`, { type: 'json' }) as Promise<StagedMeta | null>,
        ]);
        if (!ab || !meta) continue;
        const buffer = Buffer.from(ab);
        docs.push({
          buffer,
          originalName: meta.originalName,
          mimeType: meta.mimeType,
          size: buffer.length,
        });
      }
      return docs;
    }

    const dir = resolveConfinedPath(STAGED_UPLOAD_ROOT, safeUid, sessionId, field);
    let entries: string[] = [];
    try {
      entries = (await fs.readdir(dir)).filter((n) => !n.endsWith('.meta.json')).sort();
    } catch {
      return [];
    }
    const docs: UploadedDoc[] = [];
    for (const fileName of entries) {
      const filePath = resolveConfinedPath(dir, fileName);
      const metaRaw = await fs.readFile(`${filePath}.meta.json`, 'utf8');
      const meta = JSON.parse(metaRaw) as StagedMeta;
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

  const [qpFiles, asFiles, msFiles, refFiles] = await Promise.all([
    loadField('questionPaper'),
    loadField('answerSheet'),
    loadField('markingScheme'),
    loadField('referenceMaterial'),
  ]);

  return { qpFiles, asFiles, msFiles, refFiles };
}

export async function cleanupStagedSession(uid: string, sessionId: string): Promise<void> {
  if (!SESSION_ID_REGEX.test(sessionId)) return;
  const safeUid = sanitizeUid(uid);
  const useBlobs = shouldUseNetlifyBlobs();

  if (useBlobs) {
    try {
      const blobStore = getStore(BLOB_STORE_NAME);
      const listed = await blobStore.list({ prefix: `${safeUid}/${sessionId}/` });
      await Promise.allSettled(listed.blobs.map((b) => blobStore.delete(b.key)));
    } catch {
      // Ignore cleanup failures
    }
    return;
  }

  try {
    const sessionDir = resolveConfinedPath(STAGED_UPLOAD_ROOT, safeUid, sessionId);
    await fs.rm(sessionDir, { recursive: true, force: true });
  } catch {
    // Ignore cleanup failures
  }
}
