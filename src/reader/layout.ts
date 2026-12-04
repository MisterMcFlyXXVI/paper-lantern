import type { Page } from '../db/types';

type PageShape = Pick<Page, 'width' | 'height'> & { half?: Page['half']; kind?: Page['kind'] };

/** A page that is already a full two-page spread (a wide scan or PDF page). */
export const WIDE_PAGE = 1.4;
export const isWide = (p: Pick<Page, 'width' | 'height'>) => p.width / p.height > WIDE_PAGE;

/**
 * Group pages into "views" (what's on screen at once). In two-page mode:
 * - halves cut from the same spread always pair (left + right),
 * - pages that are already wide spreads stand alone,
 * - other pages pair up in runs. `coverSolo` decides the first run: true keeps
 *   the first page alone (a cover), false pairs it with the next page.
 */
export function buildViews(pages: PageShape[], spread: boolean, coverSolo = true): number[][] {
  const n = pages.length;
  if (!spread) return Array.from({ length: n }, (_, i) => [i]);
  const isPair = (i: number) => pages[i]?.half === 'left' && pages[i + 1]?.half === 'right';
  const views: number[][] = [];
  let firstRun = true;
  let i = 0;
  while (i < n) {
    // Full spreads and the bookplate stand alone (and don't shift the cover pairing).
    if (isWide(pages[i]) || pages[i].kind === 'bookplate') {
      views.push([i++]);
      continue;
    }
    if (isPair(i)) {
      views.push([i, i + 1]);
      i += 2;
      continue;
    }
    let j = i;
    while (j < n && !isWide(pages[j]) && !isPair(j) && pages[j].kind !== 'bookplate') j++;
    let k = i;
    if (firstRun && coverSolo) views.push([k++]);
    for (; k < j; k += 2) views.push(k + 1 < j ? [k, k + 1] : [k]);
    firstRun = false;
    i = j;
  }
  return views;
}

/** Can two-page mode actually put two pages side by side anywhere in this book? */
export const hasPairs = (pages: PageShape[], coverSolo: boolean) => buildViews(pages, true, coverSolo).some((v) => v.length === 2);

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
export function wantsTwoPages(mode: 'single' | 'spread' | 'auto', vw: number, vh: number, pages: Pick<Page, 'width' | 'height'>[] | undefined) {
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
  if (isWide(p)) {
    // Already a full spread: let it fill the screen.
    const [box] = fitRow([p], w, h, pad);
    return [{ page: p, box, side: 'center' }];
  }
  const [l, r] = fitRow([p, p], w, h, pad);
  const right = p.half ? p.half === 'right' : isCoverView || p.kind === 'bookplate';
  return right ? [{ page: p, box: r, side: 'right' }] : [{ page: p, box: l, side: 'left' }];
}

export const slotOn = (slots: Slot[], side: Side) => slots.find((s) => s.side === side);
