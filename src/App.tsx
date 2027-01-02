/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import { 
  Mic, 
  Volume2, 
  RotateCcw, 
  FileJson, 
  Ear, 
  MessageSquare,
  CheckCircle2,
  XCircle,
  X,
  Train,
  ChevronRight,
  Library as LibraryIcon,
  Settings,
  Type as TypeIcon,
  PlayCircle,
  Globe,
  BookOpen,
  Loader2,
  ArrowLeft,
  Sparkles,
  AlertCircle,
  ExternalLink,
  Trophy,
  Camera,
  Image as ImageIcon,
  Check,
  Play,
  Square,
  Maximize2,
  Minimize2
} from 'lucide-react';
import { cn, normalizeImportUrl, normalizeImportedExercise } from './lib/utils';
import { SpeechService } from './services/speechService';
import { Exercise, ExerciseItem, GameMode, DEFAULT_EXERCISE, AppState, TrackRecord } from './types';
import { ExerciseLibrary } from './components/ExerciseLibrary';
import { QRScanner } from './components/QRScanner';
import { TeachingGuidePreviewModal } from './components/TeachingGuideModal';
import { TrackRecordModal } from './components/TrackRecordModal';
import { PlayingCardGrid } from './components/PlayingCardGrid';
import {
  formatLocalDateTime,
  getEffectiveTrackerUrl,
  getStudentName,
  getVisibleStudentTrackRecords,
  prependLocalTrackRecord,
  setSavedGasUrl,
  setSessionForceStudentMode,
  setStudentName,
  setTeacherUnlocked,
  updateLocalRecordStudentName,
  uploadSingleRecordToGas,
} from './services/trackerService';

import { DbService } from './services/dbService';

const playClick = () => {
  try {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(400, audioContext.currentTime + 0.1);
    
    gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);

    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.1);
  } catch (e) {
    console.warn('Audio context failed', e);
  }
};

const playSuccess = () => {
  try {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(523.25, audioContext.currentTime); // C5
    oscillator.frequency.exponentialRampToValueAtTime(1046.50, audioContext.currentTime + 0.2); // C6
    
    gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);

    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.3);
  } catch (e) {
    console.warn('Audio context failed', e);
  }
};

export default function App() {
  const [appState, setAppState] = useState<AppState>('landing');
  const [exercise, setExercise] = useState<Exercise>(DEFAULT_EXERCISE);
  const [savedExercises, setSavedExercises] = useState<Exercise[]>([]);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [mode, setMode] = useState<GameMode>('receptive');
  const [currentTarget, setCurrentTarget] = useState<ExerciseItem | null>(null);
  const [options, setOptions] = useState<ExerciseItem[]>([]);
  const [status, setStatus] = useState<string>('準備好了嗎？');
  const [isListening, setIsListening] = useState(false);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [recognizedText, setRecognizedText] = useState<string>('');
  const [score, setScore] = useState(0);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [showTextHint, setShowTextHint] = useState(true);
  const [optionsCount, setOptionsCount] = useState(3);
  const [isReviewMode, setIsReviewMode] = useState(false);
  const [isRandom, setIsRandom] = useState(true);
  const [targetRounds, setTargetRounds] = useState(5);
  const [currentRound, setCurrentRound] = useState(0);
  const [usedItemIds, setUsedItemIds] = useState<string[]>([]);
  const [sessionCorrect, setSessionCorrect] = useState<ExerciseItem[]>([]);
  const [sessionWrong, setSessionWrong] = useState<ExerciseItem[]>([]);
  const [hasErroredInRound, setHasErroredInRound] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<{
    grade: 'A' | 'B' | 'C' | 'D';
    matchRate: number;
    score: number;
    feedback: string;
    confusedWith?: string;
    manual?: boolean;
  } | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [importUrl, setImportUrl] = useState('');
  const [isDownloading, setIsDownloading] = useState(false);
  const [isMicReady, setIsMicReady] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [micErrorType, setMicErrorType] = useState<'denied' | 'blocked-by-policy' | 'unknown' | null>(null);
  const [reviewItem, setReviewItem] = useState<ExerciseItem | null>(null);
  const [qrInitialMode, setQrInitialMode] = useState<'camera' | 'file'>('camera');

  const [isMicChecking, setIsMicChecking] = useState(false);
  const [showGuidePreview, setShowGuidePreview] = useState(false);
  const shownGuideIdsRef = useRef<Set<string>>(new Set());
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [isVoiceRecording, setIsVoiceRecording] = useState(false);
  const [showManualScoreCard, setShowManualScoreCard] = useState(false);
  const [listenSeconds, setListenSeconds] = useState(0);
  const recordedAudioRef = useRef<HTMLAudioElement | null>(null);
  const isIOSRef = useRef<boolean>(SpeechService.isIOSLike());
  const transcriptBufferRef = useRef<string>('');
  const alternativesBufferRef = useRef<string[]>([]);
  const roundScoredOutcomeRef = useRef<'correct' | 'wrong' | null>(null);
  const hasFinalizedAttemptRef = useRef<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenSupported, setFullscreenSupported] = useState(false);
  const [showFsTip, setShowFsTip] = useState(false);

  // Fullscreen API support & sync (desktop, Android, iPad)
  useEffect(() => {
    const doc = document as any;
    const el = document.documentElement as any;
    setFullscreenSupported(!!(el.requestFullscreen || el.webkitRequestFullscreen));
    const onFsChange = () => {
      setIsFullscreen(!!(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const doc = document as any;
    const el = document.documentElement as any;
    if (!fullscreenSupported) {
      setShowFsTip(true);
      window.setTimeout(() => setShowFsTip(false), 6000);
      return;
    }
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
      } else {
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      }
    } catch (err) {
      console.warn('Fullscreen toggle failed:', err);
      setShowFsTip(true);
      window.setTimeout(() => setShowFsTip(false), 6000);
    }
  }, [fullscreenSupported]);

  // Automatically release microphone & audio resources when leaving app, hiding tab, or exiting playing screen
  useEffect(() => {
    const handleExit = () => {
      isRecordingRef.current = false;
      setIsListening(false);
      setIsVoiceRecording(false);
      SpeechService.releaseAllMedia();
    };
    const handleVisibility = () => {
      if (document.hidden) handleExit();
    };
    window.addEventListener('pagehide', handleExit);
    window.addEventListener('beforeunload', handleExit);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', handleExit);
      window.removeEventListener('beforeunload', handleExit);
      document.removeEventListener('visibilitychange', handleVisibility);
      SpeechService.releaseAllMedia();
    };
  }, []);

  useEffect(() => {
    if (appState !== 'playing') {
      isRecordingRef.current = false;
      setIsListening(false);
      setIsVoiceRecording(false);
      setShowManualScoreCard(false);
      SpeechService.releaseAllMedia();
    }
  }, [appState]);

  // Student progress tracking state
  const [isTrackModalOpen, setIsTrackModalOpen] = useState(false);
  const [trackSummaryBadge, setTrackSummaryBadge] = useState<string>('紀錄');
  const [lastRecord, setLastRecord] = useState<TrackRecord | null>(null);
  const [summaryStudentName, setSummaryStudentName] = useState<string>(() => getStudentName());
  const [uploadStatusMsg, setUploadStatusMsg] = useState<string | null>(null);
  const [isUploadingRecord, setIsUploadingRecord] = useState(false);
  const sessionStartRef = useRef<number>(Date.now());
  const wrongClicksRef = useRef<number>(0);
  const wrongItemsLogRef = useRef<string[]>([]);
  const sessionRecordedRef = useRef<boolean>(false);

  const refreshTrackBadge = useCallback(() => {
    const name = getStudentName();
    const pts = getVisibleStudentTrackRecords().reduce((sum, r) => sum + (Number(r.points) || 0), 0);
    if (name && pts > 0) setTrackSummaryBadge(`${name} · ${pts}分`);
    else if (name) setTrackSummaryBadge(name);
    else if (pts > 0) setTrackSummaryBadge(`${pts}分`);
    else setTrackSummaryBadge('紀錄');
  }, []);

  useEffect(() => {
    refreshTrackBadge();
  }, [refreshTrackBadge]);

  // Global error handler for debugging
  useEffect(() => {
    const handleError = (event: ErrorEvent) => {
      console.error('Global error caught:', event.error);
    };
    window.addEventListener('error', handleError);
    return () => window.removeEventListener('error', handleError);
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const urlBootstrappedRef = useRef(false);

  // Auto-configure student identity, tracker URL, and optional lesson when opened via student QR code
  useEffect(() => {
    if (urlBootstrappedRef.current) return;
    urlBootstrappedRef.current = true;
    try {
      const params = new URLSearchParams(window.location.search);
      const pStu = (params.get('student') || '').trim();
      const pTrk = (params.get('tracker') || '').trim();
      const pLes = (params.get('lesson') || '').trim();
      const pTeacher = (params.get('teacher') || params.get('admin') || '').trim();

      if (pStu) {
        setStudentName(pStu);
        setSummaryStudentName(pStu);
        setSessionForceStudentMode(true);
        refreshTrackBadge();
        setStatus(`歡迎，${pStu}！準備好就可以開始練習`);
      } else if (pTeacher === '1' || pTeacher === 'true') {
        setSessionForceStudentMode(false);
        setTeacherUnlocked(true);
      }

      if (pTrk) {
        setSavedGasUrl(pTrk);
      }

      if (pLes) {
        const directUrl = normalizeImportUrl(pLes);
        setIsDownloading(true);
        fetch(directUrl)
          .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
          })
          .then((json) => {
            const newEx = normalizeImportedExercise(json, 'url');
            setSavedExercises((prev) =>
              prev.some((e) => e.id === newEx.id) ? prev : [newEx, ...prev]
            );
            setExercise(newEx);
            if (typeof newEx.allowTextHint === 'boolean') {
              setShowTextHint(newEx.allowTextHint);
            }
            if (newEx.questionOrder) {
              setIsRandom(newEx.questionOrder === 'random');
            }
            setScore(0);
            setTotalAttempts(0);
            setCurrentRound(0);
            setAppState('mode-selection');
            setStatus(`已自動載入練習「${newEx.exerciseName}」`);
          })
          .catch((err) => {
            console.warn('Auto lesson load failed:', err);
            setStatus('未能自動載入指定教材，請檢查教材網址或 CORS 設定');
          })
          .finally(() => {
            setIsDownloading(false);
          });
      }
    } catch (e) {
      console.warn('URL parameter parse failed:', e);
    }
  }, [refreshTrackBadge]);

  // Load saved exercises from IndexedDB on mount
  useEffect(() => {
    const initStorage = async () => {
      try {
        // Try to migrate from localStorage first
        const legacySaved = localStorage.getItem('speechtrain_library');
        if (legacySaved) {
          const parsed = JSON.parse(legacySaved);
          await DbService.set('speechtrain_library', parsed);
          setSavedExercises(parsed);
          localStorage.removeItem('speechtrain_library'); // Clean up
          console.log('Migrated data to IndexedDB');
          return;
        }

        // Otherwise load from IDB
        const saved = await DbService.get('speechtrain_library');
        if (saved) {
          setSavedExercises(saved);
        }
      } catch (e) {
        console.error('Failed to load storage', e);
      }
    };
    initStorage();
  }, []);

  // Save to IndexedDB whenever savedExercises changes
  useEffect(() => {
    const saveStorage = async () => {
      if (savedExercises.length === 0) return;
      try {
        await DbService.set('speechtrain_library', savedExercises);
      } catch (e) {
        console.error('Failed to save to IndexedDB', e);
        setStatus('儲存失敗：資料庫寫入錯誤');
      }
    };
    saveStorage();
  }, [savedExercises]);

  // Initialize a new round
  const nextRound = useCallback(() => {
    if (appState !== 'playing') return;
    
    setFeedback(null);
    setAiFeedback(null);
    setIsAnalyzing(false);
    setRecognizedText('');
    setHasErroredInRound(false);
    setShowManualScoreCard(false);
    setListenSeconds(0);
    roundScoredOutcomeRef.current = null;
    transcriptBufferRef.current = '';
    alternativesBufferRef.current = [];
    setRecordedAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    const rawItems = exercise.items || [];
    const items = isReviewMode
      ? rawItems.filter((i) => !i.hidden && i.includeInVocab !== false)
      : rawItems.filter((i) => !i.hidden);
    const pool = items.length > 0 ? items : rawItems;
    if (pool.length === 0) {
      setAppState('landing');
      return;
    }
    
    let target: ExerciseItem;
    if (isRandom) {
      let availableItems = pool.filter(item => !usedItemIds.includes(item.id));
      if (availableItems.length === 0) {
        target = pool[Math.floor(Math.random() * pool.length)];
        setUsedItemIds([target.id]);
      } else {
        target = availableItems[Math.floor(Math.random() * availableItems.length)];
        setUsedItemIds(prev => [...prev, target.id]);
      }
    } else {
      const currentIndex = currentTarget ? pool.findIndex(i => i.id === currentTarget.id) : -1;
      const nextIndex = (currentIndex + 1) % pool.length;
      target = pool[nextIndex];
    }
    setCurrentTarget(target);

    if (mode === 'receptive') {
      let opts = [target];
      while (opts.length < optionsCount && opts.length < pool.length) {
        const randomItem = pool[Math.floor(Math.random() * pool.length)];
        if (!opts.find(i => i.word === randomItem.word)) {
          opts.push(randomItem);
        }
      }
      setOptions(opts.sort(() => Math.random() - 0.5));
    } else {
      setOptions([target]);
      setStatus('請說出圖片');
    }
    
    if (isReviewMode) {
      setCurrentRound(prev => {
        const next = prev + 1;
        if (next > targetRounds) {
          setAppState('summary');
          return prev;
        }
        return next;
      });
    } else {
      setCurrentRound(prev => {
        const next = prev + 1;
        if (next > targetRounds) {
          setAppState('summary');
          return prev;
        }
        return next;
      });
    }
  }, [exercise, mode, appState, isReviewMode, targetRounds, isRandom, currentTarget, optionsCount, usedItemIds]);

  // Immediate speech playback when target changes
  useEffect(() => {
    if (appState === 'playing' && currentTarget) {
      // Delay speech for 1000ms to allow SEN students to focus on the image first
      const timer = setTimeout(() => {
        if (isReviewMode) {
          SpeechService.speak(currentTarget.word);
        } else if (mode === 'receptive' && !feedback) {
          if (currentTarget.question) {
            SpeechService.speak(currentTarget.question);
          } else if (currentRound <= 1) {
            SpeechService.speak(`邊個係${currentTarget.word}呀？`);
          } else {
            SpeechService.speak(currentTarget.word);
          }
        }
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [currentTarget, isReviewMode, mode, appState, feedback, currentRound]);

  useEffect(() => {
    if (appState === 'playing' && currentRound === 0) {
      sessionStartRef.current = Date.now();
      wrongClicksRef.current = 0;
      wrongItemsLogRef.current = [];
      sessionRecordedRef.current = false;
      setLastRecord(null);
      setUploadStatusMsg(null);
      nextRound();
    }
  }, [appState]);

  // Auto-save student performance record when challenge finishes
  useEffect(() => {
    if (appState !== 'summary' || isReviewMode || sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;

    const totalQ = Math.max(1, targetRounds);
    const firstTryCount = sessionCorrect.length;
    const firstTryRate = Math.min(100, Math.round((firstTryCount / totalQ) * 100));
    const bonusPts = firstTryRate >= 90 && firstTryCount >= totalQ ? 20 : 0;
    const points = firstTryCount * 10 + bonusPts;
    const stars = firstTryRate >= 90 ? 3 : firstTryRate >= 70 ? 2 : 1;
    const durationSec = Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000));
    const studentName = getStudentName();
    const effectiveUrl = getEffectiveTrackerUrl(exercise.trackerUrl);
    const missedDetails =
      wrongItemsLogRef.current.length > 0
        ? Array.from(new Set(wrongItemsLogRef.current)).slice(0, 8).join('、')
        : '全對無錯題';

    const rec: TrackRecord = {
      sessionId: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      submittedAt: Date.now(),
      submittedAtText: formatLocalDateTime(),
      studentName,
      lessonId: exercise.id,
      lessonTitle: exercise.exerciseName,
      mode,
      trackerUrl: effectiveUrl || undefined,
      points,
      stars,
      completedCount: totalQ,
      totalQuestions: totalQ,
      firstTryCount,
      firstTryRate,
      wrongClicks: wrongClicksRef.current,
      durationSec,
      missedDetails,
      uploaded: false,
    };

    prependLocalTrackRecord(rec);
    setLastRecord(rec);
    setSummaryStudentName(studentName);
    refreshTrackBadge();

    if (studentName && effectiveUrl) {
      setIsUploadingRecord(true);
      uploadSingleRecordToGas(rec, effectiveUrl).then((res) => {
        setIsUploadingRecord(false);
        if (res.ok) {
          setLastRecord((prev) => (prev ? { ...prev, uploaded: true } : prev));
          setUploadStatusMsg(`☁️ 已自動上傳成績給老師！（學生：${studentName}）`);
        } else {
          setUploadStatusMsg(`📶 已暫存本機，待上傳（${res.reason || '網絡未連線'}）`);
        }
        refreshTrackBadge();
      });
    }
  }, [appState, isReviewMode, targetRounds, sessionCorrect.length, exercise, mode, refreshTrackBadge]);

  const handleCorrect = (customFeedback?: string) => {
    playSuccess();
    setFeedback('correct');
    setScore(s => s + 1);
    setTotalAttempts(t => t + 1);
    
    if (currentTarget) {
      if (hasErroredInRound) {
        if (!sessionWrong.find(i => i.id === currentTarget.id)) {
          setSessionWrong(prev => [...prev, currentTarget]);
        }
      } else {
        if (!sessionCorrect.find(i => i.id === currentTarget.id)) {
          setSessionCorrect(prev => [...prev, currentTarget]);
        }
      }
    }

    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#FF6B6B', '#4ECDC4', '#FFE66D']
    });

    if (customFeedback) {
      SpeechService.speak(customFeedback);
    } else if (currentTarget?.feedback) {
      SpeechService.speak(currentTarget.feedback);
    } else {
      SpeechService.speak("答啱啦！");
    }
  };

  const handleWrong = (customFeedback?: string) => {
    setFeedback('wrong');
    setTotalAttempts(t => t + 1);
    setHasErroredInRound(true);
    wrongClicksRef.current += 1;
    if (currentTarget?.word) {
      wrongItemsLogRef.current.push(currentTarget.word);
    }
    SpeechService.speak(customFeedback || currentTarget?.wrongFeedback || "唔係呢個喎，再試下？");
    setTimeout(() => setFeedback(null), 1500);
  };

  const saveToLibrary = (name: string) => {
    const newEx: Exercise = {
      ...exercise,
      id: `saved-${Date.now()}`,
      exerciseName: name,
      createdAt: Date.now()
    };
    setSavedExercises(prev => [newEx, ...prev]);
    setStatus(`已將「${name}」儲存至管理庫`);
  };

  const saveNewExercise = (newEx: Exercise) => {
    setSavedExercises(prev => {
      const exists = prev.find(ex => ex.id === newEx.id);
      if (exists) {
        setStatus(`已更新練習「${newEx.exerciseName}」`);
        return prev.map(ex => ex.id === newEx.id ? newEx : ex);
      } else {
        setStatus(`已建立新練習「${newEx.exerciseName}」`);
        return [newEx, ...prev];
      }
    });
  };

  const deleteFromLibrary = (id: string) => {
    setSavedExercises(prev => {
      const next = prev.filter(ex => ex.id !== id);
      if (next.length === 0) {
        DbService.set('speechtrain_library', []).catch(() => {});
      }
      return next;
    });
  };

  const batchDeleteFromLibrary = (ids: string[]) => {
    const idSet = new Set(ids);
    setSavedExercises(prev => {
      const next = prev.filter(ex => !idSet.has(ex.id));
      if (next.length === 0) {
        DbService.set('speechtrain_library', []).catch(() => {});
      }
      return next;
    });
  };

  const checkAnswer = (selected: ExerciseItem) => {
    if (feedback) return; // Prevent multiple clicks during feedback
    playClick();
    if (selected.word === currentTarget?.word) {
      handleCorrect();
    } else {
      handleWrong();
    }
  };

  const [volume, setVolume] = useState(0);
  const isRecordingRef = useRef(false);

  const openExercise = (ex: Exercise) => {
    setExercise(ex);
    if (typeof ex.allowTextHint === 'boolean') {
      setShowTextHint(ex.allowTextHint);
    }
    if (ex.questionOrder) {
      setIsRandom(ex.questionOrder === 'random');
    }
    setScore(0);
    setTotalAttempts(0);
    setCurrentRound(0);
    setAppState('mode-selection');
    if (ex.teachingGuide?.enabledOnOpen && !shownGuideIdsRef.current.has(ex.id)) {
      shownGuideIdsRef.current.add(ex.id);
      setShowGuidePreview(true);
    }
  };

  const updateRecordedUrl = useCallback((url: string | null) => {
    setRecordedAudioUrl((prev) => {
      if (prev && prev !== url) URL.revokeObjectURL(prev);
      return url;
    });
  }, []);

  const playRecordedAudio = useCallback(() => {
    if (!recordedAudioUrl) return;
    try {
      if (recordedAudioRef.current) {
        recordedAudioRef.current.pause();
        recordedAudioRef.current.currentTime = 0;
      }
      const audio = new Audio(recordedAudioUrl);
      recordedAudioRef.current = audio;
      audio.play().catch((err) => console.warn('Playback failed:', err));
    } catch (err) {
      console.warn('Playback error:', err);
    }
  }, [recordedAudioUrl]);

  // Live recording / listening elapsed timer
  useEffect(() => {
    if (!isListening && !isVoiceRecording) {
      return;
    }
    setListenSeconds(0);
    const id = window.setInterval(() => {
      setListenSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isListening, isVoiceRecording]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const finalizeSpeechAttempt = useCallback(async () => {
    if (hasFinalizedAttemptRef.current) return;
    hasFinalizedAttemptRef.current = true;

    isRecordingRef.current = false;
    setIsListening(false);
    SpeechService.stopVolumeMonitoring();
    setVolume(0);

    if (!isIOSRef.current) {
      const url = await SpeechService.stopAudioRecording();
      if (url) updateRecordedUrl(url);
    }

    const fullText = transcriptBufferRef.current.trim();
    const candidates =
      alternativesBufferRef.current.length > 0
        ? alternativesBufferRef.current
        : fullText
        ? [fullText]
        : [];

    if (!currentTarget) return;

    if (!fullText && candidates.length === 0) {
      setShowManualScoreCard(true);
      setStatus('未偵測到文字，可重聽錄音或手動評分');
      return;
    }

    setIsAnalyzing(true);
    setStatus('正在配對圖卡並分析...');

    try {
      const otherWords = (exercise.items || [])
        .filter((it) => it.id !== currentTarget.id && !it.hidden)
        .map((it) => it.word);
      const analysis = SpeechService.compareArticulationAlternatives(
        candidates,
        currentTarget.word,
        otherWords
      );
      const shownText = analysis.matchedText || fullText;
      setRecognizedText(shownText);
      setAiFeedback({
        grade: analysis.grade,
        matchRate: analysis.matchRate,
        score: analysis.score,
        feedback: analysis.feedback,
        confusedWith: analysis.confusedWith,
      });
      setShowManualScoreCard(true);

      if (analysis.isMatch) {
        roundScoredOutcomeRef.current = 'correct';
        handleCorrect(analysis.feedback);
      } else {
        roundScoredOutcomeRef.current = 'wrong';
        handleWrong(analysis.feedback);
        setStatus(`辨識結果：${shownText}（${analysis.grade} 級 · ${analysis.matchRate}%）`);
      }
    } finally {
      setIsAnalyzing(false);
    }
  }, [currentTarget, exercise.items, updateRecordedUrl, handleCorrect, handleWrong]);

  const startListening = async () => {
    if (!currentTarget || isRecordingRef.current || isVoiceRecording) return;

    playClick();
    SpeechService.unlockSpeech();
    hasFinalizedAttemptRef.current = false;
    roundScoredOutcomeRef.current = null;
    transcriptBufferRef.current = '';
    alternativesBufferRef.current = [];
    setRecognizedText('');
    setAiFeedback(null);
    setFeedback(null);
    setShowManualScoreCard(false);
    updateRecordedUrl(null);

    // Fallback: if Web Speech API is unavailable, use the single button as pure voice recorder
    if (!SpeechService.isRecognitionSupported()) {
      if (!SpeechService.isRecordingSupported()) {
        setShowManualScoreCard(true);
        setStatus('此瀏覽器不支援語音辨識，請使用手動評分');
        return;
      }
      const ok = await SpeechService.startAudioRecording();
      if (ok) {
        setIsVoiceRecording(true);
        setStatus('正在錄音... 講完再按一次完成');
      } else {
        setShowManualScoreCard(true);
        setStatus('未能使用麥克風，請使用手動評分');
      }
      return;
    }

    isRecordingRef.current = true;
    setIsListening(true);
    setStatus('正在聆聽... 講完再按一次完成');

    // Desktop / Android: run continuous STT + MediaRecorder + volume bar together
    // iOS / iPadOS Safari: run continuous STT alone to avoid mic contention silencing recognition
    if (!isIOSRef.current) {
      SpeechService.startVolumeMonitoring((v) => setVolume(v));
      SpeechService.startAudioRecording().catch(() => {});
    }

    SpeechService.startRecognition(
      (fullText, isFinal, alternatives) => {
        transcriptBufferRef.current = fullText;
        if (isFinal && alternatives && alternatives.length > 0) {
          const merged = Array.from(
            new Set([fullText, ...alternatives, ...alternativesBufferRef.current].filter(Boolean))
          );
          alternativesBufferRef.current = merged.slice(0, 10);
        }
        setRecognizedText(fullText);
      },
      () => {
        // Browser auto-ended recognition (e.g., silence timeout or after stop())
        if (!hasFinalizedAttemptRef.current) {
          finalizeSpeechAttempt();
        }
      },
      (error) => {
        const errorMsg = typeof error === 'string' ? error : (error as any)?.message || 'unknown';
        if (errorMsg === 'aborted') {
          if (!hasFinalizedAttemptRef.current) {
            finalizeSpeechAttempt();
          }
          return;
        }
        if (errorMsg === 'no-speech') {
          // Keep waiting gently unless user tapped finish
          if (!hasFinalizedAttemptRef.current && isRecordingRef.current) {
            finalizeSpeechAttempt();
          }
          return;
        }
        hasFinalizedAttemptRef.current = true;
        isRecordingRef.current = false;
        setIsListening(false);
        SpeechService.stopVolumeMonitoring();
        setVolume(0);
        if (!isIOSRef.current) {
          SpeechService.stopAudioRecording().then((url) => {
            if (url) updateRecordedUrl(url);
          });
        }
        setShowManualScoreCard(true);
        if (errorMsg === 'not-allowed' || errorMsg.includes('permission')) {
          setStatus('未能使用麥克風，請用下方手動評分');
        } else if (errorMsg === 'not-supported') {
          setStatus('此瀏覽器不支援即時語音辨識，請用下方手動評分');
        } else {
          setStatus('語音識別中斷，可再試或手動評分');
        }
      },
      { continuous: true }
    );
  };

  const stopAndScore = async () => {
    if (isVoiceRecording) {
      playClick();
      setIsVoiceRecording(false);
      const url = await SpeechService.stopAudioRecording();
      if (url) {
        updateRecordedUrl(url);
      }
      setShowManualScoreCard(true);
      setStatus('錄音完成，可重聽或選擇 A/B/C/D 評級');
      return;
    }

    if (!isRecordingRef.current && !isListening) return;
    playClick();
    SpeechService.unlockSpeech();
    // Stop recognition first; let final chunk flush briefly before scoring
    isRecordingRef.current = false;
    setIsListening(false);
    SpeechService.stopVolumeMonitoring();
    setVolume(0);
    SpeechService.stopRecognition();
    const waitMs = isIOSRef.current && transcriptBufferRef.current.trim() ? 120 : 350;
    window.setTimeout(() => {
      if (!hasFinalizedAttemptRef.current) {
        finalizeSpeechAttempt();
      }
    }, waitMs);
  };

  const toggleListening = () => {
    if (isListening || isVoiceRecording) {
      stopAndScore();
    } else {
      startListening();
    }
  };

  const applyManualScore = (
    grade: 'A' | 'B' | 'C' | 'D',
    scoreVal: number,
    fb: string,
    isCorrect: boolean
  ) => {
    playClick();
    const prevOutcome = roundScoredOutcomeRef.current;
    const matchRate = grade === 'A' ? 100 : grade === 'B' ? 90 : grade === 'C' ? 60 : 30;
    setAiFeedback({
      grade,
      matchRate,
      score: scoreVal,
      feedback: fb,
      manual: true,
    });
    setShowManualScoreCard(true);

    // Avoid double-counting if teacher overrides an already auto-scored attempt
    if (prevOutcome === 'correct' && !isCorrect) {
      setScore((s) => Math.max(0, s - 1));
      setHasErroredInRound(true);
      wrongClicksRef.current += 1;
      if (currentTarget) {
        setSessionCorrect((prev) => prev.filter((i) => i.id !== currentTarget.id));
        setSessionWrong((prev) =>
          prev.some((i) => i.id === currentTarget.id) ? prev : [...prev, currentTarget]
        );
      }
      setFeedback('wrong');
      SpeechService.speak(fb);
      setStatus(`${fb}（已手動改為 ${grade} 級）`);
      roundScoredOutcomeRef.current = 'wrong';
      return;
    }

    if (prevOutcome === 'wrong' && isCorrect) {
      setScore((s) => s + 1);
      if (currentTarget) {
        setSessionWrong((prev) => prev.filter((i) => i.id !== currentTarget.id));
        setSessionCorrect((prev) =>
          prev.some((i) => i.id === currentTarget.id) ? prev : [...prev, currentTarget]
        );
      }
      setFeedback('correct');
      confetti({
        particleCount: 80,
        spread: 65,
        origin: { y: 0.6 },
        colors: ['#FF6B6B', '#4ECDC4', '#FFE66D'],
      });
      SpeechService.speak(fb);
      setStatus(`${fb}（已手動改為 ${grade} 級）`);
      roundScoredOutcomeRef.current = 'correct';
      return;
    }

    if (prevOutcome === (isCorrect ? 'correct' : 'wrong')) {
      setStatus(`${fb}（已調整為 ${grade} 級）`);
      SpeechService.speak(fb);
      return;
    }

    // First score for this attempt
    roundScoredOutcomeRef.current = isCorrect ? 'correct' : 'wrong';
    if (isCorrect) {
      handleCorrect(fb);
    } else {
      handleWrong(fb);
      setStatus(`${fb}（${grade} 級）`);
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const json = JSON.parse(e.target?.result as string);
        const newExercise = normalizeImportedExercise(json, 'imported');
        saveNewExercise(newExercise);
        openExercise(newExercise);
        setStatus(`練習「${newExercise.exerciseName}」匯入成功！`);
      } catch (err) {
        console.error('JSON parse error', err);
        setStatus('JSON 格式錯誤');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const handleUrlImport = async () => {
    if (!importUrl) return;
    setIsDownloading(true);
    try {
      const directUrl = normalizeImportUrl(importUrl);
      const response = await fetch(directUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const json = await response.json();
      const newExercise = normalizeImportedExercise(json, 'url');
      saveNewExercise(newExercise);
      openExercise(newExercise);
      setStatus(`練習「${newExercise.exerciseName}」匯入成功！`);
      setImportUrl('');
    } catch (err) {
      console.error('URL import error', err);
      setStatus('無法直接讀取網址（可能受 CORS 限制），請改用 GitHub Raw 連結或本機 JSON');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="relative h-[100dvh] w-full max-w-[100vw] mx-auto bg-bg overflow-hidden text-slate-900 font-sans">
      {/* Teaching Guide Pre-lesson Modal */}
      <TeachingGuidePreviewModal
        isOpen={showGuidePreview}
        exercise={exercise}
        onClose={() => setShowGuidePreview(false)}
      />

      {/* Student Progress Tracking Modal */}
      <TrackRecordModal
        isOpen={isTrackModalOpen}
        onClose={() => setIsTrackModalOpen(false)}
        onRecordsChanged={refreshTrackBadge}
      />

      {/* Exercise Library Modal */}
      <ExerciseLibrary
        isOpen={isLibraryOpen}
        onClose={() => setIsLibraryOpen(false)}
        savedExercises={savedExercises}
        onLoad={(ex) => openExercise(ex)}
        onDelete={deleteFromLibrary}
        onBatchDelete={batchDeleteFromLibrary}
        onSaveCurrent={saveToLibrary}
        onSaveNew={saveNewExercise}
        onOpenQr={(m) => {
          setQrInitialMode(m);
          setAppState('qr-scanner');
        }}
        currentExercise={exercise}
      />

      {/* Header - Fixed at top with transparency */}
      <header className="fixed top-0 left-0 right-0 z-50 w-full bg-white/70 backdrop-blur-md shadow-sm p-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button onClick={() => setAppState('landing')} className="bg-primary p-2 rounded-xl text-white shadow-lg shadow-primary/20 hover:scale-105 transition-transform">
            <Train size={24} />
          </button>
          <div className="hidden sm:block">
            <h1 className="text-lg font-display font-bold text-slate-800 leading-tight">語言小火車</h1>
            {appState !== 'landing' && <p className="text-xs text-slate-500 font-medium">{exercise.exerciseName}</p>}
          </div>
        </div>

        {/* Middle: Status & Progress - Only when playing */}
        {appState === 'playing' ? (
          <div className="flex-grow flex items-center justify-center text-center gap-2">
            <motion.p 
              key={status}
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-sm sm:text-base font-bold text-slate-700 font-sans"
            >
              {status}
            </motion.p>
            {!isReviewMode && (
              <span className="text-xs font-bold text-slate-400 whitespace-nowrap bg-slate-100/50 px-2 py-0.5 rounded-full">
                {currentRound} / {targetRounds}
              </span>
            )}
          </div>
        ) : (
          <div className="flex-grow flex items-center justify-center">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider">
              {appState === 'landing' ? '言語治療練習室' : 
               appState === 'mode-selection' ? '選擇模式' :
               appState === 'round-selection' ? '挑戰設定' : '練習總結'}
            </h2>
          </div>
        )}

        <div className="flex items-center gap-4">
          {/* Stats - Only when playing */}
          {appState === 'playing' && (
            <div className="hidden md:flex items-center gap-3 text-xs font-bold">
              <span className="flex items-center gap-1 text-green-500 bg-green-50/50 px-2 py-1 rounded-lg">
                <CheckCircle2 size={14} /> {score}
              </span>
              <span className="flex items-center gap-1 text-blue-500 bg-blue-50/50 px-2 py-1 rounded-lg">
                <RotateCcw size={14} /> {totalAttempts}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2">
            {appState === 'playing' && (
              <button 
                onClick={() => setShowTextHint(!showTextHint)}
                className={cn(
                  "p-2 rounded-full transition-all",
                  showTextHint ? "bg-accent/80 text-slate-800" : "bg-slate-200/50 text-slate-500"
                )}
              >
                <TypeIcon size={18} />
              </button>
            )}
            <button
              onClick={() => setIsTrackModalOpen(true)}
              className="px-2.5 py-1.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-full hover:bg-amber-100 transition-all text-xs font-bold flex items-center gap-1 whitespace-nowrap"
              title="查看積分與練習紀錄"
            >
              <Trophy size={14} className="text-amber-500" />
              <span className="max-w-[96px] truncate">{trackSummaryBadge}</span>
            </button>
            <button
              onClick={toggleFullscreen}
              className="p-2 bg-slate-200/50 text-slate-600 rounded-full hover:bg-slate-200 transition-all"
              title={isFullscreen ? '離開全螢幕' : '全螢幕'}
              aria-label={isFullscreen ? '離開全螢幕' : '全螢幕'}
            >
              {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
            <button 
              onClick={() => setIsLibraryOpen(true)}
              className="p-2 bg-slate-200/50 text-slate-600 rounded-full hover:bg-slate-200 transition-all"
            >
              <LibraryIcon size={18} />
            </button>
          </div>
        </div>
      </header>

      {/* Friendly Fullscreen Tip for iPhone Safari */}
      <AnimatePresence>
        {showFsTip && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="fixed top-[78px] left-1/2 -translate-x-1/2 z-[120] w-[92vw] max-w-md bg-slate-900/90 text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-xl flex items-center justify-between gap-2"
          >
            <span>iPhone Safari 不支援網頁全螢幕：請按下方「分享」→「加入主畫面」，再打開即可全螢幕使用。</span>
            <button
              type="button"
              onClick={() => setShowFsTip(false)}
              className="p-1 text-slate-300 hover:text-white shrink-0"
              aria-label="關閉提示"
            >
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Game Area - Full-height no-scroll in playing mode; scrollable elsewhere */}
      <main
        className={cn(
          'h-full w-full flex flex-col items-center',
          appState === 'playing'
            ? 'overflow-hidden pt-[80px] pb-[78px] px-3 sm:px-5'
            : 'overflow-y-auto gap-4 pt-24 pb-[100px] px-4 md:px-6 overscroll-contain'
        )}
      >
        {appState === 'qr-scanner' && (
          <QRScanner 
            initialMode={qrInitialMode}
            onScan={(ex) => {
              saveNewExercise(ex);
              openExercise(ex);
              setStatus(`練習「${ex.exerciseName}」匯入成功！`);
            }}
            onClose={() => setAppState('landing')}
          />
        )}

        {appState === 'landing' && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-md w-full bg-white rounded-3xl shadow-xl p-8 text-center"
          >
            <div className="bg-primary w-20 h-20 rounded-2xl flex items-center justify-center text-white mx-auto mb-6 shadow-lg shadow-primary/20">
              <Train size={48} />
            </div>
            <h1 className="text-3xl font-display font-bold text-slate-800 mb-2">語言小火車</h1>
            <p className="text-slate-500 mb-8">歡迎來到言語治療練習室</p>
            
            <div className="space-y-4">
              {!hasStarted ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <button 
                      onClick={() => {
                        playClick();
                        fileInputRef.current?.click();
                      }}
                      className="py-4 bg-[#b4f3e5] border-2 border-slate-100 text-slate-800 rounded-2xl font-bold text-sm shadow-sm hover:brightness-95 transition-all flex flex-col items-center gap-2"
                    >
                      <FileJson size={24} />
                      匯入 JSON
                    </button>
                    <button 
                      onClick={() => {
                        playClick();
                        setQrInitialMode('camera');
                        setAppState('qr-scanner');
                      }}
                      className="py-4 bg-[#afe5fd] border-2 border-slate-100 text-slate-800 rounded-2xl font-bold text-sm shadow-sm hover:brightness-95 transition-all flex flex-col items-center gap-2"
                    >
                      <Camera size={24} />
                      掃描 QR
                    </button>
                    <button 
                      onClick={() => {
                        playClick();
                        setQrInitialMode('file');
                        setAppState('qr-scanner');
                      }}
                      className="py-4 bg-[#fffcb4] border-2 border-slate-100 text-slate-800 rounded-2xl font-bold text-sm shadow-sm hover:brightness-95 transition-all flex flex-col items-center gap-2 col-span-2"
                    >
                      <ImageIcon size={24} />
                      匯入 QR Code 圖片
                    </button>
                  </div>

                  <div className="flex gap-2 p-1 bg-slate-50 rounded-2xl border border-slate-100">
                    <input
                      type="url"
                      placeholder="貼上 JSON 網址..."
                      value={importUrl}
                      onChange={(e) => setImportUrl(e.target.value)}
                      className="flex-grow px-4 py-2 bg-transparent text-sm focus:outline-none"
                    />
                    <button 
                      onClick={handleUrlImport}
                      disabled={!importUrl || isDownloading}
                      className="bg-secondary text-white p-2 rounded-xl disabled:opacity-50 hover:bg-secondary/90 transition-all flex items-center justify-center min-w-[44px]"
                    >
                      {isDownloading ? <Loader2 size={18} className="animate-spin" /> : <Globe size={18} />}
                    </button>
                  </div>

                  <button 
                    onClick={() => {
                      playClick();
                      setHasStarted(true);
                      setAppState('mode-selection');
                    }}
                    className="w-full py-6 bg-[#f17575] text-white rounded-2xl font-bold text-2xl shadow-xl shadow-red-200 hover:brightness-95 transition-all flex items-center justify-center gap-3 active:scale-95"
                  >
                    <PlayCircle size={32} />
                    開始練習
                  </button>
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleFileUpload} 
                    accept=".json" 
                    className="hidden" 
                  />
                </div>
              ) : isMicChecking ? (
                <div className="bg-white p-8 rounded-3xl shadow-xl text-center space-y-6">
                  <div className="relative">
                    <div className="absolute inset-0 bg-primary/20 rounded-full animate-ping" />
                    <div className="relative bg-primary w-16 h-16 rounded-full flex items-center justify-center text-white mx-auto shadow-lg">
                      <Mic size={32} />
                    </div>
                  </div>
                  <h3 className="text-xl font-bold text-slate-800">正在啟動麥克風</h3>
                  <p className="text-slate-500">請允許存取權限，以便進行語音辨識。</p>
                  <div className="flex justify-center">
                    <Loader2 className="animate-spin text-primary" size={32} />
                  </div>
                </div>
              ) : !isMicReady && micErrorType ? (
                <div className="space-y-4">
                  <div className="p-4 bg-red-50 rounded-2xl border border-red-100 text-left space-y-3">
                    <div className="flex items-center gap-2 text-red-600 font-bold">
                      <AlertCircle size={20} />
                      <span>麥克風啟動失敗</span>
                    </div>
                    
                    <div className="text-sm text-slate-600 space-y-2">
                      {micErrorType === 'denied' ? (
                        <>
                          <p>原因：麥克風存取權限被拒絕。</p>
                          <div className="space-y-3">
                            <div className="bg-white p-3 rounded-xl border border-red-100 text-xs space-y-2">
                              <p className="font-bold text-slate-700">Mac 使用者請檢查：</p>
                              <ol className="list-decimal list-inside space-y-1">
                                <li>系統設定 {'>'} 安全性與隱私權 {'>'} 麥克風</li>
                                <li>確保您的瀏覽器（Chrome/Safari）已勾選</li>
                              </ol>
                            </div>
                            
                            <p className="font-bold">瀏覽器解決方法：</p>
                            <button 
                              onClick={() => window.open(window.location.href, '_blank')}
                              className="w-full py-3 bg-blue-600 text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-blue-200 active:scale-95 transition-all"
                            >
                              <ExternalLink size={20} />
                              在新分頁開啟 (最推薦)
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <p>原因：瀏覽器安全原則限制了預覽視窗。</p>
                          <p className="font-bold text-red-700">解決方法：</p>
                          <p className="bg-white p-3 rounded-xl border border-red-200 font-bold text-red-700 shadow-sm flex items-center gap-2">
                            <ExternalLink size={20} />
                            請點擊右上角「在新分頁開啟」
                          </p>
                          <p className="text-xs">在獨立分頁中運行，麥克風權限才能正常運作。</p>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button 
                      onClick={() => {
                        setHasStarted(false);
                        setMicErrorType(null);
                        setStatus('請重試啟動');
                      }}
                      className="flex-1 py-3 bg-slate-200 text-slate-700 rounded-xl font-bold hover:bg-slate-300 transition-all"
                    >
                      重新嘗試
                    </button>
                    <button 
                      onClick={() => window.location.reload()}
                      className="flex-1 py-3 bg-slate-800 text-white rounded-xl font-bold hover:bg-slate-900 transition-all"
                    >
                      重新整理
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <button 
                    onClick={() => {
                      playClick();
                      setIsLibraryOpen(true);
                    }}
                    className="w-full py-4 bg-primary text-white rounded-2xl font-bold text-xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all flex items-center justify-center gap-2"
                  >
                    <LibraryIcon size={24} />
                    管理庫 / 建立練習
                  </button>

                  <div className="relative py-2">
                    <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-slate-100"></span></div>
                    <div className="relative flex justify-center text-xs uppercase"><span className="bg-white px-2 text-slate-400 font-bold">快速開始</span></div>
                  </div>

                  <button 
                    onClick={() => {
                      playClick();
                      setExercise(DEFAULT_EXERCISE);
                      setAppState('mode-selection');
                    }}
                    className="w-full py-3 bg-accent text-slate-800 rounded-2xl font-bold text-md hover:bg-accent/90 transition-all flex items-center justify-center gap-2"
                  >
                    <Sparkles size={20} className="text-primary" />
                    預設動詞練習 (Emoji)
                  </button>
                </div>
              )}
            </div>
            <div className="mt-8 pt-6 border-t border-slate-50">
              <p className="text-[10px] text-slate-300 font-medium">此程式由 匡智翠林晨崗學校 言語治療組 設計</p>
            </div>
          </motion.div>
        )}

        {appState === 'mode-selection' && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-md w-full bg-white rounded-3xl shadow-xl p-8 text-center"
          >
            <h2 className="text-2xl font-display font-bold text-slate-800 mb-2">選擇模式</h2>
            <p className="text-slate-500 mb-8">練習：{exercise.exerciseName}</p>

            <div className="grid grid-cols-1 gap-4">
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-400 uppercase text-left ml-2">挑戰模式</p>
                <div className="grid grid-cols-2 gap-3">
                  <button 
                    onClick={() => {
                      playClick();
                      setIsReviewMode(false);
                      setMode('receptive');
                      setAppState('round-selection');
                    }}
                    className="py-6 bg-secondary text-white rounded-2xl font-bold text-lg shadow-lg shadow-secondary/20 hover:bg-secondary/90 transition-all flex flex-col items-center gap-2"
                  >
                    <Ear size={32} />
                    聆聽理解
                  </button>
                  <button 
                    onClick={() => {
                      playClick();
                      setIsReviewMode(false);
                      setMode('expressive');
                      setAppState('round-selection');
                    }}
                    className="py-6 bg-primary text-white rounded-2xl font-bold text-lg shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all flex flex-col items-center gap-2"
                  >
                    <MessageSquare size={32} />
                    口語表達
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-400 uppercase text-left ml-2">溫習模式</p>
                <button 
                  onClick={() => {
                    playClick();
                    setIsReviewMode(true);
                    setTargetRounds(exercise.items.length);
                    setIsRandom(false);
                    setCurrentRound(0);
                    setUsedItemIds([]);
                    setAppState('playing');
                  }}
                  className="w-full py-6 bg-accent text-slate-800 rounded-2xl font-bold text-xl shadow-lg shadow-accent/20 hover:bg-accent/90 transition-all flex flex-col items-center gap-2"
                >
                  <BookOpen size={32} />
                  溫習模式
                </button>
              </div>

              {exercise.teachingGuide && (
                <button
                  onClick={() => {
                    playClick();
                    setShowGuidePreview(true);
                  }}
                  className="w-full py-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl font-bold text-sm hover:bg-amber-100 transition-all"
                >
                  📋 查看教學指引／家課說明
                </button>
              )}
            </div>
          </motion.div>
        )}

        {appState === 'round-selection' && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-md w-full bg-white rounded-3xl shadow-xl p-8 text-center"
          >
            <h2 className="text-2xl font-display font-bold text-slate-800 mb-2">挑戰設定</h2>
            <p className="text-slate-500 mb-8">選擇回答題目數量</p>

            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 mb-8 space-y-6">
              <div>
                <label className="block text-sm font-bold text-slate-400 uppercase mb-3 text-left">出題順序</label>
                <div className="flex gap-2">
                  <button
                    onClick={() => { playClick(); setIsRandom(true); }}
                    className={cn("flex-1 py-3 rounded-xl font-bold transition-all border-2", isRandom ? "bg-primary border-primary text-white" : "bg-white border-slate-100 text-slate-400")}
                  >隨機</button>
                  <button
                    onClick={() => { playClick(); setIsRandom(false); }}
                    className={cn("flex-1 py-3 rounded-xl font-bold transition-all border-2", !isRandom ? "bg-primary border-primary text-white" : "bg-white border-slate-100 text-slate-400")}
                  >順序</button>
                </div>
              </div>

              {!isReviewMode && mode !== 'expressive' && (
                <div>
                  <label className="block text-sm font-bold text-slate-400 uppercase mb-3">每頁選項數量</label>
                  <div className="flex justify-between gap-2">
                    {[2, 3, 4, 5].map((num) => (
                      <button
                        key={num}
                        onClick={() => setOptionsCount(num)}
                        className={cn("flex-grow py-2 rounded-xl font-bold transition-all border-2", optionsCount === num ? "bg-primary border-primary text-white" : "bg-white border-slate-100 text-slate-400")}
                      >{num}</button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="flex justify-between items-center mb-4">
                  <span className="text-sm font-bold text-slate-400 uppercase">數量</span>
                  <span className="text-2xl font-bold text-primary">{targetRounds}</span>
                </div>
                <input 
                  type="range" min="1" max={Math.max(exercise.items.length, 10)} 
                  value={targetRounds}
                  onChange={(e) => setTargetRounds(parseInt(e.target.value))}
                  className="w-full h-3 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-primary"
                />
              </div>
            </div>

            <button 
              onClick={async () => {
                playClick();
                
                if (mode === 'expressive' && !isMicReady) {
                  setIsMicChecking(true);
                  const success = await SpeechService.prepareMicrophone();
                  setIsMicChecking(false);
                  
                  if (!success) {
                    try {
                      const permissionStatus = await navigator.permissions.query({ name: 'microphone' as any });
                      if (permissionStatus.state === 'denied') {
                        setMicErrorType('denied');
                      } else {
                        setMicErrorType('blocked-by-policy');
                      }
                    } catch (e) {
                      setMicErrorType('blocked-by-policy');
                    }
                    setAppState('landing'); // Go back to show error
                    return;
                  }
                  setIsMicReady(true);
                  setMicErrorType(null);
                }

                setCurrentRound(0);
                setCurrentTarget(null);
                setUsedItemIds([]);
                setScore(0);
                setTotalAttempts(0);
                setSessionCorrect([]);
                setSessionWrong([]);
                setAppState('playing');
              }}
              className="w-full py-4 bg-primary text-white rounded-2xl font-bold text-xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all"
            >
              開始挑戰
            </button>
          </motion.div>
        )}

        {appState === 'summary' && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-2xl w-full bg-white rounded-3xl shadow-xl p-8 text-center"
          >
            <div className="mb-8">
              <div className="w-24 h-24 bg-accent rounded-full flex items-center justify-center mx-auto mb-4 text-4xl">
                {isReviewMode ? '✨' : '🏆'}
              </div>
              <h2 className="text-3xl font-display font-bold text-slate-800 mb-2">
                {isReviewMode ? '溫習完成！' : '挑戰完成！'}
              </h2>
            </div>

            {!isReviewMode && (
              <>
                <div className="grid grid-cols-3 gap-3 mb-5">
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                    <p className="text-xs font-bold text-slate-400 uppercase mb-1">首答正確率</p>
                    <p className="text-3xl font-display font-bold text-primary">{Math.round((sessionCorrect.length/Math.max(1, targetRounds))*100)}%</p>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                    <p className="text-xs font-bold text-slate-400 uppercase mb-1">答對題數</p>
                    <p className="text-3xl font-display font-bold text-secondary">{sessionCorrect.length}/{targetRounds}</p>
                  </div>
                  <div className="bg-amber-50 p-4 rounded-2xl border border-amber-200">
                    <p className="text-xs font-bold text-amber-700 uppercase mb-1">獲得積分</p>
                    <p className="text-3xl font-display font-bold text-amber-600">+{lastRecord?.points ?? sessionCorrect.length * 10}</p>
                  </div>
                </div>

                {/* Student Tracking Save / Cloud Upload Box */}
                {lastRecord && (
                  <div className="mb-6 bg-blue-50/70 border border-blue-200 rounded-2xl p-4 text-xs space-y-2">
                    <div className="font-bold text-blue-900">
                      {'⭐'.repeat(lastRecord.stars)} 本次紀錄已儲存至「我的積分紀錄」
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <input
                        type="text"
                        value={summaryStudentName}
                        onChange={(e) => setSummaryStudentName(e.target.value)}
                        placeholder="輸入學生代號 (例：S01_小明)"
                        className="px-3 py-1.5 rounded-lg border border-blue-300 bg-white text-slate-800 font-bold w-48"
                      />
                      <button
                        type="button"
                        disabled={isUploadingRecord}
                        onClick={async () => {
                          const nm = summaryStudentName.trim();
                          if (!nm) return;
                          setStudentName(nm);
                          updateLocalRecordStudentName(lastRecord.sessionId, nm);
                          const updatedRec = { ...lastRecord, studentName: nm };
                          setLastRecord(updatedRec);
                          refreshTrackBadge();
                          const url = getEffectiveTrackerUrl(exercise.trackerUrl);
                          if (url) {
                            setIsUploadingRecord(true);
                            const res = await uploadSingleRecordToGas(updatedRec, url);
                            setIsUploadingRecord(false);
                            if (res.ok) {
                              setLastRecord({ ...updatedRec, uploaded: true });
                              setUploadStatusMsg(`☁️ 已成功上傳成績給老師！（學生：${nm}）`);
                            } else {
                              setUploadStatusMsg(`📶 已暫存本機（${res.reason || '待上傳'}）`);
                            }
                            refreshTrackBadge();
                          } else {
                            setUploadStatusMsg(`💾 已儲存本機紀錄（學生：${nm}）`);
                          }
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 disabled:opacity-50"
                      >
                        {getEffectiveTrackerUrl(exercise.trackerUrl) ? '儲存並上傳' : '儲存姓名'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsTrackModalOpen(true)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-blue-300 text-blue-700 font-bold hover:bg-blue-50"
                      >
                        查看紀錄
                      </button>
                    </div>
                    {uploadStatusMsg && (
                      <p className="font-bold text-emerald-700">{uploadStatusMsg}</p>
                    )}
                  </div>
                )}

                {/* Review Gallery */}
                <div className="space-y-6 mb-8 text-left max-h-[40vh] overflow-y-auto px-2 py-1 scrollbar-hide">
                  {(sessionCorrect.length > 0 || sessionWrong.length > 0) && (
                    <div className="flex items-center gap-2 mb-4">
                      <Trophy size={20} className="text-yellow-500" />
                      <h3 className="text-lg font-bold text-slate-700">本次挑戰回顧</h3>
                    </div>
                  )}

                  {sessionCorrect.length > 0 && (
                    <div className="bg-green-50/30 p-4 rounded-2xl border border-green-100/50">
                      <h4 className="text-[10px] font-black text-green-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                        <CheckCircle2 size={12} />
                        表現優異 ({sessionCorrect.length})
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {sessionCorrect.map(item => (
                          <button 
                            key={item.id} 
                            onClick={() => { playClick(); setReviewItem(item); }}
                            className="w-14 h-14 rounded-2xl bg-white border border-green-100 flex items-center justify-center text-3xl hover:scale-110 active:scale-95 transition-all shadow-sm hover:shadow-md"
                          >
                            {item.type === 'emoji' ? item.content : <img src={item.content} className="w-10 h-10 object-contain" referrerPolicy="no-referrer" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {sessionWrong.length > 0 && (
                    <div className="bg-orange-50/30 p-4 rounded-2xl border border-orange-100/50">
                      <h4 className="text-[10px] font-black text-orange-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                        <RotateCcw size={12} />
                        再接再厲 ({sessionWrong.length})
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {sessionWrong.map(item => (
                          <button 
                            key={item.id} 
                            onClick={() => { playClick(); setReviewItem(item); }}
                            className="w-14 h-14 rounded-2xl bg-white border border-orange-100 flex items-center justify-center text-3xl hover:scale-110 active:scale-95 transition-all shadow-sm hover:shadow-md"
                          >
                            {item.type === 'emoji' ? item.content : <img src={item.content} className="w-10 h-10 object-contain" referrerPolicy="no-referrer" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="flex gap-4">
              <button 
                onClick={() => {
                  playClick();
                  setCurrentRound(0);
                  setScore(0);
                  setSessionCorrect([]);
                  setSessionWrong([]);
                  setAppState('playing');
                }}
                className="flex-1 py-4 bg-primary text-white rounded-2xl font-bold text-xl shadow-lg hover:brightness-105 active:scale-95 transition-all"
              >
                再玩一次
              </button>
              <button 
                onClick={() => { playClick(); setAppState('landing'); }}
                className="flex-1 py-4 bg-slate-100 text-slate-600 rounded-2xl font-bold text-xl hover:bg-slate-200 active:scale-95 transition-all"
              >
                離開
              </button>
            </div>
          </motion.div>
        )}

        {appState === 'playing' && (
          <PlayingCardGrid
            items={(isReviewMode ? [currentTarget] : options).filter(Boolean) as ExerciseItem[]}
            isReviewMode={isReviewMode}
            mode={mode}
            showTextHint={showTextHint}
            feedback={feedback}
            currentTarget={currentTarget}
            onSelect={checkAnswer}
          />
        )}

      {/* Compact Bottom-Docked Speech Recognition, Replay & A/B/C/D Panel (keeps picture unobstructed) */}
      <AnimatePresence>
        {appState === 'playing' &&
          mode === 'expressive' &&
          !isReviewMode &&
          (isListening || isVoiceRecording || showManualScoreCard || aiFeedback) && (
            <div className="fixed bottom-[76px] left-0 right-0 z-[60] flex justify-center px-3 pointer-events-none">
              {isListening || isVoiceRecording ? (
                /* Compact 1-row active listening bar so the entire picture stays visible */
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 12 }}
                  className="pointer-events-auto w-full max-w-xl bg-white/95 border-2 border-red-200 rounded-2xl shadow-xl px-3.5 py-2 flex items-center gap-3"
                >
                  {isIOSRef.current || isVoiceRecording ? (
                    <div className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping shrink-0" />
                  ) : (
                    <div className="flex gap-0.5 items-end h-5 shrink-0">
                      {[...Array(6)].map((_, i) => (
                        <motion.div
                          key={i}
                          animate={{
                            height: Math.max(4, (volume / 100) * 18 * (0.5 + Math.random() * 0.5)),
                            backgroundColor: volume > 15 ? '#ef4444' : '#fca5a5',
                          }}
                          className="w-1 rounded-full"
                        />
                      ))}
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <p
                      className={cn(
                        'truncate text-sm sm:text-base font-bold',
                        recognizedText ? 'text-slate-900' : 'text-slate-400 italic'
                      )}
                    >
                      {recognizedText || (isVoiceRecording ? '正在錄音…' : '正在聆聽，請望住圖卡讀…')}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={stopAndScore}
                    className="shrink-0 px-3.5 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white font-black text-xs sm:text-sm shadow flex items-center gap-1.5 cursor-pointer active:scale-95 transition"
                  >
                    <Square size={14} fill="currentColor" />
                    <span>完成</span>
                    <span className="tabular-nums opacity-90">{formatTimer(listenSeconds)}</span>
                  </button>
                </motion.div>
              ) : (
                /* Compact bottom result / replay / manual A-B-C-D card */
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 16 }}
                  className="pointer-events-auto w-full max-w-xl bg-white/95 border-2 border-primary/25 rounded-2xl shadow-2xl px-4 py-3 space-y-2.5"
                >
                  {/* Row 1: Grade + match rate + transcript + close */}
                  <div className="flex items-center gap-3">
                    {aiFeedback ? (
                      <div
                        className={cn(
                          'w-11 h-11 rounded-xl shrink-0 flex items-center justify-center text-2xl font-black text-white shadow-sm',
                          aiFeedback.grade === 'A'
                            ? 'bg-emerald-500'
                            : aiFeedback.grade === 'B'
                            ? 'bg-lime-500'
                            : aiFeedback.grade === 'C'
                            ? 'bg-amber-500'
                            : 'bg-red-500'
                        )}
                      >
                        {aiFeedback.grade}
                      </div>
                    ) : (
                      <div className="w-11 h-11 rounded-xl shrink-0 flex items-center justify-center bg-slate-100 text-slate-500">
                        <Mic size={18} />
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {aiFeedback ? (
                          <>
                            <span className="text-sm font-black text-slate-800">
                              {aiFeedback.feedback}
                            </span>
                            <span className="text-xs font-black text-primary tabular-nums">
                              吻合 {aiFeedback.matchRate}%
                            </span>
                            {aiFeedback.manual && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-bold">
                                手動
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-sm font-bold text-slate-700">
                            {isAnalyzing ? '正在配對圖卡…' : '選擇評級或重聽錄音'}
                          </span>
                        )}
                      </div>
                      {recognizedText && (
                        <p className="text-xs text-slate-600 truncate">
                          辨識：「<b className="text-slate-900">{recognizedText}</b>」
                          {currentTarget ? ` ｜ 目標：${currentTarget.word}` : ''}
                        </p>
                      )}
                      {aiFeedback?.confusedWith && (
                        <p className="text-[11px] font-bold text-amber-700 truncate">
                          似「{aiFeedback.confusedWith}」，目標係「{currentTarget?.word}」
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowManualScoreCard(false);
                        setAiFeedback(null);
                        setRecognizedText('');
                      }}
                      className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 shrink-0"
                      aria-label="關閉"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  {/* Row 2: Replay + A/B/C/D manual override + retry / next */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                    {recordedAudioUrl && (
                      <button
                        type="button"
                        onClick={playRecordedAudio}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold hover:bg-blue-100 inline-flex items-center gap-1 shrink-0"
                      >
                        <Play size={12} /> 重聽
                      </button>
                    )}

                    <div className="flex items-center gap-1 flex-1 min-w-[160px]">
                      <button
                        type="button"
                        onClick={() => applyManualScore('A', 100, '完全正確！', true)}
                        className={cn(
                          'flex-1 py-1.5 rounded-lg text-xs font-black text-white transition active:scale-95',
                          aiFeedback?.grade === 'A'
                            ? 'bg-emerald-600 ring-2 ring-emerald-300'
                            : 'bg-emerald-500 hover:bg-emerald-600'
                        )}
                      >
                        A✓
                      </button>
                      <button
                        type="button"
                        onClick={() => applyManualScore('B', 90, '再加油！', true)}
                        className={cn(
                          'flex-1 py-1.5 rounded-lg text-xs font-black text-white transition active:scale-95',
                          aiFeedback?.grade === 'B'
                            ? 'bg-lime-600 ring-2 ring-lime-300'
                            : 'bg-lime-500 hover:bg-lime-600'
                        )}
                      >
                        B
                      </button>
                      <button
                        type="button"
                        onClick={() => applyManualScore('C', 60, '繼續努力！', false)}
                        className={cn(
                          'flex-1 py-1.5 rounded-lg text-xs font-black text-white transition active:scale-95',
                          aiFeedback?.grade === 'C'
                            ? 'bg-amber-600 ring-2 ring-amber-300'
                            : 'bg-amber-500 hover:bg-amber-600'
                        )}
                      >
                        C
                      </button>
                      <button
                        type="button"
                        onClick={() => applyManualScore('D', 30, '再試下啦！', false)}
                        className={cn(
                          'flex-1 py-1.5 rounded-lg text-xs font-black text-white transition active:scale-95',
                          aiFeedback?.grade === 'D'
                            ? 'bg-red-600 ring-2 ring-red-300'
                            : 'bg-red-500 hover:bg-red-600'
                        )}
                      >
                        D
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowManualScoreCard(false);
                        setAiFeedback(null);
                        setRecognizedText('');
                        startListening();
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 shrink-0"
                    >
                      再講
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowManualScoreCard(false);
                        setAiFeedback(null);
                        setRecognizedText('');
                        nextRound();
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-primary text-white text-xs font-bold hover:brightness-105 shrink-0"
                    >
                      下一題 →
                    </button>
                  </div>
                </motion.div>
              )}
            </div>
          )}
      </AnimatePresence>
      </main>

      {/* Interaction Area - Fixed at bottom with transparency */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 w-full bg-bg/70 backdrop-blur-md h-[69px] flex items-center justify-center border-t border-slate-100/30">
        <div className="w-full max-w-md px-4 flex justify-center">
          {appState === 'playing' ? (
            <div className="w-full flex justify-center">
              {isReviewMode ? (
                <div className="flex gap-4 justify-center">
                  <button 
                    onClick={() => {
                      playClick();
                      currentTarget && SpeechService.speak(currentTarget.word);
                    }}
                    className="h-12 w-12 bg-[#fffb66] text-[#275f5b] rounded-full shadow-lg flex items-center justify-center transition-all active:scale-95"
                    title="聽讀音"
                  >
                    <Volume2 size={24} />
                  </button>
                  <button 
                    onClick={() => {
                      playClick();
                      nextRound();
                    }}
                    className="h-12 w-12 bg-primary text-white rounded-full shadow-lg flex items-center justify-center transition-all active:scale-95"
                    title="下一張"
                  >
                    <ChevronRight size={24} />
                  </button>
                </div>
              ) : feedback === 'correct' ? (
                <div className="flex gap-4 w-full justify-center">
                  <button 
                    onClick={() => {
                      playClick();
                      currentTarget && SpeechService.speak(currentTarget.word);
                    }}
                    className="h-12 w-12 bg-[#fffb66] text-[#275f5b] rounded-full shadow-lg flex items-center justify-center transition-all active:scale-95"
                    title="聽多次"
                  >
                    <Volume2 size={24} />
                  </button>
                  <motion.button
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    onClick={() => {
                      playClick();
                      nextRound();
                    }}
                    className="h-12 w-12 bg-green-500 text-white rounded-full shadow-xl shadow-green-200 flex items-center justify-center transition-all active:scale-95"
                    title="下一題"
                  >
                    <ChevronRight size={24} />
                  </motion.button>
                </div>
              ) : mode === 'receptive' ? (
                <div className="flex justify-center">
                  <button 
                    onClick={() => {
                      playClick();
                      if (currentRound <= 1) {
                        currentTarget && SpeechService.speak(`邊個係${currentTarget.word}呀？`);
                      } else {
                        currentTarget && SpeechService.speak(currentTarget.word);
                      }
                    }}
                    className="h-12 w-12 bg-[#fffb66] text-[#275f5b] rounded-full shadow-lg flex items-center justify-center transition-all active:scale-95"
                    title="聽題目"
                  >
                    <Volume2 size={24} />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-3 justify-center">
                  <button
                    onClick={() => {
                      playClick();
                      currentTarget && SpeechService.speak(currentTarget.word);
                    }}
                    className="h-[46px] w-[46px] bg-[#fffb66] text-[#275f5b] rounded-full font-bold shadow-lg flex items-center justify-center select-none shrink-0"
                    title="聽讀音"
                  >
                    <Volume2 size={22} />
                  </button>

                  {/* Single Tap-to-Toggle Unified Record + Speech Recognition Button */}
                  <motion.button
                    onClick={toggleListening}
                    animate={
                      isListening || isVoiceRecording
                        ? { scale: [1, 1.07, 1], transition: { repeat: Infinity, duration: 1.2 } }
                        : {}
                    }
                    className={cn(
                      'h-[54px] rounded-full font-bold shadow-lg flex items-center justify-center gap-2 transition-all select-none shrink-0 px-5',
                      isListening || isVoiceRecording
                        ? 'bg-red-500 text-white shadow-red-200'
                        : 'bg-primary text-white shadow-primary/20'
                    )}
                    title={isListening || isVoiceRecording ? '按一下完成並評分' : '按一下開始說話'}
                  >
                    {isListening || isVoiceRecording ? (
                      <>
                        <Square size={18} fill="currentColor" />
                        <span className="text-sm tabular-nums">{formatTimer(listenSeconds)}</span>
                        <span className="text-xs">完成</span>
                      </>
                    ) : (
                      <>
                        <Mic size={22} />
                        <span className="text-sm">開始講</span>
                      </>
                    )}
                  </motion.button>

                  {/* Compact Manual Scoring Button (opens unified A/B/C/D card anytime) */}
                  <button
                    onClick={() => {
                      playClick();
                      setShowManualScoreCard(true);
                    }}
                    className="h-[46px] px-3.5 bg-white border border-slate-200 text-slate-700 rounded-full text-xs font-bold shadow flex items-center gap-1 shrink-0 hover:bg-slate-50"
                    title="開啟手動 A/B/C/D 評級"
                  >
                    評級
                  </button>

                  <button
                    onClick={() => {
                      playClick();
                      nextRound();
                    }}
                    className="h-[46px] w-[46px] bg-slate-200 text-slate-600 rounded-full font-normal shadow-lg flex items-center justify-center select-none shrink-0"
                    title="下一題"
                  >
                    <ChevronRight size={22} />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex gap-4">
               {appState !== 'landing' && (
                 <button 
                   onClick={() => {
                     playClick();
                     if (appState === 'mode-selection' || appState === 'qr-scanner') setAppState('landing');
                     else if (appState === 'round-selection') setAppState('mode-selection');
                     else if (appState === 'summary') setAppState('landing');
                   }}
                   className="h-10 w-10 bg-slate-100/80 text-slate-600 rounded-full flex items-center justify-center transition-all active:scale-95 shadow-sm"
                   title="返回"
                 >
                   <ArrowLeft size={20} />
                 </button>
               )}
            </div>
          )}
        </div>
      </footer>

      {/* Magnification / Review Modal */}
      <AnimatePresence>
        {reviewItem && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md"
            onClick={() => setReviewItem(null)}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white rounded-[2.5rem] p-8 max-w-sm w-full shadow-2xl relative overflow-hidden flex flex-col items-center gap-6"
              onClick={(e) => e.stopPropagation()}
            >
              <button 
                onClick={() => setReviewItem(null)}
                className="absolute top-6 right-6 p-2 bg-slate-50 text-slate-400 hover:text-slate-600 rounded-full transition-colors"
                aria-label="Close"
              >
                <X size={20} />
              </button>

              <div className="w-full aspect-square flex items-center justify-center bg-slate-50 rounded-[2rem] p-10 mt-2 shadow-inner border border-slate-100">
                {reviewItem.type === 'emoji' ? (
                  <span className="text-8xl leading-none select-none">{reviewItem.content}</span>
                ) : (
                  <img src={reviewItem.content} alt={reviewItem.word} className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                )}
              </div>

              <div className="text-center w-full">
                <h3 className="text-4xl font-display font-bold text-slate-800 mb-6">{reviewItem.word}</h3>
                <button 
                  onClick={() => { playClick(); SpeechService.speak(reviewItem.word); }}
                  className="w-full py-4 bg-accent text-slate-800 rounded-2xl font-bold text-xl shadow-xl shadow-accent/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-3"
                >
                  <Volume2 size={24} />
                  聽聽發音
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
