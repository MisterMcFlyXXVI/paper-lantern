/// <reference lib="webworker" />
import { warpImageData, type Pt } from './homography';

interface Req { id: number; bitmap: ImageBitmap; quad: Pt[]; outW: number; outH: number }

self.onmessage = (e: MessageEvent<Req>) => {
  const { id, bitmap, quad, outW, outH } = e.data;
  try {
    const sc = new OffscreenCanvas(bitmap.width, bitmap.height);
    const sctx = sc.getContext('2d', { willReadFrequently: true })!;
    sctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const src = sctx.getImageData(0, 0, sc.width, sc.height);
    sc.width = sc.height = 0;
    const out = warpImageData(src, quad, outW, outH);
    (self as unknown as Worker).postMessage({ id, ok: true, data: out }, [out.data.buffer]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: String(err) });
  }
};
