import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { motion } from 'motion/react';
import { X, Loader2, CheckCircle2, AlertCircle, RefreshCw, Camera, Image as ImageIcon } from 'lucide-react';
import { Exercise } from '../types';
import { normalizeImportUrl, normalizeImportedExercise } from '../lib/utils';

interface QRScannerProps {
  onScan: (exercise: Exercise) => void;
  onClose: () => void;
  initialMode?: 'camera' | 'file';
}

export const QRScanner: React.FC<QRScannerProps> = ({ onScan, onClose, initialMode = 'camera' }) => {
  const [error, setError] = useState<string | null>(null);
  const [scanningMode, setScanningMode] = useState<'camera' | 'file'>(initialMode);
  const [downloading, setDownloading] = useState(false);
  const [scannedExercise, setScannedExercise] = useState<Exercise | null>(null);
  const qrCodeInstanceRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const handleDecodedText = async (decodedText: string) => {
    try {
      if (qrCodeInstanceRef.current && qrCodeInstanceRef.current.isScanning) {
        await qrCodeInstanceRef.current.stop();
      }
    } catch (e) {
      console.warn('Scanner stop error:', e);
    }

    const trimmed = decodedText.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      setDownloading(true);
      setError(null);
      try {
        const directUrl = normalizeImportUrl(trimmed);
        const response = await fetch(directUrl);

        if (!response.ok) {
          throw new Error(`伺服器連線失敗 (${response.status})`);
        }

        const json = await response.json();
        const exercise = normalizeImportedExercise(json, 'qr');
        if (isMountedRef.current) setScannedExercise(exercise);
      } catch (err) {
        console.error('Fetch error:', err);
        if (isMountedRef.current) {
          setError('無法直接從該網址讀取 JSON（可能是 CORS 限制）。建議改用 GitHub Raw 連結或直接上傳本機 .json 檔案。');
        }
      } finally {
        if (isMountedRef.current) setDownloading(false);
      }
    } else {
      try {
        const json = JSON.parse(trimmed);
        const exercise = normalizeImportedExercise(json, 'qr');
        onScan(exercise);
      } catch (e) {
        setError('無效的連結或 JSON 內容');
      }
    }
  };

  useEffect(() => {
    let html5QrCode: Html5Qrcode | null = null;
    let isMounted = true;

    if (scanningMode === 'camera' && !scannedExercise && !downloading) {
      const container = document.getElementById('qr-reader');
      if (container) container.innerHTML = '';

      html5QrCode = new Html5Qrcode('qr-reader');
      qrCodeInstanceRef.current = html5QrCode;

      const config = { fps: 10, qrbox: { width: 250, height: 250 } };

      html5QrCode
        .start(
          { facingMode: 'environment' },
          config,
          (decodedText) => {
            if (isMounted) handleDecodedText(decodedText);
          },
          () => {}
        )
        .catch((err) => {
          if (isMounted) {
            console.error('Camera start failed:', err);
            setError('無法啟動相機，請檢查瀏覽器相機權限或改用圖片匯入。');
          }
        });
    }

    const stopCameraSafely = () => {
      if (html5QrCode) {
        if (html5QrCode.isScanning) {
          html5QrCode
            .stop()
            .then(() => {
              try {
                html5QrCode?.clear();
              } catch {
                // ignore
              }
            })
            .catch((err) => console.warn('Scanner stop error:', err));
        }
      }
      // Force-stop any leftover video tracks in the reader container
      const video = document.querySelector('#qr-reader video') as HTMLVideoElement | null;
      if (video && video.srcObject) {
        const stream = video.srcObject as MediaStream;
        stream.getTracks?.().forEach((t) => t.stop());
        video.srcObject = null;
      }
    };

    const onHideOrExit = () => {
      if (document.hidden) stopCameraSafely();
    };
    window.addEventListener('pagehide', stopCameraSafely);
    window.addEventListener('beforeunload', stopCameraSafely);
    document.addEventListener('visibilitychange', onHideOrExit);

    return () => {
      isMounted = false;
      window.removeEventListener('pagehide', stopCameraSafely);
      window.removeEventListener('beforeunload', stopCameraSafely);
      document.removeEventListener('visibilitychange', onHideOrExit);
      stopCameraSafely();
    };
  }, [scanningMode, scannedExercise, downloading]);

  const onFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setDownloading(true);

    try {
      const fileScanner = new Html5Qrcode('qr-reader-hidden');
      const decodedText = await fileScanner.scanFile(file, false);
      fileScanner.clear();
      await handleDecodedText(decodedText);
    } catch (err) {
      console.error('File scan failed:', err);
      setError('圖片中找不到有效的 QR Code，請重試。');
    } finally {
      if (isMountedRef.current) setDownloading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-md w-full bg-white rounded-3xl shadow-xl p-6 text-center space-y-6"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-display font-bold text-slate-800">
          {scanningMode === 'camera' ? '掃描 QR Code' : '圖片 QR 匯入'}
        </h2>
        <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
          <X size={24} />
        </button>
      </div>

      <div className="relative">
        <div id="qr-reader-hidden" className="hidden" />

        {scanningMode === 'camera' && !scannedExercise && !downloading && (
          <div key="camera-view">
            <div
              id="qr-reader"
              className="overflow-hidden rounded-3xl border-4 border-slate-100 shadow-inner min-h-[300px] bg-black"
            />
            <button
              onClick={() => setScanningMode('file')}
              className="mt-4 flex items-center justify-center gap-2 w-full py-3 text-slate-500 font-bold hover:text-primary transition-colors text-sm"
            >
              <ImageIcon size={18} /> 改用圖片匯入
            </button>
          </div>
        )}

        {scanningMode === 'file' && !scannedExercise && !downloading && (
          <div key="file-view">
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-4 border-dashed border-slate-100 rounded-3xl py-20 flex flex-col items-center justify-center gap-4 cursor-pointer hover:border-primary/20 hover:bg-primary/5 transition-all"
            >
              <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center text-slate-400">
                <ImageIcon size={32} />
              </div>
              <div>
                <p className="font-bold text-slate-700">選擇含有 QR Code 的圖片</p>
                <p className="text-xs text-slate-400 mt-1">支援讀取本機 QR Code 截圖</p>
              </div>
            </div>
            <button
              onClick={() => setScanningMode('camera')}
              className="mt-4 flex items-center justify-center gap-2 w-full py-3 text-slate-500 font-bold hover:text-primary transition-colors text-sm"
            >
              <Camera size={18} /> 改用相機掃描
            </button>
          </div>
        )}

        {downloading && (
          <div className="py-20 flex flex-col items-center gap-4">
            <Loader2 className="animate-spin text-primary" size={48} />
            <p className="font-bold text-slate-600">正在處理中...</p>
          </div>
        )}

        {scannedExercise && (
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="py-10 space-y-6">
            <div className="w-20 h-20 bg-secondary/20 rounded-2xl flex items-center justify-center text-secondary mx-auto">
              <CheckCircle2 size={48} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800">識別成功！</h3>
              <p className="text-2xl font-display font-bold text-primary mt-2">{scannedExercise.exerciseName}</p>
              <p className="text-sm text-slate-500 mt-1">{scannedExercise.items.length} 個題目</p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => onScan(scannedExercise)}
                className="flex-1 py-4 bg-primary text-white rounded-2xl font-bold text-lg shadow-lg hover:bg-primary/90 transition-all active:scale-95"
              >
                儲存及開始練習
              </button>
              <button onClick={() => setScannedExercise(null)} className="p-4 bg-slate-100 text-slate-500 rounded-2xl hover:bg-slate-200">
                <RefreshCw size={24} />
              </button>
            </div>
          </motion.div>
        )}

        {error && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-4 bg-red-50 rounded-2xl border border-red-100 flex flex-col items-center gap-3">
            <div className="flex items-center gap-2 text-red-600 font-bold">
              <AlertCircle size={20} />
              <span>辨識失敗</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{error}</p>
            <button onClick={() => { setError(null); setScannedExercise(null); setScanningMode('camera'); }} className="text-xs font-bold text-red-600 underline">
              重新嘗試
            </button>
          </motion.div>
        )}
      </div>

      <input type="file" ref={fileInputRef} onChange={onFileChange} accept="image/*" className="hidden" />

      <p className="text-xs text-slate-400">
        {scanningMode === 'camera' ? '預設使用後置鏡頭，請對準 QR Code' : '請上傳含有 QR Code 的圖片檔案'}
      </p>
    </motion.div>
  );
};
