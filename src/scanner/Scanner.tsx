import { useMemo, useState } from 'react';
import { saveBook, uid, requestPersistence } from '../db/db';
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
import { estimateGutterX, estimatePaperColor } from '../webgl/analyze';
import { Button, IconButton, ProgressBar, Segmented } from '../components/ui';
import { IconBack, IconCamera, IconCheck, IconTrash } from '../components/Icons';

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

export function Scanner() {
  const { draft, loaded, update, discard } = useScanDraft();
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
  const spread = draft?.mode === 'spread';

  if (!loaded || !draft) return <div className="grid h-dvh-full place-items-center text-parchment-dim">Preparing the scanner…</div>;

  const addCaptures = (caps: Captured[]) => {
    const lastFilter = pages[pages.length - 1]?.filter;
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

  const removePage = (id: string) => {
    update((d) => ({ ...d, pages: d.pages.filter((p) => p.id !== id) }));
    setSel((s) => Math.max(0, s - 1));
  };

  const save = async () => {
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
      navigate({ name: 'reader', bookId }, true);
    } catch (e) {
      setError((e as Error).message || 'Saving failed');
      setProgress(null);
    }
  };

  return (
    <div className="h-dvh-full flex flex-col bg-espresso">
      <header className="px-safe flex items-center gap-2 pt-safe pb-1">
        <IconButton label="Back" onClick={() => (effectiveStep === 'save' ? setStep('edit') : navigate({ name: 'shelf' }))}>
          <IconBack />
        </IconButton>
        <h1 className="flex-1 font-serif text-xl">
          {effectiveStep === 'capture' ? 'Scan a Book' : effectiveStep === 'edit' ? 'Tune Pages' : 'Save to Shelf'}
        </h1>
        {effectiveStep === 'edit' && (
          <>
            <IconButton label="Capture more pages" onClick={() => setStep('capture')}>
              <IconCamera />
            </IconButton>
            <Button variant="primary" icon={<IconCheck size={18} />} onClick={() => setStep('save')} disabled={!pages.length}>
              Save
            </Button>
          </>
        )}
      </header>

      <div className="min-h-0 flex-1">
        {effectiveStep === 'capture' && (
          <CameraCapture
            mode={draft.mode}
            onMode={(m) => update((d) => ({ ...d, mode: m }))}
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
              <span className="text-sm text-parchment-dim">{spread ? 'Spread — splits at the spine' : 'Single page'}</span>
              <IconButton label="Delete this page" onClick={() => removePage(current.id)}>
                <IconTrash />
              </IconButton>
            </div>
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
                <Button variant="primary" onClick={save} disabled={!pages.length}>
                  Save Book
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
