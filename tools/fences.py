"""Fences and field walls of the battlefield, by kind, from OpenStreetMap.
usage: fences.py <data dir> <work dir>"""
import sys, json, numpy as np, shapely
from shapely.geometry import shape, box, Point
from shapely.ops import unary_union
import terrain_grid as T, square as S
from frame import ll_to_local
DATA, W = sys.argv[1], sys.argv[2]
local = lambda g: shapely.transform(g, lambda a: np.column_stack(ll_to_local(a[:, 0], a[:, 1])))
feats = lambda n: ((f["properties"], local(shape(f["geometry"]))) for f in json.load(open(f"{DATA}/vectors/{n}.geojson"))["features"])
WORLD = box(T.X0 + 20, T.Z0 + 20, T.X1 - 20, T.Z1 - 20)
KIND = {"split_rail": "rail", "dry_stone": "stone", "drystone_wall": "stone", "stone": "stone", "wood": "rail", "metal": "iron", "bars": "iron"}
# Openings where a road or path crosses.
gaps = unary_union([g.buffer(1.4 if p.get("class") in ("footway", "path", "steps") else 3.4, cap_style=2) for p, g in feats("segment") if g.intersects(WORLD) and p.get("subtype") == "road"])
lidar = box(-640, 4190, -400, 4440)                    # tools/rocks.py already has the walls here
out = {}
for p, g in feats("infrastructure"):
    if p.get("subtype") != "barrier" or g.geom_type != "LineString": continue
    t = dict(p.get("source_tags") or []); kind = next((KIND[t[k]] for k in ("fence_type", "wall", "material") if t.get(k) in KIND), None)
    if not kind: continue
    g = g.intersection(WORLD).difference(gaps)
    if kind == "stone": g = g.difference(lidar)
    for q in getattr(g, "geoms", [g]):
        if q.geom_type == "LineString" and q.length > 2: out.setdefault(kind, []).append(np.round(np.array(q.simplify(.15).coords), 2).tolist())
json.dump(out, open(f"{W}/fences.json", "w")); print({k: (len(v), round(sum(shapely.LineString(q).length for q in v)), "m") for k, v in out.items()})
