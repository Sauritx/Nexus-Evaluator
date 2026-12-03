import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Printer,
  Edit3,
  Check,
  X,
  AlertTriangle,
  History,
  FileDown,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import {
  formatFirestoreDate,
  listEvaluationAuditLogs,
  overrideEvaluationQuestionMarks,
} from '../lib/firestoreService';
import type { AuditLogEntry, EvaluationRecord, QuestionStatus } from '../shared/types';

interface DetailedReportPageProps {
  evaluation: EvaluationRecord;
  onUpdated: (nextEval: EvaluationRecord) => void;
  onBack: () => void;
}

export function DetailedReportPage({
  evaluation,
  onUpdated,
  onBack,
}: DetailedReportPageProps) {
  const { tr } = useLanguage();
  const { showToast } = useToast();

  const STATUS_META: Record<
    QuestionStatus,
    { label: string; badgeClass: string }
  > = {
    correct: {
      label: tr('Correct', 'सही'),
      badgeClass: 'bg-[#EFFAF6] text-[#1E7A5D] dark:bg-[#143931] dark:text-[#55C99A]',
    },
    partial: {
      label: tr('Partial', 'आंशिक'),
      badgeClass: 'bg-[#FFF8E7] text-[#8C6812] dark:bg-[#3B3320] dark:text-[#F4C95D]',
    },
    incorrect: {
      label: tr('Incorrect', 'गलत'),
      badgeClass: 'bg-[#FFF5F4] text-[#A3423B] dark:bg-[#3A1F21] dark:text-[#F08A80]',
    },
    skipped: {
      label: tr('Skipped', 'छोड़ा गया'),
      badgeClass: 'bg-[#F1F5F9] text-[#475569] dark:bg-[#16434A] dark:text-[#A2B9B8]',
    },
    ambiguous: {
      label: tr('Review Needed', 'समीक्षा आवश्यक'),
      badgeClass: 'bg-[#FFF8E7] text-[#8C6812] dark:bg-[#3B3320] dark:text-[#F4C95D]',
    },
  };
  const [expanded, setExpanded] = useState<Record<number, boolean>>(() => {
    const init: Record<number, boolean> = {};
    evaluation.questions.forEach((q, i) => {
      if (q.needsReview || i < 5) init[i] = true;
    });
    return init;
  });

  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editMarks, setEditMarks] = useState('');
  const [editReason, setEditReason] = useState('');
  const [savingOverride, setSavingOverride] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  useEffect(() => {
    listEvaluationAuditLogs(evaluation.id, evaluation.userId)
      .then(setAuditLogs)
      .catch(() => {});
  }, [evaluation.id, evaluation.userId]);

  const toggleAll = (open: boolean) => {
    const next: Record<number, boolean> = {};
    evaluation.questions.forEach((_, idx) => {
      next[idx] = open;
    });
    setExpanded(next);
  };

  const handleSaveOverride = async (idx: number) => {
    const q = evaluation.questions[idx];
    const numeric = Number(editMarks);
    if (!Number.isFinite(numeric) || numeric < 0 || numeric > q.maxMarks) {
      showToast(
        tr(`Marks must be between 0 and ${q.maxMarks}`, `अंक 0 से ${q.maxMarks} के बीच होने चाहिए`),
        'error'
      );
      return;
    }

    setSavingOverride(true);
    try {
      const updated = await overrideEvaluationQuestionMarks(
        evaluation,
        idx,
        numeric,
        editReason || tr('Educator manual adjustment', 'शिक्षक द्वारा मैन्युअल सुधार')
      );
      onUpdated(updated);
      setEditingIdx(null);
      const freshLogs = await listEvaluationAuditLogs(evaluation.id, evaluation.userId);
      setAuditLogs(freshLogs);
      showToast(
        tr(`Updated ${q.questionNumber} to ${numeric}/${q.maxMarks}`, `${q.questionNumber} को ${numeric}/${q.maxMarks} पर अपडेट किया गया`),
        'success'
      );
    } catch (err: any) {
      showToast(tr('Failed to update marks', 'अंक अपडेट करने में विफल'), 'error', err?.message);
    } finally {
      setSavingOverride(false);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(evaluation, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${evaluation.examName.replace(/[^a-z0-9]/gi, '_')}_report.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 print-full">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#637C80] dark:text-[#A2B9B8] hover:text-[#087F8C] dark:hover:text-[#8BD8CE]"
        >
          <ArrowLeft className="w-4 h-4" />
          {tr('Back to Evaluation History', 'मूल्यांकन इतिहास पर वापस जाएं')}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] text-xs font-medium hover:bg-[#F5FAF9] dark:hover:bg-[#16434A]"
          >
            <FileDown className="w-4 h-4" />
            {tr('Export JSON', 'JSON निर्यात करें')}
          </button>
          <button
            type="button"
            onClick={() => {
              toggleAll(true);
              setTimeout(() => window.print(), 150);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#087F8C] hover:bg-[#075B66] dark:bg-[#25A6A0] text-white text-xs font-medium"
          >
            <Printer className="w-4 h-4" />
            {tr('Print / Save PDF', 'प्रिंट / PDF सहेजें')}
          </button>
        </div>
      </div>

      {/* Header Score Summary */}
      <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-6 sm:p-7">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#087F8C] dark:text-[#8BD8CE]">
              {evaluation.board} · {evaluation.className} · {evaluation.subject} ·{' '}
              {evaluation.type.toUpperCase()} · {formatFirestoreDate(evaluation.createdAt)}
            </p>
            <h2 className="text-2xl font-bold text-[#075B66] dark:text-[#F0F7F6]">
              {evaluation.examName}
            </h2>
            <p className="text-sm text-[#637C80] dark:text-[#A2B9B8] max-w-2xl leading-relaxed">
              {evaluation.summaryFeedback}
            </p>
          </div>

          <div className="rounded-2xl bg-[#F5FAF9] dark:bg-[#0B272D] border border-[#DCEBE9] dark:border-[#245058] px-6 py-4 text-center shrink-0">
            <p className="text-xs font-medium text-[#637C80] dark:text-[#A2B9B8]">
              {tr('Total Score', 'कुल अंक')}
            </p>
            <p className="text-3xl font-bold text-[#087F8C] dark:text-[#8BD8CE] tabular-nums mt-1">
              {evaluation.obtainedMarks}{' '}
              <span className="text-base font-normal text-[#637C80] dark:text-[#A2B9B8]">
                / {evaluation.maxMarks}
              </span>
            </p>
            <p className="inline-block mt-1 px-2.5 py-0.5 rounded-md bg-[#FFF8E7] dark:bg-[#3B3320] text-[#8C6812] dark:text-[#F4C95D] font-mono text-xs font-semibold tabular-nums">
              {evaluation.percentage}%
            </p>
          </div>
        </div>

        {/* Breakdown Counts */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-6 pt-5 border-t border-[#DCEBE9] dark:border-[#245058] tabular-nums">
          <div>
            <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">{tr('Correct', 'सही')}</p>
            <p className="text-lg font-bold text-[#299D78] dark:text-[#55C99A]">
              {evaluation.correctCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">{tr('Partial', 'आंशिक')}</p>
            <p className="text-lg font-bold text-[#C88A1E] dark:text-[#F4C95D]">
              {evaluation.partialCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">{tr('Incorrect', 'गलत')}</p>
            <p className="text-lg font-bold text-[#D96C64] dark:text-[#F08A80]">
              {evaluation.incorrectCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">{tr('Skipped', 'छोड़े गए')}</p>
            <p className="text-lg font-bold text-[#637C80] dark:text-[#A2B9B8]">
              {evaluation.skippedCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">{tr('Flagged Review', 'समीक्षा हेतु')}</p>
            <p className="text-lg font-bold text-[#C88A1E] dark:text-[#F4C95D]">
              {evaluation.flaggedCount}
            </p>
          </div>
        </div>

        {/* Sources & Weak Areas */}
        <div className="grid md:grid-cols-2 gap-4 mt-5 pt-5 border-t border-[#DCEBE9] dark:border-[#245058]">
          <div>
            <p className="text-xs font-semibold text-[#183238] dark:text-[#F0F7F6] mb-1.5">
              {tr('Grading Evidence Sources Used', 'उपयोग किए गए मूल्यांकन साक्ष्य स्रोत')}
            </p>
            <ul className="text-xs text-[#637C80] dark:text-[#A2B9B8] space-y-1">
              {evaluation.sourcesUsed.map((src, i) => (
                <li key={i}>• {src}</li>
              ))}
            </ul>
          </div>
          {evaluation.areasForImprovement.length > 0 && (
            <div className="rounded-xl bg-[#FFF8E7] dark:bg-[#3B3320] border border-[#F4C95D]/40 p-3.5">
              <p className="text-xs font-semibold text-[#8C6812] dark:text-[#F4C95D] mb-1.5">
                {tr('Areas Requiring Improvement', 'सुधार की आवश्यकता वाले क्षेत्र')}
              </p>
              <ul className="text-xs text-[#183238] dark:text-[#F0F7F6] space-y-1">
                {evaluation.areasForImprovement.map((area, i) => (
                  <li key={i}>• {area}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Question-Wise Evaluation List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[#075B66] dark:text-[#F0F7F6]">
            {tr('Question-Wise Evaluation', 'प्रश्न-वार मूल्यांकन')} ({evaluation.questions.length})
          </h3>
          <div className="flex items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => toggleAll(true)}
              className="text-xs font-medium text-[#087F8C] dark:text-[#8BD8CE] hover:underline"
            >
              {tr('Expand All', 'सभी खोलें')}
            </button>
            <span className="text-[#637C80]">·</span>
            <button
              type="button"
              onClick={() => toggleAll(false)}
              className="text-xs font-medium text-[#087F8C] dark:text-[#8BD8CE] hover:underline"
            >
              {tr('Collapse All', 'सभी बंद करें')}
            </button>
          </div>
        </div>

        {evaluation.questions.map((q, idx) => {
          const isOpen = Boolean(expanded[idx]);
          const meta = STATUS_META[q.status] || STATUS_META.partial;
          const isEditing = editingIdx === idx;

          return (
            <div
              key={`${q.questionNumber}-${idx}`}
              className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setExpanded((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#F5FAF9]/60 dark:hover:bg-[#0B272D]/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs font-semibold text-[#075B66] dark:text-[#8BD8CE] shrink-0">
                    {q.questionNumber}
                  </span>
                  <span className={`px-2 py-0.5 rounded-md text-xs font-medium shrink-0 ${meta.badgeClass}`}>
                    {meta.label}
                  </span>
                  {q.needsReview && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#C88A1E] dark:text-[#F4C95D] shrink-0">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {tr('Manual Review', 'मैन्युअल समीक्षा')}
                    </span>
                  )}
                  <span className="text-sm font-medium truncate text-[#183238] dark:text-[#F0F7F6]">
                    {q.questionText}
                  </span>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-sm font-bold tabular-nums">
                    {q.marksAwarded} / {q.maxMarks}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-[#637C80]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#637C80]" />
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="px-5 pb-5 pt-2 border-t border-[#DCEBE9] dark:border-[#245058] space-y-4">
                  <div className="grid md:grid-cols-2 gap-4 text-sm">
                    <div className="rounded-xl bg-[#F5FAF9] dark:bg-[#0B272D] p-3.5">
                      <p className="text-xs font-semibold text-[#637C80] dark:text-[#A2B9B8] mb-1">
                        {tr("Student's Answer", 'छात्र का उत्तर')}
                      </p>
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">
                        {q.studentAnswer}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F5FAF9] dark:bg-[#0B272D] p-3.5">
                      <p className="text-xs font-semibold text-[#637C80] dark:text-[#A2B9B8] mb-1">
                        {tr('Expected Answer / Key Points', 'अपेक्षित उत्तर / मुख्य बिंदु')}
                      </p>
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">
                        {q.expectedAnswer}
                      </p>
                    </div>
                  </div>

                  <div className="text-sm">
                    <p className="text-xs font-semibold text-[#087F8C] dark:text-[#8BD8CE] mb-1">
                      {tr('Evaluation Explanation', 'मूल्यांकन स्पष्टीकरण')}
                    </p>
                    <p className="text-[#183238] dark:text-[#F0F7F6] leading-relaxed">
                      {q.explanation}
                    </p>
                    {q.reviewReason && (
                      <p className="text-xs text-[#C88A1E] dark:text-[#F4C95D] mt-1.5">
                        {tr('Review note:', 'समीक्षा टिप्पणी:')} {q.reviewReason}
                      </p>
                    )}
                  </div>

                  {/* Manual Marks Override */}
                  <div className="pt-2 border-t border-[#DCEBE9] dark:border-[#245058] flex flex-wrap items-center justify-between gap-3 no-print">
                    {!isEditing ? (
                      <>
                        <span className="text-xs text-[#637C80] dark:text-[#A2B9B8]">
                          {q.manualOverride
                            ? tr('Manually overridden by educator', 'शिक्षक द्वारा मैन्युअल रूप से संशोधित')
                            : `${tr('AI confidence:', 'AI विश्वास स्तर:')} ${Math.round((q.confidenceScore ?? 0.85) * 100)}%`}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingIdx(idx);
                            setEditMarks(String(q.marksAwarded));
                            setEditReason('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#087F8C]/30 dark:border-[#8BD8CE]/30 text-xs font-medium text-[#075B66] dark:text-[#8BD8CE] hover:bg-[#E3F5F2]/60 dark:hover:bg-[#16434A]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          {tr('Override Marks', 'अंक संशोधित करें')}
                        </button>
                      </>
                    ) : (
                      <div className="w-full flex flex-wrap items-center gap-2.5">
                        <input
                          type="number"
                          step="0.25"
                          min="0"
                          max={q.maxMarks}
                          value={editMarks}
                          onChange={(e) => setEditMarks(e.target.value)}
                          className="w-24 px-2.5 py-1.5 text-sm rounded-lg border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D] font-mono tabular-nums"
                        />
                        <input
                          type="text"
                          value={editReason}
                          onChange={(e) => setEditReason(e.target.value)}
                          placeholder={tr('Reason for mark adjustment...', 'अंक बदलने का कारण...')}
                          className="flex-1 min-w-[200px] px-3 py-1.5 text-sm rounded-lg border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
                        />
                        <button
                          type="button"
                          disabled={savingOverride}
                          onClick={() => handleSaveOverride(idx)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#299D78] text-white text-xs font-medium"
                        >
                          <Check className="w-3.5 h-3.5" />
                          {tr('Save', 'सहेजें')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingIdx(null)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#DCEBE9] dark:border-[#245058] text-xs font-medium"
                        >
                          <X className="w-3.5 h-3.5" />
                          {tr('Cancel', 'रद्द करें')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Audit Trail */}
      {auditLogs.length > 0 && (
        <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-6">
          <div className="flex items-center gap-2 mb-3">
            <History className="w-4 h-4 text-[#087F8C] dark:text-[#8BD8CE]" />
            <h3 className="text-sm font-semibold">
              {tr('Manual Override Audit Trail', 'मैन्युअल संशोधन ऑडिट लॉग')}
            </h3>
          </div>
          <div className="divide-y divide-[#DCEBE9] dark:divide-[#245058] text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-semibold text-[#075B66] dark:text-[#8BD8CE]">
                    {log.questionNumber}
                  </span>{' '}
                  {tr('changed from', 'बदला गया')}{' '}
                  <span className="font-mono font-semibold">{log.previousMarks}</span>{' '}
                  {tr('to', 'से')}{' '}
                  <span className="font-mono font-semibold">{log.newMarks}</span> — {log.reason}
                </div>
                <span className="text-[#637C80] dark:text-[#A2B9B8] tabular-nums">
                  {formatFirestoreDate(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
