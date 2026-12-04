import { useEffect, useRef, useState } from 'react';
import type { FilterSettings } from '../db/types';
import type { Pt } from './homography';
import { warpPhoto } from './warp';
import { ColorGrader, PRESETS, isWebGL2Supported } from '../webgl/grader';
import { estimateGutterX, estimatePaperColor } from '../webgl/analyze';
import { cappedDPR, releaseCanvas } from '../lib/image';
import { Button, Segmented, Slider, Toggle } from '../components/ui';
import { IconWand } from '../components/Icons';

const PREVIEW_EDGE = 1600;

export function ColorStudio({
  blob,
  corners,
  filter,
  onChange,
  onApplyAll,
  pageCount,
  spread,
}: {
  blob: Blob;
  corners: Pt[];
  filter: FilterSettings;
  onChange: (f: FilterSettings) => void;
  onApplyAll: (f: FilterSettings) => void;
  pageCount: number;
  spread: boolean;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const grader = useRef<ColorGrader | null>(null);
  const [src, setSrc] = useState<HTMLCanvasElement | null>(null);
  const [compare, setCompare] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [applied, setApplied] = useState(false);
  const supported = useRef(isWebGL2Supported()).current;

  // Flatten the photo for preview.
  useEffect(() => {
    let alive = true;
    let made: HTMLCanvasElement | null = null;
    warpPhoto(blob, corners, PREVIEW_EDGE).then((c) => {
      if (!alive) return releaseCanvas(c);
      made = c;
      setSrc(c);
    });
    return () => {
      alive = false;
      releaseCanvas(made);
    };
  }, [blob, corners]);

  // Create the grader once.
  useEffect(() => {
    if (!supported || !canvasRef.current) return;
    try {
      grader.current = new ColorGrader(canvasRef.current);
    } catch {
      grader.current = null;
    }
    return () => {
      grader.current?.dispose();
      grader.current = null;
    };
  }, [supported]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Auto-sample paper colour and spine side for pages that haven't been tuned yet.
  useEffect(() => {
    if (!src) return;
    const patch: Partial<FilterSettings> = {};
    if (!filter.paperColor) patch.paperColor = estimatePaperColor(src, src.width, src.height);
    if (filter.gutterX === undefined) patch.gutterX = spread ? 0.5 : estimateGutterX(src, src.width, src.height);
    if (filter.gutterLift === undefined) patch.gutterLift = 0.4;
    if (Object.keys(patch).length) onChange({ ...filter, ...patch });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useEffect(() => {
    if (src && grader.current) grader.current.setSource(src, src.width, src.height);
  }, [src]);

  // Fit + render at display size (DPR ≤ 2).
  const fit = (() => {
    if (!src || !box.w) return null;
    const s = Math.min((box.w - 16) / src.width, (box.h - 16) / src.height);
    return { w: Math.floor(src.width * s), h: Math.floor(src.height * s) };
  })();

  useEffect(() => {
    if (!fit || !grader.current || !src) return;
    const dpr = cappedDPR();
    grader.current.render(filter, Math.round(fit.w * dpr), Math.round(fit.h * dpr), compare);
  });

  const set = (patch: Partial<FilterSettings>) => {
    setApplied(false);
    onChange({ ...filter, ...patch });
  };

  return (
    <div className="flex h-full flex-col lg:flex-row">
      <div ref={boxRef} className="relative min-h-0 flex-1 bg-black" style={{ minHeight: '40%' }}>
        <div className="absolute inset-0 grid place-items-center">
          {supported ? (
            <canvas ref={canvasRef} style={{ width: fit?.w ?? 0, height: fit?.h ?? 0 }} className="shadow-2xl" />
          ) : (
            src && <img src={src.toDataURL('image/jpeg', 0.8)} alt="" style={{ width: fit?.w, height: fit?.h }} />
          )}
          {!src && <p className="text-parchment-dim">Flattening page…</p>}
        </div>
        {supported && (
          <button
            type="button"
            onPointerDown={(e) => {
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              setCompare(true);
            }}
            onPointerUp={() => setCompare(false)}
            onPointerCancel={() => setCompare(false)}
            onContextMenu={(e) => e.preventDefault()}
            className={`tap absolute bottom-3 right-3 rounded-full px-4 text-sm font-semibold ${compare ? 'bg-parchment text-espresso' : 'bg-black/60 text-parchment'}`}
            style={{ touchAction: 'none' }}
          >
            {compare ? 'Before' : 'Hold to compare'}
          </button>
        )}
      </div>

      <div className="max-h-[48dvh] overflow-y-auto border-t border-white/10 bg-walnut p-4 lg:max-h-none lg:w-96 lg:border-l lg:border-t-0">
        {!supported && <p className="mb-3 rounded-xl bg-amber/15 p-3 text-sm text-amber">WebGL2 isn’t available, so pages will be saved without colour grading.</p>}
        <Toggle checked={filter.enabled} onChange={(v) => set({ enabled: v })} label="Illustration colour grading" hint="Tuned for watercolour, gouache and pastel art" />
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" onClick={() => set({ ...p.settings, enabled: true })} className="tap shrink-0 rounded-full bg-walnut-2 px-3 text-sm text-parchment active:bg-walnut-3">
              {p.label}
            </button>
          ))}
        </div>
        <div className={`mt-3 grid gap-1 ${filter.enabled ? '' : 'pointer-events-none opacity-40'}`}>
          <div className="flex items-center justify-between">
            <span className="text-sm text-parchment-dim">Paper white-balance</span>
            <button
              type="button"
              className="tap inline-flex items-center gap-1 text-sm text-amber"
              onClick={() => src && set({ paperColor: estimatePaperColor(src, src.width, src.height) })}
            >
              <IconWand size={16} /> Re-sample paper
              {filter.paperColor && (
                <span className="ml-1 inline-block h-4 w-4 rounded-full border border-white/30" style={{ background: `rgb(${filter.paperColor.map((v) => Math.round(v * 255)).join(',')})` }} />
              )}
            </button>
          </div>
          <Slider label="Lamp-cast removal" value={filter.whiteBalance} min={0} max={1} onChange={(v) => set({ whiteBalance: v })} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label="Warmth" value={filter.warmth} min={-1} max={1} onChange={(v) => set({ warmth: v })} format={(v) => (v > 0 ? `+${v.toFixed(2)}` : v.toFixed(2))} />
          <Slider label="Shadow & gutter lift" value={filter.shadowLift} min={0} max={1} onChange={(v) => set({ shadowLift: v })} format={(v) => `${Math.round(v * 100)}%`} />
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="text-sm text-parchment-dim">Spine side</span>
            <Segmented<number>
              value={filter.gutterX ?? -1}
              onChange={(v) => set({ gutterX: v })}
              options={[
                { value: 0, label: 'Left' },
                { value: 0.5, label: 'Centre' },
                { value: 1, label: 'Right' },
                { value: -1, label: 'Off' },
              ]}
            />
          </div>
          <Slider
            label="Spine gutter shadow lift"
            value={filter.gutterLift ?? 0}
            min={0}
            max={1}
            onChange={(v) => set({ gutterLift: v, gutterX: (filter.gutterX ?? -1) < 0 ? (spread ? 0.5 : 0) : filter.gutterX })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <Slider label="Glare roll-off (white reflections only)" value={filter.glare} min={0} max={1} onChange={(v) => set({ glare: v })} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label="Vibrance" value={filter.vibrance} min={-1} max={1} onChange={(v) => set({ vibrance: v })} />
          <Slider label="Gentle contrast" value={filter.contrast} min={-1} max={1} onChange={(v) => set({ contrast: v })} />
          <Slider label="Exposure" value={filter.exposure} min={-1} max={1} onChange={(v) => set({ exposure: v })} />
        </div>
        {pageCount > 1 && (
          <Button
            className="mt-3 w-full"
            onClick={() => {
              onApplyAll(filter);
              setApplied(true);
            }}
          >
            {applied ? `Applied to all ${pageCount} pages ✓` : `Apply to all ${pageCount} pages`}
          </Button>
        )}
      </div>
    </div>
  );
}
