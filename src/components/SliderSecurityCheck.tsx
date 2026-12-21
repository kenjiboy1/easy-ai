import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, RefreshCw } from 'lucide-react';

export interface SecurityCheckCopy {
  title: string;
  verifiedTitle: string;
  instruction: string;
  verifiedMessage: string;
  retryMessage: string;
  cantDoPuzzle: string;
  useSliderInstead: string;
  refreshAria: string;
  sliderAria: string;
  altPromptPrefix: string;
  altPlaceholder: string;
  altVerifyButton: string;
  altWrongError: string;
}

interface SliderSecurityCheckProps {
  copy: SecurityCheckCopy;
  resetTrigger: number;
  verified: boolean;
  onVerifyChange: (verified: boolean) => void;
}

interface PuzzleGeometry {
  targetX: number;
  targetY: number;
  pieceSize: number;
  tabRadius: number;
  topSign: number;
  rightSign: number;
  bottomSign: number;
  leftSign: number;
}

const LOGICAL_WIDTH = 360;
const LOGICAL_HEIGHT = 152;
const KNOB_WIDTH = 48;
const SNAP_TOLERANCE_PX = 6;
const MAX_MISSES_BEFORE_REGEN = 3;

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function tracePuzzlePath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  r: number,
  signs: { top: number; right: number; bottom: number; left: number }
) {
  const corner = 5;
  ctx.beginPath();
  ctx.moveTo(x + corner, y);

  // Top edge
  if (signs.top !== 0) {
    const midX = x + size / 2;
    ctx.lineTo(midX - r, y);
    ctx.bezierCurveTo(
      midX - r,
      y + signs.top * r * 1.45,
      midX + r,
      y + signs.top * r * 1.45,
      midX + r,
      y
    );
  }
  ctx.lineTo(x + size - corner, y);
  ctx.quadraticCurveTo(x + size, y, x + size, y + corner);

  // Right edge
  if (signs.right !== 0) {
    const midY = y + size / 2;
    ctx.lineTo(x + size, midY - r);
    ctx.bezierCurveTo(
      x + size + signs.right * r * 1.45,
      midY - r,
      x + size + signs.right * r * 1.45,
      midY + r,
      x + size,
      midY + r
    );
  }
  ctx.lineTo(x + size, y + size - corner);
  ctx.quadraticCurveTo(x + size, y + size, x + size - corner, y + size);

  // Bottom edge
  if (signs.bottom !== 0) {
    const midX = x + size / 2;
    ctx.lineTo(midX + r, y + size);
    ctx.bezierCurveTo(
      midX + r,
      y + size + signs.bottom * r * 1.45,
      midX - r,
      y + size + signs.bottom * r * 1.45,
      midX - r,
      y + size
    );
  }
  ctx.lineTo(x + corner, y + size);
  ctx.quadraticCurveTo(x, y + size, x, y + size - corner);

  // Left edge
  if (signs.left !== 0) {
    const midY = y + size / 2;
    ctx.lineTo(x, midY + r);
    ctx.bezierCurveTo(
      x + signs.left * r * 1.45,
      midY + r,
      x + signs.left * r * 1.45,
      midY - r,
      x,
      midY - r
    );
  }
  ctx.lineTo(x, y + corner);
  ctx.quadraticCurveTo(x, y, x + corner, y);
  ctx.closePath();
}

function drawAbstractArtwork(ctx: CanvasRenderingContext2D, seed: number) {
  const rand = createSeededRandom(seed);

  // Deep matte cobalt/indigo gradient base matching EasyAI palette
  const bgGrad = ctx.createLinearGradient(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  bgGrad.addColorStop(0, '#0C1638');
  bgGrad.addColorStop(0.5, '#132866');
  bgGrad.addColorStop(1, '#1A1F4A');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Soft translucent geometric circles
  const circlePalette = [
    'rgba(37, 99, 235, 0.34)',
    'rgba(59, 130, 246, 0.24)',
    'rgba(99, 102, 241, 0.22)',
    'rgba(14, 116, 144, 0.18)',
    'rgba(15, 23, 42, 0.38)',
    'rgba(139, 92, 246, 0.18)',
  ];
  for (let i = 0; i < 11; i++) {
    const cx = rand() * LOGICAL_WIDTH;
    const cy = rand() * LOGICAL_HEIGHT;
    const radius = 14 + rand() * 44;
    ctx.fillStyle = circlePalette[Math.floor(rand() * circlePalette.length)];
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Geometric accent blocks
  const rectPalette = [
    'rgba(96, 165, 250, 0.22)',
    'rgba(129, 140, 248, 0.26)',
    'rgba(168, 85, 247, 0.22)',
    'rgba(37, 99, 235, 0.28)',
  ];
  for (let i = 0; i < 7; i++) {
    const rw = 22 + rand() * 58;
    const rh = 10 + rand() * 18;
    const rx = rand() * (LOGICAL_WIDTH - rw);
    const ry = rand() * (LOGICAL_HEIGHT - rh);
    ctx.fillStyle = rectPalette[Math.floor(rand() * rectPalette.length)];
    ctx.fillRect(rx, ry, rw, rh);
  }

  // Sweeping curve lines
  const lineColors = [
    'rgba(147, 197, 253, 0.45)',
    'rgba(191, 219, 254, 0.32)',
    'rgba(56, 189, 248, 0.30)',
  ];
  for (let i = 0; i < 4; i++) {
    const startY = 24 + rand() * (LOGICAL_HEIGHT - 48);
    const endY = 24 + rand() * (LOGICAL_HEIGHT - 48);
    const cp1y = rand() * LOGICAL_HEIGHT;
    const cp2y = rand() * LOGICAL_HEIGHT;
    ctx.strokeStyle = lineColors[i % lineColors.length];
    ctx.lineWidth = 1.15 + rand() * 0.9;
    ctx.beginPath();
    ctx.moveTo(0, startY);
    ctx.bezierCurveTo(
      LOGICAL_WIDTH * 0.33,
      cp1y,
      LOGICAL_WIDTH * 0.66,
      cp2y,
      LOGICAL_WIDTH,
      endY
    );
    ctx.stroke();
  }

  // Subtle organic grain texture
  const imageData = ctx.getImageData(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    const noise = (rand() - 0.5) * 26;
    data[i] = Math.max(0, Math.min(255, data[i] + noise));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise));
  }
  ctx.putImageData(imageData, 0, 0);
}

function createMathChallenge(): { a: number; b: number; answer: number } {
  const a = 3 + Math.floor(Math.random() * 9);
  const b = 2 + Math.floor(Math.random() * 8);
  return { a, b, answer: a + b };
}

export const SliderSecurityCheck: React.FC<SliderSecurityCheckProps> = ({
  copy,
  resetTrigger,
  verified,
  onVerifyChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pieceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const geometryRef = useRef<PuzzleGeometry | null>(null);
  const draggingRef = useRef(false);
  const dragStartClientXRef = useRef(0);
  const dragStartProgressRef = useRef(0);
  const missesRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);
  const lastResetTriggerRef = useRef(resetTrigger);
  const onVerifyChangeRef = useRef(onVerifyChange);
  onVerifyChangeRef.current = onVerifyChange;
  const modeRef = useRef<'slider' | 'math'>('slider');

  const [mode, setMode] = useState<'slider' | 'math'>('slider');
  const [progress, setProgress] = useState(0); // 0..1
  const [trackWidth, setTrackWidth] = useState(312);
  const [status, setStatus] = useState<'idle' | 'dragging' | 'error' | 'verified'>(
    verified ? 'verified' : 'idle'
  );
  const [spinning, setSpinning] = useState(false);

  const [mathChallenge, setMathChallenge] = useState(() => createMathChallenge());
  const [mathInput, setMathInput] = useState('');
  const [mathError, setMathError] = useState<string | null>(null);

  const maxPieceTravel = LOGICAL_WIDTH - 64; // Keeps piece fully inside canvas

  const drawFrame = useCallback((nextProgress: number, nextStatus: 'idle' | 'dragging' | 'error' | 'verified') => {
    const canvas = canvasRef.current;
    const baseCanvas = baseCanvasRef.current;
    const pieceCanvas = pieceCanvasRef.current;
    const geo = geometryRef.current;
    if (!canvas || !baseCanvas || !pieceCanvas || !geo) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(LOGICAL_WIDTH * dpr) || canvas.height !== Math.round(LOGICAL_HEIGHT * dpr)) {
      canvas.width = Math.round(LOGICAL_WIDTH * dpr);
      canvas.height = Math.round(LOGICAL_HEIGHT * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.drawImage(baseCanvas, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const pad = geo.tabRadius * 2 + 4;
    const pieceLogicalX =
      nextStatus === 'verified'
        ? geo.targetX
        : 6 + nextProgress * (maxPieceTravel - 12);

    // Recessed target cutout
    tracePuzzlePath(ctx, geo.targetX, geo.targetY, geo.pieceSize, geo.tabRadius, {
      top: geo.topSign,
      right: geo.rightSign,
      bottom: geo.bottomSign,
      left: geo.leftSign,
    });
    ctx.fillStyle =
      nextStatus === 'verified' ? 'rgba(16, 185, 129, 0.14)' : 'rgba(9, 14, 28, 0.68)';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle =
      nextStatus === 'verified'
        ? 'rgba(52, 211, 153, 0.85)'
        : 'rgba(226, 232, 240, 0.55)';
    ctx.stroke();

    // Draggable puzzle piece with real textured artwork
    ctx.save();
    if (nextStatus !== 'verified') {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 3;
    }
    ctx.drawImage(pieceCanvas, pieceLogicalX - pad, geo.targetY - pad);
    ctx.restore();

    tracePuzzlePath(ctx, pieceLogicalX, geo.targetY, geo.pieceSize, geo.tabRadius, {
      top: geo.topSign,
      right: geo.rightSign,
      bottom: geo.bottomSign,
      left: geo.leftSign,
    });
    ctx.lineWidth = nextStatus === 'verified' ? 1.8 : 1.5;
    ctx.strokeStyle =
      nextStatus === 'verified'
        ? 'rgba(52, 211, 153, 0.95)'
        : nextStatus === 'error'
          ? 'rgba(248, 113, 113, 0.9)'
          : 'rgba(241, 245, 249, 0.88)';
    ctx.stroke();

    ctx.restore();
  }, [maxPieceTravel]);

  const generatePuzzle = useCallback(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    const seed = Math.floor(Math.random() * 0xffffffff);
    const pieceSize = 44;
    const tabRadius = 7;
    const minTargetX = 112;
    const maxTargetX = LOGICAL_WIDTH - pieceSize - 36;
    const targetX = Math.round(minTargetX + Math.random() * (maxTargetX - minTargetX));
    const minTargetY = 26;
    const maxTargetY = LOGICAL_HEIGHT - pieceSize - 24;
    const targetY = Math.round(minTargetY + Math.random() * (maxTargetY - minTargetY));

    const signs = {
      top: Math.random() > 0.5 ? 1 : -1,
      right: 1,
      bottom: Math.random() > 0.5 ? 1 : -1,
      left: 0,
    };

    const geo: PuzzleGeometry = {
      targetX,
      targetY,
      pieceSize,
      tabRadius,
      topSign: signs.top,
      rightSign: signs.right,
      bottomSign: signs.bottom,
      leftSign: signs.left,
    };
    geometryRef.current = geo;

    // Render base artwork once
    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = LOGICAL_WIDTH;
    baseCanvas.height = LOGICAL_HEIGHT;
    const baseCtx = baseCanvas.getContext('2d');
    if (baseCtx) {
      drawAbstractArtwork(baseCtx, seed);
    }
    baseCanvasRef.current = baseCanvas;

    // Extract matching jigsaw slice onto offscreen piece canvas
    const pad = tabRadius * 2 + 4;
    const sliceDim = pieceSize + pad * 2;
    const pieceCanvas = document.createElement('canvas');
    pieceCanvas.width = sliceDim;
    pieceCanvas.height = sliceDim;
    const pieceCtx = pieceCanvas.getContext('2d');
    if (pieceCtx) {
      pieceCtx.save();
      tracePuzzlePath(pieceCtx, pad, pad, pieceSize, tabRadius, signs);
      pieceCtx.clip();
      pieceCtx.drawImage(
        baseCanvas,
        targetX - pad,
        targetY - pad,
        sliceDim,
        sliceDim,
        0,
        0,
        sliceDim,
        sliceDim
      );
      // Slight sheen on the piece so it pops gently from the backdrop
      pieceCtx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      pieceCtx.fillRect(0, 0, sliceDim, sliceDim);
      pieceCtx.restore();
    }
    pieceCanvasRef.current = pieceCanvas;

    missesRef.current = 0;
    setProgress(0);
    setStatus('idle');
    onVerifyChangeRef.current(false);
    drawFrame(0, 'idle');
  }, [drawFrame]);

  const handleRefresh = useCallback(() => {
    setSpinning(true);
    window.setTimeout(() => setSpinning(false), 380);
    if (mode === 'math') {
      setMathChallenge(createMathChallenge());
      setMathInput('');
      setMathError(null);
      setStatus('idle');
      onVerifyChangeRef.current(false);
      return;
    }
    generatePuzzle();
  }, [generatePuzzle, mode]);

  // Keep knob travel synced to the rendered slider track width
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el.clientWidth > 0) setTrackWidth(el.clientWidth);
    };
    updateWidth();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [mode]);

  // Initial puzzle creation when slider mode mounts
  useEffect(() => {
    modeRef.current = mode;
    if (mode === 'slider') {
      generatePuzzle();
    }
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
    };
  }, [mode, generatePuzzle]);

  // Reset strictly when parent increments resetTrigger (e.g., mode switch or failed submit)
  useEffect(() => {
    if (lastResetTriggerRef.current === resetTrigger) return;
    lastResetTriggerRef.current = resetTrigger;
    setMathChallenge(createMathChallenge());
    setMathInput('');
    setMathError(null);
    if (modeRef.current === 'slider') {
      generatePuzzle();
    } else {
      setStatus('idle');
      onVerifyChangeRef.current(false);
    }
  }, [resetTrigger, generatePuzzle]);

  const evaluateDrop = useCallback(
    (finalProgress: number) => {
      const geo = geometryRef.current;
      if (!geo) return;
      const pieceX = 6 + finalProgress * (maxPieceTravel - 12);
      const distance = Math.abs(pieceX - geo.targetX);
      if (distance <= SNAP_TOLERANCE_PX) {
        const exactProgress = (geo.targetX - 6) / (maxPieceTravel - 12);
        setProgress(Math.max(0, Math.min(1, exactProgress)));
        setStatus('verified');
        drawFrame(exactProgress, 'verified');
        onVerifyChangeRef.current(true);
      } else {
        missesRef.current += 1;
        setStatus('error');
        drawFrame(finalProgress, 'error');
        onVerifyChangeRef.current(false);
        if (retryTimerRef.current !== null) {
          window.clearTimeout(retryTimerRef.current);
        }
        retryTimerRef.current = window.setTimeout(() => {
          retryTimerRef.current = null;
          if (missesRef.current >= MAX_MISSES_BEFORE_REGEN) {
            generatePuzzle();
          } else {
            setProgress(0);
            setStatus('idle');
            drawFrame(0, 'idle');
          }
        }, 420);
      }
    },
    [drawFrame, generatePuzzle, maxPieceTravel]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (status === 'verified' || status === 'error') return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    dragStartClientXRef.current = e.clientX;
    dragStartProgressRef.current = progress;
    setStatus('dragging');
    drawFrame(progress, 'dragging');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current || !trackRef.current) return;
    const trackWidth = trackRef.current.getBoundingClientRect().width;
    const usable = Math.max(1, trackWidth - KNOB_WIDTH);
    const delta = (e.clientX - dragStartClientXRef.current) / usable;
    const next = Math.max(0, Math.min(1, dragStartProgressRef.current + delta));
    setProgress(next);
    drawFrame(next, 'dragging');
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }
    evaluateDrop(progress);
  };

  const handleSliderKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (status === 'verified' || status === 'error') return;
    const step = e.shiftKey ? 0.08 : 0.025;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = Math.min(1, progress + step);
      setProgress(next);
      drawFrame(next, 'dragging');
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = Math.max(0, progress - step);
      setProgress(next);
      drawFrame(next, 'dragging');
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      evaluateDrop(progress);
    }
  };

  const handleVerifyMath = () => {
    const parsed = Number(mathInput.trim());
    if (!Number.isFinite(parsed) || mathInput.trim() === '' || parsed !== mathChallenge.answer) {
      setMathError(copy.altWrongError);
      setStatus('error');
      onVerifyChange(false);
      return;
    }
    setMathError(null);
    setStatus('verified');
    onVerifyChange(true);
  };

  const isVerified = status === 'verified' || verified;

  return (
    <div
      className={`rounded-2xl border p-3.5 space-y-3 transition-colors duration-200 ${
        isVerified
          ? 'border-[#10B981]/40 bg-[#16181D]'
          : status === 'error'
            ? 'border-[#EF4444]/40 bg-[#16181D]'
            : 'border-white/[0.08] bg-[#16181D]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
            isVerified ? 'text-[#34D399]' : 'text-[#D1D5DB]'
          }`}
        >
          {isVerified && <Check className="w-3.5 h-3.5" />}
          <span>{isVerified ? copy.verifiedTitle : copy.title}</span>
        </span>
        <button
          type="button"
          onClick={handleRefresh}
          aria-label={copy.refreshAria}
          className="p-1 rounded-lg text-[#8B8F9A] hover:text-[#F4F3EF] hover:bg-white/[0.05] transition-colors cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 transition-transform duration-300 ${
              spinning ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>

      {mode === 'slider' ? (
        <>
          <div className="relative w-full aspect-[360/152] rounded-xl overflow-hidden border border-white/[0.08] bg-[#0C1638] select-none">
            <canvas
              ref={canvasRef}
              className="w-full h-full block"
              aria-hidden="true"
            />
            {isVerified && (
              <div className="absolute inset-0 bg-[#081A14]/75 backdrop-blur-[2px] flex flex-col items-center justify-center gap-1.5 px-4 text-center">
                <span className="w-8 h-8 rounded-full bg-[#10B981]/20 border border-[#34D399]/50 text-[#34D399] inline-flex items-center justify-center">
                  <Check className="w-4 h-4 stroke-[2.5]" />
                </span>
                <p className="text-sm font-semibold text-[#34D399] tracking-tight">
                  {copy.verifiedMessage}
                </p>
              </div>
            )}
          </div>

          <div
            ref={trackRef}
            className="relative h-10 rounded-xl bg-[#1A1D24] border border-white/[0.08] overflow-hidden select-none touch-none"
          >
            <div
              className={`absolute inset-y-0 left-0 pointer-events-none transition-colors duration-200 ${
                isVerified
                  ? 'bg-[#10B981]/18'
                  : status === 'error'
                    ? 'bg-[#EF4444]/18'
                    : 'bg-[#2563EB]/16'
              }`}
              style={{ width: `calc(${progress} * (100% - ${KNOB_WIDTH}px) + ${KNOB_WIDTH}px)` }}
            />
            <button
              type="button"
              role="slider"
              aria-label={copy.sliderAria}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
              disabled={isVerified}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              onKeyDown={handleSliderKeyDown}
              className={`absolute top-0 bottom-0 left-0 w-12 rounded-[10px] inline-flex items-center justify-center text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/50 transition-colors ${
                status !== 'dragging' ? 'transition-[transform,background-color] duration-200' : ''
              } ${
                isVerified
                  ? 'bg-[#10B981] cursor-default'
                  : status === 'error'
                    ? 'bg-[#DC2626] cursor-grab'
                    : 'bg-[#2563EB] hover:bg-[#1D4ED8] cursor-grab active:cursor-grabbing'
              }`}
              style={{
                transform: `translateX(${progress * Math.max(0, trackWidth - KNOB_WIDTH)}px)`,
              }}
            >
              {isVerified ? (
                <Check className="w-4 h-4" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )}
            </button>
          </div>
        </>
      ) : (
        <div className="space-y-2.5">
          <div
            className={`rounded-xl border px-3.5 py-3 flex items-center justify-between gap-3 transition-colors ${
              isVerified
                ? 'border-[#10B981]/40 bg-[#081A14]/70'
                : 'border-white/[0.08] bg-[#16181D]'
            }`}
          >
            <span className={`text-xs ${isVerified ? 'text-[#34D399] font-medium' : 'text-[#C5C7CE]'}`}>
              {isVerified ? (
                copy.verifiedMessage
              ) : (
                <>
                  {copy.altPromptPrefix}{' '}
                  <span className="font-mono-tabular text-sm font-semibold text-[#F4F3EF]">
                    {mathChallenge.a} + {mathChallenge.b} = ?
                  </span>
                </>
              )}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <input
                type="text"
                inputMode="numeric"
                value={mathInput}
                disabled={isVerified}
                onChange={(e) => {
                  setMathInput(e.target.value.replace(/\D/g, '').slice(0, 3));
                  if (mathError) setMathError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleVerifyMath();
                  }
                }}
                placeholder={copy.altPlaceholder}
                className="w-16 px-2.5 py-1.5 rounded-lg border border-white/[0.11] bg-[#111317] text-center font-mono-tabular text-sm text-[#F4F3EF] placeholder:text-[#6B7280] focus:outline-none focus:border-[#2563EB] disabled:opacity-60"
              />
              <button
                type="button"
                disabled={isVerified}
                onClick={handleVerifyMath}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium text-white transition-colors cursor-pointer disabled:cursor-default ${
                  isVerified
                    ? 'bg-[#10B981]'
                    : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
                }`}
              >
                {isVerified ? <Check className="w-3.5 h-3.5" /> : copy.altVerifyButton}
              </button>
            </div>
          </div>
          {mathError && <p className="text-[11px] text-[#F87171]">{mathError}</p>}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 text-[11.5px]">
        <span
          className={
            isVerified
              ? 'text-[#34D399]'
              : status === 'error'
                ? 'text-[#F87171]'
                : 'text-[#8B8F9A]'
          }
        >
          {isVerified
            ? copy.verifiedMessage
            : status === 'error'
              ? copy.retryMessage
              : copy.instruction}
        </span>
        <button
          type="button"
          onClick={() => {
            setMode((prev) => (prev === 'slider' ? 'math' : 'slider'));
            setMathInput('');
            setMathError(null);
            setStatus('idle');
            onVerifyChange(false);
          }}
          className="text-[#8B95A7] hover:text-[#F4F3EF] transition-colors whitespace-nowrap cursor-pointer"
        >
          {mode === 'slider' ? copy.cantDoPuzzle : copy.useSliderInstead}
        </button>
      </div>
    </div>
  );
};
