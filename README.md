# Paper Lantern

A cozy, offline-first PWA for reading, scanning and casting illustrated children's books.
It runs entirely in the browser: no backend, no accounts, no API keys. Books live in the device's IndexedDB.

## Features

- **Bookshelf:** walnut shelves with reading progress, two procedurally painted starter stories, and per-book `.zip` export/import (narration recordings included). The flagship starter, *The Moon Who Lost Her Glow*, has a cover plus 8 watercolour-and-ink spreads full of tiny hidden critters and named constellations to hunt for with the Spyglass.
- **PDF import:** pdf.js (bundled locally, worker included) renders pages up to a 3072px long edge. Wide spreads (aspect > 1.35) are auto-detected and can be split down the spine.
- **Book scanner:** rear camera with a framing guide (single page or two-page spread). You can also import photos. A 4-corner perspective cropper flattens the page with a homography warp that runs in a Web Worker. **Auto-Detect Page Edges** finds the page outline for you, and while dragging a corner a 4× zoom loupe floats above your finger so you can place it exactly.
- **Illustration-safe colour grading (WebGL2):** removes paper/lamp casts while keeping the paper cream, lifts shadows without greying black ink, has a **Spine gutter shadow lift** (auto-detects which side the spine is on), rolls off blown-out white glare only (saturated yellows, peaches and sky-blues are left alone), and adds vibrance and gentle contrast. Includes hold-to-compare and batch apply.
- **Reader:** 3D page-turn animation with a soft spine shadow in spread mode, swipe or tap-edge page turns, pinch and double-tap zoom, a **1 | 2 pages** switch in landscape (two-page spreads are picked automatically for portrait-shaped pages; portrait screens always show one page; keys `1`/`2` work too). Facing pages pair correctly even in messy PDFs: halves cut from one spread always rejoin, pages that are already wide spreads show alone, the import reads the artwork across the spine to decide whether the first page is a cover, and a **Shift page pairs** button fixes any book by hand, and a HUD that hides after 3 s.
- **Spyglass loupe:** draggable 2×/3×/4× lens that samples full-resolution source canvases, with optional "Lantern Spotlight".
- **Theater / TV mode:** 16:9 letterboxed and chrome-free. It asks for landscape, hides the cursor and controls after 2 s, and offers Ken Burns drift (Slow/Off). A small corner pill holds Spyglass, Sounds, Narration and a **Show it on the TV** helper covering AirPlay mirroring, Chrome tab casting, Android casting and the Presentation API.
- **Parent narration:** record your own voice for each page from the mic button in the reader. It uses MediaRecorder (`audio/mp4` on iPhone/iPad, `audio/webm` elsewhere), and recordings are stored in IndexedDB. Play Narration replays them, and Auto-play on page turn softly ducks the bedtime sounds while your voice plays.
- **Bedtime Wind-Down:** from the reader's ⋯ menu (or the sunset button on wider screens), pick 10, 15 or 20 minutes. Over that time the whole screen slowly turns warmer and up to about 20% dimmer, using a warm amber layer blended with *multiply* plus a soft dimming layer.
- **Read-Along (hands-free):** press ▶ in the reader's bottom bar, or `r` on a keyboard. If a page has a recorded voice it plays (bedtime sounds duck by about 40%), then the page turns 1.2 s after it ends. Pages without a voice wait 10, 15 or 20 s, shown by a thin amber line creeping along the bottom edge. Touching the page or opening the Spyglass pauses it. It also works in TV view.
- **Edit Pages:** a thumbnail grid of every page, opened from the reader menu, the shelf menu or **Save & Edit Pages** after scanning. You can reorder with the arrows or by dragging the grip, delete pages (with a confirmation), or **re-scan / replace** one page with the camera or a photo. Recorded voices and the reading position move with their pages.
- **Match Page Lighting:** a scanner button that evens out exposure and paper white across a batch of photos. It samples the paper margins of each page and lifts dim shots to match the well-lit ones. Undo is available for a few seconds.
- **Shelf filters & favourites:** All Books / Favorites / Bedtime / Recorded Voice pills, a heart on every cover, a "Bedtime story" tag in each book's menu, and a **Continue Reading** card for the last book you opened.
- **Ex Libris bookplate:** add a dedication page with "This book belongs to…", a message and a hand-drawn signature (pressure- and speed-sensitive fountain-pen ink). It is rendered as a high-resolution page at the front of the book.
- **Keepsake bundles:** **Share keepsake bundle** packs a book into one `.zip` file containing `manifest.json`, `pages/page-001.jpg…`, `audio/voice-001.m4a|webm`, the bookplate signature and a README. It opens the phone's share sheet (AirDrop, Messages, Mail) where supported, and otherwise downloads the file. **Import** on another device puts the book back on the shelf with every page and voice. Older `.zip` backups still import.
- **Bedtime sounds:** rain, crickets and breeze, music box, and hearth, all synthesized with Web Audio. Includes a master volume, mute, and a sleep timer with a 15 s fade.

## Project layout

```
src/
  db/          Dexie schema (books, pages, voiceovers), starter-book painters (db/starter), zip backup, storage quota
  import/      PDF importer (pdf.js legacy build + local worker)
  scanner/     camera capture, corner cropper, homography + warp worker, draft autosave
  webgl/       colour-grading shader + paper-colour estimator
  reader/      reader, spyglass, theater mode, presentation receiver
  audio/       procedural Web Audio engine + panel, voice recording/narration playback
  components/  bookshelf, settings, shared UI
  lib/         router, lifecycle persistence, image helpers
scripts/       pdf.js asset copier, icon generator
```

## Run it locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ (service worker active) at http://localhost:4173
```

The camera needs HTTPS or `localhost`. To test on a phone, deploy (see below) or use a tunnel.

## Deploy to Vercel (step by step)

You don't need any environment variables or keys. `vercel.json` in this repo already sets the build command, output folder and caching headers.

1. Push this repository to GitHub (already done if you're reading this there).
2. Go to <https://vercel.com/new> and sign in with GitHub.
3. Under **Import Git Repository**, choose `paper-lantern` and click **Import**.
4. On the configure screen, leave everything as detected:
   - Framework Preset: **Vite**
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Environment Variables: *(none)*
5. Click **Deploy**. After about a minute you get a URL like `https://paper-lantern-xxxx.vercel.app`.
6. Open that URL on your phone or tablet.
   - **iPhone/iPad (Safari):** Share → **Add to Home Screen**.
   - **Android (Chrome):** ⋮ menu → **Install app**.

   It now opens full-screen and works offline.

Each later push to the branch Vercel watches redeploys automatically. When a new version is ready, the app shows an **Update** button.

## Regenerating icons

The app icon artwork lives at `assets-src/icon-source.jpg`. To rebuild every icon size in `public/icons/`, run `npm run icons`. This needs Python 3 with Pillow (`pip install pillow`).
