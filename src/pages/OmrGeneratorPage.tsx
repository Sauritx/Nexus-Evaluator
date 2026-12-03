import React, { useEffect, useRef, useState } from 'react';
import { Download, Printer, Save, Trash2, Wand2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { createOmrTemplate, deleteOmrTemplate } from '../lib/firestoreService';
import { renderCustomOmrSheetCanvas } from '../lib/omrVision';
import type { ClassLevel, EducationBoard, OmrTemplate } from '../shared/types';

interface OmrGeneratorPageProps {
  templates: OmrTemplate[];
  onTemplateCreated: (tpl: OmrTemplate) => void;
  onTemplateDeleted: (id: string) => void;
}

const BOARDS: EducationBoard[] = ['CBSE', 'BSEB', 'ICSE', 'State Board', 'Other'];
const CLASSES: ClassLevel[] = ['Class 9', 'Class 10', 'Class 11', 'Class 12', 'College'];

function generateSheetCode() {
  return `NX-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
}

export function OmrGeneratorPage({
  templates,
  onTemplateCreated,
  onTemplateDeleted,
}: OmrGeneratorPageProps) {
  const { user, profile } = useAuth();
  const { tr } = useLanguage();
  const { showToast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [title, setTitle] = useState('Class 12 Physics Objective Practice');
  const [board, setBoard] = useState<EducationBoard>(profile?.defaultBoard || 'CBSE');
  const [className, setClassName] = useState<ClassLevel>(profile?.defaultClass || 'Class 12');
  const [subject, setSubject] = useState('Physics');
  const [questionCount, setQuestionCount] = useState(20);
  const [optionsPerQuestion, setOptionsPerQuestion] = useState<4 | 5>(4);
  const [marksPerCorrect, setMarksPerCorrect] = useState(1);
  const [negativeMarking, setNegativeMarking] = useState(0);
  const [sheetCode, setSheetCode] = useState(generateSheetCode);
  const [answerKey, setAnswerKey] = useState<string[]>(() =>
    Array.from({ length: 20 }, (_, i) => ['A', 'B', 'C', 'D'][i % 4])
  );
  const [saving, setSaving] = useState(false);

  const optionLetters = optionsPerQuestion === 5 ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D'];

  useEffect(() => {
    setAnswerKey((prev) =>
      Array.from({ length: questionCount }, (_, idx) => {
        const cur = prev[idx] || 'A';
        return optionLetters.includes(cur) ? cur : 'A';
      })
    );
  }, [questionCount, optionsPerQuestion]);

  useEffect(() => {
    if (!canvasRef.current) return;
    renderCustomOmrSheetCanvas(canvasRef.current, {
      sheetCode,
      title,
      board,
      className,
      subject,
      questionCount,
      optionsPerQuestion,
    });
  }, [sheetCode, title, board, className, subject, questionCount, optionsPerQuestion]);

  const handleSave = async () => {
    if (!user) return;
    if (!title.trim() || !subject.trim()) {
      showToast(tr('Please enter a sheet title and subject', 'कृपया शीट शीर्षक और विषय दर्ज करें'), 'error');
      return;
    }
    setSaving(true);
    try {
      const tpl = await createOmrTemplate(user.uid, {
        sheetCode,
        title: title.trim(),
        board,
        className,
        subject: subject.trim(),
        questionCount,
        optionsPerQuestion,
        marksPerCorrect,
        negativeMarking,
        answerKey,
      });
      onTemplateCreated(tpl);
      setSheetCode(generateSheetCode());
      showToast(tr('OMR template & answer key saved', 'OMR टेम्पलेट और उत्तर कुंजी सहेजी गई'), 'success');
    } catch (err: any) {
      showToast(tr('Failed to save template', 'टेम्पलेट सहेजने में विफल'), 'error', err?.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPng = () => {
    if (!canvasRef.current) return;
    const url = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sheetCode}_OMR_Sheet.png`;
    a.click();
  };

  const handlePrint = () => {
    if (!canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL('image/png');
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(
        `<html><head><title>${sheetCode}</title><style>@page{margin:8mm;}body{margin:0;display:flex;justify-content:center;}img{max-width:100%;height:auto;}</style></head><body><img src="${dataUrl}" /></body></html>`
      );
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => document.body.removeChild(iframe), 1000);
      }, 250);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Controls */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#075B66] dark:text-[#F0F7F6]">
                {tr('Sheet Configuration', 'शीट कॉन्फ़िगरेशन')}
              </h2>
              <span className="font-mono text-xs text-[#087F8C] dark:text-[#8BD8CE]">
                {sheetCode}
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">{tr('Sheet Title', 'शीट शीर्षक')}</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">{tr('Board', 'बोर्ड')}</label>
                <select
                  value={board}
                  onChange={(e) => setBoard(e.target.value as EducationBoard)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
                >
                  {BOARDS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">{tr('Class', 'कक्षा')}</label>
                <select
                  value={className}
                  onChange={(e) => setClassName(e.target.value as ClassLevel)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
                >
                  {CLASSES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">{tr('Subject', 'विषय')}</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">{tr('Questions (5–100)', 'प्रश्न (5–100)')}</label>
                <input
                  type="number"
                  min={5}
                  max={100}
                  value={questionCount}
                  onChange={(e) =>
                    setQuestionCount(Math.max(5, Math.min(100, Number(e.target.value) || 20)))
                  }
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D] tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">{tr('Options', 'विकल्प')}</label>
                <select
                  value={optionsPerQuestion}
                  onChange={(e) => setOptionsPerQuestion(Number(e.target.value) === 5 ? 5 : 4)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D]"
                >
                  <option value={4}>4 (A–D)</option>
                  <option value={5}>5 (A–E)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">{tr('+Marks', '+अंक')}</label>
                <input
                  type="number"
                  step="0.25"
                  min="0.25"
                  max="10"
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
                  max="5"
                  value={negativeMarking}
                  onChange={(e) => setNegativeMarking(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#0B272D] tabular-nums"
                />
              </div>
            </div>

            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#087F8C] hover:bg-[#075B66] dark:bg-[#25A6A0] text-white text-sm font-medium transition-colors disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {saving ? tr('Saving...', 'सहेजा जा रहा है...') : tr('Save Template & Key', 'टेम्पलेट और कुंजी सहेजें')}
              </button>
              <button
                type="button"
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#DCEBE9] dark:border-[#245058] text-sm font-medium hover:bg-[#F5FAF9] dark:hover:bg-[#16434A] transition-colors"
              >
                <Download className="w-4 h-4" />
                PNG
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#DCEBE9] dark:border-[#245058] text-sm font-medium hover:bg-[#F5FAF9] dark:hover:bg-[#16434A] transition-colors"
              >
                <Printer className="w-4 h-4" />
                {tr('Print', 'प्रिंट')}
              </button>
            </div>
          </div>

          {/* Answer Key Matrix */}
          <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{tr('Answer Key Configuration', 'उत्तर कुंजी विन्यास')}</h3>
              <button
                type="button"
                onClick={() =>
                  setAnswerKey(
                    Array.from(
                      { length: questionCount },
                      () => optionLetters[Math.floor(Math.random() * optionLetters.length)]
                    )
                  )
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-[#087F8C] dark:text-[#8BD8CE] hover:underline"
              >
                <Wand2 className="w-3.5 h-3.5" />
                {tr('Randomize Key', 'रैंडम कुंजी बनाएं')}
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {answerKey.map((selected, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between rounded-lg bg-[#F5FAF9] dark:bg-[#0B272D] px-3 py-1.5"
                >
                  <span className="font-mono text-xs font-semibold tabular-nums w-10">
                    Q{idx + 1}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {optionLetters.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setAnswerKey((prev) => prev.map((v, i) => (i === idx ? opt : v)))
                        }
                        className={`w-7 h-7 rounded-md font-mono text-xs font-semibold transition-colors ${
                          selected === opt
                            ? 'bg-[#087F8C] dark:bg-[#25A6A0] text-white'
                            : 'bg-white dark:bg-[#10343B] border border-[#DCEBE9] dark:border-[#245058] text-[#637C80] dark:text-[#A2B9B8]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Live Printable Sheet Preview */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-semibold">
                  {tr('Live Printable OMR Preview', 'लाइव प्रिंटेबल OMR पूर्वावलोकन')}
                </h3>
                <p className="text-xs text-[#637C80] dark:text-[#A2B9B8]">
                  {tr(
                    'Includes 4 corner alignment markers & unique identifier for optical grading.',
                    'ऑप्टिकल जांच के लिए 4 कोने के एलाइनमेंट मार्क और यूनिक कोड शामिल हैं।'
                  )}
                </p>
              </div>
              <span className="font-mono text-xs text-[#637C80] dark:text-[#A2B9B8] tabular-nums">
                {questionCount} {tr('Qs', 'प्रश्न')} · {optionsPerQuestion} {tr('Opts', 'विकल्प')}
              </span>
            </div>

            <div className="rounded-xl border border-[#DCEBE9] dark:border-[#245058] bg-[#F5FAF9] dark:bg-[#071D22] p-3 flex justify-center">
              <canvas
                ref={canvasRef}
                className="w-full max-w-[540px] h-auto rounded-lg shadow-xs bg-white"
              />
            </div>
          </div>

          {/* Saved Templates List */}
          {templates.length > 0 && (
            <div className="rounded-2xl border border-[#DCEBE9] dark:border-[#245058] bg-white dark:bg-[#10343B] p-5">
              <h3 className="text-sm font-semibold mb-3">
                {tr('Saved OMR Templates', 'सहेजे गए OMR टेम्पलेट')}
              </h3>
              <div className="divide-y divide-[#DCEBE9] dark:divide-[#245058]">
                {templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">{tpl.title}</p>
                      <p className="text-xs text-[#637C80] dark:text-[#A2B9B8] font-mono">
                        {tpl.sheetCode} · {tpl.questionCount} {tr('Qs', 'प्रश्न')} · {tpl.subject}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteOmrTemplate(tpl.id);
                        onTemplateDeleted(tpl.id);
                        showToast(tr('Template removed', 'टेम्पलेट हटाया गया'), 'info');
                      }}
                      aria-label={tr('Delete OMR template', 'OMR टेम्पलेट हटाएं')}
                      className="p-2 rounded-lg text-[#D96C64] hover:bg-[#FFF5F4] dark:hover:bg-[#3A1F21]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
