import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useSize } from '../../lib/useSize';
import { CC, HatchShadow, InkLine, f } from './SeussButton';

/**
 * Circus McGurkus architecture, drawn to match the wild, curving towers of the
 * painted backdrop: no straight boxes anywhere.
 *   Proscenium     a bulging, lopsided stage arch around Continue Reading
 *   BuntingFilters carnival pennants hung from a sagging rope
 *   ViaductShelf   an S-bent viaduct ledge on crooked striped pillars
 */

const sid = (s: string) => s.replace(/[^a-zA-Z0-9]/g, '');

// ---- Proscenium arch ---------------------------------------------------------------

/**
 * The arch outline at inset `i`: wide, bulging shoulders at the top (the left one
 * higher than the right), sides tapering unevenly toward a wavy stage-floor sill.
 */
function archPath(w: number, h: number, i: number) {
  const L = i, R = w - i, T = i, B = h - i;
  return [
    `M${f(L + 12)} ${f(B)}`,
    `C${f(L - 2)} ${f(B - h * 0.3)} ${f(L - 7)} ${f(T + h * 0.42)} ${f(L + 1)} ${f(T + 26)}`,
    `C${f(L + 8)} ${f(T + 5)} ${f(w * 0.28)} ${f(T - 3)} ${f(w * 0.5)} ${f(T)}`,
    `C${f(w * 0.74)} ${f(T + 3)} ${f(R + 4)} ${f(T + 3)} ${f(R - 1)} ${f(T + 34)}`,
    `C${f(R + 6)} ${f(T + h * 0.5)} ${f(R - 2)} ${f(B - h * 0.2)} ${f(R - 20)} ${f(B)}`,
    `C${f(w * 0.62)} ${f(B + 3)} ${f(w * 0.38)} ${f(B - 3)} ${f(L + 12)} ${f(B)} Z`,
  ].join(' ');
}

/** A brass circus horn whose tube winds into a curlicue before flaring into the bell. */
function CurlicueHorn({ side }: { side: 'left' | 'right' }) {
  return (
    <svg
      className={`pointer-events-none absolute -top-[30px] z-[3] h-[46px] w-[62px] ${side === 'left' ? '-left-[22px]' : '-right-[22px] -scale-x-100'}`}
      viewBox="0 0 62 46"
      aria-hidden="true"
    >
      <g strokeLinejoin="round" strokeLinecap="round" filter="url(#pen-wobble)">
        {/* the winding tube: from the arch shoulder, a loop, out to the bell */}
        <path d="M54 42 C 46 40, 40 30, 46 24 C 52 18, 58 26, 52 30 C 46 34, 36 26, 30 20 L 20 13" stroke={CC.ink} strokeWidth={5.4} fill="none" />
        <path d="M54 42 C 46 40, 40 30, 46 24 C 52 18, 58 26, 52 30 C 46 34, 36 26, 30 20 L 20 13" stroke={CC.gold} strokeWidth={2.8} fill="none" />
        <path d="M21 14 L 5 2 C 2 9, 3 19, 9 25 Z" fill={CC.gold} stroke={CC.ink} strokeWidth={1.8} />
        <ellipse cx="6.5" cy="13.5" rx="3.2" ry="11.5" transform="rotate(-38 6.5 13.5)" fill={CC.red} stroke={CC.ink} strokeWidth={1.6} />
        <path d="M30 17 l 2.5 -4 M35 22 l 3 -3.5" stroke={CC.ink} strokeWidth={1.3} />
      </g>
      {/* toot lines */}
      <path d="M-1 0 l -5 -3 M-2 11 h -6 M0 21 l -5 3" stroke={CC.ink} strokeWidth={1.4} strokeLinecap="round" />
    </svg>
  );
}

/** A teal-and-marigold onion dome with a spike, crowning the arch. */
function OnionFinial({ className = '' }: { className?: string }) {
  const id = `onion${sid(useId())}`;
  return (
    <svg className={`pointer-events-none absolute z-[3] ${className}`} viewBox="0 0 34 40" aria-hidden="true">
      <defs>
        <pattern id={id} width="34" height="7" patternUnits="userSpaceOnUse" patternTransform="skewY(-14)">
          <rect width="34" height="3.5" fill={CC.teal} />
          <rect y="3.5" width="34" height="3.5" fill={CC.gold} />
        </pattern>
      </defs>
      <path d="M17 1 V10" stroke={CC.ink} strokeWidth={1.8} strokeLinecap="round" />
      <circle cx="17" cy="3.5" r="2.2" fill={CC.red} stroke={CC.ink} strokeWidth={1.1} />
      <path d="M8 34 C 2 26, 12 20, 17 10 C 22 20, 32 26, 26 34 Z" fill={`url(#${id})`} />
      <path d="M8 34 C 2 26, 12 20, 17 10 C 22 20, 32 26, 26 34 Z" fill="none" stroke={CC.ink} strokeWidth={2} strokeLinejoin="round" filter="url(#pen-wobble)" />
      <path d="M6 34 H28 L26 39 H8 Z" fill={CC.red} stroke={CC.ink} strokeWidth={1.6} strokeLinejoin="round" />
    </svg>
  );
}

/**
 * The stage arch framing Continue Reading: a marigold band with a vermilion
 * inner trim around an ivory field, double-inked, with a cross-hatched shadow,
 * curlicue brass horns at the shoulders and an onion dome at the crown.
 */
export function Proscenium() {
  const [ref, { w, h }] = useSize<HTMLSpanElement>();
  const id = `arch${sid(useId())}`;
  const outer = w ? archPath(w, h, 0) : '';
  const inner = w ? archPath(w, h, 11) : '';
  return (
    <>
      <span ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-[1]">
        {w > 0 && (
          <svg className="absolute inset-0 overflow-visible" width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
            <HatchShadow d={outer} id={id} dx={5} dy={5} />
            <path d={`${outer} ${inner}`} fill={CC.gold} fillRule="evenodd" filter="url(#gouache)" />
            <path d={inner} fill={CC.ivory} />
            <path d={inner} fill="none" stroke={CC.red} strokeWidth={3.5} />
            <path d={archPath(w, h, 6)} fill="none" stroke={CC.ink} strokeWidth={1} strokeDasharray="3 4" opacity={0.6} />
            <InkLine d={inner} width={1.8} />
            <InkLine d={outer} />
          </svg>
        )}
      </span>
      <CurlicueHorn side="left" />
      <CurlicueHorn side="right" />
      <OnionFinial className="-top-[33px] left-1/2 h-[40px] w-[34px] -translate-x-1/2" />
    </>
  );
}

// ---- Bunting filters -----------------------------------------------------------------

const FLAG_COLORS: { fill: string; text: string }[] = [
  { fill: CC.gold, text: CC.ink },
  { fill: CC.teal, text: CC.ivory },
  { fill: CC.ivory, text: CC.ink },
];

/** One hanging pennant, drawn to its button's size. */
function Flag({ on, index, label, icon, onClick }: { on: boolean; index: number; label: string; icon?: ReactNode; onClick: () => void; }) {
  const [ref, { w, h }] = useSize<HTMLButtonElement>();
  const id = `flag${sid(useId())}`;
  const c = on ? { fill: CC.red, text: CC.ivory } : FLAG_COLORS[index % FLAG_COLORS.length];
  const d = w
    ? `M2 3 C${f(w * 0.4)} 1 ${f(w * 0.6)} 5 ${f(w - 2)} 2 C${f(w - 1)} ${f(h * 0.3)} ${f(w - 4)} ${f(h * 0.5)} ${f(w - 3)} ${f(h * 0.6)} C${f(w * 0.78)} ${f(h * 0.68)} ${f(w * 0.6)} ${f(h * 0.8)} ${f(w * 0.5)} ${f(h - 1)} C${f(w * 0.42)} ${f(h * 0.82)} ${f(w * 0.2)} ${f(h * 0.7)} 4 ${f(h * 0.62)} C2 ${f(h * 0.5)} 4 ${f(h * 0.3)} 2 3 Z`
    : '';
  return (
    <button
      ref={ref}
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className="group relative inline-flex shrink-0 items-start justify-center px-4 pb-6 pt-[11px] text-sm font-bold"
      style={{ color: c.text }}
    >
      {w > 0 && (
        <svg className="pointer-events-none absolute inset-0 overflow-visible" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
          <HatchShadow d={d} id={id} dx={3} dy={3} />
          <path d={d} fill={c.fill} filter="url(#gouache)" />
          {/* the hem the rope runs through */}
          <path d={`M4 7.5 C${f(w * 0.4)} 6 ${f(w * 0.6)} 9 ${f(w - 4)} 6.5`} stroke={c.text} strokeWidth={1} strokeDasharray="3 3" fill="none" opacity={0.7} />
          {on && <circle cx={w / 2} cy={h * 0.72} r={2.6} fill={CC.gold} stroke={CC.ink} strokeWidth={1} />}
          <InkLine d={d} width={2.2} />
        </svg>
      )}
      <span className="relative inline-flex items-center gap-1 whitespace-nowrap">
        {icon}
        {label}
      </span>
    </button>
  );
}

/**
 * The filters as carnival bunting: pennants strung along a rope that sags in a
 * catenary-like curve (a quadratic: M0,10 Q W/2,38 W,10). Each pennant hangs at
 * the rope's height under its center and tilts with the rope's slope. Scrolls
 * sideways when the row is wider than the screen.
 */
export function BuntingFilters<T extends string>({
  items,
  value,
  onChange,
  icon,
}: {
  items: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  icon: (id: T, on: boolean) => ReactNode;
}) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const row = useRef<HTMLDivElement>(null);
  const [centers, setCenters] = useState<number[]>([]);
  useLayoutEffect(() => {
    const kids = Array.from(row.current?.children ?? []) as HTMLElement[];
    setCenters(kids.map((k) => k.offsetLeft + k.offsetWidth / 2));
  }, [w, items.length]);
  const Y0 = 10;
  const SAG = 28; // control-point depth; the rope's lowest point is Y0 + SAG / 2
  const ropeY = (x: number) => {
    const u = w ? Math.min(1, Math.max(0, x / w)) : 0.5;
    return Y0 + 2 * SAG * u * (1 - u);
  };
  const slope = (x: number) => (w ? (2 * SAG * (1 - (2 * x) / w)) / w : 0);
  return (
    <div className="bunting -mx-2 mb-5 overflow-x-auto overscroll-x-contain" role="radiogroup" aria-label="Show">
      <div ref={ref} className="relative inline-block min-w-full px-3 pb-3">
        {w > 0 && (
          <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={w} height={44} viewBox={`0 0 ${w} 44`} aria-hidden="true">
            <path d={`M0 ${Y0} Q${f(w / 2)} ${Y0 + SAG} ${f(w)} ${Y0}`} stroke="#c9a15c" strokeWidth={3.4} fill="none" />
            <path d={`M0 ${Y0} Q${f(w / 2)} ${Y0 + SAG} ${f(w)} ${Y0}`} stroke={CC.ink} strokeWidth={3.4} fill="none" strokeDasharray="1.4 3.2" />
            <path d={`M0 ${Y0 - 1.8} Q${f(w / 2)} ${Y0 + SAG - 1.8} ${f(w)} ${Y0 - 1.8}`} stroke={CC.ink} strokeWidth={1} fill="none" />
            <path d={`M0 ${Y0 + 1.8} Q${f(w / 2)} ${Y0 + SAG + 1.8} ${f(w)} ${Y0 + 1.8}`} stroke={CC.ink} strokeWidth={1} fill="none" />
          </svg>
        )}
        <div ref={row} className="relative flex items-start gap-2.5">
          {items.map((it, i) => {
            const cx = centers[i];
            const y = cx === undefined ? Y0 : ropeY(cx);
            const angle = cx === undefined ? 0 : (Math.atan(slope(cx)) * 180) / Math.PI;
            return (
              <div key={it.id} style={{ marginTop: y - 3, transform: `rotate(${angle.toFixed(2)}deg)`, transformOrigin: '50% 0' }}>
                <Flag on={value === it.id} index={i} label={it.label} icon={icon(it.id, value === it.id)} onClick={() => onChange(it.id)} />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---- Viaduct shelf -------------------------------------------------------------------

/** Wave depth of the S-bent deck (the cubic's control-point offset), in px. */
const DECK_A = 17;
/** Height of the deck's top surface above (−) or below (+) its ends, at fraction u of the width. */
export const deckOffset = (u: number) => 6 * DECK_A * u * (1 - u) * (2 * u - 1);
/** Playful tilts for the covers standing on the deck, in turn. */
export const COVER_TILTS = [-2, 1.5, -1];
/** The deck's top edge sits this far below the viaduct's top. */
export const DECK_TOP = 12;

/**
 * An S-bent viaduct ledge: a marigold-topped peacock-teal deck following one
 * cubic Bezier, carried on archways between crooked, leaning barber-striped
 * pillars, with bulbous onion domes on the end pillars.
 */
export function ViaductShelf() {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const id = `via${sid(useId())}`;
  const H = 78;
  const DECK = 15;
  const top = (x: number) => DECK_TOP + deckOffset(w ? x / w : 0);
  const bot = (x: number) => top(x) + DECK;
  const curve = (dy: number) => `C${f(w / 3)} ${f(DECK_TOP + dy - 2 * DECK_A)} ${f((2 * w) / 3)} ${f(DECK_TOP + dy + 2 * DECK_A)} ${f(w)} ${f(DECK_TOP + dy)}`;
  const curveBack = (dy: number) => `C${f((2 * w) / 3)} ${f(DECK_TOP + dy + 2 * DECK_A)} ${f(w / 3)} ${f(DECK_TOP + dy - 2 * DECK_A)} 0 ${f(DECK_TOP + dy)}`;
  const deck = `M0 ${DECK_TOP} ${curve(0)} L${f(w)} ${DECK_TOP + DECK} ${curveBack(DECK)} Z`;
  const band = `M0 ${DECK_TOP} ${curve(0)} L${f(w)} ${DECK_TOP + 5} ${curveBack(5)} Z`;

  // Pillars: crooked and leaning, each a little differently.
  const n = w > 640 ? 6 : w > 420 ? 5 : 4;
  const xs = Array.from({ length: n }, (_, k) => (k === 0 ? 7 : k === n - 1 ? w - 7 : (w * k) / (n - 1) + (k % 2 ? 9 : -7)));
  const lean = [-4, 3, -3, 4, -2, 3];
  const PW = 12;
  const pillars = xs.map((x, k) => {
    const t = bot(x) - 1;
    const tx = x + lean[k] / 2, bx = x - lean[k] / 2;
    return `M${f(tx - PW / 2)} ${f(t)} L${f(tx + PW / 2)} ${f(t)} L${f(bx + PW / 2 + 1.5)} ${H - 3} L${f(bx - PW / 2 - 1.5)} ${H - 3} Z`;
  });
  // Archways between neighboring pillars: the wall (spandrels) above each opening.
  const walls: string[] = [];
  const openings: string[] = [];
  for (let k = 0; k < n - 1; k++) {
    const a = xs[k] + PW / 2 - 1, b = xs[k + 1] - PW / 2 + 1;
    // A round-topped archway: springs low beside each pillar, crowns just under the deck.
    const spring = H - 10;
    const crown = Math.max(bot(a), bot(b), bot((a + b) / 2)) + 5;
    const lift = (spring - crown) * 1.33;
    const arch = `M${f(a)} ${H - 3} L${f(a)} ${f(spring)} C${f(a)} ${f(spring - lift)} ${f(b)} ${f(spring - lift)} ${f(b)} ${f(spring)} L${f(b)} ${H - 3}`;
    const steps = 6;
    const topEdge = Array.from({ length: steps + 1 }, (_, s) => {
      const x = a + ((b - a) * s) / steps;
      return `${s ? 'L' : 'M'}${f(x)} ${f(bot(x) - 1)}`;
    }).join(' ');
    walls.push(`${topEdge} L${f(b)} ${f(spring)} C${f(b)} ${f(spring - lift)} ${f(a)} ${f(spring - lift)} ${f(a)} ${f(spring)} Z`);
    openings.push(`${arch} Z`);
  }
  const dome = (x: number) => {
    const base = top(x) + 1;
    return `M${f(x - 9)} ${f(base)} C${f(x - 13)} ${f(base - 9)} ${f(x - 3)} ${f(base - 13)} ${f(x)} ${f(base - 22)} C${f(x + 3)} ${f(base - 13)} ${f(x + 13)} ${f(base - 9)} ${f(x + 9)} ${f(base)} Z`;
  };
  const domes = [xs[0], xs[n - 1]];
  return (
    <div ref={ref} className="relative -mt-[12px]" style={{ height: H }} aria-hidden="true">
      {w > 0 && (
        <svg className="absolute inset-0 overflow-visible" width={w} height={H} viewBox={`0 0 ${w} ${H}`}>
          <defs>
            <pattern id={`${id}-stripe`} width="12" height="10" patternUnits="userSpaceOnUse" patternTransform="skewY(-32)">
              <rect width="12" height="5" fill={CC.red} />
              <rect y="5" width="12" height="5" fill={CC.ivory} />
            </pattern>
            <pattern id={`${id}-hatch`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <rect width="1.4" height="4" fill={CC.ink} />
            </pattern>
            <pattern id={`${id}-dome`} width="22" height="6" patternUnits="userSpaceOnUse" patternTransform="skewY(-18)">
              <rect width="22" height="3" fill={CC.teal} />
              <rect y="3" width="22" height="3" fill={CC.gold} />
            </pattern>
          </defs>
          {/* cross-hatched shadow cast by the deck */}
          <path d={deck} fill={`url(#${id}-hatch)`} transform="translate(4 4)" />
          {openings.map((d, k) => (
            <path key={`o${k}`} d={d} fill={`url(#${id}-hatch)`} opacity={0.45} />
          ))}
          {walls.map((d, k) => (
            <path key={`w${k}`} d={d} fill={CC.ivory} stroke={CC.ink} strokeWidth={1.6} strokeLinejoin="round" />
          ))}
          {pillars.map((d, k) => (
            <g key={`p${k}`}>
              <path d={d} fill={`url(#${id}-stripe)`} />
              <InkLine d={d} width={2} />
            </g>
          ))}
          <path d={deck} fill={CC.teal} filter="url(#gouache)" />
          <path d={band} fill={CC.gold} />
          <path d={`M0 ${DECK_TOP + 5} ${curve(5)}`} stroke={CC.ink} strokeWidth={1.6} fill="none" />
          <path d={`M0 ${DECK_TOP + 10} ${curve(10)}`} stroke={CC.ivory} strokeWidth={1.2} strokeDasharray="6 5" fill="none" opacity={0.85} />
          <InkLine d={deck} />
          {domes.map((x, k) => (
            <g key={`d${k}`}>
              <path d={`M${f(x)} ${f(top(x) - 22)} V${f(top(x) - 29)}`} stroke={CC.ink} strokeWidth={1.8} strokeLinecap="round" />
              <circle cx={x} cy={top(x) - 30} r={2.2} fill={CC.red} stroke={CC.ink} strokeWidth={1} />
              <path d={dome(x)} fill={`url(#${id}-dome)`} />
              <InkLine d={dome(x)} width={2} />
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}
