# Atlas Drift

Walk or drive almost anywhere in the world, at eye level, in a browser on a phone or a computer. A globe in the menu turns and zooms; pick any town or point and fly down to its street. Sights near you are listed in the menu, and each can guide you there along the road or jump you there.

Gettysburg, Pennsylvania is made ahead of time from survey data: about 4.6 by 8.2 km, with 41 places from Lincoln Square to Devil's Den. Everywhere else is built in the browser as you go, from open map data, elevation and aerial photographs, and has no edge. Drive out of Gettysburg and the rest of the country takes over at the town line.

The sun follows the real time where you are unless you set the clock yourself.

## Run it

```bash
npm install
npm run dev        # http://127.0.0.1:4173
npm run build      # static site in dist/. GitHub Pages uses base /Atlas-Drift/
```

Pushes to `main` publish `dist/` to the `gh-pages` branch for https://pmborisstoke.github.io/Atlas-Drift/.

## Controls

| | Move | Look | Car | Map |
|---|---|---|---|---|
| Phone | Touch the left side and drag: the joystick appears under your thumb | Drag on the right side | Round button | ☰, World map |
| Computer | `W` `A` `S` `D` or arrows, `Shift` to hurry | Click, then move the mouse; `Esc` lets go | `F` | `M` |

In the car, leave the wheel alone and it keeps its lane at the street's usual speed; with a waypoint set it also takes the turns. Everything else is behind the one ☰ button: world map, search, sights, time of day, and credits. The street, town and coordinates are in the corner.

## What is measured and what is not

### Outside Gettysburg

- **Mapped:** streets, lanes, speed limits, bridges, buildings, landmarks' parts, shops and street names (Overture Maps, mostly OpenStreetMap); hills (AWS Terrain Tiles).
- **Read from aerial photographs** (USDA NAIP, sampled, never shown): trees, lawns, paving, driveways, sidewalks, road width, roof colours.
- **Measured, where surveys exist:** roof shapes and heights of the buildings around the visitor, read live from national laser surveys (`src/us/survey.ts`): the United States, France, the Netherlands, Switzerland, Flanders and parts of Canada. In twelve places tried abroad the drawn roofs lay typically 0.2 to 0.5 m from the survey, against 1.7 to 6.3 m before. England's service refused the test machine as too busy, Norway's did not answer, and New Zealand's files use a packing the reader lacks. In eight American cities the drawn roofs lay typically 0.15 to 0.55 m from the survey, against 0.9 to 1.9 m before. Surveys are from 2007 or later, so newer buildings may differ; some towns, such as Boise and Miami, have none.
- **Assumed:** most wall colours, windows and doors, and heights where nobody mapped or surveyed one. Mapped heights are often too low.

### Gettysburg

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
- `src/us` builds the rest of the world in web workers: `place.ts` reads the map and the aerial for a square, `piece.ts` makes ground, streets and markings, `homes.ts` the buildings, `sculpt.ts` landmarks mapped piece by piece, `bridges.ts` decks, towers and cables, `far.ts` the horizon. `country.ts` streams them around you and moves the origin along. `sights.ts` asks Wikipedia for sights and Photon for addresses; `src/ui/nav.ts` asks OSRM for directions. None needs a key. `tour.ts` picks a walk past the best sights close together; `manners.ts` holds how about 25 American and three Canadian cities were built, and `lands.ts` the same for countries and about 85 cities abroad (shares and colours are estimates, not counts); `ages.ts` reads how old the houses of a census tract are.
- Abroad, `lands.ts` holds what differs by country: walls, roofs, side of the road, markings, speed signs and aerial photos. `made.ts` holds well known landmarks put together from published measurements (Eiffel Tower, Stonehenge, the Las Vegas Strip and others), hotel colours, and cities that lie in ruins. `petra.ts` holds the two great fronts of Petra and raises the gorge along the cliffs on the map; the height of the cliffs, and of the Tower of David, the Dormition Abbey and Saint Catherine's Monastery, is set by eye. Graves in mapped cemeteries are laid out by rule, not one by one.
- `fronts.ts` holds carved fronts laid before mapped walls, `rome.ts` the Forum and the triumphal arches, `trips.ts` the themed trips and the list behind "Take me somewhere". Stone arch bridges are recognised from the map (`bridge:structure=arch`) in `place.ts` and built in `piece.ts`.
- `src/inside` holds buildings that can be entered. `doors.ts` lists them, `hall.ts` lights them by the real sun and keeps a visitor within the walls. The Pantheon and St. Peter's follow published measurements; the Church of the Holy Sepulchre follows the plan in George Jeffery's *A Brief Description of the Holy Sepulchre* (1919, public domain), set on the two domes in OpenStreetMap. Ornament, pictures and most heights of arches are by eye.
- The painted look is made of a few lines in `src/render/materials.ts`, with no pass after the picture is drawn: `brush` lays washes and strokes over every surface, `leafy` turns crowns and bushes into dabs with ragged edges, and `nook` darkens walls at the ground and under the eaves. `closeness` in `piece.ts` does the same for the ground beside walls and trees. Contrast and the warm and cool ends of the light sit in the tone curve in `view.ts`.
- `src/us/gear.ts` puts up the benches, bins, hydrants, post boxes, bollards, bicycle stands, boards and bus shelters that the map knows, each at its mapped place; the models are plain stand-ins, and all of them stop a walker and the car. `flags.ts` is the ring of flags at the Washington Monument, `src/world/pigeons.ts` a flock on open paving in towns. `shared.uWind` carries the real wind to trees, flags and water.
- `src/player/car.ts`: the body rides on springs. It leaves the ground when the road falls away faster than gravity would pull it down, so only a real crest at speed does it.
- `src/render/weather.ts` asks Open-Meteo for the weather at the visitor's place, `src/render/sound.ts` makes every sound in the browser.
- `python3 -I tools/ages/ages.py` makes `public/data/age` from two Census Bureau files named in it.
- `python3 tools/roofs/index.py` lists the laser surveys by area in `public/data/survey.json`. Run it again to pick up new surveys. It needs Shapely.
- `src/ui/globe.ts` is the globe. Its base pictures and town lists are made by `tools/globe`; closer views are drawn live.
- `src/world` builds Gettysburg and the buildings both share, `src/player` handles walking, driving and input, `src/ui` is the menu, `src/render` holds the renderer and materials.
- `node tools/check.mjs <folder for screenshots>` plays the built site as a phone (both ways up) and a computer. It needs Playwright.

The list in `tools/lists/regiments.txt` comes from Wikipedia's [list of monuments of the Gettysburg Battlefield](https://en.wikipedia.org/wiki/List_of_monuments_of_the_Gettysburg_Battlefield) (CC BY-SA 4.0). The parcel file names owners; only the address and outline are read, and nothing else is stored.
