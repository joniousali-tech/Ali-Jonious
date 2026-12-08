import React from 'react';
import { motion } from 'motion/react';

export const KineticRedBackdrop: React.FC = () => {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Dynamic ambient aura orb synced with active theme accent */}
      <div
        className="absolute -top-32 start-1/4 w-[520px] h-[520px] rounded-full blur-3xl hepo-pulse-opacity"
        style={{
          background:
            'radial-gradient(circle, rgba(var(--accent-rgb), 0.16) 0%, rgba(var(--accent-rgb), 0) 70%)',
        }}
      />

      {/* Precision architectural perspective grid + kinetic bezier ribbons */}
      <svg
        className="w-full h-full opacity-[0.42] dark:opacity-[0.26]"
        viewBox="0 0 1200 680"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <pattern id="hepoGrid" width="48" height="48" patternUnits="userSpaceOnUse">
            <path
              d="M 48 0 L 0 0 0 48"
              stroke="rgba(var(--accent-rgb), 0.14)"
              strokeWidth="1"
            />
          </pattern>
          <radialGradient id="hepoMaskGrad" cx="68%" cy="42%" r="58%">
            <stop offset="0%" stopColor="white" stopOpacity="1" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </radialGradient>
          <mask id="hepoGridMask">
            <rect width="1200" height="680" fill="url(#hepoMaskGrad)" />
          </mask>
        </defs>

        <rect width="1200" height="680" fill="url(#hepoGrid)" mask="url(#hepoGridMask)" />

        <motion.path
          d="M -60 440 C 220 260, 520 560, 860 300 C 1020 180, 1140 240, 1260 150"
          stroke="rgba(var(--accent-rgb), 0.28)"
          strokeWidth="1.9"
          animate={{ y: [0, -14, 0] }}
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.path
          d="M -60 485 C 240 320, 540 600, 890 340 C 1050 225, 1150 280, 1260 205"
          stroke="rgba(var(--accent-rgb), 0.15)"
          strokeWidth="1.35"
          animate={{ y: [0, 11, 0] }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.path
          d="M -60 525 C 280 390, 580 630, 930 390 C 1080 285, 1165 320, 1260 260"
          stroke="rgba(var(--accent-rgb), 0.09)"
          strokeWidth="1"
          strokeDasharray="6 8"
          animate={{ y: [0, -8, 0] }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
        />
      </svg>

      {/* Concentric orbital kinetic rings on hero side */}
      <div className="absolute -top-24 -end-20 w-[440px] h-[440px] flex items-center justify-center opacity-60">
        <svg viewBox="0 0 360 360" className="w-full h-full hepo-orbit-slow" fill="none">
          <circle
            cx="180"
            cy="180"
            r="164"
            stroke="rgba(var(--accent-rgb), 0.25)"
            strokeWidth="1"
            strokeDasharray="10 14"
          />
          <circle cx="180" cy="16" r="4" style={{ fill: 'var(--accent-red)' }} />
          <circle cx="344" cy="180" r="3" fill="rgba(var(--accent-rgb), 0.5)" />
        </svg>

        <svg
          viewBox="0 0 280 280"
          className="absolute w-[72%] h-[72%] hepo-orbit-reverse"
          fill="none"
        >
          <circle
            cx="140"
            cy="140"
            r="122"
            stroke="rgba(var(--accent-rgb), 0.32)"
            strokeWidth="1.25"
            strokeDasharray="40 24"
          />
          <circle cx="140" cy="18" r="3.5" style={{ fill: 'var(--accent-red)' }} />
        </svg>

        <svg
          viewBox="0 0 180 180"
          className="absolute w-[44%] h-[44%] hepo-orbit-slow"
          fill="none"
        >
          <polygon
            points="90,14 166,90 90,166 14,90"
            stroke="rgba(var(--accent-rgb), 0.2)"
            strokeWidth="1"
          />
        </svg>
      </div>
    </div>
  );
};

export const KineticCrimsonEmblem: React.FC<{ size?: number; spinning?: boolean }> = ({
  size = 56,
  spinning = false,
}) => {
  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 64 64"
        className={`w-full h-full ${spinning ? 'hepo-orbit-reverse' : 'hepo-orbit-slow'}`}
        fill="none"
      >
        <circle
          cx="32"
          cy="32"
          r="28"
          stroke="rgba(var(--accent-rgb), 0.3)"
          strokeWidth="1.5"
          strokeDasharray="16 10"
        />
        <circle cx="32" cy="4" r="2.5" style={{ fill: 'var(--accent-red)' }} />
      </svg>
      <motion.svg
        viewBox="0 0 36 36"
        className="absolute w-[56%] h-[56%]"
        fill="none"
        animate={spinning ? { scale: [1, 1.08, 1] } : undefined}
        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
      >
        <polygon
          points="18,3 33,18 18,33 3,18"
          style={{ stroke: 'var(--accent-red)', fill: 'rgba(var(--accent-rgb), 0.14)' }}
          strokeWidth="2"
        />
        <polygon points="18,10 26,18 18,26 10,18" style={{ fill: 'var(--accent-red)' }} />
      </motion.svg>
    </div>
  );
};
