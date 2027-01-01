import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2, Sparkles, Eye, Check } from 'lucide-react';
import type { Exercise, TeachingGuide, TeachingGuideGoal } from '../types';
import {
  autoDraftSingleGoalSteps,
  getTgStepTitle,
  normalizeTeachingGuide,
  saveDefaultMidSymbol,
  saveDefaultSchoolName,
} from '../services/teachingGuide';
import { buildTeachingGuideHtml } from '../services/exportService';

interface TeachingGuideModalProps {
  isOpen: boolean;
  exercise: Exercise;
  onSave: (tg: TeachingGuide) => void;
  onClose: () => void;
}

export const TeachingGuideModal: React.FC<TeachingGuideModalProps> = ({
  isOpen,
  exercise,
  onSave,
  onClose,
}) => {
  const [tg, setTg] = useState<TeachingGuide>(() => normalizeTeachingGuide(exercise.teachingGuide));
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTg(normalizeTeachingGuide(exercise.teachingGuide));
      setShowPreview(false);
    }
  }, [isOpen, exercise]);

  if (!isOpen) return null;

  const updateGoal = (idx: number, patch: Partial<TeachingGuideGoal>) => {
    setTg((prev) => ({
      ...prev,
      goals: prev.goals.map((g, i) => (i === idx ? { ...g, ...patch } : g)),
    }));
  };

  const addGoal = () => {
    setTg((prev) => ({
      ...prev,
      goals: [
        ...prev.goals,
        {
          id: `tg_${Date.now()}`,
          stepTitle: getTgStepTitle(prev.goals.length),
          goalText: '',
          qFilter: '',
          stepsText: '',
          shareWithPrev: false,
        },
      ],
    }));
  };

  const removeGoal = (idx: number) => {
    if (tg.goals.length <= 1) return;
    setTg((prev) => {
      const next = prev.goals.filter((_, i) => i !== idx);
      if (next[0]) next[0] = { ...next[0], shareWithPrev: false };
      return { ...prev, goals: next };
    });
  };

  const handleSave = () => {
    saveDefaultSchoolName(tg.schoolName);
    saveDefaultMidSymbol(tg.ratingMidSym);
    onSave(tg);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[140] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2 flex-wrap">
          <h3 className="font-bold text-amber-900 text-base">
            📋 教學指引／言語治療家課編輯器（支援多目標／共用步驟）
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-800 text-xs font-bold hover:bg-amber-100 flex items-center gap-1"
            >
              <Eye size={14} /> {showPreview ? '返回編輯' : '預覽家課紙'}
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-amber-100 text-amber-800">
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {showPreview ? (
            <div className="border border-slate-300 rounded-xl overflow-auto bg-slate-100 p-4 flex justify-center">
              <div
                className="bg-white shadow-lg"
                dangerouslySetInnerHTML={{
                  __html: buildTeachingGuideHtml(tg, exercise.exerciseName),
                }}
              />
            </div>
          ) : (
            <>
              <label className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 text-sm font-bold text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tg.enabledOnOpen}
                  onChange={(e) => setTg({ ...tg, enabledOnOpen: e.target.checked })}
                  className="w-4 h-4 accent-amber-600"
                />
                <span>學生／家長開啟此練習前，自動彈出顯示教學指引（可點略過）</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">學校／機構名稱</label>
                  <input
                    type="text"
                    value={tg.schoolName}
                    onChange={(e) => setTg({ ...tg, schoolName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">文件標題</label>
                  <input
                    type="text"
                    value={tg.docTitle}
                    onChange={(e) => setTg({ ...tg, docTitle: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">日期</label>
                  <input
                    type="text"
                    value={tg.dateText}
                    onChange={(e) => setTg({ ...tg, dateText: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">備註方格 1</label>
                  <input
                    type="text"
                    value={tg.box1Text}
                    onChange={(e) => setTg({ ...tg, box1Text: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">備註方格 2</label>
                  <input
                    type="text"
                    value={tg.box2Text}
                    onChange={(e) => setTg({ ...tg, box2Text: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              {/* Goals Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-800 text-sm">🎯 學習目標與練習步驟</h4>
                  <button
                    type="button"
                    onClick={addGoal}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 flex items-center gap-1"
                  >
                    <Plus size={14} /> 新增目標
                  </button>
                </div>

                {tg.goals.map((g, idx) => (
                  <div key={g.id} className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/70 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                        <input
                          type="text"
                          value={g.stepTitle}
                          onChange={(e) => updateGoal(idx, { stepTitle: e.target.value })}
                          className="w-24 px-2 py-1 border border-slate-300 rounded-lg text-xs font-bold bg-white"
                          placeholder={`目標${idx + 1}`}
                        />
                        {idx > 0 && (
                          <label className="flex items-center gap-1 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-1 rounded-lg cursor-pointer">
                            <input
                              type="checkbox"
                              checked={g.shareWithPrev}
                              onChange={(e) => updateGoal(idx, { shareWithPrev: e.target.checked })}
                              className="accent-indigo-600"
                            />
                            共用上一目標步驟
                          </label>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {!g.shareWithPrev && (
                          <button
                            type="button"
                            onClick={() =>
                              updateGoal(idx, { stepsText: autoDraftSingleGoalSteps(exercise, g) })
                            }
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold hover:bg-emerald-100 flex items-center gap-1"
                          >
                            <Sparkles size={12} /> 自動草擬步驟
                          </button>
                        )}
                        {tg.goals.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeGoal(idx)}
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50"
                            title="刪除目標"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>

                    <input
                      type="text"
                      value={g.goalText}
                      onChange={(e) => updateGoal(idx, { goalText: e.target.value })}
                      placeholder="例：能聽懂並正確說出常見日常動詞"
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
                    />

                    {!g.shareWithPrev && (
                      <textarea
                        rows={4}
                        value={g.stepsText}
                        onChange={(e) => updateGoal(idx, { stepsText: e.target.value })}
                        placeholder="填寫家長在家配合圖卡練習的步驟..."
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs leading-relaxed bg-white resize-y"
                      />
                    )}
                  </div>
                ))}
              </div>

              {/* Rating & Eval table */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-yellow-50/60 border border-yellow-200 rounded-xl p-3.5">
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-700">評級符號設定</div>
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <label className="flex items-center gap-1">
                      <span>達標</span>
                      <input
                        type="text"
                        value={tg.ratingGoodSym}
                        onChange={(e) => setTg({ ...tg, ratingGoodSym: e.target.value })}
                        className="w-10 px-1 py-1 text-center border border-slate-300 rounded bg-white font-bold"
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      <span>需提示</span>
                      <select
                        value={tg.ratingMidSym}
                        onChange={(e) => setTg({ ...tg, ratingMidSym: e.target.value })}
                        className="px-2 py-1 border border-slate-300 rounded bg-white font-bold"
                      >
                        <option value="≠">≠</option>
                        <option value="╱">╱</option>
                        <option value="△">△</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-1">
                      <span>未達標</span>
                      <input
                        type="text"
                        value={tg.ratingPoorSym}
                        onChange={(e) => setTg({ ...tg, ratingPoorSym: e.target.value })}
                        className="w-10 px-1 py-1 text-center border border-slate-300 rounded bg-white font-bold"
                      />
                    </label>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-700">紀錄表欄數 (日期格)</div>
                  <div className="flex gap-2">
                    {([6, 8, 9] as const).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setTg({ ...tg, evalCols: n })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                          tg.evalCols === n
                            ? 'bg-amber-500 text-white border-amber-600'
                            : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {n} 欄
                      </button>
                    ))}
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-600 mb-1">評級說明補充</label>
                  <input
                    type="text"
                    value={tg.ratingNote}
                    onChange={(e) => setTg({ ...tg, ratingNote: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">家長回應欄標題</label>
                  <input
                    type="text"
                    value={tg.parentCommentLabel}
                    onChange={(e) => setTg({ ...tg, parentCommentLabel: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">治療師／姑娘回應欄標題</label>
                  <input
                    type="text"
                    value={tg.therapistCommentLabel}
                    onChange={(e) => setTg({ ...tg, therapistCommentLabel: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>
            </>
          )}
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 text-slate-600 text-sm font-bold hover:bg-slate-100"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 rounded-xl bg-amber-500 text-white text-sm font-bold hover:bg-amber-600 flex items-center gap-1.5 shadow-sm"
          >
            <Check size={16} /> 套用教學指引
          </button>
        </div>
      </div>
    </div>
  );
};

interface TeachingGuidePreviewModalProps {
  isOpen: boolean;
  exercise: Exercise;
  onClose: () => void;
}

export const TeachingGuidePreviewModal: React.FC<TeachingGuidePreviewModalProps> = ({
  isOpen,
  exercise,
  onClose,
}) => {
  if (!isOpen) return null;
  const tg = normalizeTeachingGuide(exercise.teachingGuide);
  return (
    <div className="fixed inset-0 z-[120] bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex items-center justify-between">
          <h3 className="font-bold text-amber-900">📋 課前教學指引／言語治療家課</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-amber-100 text-amber-800">
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-auto bg-slate-100 p-4 flex justify-center">
          <div
            className="bg-white shadow-md rounded"
            dangerouslySetInnerHTML={{
              __html: buildTeachingGuideHtml(tg, exercise.exerciseName),
            }}
          />
        </div>
        <div className="px-5 py-3 bg-white border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded-xl bg-primary text-white font-bold text-sm hover:brightness-95"
          >
            開始練習
          </button>
        </div>
      </div>
    </div>
  );
};
