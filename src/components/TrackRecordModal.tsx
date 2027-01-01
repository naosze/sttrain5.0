import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Download,
  CloudUpload,
  RefreshCw,
  Trash2,
  CheckCircle2,
  AlertCircle,
  LockOpen,
  QrCode,
  Users,
  BarChart3,
  Copy,
  FileDown,
  Plus,
  ExternalLink,
} from 'lucide-react';
import type { TrackRecord } from '../types';
import {
  addLocalStudents,
  addStudentsToGas,
  buildStudentQrUrl,
  clearLocalTrackRecordsForCurrent,
  deleteStudentsFromGas,
  exportRecordsToCsv,
  fetchTeacherCloudRecords,
  flushPendingTrackUploads,
  getAutoEmbedTracker,
  getCachedStudents,
  getQrIncludeTracker,
  getSavedBaseUrl,
  getSavedDefaultLesson,
  getSavedGasUrl,
  getSavedSheetUrl,
  getStudentName,
  getTeacherKey,
  getVisibleStudentTrackRecords,
  isSessionForceStudentMode,
  isTeacherUnlocked,
  removeLocalStudents,
  saveTrackerSettings,
  setQrIncludeTracker,
  setSavedBaseUrl,
  setSavedDefaultLesson,
  setSavedSheetUrl,
  setStudentName,
  setTeacherUnlocked,
  syncStudentsFromGas,
  type StudentAccount,
} from '../services/trackerService';
import {
  exportAllStudentQrPdf,
  generateStudentQrCardDataUrl,
} from '../services/studentQrService';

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
  const [teacherSubTab, setTeacherSubTab] = useState<'records' | 'students'>('records');
  const [teacherMode, setTeacherMode] = useState(() => isTeacherUnlocked());
  const [studentInput, setStudentInput] = useState('');
  const [records, setRecords] = useState<TrackRecord[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Teacher settings
  const [gasUrl, setGasUrl] = useState('');
  const [sheetUrl, setSheetUrl] = useState('');
  const [teacherKey, setTeacherKey] = useState('1234');
  const [autoEmbed, setAutoEmbed] = useState(true);
  const [connStatus, setConnStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [cloudRecords, setCloudRecords] = useState<any[]>([]);
  const [filterStudent, setFilterStudent] = useState('');
  const [filterLesson, setFilterLesson] = useState('');

  // Teacher password prompt (inline, no window.prompt)
  const [showUnlockPrompt, setShowUnlockPrompt] = useState(false);
  const [unlockKeyInput, setUnlockKeyInput] = useState('');

  // Student Accounts & QR Code state
  const [students, setStudents] = useState<StudentAccount[]>([]);
  const [selectedStudentNames, setSelectedStudentNames] = useState<Set<string>>(new Set());
  const [batchNamesInput, setBatchNamesInput] = useState('');
  const [newGroupInput, setNewGroupInput] = useState('');
  const [newLessonInput, setNewLessonInput] = useState('');
  const [qrBaseUrl, setQrBaseUrl] = useState('');
  const [qrDefaultLesson, setQrDefaultLesson] = useState('');
  const [qrIncludeTracker, setQrIncludeTrackerState] = useState(true);
  const [confirmDeleteStudents, setConfirmDeleteStudents] = useState<string[] | null>(null);
  const [alsoDeleteCloudRecords, setAlsoDeleteCloudRecords] = useState(false);

  // QR Popup state
  const [qrPopup, setQrPopup] = useState<{
    student: StudentAccount;
    url: string;
    dataUrl: string;
  } | null>(null);
  const [qrCopied, setQrCopied] = useState(false);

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
      setSheetUrl(getSavedSheetUrl());
      setTeacherKey(getTeacherKey());
      setAutoEmbed(getAutoEmbedTracker());
      setQrBaseUrl(getSavedBaseUrl());
      setQrDefaultLesson(getSavedDefaultLesson());
      setQrIncludeTrackerState(getQrIncludeTracker());
      setStudents(getCachedStudents());
      setSelectedStudentNames(new Set());
      setTeacherMode(isTeacherUnlocked());
      setTab('student');
      setConfirmClear(false);
      setConfirmDeleteStudents(null);
      setShowUnlockPrompt(false);
      setUnlockKeyInput('');
      setQrPopup(null);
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

  const buildUrlForStudent = (stu: StudentAccount) =>
    buildStudentQrUrl(stu, {
      baseUrl: qrBaseUrl,
      defaultLesson: qrDefaultLesson,
      includeTracker: qrIncludeTracker,
      gasUrl,
    });

  // Match reference HTML: tap modal title 5 times to unlock/toggle teacher cloud dashboard
  const handleTitleTap = () => {
    tapCountRef.current += 1;
    if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
    tapTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
    }, 1800);
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      if (teacherMode) {
        setTeacherUnlocked(false);
        setTeacherMode(false);
        setTab('student');
        setStatusMsg('已返回學生檢視模式');
      } else {
        setUnlockKeyInput('');
        setShowUnlockPrompt(true);
      }
    }
  };

  const handleConfirmUnlock = () => {
    const saved = getTeacherKey();
    if (unlockKeyInput.trim() === saved) {
      setTeacherUnlocked(true);
      setTeacherMode(true);
      setShowUnlockPrompt(false);
      setTab('teacher');
      setStatusMsg('✅ 已解鎖老師雲端追蹤後台');
    } else {
      setStatusMsg('❌ 老師驗證密碼錯誤');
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
        if (res.sheetUrl) setSheetUrl(res.sheetUrl);
        if (res.students) setStudents(res.students);
        setConnStatus({
          ok: true,
          msg: isTestOnly
            ? `連線成功！雲端共有 ${res.records.length} 筆紀錄${res.students ? `、${res.students.length} 位學生` : ''}`
            : `已同步最新 ${res.records.length} 筆雲端紀錄${res.students ? `、${res.students.length} 位學生` : ''}`,
        });
      } else {
        setConnStatus({ ok: false, msg: res.error || '連線失敗' });
      }
    } finally {
      setBusy(false);
    }
  };

  // ===== Student Account Actions =====

  const handleAddStudents = async () => {
    const names = batchNamesInput
      .split(/[\n,，]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (names.length === 0) {
      setStatusMsg('請輸入學生中文姓名／代號（可換行或以逗號分隔）');
      return;
    }

    const groupNote = newGroupInput.trim();
    const lessonUrl = newLessonInput.trim();
    const localRes = addLocalStudents(names, groupNote, lessonUrl);
    setStudents(localRes.students);
    setBatchNamesInput('');

    // If GAS URL is configured, also try syncing to Google Sheet
    if (gasUrl.trim()) {
      setBusy(true);
      try {
        const res = await addStudentsToGas(
          gasUrl,
          teacherKey,
          names.map((studentName) => ({ studentName, groupNote, lessonUrl }))
        );
        if (res.ok && res.students) {
          setStudents(res.students);
          setConnStatus({
            ok: true,
            msg: `✅ 已同步至 Google Sheet：新增 ${res.addedCount} 位${
              res.skippedCount ? `（略過重複 ${res.skippedCount} 位）` : ''
            }`,
          });
        } else {
          setConnStatus({
            ok: false,
            msg: `⚠️ 已儲存於本機，但未能同步雲端：${res.error || '未知錯誤'}`,
          });
        }
      } finally {
        setBusy(false);
      }
    } else {
      setStatusMsg(
        `✅ 已於本機新增 ${localRes.addedCount} 位學生${
          localRes.skippedCount > 0 ? `（略過重複 ${localRes.skippedCount} 位）` : ''
        }（可立即生成 QR Code）`
      );
    }
  };

  const handleSyncStudents = async () => {
    if (!gasUrl.trim()) {
      setConnStatus({ ok: false, msg: '請先在上方貼上 GAS Web App 網址' });
      return;
    }
    setBusy(true);
    try {
      const res = await syncStudentsFromGas(gasUrl, teacherKey);
      if (res.ok && res.students) {
        setStudents(res.students);
        setSelectedStudentNames(new Set());
        setConnStatus({ ok: true, msg: `✅ 已從 Google Sheet 同步 ${res.students.length} 位學生帳號` });
      } else {
        setConnStatus({ ok: false, msg: res.error || '同步失敗' });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStudentSelect = (name: string, checked: boolean) => {
    setSelectedStudentNames((prev) => {
      const next = new Set(prev);
      if (checked) next.add(name);
      else next.delete(name);
      return next;
    });
  };

  const handleConfirmDeleteStudents = async () => {
    if (!confirmDeleteStudents || confirmDeleteStudents.length === 0) return;
    const targets = confirmDeleteStudents;
    setConfirmDeleteStudents(null);

    const nextLocal = removeLocalStudents(targets);
    setStudents(nextLocal);
    setSelectedStudentNames(new Set());

    if (gasUrl.trim()) {
      setBusy(true);
      try {
        const res = await deleteStudentsFromGas(
          gasUrl,
          teacherKey,
          targets,
          alsoDeleteCloudRecords
        );
        if (res.ok && res.students) {
          setStudents(res.students);
          setConnStatus({
            ok: true,
            msg: `✅ 已刪除 ${res.deletedStudents} 位學生帳號${
              alsoDeleteCloudRecords ? `（並清除 ${res.deletedRecords} 筆相關成績）` : ''
            }`,
          });
          if (alsoDeleteCloudRecords) {
            const recRes = await fetchTeacherCloudRecords(gasUrl, teacherKey);
            if (recRes.ok && recRes.records) setCloudRecords(recRes.records);
          }
        } else {
          setConnStatus({
            ok: false,
            msg: `⚠️ 已從本機移除，雲端刪除提示：${res.error || '失敗'}`,
          });
        }
      } finally {
        setBusy(false);
      }
    } else {
      setStatusMsg(`已從本機移除 ${targets.length} 位學生`);
    }
    setAlsoDeleteCloudRecords(false);
  };

  const handleShowStudentQr = async (stu: StudentAccount) => {
    const url = buildUrlForStudent(stu);
    if (!url) {
      setStatusMsg('請先在「網頁網址」填入你的網站網址（例：GitHub Pages / Netlify 網址）');
      return;
    }
    setBusy(true);
    try {
      const dataUrl = await generateStudentQrCardDataUrl(stu, url);
      setQrCopied(false);
      setQrPopup({ student: stu, url, dataUrl });
    } catch (err: any) {
      setStatusMsg(`QR Code 生成失敗：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyText = async (txt: string, markPopup = false) => {
    try {
      await navigator.clipboard.writeText(txt);
      if (markPopup) setQrCopied(true);
      setStatusMsg('✅ 已複製學生專屬連結！');
    } catch {
      setStatusMsg('未能自動複製，請長按網址文字手動複製');
    }
  };

  const handleExportAllQrPdf = async () => {
    if (students.length === 0) {
      setStatusMsg('目前學生名單是空的，請先新增學生');
      return;
    }
    const testUrl = buildUrlForStudent(students[0]);
    if (!testUrl) {
      setStatusMsg('請先在「網頁網址」填入你的網站網址');
      return;
    }
    setBusy(true);
    setStatusMsg('正在生成全班 QR 圖卡 PDF...');
    try {
      await exportAllStudentQrPdf(students, buildUrlForStudent);
      setStatusMsg(`✅ 已匯出 ${students.length} 位學生的專屬 QR 圖卡 PDF`);
    } catch (err: any) {
      setStatusMsg(`匯出 QR PDF 失敗：${err?.message || err}`);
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
  const cloudUniqueStudents = new Set(
    filteredCloud.map((r) => String(r.studentName || '').trim())
  ).size;

  const isForcedStudent = isSessionForceStudentMode();

  return (
    <div className="fixed inset-0 z-[130] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
          <button
            type="button"
            onClick={handleTitleTap}
            className="font-bold text-slate-800 text-base sm:text-lg text-left select-none cursor-default"
            title="連按 5 次可切換老師後台"
          >
            {teacherMode ? '🏆 學生積分紀錄 & 👩‍🏫 老師後台' : '🏆 我的積分與練習紀錄'}
          </button>
          <div className="flex items-center gap-2">
            {!teacherMode && !isForcedStudent && (
              <button
                type="button"
                onClick={() => {
                  setTeacherUnlocked(true);
                  setTeacherMode(true);
                  setTab('teacher');
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-200/70 text-slate-600 text-xs font-bold hover:bg-slate-200 flex items-center gap-1"
                title="開啟老師追蹤與專屬 QR 後台"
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

        {/* Inline Teacher Password Prompt (when unlocked via 5-tap title) */}
        {showUnlockPrompt && (
          <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-amber-900">🔑 請輸入老師解鎖密碼（預設 1234）：</span>
            <input
              type="password"
              value={unlockKeyInput}
              onChange={(e) => setUnlockKeyInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleConfirmUnlock()}
              className="w-32 px-2.5 py-1 border border-amber-300 rounded-lg bg-white text-slate-800"
              autoFocus
            />
            <button
              type="button"
              onClick={handleConfirmUnlock}
              className="px-3 py-1 rounded-lg bg-amber-600 text-white font-bold hover:bg-amber-700"
            >
              解鎖
            </button>
            <button
              type="button"
              onClick={() => setShowUnlockPrompt(false)}
              className="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700 font-bold"
            >
              取消
            </button>
          </div>
        )}

        {/* Main Tabs (shown when teacher mode unlocked) */}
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
                👩‍🏫 老師後台（成績 / 專屬 QR）
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {statusMsg && (
            <div className="bg-blue-50 border border-blue-200 text-blue-800 rounded-xl px-3.5 py-2 text-xs font-bold flex items-center justify-between gap-2">
              <span>{statusMsg}</span>
              <button
                type="button"
                onClick={() => setStatusMsg(null)}
                className="text-blue-400 hover:text-blue-700"
              >
                <X size={14} />
              </button>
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
                    placeholder="例：陳小明"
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
                    teacherMode &&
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
                            ({r.studentName || '未記名'} ·{' '}
                            {r.mode === 'expressive' ? '口語表達' : '聆聽理解'})
                          </span>
                        </div>
                        <div className="text-slate-600">
                          📅 {r.submittedAtText} ｜ 🎯 首答 <b>{r.firstTryRate}%</b> (
                          {r.firstTryCount}/{r.totalQuestions}) ｜ ❌ 答錯 {r.wrongClicks} 次 ｜ ⏱️{' '}
                          {r.durationSec}秒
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
              {/* GAS Connection Settings */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5 text-xs">
                <div className="font-bold text-slate-800">
                  🔗 Google Apps Script (GAS) 雲端連線設定（相容 Google Sheet 成績表與 Students 名單）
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
                      onChange={(e) =>
                        handleSaveTeacherSettings(gasUrl, teacherKey, e.target.checked)
                      }
                      className="accent-blue-600"
                    />
                    匯出 JSON 時自動打包上傳網址給學生
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-dashed border-slate-300">
                  <span className="font-bold text-emerald-800">📊 Google Sheet 連結：</span>
                  <input
                    type="url"
                    value={sheetUrl}
                    onChange={(e) => {
                      setSheetUrl(e.target.value);
                      setSavedSheetUrl(e.target.value);
                    }}
                    placeholder="連線後自動取得，或手動貼上試算表網址"
                    className="flex-1 min-w-[200px] px-2.5 py-1 border border-slate-300 rounded-lg bg-white"
                  />
                  {sheetUrl.trim() && (
                    <a
                      href={sheetUrl.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 inline-flex items-center gap-1"
                    >
                      開啟試算表 <ExternalLink size={12} />
                    </a>
                  )}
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

              {/* Teacher Sub-Tabs: Records vs Students & QR Code */}
              <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setTeacherSubTab('records')}
                  className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                    teacherSubTab === 'records'
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  <BarChart3 size={14} /> 成績紀錄（檢視）
                </button>
                <button
                  type="button"
                  onClick={() => setTeacherSubTab('students')}
                  className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                    teacherSubTab === 'students'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  <Users size={14} /> 學生帳號管理 & 專屬 QR Code
                </button>
              </div>

              {teacherSubTab === 'records' ? (
                /* ---- Sub-tab 1: Cloud Records ---- */
                <div className="space-y-3">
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

                  <div className="max-h-[36vh] overflow-auto border border-slate-200 rounded-xl bg-white">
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
                            <tr
                              key={r.sessionId || i}
                              className="border-b border-slate-100 hover:bg-slate-50"
                            >
                              <td className="px-3 py-2 whitespace-nowrap text-slate-500">
                                {r.submittedAtText || '-'}
                              </td>
                              <td className="px-3 py-2 font-bold text-slate-800">
                                {r.studentName || '-'}
                              </td>
                              <td className="px-3 py-2 text-slate-700">{r.lessonTitle || '-'}</td>
                              <td className="px-3 py-2 text-center font-bold text-blue-700">
                                {r.firstTryRate ?? '-'}%
                              </td>
                              <td className="px-3 py-2 text-center text-red-600">
                                {r.wrongClicks ?? 0}
                              </td>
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
              ) : (
                /* ---- Sub-tab 2: Student Accounts & QR Code Generator ---- */
                <div className="space-y-3 text-xs">
                  {/* Add / Batch Create Students */}
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 space-y-2">
                    <div className="font-bold text-emerald-900">
                      ➕ 新增／批量建立學生帳號（會儲存於本機；如已填 GAS 網址則同步至「Students」分頁）
                    </div>
                    <div className="flex flex-wrap gap-2 items-start">
                      <textarea
                        rows={2}
                        value={batchNamesInput}
                        onChange={(e) => setBatchNamesInput(e.target.value)}
                        placeholder={'輸入學生中文姓名（多筆請換行或用逗號），例：\n陳小明\n李小花'}
                        className="flex-[1.5] min-w-[200px] px-3 py-1.5 border border-emerald-300 rounded-lg bg-white resize-y"
                      />
                      <div className="flex-1 min-w-[170px] flex flex-col gap-1.5">
                        <input
                          type="text"
                          value={newGroupInput}
                          onChange={(e) => setNewGroupInput(e.target.value)}
                          placeholder="組別／備註（可選，例：P2A）"
                          className="px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white"
                        />
                        <input
                          type="text"
                          value={newLessonInput}
                          onChange={(e) => setNewLessonInput(e.target.value)}
                          placeholder="指定教材連結（可選，例：lessons/q1.json）"
                          className="px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleAddStudents}
                        className="h-9 px-3.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 flex items-center gap-1 disabled:opacity-50"
                      >
                        <Plus size={14} /> 新增學生
                      </button>
                    </div>
                  </div>

                  {/* QR Base URL & Default Lesson Settings */}
                  <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 space-y-2">
                    <div className="font-bold text-blue-900">📱 學生專屬連結 & 中文 QR Code 設定</div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-blue-950 whitespace-nowrap">🌐 網頁網址：</span>
                      <input
                        type="url"
                        value={qrBaseUrl}
                        onChange={(e) => {
                          setQrBaseUrl(e.target.value);
                          setSavedBaseUrl(e.target.value);
                        }}
                        placeholder="例：https://你的帳號.github.io/你的倉庫名/"
                        className="flex-1 min-w-[220px] px-2.5 py-1.5 border border-blue-300 rounded-lg bg-white"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="text"
                        value={qrDefaultLesson}
                        onChange={(e) => {
                          setQrDefaultLesson(e.target.value);
                          setSavedDefaultLesson(e.target.value);
                        }}
                        placeholder="預設自動開啟教材（可選，例：GitHub Raw / Google Drive / lessons/q1.json）"
                        className="flex-1 min-w-[220px] px-2.5 py-1.5 border border-blue-300 rounded-lg bg-white"
                      />
                      <label className="inline-flex items-center gap-1.5 font-bold text-blue-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={qrIncludeTracker}
                          onChange={(e) => {
                            setQrIncludeTrackerState(e.target.checked);
                            setQrIncludeTracker(e.target.checked);
                          }}
                          className="accent-blue-600"
                        />
                        <span>QR 自動帶入上傳網址</span>
                      </label>
                    </div>
                  </div>

                  {/* Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleSyncStudents}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 flex items-center gap-1 disabled:opacity-50"
                      >
                        <RefreshCw size={12} /> 同步雲端名單
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedStudentNames(new Set(students.map((s) => s.studentName)))
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold hover:bg-slate-50"
                      >
                        全選
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedStudentNames(new Set())}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold hover:bg-slate-50"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        disabled={selectedStudentNames.size === 0}
                        onClick={() => {
                          setAlsoDeleteCloudRecords(false);
                          setConfirmDeleteStudents(Array.from(selectedStudentNames));
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-600 font-bold hover:bg-red-100 disabled:opacity-40 flex items-center gap-1"
                      >
                        <Trash2 size={12} /> 刪除已選 ({selectedStudentNames.size})
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={busy || students.length === 0}
                      onClick={handleExportAllQrPdf}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700 flex items-center gap-1 disabled:opacity-40"
                    >
                      <FileDown size={13} /> 匯出全班 QR 圖卡 PDF
                    </button>
                  </div>

                  {/* Inline Delete Confirm */}
                  {confirmDeleteStudents && (
                    <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-1">
                        <div className="font-bold text-red-800">
                          確定刪除這 {confirmDeleteStudents.length} 位學生帳號？（
                          {confirmDeleteStudents.slice(0, 5).join('、')}
                          {confirmDeleteStudents.length > 5 ? '…' : ''}）
                        </div>
                        {gasUrl.trim() && (
                          <label className="inline-flex items-center gap-1.5 text-red-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={alsoDeleteCloudRecords}
                              onChange={(e) => setAlsoDeleteCloudRecords(e.target.checked)}
                              className="accent-red-600"
                            />
                            同時刪除 Google Sheet 內這些學生的成績紀錄
                          </label>
                        )}
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={handleConfirmDeleteStudents}
                          className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700"
                        >
                          確定刪除
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteStudents(null)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold"
                        >
                          取消
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Students Table */}
                  <div className="max-h-[34vh] overflow-auto border border-slate-200 rounded-xl bg-white">
                    {students.length === 0 ? (
                      <p className="text-center text-slate-400 py-10 px-4">
                        尚無學生帳號，請在上方輸入中文姓名新增，或按「同步雲端名單」。
                      </p>
                    ) : (
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-100 text-slate-700 sticky top-0 z-10">
                          <tr>
                            <th className="px-2.5 py-2 border-b border-slate-200 w-9 text-center">
                              選
                            </th>
                            <th className="px-2.5 py-2 border-b border-slate-200">學生姓名</th>
                            <th className="px-2.5 py-2 border-b border-slate-200">組別／備註</th>
                            <th className="px-2.5 py-2 border-b border-slate-200">指定教材</th>
                            <th className="px-2.5 py-2 border-b border-slate-200 text-right">
                              操作
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {students.map((s) => (
                            <tr
                              key={s.studentName}
                              className="border-b border-slate-100 hover:bg-slate-50"
                            >
                              <td className="px-2.5 py-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={selectedStudentNames.has(s.studentName)}
                                  onChange={(e) =>
                                    handleToggleStudentSelect(s.studentName, e.target.checked)
                                  }
                                  className="w-4 h-4 accent-red-500 cursor-pointer"
                                />
                              </td>
                              <td className="px-2.5 py-2 font-bold text-blue-900">
                                👤 {s.studentName}
                              </td>
                              <td className="px-2.5 py-2 text-slate-600">{s.groupNote || '—'}</td>
                              <td className="px-2.5 py-2 text-slate-500 max-w-[160px] truncate">
                                {s.lessonUrl || '跟隨預設'}
                              </td>
                              <td className="px-2.5 py-2 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleShowStudentQr(s)}
                                    className="px-2 py-1 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 inline-flex items-center gap-1"
                                  >
                                    <QrCode size={12} /> QR Code
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const u = buildUrlForStudent(s);
                                      if (!u) {
                                        setStatusMsg('請先填入「網頁網址」');
                                        return;
                                      }
                                      handleCopyText(u);
                                    }}
                                    className="px-2 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 inline-flex items-center gap-1"
                                  >
                                    <Copy size={11} /> 連結
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAlsoDeleteCloudRecords(false);
                                      setConfirmDeleteStudents([s.studentName]);
                                    }}
                                    className="p-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                                    title="刪除"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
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
          )}
        </div>
      </div>

      {/* Student QR Code Card Popup */}
      {qrPopup && (
        <div
          className="fixed inset-0 z-[160] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrPopup(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-5 text-center space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="font-bold text-slate-800 text-base">📱 學生專屬中文 QR Code</div>
            <img
              src={qrPopup.dataUrl}
              alt={`${qrPopup.student.studentName} QR Code`}
              className="w-64 max-w-full mx-auto rounded-xl shadow-md border border-slate-100"
            />
            <div className="text-[11px] text-slate-500 break-all bg-slate-50 border border-slate-200 rounded-lg p-2 text-left max-h-20 overflow-y-auto">
              {qrPopup.url}
            </div>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <a
                href={qrPopup.dataUrl}
                download={`QR_${qrPopup.student.studentName}.png`}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 inline-flex items-center gap-1"
              >
                <Download size={14} /> 下載 PNG 圖卡
              </a>
              <button
                type="button"
                onClick={() => handleCopyText(qrPopup.url, true)}
                className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 inline-flex items-center gap-1"
              >
                <Copy size={14} /> {qrCopied ? '已複製！' : '複製連結'}
              </button>
              <button
                type="button"
                onClick={() => setQrPopup(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200"
              >
                關閉
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
