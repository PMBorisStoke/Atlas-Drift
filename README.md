# Atlas Drift

Walk around the real Gettysburg, Pennsylvania, at eye level, in a browser on a phone or a computer. Lincoln Square, the National Cemetery, the Pennsylvania State Memorial and Little Round Top are one tap apart, and everything between them is there to walk through.

The sun follows the real time in Gettysburg unless you set the clock yourself.

## Run it

```bash
npm install
npm run dev        # http://127.0.0.1:4173
npm run build      # static site in dist/, works from any folder
```

## Controls

| | Walk | Look |
|---|---|---|
| Phone | Touch the left side and drag: the joystick appears under your thumb | Drag on the right side |
| Computer | `W` `A` `S` `D` or arrows, `Shift` to hurry | Click, then move the mouse; `Esc` lets go |

Everything else is behind the one ☰ button: places, time of day, and credits.

## What is measured and what is not

- **Measured:** terrain, building footprints, heights and roof shapes, trees, boulders and the monuments' positions and overall sizes (USGS lidar); curbs at Lincoln Square and the grave rows (state aerial photo); streets, paths, fences and field walls (OpenStreetMap).
- **Drawn from photographs:** the fronts of about 25 buildings round Lincoln Square (`src/world/heroes.ts`) and the monuments' details (`src/world/monuments.ts`).
- **Assumed:** windows, doors and colours of every other building, and the height and make of each fence.

Nothing is traced or derived from Google Maps, Street View or 3D Tiles; their terms do not allow it.

## How it is built

There are no image textures. A small shader draws brick, stone, bark and grass, and the world streams in 512 m tiles, so the first view is about 1.4 MB.

- `tools/bake.sh <survey data> <work folder>` turns the source files into `public/data`. A new place needs its own source data and an origin in `tools/frame.py`; the terrain extent is in `tools/terrain_grid.py`, and the hand-made parts are `heroes.ts`, `monuments.ts` and `tools/square.py`.
- `src/world` builds the scene, `src/player` handles walking and input, `src/ui` is the menu, `src/render` holds the renderer and materials.
- `node tools/check.mjs <folder for screenshots>` plays the built site as a phone (both ways up) and a computer. It needs Playwright.
