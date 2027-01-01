import React, { useEffect, useMemo, useState } from 'react';
import { X, FileText, Download, Loader2, ClipboardPaste, Search, Check, Sparkles } from 'lucide-react';
import {
  PDF_THEMES,
  type BatchPoolItem,
  type Exercise,
  type ExerciseItem,
  type PdfExportOptions,
  type PptxExportOptions,
} from '../types';
import {
  compressDataUrlToFormat,
  estimateJsonBytes,
  formatBytes,
  packExerciseAssets,
  supportsWebpEncoding,
} from '../lib/utils';
import {
  downloadCsvTemplate,
  generateDocxExport,
  generatePdfExport,
  generatePptxExport,
} from '../services/exportService';

/* ==================== 1. PDF / Word Export Modal ==================== */

interface PdfExportModalProps {
  isOpen: boolean;
  exercise: Exercise;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  isOpen,
  exercise,
  onClose,
  onToast,
}) => {
  const [opts, setOpts] = useState<PdfExportOptions>({
    mode: 'worksheet',
    instruction: '請先閱讀題目或聽讀音，再從剪貼頁剪下正確圖卡並貼在對應方格內。',
    rowsPerPage: 4,
    cutoutCols: 3,
    cutoutRows: 4,
    duplicateMode: 'dedupe_wrong',
    themeId: 'sky',
    customBgColor: '',
    gridScope: 'visible_only',
    gridCols: 2,
    gridRows: 4,
    gridEmptyMode: 'smart_fill',
    showCaption: true,
    numberMode: 'all',
    showQuestion: false,
    showHint: false,
    showFeedback: false,
    fontCaptionPx: 15,
    fontHintPx: 13,
    fontTitleScale: 'normal',
    includeGuide: true,
  });
  const [busyMsg, setBusyMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const activeItemsCount =
    opts.mode === 'grid' && opts.gridScope === 'visible_only'
      ? exercise.items.filter((i) => !i.hidden).length
      : exercise.items.length;

  const runPdf = async () => {
    setBusyMsg('正在準備 PDF 版面...');
    try {
      await generatePdfExport(exercise, opts, setBusyMsg);
      onToast('✅ PDF 已產生並開始下載');
      onClose();
    } catch (e: any) {
      onToast(`❌ PDF 產生失敗：${e?.message || '未知錯誤'}`);
    } finally {
      setBusyMsg(null);
    }
  };

  const runDocx = async () => {
    setBusyMsg('正在準備 Word (.docx)...');
    try {
      await generateDocxExport(exercise, opts, setBusyMsg);
      onToast('✅ Word (.docx) 已產生並開始下載');
      onClose();
    } catch (e: any) {
      onToast(`❌ Word 匯出失敗：${e?.message || '未知錯誤'}`);
    } finally {
      setBusyMsg(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[140] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-violet-50">
          <h3 className="font-bold text-violet-900">📄 PDF 工作紙與 Word 列印設定</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-violet-100 text-violet-700">
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3.5 text-sm">
          {/* Tabs */}
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setOpts({ ...opts, mode: 'worksheet' })}
              className={`py-2 rounded-lg text-xs font-bold transition ${
                opts.mode === 'worksheet' ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              ✂️ 剪貼配對工作紙
            </button>
            <button
              type="button"
              onClick={() => setOpts({ ...opts, mode: 'grid' })}
              className={`py-2 rounded-lg text-xs font-bold transition ${
                opts.mode === 'grid' ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              🃏 純鋪圖卡模式
            </button>
          </div>

          {opts.mode === 'worksheet' ? (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">✏️ 工作紙頂部指導語</label>
                <textarea
                  rows={2}
                  value={opts.instruction}
                  onChange={(e) => setOpts({ ...opts, instruction: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <label className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>每頁題數</span>
                  <select
                    value={opts.rowsPerPage}
                    onChange={(e) => setOpts({ ...opts, rowsPerPage: Number(e.target.value) })}
                    className="px-2 py-1 border border-slate-300 rounded-lg bg-white"
                  >
                    {[2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>{n} 題/頁</option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>剪貼卡 (橫×直)</span>
                  <span className="flex items-center gap-1">
                    <select
                      value={opts.cutoutCols}
                      onChange={(e) => setOpts({ ...opts, cutoutCols: Number(e.target.value) })}
                      className="px-1.5 py-1 border border-slate-300 rounded-lg bg-white"
                    >
                      {[2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                    ×
                    <select
                      value={opts.cutoutRows}
                      onChange={(e) => setOpts({ ...opts, cutoutRows: Number(e.target.value) })}
                      className="px-1.5 py-1 border border-slate-300 rounded-lg bg-white"
                    >
                      {[3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </span>
                </label>
              </div>

              <div className="flex flex-col gap-1.5 bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs">
                <label className="flex items-center gap-2 font-bold text-amber-900 cursor-pointer">
                  <input
                    type="radio"
                    checked={opts.duplicateMode === 'dedupe_wrong'}
                    onChange={() => setOpts({ ...opts, duplicateMode: 'dedupe_wrong' })}
                    className="accent-amber-600"
                  />
                  重複圖卡只印一張（推薦，節省紙張）
                </label>
                <label className="flex items-center gap-2 font-bold text-amber-900 cursor-pointer">
                  <input
                    type="radio"
                    checked={opts.duplicateMode === 'all'}
                    onChange={() => setOpts({ ...opts, duplicateMode: 'all' })}
                    className="accent-amber-600"
                  />
                  每題各自印出一張
                </label>
              </div>
            </>
          ) : (
            <div className="space-y-2.5 bg-blue-50/70 border border-blue-200 rounded-xl p-3 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-bold text-blue-900">每頁格數 (橫×直)</span>
                <span className="flex items-center gap-1.5">
                  <select
                    value={opts.gridCols}
                    onChange={(e) => setOpts({ ...opts, gridCols: Number(e.target.value) })}
                    className="px-2 py-1 border border-slate-300 rounded-lg bg-white"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>{n} 張</option>
                    ))}
                  </select>
                  ×
                  <select
                    value={opts.gridRows}
                    onChange={(e) => setOpts({ ...opts, gridRows: Number(e.target.value) })}
                    className="px-2 py-1 border border-slate-300 rounded-lg bg-white"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>{n} 行</option>
                    ))}
                  </select>
                  <span className="text-blue-700 font-bold">({opts.gridCols * opts.gridRows}張/頁)</span>
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-bold text-slate-700">最後一頁空格處理</span>
                <select
                  value={opts.gridEmptyMode}
                  onChange={(e) =>
                    setOpts({ ...opts, gridEmptyMode: e.target.value as PdfExportOptions['gridEmptyMode'] })
                  }
                  className="px-2 py-1 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="smart_fill">✨ 智能排版撐滿（無空格）</option>
                  <option value="hide_empty">🫥 維持尺寸，隱藏空格框線</option>
                  <option value="full_grid">⬜ 保留完整矩形格線</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-bold text-slate-700">編號與範圍</span>
                <div className="flex gap-2">
                  <select
                    value={opts.numberMode}
                    onChange={(e) =>
                      setOpts({ ...opts, numberMode: e.target.value as 'all' | 'none' })
                    }
                    className="px-2 py-1 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="all">顯示編號 1,2,3...</option>
                    <option value="none">不顯示編號</option>
                  </select>
                  <select
                    value={opts.gridScope}
                    onChange={(e) =>
                      setOpts({ ...opts, gridScope: e.target.value as 'all' | 'visible_only' })
                    }
                    className="px-2 py-1 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="visible_only">只印顯示中</option>
                    <option value="all">包含已隱藏</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Theme Swatches */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700">🎨 工作紙配色與底色</span>
              <label className="flex items-center gap-1.5 text-slate-600 cursor-pointer">
                <span>自訂底色</span>
                <input
                  type="color"
                  value={opts.customBgColor || PDF_THEMES.find((t) => t.id === opts.themeId)?.bg || '#F0F7FF'}
                  onChange={(e) => setOpts({ ...opts, customBgColor: e.target.value })}
                  className="w-7 h-5 border border-slate-300 rounded cursor-pointer"
                />
              </label>
            </div>
            <div className="flex gap-2 flex-wrap">
              {PDF_THEMES.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setOpts({ ...opts, themeId: th.id, customBgColor: '' })}
                  className={`px-3 py-1 rounded-full text-xs font-bold border-2 transition ${
                    opts.themeId === th.id && !opts.customBgColor
                      ? 'border-slate-800 scale-105'
                      : 'border-transparent'
                  }`}
                  style={{ backgroundColor: th.bg, color: th.accent }}
                >
                  {th.name}
                </button>
              ))}
            </div>
          </div>

          {/* Toggles */}
          <div className="bg-teal-50/70 border border-teal-200 rounded-xl p-3 flex flex-wrap gap-3 text-xs font-bold text-teal-900">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={opts.showCaption}
                onChange={(e) => setOpts({ ...opts, showCaption: e.target.checked })}
                className="accent-teal-600"
              />
              顯示文字 (Caption)
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={opts.showQuestion}
                onChange={(e) => setOpts({ ...opts, showQuestion: e.target.checked })}
                className="accent-teal-600"
              />
              引入提問
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={opts.showHint}
                onChange={(e) => setOpts({ ...opts, showHint: e.target.checked })}
                className="accent-teal-600"
              />
              提示語
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={opts.showFeedback}
                onChange={(e) => setOpts({ ...opts, showFeedback: e.target.checked })}
                className="accent-teal-600"
              />
              回饋語
            </label>
          </div>

          {/* Font sizes */}
          <div className="bg-orange-50/70 border border-orange-200 rounded-xl p-3 flex flex-wrap gap-3 items-center text-xs font-bold text-orange-900">
            <label className="flex items-center gap-1">
              <span>Caption:</span>
              <select
                value={opts.fontCaptionPx}
                onChange={(e) => setOpts({ ...opts, fontCaptionPx: Number(e.target.value) })}
                className="px-1.5 py-1 border border-slate-300 rounded bg-white text-slate-800"
              >
                {[12, 14, 15, 17, 19, 22].map((s) => (
                  <option key={s} value={s}>{s}px</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1">
              <span>提示:</span>
              <select
                value={opts.fontHintPx}
                onChange={(e) => setOpts({ ...opts, fontHintPx: Number(e.target.value) })}
                className="px-1.5 py-1 border border-slate-300 rounded bg-white text-slate-800"
              >
                {[11, 13, 14, 16, 18].map((s) => (
                  <option key={s} value={s}>{s}px</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1">
              <span>標題:</span>
              <select
                value={opts.fontTitleScale}
                onChange={(e) =>
                  setOpts({ ...opts, fontTitleScale: e.target.value as PdfExportOptions['fontTitleScale'] })
                }
                className="px-1.5 py-1 border border-slate-300 rounded bg-white text-slate-800"
              >
                <option value="small">小</option>
                <option value="normal">中</option>
                <option value="large">大</option>
                <option value="xlarge">特大</option>
              </select>
            </label>
          </div>

          <label className="flex items-center gap-2 bg-yellow-50 border border-yellow-300 rounded-xl p-3 text-xs font-bold text-yellow-900 cursor-pointer">
            <input
              type="checkbox"
              checked={opts.includeGuide}
              onChange={(e) => setOpts({ ...opts, includeGuide: e.target.checked })}
              className="w-4 h-4 accent-yellow-600"
            />
            📋 一併匯出「教學指引／家課紙」作為第 1 頁
          </label>

          <div className="bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 text-xs font-bold text-blue-800">
            預計輸出：{activeItemsCount} 張圖卡 {opts.includeGuide ? '（含第 1 頁教學指引）' : ''}
          </div>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          {busyMsg ? (
            <div className="flex items-center gap-2 text-sm font-bold text-violet-700 mr-auto">
              <Loader2 size={16} className="animate-spin" /> {busyMsg}
            </div>
          ) : null}
          <button
            type="button"
            disabled={!!busyMsg}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 text-slate-600 text-xs font-bold hover:bg-slate-100 disabled:opacity-50"
          >
            取消
          </button>
          <button
            type="button"
            disabled={!!busyMsg}
            onClick={runDocx}
            className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 flex items-center gap-1.5 disabled:opacity-50"
          >
            <FileText size={14} /> 匯出 Word (.docx)
          </button>
          <button
            type="button"
            disabled={!!busyMsg}
            onClick={runPdf}
            className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-bold hover:bg-violet-700 flex items-center gap-1.5 disabled:opacity-50"
          >
            <Download size={14} /> 立即產生 PDF
          </button>
        </div>
      </div>
    </div>
  );
};

/* ==================== 2. PPTX Export Modal ==================== */

interface PptxExportModalProps {
  isOpen: boolean;
  exercise: Exercise;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const PptxExportModal: React.FC<PptxExportModalProps> = ({
  isOpen,
  exercise,
  onClose,
  onToast,
}) => {
  const [opts, setOpts] = useState<PptxExportOptions>({
    includeCover: true,
    coverTitle: exercise.exerciseName,
    coverSub: '粵語言語治療圖卡互動教材',
    includeGuide: true,
    includeThinkFirst: false,
    showCaption: true,
    showQuestion: true,
    showHint: true,
    shuffleCards: false,
  });
  const [busyMsg, setBusyMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setOpts((prev) => ({ ...prev, coverTitle: exercise.exerciseName }));
    }
  }, [isOpen, exercise.exerciseName]);

  if (!isOpen) return null;

  const runPptx = async () => {
    setBusyMsg('正在產生簡報...');
    try {
      await generatePptxExport(exercise, opts, setBusyMsg);
      onToast('✅ 16:9 PPTX 簡報已下載');
      onClose();
    } catch (e: any) {
      onToast(`❌ PPTX 產生失敗：${e?.message || '未知錯誤'}`);
    } finally {
      setBusyMsg(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[140] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-orange-50 border-b border-orange-200 flex items-center justify-between">
          <h3 className="font-bold text-orange-900">📽️ 匯出 16:9 PowerPoint 簡報</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-orange-100 text-orange-700">
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-3 text-sm">
          <label className="flex items-center gap-2 font-bold text-slate-700 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={opts.includeCover}
              onChange={(e) => setOpts({ ...opts, includeCover: e.target.checked })}
              className="accent-orange-600"
            />
            加入封面投影片
          </label>
          {opts.includeCover && (
            <div className="grid grid-cols-1 gap-2 pl-5">
              <input
                type="text"
                value={opts.coverTitle}
                onChange={(e) => setOpts({ ...opts, coverTitle: e.target.value })}
                placeholder="封面主標題"
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
              />
              <input
                type="text"
                value={opts.coverSub}
                onChange={(e) => setOpts({ ...opts, coverSub: e.target.value })}
                placeholder="封面副標題"
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
              />
            </div>
          )}

          <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-bold text-slate-700">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={opts.includeGuide}
                onChange={(e) => setOpts({ ...opts, includeGuide: e.target.checked })}
                className="accent-orange-600"
              />
              第 2 頁起加入「教學指引」（依步驟分組自動分頁）
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={opts.includeThinkFirst}
                onChange={(e) => setOpts({ ...opts, includeThinkFirst: e.target.checked })}
                className="accent-orange-600"
              />
              每張圖卡前先加一頁「先想一想（隱藏答案文字）」
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={opts.showCaption}
                onChange={(e) => setOpts({ ...opts, showCaption: e.target.checked })}
                className="accent-orange-600"
              />
              顯示答案文字
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={opts.showQuestion}
                onChange={(e) => setOpts({ ...opts, showQuestion: e.target.checked })}
                className="accent-orange-600"
              />
              顯示引入提問
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={opts.showHint}
                onChange={(e) => setOpts({ ...opts, showHint: e.target.checked })}
                className="accent-orange-600"
              />
              顯示提示語
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={opts.shuffleCards}
                onChange={(e) => setOpts({ ...opts, shuffleCards: e.target.checked })}
                className="accent-orange-600"
              />
              隨機打亂圖卡順序
            </label>
          </div>
          <p className="text-[11px] text-slate-500">
            匯出的每張圖卡皆為獨立文字框與圖片物件，方便在 PowerPoint 自由排版，答案與回饋已寫入演講者備忘稿。
          </p>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          {busyMsg && (
            <span className="mr-auto text-xs font-bold text-orange-700 flex items-center gap-1.5">
              <Loader2 size={14} className="animate-spin" /> {busyMsg}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 text-slate-600 text-xs font-bold"
          >
            取消
          </button>
          <button
            type="button"
            disabled={!!busyMsg}
            onClick={runPptx}
            className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 disabled:opacity-50"
          >
            立即匯出 PPTX
          </button>
        </div>
      </div>
    </div>
  );
};

/* ==================== 3. Optimize Images Modal (WebP) ==================== */

interface OptimizeImagesModalProps {
  isOpen: boolean;
  exercise: Exercise;
  onApply: (updated: Exercise) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const OptimizeImagesModal: React.FC<OptimizeImagesModalProps> = ({
  isOpen,
  exercise,
  onApply,
  onClose,
  onToast,
}) => {
  const [preset, setPreset] = useState<'hq' | 'balanced' | 'compact'>('balanced');
  const [busy, setBusy] = useState(false);

  const stats = useMemo(() => {
    const rawBytes = estimateJsonBytes(exercise);
    const packedBytes = estimateJsonBytes(packExerciseAssets(exercise));
    const imgCount =
      exercise.items.filter((i) => i.type === 'image' && i.content.startsWith('data:image/')).length +
      (exercise.batchPool || []).filter((b) => b.type === 'image' && b.content.startsWith('data:image/')).length;
    return { rawBytes, packedBytes, imgCount };
  }, [exercise]);

  if (!isOpen) return null;

  const hasWebp = supportsWebpEncoding();
  const presets = {
    hq: { label: '高畫質清晰', dim: 760, quality: 0.85, desc: '長邊 760px · 品質 85%（適合列印與大螢幕）' },
    balanced: { label: '均衡推薦', dim: 640, quality: 0.8, desc: '長邊 640px · 品質 80%（體積與清晰度最佳平衡）' },
    compact: { label: '超輕量分享', dim: 480, quality: 0.74, desc: '長邊 480px · 品質 74%（適合手機快速傳輸）' },
  };

  const handleCompress = async () => {
    setBusy(true);
    try {
      const cfg = presets[preset];
      const newItems = await Promise.all(
        exercise.items.map(async (it) =>
          it.type === 'image' && it.content.startsWith('data:image/')
            ? { ...it, content: await compressDataUrlToFormat(it.content, cfg.dim, cfg.quality, true) }
            : it
        )
      );
      const newPool = exercise.batchPool
        ? await Promise.all(
            exercise.batchPool.map(async (b) =>
              b.type === 'image' && b.content.startsWith('data:image/')
                ? { ...b, content: await compressDataUrlToFormat(b.content, cfg.dim, cfg.quality, true) }
                : b
            )
          )
        : undefined;
      const updated: Exercise = {
        ...exercise,
        items: newItems,
        ...(newPool ? { batchPool: newPool } : {}),
      };
      const newPacked = estimateJsonBytes(packExerciseAssets(updated));
      onApply(updated);
      onToast(
        `✅ 瘦身完成！匯出估計大小：${formatBytes(stats.packedBytes)} → ${formatBytes(newPacked)}`
      );
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[140] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between">
          <h3 className="font-bold text-emerald-900">🪄 一鍵瘦身圖片</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-emerald-100 text-emerald-700">
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-sm">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">內含圖片數量</span>
              <span className="font-bold text-slate-800">{stats.imgCount} 張</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">原始記憶體大小</span>
              <span className="font-bold text-slate-700">{formatBytes(stats.rawBytes)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">自動去重後匯出 JSON 大小</span>
              <span className="font-bold text-emerald-700">{formatBytes(stats.packedBytes)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">瀏覽器 WebP 編碼支援</span>
              <span className="font-bold text-blue-700">{hasWebp ? '支援 WebP' : '使用 JPEG'}</span>
            </div>
          </div>

          <div className="space-y-2">
            {(['hq', 'balanced', 'compact'] as const).map((key) => {
              const p = presets[key];
              return (
                <label
                  key={key}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border-2 cursor-pointer transition ${
                    preset === key
                      ? 'border-emerald-500 bg-emerald-50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    checked={preset === key}
                    onChange={() => setPreset(key)}
                    className="mt-1 accent-emerald-600"
                  />
                  <div>
                    <div className="font-bold text-slate-800 text-xs">{p.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{p.desc}</div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 text-slate-600 text-xs font-bold"
          >
            取消
          </button>
          <button
            type="button"
            disabled={busy || stats.imgCount === 0}
            onClick={handleCompress}
            className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 flex items-center gap-1.5 disabled:opacity-50"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            開始瘦身
          </button>
        </div>
      </div>
    </div>
  );
};

/* ==================== 4. Batch Table Import / Caption Update Modal ==================== */

interface BatchTableImportModalProps {
  isOpen: boolean;
  exercise: Exercise;
  onApply: (items: ExerciseItem[], updatedPool?: BatchPoolItem[]) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const BatchTableImportModal: React.FC<BatchTableImportModalProps> = ({
  isOpen,
  exercise,
  onApply,
  onClose,
  onToast,
}) => {
  const [mode, setMode] = useState<'update' | 'create'>('update');
  const [rawText, setRawText] = useState('');

  if (!isOpen) return null;

  const parseRows = (text: string): string[][] => {
    return text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !/^\|[\s\-:|]+\|$/.test(line))
      .map((line) => {
        if (line.includes('\t')) return line.split('\t').map((s) => s.trim());
        if (line.includes('|'))
          return line
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((s) => s.trim());
        return line.split(',').map((s) => s.trim().replace(/^"|"$/g, ''));
      })
      .filter((cols) => cols.length > 0 && !(cols[0] === '題號' && /名稱|caption/i.test(cols[1] || '')));
  };

  const handleApply = () => {
    const rows = parseRows(rawText);
    if (!rows.length) {
      onToast('⚠️ 找不到有效的表格內容，請先貼上 Tab 或 Markdown 表格');
      return;
    }

    if (mode === 'update') {
      const nextItems = exercise.items.map((it) => ({ ...it }));
      let updatedCount = 0;

      rows.forEach((cols, rIdx) => {
        const numParsed = parseInt(cols[0], 10);
        const targetIdx = !isNaN(numParsed) && numParsed >= 1 ? numParsed - 1 : rIdx;
        if (targetIdx < 0 || targetIdx >= nextItems.length) return;

        const hasLeadingNum = !isNaN(numParsed) && cols.length >= 2;
        const offset = hasLeadingNum ? 1 : 0;
        if (cols[offset]) nextItems[targetIdx].word = cols[offset];
        if (cols[offset + 1] !== undefined && cols[offset + 1] !== '')
          nextItems[targetIdx].question = cols[offset + 1];
        if (cols[offset + 2] !== undefined && cols[offset + 2] !== '')
          nextItems[targetIdx].hint = cols[offset + 2];
        if (cols[offset + 3] !== undefined && cols[offset + 3] !== '')
          nextItems[targetIdx].feedback = cols[offset + 3];
        if (cols[offset + 4] !== undefined && cols[offset + 4] !== '')
          nextItems[targetIdx].wrongFeedback = cols[offset + 4];
        updatedCount++;
      });

      onApply(nextItems);
      onToast(`✅ 已更新 ${updatedCount} 題資料`);
    } else {
      const created: ExerciseItem[] = rows.map((cols, idx) => {
        const hasLeadingNum = !isNaN(parseInt(cols[0], 10)) && cols.length >= 2;
        const offset = hasLeadingNum ? 1 : 0;
        return {
          id: `tbl-${Date.now()}-${idx}`,
          word: cols[offset] || `新題目 ${idx + 1}`,
          content: '📝',
          type: 'emoji',
          ...(cols[offset + 1] ? { question: cols[offset + 1] } : {}),
          ...(cols[offset + 2] ? { hint: cols[offset + 2] } : {}),
          ...(cols[offset + 3] ? { feedback: cols[offset + 3] } : {}),
          ...(cols[offset + 4] ? { wrongFeedback: cols[offset + 4] } : {}),
        };
      });
      onApply([...exercise.items, ...created]);
      onToast(`✅ 已批次新增 ${created.length} 題`);
    }
    setRawText('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[140] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-blue-50 border-b border-blue-200 flex items-center justify-between">
          <h3 className="font-bold text-blue-900">📊 表格批次匯入 ／ 依題號更新 Caption</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-blue-100 text-blue-700">
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setMode('update')}
              className={`py-2 rounded-lg text-xs font-bold ${
                mode === 'update' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              🔄 依題號更新現有題目
            </button>
            <button
              type="button"
              onClick={() => setMode('create')}
              className={`py-2 rounded-lg text-xs font-bold ${
                mode === 'create' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              ➕ 批次新增題目
            </button>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>欄位順序：<b>題號｜名稱(Caption)｜引入提問｜提示語｜正確回饋｜錯誤回饋</b>（支援 Excel / Tab / Markdown 表格）</span>
            <button
              type="button"
              onClick={() => downloadCsvTemplate(exercise)}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold whitespace-nowrap"
            >
              📥 下載 CSV 範本
            </button>
          </div>

          <textarea
            rows={8}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={`範例：\n1\t跑步\t佢做緊咩呀？\t用腳快跑\t答啱啦，佢喺度跑步！\n2\t食飯\t佢做緊咩呀？\t揸住碗同筷子\t好叻呀！`}
            className="w-full p-3 border border-slate-300 rounded-xl text-xs font-mono leading-relaxed"
          />
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 text-slate-600 text-xs font-bold"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
          >
            套用表格內容
          </button>
        </div>
      </div>
    </div>
  );
};

/* ==================== 5. Reusable Asset Palette Modal ==================== */

export type ReusableCard = {
  key: string;
  word: string;
  content: string;
  type: 'image' | 'emoji';
  sourceName: string;
};

interface AssetPaletteModalProps {
  isOpen: boolean;
  currentExercise: Exercise;
  allExercises: Exercise[];
  multiSelect?: boolean;
  onSelect: (cards: ReusableCard[]) => void;
  onClose: () => void;
}

export const AssetPaletteModal: React.FC<AssetPaletteModalProps> = ({
  isOpen,
  currentExercise,
  allExercises,
  multiSelect = false,
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedKeys([]);
    }
  }, [isOpen]);

  const allCards = useMemo<ReusableCard[]>(() => {
    const out: ReusableCard[] = [];
    const seen = new Set<string>();
    const add = (word: string, content: string, type: 'image' | 'emoji', sourceName: string) => {
      if (!content) return;
      const sig = `${type}:${word}:${content.slice(0, 64)}:${content.length}`;
      if (seen.has(sig)) return;
      seen.add(sig);
      out.push({ key: sig, word, content, type, sourceName });
    };

    currentExercise.batchPool?.forEach((b) => add(b.word, b.content, b.type, '批次圖片區'));
    currentExercise.items.forEach((it) => add(it.word, it.content, it.type, '目前練習'));
    allExercises.forEach((ex) => {
      if (ex.id === currentExercise.id) return;
      ex.items.forEach((it) => add(it.word, it.content, it.type, ex.exerciseName));
      ex.batchPool?.forEach((b) => add(b.word, b.content, b.type, `${ex.exerciseName}(批次)`));
    });
    return out;
  }, [currentExercise, allExercises]);

  if (!isOpen) return null;

  const filtered = query.trim()
    ? allCards.filter(
        (c) =>
          c.word.toLowerCase().includes(query.toLowerCase()) ||
          c.sourceName.toLowerCase().includes(query.toLowerCase())
      )
    : allCards;

  const toggle = (card: ReusableCard) => {
    if (!multiSelect) {
      onSelect([card]);
      onClose();
      return;
    }
    setSelectedKeys((prev) =>
      prev.includes(card.key) ? prev.filter((k) => k !== card.key) : [...prev, card.key]
    );
  };

  return (
    <div className="fixed inset-0 z-[145] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[86vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3 bg-indigo-50 border-b border-indigo-200 flex items-center justify-between">
          <h3 className="font-bold text-indigo-900">📚 重用圖卡（跨練習／批次圖片區）</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-indigo-100 text-indigo-700">
            <X size={20} />
          </button>
        </div>

        <div className="p-4 border-b border-slate-100 flex items-center gap-2">
          <Search size={16} className="text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜尋圖卡名稱或來源練習..."
            className="flex-1 text-sm outline-none"
          />
        </div>

        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
          {filtered.length === 0 ? (
            <div className="col-span-full py-12 text-center text-sm text-slate-400">找不到符合的圖卡</div>
          ) : (
            filtered.map((card) => {
              const isSel = selectedKeys.includes(card.key);
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => toggle(card)}
                  className={`relative border-2 rounded-xl overflow-hidden text-left transition flex flex-col ${
                    isSel ? 'border-emerald-500 bg-emerald-50 shadow-md' : 'border-slate-200 hover:border-indigo-400 bg-white'
                  }`}
                >
                  <div className="aspect-[4/3] w-full bg-slate-50 flex items-center justify-center overflow-hidden p-1.5">
                    {card.type === 'image' ? (
                      <img src={card.content} alt={card.word} className="w-full h-full object-contain" />
                    ) : (
                      <span className="text-4xl">{card.content}</span>
                    )}
                  </div>
                  <div className="p-1.5 border-t border-slate-100 w-full">
                    <div className="text-xs font-bold text-slate-800 truncate text-center">{card.word}</div>
                    <div className="text-[10px] text-slate-400 truncate text-center">{card.sourceName}</div>
                  </div>
                  {isSel && (
                    <div className="absolute top-1 right-1 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                      <Check size={12} />
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>

        {multiSelect && (
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
            <span className="text-xs font-bold text-slate-600">已選 {selectedKeys.length} 張</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-600"
              >
                取消
              </button>
              <button
                type="button"
                disabled={selectedKeys.length === 0}
                onClick={() => {
                  onSelect(allCards.filter((c) => selectedKeys.includes(c.key)));
                  onClose();
                }}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50"
              >
                加入所選圖卡
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ==================== 6. Paste Image Catcher Modal ==================== */

interface PasteCatcherModalProps {
  isOpen: boolean;
  onPasteImage: (dataUrl: string) => void;
  onClose: () => void;
}

export const PasteCatcherModal: React.FC<PasteCatcherModalProps> = ({
  isOpen,
  onPasteImage,
  onClose,
}) => {
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setErr('');
    const handler = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            const reader = new FileReader();
            reader.onload = () => {
              onPasteImage(String(reader.result || ''));
              onClose();
            };
            reader.readAsDataURL(blob);
            return;
          }
        }
      }
      setErr('剪貼簿中沒有偵測到圖片，請先複製圖片後再按 Ctrl+V / Cmd+V。');
    };
    window.addEventListener('paste', handler);
    return () => window.removeEventListener('paste', handler);
  }, [isOpen, onPasteImage, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[145] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 text-center space-y-4">
        <div className="w-14 h-14 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto">
          <ClipboardPaste size={28} />
        </div>
        <h3 className="font-bold text-slate-800 text-lg">貼上圖片</h3>
        <p className="text-xs text-slate-500 leading-relaxed">
          請直接按下鍵盤 <b className="text-slate-700">Ctrl + V</b>（Mac 為 <b className="text-slate-700">Cmd + V</b>）貼上剛剛複製的截圖或圖片。
        </p>
        {err && <p className="text-xs text-red-600 font-bold">{err}</p>}
        <button
          type="button"
          onClick={onClose}
          className="px-5 py-2 rounded-xl border border-slate-300 text-slate-600 text-xs font-bold hover:bg-slate-50"
        >
          取消
        </button>
      </div>
    </div>
  );
};
