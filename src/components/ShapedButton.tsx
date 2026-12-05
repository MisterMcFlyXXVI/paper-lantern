import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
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

type Draw = (w: number, h: number, id: string) => ReactNode;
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
const CC = { ink: '#181512', red: '#d63a2c', teal: '#1a8691', gold: '#f2b728', ivory: '#fffdf7' };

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
// 1950s print: flat litho color, a bold wobbly India-ink outline (#ink-border),
// and a cross-hatched ink shadow offset 4px down and right.

/** Cross-hatch pattern + offset shadow of `d`, drawn under the shape. */
function HatchShadow({ d, id, dx = 4, dy = 4 }: { d: string; id: string; dx?: number; dy?: number }) {
  return (
    <>
      <defs>
        <pattern id={id} width="3.6" height="3.6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <rect width="1.7" height="3.6" fill={CC.ink} />
        </pattern>
      </defs>
      <g transform={`translate(${dx} ${dy})`}>
        <path d={d} fill={`url(#${id})`} />
        <path d={d} fill="none" stroke={CC.ink} strokeWidth={1.4} strokeLinejoin="round" />
      </g>
    </>
  );
}

/** Ticket outline with half-round side notches of radius r, inset by o. */
function ticketPath(w: number, h: number, r: number, o: number) {
  const m = h / 2;
  return `M${f(o)} ${f(o)} H${f(w - o)} V${f(m - r)} A${r} ${r} 0 0 0 ${f(w - o)} ${f(m + r)} V${f(h - o)} H${f(o)} V${f(m + r)} A${r} ${r} 0 0 0 ${f(o)} ${f(m - r)} Z`;
}

/** A vermilion scalloped admission ticket with a dashed cream perforation border. */
const ccTicket: Draw = (w, h, id) => {
  const r = Math.max(6, h * 0.17);
  const d = ticketPath(w, h, r, 1.5);
  return (
    <>
      <HatchShadow d={d} id={id} />
      <path d={d} fill={CC.red} filter="url(#gouache)" />
      <path d={ticketPath(w, h, r + 4, 6)} fill="none" stroke={CC.ivory} strokeWidth={1.4} strokeDasharray="4 3" opacity={0.9} />
      <path d={d} fill="none" stroke={CC.ink} strokeWidth={2.5} strokeLinejoin="round" filter="url(#ink-border)" />
    </>
  );
};

/** A marigold ringmaster's plaque with notched corners and a dashed inner ink line. */
const ccPlaque: Draw = (w, h, id) => {
  const d = notchedRect(w, h, 8, 1.5);
  return (
    <>
      <HatchShadow d={d} id={id} />
      <path d={d} fill={CC.gold} filter="url(#gouache)" />
      <path d={notchedRect(w, h, 5, 6)} fill="none" stroke={CC.ink} strokeWidth={1.3} strokeDasharray="4 3" />
      <circle cx={12} cy={h / 2} r={1.8} fill={CC.ink} />
      <circle cx={w - 12} cy={h / 2} r={1.8} fill={CC.ink} />
      <path d={d} fill="none" stroke={CC.ink} strokeWidth={2.5} strokeLinejoin="round" filter="url(#ink-border)" />
    </>
  );
};

/** A striped teal-and-cream big-top pennant on a curved flagpole. */
const ccPennant: Draw = (w, h, id) => {
  const x0 = 9;
  const d = `M${x0} 1.5 Q${f(w * 0.55)} ${f(h * 0.16)} ${f(w - 1.5)} ${f(h / 2)} Q${f(w * 0.55)} ${f(h * 0.84)} ${x0} ${f(h - 1.5)} Z`;
  const stripes: ReactNode[] = [];
  for (let x = x0, k = 0; x < w; x += 13, k++) if (k % 2) stripes.push(<rect key={x} x={x} y={0} width={13} height={h} fill={CC.ivory} />);
  return (
    <>
      <HatchShadow d={d} id={id} />
      <clipPath id={`${id}-clip`}>
        <path d={d} />
      </clipPath>
      <g clipPath={`url(#${id}-clip)`}>
        <rect x={0} y={0} width={w} height={h} fill={CC.teal} filter="url(#gouache)" />
        {stripes}
        {/* an ivory name panel so the label reads cleanly over the stripes */}
        <rect x={x0 + 4} y={f(h * 0.22)} width={f(Math.max(10, w - h * 0.8 + 4 - x0))} height={f(h * 0.56)} rx={4} fill={CC.ivory} stroke={CC.ink} strokeWidth={1.8} />
      </g>
      <path d={d} fill="none" stroke={CC.ink} strokeWidth={2.5} strokeLinejoin="round" filter="url(#ink-border)" />
      {/* the curved flagpole and its gold finial */}
      <path d={`M5 -7 Q2 ${f(h * 0.5)} 5.5 ${f(h + 5)}`} stroke={CC.ink} strokeWidth={3.4} fill="none" strokeLinecap="round" />
      <circle cx={5} cy={-8} r={3.6} fill={CC.gold} stroke={CC.ink} strokeWidth={1.5} />
    </>
  );
};

/** A bold many-pointed starburst badge in vermilion with a golden inner ring. */
const ccStarburst: Draw = (w, h, id) => {
  const cx = w / 2, cy = h / 2;
  const n = Math.max(14, Math.round((w + h) / 9));
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const out = i % 2 === 0;
    const jitter = out ? (i % 4 === 0 ? 1 : 0.86) : 1;
    const rx = (out ? w / 2 - 1 : w / 2 - 8) * jitter;
    const ry = (out ? h / 2 - 1 : h / 2 - 7) * jitter;
    pts.push(`${f(cx + Math.cos(a) * rx)},${f(cy + Math.sin(a) * ry)}`);
  }
  const d = `M${pts.join(' L')} Z`;
  return (
    <>
      <HatchShadow d={d} id={id} />
      <path d={d} fill={CC.red} filter="url(#gouache)" />
      <ellipse cx={cx} cy={cy} rx={w / 2 - 12} ry={h / 2 - 10} fill="none" stroke={CC.gold} strokeWidth={3} />
      <ellipse cx={cx} cy={cy} rx={w / 2 - 12} ry={h / 2 - 10} fill="none" stroke={CC.ink} strokeWidth={0.8} strokeDasharray="2 3" />
      <path d={d} fill="none" stroke={CC.ink} strokeWidth={2.5} strokeLinejoin="round" filter="url(#ink-border)" />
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
    import: { draw: ccTicket, text: 'text-[#fffdf7]', pad: () => ({ left: 17, right: 17 }), tilt: -1.5 },
    scan: { draw: ccPlaque, text: 'text-[#181512]', pad: () => ({ left: 17, right: 17 }), tilt: 1.2 },
    booksRead: {
      draw: ccPennant,
      text: 'text-[#181512]',
      pad: (h) => ({ left: 18, right: h * 0.8 }),
    },
    resume: { draw: ccStarburst, text: 'text-[#fffdf7] text-base', pad: () => ({ left: 30, right: 30 }), className: 'min-h-[58px]', textShadow: '1px 1px 0 rgba(24,21,18,0.55)' },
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
  const uid = `sb${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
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
          {design.draw(w, h, uid)}
        </svg>
      )}
      <span className={`relative inline-flex items-center gap-2 whitespace-nowrap ${design.text}`} style={{ textShadow: design.textShadow }}>
        {icon}
        {children}
      </span>
    </button>
  );
}
