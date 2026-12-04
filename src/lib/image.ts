/** Cap DPR at 2 everywhere to avoid iOS WebKit canvas memory crashes. */
export const cappedDPR = () => Math.min(window.devicePixelRatio || 1, 2);

/** Max edge for stored high-res page images (Spyglass source). */
export const MAX_SOURCE_EDGE = 3072;

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Releases a canvas' backing store right away (important on iOS). */
export function releaseCanvas(c: HTMLCanvasElement | null | undefined) {
  if (!c) return;
  c.width = 0;
  c.height = 0;
}

export function canvasToBlob(c: HTMLCanvasElement, type = 'image/jpeg', quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('Canvas encode failed'))), type, quality),
  );
}

export async function loadBitmap(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(blob, { imageOrientation: 'from-image' });
    } catch {
      /* fall through */
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function sourceSize(src: ImageBitmap | HTMLImageElement | HTMLCanvasElement) {
  if (src instanceof HTMLImageElement) return { w: src.naturalWidth, h: src.naturalHeight };
  return { w: src.width, h: src.height };
}

export function closeSource(src: ImageBitmap | HTMLImageElement | HTMLCanvasElement | null | undefined) {
  if (!src) return;
  if ('close' in src && typeof src.close === 'function') src.close();
  else if (src instanceof HTMLCanvasElement) releaseCanvas(src);
}

/** Downscale any drawable to fit within maxEdge (never upscales). */
export function fitCanvas(
  src: CanvasImageSource,
  sw: number,
  sh: number,
  maxEdge: number,
): HTMLCanvasElement {
  const s = Math.min(1, maxEdge / Math.max(sw, sh));
  const c = makeCanvas(sw * s, sh * s);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

export async function makeThumbnail(src: CanvasImageSource, sw: number, sh: number, maxEdge = 480) {
  const c = fitCanvas(src, sw, sh, maxEdge);
  const blob = await canvasToBlob(c, 'image/jpeg', 0.82);
  releaseCanvas(c);
  return blob;
}

export function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v;
}
