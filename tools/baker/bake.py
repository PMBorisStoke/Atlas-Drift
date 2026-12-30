#!/usr/bin/env python3
"""Bake one U.S. bounding box into Atlas Drift tiles.

  python3 tools/baker/bake.py --id santafe --name "Santa Fe Plaza" --region "Santa Fe, New Mexico" \\
      --bbox -105.942,35.684,-105.934,35.690 --tz America/Denver --out public/data/towns/santafe

  python3 tools/baker/bake.py --catalog tools/baker/catalog.json --work /tmp/atlas-bake
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")   # the roof fits are small and already run on every core
os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np  # noqa: E402
import shapely
from shapely.geometry import box

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, os.path.join(ROOT, "tools/baker"))

import buildings, fetch, frame, furniture, grid, horizon, land, lidar, look, osm, roads, terrain, tiles, trees  # noqa: E402


def snap(v, step=512):
    return math.floor(v / step) * step


def bake_one(spec: dict, work_root: str, skip_lidar=False):
    west, south, east, north = spec["bbox"]
    ident = spec["id"]
    cache = os.path.join(work_root, ident, "cache")
    work = os.path.join(work_root, ident, "work")
    out = spec.get("out") or os.path.join(ROOT, "public/data/towns", ident)
    os.makedirs(cache, exist_ok=True)
    os.makedirs(work, exist_ok=True)
    os.makedirs(out, exist_ok=True)

    lat0 = spec.get("lat") or (south + north) / 2
    lon0 = spec.get("lon") or (west + east) / 2
    frame.configure(lat0, lon0, 0.0)
    x0, z0 = frame.ll_to_local(west, north)  # north is negative z? lat north -> y positive -> z negative
    x1, z1 = frame.ll_to_local(east, south)
    # ll_to_local returns x east, z south. NW corner is min x, min z; SE is max x, max z.
    xa, za = float(np.min(x0)), float(np.min(z0))
    xb, zb = float(np.max(x1)), float(np.max(z1))
    # Recompute corners properly.
    corners = [frame.ll_to_local(lon, lat) for lon, lat in ((west, south), (west, north), (east, south), (east, north))]
    xs = [float(c[0]) for c in corners]
    zs = [float(c[1]) for c in corners]
    X0, Z0 = snap(min(xs) - 16), snap(min(zs) - 16)
    X1 = snap(max(xs) + 16 + 511)
    Z1 = snap(max(zs) + 16 + 511)
    # Keep at least one tile and pad to whole 2 m samples.
    if X1 <= X0:
        X1 = X0 + 512
    if Z1 <= Z0:
        Z1 = Z0 + 512
    grid.configure(X0, Z0, X1, Z1, 2)
    print(f"== {ident} origin {lat0:.5f},{lon0:.5f} grid {X0:.0f},{Z0:.0f} .. {X1:.0f},{Z1:.0f}")

    # Everything is fetched for the whole grid, not just the box asked for: the rim used to be left without survey or aerial.
    lon, lat = frame.local_to_ll(np.array([grid.X0, grid.X0, grid.X1, grid.X1]), np.array([grid.Z0, grid.Z1, grid.Z0, grid.Z1]))
    west, east, south, north = float(lon.min()), float(lon.max()), float(lat.min()), float(lat.max())
    osm_raw = fetch.overpass(south - 0.001, west - 0.001, north + 0.001, east + 0.001, cache)
    WORLD = box(grid.X0 + 2, grid.Z0 + 2, grid.X1 - 2, grid.Z1 - 2)
    parsed = osm.parse(osm_raw, WORLD)
    fps = fetch.fetch_footprints(west, south, east, north, cache)
    osm.merge_footprints(parsed, fps, WORLD)
    print("osm buildings", len(parsed["buildings"]), "roads", len(parsed["roads"]))
    look.enrich(parsed, cache, west, south, east, north, spec.get("look") or "mixed")

    H, dem_src = terrain.load(cache, west - 0.001, south - 0.001, east + 0.001, north + 0.001)
    # Choose BASE so stored heights stay small, then rebuild the frame.
    base = float(np.median(H))  # H currently relative to BASE 0, so this is median elevation
    frame.configure(lat0, lon0, base)
    H = H - base
    print("elevation", dem_src, "median", round(base, 1), "relief", round(float(H.max() - H.min()), 1))

    P = np.zeros((0, 4)) if skip_lidar else lidar.load_points(cache, west, south, east, north)
    if len(P):
        P = P.copy()

    aerial = look.load_naip(cache, west, south, east, north)[0]
    parsed["aerial"] = (aerial, west, south, east, north) if aerial is not None else None
    land.apply(parsed, cache, (west, south, east, north), aerial, P, H)
    blds_u = shapely.unary_union([b["g"].buffer(0) for b in parsed["buildings"]]) if parsed["buildings"] else shapely.Polygon()
    H2, town, walk, named = roads.bake(H, parsed, blds_u, work)  # graded
    bld = buildings.fit_all(parsed, H2, P, work)
    trees.bake(H2, P, bld, parsed, town, work, cache=cache, bbox=(west, south, east, north), lat=lat0, lon=lon0)

    fences = {}
    gaps = shapely.unary_union([r["geom"].buffer(1.4 if r["kind"] in ("footway", "path", "steps") else 3.4, cap_style=2) for r in parsed["roads"]]) if parsed["roads"] else shapely.Polygon()
    walls = blds_u.buffer(0.5) if blds_u is not None and not blds_u.is_empty else shapely.Polygon()
    for kind, g in parsed["fences"]:
        g = g.intersection(WORLD).difference(gaps).difference(walls)
        for q in getattr(g, "geoms", [g]):
            if q.geom_type == "LineString" and q.length > 2:
                fences.setdefault(kind, []).append(np.round(np.array(q.simplify(0.15).coords), 2).tolist())
    json.dump(fences, open(f"{work}/fences.json", "w"))

    try:
        horizon.bake(cache, out)
    except Exception as e:
        print("no skyline:", e)

    furn = furniture.bake(parsed, named, work, town, walk, bld)
    furniture.addresses(parsed, bld, os.path.join(out, "addresses.json"))

    start = pick_start(parsed, spec)
    places = spec.get("places") or default_places(parsed, start, spec)
    extra = {
        "id": ident, "name": spec["name"], "region": spec.get("region") or spec["name"],
        "lat": lat0, "lon": lon0, "tz": spec.get("tz") or "America/Denver", "base": base,
        "kind": "town", "look": spec.get("look") or "mixed", "bbox": list(spec["bbox"]),
        "survey": ("lidar" if len(P) else "elevation") + "+" + dem_src,
        "start": start,
    }
    tiles.pack_town(work, out, furn, places, extra)
    json.dump({"id": ident, "name": spec["name"], "region": extra["region"], "lat": lat0, "lon": lon0,
               "tz": extra["tz"], "path": f"data/towns/{ident}/", "start": start, "places": places,
               "look": extra.get("look"), "bbox": extra.get("bbox"), "survey": extra["survey"]}, open(os.path.join(out, "manifest.json"), "w"))
    print("wrote", out)


def pick_start(parsed, spec):
    if spec.get("start"):
        return spec["start"]
    # Stand on the longest named street near the origin, looking along it.
    roads = [r for r in parsed["roads"] if r["name"] and r["kind"] in osm.DRIVE]
    if not roads:
        return {"x": 0, "z": 0, "heading": 0, "pitch": 3}
    r = min(roads, key=lambda q: q["geom"].distance(shapely.Point(0, 0)) - 0.002 * q["geom"].length)
    s = r["geom"].interpolate(0.5, normalized=True)
    a = r["geom"].interpolate(0.45, normalized=True)
    b = r["geom"].interpolate(0.55, normalized=True)
    heading = (np.degrees(np.arctan2(b.x - a.x, -(b.y - a.y))) + 360) % 360
    return {"x": round(s.x, 1), "z": round(s.y, 1), "heading": round(heading), "pitch": 3}


def default_places(parsed, start, spec):
    places = [{"id": "start", "name": spec["name"], "note": spec.get("region") or "Walk here", **start}]
    seen = {spec["name"]}
    for r in parsed["roads"]:
        if not r["name"] or r["name"] in seen or r["kind"] not in osm.DRIVE:
            continue
        seen.add(r["name"])
        s = r["geom"].interpolate(0.5, normalized=True)
        a = r["geom"].interpolate(max(0, r["geom"].length / 2 - 4))
        b = r["geom"].interpolate(min(r["geom"].length, r["geom"].length / 2 + 4))
        heading = (np.degrees(np.arctan2(b.x - a.x, -(b.y - a.y))) + 360) % 360
        places.append({"id": f"st{len(places)}", "name": r["name"], "note": "Street", "x": round(s.x, 1), "z": round(s.y, 1), "heading": round(heading), "pitch": 3})
        if len(places) >= 12:
            break
    return places


def write_catalog():
    root = os.path.join(ROOT, "public/data/towns")
    towns = []
    if os.path.isdir(root):
        for name in sorted(os.listdir(root)):
            man = os.path.join(root, name, "manifest.json")
            if os.path.exists(man):
                towns.append(json.load(open(man)))
    json.dump(towns, open(os.path.join(ROOT, "public/data/towns.json"), "w"), indent=2)


def main():
    ap = argparse.ArgumentParser(description="Bake a U.S. town into Atlas Drift tiles")
    ap.add_argument("--id")
    ap.add_argument("--name")
    ap.add_argument("--region", default="")
    ap.add_argument("--bbox", help="west,south,east,north")
    ap.add_argument("--tz", default="America/Denver")
    ap.add_argument("--look", default="mixed")
    ap.add_argument("--out")
    ap.add_argument("--work", default="/tmp/atlas-bake")
    ap.add_argument("--catalog")
    ap.add_argument("--skip-lidar", action="store_true")
    args = ap.parse_args()
    if args.catalog:
        cat = json.load(open(args.catalog))
        for spec in cat:
            bake_one(spec, args.work, args.skip_lidar)
        return
    if not (args.id and args.name and args.bbox):
        ap.error("need --id --name --bbox, or --catalog")
    west, south, east, north = [float(x) for x in args.bbox.split(",")]
    bake_one({"id": args.id, "name": args.name, "region": args.region, "bbox": [west, south, east, north], "tz": args.tz, "out": args.out, "look": args.look}, args.work, args.skip_lidar)


if __name__ == "__main__":
    main()
