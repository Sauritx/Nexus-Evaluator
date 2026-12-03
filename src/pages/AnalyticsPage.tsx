import React from 'react';
import { TrendingUp } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { EvaluationRecord } from '../shared/types';

export function AnalyticsPage({ evaluations }: { evaluations: EvaluationRecord[] }) {
  const { tr } = useLanguage();

  if (evaluations.length === 0) {
    return (
      <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-12 text-center">
        <TrendingUp className="w-8 h-8 text-[#087F8C] dark:text-[#8BD8CE] mx-auto mb-3" />
        <h2 className="text-lg font-semibold">
          {tr('No performance analytics yet', 'अभी तक कोई प्रदर्शन विश्लेषण नहीं है')}
        </h2>
        <p className="text-sm text-[#637C80] dark:text-[#A2B9B8] mt-1">
          {tr(
            'Complete at least one subjective or OMR evaluation to unlock subject-wise progress insights.',
            'विषय-वार प्रगति विश्लेषण देखने के लिए कम से कम एक सब्जेक्टिव या OMR मूल्यांकन पूरा करें।'
          )}
        </p>
      </div>
    );
  }

  const bySubject = new Map<string, { count: number; totalPct: number; best: number }>();
  for (const ev of evaluations) {
    const key = ev.subject || 'General';
    const cur = bySubject.get(key) ?? { count: 0, totalPct: 0, best: 0 };
    cur.count += 1;
    cur.totalPct += ev.percentage;
    cur.best = Math.max(cur.best, ev.percentage);
    bySubject.set(key, cur);
  }

  const subjectRows = Array.from(bySubject.entries()).map(([subject, stats]) => ({
    subject,
    count: stats.count,
    avg: Math.round((stats.totalPct / stats.count) * 10) / 10,
    best: Math.round(stats.best * 10) / 10,
  }));

  const totals = evaluations.reduce(
    (acc, ev) => {
      acc.correct += ev.correctCount || 0;
      acc.partial += ev.partialCount || 0;
      acc.incorrect += ev.incorrectCount || 0;
      acc.skipped += ev.skippedCount || 0;
      return acc;
    },
    { correct: 0, partial: 0, incorrect: 0, skipped: 0 }
  );

  const totalQuestions = Math.max(
    1,
    totals.correct + totals.partial + totals.incorrect + totals.skipped
  );

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Subject-Wise Progress */}
        <div className="lg:col-span-7 rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[#075B66] dark:text-[#F0F7F6]">
              {tr('Subject-Wise Average Performance', 'विषय-वार औसत प्रदर्शन')}
            </h2>
            <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">
              {tr('Calculated across all evaluated subjective and OMR exams', 'सभी मूल्यांकित सब्जेक्टिव और OMR परीक्षाओं के आधार पर')}
            </p>
          </div>

          <div className="space-y-4">
            {subjectRows.map((row) => (
              <div key={row.subject} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">
                    {row.subject}{' '}
                    <span className="text-xs text-[#637C80] dark:text-[#A2B9B8]">
                      ({row.count} {row.count === 1 ? tr('exam', 'परीक्षा') : tr('exams', 'परीक्षाएं')})
                    </span>
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#087F8C] dark:text-[#8BD8CE]">
                    {tr('Avg', 'औसत')} {row.avg}% · {tr('Best', 'सर्वश्रेष्ठ')} {row.best}%
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#E3F5F2] dark:bg-[#0B272D] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#087F8C] dark:bg-[#25A6A0]"
                    style={{ width: `${Math.min(100, row.avg)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Question Outcomes Distribution */}
        <div className="lg:col-span-5 rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[#075B66] dark:text-[#F0F7F6]">
              {tr('Cumulative Question Outcomes', 'कुल प्रश्न परिणाम')}
            </h2>
            <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">
              {tr(
                `Accuracy breakdown across ${totalQuestions} evaluated questions`,
                `${totalQuestions} मूल्यांकित प्रश्नों का सटीकता विवरण`
              )}
            </p>
          </div>

          <div className="space-y-3 tabular-nums">
            {[
              {
                label: tr('Correct Answers', 'सही उत्तर'),
                count: totals.correct,
                color: 'bg-[#299D78] dark:bg-[#55C99A]',
              },
              {
                label: tr('Partially Correct', 'आंशिक सही'),
                count: totals.partial,
                color: 'bg-[#F4C95D]',
              },
              {
                label: tr('Incorrect Answers', 'गलत उत्तर'),
                count: totals.incorrect,
                color: 'bg-[#D96C64] dark:bg-[#F08A80]',
              },
              {
                label: tr('Skipped / Unmarked', 'छोड़े गए / अनुत्तरित'),
                count: totals.skipped,
                color: 'bg-[#94A3B8]',
              },
            ].map((item) => {
              const pct = Math.round((item.count / totalQuestions) * 100);
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex justify-between text-xs font-medium">
                    <span>{item.label}</span>
                    <span className="font-mono">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F5FAF9] dark:bg-[#0B272D] overflow-hidden">
                    <div className={`h-full rounded-full ${item.color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
