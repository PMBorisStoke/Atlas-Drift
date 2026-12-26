# Atlas Drift

Walk around real places at eye level, in a browser on a phone or a computer. Gettysburg, Pennsylvania, is built from survey data: the town and the battlefield, about 4.6 by 8.2 km, with 41 places in the menu and an address search for anywhere in between. From the same menu you can jump to any address, town, landmark or coordinates in the United States and walk the streets that load around you.

The sun follows the real time at the place you are standing unless you set the clock yourself.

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

Everything else is behind the one ☰ button: search, places, time of day, and credits. Your coordinates are in the corner.

## What is measured and what is not

**Gettysburg**

- **Measured:** terrain, building footprints, heights and roof shapes, trees, boulders (Little Round Top and Devil's Den) and the main monuments' positions and overall sizes (USGS lidar); curbs at Lincoln Square and the grave rows (state aerial photo); streets, paths, fences and field walls (OpenStreetMap); addresses (Adams County parcels, site address only).
- **Drawn from photographs:** the fronts of about 25 buildings round Lincoln Square (`src/world/heroes.ts`) and the monuments' details (`src/world/monuments.ts`).
- **Regimental monuments** (`src/world/markers.ts`): about 320 with their real names and places. About 200 were matched to the survey, which gives their size; the others stand at listed coordinates at a typical size. Their shapes are simplified.
- **Landmark buildings** (`src/world/landmarks.ts`): outline, floor and roof measured; materials and window layout typical.
- **Assumed:** windows, doors and colours of every other building, and the height and make of each fence.

**Elsewhere in the United States**

- **Ground:** USGS 3D Elevation Program bare-earth heights from The National Map, sampled at about 1 m where that survey exists, graded to sit under every street.
- **Buildings and trees:** where USGS 3DEP lidar covers the tile, heights, roof pitch and ridge direction, and tree positions, heights and crowns are measured from the public Entwine point clouds on AWS Open Data. Only a 1 m surface grid is kept; the raw cloud is discarded.
- **Streets, footprints, water, parks, woods, fences, lamps, signs and crossings:** OpenStreetMap. Where a building outline is missing, footprints come from FEMA / Oak Ridge National Laboratory USA Structures (CC BY 4.0), with Microsoft US Building Footprints (ODbL) as the fallback. Where lidar is missing, building heights and roof shapes use map tags or typical values.
- **Search:** U.S. Census Bureau geocoder for street addresses, and OpenStreetMap Nominatim for towns and landmarks.

Nothing is traced or derived from Google Maps, Street View or 3D Tiles, Apple Look Around, Bing Streetside or Yelp; their terms do not allow it.

## How it is built

There are no image textures. A small shader draws brick, stone, bark and grass, and the world streams in 512 m tiles, so the first view stays small.

- Gettysburg is baked ahead of time. `tools/bake.sh <survey data> <work folder>` turns the source files into `public/data`.
- Other US places are built in the browser as you walk: `src/live` fetches elevation and map data, grades the ground, and raises streets with curbs and sidewalks.
- `src/world` builds the Gettysburg scene, `src/player` handles walking and input, `src/ui` is the menu, `src/render` holds the renderer and materials.
- `node tools/check.mjs <folder for screenshots>` plays the built site as a phone (both ways up) and a computer, including a jump outside Gettysburg. It needs Playwright.
- `node tools/shot.mjs` takes still pictures. Pass `lat,lon` with `--jump` for a US place.

The list in `tools/lists/regiments.txt` comes from Wikipedia's [list of monuments of the Gettysburg Battlefield](https://en.wikipedia.org/wiki/List_of_monuments_of_the_Gettysburg_Battlefield) (CC BY-SA 4.0). The parcel file names owners; only the address and outline are read, and nothing else is stored.

Licences: USGS 3DEP is a U.S. public domain work. OpenStreetMap data is ODbL. FEMA / ORNL USA Structures is CC BY 4.0. Microsoft US Building Footprints are ODbL. Census geocoder results are U.S. government work. Nominatim is OpenStreetMap data under ODbL.
