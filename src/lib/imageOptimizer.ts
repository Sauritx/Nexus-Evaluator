/**
 * Client-side image optimization & safe HTTP response parsing helpers.
 * Compresses large camera/gallery images so 50-page uploads stay sharp and compact,
 * and ensures HTML gateway error pages (e.g. HTTP 413 / 502 / 504) never crash JSON.parse.
 */

export interface OptimizeImageOptions {
  maxDimension?: number;
  quality?: number;
  skipIfUnderBytes?: number;
  targetMaxBytes?: number;
}

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = url;
  });
}

function replaceExtensionWithJpg(filename: string): string {
  const dotIdx = filename.lastIndexOf('.');
  const base = dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
  return `${base}.jpg`;
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

export async function optimizeImageForUpload(
  file: File,
  options: OptimizeImageOptions = {}
): Promise<File> {
  const maxDimension = options.maxDimension ?? 1280;
  const quality = options.quality ?? 0.74;
  const skipIfUnderBytes = options.skipIfUnderBytes ?? 150 * 1024;
  const targetMaxBytes = options.targetMaxBytes ?? 340 * 1024;

  const isStandardJpgOrPng = file.type === 'image/jpeg' || file.type === 'image/jpg' || file.type === 'image/png';

  let width = 0;
  let height = 0;
  let bitmap: ImageBitmap | null = null;
  let fallbackImg: HTMLImageElement | null = null;
  let objectUrl: string | null = null;

  try {
    if (typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(file);
        width = bitmap.width;
        height = bitmap.height;
      } catch {
        bitmap = null;
      }
    }

    if (!bitmap) {
      objectUrl = URL.createObjectURL(file);
      fallbackImg = await loadHtmlImage(objectUrl);
      width = fallbackImg.naturalWidth || fallbackImg.width;
      height = fallbackImg.naturalHeight || fallbackImg.height;
    }

    if (width <= 0 || height <= 0) {
      return file;
    }

    const longest = Math.max(width, height);

    // Only skip if both pixel dimensions AND byte size are already compact
    if (isStandardJpgOrPng && longest <= maxDimension && file.size <= skipIfUnderBytes) {
      return file;
    }

    const scale = longest > maxDimension ? maxDimension / longest : 1;
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return file;
    }

    // White background prevents transparent PNGs from turning black in JPEG encoding
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (bitmap) {
      ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    } else if (fallbackImg) {
      ctx.drawImage(fallbackImg, 0, 0, targetWidth, targetHeight);
    }

    let blob = await canvasToJpegBlob(canvas, quality);
    if (!blob) {
      return file;
    }

    // Second pass if dense photo is still above target byte ceiling
    if (blob.size > targetMaxBytes && quality > 0.58) {
      const tighterQuality = Math.max(0.56, quality - 0.14);
      const smallerBlob = await canvasToJpegBlob(canvas, tighterQuality);
      if (smallerBlob && smallerBlob.size < blob.size) {
        blob = smallerBlob;
      }
    }

    // Only keep compressed output if we resized, normalized format, or reduced byte size
    if (isStandardJpgOrPng && scale === 1 && blob.size >= file.size) {
      return file;
    }

    return new File([blob], replaceExtensionWithJpg(file.name), {
      type: 'image/jpeg',
      lastModified: file.lastModified || Date.now(),
    });
  } catch {
    return file;
  } finally {
    bitmap?.close();
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

export async function parseErrorFromResponse(
  response: Response,
  fallbackMessage: string
): Promise<string> {
  if (response.status === 413) {
    return 'Selected files exceed the single-request transfer limit. Please remove a few files or split oversized PDFs and try again.';
  }

  let bodyText = '';
  try {
    bodyText = await response.text();
  } catch {
    return `${fallbackMessage} (HTTP ${response.status})`;
  }

  const trimmed = bodyText.trim();
  if (!trimmed) {
    if (response.status === 400) {
      return 'Server rejected the upload request (HTTP 400). Please check exam details and uploaded files, then retry.';
    }
    return `${fallbackMessage} (HTTP ${response.status})`;
  }

  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
      return parsed.error;
    }
    if (parsed && typeof parsed.message === 'string' && parsed.message.trim()) {
      return parsed.message;
    }
  } catch {
    // Non-JSON response (e.g., HTML error page from proxy/gateway)
  }

  if (trimmed.startsWith('<')) {
    const titleMatch = trimmed.match(/<title[^>]*>([^<]+)<\/title>/i);
    if (titleMatch && titleMatch[1]) {
      return `Server gateway error (${titleMatch[1].trim()}). Please retry or upload fewer large files at once.`;
    }
    return `Server returned an unexpected HTML error page (HTTP ${response.status}). Please retry.`;
  }

  return trimmed.slice(0, 240);
}
