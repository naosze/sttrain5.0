import type { TrackRecord } from '../types';
import { triggerDownload } from '../lib/utils';

const TR_KEY_RECORDS = 'speechtrain_track_records';
const TR_KEY_STUDENT = 'speechtrain_student_name';
const TR_KEY_GAS_URL = 'speechtrain_gas_url';
const TR_KEY_SHEET_URL = 'speechtrain_sheet_url';
const TR_KEY_BASE_URL = 'speechtrain_base_url';
const TR_KEY_DEFAULT_LESSON = 'speechtrain_default_lesson';
const TR_KEY_QR_INCLUDE_TRACKER = 'speechtrain_qr_include_tracker';
const TR_KEY_TEACHER_KEY = 'speechtrain_teacher_key';
const TR_KEY_AUTO_EMBED = 'speechtrain_gas_auto_embed';
const TR_KEY_TEACHER_UNLOCKED = 'speechtrain_teacher_unlocked';
const TR_KEY_STUDENTS_CACHE = 'speechtrain_students_cache';

let sessionForceStudentMode = false;

export interface StudentAccount {
  studentName: string;
  groupNote?: string;
  lessonUrl?: string;
}

export function setSessionForceStudentMode(force: boolean) {
  sessionForceStudentMode = force;
}

export function isSessionForceStudentMode(): boolean {
  return sessionForceStudentMode;
}

export function formatLocalDateTime(ts?: number): string {
  const d = new Date(ts || Date.now());
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(
    d.getMinutes()
  )}:${p(d.getSeconds())}`;
}

export function getStudentName(): string {
  try {
    return (localStorage.getItem(TR_KEY_STUDENT) || '').trim();
  } catch {
    return '';
  }
}

export function setStudentName(name: string) {
  try {
    const clean = name.trim();
    if (clean) localStorage.setItem(TR_KEY_STUDENT, clean);
    else localStorage.removeItem(TR_KEY_STUDENT);
  } catch {
    // ignore
  }
}

export function getSavedGasUrl(): string {
  try {
    return (localStorage.getItem(TR_KEY_GAS_URL) || '').trim();
  } catch {
    return '';
  }
}

export function setSavedGasUrl(url: string) {
  try {
    const clean = url.trim();
    if (clean) localStorage.setItem(TR_KEY_GAS_URL, clean);
    else localStorage.removeItem(TR_KEY_GAS_URL);
  } catch {
    // ignore
  }
}

export function getSavedSheetUrl(): string {
  try {
    return (localStorage.getItem(TR_KEY_SHEET_URL) || '').trim();
  } catch {
    return '';
  }
}

export function setSavedSheetUrl(url: string) {
  try {
    const clean = url.trim();
    if (clean) localStorage.setItem(TR_KEY_SHEET_URL, clean);
    else localStorage.removeItem(TR_KEY_SHEET_URL);
  } catch {
    // ignore
  }
}

export function getSavedBaseUrl(): string {
  try {
    const saved = (localStorage.getItem(TR_KEY_BASE_URL) || '').trim();
    if (saved) return saved;
    if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
      return `${window.location.origin}${window.location.pathname}`;
    }
    return '';
  } catch {
    return '';
  }
}

export function setSavedBaseUrl(url: string) {
  try {
    const clean = url.trim();
    if (clean) localStorage.setItem(TR_KEY_BASE_URL, clean);
    else localStorage.removeItem(TR_KEY_BASE_URL);
  } catch {
    // ignore
  }
}

export function getSavedDefaultLesson(): string {
  try {
    return (localStorage.getItem(TR_KEY_DEFAULT_LESSON) || '').trim();
  } catch {
    return '';
  }
}

export function setSavedDefaultLesson(val: string) {
  try {
    const clean = val.trim();
    if (clean) localStorage.setItem(TR_KEY_DEFAULT_LESSON, clean);
    else localStorage.removeItem(TR_KEY_DEFAULT_LESSON);
  } catch {
    // ignore
  }
}

export function getQrIncludeTracker(): boolean {
  try {
    return localStorage.getItem(TR_KEY_QR_INCLUDE_TRACKER) !== '0';
  } catch {
    return true;
  }
}

export function setQrIncludeTracker(include: boolean) {
  try {
    localStorage.setItem(TR_KEY_QR_INCLUDE_TRACKER, include ? '1' : '0');
  } catch {
    // ignore
  }
}

export function getTeacherKey(): string {
  try {
    return (localStorage.getItem(TR_KEY_TEACHER_KEY) || '1234').trim();
  } catch {
    return '1234';
  }
}

export function getAutoEmbedTracker(): boolean {
  try {
    return localStorage.getItem(TR_KEY_AUTO_EMBED) !== '0';
  } catch {
    return true;
  }
}

export function saveTrackerSettings(url: string, teacherKey: string, autoEmbed: boolean) {
  try {
    setSavedGasUrl(url);

    const cleanKey = teacherKey.trim();
    if (cleanKey) localStorage.setItem(TR_KEY_TEACHER_KEY, cleanKey);
    else localStorage.removeItem(TR_KEY_TEACHER_KEY);

    localStorage.setItem(TR_KEY_AUTO_EMBED, autoEmbed ? '1' : '0');
  } catch {
    // ignore
  }
}

export function isTeacherUnlocked(): boolean {
  if (sessionForceStudentMode) return false;
  try {
    return localStorage.getItem(TR_KEY_TEACHER_UNLOCKED) === '1';
  } catch {
    return false;
  }
}

export function setTeacherUnlocked(unlocked: boolean) {
  if (unlocked) sessionForceStudentMode = false;
  try {
    if (unlocked) localStorage.setItem(TR_KEY_TEACHER_UNLOCKED, '1');
    else localStorage.removeItem(TR_KEY_TEACHER_UNLOCKED);
  } catch {
    // ignore
  }
}

// ===== Student Accounts (Local Cache + Optional GAS Sync) =====

export function getCachedStudents(): StudentAccount[] {
  try {
    const raw = JSON.parse(localStorage.getItem(TR_KEY_STUDENTS_CACHE) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((s) => s && String(s.studentName || '').trim())
      .map((s) => ({
        studentName: String(s.studentName).trim(),
        groupNote: String(s.groupNote || '').trim(),
        lessonUrl: String(s.lessonUrl || '').trim(),
      }));
  } catch {
    return [];
  }
}

export function saveCachedStudents(students: StudentAccount[]) {
  try {
    localStorage.setItem(TR_KEY_STUDENTS_CACHE, JSON.stringify(students));
  } catch {
    // ignore
  }
}

export function addLocalStudents(
  names: string[],
  groupNote = '',
  lessonUrl = ''
): { students: StudentAccount[]; addedCount: number; skippedCount: number } {
  const existing = getCachedStudents();
  const seen = new Set(existing.map((s) => s.studentName));
  let addedCount = 0;
  let skippedCount = 0;
  const next = [...existing];
  for (const raw of names) {
    const name = raw.trim();
    if (!name) continue;
    if (seen.has(name)) {
      skippedCount++;
      continue;
    }
    seen.add(name);
    next.push({ studentName: name, groupNote: groupNote.trim(), lessonUrl: lessonUrl.trim() });
    addedCount++;
  }
  saveCachedStudents(next);
  return { students: next, addedCount, skippedCount };
}

export function removeLocalStudents(names: string[]): StudentAccount[] {
  const target = new Set(names.map((n) => n.trim()));
  const next = getCachedStudents().filter((s) => !target.has(s.studentName));
  saveCachedStudents(next);
  return next;
}

export function buildStudentQrUrl(
  student: StudentAccount,
  opts?: { baseUrl?: string; defaultLesson?: string; includeTracker?: boolean; gasUrl?: string }
): string {
  let base = (opts?.baseUrl ?? getSavedBaseUrl()).trim();
  if (!base && typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
    base = `${window.location.origin}${window.location.pathname}`;
  }
  if (!base) return '';
  if (!/^https?:\/\//i.test(base)) base = 'https://' + base;

  const lessonPath = (student.lessonUrl || opts?.defaultLesson || getSavedDefaultLesson() || '').trim();
  const includeTracker = opts?.includeTracker ?? getQrIncludeTracker();
  const gas = includeTracker ? (opts?.gasUrl ?? getSavedGasUrl()).trim() : '';

  try {
    const u = new URL(base);
    u.searchParams.set('student', student.studentName);
    if (lessonPath) u.searchParams.set('lesson', lessonPath);
    if (gas) u.searchParams.set('tracker', gas);
    return u.toString();
  } catch {
    const q = [`student=${encodeURIComponent(student.studentName)}`];
    if (lessonPath) q.push(`lesson=${encodeURIComponent(lessonPath)}`);
    if (gas) q.push(`tracker=${encodeURIComponent(gas)}`);
    return `${base}${base.includes('?') ? '&' : '?'}${q.join('&')}`;
  }
}

function syncLinkedSheetFromResponse(json: any) {
  if (json?.sheetUrl && typeof json.sheetUrl === 'string') {
    setSavedSheetUrl(json.sheetUrl);
  }
  if (Array.isArray(json?.students)) {
    const list: StudentAccount[] = json.students
      .filter((s: any) => s && String(s.studentName || '').trim())
      .map((s: any) => ({
        studentName: String(s.studentName).trim(),
        groupNote: String(s.groupNote || '').trim(),
        lessonUrl: String(s.lessonUrl || '').trim(),
      }));
    saveCachedStudents(list);
  }
}

export async function syncStudentsFromGas(
  url: string,
  teacherKey: string
): Promise<{ ok: boolean; students?: StudentAccount[]; error?: string }> {
  const cleanUrl = url.trim();
  if (!cleanUrl) return { ok: false, error: '請先輸入 Google Apps Script Web App 網址' };
  try {
    const sep = cleanUrl.includes('?') ? '&' : '?';
    const res = await fetch(
      `${cleanUrl}${sep}action=students&key=${encodeURIComponent(teacherKey.trim() || '1234')}`
    );
    const j = await res.json();
    if (!j || !j.ok) return { ok: false, error: j?.error || '同步失敗' };
    if (!Array.isArray(j.students)) {
      return {
        ok: false,
        error: '偵測到 GAS 仍是舊版本（未支援 Students 分頁）。請更新 GAS 程式碼並重新部署新版本！',
      };
    }
    syncLinkedSheetFromResponse(j);
    return { ok: true, students: getCachedStudents() };
  } catch (err: any) {
    return { ok: false, error: err?.message || '無法連線至 Google Sheet' };
  }
}

export async function addStudentsToGas(
  url: string,
  teacherKey: string,
  students: StudentAccount[]
): Promise<{ ok: boolean; students?: StudentAccount[]; addedCount?: number; skippedCount?: number; error?: string }> {
  const cleanUrl = url.trim();
  if (!cleanUrl) return { ok: false, error: '尚未設定 GAS Web App 網址' };
  try {
    const res = await fetch(cleanUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'add_students',
        key: teacherKey.trim() || '1234',
        students: students.map((s) => ({
          studentName: s.studentName.trim(),
          groupNote: (s.groupNote || '').trim(),
          lessonUrl: (s.lessonUrl || '').trim(),
        })),
      }),
    });
    const j = await res.json();
    if (!j || !j.ok) return { ok: false, error: j?.error || '新增失敗' };
    if (!Array.isArray(j.students)) {
      return {
        ok: false,
        error: '偵測到 GAS 仍是舊版本（未支援 Students 分頁），已改存於本機。',
      };
    }
    syncLinkedSheetFromResponse(j);
    return {
      ok: true,
      students: getCachedStudents(),
      addedCount: j.addedCount ?? students.length,
      skippedCount: j.skippedCount ?? 0,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || '同步 Google Sheet 失敗' };
  }
}

export async function deleteStudentsFromGas(
  url: string,
  teacherKey: string,
  studentNames: string[],
  alsoDeleteRecords = false
): Promise<{ ok: boolean; students?: StudentAccount[]; deletedStudents?: number; deletedRecords?: number; error?: string }> {
  const cleanUrl = url.trim();
  if (!cleanUrl) return { ok: false, error: '尚未設定 GAS Web App 網址' };
  try {
    const res = await fetch(cleanUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'delete_students',
        key: teacherKey.trim() || '1234',
        studentNames,
        alsoDeleteRecords,
      }),
    });
    const j = await res.json();
    if (!j || !j.ok) return { ok: false, error: j?.error || '刪除失敗' };
    if (typeof j.deletedStudents !== 'number') {
      return { ok: false, error: '偵測到 GAS 版本過舊，請更新後重新部署新版本！' };
    }
    syncLinkedSheetFromResponse(j);
    return {
      ok: true,
      students: getCachedStudents(),
      deletedStudents: j.deletedStudents,
      deletedRecords: j.deletedRecords || 0,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || '刪除學生失敗' };
  }
}

// ===== Track Records =====

export function getLocalTrackRecords(): TrackRecord[] {
  try {
    const raw = JSON.parse(localStorage.getItem(TR_KEY_RECORDS) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function saveLocalTrackRecords(records: TrackRecord[]) {
  try {
    localStorage.setItem(TR_KEY_RECORDS, JSON.stringify(records.slice(0, 500)));
  } catch {
    // ignore
  }
}

export function prependLocalTrackRecord(rec: TrackRecord): TrackRecord[] {
  const arr = [rec, ...getLocalTrackRecords().filter((r) => r.sessionId !== rec.sessionId)];
  saveLocalTrackRecords(arr);
  return arr;
}

export function markLocalRecordUploaded(sessionId: string) {
  const arr = getLocalTrackRecords();
  const target = arr.find((r) => r.sessionId === sessionId);
  if (target) {
    target.uploaded = true;
    saveLocalTrackRecords(arr);
  }
}

export function updateLocalRecordStudentName(sessionId: string, name: string) {
  const arr = getLocalTrackRecords();
  const target = arr.find((r) => r.sessionId === sessionId);
  if (target) {
    target.studentName = name.trim();
    saveLocalTrackRecords(arr);
  }
}

export function getVisibleStudentTrackRecords(): TrackRecord[] {
  const all = getLocalTrackRecords();
  const cur = getStudentName();
  if (!cur) return isTeacherUnlocked() ? all : all.filter((r) => !(r.studentName || '').trim());
  return all.filter((r) => (r.studentName || '').trim() === cur);
}

export function clearLocalTrackRecordsForCurrent() {
  const cur = getStudentName();
  if (cur) {
    saveLocalTrackRecords(getLocalTrackRecords().filter((r) => (r.studentName || '').trim() !== cur));
  } else {
    saveLocalTrackRecords([]);
  }
}

export function getEffectiveTrackerUrl(lessonTrackerUrl?: string): string {
  const saved = getSavedGasUrl();
  const lessonUrl = (lessonTrackerUrl || '').trim();
  if (isTeacherUnlocked() && saved) return saved;
  return lessonUrl || saved;
}

export async function uploadSingleRecordToGas(
  rec: TrackRecord,
  explicitUrl = ''
): Promise<{ ok: boolean; reason?: string; status?: string }> {
  const url = (explicitUrl || getEffectiveTrackerUrl(rec.trackerUrl) || rec.trackerUrl || '').trim();
  if (!url) return { ok: false, reason: '尚未設定上傳網址' };
  if (!rec.studentName.trim()) return { ok: false, reason: '請先輸入學生姓名／代號' };

  const payload = {
    sessionId: rec.sessionId,
    submittedAtText: rec.submittedAtText,
    studentName: rec.studentName,
    lessonTitle: rec.lessonTitle,
    points: rec.points,
    stars: rec.stars,
    completedCount: rec.completedCount,
    totalQuestions: rec.totalQuestions,
    firstTryCount: rec.firstTryCount,
    firstTryRate: rec.firstTryRate,
    wrongClicks: rec.wrongClicks,
    cueUsedCount: 0,
    connShownCount: 0,
    followUpCompletedCount: 0,
    durationSec: rec.durationSec,
    lang: 'yue',
    missedDetails: rec.missedDetails,
  };

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    try {
      const j = JSON.parse(text);
      if (j && j.ok) {
        markLocalRecordUploaded(rec.sessionId);
        return { ok: true, status: j.status || 'saved' };
      }
      return { ok: false, reason: j?.error || '伺服器回傳錯誤' };
    } catch {
      if (res.ok && text && !text.includes('<!DOCTYPE')) {
        markLocalRecordUploaded(rec.sessionId);
        return { ok: true, status: 'saved' };
      }
      return { ok: false, reason: 'GAS 權限或網址異常（請確認部署權限為「所有人」）' };
    }
  } catch (err: any) {
    return { ok: false, reason: err?.message || '網絡未連線，已暫存本機' };
  }
}

export async function flushPendingTrackUploads(): Promise<{ total: number; okCount: number }> {
  const arr = getLocalTrackRecords();
  const pending = arr.filter(
    (r) => !r.uploaded && r.studentName.trim() && getEffectiveTrackerUrl(r.trackerUrl)
  );
  let okCount = 0;
  for (const r of pending) {
    const res = await uploadSingleRecordToGas(r);
    if (res.ok) okCount++;
  }
  return { total: pending.length, okCount };
}

export async function fetchTeacherCloudRecords(
  url: string,
  teacherKey: string
): Promise<{
  ok: boolean;
  records?: any[];
  students?: StudentAccount[];
  sheetUrl?: string;
  sheetTitle?: string;
  error?: string;
}> {
  const cleanUrl = url.trim();
  if (!cleanUrl) return { ok: false, error: '請先輸入 Google Apps Script Web App 網址' };
  try {
    const sep = cleanUrl.includes('?') ? '&' : '?';
    const res = await fetch(
      `${cleanUrl}${sep}action=list&key=${encodeURIComponent(teacherKey.trim() || '1234')}`
    );
    const json = await res.json();
    if (json && json.ok && Array.isArray(json.records)) {
      syncLinkedSheetFromResponse(json);
      return {
        ok: true,
        records: json.records,
        students: Array.isArray(json.students) ? getCachedStudents() : undefined,
        sheetUrl: json.sheetUrl,
        sheetTitle: json.sheetTitle,
      };
    }
    if (Array.isArray(json)) {
      return { ok: true, records: json };
    }
    return { ok: false, error: json?.error || '讀取失敗，請檢查密碼或部署權限' };
  } catch (err: any) {
    return { ok: false, error: err?.message || '無法連線至 Google Sheet' };
  }
}

export function exportRecordsToCsv(records: any[], filename: string) {
  const headers = [
    '時間',
    '學生代號',
    '練習名稱',
    '首答正確率(%)',
    '首答正確數',
    '總題數',
    '誤按/答錯次數',
    '用時(秒)',
    '得分',
    '星級',
    '錯題明細',
    '上傳狀態',
  ];
  const rows = records.map((r) => [
    r.submittedAtText || '',
    r.studentName || '未記名',
    r.lessonTitle || '',
    String(r.firstTryRate ?? ''),
    String(r.firstTryCount ?? ''),
    String(r.totalQuestions ?? ''),
    String(r.wrongClicks ?? 0),
    String(r.durationSec ?? 0),
    String(r.points ?? 0),
    String(r.stars ?? 0),
    r.missedDetails || '',
    r.uploaded === true ? '已上傳' : r.uploaded === false ? '待上傳' : '雲端',
  ]);
  const csv = [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  triggerDownload(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), filename);
}
