import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, requestPersistence } from '../db/db';
import { getStorageInfo, formatBytes, type StorageInfo } from '../db/storage';
import { exportBookZip, exportReadingLogZip, importZip, downloadBlob } from '../db/zip';
import { seedStarterBooks } from '../db/seed';
import { navigate } from '../lib/router';
import { Button, IconButton, ProgressBar } from './ui';
import { InkRule } from './Flourishes';
import { IconBack, IconDownload, IconUpload } from './Icons';

export function Settings() {
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const books = useLiveQuery(() => db.books.orderBy('createdAt').reverse().toArray(), []);
  const zipRef = useRef<HTMLInputElement>(null);

  const refresh = () => getStorageInfo().then(setInfo);
  useEffect(() => {
    void refresh();
  }, [books?.length]);

  const sizeOf = useLiveQuery(async () => {
    const out: Record<string, number> = {};
    await db.pages.each((p) => {
      out[p.bookId] = (out[p.bookId] ?? 0) + p.imageBlob.size;
    });
    return out;
  }, [books?.length]);

  return (
    <div className="h-dvh-full storybook-bg overflow-y-auto">
      <header className="app-header sticky top-0 z-10 bg-espresso/85 pt-safe backdrop-blur">
        <div className="px-safe art-gutter mx-auto flex max-w-2xl items-center gap-2 py-2">
          <IconButton label="Back to shelf" onClick={() => navigate({ name: 'shelf' })}>
            <IconBack />
          </IconButton>
          <h1 className="font-serif text-2xl">Settings</h1>
        </div>
        <div className="ink-rule-line px-safe art-gutter mx-auto max-w-2xl">
          <InkRule />
        </div>
      </header>

      <main className="px-safe art-gutter mx-auto grid max-w-2xl gap-6 pb-safe pt-2">
        {msg && <p className="rounded-xl bg-amber/15 p-3 text-sm text-amber">{msg}</p>}

        <section className="paper-card p-5">
          <h2 className="font-serif text-xl">Storage on this device</h2>
          {info ? (
            <>
              <ProgressBar className="mt-3" value={info.quota ? info.usage / info.quota : 0} />
              <p className="mt-2 text-sm text-parchment-dim">
                {formatBytes(info.usage)} used of about {formatBytes(info.quota)} available
                {info.quota ? ` (${((info.usage / info.quota) * 100).toFixed(1)}%)` : ''}.
              </p>
              <p className="mt-1 text-sm text-parchment-dim">
                {info.persisted ? 'Storage is marked persistent — the browser won’t clear it under pressure.' : 'Storage may be cleared by the browser if space runs low.'}
              </p>
              {!info.persisted && (
                <Button className="mt-3" onClick={async () => { await requestPersistence(); await refresh(); }}>
                  Ask to keep my books safe
                </Button>
              )}
            </>
          ) : (
            <p className="mt-2 text-sm text-parchment-dim">Storage estimates aren’t available in this browser.</p>
          )}
        </section>

        <section className="paper-card p-5">
          <h2 className="font-serif text-xl">Backups</h2>
          <p className="mt-1 text-sm text-parchment-dim">Export any book as a .zip to keep a personal copy, then import it again on any device. Each book’s .zip carries its Books Read entries; the whole log has its own .zip below.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button icon={<IconUpload />} disabled={!!busy} onClick={() => zipRef.current?.click()}>
              {busy === 'import' ? 'Importing…' : 'Import a .zip'}
            </Button>
            <Button
              icon={<IconDownload />}
              disabled={!!busy}
              onClick={async () => {
                setBusy('log');
                try {
                  const { blob, filename, entries } = await exportReadingLogZip();
                  downloadBlob(blob, filename);
                  setMsg(`Saved the Books Read log (${entries} ${entries === 1 ? 'entry' : 'entries'}).`);
                } finally {
                  setBusy(null);
                }
              }}
            >
              {busy === 'log' ? 'Packing…' : 'Export Books Read log'}
            </Button>
          </div>
          <input
            ref={zipRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              setBusy('import');
              try {
                const r = await importZip(f);
                setMsg(
                  r.kind === 'book'
                    ? `Imported “${f.name}”.`
                    : r.added
                      ? `Added ${r.added} ${r.added === 1 ? 'entry' : 'entries'} to Books Read.`
                      : 'Every entry in that log is already here.',
                );
              } catch (err) {
                setMsg((err as Error).message);
              } finally {
                setBusy(null);
              }
            }}
          />
          <ul className="mt-4 divide-y divide-line">
            {books?.map((b) => (
              <li key={b.id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-serif">{b.title}</p>
                  <p className="text-xs text-parchment-dim">
                    {b.pageCount} pages{sizeOf?.[b.id] ? ` · ${formatBytes(sizeOf[b.id])}` : ''}
                  </p>
                </div>
                <IconButton
                  label={`Export ${b.title}`}
                  disabled={!!busy}
                  onClick={async () => {
                    setBusy(b.id);
                    try {
                      const { blob, filename } = await exportBookZip(b.id);
                      downloadBlob(blob, filename);
                    } finally {
                      setBusy(null);
                    }
                  }}
                >
                  {busy === b.id ? <span className="text-xs">…</span> : <IconDownload />}
                </IconButton>
              </li>
            ))}
          </ul>
        </section>

        <section className="paper-card p-5">
          <h2 className="font-serif text-xl">Starter stories</h2>
          <p className="mt-1 text-sm text-parchment-dim">Repaint the two bundled bedtime stories (handy if you deleted them).</p>
          <Button
            className="mt-3"
            disabled={!!busy}
            onClick={async () => {
              setBusy('seed');
              await seedStarterBooks(true);
              setBusy(null);
              setMsg('Starter stories restored.');
            }}
          >
            {busy === 'seed' ? 'Painting…' : 'Restore starter stories'}
          </Button>
        </section>

        <section className="paper-card p-5 text-sm text-parchment-dim">
          <h2 className="font-serif text-xl text-parchment">About</h2>
          <p className="mt-1">
            Paper Lantern runs entirely on your device. Books, scans and settings never leave it — there is no server. Add it to your Home Screen to read offline.
          </p>
          <p className="mt-2">Tip: on a TV, use AirPlay Screen Mirroring or Chrome “Cast tab”, then open a book and tap the TV button.</p>
          <p className="mt-2 text-xs opacity-70">Version: {__APP_BUILD__}</p>
        </section>
      </main>
    </div>
  );
}
