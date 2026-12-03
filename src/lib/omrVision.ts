import type { OmrBubbleDetectionInput } from '../../server/services/omrEngine';

export interface OmrSheetLayoutConfig {
  sheetCode: string;
  title: string;
  board: string;
  className: string;
  subject: string;
  questionCount: number;
  optionsPerQuestion: 4 | 5;
}

export interface DetectedBubbleOverlay {
  questionNumber: number;
  option: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  r: number; // normalized radius
  fillRatio: number;
  state: 'marked' | 'ambiguous' | 'unmarked';
}

export interface OmrVisionAnalysisResult {
  detections: OmrBubbleDetectionInput[];
  overlays: DetectedBubbleOverlay[];
  alignmentScore: number;
  alignmentNote: string;
  previewWidth: number;
  previewHeight: number;
}

const SHEET_W = 1240;
const SHEET_H = 1754;
const FIDUCIAL_MARGIN = 46;
const FIDUCIAL_SIZE = 34;

export function getBubbleCoordinates(
  questionCount: number,
  optionsPerQuestion: 4 | 5
): Array<{ qNum: number; option: string; nx: number; ny: number; nr: number }> {
  const cols = questionCount <= 25 ? 1 : questionCount <= 50 ? 2 : questionCount <= 75 ? 3 : 4;
  const rowsPerCol = Math.ceil(questionCount / cols);

  const gridTop = 340;
  const gridBottom = 1640;
  const gridLeft = 110;
  const gridRight = 1130;

  const colWidth = (gridRight - gridLeft) / cols;
  const availableH = gridBottom - gridTop;
  const rowStep = Math.min(48, availableH / Math.max(rowsPerCol, 1));
  const bubbleR = Math.min(13, rowStep * 0.34);

  const labels = optionsPerQuestion === 5 ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D'];
  const coords: Array<{ qNum: number; option: string; nx: number; ny: number; nr: number }> = [];

  for (let i = 0; i < questionCount; i++) {
    const qNum = i + 1;
    const colIdx = Math.floor(i / rowsPerCol);
    const rowIdx = i % rowsPerCol;

    const baseX = gridLeft + colIdx * colWidth;
    const cy = gridTop + rowIdx * rowStep + rowStep * 0.5;
    const numOffset = 52;
    const optionSpan = Math.min(colWidth - numOffset - 24, optionsPerQuestion * 38);
    const optStep = optionSpan / optionsPerQuestion;

    labels.forEach((opt, optIdx) => {
      const cx = baseX + numOffset + optIdx * optStep + optStep * 0.45;
      coords.push({
        qNum,
        option: opt,
        nx: cx / SHEET_W,
        ny: cy / SHEET_H,
        nr: bubbleR / SHEET_W,
      });
    });
  }

  return coords;
}

export function renderCustomOmrSheetCanvas(
  canvas: HTMLCanvasElement,
  config: OmrSheetLayoutConfig,
  filledResponses?: Record<number, string[]>
): void {
  canvas.width = SHEET_W;
  canvas.height = SHEET_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Clean pure white paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, SHEET_W, SHEET_H);

  // Outer registration border
  ctx.strokeStyle = '#075B66';
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, SHEET_W - 64, SHEET_H - 64);

  // 4 Corner Alignment Fiducial Markers
  const corners = [
    [FIDUCIAL_MARGIN, FIDUCIAL_MARGIN],
    [SHEET_W - FIDUCIAL_MARGIN - FIDUCIAL_SIZE, FIDUCIAL_MARGIN],
    [FIDUCIAL_MARGIN, SHEET_H - FIDUCIAL_MARGIN - FIDUCIAL_SIZE],
    [SHEET_W - FIDUCIAL_MARGIN - FIDUCIAL_SIZE, SHEET_H - FIDUCIAL_MARGIN - FIDUCIAL_SIZE],
  ];
  for (const [fx, fy] of corners) {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(fx, fy, FIDUCIAL_SIZE, FIDUCIAL_SIZE);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(fx + 9, fy + 9, FIDUCIAL_SIZE - 18, FIDUCIAL_SIZE - 18);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(fx + 13, fy + 13, FIDUCIAL_SIZE - 26, FIDUCIAL_SIZE - 26);
  }

  // Header block
  ctx.fillStyle = '#075B66';
  ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('NEXUS EVALUATOR — OMR RESPONSE SHEET', 110, 108);

  ctx.fillStyle = '#183238';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(config.title || 'Assessment Sheet', 110, 150);

  ctx.fillStyle = '#637C80';
  ctx.font = '500 18px "DM Sans", sans-serif';
  ctx.fillText(
    `${config.board}  ·  ${config.className}  ·  ${config.subject}  ·  ${config.questionCount} Questions`,
    110,
    182
  );

  // Sheet identifier box
  ctx.strokeStyle = '#087F8C';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(860, 82, 270, 62);
  ctx.fillStyle = '#637C80';
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  ctx.fillText('SHEET IDENTIFIER', 876, 104);
  ctx.fillStyle = '#075B66';
  ctx.font = '600 20px "IBM Plex Mono", monospace';
  ctx.fillText(config.sheetCode, 876, 132);

  // Student info strip
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(110, 212, 660, 74);
  ctx.strokeRect(790, 212, 340, 74);
  ctx.fillStyle = '#475569';
  ctx.font = '500 15px "DM Sans", sans-serif';
  ctx.fillText('CANDIDATE NAME:', 128, 240);
  ctx.fillText('ROLL / ID NUMBER:', 808, 240);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '400 14px "DM Sans", sans-serif';
  ctx.fillText('Darken circles completely with black or blue pen. Avoid stray marks.', 128, 272);

  // Grid Header
  ctx.fillStyle = '#F0F9F8';
  ctx.fillRect(110, 302, 1020, 30);
  ctx.fillStyle = '#075B66';
  ctx.font = '600 14px "IBM Plex Mono", monospace';
  ctx.fillText('MARK RESPONSES CLEARLY INSIDE THE BUBBLES', 124, 322);

  const coords = getBubbleCoordinates(config.questionCount, config.optionsPerQuestion);
  const groupedByQ = new Map<number, typeof coords>();
  for (const c of coords) {
    const arr = groupedByQ.get(c.qNum) ?? [];
    arr.push(c);
    groupedByQ.set(c.qNum, arr);
  }

  for (const [qNum, items] of groupedByQ.entries()) {
    const first = items[0];
    const cy = first.ny * SHEET_H;
    const firstCx = first.nx * SHEET_W;

    ctx.fillStyle = '#183238';
    ctx.font = '600 16px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(qNum).padStart(2, '0'), firstCx - 24, cy);

    const filledOpts = filledResponses?.[qNum] ?? [];

    for (const item of items) {
      const cx = item.nx * SHEET_W;
      const r = item.nr * SHEET_W;
      const isFilled = filledOpts.includes(item.option);

      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      if (isFilled) {
        ctx.fillStyle = '#0F172A';
        ctx.fill();
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = '#087F8C';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.fillStyle = '#087F8C';
        ctx.font = '600 12px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.option, cx, cy + 0.5);
      }
    }
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function findFiducialCenter(
  gray: Uint8Array,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): { x: number; y: number; found: boolean } {
  // Search for dense dark square block in corner region
  let bestScore = 0;
  let bestX = (x0 + x1) / 2;
  let bestY = (y0 + y1) / 2;
  const win = Math.max(8, Math.round(Math.min(w, h) * 0.022));

  for (let y = y0 + win; y < y1 - win; y += 3) {
    for (let x = x0 + win; x < x1 - win; x += 3) {
      let darkCount = 0;
      let total = 0;
      for (let dy = -win; dy <= win; dy += 3) {
        for (let dx = -win; dx <= win; dx += 3) {
          const val = gray[(y + dy) * w + (x + dx)];
          if (val < 105) darkCount++;
          total++;
        }
      }
      const ratio = darkCount / Math.max(1, total);
      if (ratio > bestScore) {
        bestScore = ratio;
        bestX = x;
        bestY = y;
      }
    }
  }

  return { x: bestX, y: bestY, found: bestScore > 0.42 };
}

export async function analyzeOmrSheetImage(
  file: File,
  questionCount: number,
  optionsPerQuestion: 4 | 5
): Promise<OmrVisionAnalysisResult> {
  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode OMR image file.'));
      el.src = imageUrl;
    });

    const w = Math.min(img.naturalWidth || 1240, 1400);
    const h = Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * w);

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h).data;
    const gray = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const r = imgData[i * 4];
      const g = imgData[i * 4 + 1];
      const b = imgData[i * 4 + 2];
      gray[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    }

    // Attempt corner fiducial marker detection (top-left, top-right, bottom-left, bottom-right)
    const tl = findFiducialCenter(gray, w, h, 0, 0, Math.floor(w * 0.16), Math.floor(h * 0.16));
    const tr = findFiducialCenter(gray, w, h, Math.floor(w * 0.84), 0, w, Math.floor(h * 0.16));
    const bl = findFiducialCenter(gray, w, h, 0, Math.floor(h * 0.84), Math.floor(w * 0.16), h);
    const br = findFiducialCenter(gray, w, h, Math.floor(w * 0.84), Math.floor(h * 0.84), w, h);

    const foundCorners = [tl, tr, bl, br].filter((c) => c.found).length;
    const expectedTl = { nx: (FIDUCIAL_MARGIN + FIDUCIAL_SIZE / 2) / SHEET_W, ny: (FIDUCIAL_MARGIN + FIDUCIAL_SIZE / 2) / SHEET_H };
    const expectedTr = { nx: 1 - expectedTl.nx, ny: expectedTl.ny };
    const expectedBl = { nx: expectedTl.nx, ny: 1 - expectedTl.ny };

    const useFiducialTransform = foundCorners >= 3 && tl.found && tr.found && bl.found;

    const mapPoint = (nx: number, ny: number): { px: number; py: number } => {
      if (!useFiducialTransform) {
        return { px: nx * w, py: ny * h };
      }
      const u = (nx - expectedTl.nx) / (expectedTr.nx - expectedTl.nx);
      const v = (ny - expectedTl.ny) / (expectedBl.ny - expectedTl.ny);
      const px = tl.x + u * (tr.x - tl.x) + v * (bl.x - tl.x);
      const py = tl.y + u * (tr.y - tl.y) + v * (bl.y - tl.y);
      return { px, py };
    };

    const coords = getBubbleCoordinates(questionCount, optionsPerQuestion);
    const overlays: DetectedBubbleOverlay[] = [];
    const byQuestion = new Map<number, Array<{ option: string; fillRatio: number }>>();

    for (const c of coords) {
      const { px, py } = mapPoint(c.nx, c.ny);
      const pr = Math.max(4, Math.round(c.nr * w * 0.72));

      let dark = 0;
      let total = 0;
      const xStart = Math.max(0, Math.round(px - pr));
      const xEnd = Math.min(w - 1, Math.round(px + pr));
      const yStart = Math.max(0, Math.round(py - pr));
      const yEnd = Math.min(h - 1, Math.round(py + pr));

      for (let y = yStart; y <= yEnd; y++) {
        for (let x = xStart; x <= xEnd; x++) {
          const dx = x - px;
          const dy = y - py;
          if (dx * dx + dy * dy <= pr * pr) {
            if (gray[y * w + x] < 135) dark++;
            total++;
          }
        }
      }

      const fillRatio = total > 0 ? Math.round((dark / total) * 100) / 100 : 0;
      const state: DetectedBubbleOverlay['state'] =
        fillRatio >= 0.45 ? 'marked' : fillRatio >= 0.24 ? 'ambiguous' : 'unmarked';

      overlays.push({
        questionNumber: c.qNum,
        option: c.option,
        x: px / w,
        y: py / h,
        r: (c.nr * w) / w,
        fillRatio,
        state,
      });

      const list = byQuestion.get(c.qNum) ?? [];
      list.push({ option: c.option, fillRatio });
      byQuestion.set(c.qNum, list);
    }

    const detections: OmrBubbleDetectionInput[] = [];
    for (let qNum = 1; qNum <= questionCount; qNum++) {
      const opts = byQuestion.get(qNum) ?? [];
      const bubbleScores: Record<string, number> = {};
      for (const o of opts) bubbleScores[o.option] = o.fillRatio;

      const marked = opts.filter((o) => o.fillRatio >= 0.45);
      const ambiguous = opts.filter((o) => o.fillRatio >= 0.24 && o.fillRatio < 0.45);

      if (marked.length > 1) {
        detections.push({
          questionNumber: qNum,
          selectedOption: 'MULTIPLE',
          status: 'ambiguous',
          confidence: 0.35,
          reason: `Multiple bubbles marked (${marked.map((m) => m.option).join(', ')}). Flagged for manual review.`,
          bubbleScores,
        });
      } else if (marked.length === 1 && ambiguous.length > 0) {
        detections.push({
          questionNumber: qNum,
          selectedOption: 'AMBIGUOUS',
          status: 'ambiguous',
          confidence: 0.48,
          reason: `Primary mark ${marked[0].option} accompanied by faint/erased mark on ${ambiguous.map((a) => a.option).join(', ')}.`,
          bubbleScores,
        });
      } else if (marked.length === 1) {
        detections.push({
          questionNumber: qNum,
          selectedOption: marked[0].option,
          status: 'marked',
          confidence: Math.min(0.99, 0.72 + marked[0].fillRatio * 0.28),
          bubbleScores,
        });
      } else if (ambiguous.length > 0) {
        detections.push({
          questionNumber: qNum,
          selectedOption: 'AMBIGUOUS',
          status: 'ambiguous',
          confidence: 0.42,
          reason: `Faint or incomplete mark on ${ambiguous.map((a) => `${a.option} (${Math.round(a.fillRatio * 100)}%)`).join(', ')}. Not guessed.`,
          bubbleScores,
        });
      } else {
        detections.push({
          questionNumber: qNum,
          selectedOption: 'NONE',
          status: 'unmarked',
          confidence: 0.95,
          bubbleScores,
        });
      }
    }

    const alignmentScore = Math.round((foundCorners / 4) * 100);
    const alignmentNote = useFiducialTransform
      ? `Calibrated ${foundCorners}/4 corner fiducial markers.`
      : `Detected ${foundCorners}/4 fiducial markers; using proportional grid mapping.`;

    return {
      detections,
      overlays,
      alignmentScore,
      alignmentNote,
      previewWidth: w,
      previewHeight: h,
    };
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export async function generateSampleFilledOmrFile(config: OmrSheetLayoutConfig): Promise<File> {
  const canvas = document.createElement('canvas');
  // Deliberately include correct/incorrect, unmarked, and a multi-marked item so user sees real ambiguity detection
  const sampleResponses: Record<number, string[]> = {};
  const letters = ['A', 'B', 'C', 'D'];
  for (let i = 1; i <= config.questionCount; i++) {
    if (i === 4) {
      sampleResponses[i] = ['A', 'C']; // double mark
    } else if (i === 7) {
      sampleResponses[i] = []; // skipped
    } else {
      sampleResponses[i] = [letters[(i - 1) % 4]];
    }
  }
  renderCustomOmrSheetCanvas(canvas, config, sampleResponses);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to render sample OMR'))), 'image/png');
  });
  return new File([blob], `${config.sheetCode}_filled_scan.png`, { type: 'image/png' });
}

export async function generateSampleSubjectiveFiles(): Promise<{
  questionPaper: File;
  answerSheet: File;
}> {
  const qpCanvas = document.createElement('canvas');
  qpCanvas.width = 1100;
  qpCanvas.height = 1400;
  const qpCtx = qpCanvas.getContext('2d')!;
  qpCtx.fillStyle = '#FFFFFF';
  qpCtx.fillRect(0, 0, 1100, 1400);
  qpCtx.fillStyle = '#0F172A';
  qpCtx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  qpCtx.fillText('CBSE CLASS 10 — SCIENCE SAMPLE PAPER', 70, 90);
  qpCtx.font = '500 18px "DM Sans", sans-serif';
  qpCtx.fillStyle = '#475569';
  qpCtx.fillText('Maximum Marks: 10   |   Subject: Physics & Biology', 70, 130);
  qpCtx.strokeStyle = '#CBD5E1';
  qpCtx.beginPath();
  qpCtx.moveTo(70, 155);
  qpCtx.lineTo(1030, 155);
  qpCtx.stroke();

  const qpLines = [
    'Q1. State Ohm\'s Law and write its mathematical relation between V, I, and R. [2 Marks]',
    '',
    'Q2. Why does the sky appear blue during a clear sunny day? Explain briefly. [3 Marks]',
    '',
    'Q3. Define photosynthesis and write its balanced chemical equation. [3 Marks]',
    '',
    'Q4. What is the SI unit of electric power? Define 1 Watt. [2 Marks]',
  ];
  qpCtx.fillStyle = '#1E293B';
  qpCtx.font = '500 22px "DM Sans", sans-serif';
  qpLines.forEach((line, idx) => {
    qpCtx.fillText(line, 70, 220 + idx * 54);
  });

  const asCanvas = document.createElement('canvas');
  asCanvas.width = 1100;
  asCanvas.height = 1400;
  const asCtx = asCanvas.getContext('2d')!;
  asCtx.fillStyle = '#FFFDF8';
  asCtx.fillRect(0, 0, 1100, 1400);
  // Ruled lines
  asCtx.strokeStyle = '#E2E8F0';
  for (let y = 140; y < 1340; y += 48) {
    asCtx.beginPath();
    asCtx.moveTo(60, y);
    asCtx.lineTo(1040, y);
    asCtx.stroke();
  }
  asCtx.fillStyle = '#1E3A8A';
  asCtx.font = '500 24px Georgia, serif';
  const asLines = [
    'Student Answer Sheet — Science (Class 10)',
    '',
    'Ans 1: Ohm\'s law states that at constant temperature, the current',
    'flowing through a metallic conductor is directly proportional to',
    'the potential difference across its ends. V = I * R.',
    '',
    'Ans 2: Sunlight gets scattered by atmospheric particles. Because',
    'blue light has a shorter wavelength than red light, it is scattered',
    'much more strongly in all directions toward our eyes.',
    '',
    'Ans 3: Photosynthesis is the process by which green plants prepare',
    'food using sunlight and chlorophyll.',
    'Equation: CO2 + H2O -> C6H12O6 + O2 (unbalanced).',
    '',
    'Ans 4: [Left blank / Not attempted by student]',
  ];
  asLines.forEach((line, idx) => {
    asCtx.fillText(line, 85, 130 + idx * 48);
  });

  const qpBlob = await new Promise<Blob>((res) => qpCanvas.toBlob((b) => res(b!), 'image/png'));
  const asBlob = await new Promise<Blob>((res) => asCanvas.toBlob((b) => res(b!), 'image/png'));

  return {
    questionPaper: new File([qpBlob], 'CBSE_Class10_Science_QuestionPaper.png', { type: 'image/png' }),
    answerSheet: new File([asBlob], 'Student_AnswerSheet_Science.png', { type: 'image/png' }),
  };
}
