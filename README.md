# Paper Lantern

A cozy, offline-first PWA for reading, scanning and casting illustrated children's books.
It runs entirely in the browser: no backend, no accounts, no API keys. Books live in the device's IndexedDB.

## Features

- **Bookshelf:** walnut shelves with reading progress, two procedurally painted starter stories, and per-book `.zip` export/import.
- **PDF import:** pdf.js (bundled locally, worker included) renders pages up to a 3072px long edge. Wide spreads (aspect > 1.35) are auto-detected and can be split down the spine.
- **Book scanner:** rear camera with a framing guide (single page or two-page spread). You can also import photos. A 4-corner perspective cropper flattens the page with a homography warp that runs in a Web Worker.
- **Illustration-safe colour grading (WebGL2):** removes paper/lamp casts while keeping the paper cream, lifts shadows and gutters, compresses glare, and adds vibrance and gentle contrast. Includes hold-to-compare and batch apply.
- **Reader:** swipe or tap-edge page turns, pinch and double-tap zoom, single/spread modes (auto spread on landscape tablets and TVs), and a HUD that hides after 3 s.
- **Spyglass loupe:** draggable 2×/3×/4× lens that samples full-resolution source canvases, with optional "Lantern Spotlight".
- **Theater / TV mode:** 16:9 letterboxed, chrome-free, optional Ken Burns drift, Fullscreen API, and Presentation API casting. AirPlay and tab-cast mirroring also work.
- **Bedtime sounds:** rain, crickets and breeze, music box, and hearth, all synthesized with Web Audio. Includes a master volume, mute, and a sleep timer with a 15 s fade.

## Project layout

```
src/
  db/          Dexie schema, starter-book painter, zip backup, storage quota
  import/      PDF importer (pdf.js legacy build + local worker)
  scanner/     camera capture, corner cropper, homography + warp worker, draft autosave
  webgl/       colour-grading shader + paper-colour estimator
  reader/      reader, spyglass, theater mode, presentation receiver
  audio/       procedural Web Audio engine + panel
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
