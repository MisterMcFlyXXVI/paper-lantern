import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { useSize } from '../../lib/useSize';

/**
 * Circus McGurkus action buttons: lopsided, hand-plotted silhouettes from a
 * 1950s picture book, drawn in SVG at the button's real size behind an ordinary
 * HTML label (so the label stays crisp and readable).
 *
 *   import    a lumpy cloud-scroll plaque, vermilion with cream ink
 *   scan      a crooked notched keystone ticket, marigold with India ink
 *   booksRead a wind-blown pennant on a bent flagpole, peacock teal with cream ink
 *   resume    an irregular starburst, vermilion with a marigold ring
 *
 * Every outline is double-inked (a bold 2.5px pen line and a finer second pass)
 * and wobbled by the #pen-wobble filter; behind each shape sits a diagonal
 * cross-hatched ink shadow offset 4px right and down.
 */
export type SeussKind = 'import' | 'scan' | 'booksRead' | 'resume';

export const CC = { ink: '#181512', red: '#d63a2c', teal: '#1a8691', gold: '#f2b728', ivory: '#fffdf7' };
export const f = (n: number) => n.toFixed(1);

type Draw = (w: number, h: number, id: string) => ReactNode;

/** A cross-hatched ink drop shadow of path `d`, offset (dx, dy). */
export function HatchShadow({ d, id, dx = 4, dy = 4 }: { d: string; id: string; dx?: number; dy?: number }) {
  return (
    <>
      <defs>
        <pattern id={`${id}-hatch`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <rect width="1.7" height="4" fill={CC.ink} />
        </pattern>
      </defs>
      <g transform={`translate(${dx} ${dy})`}>
        <path d={d} fill={`url(#${id}-hatch)`} />
        <path d={d} fill="none" stroke={CC.ink} strokeWidth={1.6} strokeLinejoin="round" />
      </g>
    </>
  );
}

/** Double-inked outline: a bold wobbly pen line and a finer, slightly offset second pass. */
export function InkLine({ d, width = 2.5 }: { d: string; width?: number }) {
  return (
    <g filter="url(#pen-wobble)" fill="none" stroke={CC.ink} strokeLinejoin="round" strokeLinecap="round">
      <path d={d} strokeWidth={width} />
      <path d={d} strokeWidth={0.9} transform="translate(1.3 -1)" opacity={0.8} />
    </g>
  );
}

/** Lumpy cloud-scroll plaque with curled scroll ends. */
const cloudScroll: Draw = (w, h, id) => {
  const d = [
    `M10 ${f(h * 0.5)}`,
    `C3 ${f(h * 0.22)} 16 2 30 ${f(h * 0.14)}`,
    `C${f(w * 0.3)} 0 ${f(w * 0.43)} 6 ${f(w * 0.5)} ${f(h * 0.11)}`,
    `C${f(w * 0.6)} 1 ${f(w * 0.78)} 3 ${f(w - 27)} ${f(h * 0.17)}`,
    `C${f(w - 13)} 2 ${f(w - 2)} ${f(h * 0.3)} ${f(w - 8)} ${f(h * 0.52)}`,
    `C${f(w - 1)} ${f(h * 0.76)} ${f(w - 15)} ${f(h - 1)} ${f(w - 30)} ${f(h - 5)}`,
    `C${f(w * 0.66)} ${f(h + 1)} ${f(w * 0.5)} ${f(h - 4)} ${f(w * 0.4)} ${f(h - 3)}`,
    `C${f(w * 0.28)} ${f(h)} 21 ${f(h + 1)} 14 ${f(h * 0.83)}`,
    `C3 ${f(h * 0.8)} 4 ${f(h * 0.62)} 10 ${f(h * 0.5)} Z`,
  ].join(' ');
  // Curled scroll ends, and a cream hairline tracing the inside of the plaque.
  const curls = `M17 ${f(h * 0.34)} c-7 2 -7 13 1 13 c5 0 6 -7 0 -7 M${f(w - 17)} ${f(h * 0.66)} c7 -2 7 -13 -1 -13 c-5 0 -6 7 0 7`;
  return (
    <>
      <HatchShadow d={d} id={id} />
      <path d={d} fill={CC.red} filter="url(#gouache)" />
      <path d={`M26 ${f(h * 0.28)} C${f(w * 0.35)} ${f(h * 0.16)} ${f(w * 0.65)} ${f(h * 0.2)} ${f(w - 26)} ${f(h * 0.3)}`} stroke={CC.ivory} strokeWidth={1.2} strokeDasharray="5 4" fill="none" strokeLinecap="round" opacity={0.85} />
      <path d={curls} stroke={CC.ink} strokeWidth={1.6} fill="none" strokeLinecap="round" />
      <InkLine d={d} />
    </>
  );
};

/** A crooked keystone ticket: wider at the top, notched in the middle of each side. */
const keystone: Draw = (w, h, id) => {
  const m = h / 2;
  const d = [
    `M2 4 C${f(w * 0.35)} 0 ${f(w * 0.7)} 4 ${f(w - 3)} 1`,
    `L${f(w - 6)} ${f(m - 6)} A6 6 0 0 0 ${f(w - 9)} ${f(m + 6)}`,
    `L${f(w - 12)} ${f(h - 2)}`,
    `C${f(w * 0.65)} ${f(h + 1)} ${f(w * 0.3)} ${f(h - 4)} 9 ${f(h - 3)}`,
    `L6.5 ${f(m + 6)} A6 6 0 0 0 4.5 ${f(m - 6)} Z`,
  ].join(' ');
  const inner = `M9 8 C${f(w * 0.4)} 5 ${f(w * 0.7)} 8 ${f(w - 10)} 6 L${f(w - 18)} ${f(h - 8)} C${f(w * 0.6)} ${f(h - 6)} ${f(w * 0.35)} ${f(h - 9)} 14 ${f(h - 8)} Z`;
  return (
    <>
      <HatchShadow d={d} id={id} />
      <path d={d} fill={CC.gold} filter="url(#gouache)" />
      <path d={inner} fill="none" stroke={CC.ink} strokeWidth={1.1} strokeDasharray="4 3" strokeLinejoin="round" />
      <circle cx={14} cy={m} r={1.9} fill={CC.ink} />
      <circle cx={w - 18} cy={m} r={1.9} fill={CC.ink} />
      <InkLine d={d} />
    </>
  );
};

/** A wind-blown pennant snapping out from a bent flagpole. */
const windPennant: Draw = (w, h, id) => {
  const x0 = 9;
  const d = [
    `M${x0} 2`,
    `C${f(w * 0.36)} -3 ${f(w * 0.62)} ${f(h * 0.3)} ${f(w * 0.8)} ${f(h * 0.2)}`,
    `C${f(w * 0.9)} ${f(h * 0.15)} ${f(w - 3)} ${f(h * 0.3)} ${f(w - 2)} ${f(h * 0.44)}`,
    `C${f(w * 0.86)} ${f(h * 0.6)} ${f(w * 0.8)} ${f(h * 0.86)} ${f(w * 0.62)} ${f(h * 0.8)}`,
    `C${f(w * 0.42)} ${f(h * 0.74)} ${f(w * 0.25)} ${f(h + 2)} ${x0} ${f(h - 2)} Z`,
  ].join(' ');
  return (
    <>
      <HatchShadow d={d} id={id} />
      <path d={d} fill={CC.teal} filter="url(#gouache)" />
      {/* a marigold band where the pennant is stitched to the pole */}
      <path d={`M${x0} 2 C${x0 + 5} 1 ${x0 + 8} 2 ${x0 + 9} 2.5 L${x0 + 9} ${f(h - 2.5)} C${x0 + 6} ${f(h - 1.5)} ${x0 + 3} ${f(h - 1.5)} ${x0} ${f(h - 2)} Z`} fill={CC.gold} />
      <path d={`M${x0 + 9} 3 V${f(h - 3)}`} stroke={CC.ink} strokeWidth={1.2} />
      <InkLine d={d} />
      <path d={`M5 -8 C2 ${f(h * 0.35)} 7 ${f(h * 0.7)} 4 ${f(h + 6)}`} stroke={CC.ink} strokeWidth={3.4} fill="none" strokeLinecap="round" filter="url(#pen-wobble)" />
      <circle cx={5} cy={-9} r={3.6} fill={CC.gold} stroke={CC.ink} strokeWidth={1.5} />
    </>
  );
};

/** An irregular, hand-cut starburst with a marigold ring. */
const starburst: Draw = (w, h, id) => {
  const cx = w / 2, cy = h / 2;
  const n = Math.max(13, Math.round((w + h) / 10));
  const jag = [1, 0.84, 0.97, 0.8, 1.05, 0.9, 0.95, 0.78, 1.02, 0.88];
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2 + (i % 3 === 0 ? 0.04 : -0.03);
    const out = i % 2 === 0;
    const k = out ? jag[(i / 2) % jag.length] : 1;
    const rx = (out ? w / 2 - 1 : w / 2 - 9) * k;
    const ry = (out ? h / 2 - 1 : h / 2 - 8) * k;
    pts.push(`${f(cx + Math.cos(a) * rx)},${f(cy + Math.sin(a) * ry)}`);
  }
  const d = `M${pts.join(' L')} Z`;
  const ring = `M${f(cx - w / 2 + 13)} ${f(cy)} C${f(cx - w / 2 + 12)} ${f(cy - h / 2 + 9)} ${f(cx + w / 2 - 15)} ${f(cy - h / 2 + 10)} ${f(cx + w / 2 - 12)} ${f(cy + 1)} C${f(cx + w / 2 - 13)} ${f(cy + h / 2 - 9)} ${f(cx - w / 2 + 14)} ${f(cy + h / 2 - 11)} ${f(cx - w / 2 + 13)} ${f(cy)} Z`;
  return (
    <>
      <HatchShadow d={d} id={id} />
      <path d={d} fill={CC.red} filter="url(#gouache)" />
      <path d={ring} fill="none" stroke={CC.gold} strokeWidth={3.2} />
      <path d={ring} fill="none" stroke={CC.ink} strokeWidth={0.8} strokeDasharray="2 3" />
      <InkLine d={d} />
    </>
  );
};

interface Design {
  draw: Draw;
  text: string;
  pad: (h: number) => { left: number; right: number };
  tilt: number;
  className?: string;
}

const DESIGNS: Record<SeussKind, Design> = {
  import: { draw: cloudScroll, text: 'text-[#fffdf7]', pad: () => ({ left: 24, right: 24 }), tilt: -1.5 },
  scan: { draw: keystone, text: 'text-[#181512]', pad: () => ({ left: 20, right: 24 }), tilt: 1.2 },
  booksRead: { draw: windPennant, text: 'text-[#fffdf7]', pad: (h) => ({ left: 22, right: h * 0.85 }), tilt: -1 },
  resume: { draw: starburst, text: 'text-[#fffdf7] text-base', pad: () => ({ left: 27, right: 27 }), tilt: -2, className: 'min-h-[60px]' },
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { kind: SeussKind; icon?: ReactNode };

export function SeussButton({ kind, icon, className = '', children, style, ...rest }: Props) {
  const design = DESIGNS[kind];
  const [ref, { w, h }] = useSize<HTMLButtonElement>();
  const uid = `seuss${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const pad = design.pad(h || 48);
  return (
    <button
      ref={ref}
      type="button"
      className={`shaped-btn group relative inline-flex min-h-12 items-center justify-center text-[15px] font-bold tracking-[0.01em] transition-transform active:translate-y-px disabled:opacity-40 ${design.className ?? ''} ${className}`}
      style={{ paddingLeft: pad.left, paddingRight: pad.right, transform: `rotate(${design.tilt}deg)`, ...style }}
      {...rest}
    >
      {w > 0 && (
        <svg className="pointer-events-none absolute inset-0 overflow-visible group-active:brightness-105" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
          {design.draw(w, h, uid)}
        </svg>
      )}
      <span className={`relative inline-flex items-center gap-2 whitespace-nowrap ${design.text}`}>
        {icon}
        {children}
      </span>
    </button>
  );
}
