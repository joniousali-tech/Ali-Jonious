import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

export type PrismShapeId = 'diamond' | 'star' | 'hex' | 'pyramid' | 'orbit';

interface ShapeDef {
  id: PrismShapeId;
  labelFa: string;
  labelEn: string;
}

const SHAPES: ShapeDef[] = [
  { id: 'diamond', labelFa: 'الماس', labelEn: 'Diamond' },
  { id: 'star', labelFa: 'ستاره منشوری', labelEn: 'Star Prism' },
  { id: 'hex', labelFa: 'شش‌ضلعی', labelEn: 'Hex Core' },
  { id: 'pyramid', labelFa: 'هرم کریستال', labelEn: 'Crystal' },
  { id: 'orbit', labelFa: 'مدار کوانتوم', labelEn: 'Orbit' },
];

const PARTICLES = [
  { x: -102, y: -64, size: 5, dur: 4.2, delay: 0 },
  { x: 108, y: -52, size: 4, dur: 5.1, delay: 0.4 },
  { x: -116, y: 28, size: 3.5, dur: 4.8, delay: 0.9 },
  { x: 112, y: 44, size: 5, dur: 4.5, delay: 0.2 },
  { x: -58, y: 106, size: 4, dur: 5.4, delay: 0.7 },
  { x: 64, y: -104, size: 4.5, dur: 4.9, delay: 1.1 },
  { x: 0, y: 118, size: 3.5, dur: 4.1, delay: 0.5 },
  { x: -74, y: -96, size: 3, dur: 5.7, delay: 1.3 },
];

export const KineticPrismStage: React.FC<{ isFa: boolean }> = ({ isFa }) => {
  const prefersReduced = useReducedMotion();
  const [shapeIndex, setShapeIndex] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);
  const [autoCycle, setAutoCycle] = useState(true);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [pulseKey, setPulseKey] = useState(0);

  const activeShape = SHAPES[shapeIndex];

  useEffect(() => {
    if (!autoCycle || prefersReduced) return;
    const timer = window.setInterval(() => {
      setShapeIndex((prev) => (prev + 1) % SHAPES.length);
      setPulseKey((k) => k + 1);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [autoCycle, prefersReduced]);

  const handleSelectShape = (idx: number) => {
    setAutoCycle(false);
    setShapeIndex(idx);
    setPulseKey((k) => k + 1);
  };

  const handleCycleClick = () => {
    setShapeIndex((prev) => (prev + 1) % SHAPES.length);
    setPulseKey((k) => k + 1);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-ny * 14).toFixed(2)),
      ry: Number((nx * 14).toFixed(2)),
    });
  };

  const renderCrystalSvg = (shape: PrismShapeId) => {
    switch (shape) {
      case 'diamond':
        return (
          <svg viewBox="0 0 180 180" className="w-40 h-40 sm:w-44 sm:h-44 drop-shadow-2xl" fill="none">
            <defs>
              <linearGradient id="prismFillMain" x1="20%" y1="10%" x2="80%" y2="90%">
                <stop offset="0%" stopColor="rgba(var(--accent-rgb), 0.92)" />
                <stop offset="50%" stopColor="rgba(var(--accent-rgb), 0.55)" />
                <stop offset="100%" stopColor="var(--accent-red-deep)" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id="prismFacetGlass" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.68" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.06" />
              </linearGradient>
            </defs>
            {/* Outer diamond facet */}
            <polygon
              points="90,14 152,72 90,166 28,72"
              fill="url(#prismFillMain)"
              stroke="rgba(255,255,255,0.6)"
              strokeWidth="1.5"
            />
            {/* Top specular crown facets */}
            <polygon points="90,14 122,72 90,82 58,72" fill="url(#prismFacetGlass)" />
            <polygon points="90,14 152,72 122,72" fill="rgba(255,255,255,0.22)" />
            <polygon points="90,14 28,72 58,72" fill="rgba(255,255,255,0.34)" />
            {/* Lower crystal facets */}
            <polygon points="58,72 90,82 90,166" fill="rgba(255,255,255,0.12)" />
            <polygon points="122,72 90,82 90,166" fill="rgba(0,0,0,0.18)" />
            <line x1="28" y1="72" x2="152" y2="72" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" />
            <line x1="90" y1="14" x2="90" y2="166" stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
          </svg>
        );

      case 'star':
        return (
          <svg viewBox="0 0 180 180" className="w-40 h-40 sm:w-44 sm:h-44 drop-shadow-2xl" fill="none">
            <defs>
              <linearGradient id="starGrad" x1="15%" y1="15%" x2="85%" y2="85%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.7" />
                <stop offset="38%" stopColor="var(--accent-red)" stopOpacity="0.92" />
                <stop offset="100%" stopColor="var(--accent-red-deep)" stopOpacity="0.95" />
              </linearGradient>
            </defs>
            {/* Rotating dual-blade star prism */}
            <polygon
              points="90,12 110,70 168,90 110,110 90,168 70,110 12,90 70,70"
              fill="url(#starGrad)"
              stroke="rgba(255,255,255,0.65)"
              strokeWidth="1.5"
            />
            <polygon
              points="90,34 104,76 146,90 104,104 90,146 76,104 34,90 76,76"
              fill="rgba(255,255,255,0.22)"
              stroke="rgba(255,255,255,0.5)"
              strokeWidth="1"
            />
            <circle cx="90" cy="90" r="14" fill="#FFFFFF" fillOpacity="0.88" />
            <circle cx="90" cy="90" r="7" fill="var(--accent-red)" />
          </svg>
        );

      case 'hex':
        return (
          <svg viewBox="0 0 180 180" className="w-40 h-40 sm:w-44 sm:h-44 drop-shadow-2xl" fill="none">
            <defs>
              <linearGradient id="hexGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="rgba(var(--accent-rgb), 0.9)" />
                <stop offset="100%" stopColor="var(--accent-red-deep)" stopOpacity="0.95" />
              </linearGradient>
            </defs>
            <polygon
              points="90,16 154,53 154,127 90,164 26,127 26,53"
              fill="url(#hexGrad)"
              stroke="rgba(255,255,255,0.58)"
              strokeWidth="1.6"
            />
            <polygon
              points="90,38 135,64 135,116 90,142 45,116 45,64"
              fill="rgba(255,255,255,0.18)"
              stroke="rgba(255,255,255,0.65)"
              strokeWidth="1.2"
            />
            <line x1="90" y1="16" x2="90" y2="164" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
            <line x1="26" y1="53" x2="154" y2="127" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
            <line x1="154" y1="53" x2="26" y2="127" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
            <polygon points="90,62 114,76 114,104 90,118 66,104 66,76" fill="rgba(255,255,255,0.75)" />
          </svg>
        );

      case 'pyramid':
        return (
          <svg viewBox="0 0 180 180" className="w-40 h-40 sm:w-44 sm:h-44 drop-shadow-2xl" fill="none">
            <defs>
              <linearGradient id="pyrGradA" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="rgba(var(--accent-rgb), 0.94)" />
                <stop offset="100%" stopColor="var(--accent-red-deep)" stopOpacity="0.95" />
              </linearGradient>
            </defs>
            {/* Interlocking dual tetrahedron crystal */}
            <polygon
              points="90,16 156,128 24,128"
              fill="url(#pyrGradA)"
              stroke="rgba(255,255,255,0.65)"
              strokeWidth="1.5"
            />
            <polygon
              points="90,164 148,60 32,60"
              fill="rgba(255,255,255,0.2)"
              stroke="rgba(255,255,255,0.55)"
              strokeWidth="1.3"
            />
            <polygon points="90,16 90,128 24,128" fill="rgba(255,255,255,0.22)" />
            <circle cx="90" cy="92" r="11" fill="#FFFFFF" fillOpacity="0.86" />
          </svg>
        );

      case 'orbit':
        return (
          <svg viewBox="0 0 180 180" className="w-40 h-40 sm:w-44 sm:h-44 drop-shadow-2xl" fill="none">
            <defs>
              <radialGradient id="coreOrbGrad" cx="35%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
                <stop offset="45%" stopColor="var(--accent-red)" stopOpacity="0.95" />
                <stop offset="100%" stopColor="var(--accent-red-deep)" stopOpacity="1" />
              </radialGradient>
            </defs>
            <ellipse
              cx="90"
              cy="90"
              rx="74"
              ry="30"
              transform="rotate(-28 90 90)"
              stroke="rgba(255,255,255,0.75)"
              strokeWidth="2"
            />
            <ellipse
              cx="90"
              cy="90"
              rx="74"
              ry="30"
              transform="rotate(28 90 90)"
              stroke="rgba(var(--accent-rgb), 0.85)"
              strokeWidth="2.2"
            />
            <ellipse
              cx="90"
              cy="90"
              rx="66"
              ry="24"
              transform="rotate(90 90 90)"
              stroke="rgba(255,255,255,0.45)"
              strokeWidth="1.5"
              strokeDasharray="8 6"
            />
            <circle cx="90" cy="90" r="28" fill="url(#coreOrbGrad)" />
            <circle cx="80" cy="80" r="8" fill="#FFFFFF" fillOpacity="0.55" />
          </svg>
        );
    }
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
      className="h-full min-h-[340px] rounded-2xl overflow-hidden hepo-card relative group flex flex-col justify-between select-none"
      style={{
        boxShadow: '0 24px 52px -22px rgba(var(--accent-rgb), 0.44)',
      }}
    >
      {/* Subtle Studio Architectural Backdrop Layer */}
      {!imgFailed && (
        <img
          src="/src/assets/images/hero_crimson_atelier_1796634887124.jpg"
          alt="HEPORANAZI kinetic crystal backdrop"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover opacity-25 dark:opacity-18 scale-105 transition-transform duration-700 group-hover:scale-110"
        />
      )}

      {/* Theme-Reactive Radial Stage Lighting */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 44%, rgba(var(--accent-rgb), 0.24) 0%, rgba(var(--accent-rgb), 0.06) 46%, transparent 78%)',
        }}
      />

      {/* Top Subtle Caption Bar */}
      <div className="relative z-10 px-4 pt-3.5 flex items-center justify-between text-[11px]">
        <span className="font-semibold tracking-wide" style={{ color: 'var(--accent-red)' }}>
          {isFa ? activeShape.labelFa : activeShape.labelEn}
        </span>
        <button
          type="button"
          onClick={() => setAutoCycle((v) => !v)}
          className="px-2 py-0.5 rounded border hepo-border hepo-card text-[10px] hepo-text-muted hover:text-[var(--text-primary)] transition-colors"
        >
          {autoCycle ? (isFa ? 'تغییر خودکار' : 'Auto Morph') : isFa ? 'ثابت' : 'Locked'}
        </button>
      </div>

      {/* Central Levitating 3D Crystal Sculpture Stage */}
      <div
        onClick={handleCycleClick}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleCycleClick();
          }
        }}
        aria-label={isFa ? 'تغییر شکل الماس معلق' : 'Cycle suspended prism shape'}
        className="relative z-10 flex-1 flex items-center justify-center cursor-pointer py-4"
        style={{
          transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Expanding Shockwave Halo when Shape Morphs */}
        <AnimatePresence mode="popLayout">
          <motion.div
            key={`wave-${pulseKey}`}
            initial={prefersReduced ? false : { scale: 0.55, opacity: 0.7 }}
            animate={{ scale: 1.55, opacity: 0 }}
            transition={{ duration: 1.1, ease: 'easeOut' }}
            className="pointer-events-none absolute w-48 h-48 rounded-full border-2"
            style={{ borderColor: 'rgba(var(--accent-rgb), 0.45)' }}
          />
        </AnimatePresence>

        {/* Outer Rotating Orbital Gyroscope Rings */}
        <div className="pointer-events-none absolute w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
          <svg viewBox="0 0 260 260" className="w-full h-full hepo-orbit-slow" fill="none">
            <circle
              cx="130"
              cy="130"
              r="118"
              stroke="rgba(var(--accent-rgb), 0.32)"
              strokeWidth="1.2"
              strokeDasharray="16 12"
            />
            <circle cx="130" cy="12" r="4" style={{ fill: 'var(--accent-red)' }} />
            <circle cx="248" cy="130" r="3" fill="rgba(var(--accent-rgb), 0.55)" />
          </svg>

          <svg
            viewBox="0 0 200 200"
            className="absolute w-[74%] h-[74%] hepo-orbit-reverse"
            fill="none"
          >
            <circle
              cx="100"
              cy="100"
              r="90"
              stroke="rgba(var(--accent-rgb), 0.4)"
              strokeWidth="1.25"
              strokeDasharray="36 20"
            />
            <circle cx="100" cy="10" r="3.5" style={{ fill: 'var(--accent-red)' }} />
          </svg>
        </div>

        {/* Luminous Orbiting Energy Particles */}
        {!prefersReduced &&
          PARTICLES.map((p, idx) => (
            <motion.span
              key={idx}
              aria-hidden="true"
              className="pointer-events-none absolute rounded-full"
              style={{
                width: p.size,
                height: p.size,
                backgroundColor: 'var(--accent-red)',
                boxShadow: '0 0 12px rgba(var(--accent-rgb), 0.85)',
              }}
              animate={{
                x: [p.x, p.x * 0.85, p.x],
                y: [p.y - 8, p.y + 10, p.y - 8],
                opacity: [0.35, 0.95, 0.35],
                scale: [0.85, 1.25, 0.85],
              }}
              transition={{
                duration: p.dur,
                delay: p.delay,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            />
          ))}

        {/* Levitating Morphing Crystal Core */}
        <motion.div
          animate={
            prefersReduced
              ? undefined
              : {
                  y: [0, -14, 0],
                  rotateZ: [0, 2.5, -2.5, 0],
                }
          }
          transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut' }}
          className="relative flex flex-col items-center justify-center"
        >
          {/* Radiant Core Glow Behind Gem */}
          <div
            className="pointer-events-none absolute w-36 h-36 rounded-full blur-2xl hepo-pulse-opacity"
            style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.42)' }}
          />

          <AnimatePresence mode="wait">
            <motion.div
              key={activeShape.id}
              initial={
                prefersReduced
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.72, rotateY: -48 }
              }
              animate={{ opacity: 1, scale: 1, rotateY: 0 }}
              exit={
                prefersReduced
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.75, rotateY: 48 }
              }
              transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10"
            >
              {renderCrystalSvg(activeShape.id)}
            </motion.div>
          </AnimatePresence>

          {/* Ground Suspension Shadow Ellipse */}
          <motion.div
            animate={
              prefersReduced
                ? undefined
                : { scaleX: [0.82, 1.05, 0.82], opacity: [0.22, 0.42, 0.22] }
            }
            transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut' }}
            className="mt-2 w-24 h-3 rounded-full blur-sm"
            style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.55)' }}
          />
        </motion.div>
      </div>

      {/* Interactive Shape Selector Dock */}
      <div className="relative z-10 px-3 pb-3.5 pt-1 flex items-center justify-center gap-1.5 flex-wrap">
        {SHAPES.map((s, idx) => {
          const isActive = idx === shapeIndex;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => handleSelectShape(idx)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-all ${
                isActive
                  ? 'text-white border-transparent'
                  : 'hepo-card hepo-text-muted hover:text-[var(--text-primary)]'
              }`}
              style={
                isActive
                  ? {
                      background: 'linear-gradient(135deg, var(--accent-red), var(--accent-red-deep))',
                      boxShadow: '0 4px 14px -4px rgba(var(--accent-rgb), 0.65)',
                    }
                  : undefined
              }
            >
              {isFa ? s.labelFa : s.labelEn}
            </button>
          );
        })}
      </div>
    </div>
  );
};
