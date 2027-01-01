import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Plus,
  Trash2,
  Download,
  Upload,
  Edit3,
  Copy,
  Play,
  ArrowUp,
  ArrowDown,
  Undo2,
  Image as ImageIcon,
  ClipboardPaste,
  Crop,
  Layers,
  Eye,
  EyeOff,
  Save,
  ChevronDown,
  ChevronUp,
  Map as MapIcon,
  Table as TableIcon,
  ClipboardList,
  FileText,
  Presentation,
  Wand2,
  Globe,
  Loader2,
  QrCode,
  Shuffle,
  Check,
  AlertCircle,
} from 'lucide-react';
import type { BatchPoolItem, Exercise, ExerciseItem, TeachingGuide } from '../types';
import {
  cleanFilenameToWord,
  compressDataUrlToFormat,
  normalizeImportUrl,
  normalizeImportedExercise,
  readFileAsDataUrl,
} from '../lib/utils';
import { exportExerciseJson } from '../services/exportService';
import { ImageCropperModal } from './ImageCropperModal';
import { TeachingGuideModal } from './TeachingGuideModal';
import {
  AssetPaletteModal,
  BatchTableImportModal,
  OptimizeImagesModal,
  PasteCatcherModal,
  PdfExportModal,
  PptxExportModal,
  type ReusableCard,
} from './ExportModals';

interface ExerciseLibraryProps {
  isOpen: boolean;
  onClose: () => void;
  savedExercises: Exercise[];
  onLoad: (ex: Exercise) => void;
  onDelete: (id: string) => void;
  onBatchDelete?: (ids: string[]) => void;
  onSaveCurrent: (name: string) => void;
  onSaveNew: (ex: Exercise) => void;
  onOpenQr?: (mode: 'camera' | 'file') => void;
  currentExercise: Exercise;
}

export const ExerciseLibrary: React.FC<ExerciseLibraryProps> = ({
  isOpen,
  onClose,
  savedExercises,
  onLoad,
  onDelete,
  onBatchDelete,
  onSaveCurrent,
  onSaveNew,
  onOpenQr,
  currentExercise,
}) => {
  const [toast, setToast] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saveCurrentName, setSaveCurrentName] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [isDownloading, setIsDownloading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Editor State
  const [isEditing, setIsEditing] = useState(false);
  const [editingOriginalId, setEditingOriginalId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Exercise | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<Exercise | null>(null);
  const [autoFillFilename, setAutoFillFilename] = useState(true);
  const [showBatchPool, setShowBatchPool] = useState(true);
  const [showBulkDefaults, setShowBulkDefaults] = useState(false);
  const [saveConflictOpen, setSaveConflictOpen] = useState(false);

  // Blueprint image for quick cropping
  const [blueprintSrc, setBlueprintSrc] = useState<string | null>(null);

  // Bulk defaults state
  const [bulkChkQuestion, setBulkChkQuestion] = useState(false);
  const [bulkQuestion, setBulkQuestion] = useState('');
  const [bulkChkHint, setBulkChkHint] = useState(false);
  const [bulkHint, setBulkHint] = useState('');
  const [bulkChkFeedback, setBulkChkFeedback] = useState(false);
  const [bulkFeedback, setBulkFeedback] = useState('');
  const [bulkChkWrongFeedback, setBulkChkWrongFeedback] = useState(false);
  const [bulkWrongFeedback, setBulkWrongFeedback] = useState('');
  const [bulkChkSpeakFb, setBulkChkSpeakFb] = useState(false);
  const [bulkSpeakFb, setBulkSpeakFb] = useState(true);
  const [bulkChkVocab, setBulkChkVocab] = useState(false);
  const [bulkVocab, setBulkVocab] = useState(true);

  // Sub-modals
  const [showTgModal, setShowTgModal] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [showPptxModal, setShowPptxModal] = useState(false);
  const [showOptimizeModal, setShowOptimizeModal] = useState(false);
  const [showBatchTableModal, setShowBatchTableModal] = useState(false);
  const [assetPaletteTarget, setAssetPaletteTarget] = useState<
    { type: 'pool' } | { type: 'item'; idx: number } | { type: 'new_items' } | null
  >(null);
  const [pasteTarget, setPasteTarget] = useState<{ type: 'item'; idx: number } | null>(null);
  const [cropState, setCropState] = useState<{
    src: string;
    title: string;
    allowSkipCrop?: boolean;
    onApply: (cropped: string) => void;
  } | null>(null);

  // File input refs
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const blueprintInputRef = useRef<HTMLInputElement>(null);
  const batchPoolInputRef = useRef<HTMLInputElement>(null);
  const multiAddItemsInputRef = useRef<HTMLInputElement>(null);
  const itemImgInputRef = useRef<HTMLInputElement>(null);
  const activeItemIdxRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  useEffect(() => {
    if (!isOpen) {
      setIsEditing(false);
      setDraft(null);
      setSaveConflictOpen(false);
      setConfirmDeleteId(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const pushUndo = (current: Exercise) => {
    setUndoSnapshot(JSON.parse(JSON.stringify(current)));
  };

  const openEditor = (ex?: Exercise) => {
    if (ex) {
      const cloned: Exercise = JSON.parse(JSON.stringify(ex));
      setEditingOriginalId(ex.id);
      setDraft(cloned);
      setUndoSnapshot(null);
    } else {
      const fresh: Exercise = {
        id: `ex-${Date.now()}`,
        exerciseName: '新練習',
        createdAt: Date.now(),
        items: [
          {
            id: `it-${Date.now()}-0`,
            word: '題目一',
            content: '🎯',
            type: 'emoji',
          },
        ],
        batchPool: [],
        questionOrder: 'random',
        allowTextHint: true,
      };
      setEditingOriginalId(null);
      setDraft(fresh);
      setUndoSnapshot(null);
    }
    setIsEditing(true);
  };

  const updateDraft = (updater: (prev: Exercise) => Exercise, recordUndo = false) => {
    setDraft((prev) => {
      if (!prev) return prev;
      if (recordUndo) pushUndo(prev);
      return updater(prev);
    });
  };

  const handleDuplicateExercise = (ex: Exercise) => {
    const dup: Exercise = {
      ...JSON.parse(JSON.stringify(ex)),
      id: `copy-${Date.now()}`,
      exerciseName: `${ex.exerciseName} (副本)`,
      createdAt: Date.now(),
    };
    onSaveNew(dup);
    showToast(`✅ 已複製練習「${dup.exerciseName}」`);
  };

  const handleJsonFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const ex = normalizeImportedExercise(parsed, 'file');
      onSaveNew(ex);
      showToast(`✅ 已匯入「${ex.exerciseName}」（${ex.items.length} 題）`);
    } catch (err: any) {
      showToast(`❌ 匯入失敗：${err?.message || 'JSON 格式錯誤'}`);
    } finally {
      e.target.value = '';
    }
  };

  const handleUrlImport = async () => {
    if (!urlInput.trim()) return;
    setIsDownloading(true);
    try {
      const directUrl = normalizeImportUrl(urlInput);
      const res = await fetch(directUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const ex = normalizeImportedExercise(json, 'url');
      onSaveNew(ex);
      setUrlInput('');
      showToast(`✅ 已從網址匯入「${ex.exerciseName}」`);
    } catch {
      showToast('❌ 無法直接讀取網址（可能是 CORS 限制）。請改用 GitHub Raw 網址或本機 JSON。');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleSaveDraftClick = () => {
    if (!draft) return;
    if (!draft.exerciseName.trim()) {
      showToast('⚠️ 請輸入練習名稱');
      return;
    }
    if (!draft.items.length) {
      showToast('⚠️ 至少需要一題題目');
      return;
    }
    const existingMatch =
      editingOriginalId && savedExercises.some((ex) => ex.id === editingOriginalId);
    if (existingMatch) {
      setSaveConflictOpen(true);
    } else {
      onSaveNew({ ...draft, createdAt: Date.now() });
      showToast(`✅ 已儲存「${draft.exerciseName}」`);
      setIsEditing(false);
      setDraft(null);
    }
  };

  const commitOverwrite = () => {
    if (!draft) return;
    onSaveNew({ ...draft, id: editingOriginalId || draft.id });
    setSaveConflictOpen(false);
    setIsEditing(false);
    setDraft(null);
    showToast(`✅ 已覆蓋原練習「${draft.exerciseName}」`);
  };

  const commitSaveAsNew = () => {
    if (!draft) return;
    const copy: Exercise = {
      ...draft,
      id: `ex-${Date.now()}`,
      exerciseName: `${draft.exerciseName} (新版本)`,
      createdAt: Date.now(),
    };
    onSaveNew(copy);
    setSaveConflictOpen(false);
    setIsEditing(false);
    setDraft(null);
    showToast(`✅ 已另存新檔「${copy.exerciseName}」`);
  };

  // Image helpers
  const processImageFile = async (file: File): Promise<string> => {
    const raw = await readFileAsDataUrl(file);
    return compressDataUrlToFormat(raw, 1024, 0.85, true);
  };

  const handleBatchPoolUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (!files.length) return;
    const added: BatchPoolItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const dataUrl = await processImageFile(f);
      added.push({
        id: `pool-${Date.now()}-${i}`,
        word: cleanFilenameToWord(f.name),
        content: dataUrl,
        type: 'image',
      });
    }
    updateDraft(
      (prev) => ({ ...prev, batchPool: [...(prev.batchPool || []), ...added] }),
      true
    );
    showToast(`✅ 已加入 ${added.length} 張圖片至批次圖片區`);
    e.target.value = '';
  };

  const handleMultiAddItemsFromImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (!files.length) return;
    const added: ExerciseItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const dataUrl = await processImageFile(f);
      added.push({
        id: `it-${Date.now()}-${i}`,
        word: cleanFilenameToWord(f.name),
        content: dataUrl,
        type: 'image',
        includeInVocab: true,
      });
    }
    updateDraft((prev) => ({ ...prev, items: [...prev.items, ...added] }), true);
    showToast(`✅ 已批次新增 ${added.length} 張圖卡題目`);
    e.target.value = '';
  };

  const handleSingleItemImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const idx = activeItemIdxRef.current;
    if (!file || idx === null) return;
    const dataUrl = await processImageFile(file);
    const cleaned = cleanFilenameToWord(file.name);
    updateDraft(
      (prev) => ({
        ...prev,
        items: prev.items.map((it, i) =>
          i === idx
            ? {
                ...it,
                content: dataUrl,
                type: 'image',
                word: autoFillFilename ? cleaned : it.word,
              }
            : it
        ),
      }),
      true
    );
    e.target.value = '';
  };

  const handleLoadBlueprint = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    setBlueprintSrc(dataUrl);
    showToast('✅ 藍圖底圖已載入！現在可在任意題目按「藍圖」直接框選裁切。');
    e.target.value = '';
  };

  const pushPoolToItems = () => {
    if (!draft?.batchPool?.length) return;
    const converted: ExerciseItem[] = draft.batchPool.map((b, i) => ({
      id: `it-${Date.now()}-${i}`,
      word: b.word,
      content: b.content,
      type: b.type,
      includeInVocab: true,
    }));
    updateDraft((prev) => ({ ...prev, items: [...prev.items, ...converted] }), true);
    showToast(`✅ 已將 ${converted.length} 張批次圖片加入題目清單`);
  };

  const applyBulkDefaults = () => {
    if (!draft) return;
    const anyChecked =
      bulkChkQuestion ||
      bulkChkHint ||
      bulkChkFeedback ||
      bulkChkWrongFeedback ||
      bulkChkSpeakFb ||
      bulkChkVocab;
    if (!anyChecked) {
      showToast('⚠️ 請先勾選至少一個要統一套用的欄位');
      return;
    }
    updateDraft(
      (prev) => ({
        ...prev,
        items: prev.items.map((it) => ({
          ...it,
          ...(bulkChkQuestion ? { question: bulkQuestion } : {}),
          ...(bulkChkHint ? { hint: bulkHint } : {}),
          ...(bulkChkFeedback ? { feedback: bulkFeedback } : {}),
          ...(bulkChkWrongFeedback ? { wrongFeedback: bulkWrongFeedback } : {}),
          ...(bulkChkSpeakFb ? { speakFeedback: bulkSpeakFb } : {}),
          ...(bulkChkVocab ? { includeInVocab: bulkVocab } : {}),
        })),
      }),
      true
    );
    showToast(`✅ 已統一套用至全部 ${draft.items.length} 題`);
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    updateDraft((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.items.length) return prev;
      const copy = [...prev.items];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return { ...prev, items: copy };
    }, true);
  };

  const updateItem = (idx: number, patch: Partial<ExerciseItem>) => {
    updateDraft((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    }));
  };

  const handleAssetPaletteSelect = (cards: ReusableCard[]) => {
    if (!assetPaletteTarget || !cards.length) return;
    if (assetPaletteTarget.type === 'pool') {
      const poolItems: BatchPoolItem[] = cards.map((c, i) => ({
        id: `pool-${Date.now()}-${i}`,
        word: c.word,
        content: c.content,
        type: c.type,
      }));
      updateDraft((prev) => ({ ...prev, batchPool: [...(prev.batchPool || []), ...poolItems] }), true);
      showToast(`✅ 已加入 ${poolItems.length} 張圖卡至批次圖片區`);
    } else if (assetPaletteTarget.type === 'new_items') {
      const newItems: ExerciseItem[] = cards.map((c, i) => ({
        id: `it-${Date.now()}-${i}`,
        word: c.word,
        content: c.content,
        type: c.type,
        includeInVocab: true,
      }));
      updateDraft((prev) => ({ ...prev, items: [...prev.items, ...newItems] }), true);
      showToast(`✅ 已新增 ${newItems.length} 題重用圖卡`);
    } else {
      const c = cards[0];
      const idx = assetPaletteTarget.idx;
      updateDraft(
        (prev) => ({
          ...prev,
          items: prev.items.map((it, i) =>
            i === idx
              ? { ...it, content: c.content, type: c.type, word: it.word || c.word }
              : it
          ),
        }),
        true
      );
      showToast(`✅ 已套用重用圖卡「${c.word}」`);
    }
  };

  const handleBatchDelete = () => {
    if (!selectedIds.length) return;
    if (onBatchDelete) {
      onBatchDelete(selectedIds);
    } else {
      selectedIds.forEach((id) => onDelete(id));
    }
    showToast(`🗑️ 已刪除 ${selectedIds.length} 個練習`);
    setSelectedIds([]);
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      {/* Hidden File Inputs */}
      <input type="file" ref={jsonInputRef} accept=".json" className="hidden" onChange={handleJsonFileImport} />
      <input type="file" ref={blueprintInputRef} accept="image/*" className="hidden" onChange={handleLoadBlueprint} />
      <input type="file" ref={batchPoolInputRef} accept="image/*" multiple className="hidden" onChange={handleBatchPoolUpload} />
      <input type="file" ref={multiAddItemsInputRef} accept="image/*" multiple className="hidden" onChange={handleMultiAddItemsFromImages} />
      <input type="file" ref={itemImgInputRef} accept="image/*" className="hidden" onChange={handleSingleItemImage} />

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[200] bg-slate-900 text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-full shadow-2xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Container */}
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden">
        {!isEditing ? (
          /* ===================== LIBRARY LIST VIEW ===================== */
          <>
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-800">📚 練習管理庫</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  已儲存 {savedExercises.length} 個練習（儲存於瀏覽器本機 IndexedDB，無需 API Key）
                </p>
              </div>
              <button onClick={onClose} className="p-2 rounded-full hover:bg-slate-200 text-slate-500">
                <X size={22} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Quick Actions Bar */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 space-y-2">
                  <div className="text-xs font-bold text-blue-900">✨ 建立或保存練習</div>
                  <div className="flex gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => openEditor()}
                      className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 flex items-center gap-1.5"
                    >
                      <Plus size={15} /> 建立新練習
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditor(currentExercise)}
                      className="px-3.5 py-2 rounded-xl bg-white border border-blue-300 text-blue-700 text-xs font-bold hover:bg-blue-50 flex items-center gap-1.5"
                    >
                      <Edit3 size={14} /> 編輯目前練習
                    </button>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={saveCurrentName}
                      onChange={(e) => setSaveCurrentName(e.target.value)}
                      placeholder={`另存目前練習「${currentExercise.exerciseName}」...`}
                      className="flex-1 px-2.5 py-1.5 bg-white border border-blue-200 rounded-lg text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const nm = saveCurrentName.trim() || currentExercise.exerciseName;
                        onSaveCurrent(nm);
                        setSaveCurrentName('');
                        showToast(`✅ 已保存「${nm}」至管理庫`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 whitespace-nowrap"
                    >
                      儲存
                    </button>
                  </div>
                </div>

                {/* 3-Way Import */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                  <div className="text-xs font-bold text-slate-700">📥 匯入練習（本機 / QR / 網址）</div>
                  <div className="flex gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => jsonInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 flex items-center gap-1"
                    >
                      <Upload size={14} /> 上傳 .json
                    </button>
                    {onOpenQr && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenQr('camera');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 flex items-center gap-1"
                        >
                          <QrCode size={14} /> 掃描 QR
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenQr('file');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 flex items-center gap-1"
                        >
                          <ImageIcon size={14} /> QR 圖片
                        </button>
                      </>
                    )}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <input
                      type="url"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="貼上 GitHub 或 JSON 網址..."
                      className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                    />
                    <button
                      type="button"
                      disabled={!urlInput.trim() || isDownloading}
                      onClick={handleUrlImport}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold hover:bg-slate-900 disabled:opacity-40 flex items-center gap-1"
                    >
                      {isDownloading ? <Loader2 size={14} className="animate-spin" /> : <Globe size={14} />}
                      讀取
                    </button>
                  </div>
                </div>
              </div>

              {/* Batch Bar */}
              {selectedIds.length > 0 && (
                <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-2 flex items-center justify-between text-xs">
                  <span className="font-bold text-red-800">已選取 {selectedIds.length} 個練習</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-600 font-bold"
                    >
                      取消選取
                    </button>
                    <button
                      type="button"
                      onClick={handleBatchDelete}
                      className="px-3 py-1 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700"
                    >
                      批次刪除
                    </button>
                  </div>
                </div>
              )}

              {/* Exercises List */}
              {savedExercises.length === 0 ? (
                <div className="text-center py-12 bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl">
                  <p className="text-sm font-bold text-slate-500">管理庫暫時沒有已儲存的練習</p>
                  <p className="text-xs text-slate-400 mt-1">點擊上方「建立新練習」或匯入 JSON 檔案開始使用</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {savedExercises.map((ex) => {
                    const checked = selectedIds.includes(ex.id);
                    const previewThumb = ex.items.find((i) => i.type === 'image')?.content;
                    return (
                      <div
                        key={ex.id}
                        className={`flex flex-wrap sm:flex-nowrap items-center gap-3 p-3 rounded-xl border transition ${
                          checked ? 'border-blue-400 bg-blue-50/40' : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, ex.id] : prev.filter((id) => id !== ex.id)
                            )
                          }
                          className="w-4 h-4 accent-blue-600 shrink-0"
                        />
                        <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                          {previewThumb ? (
                            <img src={previewThumb} alt={ex.exerciseName} className="w-full h-full object-contain" />
                          ) : (
                            <span className="text-2xl">{ex.items[0]?.content || '📚'}</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-[140px]">
                          <div className="font-bold text-slate-800 text-sm truncate">{ex.exerciseName}</div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap">
                            <span>{ex.items.length} 題</span>
                            {ex.teachingGuide && (
                              <span className="bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-bold">
                                含教學指引
                              </span>
                            )}
                            {ex.batchPool && ex.batchPool.length > 0 && (
                              <span className="bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-bold">
                                批次池 {ex.batchPool.length} 張
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap w-full sm:w-auto justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              onLoad(ex);
                              onClose();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-bold hover:brightness-95 flex items-center gap-1"
                          >
                            <Play size={13} /> 練習
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditor(ex)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 flex items-center gap-1"
                          >
                            <Edit3 size={13} /> 編輯
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              exportExerciseJson(ex);
                              showToast(`📤 已匯出「${ex.exerciseName}.json」`);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold hover:bg-emerald-100"
                            title="匯出 JSON (自動去重)"
                          >
                            <Download size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateExercise(ex)}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold hover:bg-indigo-100"
                            title="複製副本"
                          >
                            <Copy size={13} />
                          </button>
                          {confirmDeleteId === ex.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDelete(ex.id);
                                  setConfirmDeleteId(null);
                                  showToast('🗑️ 已刪除');
                                }}
                                className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold"
                              >
                                確定刪
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-bold"
                              >
                                取消
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(ex.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600 border border-red-200 text-xs font-bold hover:bg-red-100"
                              title="刪除"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : draft ? (
          /* ===================== FULL EDITOR BACKEND VIEW ===================== */
          <>
            {/* Top Action Bar (Mirroring reference HTML #editModal) */}
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-slate-800 text-base">✏️ 製作／編輯 ST 練習</h2>
                {undoSnapshot && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(undoSnapshot);
                      setUndoSnapshot(null);
                      showToast('↩️ 已復原上一步修改');
                    }}
                    className="px-2.5 py-1 rounded-lg border border-amber-400 bg-amber-50 text-amber-800 text-xs font-bold hover:bg-amber-100 flex items-center gap-1"
                  >
                    <Undo2 size={13} /> 復原修改
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => blueprintInputRef.current?.click()}
                  className="px-2.5 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 flex items-center gap-1 shadow-sm"
                >
                  <MapIcon size={13} /> 藍圖底圖
                  {blueprintSrc && (
                    <span className="bg-white/30 px-1.5 rounded-md text-[10px]">已載入</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowBatchTableModal(true)}
                  className="px-2.5 py-1.5 rounded-xl bg-white border border-blue-300 text-blue-700 text-xs font-bold hover:bg-blue-50 flex items-center gap-1"
                >
                  <TableIcon size={13} /> 表格批次匯入
                </button>
                <button
                  type="button"
                  onClick={() => setShowTgModal(true)}
                  className="px-2.5 py-1.5 rounded-xl bg-yellow-50 border border-yellow-300 text-yellow-800 text-xs font-bold hover:bg-yellow-100 flex items-center gap-1"
                >
                  <ClipboardList size={13} /> 教學指引／家課紙
                </button>
                <button
                  type="button"
                  onClick={() => setShowPdfModal(true)}
                  className="px-2.5 py-1.5 rounded-xl bg-white border border-violet-300 text-violet-700 text-xs font-bold hover:bg-violet-50 flex items-center gap-1"
                >
                  <FileText size={13} /> PDF / Word 工作紙
                </button>
                <button
                  type="button"
                  onClick={() => setShowPptxModal(true)}
                  className="px-2.5 py-1.5 rounded-xl bg-orange-50 border border-orange-300 text-orange-700 text-xs font-bold hover:bg-orange-100 flex items-center gap-1"
                >
                  <Presentation size={13} /> 匯出 16:9 PPTX
                </button>
                <button
                  type="button"
                  onClick={() => setShowOptimizeModal(true)}
                  className="px-2.5 py-1.5 rounded-xl bg-white border border-emerald-400 text-emerald-700 text-xs font-bold hover:bg-emerald-50 flex items-center gap-1"
                >
                  <Wand2 size={13} /> 瘦身圖片
                </button>
              </div>
            </div>

            {/* Editor Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-100/50">
              {/* Exercise Name & Meta */}
              <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[220px]">
                  <label className="text-xs font-bold text-slate-700 block mb-1">練習名稱：</label>
                  <input
                    type="text"
                    value={draft.exerciseName}
                    onChange={(e) => updateDraft((p) => ({ ...p, exerciseName: e.target.value }))}
                    placeholder="例如：日常動詞練習 / 食物詞彙"
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-sm font-bold text-slate-800"
                  />
                </div>
                <div className="flex items-center gap-3 text-xs pt-4">
                  <label className="flex items-center gap-1.5 font-bold text-slate-600">
                    <span>預設順序</span>
                    <select
                      value={draft.questionOrder || 'random'}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          questionOrder: e.target.value as 'sequential' | 'random',
                        }))
                      }
                      className="px-2 py-1 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="random">隨機</option>
                      <option value="sequential">順序</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5 font-bold text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.allowTextHint !== false}
                      onChange={(e) => updateDraft((p) => ({ ...p, allowTextHint: e.target.checked }))}
                      className="accent-blue-600"
                    />
                    預設顯示文字提示
                  </label>
                </div>
              </div>

              {/* Collapsible Batch Image Pool Panel */}
              <div className="border border-slate-300 bg-slate-50 rounded-xl p-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="text-xs sm:text-sm font-bold text-slate-800">
                    🖼️ 批次設定圖片區 ({draft.batchPool?.length || 0})
                    <span className="text-[11px] font-normal text-slate-500 ml-1.5">
                      （自動去除檔名編號如 _01，不限字數；點縮圖可裁切）
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAssetPaletteTarget({ type: 'pool' })}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-bold hover:bg-indigo-100"
                    >
                      📚 從其他練習選卡
                    </button>
                    <button
                      type="button"
                      onClick={() => batchPoolInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold hover:bg-blue-700"
                    >
                      📸 批次選取圖片
                    </button>
                    {(draft.batchPool?.length || 0) > 0 && (
                      <button
                        type="button"
                        onClick={pushPoolToItems}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700"
                      >
                        ➕ 全部加入題目
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowBatchPool((v) => !v)}
                      className="px-2 py-1 rounded-lg bg-white border border-slate-300 text-slate-600 text-[11px] font-bold flex items-center gap-0.5"
                    >
                      {showBatchPool ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      {showBatchPool ? '收合' : '展開'}
                    </button>
                  </div>
                </div>

                {showBatchPool && (
                  <div className="mt-2.5 flex flex-wrap gap-2 min-h-[54px] items-center bg-blue-50/50 border border-blue-200 rounded-xl p-2.5">
                    {!draft.batchPool?.length ? (
                      <span className="text-xs text-slate-400">
                        可一次選取多張圖片暫存於此，之後逐張重用或一鍵全部加入題目清單。
                      </span>
                    ) : (
                      draft.batchPool.map((b, bIdx) => (
                        <div
                          key={b.id}
                          className="w-20 bg-white border border-slate-300 rounded-lg overflow-hidden relative shadow-sm flex flex-col"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(
                                (p) => ({
                                  ...p,
                                  batchPool: (p.batchPool || []).filter((_, i) => i !== bIdx),
                                }),
                                true
                              )
                            }
                            className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center"
                            title="移除"
                          >
                            ×
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              b.type === 'image' &&
                              setCropState({
                                src: b.content,
                                title: `裁切批次圖卡：${b.word}`,
                                onApply: (cropped) =>
                                  updateDraft((p) => ({
                                    ...p,
                                    batchPool: (p.batchPool || []).map((x, i) =>
                                      i === bIdx ? { ...x, content: cropped } : x
                                    ),
                                  })),
                              })
                            }
                            className="w-full h-14 bg-white flex items-center justify-center overflow-hidden p-1"
                          >
                            {b.type === 'image' ? (
                              <img src={b.content} alt={b.word} className="w-full h-full object-contain" />
                            ) : (
                              <span className="text-2xl">{b.content}</span>
                            )}
                          </button>
                          <input
                            type="text"
                            value={b.word}
                            onChange={(e) =>
                              updateDraft((p) => ({
                                ...p,
                                batchPool: (p.batchPool || []).map((x, i) =>
                                  i === bIdx ? { ...x, word: e.target.value } : x
                                ),
                              }))
                            }
                            className="w-full text-[10px] font-bold text-center border-t border-slate-100 px-1 py-0.5"
                          />
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Collapsible Bulk Defaults Panel */}
              <div className="border border-indigo-200 bg-indigo-50/40 rounded-xl p-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="text-xs sm:text-sm font-bold text-indigo-900">
                    ⚡ 統一設定各題資料
                    <span className="text-[11px] font-normal text-slate-500 ml-1.5">
                      （勾選欄位後按「套用至全部題目」）
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBulkDefaults((v) => !v)}
                    className="px-2 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-700 text-[11px] font-bold flex items-center gap-0.5"
                  >
                    {showBulkDefaults ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    {showBulkDefaults ? '收合' : '展開'}
                  </button>
                </div>

                {showBulkDefaults && (
                  <div className="mt-2.5 space-y-2 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className={`flex items-center gap-2 p-2 rounded-lg border bg-white ${bulkChkQuestion ? 'border-indigo-400 bg-indigo-50/50' : 'border-slate-200'}`}>
                        <input type="checkbox" checked={bulkChkQuestion} onChange={(e) => setBulkChkQuestion(e.target.checked)} className="accent-indigo-600" />
                        <span className="font-bold whitespace-nowrap">引入提問</span>
                        <input
                          type="text"
                          value={bulkQuestion}
                          onChange={(e) => { setBulkQuestion(e.target.value); setBulkChkQuestion(true); }}
                          placeholder="例：佢做緊咩呀？"
                          className="flex-1 min-w-0 px-2 py-1 border border-slate-200 rounded"
                        />
                      </label>
                      <label className={`flex items-center gap-2 p-2 rounded-lg border bg-white ${bulkChkHint ? 'border-indigo-400 bg-indigo-50/50' : 'border-slate-200'}`}>
                        <input type="checkbox" checked={bulkChkHint} onChange={(e) => setBulkChkHint(e.target.checked)} className="accent-indigo-600" />
                        <span className="font-bold whitespace-nowrap">提示語</span>
                        <input
                          type="text"
                          value={bulkHint}
                          onChange={(e) => { setBulkHint(e.target.value); setBulkChkHint(true); }}
                          placeholder="例：望下佢對手"
                          className="flex-1 min-w-0 px-2 py-1 border border-slate-200 rounded"
                        />
                      </label>
                      <label className={`flex items-center gap-2 p-2 rounded-lg border bg-white ${bulkChkFeedback ? 'border-indigo-400 bg-indigo-50/50' : 'border-slate-200'}`}>
                        <input type="checkbox" checked={bulkChkFeedback} onChange={(e) => setBulkChkFeedback(e.target.checked)} className="accent-indigo-600" />
                        <span className="font-bold whitespace-nowrap">答啱回饋</span>
                        <input
                          type="text"
                          value={bulkFeedback}
                          onChange={(e) => { setBulkFeedback(e.target.value); setBulkChkFeedback(true); }}
                          placeholder="例：答啱啦，好叻！"
                          className="flex-1 min-w-0 px-2 py-1 border border-slate-200 rounded"
                        />
                      </label>
                      <label className={`flex items-center gap-2 p-2 rounded-lg border bg-white ${bulkChkWrongFeedback ? 'border-indigo-400 bg-indigo-50/50' : 'border-slate-200'}`}>
                        <input type="checkbox" checked={bulkChkWrongFeedback} onChange={(e) => setBulkChkWrongFeedback(e.target.checked)} className="accent-indigo-600" />
                        <span className="font-bold whitespace-nowrap">答錯回饋</span>
                        <input
                          type="text"
                          value={bulkWrongFeedback}
                          onChange={(e) => { setBulkWrongFeedback(e.target.value); setBulkChkWrongFeedback(true); }}
                          placeholder="例：唔係呢個喎，再試下！"
                          className="flex-1 min-w-0 px-2 py-1 border border-slate-200 rounded"
                        />
                      </label>
                    </div>
                    <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
                      <div className="flex items-center gap-3 flex-wrap">
                        <label className="flex items-center gap-1.5 font-bold text-slate-700">
                          <input type="checkbox" checked={bulkChkSpeakFb} onChange={(e) => setBulkChkSpeakFb(e.target.checked)} className="accent-indigo-600" />
                          <select
                            value={bulkSpeakFb ? '1' : '0'}
                            onChange={(e) => { setBulkSpeakFb(e.target.value === '1'); setBulkChkSpeakFb(true); }}
                            className="px-2 py-1 border border-slate-300 rounded bg-white"
                          >
                            <option value="1">🔊 讀出回饋</option>
                            <option value="0">🔇 不讀回饋</option>
                          </select>
                        </label>
                        <label className="flex items-center gap-1.5 font-bold text-slate-700">
                          <input type="checkbox" checked={bulkChkVocab} onChange={(e) => setBulkChkVocab(e.target.checked)} className="accent-indigo-600" />
                          <select
                            value={bulkVocab ? '1' : '0'}
                            onChange={(e) => { setBulkVocab(e.target.value === '1'); setBulkChkVocab(true); }}
                            className="px-2 py-1 border border-slate-300 rounded bg-white"
                          >
                            <option value="1">📖 加入溫習模式</option>
                            <option value="0">🚫 不在溫習顯示</option>
                          </select>
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={applyBulkDefaults}
                        className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700 flex items-center gap-1"
                      >
                        <Check size={14} /> 套用至全部題目
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Items List Toolbar */}
              <div className="flex items-center justify-between flex-wrap gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-bold text-slate-800">📝 題目清單（共 {draft.items.length} 題）</span>
                  <label className="flex items-center gap-1.5 text-slate-600 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoFillFilename}
                      onChange={(e) => setAutoFillFilename(e.target.checked)}
                      className="accent-blue-600"
                    />
                    選圖自動填入檔名（自動移除 _01 編號）
                  </label>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft(
                        (p) => ({
                          ...p,
                          items: [...p.items].sort(() => Math.random() - 0.5),
                        }),
                        true
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold hover:bg-slate-200 flex items-center gap-1"
                  >
                    <Shuffle size={12} /> 隨機排序
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssetPaletteTarget({ type: 'new_items' })}
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold hover:bg-indigo-100 flex items-center gap-1"
                  >
                    <Layers size={12} /> 從練習庫重用多張
                  </button>
                  <button
                    type="button"
                    onClick={() => multiAddItemsInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 flex items-center gap-1"
                  >
                    <ImageIcon size={12} /> 批次加圖卡題
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft(
                        (p) => ({
                          ...p,
                          items: [
                            ...p.items,
                            {
                              id: `it-${Date.now()}`,
                              word: '',
                              content: '🎯',
                              type: 'emoji',
                              includeInVocab: true,
                            },
                          ],
                        }),
                        true
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 flex items-center gap-1"
                  >
                    <Plus size={12} /> 新增空白題目
                  </button>
                </div>
              </div>

              {/* Individual Item Rows */}
              <div className="space-y-2.5">
                {draft.items.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`bg-white border rounded-xl p-3 space-y-2 transition ${
                      item.hidden ? 'border-slate-300 opacity-60 bg-slate-50' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Index + Reorder */}
                      <div className="flex items-center gap-1">
                        <span className="w-6 h-6 rounded-full bg-slate-800 text-white text-xs font-bold flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <div className="flex flex-col">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveItem(idx, -1)}
                            className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-25"
                          >
                            <ArrowUp size={12} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === draft.items.length - 1}
                            onClick={() => moveItem(idx, 1)}
                            className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-25"
                          >
                            <ArrowDown size={12} />
                          </button>
                        </div>
                      </div>

                      {/* Thumbnail */}
                      <button
                        type="button"
                        onClick={() => {
                          if (item.type === 'image' && item.content) {
                            setCropState({
                              src: item.content,
                              title: `裁切圖卡 #${idx + 1}：${item.word}`,
                              onApply: (cropped) => updateItem(idx, { content: cropped, type: 'image' }),
                            });
                          } else {
                            activeItemIdxRef.current = idx;
                            itemImgInputRef.current?.click();
                          }
                        }}
                        className="w-14 h-14 rounded-lg border border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0 hover:border-blue-400"
                        title={item.type === 'image' ? '點縮圖裁切' : '點選上傳圖片'}
                      >
                        {item.type === 'image' && item.content ? (
                          <img src={item.content} alt={item.word} className="w-full h-full object-contain" />
                        ) : (
                          <span className="text-3xl">{item.content || '🖼️'}</span>
                        )}
                      </button>

                      {/* Word / Caption */}
                      <div className="flex-1 min-w-[160px] flex flex-col gap-1">
                        <input
                          type="text"
                          value={item.word}
                          onChange={(e) => updateItem(idx, { word: e.target.value })}
                          placeholder="題目名稱 / 目標詞彙 (不限字數)"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm font-bold text-slate-800"
                        />
                        {item.type === 'emoji' && (
                          <input
                            type="text"
                            value={item.content}
                            onChange={(e) => updateItem(idx, { content: e.target.value, type: 'emoji' })}
                            placeholder="Emoji (例如 🏃)"
                            className="w-32 px-2 py-0.5 border border-slate-200 rounded text-xs"
                          />
                        )}
                      </div>

                      {/* Item Controls */}
                      <div className="flex items-center gap-1 flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            activeItemIdxRef.current = idx;
                            itemImgInputRef.current?.click();
                          }}
                          className="px-2 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-bold hover:bg-blue-100"
                        >
                          選圖
                        </button>
                        <button
                          type="button"
                          onClick={() => setPasteTarget({ type: 'item', idx })}
                          className="px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold hover:bg-slate-200 flex items-center gap-0.5"
                          title="從剪貼簿貼圖"
                        >
                          <ClipboardPaste size={11} /> 貼圖
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!blueprintSrc) {
                              blueprintInputRef.current?.click();
                              return;
                            }
                            setCropState({
                              src: blueprintSrc,
                              title: `從藍圖框選第 ${idx + 1} 題圖卡`,
                              allowSkipCrop: false,
                              onApply: (cropped) => updateItem(idx, { content: cropped, type: 'image' }),
                            } as any);
                          }}
                          className="px-2 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 text-[11px] font-bold hover:bg-amber-100"
                          title="從藍圖底圖框選裁切"
                        >
                          藍圖
                        </button>
                        <button
                          type="button"
                          onClick={() => setAssetPaletteTarget({ type: 'item', idx })}
                          className="px-2 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-bold hover:bg-indigo-100"
                        >
                          重用
                        </button>
                        {item.type === 'image' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setCropState({
                                  src: item.content,
                                  title: `裁切圖卡 #${idx + 1}`,
                                  onApply: (cropped) => updateItem(idx, { content: cropped, type: 'image' }),
                                })
                              }
                              className="px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold hover:bg-emerald-100"
                            >
                              <Crop size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => updateItem(idx, { content: '🎯', type: 'emoji' })}
                              className="px-2 py-1 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-bold hover:bg-slate-200"
                            >
                              清圖
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => updateItem(idx, { hidden: !item.hidden })}
                          className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                          title={item.hidden ? '顯示此題' : '暫時隱藏此題'}
                        >
                          {item.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft(
                              (p) => {
                                const copy = [...p.items];
                                copy.splice(idx + 1, 0, {
                                  ...item,
                                  id: `it-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                                });
                                return { ...p, items: copy };
                              },
                              true
                            )
                          }
                          className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                          title="複製此題"
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={draft.items.length <= 1}
                          onClick={() =>
                            updateDraft(
                              (p) => ({ ...p, items: p.items.filter((_, i) => i !== idx) }),
                              true
                            )
                          }
                          className="p-1.5 rounded-lg bg-red-50 text-red-500 hover:bg-red-100 disabled:opacity-30"
                          title="刪除"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    {/* Optional per-item prompt/hint/feedback row */}
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-1.5 pt-1.5 border-t border-dashed border-slate-200 text-xs">
                      <input
                        type="text"
                        value={item.question || ''}
                        onChange={(e) => updateItem(idx, { question: e.target.value })}
                        placeholder="引入提問 (選填)"
                        className="px-2 py-1 border border-slate-200 rounded-lg bg-slate-50/70"
                      />
                      <input
                        type="text"
                        value={item.hint || ''}
                        onChange={(e) => updateItem(idx, { hint: e.target.value })}
                        placeholder="提示語 (選填)"
                        className="px-2 py-1 border border-slate-200 rounded-lg bg-slate-50/70"
                      />
                      <input
                        type="text"
                        value={item.feedback || ''}
                        onChange={(e) => updateItem(idx, { feedback: e.target.value })}
                        placeholder="答啱回饋 (選填)"
                        className="px-2 py-1 border border-slate-200 rounded-lg bg-slate-50/70"
                      />
                      <input
                        type="text"
                        value={item.wrongFeedback || ''}
                        onChange={(e) => updateItem(idx, { wrongFeedback: e.target.value })}
                        placeholder="答錯回饋 (選填)"
                        className="px-2 py-1 border border-slate-200 rounded-lg bg-slate-50/70"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Editor Footer */}
            <div className="px-4 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  exportExerciseJson(draft);
                  showToast(`📤 已匯出「${draft.exerciseName}.json」（自動去重打包）`);
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-100 flex items-center gap-1.5"
              >
                <Download size={14} /> 匯出 JSON
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(false);
                    setDraft(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-600 text-xs font-bold hover:bg-slate-50"
                >
                  返回管理庫
                </button>
                <button
                  type="button"
                  onClick={handleSaveDraftClick}
                  className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs sm:text-sm font-bold hover:bg-blue-700 flex items-center gap-1.5 shadow-sm"
                >
                  <Save size={15} /> 儲存練習
                </button>
              </div>
            </div>

            {/* Save Conflict Modal */}
            {saveConflictOpen && (
              <div className="fixed inset-0 z-[150] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4 text-center">
                  <AlertCircle size={36} className="text-amber-500 mx-auto" />
                  <h3 className="font-bold text-slate-800 text-lg">儲存方式選擇</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    您正在編輯已存在的練習「<b>{draft.exerciseName}</b>」。<br />
                    要直接覆蓋原本的檔案，還是另存一份新練習？
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={commitOverwrite}
                      className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
                    >
                      覆蓋原檔
                    </button>
                    <button
                      type="button"
                      onClick={commitSaveAsNew}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                    >
                      另存新檔
                    </button>
                    <button
                      type="button"
                      onClick={() => setSaveConflictOpen(false)}
                      className="py-2.5 px-4 rounded-xl border border-slate-300 text-slate-600 text-xs font-bold"
                    >
                      取消
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Sub-modals */}
            <TeachingGuideModal
              isOpen={showTgModal}
              exercise={draft}
              onSave={(tg: TeachingGuide) => {
                updateDraft((p) => ({ ...p, teachingGuide: tg }), true);
                showToast('✅ 已套用教學指引！記得按「儲存練習」或「匯出 JSON」。');
              }}
              onClose={() => setShowTgModal(false)}
            />
            <PdfExportModal
              isOpen={showPdfModal}
              exercise={draft}
              onClose={() => setShowPdfModal(false)}
              onToast={showToast}
            />
            <PptxExportModal
              isOpen={showPptxModal}
              exercise={draft}
              onClose={() => setShowPptxModal(false)}
              onToast={showToast}
            />
            <OptimizeImagesModal
              isOpen={showOptimizeModal}
              exercise={draft}
              onApply={(updated) => updateDraft(() => updated, true)}
              onClose={() => setShowOptimizeModal(false)}
              onToast={showToast}
            />
            <BatchTableImportModal
              isOpen={showBatchTableModal}
              exercise={draft}
              onApply={(items) => updateDraft((p) => ({ ...p, items }), true)}
              onClose={() => setShowBatchTableModal(false)}
              onToast={showToast}
            />
            <AssetPaletteModal
              isOpen={!!assetPaletteTarget}
              currentExercise={draft}
              allExercises={savedExercises}
              multiSelect={assetPaletteTarget?.type !== 'item'}
              onSelect={handleAssetPaletteSelect}
              onClose={() => setAssetPaletteTarget(null)}
            />
            <PasteCatcherModal
              isOpen={!!pasteTarget}
              onPasteImage={async (dataUrl) => {
                if (!pasteTarget) return;
                const compressed = await compressDataUrlToFormat(dataUrl, 1024, 0.85, true);
                updateItem(pasteTarget.idx, { content: compressed, type: 'image' });
                showToast('✅ 已貼上剪貼簿圖片');
              }}
              onClose={() => setPasteTarget(null)}
            />
            <ImageCropperModal
              isOpen={!!cropState}
              imageSrc={cropState?.src || ''}
              title={cropState?.title}
              allowSkipCrop={(cropState as any)?.allowSkipCrop ?? true}
              onConfirm={(cropped) => {
                cropState?.onApply(cropped);
                setCropState(null);
                showToast('✅ 已套用裁切圖片');
              }}
              onCancel={() => setCropState(null)}
            />
          </>
        ) : null}
      </div>
    </div>
  );
};
