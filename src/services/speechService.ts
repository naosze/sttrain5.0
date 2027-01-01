/**
 * SpeechService handles browser-native Cantonese Text-to-Speech (TTS),
 * Web Speech API recognition, and local multi-tier articulation scoring.
 * 100% static-compatible: no server or API key required.
 */

export class SpeechService {
  private static recognition: any = null;
  private static audioStream: MediaStream | null = null;
  private static audioContext: AudioContext | null = null;
  private static analyser: AnalyserNode | null = null;
  private static animationFrame: number | null = null;

  private static getPreferredCantoneseVoice(): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !window.speechSynthesis) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;

    const exact = voices.find((v) => v.lang.toLowerCase() === 'zh-hk');
    if (exact) return exact;
    const yue = voices.find((v) => v.lang.toLowerCase().includes('yue'));
    if (yue) return yue;
    const hkName = voices.find((v) => /hong kong|cantonese|sinji|tracy|hanhan|粵語|廣東話/i.test(v.name));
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

  static async prepareMicrophone(): Promise<boolean> {
    const stream = await SpeechService.getMicrophoneStream();
    return !!stream;
  }

  /**
   * Local Cantonese text-similarity articulation scorer (no AI API required).
   * Preserves the exact requested tiered feedback:
   * - 100分：完全正確！
   * - 90分：再加油！
   * - 60分：繼續努力！
   * - 30分：再試下啦！
   */
  static compareArticulation(
    speechText: string,
    targetText: string
  ): { isMatch: boolean; score: number; feedback: string } {
    const clean = (s: string) =>
      s
        .replace(/[，。！？、；：「」『』（）()【】\[\]\s.,!?;:'"~～…]/g, '')
        .toLowerCase();

    const s = clean(speechText);
    const t = clean(targetText);

    if (!s || !t) {
      return { isMatch: false, score: 0, feedback: '再試下啦！' };
    }

    // Exact match
    if (s === t) {
      return { isMatch: true, score: 100, feedback: '完全正確！' };
    }

    // Target contained inside a longer fluent phrase (e.g., "佢喺度食飯" for "食飯")
    if (s.includes(t) && s.length <= t.length + 4) {
      return { isMatch: true, score: 100, feedback: '完全正確！' };
    }

    // Compute character overlap ratio & Levenshtein similarity
    const tChars = Array.from(t);
    const sChars = Array.from(s);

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

    const combined = Math.max(f1, editSim);

    if (combined >= 0.78 || (tChars.length >= 2 && editDist === 1)) {
      return { isMatch: true, score: 90, feedback: '再加油！' };
    }
    if (combined >= 0.45 || (tChars.length >= 3 && matchedCount >= 2)) {
      return { isMatch: false, score: 60, feedback: '繼續努力！' };
    }
    return { isMatch: false, score: 30, feedback: '再試下啦！' };
  }

  static startRecognition(
    onResult: (result: string, isFinal: boolean) => void,
    onEnd: () => void,
    onError: (error: any) => void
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
      SpeechService.recognition.maxAlternatives = 1;
      SpeechService.recognition.continuous = false;

      SpeechService.recognition.onresult = (event: any) => {
        let interimTranscript = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }

        if (finalTranscript) {
          onResult(finalTranscript, true);
        } else if (interimTranscript) {
          onResult(interimTranscript, false);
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
}
