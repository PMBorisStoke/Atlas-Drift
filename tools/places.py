"""Addresses a visitor can jump to: each one is a spot on the street outside, facing the building.
usage: places.py <data dir> <work dir> <public/data dir>"""
import sys, json, re, shapefile, shapely, numpy as np
from collections import defaultdict
from shapely.geometry import shape, Polygon, Point, box
from shapely.strtree import STRtree
from pyproj import Transformer
import terrain_grid as T
from frame import ll_to_local
DATA, W, OUT = sys.argv[1:4]
r = shapefile.Reader(f"{DATA}/parcels/AdamsCounty_Parcels202610.shp"); ll = Transformer.from_crs(2272, 4326, always_xy=True)
WORLD = box(T.X0 + 40, T.Z0 + 40, T.X1 - 60, T.Z1 - 80)
builds = [Polygon(np.array(b["p"]).reshape(-1, 2) / 100).buffer(0) for b in json.load(open(f"{W}/buildings.json"))]; tree = STRtree(builds)
roads = defaultdict(list); every = []
SUFFIX = dict(STREET="ST", AVENUE="AVE", ROAD="RD", DRIVE="DR", LANE="LN", COURT="CT", PLACE="PL", SQUARE="SQ", HIGHWAY="HWY", ALLEY="ALY", CIRCLE="CIR", TERRACE="TER", BOULEVARD="BLVD", PIKE="PIKE", EXTENSION="EXT", NORTH="N", SOUTH="S", EAST="E", WEST="W",
    FIRST="1ST", SECOND="2ND", THIRD="3RD", FOURTH="4TH", FIFTH="5TH", SIXTH="6TH", SEVENTH="7TH", EIGHTH="8TH")
def key(s): return " ".join(SUFFIX.get(w, w) for w in re.sub(r"[^A-Z0-9 ]", "", s.upper()).split())
for f in json.load(open(f"{DATA}/vectors/segment.geojson"))["features"]:
    p = f["properties"]
    if p.get("subtype") != "road" or p.get("class") in ("footway", "path", "steps", "cycleway", "track", "bridleway"): continue
    g = shapely.transform(shape(f["geometry"]), lambda a: np.column_stack(ll_to_local(a[:, 0], a[:, 1])))
    if not g.intersects(WORLD): continue
    n = (p.get("names") or {}).get("primary"); every.append(g)
    if n: roads[key(n)].append((g, n))
rt = STRtree(every); names = {}; rows = {}
def title(s): return " ".join(w if re.fullmatch(r"\d+\w*|[NSEW]", w) else w.capitalize() for w in s.split())
for i in range(len(r)):
    a = " ".join(str(r.record(i, fields=["COMBINED_S"])[0]).split()); m = re.match(r"(\d+)[-\d/ ]*?(?:[A-Z] )?\s*([A-Z0-9 .']+)$", a)
    if not m or int(m[1]) == 0: continue
    try: s = r.shape(i)
    except shapefile.ShapefileException: continue                # a record without an outline
    q = np.array(s.points[: s.parts[1] if len(s.parts) > 1 else None]); lo, la = ll.transform(q[:, 0], q[:, 1]); x, z = ll_to_local(np.array(lo), np.array(la))
    lot = Polygon(np.column_stack([x, z])).buffer(0) if len(q) > 3 else None
    if lot is None or lot.is_empty or not WORLD.contains(lot.centroid): continue
    # the biggest building on the lot, or the lot itself
    inside = [builds[i] for i in tree.query(lot) if builds[i].intersection(lot).area > .5 * builds[i].area or builds[i].intersection(lot).area > 40]
    own = key(re.sub(r"( (LOT|UNIT|APT|STE|SUITE|REAR|BLDG|LC|LB|TB|TRACT|EXTD)\b.*| \d+[A-Z]?)$", "", re.sub(r"^(REAR |\d*[A-Z]? (?=[NSEW] )|A (?=\w{4}))", "", m[2]))); own = own if own in roads or own[2:] not in roads or own[1:2] != " " else own[2:]; lines = roads.get(own); at = max(inside, key=lambda b: b.intersection(lot).area).intersection(lot).centroid if inside else lot.representative_point()
    if inside and lines: at = min((b.intersection(lot) for b in inside if b.intersection(lot).area > 35), key=lambda b: min(l.distance(b) for l, _ in lines), default=lot).centroid
    near = min((l for l, _ in lines), key=lambda l: l.distance(at)) if lines else every[rt.nearest(at)]
    if near.distance(at) > 260: near = every[rt.nearest(at)]
    s = near.interpolate(near.project(at)); d = np.hypot(at.x - s.x, at.y - s.y)
    if d < 1: continue
    if not WORLD.contains(s): continue
    # stand on the far edge of the road, looking across at the house
    k = min(4.5, 3.4); px, pz = s.x - (at.x - s.x) / d * k, s.y - (at.y - s.y) / d * k
    if any(builds[i].contains(Point(px, pz)) for i in tree.query(Point(px, pz))): px, pz = s.x, s.y
    street = lines[0][1] if lines else title(own); rows.setdefault((street, int(m[1])), (round(px), round(pz), round(np.degrees(np.arctan2(at.x - px, -(at.y - pz)))) % 360))
out = defaultdict(list)
for (st, n), v in sorted(rows.items()): out[st] += [n, *v]
json.dump(out, open(f"{OUT}/addresses.json", "w"), separators=(",", ":"))
print(len(rows), "addresses on", len(out), "streets"); print({k: out[k][:8] for k in list(out)[:400:25]})
