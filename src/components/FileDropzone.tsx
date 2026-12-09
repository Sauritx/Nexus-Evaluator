import React, { useEffect, useRef, useState } from 'react';
import {
  UploadCloud,
  FileText,
  Image as ImageIcon,
  Trash2,
  Plus,
  Images,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { formatBytes, inspectFilePageCount } from '../lib/pdfHelpers';
import { optimizeImageForUpload } from '../lib/imageOptimizer';
import { useLanguage } from '../contexts/LanguageContext';

export interface SelectedFileEntry {
  id: string;
  file: File;
  pageCount: number;
  previewUrl?: string;
}

interface FileDropzoneProps {
  label: string;
  helperText: string;
  required?: boolean;
  multiple?: boolean;
  maxPages: number;
  maxSizeBytes: number;
  values: SelectedFileEntry[];
  onChange: (entries: SelectedFileEntry[]) => void;
  onError?: (msg: string) => void;
}

const ACCEPTED_ALL = 'image/*,.pdf,application/pdf,image/jpeg,image/png';
const ACCEPTED_GALLERY = 'image/*';

export function FileDropzone({
  label,
  helperText,
  required,
  multiple = true,
  maxPages,
  maxSizeBytes,
  values,
  onChange,
  onError,
}: FileDropzoneProps) {
  const { tr } = useLanguage();
  const inputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const createdUrlsRef = useRef<Set<string>>(new Set());
  const [dragging, setDragging] = useState(false);
  const [inspecting, setInspecting] = useState(false);

  const totalPages = values.reduce((sum, v) => sum + v.pageCount, 0);

  const revokeUrl = (url?: string) => {
    if (url) {
      URL.revokeObjectURL(url);
      createdUrlsRef.current.delete(url);
    }
  };

  useEffect(() => {
    const urls = createdUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const handleFiles = async (fileList: FileList | File[] | null | undefined) => {
    if (!fileList || fileList.length === 0) return;
    const incomingFiles = Array.from(fileList);
    const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];

    setInspecting(true);
    try {
      const nextEntries: SelectedFileEntry[] = multiple ? [...values] : [];
      let runningPages = nextEntries.reduce((sum, v) => sum + v.pageCount, 0);

      for (const rawFile of incomingFiles) {
        const rawMime =
          rawFile.type ||
          (rawFile.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
        const isImage = rawMime.startsWith('image/');

        if (!validTypes.includes(rawMime) && !isImage) {
          onError?.(`${rawFile.name}: Unsupported format. Allowed: PDF, JPG, JPEG, PNG.`);
          continue;
        }

        const file = isImage
          ? await optimizeImageForUpload(rawFile, {
              maxDimension: multiple ? 1280 : 1500,
              quality: multiple ? 0.74 : 0.80,
              targetMaxBytes: multiple ? 340 * 1024 : 480 * 1024,
              skipIfUnderBytes: multiple ? 150 * 1024 : 180 * 1024,
            })
          : rawFile;

        const mime =
          file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

        if (!validTypes.includes(mime)) {
          onError?.(`${rawFile.name}: Unsupported image encoding. Please convert to JPG, PNG, or PDF.`);
          continue;
        }

        if (file.size > maxSizeBytes) {
          const mb = Math.round(maxSizeBytes / (1024 * 1024));
          onError?.(`${file.name}: Exceeds ${mb} MB per-file size limit.`);
          continue;
        }

        const pageCount = await inspectFilePageCount(file);
        if (runningPages + pageCount > maxPages) {
          onError?.(
            `Page limit reached (${maxPages} pages/images max). Could not add ${file.name} (${pageCount}p).`
          );
          break;
        }

        runningPages += pageCount;
        let previewUrl: string | undefined;
        if (mime.startsWith('image/')) {
          previewUrl = URL.createObjectURL(file);
          createdUrlsRef.current.add(previewUrl);
        }
        nextEntries.push({
          id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          file,
          pageCount,
          previewUrl,
        });

        if (!multiple) break;
      }

      if (!multiple && values[0]?.previewUrl && nextEntries.length > 0 && nextEntries[0] !== values[0]) {
        revokeUrl(values[0].previewUrl);
      }

      onChange(nextEntries);
    } finally {
      setInspecting(false);
    }
  };

  const removeAt = (idx: number) => {
    const target = values[idx];
    revokeUrl(target?.previewUrl);
    onChange(values.filter((_, i) => i !== idx));
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= values.length) return;
    const copy = [...values];
    const [item] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, item);
    onChange(copy);
  };

  const clearAll = () => {
    values.forEach((v) => {
      revokeUrl(v.previewUrl);
    });
    onChange([]);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-sm font-semibold text-[#183238] dark:text-[#F0F7F6]">
          {label} {required && <span className="text-[#D96C64] dark:text-[#F08A80]">*</span>}
        </label>
        <span className="text-xs text-[#637C80] dark:text-[#A2B9B8] tabular-nums">
          {values.length > 0 ? `${totalPages} / ${maxPages} ${tr('pages', 'पृष्ठ')}` : `${tr('Max', 'अधिकतम')} ${maxPages} ${tr('pages', 'पृष्ठ')}`} ·{' '}
          {Math.round(maxSizeBytes / (1024 * 1024))} MB/{tr('file', 'फ़ाइल')}
        </span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_ALL}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <input
        ref={galleryInputRef}
        type="file"
        accept={ACCEPTED_GALLERY}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {values.length === 0 ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleFiles(e.dataTransfer.files);
          }}
          className={`rounded-2xl border-2 border-dashed p-6 sm:p-7 text-center transition-colors ${
            dragging
              ? 'border-[#087F8C] bg-[#B9E6DF]/40 dark:border-[#8BD8CE] dark:bg-[#16434A]'
              : 'border-[#B9E6DF] dark:border-[#245058] bg-[#E3F5F2]/60 dark:bg-[#0B272D]'
          }`}
        >
          <div className="w-12 h-12 mx-auto rounded-xl bg-white dark:bg-[#10343B] border border-[#DCEBE9] dark:border-[#245058] flex items-center justify-center text-[#087F8C] dark:text-[#8BD8CE] mb-3">
            <UploadCloud className="w-6 h-6" />
          </div>
          <p className="text-sm font-medium text-[#183238] dark:text-[#F0F7F6]">
            {inspecting
              ? tr('Inspecting selected pages...', 'चयनित पृष्ठों की जांच की जा रही है...')
              : multiple
              ? tr('Drop multiple pages/PDFs here or pick from your device', 'यहाँ कई पृष्ठ/PDF छोड़ें या अपने डिवाइस से चुनें')
              : tr('Drop file here or pick from your device', 'यहाँ फ़ाइल छोड़ें या अपने डिवाइस से चुनें')}
          </p>
          <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1 max-w-md mx-auto">
            {helperText}
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            {multiple && (
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#087F8C] hover:bg-[#075B66] dark:bg-[#25A6A0] text-white text-xs font-medium transition-colors"
              >
                <Images className="w-4 h-4" />
                {tr('Select Images from Gallery', 'गैलरी से छवियां चुनें')}
              </button>
            )}
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#087F8C]/35 dark:border-[#8BD8CE]/35 bg-white dark:bg-[#10343B] text-[#075B66] dark:text-[#8BD8CE] hover:bg-[#F5FAF9] dark:hover:bg-[#16434A] text-xs font-medium transition-colors"
            >
              <FileText className="w-4 h-4" />
              {multiple ? tr('Browse PDFs / Files', 'PDF / फ़ाइलें ब्राउज़ करें') : tr('Browse File', 'फ़ाइल ब्राउज़ करें')}
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleFiles(e.dataTransfer.files);
          }}
          className={`rounded-2xl border p-4 space-y-3 bg-white dark:bg-[#10343B] ${
            dragging
              ? 'border-[#087F8C] ring-2 ring-[#087F8C]/30'
              : 'border-[#DCEBE9] dark:border-[#245058]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DCEBE9] dark:border-[#245058]">
            <p className="text-xs font-semibold text-[#075B66] dark:text-[#8BD8CE] tabular-nums">
              {values.length} {tr(values.length === 1 ? 'file' : 'files', 'फ़ाइल')} · {totalPages}{' '}
              {tr(totalPages === 1 ? 'page' : 'pages', 'पृष्ठ')}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {multiple && totalPages < maxPages && (
                <>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E3F5F2] dark:bg-[#16434A] text-[#075B66] dark:text-[#8BD8CE] text-xs font-medium hover:opacity-90"
                  >
                    <Images className="w-3.5 h-3.5" />
                    {tr('Add Gallery Photos', 'और फ़ोटो जोड़ें')}
                  </button>
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DCEBE9] dark:border-[#245058] text-xs font-medium hover:bg-[#F5FAF9] dark:hover:bg-[#0B272D]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {tr('Add PDF / File', 'PDF / फ़ाइल जोड़ें')}
                  </button>
                </>
              )}
              {!multiple && (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DCEBE9] dark:border-[#245058] text-xs font-medium hover:bg-[#F5FAF9] dark:hover:bg-[#0B272D]"
                >
                  {tr('Replace', 'बदलें')}
                </button>
              )}
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#D96C64] dark:text-[#F08A80] hover:bg-[#FFF5F4] dark:hover:bg-[#3A1F21]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {tr('Clear', 'हटाएं')}
              </button>
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
            {values.map((entry, idx) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-[#F5FAF9] dark:bg-[#0B272D] p-2.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {entry.previewUrl ? (
                    <img
                      src={entry.previewUrl}
                      alt={`Page ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-lg object-cover border border-[#DCEBE9] dark:border-[#245058] shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-lg bg-[#E3F5F2] dark:bg-[#16434A] flex items-center justify-center text-[#087F8C] dark:text-[#8BD8CE] shrink-0">
                      {entry.file.type === 'application/pdf' ? (
                        <FileText className="w-5 h-5" />
                      ) : (
                        <ImageIcon className="w-5 h-5" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#183238] dark:text-[#F0F7F6] truncate">
                      {multiple ? `Page ${idx + 1}: ` : ''}
                      {entry.file.name}
                    </p>
                    <p className="text-[11px] text-[#637C80] dark:text-[#A2B9B8] tabular-nums">
                      {formatBytes(entry.file.size)} · {entry.pageCount}{' '}
                      {entry.pageCount === 1 ? 'page' : 'pages'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {multiple && values.length > 1 && (
                    <>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        aria-label="Move page up"
                        className="p-1.5 rounded-lg text-[#637C80] hover:bg-white dark:hover:bg-[#16434A] disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === values.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        aria-label="Move page down"
                        className="p-1.5 rounded-lg text-[#637C80] hover:bg-white dark:hover:bg-[#16434A] disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => removeAt(idx)}
                    aria-label="Remove page"
                    className="p-1.5 rounded-lg text-[#D96C64] dark:text-[#F08A80] hover:bg-[#FFF5F4] dark:hover:bg-[#3A1F21]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
