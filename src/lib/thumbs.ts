import { useEffect, useState } from 'react';
import { loadBitmap, makeThumbnail, closeSource, sourceSize } from './image';

/**
 * Small JPEG thumbnails for page grids, made one at a time (so a 60-page book
 * doesn't decode 60 full-resolution scans at once) and cached per Blob.
 */
const cache = new WeakMap<Blob, Promise<Blob>>();
let chain: Promise<unknown> = Promise.resolve();

function thumbFor(blob: Blob, edge: number): Promise<Blob> {
  let p = cache.get(blob);
  if (!p) {
    p = chain.then(async () => {
      const img = await loadBitmap(blob);
      const { w, h } = sourceSize(img);
      const t = await makeThumbnail(img, w, h, edge);
      closeSource(img);
      return t;
    });
    chain = p.catch(() => {});
    cache.set(blob, p);
  }
  return p;
}

export function useThumbURL(blob: Blob | null | undefined, edge = 360) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    let alive = true;
    let u: string | null = null;
    thumbFor(blob, edge)
      .then((t) => {
        if (!alive) return;
        u = URL.createObjectURL(t);
        setUrl(u);
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [blob, edge]);
  return url;
}
