import type { Pt } from './homography';

export const SINGLE_ASPECT = 0.75; // portrait page
export const SPREAD_ASPECT = 1.45; // two portrait pages side by side

/** Framing guide rect (container px) for a container of size cw×ch. */
export function guideRect(cw: number, ch: number, mode: 'single' | 'spread') {
  const ar = mode === 'single' ? SINGLE_ASPECT : SPREAD_ASPECT;
  let w = cw * 0.86;
  let h = w / ar;
  if (h > ch * 0.78) {
    h = ch * 0.78;
    w = h * ar;
  }
  return { x: (cw - w) / 2, y: (ch - h) / 2, w, h };
}

/** Map the guide (in an object-fit:cover video box) to normalised video corners. */
export function guideToVideoCorners(cw: number, ch: number, vw: number, vh: number, mode: 'single' | 'spread'): Pt[] {
  const g = guideRect(cw, ch, mode);
  const s = Math.max(cw / vw, ch / vh);
  const ox = (cw - vw * s) / 2;
  const oy = (ch - vh * s) / 2;
  const n = (x: number, y: number): Pt => [
    Math.min(1, Math.max(0, (x - ox) / s / vw)),
    Math.min(1, Math.max(0, (y - oy) / s / vh)),
  ];
  return [n(g.x, g.y), n(g.x + g.w, g.y), n(g.x + g.w, g.y + g.h), n(g.x, g.y + g.h)];
}

export const DEFAULT_CORNERS: Pt[] = [
  [0.05, 0.05],
  [0.95, 0.05],
  [0.95, 0.95],
  [0.05, 0.95],
];
