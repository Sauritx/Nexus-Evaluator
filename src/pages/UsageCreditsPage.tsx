import React from 'react';
import { Gauge, Sparkles } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { UsageSummary } from '../shared/types';

export function UsageCreditsPage({ usage }: { usage: UsageSummary }) {
  const { tr } = useLanguage();
  const maxMb = Math.round(usage.limits.maxFileSizeBytes / (1024 * 1024));

  return (
    <div className="max-w-3xl space-y-6">
      <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-6 sm:p-7 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#075B66] dark:text-[#F0F7F6]">
              {tr('Completely Free & Unlimited Access', 'पूरी तरह निःशुल्क और असीमित एक्सेस')}
            </h2>
            <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1">
              {tr('Activity Period:', 'गतिविधि अवधि:')}{' '}
              <span className="font-mono">{usage.monthKey}</span> ·{' '}
              {tr('Zero monthly quotas or paywalls', 'कोई मासिक सीमा या शुल्क नहीं')}
            </p>
          </div>
          <Gauge className="w-6 h-6 text-[#087F8C] dark:text-[#8BD8CE]" />
        </div>

        <div className="grid sm:grid-cols-2 gap-5">
          <div className="rounded-xl bg-[#F5FAF9] dark:bg-[#0B272D] border border-[#DCEBE9] dark:border-[#245058] p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">
                {tr('Subjective Evaluations', 'सब्जेक्टिव मूल्यांकन')}
              </span>
              <span className="font-mono text-lg font-bold tabular-nums text-[#087F8C] dark:text-[#8BD8CE]">
                {usage.subjectiveUsed}
              </span>
            </div>
            <p className="text-xs text-[#299D78] dark:text-[#55C99A] font-medium">
              {tr('Unlimited · Free forever', 'असीमित · हमेशा निःशुल्क')}
            </p>
          </div>

          <div className="rounded-xl bg-[#F5FAF9] dark:bg-[#0B272D] border border-[#DCEBE9] dark:border-[#245058] p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">
                {tr('OMR Evaluations', 'OMR मूल्यांकन')}
              </span>
              <span className="font-mono text-lg font-bold tabular-nums text-[#087F8C] dark:text-[#8BD8CE]">
                {usage.omrUsed}
              </span>
            </div>
            <p className="text-xs text-[#299D78] dark:text-[#55C99A] font-medium">
              {tr('Unlimited · Free forever', 'असीमित · हमेशा निःशुल्क')}
            </p>
          </div>
        </div>

        <div className="border-t border-[#DCEBE9] dark:border-[#245058] pt-5">
          <h3 className="text-sm font-semibold mb-3">
            {tr('Upload Capabilities Per Evaluation', 'प्रति मूल्यांकन अपलोड क्षमता')}
          </h3>
          <div className="grid sm:grid-cols-3 gap-4 text-sm tabular-nums">
            <div className="rounded-xl border border-[#DCEBE9] dark:border-[#245058] p-3.5">
              <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">
                {tr('Subjective Max Pages', 'सब्जेक्टिव अधिकतम पेज')}
              </p>
              <p className="font-mono text-base font-bold mt-1">
                {usage.limits.maxSubjectivePages} {tr('pages', 'पेज')}
              </p>
            </div>
            <div className="rounded-xl border border-[#DCEBE9] dark:border-[#245058] p-3.5">
              <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">
                {tr('OMR Max Pages', 'OMR अधिकतम पेज')}
              </p>
              <p className="font-mono text-base font-bold mt-1">
                {usage.limits.maxOmrPages} {tr('pages', 'पेज')}
              </p>
            </div>
            <div className="rounded-xl border border-[#DCEBE9] dark:border-[#245058] p-3.5">
              <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">
                {tr('Max Per-File Size', 'प्रति फ़ाइल अधिकतम आकार')}
              </p>
              <p className="font-mono text-base font-bold mt-1">{maxMb} MB</p>
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-[#EFFAF6] dark:bg-[#143931] border border-[#299D78]/35 p-4 flex items-start gap-3">
          <Sparkles className="w-5 h-5 text-[#299D78] dark:text-[#55C99A] shrink-0 mt-0.5" />
          <p className="text-xs text-[#183238] dark:text-[#F0F7F6] leading-relaxed">
            {tr(
              'All subjective AI grading, custom OMR generation, and scanned OMR bubble evaluations are completely free with no monthly usage caps.',
              'सभी सब्जेक्टिव AI मूल्यांकन, कस्टम OMR शीट निर्माण और स्कैन की गई OMR शीट की जांच बिना किसी मासिक सीमा के पूरी तरह निःशुल्क हैं।'
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
