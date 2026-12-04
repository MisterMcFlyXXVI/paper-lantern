import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { coverThumb, db, uid } from '../db/db';
import type { ReadingLog } from '../db/types';
import { exportReadingLogZip, shareOrDownload } from '../db/zip';
import { useObjectURL } from '../lib/useObjectURL';
import { Button, IconButton, Sheet } from './ui';
import { IconBooksRead, IconCamera, IconClose, IconDownload, IconPlus, IconTrash } from './Icons';

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** A date picker value as local noon, so it never slips a day across time zones. */
const fromISO = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d, 12).getTime() : Date.now();
};
const monthKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const monthName = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
const dayName = (t: number) => new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

/** Count of everything in the "Books Read" log (live). */
export function useBooksReadCount() {
  return useLiveQuery(() => db.readingLogs.count(), []) ?? 0;
}

function Thumb({ blob, className = '' }: { blob?: Blob; className?: string }) {
  const url = useObjectURL(blob);
  return (
    <div className={`grid shrink-0 place-items-center overflow-hidden rounded-r-md rounded-l-sm bg-walnut-3 text-parchment-dim shadow-[2px_3px_8px_rgba(0,0,0,0.25)] ${className}`}>
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <IconBooksRead size={20} />}
    </div>
  );
}

function Entry({ r }: { r: ReadingLog }) {
  return (
    <li className="flex items-start gap-3 py-3">
      <Thumb blob={r.coverThumbBlob} className="h-16 w-12" />
      <div className="min-w-0 flex-1">
        <p className="font-serif leading-tight text-parchment">{r.title}</p>
        {r.author && <p className="truncate text-xs text-parchment-dim">{r.author}</p>}
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-parchment-dim">
          <span>{dayName(r.dateRead)}</span>
          <span className={`rounded-full px-2 py-px font-semibold ${r.source === 'app' ? 'bg-amber/20 text-amber' : 'bg-berry/15 text-berry'}`}>
            {r.source === 'app' ? 'Paper Lantern' : 'Physical shelf'}
          </span>
        </p>
        {r.note && <p className="mt-1 font-serif text-sm italic text-parchment-dim">“{r.note}”</p>}
      </div>
      <IconButton
        label={`Remove ${r.title} (${dayName(r.dateRead)}) from the log`}
        className="-mr-2 text-parchment-dim"
        onClick={() => {
          if (confirm(`Remove “${r.title}” (${dayName(r.dateRead)}) from Books Read?`)) void db.readingLogs.delete(r.id);
        }}
      >
        <IconTrash size={18} />
      </IconButton>
    </li>
  );
}

function PhysicalForm({ onDone }: { onDone: (title: string) => void }) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [date, setDate] = useState(todayISO);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<Blob | undefined>();
  const [busy, setBusy] = useState(false);
  const camRef = useRef<HTMLInputElement>(null);
  const field = 'mt-1 w-full rounded-xl border border-line bg-inset px-3 py-2.5 text-[15px] text-parchment placeholder:text-parchment-dim/70 focus:border-amber focus:outline-none';

  return (
    <form
      className="paper-card mb-5 grid gap-3 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim()) return;
        setBusy(true);
        try {
          await db.readingLogs.add({
            id: uid(),
            title: title.trim(),
            author: author.trim(),
            source: 'physical',
            dateRead: fromISO(date),
            ...(note.trim() ? { note: note.trim() } : {}),
            ...(photo ? { coverThumbBlob: photo } : {}),
          });
          onDone(title.trim());
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3 className="font-serif text-lg text-parchment">Log a physical book</h3>
      <label className="text-sm text-parchment-dim">
        Title
        <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="The book’s title" autoFocus />
      </label>
      <label className="text-sm text-parchment-dim">
        Author <span className="opacity-70">(optional)</span>
        <input className={field} value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Who wrote it" />
      </label>
      <label className="text-sm text-parchment-dim">
        Date read
        <input className={field} type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value || todayISO())} required />
      </label>
      <label className="text-sm text-parchment-dim">
        A little memory <span className="opacity-70">(optional)</span>
        <input className={field} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Read before bed, giggled at the owl" maxLength={160} />
      </label>
      <div className="flex items-center gap-3">
        {photo && <Thumb blob={photo} className="h-16 w-12" />}
        <Button icon={<IconCamera size={18} />} onClick={() => camRef.current?.click()}>
          {photo ? 'Retake cover photo' : 'Snap the cover'}
        </Button>
        {photo && (
          <IconButton label="Remove the photo" onClick={() => setPhoto(undefined)}>
            <IconClose size={18} />
          </IconButton>
        )}
        <input
          ref={camRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          aria-label="Photo of the book cover"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) setPhoto(await coverThumb(f, 480));
          }}
        />
      </div>
      <Button variant="primary" type="submit" disabled={busy || !title.trim()} icon={<IconPlus size={18} />}>
        Add to Books Read
      </Button>
    </form>
  );
}

/** The "Books Read" log: every app book finished and every physical book read, by month. */
export function BooksReadModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const logs = useLiveQuery(() => db.readingLogs.orderBy('dateRead').reverse().toArray(), []);
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const months = useMemo(() => {
    const out: { key: string; label: string; items: ReadingLog[] }[] = [];
    for (const r of logs ?? []) {
      const k = monthKey(r.dateRead);
      if (out[out.length - 1]?.key !== k) out.push({ key: k, label: monthName(r.dateRead), items: [] });
      out[out.length - 1].items.push(r);
    }
    return out;
  }, [logs]);
  const app = logs?.filter((r) => r.source === 'app').length ?? 0;
  const physical = (logs?.length ?? 0) - app;

  return (
    <Sheet
      open={open}
      onClose={() => {
        setAdding(false);
        setNote(null);
        onClose();
      }}
      title="Books Read"
    >
      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-inset px-2 py-3">
          <p className="font-serif text-3xl text-amber">{logs?.length ?? 0}</p>
          <p className="text-[11px] uppercase tracking-wider text-parchment-dim">Books read</p>
        </div>
        <div className="rounded-2xl bg-inset px-2 py-3">
          <p className="font-serif text-3xl text-parchment">{app}</p>
          <p className="text-[11px] uppercase tracking-wider text-parchment-dim">Paper Lantern</p>
        </div>
        <div className="rounded-2xl bg-inset px-2 py-3">
          <p className="font-serif text-3xl text-parchment">{physical}</p>
          <p className="text-[11px] uppercase tracking-wider text-parchment-dim">Physical shelf</p>
        </div>
      </div>

      {note && (
        <p className="mb-3 rounded-xl bg-amber/15 p-3 text-sm text-amber" role="status">
          {note}
        </p>
      )}

      {adding ? (
        <PhysicalForm
          onDone={(t) => {
            setAdding(false);
            setNote(`Added “${t}” to Books Read.`);
          }}
        />
      ) : (
        <Button variant="primary" icon={<IconPlus size={18} />} className="mb-5 w-full" onClick={() => { setNote(null); setAdding(true); }}>
          Log Physical Book
        </Button>
      )}

      {logs && logs.length === 0 && !adding && (
        <p className="py-6 text-center font-serif italic text-parchment-dim">
          No books logged yet. Finish a story in Paper Lantern, or log a book from your own shelf.
        </p>
      )}

      {months.map((m) => {
        const a = m.items.filter((r) => r.source === 'app').length;
        return (
          <section key={m.key} className="mb-2">
            <div className="sticky top-0 z-[1] -mx-1 flex items-baseline justify-between gap-2 bg-walnut/90 px-1 py-1.5 backdrop-blur-sm">
              <h3 className="font-serif text-lg text-parchment">{m.label}</h3>
              <p className="text-xs text-parchment-dim">
                {m.items.length} {m.items.length === 1 ? 'book' : 'books'}
                {a > 0 && m.items.length - a > 0 ? ` · ${a} Paper Lantern, ${m.items.length - a} physical` : ''}
              </p>
            </div>
            <ul className="divide-y divide-line border-l-2 border-amber/40 pl-3">
              {m.items.map((r) => (
                <Entry key={r.id} r={r} />
              ))}
            </ul>
          </section>
        );
      })}

      {!!logs?.length && (
        <Button
          className="mt-3 w-full"
          icon={<IconDownload size={18} />}
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            try {
              const { blob, filename } = await exportReadingLogZip();
              const how = await shareOrDownload(blob, filename, 'Books Read');
              if (how !== 'cancelled') setNote('Your Books Read log was saved as a .zip. Import it again from the bookshelf’s Import button.');
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving ? 'Packing…' : 'Save a backup of this log (.zip)'}
        </Button>
      )}
    </Sheet>
  );
}
