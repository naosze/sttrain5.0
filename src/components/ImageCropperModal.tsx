import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, RotateCw, Check, X, RefreshCw, Maximize2 } from 'lucide-react';

interface ImageCropperModalProps {
  isOpen: boolean;
  imageSrc: string;
  title?: string;
  allowSkipCrop?: boolean;
  onConfirm: (croppedDataUrl: string) => void;
  onCancel: () => void;
}

type Rect = { x: number; y: number; w: number; h: number }; // normalized 0..1 on rotated canvas

export const ImageCropperModal: React.FC<ImageCropperModalProps> = ({
  isOpen,
  imageSrc,
  title = '裁切圖片',
  allowSkipCrop = true,
  onConfirm,
  onCancel,
}) => {
  const [rotation, setRotation] = useState(0);
  const [rect, setRect] = useState<Rect>({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 });
  const [imgSize, setImgSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    mode: 'new' | 'move' | 'nw' | 'ne' | 'sw' | 'se';
    startX: number;
    startY: number;
    startRect: Rect;
  } | null>(null);

  useEffect(() => {
    if (!isOpen || !imageSrc) return;
    setRotation(0);
    setRect({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 });
    const img = new Image();
    img.onload = () => {
      setLoadedImg(img);
      setImgSize({ w: img.naturalWidth || img.width, h: img.naturalHeight || img.height });
    };
    img.src = imageSrc;
  }, [isOpen, imageSrc]);

  if (!isOpen) return null;

  const isSwapped = Math.abs(rotation % 180) === 90;
  const effW = isSwapped ? imgSize.h : imgSize.w;
  const effH = isSwapped ? imgSize.w : imgSize.h;
  const aspect = effW && effH ? effW / effH : 1;

  const getRelPoint = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return { x: 0, y: 0 };
    const r = el.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (clientY - r.top) / r.height)),
    };
  };

  const handlePointerDown = (
    e: React.PointerEvent,
    mode: 'new' | 'move' | 'nw' | 'ne' | 'sw' | 'se'
  ) => {
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const pt = getRelPoint(e.clientX, e.clientY);
    dragRef.current = {
      mode,
      startX: pt.x,
      startY: pt.y,
      startRect: { ...rect },
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const { mode, startX, startY, startRect } = dragRef.current;
    const pt = getRelPoint(e.clientX, e.clientY);
    const dx = pt.x - startX;
    const dy = pt.y - startY;
    const minSize = 0.05;

    if (mode === 'new') {
      const x = Math.min(startX, pt.x);
      const y = Math.min(startY, pt.y);
      const w = Math.max(minSize, Math.abs(pt.x - startX));
      const h = Math.max(minSize, Math.abs(pt.y - startY));
      setRect({
        x: Math.min(x, 1 - w),
        y: Math.min(y, 1 - h),
        w: Math.min(w, 1),
        h: Math.min(h, 1),
      });
    } else if (mode === 'move') {
      setRect({
        x: Math.min(Math.max(0, startRect.x + dx), 1 - startRect.w),
        y: Math.min(Math.max(0, startRect.y + dy), 1 - startRect.h),
        w: startRect.w,
        h: startRect.h,
      });
    } else {
      let { x, y, w, h } = startRect;
      if (mode.includes('w')) {
        const nx = Math.min(Math.max(0, startRect.x + dx), startRect.x + startRect.w - minSize);
        w = startRect.w + (startRect.x - nx);
        x = nx;
      }
      if (mode.includes('e')) {
        w = Math.min(Math.max(minSize, startRect.w + dx), 1 - startRect.x);
      }
      if (mode.includes('n')) {
        const ny = Math.min(Math.max(0, startRect.y + dy), startRect.y + startRect.h - minSize);
        h = startRect.h + (startRect.y - ny);
        y = ny;
      }
      if (mode.includes('s')) {
        h = Math.min(Math.max(minSize, startRect.h + dy), 1 - startRect.y);
      }
      setRect({ x, y, w, h });
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleConfirm = () => {
    if (!loadedImg || !effW || !effH) {
      onConfirm(imageSrc);
      return;
    }

    // 1. Render rotated full image
    const rotCanvas = document.createElement('canvas');
    rotCanvas.width = effW;
    rotCanvas.height = effH;
    const rCtx = rotCanvas.getContext('2d');
    if (!rCtx) {
      onConfirm(imageSrc);
      return;
    }
    rCtx.translate(effW / 2, effH / 2);
    rCtx.rotate((rotation * Math.PI) / 180);
    rCtx.drawImage(loadedImg, -imgSize.w / 2, -imgSize.h / 2);

    // 2. Crop normalized region & cap max dim at 1024px for crisp output
    const sx = Math.round(rect.x * effW);
    const sy = Math.round(rect.y * effH);
    const sw = Math.max(10, Math.round(rect.w * effW));
    const sh = Math.max(10, Math.round(rect.h * effH));

    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(sw, sh));
    const outW = Math.max(1, Math.round(sw * scale));
    const outH = Math.max(1, Math.round(sh * scale));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const oCtx = outCanvas.getContext('2d');
    if (!oCtx) {
      onConfirm(imageSrc);
      return;
    }
    oCtx.fillStyle = '#FFFFFF';
    oCtx.fillRect(0, 0, outW, outH);
    oCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

    onConfirm(outCanvas.toDataURL('image/jpeg', 0.88));
  };

  return (
    <div className="fixed inset-0 z-[150] bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-50">
          <h3 className="font-bold text-slate-800 text-base">{title}</h3>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-full hover:bg-slate-200 text-slate-500"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-auto bg-slate-900 flex items-center justify-center p-4 min-h-[300px]">
          <div
            ref={containerRef}
            onPointerDown={(e) => handlePointerDown(e, 'new')}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative select-none touch-none cursor-crosshair max-w-full max-h-[58vh]"
            style={{
              aspectRatio: `${aspect}`,
              width: aspect >= 1 ? 'min(100%, 640px)' : 'auto',
              height: aspect < 1 ? 'min(58vh, 520px)' : 'auto',
            }}
          >
            <img
              src={imageSrc}
              alt="Crop target"
              draggable={false}
              className="w-full h-full object-contain pointer-events-none"
              style={{
                transform: `rotate(${rotation}deg)`,
              }}
            />

            {/* Dark outer mask via box-shadow */}
            <div
              onPointerDown={(e) => handlePointerDown(e, 'move')}
              className="absolute border-2 border-emerald-400 cursor-move"
              style={{
                left: `${rect.x * 100}%`,
                top: `${rect.y * 100}%`,
                width: `${rect.w * 100}%`,
                height: `${rect.h * 100}%`,
                boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.55)',
              }}
            >
              {/* Rule-of-thirds guides */}
              <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3">
                {Array.from({ length: 9 }).map((_, i) => (
                  <div key={i} className="border border-white/25" />
                ))}
              </div>
              {/* Corner handles */}
              {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                <div
                  key={corner}
                  onPointerDown={(e) => handlePointerDown(e, corner)}
                  className="absolute w-4 h-4 bg-emerald-400 border-2 border-white rounded-sm"
                  style={{
                    top: corner.includes('n') ? -8 : undefined,
                    bottom: corner.includes('s') ? -8 : undefined,
                    left: corner.includes('w') ? -8 : undefined,
                    right: corner.includes('e') ? -8 : undefined,
                    cursor: `${corner}-resize`,
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setRotation((r) => (r - 90 + 360) % 360)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 flex items-center gap-1"
            >
              <RotateCcw size={14} /> 左轉90°
            </button>
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 flex items-center gap-1"
            >
              <RotateCw size={14} /> 右轉90°
            </button>
            <button
              type="button"
              onClick={() => setRect({ x: 0, y: 0, w: 1, h: 1 })}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 flex items-center gap-1"
            >
              <Maximize2 size={14} /> 全選
            </button>
            <button
              type="button"
              onClick={() => {
                setRotation(0);
                setRect({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 });
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 flex items-center gap-1"
            >
              <RefreshCw size={14} /> 重設
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-1.5 rounded-lg border border-slate-300 text-slate-600 text-sm font-bold hover:bg-slate-50"
            >
              取消
            </button>
            {allowSkipCrop && (
              <button
                type="button"
                onClick={() => onConfirm(imageSrc)}
                className="px-4 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-sm font-bold hover:bg-slate-200"
              >
                用原圖不裁切
              </button>
            )}
            <button
              type="button"
              onClick={handleConfirm}
              className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 flex items-center gap-1"
            >
              <Check size={16} /> 確認裁切
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
