import { useEffect, useMemo, useRef, useState } from 'react';
import { db, saveBook, uid, requestPersistence } from '../db/db';
import { replacePageImage } from '../db/pages';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Book, FilterSettings, Page, ScanDraftPage } from '../db/types';
import { navigate } from '../lib/router';
import { canvasToBlob, makeThumbnail, releaseCanvas } from '../lib/image';
import { useObjectURL } from '../lib/useObjectURL';
import { useScanDraft } from './useScanDraft';
import { CameraCapture, type Captured } from './CameraCapture';
import { CornerCropper } from './CornerCropper';
import { ColorStudio } from './ColorStudio';
import { splitSpread, warpPhoto } from './warp';
import { DEFAULT_FILTER, bakeGraded } from '../webgl/grader';
import { estimateBorderPaper, estimateGutterX, estimatePaperColor, matchExposures } from '../webgl/analyze';
import { Button, IconButton, ProgressBar, Segmented } from '../components/ui';
import { IconBack, IconCamera, IconCheck, IconSun, IconTrash } from '../components/Icons';

type Step = 'capture' | 'edit' | 'save';

function Thumb({ page, active, index, onClick }: { page: ScanDraftPage; active: boolean; index: number; onClick: () => void }) {
  const url = useObjectURL(page.sourceBlob);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative h-16 w-12 shrink-0 overflow-hidden rounded-md ${active ? 'ring-2 ring-amber' : 'opacity-70'}`}
      aria-label={`Page ${index + 1}`}
    >
      {url && <img src={url} alt="" className="h-full w-full object-cover" />}
      <span className="absolute bottom-0 right-0 rounded-tl bg-black/70 px-1 text-[10px] text-parchment">{index + 1}</span>
    </button>
  );
}

/** Whole-book scanning, or (with `target`) re-shooting one page of an existing book. */
export function Scanner({ target }: { target?: { bookId: string; pageId: string } }) {
  const { draft, loaded, update, discard } = useScanDraft(target ? 'replace' : 'current');
  const targetIndex = useLiveQuery(
    async () => (target ? ((await db.pages.get(target.pageId))?.pageIndex ?? -1) : -1),
    [target?.pageId],
  );
  const [step, setStep] = useState<Step | null>(null);
  const [sel, setSel] = useState(0);
  const [tool, setTool] = useState<'crop' | 'color'>('crop');
  const [title, setTitle] = useState('');
  const [progress, setProgress] = useState<{ v: number; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pages = useMemo(() => draft?.pages ?? [], [draft]);
  const current = pages[Math.min(sel, pages.length - 1)];
  const lastThumb = useObjectURL(pages[pages.length - 1]?.sourceBlob);
  const effectiveStep: Step = step ?? (pages.length ? 'edit' : 'capture');
  const spread = !target && draft?.mode === 'spread';
  // A re-scan always starts fresh (an old attempt may belong to another page).
  const [lighting, setLighting] = useState<{ busy: boolean; undo: Record<string, FilterSettings> | null; msg: string | null }>({ busy: false, undo: null, msg: null });
  const lightingT = useRef(0);
  useEffect(() => () => window.clearTimeout(lightingT.current), []);
  const fresh = useRef(false);
  useEffect(() => {
    if (target && loaded && !fresh.current) {
      fresh.current = true;
      void discard();
    }
  }, [target, loaded, discard]);
  const exit = () => (target ? navigate({ name: 'pages', bookId: target.bookId }, true) : navigate({ name: 'shelf' }));

  if (!loaded || !draft) return <div className="scope-dark grid h-dvh-full place-items-center bg-espresso text-parchment-dim">Preparing the scanner…</div>;

  const addCaptures = (caps: Captured[]) => {
    const lastFilter = pages[pages.length - 1]?.filter;
    if (target) {
      // Re-scan: one page only — the newest shot replaces any earlier attempt.
      const c = caps[caps.length - 1];
      update((d) => ({ ...d, mode: 'single', pages: [{ id: uid(), sourceBlob: c.blob, corners: c.corners, filter: { ...DEFAULT_FILTER } }] }));
      setSel(0);
      setStep('edit');
      return;
    }
    update((d) => ({
      ...d,
      pages: [
        ...d.pages,
        ...caps.map((c) => ({
          id: uid(),
          sourceBlob: c.blob,
          corners: c.corners,
          filter: { ...(lastFilter ?? DEFAULT_FILTER), paperColor: undefined, gutterX: undefined },
        })),
      ],
    }));
    // Batch photo imports jump straight to tuning; camera shots keep the capture flow going.
    if (caps.length > 1) {
      setSel(pages.length);
      setStep('edit');
    } else setStep((st) => st ?? 'capture');
  };

  const patchPage = (id: string, patch: Partial<ScanDraftPage>) =>
    update((d) => ({ ...d, pages: d.pages.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));

  const applyAll = (f: FilterSettings) =>
    update((d) => ({ ...d, pages: d.pages.map((p) =>
        p.id === current?.id
          ? { ...p, filter: f }
          : // Paper colour and spine side are per-photo (pages alternate left/right), so keep them.
            { ...p, filter: { ...f, paperColor: p.filter.paperColor, gutterX: p.filter.gutterX } },
      ),
    }));

  // ---- Match Page Lighting: even out exposure & paper white across the batch ----
  const lightingNote = (msg: string, undo: Record<string, FilterSettings> | null) => {
    setLighting({ busy: false, undo, msg });
    window.clearTimeout(lightingT.current);
    lightingT.current = window.setTimeout(() => setLighting((l) => ({ ...l, msg: null, undo: null })), 6000);
  };
  const matchLighting = async () => {
    if (pages.length < 2 || lighting.busy) return;
    setLighting({ busy: true, undo: null, msg: null });
    try {
      const papers: { id: string; paper: [number, number, number]; wb: number }[] = [];
      for (const p of pages) {
        const small = await warpPhoto(p.sourceBlob, p.corners, 480);
        papers.push({ id: p.id, paper: estimateBorderPaper(small, small.width, small.height), wb: p.filter.whiteBalance });
        releaseCanvas(small);
      }
      const exposures = matchExposures(papers);
      const undo: Record<string, FilterSettings> = {};
      for (const p of pages) undo[p.id] = p.filter;
      update((d) => ({
        ...d,
        pages: d.pages.map((p) => {
          const k = papers.findIndex((x) => x.id === p.id);
          if (k < 0) return p;
          return { ...p, filter: { ...p.filter, enabled: true, paperColor: papers[k].paper, exposure: Math.round(exposures[k] * 100) / 100 } };
        }),
      }));
      const spreadStops = Math.max(...exposures) - Math.min(...exposures);
      lightingNote(
        spreadStops < 0.08 ? 'Lighting already matches nicely — paper white evened out.' : `Matched lighting across ${pages.length} pages.`,
        undo,
      );
    } catch (e) {
      lightingNote((e as Error).message || 'Could not match lighting', null);
    }
  };
  const undoLighting = () => {
    const undo = lighting.undo;
    if (!undo) return;
    update((d) => ({ ...d, pages: d.pages.map((p) => (undo[p.id] ? { ...p, filter: undo[p.id] } : p)) }));
    lightingNote('Lighting changes undone.', null);
  };

  const removePage = (id: string) => {
    update((d) => ({ ...d, pages: d.pages.filter((p) => p.id !== id) }));
    setSel((s) => Math.max(0, s - 1));
  };

  const saveReplacement = async () => {
    if (!target || !pages[0]) return;
    setError(null);
    try {
      const p = pages[0];
      setProgress({ v: 0.2, label: 'Flattening the page' });
      const warped = await warpPhoto(p.sourceBlob, p.corners, 4096);
      const filter = {
        ...p.filter,
        paperColor: p.filter.paperColor ?? estimatePaperColor(warped, warped.width, warped.height),
        gutterX: p.filter.gutterX ?? estimateGutterX(warped, warped.width, warped.height),
        gutterLift: p.filter.gutterLift ?? 0.4,
      };
      setProgress({ v: 0.6, label: 'Colour grading' });
      const graded = await bakeGraded(warped, filter);
      if (graded !== warped) releaseCanvas(warped);
      const blob = await canvasToBlob(graded, 'image/jpeg', 0.92);
      await replacePageImage(target.bookId, target.pageId, blob, graded.width, graded.height, filter);
      releaseCanvas(graded);
      await discard();
      navigate({ name: 'pages', bookId: target.bookId }, true);
    } catch (e) {
      setError((e as Error).message || 'Saving failed');
      setProgress(null);
    }
  };

  const save = async (thenArrange = false) => {
    setError(null);
    const bookId = uid();
    const out: Page[] = [];
    let cover: Blob | null = null;
    let aspect = 0.75;
    try {
      void requestPersistence();
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        setProgress({ v: i / pages.length, label: `Flattening page ${i + 1} of ${pages.length}` });
        const warped = await warpPhoto(p.sourceBlob, p.corners, spread ? 6144 : 4096);
        const filter = {
          ...p.filter,
          paperColor: p.filter.paperColor ?? estimatePaperColor(warped, warped.width, warped.height),
          gutterX: p.filter.gutterX ?? (spread ? 0.5 : estimateGutterX(warped, warped.width, warped.height)),
          gutterLift: p.filter.gutterLift ?? 0.4,
        };
        setProgress({ v: (i + 0.5) / pages.length, label: `Colour grading page ${i + 1}` });
        const graded = await bakeGraded(warped, filter);
        if (graded !== warped) releaseCanvas(warped);
        const parts = spread ? splitSpread(graded) : [graded];
        if (spread) releaseCanvas(graded);
        for (const [pi, c] of parts.entries()) {
          if (!cover) {
            cover = await makeThumbnail(c, c.width, c.height);
            aspect = c.width / c.height;
          }
          out.push({
            id: uid(),
            bookId,
            pageIndex: out.length,
            imageBlob: await canvasToBlob(c, 'image/jpeg', 0.92),
            width: c.width,
            height: c.height,
            filterSettings: filter,
            ...(spread ? { half: pi === 0 ? ('left' as const) : ('right' as const) } : {}),
          });
          releaseCanvas(c);
        }
      }
      setProgress({ v: 1, label: 'Shelving your book…' });
      const book: Book = {
        id: bookId,
        title: title.trim() || draft.title || 'My Scanned Book',
        author: '',
        coverBlob: cover!,
        aspectRatio: aspect,
        pageCount: out.length,
        currentPage: 0,
        spreadMode: 'auto',
        createdAt: Date.now(),
        isStarter: false,
        source: 'scan',
        coverSolo: !spread,
      };
      await saveBook(book, out);
      await discard();
      navigate(thenArrange ? { name: 'pages', bookId } : { name: 'reader', bookId }, true);
    } catch (e) {
      setError((e as Error).message || 'Saving failed');
      setProgress(null);
    }
  };

  return (
    <div className="scope-dark h-dvh-full flex flex-col bg-espresso">
      <header className="px-safe flex items-center gap-2 pt-safe pb-1">
        <IconButton label="Back" onClick={() => (effectiveStep === 'save' ? setStep('edit') : exit())}>
          <IconBack />
        </IconButton>
        <h1 className="flex-1 font-serif text-xl">
          {target
            ? `Re-scan page ${(targetIndex ?? -1) + 1 || ''}`.trim()
            : effectiveStep === 'capture'
              ? 'Scan a Book'
              : effectiveStep === 'edit'
                ? 'Tune Pages'
                : 'Save to Shelf'}
        </h1>
        {effectiveStep === 'edit' && (
          <>
            <IconButton label={target ? 'Take the photo again' : 'Capture more pages'} onClick={() => setStep('capture')}>
              <IconCamera />
            </IconButton>
            {target ? (
              <Button variant="primary" icon={<IconCheck size={18} />} onClick={saveReplacement} disabled={!pages.length || !!progress}>
                {progress ? 'Saving…' : 'Replace page'}
              </Button>
            ) : (
              <Button variant="primary" icon={<IconCheck size={18} />} onClick={() => setStep('save')} disabled={!pages.length}>
                Save
              </Button>
            )}
          </>
        )}
      </header>

      <div className="min-h-0 flex-1">
        {effectiveStep === 'capture' && (
          <CameraCapture
            mode={target ? 'single' : draft.mode}
            onMode={(m) => !target && update((d) => ({ ...d, mode: m }))}
            onCapture={addCaptures}
            count={pages.length}
            lastThumb={lastThumb}
            onDone={() => {
              setSel(0);
              setStep('edit');
            }}
          />
        )}

        {effectiveStep === 'edit' && current && (
          <div className="flex h-full flex-col">
            <div className="px-safe flex items-center justify-between gap-2 py-1">
              <Segmented
                value={tool}
                onChange={setTool}
                options={[
                  { value: 'crop', label: 'Corners' },
                  { value: 'color', label: 'Colour' },
                ]}
              />
              {pages.length > 1 ? (
                <Button
                  variant="soft"
                  icon={<IconSun size={16} />}
                  onClick={matchLighting}
                  disabled={lighting.busy}
                  className="min-w-0 truncate px-3 text-sm"
                  title="Even out exposure and paper white across every page"
                >
                  {lighting.busy ? 'Matching…' : 'Match Page Lighting'}
                </Button>
              ) : (
                <span className="text-sm text-parchment-dim">{spread ? 'Spread — splits at the spine' : 'Single page'}</span>
              )}
              <IconButton label="Delete this page" onClick={() => removePage(current.id)}>
                <IconTrash />
              </IconButton>
            </div>
            {lighting.msg && (
              <div className="px-safe pb-1" role="status">
                <div className="flex items-center justify-between gap-2 rounded-xl bg-amber/10 px-3 py-1.5 text-sm text-amber">
                  <span>{lighting.msg}</span>
                  {lighting.undo && (
                    <button type="button" className="tap px-2 font-semibold underline" onClick={undoLighting}>
                      Undo
                    </button>
                  )}
                </div>
              </div>
            )}
            <div className="min-h-0 flex-1">
              {tool === 'crop' ? (
                <CornerCropper blob={current.sourceBlob} corners={current.corners} spread={spread} onChange={(c) => patchPage(current.id, { corners: c })} />
              ) : (
                <ColorStudio
                  blob={current.sourceBlob}
                  corners={current.corners}
                  filter={current.filter}
                  onChange={(f) => patchPage(current.id, { filter: f })}
                  onApplyAll={applyAll}
                  pageCount={pages.length}
                  spread={spread}
                />
              )}
            </div>
            <div className="px-safe flex gap-2 overflow-x-auto py-2 pb-safe">
              {pages.map((p, i) => (
                <Thumb key={p.id} page={p} index={i} active={p.id === current.id} onClick={() => setSel(i)} />
              ))}
            </div>
          </div>
        )}

        {effectiveStep === 'save' && (
          <div className="px-safe mx-auto grid max-w-md gap-4 py-6">
            <label className="block">
              <span className="mb-1 block text-sm text-parchment-dim">Book title</span>
              <input
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="My Scanned Book"
                disabled={!!progress}
                className="tap w-full rounded-xl bg-black/30 px-3 font-serif text-lg text-parchment outline-none ring-amber/50 focus:ring-2"
              />
            </label>
            <p className="text-sm text-parchment-dim">
              {pages.length} capture{pages.length === 1 ? '' : 's'}
              {spread ? ` → ${pages.length * 2} pages after splitting spreads` : ''}. Pages are flattened, colour graded and stored on this device only.
            </p>
            {error && <p className="rounded-xl bg-red-900/40 p-3 text-sm text-red-100">{error}</p>}
            {progress ? (
              <div className="grid gap-2">
                <ProgressBar value={progress.v} />
                <span className="text-sm text-parchment-dim">{progress.label}</span>
              </div>
            ) : (
              <div className="flex justify-between gap-2">
                <Button
                  variant="ghost"
                  onClick={async () => {
                    if (confirm('Discard all captured pages?')) {
                      await discard();
                      setStep('capture');
                    }
                  }}
                >
                  Discard
                </Button>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button onClick={() => save(true)} disabled={!pages.length}>
                    Save &amp; Edit Pages
                  </Button>
                  <Button variant="primary" onClick={() => save()} disabled={!pages.length}>
                    Save Book
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
