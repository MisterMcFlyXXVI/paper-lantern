import { useId } from 'react';
import type { Theme } from '../lib/theme';
import { useSize } from '../lib/useSize';
import { FernMushroomFlourish, IvyFlourish } from './Flourishes';

/**
 * Room architecture: the art that turns the Continue Reading card and the
 * bookshelf into part of each room, rather than stickers floating on top.
 *   Great Green Room: a night window (wooden frame in CSS, curtains, moon and
 *     stars here) and a built-in bookcase (CSS) over a braided rug by the hearth.
 *   Circus McGurkus: a ringmaster's placard between striped posts, and a
 *     scalloped big-top awning with pennants over the shelves.
 *   Shire Meadow / Midnight Woods: ivy, ferns and fireflies, as before.
 */

const GR_INK = '#191714';
const CC_INK = '#181512';

/** One drawn curtain, gathered by a gold tie-back; `side` is the window edge it hangs on. */
function Curtain({ side }: { side: 'left' | 'right' }) {
  const flip = side === 'right' ? 'matrix(-1 0 0 1 30 0)' : undefined;
  return (
    <svg
      className={`pointer-events-none absolute inset-y-0 ${side === 'left' ? 'left-0' : 'right-0'} h-full w-[30px]`}
      viewBox="0 0 30 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <g transform={flip}>
        <path d="M0 0 H26 C 22 22, 14 44, 12 58 C 16 72, 22 88, 20 100 H0 Z" fill="#2a7349" filter="url(#gouache)" />
        <path d="M5 0 C 6 22, 6 44, 5 58 C 6 74, 7 88, 6 100 M13 0 C 13 22, 10 44, 9 58 C 11 74, 13 88, 13 100" stroke="#e8ae34" strokeWidth={1.8} fill="none" vectorEffect="non-scaling-stroke" />
        <path d="M19 0 C 16 22, 12 44, 11 58" stroke="rgba(10,30,16,0.45)" strokeWidth={1.2} fill="none" vectorEffect="non-scaling-stroke" />
        <path d="M0 0 H26 C 22 22, 14 44, 12 58 C 16 72, 22 88, 20 100 H0" fill="none" stroke={GR_INK} strokeWidth={1.8} vectorEffect="non-scaling-stroke" />
        <path d="M0 55 C 6 53, 12 56, 15 59" stroke="#e8ae34" strokeWidth={3} fill="none" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** Crescent moon with a soft halo and a scatter of stars, tucked in the upper sky. */
function NightSky() {
  const halo = `moon-halo-${useId().replace(/:/g, '')}`;
  const star = (x: number, y: number, r: number) =>
    `M${x} ${y - r} L${x + r * 0.3} ${y - r * 0.3} L${x + r} ${y} L${x + r * 0.3} ${y + r * 0.3} L${x} ${y + r} L${x - r * 0.3} ${y + r * 0.3} L${x - r} ${y} L${x - r * 0.3} ${y - r * 0.3} Z`;
  return (
    <svg className="pointer-events-none absolute bottom-1 right-8 -z-[1] h-[56px] w-[120px] sm:bottom-auto sm:right-44 sm:top-1 sm:h-[64px] sm:w-[150px]" viewBox="0 0 150 64" aria-hidden="true">
      <defs>
        <radialGradient id={halo}>
          <stop offset="0%" stopColor="#f8f1dc" stopOpacity={0.35} />
          <stop offset="100%" stopColor="#f8f1dc" stopOpacity={0} />
        </radialGradient>
      </defs>
      <circle className="moon-glow" cx={122} cy={26} r={26} fill={`url(#${halo})`} />
      <path d="M124 12 a 14 14 0 1 0 10 24 a 11 11 0 1 1 -10 -24 Z" fill="#f8f1dc" stroke={GR_INK} strokeWidth={1.2} />
      <path d={`${star(84, 14, 3.4)} ${star(58, 34, 2.4)} ${star(100, 48, 2.2)} ${star(30, 12, 2)} ${star(142, 54, 1.8)}`} fill="#ebb238" stroke={GR_INK} strokeWidth={0.5} />
      <circle cx={70} cy={8} r={0.9} fill="#f8f1dc" />
      <circle cx={44} cy={52} r={0.8} fill="#f8f1dc" />
      <circle cx={112} cy={58} r={0.9} fill="#f8f1dc" />
    </svg>
  );
}

/** A barber-striped circus post with a gold ball finial. */
function StripedPost({ side }: { side: 'left' | 'right' }) {
  const pat = `post-stripes-${side}-${useId().replace(/:/g, '')}`;
  return (
    <svg
      className={`pointer-events-none absolute -bottom-2 -top-5 z-[2] w-[18px] ${side === 'left' ? '-left-[16px]' : '-right-[16px]'} h-[calc(100%+1.75rem)]`}
      viewBox="0 0 18 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <pattern id={pat} width="18" height="12" patternUnits="userSpaceOnUse" patternTransform="skewY(-30)">
          <rect width="18" height="6" fill="#d63a2c" />
          <rect y="6" width="18" height="6" fill="#fffdf7" />
        </pattern>
      </defs>
      <rect x="3" y="8" width="12" height="91" fill={`url(#${pat})`} stroke={CC_INK} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
      <circle cx="9" cy="5" r="4.6" fill="#f2b728" stroke={CC_INK} strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** A hand-inked curlicue ornament, broken out of the placard's top edge. */
function Curlicue({ className = '', bg = '#fffdf7' }: { className?: string; bg?: string }) {
  return (
    <svg className={`pointer-events-none absolute z-[2] ${className}`} viewBox="0 0 120 22" aria-hidden="true">
      <rect x="22" y="6" width="76" height="10" fill={bg} />
      <g fill="none" stroke={CC_INK} strokeWidth={1.6} strokeLinecap="round">
        <path d="M60 11 C 52 2, 40 2, 38 10 C 37 16, 46 17, 47 11 C 48 7, 42 7, 42 10" />
        <path d="M60 11 C 68 2, 80 2, 82 10 C 83 16, 74 17, 73 11 C 72 7, 78 7, 78 10" />
        <path d="M38 12 C 30 18, 18 16, 6 11 M82 12 C 90 18, 102 16, 114 11" />
      </g>
      <path d="M60 5 L63 11 L60 17 L57 11 Z" fill="#d63a2c" stroke={CC_INK} strokeWidth={1.2} />
    </svg>
  );
}

/** The painted wooden header beam across the top of the ringmaster's sign. */
function SignBeam() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute -left-[10px] -right-[10px] -top-[24px] z-[1] h-[20px]">
      <span className="absolute inset-0 rounded-[3px_5px_4px_6px] border-[2.5px] border-[#181512] bg-[#c2853f] bg-[linear-gradient(180deg,rgba(255,236,190,0.35)_0_3px,rgba(0,0,0,0)_3px),repeating-linear-gradient(90deg,rgba(24,21,18,0)_0_26px,rgba(24,21,18,0.18)_26px_27.5px)] shadow-[3px_3px_0_#181512]" />
      <Curlicue bg="#c2853f" className="-top-[1px] left-1/2 h-[22px] w-[120px] -translate-x-1/2" />
    </span>
  );
}

/** A little brass circus horn trumpeting out from the top of each post. */
function BrassHorn({ side }: { side: 'left' | 'right' }) {
  return (
    <svg
      className={`pointer-events-none absolute -top-[52px] z-[3] h-[34px] w-[48px] ${side === 'left' ? '-left-[40px]' : '-right-[40px] -scale-x-100'}`}
      viewBox="0 0 48 34"
      aria-hidden="true"
    >
      <g filter="url(#ink-border)" strokeLinejoin="round" strokeLinecap="round">
        <path d="M40 30 C 32 24, 26 20, 18 16" stroke={CC_INK} strokeWidth={5} fill="none" />
        <path d="M40 30 C 32 24, 26 20, 18 16" stroke="#f2b728" strokeWidth={2.6} fill="none" />
        <path d="M19 17 L 4 4 C 2 10, 3 20, 8 26 Z" fill="#f2b728" stroke={CC_INK} strokeWidth={1.8} />
        <ellipse cx="6" cy="15" rx="3" ry="11" transform="rotate(-38 6 15)" fill="#d63a2c" stroke={CC_INK} strokeWidth={1.6} />
        <path d="M27 21 l 3 -5 M32 25 l 3 -5" stroke={CC_INK} strokeWidth={1.4} />
        <circle cx="41" cy="31" r="2.4" fill="#181512" />
      </g>
      {/* toot lines */}
      <path d="M-2 2 l -5 -3 M-3 12 h -6 M-1 22 l -5 3" stroke={CC_INK} strokeWidth={1.4} strokeLinecap="round" />
    </svg>
  );
}

/** Three juggled stars on dashed, bouncy motion trails, tucked behind the text. */
function JugglingStars() {
  const star = (x: number, y: number, r: number) => {
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * i) / 5 - Math.PI / 2;
      const rr = i % 2 ? r * 0.45 : r;
      pts.push(`${f1(x + Math.cos(a) * rr)},${f1(y + Math.sin(a) * rr)}`);
    }
    return pts.join(' ');
  };
  return (
    <svg className="pointer-events-none absolute bottom-2 right-5 -z-[1] h-[58px] w-[118px] sm:bottom-auto sm:right-40 sm:top-3" viewBox="0 0 118 58" aria-hidden="true">
      <g fill="none" stroke={CC_INK} strokeWidth={1.4} strokeDasharray="3 4" strokeLinecap="round" opacity={0.55}>
        <path d="M8 54 C 18 6, 46 2, 58 30" />
        <path d="M58 30 C 66 6, 96 4, 110 50" />
        <path d="M30 52 C 40 30, 70 30, 84 52" />
      </g>
      <polygon points={star(58, 14, 9)} fill="#f2b728" stroke={CC_INK} strokeWidth={1.6} strokeLinejoin="round" />
      <polygon points={star(22, 26, 6.5)} fill="#d63a2c" stroke={CC_INK} strokeWidth={1.4} strokeLinejoin="round" />
      <polygon points={star(98, 22, 7)} fill="#1a8691" stroke={CC_INK} strokeWidth={1.4} strokeLinejoin="round" />
      <path d="M52 2 l -2 -3 M64 2 l 2 -3" stroke={CC_INK} strokeWidth={1.2} strokeLinecap="round" />
    </svg>
  );
}

/** The decorations inside the Continue Reading card for the active room. */
export function ContinueDecor({ theme }: { theme: Theme }) {
  if (theme === 'greenroom') {
    return (
      <>
        <NightSky />
        <Curtain side="left" />
        <Curtain side="right" />
        {/* window sill */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-[25px] -left-[19px] -right-[19px] h-[12px] rounded-[2px] border-2 border-[#191714] bg-[linear-gradient(180deg,#d09a48_0_4px,#a46f2a_4px)] shadow-[0_6px_10px_rgba(6,22,12,0.35)]"
        />
      </>
    );
  }
  if (theme === 'circus') {
    return (
      <>
        <span className="hatch-shadow" aria-hidden="true" />
        <JugglingStars />
        <SignBeam />
        <StripedPost side="left" />
        <StripedPost side="right" />
        <BrassHorn side="left" />
        <BrassHorn side="right" />
        <Curlicue className="-bottom-[11px] left-1/2 h-[22px] w-[120px] -translate-x-1/2 rotate-180" />
      </>
    );
  }
  return (
    <>
      <IvyFlourish className="absolute -right-2 -top-6 h-[58px] w-[116px] sm:h-[68px] sm:w-[136px]" />
      <FernMushroomFlourish className="absolute -bottom-1 right-24 hidden h-[44px] w-[80px] sm:block" />
    </>
  );
}

/**
 * The big-top canopy over the shelves: vermilion and ivory stripes rising to a
 * peak, a scalloped hem, waving pennants on the ridge rope, a bold ink border,
 * and rope tie-downs pegged at the left and right. Drawn to the shelf's width.
 */
function BigTopAwning() {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const H = 92;
  const n = Math.max(6, Math.round(w / 30));
  const sw = w / n;
  const peak = 22;
  const eave = 38;
  const hem = 70;
  const roof = (x: number) => peak + ((eave - peak) * Math.abs(x - w / 2)) / Math.max(1, w / 2);
  const stripes: React.ReactNode[] = [];
  for (let i = 0; i < n; i++) {
    const x = i * sw;
    const d = `M${f1(x)} ${f1(roof(x))} L${f1(x + sw)} ${f1(roof(x + sw))} V${hem} A${f1(sw / 2)} ${f1(sw / 2)} 0 0 1 ${f1(x)} ${hem} Z`;
    stripes.push(<path key={i} d={d} fill={i % 2 ? '#fffdf7' : '#d63a2c'} filter="url(#gouache)" />);
  }
  const seams = Array.from({ length: n - 1 }, (_, k) => {
    const x = (k + 1) * sw;
    return `M${f1(x)} ${f1(roof(x))} V${hem}`;
  }).join(' ');
  const scallops = Array.from({ length: n }, (_, i) => `M${f1(i * sw + sw)} ${hem} A${f1(sw / 2)} ${f1(sw / 2)} 0 0 1 ${f1(i * sw)} ${hem}`).join(' ');
  const outline = `M0 ${hem} V${eave} L${f1(w / 2)} ${peak} L${f1(w)} ${eave} V${hem}`;
  const flags: React.ReactNode[] = [];
  const colors = ['#1a8691', '#f2b728', '#d63a2c'];
  const fn = Math.max(4, Math.round(w / 34));
  for (let i = 0; i < fn; i++) {
    const x = ((i + 0.5) / fn) * w;
    const y = roof(x) - 15;
    flags.push(
      <g key={i} className="pennant-wave" style={{ animationDelay: `${(i % 5) * 0.35}s`, transformBox: 'fill-box' }}>
        <path d={`M${f1(x - 7)} ${f1(y)} L${f1(x + 7)} ${f1(y)} L${f1(x)} ${f1(y + 13)} Z`} fill={colors[i % 3]} stroke={CC_INK} strokeWidth={1.4} strokeLinejoin="round" />
      </g>,
    );
  }
  const rope = (side: 'l' | 'r') => {
    const x0 = side === 'l' ? 3 : w - 3;
    const x1 = side === 'l' ? -16 : w + 16;
    return (
      <g key={side}>
        <path d={`M${f1(x0)} ${hem + 4} Q ${f1((x0 + x1) / 2 + (side === 'l' ? -6 : 6))} ${hem + 40} ${f1(x1)} ${hem + 78}`} stroke="#c9a15c" strokeWidth={3.2} fill="none" />
        <path d={`M${f1(x0)} ${hem + 4} Q ${f1((x0 + x1) / 2 + (side === 'l' ? -6 : 6))} ${hem + 40} ${f1(x1)} ${hem + 78}`} stroke={CC_INK} strokeWidth={3.2} fill="none" strokeDasharray="1.4 3.2" />
        <path d={`M${f1(x1 - 4)} ${hem + 74} L${f1(x1 + 4)} ${hem + 74} L${f1(x1)} ${hem + 90} Z`} fill="#8a5a22" stroke={CC_INK} strokeWidth={1.4} strokeLinejoin="round" />
        <circle cx={x0} cy={hem + 4} r={3} fill="#f2b728" stroke={CC_INK} strokeWidth={1.4} />
      </g>
    );
  };
  return (
    <div ref={ref} className="pointer-events-none absolute -top-[84px] left-[-10px] right-[-10px]" style={{ height: H }} aria-hidden="true">
      {w > 0 && (
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} className="overflow-visible">
          <path d={`M0 ${eave - 15} L${f1(w / 2)} ${peak - 15} L${f1(w)} ${eave - 15}`} stroke={CC_INK} strokeWidth={1.5} fill="none" />
          {flags}
          {rope('l')}
          {rope('r')}
          {stripes}
          <path d={seams} stroke={CC_INK} strokeWidth={1.6} fill="none" />
          <path d={scallops} stroke={CC_INK} strokeWidth={2.5} fill="none" filter="url(#ink-border)" />
          <path d={outline} stroke={CC_INK} strokeWidth={3} fill="none" strokeLinejoin="round" filter="url(#ink-border)" />
          <path d={`M${f1(w / 2)} ${peak - 22} V${peak}`} stroke={CC_INK} strokeWidth={3} strokeLinecap="round" />
          <path d={`M${f1(w / 2 + 1.5)} ${peak - 22} L${f1(w / 2 + 20)} ${peak - 16} L${f1(w / 2 + 1.5)} ${peak - 10} Z`} fill="#d63a2c" stroke={CC_INK} strokeWidth={1.4} strokeLinejoin="round" className="pennant-wave" style={{ transformBox: 'fill-box', transformOrigin: '0% 50%' }} />
          <circle cx={w / 2} cy={peak - 24} r={3.4} fill="#f2b728" stroke={CC_INK} strokeWidth={1.4} />
        </svg>
      )}
    </div>
  );
}

const f1 = (n: number) => n.toFixed(1);

/** A braided oval rug on the floor below the bookcase, warmed by the hearth. */
function BraidedRug() {
  // Braided coils, outermost first: each ring is a rope of two twisted strands.
  const rings = [
    { rx: 92, ry: 17, c: '#c44332' },
    { rx: 80, ry: 14, c: '#e8ae34' },
    { rx: 68, ry: 11, c: '#2a7349' },
    { rx: 56, ry: 8.2, c: '#f6edd6' },
    { rx: 44, ry: 5.6, c: '#c44332' },
    { rx: 32, ry: 3.2, c: '#e8ae34' },
  ];
  return (
    <div className="pointer-events-none relative mx-auto -mt-1 mb-6 aspect-[5/1] w-[82%] max-w-[520px]" aria-hidden="true">
      <div className="absolute inset-x-[-10%] -top-6 bottom-0 bg-[radial-gradient(50%_60%_at_50%_70%,rgba(235,178,56,0.22),rgba(235,178,56,0))]" />
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 200 40">
        <ellipse cx="100" cy="21" rx="99" ry="19" fill={GR_INK} />
        {rings.map((r, i) => (
          <g key={i}>
            <ellipse cx="100" cy="21" rx={r.rx} ry={r.ry} fill="none" stroke={r.c} strokeWidth={10} />
            <ellipse cx="100" cy="21" rx={r.rx} ry={r.ry} fill="none" stroke="rgba(25,23,20,0.35)" strokeWidth={10} strokeDasharray="1.2 5" />
            <ellipse cx="100" cy="21" rx={r.rx + 5.5} ry={r.ry + 5.5 * (r.ry / r.rx) + 0.6} fill="none" stroke={GR_INK} strokeWidth={0.8} />
          </g>
        ))}
        <ellipse cx="100" cy="21" rx="20" ry="1.4" fill="#2a7349" stroke={GR_INK} strokeWidth={0.8} />
      </svg>
    </div>
  );
}

/** Art above the bookcase (inside its frame). */
export function BookcaseTop({ theme }: { theme: Theme }) {
  return theme === 'circus' ? <BigTopAwning /> : null;
}

/** Art below the bookcase. */
export function BookcaseFoot({ theme }: { theme: Theme }) {
  return theme === 'greenroom' ? <BraidedRug /> : null;
}
