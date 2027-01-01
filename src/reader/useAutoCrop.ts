import { useEffect, useRef, useState } from 'react';
import type { Page } from '../db/types';
import { cropTo, detectBorders } from '../lib/borders';

/** The page as it should be shown: a crop checked by hand wins over "Auto". */
async function cropped(page: Page, auto: boolean): Promise<Page> {
  const rect = page.crop !== undefined ? page.crop : auto ? await detectBorders(page.imageBlob) : null;
  if (!rect) return page;
  const cut = await cropTo(page.imageBlob, rect);
  return { ...page, imageBlob: cut.blob, width: cut.width, height: cut.height };
}

/**
 * Cropped copies of the pages that need one, made in the background starting with
 * the pages being read. The stored pages are never changed.
 */
export function useAutoCrop(pages: Page[] | undefined, on: boolean, current: number): Page[] | undefined {
  /** Source page → its cropped version (or itself when there's no border). */
  const done = useRef(new WeakMap<Page, Page>());
  const wasOn = useRef(on);
  if (wasOn.current !== on) {
    wasOn.current = on;
    done.current = new WeakMap();
  }
  const needs = (p: Page) => (on || !!p.crop) && !done.current.has(p);
  const [rev, setRev] = useState(0);
  const at = useRef(current);
  at.current = current;

  useEffect(() => {
    if (!pages) return;
    let alive = true;
    void (async () => {
      while (alive) {
        const todo = pages.filter(needs);
        if (!todo.length) break;
        const next = todo.reduce((a, b) => (Math.abs(b.pageIndex - at.current) < Math.abs(a.pageIndex - at.current) ? b : a));
        done.current.set(next, await cropped(next, on).catch(() => next));
        if (alive) setRev((n) => n + 1);
      }
    })();
    return () => {
      alive = false;
    };
  }, [pages, on]);

  const [out, setOut] = useState(pages);
  useEffect(() => {
    setOut(pages?.map((p) => done.current.get(p) ?? p));
  }, [pages, on, rev]);
  // Never hand back another book's or an older list while the new one settles.
  return out?.length === pages?.length ? out : pages;
}
