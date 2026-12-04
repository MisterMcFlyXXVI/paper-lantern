import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { cappedDPR, loadBitmap, closeSource, sourceSize, canvasToBlob } from '../lib/image';

export interface SignaturePadHandle {
  /** Transparent PNG of the signature, or null when the pad is empty. */
  toBlob: () => Promise<Blob | null>;
  clear: () => void;
  isEmpty: () => boolean;
}

interface Stroke { x: number; y: number; t: number; w: number; mx: number; my: number }

const INK = '#1c1f3b'; // blue-black fountain-pen ink

/**
 * A smooth finger/stylus signature box. Strokes are drawn as quadratic curves
 * through midpoints; the nib thins as the hand speeds up (or follows pen
 * pressure), like a fountain pen. touch-action:none so writing never scrolls.
 */
export const SignaturePad = forwardRef<SignaturePadHandle, { initial?: Blob | null; height?: number; onChange?: (empty: boolean) => void }>(
  function SignaturePad({ initial, height = 170, onChange }, ref) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const [empty, setEmpty] = useState(true);
    const last = useRef<Stroke | null>(null);
    const ptr = useRef<number | null>(null);

    const setup = () => {
      const c = canvas.current!;
      const dpr = Math.max(2, cappedDPR());
      const r = c.getBoundingClientRect();
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      const ctx = c.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = INK;
      ctx.fillStyle = INK;
      return ctx;
    };

    const mark = (e: boolean) => {
      setEmpty(e);
      onChange?.(e);
    };

    useEffect(() => {
      const ctx = setup();
      let alive = true;
      if (initial) {
        void loadBitmap(initial).then((img) => {
          if (!alive) return;
          const c = canvas.current!;
          const { w, h } = sourceSize(img);
          const cw = c.getBoundingClientRect().width;
          const ch = c.getBoundingClientRect().height;
          const k = Math.min(cw / w, ch / h);
          ctx.drawImage(img, (cw - w * k) / 2, (ch - h * k) / 2, w * k, h * k);
          closeSource(img);
          mark(false);
        });
      }
      return () => {
        alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initial]);

    useImperativeHandle(ref, () => ({
      isEmpty: () => empty,
      clear: () => {
        setup();
        mark(true);
      },
      toBlob: async () => {
        if (empty) return null;
        // Trim to the inked area so the bookplate can size it nicely.
        const c = canvas.current!;
        const ctx = c.getContext('2d', { willReadFrequently: true })!;
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
        for (let y = 0; y < c.height; y += 2)
          for (let x = 0; x < c.width; x += 2)
            if (d[(y * c.width + x) * 4 + 3] > 8) {
              if (x < x0) x0 = x;
              if (x > x1) x1 = x;
              if (y < y0) y0 = y;
              if (y > y1) y1 = y;
            }
        if (x1 < 0) return null;
        const pad = 12;
        x0 = Math.max(0, x0 - pad);
        y0 = Math.max(0, y0 - pad);
        x1 = Math.min(c.width - 1, x1 + pad);
        y1 = Math.min(c.height - 1, y1 + pad);
        const out = document.createElement('canvas');
        out.width = x1 - x0 + 1;
        out.height = y1 - y0 + 1;
        out.getContext('2d')!.drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
        const blob = await canvasToBlob(out, 'image/png');
        out.width = out.height = 0;
        return blob;
      },
    }));

    const pos = (e: React.PointerEvent) => {
      const r = canvas.current!.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const down = (e: React.PointerEvent) => {
      if (ptr.current !== null) return;
      e.preventDefault();
      canvas.current!.setPointerCapture(e.pointerId);
      ptr.current = e.pointerId;
      const p = pos(e);
      const w = 3;
      last.current = { ...p, t: performance.now(), w, mx: p.x, my: p.y };
      const ctx = canvas.current!.getContext('2d')!;
      ctx.beginPath();
      ctx.arc(p.x, p.y, w / 2, 0, Math.PI * 2);
      ctx.fill();
      if (empty) mark(false);
    };

    const move = (e: React.PointerEvent) => {
      if (e.pointerId !== ptr.current || !last.current) return;
      const events = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [e.nativeEvent];
      const ctx = canvas.current!.getContext('2d')!;
      const r = canvas.current!.getBoundingClientRect();
      for (const ev of events) {
        const p = { x: ev.clientX - r.left, y: ev.clientY - r.top };
        const l: Stroke = last.current!;
        const now = performance.now();
        const dist = Math.hypot(p.x - l.x, p.y - l.y);
        if (dist < 0.8) continue;
        const speed = dist / Math.max(1, now - l.t);
        const target = ev.pointerType === 'pen' && ev.pressure > 0 ? 1.2 + ev.pressure * 3.6 : Math.max(1.3, Math.min(4.2, 4.4 - speed * 1.6));
        const w: number = l.w + (target - l.w) * 0.35;
        const mx = (l.x + p.x) / 2;
        const my = (l.y + p.y) / 2;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(l.mx, l.my);
        ctx.quadraticCurveTo(l.x, l.y, mx, my);
        ctx.stroke();
        last.current = { ...p, t: now, w, mx, my };
      }
    };

    const up = (e: React.PointerEvent) => {
      if (e.pointerId !== ptr.current) return;
      const l = last.current;
      if (l) {
        const ctx = canvas.current!.getContext('2d')!;
        ctx.lineWidth = l.w;
        ctx.beginPath();
        ctx.moveTo(l.mx, l.my);
        ctx.lineTo(l.x, l.y);
        ctx.stroke();
      }
      ptr.current = null;
      last.current = null;
    };

    return (
      <div className="relative overflow-hidden rounded-2xl bg-[#F4E9D2] shadow-inner ring-1 ring-black/20">
        <canvas
          ref={canvas}
          aria-label="Signature pad: sign with your finger or a stylus"
          className="block w-full cursor-crosshair"
          style={{ height, touchAction: 'none' }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
        <div className="pointer-events-none absolute inset-x-6 bottom-8 border-b border-dashed border-[#8a6a4e]/50" />
        {empty && <span className="pointer-events-none absolute inset-0 grid place-items-center font-serif italic text-[#8a6a4e]/70">Sign here</span>}
      </div>
    );
  },
);
