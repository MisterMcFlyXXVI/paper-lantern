import { useId } from 'react';

/**
 * Loose fountain-pen ink and amber watercolor flourishes (leafy twigs and
 * glowing fireflies) that tie the interface to the app icon. Decorative only.
 */

const INK = 'rgba(226, 196, 150, 0.62)';
const INK_FINE = 'rgba(226, 196, 150, 0.38)';
const LEAF_WASH = 'rgba(146, 156, 88, 0.55)';
const LEAF_WASH_2 = 'rgba(196, 150, 70, 0.45)';

function Firefly({ x, y, r = 1.6, delay = 0 }: { x: number; y: number; r?: number; delay?: number }) {
  return (
    <g className="firefly" style={{ animationDelay: `${delay}s` }}>
      <circle cx={x} cy={y} r={r * 2.6} fill="rgba(255, 196, 92, 0.22)" filter="url(#firefly-glow)" />
      <circle cx={x} cy={y} r={r} fill="#ffe0a0" filter="url(#firefly-glow)" />
    </g>
  );
}

function Leaf({ d, wash }: { d: string; wash: string }) {
  return (
    <>
      <path d={d} fill={wash} filter="url(#wash-bleed)" />
      <path d={d} fill="none" stroke={INK} strokeWidth={0.9} strokeLinejoin="round" />
    </>
  );
}

/** A loose ink swash under the title that ends in a small leafy twig, with fireflies. */
export function TitleFlourish({ className = '' }: { className?: string }) {
  return (
    <svg className={`pointer-events-none ${className}`} viewBox="0 0 240 34" fill="none" aria-hidden="true" preserveAspectRatio="xMinYMid meet">
      <g filter="url(#ink-border)" strokeLinecap="round">
        <path d="M3 17 C 38 25, 86 9, 136 15 S 186 22, 204 13" stroke={INK} strokeWidth={1.3} />
        <path d="M14 19.5 C 52 24, 98 13, 150 17.5" stroke={INK_FINE} strokeWidth={0.7} />
        <path d="M200 14 C 207 10, 212 6, 216 -1" stroke={INK} strokeWidth={1.1} />
        <path d="M207 9 C 212 9, 218 12, 222 16" stroke={INK} strokeWidth={0.8} />
      </g>
      <Leaf d="M212 4 C 217 -1, 225 -1, 228 2 C 224 7, 217 8, 212 4 Z" wash={LEAF_WASH} />
      <Leaf d="M219 13 C 225 11, 232 14, 233 18 C 227 20, 222 18, 219 13 Z" wash={LEAF_WASH_2} />
      <Leaf d="M206 10 C 202 5, 203 -1, 206 -3 C 210 2, 210 7, 206 10 Z" wash={LEAF_WASH} />
      <Firefly x={186} y={4} r={1.5} />
      <Firefly x={232} y={27} r={1.3} delay={1.1} />
      <Firefly x={170} y={27} r={1.1} delay={2.3} />
    </svg>
  );
}

/** A curling twig with leaves and fireflies for card corners. */
export function TwigFlourish({ className = '', flip = false }: { className?: string; flip?: boolean }) {
  const glowId = `twig-glow-${useId().replace(/:/g, '')}`;
  return (
    <svg
      className={`pointer-events-none ${className}`}
      viewBox="0 0 130 70"
      fill="none"
      aria-hidden="true"
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
    >
      {/* soft amber watercolor bloom behind the twig, like lantern light */}
      <defs>
        <radialGradient id={glowId}>
          <stop offset="0%" stopColor="rgb(255, 196, 110)" stopOpacity={0.34} />
          <stop offset="60%" stopColor="rgb(240, 160, 70)" stopOpacity={0.12} />
          <stop offset="100%" stopColor="rgb(240, 160, 70)" stopOpacity={0} />
        </radialGradient>
      </defs>
      <ellipse cx="84" cy="30" rx="40" ry="26" fill={`url(#${glowId})`} filter="url(#wash-bleed)" />
      <g filter="url(#ink-border)" strokeLinecap="round">
        <path d="M128 8 C 112 12, 96 22, 84 34 S 62 54, 44 58" stroke={INK} strokeWidth={1.25} />
        <path d="M100 19 C 104 28, 104 36, 100 44" stroke={INK} strokeWidth={0.9} />
        <path d="M76 41 C 70 36, 64 34, 58 35" stroke={INK} strokeWidth={0.85} />
        <path d="M44 58 C 38 60, 33 58, 30 54" stroke={INK_FINE} strokeWidth={0.8} />
      </g>
      <Leaf d="M100 44 C 92 46, 88 54, 90 60 C 98 58, 102 51, 100 44 Z" wash={LEAF_WASH} />
      <Leaf d="M58 35 C 52 30, 44 30, 40 33 C 44 39, 52 39, 58 35 Z" wash={LEAF_WASH_2} />
      <Leaf d="M114 13 C 112 5, 116 -1, 121 -2 C 123 5, 120 11, 114 13 Z" wash={LEAF_WASH} />
      <Leaf d="M86 31 C 80 25, 81 18, 85 15 C 90 20, 90 27, 86 31 Z" wash={LEAF_WASH_2} />
      <Firefly x={70} y={14} r={1.6} />
      <Firefly x={48} y={22} r={1.2} delay={0.9} />
      <Firefly x={116} y={52} r={1.4} delay={1.8} />
      <Firefly x={24} y={44} r={1} delay={2.6} />
    </svg>
  );
}

/** A slightly wavering hand-ruled ink line, used as a divider. */
export function InkRule({ className = '' }: { className?: string }) {
  return (
    <svg className={`pointer-events-none block h-[6px] w-full ${className}`} viewBox="0 0 400 6" preserveAspectRatio="none" fill="none" aria-hidden="true">
      <g filter="url(#ink-border)">
        <path d="M2 3.4 C 70 2.2, 140 4.4, 210 3.1 S 340 2.4, 398 3.6" stroke={INK_FINE} strokeWidth={1} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
      </g>
    </svg>
  );
}
