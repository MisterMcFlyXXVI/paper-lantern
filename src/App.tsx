import { useEffect } from 'react';
import { useRoute } from './lib/router';
import { Bookshelf } from './components/Bookshelf';
import { Reader } from './reader/Reader';
import { Scanner } from './scanner/Scanner';
import { Settings } from './components/Settings';
import { PageManager } from './components/PageManager';
import { Receiver } from './reader/Receiver';
import { UpdatePrompt } from './components/UpdatePrompt';

export default function App() {
  const route = useRoute();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  return (
    <>
      {route.name === 'shelf' && <Bookshelf />}
      {route.name === 'reader' && <Reader key={route.bookId} bookId={route.bookId} />}
      {route.name === 'scanner' && <Scanner />}
      {route.name === 'rescan' && <Scanner key={route.pageId} target={{ bookId: route.bookId, pageId: route.pageId }} />}
      {route.name === 'pages' && <PageManager key={route.bookId} bookId={route.bookId} />}
      {route.name === 'settings' && <Settings />}
      {route.name === 'receiver' && <Receiver />}
      {route.name !== 'receiver' && <UpdatePrompt />}
    </>
  );
}
