"""Finds each listed monument in the lidar: exact spot, height, footprint and direction.
A listed position can be some metres off; the monument is the solid, compact thing standing nearest to it.
usage: markers.py <data dir> <work dir>        (needs <data dir>/lidar/monuments_2017.npy: x, z, y, class, returns)"""
import sys, json, numpy as np, shapely, shapely.geometry
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
import terrain_grid as T
from frame import ll_to_local
DATA, W = sys.argv[1:3]; HERE = __file__.rsplit("/", 1)[0] + "/lists/"
H = np.load(f"{W}/terrain.npy") / 50; P = np.load(f"{DATA}/lidar/monuments_2017.npy").astype(float); tree = cKDTree(P[:, :2]); S = .4
sites, head = [], None
for l in open(HERE + "regiments.txt"):
    if l.startswith("["): head = l.strip()[1:-1]
    elif not l.startswith("#"):
        for e in l.strip().split(", "): *n, a, o = e.split(); n = " ".join(n); sites.append((head % ("" if n == "_" else n), "", 39 + int(a) / 1e5, -77 - int(o) / 1e5))
for l in open(HERE + "landmarks.txt"):
    if l[0] != "#": i, n, a, o = [q.strip() for q in l.split("|")]; sites.append((n, i, float(a), float(o)))
x, z = ll_to_local(np.array([s[3] for s in sites]), np.array([s[2] for s in sites]))
roofs = shapely.STRtree([shapely.Polygon(np.array(b["p"]).reshape(-1, 2) / 100).buffer(1) for b in json.load(open(f"{W}/buildings.json"))])
def blobs(cx, cz, R=18):
    p = P[tree.query_ball_point((cx, cz), R + 2)]; h = p[:, 2] - T.sample(H, p[:, 0], p[:, 1]); n = int(2 * R / S); i, j = ((p[:, 0] - cx + R) / S).astype(int), ((p[:, 1] - cz + R) / S).astype(int); k = (i >= 0) & (j >= 0) & (i < n) & (j < n)
    p, h, i, j = p[k], h[k], i[k], j[k]; g = np.zeros((n, n)); np.maximum.at(g, (j, i), h); lab, m = ndi.label(ndi.binary_closing(g > .55) | (g > .55), np.ones((3, 3)))
    for q in range(1, m + 1):
        k = (lab[j, i] == q) & (h > .3)
        if k.sum() < 3: continue
        v, hh = p[k], h[k]; solid = (v[:, 4] == 1).mean(); w = np.ptp(v[:, 0]), np.ptp(v[:, 1])
        if max(w) > 9 or solid < .6 or hh.max() > 26: continue
        c = v[hh > .5 * np.median(hh)][:, :2]; rect = shapely.minimum_rotated_rectangle(shapely.MultiPoint(c)); mid = np.array([np.median(v[:, 0]), np.median(v[:, 1])])
        if roofs.query(shapely.Point(mid), predicate="within").size: continue
        yield mid, float(np.percentile(hh, 97)), solid, int(k.sum()), rect, v, hh
cand = []
for s, (a, b) in enumerate(zip(x, z)):
    for mid, h, solid, n, rect, v, hh in blobs(a, b):
        d = np.hypot(mid[0] - a, mid[1] - b); big = bool(sites[s][1]); cost = d / 6 + (1 - solid) * 3 - min(h, 3 if not big else 8) * .35 + (h > 9 and not big) * 2
        cand.append((cost, s, mid, h, solid, n, rect, d))
cand.sort(key=lambda c: c[0]); got, used = {}, []
for cost, s, mid, h, solid, n, rect, d in cand:
    if s in got or cost > 2.4 or h < .7 or any(np.hypot(*(mid - u)) < 1.5 for u in used): continue
    got[s] = (mid, h, rect, d); used.append(mid)
roads = []
for f in json.load(open(f"{DATA}/vectors/segment.geojson"))["features"]:
    p = f["properties"]
    if p.get("subtype") == "road" and p.get("class") not in ("footway", "path", "steps", "cycleway", "bridleway"):
        roads.append(shapely.transform(shapely.geometry.shape(f["geometry"]), lambda a: np.column_stack(ll_to_local(a[:, 0], a[:, 1]))))
rt = shapely.STRtree(roads)
# Read off the lidar by eye where trees or a wide base hide the outline: x, z, height, width, depth.
BY_EYE = dict(newyork=(45.3, 1117.2, 28, 10, 10), virginia=(-1645.8, 1861.5, 12.5, 7.6, 5.2), ncarolina=(-1380, 1395, 4.6, 5, 3), tennessee=(-1438, 1467, 4.9, 4.9, 1), arkansas=(-2055.6, 4250, 4.6, 7.2, 1.2), scarolina=(-2125.2, 3671, 4.6, 5.8, 1.2),
    reynolds=(-1728.5, -774.6, 8.2, 4.8, 2.2), doubleday=(-1681.3, -235.2, 4.4, 1.7, 1.6), gibbon=(-367.3, 2209, 2.8, 1.3, 1.3), highwater=(-386.5, 2033.5, 2.9, 5, 3), corby=(-280, 3050, 3.2, 1.6, 1.6),
    indiana=(1268.6, 1862.3, 4, 3, 1.5), peace=(-1057, -1949, 14.6, 4, 4), delaware=(-116.5, 1644, 3.4, 3.4, 1), maryland=(-114.2, 1626, 3.6, 2.4, 2.4), buford=(-1757.5, -780, 3.9, 1.8, 1.8), webb=(-365.5, 1994, 3.4, 1.6, 1.6), alabama=(-1981, 4922, 3.9, 3.6, 1.6))
FACE = dict(virginia=98, ncarolina=110, peace=222, highwater=95, longstreet=80, meade=275, reynolds=300, buford=285, hancock=45, howard=60, slocum=60)   # which way each one looks
out = []; at = []
for s, (n, i, *_) in enumerate(sites):
    if i in BY_EYE: a, b, h, w, d = BY_EYE[i]; a_ = None; seen = 1
    elif s in got:
        mid, h, rect, _d = got[s]; a, b = mid; seen = 1; c = np.array(rect.exterior.coords) if rect.geom_type == "Polygon" else None
        if c is None: w = d = 1.0; a_ = None
        else:
            e0, e1 = c[1] - c[0], c[2] - c[1]; l0, l1 = np.hypot(*e0), np.hypot(*e1); w, d = max(l0, l1), min(l0, l1); e = e0 if l0 >= l1 else e1; a_ = np.arctan2(e[1], e[0]) if w > 1.35 * d else None
            w, d = np.clip(w + .3, .9, 5), np.clip(d + .3, .6, 4)                  # returns stop short of the edges
        if h > 9 and not i: h = 3.                                                  # a tree stood over it
    else: a, b, h, w, d, a_, seen = x[s], z[s], 2.6, 1.3, 1.1, None, 0               # hidden under trees: listed position, usual size
    if not (T.X0 + 30 < a < T.X1 - 30 and T.Z0 + 30 < b < T.Z1 - 30): continue
    if not i and any(np.hypot(a - u, b - v) < 2 for u, v in at): continue                      # two names for one stone
    pt = shapely.Point(a, b); r = roads[rt.nearest(pt)]; q = r.interpolate(r.project(pt)); dx, dz = q.x - a, q.y - b; l = np.hypot(dx, dz) or 1
    if l < 5.2: a, b = q.x - dx / l * 5.2, q.y - dz / l * 5.2                          # never in the road
    if not i and roofs.query(shapely.Point(a, b), predicate="within").size: continue
    face = np.arctan2(dz, dx)
    if a_ is not None: face = min((a_ + k * np.pi / 2 for k in (1, -1)), key=lambda t: -np.cos(t - face))
    if i in FACE: face = np.radians(FACE[i] - 90)
    at.append((a, b)); out.append([n, i, round(float(a), 1), round(float(b), 1), round(float(h), 1), round(float(w), 1), round(float(d), 1), round(np.degrees(face) + 90) % 360, seen])
# A regiment matched to the same stone as a named memorial is standing where the memorial is: leave it out.
out = [o for o in out if o[1] or min(np.hypot(o[2] - q[2], o[3] - q[3]) for q in out if q[1]) > 3]
# The Irish Brigade's cross is slim; the survey caught only its base.
for o in out:
    if o[0] == "Irish Brigade": o[1], o[4] = "irish", 5.9
# The three steel observation towers: centre, height to the roof and width from the survey.
out += [["Observation tower", "tower", x, z, h, w, w, a, 1] for x, z, h, w, a in ((-2133.8, 3438.9, 27, 8, 187), (907.1, 1196.4, 17, 8.8, 180), (-923, -1462.7, 7.5, 8.3, 180))]
json.dump(out, open(f"{W}/markers.json", "w"))
print(len(sites), "listed,", len(out), "placed,", sum(o[-1] for o in out), "measured; offset median", np.median([g[3] for g in got.values()]))
for o in out:
    if o[1]: print(o)
