/**
 * Tactile page turns. In spread mode a "leaf" (the turning sheet) rotates in 3D
 * around the spine with the outgoing page on its front face and the incoming
 * facing page on its back, while the pages underneath are already swapped — just
 * like a real picture book. Single-page mode peels the page away around its
 * left edge. Pure CSS transforms (GPU-composited), with shading overlays that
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

export const TURN_MS = 680;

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

export function PageTurnLayer({ turn, urlFor }: { turn: Turn; urlFor: UrlFor }) {
  const { from, to, dir } = turn;
  const single = from[0]?.side === 'center' || to[0]?.side === 'center';

  if (single) {
    const base = dir > 0 ? to[0] : from[0];
    const leaf = dir > 0 ? from[0] : to[0];
    return (
      <div className="turn-space absolute inset-0">
        {base && <StaticPage slot={base} urlFor={urlFor} showGutter={false} />}
        {leaf && (
          <div
            className="leaf"
            style={{
              left: leaf.box.x,
              top: leaf.box.y,
              width: leaf.box.w,
              height: leaf.box.h,
              transformOrigin: 'left center',
              animationName: dir > 0 ? 'leaf-peel-fwd' : 'leaf-peel-back',
            }}
          >
            <div className="leaf-face shadow-[0_10px_40px_rgba(0,0,0,0.6)]">
              <PageImg page={leaf.page} urlFor={urlFor} />
              <div
                className="leaf-shade"
                style={{
                  background: 'linear-gradient(90deg, rgba(0,0,0,0.05), rgba(0,0,0,0.45))',
                  animationName: dir > 0 ? 'shade-rise' : 'shade-fall',
                }}
              />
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
  // Where the turning sheet's shadow falls (the side it is travelling over).
  const shadowBox = dir > 0 ? baseL?.box ?? toL?.box : baseR?.box ?? toR?.box;

  return (
    <div className="turn-space absolute inset-0">
      {baseL && <StaticPage slot={baseL} urlFor={urlFor} showGutter />}
      {baseR && <StaticPage slot={baseR} urlFor={urlFor} showGutter />}
      {shadowBox && (
        <div
          className="leaf-shade"
          style={{
            left: shadowBox.x,
            top: shadowBox.y,
            width: shadowBox.w,
            height: shadowBox.h,
            inset: 'auto',
            position: 'absolute',
            background: `linear-gradient(${dir > 0 ? '270deg' : '90deg'}, rgba(0,0,0,0.45), rgba(0,0,0,0) 70%)`,
            animationName: 'cast-shadow',
          }}
        />
      )}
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
          </div>
          <div className="leaf-face leaf-back">
            {back && <PageImg page={back.page} urlFor={urlFor} />}
            <div
              className="leaf-shade"
              style={{
                // The back face is mirrored, so its spine edge is on the opposite local side.
                background: `linear-gradient(${dir > 0 ? '90deg' : '270deg'}, rgba(0,0,0,0.5), rgba(0,0,0,0.08) 60%)`,
                animationName: 'shade-fall',
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
