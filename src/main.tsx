import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { installLifecycle } from './lib/lifecycle';
import { seedStarterBooks } from './db/seed';
import { repairBrokenCovers } from './db/safeBlobs';
import { initAudio } from './audio/engine';
import { CrashBoundary } from './components/CrashScreen';

installLifecycle();
void initAudio();
// Paint the bundled starter stories on first launch (no-op afterwards).
// Then rebuild any shelf cover that Safari's re-saved-Blob bug broke (db/safeBlobs.ts).
void seedStarterBooks()
  .catch((e) => console.warn('Starter books could not be created', e))
  .then(() => repairBrokenCovers())
  .catch((e) => console.warn('Cover repair failed', e));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashBoundary>
      <App />
    </CrashBoundary>
  </StrictMode>,
);
