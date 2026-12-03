import { PDFDocument } from 'pdf-lib';
import { ALLOWED_MIME_TYPES, USAGE_LIMITS } from '../config.ts';
import type { FileMeta } from '../../src/shared/types.ts';

export interface UploadedDoc {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  size: number;
}

function verifyMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return false;
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  return false;
}

export async function validateUploadedDocument(
  file: UploadedDoc,
  maxPages: number,
  label: string
): Promise<FileMeta> {
  const normalizedMime = file.mimeType === 'image/jpg' ? 'image/jpeg' : file.mimeType;

  if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
    throw new Error(`${label}: Unsupported file format (${file.mimeType}). Allowed: PDF, JPG, JPEG, PNG.`);
  }

  if (file.size <= 0 || file.size > USAGE_LIMITS.maxFileSizeBytes) {
    const maxMb = Math.round(USAGE_LIMITS.maxFileSizeBytes / (1024 * 1024));
    throw new Error(`${label}: File size must be between 1 byte and ${maxMb} MB per file.`);
  }

  if (!verifyMagicBytes(file.buffer, normalizedMime)) {
    throw new Error(`${label}: File header does not match declared ${normalizedMime} format.`);
  }

  let pageCount = 1;
  if (normalizedMime === 'application/pdf') {
    try {
      const pdfDoc = await PDFDocument.load(file.buffer, { ignoreEncryption: true });
      pageCount = pdfDoc.getPageCount();
    } catch {
      throw new Error(`${label}: Unable to parse PDF structure. Please upload an uncorrupted PDF.`);
    }
  }

  if (pageCount < 1 || pageCount > maxPages) {
    throw new Error(`${label}: Page count (${pageCount}) exceeds maximum allowed (${maxPages} pages).`);
  }

  return {
    name: file.originalName.slice(0, 200),
    type: normalizedMime,
    size: file.size,
    pageCount,
  };
}

export async function validateUploadedDocumentGroup(
  files: UploadedDoc[],
  maxPages: number,
  label: string
): Promise<FileMeta> {
  if (!files || files.length === 0) {
    throw new Error(`${label}: At least one file is required.`);
  }

  let totalSize = 0;
  let totalPages = 0;
  const metas: FileMeta[] = [];

  for (let i = 0; i < files.length; i++) {
    const meta = await validateUploadedDocument(files[i], maxPages, `${label} (${files[i].originalName})`);
    totalSize += meta.size;
    totalPages += meta.pageCount;
    metas.push(meta);
  }

  if (totalPages > maxPages) {
    throw new Error(`${label}: Total page count (${totalPages}) exceeds maximum allowed (${maxPages} pages/images).`);
  }

  const displayName =
    metas.length === 1
      ? metas[0].name
      : `${metas[0].name} (+${metas.length - 1} more files)`;

  return {
    name: displayName.slice(0, 200),
    type: metas.length === 1 ? metas[0].type : 'multipart/mixed-pages',
    size: totalSize,
    pageCount: totalPages,
  };
}
