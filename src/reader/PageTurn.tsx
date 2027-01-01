/**
 * Tactile page turns. In spread mode a "leaf" (the turning sheet) rotates in 3D
 * around the spine with the outgoing page on its front face and the incoming
 * facing page on its back, while the pages underneath are already swapped — just
 * like a real picture book. Single-page mode peels the page away around its
 * spine edge (left going forward, right going back). Pure CSS transforms (GPU-composited).
 *
 * Lighting is deliberately simple: each face of the sheet carries the same fixed
 * spine shading as a resting page (so lift-off and landing match the still page
 * exactly), plus one soft darkening that follows the sheet's angle and is zero
 * whenever it lies flat. Nothing is drawn on the pages underneath.
 */
import type { Page } from '../db/types';
import { slotOn, type Slot } from './layout';

export interface Turn {
  id: number;
  dir: 1 | -1;
  from: Slot[];
  to: Slot[];
}

/** Matches --turn-ms in index.css. */
export const TURN_MS = 650;
/** Once the sheet has landed, the turn fades into the still pages drawn beneath it (matches .turn-fade). */
export const TURN_FADE_MS = 180;

type UrlFor = (p: Page) => string | null;

/** A page cropped by hand isn't also zoomed by the book's percentage trim. */
const ownCrop = (p: Page) => (p.crop !== undefined ? ({ '--page-zoom': 1 } as React.CSSProperties) : undefined);

function PageImg({ page, urlFor }: { page: Page; urlFor: UrlFor }) {
  const url = urlFor(page);
  return url ? <img src={url} alt="" draggable={false} className="page-img" style={ownCrop(page)} /> : null;
}

/** Static page with inner-edge curvature shading for spreads. */
export function StaticPage({
  slot,
  urlFor,
  imgRef,
  showGutter,
}: {
  slot: Slot;
  urlFor: UrlFor;
  imgRef?: (el: HTMLImageElement | null) => void;
  showGutter: boolean;
}) {
  const { box, page, side } = slot;
  const url = urlFor(page);
  return (
    <div className="absolute bg-walnut-2" style={{ left: box.x, top: box.y, width: box.w, height: box.h }}>
      {/* The drop shadow sits behind every page (negative z-index, so the parent
          must be isolated): one page's shadow never darkens its facing page. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 shadow-[0_10px_40px_rgba(0,0,0,0.6)]" />
      {/* The image is clipped to the page box so a per-book margin trim can zoom it in. */}
      {url && (
        <div className="absolute inset-0 overflow-hidden">
          <img ref={imgRef} src={url} alt={`Page ${page.pageIndex + 1}`} draggable={false} decoding="async" className="page-img h-full w-full" style={ownCrop(page)} />
        </div>
      )}
      {showGutter && <Gutter side={side} />}
    </div>
  );
}

/** Soft curve shading by the spine on a page of a spread. */
function Gutter({ side }: { side: Slot['side'] }) {
  if (side === 'center') return null;
  return (
    <div
      className="pointer-events-none absolute inset-y-0"
      style={{
        width: '14%',
        [side === 'left' ? 'right' : 'left']: 0,
        background: `linear-gradient(${side === 'left' ? '90deg' : '270deg'}, rgba(0,0,0,0) 0%, rgba(0,0,0,0.05) 45%, rgba(20,12,6,0.2) 85%, rgba(10,6,3,0.34) 100%)`,
      }}
    />
  );
}

/** Darkening of the turning sheet as it stands up; `hinge` is its spine edge on screen. */
function Shade({ hinge, phase }: { hinge: 'left' | 'right'; phase: 'in' | 'out' }) {
  return (
    <div
      className="leaf-shade"
      style={{
        background: `linear-gradient(${hinge === 'left' ? '90deg' : '270deg'}, rgba(0,0,0,0.4), rgba(0,0,0,0.18))`,
        animationName: phase === 'in' ? 'shade-in' : 'shade-out',
      }}
    />
  );
}

/** Dark crease line running down the spine between two facing pages. */
export function SpineCrease({ slots, lift }: { slots: Slot[]; lift?: boolean }) {
  const l = slotOn(slots, 'left');
  const r = slotOn(slots, 'right');
  if (!l || !r) return null;
  const x = l.box.x + l.box.w;
  const w = Math.max(10, l.box.w * 0.035);
  return (
    <div
      className="pointer-events-none absolute"
      style={{
        left: x - w / 2,
        top: l.box.y,
        width: w,
        height: l.box.h,
        // During a turn the crease sits just above the sheet (which rides 2px up),
        // so it never vanishes and pops back when the turn ends.
        transform: lift ? 'translateZ(3px)' : undefined,
        background:
          'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.18) 38%, rgba(0,0,0,0.5) 50%, rgba(0,0,0,0.18) 62%, rgba(0,0,0,0) 100%)',
      }}
    />
  );
}

export function PageTurnLayer({ turn, urlFor }: { turn: Turn; urlFor: UrlFor }) {
  const { from, to, dir } = turn;
  const single = from[0]?.side === 'center' || to[0]?.side === 'center';

  if (single) {
    // The outgoing page hinges away from its spine edge (left going forward,
    // right going back) and the incoming page is already lying underneath.
    const base = to[0];
    const leaf = from[0];
    const hinge = dir > 0 ? 'left' : 'right';
    return (
      <div className="turn-fade absolute inset-0">
      <div className="turn-space absolute inset-0">
        <div className="absolute inset-0 isolate">{base && <StaticPage slot={base} urlFor={urlFor} showGutter={false} />}</div>
        {leaf && (
          <div
            className="leaf"
            style={{
              left: leaf.box.x,
              top: leaf.box.y,
              width: leaf.box.w,
              height: leaf.box.h,
              transformOrigin: `${hinge} center`,
              animationName: dir > 0 ? 'leaf-peel-fwd' : 'leaf-peel-back',
            }}
          >
            <div className="leaf-face shadow-[0_10px_40px_rgba(0,0,0,0.6)]">
              <PageImg page={leaf.page} urlFor={urlFor} />
              <Shade hinge={hinge} phase="in" />
            </div>
          </div>
        )}
      </div>
      </div>
    );
  }

  // Spread: the pages underneath are already the ones that stay visible, and one
  // sheet turns over the spine — outgoing page on its front, incoming on its back.
  const fromL = slotOn(from, 'left'), fromR = slotOn(from, 'right');
  const toL = slotOn(to, 'left'), toR = slotOn(to, 'right');
  const baseL = dir > 0 ? fromL : toL;
  const baseR = dir > 0 ? toR : fromR;
  const front = dir > 0 ? fromR : fromL;
  const back = dir > 0 ? toL : toR;
  const leafBox = front?.box ?? back?.box;
  const hinge = dir > 0 ? 'left' : 'right';
  const landHinge = dir > 0 ? 'right' : 'left';

  return (
    <div className="turn-fade absolute inset-0">
      <div className="turn-space absolute inset-0">
      <div className="absolute inset-0 isolate">
        {baseL && <StaticPage slot={baseL} urlFor={urlFor} showGutter />}
        {baseR && <StaticPage slot={baseR} urlFor={urlFor} showGutter />}
      </div>
      {leafBox && (
        <div
          className="leaf"
          style={{
            left: leafBox.x,
            top: leafBox.y,
            width: leafBox.w,
            height: leafBox.h,
            transformOrigin: `${hinge} center`,
            animationName: dir > 0 ? 'leaf-fwd' : 'leaf-back',
          }}
        >
          <div className="leaf-face leaf-front">
            {front && <PageImg page={front.page} urlFor={urlFor} />}
            {front && <Gutter side={front.side} />}
            <Shade hinge={hinge} phase="in" />
          </div>
          {/* The back face's own coordinates match the screen once it has landed. */}
          <div className="leaf-face leaf-back">
            {back && <PageImg page={back.page} urlFor={urlFor} />}
            {back && <Gutter side={back.side} />}
            <Shade hinge={landHinge} phase="out" />
          </div>
        </div>
      )}
      {baseL && baseR && <SpineCrease slots={[baseL, baseR]} lift />}
    </div>
    </div>
  );
}
