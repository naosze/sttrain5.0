import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { Exercise } from '../types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Clean uploaded image filename into a readable word/caption:
 * - No 10-character limit
 * - Strips file extension
 * - Strips trailing numbering patterns like _01, -02, (1), （2）, " 3"
 * - Strips leading numbering patterns like 01_, 01-
 */
export function cleanFilenameToWord(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, '').trim();
  const stripped = withoutExt
    .replace(/^\d+[_\-\s]+/, '')
    .replace(/(\s*[（(]\d+[)）]|[_\-\s]+\d+)+$/g, '')
    .trim();
  return stripped || withoutExt || '新題目';
}

/**
 * Convert GitHub blob URLs (or GitHub pages / gist raw links) into direct CORS-friendly raw URLs
 * so static deployments on GitHub Pages / Netlify can fetch JSON directly without a proxy server.
 */
export function normalizeImportUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (u.hostname === 'github.com') {
      const parts = u.pathname.split('/').filter(Boolean);
      // github.com/{user}/{repo}/blob/{branch}/{path...}
      if (parts.length >= 5 && parts[2] === 'blob') {
        const [user, repo, , branch, ...rest] = parts;
        return `https://raw.githubusercontent.com/${user}/${repo}/${branch}/${rest.join('/')}`;
      }
      // github.com/{user}/{repo}/raw/{branch}/{path...}
      if (parts.length >= 5 && parts[2] === 'raw') {
        const [user, repo, , branch, ...rest] = parts;
        return `https://raw.githubusercontent.com/${user}/${repo}/${branch}/${rest.join('/')}`;
      }
    }
    if (u.hostname === 'drive.google.com') {
      const match = u.pathname.match(/\/file\/d\/([^/]+)/);
      const id = match?.[1] || u.searchParams.get('id');
      if (id) {
        return `https://drive.google.com/uc?export=download&id=${id}`;
      }
    }
    return trimmed;
  } catch {
    return trimmed;
  }
}

/**
 * Estimate byte size of a JS object serialized to JSON.
 */
export function estimateJsonBytes(obj: unknown): number {
  try {
    return new TextEncoder().encode(JSON.stringify(obj)).length;
  } catch {
    return 0;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Pack duplicate base64 images inside an Exercise into `assets` dictionary (`@a:i1`).
 */
export function packExerciseAssets(exercise: Exercise): Exercise {
  const seen = new Map<string, string>();
  const assets: Record<string, string> = {};
  let counter = 1;

  const packVal = (val: string): string => {
    if (!val || !val.startsWith('data:image/')) return val;
    const existing = seen.get(val);
    if (existing) return `@a:${existing}`;
    const key = `i${counter++}`;
    seen.set(val, key);
    assets[key] = val;
    return `@a:${key}`;
  };

  const items = (exercise.items || []).map((item) => ({
    ...item,
    content: item.type === 'image' ? packVal(item.content) : item.content,
  }));

  const batchPool = exercise.batchPool
    ? exercise.batchPool.map((b) => ({
        ...b,
        content: b.type === 'image' ? packVal(b.content) : b.content,
      }))
    : undefined;

  return {
    ...exercise,
    items,
    ...(batchPool && batchPool.length > 0 ? { batchPool } : {}),
    ...(Object.keys(assets).length > 0 ? { assets } : { assets: undefined }),
  };
}

/**
 * Hydrate `@a:<key>` references back to inline base64 data URLs.
 */
export function hydrateExerciseAssets(exercise: Exercise): Exercise {
  const assets = exercise.assets || {};
  const hydrateVal = (val: string): string => {
    if (typeof val === 'string' && val.startsWith('@a:')) {
      const key = val.slice(3);
      return assets[key] || val;
    }
    return val;
  };

  const items = (exercise.items || []).map((item) => ({
    ...item,
    content: item.type === 'image' ? hydrateVal(item.content) : item.content,
  }));

  const batchPool = exercise.batchPool
    ? exercise.batchPool.map((b) => ({
        ...b,
        content: b.type === 'image' ? hydrateVal(b.content) : b.content,
      }))
    : undefined;

  const { assets: _removed, ...rest } = exercise;
  return {
    ...rest,
    items,
    ...(batchPool ? { batchPool } : {}),
  };
}

/**
 * Normalize an imported JSON object into a valid Exercise (also hydrates @a: assets).
 */
export function normalizeImportedExercise(raw: any, fallbackPrefix = 'imported'): Exercise {
  if (!raw || typeof raw !== 'object') {
    throw new Error('無效的 JSON 內容');
  }

  let itemsRaw = raw.items;
  let exerciseName = raw.exerciseName || raw.title || '匯入的練習';

  // Support pure array of items
  if (Array.isArray(raw)) {
    itemsRaw = raw;
  }

  if (!Array.isArray(itemsRaw) || itemsRaw.length === 0) {
    throw new Error('檔案中找不到題目清單 (items)');
  }

  const normalized: Exercise = {
    id: raw.id || `${fallbackPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    exerciseName: String(exerciseName),
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    assets: raw.assets && typeof raw.assets === 'object' ? raw.assets : undefined,
    batchPool: Array.isArray(raw.batchPool) ? raw.batchPool : undefined,
    questionOrder: raw.questionOrder === 'sequential' || raw.questionOrder === 'random' ? raw.questionOrder : undefined,
    allowTextHint: typeof raw.allowTextHint === 'boolean' ? raw.allowTextHint : undefined,
    teachingGuide: raw.teachingGuide && typeof raw.teachingGuide === 'object' ? raw.teachingGuide : undefined,
    trackerUrl: typeof raw.trackerUrl === 'string' && raw.trackerUrl.trim() ? raw.trackerUrl.trim() : undefined,
    items: itemsRaw.map((item: any, idx: number) => {
      const content = String(item?.content ?? '');
      const inferredType =
        item?.type === 'image' || item?.type === 'emoji'
          ? item.type
          : content.startsWith('data:image/') || content.startsWith('@a:') || /^https?:\/\//.test(content)
          ? 'image'
          : 'emoji';
      return {
        id: String(item?.id || `item-${Date.now()}-${idx}`),
        word: String(item?.word ?? item?.caption ?? `題目 ${idx + 1}`),
        content,
        type: inferredType,
        ...(item?.question ? { question: String(item.question) } : {}),
        ...(item?.hint ? { hint: String(item.hint) } : {}),
        ...(item?.feedback ? { feedback: String(item.feedback) } : {}),
        ...(item?.wrongFeedback ? { wrongFeedback: String(item.wrongFeedback) } : {}),
        ...(typeof item?.speakFeedback === 'boolean' ? { speakFeedback: item.speakFeedback } : {}),
        ...(typeof item?.includeInVocab === 'boolean' ? { includeInVocab: item.includeInVocab } : {}),
        ...(typeof item?.hidden === 'boolean' ? { hidden: item.hidden } : {}),
      };
    }),
  };

  return hydrateExerciseAssets(normalized);
}

let cachedWebpSupport: boolean | null = null;
export function supportsWebpEncoding(): boolean {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  try {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    cachedWebpSupport = c.toDataURL('image/webp', 0.8).startsWith('data:image/webp');
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

/**
 * Compress a dataURL or image File to WebP (with JPEG fallback) at a target max dimension & quality.
 */
export function compressDataUrlToFormat(
  dataUrl: string,
  maxDim = 760,
  quality = 0.85,
  preferWebp = true
): Promise<string> {
  return new Promise((resolve) => {
    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      resolve(dataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h);
          w = Math.max(1, Math.round(w * scale));
          h = Math.max(1, Math.round(h * scale));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        const useWebp = preferWebp && supportsWebpEncoding();
        if (!useWebp) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(img, 0, 0, w, h);
        const out = useWebp
          ? canvas.toDataURL('image/webp', quality)
          : canvas.toDataURL('image/jpeg', quality);
        resolve(out && out.length < dataUrl.length ? out : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Read a File as base64 DataURL and optionally compress cleanly.
 */
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('讀取檔案失敗'));
    reader.readAsDataURL(file);
  });
}

/**
 * Trigger a browser download for a Blob or text string.
 */
export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
}
