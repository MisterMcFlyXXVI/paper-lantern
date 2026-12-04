import { Sheet, Button } from '../components/ui';
import { IconCast } from '../components/Icons';
import { presentationSupported } from './presentation';

/** Step-by-step help for getting a story onto the TV — no accounts or apps needed. */
export function CastHelp({
  open,
  onClose,
  onPresent,
  presenting,
}: {
  open: boolean;
  onClose: () => void;
  onPresent?: () => void;
  presenting?: boolean;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Show it on the TV">
      <div className="grid gap-4 text-sm text-parchment">
        <section className="rounded-2xl bg-black/25 p-4">
          <h3 className="font-serif text-lg text-amber">iPhone or iPad → Apple TV / AirPlay TV</h3>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-parchment-dim">
            <li>Open <b className="text-parchment">Control Center</b> (swipe down from the top-right corner).</li>
            <li>Tap <b className="text-parchment">Screen Mirroring</b> (two overlapping rectangles).</li>
            <li>Choose your Apple TV or AirPlay-compatible TV.</li>
            <li>Come back here and turn your device sideways — TV view fills the screen.</li>
          </ol>
        </section>
        <section className="rounded-2xl bg-black/25 p-4">
          <h3 className="font-serif text-lg text-amber">Chrome (computer) → Chromecast / Google TV</h3>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-parchment-dim">
            <li>Open Chrome’s <b className="text-parchment">⋮</b> menu → <b className="text-parchment">Cast, save and share</b> → <b className="text-parchment">Cast…</b></li>
            <li>Under <b className="text-parchment">Sources</b>, pick <b className="text-parchment">Cast tab</b>, then your TV.</li>
          </ol>
        </section>
        <section className="rounded-2xl bg-black/25 p-4">
          <h3 className="font-serif text-lg text-amber">Android phone or tablet</h3>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-parchment-dim">
            <li>Swipe down twice for <b className="text-parchment">Quick Settings</b>.</li>
            <li>Tap <b className="text-parchment">Screen Cast</b> / <b className="text-parchment">Smart View</b> / <b className="text-parchment">Cast</b> (the name varies by phone) and pick your TV.</li>
          </ol>
        </section>
        {presentationSupported() && onPresent && (
          <section className="rounded-2xl bg-amber/10 p-4 ring-1 ring-amber/30">
            <h3 className="font-serif text-lg text-amber">Send just the pages (no mirroring)</h3>
            <p className="mt-1 text-parchment-dim">This browser can show the book on a second screen while your controls stay here.</p>
            <Button variant="primary" className="mt-3" icon={<IconCast size={18} />} onClick={onPresent}>
              {presenting ? 'Stop presenting' : 'Present to a screen'}
            </Button>
          </section>
        )}
        <p className="text-xs text-parchment-dim">
          Tips: plug the phone in, turn off auto-lock for long stories, and use Bedtime Sounds — audio plays through the TV when mirroring.
        </p>
      </div>
    </Sheet>
  );
}
