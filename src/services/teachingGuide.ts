import type { Exercise, TeachingGuide, TeachingGuideGoal } from '../types';

const TG_KEY_SCHOOL = 'speechtrain_tg_default_school';
const TG_KEY_MID_SYM = 'speechtrain_tg_default_midsym';
const TG_CN_NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

export function getTgStepTitle(idx: number): string {
  return `目標${TG_CN_NUMS[idx] || idx + 1}`;
}

export function formatTodayDdMmYyyy(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
    2,
    '0'
  )}/${d.getFullYear()}`;
}

export function saveDefaultSchoolName(name: string) {
  try {
    localStorage.setItem(TG_KEY_SCHOOL, name.trim());
  } catch {
    // ignore
  }
}

export function saveDefaultMidSymbol(sym: string) {
  try {
    localStorage.setItem(TG_KEY_MID_SYM, sym.trim() || '≠');
  } catch {
    // ignore
  }
}

export function getDefaultTeachingGuide(): TeachingGuide {
  let savedSchool = '匡智翠林晨崗學校';
  let savedMid = '≠';
  try {
    savedSchool = localStorage.getItem(TG_KEY_SCHOOL) || '匡智翠林晨崗學校';
    const rawMid = (localStorage.getItem(TG_KEY_MID_SYM) || '').trim();
    savedMid = !rawMid || rawMid === '⟋' ? '≠' : rawMid;
  } catch {
    // ignore
  }

  return {
    enabledOnOpen: false,
    schoolName: savedSchool,
    docTitle: '言語治療家課',
    dateText: formatTodayDdMmYyyy(),
    box1Text: '□ → 本堂家課已妥善存入言語簿。',
    box2Text: '□ → 未見言語簿，請家長代為存入家課，並於下堂（……）帶備。',
    goals: [
      {
        id: 'tg_1',
        stepTitle: '目標一',
        goalText: '',
        qFilter: '',
        stepsText: '',
        shareWithPrev: false,
      },
    ],
    ratingIntro: '請協助子女溫習以上家課，並紀錄子女的表現。如子女',
    ratingGoodSym: '✓',
    ratingMidSym: savedMid,
    ratingPoorSym: '✗',
    ratingNote: '請家長多留意以不同例子練習，多作啟發。',
    evalGoalTitle: '',
    evalCols: 8,
    parentCommentLabel: '家長回應及建議：',
    therapistCommentLabel: '姑娘回應及建議：',
  };
}

export function normalizeTeachingGuide(raw?: Partial<TeachingGuide> | null): TeachingGuide {
  const def = getDefaultTeachingGuide();
  if (!raw || typeof raw !== 'object') return def;

  let goals: TeachingGuideGoal[] = [];
  if (Array.isArray(raw.goals) && raw.goals.length > 0) {
    goals = raw.goals.map((g, i) => ({
      id: String(g?.id || `tg_${i + 1}`),
      stepTitle: String(g?.stepTitle || getTgStepTitle(i)),
      goalText: String(g?.goalText || ''),
      qFilter: String(g?.qFilter || ''),
      stepsText: String(g?.stepsText || ''),
      shareWithPrev: !!g?.shareWithPrev,
    }));
  } else {
    goals = def.goals.map((g) => ({ ...g }));
  }
  if (goals[0]) goals[0].shareWithPrev = false;

  const midRaw = String(raw.ratingMidSym || '').trim();
  const midSym = !midRaw || midRaw === '⟋' ? '≠' : midRaw;
  const evalCols = raw.evalCols === 6 || raw.evalCols === 9 ? raw.evalCols : 8;

  return {
    enabledOnOpen: raw.enabledOnOpen === true,
    schoolName: raw.schoolName !== undefined ? String(raw.schoolName) : def.schoolName,
    docTitle: String(raw.docTitle || def.docTitle),
    dateText: String(raw.dateText || def.dateText),
    box1Text: raw.box1Text !== undefined ? String(raw.box1Text) : def.box1Text,
    box2Text: raw.box2Text !== undefined ? String(raw.box2Text) : def.box2Text,
    goals,
    ratingIntro: String(raw.ratingIntro || def.ratingIntro),
    ratingGoodSym: String(raw.ratingGoodSym || def.ratingGoodSym),
    ratingMidSym: midSym,
    ratingPoorSym: String(raw.ratingPoorSym || def.ratingPoorSym),
    ratingNote: raw.ratingNote !== undefined ? String(raw.ratingNote) : def.ratingNote,
    evalGoalTitle: String(raw.evalGoalTitle || ''),
    evalCols,
    parentCommentLabel: String(raw.parentCommentLabel || def.parentCommentLabel),
    therapistCommentLabel: String(raw.therapistCommentLabel || def.therapistCommentLabel),
  };
}

export type GroupedStepBlock = {
  ownerIdx: number;
  stepTitle: string;
  stepsText: string;
  goals: { g: TeachingGuideGoal; idx: number }[];
  combinedGoalText: string;
};

export function getGroupedStepBlocks(tg: TeachingGuide): GroupedStepBlock[] {
  const goals = tg.goals?.length ? tg.goals : getDefaultTeachingGuide().goals;
  const blocks: { ownerIdx: number; owner: TeachingGuideGoal; goals: { g: TeachingGuideGoal; idx: number }[] }[] = [];

  goals.forEach((g, idx) => {
    if (idx > 0 && g.shareWithPrev && blocks.length > 0) {
      blocks[blocks.length - 1].goals.push({ g, idx });
    } else {
      blocks.push({ ownerIdx: idx, owner: g, goals: [{ g, idx }] });
    }
  });

  return blocks.map((b) => {
    let title = (b.owner.stepTitle || '').trim();
    if (!title || /^目標/.test(title)) {
      if (b.goals.length === 1) {
        title = getTgStepTitle(b.goals[0].idx);
      } else {
        const first = TG_CN_NUMS[b.goals[0].idx] || b.goals[0].idx + 1;
        const last = TG_CN_NUMS[b.goals[b.goals.length - 1].idx] || b.goals[b.goals.length - 1].idx + 1;
        title = b.goals.length === 2 ? `目標${first}、${last}` : `目標${first}至${last}`;
      }
    }
    return {
      ownerIdx: b.ownerIdx,
      stepTitle: title,
      stepsText: b.owner.stepsText || '',
      goals: b.goals,
      combinedGoalText: b.goals
        .map((x) => (x.g.goalText || '').trim())
        .filter(Boolean)
        .join('；'),
    };
  });
}

export function getTgGoalSummaryLines(tg: TeachingGuide): string[] {
  return (tg.goals || [])
    .map((g, i) => {
      const txt = (g.goalText || '').trim();
      if (!txt) return '';
      return /^\d+\./.test(txt) ? txt : `${i + 1}. → ${txt}`;
    })
    .filter(Boolean);
}

export function getTgEvalGoalLines(tg: TeachingGuide): string[] {
  const custom = (tg.evalGoalTitle || '').trim();
  if (custom) return custom.split('\n').map((s) => s.trim()).filter(Boolean);
  return (tg.goals || []).map((g) => (g.goalText || '').trim()).filter(Boolean);
}

export function autoDraftSingleGoalSteps(exercise: Exercise, goal: TeachingGuideGoal): string {
  const visible = (exercise.items || []).filter((it) => !it.hidden);
  const sampleWords = visible
    .slice(0, 4)
    .map((it) => it.word)
    .filter(Boolean)
    .join('、');
  const title = goal.goalText.trim() || exercise.exerciseName || '目標詞彙';

  const lines = [
    `1. 先利用「溫習模式」向子女逐張展示圖卡${sampleWords ? `（如：${sampleWords}等）` : ''}，一邊指圖一邊慢慢讀出名稱，並停頓讓子女專心聆聽。`,
    `2. 進行「聆聽理解」練習：讀出目標詞彙，鼓勵子女在多張圖卡中指出正確答案（${title}）。`,
    `3. 進行「口語表達」練習：遮蓋文字提示，展示圖卡並問「呢個係咩／佢做緊咩呀？」，引導子女自行說出答案。`,
    `4. 如子女答錯或未完成，可先給予首字或動作提示，再重複正確說法，鼓勵子女跟讀一次。`,
  ];
  return lines.join('\n');
}
