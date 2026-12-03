import React, { useState } from 'react';
import { ScanLine, AlertTriangle, CheckCircle2, Wand2, Loader2 } from 'lucide-react';
import { FileDropzone, type SelectedFileEntry } from '../components/FileDropzone';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { createEvaluationRecord } from '../lib/firestoreService';
import { parseErrorFromResponse } from '../lib/imageOptimizer';
import {
  analyzeOmrSheetImage,
  generateSampleFilledOmrFile,
  type OmrVisionAnalysisResult,
} from '../lib/omrVision';
import type {
  ClassLevel,
  EducationBoard,
  EvaluationRecord,
  OmrTemplate,
  UsageSummary,
} from '../shared/types';

interface OmrEvaluationPageProps {
  templates: OmrTemplate[];
  usage: UsageSummary;
  onCompleted: (evaluation: EvaluationRecord, nextUsage: UsageSummary) => void;
}

export function OmrEvaluationPage({
  templates,
  usage,
  onCompleted,
}: OmrEvaluationPageProps) {
  const { user, profile, getIdToken } = useAuth();
  const { tr } = useLanguage();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'custom' | 'existing'>(templates.length > 0 ? 'custom' : 'existing');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(templates[0]?.id || '');

  const [examName, setExamName] = useState('Objective Practice OMR Test');
  const [board, setBoard] = useState<EducationBoard>(profile?.defaultBoard || 'CBSE');
  const [className, setClassName] = useState<ClassLevel>(profile?.defaultClass || 'Class 12');
  const [subject, setSubject] = useState('Physics');
  const [questionCount, setQuestionCount] = useState(20);
  const [optionsPerQuestion, setOptionsPerQuestion] = useState<4 | 5>(4);
  const [marksPerCorrect, setMarksPerCorrect] = useState(1);
  const [negativeMarking, setNegativeMarking] = useState(0);
  const [answerKeyText, setAnswerKeyText] = useState('A,B,C,D,A,B,C,D,A,B,C,D,A,B,C,D,A,B,C,D');

  const [sheetFile, setSheetFile] = useState<SelectedFileEntry | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [visionPreview, setVisionPreview] = useState<OmrVisionAnalysisResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const selectedTemplate = templates.find((t) => t.id === selectedTemplateId) || null;

  const handleFileSelected = async (entry: SelectedFileEntry | null) => {
    setSheetFile(entry);
    setVisionPreview(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (!entry) {
      setPreviewUrl(null);
      return;
    }

    if (entry.file.type.startsWith('image/')) {
      const url = URL.createObjectURL(entry.file);
      setPreviewUrl(url);

      if (mode === 'custom') {
        const qCount = selectedTemplate ? selectedTemplate.questionCount : questionCount;
        const opts = selectedTemplate ? selectedTemplate.optionsPerQuestion : optionsPerQuestion;
        try {
          const result = await analyzeOmrSheetImage(entry.file, qCount, opts);
          setVisionPreview(result);
        } catch {
          // fallback cleanly to backend
        }
      }
    } else {
      setPreviewUrl(null);
    }
  };

  const handleLoadSampleScan = async () => {
    const qCount = selectedTemplate ? selectedTemplate.questionCount : 20;
    const opts = selectedTemplate ? selectedTemplate.optionsPerQuestion : 4;
    const code = selectedTemplate ? selectedTemplate.sheetCode : 'NX-SAMPLE-101';
    const sampleFile = await generateSampleFilledOmrFile({
      sheetCode: code,
      title: selectedTemplate?.title || examName,
      board: selectedTemplate?.board || board,
      className: selectedTemplate?.className || className,
      subject: selectedTemplate?.subject || subject,
      questionCount: qCount,
      optionsPerQuestion: opts,
    });
    setMode('custom');
    await handleFileSelected({
      id: `sample-omr-${Date.now()}`,
      file: sampleFile,
      pageCount: 1,
    });
    showToast(
      tr('Sample filled OMR scan analyzed with corner fiducials', 'नमूना भरी हुई OMR शीट का विश्लेषण पूरा हुआ'),
      'info'
    );
  };

  const parseAnswerKey = (): string[] => {
    if (mode === 'custom' && selectedTemplate) {
      return selectedTemplate.answerKey;
    }
    const tokens = answerKeyText
      .split(/[\s,;|]+/)
      .map((t) => t.trim().toUpperCase())
      .filter((t) => ['A', 'B', 'C', 'D', 'E'].includes(t));
    return tokens;
  };

  const handleEvaluateOmr = async () => {
    if (!user || !sheetFile) return;

    const activeKey = parseAnswerKey();
    if (activeKey.length === 0) {
      showToast(
        tr('Please provide a valid comma-separated answer key (e.g. A,B,C,D)', 'कृपया मान्य उत्तर कुंजी दर्ज करें (जैसे A,B,C,D)'),
        'error'
      );
      return;
    }

    setAnalyzing(true);
    try {
      let detections = visionPreview?.detections ?? [];
      if (
        mode === 'custom' &&
        detections.length === 0 &&
        sheetFile.file.type.startsWith('image/')
      ) {
        const res = await analyzeOmrSheetImage(
          sheetFile.file,
          selectedTemplate?.questionCount || activeKey.length,
          selectedTemplate?.optionsPerQuestion || optionsPerQuestion
        );
        detections = res.detections;
        setVisionPreview(res);
      }

      const token = await getIdToken();
      const formData = new FormData();
      formData.append('omrSheet', sheetFile.file);
      formData.append('examName', selectedTemplate?.title || examName);
      formData.append('board', selectedTemplate?.board || board);
      formData.append('className', selectedTemplate?.className || className);
      formData.append('subject', selectedTemplate?.subject || subject);
      formData.append('mode', mode);
      if (selectedTemplate) formData.append('omrTemplateId', selectedTemplate.id);
      formData.append(
        'marksPerCorrect',
        String(selectedTemplate?.marksPerCorrect ?? marksPerCorrect)
      );
      formData.append(
        'negativeMarking',
        String(selectedTemplate?.negativeMarking ?? negativeMarking)
      );
      formData.append(
        'optionsPerQuestion',
        String(selectedTemplate?.optionsPerQuestion ?? optionsPerQuestion)
      );
      formData.append('answerKey', JSON.stringify(activeKey));
      if (detections.length > 0) {
        formData.append('detections', JSON.stringify(detections));
      }

      const response = await fetch('/api/evaluations/omr', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await parseErrorFromResponse(response, 'OMR evaluation failed.'));
      }

      const rawText = await response.text();
      let json: any;
      try {
        json = JSON.parse(rawText);
      } catch {
        throw new Error('Server returned an unexpected response while scoring OMR sheet. Please retry.');
      }

      const evalId = `omr_eval_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const nextUsage: UsageSummary = json.usage ?? usage;
      const saved = await createEvaluationRecord(
        user.uid,
        evalId,
        json.evaluation,
        nextUsage.monthKey,
        nextUsage.subjectiveUsed,
        nextUsage.omrUsed
      );

      showToast(tr('OMR evaluation completed', 'OMR मूल्यांकन पूर्ण हुआ'), 'success');
      onCompleted(saved, nextUsage);
    } catch (err: any) {
      showToast(tr('OMR evaluation failed', 'OMR मूल्यांकन विफल रहा'), 'error', err?.message);
    } finally {
      setAnalyzing(false);
    }
  };

  const ambiguousOverlayCount =
    visionPreview?.detections.filter((d) => d.status === 'ambiguous').length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-white dark:bg-[#10343B] border border-[#DCEBE9] dark:border-[#245058]">
          <button
            type="button"
            onClick={() => setMode('custom')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              mode === 'custom'
                ? 'bg-[#E3F5F2] text-[#075B66] dark:bg-[#16434A] dark:text-[#8BD8CE]'
                : 'text-[#637C80] dark:text-[#A2B9B8]'
            }`}
          >
            {tr('Custom Nexus Template', 'कस्टम नेक्सस टेम्पलेट')}
          </button>
          <button
            type="button"
            onClick={() => setMode('existing')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              mode === 'existing'
                ? 'bg-[#E3F5F2] text-[#075B66] dark:bg-[#16434A] dark:text-[#8BD8CE]'
                : 'text-[#637C80] dark:text-[#A2B9B8]'
            }`}
          >
            {tr('Existing OMR Sheet', 'मौजूदा OMR शीट')}
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-[#299D78] dark:text-[#55C99A]">
            {tr('Free · Unlimited OMR scans', 'निःशुल्क · असीमित OMR स्कैन')}
          </span>
          <button
            type="button"
            onClick={handleLoadSampleScan}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#087F8C]/30 dark:border-[#8BD8CE]/30 text-xs font-medium text-[#075B66] dark:text-[#8BD8CE] hover:bg-[#E3F5F2]/60 dark:hover:bg-[#16434A]"
          >
            <Wand2 className="w-3.5 h-3.5 text-[#D99B26]" />
            {tr('Load Sample OMR Scan', 'नमूना OMR स्कैन लोड करें')}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Configuration & Upload */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-6 space-y-4">
            <h2 className="text-base font-bold text-[#075B66] dark:text-[#F0F7F6]">
              {mode === 'custom'
                ? tr('Select Template & Upload Scan', 'टेम्पलेट चुनें और स्कैन अपलोड करें')
                : tr('Existing Sheet & Answer Key', 'मौजूदा शीट और उत्तर कुंजी')}
            </h2>

            {mode === 'custom' && templates.length > 0 && (
              <div>
                <label className="block text-xs font-medium mb-1">
                  {tr('Saved OMR Template', 'सहेजा गया OMR टेम्पलेट')}
                </label>
                <select
                  value={selectedTemplateId}
                  onChange={(e) => setSelectedTemplateId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
                >
                  <option value="">{tr('Manual Layout (Default 20 Qs)', 'मैन्युअल लेआउट (डिफ़ॉल्ट 20 प्रश्न)')}</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.sheetCode} · {t.questionCount} {tr('Qs', 'प्रश्न')})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(!selectedTemplate || mode === 'existing') && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">{tr('Exam Title', 'परीक्षा शीर्षक')}</label>
                    <input
                      type="text"
                      value={examName}
                      onChange={(e) => setExamName(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">{tr('Subject', 'विषय')}</label>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">{tr('Board', 'बोर्ड')}</label>
                    <select
                      value={board}
                      onChange={(e) => setBoard(e.target.value as EducationBoard)}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
                    >
                      {(['CBSE', 'BSEB', 'ICSE', 'State Board', 'Other'] as EducationBoard[]).map(
                        (b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">{tr('+Marks', '+अंक')}</label>
                    <input
                      type="number"
                      step="0.25"
                      min="0.25"
                      value={marksPerCorrect}
                      onChange={(e) => setMarksPerCorrect(Number(e.target.value) || 1)}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">{tr('-Negative', '-नकारात्मक')}</label>
                    <input
                      type="number"
                      step="0.25"
                      min="0"
                      value={negativeMarking}
                      onChange={(e) => setNegativeMarking(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D] tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">
                    {tr('Answer Key (comma-separated, e.g. A,B,C,D...)', 'उत्तर कुंजी (कॉमा से अलग, जैसे A,B,C,D...)')}
                  </label>
                  <textarea
                    rows={2}
                    value={answerKeyText}
                    onChange={(e) => {
                      setAnswerKeyText(e.target.value);
                      const count = e.target.value
                        .split(/[\s,;|]+/)
                        .filter((t) => ['A', 'B', 'C', 'D', 'E'].includes(t.trim().toUpperCase())).length;
                      if (count > 0) setQuestionCount(count);
                    }}
                    className="w-full px-3 py-2 font-mono text-xs rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
                  />
                </div>
              </>
            )}

            <FileDropzone
              label={tr('Scanned OMR Sheet', 'स्कैन की गई OMR शीट')}
              helperText={tr(
                'Upload PNG, JPG, or PDF (max 5 pages). Corner alignment & bubbles are inspected automatically.',
                'PNG, JPG या PDF अपलोड करें (अधिकतम 5 पेज)। कोने के एलाइनमेंट और गोलों की जांच स्वतः होती है।'
              )}
              required
              multiple={false}
              maxPages={usage.limits.maxOmrPages}
              maxSizeBytes={usage.limits.maxFileSizeBytes}
              values={sheetFile ? [sheetFile] : []}
              onChange={(entries) => {
                void handleFileSelected(entries[0] ?? null);
              }}
              onError={(m) => showToast(m, 'error')}
            />

            <button
              type="button"
              disabled={!sheetFile || analyzing}
              onClick={handleEvaluateOmr}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#087F8C] hover:bg-[#075B66] dark:bg-[#25A6A0] text-white text-sm font-semibold disabled:opacity-40 transition-colors"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {tr('Scanning & Scoring Bubbles...', 'गोलों को स्कैन और स्कोर किया जा रहा है...')}
                </>
              ) : (
                <>
                  <ScanLine className="w-4 h-4" />
                  {tr('Run OMR Evaluation', 'OMR मूल्यांकन चलाएं')}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Scan Preview + Computer Vision Overlay */}
        <div className="lg:col-span-6 rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold">
                {tr('Optical Detection Preview', 'ऑप्टिकल पहचान पूर्वावलोकन')}
              </h3>
              <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">
                {tr(
                  'Marked bubbles outlined in emerald; ambiguous marks flagged in amber.',
                  'भरे हुए गोले हरे रंग में; अस्पष्ट निशान पीले रंग में चिह्नित।'
                )}
              </p>
            </div>
            {visionPreview && (
              <span className="font-mono text-xs text-[#087F8C] dark:text-[#8BD8CE] tabular-nums">
                {tr('Alignment', 'एलाइनमेंट')} {visionPreview.alignmentScore}%
              </span>
            )}
          </div>

          {visionPreview && (
            <div
              className={`rounded-xl p-3 text-xs flex items-start gap-2.5 ${
                ambiguousOverlayCount > 0
                  ? 'bg-[#FFF8E7] dark:bg-[#3B3320] text-[#8C6812] dark:text-[#F4C95D]'
                  : 'bg-[#EFFAF6] dark:bg-[#143931] text-[#1E7A5D] dark:text-[#55C99A]'
              }`}
            >
              {ambiguousOverlayCount > 0 ? (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-medium">{visionPreview.alignmentNote}</p>
                {ambiguousOverlayCount > 0 && (
                  <p className="mt-0.5">
                    {tr(
                      `${ambiguousOverlayCount} question(s) contain faint or multiple marks and will be flagged for manual verification instead of guessed.`,
                      `${ambiguousOverlayCount} प्रश्नों में हल्के या एक से अधिक निशान हैं; अनुमान लगाने के बजाय इन्हें मैन्युअल समीक्षा के लिए चिह्नित किया जाएगा।`
                    )}
                  </p>
                )}
              </div>
            </div>
          )}

          {previewUrl ? (
            <div className="relative rounded-xl border border-[#DCEBE9] dark:border-[#245058] overflow-hidden bg-[#F5FAF9] dark:bg-[#071D22]">
              <img
                src={previewUrl}
                alt={tr('Scanned OMR sheet preview', 'स्कैन की गई OMR शीट का पूर्वावलोकन')}
                referrerPolicy="no-referrer"
                className="w-full h-auto block"
              />
              {visionPreview && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  {visionPreview.overlays
                    .filter((o) => o.state !== 'unmarked')
                    .map((o, idx) => (
                      <circle
                        key={`${o.questionNumber}-${o.option}-${idx}`}
                        cx={o.x * 100}
                        cy={o.y * 100}
                        r={Math.max(0.9, o.r * 115)}
                        fill="none"
                        stroke={o.state === 'marked' ? '#299D78' : '#F4C95D'}
                        strokeWidth="0.35"
                      />
                    ))}
                </svg>
              )}
            </div>
          ) : (
            <div className="h-80 rounded-xl border border-dashed border-[#DCEBE9] dark:border-[#245058] flex flex-col items-center justify-center text-center p-6">
              <ScanLine className="w-8 h-8 text-[#087F8C] dark:text-[#8BD8CE] mb-2" />
              <p className="text-sm font-medium">{tr('No OMR sheet loaded yet', 'अभी तक कोई OMR शीट लोड नहीं हुई है')}</p>
              <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] mt-1 max-w-xs">
                {tr(
                  'Upload an OMR sheet image or click "Load Sample OMR Scan" to preview real-time fiducial alignment and bubble detection.',
                  'रीयल-टाइम एलाइनमेंट और गोला पहचान देखने के लिए OMR शीट अपलोड करें या "नमूना OMR स्कैन लोड करें" पर क्लिक करें।'
                )}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
