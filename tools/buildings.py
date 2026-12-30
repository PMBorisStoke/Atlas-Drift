"""Real footprints with roofs fitted to lidar: form, eave and ridge heights, ridge direction.
usage: buildings.py <data dir> <out dir> [preview.png]"""
import sys, json, glob, numpy as np, laspy, shapely
from shapely.geometry import shape, Polygon, LineString, Point, box
from shapely.strtree import STRtree
from scipy.spatial import cKDTree
from frame import ll_to_local, utm_to_local, BASE
import terrain_grid as T, square as S

DATA, OUT = sys.argv[1], sys.argv[2]
H = np.load(f"{OUT}/terrain.npy") / 50            # after ground.py has graded the land to the streets
local = lambda g: shapely.transform(g, lambda a: np.column_stack(ll_to_local(a[:, 0], a[:, 1])))
WORLD = box(T.X0 + 10, T.Z0 + 10, T.X1 - 10, T.Z1 - 10)

P = []
for f in sorted(glob.glob(f"{DATA}/lidar/*.laz")):
    l = laspy.read(f); c = np.asarray(l.classification); k = (c != 2) & (c != 7) & (c != 18)
    x, z = utm_to_local(np.asarray(l.x)[k], np.asarray(l.y)[k]); P.append(np.column_stack([x, z, np.asarray(l.z)[k] - BASE, np.zeros(k.sum())]))
# Everywhere else the 1 m highest-surface raster from the same survey stands in for the points.
import rasterio
r = rasterio.open(f"{DATA}/elevation/highest-surface_1m_2017_utm18n.tif"); a = r.read(1); w, c = np.where((a > 100) & (a < 400)); e, n = r.transform * (c + .5, w + .5)
# A roof is made of planes, a tree crown is not: how sharply the surface bends around each cell tells them apart.
from scipy.ndimage import median_filter
bend = np.zeros_like(a); bend[1:-1] = np.abs(a[2:] + a[:-2] - 2 * a[1:-1]); bend[:, 1:-1] = np.maximum(bend[:, 1:-1], np.abs(a[:, 2:] + a[:, :-2] - 2 * a[:, 1:-1])); bend = median_filter(bend, 3)
x, z = utm_to_local(e, n); far = np.ones(len(x), bool)
for q in P: far &= ~((x > q[:, 0].min()) & (x < q[:, 0].max()) & (z > q[:, 1].min()) & (z < q[:, 1].max()))
P.append(np.column_stack([x, z, a[w, c] - BASE, bend[w, c]])[far])
P = np.vstack(P); order = np.lexsort((P[:, 1], np.floor(P[:, 0]))); P = P[order]; xs = np.floor(P[:, 0])
def points(g):
    x0, z0, x1, z1 = g.bounds; a, b = np.searchsorted(xs, [np.floor(x0), np.floor(x1) + 1]); q = P[a:b]
    return q[shapely.contains_xy(g, q[:, 0], q[:, 1])]

B = []
for f in json.load(open(f"{DATA}/vectors/building.geojson"))["features"]:
    p = f["properties"]; g = local(shape(f["geometry"])).buffer(0)
    if p.get("is_underground") or not WORLD.contains(g.centroid) or any(g.contains(shapely.Point(m)) for m in S.MONUMENTS): continue
    for q in getattr(g, "geoms", [g]):
        q = shapely.simplify(q, .12)
        if q.geom_type != "Polygon" or q.area < 12: continue
        osm = next((s["record_id"] for s in p["sources"] if s["dataset"] == "OpenStreetMap" and not s["property"]), None)
        B.append(dict(g=shapely.geometry.polygon.orient(q, 1), id=osm or p["id"], name=(p["names"] or {}).get("primary") if p["names"] else None, cls=p.get("class") or "", h=p.get("height"), n=p.get("num_floors")))
tree = STRtree([b["g"] for b in B])
keep = []                                      # the same building sometimes comes from two sources
for i, b in enumerate(B):
    dup = any(j != i and B[j]["g"].intersection(b["g"]).area > .5 * b["g"].area and (B[j]["g"].area, j) > (b["g"].area, i) for j in tree.query(b["g"]))
    if not dup: keep.append(b)
B = keep; tree = STRtree([b["g"] for b in B]); print(len(B), "buildings")

def main_axis(g):
    c = np.array(g.exterior.coords); d = np.diff(c, axis=0); L = np.hypot(*d.T); a = np.arctan2(d[:, 1], d[:, 0]) * 4
    return np.arctan2((L * np.sin(a)).sum(), (L * np.cos(a)).sum()) / 4

def fit(b):
    """Least-absolute fit of a few roof forms in the footprint's own axes. Heights are absolute."""
    g = b["g"]; ang = main_axis(g); ca, sa = np.cos(ang), np.sin(ang)
    R = np.array(g.exterior.coords); U = R @ [ca, sa]; V = R @ [-sa, ca]; u0, u1, v0, v1 = U.min(), U.max(), V.min(), V.max()
    base = float(T.sample(H, R[:, 0], R[:, 1]).min()); q = points(g.buffer(-.35)); q = q[q[:, 2] > base + 2] if len(q) else q
    flat = q[q[:, 3] < .35] if len(q) else q                         # trees over the roof are left out of the fit
    if len(flat) >= max(10, .2 * len(q)): q = flat
    elif len(q) and g.area < 400 and np.percentile(q[:, 2], 90) > base + 9: q = q[:0]  # nothing but tree to be seen
    out = dict(a=ang, base=base)
    def typical():
        h = b["h"] or (3.2 if g.area < 60 else 6.5); h = min(h, 9) if g.area < 400 and not b["n"] else h; town = g.area > 350
        out.update(dict(t="flat", e=base + h, r=base + h) if town else dict(t="gable", ax=0 if u1 - u0 > v1 - v0 else 1, m=.5, e=base + max(2.4, h * .72), r=base + max(3.4, h * 1.15))); out["lidar"] = 0
        return out
    if len(q) < 12: return typical()
    if len(q) > 500: q = q[:: len(q) // 400]
    u, v, h = q[:, 0] * ca + q[:, 1] * sa, -q[:, 0] * sa + q[:, 1] * ca, q[:, 2]
    top = np.percentile(h, 98); best = None
    def score(pred, cost): return np.minimum(np.abs(h - pred), 1.2).mean() + cost
    def lad(A):
        w = np.ones(len(h))
        for _ in range(5): c = np.linalg.lstsq(A * w[:, None], h * w, rcond=None)[0]; w = 1 / np.sqrt(np.maximum(np.abs(h - A @ c), .06))
        return c
    med = np.median(h); s = score(med, 0); best = (s, dict(t="flat", e=med, r=med))
    for ax, (t, t0, t1, o, o0, o1) in enumerate([(v, v0, v1, u, u0, u1), (u, u0, u1, v, v0, v1)]):   # ax 0: ridge runs along u
        w = t1 - t0; L = o1 - o0
        c = lad(np.column_stack([np.ones_like(t), t - t0])); s = score(c[0] + c[1] * (t - t0), .035)
        if s < best[0] and abs(c[1]) > .02 and abs(c[1]) * w < 7 and abs(c[1]) < 1.2: best = (s, dict(t="shed", ax=ax, e=c[0], r=c[0] + c[1] * w))
        for m in (.3, .4, .5, .6, .7):
            f = np.where(t < t0 + m * w, (t - t0) / (m * w), (t1 - t) / ((1 - m) * w)); c = lad(np.column_stack([np.ones_like(t), f]))
            if c[1] < .5: continue
            s = score(c[0] + c[1] * f, .05 + .01 * (m != .5))
            if s < best[0]: best = (s, dict(t="gable", ax=ax, m=m, e=c[0], r=c[0] + c[1]))
            if m == .5 and L > w * .9:
                f2 = np.minimum(f, np.minimum(o - o0, o1 - o) / (w / 2)); c = lad(np.column_stack([np.ones_like(t), f2])); s = score(c[0] + c[1] * f2, .06)
                if c[1] > .5 and s < best[0]: best = (s, dict(t="hip", ax=ax, m=m, e=c[0], r=c[0] + c[1]))
    s, d = best
    if (g.area < 260 and s > .35 or g.area < 1000 and s > .85) and max(d["e"], d["r"]) > base + 12 and np.mean(np.abs(h - med) < .4) < .55: return typical()  # a crown that looked smooth, not a tower
    d["e"] = float(max(d["e"], base + 2.2)); d["r"] = float(max(d["r"], base + 2.2)); out |= d; out["lidar"] = round(s, 2)
    return out
def cut(g, ang, axis, at):
    ca, sa = np.cos(ang), np.sin(ang); d = np.array([ca, sa]) if axis == 0 else np.array([-sa, ca]); e = np.array([-d[1], d[0]]); c = d * at; big = 400
    half = Polygon([c - e * big, c + e * big, c + e * big + d * big, c - e * big + d * big]); return g.difference(half), g.intersection(half)

def solid(g): return g.geom_type == "Polygon" and g.area > 14 and g.buffer(-1.1).area > .22 * g.area

def split(b, depth=0):
    """A building with wings or a stepped roof is cut along its own axes wherever two simpler roofs fit clearly better."""
    f = fit(b); whole = b | f
    if depth >= 3 or not f["lidar"] or f["lidar"] < .24 or b["g"].area < 45: return [whole]
    R = np.array(b["g"].exterior.coords); best = (f["lidar"] - (.05 if depth else .06), None); lines = []
    for axis, d in enumerate(([np.cos(f["a"]), np.sin(f["a"])], [-np.sin(f["a"]), np.cos(f["a"])])):
        t = R @ d
        lines += [(axis, x) for x in np.arange(t.min() + 2, t.max() - 2, max(1.0, np.ptp(t) / 22))] + [(axis, x) for x in np.unique(np.round(t, 1)) if t.min() + 2 < x < t.max() - 2]
    for axis, x in lines:
        parts = cut(b["g"], f["a"], axis, x)
        if not all(solid(q) for q in parts): continue
        fs = [fit(b | {"g": q}) for q in parts]
        if not all(k["lidar"] for k in fs): continue
        w = np.array([q.area for q in parts]); s = (w * [k["lidar"] for k in fs]).sum() / w.sum()
        if s < best[0]: best = (s, parts)
    if best[1] is None: return [whole]
    return [r for q in best[1] for r in split(b | {"g": shapely.geometry.polygon.orient(q, 1)}, depth + 1)]
from multiprocessing import get_context
with get_context("fork").Pool(4) as pool: B = [r for rs in pool.map(split, B, chunksize=8) for r in rs]
tree = STRtree([b["g"] for b in B]); print(len(B), "roof parts")

def roof_at(b, x, z):
    ca, sa = np.cos(b["a"]), np.sin(b["a"]); R = np.array(b["g"].exterior.coords); U = R @ [ca, sa]; V = R @ [-sa, ca]
    u, v = x * ca + z * sa, -x * sa + z * ca; t, T0, o, O0 = (v, V, u, U) if b.get("ax", 0) == 0 else (u, U, v, V)
    if b["t"] == "flat": return np.full(np.shape(x), b["e"])
    t0, w = T0.min(), np.ptp(T0)
    if b["t"] == "shed": return b["e"] + (b["r"] - b["e"]) * (t - t0) / w
    f = np.where(t < t0 + b["m"] * w, (t - t0) / (b["m"] * w), (t0 + w - t) / ((1 - b["m"]) * w))
    if b["t"] == "hip": f = np.minimum(f, np.minimum(o - O0.min(), O0.max() - o) / (w / 2))
    return b["e"] + (b["r"] - b["e"]) * f

# Two halves of one pitched roof were fitted separately; where they share a ridge it gets one height.
def ridge(b):
    c = np.array(b["g"].exterior.coords)[:-1]; h = np.array([float(roof_at(b, x, z)) for x, z in c]); return c[h > h.max() - .35]
halves = {}
for b in B:
    if b["t"] == "shed": halves.setdefault(b["id"], []).append(b)
met = 0
for bs in halves.values():
    for i, a in enumerate(bs):
        for b in bs[i + 1:]:
            p, q = ridge(a), ridge(b); same = sum(np.hypot(*(q - v).T).min() < .5 for v in p); top = [max(k["e"], k["r"]) for k in (a, b)]
            if same < 2 or not .02 < abs(top[0] - top[1]) < 3: continue
            w = [k["g"].area for k in (a, b)]; y = float(np.average(top, weights=w)); met += 1
            for k in (a, b): k["e" if k["e"] > k["r"] else "r"] = y
print("ridges joined:", met)

# ---- which walls face a street, which touch a neighbour
roads = []
for f in json.load(open(f"{DATA}/vectors/segment.geojson"))["features"]:
    p = f["properties"]
    if p.get("subtype") == "road" and p.get("class") in ("trunk", "primary", "secondary", "tertiary", "residential", "unclassified"): roads.append(local(shape(f["geometry"])))
roads.append(box(-36, -34, 34, 33)); rt = STRtree(roads)
for b in B:
    c = np.array(b["g"].exterior.coords); E = []
    for p, q in zip(c[:-1], c[1:]):
        d = q - p; L = np.hypot(*d)
        if L < .05: E.append([0, 0]); continue
        n = np.array([d[1], -d[0]]) / L; hid = []                       # outward for this orientation
        for t in (.12, .5, .88):
            m = p + d * t + n * .55; hs = [float(roof_at(B[j], m[0], m[1])) for j in tree.query(Point(m)) if B[j] is not b and B[j]["g"].contains(Point(m))]; hid.append(max(hs, default=0))
        party = float(np.median(hid)); m = (p + q) / 2; ray = LineString([m + n * .6, m + n * 24]); road = [r for r in rt.query(ray) if roads[r].intersects(ray)]
        dist = min((LineString([m, m + n * 24]).intersection(roads[r]).distance(Point(m)) for r in road), default=99)
        blocked = any(B[j] is not b and B[j]["g"].intersects(LineString([m + n * 1.2, m + n * min(dist, 24)])) for j in tree.query(ray)) if road else True
        E.append([1 if road and not blocked else 0, round(party, 2)])
    b["edges"] = E
# ---- where the ground meets each wall, and one floor level for the whole building
def land(p, q):
    d = q - p; L = np.hypot(*d); n = np.array([d[1], -d[0]]) / max(L, .01); t = np.linspace(.04, .96, max(3, int(L / 1.5)))[:, None]; m = p + d * t + n * .5
    return T.sample(H, m[:, 0], m[:, 1])
whole = {}
for b in B:
    c = np.array(b["g"].exterior.coords); b["land"] = [land(p, q) for p, q in zip(c[:-1], c[1:])]
    for (front, party), l, p, q in zip(b["edges"], b["land"], c[:-1], c[1:]):
        if party < b["base"] + 1: whole.setdefault(b["id"], []).append((np.hypot(*(q - p)), front, float(l.mean()), float(l.max())))
for b in B:
    w = whole.get(b["id"]) or [(1, 0, b["base"], b["base"])]; f = [e for e in w if e[1]] or w; L = np.array([e[0] for e in f]); g = float((L * [e[2] for e in f]).sum() / L.sum())
    b["floor"] = min(max(g, b["base"]), b["base"] + 3.2, b["e"] - 2.1)

# An eave can't sit at knee height above the lawn. Where the survey caught too little of a roof it is raised to clear the ground;
# a footprint with no roof anywhere near that height, and no name on the map, isn't a building.
kept = []
for b in B:
    c = np.array(b["g"].exterior.coords); L = np.hypot(*np.diff(c, axis=0).T); k = np.array([e[1] < b["base"] + 1 for e in b["edges"]])
    need = float((L[k] * [l.mean() for l, o in zip(b["land"], k) if o]).sum() / L[k].sum()) + 2.1 - b["e"] if k.any() and L[k].sum() > 1 else 0
    if need > 1.8 and not str(b["id"]).startswith("w"): print("no roof there:", b["id"], c.mean(0).round()); continue
    if need > 0: b["e"] += need; b["r"] += need
    b["floor"] = min(b["floor"], b["e"] - 2.1); kept.append(b)
B = kept

# ---- roof colour, from the 2021 photo; the darker half is dropped because it is usually shade
o = rasterio.open(f"{DATA}/imagery/town-to-round-tops_pema2021_50cm.tif"); img = o.read()
from frame import local_to_utm
def roof_colour(g):
    x0, z0, x1, z1 = g.bounds; gx, gz = np.meshgrid(np.arange(x0, x1, .5), np.arange(z0, z1, .5)); k = shapely.contains_xy(g.buffer(-.9) if g.area > 40 else g, gx, gz)
    if k.sum() < 4: return None
    c, w = ~o.transform * local_to_utm(gx[k], gz[k]); c, w = c.astype(int), w.astype(int); ok = (c >= 0) & (w >= 0) & (c < img.shape[2]) & (w < img.shape[1])
    if ok.sum() < 4: return None
    v = img[:, w[ok], c[ok]].T.astype(float); l = v.mean(1); return "%02x%02x%02x" % tuple(np.median(v[l >= np.median(l)], 0).astype(int))
for b in B: b["rc"] = roof_colour(b["g"])

out = []
for b in B:
    c = np.array(b["g"].exterior.coords)[:-1]
    o = dict(id=str(b["id"]).split("@")[0], p=np.round(c * 100).astype(int).ravel().tolist(), y=round(b["base"], 2), t=b["t"], a=round(float(b["a"]), 4), e=round(b["e"], 2), r=round(b["r"], 2), g=round(b["floor"], 2), f=[v for e, l in zip(b["edges"], b["land"]) for v in (e[0], round(e[1], 1), round(float(l.max()), 1))])
    for k in ("ax", "m", "n", "name", "rc"):
        if b.get(k) is not None: o[k] = b[k]
    if b["cls"]: o["c"] = b["cls"]
    if b["lidar"]: o["q"] = b["lidar"]
    out.append(o)
open(f"{OUT}/buildings.json", "w").write("[\n" + ",\n".join(json.dumps(o, separators=(",", ":")) for o in out) + "\n]")
from collections import Counter
print(Counter((b["t"], bool(b["lidar"])) for b in B))
for b in sorted((b for b in B if np.hypot(b["g"].centroid.x, b["g"].centroid.y) < 72), key=lambda b: b["g"].centroid.x):
    print(b["id"], b["name"], [round(v) for v in b["g"].bounds], b["t"], "ax", b.get("ax"), "m", b.get("m"), "eave %.1f ridge %.1f err %.2f" % (b["e"] - b["base"], b["r"] - b["base"], b["lidar"]))

if len(sys.argv) > 3:                             # shaded picture of the fitted roofs beside the lidar
    from PIL import Image
    R, s = 75, .15; n = int(2 * R / s); gx, gz = np.meshgrid(np.arange(n) * s - R, np.arange(n) * s - R); m = np.zeros((n, n)) + np.nan; l = m.copy()
    for b in B:
        if b["g"].distance(Point(0, 0)) < 110: k = shapely.contains_xy(b["g"], gx, gz); m[k] = roof_at(b, gx[k], gz[k])
    d, i = cKDTree(P[:, :2]).query(np.column_stack([gx.ravel(), gz.ravel()]), distance_upper_bound=.8); ok = np.isfinite(d); z = np.full(n * n, np.nan); z[ok] = P[i[ok], 2]; l = z.reshape(n, n)
    def pic(h):
        gy, gx_ = np.gradient(np.nan_to_num(h, nan=30)); v = np.clip((h - 38) / 24, 0, 1); sh = np.clip(.75 - (gx_ + gy) * .9, 0, 1); return np.nan_to_num(np.dstack([v * sh, sh * .8, (1 - v) * sh]))
    Image.fromarray((np.hstack([pic(l), pic(m)]) * 255).astype(np.uint8)).save(sys.argv[3])
