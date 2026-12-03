import { PDFDocument } from 'pdf-lib';

export async function inspectFilePageCount(file: File): Promise<number> {
  if (file.type === 'application/pdf') {
    try {
      const buf = await file.arrayBuffer();
      const pdf = await PDFDocument.load(buf, { ignoreEncryption: true });
      return pdf.getPageCount();
    } catch {
      return 1;
    }
  }
  return 1;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
