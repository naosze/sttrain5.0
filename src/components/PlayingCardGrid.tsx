import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check } from 'lucide-react';
import { cn } from '../lib/utils';
import type { ExerciseItem, GameMode } from '../types';

interface PlayingCardGridProps {
  items: ExerciseItem[];
  isReviewMode: boolean;
  mode: GameMode;
  showTextHint: boolean;
  feedback: 'correct' | 'wrong' | null;
  currentTarget: ExerciseItem | null;
  onSelect: (item: ExerciseItem) => void;
}

export const PlayingCardGrid: React.FC<PlayingCardGridProps> = ({
  items,
  isReviewMode,
  mode,
  showTextHint,
  feedback,
  currentTarget,
  onSelect,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 1200, h: 640 });
  const [ratios, setRatios] = useState<Record<string, number>>({});

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ w: rect.width, h: rect.height });
      }
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);

  const layout = useMemo(() => {
    const count = Math.max(1, items.length);
    const boxW = Math.max(240, size.w);
    const boxH = Math.max(200, Math.floor(size.h * 0.95));
    const isPortrait = boxW < boxH * 0.85;

    let cols = 1;
    let rows = 1;

    if (count <= 1) {
      cols = 1;
      rows = 1;
    } else if (count === 2) {
      cols = isPortrait ? 1 : 2;
      rows = isPortrait ? 2 : 1;
    } else if (count === 3) {
      cols = isPortrait ? 1 : 3;
      rows = isPortrait ? 3 : 1;
    } else if (count === 4) {
      cols = 2;
      rows = 2;
    } else if (count <= 6) {
      cols = isPortrait ? 2 : 3;
      rows = isPortrait ? 3 : 2;
    } else {
      const half = Math.ceil(count / 2);
      cols = isPortrait ? 2 : half;
      rows = isPortrait ? half : 2;
    }

    const gap = boxW < 640 ? 10 : rows > 1 ? 14 : 18;
    const maxCellW = Math.max(80, Math.floor((boxW - gap * (cols - 1)) / cols));
    const maxCellH = Math.max(100, Math.floor((boxH - gap * (rows - 1)) / rows));

    const showLabel =
      showTextHint || isReviewMode || (mode === 'expressive' && feedback === 'correct');

    const padX = Math.max(10, Math.min(20, Math.round(maxCellW * 0.04)));
    const padY = Math.max(8, Math.min(18, Math.round(maxCellH * 0.03)));
    const borderPx = maxCellH < 240 ? 3 : 4;

    const labelFontPx = Math.max(
      18,
      Math.min(rows === 1 ? 42 : 32, Math.round(maxCellH * (rows === 1 ? 0.08 : 0.11)))
    );
    const labelReserve = showLabel ? Math.round(labelFontPx * 1.35 + 8) : 0;

    // Image available height when the card uses the FULL row height
    const cardH = maxCellH;
    const imgAvailH = Math.max(40, cardH - padY * 2 - borderPx * 2 - labelReserve);

    // Inspect loaded natural image ratios so we keep clean, distortion-free card widths
    const itemRatios = items.map((it) => {
      if (it.type === 'emoji') return 1;
      const r = ratios[it.id || it.content];
      return r && r > 0 ? r : 1;
    });
    const maxNaturalRatio = Math.max(...itemRatios, 1);

    let cardW = maxCellW;
    if (count === 1) {
      // Single card (Review / Expressive): frame neatly while filling full height
      const targetRatio = Math.max(0.85, Math.min(1.55, maxNaturalRatio));
      cardW = Math.min(maxCellW, Math.round(imgAvailH * targetRatio + padX * 2 + borderPx * 2));
      cardW = Math.max(Math.min(maxCellW, 320), cardW);
    } else {
      // Multi-card (2, 3, 4, 6+): cap ultra-wide cards relative to full height so photos fit cleanly
      const targetRatio = Math.max(0.8, Math.min(1.35, maxNaturalRatio));
      const idealW = Math.round(imgAvailH * targetRatio + padX * 2 + borderPx * 2);
      cardW = Math.min(maxCellW, Math.max(Math.min(maxCellW, 180), idealW));
    }

    const imgAvailW = Math.max(40, cardW - padX * 2 - borderPx * 2);
    const emojiPx = Math.max(44, Math.floor(Math.min(imgAvailW, imgAvailH) * 0.78));

    return {
      cols,
      rows,
      gap,
      cardW,
      cardH,
      padX,
      padY,
      labelFontPx,
      emojiPx,
      borderPx,
    };
  }, [items, size.w, size.h, ratios, showTextHint, isReviewMode, mode, feedback]);

  const handleImgLoad = (key: string, e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      const r = img.naturalWidth / img.naturalHeight;
      setRatios((prev) => {
        if (prev[key] && Math.abs(prev[key] - r) < 0.02) return prev;
        return { ...prev, [key]: r };
      });
    }
  };

  return (
    <div
      ref={containerRef}
      className="flex-1 min-h-0 w-full h-full flex items-center justify-center overflow-hidden"
    >
      <div
        className="grid place-content-center"
        style={{
          gap: `${layout.gap}px`,
          gridTemplateColumns: `repeat(${layout.cols}, ${layout.cardW}px)`,
          gridTemplateRows: `repeat(${layout.rows}, ${layout.cardH}px)`,
        }}
      >
        <AnimatePresence mode="wait">
          {items.map((item, index) => {
            const isCorrectCard =
              !isReviewMode && feedback === 'correct' && item.word === currentTarget?.word;
            const isWrongCard =
              !isReviewMode && feedback === 'wrong' && item.word !== currentTarget?.word;
            const showLabel =
              showTextHint || isReviewMode || (mode === 'expressive' && feedback === 'correct');
            const imgKey = item.id || item.content;

            return (
              <motion.button
                key={`${item.word}-${index}`}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94 }}
                whileHover={!isReviewMode && mode === 'receptive' ? { scale: 1.015 } : {}}
                whileTap={!isReviewMode && mode === 'receptive' ? { scale: 0.985 } : {}}
                onClick={() => !isReviewMode && mode === 'receptive' && onSelect(item)}
                disabled={!!feedback && !isReviewMode}
                style={{
                  width: `${layout.cardW}px`,
                  height: `${layout.cardH}px`,
                  padding: `${layout.padY}px ${layout.padX}px`,
                  borderWidth: `${layout.borderPx}px`,
                }}
                className={cn(
                  'bg-white rounded-3xl flex flex-col items-center justify-between shadow-sm transition-colors relative overflow-hidden',
                  isReviewMode || mode === 'expressive' ? 'cursor-default' : 'cursor-pointer',
                  isCorrectCard
                    ? 'border-green-500 bg-white'
                    : isWrongCard
                    ? 'border-red-200 opacity-50'
                    : 'border-slate-100'
                )}
              >
                {/* Image / Emoji Area - expands to fill 100% of remaining card height */}
                <div className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
                  {item.type === 'emoji' ? (
                    <span
                      className="leading-none select-none flex items-center justify-center"
                      style={{ fontSize: `${layout.emojiPx}px` }}
                    >
                      {item.content}
                    </span>
                  ) : (
                    <img
                      src={item.content}
                      alt={item.word}
                      onLoad={(e) => handleImgLoad(imgKey, e)}
                      className="max-w-full max-h-full w-auto h-auto object-contain select-none"
                      referrerPolicy="no-referrer"
                    />
                  )}

                  {isCorrectCard && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 400, damping: 22 }}
                      className="absolute bottom-2 right-2 w-10 h-10 rounded-full bg-green-500 text-white border-2 border-white shadow-lg flex items-center justify-center"
                    >
                      <Check size={24} strokeWidth={3} />
                    </motion.div>
                  )}
                </div>

                {/* Label Area - compact fixed row so image keeps maximum height */}
                {showLabel && (
                  <span
                    className="shrink-0 font-bold text-slate-700 leading-tight pt-1.5 truncate max-w-full"
                    style={{ fontSize: `${layout.labelFontPx}px` }}
                  >
                    {item.word}
                  </span>
                )}
              </motion.button>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
};
