import React, { useEffect, useRef, useState } from 'react';
import { WHEEL_WEDGES } from '../data/wheelWedges';
import { WheelWedge } from '../types/game';
import { soundEngine } from '../utils/sound';

interface SpinningWheelProps {
  canSpin: boolean;
  isSpinning: boolean;
  spinRequestId: number;
  onSpinStart: () => void;
  onSpinComplete: (wedge: WheelWedge) => void;
  activeWedge: WheelWedge | null;
}

const SLICE_COUNT = WHEEL_WEDGES.length;
const SLICE_DEG = 360 / SLICE_COUNT;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function createWedgePath(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y} Z`;
}

export function getWedgeAtRotation(rotationDeg: number): WheelWedge {
  const normalized = ((-rotationDeg % 360) + 360) % 360;
  const index = Math.floor(normalized / SLICE_DEG) % SLICE_COUNT;
  return WHEEL_WEDGES[index];
}

export const SpinningWheel: React.FC<SpinningWheelProps> = ({
  canSpin,
  isSpinning,
  spinRequestId,
  onSpinStart,
  onSpinComplete,
  activeWedge,
}) => {
  const [rotation, setRotation] = useState(7.5);
  const [pointerKick, setPointerKick] = useState(0);

  const rotationRef = useRef(7.5);
  const rafRef = useRef<number | null>(null);
  const lastHandledRequestRef = useRef(0);
  const onSpinCompleteRef = useRef(onSpinComplete);
  onSpinCompleteRef.current = onSpinComplete;

  const startPhysicsSpin = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      const randomDelta = 360 * 2 + Math.random() * 360;
      const nextRot = rotationRef.current + randomDelta;
      rotationRef.current = nextRot;
      setRotation(nextRot);
      const landed = getWedgeAtRotation(nextRot);
      soundEngine.playPegTick(0.6);
      onSpinCompleteRef.current(landed);
      return;
    }

    // Randomized realistic velocity in degrees per frame (~16.6ms)
    let velocity = 16 + Math.random() * 11;
    const friction = 0.986 + Math.random() * 0.004;
    let lastPegIndex = Math.floor((((-rotationRef.current % 360) + 360) % 360) / SLICE_DEG);
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(32, now - lastTime) / 16.667;
      lastTime = now;

      rotationRef.current += velocity * dt;
      velocity *= Math.pow(friction, dt);

      const normalized = ((-rotationRef.current % 360) + 360) % 360;
      const currentPegIndex = Math.floor(normalized / SLICE_DEG);

      if (currentPegIndex !== lastPegIndex) {
        lastPegIndex = currentPegIndex;
        soundEngine.playPegTick(Math.min(1, velocity / 22));
        setPointerKick(Math.min(26, 10 + velocity * 0.9));
      } else {
        setPointerKick((prev) => (prev > 0.4 ? prev * 0.78 : 0));
      }

      // Gentle nudge if slowing right on top of a peg boundary
      const offsetInWedge = normalized % SLICE_DEG;
      if (velocity < 0.2 && (offsetInWedge < 0.8 || offsetInWedge > SLICE_DEG - 0.8)) {
        velocity = 0.22;
      }

      setRotation(rotationRef.current);

      if (velocity > 0.045) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        rafRef.current = null;
        setPointerKick(0);
        const landedWedge = getWedgeAtRotation(rotationRef.current);
        onSpinCompleteRef.current(landedWedge);
      }
    };

    rafRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    if (spinRequestId > 0 && spinRequestId !== lastHandledRequestRef.current) {
      lastHandledRequestRef.current = spinRequestId;
      startPhysicsSpin();
    }
  }, [spinRequestId]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handleWheelClick = () => {
    if (canSpin && !isSpinning) {
      onSpinStart();
    }
  };

  const cx = 220;
  const cy = 220;
  const outerRadius = 202;

  return (
    <div className="relative flex flex-col items-center select-none">
      {/* Top Flapper Pointer */}
      <div
        className="relative z-20 -mb-5 flex flex-col items-center"
        aria-hidden="true"
      >
        <div className="h-3 w-3 rounded-full bg-amber-300 border-2 border-slate-900 shadow" />
        <svg
          width="36"
          height="42"
          viewBox="0 0 36 42"
          className="-mt-1.5 drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)] origin-top transition-transform duration-75"
          style={{ transform: `rotate(-${pointerKick}deg)` }}
        >
          <path
            d="M18 40 L4 8 Q18 2 32 8 Z"
            fill="#F59E0B"
            stroke="#FEF3C7"
            strokeWidth="2"
          />
          <circle cx="18" cy="10" r="3" fill="#0A192F" />
        </svg>
      </div>

      {/* Wheel Frame */}
      <div className="relative w-full max-w-[390px] aspect-square">
        <svg
          viewBox="0 0 440 440"
          className="w-full h-full drop-shadow-[0_20px_36px_rgba(0,0,0,0.55)]"
          role="img"
          aria-label={
            activeWedge
              ? `Wheel of Fortune wheel currently pointing to ${activeWedge.label}`
              : 'Wheel of Fortune spinning wheel'
          }
        >
          {/* Outer Metallic Rim */}
          <circle cx={cx} cy={cy} r={215} fill="#1E293B" stroke="#F59E0B" strokeWidth="4" />
          <circle cx={cx} cy={cy} r={206} fill="#0A192F" />

          {/* Rotating Wheel Group */}
          <g transform={`rotate(${rotation} ${cx} ${cy})`}>
            {WHEEL_WEDGES.map((wedge, index) => {
              const startAngle = index * SLICE_DEG;
              const endAngle = startAngle + SLICE_DEG;
              const midAngle = startAngle + SLICE_DEG / 2;
              const pathD = createWedgePath(cx, cy, outerRadius, startAngle, endAngle);

              const labelPos = polarToCartesian(cx, cy, 134, midAngle);
              const pegPos = polarToCartesian(cx, cy, outerRadius - 3, startAngle);
              const isSpecial = wedge.type !== 'CASH';

              return (
                <g key={wedge.id}>
                  <path
                    d={pathD}
                    fill={wedge.color}
                    stroke="#0A192F"
                    strokeWidth="1.5"
                  />
                  <text
                    x={labelPos.x}
                    y={labelPos.y}
                    fill={wedge.textColor}
                    fontSize={isSpecial ? '10.5' : '14'}
                    fontWeight="800"
                    fontFamily="Outfit, system-ui, sans-serif"
                    textAnchor="middle"
                    dominantBaseline="central"
                    letterSpacing={isSpecial ? '0.06em' : '0.02em'}
                    transform={`rotate(${midAngle - 90} ${labelPos.x} ${labelPos.y})`}
                  >
                    {wedge.shortLabel}
                  </text>
                  <circle
                    cx={pegPos.x}
                    cy={pegPos.y}
                    r="3.2"
                    fill="#F8FAFC"
                    stroke="#334155"
                    strokeWidth="1"
                  />
                </g>
              );
            })}

            {/* Inner Ring Decoration */}
            <circle cx={cx} cy={cy} r={54} fill="#0F172A" stroke="#F59E0B" strokeWidth="3" />
          </g>
        </svg>

        {/* Center Spin Hub Button */}
        <button
          type="button"
          onClick={handleWheelClick}
          disabled={!canSpin || isSpinning}
          aria-label="Spin the wheel"
          className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[92px] h-[92px] rounded-full border-2 flex flex-col items-center justify-center font-display font-extrabold tracking-wider transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A192F] ${
            canSpin && !isSpinning
              ? 'bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 border-amber-100 cursor-pointer shadow-[0_0_24px_rgba(245,158,11,0.45)]'
              : 'bg-slate-800 text-slate-400 border-slate-600 cursor-not-allowed'
          }`}
        >
          <span className="text-base leading-none">{isSpinning ? 'SPIN' : 'SPIN'}</span>
          <span className="text-[10px] font-sans font-semibold tracking-normal opacity-80 mt-1">
            {isSpinning ? 'Rolling...' : canSpin ? 'Space' : 'Locked'}
          </span>
        </button>
      </div>
    </div>
  );
};
