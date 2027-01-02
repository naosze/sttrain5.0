/**
 * SpeechService handles browser-native Cantonese Text-to-Speech (TTS),
 * Web Speech API recognition (multi-alternative + homophone-tolerant),
 * in-browser voice recording/playback (MediaRecorder), and local
 * multi-tier articulation scoring.
 * 100% static-compatible: no server or API key required.
 */

// Common HK Cantonese homophone / near-sound groups frequently swapped by Web Speech API
const CANTONESE_HOMOPHONE_GROUPS: string[] = [
  '食識色式熄',
  '彈談痰壇',
  '唱暢帳',
  '睇體替梯',
  '瞓訓奮份分',
  '飲蔭印任',
  '跑飽刨泡',
  '跳挑',
  '喊函含',
  '笑少消燒',
  '寫舍捨社',
  '畫劃話華',
  '洗細世勢',
  '吹催',
  '煮主注住',
  '開害海',
  '關慣館',
  '剪展戰',
  '行衡恆',
  '坐座做左佐',
  '飛非肥',
  '游遊由油郵',
  '玩灣彎',
  '買賣邁',
  '畀俾比彼',
  '佢去許',
  '係喺戲喜',
  '波播破',
  '車斜',
  '書舒輸梳',
  '貓茅矛毛',
  '狗久九救',
  '魚余如雨語',
  '鞋蟹孩',
  '杯卑背',
  '碗換玩',
  '花化畫',
  '飯犯販翻',
  '水誰睡稅',
  '茶查叉',
  '湯糖堂躺',
  '菜彩採',
  '餅並柄',
  '蛋但淡',
  '果個過',
  '蘋平評瓶',
  '蕉焦招朝',
  '橙撐',
  '瓜寡掛',
  '爸巴吧把',
  '媽馬麻嗎',
  '公工功攻',
  '婆坡破',
  '哥歌割',
  '姐借斜',
  '弟第低底',
  '妹每梅媒',
  '師思絲私詩',
  '生聲升星',
  '學覺落',
  '屋烏污',
  '床創窗',
  '門文問聞',
  '燈登等',
  '鐘中終鍾',
  '筆必畢',
  '紙止子指紫',
  '跳鳥',
  '剪前',
  '拍泊',
  '推梯',
  '拉喇',
  '踢剔',
  '爬趴',
  '企期棋',
  '掃蘇',
  '刷沙',
  '沖充蟲',
  '剪電',
  '貼帖',
];

const HOMOPHONE_MAP: Record<string, string> = {};
for (const group of CANTONESE_HOMOPHONE_GROUPS) {
  const chars = Array.from(group);
  const canonical = chars[0];
  for (const ch of chars) {
    if (!HOMOPHONE_MAP[ch]) {
      HOMOPHONE_MAP[ch] = canonical;
    }
  }
}

export class SpeechService {
  private static recognition: any = null;
  private static audioStream: MediaStream | null = null;
  private static audioContext: AudioContext | null = null;
  private static analyser: AnalyserNode | null = null;
  private static animationFrame: number | null = null;
  private static mediaRecorder: MediaRecorder | null = null;
  private static recordedChunks: Blob[] = [];
  private static recorderMimeType = '';

  static isIOSLike(): boolean {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/i.test(ua)) return true;
    // iPadOS 13+ reports Macintosh with touch points
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  }

  private static getPreferredCantoneseVoice(): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !window.speechSynthesis) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;

    const exact = voices.find((v) => v.lang.toLowerCase() === 'zh-hk');
    if (exact) return exact;
    const yue = voices.find((v) => v.lang.toLowerCase().includes('yue'));
    if (yue) return yue;
    const hkName = voices.find((v) =>
      /hong kong|cantonese|sinji|tracy|hanhan|粵語|廣東話/i.test(v.name)
    );
    if (hkName) return hkName;
    const zh = voices.find((v) => v.lang.toLowerCase().startsWith('zh'));
    return zh || null;
  }

  static speak(text: string, rate: number = 0.65) {
    if (typeof window === 'undefined' || !window.speechSynthesis || !text.trim()) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'zh-HK';
      utterance.rate = rate;
      const voice = SpeechService.getPreferredCantoneseVoice();
      if (voice) {
        utterance.voice = voice;
      }
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn('Speech synthesis failed:', e);
    }
  }

  static stopSpeaking() {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  static isRecognitionSupported(): boolean {
    if (typeof window === 'undefined') return false;
    return !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  }

  static isRecordingSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      !!navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== 'undefined'
    );
  }

  static async getMicrophoneStream(): Promise<MediaStream | null> {
    try {
      if (SpeechService.audioStream && SpeechService.audioStream.active) {
        return SpeechService.audioStream;
      }
      SpeechService.audioStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      return SpeechService.audioStream;
    } catch (e) {
      console.error('Failed to get microphone stream:', e);
      return null;
    }
  }

  static async startVolumeMonitoring(onVolume: (volume: number) => void) {
    const stream = await SpeechService.getMicrophoneStream();
    if (!stream) return;

    if (!SpeechService.audioContext) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      SpeechService.audioContext = new AudioCtx();
    }

    if (SpeechService.audioContext.state === 'suspended') {
      await SpeechService.audioContext.resume();
    }

    const source = SpeechService.audioContext.createMediaStreamSource(stream);
    SpeechService.analyser = SpeechService.audioContext.createAnalyser();
    SpeechService.analyser.fftSize = 256;
    source.connect(SpeechService.analyser);

    const dataArray = new Uint8Array(SpeechService.analyser.frequencyBinCount);

    const checkVolume = () => {
      if (!SpeechService.analyser) return;
      SpeechService.analyser.getByteFrequencyData(dataArray);
      let max = 0;
      for (let i = 0; i < dataArray.length; i++) {
        if (dataArray[i] > max) max = dataArray[i];
      }
      onVolume(max);
      SpeechService.animationFrame = requestAnimationFrame(checkVolume);
    };

    checkVolume();
  }

  static stopVolumeMonitoring() {
    if (SpeechService.animationFrame) {
      cancelAnimationFrame(SpeechService.animationFrame);
      SpeechService.animationFrame = null;
    }
  }

  static async startAudioRecording(): Promise<boolean> {
    if (!SpeechService.isRecordingSupported()) return false;
    try {
      // Stop any leftover recorder cleanly
      if (SpeechService.mediaRecorder && SpeechService.mediaRecorder.state !== 'inactive') {
        try {
          SpeechService.mediaRecorder.stop();
        } catch {
          // ignore
        }
      }
      const stream = await SpeechService.getMicrophoneStream();
      if (!stream) return false;

      const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      let chosenMime = '';
      for (const mime of candidates) {
        if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)) {
          chosenMime = mime;
          break;
        }
      }
      SpeechService.recorderMimeType = chosenMime;
      SpeechService.recordedChunks = [];

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          SpeechService.recordedChunks.push(ev.data);
        }
      };

      SpeechService.mediaRecorder = recorder;
      recorder.start();
      return true;
    } catch (e) {
      console.warn('MediaRecorder start failed:', e);
      return false;
    }
  }

  static stopAudioRecording(): Promise<string | null> {
    return new Promise((resolve) => {
      const recorder = SpeechService.mediaRecorder;
      if (!recorder || recorder.state === 'inactive') {
        SpeechService.mediaRecorder = null;
        if (SpeechService.recordedChunks.length > 0) {
          const blob = new Blob(SpeechService.recordedChunks, {
            type: SpeechService.recorderMimeType || 'audio/webm',
          });
          SpeechService.recordedChunks = [];
          resolve(blob.size > 0 ? URL.createObjectURL(blob) : null);
        } else {
          resolve(null);
        }
        return;
      }

      const finish = () => {
        SpeechService.mediaRecorder = null;
        if (SpeechService.recordedChunks.length === 0) {
          resolve(null);
          return;
        }
        const blob = new Blob(SpeechService.recordedChunks, {
          type: recorder.mimeType || SpeechService.recorderMimeType || 'audio/webm',
        });
        SpeechService.recordedChunks = [];
        resolve(blob.size > 0 ? URL.createObjectURL(blob) : null);
      };

      recorder.onstop = finish;
      recorder.onerror = () => {
        SpeechService.mediaRecorder = null;
        SpeechService.recordedChunks = [];
        resolve(null);
      };

      try {
        recorder.stop();
      } catch {
        finish();
      }
    });
  }

  static async prepareMicrophone(): Promise<boolean> {
    const stream = await SpeechService.getMicrophoneStream();
    return !!stream;
  }

  private static cleanText(s: string): string {
    return s
      .replace(/[，。！？、；：「」『』（）()【】\[\]\s.,!?;:'"~～…]/g, '')
      .toLowerCase();
  }

  private static normalizeHomophones(s: string): string {
    return Array.from(s)
      .map((ch) => HOMOPHONE_MAP[ch] || ch)
      .join('');
  }

  /**
   * Local Cantonese text-similarity articulation scorer (no AI API required).
   * Returns A/B/C/D grade plus exact matchRate (0-100%).
   * - A 級 (100)：完全正確！
   * - B 級 (90)：再加油！
   * - C 級 (60)：繼續努力！
   * - D 級 (30)：再試下啦！
   */
  static compareArticulation(
    speechText: string,
    targetText: string
  ): { isMatch: boolean; grade: 'A' | 'B' | 'C' | 'D'; matchRate: number; score: number; feedback: string } {
    const s = SpeechService.cleanText(speechText);
    const t = SpeechService.cleanText(targetText);

    if (!s || !t) {
      return { isMatch: false, grade: 'D', matchRate: 0, score: 0, feedback: '再試下啦！' };
    }

    // Exact match
    if (s === t) {
      return { isMatch: true, grade: 'A', matchRate: 100, score: 100, feedback: '完全正確！' };
    }

    // Cantonese homophone exact match (e.g. 識西瓜 -> 食西瓜)
    const sHomo = SpeechService.normalizeHomophones(s);
    const tHomo = SpeechService.normalizeHomophones(t);
    if (sHomo === tHomo) {
      return { isMatch: true, grade: 'A', matchRate: 100, score: 100, feedback: '完全正確！' };
    }

    // Target contained inside a fluent phrase (e.g., "婆婆喺度食西瓜" for "食西瓜")
    if ((s.includes(t) || sHomo.includes(tHomo)) && s.length <= t.length + 10) {
      return { isMatch: true, grade: 'A', matchRate: 100, score: 100, feedback: '完全正確！' };
    }

    // Compute character overlap ratio & Levenshtein similarity on homophone-normalized strings
    const tChars = Array.from(tHomo);
    const sChars = Array.from(sHomo);

    const remaining = [...sChars];
    let matchedCount = 0;
    for (const ch of tChars) {
      const idx = remaining.indexOf(ch);
      if (idx !== -1) {
        matchedCount++;
        remaining.splice(idx, 1);
      }
    }
    const recall = matchedCount / tChars.length;
    const precision = matchedCount / sChars.length;
    const f1 = recall + precision > 0 ? (2 * recall * precision) / (recall + precision) : 0;

    // Levenshtein distance
    const dp: number[][] = Array.from({ length: tChars.length + 1 }, () =>
      Array(sChars.length + 1).fill(0)
    );
    for (let i = 0; i <= tChars.length; i++) dp[i][0] = i;
    for (let j = 0; j <= sChars.length; j++) dp[0][j] = j;
    for (let i = 1; i <= tChars.length; i++) {
      for (let j = 1; j <= sChars.length; j++) {
        const cost = tChars[i - 1] === sChars[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      }
    }
    const editDist = dp[tChars.length][sChars.length];
    const editSim = 1 - editDist / Math.max(tChars.length, sChars.length);

    // Favor recall slightly when student speaks extra carrier words (e.g., "佢食...")
    const combined = Math.max(f1, editSim, recall * 0.92);
    const pct = Math.max(0, Math.min(99, Math.round(combined * 100)));

    if (combined >= 0.75 || (tChars.length >= 2 && editDist === 1)) {
      return {
        isMatch: true,
        grade: 'B',
        matchRate: Math.max(75, pct),
        score: 90,
        feedback: '再加油！',
      };
    }
    if (combined >= 0.45 || (tChars.length >= 3 && matchedCount >= 2)) {
      return {
        isMatch: false,
        grade: 'C',
        matchRate: Math.max(45, Math.min(74, pct)),
        score: 60,
        feedback: '繼續努力！',
      };
    }
    return {
      isMatch: false,
      grade: 'D',
      matchRate: Math.min(44, pct),
      score: 30,
      feedback: '再試下啦！',
    };
  }

  /**
   * Evaluates multiple Web Speech API alternatives, returns the best Cantonese match,
   * and optionally reports if the speech more closely matches another card in the exercise.
   */
  static compareArticulationAlternatives(
    alternatives: string[],
    targetText: string,
    otherWords: string[] = []
  ): {
    isMatch: boolean;
    grade: 'A' | 'B' | 'C' | 'D';
    matchRate: number;
    score: number;
    feedback: string;
    matchedText: string;
    confusedWith?: string;
  } {
    const unique = Array.from(
      new Set(alternatives.map((a) => String(a || '').trim()).filter(Boolean))
    );
    if (unique.length === 0) {
      return {
        isMatch: false,
        grade: 'D',
        matchRate: 0,
        score: 0,
        feedback: '再試下啦！',
        matchedText: '',
      };
    }

    let best = {
      ...SpeechService.compareArticulation(unique[0], targetText),
      matchedText: unique[0],
    };

    for (let i = 1; i < unique.length; i++) {
      const candidate = unique[i];
      const res = SpeechService.compareArticulation(candidate, targetText);
      if (
        res.matchRate > best.matchRate ||
        (res.matchRate === best.matchRate && res.score > best.score)
      ) {
        best = { ...res, matchedText: candidate };
      }
      if (best.matchRate === 100) break;
    }

    // Check if the utterance closely matches a different card in the same exercise
    let confusedWith: string | undefined;
    if (!best.isMatch && otherWords.length > 0) {
      const cleanTarget = SpeechService.cleanText(targetText);
      let bestOtherRate = 74;
      for (const word of otherWords) {
        if (!word || SpeechService.cleanText(word) === cleanTarget) continue;
        for (const cand of unique) {
          const otherRes = SpeechService.compareArticulation(cand, word);
          if (otherRes.matchRate > bestOtherRate && otherRes.matchRate > best.matchRate + 15) {
            bestOtherRate = otherRes.matchRate;
            confusedWith = word;
          }
        }
      }
    }

    return { ...best, confusedWith };
  }

  static startRecognition(
    onResult: (fullText: string, isFinal: boolean, alternatives: string[]) => void,
    onEnd: () => void,
    onError: (error: any) => void,
    options?: { continuous?: boolean }
  ) {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      onError(new Error('not-supported'));
      return;
    }

    if (SpeechService.recognition) {
      try {
        SpeechService.recognition.onresult = null;
        SpeechService.recognition.onend = null;
        SpeechService.recognition.onerror = null;
        SpeechService.recognition.onstart = null;
        SpeechService.recognition.stop();
      } catch (e) {
        console.warn('Error stopping previous recognition:', e);
      }
      SpeechService.recognition = null;
    }

    try {
      SpeechService.recognition = new SpeechRecognition();
      SpeechService.recognition.lang = 'zh-HK';
      SpeechService.recognition.interimResults = true;
      SpeechService.recognition.maxAlternatives = 5;
      SpeechService.recognition.continuous = options?.continuous ?? true;

      let committedFinal = '';

      SpeechService.recognition.onresult = (event: any) => {
        let interimTranscript = '';
        let newlyFinal = '';
        const latestAlternatives: string[] = [];

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const res = event.results[i];
          if (res.isFinal) {
            newlyFinal += res[0].transcript;
            for (let j = 0; j < res.length; j++) {
              const txt = String(res[j]?.transcript || '').trim();
              if (txt) {
                const combined = (committedFinal + txt).trim();
                if (combined && !latestAlternatives.includes(combined)) {
                  latestAlternatives.push(combined);
                }
                if (!latestAlternatives.includes(txt)) {
                  latestAlternatives.push(txt);
                }
              }
            }
          } else {
            interimTranscript += res[0].transcript;
          }
        }

        if (newlyFinal) {
          committedFinal += newlyFinal;
        }

        const fullText = (committedFinal + interimTranscript).trim();
        if (newlyFinal) {
          onResult(
            fullText || committedFinal.trim(),
            true,
            latestAlternatives.length > 0 ? latestAlternatives : [fullText]
          );
        } else if (fullText) {
          onResult(fullText, false, [fullText]);
        }
      };

      SpeechService.recognition.onend = () => {
        onEnd();
      };

      SpeechService.recognition.onerror = (event: any) => {
        onError(event.error || 'unknown-error');
      };

      SpeechService.recognition.start();
    } catch (e) {
      console.error('Failed to start recognition:', e);
      onError(e);
    }
  }

  static stopRecognition() {
    if (SpeechService.recognition) {
      try {
        SpeechService.recognition.stop();
      } catch {
        // ignore
      }
    }
  }

  /**
   * Completely releases microphone, speech recognition, recorder, and AudioContext
   * so the browser mic indicator turns off immediately when leaving the app or lesson.
   */
  static releaseAllMedia() {
    SpeechService.stopSpeaking();
    SpeechService.stopVolumeMonitoring();

    if (SpeechService.recognition) {
      try {
        SpeechService.recognition.onresult = null;
        SpeechService.recognition.onend = null;
        SpeechService.recognition.onerror = null;
        SpeechService.recognition.abort();
      } catch {
        // ignore
      }
      SpeechService.recognition = null;
    }

    if (SpeechService.mediaRecorder) {
      try {
        if (SpeechService.mediaRecorder.state !== 'inactive') {
          SpeechService.mediaRecorder.onstop = null;
          SpeechService.mediaRecorder.onerror = null;
          SpeechService.mediaRecorder.stop();
        }
      } catch {
        // ignore
      }
      SpeechService.mediaRecorder = null;
      SpeechService.recordedChunks = [];
    }

    if (SpeechService.audioStream) {
      try {
        SpeechService.audioStream.getTracks().forEach((track) => track.stop());
      } catch {
        // ignore
      }
      SpeechService.audioStream = null;
    }

    if (SpeechService.audioContext) {
      try {
        SpeechService.audioContext.close().catch(() => {});
      } catch {
        // ignore
      }
      SpeechService.audioContext = null;
      SpeechService.analyser = null;
    }
  }
}
