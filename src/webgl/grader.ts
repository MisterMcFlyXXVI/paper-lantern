/**
 * Illustration-safe colour grading for scanned picture-book pages (WebGL2).
 *
 * Designed for watercolour / gouache / pastel art — not document binarisation.
 * Every stage is a gentle, bounded adjustment:
 *   1. Paper white-balance: divide out the sampled paper tint (e.g. yellow lamp cast),
 *      aiming at a warm cream rather than sterile white so paper grain stays creamy.
 *   2. Shadow lift: uses a heavily-blurred mip level as a local illumination estimate
 *      and gently flattens dark falloff (vignetting) — a soft flat-field — while sparing
 *      bright pastel regions and never lifting black ink outlines.
 *   3. Spine gutter lift: a horizontal falloff from the spine position that brightens
 *      darker *midtones* near the inner edge (curved-page shadow). Pixels much darker
 *      than their neighbourhood (ink lines) are explicitly protected.
 *   4. Specular roll-off: only near-clipped, low-chroma pixels that stand above the
 *      local paper level (ceiling-light reflections) are compressed with a soft knee
 *      that preserves hue ratios, then desaturated toward warm paper / re-tinted from
 *      the surrounding pigment. Saturated yellows, peaches and sky blues are untouched.
 *   5. Vibrance + gentle S-curve contrast to restore washed-out pigment.
 */
import type { FilterSettings } from '../db/types';

const VERT = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_tex;
uniform float u_enabled;
uniform vec3  u_paper;
uniform float u_wb;
uniform float u_warmth;
uniform float u_shadow;
uniform float u_glare;
uniform float u_vibrance;
uniform float u_contrast;
uniform float u_exposure;
uniform float u_lod;
uniform float u_gutter;   // 0..1 strength
uniform float u_gutterX;  // spine x in 0..1, <0 = no gutter
uniform float u_gutterW;  // falloff width as a fraction of page width

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

float luma(vec3 c) { return dot(c, LUMA); }

vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 toGamma(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }

void main() {
  vec3 src = texture(u_tex, v_uv).rgb;
  if (u_enabled < 0.5) { outColor = vec4(src, 1.0); return; }

  // Local neighbourhood colour (very low mip = soft illumination estimate).
  vec3 local = textureLod(u_tex, v_uv, u_lod).rgb;
  vec3 c = toLinear(src);
  vec3 lc = toLinear(local);

  // --- 1. Exposure ---
  float ex = exp2(u_exposure);
  c *= ex; lc *= ex;

  // --- 2. Paper white balance toward warm cream ---
  vec3 paper = toLinear(max(u_paper, vec3(0.05)));
  float pl = luma(paper);
  const vec3 cream = vec3(1.0, 0.962, 0.885);
  vec3 gain = (pl / paper) * cream;
  gain /= max(max(gain.r, gain.g), gain.b);
  // Lift paper brightness toward ~0.88 linear without clipping.
  gain *= clamp(0.88 / max(luma(paper * gain), 0.05), 1.0, 1.6);
  vec3 wbGain = mix(vec3(1.0), gain, u_wb);
  c *= wbGain; lc *= wbGain;

  // Warmth (post-balance creative tint)
  vec3 warm = vec3(1.0 + 0.07 * u_warmth, 1.0 + 0.01 * u_warmth, 1.0 - 0.09 * u_warmth);
  c *= warm; lc *= warm;

  // Ink protection: pixels far darker than their neighbourhood are line work,
  // not shadow, so lifts must leave them alone.
  float L  = luma(c);
  float LL = max(luma(lc), 1e-3);
  float ink = 1.0 - smoothstep(0.12, 0.38, L / LL);
  float paperL = clamp(luma(paper * wbGain * warm), 0.4, 0.95);

  // --- 3. Shadow lift (local flat-field) ---
  float darkness = 1.0 - smoothstep(0.18, 0.62, LL);          // only where the area is dim
  float ffGain = clamp(0.72 / LL, 1.0, 3.0);
  float tonalProtect = 1.0 - smoothstep(0.55, 0.9, L);        // protect pastel highlights
  float lift = mix(1.0, ffGain, u_shadow * darkness * 0.85 * (1.0 - ink));
  c = mix(c, c * lift, tonalProtect);

  // --- 4. Spine gutter shadow lift (horizontal falloff, midtones only) ---
  if (u_gutterX >= 0.0 && u_gutter > 0.0) {
    float dist = abs(v_uv.x - u_gutterX);
    float near = 1.0 - smoothstep(0.0, max(u_gutterW, 0.02), dist);
    near *= near;
    L = luma(c);
    LL = max(luma(lc * lift), 1e-3);
    // Linear-light midtones (~0.2–0.65 in display gamma); deep ink and paper whites excluded.
    float mid = smoothstep(0.025, 0.12, L) * (1.0 - smoothstep(0.45, 0.8, L));
    float gGain = clamp(paperL / LL, 1.0, 2.6);
    float gl = u_gutter * near * mid * (1.0 - ink);
    c = mix(c, c * gGain, gl);
  }

  // --- 5. Specular highlight roll-off (luminance-preserving) ---
  L = luma(c);
  float mx = max(max(c.r, c.g), c.b);
  float mn = min(min(c.r, c.g), c.b);
  float sat = (mx - mn) / max(mx, 1e-3);                      // linear-light chroma
  float neutral = 1.0 - smoothstep(0.08, 0.26, sat);          // saturated pigment → 0
  float blown = smoothstep(0.78, 0.97, mx);                   // near clipping
  float aboveLocal = smoothstep(1.03, 1.22, L / max(luma(lc), 1e-3));
  float abovePaper = smoothstep(paperL * 0.98, paperL * 1.12, L);
  float spec = neutral * blown * max(aboveLocal, abovePaper * 0.6);
  if (spec > 0.0 && u_glare > 0.0) {
    float knee = min(paperL * 0.92, 0.82);
    float Lr = L <= knee ? L : knee + (L - knee) / (1.0 + (L - knee) * 5.0);
    vec3 cr = c * (Lr / max(L, 1e-4));                        // same hue ratios, lower luminance
    vec3 paperTone = cream * (Lr / luma(cream));
    cr = mix(cr, paperTone, 0.55);                            // desaturate clipped colour fringes
    vec3 lch = lc / max(luma(lc), 1e-3);
    float lsat = (max(max(lc.r, lc.g), lc.b) - min(min(lc.r, lc.g), lc.b)) / max(max(max(lc.r, lc.g), lc.b), 1e-3);
    cr = mix(cr, lch * Lr, 0.45 * smoothstep(0.1, 0.4, lsat)); // restore pigment under a glare wash
    c = mix(c, cr, clamp(u_glare * spec * 1.15, 0.0, 1.0));
  }

  // --- back to display gamma for perceptual adjustments ---
  vec3 d = toGamma(c);

  // --- 6. Vibrance (protects already-saturated pigment & skin) ---
  float dl = luma(d);
  float dmx = max(max(d.r, d.g), d.b);
  float dmn = min(min(d.r, d.g), d.b);
  float dsat = dmx - dmn;
  float vib = u_vibrance * (1.0 - smoothstep(0.0, 0.6, dsat)) * 0.9;
  d = mix(vec3(dl), d, 1.0 + vib);

  // --- 7. Gentle contrast (S-curve around mid-grey) ---
  vec3 s = d * d * (3.0 - 2.0 * d);
  d = u_contrast >= 0.0 ? mix(d, s, u_contrast * 0.6) : mix(d, vec3(0.5), -u_contrast * 0.35);

  outColor = vec4(clamp(d, 0.0, 1.0), 1.0);
}`;

export const DEFAULT_FILTER: FilterSettings = {
  enabled: true,
  warmth: 0,
  whiteBalance: 0.7,
  shadowLift: 0.45,
  glare: 0.4,
  vibrance: 0.25,
  contrast: 0.15,
  exposure: 0,
  gutterLift: 0.4,
  gutterX: -1,
  gutterWidth: 0.16,
  paperColor: [0.93, 0.9, 0.84],
};

export const PRESETS: { id: string; label: string; settings: Partial<FilterSettings> }[] = [
  { id: 'lamp', label: 'Lamp-lit Watercolour', settings: { whiteBalance: 0.85, warmth: -0.1, shadowLift: 0.5, glare: 0.35, vibrance: 0.3, contrast: 0.12, exposure: 0.05 } },
  { id: 'gouache', label: 'Bright Gouache', settings: { whiteBalance: 0.7, warmth: 0, shadowLift: 0.35, glare: 0.4, vibrance: 0.45, contrast: 0.25, exposure: 0 } },
  { id: 'pastel', label: 'Soft Pastel', settings: { whiteBalance: 0.6, warmth: 0.1, shadowLift: 0.4, glare: 0.3, vibrance: 0.15, contrast: 0.02, exposure: 0.08 } },
  { id: 'glossy', label: 'Glossy Page', settings: { whiteBalance: 0.7, warmth: 0, shadowLift: 0.45, glare: 0.85, vibrance: 0.25, contrast: 0.15, exposure: -0.05 } },
  { id: 'gutter', label: 'Deep Gutter', settings: { whiteBalance: 0.7, warmth: 0, shadowLift: 0.6, gutterLift: 0.9, glare: 0.4, vibrance: 0.25, contrast: 0.1, exposure: 0.05 } },
  { id: 'natural', label: 'Natural', settings: { whiteBalance: 0.4, warmth: 0, shadowLift: 0.2, glare: 0.2, vibrance: 0.1, contrast: 0.05, exposure: 0 } },
];

export function isWebGL2Supported() {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

export class ColorGrader {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private tex: WebGLTexture;
  private vao: WebGLVertexArrayObject;
  private buf: WebGLBuffer;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private srcW = 0;
  private srcH = 0;
  readonly maxTexture: number;

  constructor(canvas?: HTMLCanvasElement, opts: { preserve?: boolean } = {}) {
    this.canvas = canvas ?? document.createElement('canvas');
    const gl = this.canvas.getContext('webgl2', {
      premultipliedAlpha: false,
      preserveDrawingBuffer: !!opts.preserve,
      antialias: false,
    });
    if (!gl) throw new Error('WebGL2 is not available on this device');
    this.gl = gl;
    this.maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;

    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader error');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link error');
    this.prog = prog;

    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    for (const n of ['u_tex', 'u_enabled', 'u_paper', 'u_wb', 'u_warmth', 'u_shadow', 'u_glare', 'u_vibrance', 'u_contrast', 'u_exposure', 'u_lod', 'u_gutter', 'u_gutterX', 'u_gutterW']) {
      this.u[n] = gl.getUniformLocation(prog, n);
    }
    this.tex = gl.createTexture()!;
  }

  /** Upload a source image; it must already fit within maxTexture. */
  setSource(src: TexImageSource, w: number, h: number) {
    const gl = this.gl;
    this.srcW = w;
    this.srcH = h;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  get sourceSize() {
    return { w: this.srcW, h: this.srcH };
  }

  /** Render to the canvas at the given pixel size. */
  render(s: FilterSettings, outW: number, outH: number, showOriginal = false) {
    const gl = this.gl;
    if (this.canvas.width !== outW || this.canvas.height !== outH) {
      this.canvas.width = outW;
      this.canvas.height = outH;
    }
    gl.viewport(0, 0, outW, outH);
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    const p = s.paperColor ?? DEFAULT_FILTER.paperColor!;
    gl.uniform1i(this.u.u_tex, 0);
    gl.uniform1f(this.u.u_enabled, s.enabled && !showOriginal ? 1 : 0);
    gl.uniform3f(this.u.u_paper, p[0], p[1], p[2]);
    gl.uniform1f(this.u.u_wb, s.whiteBalance);
    gl.uniform1f(this.u.u_warmth, s.warmth);
    gl.uniform1f(this.u.u_shadow, s.shadowLift);
    gl.uniform1f(this.u.u_glare, s.glare);
    gl.uniform1f(this.u.u_vibrance, s.vibrance);
    gl.uniform1f(this.u.u_contrast, s.contrast);
    gl.uniform1f(this.u.u_exposure, s.exposure);
    gl.uniform1f(this.u.u_gutter, s.gutterLift ?? 0);
    gl.uniform1f(this.u.u_gutterX, s.gutterX ?? -1);
    gl.uniform1f(this.u.u_gutterW, s.gutterWidth ?? 0.16);
    // Local illumination window ≈ 1/24 of the long edge.
    gl.uniform1f(this.u.u_lod, Math.max(0, Math.log2(Math.max(this.srcW, this.srcH) / 24)));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  dispose() {
    const gl = this.gl;
    gl.deleteTexture(this.tex);
    gl.deleteBuffer(this.buf);
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.prog);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.canvas.width = 0;
    this.canvas.height = 0;
  }
}

/**
 * Bake a graded image at full resolution to a JPEG blob.
 * Falls back to the ungraded image if WebGL2 is unavailable.
 */
export async function bakeGraded(src: HTMLCanvasElement, s: FilterSettings): Promise<HTMLCanvasElement> {
  if (!s.enabled || !isWebGL2Supported()) return src;
  const grader = new ColorGrader(undefined, { preserve: true });
  try {
    let input = src;
    if (Math.max(src.width, src.height) > grader.maxTexture) {
      const k = grader.maxTexture / Math.max(src.width, src.height);
      input = document.createElement('canvas');
      input.width = Math.floor(src.width * k);
      input.height = Math.floor(src.height * k);
      input.getContext('2d')!.drawImage(src, 0, 0, input.width, input.height);
    }
    grader.setSource(input, input.width, input.height);
    grader.render(s, input.width, input.height);
    const out = document.createElement('canvas');
    out.width = input.width;
    out.height = input.height;
    out.getContext('2d')!.drawImage(grader.canvas, 0, 0);
    if (input !== src) {
      input.width = 0;
      input.height = 0;
    }
    return out;
  } finally {
    grader.dispose();
  }
}
