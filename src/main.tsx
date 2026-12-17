import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { installLifecycle } from './lib/lifecycle';
import { seedStarterBooks } from './db/seed';
import { ensureDbOpen } from './db/db';
import { repairBrokenCovers } from './db/safeBlobs';
import { initAudio } from './audio/engine';
import { CrashBoundary } from './components/CrashScreen';

installLifecycle();
void initAudio();
// Paint the bundled starter stories on first launch (no-op afterwards).
// Then rebuild any shelf cover that Safari's re-saved-Blob bug broke (db/safeBlobs.ts).
// Make sure the book storage is really open first (see ensureDbOpen), then paint the starters.
void ensureDbOpen()
  .then(() => seedStarterBooks())
  .catch((e) => console.warn('Starter books could not be created', e))
  .then(() => repairBrokenCovers())
  .catch((e) => console.warn('Cover repair failed', e));

/** Remounts the app once storage recovers from a stuck first open, so every shelf query runs again. */
function Root() {
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    const on = () => setEpoch((n) => n + 1);
    window.addEventListener('paper-lantern-db-recovered', on);
    return () => window.removeEventListener('paper-lantern-db-recovered', on);
  }, []);
  return (
    <CrashBoundary>
      <App key={epoch} />
    </CrashBoundary>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
