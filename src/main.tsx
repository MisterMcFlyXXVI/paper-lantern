import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { installLifecycle } from './lib/lifecycle';
import { seedStarterBooks } from './db/seed';
import { initAudio } from './audio/engine';

installLifecycle();
void initAudio();
// Paint the bundled starter stories on first launch (no-op afterwards).
void seedStarterBooks().catch((e) => console.warn('Starter books could not be created', e));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
