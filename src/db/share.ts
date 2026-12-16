/**
 * Shared library: one secret code gives any device the same set of books.
 * Books travel as the same keepsake .zip used for backups, stored privately
 * online; the code is the only key (see the paper-lantern-sync function).
 */
import { db, kvGet, kvSet } from './db';
import { exportBookZip, importBookZip } from './zip';

const API = (import.meta.env.VITE_SHARE_API as string | undefined) ?? 'https://bdxnhoavqzxxowoczbcc.supabase.co/functions/v1/paper-lantern-sync';
/** Free Supabase storage caps a single file at 50 MB. */
const MAX_BYTES = 50 * 1024 * 1024;

export interface RemoteBook {
  book_id: string;
  title: string;
  author: string;
  size_bytes: number;
}

async function call<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...payload }) });
  } catch {
    throw new Error('Can’t reach the shared library. Check your internet connection.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? 'Something went wrong with the shared library');
  return data as T;
}

export const getShareCode = () => kvGet<string | null>('shareCode', null);
export const setShareCode = (c: string | null) => kvSet('shareCode', c);

/** Shared book id → the book's id on this device. */
const getMap = () => kvGet<Record<string, string>>('shareMap', {});

export async function createLibrary(): Promise<string> {
  const { code } = await call<{ code: string }>('create');
  await setShareCode(code);
  await kvSet('shareMap', {});
  return code;
}

/** Check a typed code against the server and remember it on this device. */
export async function joinLibrary(raw: string): Promise<string> {
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?=.)/g, '$1-');
  await call('list', { code });
  await setShareCode(code);
  await kvSet('shareMap', {});
  return code;
}

export async function leaveLibrary() {
  await setShareCode(null);
  await kvSet('shareMap', {});
}

export interface SyncResult {
  uploaded: number;
  downloaded: number;
  skipped: string[];
}

/** Send new books on this device up, and bring new shared books down. Nothing is ever deleted. */
export async function syncLibrary(onStatus: (s: string, progress?: number) => void): Promise<SyncResult> {
  const code = await getShareCode();
  if (!code) throw new Error('Enter or create a library code first');
  const map = await getMap();
  const out: SyncResult = { uploaded: 0, downloaded: 0, skipped: [] };

  onStatus('Looking at the shared shelf…');
  const { books: remote } = await call<{ books: RemoteBook[] }>('list', { code });
  const remoteIds = new Set(remote.map((b) => b.book_id));
  const haveLocal = new Set(Object.values(map));

  // Up: books made or imported here that the shelf doesn't have yet.
  const local = (await db.books.toArray()).filter((b) => !b.isStarter);
  for (const [i, b] of local.entries()) {
    if (haveLocal.has(b.id) || remoteIds.has(b.id)) {
      map[b.id] = b.id;
      continue;
    }
    onStatus(`Sending “${b.title}” (${i + 1} of ${local.length})…`);
    const { blob } = await exportBookZip(b.id);
    if (blob.size > MAX_BYTES) {
      out.skipped.push(`${b.title} (over 50 MB)`);
      continue;
    }
    const { url } = await call<{ url: string }>('upload-url', { code, bookId: b.id });
    const put = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/zip' }, body: blob });
    if (!put.ok) throw new Error(`Couldn’t send “${b.title}”`);
    await call('commit', { code, bookId: b.id, title: b.title, author: b.author, pageCount: b.pageCount });
    map[b.id] = b.id;
    out.uploaded++;
    await kvSet('shareMap', map);
  }

  // Down: shared books this device doesn't have.
  const todo = remote.filter((r) => !(r.book_id in map));
  for (const [i, r] of todo.entries()) {
    onStatus(`Getting “${r.title}” (${i + 1} of ${todo.length})…`, i / todo.length);
    const { url } = await call<{ url: string }>('download-url', { code, bookId: r.book_id });
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Couldn’t download “${r.title}”`);
    map[r.book_id] = await importBookZip(await res.blob());
    out.downloaded++;
    await kvSet('shareMap', map);
  }
  await kvSet('shareMap', map);
  return out;
}

// ---- Automatic syncing ------------------------------------------------------

let running: Promise<SyncResult> | null = null;
let rerun = false;
let lastRun = 0;

/** One sync at a time; a request that arrives mid-sync triggers one more afterwards. */
export function syncOnce(onStatus: (s: string, progress?: number) => void = () => {}): Promise<SyncResult> {
  if (running) {
    rerun = true;
    return running;
  }
  running = syncLibrary(onStatus).finally(() => {
    running = null;
    lastRun = Date.now();
    if (rerun) {
      rerun = false;
      void autoSync();
    }
  });
  return running;
}

/** Quiet sync for the background: does nothing without a code, and swallows errors (offline etc.). */
export async function autoSync(minGapMs = 0) {
  if (Date.now() - lastRun < minGapMs) return;
  if (!(await getShareCode())) return;
  try {
    const r = await syncOnce();
    if (r.uploaded || r.downloaded) window.dispatchEvent(new CustomEvent('paper-lantern-synced', { detail: r }));
  } catch {
    /* try again next time */
  }
}

/**
 * Keep this device up to date by itself: sync when the app opens or comes back
 * to the front, every 5 minutes while it's open, and shortly after a book is added here.
 */
export function startAutoSync() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onVisible = () => document.visibilityState === 'visible' && void autoSync(30_000);
  const onOnline = () => void autoSync(30_000);
  const interval = setInterval(() => document.visibilityState === 'visible' && void autoSync(60_000), 5 * 60_000);
  const hook = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void autoSync(), 10_000);
  };
  db.books.hook('creating', hook);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onOnline);
  void autoSync();
  return () => {
    clearTimeout(timer);
    clearInterval(interval);
    db.books.hook('creating').unsubscribe(hook);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('online', onOnline);
  };
}
