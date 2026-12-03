import React from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  FileCheck2,
  Grid2x2,
  Layers,
  ScanLine,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { GlobalFooter } from '../components/GlobalFooter';
import { LanguageQuickToggle, ThemeQuickToggle } from '../components/QuickControls';
import { useLanguage } from '../contexts/LanguageContext';

interface LandingPageProps {
  onGetStarted: () => void;
  onLogin: () => void;
}

export function LandingPage({ onGetStarted, onLogin }: LandingPageProps) {
  const { tr } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-[#F5FAF9] dark:bg-[#071D22] text-[#183238] dark:text-[#F0F7F6]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-[#071D22]/90 backdrop-blur-md border-b border-[#DCEBE9] dark:border-[#245058]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <a href="#top" className="whitespace-nowrap shrink-0">
            <BrandLogo />
          </a>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#637C80] dark:text-[#A2B9B8]">
            <a
              href="#how-it-works"
              className="hover:text-[#087F8C] dark:hover:text-[#8BD8CE] transition-colors whitespace-nowrap shrink-0"
            >
              {tr('How It Works', 'कैसे काम करता है')}
            </a>
            <a
              href="#subjective"
              className="hover:text-[#087F8C] dark:hover:text-[#8BD8CE] transition-colors whitespace-nowrap shrink-0"
            >
              {tr('Subjective AI', 'सब्जेक्टिव AI')}
            </a>
            <a
              href="#omr"
              className="hover:text-[#087F8C] dark:hover:text-[#8BD8CE] transition-colors whitespace-nowrap shrink-0"
            >
              {tr('OMR Suite', 'OMR सूट')}
            </a>
            <a
              href="#boards"
              className="hover:text-[#087F8C] dark:hover:text-[#8BD8CE] transition-colors whitespace-nowrap shrink-0"
            >
              {tr('Boards', 'बोर्ड')}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeQuickToggle compact />
            <LanguageQuickToggle />
            <button
              type="button"
              onClick={onGetStarted}
              className="px-3.5 sm:px-4 py-2 rounded-lg bg-[#087F8C] hover:bg-[#075B66] dark:bg-[#25A6A0] dark:hover:bg-[#1E8D88] text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              {tr('Start Evaluating', 'मूल्यांकन शुरू करें')}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]">
          {/* Subtle Oceanic + Warm Sunlight Atmosphere */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-[480px] h-[480px] rounded-full bg-[#B9E6DF]/40 dark:bg-[#25A6A0]/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/3 w-[340px] h-[220px] rounded-full bg-[#F4C95D]/20 dark:bg-[#F4C95D]/10 blur-3xl"
          />

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <p className="text-sm font-medium text-[#087F8C] dark:text-[#8BD8CE]">
                {tr('Smarter Evaluation · Clearer Progress', 'स्मार्ट मूल्यांकन · स्पष्ट प्रगति')}
              </p>

              <h1 className="text-[clamp(2.25rem,4vw,3.5rem)] font-bold tracking-tight text-[#075B66] dark:text-[#F0F7F6] leading-[1.12] [text-wrap:balance]">
                {tr('Your Answers. Evaluated Intelligently.', 'आपके उत्तर। समझदारी से मूल्यांकित।')}
              </h1>

              <p className="text-base sm:text-lg text-[#637C80] dark:text-[#A2B9B8] leading-relaxed max-w-xl">
                {tr(
                  'Upload your question paper and answer sheet. Get transparent, question-wise AI evaluation with detailed feedback and performance insights.',
                  'अपना प्रश्न पत्र और उत्तर पुस्तिका अपलोड करें। विस्तृत फीडबैक और प्रदर्शन विश्लेषण के साथ पारदर्शी, प्रश्न-वार AI मूल्यांकन प्राप्त करें।'
                )}
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#087F8C] hover:bg-[#075B66] dark:bg-[#25A6A0] dark:hover:bg-[#1E8D88] text-white font-medium text-sm transition-colors whitespace-nowrap"
                >
                  {tr('Start Evaluating', 'मूल्यांकन शुरू करें')}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#087F8C]/30 dark:border-[#8BD8CE]/30 bg-white dark:bg-[#10343B] text-[#075B66] dark:text-[#F0F7F6] hover:bg-[#F5FAF9] dark:hover:bg-[#16434A] font-medium text-sm transition-colors whitespace-nowrap"
                >
                  {tr('Explore Features', 'विशेषताएं देखें')}
                </a>
                <button
                  type="button"
                  onClick={onLogin}
                  className="px-3 py-2 text-sm font-medium text-[#277F9B] dark:text-[#8BD8CE] hover:underline whitespace-nowrap"
                >
                  {tr('Sign in', 'साइन इन करें')}
                </button>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#637C80] dark:text-[#A2B9B8]">
                <span>{tr('CBSE & BSEB Focus', 'CBSE और BSEB केंद्रित')}</span>
                <span aria-hidden="true">·</span>
                <span>{tr('Classes 9–12 & College', 'कक्षा 9–12 और कॉलेज')}</span>
                <span aria-hidden="true">·</span>
                <span>{tr('Subjective + OMR Grading', 'सब्जेक्टिव + OMR मूल्यांकन')}</span>
              </div>
            </div>

            {/* Product Dashboard Preview Hero Visual */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-[#F5FAF9] dark:bg-[#10343B] p-4 sm:p-5 shadow-md">
                <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-[#DCEBE9] dark:border-[#245058]">
                  <div>
                    <p className="text-xs font-medium text-[#637C80] dark:text-[#A2B9B8]">
                      {tr('CBSE Class 12 · Physics Half-Yearly', 'CBSE कक्षा 12 · भौतिक विज्ञान अर्धवार्षिक')}
                    </p>
                    <p className="text-sm font-semibold text-[#183238] dark:text-[#F0F7F6] mt-0.5">
                      {tr('Evaluation Report Preview', 'मूल्यांकन रिपोर्ट पूर्वावलोकन')}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="text-xl font-bold text-[#087F8C] dark:text-[#8BD8CE]">
                      61.5 <span className="text-xs font-normal text-[#637C80] dark:text-[#A2B9B8]">/ 70</span>
                    </p>
                    <p className="text-xs font-medium text-[#299D78] dark:text-[#55C99A]">
                      {tr('87.9% · 1 item flagged', '87.9% · 1 प्रश्न समीक्षा हेतु चिह्नित')}
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="rounded-xl bg-white dark:bg-[#0B272D] border border-[#DCEBE9] dark:border-[#245058] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#075B66] dark:text-[#8BD8CE]">
                        {tr("Q4(a) · Gauss's Law Derivation", 'प्र.4(a) · गॉस का नियम निगमन')}
                      </span>
                      <span className="font-mono text-xs font-semibold text-[#299D78] dark:text-[#55C99A] tabular-nums">
                        {tr('3.0 / 3.0 · Correct', '3.0 / 3.0 · सही')}
                      </span>
                    </div>
                    <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1.5 leading-relaxed">
                      {tr(
                        'Closed Gaussian surface flux integral and enclosed charge relation verified against official marking scheme.',
                        'आधिकारिक अंक योजना के अनुसार बंद गौसियन सतह फ्लक्स समाकलन और परिबद्ध आवेश संबंध सत्यापित।'
                      )}
                    </p>
                  </div>

                  <div className="rounded-xl bg-white dark:bg-[#0B272D] border border-[#DCEBE9] dark:border-[#245058] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#075B66] dark:text-[#8BD8CE]">
                        {tr('Q7 · Wheatstone Bridge Balance', 'प्र.7 · व्हीटस्टोन सेतु संतुलन')}
                      </span>
                      <span className="font-mono text-xs font-semibold text-[#C88A1E] dark:text-[#F4C95D] tabular-nums">
                        {tr('2.0 / 3.0 · Partial', '2.0 / 3.0 · आंशिक')}
                      </span>
                    </div>
                    <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1.5 leading-relaxed">
                      {tr(
                        'Kirchhoff loop equation is valid; 1 mark deducted for missing galvanometer null-deflection condition.',
                        'किरचॉफ लूप समीकरण सही है; गैल्वेनोमीटर शून्य-विक्षेप शर्त न लिखने पर 1 अंक काटा गया।'
                      )}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#FFF8E7] dark:bg-[#3B3320] border border-[#F4C95D]/40 p-3 flex items-center justify-between gap-3">
                    <p className="text-xs font-medium text-[#183238] dark:text-[#F4C95D]">
                      {tr(
                        'Source Verified: Uploaded CBSE Official Marking Scheme',
                        'स्रोत सत्यापित: अपलोड की गई CBSE आधिकारिक अंक योजना'
                      )}
                    </p>
                    <span className="text-xs font-mono text-[#075B66] dark:text-[#F0F7F6] shrink-0">
                      {tr('Override Ready', 'सुधार उपलब्ध')}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 1. How It Works */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#075B66] dark:text-[#F0F7F6]">
              {tr('01. How Nexus Evaluator Works', '01. नेक्सस इवैल्यूएटर कैसे काम करता है')}
            </h2>
            <p className="text-sm sm:text-base text-[#637C80] dark:text-[#A2B9B8] mt-2 leading-relaxed">
              {tr(
                'A transparent, structured workflow from paper upload to verified marks—built for students, teachers, and coaching institutes.',
                'पेपर अपलोड से लेकर सत्यापित अंकों तक एक पारदर्शी और व्यवस्थित कार्यप्रवाह—छात्रों, शिक्षकों और कोचिंग संस्थानों के लिए निर्मित।'
              )}
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                step: '01',
                title: tr('Upload Examination Papers', 'परीक्षा पत्र अपलोड करें'),
                desc: tr(
                  'Attach your question paper, handwritten or typed answer sheet, and optional official marking scheme or reference notes (PDF, JPG, PNG).',
                  'अपना प्रश्न पत्र, हस्तलिखित या टाइप की गई उत्तर पुस्तिका, और वैकल्पिक आधिकारिक अंक योजना या संदर्भ नोट्स (PDF, JPG, PNG) संलग्न करें।'
                ),
              },
              {
                step: '02',
                title: tr('Rubric & Vision Analysis', 'रूब्रिक और विज़न विश्लेषण'),
                desc: tr(
                  'Questions and sub-questions are mapped to student answers regardless of order, while OMR scans detect filled, blank, and ambiguous bubbles.',
                  'प्रश्नों और उप-प्रश्नों को किसी भी क्रम में छात्र के उत्तरों से मिलाया जाता है, जबकि OMR स्कैन भरे, खाली और अस्पष्ट गोलों की पहचान करता है।'
                ),
              },
              {
                step: '03',
                title: tr('Review, Override & Export', 'समीक्षा, सुधार और निर्यात'),
                desc: tr(
                  'Inspect transparent explanations per question, adjust marks manually with an audit trail, and print or save a clean report.',
                  'प्रत्येक प्रश्न के लिए पारदर्शी स्पष्टीकरण देखें, ऑडिट लॉग के साथ अंक मैन्युअल रूप से बदलें, और साफ रिपोर्ट प्रिंट या सेव करें।'
                ),
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-6"
              >
                <span className="font-mono text-xs font-semibold text-[#087F8C] dark:text-[#8BD8CE]">
                  {tr(`STEP ${item.step}`, `चरण ${item.step}`)}
                </span>
                <h3 className="text-lg font-semibold text-[#183238] dark:text-[#F0F7F6] mt-2">
                  {item.title}
                </h3>
                <p className="text-sm text-[#637C80] dark:text-[#A2B9B8] mt-2 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 2. Subjective & 3. OMR Asymmetric Split */}
        <section className="border-y border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 grid lg:grid-cols-2 gap-8">
            <div
              id="subjective"
              className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-[#F5FAF9] dark:bg-[#10343B] p-7 space-y-4"
            >
              <div className="w-10 h-10 rounded-xl bg-[#E3F5F2] dark:bg-[#16434A] flex items-center justify-center text-[#087F8C] dark:text-[#8BD8CE]">
                <BookOpenCheck className="w-5 h-5" />
              </div>
              <h2 className="text-2xl font-bold text-[#075B66] dark:text-[#F0F7F6]">
                {tr('02. Subjective Answer Evaluation', '02. सब्जेक्टिव उत्तर मूल्यांकन')}
              </h2>
              <p className="text-sm text-[#637C80] dark:text-[#A2B9B8] leading-relaxed">
                {tr(
                  'Evaluates conceptual depth rather than keyword matching—accepting valid alternative wording and strictly separating skipped answers from attempted zero-mark responses.',
                  'केवल कीवर्ड मिलान के बजाय अवधारणात्मक गहराई का मूल्यांकन करता है—मान्य वैकल्पिक शब्दों को स्वीकार करता है और छोड़े गए उत्तरों को शून्य अंक वाले प्रयासों से अलग पहचानता है।'
                )}
              </p>
              <ul className="space-y-2.5 pt-1 text-sm text-[#183238] dark:text-[#F0F7F6]">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#299D78] dark:text-[#55C99A] shrink-0 mt-0.5" />
                  <span>
                    {tr(
                      'Prioritizes uploaded official marking schemes & teacher reference keys',
                      'अपलोड की गई आधिकारिक अंक योजनाओं और शिक्षक संदर्भ उत्तरों को प्राथमिकता देता है'
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#299D78] dark:text-[#55C99A] shrink-0 mt-0.5" />
                  <span>
                    {tr(
                      'Flags uncertain handwriting for manual educator verification',
                      'अस्पष्ट लिखावट को शिक्षक द्वारा मैन्युअल सत्यापन के लिए चिह्नित करता है'
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#299D78] dark:text-[#55C99A] shrink-0 mt-0.5" />
                  <span>
                    {tr(
                      'Deterministic backend validation ensures marks never exceed question limits',
                      'बैकएंड सत्यापन सुनिश्चित करता है कि अंक कभी प्रश्न की अधिकतम सीमा से अधिक न हों'
                    )}
                  </span>
                </li>
              </ul>
            </div>

            <div
              id="omr"
              className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-[#F5FAF9] dark:bg-[#10343B] p-7 space-y-4"
            >
              <div className="w-10 h-10 rounded-xl bg-[#E3F5F2] dark:bg-[#16434A] flex items-center justify-center text-[#087F8C] dark:text-[#8BD8CE]">
                <ScanLine className="w-5 h-5" />
              </div>
              <h2 className="text-2xl font-bold text-[#075B66] dark:text-[#F0F7F6]">
                {tr('03. OMR Evaluation & Sheet Generator', '03. OMR मूल्यांकन और शीट जनरेटर')}
              </h2>
              <p className="text-sm text-[#637C80] dark:text-[#A2B9B8] leading-relaxed">
                {tr(
                  'Evaluate existing scanned OMR sheets or generate custom printable sheets with corner fiducial alignment markers, unique sheet codes, and configurable answer keys.',
                  'मौजूदा स्कैन की गई OMR शीट का मूल्यांकन करें या कोने के एलाइनमेंट मार्क, यूनिक शीट कोड और कस्टम उत्तर कुंजी के साथ प्रिंट करने योग्य OMR शीट बनाएं।'
                )}
              </p>
              <ul className="space-y-2.5 pt-1 text-sm text-[#183238] dark:text-[#F0F7F6]">
                <li className="flex items-start gap-2.5">
                  <Grid2x2 className="w-4 h-4 text-[#087F8C] dark:text-[#8BD8CE] shrink-0 mt-0.5" />
                  <span>
                    {tr(
                      'Configurable 5–100 questions, 4 or 5 options, positive & negative marking',
                      '5–100 प्रश्न, 4 या 5 विकल्प, तथा सकारात्मक व नकारात्मक अंकन की सुविधा'
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Grid2x2 className="w-4 h-4 text-[#087F8C] dark:text-[#8BD8CE] shrink-0 mt-0.5" />
                  <span>
                    {tr(
                      'Pixel-level bubble ink detection with visual overlay verification',
                      'विजुअल ओवरले सत्यापन के साथ पिक्सेल-स्तरीय गोला स्याही पहचान'
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Grid2x2 className="w-4 h-4 text-[#087F8C] dark:text-[#8BD8CE] shrink-0 mt-0.5" />
                  <span>
                    {tr(
                      'Never silently guesses faint, smudged, or double-marked bubbles',
                      'हल्के, धुंधले या दोहरे चिह्नित गोलों का कभी चुपचाप अनुमान नहीं लगाता'
                    )}
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* 4. Detailed Reports & 5. Supported Boards */}
        <section id="boards" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-12">
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-7">
              <div className="flex items-center gap-3 mb-3">
                <FileCheck2 className="w-5 h-5 text-[#087F8C] dark:text-[#8BD8CE]" />
                <h2 className="text-xl font-bold text-[#075B66] dark:text-[#F0F7F6]">
                  {tr('04. Detailed Question-Wise Reports', '04. विस्तृत प्रश्न-वार रिपोर्ट')}
                </h2>
              </div>
              <p className="text-sm text-[#637C80] dark:text-[#A2B9B8] leading-relaxed mb-5">
                {tr(
                  'Every evaluation produces an auditable academic breakdown with total marks, percentage, expected answer points, conceptual feedback, weak areas, and one-click printable PDF export.',
                  'प्रत्येक मूल्यांकन कुल अंक, प्रतिशत, अपेक्षित उत्तर बिंदु, अवधारणात्मक फीडबैक, कमजोर क्षेत्र और एक-क्लिक प्रिंटेबल PDF निर्यात के साथ स्पष्ट रिपोर्ट तैयार करता है।'
                )}
              </p>
              <div className="grid sm:grid-cols-3 gap-4 border-t border-[#DCEBE9] dark:border-[#245058] pt-5">
                <div>
                  <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">
                    {tr('Evidence Transparency', 'साक्ष्य पारदर्शिता')}
                  </p>
                  <p className="text-sm font-semibold text-[#183238] dark:text-[#F0F7F6] mt-0.5">
                    {tr('Explicit Source Attribution', 'स्पष्ट स्रोत उल्लेख')}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">
                    {tr('Educator Control', 'शिक्षक नियंत्रण')}
                  </p>
                  <p className="text-sm font-semibold text-[#183238] dark:text-[#F0F7F6] mt-0.5">
                    {tr('Manual Override & Audit Log', 'मैन्युअल सुधार और ऑडिट लॉग')}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">
                    {tr('Export Ready', 'निर्यात तैयार')}
                  </p>
                  <p className="text-sm font-semibold text-[#183238] dark:text-[#F0F7F6] mt-0.5">
                    {tr('Clean Print & PDF Output', 'साफ प्रिंट और PDF आउटपुट')}
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-7">
              <div className="flex items-center gap-3 mb-3">
                <Layers className="w-5 h-5 text-[#087F8C] dark:text-[#8BD8CE]" />
                <h2 className="text-xl font-bold text-[#075B66] dark:text-[#F0F7F6]">
                  {tr('05. Supported Boards', '05. समर्थित शिक्षा बोर्ड')}
                </h2>
              </div>
              <p className="text-sm text-[#637C80] dark:text-[#A2B9B8] leading-relaxed mb-4">
                {tr(
                  'Built around CBSE and Bihar School Examination Board (BSEB) patterns for Classes 9–12, with extensible support for ICSE, State Boards, and College exams.',
                  'कक्षा 9–12 के लिए CBSE और बिहार विद्यालय परीक्षा समिति (BSEB) पैटर्न पर आधारित, साथ ही ICSE, राज्य बोर्ड और कॉलेज परीक्षाओं के लिए विस्तार योग्य।'
                )}
              </p>
              <div className="grid grid-cols-2 gap-3 text-sm font-medium">
                <div className="rounded-xl bg-[#F5FAF9] dark:bg-[#0B272D] border border-[#DCEBE9] dark:border-[#245058] px-3.5 py-2.5">
                  {tr('CBSE (Classes 9–12)', 'CBSE (कक्षा 9–12)')}
                </div>
                <div className="rounded-xl bg-[#F5FAF9] dark:bg-[#0B272D] border border-[#DCEBE9] dark:border-[#245058] px-3.5 py-2.5">
                  {tr('BSEB (Classes 9–12)', 'BSEB (कक्षा 9–12)')}
                </div>
                <div className="rounded-xl bg-[#F5FAF9] dark:bg-[#0B272D] border border-[#DCEBE9] dark:border-[#245058] px-3.5 py-2.5">
                  {tr('ICSE & State Boards', 'ICSE और राज्य बोर्ड')}
                </div>
                <div className="rounded-xl bg-[#F5FAF9] dark:bg-[#0B272D] border border-[#DCEBE9] dark:border-[#245058] px-3.5 py-2.5">
                  {tr('College & Coaching', 'कॉलेज और कोचिंग')}
                </div>
              </div>
            </div>
          </div>

          {/* 6. Why Nexus Evaluator */}
          <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-7">
            <h2 className="text-xl font-bold text-[#075B66] dark:text-[#F0F7F6] mb-5">
              {tr(
                '06. Why Educators & Students Trust Nexus Evaluator',
                '06. शिक्षक और छात्र नेक्सस इवैल्यूएटर पर भरोसा क्यों करते हैं'
              )}
            </h2>
            <div className="grid md:grid-cols-3 gap-6">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#087F8C] dark:text-[#8BD8CE] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold">
                    {tr('Zero Hallucinated Marking', 'बिना किसी गलत अनुमान के मूल्यांकन')}
                  </h3>
                  <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1 leading-relaxed">
                    {tr(
                      'Clearly states whether official schemes or AI subject knowledge were used—never fabricates verification.',
                      'स्पष्ट रूप से बताता है कि आधिकारिक योजना या AI विषय ज्ञान का उपयोग हुआ—कभी झूठा सत्यापन नहीं दिखाता।'
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <SlidersHorizontal className="w-5 h-5 text-[#087F8C] dark:text-[#8BD8CE] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold">
                    {tr('Human-in-the-Loop Overrides', 'शिक्षक द्वारा अंतिम सुधार नियंत्रण')}
                  </h3>
                  <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1 leading-relaxed">
                    {tr(
                      'Teachers stay in full control with one-click score adjustments and permanent audit logs.',
                      'एक-क्लिक अंक सुधार और स्थायी ऑडिट लॉग के साथ शिक्षकों का पूरा नियंत्रण बना रहता है।'
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#299D78] dark:text-[#55C99A] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold">
                    {tr('100% Free & Unlimited', '100% निःशुल्क और असीमित')}
                  </h3>
                  <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1 leading-relaxed">
                    {tr(
                      'Evaluate unlimited subjective answer sheets and OMR scans with zero monthly caps or paywalls.',
                      'बिना किसी मासिक सीमा या शुल्क के असीमित सब्जेक्टिव उत्तर पुस्तिकाओं और OMR शीट का मूल्यांकन करें।'
                    )}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 7. Final CTA */}
          <div className="rounded-2xl bg-[#075B66] dark:bg-[#10343B] border border-[#075B66] dark:border-[#245058] text-white p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <h2 className="text-2xl font-bold">
                {tr(
                  'Ready to evaluate your next paper with clarity?',
                  'क्या आप अपने अगले पेपर का स्पष्ट मूल्यांकन करने के लिए तैयार हैं?'
                )}
              </h2>
              <p className="text-sm text-[#B9E6DF] dark:text-[#A2B9B8] mt-1.5">
                {tr(
                  'Create your free workspace and run your first subjective or OMR evaluation in minutes.',
                  'अपना निःशुल्क कार्यक्षेत्र बनाएं और मिनटों में अपना पहला सब्जेक्टिव या OMR मूल्यांकन शुरू करें।'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onGetStarted}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#F4C95D] hover:bg-[#eab941] text-[#183238] font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
            >
              {tr('Start Evaluating Now', 'अभी मूल्यांकन शुरू करें')}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>

      <GlobalFooter />
    </div>
  );
}
