import React, { useState } from 'react';
import { Trash2, Eye, FileDown, Search } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { deleteEvaluationRecord, formatFirestoreDate } from '../lib/firestoreService';
import type { EvaluationRecord } from '../shared/types';

interface EvaluationHistoryPageProps {
  evaluations: EvaluationRecord[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenReport: (evalId: string) => void;
  onDeleted: (evalId: string) => void;
}

export function EvaluationHistoryPage({
  evaluations,
  searchQuery,
  onSearchChange,
  onOpenReport,
  onDeleted,
}: EvaluationHistoryPageProps) {
  const { tr } = useLanguage();
  const { showToast } = useToast();
  const [typeFilter, setTypeFilter] = useState<'all' | 'subjective' | 'omr'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'needs_review' | 'completed'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = evaluations.filter((e) => {
    if (typeFilter !== 'all' && e.type !== typeFilter) return false;
    if (statusFilter !== 'all' && e.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const hay = `${e.examName} ${e.subject} ${e.board} ${e.className}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const handleDelete = async (id: string) => {
    try {
      await deleteEvaluationRecord(id);
      onDeleted(id);
      setConfirmDeleteId(null);
      showToast(tr('Evaluation deleted', 'मूल्यांकन हटाया गया'), 'info');
    } catch (err: any) {
      showToast(tr('Could not delete evaluation', 'मूल्यांकन हटाया नहीं जा सका'), 'error', err?.message);
    }
  };

  const handleDownloadJson = (ev: EvaluationRecord) => {
    const blob = new Blob([JSON.stringify(ev, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ev.examName.replace(/[^a-z0-9]/gi, '_')}_report.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-[#F5FAF9] dark:bg-[#0B272D]">
            {(['all', 'subjective', 'omr'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                  typeFilter === t
                    ? 'bg-white dark:bg-[#16434A] text-[#075B66] dark:text-[#8BD8CE] shadow-xs'
                    : 'text-[#637C80] dark:text-[#A2B9B8]'
                }`}
              >
                {t === 'omr' ? 'OMR' : t === 'subjective' ? tr('Subjective', 'सब्जेक्टिव') : tr('All', 'सभी')}
              </button>
            ))}
          </div>

          <div className="inline-flex p-1 rounded-xl bg-[#F5FAF9] dark:bg-[#0B272D]">
            {(['all', 'completed', 'needs_review'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                  statusFilter === s
                    ? 'bg-white dark:bg-[#16434A] text-[#075B66] dark:text-[#8BD8CE] shadow-xs'
                    : 'text-[#637C80] dark:text-[#A2B9B8]'
                }`}
              >
                {s === 'all'
                  ? tr('All Statuses', 'सभी स्थितियां')
                  : s === 'needs_review'
                  ? tr('Needs Review', 'समीक्षा आवश्यक')
                  : tr('Completed', 'पूर्ण')}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[#637C80] absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={tr('Filter by exam or subject...', 'परीक्षा या विषय से फ़िल्टर करें...')}
            className="w-full pl-9 pr-3 py-1.5 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-[#F5FAF9] dark:bg-[#0B272D]"
          />
        </div>
      </div>

      {/* Results List */}
      <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium">{tr('No matching evaluations found', 'कोई मिलता-जुलता मूल्यांकन नहीं मिला')}</p>
            <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1">
              {tr('Try adjusting your search or filter criteria.', 'अपनी खोज या फ़िल्टर बदलकर देखें।')}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#DCEBE9] dark:divide-[#245058]">
            {filtered.map((ev) => (
              <div
                key={ev.id}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F5FAF9]/60 dark:hover:bg-[#0B272D]/60 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenReport(ev.id)}
                      className="text-sm font-semibold text-[#075B66] dark:text-[#F0F7F6] hover:underline truncate text-left"
                    >
                      {ev.examName}
                    </button>
                    <span
                      className={`text-[11px] font-medium ${
                        ev.status === 'needs_review'
                          ? 'text-[#C88A1E] dark:text-[#F4C95D]'
                          : 'text-[#299D78] dark:text-[#55C99A]'
                      }`}
                    >
                      {ev.status === 'needs_review' ? tr('Needs Review', 'समीक्षा आवश्यक') : tr('Completed', 'पूर्ण')}
                    </span>
                  </div>
                  <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1">
                    {ev.subject} · {ev.board} · {ev.className} · {ev.type.toUpperCase()} ·{' '}
                    {formatFirestoreDate(ev.createdAt)}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right mr-2 tabular-nums">
                    <p className="font-mono text-sm font-bold text-[#087F8C] dark:text-[#8BD8CE]">
                      {ev.obtainedMarks}/{ev.maxMarks}
                    </p>
                    <p className="font-mono text-[11px] text-[#637C80] dark:text-[#A2B9B8]">
                      {ev.percentage}%
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenReport(ev.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E3F5F2] dark:bg-[#16434A] text-[#075B66] dark:text-[#8BD8CE] text-xs font-medium hover:opacity-90"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {tr('Report', 'रिपोर्ट')}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadJson(ev)}
                    aria-label={tr('Download report JSON', 'रिपोर्ट JSON डाउनलोड करें')}
                    className="p-2 rounded-lg border border-[#DCEBE9] dark:border-[#245058] text-[#637C80] dark:text-[#A2B9B8] hover:text-[#183238] dark:hover:text-[#F0F7F6]"
                  >
                    <FileDown className="w-4 h-4" />
                  </button>

                  {confirmDeleteId === ev.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDelete(ev.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#D96C64] text-white text-xs font-medium"
                      >
                        {tr('Confirm', 'पुष्टि करें')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 rounded-lg border border-[#DCEBE9] dark:border-[#245058] text-xs"
                      >
                        {tr('Cancel', 'रद्द करें')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(ev.id)}
                      aria-label={tr('Delete evaluation', 'मूल्यांकन हटाएं')}
                      className="p-2 rounded-lg text-[#D96C64] hover:bg-[#FFF5F4] dark:hover:bg-[#3A1F21]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
