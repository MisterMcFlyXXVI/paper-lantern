import { useEffect, useMemo, useRef, useState } from 'react';
import type { Book } from '../db/types';
import { kvGet, kvSet } from '../db/db';
import { downloadBlob, shareOrDownload } from '../db/zip';
import {
  END_FADE,
  LEAD_IN,
  TAIL,
  TURN_SEC,
  exportVideo,
  formatDuration,
  loadBookMedia,
  pickVideoMime,
  pickVideoSize,
  planVideo,
  videoUsesSpread,
  type BookMedia,
  type ExportProgress,
  type ExportResult,
  type VideoOptions,
} from '../export/videoExporter';
import { Button, ProgressBar, Segmented, Sheet } from './ui';
import { IconDownload, IconFilm, IconShare } from './Icons';

const DEFAULTS: VideoOptions = { layout: 'auto', silentSec: 4.5, ambient: 'none' };
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(n > 10 * 1024 * 1024 ? 0 : 1)} MB`;

type State =
  | { s: 'setup' }
  | { s: 'rendering'; p: ExportProgress | null }
  | { s: 'done'; r: ExportResult; url: string }
  | { s: 'error'; msg: string };

/**
 * "Export Video": turns a book into a narrated movie (page turns, recorded
 * voices, optional soft soundscape) right on this device, ready for the TV,
 * Photos or Messages.
 */
export function VideoExportModal({ book, open, onClose }: { book: Book | null; open: boolean; onClose: () => void }) {
  const [opts, setOpts] = useState<VideoOptions>(DEFAULTS);
  const [media, setMedia] = useState<BookMedia | null>(null);
  const [state, setState] = useState<State>({ s: 'setup' });
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const format = useMemo(() => (typeof window === 'undefined' ? null : pickVideoMime()), []);
  const size = useMemo(() => pickVideoSize(), []);

  useEffect(() => {
    void kvGet<VideoOptions>('videoExport', DEFAULTS).then((o) => setOpts({ ...DEFAULTS, ...o }));
  }, []);
  const update = (patch: Partial<VideoOptions>) =>
    setOpts((o) => {
      const n = { ...o, ...patch };
      void kvSet('videoExport', n);
      return n;
    });

  useEffect(() => {
    if (!open || !book) return;
    let alive = true;
    setState({ s: 'setup' });
    setShareMsg(null);
    setMedia(null);
    loadBookMedia(book.id)
      .then((m) => alive && setMedia(m))
      .catch((e) => alive && setState({ s: 'error', msg: (e as Error).message }));
    return () => {
      alive = false;
    };
  }, [open, book]);

  // Free the finished video when the sheet closes.
  useEffect(() => {
    if (state.s !== 'done') return;
    const url = state.url;
    return () => URL.revokeObjectURL(url);
  }, [state]);
  useEffect(() => () => abort.current?.abort(), []);

  const plan = useMemo(() => (media ? planVideo(media, opts) : null), [media, opts]);
  const spreadPossible = media ? videoUsesSpread(media, 'auto') : false;

  const start = () => {
    if (!book) return;
    const ctl = new AbortController();
    abort.current = ctl;
    setShareMsg(null);
    setState({ s: 'rendering', p: null });
    // Called straight from the tap so the audio is allowed to start.
    exportVideo(book.id, opts, {
      signal: ctl.signal,
      host: host.current,
      onProgress: (p) => setState((st) => (st.s === 'rendering' ? { s: 'rendering', p } : st)),
    })
      .then((r) => setState({ s: 'done', r, url: URL.createObjectURL(r.blob) }))
      .catch((e) => {
        if ((e as Error).name === 'AbortError') setState({ s: 'setup' });
        else setState({ s: 'error', msg: (e as Error).message || 'The video could not be made' });
      })
      .finally(() => {
        if (abort.current === ctl) abort.current = null;
      });
  };
  const cancel = () => abort.current?.abort();
  const close = () => {
    if (state.s === 'rendering' && !confirm('Stop making the video?')) return;
    cancel();
    onClose();
  };

  const rendering = state.s === 'rendering';
  const p = rendering ? state.p : null;

  return (
    <Sheet open={open} onClose={close} title="Export video">
      <div className="grid gap-4 text-sm">
        {!format && (
          <p className="rounded-xl bg-red-900/40 p-3 text-red-100">
            This browser can’t record video. Open Paper Lantern in Safari on iPhone/iPad, or in Chrome, to export.
          </p>
        )}

        {state.s === 'setup' && (
          <>
            <p className="text-parchment-dim">
              Turns <b className="text-parchment">{book?.title}</b> into a movie with real page turns and your recorded voices — to watch on the TV,
              keep in Photos or send to family. It’s made right here on this device and plays in real time, so keep this screen open.
            </p>

            <Field label="Layout">
              <Segmented
                value={opts.layout}
                onChange={(layout) => update({ layout })}
                options={[
                  { value: 'auto', label: 'Auto (Two-Page Spread on Landscape)' },
                  { value: 'single', label: 'Single Page' },
                ]}
                className="flex-wrap"
              />
              {opts.layout === 'auto' && media && !spreadPossible && (
                <span className="text-xs text-parchment-dim">These pages are already wide spreads, so each one fills the frame.</span>
              )}
            </Field>

            <Field label="Silent page duration" hint="Cover, bookplate and pages without a recorded voice">
              <Segmented
                value={opts.silentSec}
                onChange={(silentSec) => update({ silentSec })}
                options={[
                  { value: 3, label: '3s' },
                  { value: 4.5, label: '4.5s' },
                  { value: 6, label: '6s' },
                ]}
              />
            </Field>

            <Field label="Background sound" hint="Mixed softly (15%) behind the narration, fading out at the end">
              <Segmented
                value={opts.ambient}
                onChange={(ambient) => update({ ambient })}
                options={[
                  { value: 'none', label: 'None' },
                  { value: 'rain', label: 'Soft Rain' },
                  { value: 'lullaby', label: 'Warm Lullaby Pad' },
                ]}
                className="flex-wrap"
              />
            </Field>

            <div className="rounded-2xl bg-black/25 p-3" role="status">
              <p className="font-serif text-lg text-parchment">
                {plan ? <>Estimated video length: {formatDuration(plan.total)}</> : 'Working out the length…'}
              </p>
              {plan && (
                <p className="mt-0.5 text-parchment-dim">
                  {plan.segments.length} {plan.spread ? 'spreads' : 'pages'} · {plan.narrated ? `${plan.narrated} narrated` : 'no recorded voices'} ·{' '}
                  {size.h}p {format?.ext.toUpperCase() ?? ''}
                </p>
              )}
              <p className="mt-1 text-xs text-parchment-dim">
                Voices get a {LEAD_IN}s lead-in and a {TAIL}s pause after, so a page never turns mid-sentence. Page turns take {TURN_SEC}s; the end fades
                to black over {END_FADE}s.
              </p>
            </div>

            <Button variant="primary" icon={<IconFilm size={18} />} onClick={start} disabled={!format || !plan}>
              Make the video
            </Button>
          </>
        )}

        {/* The live render shows here while it records. */}
        <div ref={host} className={rendering ? 'overflow-hidden rounded-xl ring-1 ring-white/10' : 'hidden'} />

        {rendering && (
          <div className="grid gap-2">
            <ProgressBar value={p && p.total ? p.elapsed / p.total : 0} />
            <div className="flex items-center justify-between text-parchment-dim">
              <span>
                {!p || p.phase === 'preparing'
                  ? 'Getting the pages and voices ready…'
                  : p.phase === 'finishing'
                    ? 'Finishing the video file…'
                    : `Page ${p.page} of ${p.pageCount}`}
              </span>
              {p && p.total > 0 && (
                <span className="tabular-nums">
                  {formatDuration(p.elapsed)} / {formatDuration(p.total)}
                </span>
              )}
            </div>
            <p className="text-xs text-parchment-dim">Keep Paper Lantern open on this screen until it’s done — the video is recorded as it plays.</p>
            <Button variant="danger" onClick={cancel}>
              Cancel Export
            </Button>
          </div>
        )}

        {state.s === 'done' && (
          <>
            <video src={state.url} controls playsInline className="w-full rounded-xl bg-black ring-1 ring-white/10" />
            <p className="text-parchment-dim">
              {state.r.filename} · {formatDuration(state.r.duration)} · {state.r.height}p · {mb(state.r.blob.size)}
            </p>
            <div className="grid gap-2">
              <Button
                variant="primary"
                icon={<IconShare size={18} />}
                onClick={async () => {
                  const r = await shareOrDownload(state.r.blob, state.r.filename, book?.title ?? 'Paper Lantern video', state.r.mime);
                  setShareMsg(r === 'shared' ? 'Shared!' : r === 'downloaded' ? 'Sharing isn’t available here, so it was saved to your downloads.' : null);
                }}
              >
                Share Video
              </Button>
              <Button
                icon={<IconDownload size={18} />}
                onClick={() => {
                  downloadBlob(state.r.blob, state.r.filename);
                  setShareMsg('Saved to your downloads.');
                }}
              >
                Save Video
              </Button>
              <Button variant="ghost" onClick={() => setState({ s: 'setup' })}>
                Make another version
              </Button>
            </div>
            {shareMsg && (
              <p className="rounded-xl bg-amber/10 p-3 text-amber" role="status">
                {shareMsg}
              </p>
            )}
            <p className="text-xs text-parchment-dim">On iPhone, choose Share Video → Save Video to put it in the Photos app.</p>
          </>
        )}

        {state.s === 'error' && (
          <>
            <p className="rounded-xl bg-red-900/40 p-3 text-red-100">{state.msg}</p>
            <Button onClick={() => setState({ s: 'setup' })}>Back</Button>
          </>
        )}
      </div>
    </Sheet>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <span className="text-parchment">
        {label}
        {hint && <span className="block text-xs text-parchment-dim">{hint}</span>}
      </span>
      {children}
    </div>
  );
}
