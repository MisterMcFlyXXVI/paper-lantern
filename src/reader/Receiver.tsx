import { useEffect, useState } from 'react';

/** Second-screen receiver page (opened by the Presentation API at /?receiver=1). */
export function Receiver() {
  const [images, setImages] = useState<string[]>([]);
  const [kenBurns, setKenBurns] = useState(false);

  useEffect(() => {
    type Conn = { addEventListener(t: 'message', cb: (e: MessageEvent<string>) => void): void };
    type List = { connections: Conn[]; addEventListener(t: 'connectionavailable', cb: (e: { connection: Conn }) => void): void };
    const nav = navigator as unknown as { presentation?: { receiver?: { connectionList: Promise<List> } } };
    const attach = (c: Conn) =>
      c.addEventListener('message', (e) => {
        try {
          const msg = JSON.parse(e.data);
          if (msg.type === 'spread') {
            setImages(msg.images);
            setKenBurns(!!msg.kenBurns);
          }
        } catch {
          /* ignore */
        }
      });
    nav.presentation?.receiver?.connectionList.then((list) => {
      list.connections.forEach(attach);
      list.addEventListener('connectionavailable', (e) => attach(e.connection));
    });
  }, []);

  return (
    <div className="fixed inset-0 grid place-items-center bg-black">
      {images.length ? (
        <div className="relative flex aspect-video max-h-full w-full max-w-[calc(100dvh*16/9)] items-center justify-center overflow-hidden">
          <div className={`flex h-full w-full items-center justify-center ${kenBurns ? 'ken-burns' : ''}`}>
            {images.map((src, i) => (
              <img key={i} src={src} alt="" className="max-h-full object-contain" style={{ maxWidth: `${100 / images.length}%` }} />
            ))}
          </div>
        </div>
      ) : (
        <p className="font-serif text-3xl text-amber">Paper Lantern · waiting for a story…</p>
      )}
    </div>
  );
}
