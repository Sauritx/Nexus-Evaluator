/**
 * Client-side image optimization & safe HTTP response parsing helpers.
 * Compresses large camera/gallery images so 50-page uploads stay sharp and compact,
 * and ensures HTML gateway error pages (e.g. HTTP 413 / 502 / 504) never crash JSON.parse.
 */

export interface OptimizeImageOptions {
  maxDimension?: number;
  quality?: number;
  skipIfUnderBytes?: number;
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

export async function optimizeImageForUpload(
  file: File,
  options: OptimizeImageOptions = {}
): Promise<File> {
  const maxDimension = options.maxDimension ?? 1800;
  const quality = options.quality ?? 0.82;
  const skipIfUnderBytes = options.skipIfUnderBytes ?? 350 * 1024;

  const isStandardJpgOrPng = file.type === 'image/jpeg' || file.type === 'image/jpg' || file.type === 'image/png';
  if (isStandardJpgOrPng && file.size <= skipIfUnderBytes) {
    return file;
  }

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
    if (bitmap) {
      ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    } else if (fallbackImg) {
      ctx.drawImage(fallbackImg, 0, 0, targetWidth, targetHeight);
    }

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality)
    );

    if (!blob) {
      return file;
    }

    // Only keep compressed output if it reduced size or normalized a non-JPG/PNG gallery format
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
    return `${fallbackMessage} (HTTP ${response.status})`;
  }

  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
      return parsed.error;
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
