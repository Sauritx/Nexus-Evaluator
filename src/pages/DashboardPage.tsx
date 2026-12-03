import React from 'react';
import {
  FilePlus2,
  ScanLine,
  Grid2x2Plus,
  ArrowRight,
  Lightbulb,
  BookOpen,
} from 'lucide-react';
import type { AppRoute } from '../components/AppShell';
import { useLanguage } from '../contexts/LanguageContext';
import type { EvaluationRecord, UsageSummary, UserProfile } from '../shared/types';
import { formatFirestoreDate } from '../lib/firestoreService';

interface DashboardPageProps {
  profile: UserProfile | null;
  evaluations: EvaluationRecord[];
  usage: UsageSummary;
  loading: boolean;
  onNavigate: (route: AppRoute, evalId?: string) => void;
}

export function DashboardPage({
  profile,
  evaluations,
  usage,
  loading,
  onNavigate,
}: DashboardPageProps) {
  const { tr } = useLanguage();
  const totalCount = evaluations.length;
  const avgScore =
    totalCount > 0
      ? Math.round(
          (evaluations.reduce((sum, e) => sum + (e.percentage || 0), 0) / totalCount) * 10
        ) / 10
      : 0;

  const monthlyTotal = usage.subjectiveUsed + usage.omrUsed;

  // Trend chart data (last 8 evaluations chronological)
  const chartPoints = [...evaluations]
    .slice(0, 8)
    .reverse()
    .map((e, i) => ({
      index: i,
      label: e.subject.slice(0, 8),
      score: Math.round(e.percentage),
      examName: e.examName,
    }));

  // Derive real insight from user's evaluations
  const flaggedTotal = evaluations.reduce((sum, e) => sum + (e.flaggedCount || 0), 0);
  const lowestArea = evaluations
    .flatMap((e) => e.areasForImprovement || [])
    .find((s) => Boolean(s));

  const greetingName = profile?.displayName?.split(' ')[0] || tr('there', 'मित्र');

  return (
    <div className="space-y-6">
      {/* Welcome Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#075B66] dark:text-[#F0F7F6]">
            {tr(`Welcome back, ${greetingName}`, `वापसी पर स्वागत है, ${greetingName}`)}
          </h2>
          <p className="text-sm text-[#637C80] dark:text-[#A2B9B8] mt-0.5">
            {profile?.defaultBoard || 'CBSE'} · {profile?.defaultClass || 'Class 10'} {tr('Workspace', 'कार्यक्षेत्र')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('new-evaluation')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#087F8C] hover:bg-[#075B66] dark:bg-[#25A6A0] dark:hover:bg-[#1E8D88] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <FilePlus2 className="w-4 h-4" />
          {tr('New Evaluation', 'नया मूल्यांकन')}
        </button>
      </div>

      {/* 4-Column Statistics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-5">
          <p className="text-xs font-medium text-[#637C80] dark:text-[#A2B9B8]">
            {tr('Total Evaluations', 'कुल मूल्यांकन')}
          </p>
          <p className="text-2xl font-bold text-[#183238] dark:text-[#F0F7F6] mt-1.5 tabular-nums">
            {loading ? '—' : totalCount}
          </p>
          <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1 tabular-nums">
            {evaluations.filter((e) => e.type === 'subjective').length} {tr('subjective', 'सब्जेक्टिव')} ·{' '}
            {evaluations.filter((e) => e.type === 'omr').length} OMR
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-5">
          <p className="text-xs font-medium text-[#637C80] dark:text-[#A2B9B8]">
            {tr('Average Score', 'औसत अंक')}
          </p>
          <p className="text-2xl font-bold text-[#087F8C] dark:text-[#8BD8CE] mt-1.5 tabular-nums">
            {loading ? '—' : totalCount > 0 ? `${avgScore}%` : tr('N/A', 'उपलब्ध नहीं')}
          </p>
          <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1">
            {tr('Across evaluated papers', 'मूल्यांकित पेपरों के आधार पर')}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-5">
          <p className="text-xs font-medium text-[#637C80] dark:text-[#A2B9B8]">
            {tr("This Month's Activity", 'इस महीने की गतिविधि')}
          </p>
          <p className="text-2xl font-bold text-[#183238] dark:text-[#F0F7F6] mt-1.5 tabular-nums">
            {monthlyTotal}
          </p>
          <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1 tabular-nums">
            {usage.subjectiveUsed} {tr('subjective', 'सब्जेक्टिव')} · {usage.omrUsed} OMR
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-5">
          <p className="text-xs font-medium text-[#637C80] dark:text-[#A2B9B8]">
            {tr('Access Plan', 'एक्सेस प्लान')}
          </p>
          <p className="text-2xl font-bold text-[#299D78] dark:text-[#55C99A] mt-1.5">
            {tr('Free', 'निःशुल्क')}
          </p>
          <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1">
            {tr('Unlimited evaluations', 'असीमित मूल्यांकन')}
          </p>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('new-evaluation')}
          className="text-left rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] hover:border-[#087F8C] dark:hover:border-[#25A6A0] p-5 transition-colors group"
        >
          <div className="flex items-center justify-between">
            <span className="w-10 h-10 rounded-xl bg-[#E3F5F2] dark:bg-[#16434A] flex items-center justify-center text-[#087F8C] dark:text-[#8BD8CE]">
              <FilePlus2 className="w-5 h-5" />
            </span>
            <ArrowRight className="w-4 h-4 text-[#637C80] group-hover:text-[#087F8C] dark:text-[#A2B9B8] dark:group-hover:text-[#8BD8CE] transition-colors" />
          </div>
          <h3 className="text-sm font-semibold mt-3">
            {tr('Evaluate Answer Sheet', 'उत्तर पुस्तिका का मूल्यांकन करें')}
          </h3>
          <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1">
            {tr(
              'Upload question paper, student answers, and optional marking scheme.',
              'प्रश्न पत्र, छात्र के उत्तर और वैकल्पिक अंक योजना अपलोड करें।'
            )}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('omr-evaluation')}
          className="text-left rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] hover:border-[#087F8C] dark:hover:border-[#25A6A0] p-5 transition-colors group"
        >
          <div className="flex items-center justify-between">
            <span className="w-10 h-10 rounded-xl bg-[#E3F5F2] dark:bg-[#16434A] flex items-center justify-center text-[#087F8C] dark:text-[#8BD8CE]">
              <ScanLine className="w-5 h-5" />
            </span>
            <ArrowRight className="w-4 h-4 text-[#637C80] group-hover:text-[#087F8C] dark:text-[#A2B9B8] dark:group-hover:text-[#8BD8CE] transition-colors" />
          </div>
          <h3 className="text-sm font-semibold mt-3">
            {tr('Evaluate OMR Sheet', 'OMR शीट का मूल्यांकन करें')}
          </h3>
          <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1">
            {tr(
              'Scan existing or custom OMR sheets with bubble ambiguity detection.',
              'अस्पष्ट गोलों की पहचान के साथ मौजूदा या कस्टम OMR शीट स्कैन करें।'
            )}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('omr-generator')}
          className="text-left rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] hover:border-[#087F8C] dark:hover:border-[#25A6A0] p-5 transition-colors group"
        >
          <div className="flex items-center justify-between">
            <span className="w-10 h-10 rounded-xl bg-[#E3F5F2] dark:bg-[#16434A] flex items-center justify-center text-[#087F8C] dark:text-[#8BD8CE]">
              <Grid2x2Plus className="w-5 h-5" />
            </span>
            <ArrowRight className="w-4 h-4 text-[#637C80] group-hover:text-[#087F8C] dark:text-[#A2B9B8] dark:group-hover:text-[#8BD8CE] transition-colors" />
          </div>
          <h3 className="text-sm font-semibold mt-3">
            {tr('Generate OMR Sheet', 'OMR शीट बनाएं')}
          </h3>
          <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1">
            {tr(
              'Create printable sheets with alignment markers and answer keys.',
              'एलाइनमेंट मार्क और उत्तर कुंजी के साथ प्रिंटेबल OMR शीट तैयार करें।'
            )}
          </p>
        </button>
      </div>

      {/* Performance Overview + Warm AI Insights */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-[#183238] dark:text-[#F0F7F6]">
                {tr('Score Trend Overview', 'अंक प्रवृत्ति अवलोकन')}
              </h3>
              <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">
                {tr('Percentage trajectory across your recent evaluations', 'आपके हालिया मूल्यांकनों का प्रतिशत रुझान')}
              </p>
            </div>
            {totalCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="text-xs font-medium text-[#087F8C] dark:text-[#8BD8CE] hover:underline"
              >
                {tr('Full Analytics', 'पूरा विश्लेषण')}
              </button>
            )}
          </div>

          {chartPoints.length === 0 ? (
            <div className="h-48 flex flex-col items-center justify-center text-center border border-dashed border-[#DCEBE9] dark:border-[#245058] rounded-xl p-4">
              <BookOpen className="w-6 h-6 text-[#087F8C] dark:text-[#8BD8CE] mb-2" />
              <p className="text-sm font-medium">{tr('No evaluation scores recorded yet', 'अभी तक कोई मूल्यांकन अंक दर्ज नहीं है')}</p>
              <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1">
                {tr(
                  'Complete your first subjective or OMR evaluation to plot your progress trend.',
                  'अपनी प्रगति का ग्राफ देखने के लिए पहला सब्जेक्टिव या OMR मूल्यांकन पूरा करें।'
                )}
              </p>
            </div>
          ) : (
            <div className="h-52 w-full">
              <svg viewBox="0 0 600 180" className="w-full h-full overflow-visible">
                {[0, 25, 50, 75, 100].map((val) => {
                  const y = 150 - (val / 100) * 130;
                  return (
                    <g key={val}>
                      <line
                        x1="40"
                        y1={y}
                        x2="580"
                        y2={y}
                        className="stroke-[#E3F0EE] dark:stroke-[#245058]"
                        strokeWidth="1"
                      />
                      <text
                        x="32"
                        y={y + 4}
                        textAnchor="end"
                        className="fill-[#637C80] dark:fill-[#A2B9B8] text-[10px] font-mono"
                      >
                        {val}%
                      </text>
                    </g>
                  );
                })}

                {chartPoints.length > 1 && (
                  <polyline
                    fill="none"
                    className="stroke-[#087F8C] dark:stroke-[#25A6A0]"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={chartPoints
                      .map((p, idx) => {
                        const x = 60 + (idx / (chartPoints.length - 1)) * 500;
                        const y = 150 - (p.score / 100) * 130;
                        return `${x},${y}`;
                      })
                      .join(' ')}
                  />
                )}

                {chartPoints.map((p, idx) => {
                  const x =
                    chartPoints.length === 1
                      ? 300
                      : 60 + (idx / (chartPoints.length - 1)) * 500;
                  const y = 150 - (p.score / 100) * 130;
                  return (
                    <g key={`${p.examName}-${idx}`}>
                      <circle
                        cx={x}
                        cy={y}
                        r="5"
                        className="fill-[#F4C95D] stroke-[#075B66] dark:stroke-[#071D22]"
                        strokeWidth="2"
                      />
                      <text
                        x={x}
                        y="172"
                        textAnchor="middle"
                        className="fill-[#637C80] dark:fill-[#A2B9B8] text-[10px]"
                      >
                        {p.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        {/* Warm Sunlight AI Insights Card */}
        <div className="lg:col-span-4 rounded-2xl border border-[#F4C95D]/50 bg-[#FFF8E7] dark:bg-[#3B3320] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-[#8C6812] dark:text-[#F4C95D] mb-3">
              <Lightbulb className="w-5 h-5" />
              <h3 className="text-sm font-semibold">{tr('Evaluation Insights', 'मूल्यांकन अंतर्दृष्टि')}</h3>
            </div>
            {totalCount === 0 ? (
              <p className="text-sm text-[#183238] dark:text-[#F0F7F6] leading-relaxed">
                {tr(
                  'Start with a sample CBSE or BSEB paper to see question-wise rubric analysis, handwriting confidence flags, and conceptual improvement notes.',
                  'प्रश्न-वार विश्लेषण, लिखावट समीक्षा ध्वज और सुधार सुझाव देखने के लिए CBSE या BSEB पेपर से शुरुआत करें।'
                )}
              </p>
            ) : (
              <div className="space-y-3 text-sm text-[#183238] dark:text-[#F0F7F6]">
                <p className="leading-relaxed">
                  {tr('Across ', 'कुल ')}
                  <span className="font-semibold tabular-nums">{totalCount}</span>{' '}
                  {tr('evaluations, your current average stands at ', 'मूल्यांकनों में आपका औसत स्कोर ')}{' '}
                  <span className="font-semibold tabular-nums">{avgScore}%</span>
                  {tr('.', ' है।')}
                </p>
                {flaggedTotal > 0 && (
                  <p className="text-xs text-[#637C80] dark:text-[#E5D7B2] leading-relaxed">
                    {tr(
                      `${flaggedTotal} question(s) are currently flagged for manual verification due to ambiguous markings or uncertain handwriting.`,
                      `${flaggedTotal} प्रश्न अस्पष्ट चिह्नों या लिखावट के कारण मैन्युअल सत्यापन हेतु चिह्नित हैं।`
                    )}
                  </p>
                )}
                {lowestArea && (
                  <p className="text-xs text-[#637C80] dark:text-[#E5D7B2] leading-relaxed">
                    {tr('Recent focus area:', 'हालिया सुधार क्षेत्र:')} {lowestArea}
                  </p>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('usage')}
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#075B66] dark:text-[#F4C95D] hover:underline"
          >
            {tr('View Usage & Access Details', 'उपयोग और एक्सेस विवरण देखें')}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Recent Evaluations */}
      <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DCEBE9] dark:border-[#245058] flex items-center justify-between">
          <h3 className="text-base font-semibold">{tr('Recent Evaluations', 'हाल के मूल्यांकन')}</h3>
          {totalCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-[#087F8C] dark:text-[#8BD8CE] hover:underline"
            >
              {tr('View All History', 'पूरा इतिहास देखें')}
            </button>
          )}
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-12 rounded-xl bg-[#F5FAF9] dark:bg-[#0B272D] animate-pulse"
              />
            ))}
          </div>
        ) : evaluations.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-[#183238] dark:text-[#F0F7F6]">
              {tr('No evaluations yet', 'अभी तक कोई मूल्यांकन नहीं')}
            </p>
            <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1 mb-4">
              {tr(
                'Upload your first question paper and answer sheet or scan an OMR sheet.',
                'अपना पहला प्रश्न पत्र और उत्तर पुस्तिका अपलोड करें या OMR शीट स्कैन करें।'
              )}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('new-evaluation')}
              className="px-4 py-2 rounded-xl bg-[#087F8C] hover:bg-[#075B66] dark:bg-[#25A6A0] text-white text-xs font-medium transition-colors"
            >
              {tr('Start First Evaluation', 'पहला मूल्यांकन शुरू करें')}
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#DCEBE9] dark:border-[#245058] text-xs font-medium text-[#637C80] dark:text-[#A2B9B8]">
                    <th className="py-3 px-6">{tr('Examination', 'परीक्षा')}</th>
                    <th className="py-3 px-4">{tr('Subject & Board', 'विषय और बोर्ड')}</th>
                    <th className="py-3 px-4">{tr('Type', 'प्रकार')}</th>
                    <th className="py-3 px-4">{tr('Date', 'तिथि')}</th>
                    <th className="py-3 px-4 text-right">{tr('Score', 'अंक')}</th>
                    <th className="py-3 px-6 text-right">{tr('Status', 'स्थिति')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCEBE9] dark:divide-[#245058] text-sm">
                  {evaluations.slice(0, 6).map((ev) => (
                    <tr
                      key={ev.id}
                      onClick={() => onNavigate('report', ev.id)}
                      className="hover:bg-[#F5FAF9] dark:hover:bg-[#0B272D] cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-6 font-medium text-[#183238] dark:text-[#F0F7F6]">
                        {ev.examName}
                      </td>
                      <td className="py-3.5 px-4 text-[#637C80] dark:text-[#A2B9B8]">
                        {ev.subject} · {ev.board}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono uppercase text-[#087F8C] dark:text-[#8BD8CE]">
                        {ev.type}
                      </td>
                      <td className="py-3.5 px-4 text-[#637C80] dark:text-[#A2B9B8] tabular-nums">
                        {formatFirestoreDate(ev.createdAt)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums">
                        {ev.obtainedMarks}/{ev.maxMarks} ({ev.percentage}%)
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <span
                          className={`text-xs font-medium ${
                            ev.status === 'needs_review'
                              ? 'text-[#C88A1E] dark:text-[#F4C95D]'
                              : 'text-[#299D78] dark:text-[#55C99A]'
                          }`}
                        >
                          {ev.status === 'needs_review' ? tr('Needs Review', 'समीक्षा आवश्यक') : tr('Completed', 'पूर्ण')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#DCEBE9] dark:divide-[#245058]">
              {evaluations.slice(0, 6).map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onNavigate('report', ev.id)}
                  className="w-full text-left p-4 hover:bg-[#F5FAF9] dark:hover:bg-[#0B272D] transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold">{ev.examName}</p>
                    <span className="font-mono text-xs font-semibold text-[#087F8C] dark:text-[#8BD8CE] tabular-nums shrink-0">
                      {ev.obtainedMarks}/{ev.maxMarks}
                    </span>
                  </div>
                  <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1">
                    {ev.subject} · {ev.board} · {ev.type.toUpperCase()} ·{' '}
                    {formatFirestoreDate(ev.createdAt)}
                  </p>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
