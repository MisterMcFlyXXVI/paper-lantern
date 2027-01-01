/**
 * Shared library: one secret code gives any device the same set of books.
 * Books travel as the same keepsake .zip used for backups, stored privately
 * online; the code is the only key (see the paper-lantern-sync function).
 */
import { db, deleteBook, kvGet, kvSet } from './db';
import { patchBook } from './safeBlobs';
import { exportBookZip, importBookZip } from './zip';

const API = (import.meta.env.VITE_SHARE_API as string | undefined) ?? 'https://bdxnhoavqzxxowoczbcc.supabase.co/functions/v1/paper-lantern-sync';
/**
 * The storage plan caps any single file at 50 MB, so bigger books travel in pieces.
 * (`chunk.size` is a variable only so tests can use tiny pieces.)
 */
export const chunk = { size: 40 * 1024 * 1024 };
/** A sanity ceiling per book (40 pieces). */
const MAX_PARTS = 40;

export interface RemoteBook {
  book_id: string;
  title: string;
  author: string;
  size_bytes: number;
  version: number;
  parts?: number;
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

/**
 * The phone that created the code is the "owner": its edits and deletions are copied
 * to everyone. A phone that joined with the code is a "guest": it receives the owner's
 * changes, and anything it edits or deletes stays on that phone only.
 */
export type ShareRole = 'owner' | 'guest';

export const getShareCode = () => kvGet<string | null>('shareCode', null);
export const getShareRole = () => kvGet<ShareRole>('shareRole', 'guest');

interface Entry {
  /** The book's id on this device. */
  local: string;
  /** The shared version this device last matched; -1 = adopt whatever is online. */
  ver: number;
  /** A guest deleted it here: keep it off this shelf. */
  hidden?: boolean;
}
type ShareMap = Record<string, Entry>;

async function getMap(): Promise<ShareMap> {
  const m = await kvGet<ShareMap | null>('shareMap2', null);
  if (m) return m;
  // From the first version: shared id → local id.
  const old = await kvGet<Record<string, string>>('shareMap', {});
  return Object.fromEntries(Object.entries(old).map(([r, l]) => [r, { local: l, ver: -1 }]));
}
const saveMap = (m: ShareMap) => kvSet('shareMap2', m);

async function reset(code: string | null, role: ShareRole) {
  await kvSet('shareCode', code);
  await kvSet('shareRole', role);
  await kvSet('shareMap2', {});
  await kvSet('shareMap', {});
  dirty.clear();
  await persistDirty();
  setPending({ added: 0, updated: 0, removed: 0, key: '' });
}

export async function createLibrary(): Promise<string> {
  const { code } = await call<{ code: string }>('create');
  await reset(code, 'owner');
  return code;
}

/** Check a typed code against the server and remember it on this device. */
export async function joinLibrary(raw: string): Promise<string> {
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?=.)/g, '$1-');
  await call('list', { code });
  await reset(code, 'guest');
  return code;
}

export const leaveLibrary = () => reset(null, 'guest');

// ---- Which books have been edited here ---------------------------------------

/** Local book ids whose pages, narration, cover or details changed since they were last sent. */
const dirty = new Set<string>();
let persistTimer: ReturnType<typeof setTimeout> | undefined;
let suppress = 0;
const persistDirty = () => kvSet('shareDirty', [...dirty]);
function markDirty(bookId: string | undefined) {
  if (!bookId || suppress) return;
  dirty.add(bookId);
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => void persistDirty(), 1000);
}
/** Reading progress, hearts and Safari's blob re-saves aren't edits. */
const NOT_EDITS = new Set(['currentPage', 'updatedAt', 'lastReadAt', 'isFavorite']);

/** Dexie lists any re-read array or Blob as "changed"; compare what's inside instead. */
function reallyChanged(key: string, next: unknown, prev: unknown): boolean {
  if (NOT_EDITS.has(key)) return false;
  if (next instanceof Blob || prev instanceof Blob) return (next as Blob | undefined)?.size !== (prev as Blob | undefined)?.size;
  if (next && typeof next === 'object') return JSON.stringify(next) !== JSON.stringify(prev);
  return next !== prev;
}

/** Changes on the shared shelf that are waiting for someone to tap Apply. */
export interface Pending {
  added: number;
  updated: number;
  removed: number;
  /** Changes when the waiting changes do, so "Later" only hides this batch. */
  key: string;
}
let pending: Pending = { added: 0, updated: 0, removed: 0, key: '' };
export const getPending = () => pending;
function setPending(p: Pending) {
  pending = p;
  window.dispatchEvent(new CustomEvent('paper-lantern-pending'));
}

export interface SyncResult {
  uploaded: number;
  downloaded: number;
  updated: number;
  removed: number;
  skipped: string[];
}

async function upload(b: { id: string; title: string; author: string; pageCount: number }, sharedId: string, code: string): Promise<{ version: number } | { tooBig: true }> {
  const { blob } = await exportBookZip(b.id);
  const parts = Math.max(1, Math.ceil(blob.size / chunk.size));
  if (parts > MAX_PARTS) return { tooBig: true };
  for (let i = 0; i < parts; i++) {
    const piece = parts === 1 ? blob : blob.slice(i * chunk.size, (i + 1) * chunk.size);
    const { url } = await call<{ url: string }>('upload-url', { code, bookId: sharedId, ...(parts > 1 ? { part: i } : {}) });
    const put = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: piece });
    if (!put.ok) throw new Error(`Couldn’t send “${b.title}”${parts > 1 ? ` (piece ${i + 1} of ${parts})` : ''}`);
  }
  return call<{ version: number }>('commit', { code, bookId: sharedId, title: b.title, author: b.author, pageCount: b.pageCount, parts });
}

async function fetchZip(sharedId: string, title: string, code: string, parts = 1): Promise<Blob> {
  const got: Blob[] = [];
  for (let i = 0; i < parts; i++) {
    const { url } = await call<{ url: string }>('download-url', { code, bookId: sharedId, ...(parts > 1 ? { part: i } : {}) });
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Couldn’t download “${title}”`);
    got.push(await res.blob());
  }
  return got.length === 1 ? got[0] : new Blob(got, { type: 'application/zip' });
}

/** Import a downloaded book, optionally in place of the copy already on this shelf. */
async function bringDown(blob: Blob, replacing?: { id: string; currentPage: number; isFavorite?: boolean; lastReadAt?: number; createdAt: number }): Promise<string> {
  suppress++;
  try {
    const id = await importBookZip(blob);
    if (replacing) {
      const nb = await db.books.get(id);
      await patchBook(id, {
        createdAt: replacing.createdAt,
        currentPage: Math.min(replacing.currentPage, Math.max(0, (nb?.pageCount ?? 1) - 1)),
        isFavorite: !!replacing.isFavorite,
        ...(replacing.lastReadAt ? { lastReadAt: replacing.lastReadAt } : {}),
      });
      // Keep this book's Books Read entries once, not twice.
      await db.readingLogs.where('bookId').equals(id).delete();
      await db.readingLogs.where('bookId').equals(replacing.id).modify({ bookId: id });
      await deleteBook(replacing.id);
    }
    return id;
  } finally {
    suppress--;
    for (const k of [...dirty]) if (!(await db.books.get(k))) dirty.delete(k);
  }
}

/**
 * Bring this device and the shared shelf into step:
 *  - new books go up and down;
 *  - the owner's edits replace the copy everyone has, and the owner's deletions remove it;
 *  - a guest's own edits and deletions stay on the guest's phone.
 */
export async function syncLibrary(onStatus: (s: string, progress?: number) => void, receive = true): Promise<SyncResult> {
  const code = await getShareCode();
  if (!code) throw new Error('Enter or create a library code first');
  const owner = (await getShareRole()) === 'owner';
  const map = await getMap();
  const out: SyncResult = { uploaded: 0, downloaded: 0, updated: 0, removed: 0, skipped: [] };

  onStatus('Looking at the shared shelf…');
  const { books: remoteList } = await call<{ books: RemoteBook[] }>('list', { code });
  const remote = new Map(remoteList.map((r) => [r.book_id, r]));
  const locals = new Map((await db.books.toArray()).filter((b) => !b.isStarter).map((b) => [b.id, b]));

  const removedNow = new Set<string>();
  const waiting = { added: 0, updated: 0, removed: 0 };
  const keys: string[] = [];
  // 1. Books this device already knows are shared.
  for (const [sid, e] of Object.entries(map)) {
    const r = remote.get(sid);
    const b = locals.get(e.local);
    if (r && e.ver < 0) e.ver = r.version;

    if (!r) {
      // Gone from the shared shelf.
      if (e.hidden || !b) delete map[sid];
      else if (owner) {
        // The owner's copy is the master: put it back.
        onStatus(`Sending “${b.title}” again…`);
        const res = await upload(b, sid, code);
        if ('version' in res) {
          e.ver = res.version;
          dirty.delete(b.id);
        } else out.skipped.push(`${b.title} (too big to share)`);
      } else if (!receive) {
        waiting.removed++;
        keys.push(`-${sid}`);
      } else {
        await deleteBook(b.id);
        delete map[sid];
        out.removed++;
      }
    } else if (!b) {
      // Deleted on this device.
      if (e.hidden) continue;
      if (owner) {
        onStatus(`Removing “${r.title}” from the shared shelf…`);
        await call('remove', { code, bookId: sid });
        removedNow.add(sid);
        delete map[sid];
        out.removed++;
      } else e.hidden = true;
    } else if (owner && dirty.has(b.id)) {
      onStatus(`Updating “${b.title}”…`);
      const res = await upload(b, sid, code);
      if ('version' in res) {
        e.ver = res.version;
        dirty.delete(b.id);
        out.updated++;
      } else out.skipped.push(`${b.title} (too big to share)`);
    } else if (r.version > e.ver && !receive) {
      waiting.updated++;
      keys.push(`${sid}@${r.version}`);
    } else if (r.version > e.ver) {
      onStatus(`Updating “${r.title}”…`);
      e.local = await bringDown(await fetchZip(sid, r.title, code, r.parts), b);
      e.ver = r.version;
      out.updated++;
    }
    await saveMap(map);
  }

  // 2. New books made here.
  const known = new Set(Object.values(map).map((e) => e.local));
  const shelf = (await db.books.toArray()).filter((b) => !b.isStarter); // re-read: step 1 may have swapped books
  const fresh = shelf.filter((b) => !known.has(b.id));
  for (const [i, b] of fresh.entries()) {
    const r = remote.get(b.id);
    if (r) {
      map[b.id] = { local: b.id, ver: r.version };
      continue;
    }
    onStatus(`Sending “${b.title}” (${i + 1} of ${fresh.length})…`);
    const res = await upload(b, b.id, code);
    if ('version' in res) {
      map[b.id] = { local: b.id, ver: res.version };
      dirty.delete(b.id);
      out.uploaded++;
    } else out.skipped.push(`${b.title} (too big to share)`);
    await saveMap(map);
  }

  // 3. New books on the shared shelf.
  const todo = remoteList.filter((r) => !map[r.book_id] && !removedNow.has(r.book_id));
  for (const r of receive ? [] : todo) {
    waiting.added++;
    keys.push(`+${r.book_id}`);
  }
  for (const [i, r] of (receive ? todo : []).entries()) {
    onStatus(`Getting “${r.title}” (${i + 1} of ${todo.length})…`, i / todo.length);
    map[r.book_id] = { local: await bringDown(await fetchZip(r.book_id, r.title, code, r.parts)), ver: r.version };
    out.downloaded++;
    await saveMap(map);
  }
  await saveMap(map);
  await persistDirty();
  setPending({ ...waiting, key: keys.join() });
  return out;
}

// ---- Automatic syncing ------------------------------------------------------

let running: { done: Promise<SyncResult>; receive: boolean } | null = null;
let rerun = false;
let lastRun = 0;

/** One sync at a time; a request that arrives mid-sync triggers one more afterwards. */
export function syncOnce(onStatus: (s: string, progress?: number) => void = () => {}, receive = true): Promise<SyncResult> {
  if (running) {
    // A background check can't stand in for a sync that should fetch books.
    if (receive && !running.receive) return running.done.then(() => syncOnce(onStatus), () => syncOnce(onStatus));
    rerun = true;
    return running.done;
  }
  const done = syncLibrary(onStatus, receive).finally(() => {
    running = null;
    lastRun = Date.now();
    if (rerun) {
      rerun = false;
      void autoSync();
    }
  });
  running = { done, receive };
  return done;
}

/**
 * Quiet sync for the background: sends this device's changes and notes what is
 * waiting to be received (see getPending). Does nothing without a code, and swallows errors (offline etc.). */
export async function autoSync(minGapMs = 0) {
  if (Date.now() - lastRun < minGapMs) return;
  if (!(await getShareCode())) return;
  try {
    const r = await syncOnce(undefined, false);
    if (r.uploaded || r.downloaded || r.updated || r.removed) window.dispatchEvent(new CustomEvent('paper-lantern-synced', { detail: r }));
  } catch {
    /* try again next time */
  }
}

/**
 * Check by itself: sync when the app opens or comes back
 * to the front, every 5 minutes while it's open, and shortly after a book is
 * added, edited or deleted here.
 */
export function startAutoSync() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void autoSync(), 10_000);
  };
  const edited = (bookId?: string) => {
    markDirty(bookId);
    if (!suppress) soon();
  };

  const onBookCreate = () => void (!suppress && soon());
  const onBookUpdate = (mods: object, _k: unknown, old: { id: string }) => {
    const m = mods as Record<string, unknown>;
    if (Object.keys(m).some((k) => reallyChanged(k, m[k], (old as unknown as Record<string, unknown>)[k]))) edited(old.id);
  };
  const onBookDelete = () => void (!suppress && soon());
  const onChild = (...a: unknown[]) => {
    const obj = a.find((x): x is { bookId: string } => !!x && typeof x === 'object' && 'bookId' in (x as object));
    edited(obj?.bookId);
  };
  const childHooks = [
    [db.pages, 'creating'], [db.pages, 'updating'], [db.pages, 'deleting'],
    [db.voiceovers, 'creating'], [db.voiceovers, 'updating'], [db.voiceovers, 'deleting'],
  ] as const;

  db.books.hook('creating', onBookCreate);
  db.books.hook('updating', onBookUpdate as never);
  db.books.hook('deleting', onBookDelete);
  for (const [t, h] of childHooks) (t.hook as (n: string, f: unknown) => void)(h, onChild);

  void kvGet<string[]>('shareDirty', []).then((ids) => ids.forEach((i) => dirty.add(i)));
  const onVisible = () => document.visibilityState === 'visible' && void autoSync(30_000);
  const onOnline = () => void autoSync(30_000);
  const interval = setInterval(() => document.visibilityState === 'visible' && void autoSync(60_000), 5 * 60_000);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onOnline);
  void autoSync();

  return () => {
    clearTimeout(timer);
    clearInterval(interval);
    db.books.hook('creating').unsubscribe(onBookCreate);
    db.books.hook('updating').unsubscribe(onBookUpdate as never);
    db.books.hook('deleting').unsubscribe(onBookDelete);
    for (const [t, h] of childHooks) (t.hook as (n: string) => { unsubscribe: (f: unknown) => void })(h).unsubscribe(onChild);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('online', onOnline);
  };
}
