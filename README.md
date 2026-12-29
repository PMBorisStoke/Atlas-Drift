# Atlas Drift

Walk around the real Gettysburg, Pennsylvania, at eye level, in a browser on a phone or a computer. The town and the battlefield are there to walk through, about 4.6 by 8.2 km, with 41 places in the menu from Lincoln Square to Devil's Den and an address search for anywhere in between. The same walking view also opens a few other baked towns from the ☰ menu: Rancho Cucamonga, Hyde Street in San Francisco, Santa Fe Plaza, and Cedar City. The browse map is a drawn street map; tap a baked town or any other spot in the United States to drop in. Live drop-ins are built in the browser from OpenStreetMap, FEMA or Microsoft building footprints, USGS 3DEP elevation (AWS Terrain Tiles if 3DEP is late), Overture building heights, materials, colours, classes, and 3D parts, Overture Maps Places for missing store names, and Meta/WRI canopy height, then cached on the device. An optional Mapillary client token from `VITE_MAPILLARY_TOKEN` samples street-level colour and missing street details; photos are never shown. Geyser eruptions follow the NPS prediction table when a window is still current, then GeyserTimes, and otherwise a documented typical interval.

The sun follows the real time in Gettysburg unless you set the clock yourself.

## Run it

```bash
npm install
npm run dev        # http://127.0.0.1:4173
npm run build      # static site in dist/. GitHub Pages uses base /Atlas-Drift/
```

Pushes to `main` publish `dist/` to the `gh-pages` branch for https://pmborisstoke.github.io/Atlas-Drift/.

## Controls

| | Walk | Look |
|---|---|---|
| Phone | Touch the left side and drag: the joystick appears under your thumb | Drag on the right side |
| Computer | `W` `A` `S` `D` or arrows, `Shift` to hurry | Click, then move the mouse; `Esc` lets go |

Everything else is behind the one ☰ button: address search, places, time of day, and credits. Your coordinates are in the corner.

## What is measured and what is not

- **Measured:** terrain, building footprints, heights and roof shapes, trees, boulders (Little Round Top and Devil's Den) and the main monuments' positions and overall sizes (USGS lidar); curbs at Lincoln Square and the grave rows (state aerial photo); streets, paths, fences and field walls (OpenStreetMap); addresses (Adams County parcels, site address only).
- **Drawn from photographs:** the fronts of about 25 buildings round Lincoln Square (`src/world/heroes.ts`) and the monuments' details (`src/world/monuments.ts`).
- **Regimental monuments** (`src/world/markers.ts`): about 320 with their real names and places. About 200 were matched to the survey, which gives their size; the others stand at listed coordinates at a typical size. Their shapes are simplified.
- **Landmark buildings** (`farms.ts`, `codori.ts`, `seminary.ts`, `gatehouse.ts`, `visitor.ts`, `town.ts`, `mcpherson.ts` in `src/world`): size measured, drawn from photographs or measured drawings named in each file, with the parts no photograph shows marked there as assumed.
- **Statues and state memorials** (`src/world/markers.ts`): 39 redrawn from photographs and published sizes; the roughly 320 regimental stones keep simplified shapes.
- **A landmark is not done until it has been compared side by side with a real photograph or measured drawing.** List what has no reference. Still without one: Reynolds in the National Cemetery, Stannard's pose, the Regulars monument, the observation tower's details.
- **Assumed:** windows, doors and colours of every other building, and the height and make of each fence.

Nothing is traced or derived from Google Maps, Street View or 3D Tiles; their terms do not allow it.

## How it is built

There are no image textures. A small shader draws brick, stone, bark and grass, and the world streams in 512 m tiles, so the first view is about 1.4 MB.

- `tools/bake.sh <survey data> <work folder>` turns the Gettysburg source files into `public/data`. A new Gettysburg rebuild needs its own source data and an origin in `tools/frame.py`; the terrain extent is in `tools/terrain_grid.py`, and the hand-made parts are `heroes.ts`, `landmarks.ts`, `markers.ts`, `monuments.ts`, `src/places.ts` and `tools/square.py`.
- `python3 tools/baker/bake.py --catalog tools/baker/catalog.json --work /tmp/atlas-bake` bakes any U.S. bounding box from USGS 3DEP elevation and lidar, OpenStreetMap, FEMA or Microsoft footprints, USDA/USGS NAIP colour samples, Overture facade attributes, Overture Maps Places, and Panoramax, KartaView, Wikimedia Commons, or OpenTrailView facade cues when those open sources cover the town. Set `MAPILLARY_TOKEN` to also sample Mapillary street imagery and map features. Each town lands in `public/data/towns/<id>/`. `python3 tools/baker/validate.py` checks the baked walls.
- The drop-in map is a drawn OpenStreetMap street map, not satellite imagery. Tap anywhere in the United States; baked towns stay marked, and other spots build live from OpenStreetMap, FEMA heights, USGS 3DEP elevation, Overture building heights, Overture Maps Places, NLCD land cover, Meta/WRI canopy height, USDA/USGS NAIP colour samples, Overture facade attributes, and Panoramax, KartaView, Wikimedia Commons, or OpenTrailView facade cues when those sources answer. An optional Mapillary token from `VITE_MAPILLARY_TOKEN` adds street-level colour samples and missing signs, lamps, hydrants, and benches. FEMA, OSM, Terrarium tiles and NLCD stay as fallbacks. Imagery is sampled for colour only and is never displayed. Mapilio is not used: it has no public keyless browser search API for street imagery.
- `node tools/live-test.mjs` checks the live builder's geometry helpers.
- `src/world` builds the scene, `src/player` handles walking and input, `src/ui` is the menu, `src/render` holds the renderer and materials.
- `node tools/check.mjs <folder for screenshots>` plays the built site as a phone (both ways up) and a computer. It needs Playwright.

The list in `tools/lists/regiments.txt` comes from Wikipedia's [list of monuments of the Gettysburg Battlefield](https://en.wikipedia.org/wiki/List_of_monuments_of_the_Gettysburg_Battlefield) (CC BY-SA 4.0). The parcel file names owners; only the address and outline are read, and nothing else is stored.
