import { warpImageData, quadOutputSize, type Pt } from './homography';
import { makeCanvas, releaseCanvas, loadBitmap, sourceSize, closeSource } from '../lib/image';

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { resolve: (d: ImageData) => void; reject: (e: unknown) => void }>();

function getWorker(): Worker | null {
  if (worker) return worker;
  if (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined') return null;
  try {
    worker = new Worker(new URL('./warp.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if (e.data.ok) p.resolve(e.data.data);
      else p.reject(new Error(e.data.error));
    };
    worker.onerror = () => {
      for (const p of pending.values()) p.reject(new Error('warp worker failed'));
      pending.clear();
      worker?.terminate();
      worker = null;
    };
    return worker;
  } catch {
    return null;
  }
}

/**
 * Flatten an angled page photo: warp the normalised corner quad (TL,TR,BR,BL in 0..1)
 * of `blob` into an upright rectangle canvas.
 */
export async function warpPhoto(blob: Blob, corners: Pt[], maxEdge = 4096): Promise<HTMLCanvasElement> {
  const img = await loadBitmap(blob);
  const { w: iw, h: ih } = sourceSize(img);
  const quad = corners.map(([x, y]) => [x * iw, y * ih] as Pt);
  const { w, h } = quadOutputSize(quad, maxEdge);

  let data: ImageData;
  const wk = getWorker();
  if (wk && img instanceof ImageBitmap) {
    const id = ++seq;
    data = await new Promise<ImageData>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      wk.postMessage({ id, bitmap: img, quad, outW: w, outH: h }, [img]);
    });
  } else {
    const sc = makeCanvas(iw, ih);
    const sctx = sc.getContext('2d', { willReadFrequently: true })!;
    sctx.drawImage(img, 0, 0);
    closeSource(img);
    const src = sctx.getImageData(0, 0, iw, ih);
    releaseCanvas(sc);
    data = warpImageData(src, quad, w, h);
  }
  const out = makeCanvas(w, h);
  out.getContext('2d')!.putImageData(data, 0, 0);
  return out;
}

/** Split a flattened two-page spread down the centre gutter. */
export function splitSpread(c: HTMLCanvasElement, gutter = 0.5): [HTMLCanvasElement, HTMLCanvasElement] {
  const cut = Math.round(c.width * gutter);
  const l = makeCanvas(cut, c.height);
  l.getContext('2d')!.drawImage(c, 0, 0, cut, c.height, 0, 0, cut, c.height);
  const r = makeCanvas(c.width - cut, c.height);
  r.getContext('2d')!.drawImage(c, cut, 0, c.width - cut, c.height, 0, 0, c.width - cut, c.height);
  return [l, r];
}
