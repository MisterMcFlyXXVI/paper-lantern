import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { useTheme, type Theme } from '../lib/theme';
import { useSize } from '../lib/useSize';
import { Button } from './ui';

/**
 * The shelf's main actions as hand-made storybook objects instead of pills.
 * Each shape is drawn in SVG at the button's real size (so notches, corners and
 * pointer ends stay crisp at any width) behind an ordinary HTML label, and
 * changes with the room: picture books, brass plaques and ribbons in the Great
 * Green Room; tickets, pennants and a marquee at the circus; trail signposts
 * and an oak-leaf tag in the woods. Touch targets are at least 48px tall.
 */
export type ShapeKind = 'import' | 'scan' | 'booksRead' | 'resume';

type Draw = (w: number, h: number) => ReactNode;
interface Design {
  draw: Draw;
  /** Label color. */
  text: string;
  /** Room for the shape's ends around the label (px). */
  pad: (h: number) => { left: number; right: number };
  tilt?: number;
  /** Extra classes (e.g. a glow). */
  className?: string;
  textShadow?: string;
}

const GR = { ink: '#191714', red: '#c44332', redDark: '#8e2a1e', gold: '#e8ae34', cream: '#f6edd6', moon: '#f8f1dc', brick: '#c44332' };
const CC = { ink: '#181512', red: '#d63a2c', teal: '#1b858f', gold: '#f0b429', ivory: '#fffdf6' };

const f = (n: number) => n.toFixed(1);

/** Rectangle with concave (notched) corners of radius r, inset by o. */
function notchedRect(w: number, h: number, r: number, o: number) {
  const x0 = o, y0 = o, x1 = w - o, y1 = h - o;
  return `M${f(x0 + r)} ${f(y0)} H${f(x1 - r)} A${r} ${r} 0 0 0 ${f(x1)} ${f(y0 + r)} V${f(y1 - r)} A${r} ${r} 0 0 0 ${f(x1 - r)} ${f(y1)} H${f(x0 + r)} A${r} ${r} 0 0 0 ${f(x0)} ${f(y1 - r)} V${f(y0 + r)} A${r} ${r} 0 0 0 ${f(x0 + r)} ${f(y0)} Z`;
}

// ---- The Great Green Room ---------------------------------------------------------

/** A closed red hardcover picture book: spine ridge on the left, page block on the right. */
const grBook: Draw = (w, h) => {
  const pages: string[] = [];
  for (let y = 7; y < h - 6; y += 3) pages.push(`M${f(w - 8)} ${y} H${f(w - 2.5)}`);
  return (
    <>
      <rect x={8} y={4} width={w - 9} height={h - 8} rx={2} fill={GR.cream} stroke={GR.ink} strokeWidth={1.6} />
      <path d={pages.join(' ')} stroke="rgba(25,23,20,0.35)" strokeWidth={0.8} />
      <path d={`M1 3 Q1 1 3 1 H${f(w - 9)} Q${f(w - 7)} 1 ${f(w - 7)} 3 V${f(h - 3)} Q${f(w - 7)} ${f(h - 1)} ${f(w - 9)} ${f(h - 1)} H3 Q1 ${f(h - 1)} 1 ${f(h - 3)} Z`} fill={GR.red} filter="url(#gouache)" />
      <rect x={1} y={1} width={12} height={h - 2} rx={2} fill={GR.redDark} filter="url(#gouache)" />
      <path d={`M3 8 H11 M3 ${f(h - 8)} H11`} stroke={GR.gold} strokeWidth={1.6} />
      <path d={`M13 2 V${f(h - 2)}`} stroke={GR.ink} strokeWidth={1.4} />
      <path d={`M16 5 V${f(h - 5)}`} stroke="rgba(25,23,20,0.25)" strokeWidth={1} />
      <path d={`M1 3 Q1 1 3 1 H${f(w - 9)} Q${f(w - 7)} 1 ${f(w - 7)} 3 V${f(h - 3)} Q${f(w - 7)} ${f(h - 1)} ${f(w - 9)} ${f(h - 1)} H3 Q1 ${f(h - 1)} 1 ${f(h - 3)} Z`} fill="none" stroke={GR.ink} strokeWidth={2} />
    </>
  );
};

/** A warm brass bedside plaque with notched vintage corners and a fine inner rule. */
const grPlaque: Draw = (w, h) => (
  <>
    <path d={notchedRect(w, h, 8, 1)} fill={GR.gold} filter="url(#gouache)" />
    <path d={notchedRect(w, h, 8, 1)} fill="none" stroke={GR.ink} strokeWidth={2} />
    <path d={notchedRect(w, h, 5, 5)} fill="none" stroke="rgba(25,23,20,0.55)" strokeWidth={1} />
    <circle cx={10} cy={h / 2} r={1.6} fill={GR.ink} opacity={0.55} />
    <circle cx={w - 10} cy={h / 2} r={1.6} fill={GR.ink} opacity={0.55} />
  </>
);

/** A hanging ribbon bookmark with a V-notched tail and a little gold tassel. */
const grRibbon: Draw = (w, h) => {
  const body = `M1 1 H${f(w - 1)} V${f(h - 1)} L${f(w / 2)} ${f(h - 9)} L1 ${f(h - 1)} Z`;
  const tx = w - 12;
  return (
    <>
      <path d={body} fill={GR.cream} filter="url(#gouache)" />
      <path d={`M4 5 H${f(w - 4)} M4 ${f(h - 9)} L${f(w / 2)} ${f(h - 15)} L${f(w - 4)} ${f(h - 9)}`} stroke={GR.gold} strokeWidth={1.6} fill="none" opacity={0.9} />
      <path d={body} fill="none" stroke={GR.ink} strokeWidth={2} strokeLinejoin="round" />
      {/* tassel */}
      <path d={`M${f(tx)} ${f(h - 3)} V${f(h + 5)}`} stroke={GR.ink} strokeWidth={1.2} />
      <circle cx={tx} cy={h + 5.5} r={2.2} fill={GR.gold} stroke={GR.ink} strokeWidth={1} />
      <path d={`M${f(tx - 3)} ${f(h + 7)} L${f(tx - 3.6)} ${f(h + 15)} H${f(tx + 3.6)} L${f(tx + 3)} ${f(h + 7)} Z`} fill={GR.gold} stroke={GR.ink} strokeWidth={1} />
      <path d={`M${f(tx - 1.5)} ${f(h + 9)} V${f(h + 14)} M${f(tx + 1.5)} ${f(h + 9)} V${f(h + 14)}`} stroke="rgba(25,23,20,0.5)" strokeWidth={0.7} />
    </>
  );
};

/** A glowing hearth-brick lantern badge: an arched top and double inked borders. */
const grHearth: Draw = (w, h) => {
  const r = Math.min(14, h / 2.6);
  const arch = (o: number, rr: number) =>
    `M${f(o)} ${f(h - o)} V${f(o + rr)} Q${f(o)} ${f(o)} ${f(o + rr)} ${f(o)} H${f(w - o - rr)} Q${f(w - o)} ${f(o)} ${f(w - o)} ${f(o + rr)} V${f(h - o)} Z`;
  const bricks: string[] = [`M3 ${f(h * 0.5)} H${f(w - 3)}`];
  for (let x = 18; x < w - 8; x += 26) bricks.push(`M${x} ${f(h * 0.5)} V${f(h - 3)}`, `M${x + 13} 4 V${f(h * 0.5)}`);
  return (
    <>
      <path d={arch(1, r)} fill={GR.brick} filter="url(#gouache)" />
      <path d={bricks.join(' ')} stroke="rgba(25,23,20,0.22)" strokeWidth={1} />
      <path d={arch(1, r)} fill="none" stroke={GR.ink} strokeWidth={2} />
      <path d={arch(5, r - 3)} fill="none" stroke={GR.ink} strokeWidth={1.2} opacity={0.8} />
    </>
  );
};

// ---- Circus McGurkus ------------------------------------------------------------------

/** A scalloped admission ticket: half-round side notches and a dashed perforation. */
const ccTicket = (fill: string, perf: number): Draw => (w, h) => {
  const r = Math.max(5, h * 0.16);
  const m = h / 2;
  const d = `M2 2 H${f(w - 2)} V${f(m - r)} A${r} ${r} 0 0 0 ${f(w - 2)} ${f(m + r)} V${f(h - 2)} H2 V${f(m + r)} A${r} ${r} 0 0 0 2 ${f(m - r)} Z`;
  const shadow = `M5 5 H${f(w + 1)} V${f(m - r + 3)} A${r} ${r} 0 0 0 ${f(w + 1)} ${f(m + r + 3)} V${f(h + 1)} H5 V${f(m + r + 3)} A${r} ${r} 0 0 0 5 ${f(m - r + 3)} Z`;
  return (
    <>
      <path d={shadow} fill={CC.ink} />
      <path d={d} fill={fill} filter="url(#gouache)" />
      <path d={`M${f(perf)} 6 V${f(h - 6)}`} stroke={CC.ink} strokeWidth={1.3} strokeDasharray="3 3" />
      <path d={`M${f(w - 8)} 7 V${f(h - 7)}`} stroke="rgba(24,21,18,0.35)" strokeWidth={1} strokeDasharray="1.5 3" />
      <path d={d} fill="none" stroke={CC.ink} strokeWidth={2.5} strokeLinejoin="round" />
    </>
  );
};

/** A striped big-top pennant on a little pole with a gold finial. */
const ccPennant: Draw = (w, h) => {
  const p = h * 0.42;
  const d = `M6 2 H${f(w - p)} L${f(w - 1)} ${f(h / 2)} L${f(w - p)} ${f(h - 2)} H6 Z`;
  const stripes: string[] = [];
  for (let x = 4; x < w + h; x += 14) stripes.push(`M${x} ${f(h)} L${f(x + h * 0.5)} 0`);
  return (
    <>
      <path d={`M9 5 H${f(w - p + 3)} L${f(w + 2)} ${f(h / 2 + 3)} L${f(w - p + 3)} ${f(h + 1)} H9 Z`} fill={CC.ink} />
      <clipPath id={`pennant-${Math.round(w)}-${Math.round(h)}`}>
        <path d={d} />
      </clipPath>
      <path d={d} fill={CC.teal} filter="url(#gouache)" />
      <path d={stripes.join(' ')} stroke="rgba(255,253,246,0.28)" strokeWidth={5} clipPath={`url(#pennant-${Math.round(w)}-${Math.round(h)})`} />
      <path d={d} fill="none" stroke={CC.ink} strokeWidth={2.5} strokeLinejoin="round" />
      <path d={`M4 -6 V${f(h + 3)}`} stroke={CC.ink} strokeWidth={3} strokeLinecap="round" />
      <circle cx={4} cy={-7} r={3.2} fill={CC.gold} stroke={CC.ink} strokeWidth={1.4} />
    </>
  );
};

/** A carnival marquee: a gold starburst edge around a red plaque studded with bulbs. */
const ccMarquee: Draw = (w, h) => {
  const t = 5;
  const pts: string[] = [];
  const step = 9;
  const edge = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(2, Math.round(len / step));
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 0.5) / n;
      pts.push(`${f(x0 + (x1 - x0) * a)},${f(y0 + (y1 - y0) * a)}`);
      pts.push(`${f(x0 + (x1 - x0) * b + nx * t)},${f(y0 + (y1 - y0) * b + ny * t)}`);
    }
  };
  edge(t, t, w - t, t, 0, -1);
  edge(w - t, t, w - t, h - t, 1, 0);
  edge(w - t, h - t, t, h - t, 0, 1);
  edge(t, h - t, t, t, -1, 0);
  const bulbs: ReactNode[] = [];
  for (let x = 14; x < w - 10; x += 14) {
    bulbs.push(<circle key={`t${x}`} cx={x} cy={9.5} r={1.5} fill={CC.ivory} stroke={CC.ink} strokeWidth={0.5} />);
    bulbs.push(<circle key={`b${x}`} cx={x} cy={h - 9.5} r={1.5} fill={CC.ivory} stroke={CC.ink} strokeWidth={0.5} />);
  }
  return (
    <>
      <polygon points={pts.join(' ')} fill={CC.ink} transform="translate(3 3)" />
      <polygon points={pts.join(' ')} fill={CC.gold} stroke={CC.ink} strokeWidth={1.6} strokeLinejoin="round" filter="url(#gouache)" />
      <rect x={t + 2} y={t + 2} width={w - 2 * t - 4} height={h - 2 * t - 4} rx={4} fill={CC.red} stroke={CC.ink} strokeWidth={2} filter="url(#gouache)" />
      {bulbs}
    </>
  );
};

// ---- Shire Meadow & Midnight Woods ----------------------------------------------------

/** A carved wooden trail signpost with grain lines, nails and an angled pointer end. */
const woodSign = (dir: 'left' | 'right', dark: boolean): Draw => (w, h) => {
  const p = h * 0.42;
  const d =
    dir === 'right'
      ? `M2 3 L${f(w - p)} 2 L${f(w - 1.5)} ${f(h / 2)} L${f(w - p)} ${f(h - 2)} L2 ${f(h - 3)} Z`
      : `M${f(w - 2)} 3 L${f(p)} 2 L1.5 ${f(h / 2)} L${f(p)} ${f(h - 2)} L${f(w - 2)} ${f(h - 3)} Z`;
  const flatX = dir === 'right' ? 9 : w - 9;
  const fill = dark ? '#6b4a2b' : '#9a6a38';
  return (
    <>
      <path d={d} fill={fill} filter="url(#gouache)" />
      <path d={d} fill={dark ? 'rgba(10,14,8,0.18)' : 'rgba(255,230,180,0.08)'} />
      <path
        d={`M6 ${f(h * 0.3)} C ${f(w * 0.3)} ${f(h * 0.24)}, ${f(w * 0.6)} ${f(h * 0.36)}, ${f(w - 6)} ${f(h * 0.3)} M6 ${f(h * 0.72)} C ${f(w * 0.35)} ${f(h * 0.78)}, ${f(w * 0.65)} ${f(h * 0.66)}, ${f(w - 8)} ${f(h * 0.72)}`}
        stroke="rgba(40,24,10,0.35)"
        strokeWidth={1}
        fill="none"
      />
      <ellipse cx={w * 0.62} cy={h * 0.52} rx={4} ry={1.6} stroke="rgba(40,24,10,0.35)" strokeWidth={0.9} fill="none" />
      <circle cx={flatX} cy={h * 0.32} r={1.4} fill="#2a1a0c" />
      <circle cx={flatX} cy={h * 0.68} r={1.4} fill="#2a1a0c" />
      <path d={d} fill="none" stroke="#3b2614" strokeWidth={1.8} strokeLinejoin="round" />
    </>
  );
};

/** A pressed oak-leaf tag on a string, with a tiny acorn. */
const leafTag = (dark: boolean): Draw => (w, h) => {
  const p = h * 0.36;
  const d = `M${f(p)} 2 H${f(w - 9)} Q${f(w - 1.5)} 2 ${f(w - 1.5)} 9 V${f(h - 9)} Q${f(w - 1.5)} ${f(h - 2)} ${f(w - 9)} ${f(h - 2)} H${f(p)} L1.5 ${f(h / 2)} Z`;
  const veins: string[] = [];
  for (let x = p + 14; x < w - 12; x += 18) veins.push(`M${f(x)} ${f(h - 4)} l 6 -6 M${f(x)} 4 l 6 6`);
  const hx = p * 0.62;
  return (
    <>
      <path d={d} fill={dark ? '#4d6a3a' : '#5f7f45'} filter="url(#gouache)" />
      <path d={veins.join(' ')} stroke="rgba(230,240,200,0.25)" strokeWidth={1} />
      <path d={d} fill="none" stroke={dark ? '#1f2a18' : '#2f3f22'} strokeWidth={1.8} strokeLinejoin="round" />
      <circle cx={hx} cy={h / 2} r={2.8} fill={dark ? '#1b221b' : '#f3ebda'} stroke="#2f3f22" strokeWidth={1.2} />
      {/* string and acorn */}
      <path d={`M${f(hx - 2)} ${f(h / 2)} C -4 ${f(h / 2 - 4)}, -8 ${f(h / 2 + 4)}, -6 ${f(h / 2 + 9)}`} stroke="#7a5a36" strokeWidth={1.1} fill="none" />
      <ellipse cx={-6} cy={h / 2 + 14} rx={3.4} ry={4.4} fill="#b07a3c" stroke="#3b2614" strokeWidth={1} />
      <path d={`M-10 ${f(h / 2 + 11)} Q-6 ${f(h / 2 + 6)} -2 ${f(h / 2 + 11)} Z`} fill="#6b4a2b" stroke="#3b2614" strokeWidth={1} />
    </>
  );
};

const DESIGNS: Partial<Record<Theme, Partial<Record<ShapeKind, Design>>>> = {
  greenroom: {
    import: { draw: grBook, text: 'text-[#f8f1dc]', pad: () => ({ left: 22, right: 18 }) },
    scan: { draw: grPlaque, text: 'text-[#191714]', pad: () => ({ left: 18, right: 18 }) },
    booksRead: { draw: grRibbon, text: 'text-[#191714] -translate-y-[3px]', pad: () => ({ left: 14, right: 22 }) },
    resume: { draw: grHearth, text: 'text-[#f8f1dc]', pad: () => ({ left: 20, right: 20 }), className: 'drop-shadow-[0_0_12px_rgba(232,174,52,0.45)]' },
  },
  circus: {
    import: { draw: ccTicket(CC.red, 41), text: 'text-[#fffdf6] gap-3.5', pad: () => ({ left: 16, right: 18 }), tilt: -1 },
    scan: { draw: ccTicket(CC.gold, 41), text: 'text-[#181512] gap-3.5', pad: () => ({ left: 16, right: 18 }), tilt: 1 },
    booksRead: {
      draw: ccPennant,
      text: 'text-[#fffdf6]',
      pad: (h) => ({ left: 16, right: h * 0.42 + 8 }),
      textShadow: '1px 1px 0 #181512, -1px 1px 0 #181512, 1px -1px 0 #181512, -1px -1px 0 #181512',
    },
    resume: { draw: ccMarquee, text: 'text-[#fffdf6]', pad: () => ({ left: 22, right: 22 }) },
  },
  sunlit: {
    import: { draw: woodSign('left', false), text: 'text-[#faf4e6]', pad: (h) => ({ left: h * 0.42 + 6, right: 16 }), textShadow: '0 1px 0 rgba(40,24,10,0.6)' },
    scan: { draw: woodSign('right', false), text: 'text-[#faf4e6]', pad: (h) => ({ left: 16, right: h * 0.42 + 6 }), textShadow: '0 1px 0 rgba(40,24,10,0.6)' },
    booksRead: { draw: leafTag(false), text: 'text-[#faf4e6]', pad: (h) => ({ left: h * 0.36 + 6, right: 14 }), textShadow: '0 1px 0 rgba(30,40,20,0.5)' },
  },
  twilight: {
    import: { draw: woodSign('left', true), text: 'text-[#f6e6c6]', pad: (h) => ({ left: h * 0.42 + 6, right: 16 }), textShadow: '0 1px 0 rgba(0,0,0,0.6)' },
    scan: { draw: woodSign('right', true), text: 'text-[#f6e6c6]', pad: (h) => ({ left: 16, right: h * 0.42 + 6 }), textShadow: '0 1px 0 rgba(0,0,0,0.6)' },
    booksRead: { draw: leafTag(true), text: 'text-[#f1e8d6]', pad: (h) => ({ left: h * 0.36 + 6, right: 14 }), textShadow: '0 1px 0 rgba(0,0,0,0.5)' },
  },
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  kind: ShapeKind;
  icon?: ReactNode;
  /** Pill style to fall back on in rooms that have no shape for this action. */
  fallback?: 'primary' | 'accent' | 'soft';
};

export function ShapedButton({ kind, icon, fallback = 'soft', className = '', children, style, ...rest }: Props) {
  const theme = useTheme();
  const design = DESIGNS[theme]?.[kind];
  const [ref, { w, h }] = useSize<HTMLButtonElement>();
  if (!design) {
    return (
      <Button variant={fallback} icon={icon} className={`!min-h-12 ${className}`} style={style} {...rest}>
        {children}
      </Button>
    );
  }
  const pad = design.pad(h || 48);
  return (
    <button
      ref={ref}
      type="button"
      className={`shaped-btn group relative inline-flex min-h-12 items-center justify-center text-[15px] font-semibold transition-transform active:translate-y-px disabled:opacity-40 ${design.className ?? ''} ${className}`}
      style={{ paddingLeft: pad.left, paddingRight: pad.right, transform: design.tilt ? `rotate(${design.tilt}deg)` : undefined, ...style }}
      {...rest}
    >
      {w > 0 && (
        <svg className="pointer-events-none absolute inset-0 overflow-visible group-active:brightness-105" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
          {design.draw(w, h)}
        </svg>
      )}
      <span className={`relative inline-flex items-center gap-2 whitespace-nowrap ${design.text}`} style={{ textShadow: design.textShadow }}>
        {icon}
        {children}
      </span>
    </button>
  );
}
