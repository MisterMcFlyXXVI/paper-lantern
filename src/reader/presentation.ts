/**
 * Presentation API (Chrome / Android "Cast" to a second screen).
 * The receiving display has its own isolated storage, so the controller streams
 * the current spread's images over the PresentationConnection as data URLs.
 * AirPlay Screen Mirroring and Chrome Tab Casting need no code: Theater Mode
 * simply fills the mirrored screen.
 */
import type { Page } from '../db/types';
import { fitCanvas, loadBitmap, sourceSize, closeSource, releaseCanvas } from '../lib/image';

interface PConn {
  state: 'connecting' | 'connected' | 'closed' | 'terminated';
  send(data: string): void;
  terminate(): void;
  close(): void;
  addEventListener(t: string, cb: (e: MessageEvent) => void): void;
}
interface PRequest {
  start(): Promise<PConn>;
  getAvailability?(): Promise<{ value: boolean; onchange: (() => void) | null }>;
}
type PRequestCtor = new (urls: string[]) => PRequest;

export const presentationSupported = () => typeof (window as unknown as { PresentationRequest?: PRequestCtor }).PresentationRequest === 'function';

let conn: PConn | null = null;

export async function startPresentation(): Promise<boolean> {
  const Ctor = (window as unknown as { PresentationRequest?: PRequestCtor }).PresentationRequest;
  if (!Ctor) return false;
  const req = new Ctor([new URL('/?receiver=1', location.href).href]);
  conn = await req.start();
  return true;
}

export function presentationActive() {
  return !!conn && (conn.state === 'connected' || conn.state === 'connecting');
}

export function stopPresentation() {
  try {
    conn?.terminate();
  } catch {
    /* noop */
  }
  conn = null;
}

const cache = new Map<string, string>();

async function toDataURL(p: Page): Promise<string> {
  const hit = cache.get(p.id);
  if (hit) return hit;
  const bmp = await loadBitmap(p.imageBlob);
  const { w, h } = sourceSize(bmp);
  const c = fitCanvas(bmp, w, h, 1920);
  closeSource(bmp);
  const url = c.toDataURL('image/jpeg', 0.86);
  releaseCanvas(c);
  if (cache.size > 6) cache.delete(cache.keys().next().value as string);
  cache.set(p.id, url);
  return url;
}

export async function sendSpread(pages: Page[], kenBurns: boolean) {
  if (!conn) return;
  const send = async () => {
    const images = await Promise.all(pages.map(toDataURL));
    conn?.send(JSON.stringify({ type: 'spread', images, kenBurns }));
  };
  if (conn.state === 'connected') await send();
  else conn.addEventListener('connect', () => void send());
}
