import { useEffect } from 'react';
import { useRoute } from './lib/router';
import { Bookshelf } from './components/Bookshelf';
import { Reader } from './reader/Reader';
import { Scanner } from './scanner/Scanner';
import { Settings } from './components/Settings';
import { PageManager } from './components/PageManager';
import { Receiver } from './reader/Receiver';
import { UpdatePrompt } from './components/UpdatePrompt';
import { SyncPrompt } from './components/SyncPrompt';
import { StorybookFilters } from './components/StorybookFilters';
import { startAutoSync } from './db/share';

export default function App() {
  const route = useRoute();

  // With a shared-library code set, keep books in step with the other phone automatically.
  useEffect(() => {
    try {
      return startAutoSync();
    } catch (e) {
      console.warn('Shared-library sync could not start', e); // never let syncing take the app down
    }
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  // Paper tooth over the background of the interface screens (not over book pages or the camera).
  const paper = route.name === 'shelf' || route.name === 'settings' || route.name === 'pages';

  return (
    <>
      <StorybookFilters />
      {/* The painted room behind the interface (Circus McGurkus and the Great Green Room only). */}
      {paper && <div className="room-art" aria-hidden="true" />}
      {paper && <div className="paper-grain-bg" aria-hidden="true" />}
      {paper && <div className="status-beam" aria-hidden="true" />}
      {route.name === 'shelf' && <Bookshelf />}
      {route.name === 'reader' && <Reader key={route.bookId} bookId={route.bookId} />}
      {route.name === 'scanner' && <Scanner />}
      {route.name === 'rescan' && <Scanner key={route.pageId} target={{ bookId: route.bookId, pageId: route.pageId }} />}
      {route.name === 'pages' && <PageManager key={route.bookId} bookId={route.bookId} />}
      {route.name === 'settings' && <Settings />}
      {route.name === 'receiver' && <Receiver />}
      {/* Popups wait for a calm screen, never over a page being read or scanned. */}
      {(route.name === 'shelf' || route.name === 'settings') && (
        <>
          <SyncPrompt />
          <UpdatePrompt />
        </>
      )}
    </>
  );
}
