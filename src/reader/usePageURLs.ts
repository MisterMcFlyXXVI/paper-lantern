import { useEffect, useRef, useState } from 'react';
import type { Page } from '../db/types';

/**
 * Keeps object URLs only for the pages that are on screen or adjacent (preload),
 * revoking everything else so long books never balloon decoded-image memory.
 */
export function usePageURLs(pages: Page[] | undefined, wanted: number[]) {
  const cache = useRef(new Map<string, string>());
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
      if (!cache.current.has(p.id)) {
        cache.current.set(p.id, URL.createObjectURL(p.imageBlob));
        changed = true;
      }
    }
    for (const [id, url] of cache.current) {
      if (!keep.has(id)) {
        URL.revokeObjectURL(url);
        cache.current.delete(id);
      }
    }
    if (changed) bump((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, key]);

  useEffect(
    () => () => {
      for (const url of cache.current.values()) URL.revokeObjectURL(url);
      cache.current.clear();
    },
    [],
  );

  return (p: Page | undefined) => (p ? cache.current.get(p.id) ?? null : null);
}
