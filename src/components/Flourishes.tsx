import { useId } from 'react';

/**
 * Hand-drawn woodland flourishes in fountain-pen ink and watercolor wash: a title
 * swash with a leafy twig, ivy, fern fronds, tiny mushrooms and glowing fireflies.
 * Colors come from CSS variables (--flourish-ink, --leaf-wash, ...) so they follow
 * the Sunlit / Twilight theme. Decorative only.
 */

const ink = { stroke: 'var(--flourish-ink)' };
const inkFine = { stroke: 'var(--flourish-ink-fine)' };

function Firefly({ x, y, r = 1.6, delay = 0 }: { x: number; y: number; r?: number; delay?: number }) {
  return (
    <g className="firefly" style={{ animationDelay: `${delay}s` }}>
      <circle cx={x} cy={y} r={r * 2.8} style={{ fill: 'var(--glow)' }} opacity={0.22} filter="url(#firefly-glow)" />
      <circle cx={x} cy={y} r={r} fill="#ffe3a6" filter="url(#firefly-glow)" />
    </g>
  );
}

/** A watercolor-washed shape with a pen outline. */
function Washed({ d, wash, width = 0.9 }: { d: string; wash: string; width?: number }) {
  return (
    <>
      <path d={d} style={{ fill: `var(${wash})` }} filter="url(#wash-bleed)" />
      <path d={d} fill="none" style={ink} strokeWidth={width} strokeLinejoin="round" />
    </>
  );
}

/** A loose ink swash under the title that ends in a small leafy twig, with fireflies. */
export function TitleFlourish({ className = '' }: { className?: string }) {
  return (
    <svg className={`pointer-events-none ${className}`} viewBox="0 0 240 34" fill="none" aria-hidden="true" preserveAspectRatio="xMinYMid meet">
      <g filter="url(#ink-border)" strokeLinecap="round">
        <path d="M3 17 C 38 25, 86 9, 136 15 S 186 22, 204 13" style={ink} strokeWidth={1.3} />
        <path d="M14 19.5 C 52 24, 98 13, 150 17.5" style={inkFine} strokeWidth={0.7} />
        <path d="M200 14 C 207 10, 212 6, 216 -1" style={ink} strokeWidth={1.1} />
        <path d="M207 9 C 212 9, 218 12, 222 16" style={ink} strokeWidth={0.8} />
      </g>
      <Washed d="M212 4 C 217 -1, 225 -1, 228 2 C 224 7, 217 8, 212 4 Z" wash="--leaf-wash" />
      <Washed d="M219 13 C 225 11, 232 14, 233 18 C 227 20, 222 18, 219 13 Z" wash="--leaf-wash-2" />
      <Washed d="M206 10 C 202 5, 203 -1, 206 -3 C 210 2, 210 7, 206 10 Z" wash="--leaf-wash" />
      <Firefly x={186} y={4} r={1.5} />
      <Firefly x={232} y={27} r={1.3} delay={1.1} />
      <Firefly x={170} y={27} r={1.1} delay={2.3} />
    </svg>
  );
}

/** Ivy trailing along a corner, heart-shaped leaves, a lantern-light bloom and fireflies. */
export function IvyFlourish({ className = '' }: { className?: string }) {
  const glowId = `ivy-glow-${useId().replace(/:/g, '')}`;
  // A heart-shaped ivy leaf hanging from (x, y), scaled by s.
  const leaf = (x: number, y: number, s: number) =>
    `M${x} ${y} c ${-4 * s} ${-3 * s}, ${-8 * s} ${s}, ${-6 * s} ${5 * s} c ${s} ${3 * s}, ${4 * s} ${5 * s}, ${6 * s} ${7 * s} c ${2 * s} ${-2 * s}, ${5 * s} ${-4 * s}, ${6 * s} ${-7 * s} c ${2 * s} ${-4 * s}, ${-2 * s} ${-8 * s}, ${-6 * s} ${-5 * s} Z`;
  return (
    <svg className={`pointer-events-none ${className}`} viewBox="0 0 140 70" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id={glowId}>
          <stop offset="0%" style={{ stopColor: 'var(--glow)' }} stopOpacity={0.3} />
          <stop offset="65%" style={{ stopColor: 'var(--glow)' }} stopOpacity={0.08} />
          <stop offset="100%" style={{ stopColor: 'var(--glow)' }} stopOpacity={0} />
        </radialGradient>
      </defs>
      <ellipse cx="82" cy="28" rx="44" ry="26" fill={`url(#${glowId})`} filter="url(#wash-bleed)" />
      <g filter="url(#ink-border)" strokeLinecap="round" fill="none">
        <path d="M138 6 C 120 6, 106 16, 94 26 S 66 46, 46 48 S 18 44, 8 52" style={ink} strokeWidth={1.2} />
        <path d="M112 12 C 114 18, 112 24, 108 28" style={ink} strokeWidth={0.8} />
        <path d="M80 36 C 78 42, 74 46, 68 48" style={ink} strokeWidth={0.8} />
        <path d="M44 48 C 40 42, 34 40, 28 42" style={inkFine} strokeWidth={0.8} />
        <path d="M100 20 c 3 -3 7 -4 10 -2 M60 47 c -2 3 -2 7 1 9" style={inkFine} strokeWidth={0.7} />
      </g>
      <Washed d={leaf(108, 28, 1.1)} wash="--leaf-wash" />
      <Washed d={leaf(70, 47, 1)} wash="--leaf-wash-2" />
      <Washed d={leaf(30, 41, 0.9)} wash="--leaf-wash" />
      <Washed d={leaf(126, 7, 0.8)} wash="--leaf-wash-2" />
      <Washed d={leaf(90, 30, 0.75)} wash="--leaf-wash" />
      <Firefly x={66} y={14} r={1.6} />
      <Firefly x={40} y={26} r={1.2} delay={0.9} />
      <Firefly x={120} y={44} r={1.4} delay={1.8} />
      <Firefly x={16} y={36} r={1} delay={2.6} />
    </svg>
  );
}

/** Two fern fronds and a pair of tiny terracotta-capped mushrooms, for a bottom corner. */
export function FernMushroomFlourish({ className = '' }: { className?: string }) {
  // A fern frond: a curved stem with paired leaflets shrinking toward the tip.
  const frond = (x0: number, y0: number, len: number, lean: number) => {
    const out: string[] = [];
    for (let i = 1; i <= 7; i++) {
      const t = i / 8;
      const x = x0 + lean * len * t * t;
      const y = y0 - len * t;
      const w = (1 - t) * 9 + 2;
      out.push(`M${x} ${y} q ${-w * 0.6} ${-1.5} ${-w} ${-4}`, `M${x} ${y} q ${w * 0.6} ${-1.5} ${w} ${-4}`);
    }
    return { stem: `M${x0} ${y0} Q ${x0 + lean * len * 0.3} ${y0 - len * 0.6}, ${x0 + lean * len} ${y0 - len}`, leaves: out.join(' ') };
  };
  const f1 = frond(30, 58, 50, 0.35);
  const f2 = frond(16, 58, 36, -0.45);
  return (
    <svg className={`pointer-events-none ${className}`} viewBox="0 0 110 60" fill="none" aria-hidden="true">
      <path d={`${f1.leaves} ${f2.leaves}`} style={{ stroke: 'var(--leaf-wash)' }} strokeWidth={3} strokeLinecap="round" filter="url(#wash-bleed)" />
      <g filter="url(#ink-border)" strokeLinecap="round" fill="none">
        <path d={f1.stem} style={ink} strokeWidth={1.1} />
        <path d={f1.leaves} style={inkFine} strokeWidth={0.75} />
        <path d={f2.stem} style={ink} strokeWidth={1} />
        <path d={f2.leaves} style={inkFine} strokeWidth={0.7} />
        <path d="M2 58.5 C 30 56, 70 59, 108 57" style={inkFine} strokeWidth={0.8} />
      </g>
      {/* mushrooms */}
      <Washed d="M62 58 C 62 52, 63 48, 64 46 L 68 46 C 69 48, 70 52, 70 58 Z" wash="--leaf-wash-2" width={0.8} />
      <Washed d="M56 47 C 57 40, 64 36, 66 36 C 70 36, 77 40, 78 47 C 72 48, 62 48, 56 47 Z" wash="--berry-wash" />
      <circle cx="62" cy="42" r="1.1" fill="rgba(255, 244, 224, 0.85)" />
      <circle cx="69" cy="40" r="1.3" fill="rgba(255, 244, 224, 0.85)" />
      <circle cx="74" cy="44" r="0.9" fill="rgba(255, 244, 224, 0.85)" />
      <Washed d="M83 58 C 83 54, 84 52, 85 51 L 88 51 C 89 52, 89 55, 89 58 Z" wash="--leaf-wash-2" width={0.7} />
      <Washed d="M79 52 C 80 47, 84 45, 86 45 C 89 45, 93 47, 94 52 C 90 53, 83 53, 79 52 Z" wash="--berry-wash" width={0.8} />
      <circle cx="85" cy="48.5" r="0.9" fill="rgba(255, 244, 224, 0.85)" />
      <Firefly x={98} y={34} r={1.3} delay={0.6} />
      <Firefly x={48} y={18} r={1.1} delay={2} />
    </svg>
  );
}

/** A slightly wavering hand-ruled ink line, used as a divider. */
export function InkRule({ className = '' }: { className?: string }) {
  return (
    <svg className={`pointer-events-none block h-[6px] w-full ${className}`} viewBox="0 0 400 6" preserveAspectRatio="none" fill="none" aria-hidden="true">
      <g filter="url(#ink-border)">
        <path d="M2 3.4 C 70 2.2, 140 4.4, 210 3.1 S 340 2.4, 398 3.6" style={inkFine} strokeWidth={1} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** Hand-drawn grain lines along the front edge of a shelf plank (varies by `seed`). */
export function PlankInk({ seed = 0 }: { seed?: number }) {
  const o = (seed * 37) % 60;
  return (
    <svg className="plank-ink" viewBox="0 0 400 14" preserveAspectRatio="none" fill="none" aria-hidden="true">
      <g filter="url(#ink-border)" strokeLinecap="round" style={{ stroke: 'rgba(70, 42, 18, 0.32)' }}>
        <path d={`M${4 + o} 4 C ${80 + o} 2.5, ${150 + o} 5.5, ${230 + o} 4 S ${330} 3, 396 4.5`} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <path d={`M2 9 C 60 10.5, ${120 + o} 7.5, ${200 + o / 2} 9 S 300 10.5, ${370 - o / 3} 8.5`} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
        <path d={`M${150 + o * 2} 6.5 c 10 -2 22 -2 30 1 c -8 2 -20 2 -30 -1 z`} strokeWidth={0.7} vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  );
}
