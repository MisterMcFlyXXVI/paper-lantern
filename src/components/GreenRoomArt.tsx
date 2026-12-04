/**
 * Spot illustrations for The Great Green Room theme, in the manner of a
 * mid-century picture book: bold black fountain-pen outlines over flat gouache
 * fills. A night window with a crescent moon and stars, a tiny red balloon, a
 * striped kitten beside a pair of mittens on a line, and a crackling hearth.
 * Decorative only; outlines wobble slightly through the shared #ink-border filter.
 */

const INK = '#161412';
const RED = '#c93e2b';
const GOLD = '#f2b938';
const CREAM = '#faf4e1';
const NIGHT = '#15223b';
const OCHRE = '#c98c36';

function Star({ x, y, r = 2.2, fill = GOLD }: { x: number; y: number; r?: number; fill?: string }) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    return `${(x + Math.cos(a) * rr).toFixed(2)},${(y + Math.sin(a) * rr).toFixed(2)}`;
  }).join(' ');
  return <polygon points={pts} fill={fill} stroke={INK} strokeWidth={0.5} strokeLinejoin="round" />;
}

/** A small night window: indigo sky, crescent moon, stars, a striped curtain and a sill. */
export function MoonWindow({ className = '' }: { className?: string }) {
  return (
    <svg className={`pointer-events-none ${className}`} viewBox="0 0 96 84" fill="none" aria-hidden="true">
      <g filter="url(#ink-border)">
        {/* sky panes */}
        <rect x="14" y="6" width="62" height="62" rx="3" fill={NIGHT} />
        <path d="M14 30 C 30 26, 52 34, 76 28 L 76 6 L 14 6 Z" fill="rgba(70, 100, 170, 0.35)" />
        {/* crescent moon */}
        <path d="M52 16 a 12 12 0 1 0 12 18 a 9.5 9.5 0 1 1 -12 -18 Z" fill={CREAM} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
        <Star x={26} y={18} r={2.6} />
        <Star x={36} y={44} r={1.8} fill={CREAM} />
        <Star x={68} y={52} r={2.2} />
        <Star x={24} y={56} r={1.5} fill={CREAM} />
        {/* frame and glazing bars */}
        <rect x="14" y="6" width="62" height="62" rx="3" stroke={INK} strokeWidth={2.2} />
        <path d="M45 6 V 68 M14 37 H 76" stroke={INK} strokeWidth={1.8} />
        {/* striped curtain on the right, gathered at the sill */}
        <path d="M70 2 C 82 2, 88 4, 92 4 C 90 26, 86 48, 90 70 C 84 72, 78 70, 74 68 C 76 46, 76 22, 70 2 Z" fill="#2c8550" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
        <path d="M76 4 C 80 24, 79 46, 79 69 M84 4 C 84 26, 82 48, 84 71" stroke={GOLD} strokeWidth={2.2} />
        <path d="M76 4 C 80 24, 79 46, 79 69 M84 4 C 84 26, 82 48, 84 71" stroke={INK} strokeWidth={0.5} />
        {/* sill */}
        <path d="M8 68 H 82 L 80 76 H 10 Z" fill={OCHRE} stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
        <path d="M14 72 H 74" stroke="rgba(22, 20, 18, 0.35)" strokeWidth={0.8} />
      </g>
    </svg>
  );
}

/** A tiny red balloon bobbing on a curly string. */
export function RedBalloon({ className = '' }: { className?: string }) {
  return (
    <svg className={`pointer-events-none overflow-visible ${className}`} viewBox="0 0 30 64" fill="none" aria-hidden="true">
      <g className="gr-sway" filter="url(#ink-border)">
        <path d="M15 30 C 13 36, 18 40, 15 46 S 13 56, 16 62" stroke={INK} strokeWidth={1} strokeLinecap="round" />
        <ellipse cx="15" cy="15" rx="11" ry="13" fill={RED} stroke={INK} strokeWidth={1.8} />
        <path d="M8 10 C 9 6, 12 4, 15 4" stroke="rgba(255, 220, 190, 0.75)" strokeWidth={2} strokeLinecap="round" />
        <path d="M13 28 L 15 31 L 17 28 Z" fill={RED} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
      </g>
    </svg>
  );
}

/** A striped kitten curled beside a pair of red mittens drying on a line. */
export function KittenMittens({ className = '' }: { className?: string }) {
  return (
    <svg className={`pointer-events-none ${className}`} viewBox="0 0 120 64" fill="none" aria-hidden="true">
      <g filter="url(#ink-border)" strokeLinejoin="round" strokeLinecap="round">
        {/* line and pegs */}
        <path d="M58 6 C 80 12, 100 12, 118 6" stroke={CREAM} strokeOpacity={0.8} strokeWidth={1.1} />
        {/* mittens */}
        <path d="M72 11 L 82 12 L 82 26 C 82 31, 74 32, 72 28 L 69 24 C 67 21, 70 19, 72 21 Z" fill={RED} stroke={INK} strokeWidth={1.4} />
        <path d="M72 14 H 82" stroke={GOLD} strokeWidth={2} />
        <path d="M94 12 L 104 11 L 106 24 C 106 30, 98 32, 96 28 L 93 23 C 91 20, 94 18, 95 20 Z" fill={RED} stroke={INK} strokeWidth={1.4} />
        <path d="M94 15 H 104" stroke={GOLD} strokeWidth={2} />
        <rect x="75" y="8" width="3" height="6" rx="1" fill={OCHRE} stroke={INK} strokeWidth={0.8} />
        <rect x="98" y="8" width="3" height="6" rx="1" fill={OCHRE} stroke={INK} strokeWidth={0.8} />
        {/* kitten: body, head, ears, striped tail */}
        <path d="M14 60 C 8 50, 14 38, 28 38 C 42 38, 48 50, 44 60 Z" fill={OCHRE} stroke={INK} strokeWidth={1.6} />
        <path d="M44 58 C 56 60, 62 52, 58 44" stroke={INK} strokeWidth={6.5} />
        <path d="M44 58 C 56 60, 62 52, 58 44" stroke={OCHRE} strokeWidth={4.2} />
        <path d="M50 59 l 1 -4 M55 56 l 3 -2 M58 50 l 3 0" stroke={INK} strokeWidth={1.3} />
        <path d="M20 44 l 6 2 M18 50 l 7 1 M34 42 l -2 6 M40 47 l -4 4" stroke={INK} strokeWidth={1.4} />
        <circle cx="22" cy="32" r="10" fill={OCHRE} stroke={INK} strokeWidth={1.6} />
        <path d="M13 27 L 13 17 L 20 23 Z M31 27 L 31 17 L 24 23 Z" fill={OCHRE} stroke={INK} strokeWidth={1.4} />
        <path d="M14.5 25 L 14.5 20 L 18 23 Z M29.5 25 L 29.5 20 L 26 23 Z" fill="#e88e7a" />
        <path d="M17 32 q 2 -2 4 0 M23 32 q 2 -2 4 0" stroke={INK} strokeWidth={1.2} />
        <path d="M21 35.5 l 1 1 l 1 -1" stroke={INK} strokeWidth={1} />
        <path d="M14 35 H 8 M14 37 L 9 39 M30 35 H 36 M30 37 L 35 39" stroke={INK} strokeWidth={0.7} />
        <path d="M18 22 l 1 4 M22 21 v 4 M26 22 l -1 4" stroke={INK} strokeWidth={1.1} />
      </g>
    </svg>
  );
}

/** A little brick hearth with a flickering gouache fire. */
export function Hearth({ className = '' }: { className?: string }) {
  return (
    <svg className={`pointer-events-none ${className}`} viewBox="0 0 80 64" fill="none" aria-hidden="true">
      <ellipse cx="40" cy="50" rx="34" ry="14" fill="rgba(243, 190, 59, 0.22)" filter="url(#wash-bleed)" />
      <g filter="url(#ink-border)" strokeLinejoin="round">
        <path d="M6 62 V 18 H 74 V 62" fill="#a8432c" stroke={INK} strokeWidth={2} />
        <path d="M6 26 H 74 M6 34 H 20 M60 34 H 74 M6 42 H 20 M60 42 H 74 M6 50 H 20 M60 50 H 74 M20 18 V 26 M40 18 V 26 M58 18 V 26 M12 26 V 34 M66 26 V 34 M14 42 V 50 M68 42 V 50"
          stroke="rgba(22, 20, 18, 0.55)" strokeWidth={1} />
        <path d="M2 18 H 78 V 12 H 2 Z" fill={OCHRE} stroke={INK} strokeWidth={1.8} />
        <path d="M20 62 V 42 C 20 30, 60 30, 60 42 V 62 Z" fill="#14110f" stroke={INK} strokeWidth={1.8} />
        <g className="gr-flicker">
          <path d="M28 60 C 24 52, 30 46, 32 40 C 34 46, 36 44, 38 36 C 42 44, 46 46, 46 40 C 52 48, 54 54, 50 60 Z" fill={RED} stroke={INK} strokeWidth={1.2} />
          <path d="M33 60 C 31 55, 35 51, 37 47 C 39 52, 41 52, 43 49 C 46 54, 46 57, 45 60 Z" fill={GOLD} />
        </g>
        <path d="M24 61 L 56 58 M26 58 L 54 61" stroke="#5a3415" strokeWidth={3} strokeLinecap="round" />
      </g>
    </svg>
  );
}
