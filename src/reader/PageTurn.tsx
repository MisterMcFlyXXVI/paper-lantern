/**
 * Tactile page turns. In spread mode a "leaf" (the turning sheet) rotates in 3D
 * around the spine with the outgoing page on its front face and the incoming
 * facing page on its back, while the pages underneath are already swapped — just
 * like a real picture book. Single-page mode peels the page away around its
 * spine edge (left going forward, right going back). Pure CSS transforms (GPU-composited), with shading overlays that
 * darken as the sheet lifts and a soft shadow cast on the page beneath.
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

type UrlFor = (p: Page) => string | null;

function PageImg({ page, urlFor }: { page: Page; urlFor: UrlFor }) {
  const url = urlFor(page);
  return url ? <img src={url} alt="" draggable={false} /> : null;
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
    <div className="absolute bg-walnut-2 shadow-[0_10px_40px_rgba(0,0,0,0.6)]" style={{ left: box.x, top: box.y, width: box.w, height: box.h }}>
      {url && <img ref={imgRef} src={url} alt={`Page ${page.pageIndex + 1}`} draggable={false} decoding="async" className="h-full w-full" />}
      {showGutter && side !== 'center' && (
        <div
          className="pointer-events-none absolute inset-y-0"
          style={{
            width: '14%',
            [side === 'left' ? 'right' : 'left']: 0,
            background: `linear-gradient(${side === 'left' ? '90deg' : '270deg'}, rgba(0,0,0,0) 0%, rgba(0,0,0,0.05) 45%, rgba(20,12,6,0.2) 85%, rgba(10,6,3,0.34) 100%)`,
          }}
        />
      )}
    </div>
  );
}

/** Dark crease line running down the spine between two facing pages. */
export function SpineCrease({ slots }: { slots: Slot[] }) {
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
        background:
          'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.18) 38%, rgba(0,0,0,0.5) 50%, rgba(0,0,0,0.18) 62%, rgba(0,0,0,0) 100%)',
      }}
    />
  );
}

/** Warm highlight along the bending spine edge of a turning sheet. */
function Sheen({ hinge }: { hinge: 'left' | 'right' }) {
  return (
    <div
      className="leaf-sheen"
      style={{
        background: `linear-gradient(${hinge === 'left' ? '90deg' : '270deg'}, rgba(255,236,204,0.0) 0%, rgba(255,236,204,0.55) 3%, rgba(255,226,186,0.18) 11%, rgba(255,226,186,0) 26%, rgba(255,240,220,0.10) 58%, rgba(255,240,220,0) 74%)`,
      }}
    />
  );
}

/**
 * Shadow the lifting sheet casts on a page beneath it. `anchor` is the hinge
 * side; `phase` says whether the sheet is leaving this page (shrinks toward the
 * hinge as the sheet lifts) or landing on it (grows out from the hinge).
 */
function CastShadow({ box, anchor, phase }: { box: { x: number; y: number; w: number; h: number }; anchor: 'left' | 'right'; phase: 'leave' | 'land' }) {
  return (
    <div className="pointer-events-none absolute overflow-hidden" style={{ left: box.x, top: box.y, width: box.w, height: box.h }}>
      <div
        className="turn-cast"
        style={{
          transformOrigin: `${anchor} center`,
          background: `linear-gradient(${anchor === 'left' ? '90deg' : '270deg'}, rgba(12,8,4,0.62) 0%, rgba(12,8,4,0.34) 22%, rgba(12,8,4,0.12) 55%, rgba(12,8,4,0) 100%)`,
          animationName: phase === 'leave' ? 'cast-leave' : 'cast-land',
        }}
      />
    </div>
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
      <div className="turn-space absolute inset-0">
        {base && <StaticPage slot={base} urlFor={urlFor} showGutter={false} />}
        {base && <CastShadow box={base.box} anchor={hinge} phase="leave" />}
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
              <div
                className="leaf-shade"
                style={{
                  background: `linear-gradient(${hinge === 'left' ? '90deg' : '270deg'}, rgba(0,0,0,0.02), rgba(0,0,0,0.42))`,
                  animationName: 'shade-rise',
                }}
              />
              <Sheen hinge={hinge} />
            </div>
          </div>
        )}
      </div>
    );
  }

  // Spread: base shows the pages that stay visible, leaf turns over the spine.
  const fromL = slotOn(from, 'left'), fromR = slotOn(from, 'right');
  const toL = slotOn(to, 'left'), toR = slotOn(to, 'right');
  const baseL = dir > 0 ? fromL : toL;
  const baseR = dir > 0 ? toR : fromR;
  const front = dir > 0 ? fromR : fromL;
  const back = dir > 0 ? toL : toR;
  const leafBox = front?.box ?? back?.box;
  // The page being uncovered (sheet lifts off it) and the one it lands on.
  const leaving = dir > 0 ? baseR : baseL;
  const landing = dir > 0 ? baseL ?? toL : baseR ?? toR;

  return (
    <div className="turn-space absolute inset-0">
      {baseL && <StaticPage slot={baseL} urlFor={urlFor} showGutter />}
      {baseR && <StaticPage slot={baseR} urlFor={urlFor} showGutter />}
      {leaving && <CastShadow box={leaving.box} anchor={dir > 0 ? 'left' : 'right'} phase="leave" />}
      {landing && <CastShadow box={landing.box} anchor={dir > 0 ? 'right' : 'left'} phase="land" />}
      {leafBox && (
        <div
          className="leaf"
          style={{
            left: leafBox.x,
            top: leafBox.y,
            width: leafBox.w,
            height: leafBox.h,
            transformOrigin: dir > 0 ? 'left center' : 'right center',
            animationName: dir > 0 ? 'leaf-fwd' : 'leaf-back',
          }}
        >
          <div className="leaf-face">
            {front && <PageImg page={front.page} urlFor={urlFor} />}
            <div
              className="leaf-shade"
              style={{
                background: `linear-gradient(${dir > 0 ? '90deg' : '270deg'}, rgba(0,0,0,0.5), rgba(0,0,0,0.08) 60%, rgba(255,250,240,0.06))`,
                animationName: 'shade-rise',
              }}
            />
            <Sheen hinge={dir > 0 ? 'left' : 'right'} />
          </div>
          <div className="leaf-face leaf-back">
            {back && <PageImg page={back.page} urlFor={urlFor} />}
            <div
              className="leaf-shade"
              style={{
                // The back face is mirrored, so its spine edge is on the opposite local side.
                background: `linear-gradient(${dir > 0 ? '270deg' : '90deg'}, rgba(0,0,0,0.5), rgba(0,0,0,0.08) 60%)`,
                animationName: 'shade-fall',
              }}
            />
            <Sheen hinge={dir > 0 ? 'right' : 'left'} />
          </div>
        </div>
      )}
    </div>
  );
}
