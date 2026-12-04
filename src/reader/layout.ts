import type { Page } from '../db/types';

/**
 * Group pages into "views". Spread mode follows picture-book convention:
 * the cover stands alone on the right, then facing pairs (1,2), (3,4)…
 */
export function buildViews(pageCount: number, spread: boolean, coverSolo = true): number[][] {
  if (!spread) return Array.from({ length: pageCount }, (_, i) => [i]);
  const start = coverSolo ? 1 : 0;
  const views: number[][] = coverSolo && pageCount ? [[0]] : [];
  for (let i = start; i < pageCount; i += 2) views.push(i + 1 < pageCount ? [i, i + 1] : [i]);
  return views;
}

export function viewIndexForPage(views: number[][], page: number) {
  const i = views.findIndex((v) => v.includes(page));
  return i < 0 ? 0 : i;
}

export interface Box { x: number; y: number; w: number; h: number }

/** Fit a row of pages (equal heights) inside a container, returning each page box. */
export function fitRow(pages: Pick<Page, 'width' | 'height'>[], cw: number, ch: number, pad = 0): Box[] {
  if (!pages.length) return [];
  const ars = pages.map((p) => p.width / p.height);
  const total = ars.reduce((a, b) => a + b, 0);
  const aw = Math.max(1, cw - pad * 2);
  const ah = Math.max(1, ch - pad * 2);
  let h = ah;
  let w = h * total;
  if (w > aw) {
    w = aw;
    h = w / total;
  }
  let x = (cw - w) / 2;
  const y = (ch - h) / 2;
  return ars.map((ar) => {
    const b = { x, y, w: h * ar, h };
    x += b.w;
    return b;
  });
}

/** Portrait-ish pages pair nicely side by side; wide pages read better one at a time. */
export function pagesArePortrait(pages: Pick<Page, 'width' | 'height'>[]) {
  const sample = pages.slice(1, 5).length ? pages.slice(1, 5) : pages.slice(0, 1);
  if (!sample.length) return false;
  return sample.reduce((a, p) => a + p.width / p.height, 0) / sample.length < 1.1;
}

/**
 * One page or two? Portrait screens always show one page (two would be too small).
 * In landscape the reader's choice wins ('single' / 'spread'); 'auto' pairs portrait pages.
 */
export function useTwoPages(mode: 'single' | 'spread' | 'auto', vw: number, vh: number, pages: Pick<Page, 'width' | 'height'>[] | undefined) {
  if (!pages || pages.length < 2 || vw <= vh) return false;
  if (mode === 'spread') return true;
  if (mode === 'single') return false;
  return vw >= 560 && pagesArePortrait(pages);
}

export type Side = 'left' | 'right' | 'center';
export interface Slot { page: Page; box: Box; side: Side }

/**
 * Place a view's pages like an open book. In spread mode a lone cover sits on the
 * right of the spine and a lone final page on the left, so page turns pivot on a
 * consistent spine position.
 */
export function layoutView(
  viewPages: Page[],
  spread: boolean,
  isCoverView: boolean,
  totalPages: number,
  w: number,
  h: number,
  pad: number,
): Slot[] {
  if (!viewPages.length) return [];
  if (!spread || totalPages <= 1) {
    const [box] = fitRow([viewPages[0]], w, h, pad);
    return [{ page: viewPages[0], box, side: 'center' }];
  }
  if (viewPages.length === 2) {
    const [l, r] = fitRow(viewPages, w, h, pad);
    return [
      { page: viewPages[0], box: l, side: 'left' },
      { page: viewPages[1], box: r, side: 'right' },
    ];
  }
  const p = viewPages[0];
  const [l, r] = fitRow([p, p], w, h, pad);
  return isCoverView ? [{ page: p, box: r, side: 'right' }] : [{ page: p, box: l, side: 'left' }];
}

export const slotOn = (slots: Slot[], side: Side) => slots.find((s) => s.side === side);
