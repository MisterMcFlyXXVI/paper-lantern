import { useEffect, useState } from 'react';
import { getPending, syncOnce } from '../db/share';
import { Button, Sheet } from './ui';

const books = (n: number) => `${n} ${n === 1 ? 'book' : 'books'}`;

/** Pops up when the shared shelf has changed; nothing is received until Apply is tapped. */
export function SyncPrompt() {
  const [pending, setPending] = useState(getPending);
  const [later, setLater] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const on = () => setPending(getPending());
    on();
    window.addEventListener('paper-lantern-pending', on);
    return () => window.removeEventListener('paper-lantern-pending', on);
  }, []);

  const { added, updated, removed, key } = pending;
  const open = busy || (!!key && key !== later);
  const close = () => {
    if (busy) return;
    setLater(key);
    setError(null);
  };
  const apply = async () => {
    setBusy(true);
    setError(null);
    try {
      await syncOnce(setStatus);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setStatus(null);
    }
  };

  return (
    <Sheet open={open} onClose={close} title="Your shared shelf has changed">
      <div className="grid gap-3 text-sm text-parchment">
        <ul className="grid gap-1">
          {added > 0 && <li>{books(added)} to add</li>}
          {updated > 0 && <li>{books(updated)} updated</li>}
          {removed > 0 && <li>{books(removed)} removed by the owner</li>}
        </ul>
        {status && <p role="status" className="text-parchment-dim">{status}</p>}
        {error && <p role="alert" className="text-amber">{error}</p>}
        <Button variant="primary" onClick={apply} disabled={busy}>
          {busy ? 'Applying…' : 'Apply now'}
        </Button>
        <Button onClick={close} disabled={busy}>
          Later
        </Button>
      </div>
    </Sheet>
  );
}
