import { useEffect, useRef, useState } from 'react';
import type { Page } from '../db/types';

/**
 * Keeps object URLs only for the pages that are on screen or adjacent (preload),
 * revoking everything else so long books never balloon decoded-image memory.
 * Each kept page is also decoded ahead of time (and the decoded image held) so a
 * page turn never flashes an empty sheet while a big scan decodes — iPhone/iPad
 * are slow to decode large images the first time they're drawn.
 */
export function usePageURLs(pages: Page[] | undefined, wanted: number[]) {
  const cache = useRef(new Map<string, string>());
  /** Which picture each URL was made from, so a re-cropped page gets a fresh one. */
  const blobs = useRef(new Map<string, Blob>());
  const warm = useRef(new Map<string, HTMLImageElement>());
  const [, bump] = useState(0);
  const key = wanted.join(',');

  useEffect(() => {
    if (!pages) return;
    const keep = new Set<string>();
    let changed = false;
    for (const i of wanted) {
      const p = pages[i];
      if (!p) continue;
      keep.add(p.id);
      const old = cache.current.get(p.id);
      if (!old || blobs.current.get(p.id) !== p.imageBlob) {
        // The old URL is revoked a little later, after the new picture is on screen.
        if (old) window.setTimeout(() => URL.revokeObjectURL(old), 1000);
        blobs.current.set(p.id, p.imageBlob);
        const url = URL.createObjectURL(p.imageBlob);
        cache.current.set(p.id, url);
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
        img.decode?.().catch(() => {});
        warm.current.set(p.id, img);
        changed = true;
      }
    }
    for (const [id, url] of cache.current) {
      if (!keep.has(id)) {
        URL.revokeObjectURL(url);
        cache.current.delete(id);
        const img = warm.current.get(id);
        if (img) img.src = '';
        warm.current.delete(id);
      }
    }
    if (changed) bump((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, key]);

  useEffect(
    () => () => {
      for (const url of cache.current.values()) URL.revokeObjectURL(url);
      cache.current.clear();
      warm.current.clear();
    },
    [],
  );

  return (p: Page | undefined) => (p ? cache.current.get(p.id) ?? null : null);
}
