import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { FileDropzone, type SelectedFileEntry } from '../components/FileDropzone';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { createEvaluationRecord } from '../lib/firestoreService';
import { parseErrorFromResponse } from '../lib/imageOptimizer';
import { generateSampleSubjectiveFiles } from '../lib/omrVision';
import { inspectFilePageCount } from '../lib/pdfHelpers';
import type {
  ClassLevel,
  EducationBoard,
  EvaluationRecord,
  UsageSummary,
} from '../shared/types';

interface NewSubjectiveEvaluationPageProps {
  usage: UsageSummary;
  onCompleted: (evaluation: EvaluationRecord, nextUsage: UsageSummary) => void;
}

const BOARDS: EducationBoard[] = ['CBSE', 'BSEB', 'ICSE', 'State Board', 'Other'];
const CLASSES: ClassLevel[] = ['Class 9', 'Class 10', 'Class 11', 'Class 12', 'College'];

export function NewSubjectiveEvaluationPage({
  usage,
  onCompleted,
}: NewSubjectiveEvaluationPageProps) {
  const { user, profile, getIdToken } = useAuth();
  const { tr } = useLanguage();
  const { showToast } = useToast();

  const STEPS = [
    tr('Exam Details', 'परीक्षा विवरण'),
    tr('Question Paper', 'प्रश्न पत्र'),
    tr('Answer Sheet', 'उत्तर पुस्तिका'),
    tr('Marking & Reference', 'अंक योजना और संदर्भ'),
    tr('Review & Submit', 'समीक्षा और सबमिट'),
  ];

  const [step, setStep] = useState(0);
  const [board, setBoard] = useState<EducationBoard>(profile?.defaultBoard || 'CBSE');
  const [className, setClassName] = useState<ClassLevel>(profile?.defaultClass || 'Class 10');
  const [subject, setSubject] = useState('Physics');
  const [examName, setExamName] = useState('');
  const [maxMarks, setMaxMarks] = useState('70');
  const [durationMinutes, setDurationMinutes] = useState('180');

  const [questionPapers, setQuestionPapers] = useState<SelectedFileEntry[]>([]);
  const [answerSheets, setAnswerSheets] = useState<SelectedFileEntry[]>([]);
  const [markingSchemes, setMarkingSchemes] = useState<SelectedFileEntry[]>([]);
  const [referenceMaterials, setReferenceMaterials] = useState<SelectedFileEntry[]>([]);
  const [referenceNotes, setReferenceNotes] = useState('');

  // Processing state
  const [processing, setProcessing] = useState(false);
  const [activeStage, setActiveStage] = useState<string>('validating');
  const [stageLog, setStageLog] = useState<Array<{ stage: string; message: string }>>([]);
  const [processError, setProcessError] = useState<string | null>(null);

  const totalPagesOf = (list: SelectedFileEntry[]) =>
    list.reduce((sum, item) => sum + item.pageCount, 0);

  const loadSamplePaper = async () => {
    try {
      const { questionPaper: qp, answerSheet: as } = await generateSampleSubjectiveFiles();
      const qpPages = await inspectFilePageCount(qp);
      const asPages = await inspectFilePageCount(as);
      setBoard('CBSE');
      setClassName('Class 10');
      setSubject('Science');
      setExamName('CBSE Class 10 Science Unit Test');
      setMaxMarks('10');
      setDurationMinutes('30');
      setQuestionPapers([
        { id: `sample-qp-${Date.now()}`, file: qp, pageCount: qpPages, previewUrl: URL.createObjectURL(qp) },
      ]);
      setAnswerSheets([
        { id: `sample-as-${Date.now()}`, file: as, pageCount: asPages, previewUrl: URL.createObjectURL(as) },
      ]);
      setStep(4);
      showToast(tr('Sample CBSE Science papers loaded', 'नमूना CBSE विज्ञान पेपर लोड हो गया'), 'info');
    } catch {
      showToast(tr('Could not generate sample paper', 'नमूना पेपर तैयार नहीं किया जा सका'), 'error');
    }
  };

  const parsedMaxMarks = Number(maxMarks);
  const maxMarksValid = Number.isFinite(parsedMaxMarks) && parsedMaxMarks > 0 && parsedMaxMarks <= 1000;

  const canProceed = () => {
    if (step === 0) {
      return examName.trim().length > 0 && subject.trim().length > 0 && maxMarksValid;
    }
    if (step === 1) return questionPapers.length > 0;
    if (step === 2) return answerSheets.length > 0;
    return true;
  };

  const startEvaluation = async () => {
    if (!user || questionPapers.length === 0 || answerSheets.length === 0) return;

    setProcessing(true);
    setProcessError(null);
    setStageLog([]);
    setActiveStage('validating');

    try {
      const allSelected = [...questionPapers, ...answerSheets, ...markingSchemes, ...referenceMaterials];
      const totalBytes = allSelected.reduce((sum, item) => sum + item.file.size, 0);
      const DIRECT_UPLOAD_THRESHOLD = 2.5 * 1024 * 1024;
      const BATCH_MAX_BYTES = 2.5 * 1024 * 1024;
      const CHUNK_SIZE_BYTES = 2 * 1024 * 1024;
      const MAX_FILES_PER_BATCH = 15;

      const parsedDuration = durationMinutes.trim() ? Number(durationMinutes.trim()) : undefined;
      const validDuration =
        parsedDuration !== undefined && Number.isFinite(parsedDuration) && parsedDuration > 0
          ? parsedDuration
          : undefined;

      const runStagedUploadAndStart = async (): Promise<Response> => {
        const sessionId = `nx_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        const fieldGroups: Array<{ field: string; items: SelectedFileEntry[] }> = [
          { field: 'questionPaper', items: questionPapers },
          { field: 'answerSheet', items: answerSheets },
          { field: 'markingScheme', items: markingSchemes },
          { field: 'referenceMaterial', items: referenceMaterials },
        ];

        const uploadLargeFileInChunks = async (field: string, entry: SelectedFileEntry, fileIndex: number) => {
          const totalChunks = Math.ceil(entry.file.size / CHUNK_SIZE_BYTES);
          for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
            const start = chunkIndex * CHUNK_SIZE_BYTES;
            const end = Math.min(entry.file.size, start + CHUNK_SIZE_BYTES);
            const slice = entry.file.slice(start, end);

            const chunkForm = new FormData();
            chunkForm.append('sessionId', sessionId);
            chunkForm.append('field', field);
            chunkForm.append('fileIndex', String(fileIndex));
            chunkForm.append('chunkIndex', String(chunkIndex));
            chunkForm.append('totalChunks', String(totalChunks));
            chunkForm.append('originalName', entry.file.name);
            chunkForm.append(
              'mimeType',
              entry.file.type || (entry.file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg')
            );
            chunkForm.append('chunk', slice, `${entry.file.name}.part${chunkIndex}`);

            setStageLog((prev) => [
              ...prev,
              {
                stage: 'validating',
                message: tr(
                  `Uploading ${entry.file.name} (part ${chunkIndex + 1}/${totalChunks})`,
                  `${entry.file.name} अपलोड हो रहा है (भाग ${chunkIndex + 1}/${totalChunks})`
                ),
              },
            ]);

            const freshToken = await getIdToken();
            const chunkRes = await fetch('/api/evaluations/subjective/upload-chunk', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${freshToken}`,
              },
              body: chunkForm,
            });
            if (!chunkRes.ok) {
              throw new Error(await parseErrorFromResponse(chunkRes, 'Failed to upload file chunk.'));
            }
          }
        };

        const uploadFieldDocuments = async (field: string, items: SelectedFileEntry[]) => {
          let idx = 0;
          while (idx < items.length) {
            const current = items[idx];
            if (current.file.size > BATCH_MAX_BYTES) {
              await uploadLargeFileInChunks(field, current, idx);
              idx++;
              continue;
            }

            const batch: SelectedFileEntry[] = [];
            let batchBytes = 0;
            const startIndex = idx;
            while (idx < items.length) {
              const candidate = items[idx];
              if (candidate.file.size > BATCH_MAX_BYTES) {
                break;
              }
              if (
                batch.length > 0 &&
                (batchBytes + candidate.file.size > BATCH_MAX_BYTES || batch.length >= MAX_FILES_PER_BATCH)
              ) {
                break;
              }
              batch.push(candidate);
              batchBytes += candidate.file.size;
              idx++;
            }

            const batchForm = new FormData();
            batchForm.append('sessionId', sessionId);
            batchForm.append('field', field);
            batchForm.append('startIndex', String(startIndex));
            for (const entry of batch) {
              batchForm.append('files', entry.file);
            }

            setStageLog((prev) => [
              ...prev,
              {
                stage: 'validating',
                message: tr(
                  `Uploading ${field} (${startIndex + 1}–${startIndex + batch.length} of ${items.length})`,
                  `${field} अपलोड हो रहा है (${items.length} में से ${startIndex + 1}–${startIndex + batch.length})`
                ),
              },
            ]);

            const freshToken = await getIdToken();
            const batchRes = await fetch('/api/evaluations/subjective/upload-batch', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${freshToken}`,
              },
              body: batchForm,
            });
            if (!batchRes.ok) {
              throw new Error(await parseErrorFromResponse(batchRes, 'Failed to upload document batch.'));
            }
          }
        };

        for (const group of fieldGroups) {
          if (group.items.length > 0) {
            await uploadFieldDocuments(group.field, group.items);
          }
        }

        const finalToken = await getIdToken();
        return fetch('/api/evaluations/subjective/from-session', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${finalToken}`,
          },
          body: JSON.stringify({
            sessionId,
            examName: examName.trim(),
            board,
            className,
            subject: subject.trim(),
            maxMarks: parsedMaxMarks,
            durationMinutes: validDuration,
            referenceNotes: referenceNotes.trim() || undefined,
          }),
        });
      };

      let response: Response;

      if (totalBytes <= DIRECT_UPLOAD_THRESHOLD) {
        const token = await getIdToken();
        const formData = new FormData();
        formData.append('examName', examName.trim());
        formData.append('board', board);
        formData.append('className', className);
        formData.append('subject', subject.trim());
        formData.append('maxMarks', String(parsedMaxMarks));
        if (validDuration !== undefined) formData.append('durationMinutes', String(validDuration));
        if (referenceNotes.trim()) formData.append('referenceNotes', referenceNotes.trim());

        for (const item of questionPapers) formData.append('questionPaper', item.file);
        for (const item of answerSheets) formData.append('answerSheet', item.file);
        for (const item of markingSchemes) formData.append('markingScheme', item.file);
        for (const item of referenceMaterials) formData.append('referenceMaterial', item.file);

        const directRes = await fetch('/api/evaluations/subjective', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        });

        if (!directRes.ok && (directRes.status === 413 || directRes.status === 400)) {
          const cloneText = (await directRes.clone().text().catch(() => '')).trim();
          let hasExplicitValidationError = false;
          if (cloneText.startsWith('{')) {
            try {
              const parsed = JSON.parse(cloneText);
              if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
                hasExplicitValidationError = true;
              }
            } catch {
              // Fall back to staged upload when non-JSON 400/413 occurs
            }
          }
          if (!hasExplicitValidationError) {
            response = await runStagedUploadAndStart();
          } else {
            response = directRes;
          }
        } else {
          response = directRes;
        }
      } else {
        response = await runStagedUploadAndStart();
      }

      if (!response.ok) {
        throw new Error(await parseErrorFromResponse(response, 'Evaluation request rejected by server.'));
      }

      if (!response.body) {
        throw new Error('Streaming connection unavailable.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalPayload: any = null;

      const processLine = (rawLine: string) => {
        const trimmed = rawLine.trim();
        if (!trimmed) return;
        if (trimmed.startsWith('<')) {
          throw new Error('Server returned an unexpected HTML error page during evaluation. Please retry.');
        }
        let evt: any;
        try {
          evt = JSON.parse(trimmed);
        } catch {
          throw new Error('Received malformed response chunk from evaluation server.');
        }
        if (evt.stage === 'heartbeat') {
          return;
        }
        if (evt.stage === 'error') {
          throw new Error(evt.error || 'Evaluation failed.');
        }
        if (evt.stage === 'complete') {
          finalPayload = evt;
        } else if (evt.stage) {
          setActiveStage(evt.stage);
          setStageLog((prev) => [...prev, { stage: evt.stage, message: evt.message }]);
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          processLine(line);
        }
      }

      if (buffer.trim()) {
        processLine(buffer);
      }

      if (!finalPayload?.evaluation) {
        throw new Error('Evaluation did not return a complete report.');
      }

      const evalId = `eval_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const nextUsage: UsageSummary = finalPayload.usage ?? usage;
      const saved = await createEvaluationRecord(
        user.uid,
        evalId,
        finalPayload.evaluation,
        nextUsage.monthKey,
        nextUsage.subjectiveUsed,
        nextUsage.omrUsed
      );

      showToast(tr('Subjective evaluation completed', 'सब्जेक्टिव मूल्यांकन पूर्ण हुआ'), 'success');
      onCompleted(saved, nextUsage);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : tr('Evaluation failed.', 'मूल्यांकन विफल रहा।');
      setProcessError(msg);
      showToast(tr('Evaluation failed', 'मूल्यांकन विफल रहा'), 'error', msg);
    }
  };

  if (processing) {
    const pipelineStages = [
      { id: 'validating', label: tr('Validating document formats & page limits', 'दस्तावेज़ प्रारूप और पृष्ठ सीमा की जांच हो रही है') },
      { id: 'reading', label: tr('Reading question paper & student answer sheet pages', 'प्रश्न पत्र और छात्र की उत्तर पुस्तिका पढ़ी जा रही है') },
      { id: 'identifying', label: tr('Identifying questions & matching student responses', 'प्रश्नों की पहचान और छात्र के उत्तरों का मिलान हो रहा है') },
      { id: 'grading', label: tr('Applying rubric & verifying marks deterministically', 'रूब्रिक लागू करके अंकों का सत्यापन हो रहा है') },
      { id: 'preparing', label: tr('Preparing transparent question-wise report', 'पारदर्शी प्रश्न-वार रिपोर्ट तैयार की जा रही है') },
    ];
    const activeIdx = Math.max(
      0,
      pipelineStages.findIndex((s) => s.id === activeStage)
    );

    return (
      <div className="max-w-2xl mx-auto py-8">
        <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-7 sm:p-8 shadow-sm space-y-6">
          <div>
            <p className="text-xs font-mono text-[#087F8C] dark:text-[#8BD8CE]">
              {board} · {className} · {subject}
            </p>
            <h2 className="text-xl font-bold text-[#075B66] dark:text-[#F0F7F6] mt-1">
              {processError
                ? tr('Evaluation Interrupted', 'मूल्यांकन बाधित हुआ')
                : tr(`Evaluating: ${examName}`, `मूल्यांकन जारी है: ${examName}`)}
            </h2>
            <p className="text-sm text-[#637C80] dark:text-[#A2B9B8] mt-1">
              {tr(
                'Real-time pipeline stages reported directly from the evaluation server.',
                'मूल्यांकन सर्वर से सीधे प्राप्त रीयल-टाइम चरण।'
              )}
            </p>
          </div>

          <div className="space-y-3">
            {pipelineStages.map((s, idx) => {
              const isDone = !processError && idx < activeIdx;
              const isCurrent = !processError && idx === activeIdx;
              return (
                <div
                  key={s.id}
                  className={`flex items-center gap-3 rounded-xl px-4 py-3 border ${
                    isCurrent
                      ? 'border-[#087F8C] bg-[#E3F5F2]/70 dark:border-[#25A6A0] dark:bg-[#16434A]'
                      : isDone
                      ? 'border-[#299D78]/30 bg-[#EFFAF6] dark:border-[#55C99A]/30 dark:bg-[#143931]'
                      : 'border-[#DCEBE9] dark:border-[#245058] bg-[#F5FAF9] dark:bg-[#0B272D]'
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="w-5 h-5 text-[#299D78] dark:text-[#55C99A] shrink-0" />
                  ) : isCurrent ? (
                    <Loader2 className="w-5 h-5 text-[#087F8C] dark:text-[#8BD8CE] animate-spin shrink-0" />
                  ) : (
                    <span className="w-5 h-5 rounded-full border border-[#637C80]/40 shrink-0" />
                  )}
                  <span className="text-sm font-medium">{s.label}</span>
                </div>
              );
            })}
          </div>

          {stageLog.length > 0 && !processError && (
            <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">
              {tr('Latest stage:', 'वर्तमान चरण:')} {stageLog[stageLog.length - 1].message}
            </p>
          )}

          {processError && (
            <div className="rounded-xl border border-[#D96C64]/40 bg-[#FFF5F4] dark:bg-[#3A1F21] p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-[#A3423B] dark:text-[#F08A80]">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <p className="text-sm">{processError}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProcessing(false);
                  setProcessError(null);
                }}
                className="px-4 py-2 rounded-xl bg-[#087F8C] hover:bg-[#075B66] text-white text-xs font-medium"
              >
                {tr('Return to Review Step', 'समीक्षा चरण पर वापस जाएं')}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#299D78] dark:text-[#55C99A]">
            {tr('Completely Free · Unlimited subjective evaluations', 'पूरी तरह निःशुल्क · असीमित सब्जेक्टिव मूल्यांकन')}
          </p>
        </div>
        <button
          type="button"
          onClick={loadSamplePaper}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#087F8C]/30 dark:border-[#8BD8CE]/30 text-xs font-medium text-[#075B66] dark:text-[#8BD8CE] hover:bg-[#E3F5F2]/60 dark:hover:bg-[#16434A] transition-colors self-start"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#D99B26]" />
          {tr('Load Sample CBSE Science Paper', 'नमूना CBSE विज्ञान पेपर लोड करें')}
        </button>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-5 gap-2">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => {
              if (idx < step) setStep(idx);
            }}
            className={`text-left rounded-xl p-2.5 border transition-colors ${
              idx === step
                ? 'border-[#087F8C] bg-[#E3F5F2] dark:border-[#25A6A0] dark:bg-[#16434A]'
                : idx < step
                ? 'border-[#299D78]/40 bg-white dark:bg-[#10343B]'
                : 'border-[#DCEBE9] dark:border-[#245058] bg-white/60 dark:bg-[#0B272D]'
            }`}
          >
            <p className="font-mono text-[10px] text-[#637C80] dark:text-[#A2B9B8]">
              0{idx + 1}
            </p>
            <p className="text-xs font-semibold truncate mt-0.5">{label}</p>
          </button>
        ))}
      </div>

      {/* Step Card */}
      <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-6 sm:p-8 space-y-6">
        {step === 0 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[#075B66] dark:text-[#F0F7F6]">
              {tr('1. Examination Details', '1. परीक्षा विवरण')}
            </h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  {tr('Education Board', 'शिक्षा बोर्ड')}
                </label>
                <select
                  value={board}
                  onChange={(e) => setBoard(e.target.value as EducationBoard)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
                >
                  {BOARDS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  {tr('Class / Level', 'कक्षा / स्तर')}
                </label>
                <select
                  value={className}
                  onChange={(e) => setClassName(e.target.value as ClassLevel)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
                >
                  {CLASSES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  {tr('Subject *', 'विषय *')}
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder={tr('e.g., Physics, Mathematics, Biology', 'जैसे: भौतिक विज्ञान, गणित, जीव विज्ञान')}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  {tr('Examination Name *', 'परीक्षा का नाम *')}
                </label>
                <input
                  type="text"
                  value={examName}
                  onChange={(e) => setExamName(e.target.value)}
                  placeholder={tr('e.g., Pre-Board Term 1 Examination', 'जैसे: प्री-बोर्ड टर्म 1 परीक्षा')}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  {tr('Maximum Marks *', 'अधिकतम अंक *')}
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={maxMarks}
                  onChange={(e) => setMaxMarks(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D] tabular-nums"
                />
                {maxMarks.trim() !== '' && !maxMarksValid && (
                  <p className="text-[11px] text-[#D96C64] dark:text-[#F08A80] mt-1">
                    {tr('Enter maximum marks between 1 and 1000.', '1 से 1000 के बीच अधिकतम अंक दर्ज करें।')}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  {tr('Duration (Minutes, optional)', 'अवधि (मिनट, वैकल्पिक)')}
                </label>
                <input
                  type="number"
                  min={5}
                  max={600}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D] tabular-nums"
                />
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[#075B66] dark:text-[#F0F7F6]">
              {tr('2. Upload Question Paper', '2. प्रश्न पत्र अपलोड करें')}
            </h2>
            <FileDropzone
              label={tr('Question Paper Pages', 'प्रश्न पत्र के पेज')}
              helperText={tr(
                'Select multiple photos from your gallery or upload multi-page PDFs (up to 50 pages/images total).',
                'अपनी गैलरी से कई फ़ोटो चुनें या मल्टी-पेज PDF अपलोड करें (अधिकतम 50 पेज/फ़ोटो)।'
              )}
              required
              multiple
              maxPages={usage.limits.maxSubjectivePages}
              maxSizeBytes={usage.limits.maxFileSizeBytes}
              values={questionPapers}
              onChange={setQuestionPapers}
              onError={(m) => showToast(m, 'error')}
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[#075B66] dark:text-[#F0F7F6]">
              {tr('3. Upload Attempted Answer Sheet', '3. उत्तर पुस्तिका अपलोड करें')}
            </h2>
            <FileDropzone
              label={tr('Student Answer Sheet Pages', 'छात्र की उत्तर पुस्तिका के पेज')}
              helperText={tr(
                'Select multiple handwritten or typed answer images from your gallery or PDFs (up to 50 pages/images total).',
                'अपनी गैलरी या PDF से हस्तलिखित या टाइप किए गए उत्तरों के कई पेज चुनें (अधिकतम 50 पेज/फ़ोटो)।'
              )}
              required
              multiple
              maxPages={usage.limits.maxSubjectivePages}
              maxSizeBytes={usage.limits.maxFileSizeBytes}
              values={answerSheets}
              onChange={setAnswerSheets}
              onError={(m) => showToast(m, 'error')}
            />
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#075B66] dark:text-[#F0F7F6]">
                {tr(
                  '4. Marking Scheme & Reference Material (Optional)',
                  '4. अंक योजना और संदर्भ सामग्री (वैकल्पिक)'
                )}
              </h2>
              <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1">
                {tr(
                  'When attached, official marking schemes take priority over general AI subject knowledge.',
                  'संलग्न होने पर आधिकारिक अंक योजनाओं को सामान्य AI विषय ज्ञान से अधिक प्राथमिकता दी जाती है।'
                )}
              </p>
            </div>

            <FileDropzone
              label={tr('Official Marking Scheme', 'आधिकारिक अंक योजना')}
              helperText={tr(
                'Optional official board or teacher rubric PDFs/images (multi-page supported).',
                'वैकल्पिक आधिकारिक बोर्ड या शिक्षक अंक योजना PDF/छवियां।'
              )}
              multiple
              maxPages={usage.limits.maxSubjectivePages}
              maxSizeBytes={usage.limits.maxFileSizeBytes}
              values={markingSchemes}
              onChange={setMarkingSchemes}
              onError={(m) => showToast(m, 'error')}
            />

            <FileDropzone
              label={tr('Reference Textbook / Solution Key', 'संदर्भ पाठ्यपुस्तक / समाधान कुंजी')}
              helperText={tr(
                'Optional teacher model answers or chapter reference pages.',
                'वैकल्पिक शिक्षक आदर्श उत्तर या अध्याय संदर्भ पेज।'
              )}
              multiple
              maxPages={usage.limits.maxSubjectivePages}
              maxSizeBytes={usage.limits.maxFileSizeBytes}
              values={referenceMaterials}
              onChange={setReferenceMaterials}
              onError={(m) => showToast(m, 'error')}
            />

            <div>
              <label className="block text-xs font-medium mb-1.5">
                {tr('Additional Grading Notes (Optional)', 'अतिरिक्त मूल्यांकन निर्देश (वैकल्पिक)')}
              </label>
              <textarea
                rows={3}
                value={referenceNotes}
                onChange={(e) => setReferenceNotes(e.target.value)}
                placeholder={tr(
                  'E.g., Award 1 mark for circuit diagram and 1 mark for derivation steps...',
                  'जैसे: परिपथ आरेख के लिए 1 अंक और निगमन चरणों के लिए 1 अंक दें...'
                )}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
              />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-[#075B66] dark:text-[#F0F7F6]">
              {tr('5. Review & Start Evaluation', '5. समीक्षा करें और मूल्यांकन शुरू करें')}
            </h2>

            <div className="rounded-xl bg-[#F5FAF9] dark:bg-[#0B272D] border border-[#DCEBE9] dark:border-[#245058] p-4 grid sm:grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">{tr('Examination', 'परीक्षा')}</p>
                <p className="font-semibold">{examName}</p>
              </div>
              <div>
                <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">{tr('Board & Class', 'बोर्ड और कक्षा')}</p>
                <p className="font-semibold">
                  {board} · {className} · {subject}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">{tr('Question Paper', 'प्रश्न पत्र')}</p>
                <p className="font-medium truncate">
                  {questionPapers.length} {tr('file(s)', 'फ़ाइलें')} · {totalPagesOf(questionPapers)}{' '}
                  {tr('page(s)', 'पेज')}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">{tr('Answer Sheet', 'उत्तर पुस्तिका')}</p>
                <p className="font-medium truncate">
                  {answerSheets.length} {tr('file(s)', 'फ़ाइलें')} · {totalPagesOf(answerSheets)}{' '}
                  {tr('page(s)', 'पेज')}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">{tr('Marking Scheme', 'अंक योजना')}</p>
                <p className="font-medium truncate">
                  {markingSchemes.length > 0
                    ? `${markingSchemes.length} ${tr('file(s)', 'फ़ाइलें')} · ${totalPagesOf(markingSchemes)} ${tr('page(s)', 'पेज')}`
                    : tr('None (Board Rubric + AI Knowledge)', 'कोई नहीं (बोर्ड नियम + AI ज्ञान)')}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">{tr('Maximum Marks', 'अधिकतम अंक')}</p>
                <p className="font-mono font-semibold tabular-nums">{maxMarks}</p>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="pt-4 border-t border-[#DCEBE9] dark:border-[#245058] flex items-center justify-between">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#DCEBE9] dark:border-[#245058] text-sm font-medium disabled:opacity-40 hover:bg-[#F5FAF9] dark:hover:bg-[#16434A] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {tr('Previous', 'पिछला')}
          </button>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              disabled={!canProceed()}
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#087F8C] hover:bg-[#075B66] dark:bg-[#25A6A0] text-white text-sm font-medium disabled:opacity-40 transition-colors"
            >
              {tr('Next Step', 'अगला चरण')}
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={questionPapers.length === 0 || answerSheets.length === 0}
              onClick={startEvaluation}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#087F8C] hover:bg-[#075B66] dark:bg-[#25A6A0] text-white text-sm font-semibold disabled:opacity-40 transition-colors"
            >
              {tr('Start AI Evaluation', 'AI मूल्यांकन शुरू करें')}
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
