/** Perspective (projective) mapping utilities for the 4-corner deskew cropper. */
export type Pt = [number, number];

export interface Homography {
  a: number; b: number; c: number;
  d: number; e: number; f: number;
  g: number; h: number;
}

/** Unit square (u,v ∈ [0,1]) → quad (TL, TR, BR, BL). Heckbert's closed form. */
export function squareToQuad(q: Pt[]): Homography {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let g = 0, h = 0;
  if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
    const den = dx1 * dy2 - dx2 * dy1 || 1e-9;
    g = (dx3 * dy2 - dx2 * dy3) / den;
    h = (dx1 * dy3 - dx3 * dy1) / den;
  }
  return {
    a: x1 - x0 + g * x1, b: x3 - x0 + h * x3, c: x0,
    d: y1 - y0 + g * y1, e: y3 - y0 + h * y3, f: y0,
    g, h,
  };
}

export function applyH(H: Homography, u: number, v: number): Pt {
  const w = H.g * u + H.h * v + 1;
  return [(H.a * u + H.b * v + H.c) / w, (H.d * u + H.e * v + H.f) / w];
}

const dist = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]);

/** Natural output size for a quad, capped by maxEdge / maxPixels. */
export function quadOutputSize(q: Pt[], maxEdge = 4096, maxPixels = 16_000_000) {
  let w = Math.max(dist(q[0], q[1]), dist(q[3], q[2]));
  let h = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
  let k = Math.min(1, maxEdge / Math.max(w, h));
  if (w * h * k * k > maxPixels) k *= Math.sqrt(maxPixels / (w * h * k * k));
  w = Math.max(16, Math.round(w * k));
  h = Math.max(16, Math.round(h * k));
  return { w, h };
}

/**
 * Inverse-map warp with bilinear sampling: for each output pixel compute the
 * source position via the homography and blend the 4 nearest texels.
 */
export function warpImageData(src: ImageData, quad: Pt[], outW: number, outH: number): ImageData {
  const H = squareToQuad(quad);
  const out = new ImageData(outW, outH);
  const s = src.data;
  const o = out.data;
  const sw = src.width;
  const sh = src.height;
  const maxX = sw - 1;
  const maxY = sh - 1;
  for (let y = 0; y < outH; y++) {
    const v = (y + 0.5) / outH;
    // Incremental evaluation along the row (projective numerators/denominator are linear in u).
    const du = 1 / outW;
    let u = 0.5 * du;
    let nx = H.a * u + H.b * v + H.c;
    let ny = H.d * u + H.e * v + H.f;
    let nw = H.g * u + H.h * v + 1;
    const dnx = H.a * du, dny = H.d * du, dnw = H.g * du;
    let oi = y * outW * 4;
    for (let x = 0; x < outW; x++) {
      let fx = nx / nw - 0.5;
      let fy = ny / nw - 0.5;
      if (fx < 0) fx = 0; else if (fx > maxX) fx = maxX;
      if (fy < 0) fy = 0; else if (fy > maxY) fy = maxY;
      const x0 = fx | 0, y0 = fy | 0;
      const x1 = x0 < maxX ? x0 + 1 : x0;
      const y1 = y0 < maxY ? y0 + 1 : y0;
      const ax = fx - x0, ay = fy - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4;
      const w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
      o[oi] = s[i00] * w00 + s[i10] * w10 + s[i01] * w01 + s[i11] * w11;
      o[oi + 1] = s[i00 + 1] * w00 + s[i10 + 1] * w10 + s[i01 + 1] * w01 + s[i11 + 1] * w11;
      o[oi + 2] = s[i00 + 2] * w00 + s[i10 + 2] * w10 + s[i01 + 2] * w01 + s[i11 + 2] * w11;
      o[oi + 3] = 255;
      oi += 4;
      nx += dnx; ny += dny; nw += dnw;
    }
  }
  return out;
}
