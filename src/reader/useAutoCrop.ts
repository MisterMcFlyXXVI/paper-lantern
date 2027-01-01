import { useEffect, useRef, useState } from 'react';
import type { Page } from '../db/types';
import { cropBorders } from '../lib/borders';

/**
 * "Auto" margin trim: a cropped copy of each page, made in the background starting
 * with the pages being read. The stored pages are never changed.
 */
export function useAutoCrop(pages: Page[] | undefined, on: boolean, current: number): Page[] | undefined {
  /** Source page → its cropped version (or itself when there's no border). */
  const done = useRef(new WeakMap<Page, Page>());
  const [rev, setRev] = useState(0);
  const at = useRef(current);
  at.current = current;

  useEffect(() => {
    if (!on || !pages) return;
    let alive = true;
    void (async () => {
      while (alive) {
        const todo = pages.filter((p) => !done.current.has(p));
        if (!todo.length) break;
        const next = todo.reduce((a, b) => (Math.abs(b.pageIndex - at.current) < Math.abs(a.pageIndex - at.current) ? b : a));
        const cut = await cropBorders(next.imageBlob).catch(() => null);
        done.current.set(next, cut ? { ...next, imageBlob: cut.blob, width: cut.width, height: cut.height } : next);
        if (alive) setRev((n) => n + 1);
      }
    })();
    return () => {
      alive = false;
    };
  }, [pages, on]);

  const [out, setOut] = useState(pages);
  useEffect(() => {
    setOut(on ? pages?.map((p) => done.current.get(p) ?? p) : pages);
  }, [pages, on, rev]);
  // Never hand back another book's or an older list while the new one settles.
  return out?.length === pages?.length ? out : pages;
}
