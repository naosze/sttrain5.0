import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import PptxGenJS from 'pptxgenjs';
import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import {
  PDF_THEMES,
  type Exercise,
  type ExerciseItem,
  type PdfExportOptions,
  type PptxExportOptions,
  type TeachingGuide,
} from '../types';
import { packExerciseAssets, triggerDownload } from '../lib/utils';
import {
  getGroupedStepBlocks,
  getTgEvalGoalLines,
  getTgGoalSummaryLines,
  normalizeTeachingGuide,
} from './teachingGuide';
import { getAutoEmbedTracker, getSavedGasUrl } from './trackerService';

function safeFileName(name: string): string {
  return (name || 'speechtrain_exercise')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .trim()
    .slice(0, 60);
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getActiveTheme(options: PdfExportOptions) {
  const th = PDF_THEMES.find((t) => t.id === options.themeId) || PDF_THEMES[0];
  return {
    ...th,
    bg: options.customBgColor || th.bg,
  };
}

function getTitleScale(scale: PdfExportOptions['fontTitleScale']): number {
  if (scale === 'small') return 0.88;
  if (scale === 'large') return 1.15;
  if (scale === 'xlarge') return 1.3;
  return 1;
}

/**
 * 1. Export packed JSON (`@a:i1` image deduplication)
 */
export function exportExerciseJson(exercise: Exercise) {
  const autoUrl = getAutoEmbedTracker() ? getSavedGasUrl() : '';
  const withTracker: Exercise =
    autoUrl && !exercise.trackerUrl ? { ...exercise, trackerUrl: autoUrl } : exercise;
  const packed = packExerciseAssets(withTracker);
  const blob = new Blob([JSON.stringify(packed, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, `${safeFileName(exercise.exerciseName)}.json`);
}

/**
 * 2. Export CSV template for batch table import
 */
export function downloadCsvTemplate(exercise: Exercise) {
  const header = ['題號', '名稱(Caption)', '引入提問', '提示語(Hint)', '正確回饋', '錯誤回饋'];
  const rows = (exercise.items || []).map((it, idx) => [
    String(idx + 1),
    it.word || '',
    it.question || '',
    it.hint || '',
    it.feedback || '',
    it.wrongFeedback || '',
  ]);
  const csv = [header, ...rows]
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  triggerDownload(blob, `${safeFileName(exercise.exerciseName)}_表格範本.csv`);
}

/**
 * Build an HTML string for the Teaching Guide page (used in PDF rendering)
 */
export function buildTeachingGuideHtml(tg: TeachingGuide, exerciseName: string): string {
  const fontCss = `'DFKai-SB','BiauKai','標楷體','PingFang HK','Microsoft JhengHei',serif`;
  const summaryLines = getTgGoalSummaryLines(tg);
  const blocks = getGroupedStepBlocks(tg);
  const evalLines = getTgEvalGoalLines(tg);
  const colCount = tg.evalCols || 8;
  const evalHeaders = Array.from({ length: colCount }, (_, i) => i + 1);

  return `
    <div style="font-family:${fontCss};color:#0F172A;background:#FFFFFF;padding:18px 22px;width:754px;box-sizing:border-box;">
      <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2.5px solid #1E293B;padding-bottom:8px;margin-bottom:12px;">
        <div>
          <div style="font-size:15px;font-weight:700;color:#334155;">${escapeHtml(tg.schoolName)}</div>
          <div style="font-size:22px;font-weight:900;color:#0F172A;margin-top:2px;">${escapeHtml(tg.docTitle)}${exerciseName ? ` — ${escapeHtml(exerciseName)}` : ''}</div>
        </div>
        <div style="font-size:13px;font-weight:700;color:#334155;text-align:right;">
          日期：${escapeHtml(tg.dateText)}
        </div>
      </div>

      ${(tg.box1Text || tg.box2Text) ? `
      <div style="border:1.5px solid #94A3B8;border-radius:6px;padding:8px 12px;margin-bottom:12px;font-size:13px;line-height:1.7;background:#F8FAFC;">
        ${tg.box1Text ? `<div>${escapeHtml(tg.box1Text)}</div>` : ''}
        ${tg.box2Text ? `<div>${escapeHtml(tg.box2Text)}</div>` : ''}
      </div>` : ''}

      <div style="border:1.5px solid #334155;border-radius:6px;padding:10px 14px;margin-bottom:12px;">
        <div style="font-size:15px;font-weight:900;color:#1E3A8A;margin-bottom:6px;">🎯 本堂學習目標</div>
        ${summaryLines.length > 0
          ? summaryLines.map((l) => `<div style="font-size:13.5px;line-height:1.65;margin-bottom:2px;">${escapeHtml(l)}</div>`).join('')
          : `<div style="font-size:13px;color:#64748B;">掌握「${escapeHtml(exerciseName)}」相關目標詞彙的聆聽理解與口語表達。</div>`}
      </div>

      <div style="border:1.5px solid #334155;border-radius:6px;padding:10px 14px;margin-bottom:12px;">
        <div style="font-size:15px;font-weight:900;color:#065F46;margin-bottom:6px;">📝 家課練習步驟</div>
        ${blocks.map((b) => `
          <div style="margin-bottom:8px;padding-bottom:6px;border-bottom:1px dashed #CBD5E1;">
            <div style="font-size:13.5px;font-weight:800;color:#0F172A;margin-bottom:3px;">
              ${escapeHtml(b.stepTitle)}${b.combinedGoalText ? `：${escapeHtml(b.combinedGoalText)}` : ''}
            </div>
            <div style="font-size:13px;line-height:1.65;white-space:pre-line;color:#1E293B;">${escapeHtml(b.stepsText || '（請配合圖卡進行溫習、聆聽指認及口語命名練習）')}</div>
          </div>
        `).join('')}
      </div>

      <div style="font-size:12.5px;line-height:1.6;background:#FEFCE8;border:1.5px solid #FDE047;border-radius:6px;padding:8px 12px;margin-bottom:12px;">
        <div>${escapeHtml(tg.ratingIntro)}</div>
        <div style="font-weight:800;margin-top:3px;">
          能自行完成／讀出：<b>${escapeHtml(tg.ratingGoodSym)}</b>　　需提示後完成：<b>${escapeHtml(tg.ratingMidSym)}</b>　　未能完成：<b>${escapeHtml(tg.ratingPoorSym)}</b>
        </div>
        ${tg.ratingNote ? `<div style="margin-top:2px;color:#713F12;">${escapeHtml(tg.ratingNote)}</div>` : ''}
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:12px;">
        <thead>
          <tr style="background:#E2E8F0;">
            <th style="border:1.5px solid #334155;padding:6px 8px;text-align:left;width:36%;">目標項目 / 日期</th>
            ${evalHeaders.map((h) => `<th style="border:1.5px solid #334155;padding:5px 2px;text-align:center;">${h}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${(evalLines.length > 0 ? evalLines : [exerciseName || '目標詞彙']).map((line) => `
            <tr>
              <td style="border:1.5px solid #334155;padding:10px 8px;font-weight:700;">${escapeHtml(line)}</td>
              ${evalHeaders.map(() => `<td style="border:1.5px solid #334155;padding:10px 2px;text-align:center;color:#94A3B8;"></td>`).join('')}
            </tr>
          `).join('')}
        </tbody>
      </table>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div style="border:1.5px solid #334155;border-radius:6px;padding:8px 10px;min-height:66px;">
          <div style="font-size:12.5px;font-weight:800;">${escapeHtml(tg.parentCommentLabel)}</div>
        </div>
        <div style="border:1.5px solid #334155;border-radius:6px;padding:8px 10px;min-height:66px;">
          <div style="font-size:12.5px;font-weight:800;">${escapeHtml(tg.therapistCommentLabel)}</div>
        </div>
      </div>
    </div>
  `;
}

function renderItemMediaHtml(item: ExerciseItem, heightPx: number): string {
  if (item.type === 'image' && item.content) {
    return `<img src="${item.content}" style="max-width:100%;max-height:${heightPx}px;object-fit:contain;display:block;margin:0 auto;" />`;
  }
  return `<div style="font-size:${Math.max(28, Math.round(heightPx * 0.56))}px;line-height:1;text-align:center;">${escapeHtml(item.content || '🖼️')}</div>`;
}

/**
 * 3. Generate multi-page A4 PDF using html2canvas + jsPDF
 */
export async function generatePdfExport(
  exercise: Exercise,
  options: PdfExportOptions,
  onProgress?: (msg: string) => void
) {
  const tg = normalizeTeachingGuide(exercise.teachingGuide);
  const items =
    options.mode === 'grid' && options.gridScope === 'visible_only'
      ? exercise.items.filter((i) => !i.hidden)
      : exercise.items;

  if (!items.length) throw new Error('沒有可匯出的題目圖卡！');

  const theme = getActiveTheme(options);
  const tScale = getTitleScale(options.fontTitleScale);
  const fontCss = `'PingFang HK','Microsoft JhengHei','Noto Sans TC',sans-serif`;

  const pagesHtml: string[] = [];

  if (options.includeGuide) {
    pagesHtml.push(buildTeachingGuideHtml(tg, exercise.exerciseName));
  }

  if (options.mode === 'worksheet') {
    const rpp = Math.max(1, options.rowsPerPage);
    const totalWorksheetPages = Math.ceil(items.length / rpp);
    const rowImgH = rpp <= 2 ? 230 : rpp === 3 ? 175 : rpp === 4 ? 130 : rpp === 5 ? 98 : 80;

    for (let p = 0; p < totalWorksheetPages; p++) {
      const slice = items.slice(p * rpp, (p + 1) * rpp);
      pagesHtml.push(`
        <div style="font-family:${fontCss};background:${theme.bg};width:754px;min-height:1060px;padding:18px 22px;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid ${theme.accent};padding-bottom:8px;">
            <div>
              <div style="font-size:${Math.round(20 * tScale)}px;font-weight:900;color:${theme.accent};">${escapeHtml(exercise.exerciseName)}</div>
              <div style="font-size:${Math.round(12 * tScale)}px;color:#475569;margin-top:2px;">${escapeHtml(options.instruction)}</div>
            </div>
            <div style="font-size:12px;color:#334155;font-weight:700;text-align:right;white-space:nowrap;">
              姓名：__________　日期：__________<br/>第 ${p + 1} / ${totalWorksheetPages} 頁
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;flex:1;">
            ${slice.map((item, idx) => {
              const num = p * rpp + idx + 1;
              return `
                <div style="display:grid;grid-template-columns:1.1fr 0.9fr;gap:12px;background:#FFFFFF;border:2px solid ${theme.border};border-radius:12px;padding:10px 12px;align-items:center;">
                  <div style="display:flex;align-items:center;gap:12px;">
                    <div style="min-width:30px;height:30px;border-radius:50%;background:${theme.accent};color:#FFFFFF;font-weight:900;display:flex;align-items:center;justify-content:center;font-size:${Math.round(14 * tScale)}px;">${num}</div>
                    <div style="flex:1;">
                      ${options.showQuestion && item.question ? `<div style="font-size:${options.fontHintPx}px;font-weight:800;color:#1E3A8A;margin-bottom:4px;">❓ ${escapeHtml(item.question)}</div>` : ''}
                      ${options.showHint && item.hint ? `<div style="font-size:${Math.max(10.5, options.fontHintPx - 1)}px;color:#92400E;background:#FFFBEB;border:1px solid #FDE68A;border-radius:6px;padding:3px 7px;margin-bottom:4px;">💡 ${escapeHtml(item.hint)}</div>` : ''}
                      ${options.showCaption ? `<div style="font-size:${options.fontCaptionPx + 2}px;font-weight:900;color:#0F172A;">${escapeHtml(item.word)}</div>` : `<div style="height:26px;border-bottom:2px dashed #CBD5E1;width:85%;"></div>`}
                      ${options.showFeedback && item.feedback ? `<div style="font-size:${Math.max(10.5, options.fontHintPx - 1)}px;color:#065F46;margin-top:4px;">💬 ${escapeHtml(item.feedback)}</div>` : ''}
                    </div>
                  </div>
                  <div style="border:2px dashed ${theme.border};border-radius:10px;min-height:${rowImgH}px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#F8FAFC;color:#94A3B8;font-size:12px;font-weight:700;">
                    貼上圖卡
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `);
    }

    // Cutout cards page(s)
    const cols = Math.max(2, options.cutoutCols);
    const rows = Math.max(2, options.cutoutRows);
    const perPage = cols * rows;
    const cardsList =
      options.duplicateMode === 'dedupe_wrong'
        ? items.filter((it, idx, arr) => arr.findIndex((x) => x.word === it.word && x.content === it.content) === idx)
        : items;
    const shuffled = [...cardsList].sort(() => Math.random() - 0.5);
    const cutoutPages = Math.ceil(shuffled.length / perPage);
    const cellH = Math.floor(860 / rows) - 18;

    for (let cp = 0; cp < cutoutPages; cp++) {
      const slice = shuffled.slice(cp * perPage, (cp + 1) * perPage);
      pagesHtml.push(`
        <div style="font-family:${fontCss};background:#FFFFFF;width:754px;min-height:1060px;padding:18px 22px;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2.5px dashed ${theme.accent};padding-bottom:6px;">
            <div style="font-size:${Math.round(17 * tScale)}px;font-weight:900;color:${theme.accent};">✂️ 剪貼圖卡選擇頁（請沿虛線剪下）</div>
            <div style="font-size:12px;color:#475569;font-weight:700;">${escapeHtml(exercise.exerciseName)} · ${cp + 1} / ${cutoutPages}</div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:12px;flex:1;">
            ${slice.map((item) => `
              <div style="border:2px dashed #64748B;border-radius:10px;padding:8px;height:${cellH}px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;background:#FFFFFF;box-sizing:border-box;">
                <div style="flex:1;width:100%;display:flex;align-items:center;justify-content:center;overflow:hidden;">
                  ${renderItemMediaHtml(item, Math.max(60, cellH - (options.showCaption ? 42 : 20)))}
                </div>
                ${options.showCaption ? `<div style="font-size:${options.fontCaptionPx}px;font-weight:800;color:#0F172A;text-align:center;">${escapeHtml(item.word)}</div>` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      `);
    }
  } else {
    // Pure grid card mode
    const cols = Math.max(1, options.gridCols);
    const rows = Math.max(1, options.gridRows);
    const perPage = cols * rows;
    const totalGridPages = Math.ceil(items.length / perPage);

    for (let gp = 0; gp < totalGridPages; gp++) {
      const slice = items.slice(gp * perPage, (gp + 1) * perPage);
      const isLast = gp === totalGridPages - 1;
      const effectiveCols =
        isLast && options.gridEmptyMode === 'smart_fill' && slice.length < cols ? slice.length : cols;
      const effectiveRows =
        isLast && options.gridEmptyMode === 'smart_fill'
          ? Math.max(1, Math.ceil(slice.length / effectiveCols))
          : rows;
      const cellH = Math.floor(920 / effectiveRows) - 14;
      const fillerCount =
        options.gridEmptyMode === 'full_grid' || options.gridEmptyMode === 'hide_empty'
          ? Math.max(0, perPage - slice.length)
          : 0;

      pagesHtml.push(`
        <div style="font-family:${fontCss};background:${theme.bg};width:754px;min-height:1060px;padding:18px 22px;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid ${theme.accent};padding-bottom:6px;">
            <div style="font-size:${Math.round(18 * tScale)}px;font-weight:900;color:${theme.accent};">🃏 ${escapeHtml(exercise.exerciseName)}</div>
            <div style="font-size:12px;color:#475569;font-weight:700;">第 ${gp + 1} / ${totalGridPages} 頁</div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(${effectiveCols},1fr);gap:12px;flex:1;">
            ${slice.map((item, idx) => {
              const num = gp * perPage + idx + 1;
              return `
                <div style="position:relative;border:2px solid ${theme.border};border-radius:12px;padding:10px;height:${cellH}px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;background:#FFFFFF;box-sizing:border-box;overflow:hidden;">
                  ${options.numberMode === 'all' ? `<div style="position:absolute;top:6px;left:6px;min-width:24px;height:24px;padding:0 5px;border-radius:99px;background:${theme.accent};color:#FFFFFF;font-size:${Math.round(12 * tScale)}px;font-weight:900;display:flex;align-items:center;justify-content:center;">${num}</div>` : ''}
                  <div style="flex:1;width:100%;display:flex;align-items:center;justify-content:center;overflow:hidden;">
                    ${renderItemMediaHtml(item, Math.max(70, cellH - 58))}
                  </div>
                  ${options.showCaption ? `<div style="font-size:${options.fontCaptionPx}px;font-weight:900;color:#0F172A;text-align:center;">${escapeHtml(item.word)}</div>` : ''}
                  ${options.showQuestion && item.question ? `<div style="font-size:${Math.max(10, options.fontHintPx - 1)}px;color:#1E3A8A;text-align:center;">${escapeHtml(item.question)}</div>` : ''}
                  ${options.showHint && item.hint ? `<div style="font-size:${Math.max(10, options.fontHintPx - 1.5)}px;color:#92400E;text-align:center;">💡 ${escapeHtml(item.hint)}</div>` : ''}
                  ${options.showFeedback && item.feedback ? `<div style="font-size:${Math.max(10, options.fontHintPx - 1.5)}px;color:#065F46;text-align:center;">💬 ${escapeHtml(item.feedback)}</div>` : ''}
                </div>
              `;
            }).join('')}
            ${Array.from({ length: fillerCount }, () =>
              options.gridEmptyMode === 'full_grid'
                ? `<div style="border:2px dashed ${theme.border};border-radius:12px;height:${cellH}px;background:rgba(255,255,255,0.4);"></div>`
                : `<div style="height:${cellH}px;"></div>`
            ).join('')}
          </div>
        </div>
      `);
    }
  }

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-9999px';
  host.style.top = '0';
  host.style.width = '754px';
  host.style.background = '#FFFFFF';
  document.body.appendChild(host);

  try {
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();

    for (let i = 0; i < pagesHtml.length; i++) {
      onProgress?.(`正在產生 PDF 第 ${i + 1} / ${pagesHtml.length} 頁...`);
      host.innerHTML = pagesHtml[i];
      await new Promise((r) => setTimeout(r, 80));
      const el = host.firstElementChild as HTMLElement;
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#FFFFFF',
        logging: false,
      });
      const imgData = canvas.toDataURL('image/jpeg', 0.92);
      const ratio = Math.min(pageW / canvas.width, pageH / canvas.height);
      const renderW = canvas.width * ratio;
      const renderH = canvas.height * ratio;
      const x = (pageW - renderW) / 2;
      const y = (pageH - renderH) / 2;
      if (i > 0) pdf.addPage();
      pdf.addImage(imgData, 'JPEG', x, y, renderW, renderH);
    }

    const suffix = options.mode === 'worksheet' ? '工作紙' : '圖卡';
    pdf.save(`${safeFileName(exercise.exerciseName)}_${suffix}.pdf`);
  } finally {
    document.body.removeChild(host);
  }
}

/**
 * Helper: convert dataURL/URL image into PNG bytes for docx ImageRun
 */
async function loadImageForDocx(src: string, maxW = 160, maxH = 120): Promise<{ data: Uint8Array; width: number; height: number } | null> {
  if (!src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const iw = img.naturalWidth || img.width || 100;
        const ih = img.naturalHeight || img.height || 100;
        const scale = Math.min(maxW / iw, maxH / ih, 1);
        const w = Math.max(1, Math.round(iw * scale));
        const h = Math.max(1, Math.round(ih * scale));
        const c = document.createElement('canvas');
        c.width = w * 2;
        c.height = h * 2;
        const ctx = c.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const dataUrl = c.toDataURL('image/png');
        const b64 = dataUrl.split(',')[1];
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        resolve({ data: bytes, width: w, height: h });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * 4. Generate Word (.docx) with DFKai-SB 標楷體 (12pt body / 14pt bold headers / Arial Unicode MS for symbols)
 */
export async function generateDocxExport(
  exercise: Exercise,
  options: PdfExportOptions,
  onProgress?: (msg: string) => void
) {
  onProgress?.('正在建立 Word (.docx) 文件...');
  const tg = normalizeTeachingGuide(exercise.teachingGuide);
  const items =
    options.mode === 'grid' && options.gridScope === 'visible_only'
      ? exercise.items.filter((i) => !i.hidden)
      : exercise.items;

  const KAI_FONT = { ascii: 'Times New Roman', eastAsia: 'DFKai-SB', hAnsi: 'Times New Roman', cs: 'DFKai-SB' };
  const SYM_FONT = { ascii: 'Arial Unicode MS', eastAsia: 'DFKai-SB', hAnsi: 'Arial Unicode MS', cs: 'Arial Unicode MS' };

  const thinBorder = {
    top: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
    bottom: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
    left: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
    right: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  };
  const dashedBorder = {
    top: { style: BorderStyle.DASHED, size: 6, color: '64748B' },
    bottom: { style: BorderStyle.DASHED, size: 6, color: '64748B' },
    left: { style: BorderStyle.DASHED, size: 6, color: '64748B' },
    right: { style: BorderStyle.DASHED, size: 6, color: '64748B' },
  };

  const tRun = (text: string, sizePt = 12, bold = false, color = '0F172A', useSym = false) =>
    new TextRun({
      text,
      font: useSym ? SYM_FONT : KAI_FONT,
      size: sizePt * 2,
      bold,
      color,
    });

  const children: (Paragraph | Table)[] = [];

  if (options.includeGuide) {
    children.push(
      new Paragraph({
        children: [tRun(tg.schoolName, 12, true, '334155')],
        spacing: { after: 60 },
      }),
      new Paragraph({
        children: [
          tRun(`${tg.docTitle} — ${exercise.exerciseName}`, 16, true, '0F172A'),
          tRun(`    日期：${tg.dateText}`, 12, false, '475569'),
        ],
        spacing: { after: 120 },
      })
    );

    if (tg.box1Text || tg.box2Text) {
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  borders: thinBorder,
                  shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
                  children: [
                    ...(tg.box1Text ? [new Paragraph({ children: [tRun(tg.box1Text, 12)] })] : []),
                    ...(tg.box2Text ? [new Paragraph({ children: [tRun(tg.box2Text, 12)] })] : []),
                  ],
                }),
              ],
            }),
          ],
        }),
        new Paragraph({ spacing: { after: 120 } })
      );
    }

    const summaryLines = getTgGoalSummaryLines(tg);
    children.push(
      new Paragraph({
        children: [tRun('本堂學習目標', 14, true, '1E3A8A')],
        spacing: { after: 60 },
      }),
      ...(summaryLines.length
        ? summaryLines.map((l) => new Paragraph({ children: [tRun(l, 12)], spacing: { after: 40 } }))
        : [
            new Paragraph({
              children: [tRun(`掌握「${exercise.exerciseName}」相關目標詞彙的聆聽理解與口語表達。`, 12)],
              spacing: { after: 80 },
            }),
          ])
    );

    children.push(
      new Paragraph({
        children: [tRun('家課練習步驟', 14, true, '065F46')],
        spacing: { before: 120, after: 60 },
      })
    );

    const blocks = getGroupedStepBlocks(tg);
    blocks.forEach((b) => {
      children.push(
        new Paragraph({
          children: [tRun(`${b.stepTitle}${b.combinedGoalText ? `：${b.combinedGoalText}` : ''}`, 12, true)],
          spacing: { before: 60, after: 40 },
        })
      );
      (b.stepsText || '（請配合圖卡進行溫習、聆聽指認及口語命名練習）')
        .split('\n')
        .filter(Boolean)
        .forEach((line) => {
          children.push(new Paragraph({ children: [tRun(line, 12)], spacing: { after: 30 } }));
        });
    });

    children.push(
      new Paragraph({ spacing: { before: 120, after: 40 }, children: [tRun(tg.ratingIntro, 12)] }),
      new Paragraph({
        spacing: { after: 80 },
        children: [
          tRun('能自行完成：', 12),
          tRun(tg.ratingGoodSym, 12, true, '059669', true),
          tRun('    需提示後完成：', 12),
          tRun(tg.ratingMidSym, 12, true, 'D97706', true),
          tRun('    未能完成：', 12),
          tRun(tg.ratingPoorSym, 12, true, 'DC2626', true),
        ],
      })
    );

    const evalCols = tg.evalCols || 8;
    const evalLines = getTgEvalGoalLines(tg);
    const goalWidthPct = 36;
    const colWidthPct = Math.floor((100 - goalWidthPct) / evalCols);

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: goalWidthPct, type: WidthType.PERCENTAGE },
                borders: thinBorder,
                shading: { type: ShadingType.CLEAR, fill: 'E2E8F0' },
                children: [new Paragraph({ children: [tRun('目標項目 / 日期', 12, true)] })],
              }),
              ...Array.from({ length: evalCols }, (_, i) =>
                new TableCell({
                  width: { size: colWidthPct, type: WidthType.PERCENTAGE },
                  borders: thinBorder,
                  shading: { type: ShadingType.CLEAR, fill: 'E2E8F0' },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [tRun(String(i + 1), 12, true)],
                    }),
                  ],
                })
              ),
            ],
          }),
          ...(evalLines.length ? evalLines : [exercise.exerciseName || '目標詞彙']).map(
            (line) =>
              new TableRow({
                children: [
                  new TableCell({
                    borders: thinBorder,
                    children: [new Paragraph({ children: [tRun(line, 12, true)], spacing: { before: 120, after: 120 } })],
                  }),
                  ...Array.from({ length: evalCols }, () =>
                    new TableCell({
                      borders: thinBorder,
                      children: [new Paragraph({ children: [tRun(' ', 12)] })],
                    })
                  ),
                ],
              })
          ),
        ],
      }),
      new Paragraph({ spacing: { after: 120 } }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                borders: thinBorder,
                children: [
                  new Paragraph({ children: [tRun(tg.parentCommentLabel, 12, true)] }),
                  new Paragraph({ spacing: { before: 320 }, children: [tRun(' ', 12)] }),
                ],
              }),
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                borders: thinBorder,
                children: [
                  new Paragraph({ children: [tRun(tg.therapistCommentLabel, 12, true)] }),
                  new Paragraph({ spacing: { before: 320 }, children: [tRun(' ', 12)] }),
                ],
              }),
            ],
          }),
        ],
      }),
      new Paragraph({ children: [new PageBreak()] })
    );
  }

  // Title for cards/worksheet section
  children.push(
    new Paragraph({
      children: [tRun(`${exercise.exerciseName}（${options.mode === 'worksheet' ? '工作紙' : '圖卡'}）`, 14, true, '1E3A8A')],
      spacing: { after: 80 },
    })
  );
  if (options.mode === 'worksheet' && options.instruction) {
    children.push(
      new Paragraph({
        children: [tRun(options.instruction, 12, false, '475569')],
        spacing: { after: 120 },
      })
    );
  }

  const cols = options.mode === 'grid' ? Math.max(1, options.gridCols) : 2;
  const rowsData: TableRow[] = [];

  for (let i = 0; i < items.length; i += cols) {
    onProgress?.(`正在處理圖卡 ${Math.min(i + cols, items.length)} / ${items.length}...`);
    const slice = items.slice(i, i + cols);
    const cells: TableCell[] = [];

    for (let j = 0; j < cols; j++) {
      const item = slice[j];
      if (!item) {
        cells.push(
          new TableCell({
            width: { size: Math.floor(100 / cols), type: WidthType.PERCENTAGE },
            borders: options.mode === 'worksheet' ? dashedBorder : thinBorder,
            children: [new Paragraph({ children: [tRun(' ')] })],
          })
        );
        continue;
      }

      const cellParagraphs: Paragraph[] = [];
      if (options.numberMode === 'all') {
        cellParagraphs.push(
          new Paragraph({
            alignment: AlignmentType.LEFT,
            children: [tRun(`${i + j + 1}.`, 11, true, '2563EB')],
          })
        );
      }

      if (item.type === 'image' && item.content) {
        const imgObj = await loadImageForDocx(item.content, cols >= 3 ? 110 : 150, cols >= 3 ? 95 : 120);
        if (imgObj) {
          cellParagraphs.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new ImageRun({
                  type: 'png',
                  data: imgObj.data,
                  transformation: { width: imgObj.width, height: imgObj.height },
                }),
              ],
            })
          );
        }
      } else {
        cellParagraphs.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [tRun(item.content || '🖼️', 28)],
          })
        );
      }

      if (options.showCaption) {
        cellParagraphs.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 60 },
            children: [tRun(item.word, 12, true)],
          })
        );
      }
      if (options.showQuestion && item.question) {
        cellParagraphs.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [tRun(item.question, 10, false, '1E3A8A')],
          })
        );
      }
      if (options.showHint && item.hint) {
        cellParagraphs.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [tRun(`提示：${item.hint}`, 10, false, '92400E')],
          })
        );
      }
      if (options.showFeedback && item.feedback) {
        cellParagraphs.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [tRun(`回饋：${item.feedback}`, 10, false, '065F46')],
          })
        );
      }

      cells.push(
        new TableCell({
          width: { size: Math.floor(100 / cols), type: WidthType.PERCENTAGE },
          borders: options.mode === 'worksheet' ? dashedBorder : thinBorder,
          verticalAlign: VerticalAlign.CENTER,
          children: cellParagraphs,
        })
      );
    }

    rowsData.push(new TableRow({ children: cells }));
  }

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: rowsData,
    })
  );

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `${safeFileName(exercise.exerciseName)}.docx`);
}

/**
 * Helper: load an image (data URL or remote URL) to measure its true aspect ratio
 * and normalize WebP to JPEG/PNG so PowerPoint, Keynote, and Google Slides render it cleanly.
 */
async function prepareImageForPptx(
  src: string
): Promise<{ data: string; width: number; height: number } | null> {
  if (!src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (!width || !height) {
        resolve(null);
        return;
      }
      // PowerPoint on older platforms/viewers can mishandle data:image/webp dimensions
      const needsConvert = src.startsWith('data:image/webp') || !src.startsWith('data:image/');
      if (!needsConvert) {
        resolve({ data: src, width, height });
        return;
      }
      try {
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        const ctx = c.getContext('2d');
        if (!ctx) {
          resolve({ data: src, width, height });
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve({ data: c.toDataURL('image/jpeg', 0.9), width, height });
      } catch {
        resolve({ data: src, width, height });
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function fitRectContain(
  imgW: number,
  imgH: number,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
) {
  const scale = Math.min(boxW / imgW, boxH / imgH);
  const w = imgW * scale;
  const h = imgH * scale;
  return {
    x: boxX + (boxW - w) / 2,
    y: boxY + (boxH - h) / 2,
    w,
    h,
  };
}

/**
 * 5. Generate 16:9 PPTX presentation with independent editable elements & speaker notes
 */
export async function generatePptxExport(
  exercise: Exercise,
  options: PptxExportOptions,
  onProgress?: (msg: string) => void
) {
  onProgress?.('正在產生 16:9 PowerPoint 簡報...');
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.title = exercise.exerciseName;

  const tg = normalizeTeachingGuide(exercise.teachingGuide);
  const items = exercise.items.filter((i) => !i.hidden);
  const playItems = options.shuffleCards ? [...items].sort(() => Math.random() - 0.5) : items;

  // Slide 1: Cover
  if (options.includeCover) {
    const s1 = pptx.addSlide();
    s1.background = { color: 'F0F7FF' };
    s1.addShape('roundRect', {
      x: 3.3,
      y: 0.9,
      w: 3.4,
      h: 0.48,
      fill: { color: '2563EB' },
      line: { color: '2563EB' },
      rectRadius: 0.2,
    });
    s1.addText(tg.docTitle || '言語治療互動教學', {
      x: 3.3,
      y: 0.9,
      w: 3.4,
      h: 0.48,
      fontSize: 14,
      bold: true,
      color: 'FFFFFF',
      align: 'center',
      valign: 'middle',
      fontFace: 'DFKai-SB',
    });
    s1.addText(options.coverTitle || exercise.exerciseName, {
      x: 0.8,
      y: 1.7,
      w: 8.4,
      h: 1.35,
      fontSize: 38,
      bold: true,
      color: '0F172A',
      align: 'center',
      valign: 'middle',
      fontFace: 'DFKai-SB',
    });
    if (options.coverSub) {
      s1.addText(options.coverSub, {
        x: 1.1,
        y: 3.15,
        w: 7.8,
        h: 0.7,
        fontSize: 18,
        color: '475569',
        align: 'center',
        valign: 'middle',
        fontFace: 'DFKai-SB',
      });
    }
    s1.addText(`${tg.schoolName || ''}  ${tg.dateText || ''}`.trim(), {
      x: 1.0,
      y: 4.35,
      w: 8.0,
      h: 0.45,
      fontSize: 13,
      color: '64748B',
      align: 'center',
      valign: 'middle',
      fontFace: 'DFKai-SB',
    });
  }

  // Slide 2+: Teaching Guide grouped by shared steps
  if (options.includeGuide) {
    const blocks = getGroupedStepBlocks(tg);
    blocks.forEach((b, idx) => {
      const s = pptx.addSlide();
      s.background = { color: 'FFFFFF' };
      s.addShape('rect', { x: 0, y: 0, w: 10, h: 0.75, fill: { color: '1E3A8A' } });
      const tag = blocks.length > 1 ? ` (${idx + 1}/${blocks.length})` : '';
      s.addText(`教學指引${tag}｜${tg.schoolName ? tg.schoolName + ' ' : ''}${tg.docTitle}`, {
        x: 0.45,
        y: 0.12,
        w: 9.1,
        h: 0.5,
        fontSize: 16,
        bold: true,
        color: 'FFFFFF',
        valign: 'middle',
        fontFace: 'DFKai-SB',
      });
      s.addShape('roundRect', {
        x: 0.45,
        y: 0.95,
        w: 9.1,
        h: 0.8,
        fill: { color: 'EFF6FF' },
        line: { color: 'BFDBFE', width: 1.5 },
        rectRadius: 0.1,
      });
      s.addText(`${b.stepTitle}：${b.combinedGoalText || exercise.exerciseName}`, {
        x: 0.65,
        y: 1.0,
        w: 8.7,
        h: 0.7,
        fontSize: 15,
        bold: true,
        color: '1E293B',
        valign: 'middle',
        fontFace: 'DFKai-SB',
      });
      s.addText(
        b.stepsText || '（尚未填寫練習步驟，請在後台「教學指引／家課紙」設定）',
        {
          x: 0.55,
          y: 1.95,
          w: 8.9,
          h: 3.1,
          fontSize: 15,
          color: '334155',
          valign: 'top',
          fontFace: 'DFKai-SB',
        }
      );
    });
  }

  // Card slides
  for (let i = 0; i < playItems.length; i++) {
    const item = playItems[i];
    onProgress?.(`正在產生投影片 ${i + 1} / ${playItems.length}...`);

    const preparedImg =
      item.type === 'image' && item.content
        ? await prepareImageForPptx(item.content)
        : null;

    const makeCardSlide = (hideCaption: boolean) => {
      const s = pptx.addSlide();
      s.background = { color: 'F8FAFC' };

      // Header bar
      s.addText(`${exercise.exerciseName}  (${i + 1} / ${playItems.length})`, {
        x: 0.45,
        y: 0.2,
        w: 6.5,
        h: 0.35,
        fontSize: 12,
        bold: true,
        color: '64748B',
        fontFace: 'DFKai-SB',
      });

      const hasQuestion = !!(options.showQuestion && item.question);
      if (hasQuestion) {
        s.addText(item.question!, {
          x: 0.5,
          y: 0.52,
          w: 9.0,
          h: 0.48,
          fontSize: 18,
          bold: true,
          color: '1E3A8A',
          align: 'center',
          fontFace: 'DFKai-SB',
        });
      }

      // White card container
      const cardX = 1.6;
      const cardW = 6.8;
      const cardY = hasQuestion ? 1.06 : 0.62;
      const cardH = hideCaption ? (hasQuestion ? 3.85 : 4.25) : hasQuestion ? 3.35 : 3.72;
      s.addShape('roundRect', {
        x: cardX,
        y: cardY,
        w: cardW,
        h: cardH,
        fill: { color: 'FFFFFF' },
        line: { color: 'CBD5E1', width: 2 },
        rectRadius: 0.16,
      });

      const padX = 0.25;
      const padY = 0.16;
      if (preparedImg) {
        const fitted = fitRectContain(
          preparedImg.width,
          preparedImg.height,
          cardX + padX,
          cardY + padY,
          cardW - padX * 2,
          cardH - padY * 2
        );
        s.addImage({
          data: preparedImg.data,
          x: fitted.x,
          y: fitted.y,
          w: fitted.w,
          h: fitted.h,
        });
      } else if (item.type !== 'image') {
        s.addText(item.content || '🖼️', {
          x: cardX + padX,
          y: cardY + padY,
          w: cardW - padX * 2,
          h: cardH - padY * 2,
          fontSize: 96,
          align: 'center',
          valign: 'middle',
        });
      }

      if (!hideCaption && options.showCaption) {
        s.addText(item.word, {
          x: 1.2,
          y: cardY + cardH + 0.1,
          w: 7.6,
          h: 0.62,
          fontSize: 32,
          bold: true,
          color: '0F172A',
          align: 'center',
          valign: 'middle',
          fontFace: 'DFKai-SB',
        });
      } else if (hideCaption) {
        s.addText('想一想：呢個係咩／佢做緊咩呀？', {
          x: 1.2,
          y: cardY + cardH + 0.08,
          w: 7.6,
          h: 0.42,
          fontSize: 16,
          bold: true,
          color: 'D97706',
          align: 'center',
          fontFace: 'DFKai-SB',
        });
      }

      if (!hideCaption && options.showHint && item.hint) {
        s.addText(`提示：${item.hint}`, {
          x: 1.0,
          y: 5.08,
          w: 8.0,
          h: 0.36,
          fontSize: 13,
          color: '92400E',
          align: 'center',
          fontFace: 'DFKai-SB',
        });
      }

      const notes: string[] = [`答案：${item.word}`];
      if (item.hint) notes.push(`提示語：${item.hint}`);
      if (item.feedback) notes.push(`回饋語：${item.feedback}`);
      if (item.wrongFeedback) notes.push(`答錯提示：${item.wrongFeedback}`);
      s.addNotes(notes.join('\n'));
    };

    if (options.includeThinkFirst) {
      makeCardSlide(true);
    }
    makeCardSlide(false);
  }

  await pptx.writeFile({ fileName: `${safeFileName(exercise.exerciseName)}.pptx` });
}
