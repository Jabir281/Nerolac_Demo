# Colour Visualiser

React + strict TypeScript + Vite implementation of the supplied immersive Stitch
design. Open the homepage at `/`, the gallery at `/explore-color`, or the Living
Room at `/visualiser`.

## Run locally

```powershell
cd D:\Nerolac_Nero_vision
npm ci
npm run dev
```

Open the printed local URL. `npm run build` generates `dist/`; `npm run preview`
serves that build. `npm test` runs the acceptance suite against a running dev
server at `http://127.0.0.1:5173`; set `CHROME_PATH` to reuse an existing
Chromium executable, otherwise Playwright uses its default browser.

Project commands place caches, browser temporary profiles and temporary files
inside this D: project. A local `.npmrc` (excluded from version control) also
directs npm downloads to D:. Vercel uses its normal npm cache instead.

## Features

- Three locally served rooms; two independently paintable PNG alpha masks per room.
- Image-coordinate mask hit testing with the same transform used for rendering. Narrow screens follow the selected wall.
- Luminance-preserving recolouring, quick swatches, search and family filtering of 30 officially verified shades, deliberate apply-to-all.
- Four approximate lighting modes, aligned mouse/touch/keyboard before-and-after comparison.
- Named localStorage looks with reopen/delete and validation of stored data.
- Real one-page PDF containing the full-resolution painted room, per-wall shade names/codes, lighting, references and disclaimer.
- Responsive photographic gallery, modal focus management, visible focus states and reduced-motion support.

On the local development server, use `/visualiser?debug=1` to show coloured mask
overlays or a hard-edge alpha view of the selected wall. The debug palette adds
illustrative saturated red and blue colours.

## Assets and licences

See [ATTRIBUTION.md](ATTRIBUTION.md) for photography credits, font licences,
icon licensing, branding status and the colour-catalogue provenance.

Room photography is stored under `public/rooms/`. Masks are manually authored
for those exact photographs and are not transferable to personal uploads. The
app is static and uses local images, locally bundled Inter fonts and a
self-hosted Instrument Serif. No runtime request is made to a third-party font,
script or model provider.

## Project structure

`src/components` holds reusable canvas, palette and dialog components. `src/data`
contains typed room and shade records, and `src/lib` holds image transforms,
compositing, persistence and PDF generation. `src/App.tsx` owns visualiser UI
state. Public assets are served from `public/`, including the favicon and the
self-hosted Instrument Serif files.

## Deployment

The app is configured for static deployment on Vercel with `npm ci` and
`npm run build`, output in `dist`. Deployment documentation is maintained
locally and excluded from the public repository.
