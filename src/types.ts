export type ExerciseItem = {
  id: string;
  word: string;
  content: string;
  type: 'emoji' | 'image';
  /** Optional intro prompt / question read or shown with the item */
  question?: string;
  /** Optional cue / hint text for therapists or students */
  hint?: string;
  /** Optional custom praise/feedback text spoken & printed */
  feedback?: string;
  /** Optional wrong-answer feedback text */
  wrongFeedback?: string;
  /** Whether to read the feedback aloud */
  speakFeedback?: boolean;
  /** Whether to include in review/vocab mode (default true) */
  includeInVocab?: boolean;
  /** Hide item during play without deleting */
  hidden?: boolean;
};

export type BatchPoolItem = {
  id: string;
  word: string;
  content: string;
  type: 'image' | 'emoji';
};

export type TeachingGuideGoal = {
  id: string;
  stepTitle: string;
  goalText: string;
  qFilter?: string;
  stepsText: string;
  shareWithPrev: boolean;
};

export type TeachingGuide = {
  enabledOnOpen: boolean;
  schoolName: string;
  docTitle: string;
  dateText: string;
  box1Text: string;
  box2Text: string;
  goals: TeachingGuideGoal[];
  ratingIntro: string;
  ratingGoodSym: string;
  ratingMidSym: string;
  ratingPoorSym: string;
  ratingNote: string;
  evalGoalTitle: string;
  evalCols: 6 | 8 | 9;
  parentCommentLabel: string;
  therapistCommentLabel: string;
};

export type Exercise = {
  id: string;
  exerciseName: string;
  items: ExerciseItem[];
  createdAt: number;
  /** Optional deduplicated base64 image dictionary referenced by `@a:<key>` */
  assets?: Record<string, string>;
  /** Optional batch image staging pool retained with the exercise */
  batchPool?: BatchPoolItem[];
  /** Default question order preference */
  questionOrder?: 'sequential' | 'random';
  /** Default show-text-hint preference */
  allowTextHint?: boolean;
  /** Teaching guide / homework sheet data */
  teachingGuide?: TeachingGuide;
  /** Optional Google Apps Script Web App URL embedded for student score reporting */
  trackerUrl?: string;
};

export type TrackRecord = {
  sessionId: string;
  submittedAt: number;
  submittedAtText: string;
  studentName: string;
  lessonId: string;
  lessonTitle: string;
  mode: 'receptive' | 'expressive';
  trackerUrl?: string;
  points: number;
  stars: number;
  completedCount: number;
  totalQuestions: number;
  firstTryCount: number;
  firstTryRate: number;
  wrongClicks: number;
  durationSec: number;
  missedDetails: string;
  uploaded: boolean;
};

export type PdfTheme = {
  id: string;
  name: string;
  bg: string;
  accent: string;
  border: string;
};

export const PDF_THEMES: PdfTheme[] = [
  { id: 'sky', name: '粉藍', bg: '#F0F7FF', accent: '#2563EB', border: '#93C5FD' },
  { id: 'mint', name: '薄荷', bg: '#ECFDF5', accent: '#059669', border: '#6EE7B7' },
  { id: 'peach', name: '粉桃', bg: '#FFF1F2', accent: '#E11D48', border: '#FDA4AF' },
  { id: 'lemon', name: '淡黃', bg: '#FEFCE8', accent: '#D97706', border: '#FDE047' },
  { id: 'clean', name: '純白', bg: '#FFFFFF', accent: '#334155', border: '#CBD5E1' },
];

export type PdfExportOptions = {
  mode: 'worksheet' | 'grid';
  instruction: string;
  rowsPerPage: number;
  cutoutCols: number;
  cutoutRows: number;
  duplicateMode: 'all' | 'dedupe_wrong';
  themeId: string;
  customBgColor: string;
  gridScope: 'all' | 'visible_only';
  gridCols: number;
  gridRows: number;
  gridEmptyMode: 'smart_fill' | 'hide_empty' | 'full_grid';
  showCaption: boolean;
  numberMode: 'all' | 'none';
  showQuestion: boolean;
  showHint: boolean;
  showFeedback: boolean;
  fontCaptionPx: number;
  fontHintPx: number;
  fontTitleScale: 'small' | 'normal' | 'large' | 'xlarge';
  includeGuide: boolean;
};

export type PptxExportOptions = {
  includeCover: boolean;
  coverTitle: string;
  coverSub: string;
  includeGuide: boolean;
  includeThinkFirst: boolean;
  showCaption: boolean;
  showQuestion: boolean;
  showHint: boolean;
  shuffleCards: boolean;
};

export type GameMode = 'receptive' | 'expressive';

export type AppState = 'landing' | 'mode-selection' | 'round-selection' | 'playing' | 'summary' | 'qr-scanner';

export const DEFAULT_EXERCISE: Exercise = {
  id: 'default-1',
  exerciseName: "基本動詞練習",
  createdAt: Date.now(),
  items: [
    { id: 'v1', word: "跑步", content: "🏃", type: "emoji" },
    { id: 'v2', word: "食飯", content: "🍚", type: "emoji" },
    { id: 'v3', word: "飲水", content: "🥛", type: "emoji" },
    { id: 'v4', word: "瞓覺", content: "😴", type: "emoji" },
    { id: 'v5', word: "洗手", content: "🧼", type: "emoji" },
    { id: 'v6', word: "跳舞", content: "💃", type: "emoji" },
    { id: 'v7', word: "睇書", content: "📖", type: "emoji" },
    { id: 'v8', word: "畫畫", content: "🎨", type: "emoji" },
  ]
};
