How the world map's ready-made files in `public/data/map`, `cities.json` and `towns.json` were made. Run only when they need to change.

- `relief.py`: `world.webp`, `usa.webp` and `lines.json` from Natural Earth (public domain): NE1_HR_LC_SR_W_DR, 50m admin 0 and 1 lines, 10m North America roads.
- `squares.mjs` with `squares.html`: the depth 7 squares, drawn by the game's own `src/ui/globe.worker.ts` through a running dev server, with highways from Natural Earth on top.
- `towns.mjs` with `pmlib.mjs`: names, places and populations of towns from Overture Maps divisions.
- `world.py` with `views.txt`: `world.json`, towns abroad from Natural Earth (public domain) and famous sights placed by OpenStreetMap's search, each with a spot to see it from. A few positions were then set by hand.

Paths in the scripts are those of the machine they last ran on.
