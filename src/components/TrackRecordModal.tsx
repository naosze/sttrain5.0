import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Download, CloudUpload, RefreshCw, Trash2, CheckCircle2, AlertCircle, LockOpen } from 'lucide-react';
import type { TrackRecord } from '../types';
import {
  clearLocalTrackRecordsForCurrent,
  exportRecordsToCsv,
  fetchTeacherCloudRecords,
  flushPendingTrackUploads,
  getAutoEmbedTracker,
  getSavedGasUrl,
  getStudentName,
  getTeacherKey,
  getVisibleStudentTrackRecords,
  isTeacherUnlocked,
  saveTrackerSettings,
  setStudentName,
  setTeacherUnlocked,
} from '../services/trackerService';

interface TrackRecordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRecordsChanged?: () => void;
}

export const TrackRecordModal: React.FC<TrackRecordModalProps> = ({
  isOpen,
  onClose,
  onRecordsChanged,
}) => {
  const [tab, setTab] = useState<'student' | 'teacher'>('student');
  const [teacherMode, setTeacherMode] = useState(() => isTeacherUnlocked());
  const [studentInput, setStudentInput] = useState('');
  const [records, setRecords] = useState<TrackRecord[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Teacher settings
  const [gasUrl, setGasUrl] = useState('');
  const [teacherKey, setTeacherKey] = useState('1234');
  const [autoEmbed, setAutoEmbed] = useState(true);
  const [connStatus, setConnStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [cloudRecords, setCloudRecords] = useState<any[]>([]);
  const [filterStudent, setFilterStudent] = useState('');
  const [filterLesson, setFilterLesson] = useState('');

  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);

  const reloadLocal = () => {
    setRecords(getVisibleStudentTrackRecords());
    onRecordsChanged?.();
  };

  useEffect(() => {
    if (isOpen) {
      setStudentInput(getStudentName());
      setGasUrl(getSavedGasUrl());
      setTeacherKey(getTeacherKey());
      setAutoEmbed(getAutoEmbedTracker());
      setTeacherMode(isTeacherUnlocked());
      setTab('student');
      setConfirmClear(false);
      setStatusMsg(null);
      setConnStatus(null);
      setRecords(getVisibleStudentTrackRecords());
    }
  }, [isOpen]);

  const filteredCloud = useMemo(() => {
    const fs = filterStudent.trim().toLowerCase();
    const fl = filterLesson.trim().toLowerCase();
    return cloudRecords.filter((r) => {
      const sn = String(r.studentName || '').toLowerCase();
      const lt = String(r.lessonTitle || '').toLowerCase();
      return (!fs || sn.includes(fs)) && (!fl || lt.includes(fl));
    });
  }, [cloudRecords, filterStudent, filterLesson]);

  if (!isOpen) return null;

  const totalPts = records.reduce((s, r) => s + (Number(r.points) || 0), 0);
  const avgAcc =
    records.length > 0
      ? Math.round(records.reduce((s, r) => s + (Number(r.firstTryRate) || 0), 0) / records.length)
      : 0;
  const pendingCnt = records.filter((r) => !r.uploaded).length;

  // Match reference HTML: tap modal title 5 times to unlock/toggle teacher cloud dashboard
  const handleTitleTap = () => {
    tapCountRef.current += 1;
    if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
    tapTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
    }, 1800);
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      const next = !teacherMode;
      setTeacherUnlocked(next);
      setTeacherMode(next);
      if (!next) setTab('student');
      setStatusMsg(next ? '✅ 已解鎖老師雲端追蹤後台' : '已返回學生檢視模式');
    }
  };

  const handleFlush = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await flushPendingTrackUploads();
      reloadLocal();
      if (res.total === 0) setStatusMsg('目前沒有需要補傳的紀錄');
      else setStatusMsg(`補傳完成：成功上傳 ${res.okCount} / ${res.total} 筆紀錄`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTeacherSettings = (urlVal: string, keyVal: string, embedVal: boolean) => {
    setGasUrl(urlVal);
    setTeacherKey(keyVal);
    setAutoEmbed(embedVal);
    saveTrackerSettings(urlVal, keyVal, embedVal);
  };

  const handleTestOrFetchCloud = async (isTestOnly: boolean) => {
    if (!gasUrl.trim()) {
      setConnStatus({ ok: false, msg: '請先貼上 GAS Web App 網址' });
      return;
    }
    setBusy(true);
    setConnStatus(null);
    try {
      const res = await fetchTeacherCloudRecords(gasUrl, teacherKey);
      if (res.ok && res.records) {
        setCloudRecords(res.records);
        setConnStatus({
          ok: true,
          msg: isTestOnly
            ? `連線成功！雲端共有 ${res.records.length} 筆紀錄`
            : `已同步最新 ${res.records.length} 筆雲端紀錄`,
        });
      } else {
        setConnStatus({ ok: false, msg: res.error || '連線失敗' });
      }
    } finally {
      setBusy(false);
    }
  };

  const cloudAvgAcc =
    filteredCloud.length > 0
      ? Math.round(
          filteredCloud.reduce((s, r) => s + (Number(r.firstTryRate) || 0), 0) / filteredCloud.length
        )
      : 0;
  const cloudUniqueStudents = new Set(filteredCloud.map((r) => String(r.studentName || '').trim())).size;

  return (
    <div className="fixed inset-0 z-[130] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
          <button
            type="button"
            onClick={handleTitleTap}
            className="font-bold text-slate-800 text-base sm:text-lg text-left select-none cursor-default"
            title="連按 5 次可切換老師雲端追蹤後台"
          >
            🏆 我的積分與練習紀錄
          </button>
          <div className="flex items-center gap-2">
            {!teacherMode && (
              <button
                type="button"
                onClick={() => {
                  setTeacherUnlocked(true);
                  setTeacherMode(true);
                  setTab('teacher');
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-200/70 text-slate-600 text-xs font-bold hover:bg-slate-200 flex items-center gap-1"
                title="開啟老師追蹤後台"
              >
                <LockOpen size={12} /> 老師後台
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-slate-200 text-slate-500"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Tabs (shown when teacher mode unlocked) */}
        {teacherMode && (
          <div className="px-5 pt-3">
            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setTab('student')}
                className={`py-2 rounded-lg text-xs sm:text-sm font-bold transition ${
                  tab === 'student' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
                }`}
              >
                🏆 我的積分與練習紀錄
              </button>
              <button
                type="button"
                onClick={() => setTab('teacher')}
                className={`py-2 rounded-lg text-xs sm:text-sm font-bold transition ${
                  tab === 'teacher' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
                }`}
              >
                👩‍🏫 老師雲端追蹤後台 (Google Sheet)
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {statusMsg && (
            <div className="bg-blue-50 border border-blue-200 text-blue-800 rounded-xl px-3.5 py-2 text-xs font-bold">
              {statusMsg}
            </div>
          )}

          {tab === 'student' ? (
            <>
              {/* Student Name & Actions */}
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-blue-900">👤 目前學生代號：</span>
                  <input
                    type="text"
                    value={studentInput}
                    onChange={(e) => {
                      setStudentInput(e.target.value);
                      setStudentName(e.target.value);
                      reloadLocal();
                    }}
                    placeholder="例：S01_小明"
                    className="w-44 px-3 py-1.5 border border-blue-300 rounded-lg bg-white text-sm font-bold text-slate-800"
                  />
                </div>
                <div className="flex gap-2 flex-wrap">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleFlush}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 flex items-center gap-1 disabled:opacity-50"
                  >
                    <CloudUpload size={13} /> 補傳待上傳
                  </button>
                  <button
                    type="button"
                    disabled={records.length === 0}
                    onClick={() =>
                      exportRecordsToCsv(records, `ST練習紀錄_${studentInput || '本機'}.csv`)
                    }
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 flex items-center gap-1 disabled:opacity-40"
                  >
                    <Download size={13} /> 匯出 CSV
                  </button>
                  {records.length > 0 &&
                    (confirmClear ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            clearLocalTrackRecordsForCurrent();
                            reloadLocal();
                            setConfirmClear(false);
                            setStatusMsg('已清空本機紀錄');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold"
                        >
                          確定清空
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClear(false)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold"
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClear(true)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-red-200 text-red-600 text-xs font-bold hover:bg-red-50 flex items-center gap-1"
                      >
                        <Trash2 size={13} /> 清空本機
                      </button>
                    ))}
                </div>
              </div>

              {/* 4 Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
                  <div className="text-[11px] font-bold text-amber-800">累積總積分</div>
                  <div className="text-2xl font-black text-amber-600 mt-0.5">{totalPts} 分</div>
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-center">
                  <div className="text-[11px] font-bold text-emerald-800">完成練習次數</div>
                  <div className="text-2xl font-black text-emerald-600 mt-0.5">{records.length} 次</div>
                </div>
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-center">
                  <div className="text-[11px] font-bold text-blue-800">平均首答正確率</div>
                  <div className="text-2xl font-black text-blue-600 mt-0.5">{avgAcc}%</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                  <div className="text-[11px] font-bold text-slate-600">待補傳紀錄</div>
                  <div
                    className={`text-2xl font-black mt-0.5 ${
                      pendingCnt > 0 ? 'text-red-500' : 'text-emerald-600'
                    }`}
                  >
                    {pendingCnt} 筆
                  </div>
                </div>
              </div>

              {/* Record List */}
              {records.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-xl">
                  尚無{studentInput ? `「${studentInput}」的` : ''}練習完成紀錄，完成一次挑戰後會自動記錄在這裡！
                </div>
              ) : (
                <div className="space-y-2 max-h-[42vh] overflow-y-auto pr-1">
                  {records.map((r) => (
                    <div
                      key={r.sessionId}
                      className="border border-slate-200 bg-white rounded-xl p-3 flex flex-wrap justify-between items-center gap-2 text-xs"
                    >
                      <div className="flex-1 min-w-[200px] space-y-1">
                        <div className="font-bold text-slate-800 text-sm">
                          {'⭐'.repeat(r.stars || 1)} {r.lessonTitle}{' '}
                          <span className="text-xs font-normal text-slate-400">
                            ({r.studentName || '未記名'} · {r.mode === 'expressive' ? '口語表達' : '聆聽理解'})
                          </span>
                        </div>
                        <div className="text-slate-600">
                          📅 {r.submittedAtText} ｜ 🎯 首答 <b>{r.firstTryRate}%</b> ({r.firstTryCount}/
                          {r.totalQuestions}) ｜ ❌ 答錯 {r.wrongClicks} 次 ｜ ⏱️ {r.durationSec}秒
                        </div>
                        <div className="text-slate-500">明細：{r.missedDetails || '全對無錯題'}</div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className="text-base font-black text-amber-600">+{r.points} 分</span>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                            r.uploaded
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {r.uploaded ? '☁️ 已上傳' : '⏳ 待上傳'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            /* ===================== TEACHER CLOUD DASHBOARD ===================== */
            <div className="space-y-3">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5 text-xs">
                <div className="font-bold text-slate-800">
                  🔗 Google Apps Script (GAS) 雲端連線設定（相容 Google Sheet 成績表）
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="url"
                    value={gasUrl}
                    onChange={(e) => handleSaveTeacherSettings(e.target.value, teacherKey, autoEmbed)}
                    placeholder="貼上 GAS Web App 網址 (https://script.google.com/macros/s/.../exec)"
                    className="flex-1 min-w-[220px] px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleTestOrFetchCloud(true)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold hover:bg-slate-100"
                  >
                    🔗 測試連線
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1.5 font-bold text-slate-700">
                    <span>🔑 老師驗證密碼：</span>
                    <input
                      type="password"
                      value={teacherKey}
                      onChange={(e) => handleSaveTeacherSettings(gasUrl, e.target.value, autoEmbed)}
                      className="w-28 px-2.5 py-1 border border-slate-300 rounded-lg bg-white"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 font-bold text-blue-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoEmbed}
                      onChange={(e) => handleSaveTeacherSettings(gasUrl, teacherKey, e.target.checked)}
                      className="accent-blue-600"
                    />
                    匯出 JSON 時自動打包上傳網址給學生
                  </label>
                </div>
                {connStatus && (
                  <div
                    className={`flex items-center gap-1.5 font-bold ${
                      connStatus.ok ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {connStatus.ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                    <span>{connStatus.msg}</span>
                  </div>
                )}
              </div>

              {/* Filters & Fetch */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={filterStudent}
                    onChange={(e) => setFilterStudent(e.target.value)}
                    placeholder="🔍 篩選學生..."
                    className="w-36 px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={filterLesson}
                    onChange={(e) => setFilterLesson(e.target.value)}
                    placeholder="🔍 篩選練習名稱..."
                    className="w-40 px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleTestOrFetchCloud(false)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 flex items-center gap-1 disabled:opacity-50"
                  >
                    <RefreshCw size={13} className={busy ? 'animate-spin' : ''} /> 讀取最新成績
                  </button>
                  <button
                    type="button"
                    disabled={filteredCloud.length === 0}
                    onClick={() => exportRecordsToCsv(filteredCloud, 'ST全班成績報表.csv')}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold hover:bg-slate-50 flex items-center gap-1 disabled:opacity-40"
                  >
                    <Download size={13} /> 匯出報表 CSV
                  </button>
                </div>
              </div>

              {filteredCloud.length > 0 && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2 text-xs font-bold text-emerald-800">
                  共 {filteredCloud.length} 筆紀錄 ｜ {cloudUniqueStudents} 位學生 ｜ 平均首答正確率{' '}
                  {cloudAvgAcc}%
                </div>
              )}

              <div className="max-h-[38vh] overflow-auto border border-slate-200 rounded-xl bg-white">
                {filteredCloud.length === 0 ? (
                  <p className="text-center text-xs text-slate-400 py-10 px-4">
                    貼上 Google Apps Script 網址與老師密碼後，按「讀取最新成績」即可查看全班紀錄。
                  </p>
                ) : (
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-slate-100 text-slate-700 sticky top-0">
                      <tr>
                        <th className="px-3 py-2 border-b border-slate-200">時間</th>
                        <th className="px-3 py-2 border-b border-slate-200">學生</th>
                        <th className="px-3 py-2 border-b border-slate-200">練習</th>
                        <th className="px-3 py-2 border-b border-slate-200 text-center">首答率</th>
                        <th className="px-3 py-2 border-b border-slate-200 text-center">誤按</th>
                        <th className="px-3 py-2 border-b border-slate-200 text-center">積分</th>
                        <th className="px-3 py-2 border-b border-slate-200">錯題明細</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCloud.map((r, i) => (
                        <tr key={r.sessionId || i} className="border-b border-slate-100 hover:bg-slate-50">
                          <td className="px-3 py-2 whitespace-nowrap text-slate-500">
                            {r.submittedAtText || '-'}
                          </td>
                          <td className="px-3 py-2 font-bold text-slate-800">{r.studentName || '-'}</td>
                          <td className="px-3 py-2 text-slate-700">{r.lessonTitle || '-'}</td>
                          <td className="px-3 py-2 text-center font-bold text-blue-700">
                            {r.firstTryRate ?? '-'}%
                          </td>
                          <td className="px-3 py-2 text-center text-red-600">{r.wrongClicks ?? 0}</td>
                          <td className="px-3 py-2 text-center font-bold text-amber-600">
                            {r.points ?? 0}
                          </td>
                          <td className="px-3 py-2 text-slate-500 max-w-[200px] truncate">
                            {r.missedDetails || '全對無錯題'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
