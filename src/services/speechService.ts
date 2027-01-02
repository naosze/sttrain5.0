/**
 * SpeechService handles browser-native Cantonese Text-to-Speech (TTS),
 * Web Speech API recognition (multi-alternative + enhanced homophone/near-sound tolerance),
 * in-browser voice recording/playback (MediaRecorder), and local
 * multi-tier articulation scoring.
 * 100% static-compatible: no server or API key required.
 */

// Common Simplified -> Traditional mappings sometimes returned by zh-HK STT engines
const SIMPLIFIED_TO_TRADITIONAL: Record<string, string> = {
  书: '書', 读: '讀', 听: '聽', 说: '說', 话: '話', 语: '語', 学: '學', 习: '習',
  饭: '飯', 面: '麵', 吃: '食', 喝: '飲', 菜: '菜', 汤: '湯', 饼: '餅', 糖: '糖',
  苹: '蘋', 蕉: '蕉', 橙: '橙', 鱼: '魚', 肉: '肉', 鸡: '雞', 鸭: '鴨', 猪: '豬',
  猫: '貓', 鸟: '鳥', 虾: '蝦', 蟹: '蟹', 龟: '龜', 龙: '龍', 马: '馬', 象: '象',
  车: '車', 飞: '飛', 机: '機', 船: '船', 轮: '輪', 铁: '鐵', 站: '站', 路: '路',
  门: '門', 窗: '窗', 屋: '屋', 房: '房', 厅: '廳', 灯: '燈', 钟: '鐘', 表: '錶',
  笔: '筆', 纸: '紙', 画: '畫', 写: '寫', 剪: '剪', 贴: '貼', 买: '買', 卖: '賣',
  开: '開', 关: '關', 扫: '掃', 洗: '洗', 晾: '晾', 叠: '摺', 煮: '煮', 炒: '炒',
  睡: '瞓', 觉: '覺', 醒: '醒', 笑: '笑', 哭: '喊', 跑: '跑', 跳: '跳', 游: '游',
  唱: '唱', 弹: '彈', 吹: '吹', 拍: '拍', 踢: '踢', 扔: '掉', 捡: '執', 拿: '拎',
  给: '畀', 看: '睇', 找: '搵', 选: '揀', 放: '放', 搬: '搬', 推: '推', 拉: '拉',
  穿: '著', 脱: '除', 梳: '梳', 刷: '刷', 擦: '抹', 澡: '涼', 医: '醫', 院: '院',
  师: '師', 生: '生', 妈: '媽', 爸: '爸', 爷: '爺', 奶: '奶', 哥: '哥', 姐: '姐',
  电: '電', 视: '視', 脑: '腦', 戏: '戲', 球: '波', 伞: '遮',
  袜: '襪', 鞋: '鞋', 裤: '褲', 裙: '裙', 帽: '帽', 眼: '眼', 镜: '鏡', 头: '頭',
  发: '髮', 脸: '面', 牙: '牙', 嘴: '口', 鼻: '鼻', 耳: '耳', 手: '手', 脚: '腳',
  红: '紅', 黄: '黃', 蓝: '藍', 绿: '綠', 黑: '黑', 白: '白', 长: '長', 短: '短',
  高: '高', 矮: '矮', 胖: '肥', 瘦: '瘦', 热: '熱', 冷: '凍', 湿: '濕', 干: '乾',
  开心: '開心', 难过: '唔開心', 饿: '餓', 饱: '飽', 累: '攰', 脏: '污糟', 净: '乾淨',
};

// Expanded HK Cantonese homophone & near-sound equivalence groups frequently swapped by Web Speech API
const CANTONESE_HOMOPHONE_GROUPS: string[] = [
  // Core verbs
  '食識色式熄蝕飾釋適室',
  '彈談痰壇坦灘',
  '唱暢帳漲脹長',
  '睇體替梯提題蹄啼',
  '瞓訓奮份分粉憤婚',
  '飲蔭印任吟陰',
  '跑飽刨泡炮包胞',
  '跳挑條調貼',
  '喊函含涵汗',
  '笑少消燒肖俏',
  '寫舍捨社射斜卸謝',
  '畫劃話華滑挖化',
  '洗細世勢西逝',
  '吹催推翠碎',
  '煮主注住柱珠豬',
  '開害海凱孩',
  '關慣館管觀冠灌',
  '剪展戰站棧錢前',
  '行衡恆亨香',
  '坐座做左佐鎖所',
  '飛非肥肺費吠',
  '游遊由油郵猶尤友有',
  '玩灣彎碗頑還',
  '買賣邁埋咪',
  '畀俾比彼皮避',
  '拎鈴零靈另令凌',
  '攞羅鑼蘿勞老腦',
  '搵穩溫雲運韻暈',
  '揀簡減間感敢',
  '掉調吊釣跳雕',
  '執汁集急級給',
  '撳禁甘金咁禽',
  '冚含函坎',
  '掃蘇素數',
  '抹末襪沒莫',
  '刷殺撒沙煞',
  '摺接節截',
  '疊蝶碟跌',
  '梳蘇疏蔬',
  '沖充蟲重衝',
  '著爵將桌',
  '除廚徐儲垂',
  '拍泊魄白',
  '推梯退腿',
  '拉喇啦蠟',
  '踢剔滴的',
  '爬趴怕播',
  '企期棋旗奇其祈',
  '企起',
  '睇替體',
  '吹垂',
  '捉足粥',
  '打爸',
  '抱寶保報暴',
  '錫色',
  '錫食',
  '咀嘴',
  '瞓訓',
  '叫嬌焦',
  '答搭塔',
  '問聞文蚊',
  '聽廳亭停庭',
  '講港鋼剛',
  '讀毒獨',
  '認應影',
  '記寄技紀',
  '忘忙望亡',
  '怕爸趴',
  '驚京經鏡勁敬競',
  '嬲紐牛扭留流',
  '哭酷谷穀',
  '笑少',
  '嘈曹草操槽',
  '鬧腦惱鬧',
  '幫邦綁',
  '等燈登',
  '停庭亭',
  '走酒奏',
  '入日溢',
  '出畜觸',
  '落樂洛駱絡',
  '上尚傷商',
  '落羅',
  '嚟離黎梨',
  '去佢許區',
  '喺係戲喜起',
  '有友由游',
  '冇母某舞務武',
  '擺敗拜',
  '放況訪',
  '切徹設',
  '炒草吵',
  '煎堅肩',
  '蒸精晶',
  '煲保報',
  '倒到島道導',
  '倒渡',
  '斟針珍真',
  '咬交搞教',
  '吞豚',
  '咳刻',
  '嘔偶歐',
  '跌碟',
  '撞狀',
  '貼帖',
  '剪前',
  '塗徒圖',
  '砌細',
  '數蘇',
  '拆測',
  '整政正證',
  '整証',
  '煮諸',
  '燙湯',
  '洗使',
  '曬晒細',
  '熨通',
  '晾浪',

  // Food & drinks
  '飯犯販翻返番',
  '水誰睡稅垂衰',
  '茶查叉差',
  '湯糖堂躺唐',
  '菜彩採賽塞',
  '餅並柄冰兵',
  '蛋但淡誕',
  '果個過鍋哥',
  '蘋平評瓶憑',
  '蕉焦招朝椒',
  '橙撐呈城誠',
  '瓜寡掛',
  '糖堂湯',
  '奶乃耐',
  '牛偶',
  '豬珠主煮',
  '雞計繼記季',
  '鴨壓',
  '魚余如雨語愉',
  '肉欲玉慾浴',
  '蝦哈夏',
  '蟹鞋孩',
  '麵面棉免勉眠',
  '粉分訓瞓',
  '包胞跑飽',
  '糕高膏告',
  '檸寧凝',
  '檬蒙夢盟',
  '萄桃逃',
  '莓梅媒妹每',
  '芒忙亡',
  '梨離嚟',
  '柚又由油',
  '西細世洗',
  '柿市是事試',
  '豆逗',
  '腐婦父府富',
  '菇姑古鼓估',
  '蘿羅攞',
  '蔔白',
  '蔥充沖',
  '蒜算',
  '薑將漿',
  '鹽嫌嚴',
  '醋措錯',
  '醬將',
  '蜜密',
  '朱珠',
  '克力',
  '薯書樹',
  '條調',
  '漢汗',
  '堡保',
  '雪說',
  '汽氣器',
  '汁執',
  '咖卡家加',
  '啡非飛',

  // Animals
  '貓茅矛毛帽',
  '狗久九救夠構',
  '雀嚼',
  '兔吐圖',
  '羊洋揚陽養樣',
  '熊紅',
  '象像丈仗',
  '獅師思絲私詩',
  '虎夫呼付扶',
  '狼朗浪',
  '狐胡湖糊壺',
  '鹿六陸',
  '猴口厚後侯',
  '蛇斜社射',
  '龜歸規貴',
  '蛙畫娃',
  '蜂風豐峰',
  '蝶疊碟',
  '蟻異義議',
  '鼠書暑',
  '鯊沙',
  '鯨經京',

  // Everyday objects & places
  '波播破婆坡',
  '車斜叉',
  '書舒輸梳鼠',
  '杯卑背貝',
  '碗換玩滿',
  '碟跌疊',
  '筷快塊',
  '匙時市',
  '叉茶查',
  '刀都島',
  '花化畫華',
  '草嘈操曹',
  '樹薯書',
  '屋烏污',
  '床創窗',
  '門文問聞',
  '燈登等',
  '鐘中終鍾',
  '錶表標',
  '筆必畢',
  '紙止子指紫',
  '尺赤',
  '膠交教',
  '擦刷',
  '袋大代帶待',
  '箱香鄉傷',
  '遮者姐',
  '鏡驚京經',
  '梳蘇',
  '牙呀芽',
  '毛貓',
  '巾根斤今金',
  '鞋蟹孩',
  '襪末抹',
  '褲富父',
  '裙群',
  '衫三',
  '帽毛無',
  '琴禽擒勤',
  '鼓古菇',
  '笛敵',
  '船旋',
  '機幾基',
  '巴士',
  '的滴',
  '校教',
  '園原圓員源',
  '院願',
  '場長常',
  '市是事',
  '街佳',
  '路魯露',
  '橋喬',
  '海開害',
  '山刪',
  '沙紗',
  '石食',
  '泥尼',
  '風峰豐蜂',
  '雲運搵穩',
  '雨魚語余',
  '雷類',
  '雪說',
  '星聲升生',
  '月悅越',
  '日溢入',

  // People & body
  '爸巴吧把',
  '媽馬麻嗎',
  '公工功攻',
  '婆坡破波',
  '哥歌割個',
  '姐借斜者',
  '弟第低底',
  '妹每梅媒',
  '叔速宿',
  '姨已以意',
  '師思絲私詩',
  '生聲升星',
  '友有由',
  '頭投透',
  '髮發法',
  '面麵棉',
  '眼晏雁',
  '耳已二',
  '口厚後',
  '鼻比被',
  '手首守',
  '腳覺角',
  '肚到倒',
  '背杯卑',
  '腰要',
  '心深身',

  // Adjectives & states
  '晏眼雁',
  '凍動洞懂',
  '熱業葉',
  '靚令零',
  '大代帶待袋',
  '高膏糕告',
  '矮哎唉',
  '長場腸常詳',
  '短斷段',
  '新身神辛申',
  '舊救究舅九',
  '乾干肝敢',
  '濕失十室',
  '香鄉箱傷',
  '臭秋愁',
  '甜田填',
  '酸孫宣損',
  '苦府富婦父',
  '辣臘拉',
  '鹹咸銜',
  '餓臥我哦',
  '攰櫃貴鬼',
  '快塊筷',
  '慢漫',
  '早做左',
  '遲持池',
  '多躲朵',
  '少笑',
  '紅熊洪',
  '黃皇王',
  '藍蘭男',
  '綠鹿陸',
  '白拍百',
  '黑克刻',
  '圓元園員',
  '方荒',
  '軟遠',
  '硬更',
  '滑畫',
  '尖兼',
  '重蟲沖',
  '輕傾',
  '強牆',
  '弱藥若',
  '叻力歷',
  '乖怪',
  '靜淨証',
  '肥飛非',
  '瘦售受',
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

// Common Cantonese filler particles stripped from spoken sentences when fuzzy matching
const FILLER_REGEX = /[呀啊喔喎啦囉咯嘛呢架嘅㗎嗰哩啲咗過緊]/g;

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

  /**
   * Unlocks iOS/iPadOS Safari SpeechSynthesis inside a direct user tap gesture
   * so later async speech feedback (e.g., right after recognition stops) plays audibly.
   */
  static unlockSpeech() {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.paused) synth.resume();
      const primer = new SpeechSynthesisUtterance('');
      primer.lang = 'zh-HK';
      primer.volume = 0;
      synth.speak(primer);
    } catch {
      // ignore
    }
  }

  static speak(text: string, rate: number = 0.65) {
    if (typeof window === 'undefined' || !window.speechSynthesis || !text.trim()) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.paused) synth.resume();
      if (synth.speaking || synth.pending) {
        synth.cancel();
      }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'zh-HK';
      utterance.rate = rate;
      const voice = SpeechService.getPreferredCantoneseVoice();
      if (voice) {
        utterance.voice = voice;
      }
      synth.speak(utterance);

      // Safari occasionally stalls if speak() follows cancel() immediately
      if (SpeechService.isIOSLike()) {
        window.setTimeout(() => {
          try {
            if (synth.paused) synth.resume();
          } catch {
            // ignore
          }
        }, 60);
      }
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
        if (
          typeof MediaRecorder.isTypeSupported === 'function' &&
          MediaRecorder.isTypeSupported(mime)
        ) {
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

  private static toTraditional(s: string): string {
    return Array.from(s)
      .map((ch) => SIMPLIFIED_TO_TRADITIONAL[ch] || ch)
      .join('');
  }

  private static cleanText(s: string): string {
    const stripped = s
      .replace(/[，。！？、；：「」『』（）()【】\[\]\s.,!?;:'"~～…]/g, '')
      .toLowerCase();
    return SpeechService.toTraditional(stripped);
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

    // 1. Exact match
    if (s === t) {
      return { isMatch: true, grade: 'A', matchRate: 100, score: 100, feedback: '完全正確！' };
    }

    // 2. Cantonese homophone exact match (e.g. 識西瓜 -> 食西瓜, 談琴 -> 彈琴)
    const sHomo = SpeechService.normalizeHomophones(s);
    const tHomo = SpeechService.normalizeHomophones(t);
    if (sHomo === tHomo) {
      return { isMatch: true, grade: 'A', matchRate: 100, score: 100, feedback: '完全正確！' };
    }

    // 3. Target contained inside a fluent phrase (also check with spoken filler particles stripped)
    const sNoFiller = s.replace(FILLER_REGEX, '');
    const sNoFillerHomo = SpeechService.normalizeHomophones(sNoFiller);
    if (
      (s.includes(t) || sHomo.includes(tHomo) || sNoFiller.includes(t) || sNoFillerHomo.includes(tHomo)) &&
      s.length <= t.length + 12
    ) {
      return { isMatch: true, grade: 'A', matchRate: 100, score: 100, feedback: '完全正確！' };
    }

    // 4. Compute similarity on both full homophone text and filler-stripped text
    const scorePair = (a: string, b: string) => {
      if (!a || !b) return { combined: 0, editDist: b.length, matchedCount: 0, recall: 0 };
      const tChars = Array.from(b);
      const sChars = Array.from(a);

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
      const combined = Math.max(f1, editSim, recall * 0.92);
      return { combined, editDist, matchedCount, recall };
    };

    const fullStats = scorePair(sHomo, tHomo);
    const stripStats = scorePair(sNoFillerHomo, tHomo);
    const best = stripStats.combined > fullStats.combined ? stripStats : fullStats;
    const tLen = Array.from(tHomo).length;
    const pct = Math.max(0, Math.min(99, Math.round(best.combined * 100)));

    if (best.combined >= 0.72 || (tLen >= 2 && best.editDist === 1)) {
      return {
        isMatch: true,
        grade: 'B',
        matchRate: Math.max(75, pct),
        score: 90,
        feedback: '再加油！',
      };
    }
    if (best.combined >= 0.42 || (tLen >= 3 && best.matchedCount >= 2)) {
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
