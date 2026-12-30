"""Bakes every street surface: roadway, curbs, sidewalks, paint, lots and lawns, as triangles that follow the terrain.
usage: ground.py <data dir> <work dir>"""
import sys, json, pickle, numpy as np, shapely, mapbox_earcut as earcut
from shapely.geometry import Polygon, LineString, Point, box, shape
from shapely.ops import unary_union, substring
from shapely.prepared import prep
from scipy import ndimage as ndi
from frame import ll_to_local
import square as S, streets as ST, terrain_grid as T

DATA, OUT = sys.argv[1], sys.argv[2]
H = T.load(DATA)
Hs = ndi.gaussian_filter(H, 1.0)                     # streets are graded: take out survey noise
CURB, CHUNK, CELL = .15, 128, 4

ASPHALT, CONCRETE, PAVERS, GRASS, PLAIN, LEAVES, ASHLAR, GRAVEL = 8, 6, 7, 11, 16, 12, 4, 14
COL = dict(road=("#7b7b79", ASPHALT), lot=("#737371", ASPHALT), bay=("#636463", ASPHALT), walk=("#a9a59b", CONCRETE), brick=("#9a5a45", PAVERS), curb=("#b4b0a6", CONCRETE),
           grass=("#5f7f3a", GRASS), bed=("#5a4636", LEAVES), white=("#dcdcd6", PLAIN), yellow=("#d6a93a", PLAIN), plate=("#d9b52f", PLAIN),
           stone=("#b9b3a7", CONCRETE), avenue=("#7d7a75", ASPHALT), track=("#a08f74", GRAVEL), ring=("#b98a7c", PAVERS))

def local(g): return shapely.transform(g, lambda a: np.column_stack(ll_to_local(a[:, 0], a[:, 1])))
def feats(name):
    for f in json.load(open(f"{DATA}/vectors/{name}.geojson"))["features"]: yield f["properties"], local(shape(f["geometry"]))

WORLD = box(T.X0 + 4, T.Z0 + 4, T.X1 - 4, T.Z1 - 4); BOX = box(-S.BOX, -S.BOX, S.BOX, S.BOX); B = S.BOX
buildings = unary_union([g.buffer(0) for p, g in feats("building") if g.intersects(WORLD) and not p.get("is_underground") and not any(g.contains(Point(m)) for m in S.MONUMENTS)])

# ---- the traced square
def rnd(p, r=.45): return p.buffer(-r).buffer(2 * r).buffer(-r)     # soften the traced corners, keep the line
NW, NE = Polygon(S.NW + [(-B, -B)]), Polygon(S.NE + [(B, -B)])
SE = Polygon(S.SE); SW = Polygon(S.SW)
SSE, SSW = Polygon(S.SSE + [(B, B)]), Polygon(S.SSW + [(-B, B)])
blocks = [rnd(p) for p in (NW, NE, SE, SW, SSE, SSW)]
cx, cz, cr = S.CIRCLE; island = Point(cx, cz).buffer(cr, 48)
road_sq = BOX.difference(unary_union(blocks + [island]))
def oval(b):
    if b[0] == "oval": return shapely.affinity.scale(Point(b[1], b[2]).buffer(1, 24), b[3], b[4])
    return box(b[1] - b[3], b[2] - b[4], b[1] + b[3], b[2] + b[4]).buffer(-b[5]).buffer(b[5])
beds = unary_union([oval(b) for b in S.BEDS]); path = box(*S.PATH)
rx, rz, r0, r1 = S.RING; ring = Point(rx, rz).buffer(r1, 24).difference(Point(rx, rz).buffer(r0, 24))
planters = [Polygon(p) for p in S.PLANTERS]
bed_p = unary_union([p.buffer(-.38, join_style=2) for p in planters]); rim_p = unary_union(planters).difference(bed_p)

block_u = unary_union(blocks)
plaza = box(-37, -37, 37, 37)
walk_sq = block_u.intersection(unary_union([plaza, road_sq.buffer(4.6, join_style=2)]))   # curb to the building line
walk_sq = walk_sq.difference(buildings.buffer(-.3)).difference(unary_union(planters))
brick_sq = walk_sq.intersection(unary_union([box(*b) for b in S.BRICK])); conc_sq = walk_sq.difference(brick_sq)
back = block_u.difference(walk_sq).difference(unary_union(planters))

# ---- streets beyond the box, from OpenStreetMap centre lines
WIDTH = dict(motorway=9, trunk=10.5, primary=10.4, secondary=9.6, tertiary=8.6, residential=8.2, unclassified=6.2, service=4.2, living_street=6, track=3, bridleway=1.8, path=1.6, footway=1.7, steps=1.8, unknown=4)
TOWN = box(-1300, -1150, 930, 1010)
def is_town(g): return TOWN.contains(g.centroid)
town, avenue, foot, dirt = [], [], [], []
for p, g in feats("segment"):
    if p.get("subtype") != "road" or g.geom_type != "LineString" or not g.intersects(WORLD): continue
    c = p.get("class") or "unknown"; w = WIDTH.get(c, 5)
    if c in ("footway", "steps", "path"): (foot if p.get("subclass") not in ("crosswalk", "sidewalk") else []).append(g.buffer(w / 2, cap_style=2)); continue
    if c in ("bridleway", "track"): dirt.append(g.buffer(w / 2)); continue
    (town if is_town(g) and c not in ("service", "unknown") else avenue).append(g.buffer(w / 2, 6))
clip = lambda gs: unary_union(gs).intersection(WORLD).difference(BOX)
lots = clip([g.buffer(0) for p, g in feats("infrastructure") if p.get("class") == "parking" and "Polygon" in g.geom_type]).difference(buildings)
town = clip(town); town = town.buffer(3).buffer(-3).difference(BOX)             # rounded corners at junctions
avenue = clip(avenue).difference(town.buffer(.01)).difference(buildings)
walk = town.buffer(2.5, join_style=2).difference(town).difference(avenue).difference(BOX).difference(buildings.buffer(-.2)).intersection(TOWN)
walk = walk.union(unary_union([box(*b) for b in ST.TO_WALLS]).difference(unary_union([town, avenue, BOX, buildings.buffer(-.2)])))
lots = lots.union(unary_union(ST.CAR_PARKS).difference(unary_union([buildings, BOX])))
foot = clip(foot).difference(unary_union([town, avenue, walk, lots, buildings])); dirt = clip(dirt).difference(unary_union([town, avenue, walk]))
lots = lots.difference(unary_union([town, avenue, walk, foot]))
town, avenue, walk, foot, dirt, lots = (shapely.make_valid(shapely.simplify(g, .06)) for g in (town, avenue, walk, foot, dirt, lots))

# ---- heights
ramps = [(x, z) for x, z, *_ in S.PLATES]
def lift(x, z):
    d = np.min([np.hypot(x - a, z - b) for a, b in ramps], 0); t = np.clip((d - .9) / 1.1, 0, 1)
    return CURB * (.12 + .88 * t * t * (3 - 2 * t))
def ground(x, z, src=None):
    """Street level. Outside the square it is the 8 m lattice the triangles are cut on, so surfaces, edges and terrain agree exactly."""
    if src is not None: return T.sample(src, x, z)
    return T.sample(Hs, x, z) if CELL == 4 else T.sample(Hs[::CELL // T.STEP, ::CELL // T.STEP], x, z, CELL)

# ---- triangulation on a grid fine enough to follow the grade; the terrain mesh ducks under these surfaces
class Out:
    def __init__(s): s.v, s.t, s.f = [], [], []
sheets = {"ground": Out(), "paint": Out()}
def rgb8(hexc):
    c = np.array([int(hexc[i:i + 2], 16) for i in (1, 3, 5)]) / 255; c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    return np.round(np.sqrt(c) * 255).astype(int)
def emit(sheet, verts, tris, kind, ao=1.0):
    o = sheets[sheet]; n = sum(len(a) for a in o.v); c, layer = COL[kind]; k = rgb8(c)
    o.v.append(np.asarray(verts, float)); o.t.append(np.asarray(tris) + n)
    o.f.append(np.tile([*k, int(255 * np.sqrt(ao)), layer], (len(verts), 1)))
def polys(g):
    if g.is_empty: return
    for p in getattr(g, "geoms", [g]):
        if p.geom_type == "Polygon" and p.area > .003: yield p
        elif p.geom_type in ("MultiPolygon", "GeometryCollection"): yield from polys(p)
def flat(g, kind, off, sheet="ground", cell=None, src=None):
    cell = cell or CELL; V, F, n = [], [], 0
    for P in polys(g):
        x0, z0, x1, z1 = P.bounds; pp = prep(P)
        i0, i1, j0, j1 = int((x0 - T.X0) // cell), int((x1 - T.X0) // cell), int((z0 - T.Z0) // cell), int((z1 - T.Z0) // cell)
        for j in range(j0, j1 + 1):
            row = P.intersection(box(x0 - 1, T.Z0 + j * cell, x1 + 1, T.Z0 + (j + 1) * cell))
            if row.is_empty: continue
            rx0, _, rx1, _ = row.bounds
            for i in range(max(i0, int((rx0 - T.X0) // cell)), min(i1, int((rx1 - T.X0) // cell)) + 1):
                a, b = T.X0 + i * cell, T.Z0 + j * cell
                for tri in ([(a, b), (a, b + cell), (a + cell, b)], [(a + cell, b), (a, b + cell), (a + cell, b + cell)]):
                    t = Polygon(tri)
                    if pp.contains(t): V += tri; F.append([n, n + 1, n + 2]); n += 3; continue
                    for q in polys(row.intersection(t)):
                        rings = [np.array(q.exterior.coords)[:-1]] + [np.array(h.coords)[:-1] for h in q.interiors]
                        pts = np.vstack(rings); idx = earcut.triangulate_float64(pts, np.cumsum([len(r) for r in rings]).astype(np.uint32)).reshape(-1, 3)
                        V += [tuple(p) for p in pts]; F += (idx + n).tolist(); n += len(pts)
    if not V: return
    V = np.array(V); F = np.array(F)
    y = ground(V[:, 0], V[:, 1], src) + (off(V[:, 0], V[:, 1]) if callable(off) else off)
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; ar = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
    F[ar > 0] = F[ar > 0][:, [0, 2, 1]]                 # face up
    emit(sheet, np.column_stack([V[:, 0], y, V[:, 1]]), F, kind)

def densify(line, d): return np.array(line.segmentize(d).coords)
def wall(line, kind, lo, hi, outward):
    """Vertical face along a ring; `outward` picks the visible side (+1 = left of travel in x,z)."""
    p = densify(line, 4.0); g = ground(p[:, 0], p[:, 1]); a = g + (lo(p[:, 0], p[:, 1]) if callable(lo) else lo); b = g + (hi(p[:, 0], p[:, 1]) if callable(hi) else hi); V, F = [], []
    for i in range(len(p) - 1):
        n = len(V); V += [(p[i, 0], a[i], p[i, 1]), (p[i + 1, 0], a[i + 1], p[i + 1, 1]), (p[i + 1, 0], b[i + 1], p[i + 1, 1]), (p[i, 0], b[i], p[i, 1])]
        F += [[n, n + 1, n + 2], [n, n + 2, n + 3]] if outward > 0 else [[n, n + 2, n + 1], [n, n + 3, n + 2]]
    if V: emit("ground", V, F, kind)

def raised(area, faces, kinds, hfun, w=.16):
    """A raised pavement: curb stone along the edge that meets `faces`, then the paving behind it."""
    edge = area.boundary.intersection(faces.buffer(.03)); stone = edge.buffer(w, cap_style=2, join_style=2).intersection(area)
    flat(stone, "curb", hfun)
    for g, k in kinds: flat(g.difference(stone), k, hfun)
    for p in polys(area):
        q = shapely.geometry.polygon.orient(p, 1)
        for r in [q.exterior, *q.interiors]:
            m = r.intersection(faces.buffer(.03)); m = shapely.line_merge(m) if m.geom_type != "LineString" else m
            for l in getattr(m, "geoms", [m]):
                if l.geom_type == "LineString" and l.length > .05:
                    c = np.array(l.coords); mid = l.interpolate(.5 * l.length); q0 = l.interpolate(.5 * l.length + .02)
                    dx, dz = q0.x - mid.x, q0.y - mid.y; k = np.hypot(dx, dz) or 1
                    left = Point(mid.x - dz / k * .08, mid.y + dx / k * .08)
                    wall(l, "curb", -.05, hfun, -1 if area.contains(left) else 1)

print("square"); bay = road_sq.intersection(plaza).difference(Point(-1.5, -1.4).buffer(27.6, 48)).difference(box(-9, -40, 7, 40)).difference(box(-40, -7.9, 40, 5.1))
flat(road_sq.difference(bay), "road", 0); flat(bay, "bay", 0)
raised(walk_sq.union(unary_union(planters)), road_sq, [(brick_sq, "brick"), (conc_sq, "walk")], lift)
flat(back, "lot", CURB)
raised(island, road_sq, [(island.difference(unary_union([beds, path, ring])), "grass"), (beds.difference(unary_union([path, ring])), "bed"), (path.difference(ring), "brick")], lambda x, z: CURB + 0 * x)
flat(ring, "ring", CURB + .32)
for R, s in ((r1, 1), (r0, -1)): wall(Point(rx, rz).buffer(R, 24).exterior, "ring", CURB, CURB + .32, s)
flat(rim_p, "stone", CURB + .42); flat(bed_p, "grass", CURB + .36)
for p in planters:
    q = shapely.geometry.polygon.orient(p, 1); wall(q.exterior, "stone", CURB - .02, CURB + .42, 1 if not p.contains(Point(0, 0)) else 1)
    wall(shapely.geometry.polygon.orient(p.buffer(-.38, join_style=2), 1).exterior, "stone", CURB + .3, CURB + .42, -1)

for g, top in ((back, CURB), (walk_sq, CURB), (road_sq, 0)):       # close the open edge of the square down into the grass
    for p in polys(g):
        c = np.array(shapely.geometry.polygon.orient(p, 1).exterior.coords)
        for a, b in zip(c[:-1], c[1:]):
            if any(abs(abs(a[k]) - B) < .05 and abs(a[k] - b[k]) < .05 for k in (0, 1)): wall(LineString([a, b]), "lot", -.9, top, 1)

CELL = 8
print("town"); c02 = lambda x, z: CURB + 0 * x
flat(town, "road", .02)
brick_st = unary_union([box(*b) for b in ST.BRICK])
raised(walk, town, [(walk.difference(brick_st), "walk"), (walk.intersection(brick_st), "brick")], lambda x, z: .02 + c02(x, z))
flat(avenue, "avenue", .035); flat(lots, "lot", .03); flat(foot, "walk", .045); flat(dirt, "track", .03)
def skirt(g, kind, top):                              # edges run down into the grass
    for p in polys(g):
        q = shapely.geometry.polygon.orient(p, 1)
        for r in [q.exterior, *q.interiors]: wall(r, kind, -.3, top, 1)
skirt(avenue, "avenue", .035); skirt(foot, "walk", .045); skirt(lots, "lot", .03); skirt(dirt, "track", .03); skirt(walk, "walk", .02 + CURB)

CELL = 8
print("paint")
def bar(x0, z0, x1, z1, w, kind):
    flat(LineString([(x0, z0), (x1, z1)]).buffer(w / 2, cap_style=2), kind, .008, "paint")
for x, z, dx, dz in S.STALLS: bar(x, z, x + dx * 5.2, z + dz * 5.2, .11, "white")
for x in ST.STALL_X:
    for z in ST.STALL_Z: bar(x, z - 1.1, x, z + 1.1, .1, "white"); bar(x - .8, z, x + .8, z, .1, "white")
for x0, z0, x1, z1, ax in S.CROSSINGS:
    L = (x1 - x0) if ax == "x" else (z1 - z0); n = max(2, round(L / 1.25))
    for i in range(n):
        c = (i + .5) * L / n
        if ax == "x": bar(x0 + c, z0, x0 + c, z1, .62, "white")
        else: bar(x0, z0 + c, x1, z0 + c, .62, "white")
for l in S.YELLOW:
    for s in (-.12, .12): flat(LineString(l).offset_curve(s).buffer(.055, cap_style=2), "yellow", .008, "paint")
for x, z, a, b in S.PLATES:
    flat(box(x - a, z - b, x + a, z + b).intersection(walk_sq), "plate", lambda X, Z: lift(X, Z) + .008, "paint")
for p, g in feats("segment"):
    if p.get("subtype") == "road" and p.get("class") in ("primary", "trunk", "secondary", "tertiary") and g.intersects(WORLD):
        g = g.intersection(WORLD).difference(BOX.buffer(.5))
        for l in getattr(g, "geoms", [g]):
            if l.geom_type == "LineString" and l.length > 14:
                l = substring(l, 6, l.length - 6)
                for s in (-.12, .12): flat(l.offset_curve(s).buffer(.055, cap_style=2), "yellow", .03, "paint")

# ---- cover raster on the terrain grid: 1 = replaced by streets (cut out), 2 = street lies on top
xs, zs = np.meshgrid(np.arange(T.X0, T.X1 + 1, T.STEP), np.arange(T.Z0, T.Z1 + 1, T.STEP))
low = unary_union([town, avenue, lots, foot, dirt]); over = low.union(walk); REACH = 2.9    # a terrain triangle is at most 2.83 m across
def within(g): shapely.prepare(g); return shapely.contains_xy(g, xs, zs)
square = (abs(xs) <= B) & (abs(zs) <= B); on = within(over); near = within(over.buffer(REACH, 4)); lane = within(low.buffer(REACH - .3, 4))
cover = np.where(on, 2, 0); cover[square] = 1
# The land is graded to meet the street: just under it, level with its edges, and back to the survey 6 m out.
level = ground(xs, zs); graded = np.where(on, level - .10, np.where(lane, level - .02, level + .10))
out, at = ndi.distance_transform_edt(~near, return_indices=True); fade = np.clip(1 - out / 3, 0, 1)
land = H + (np.where(near, graded, (graded - level)[tuple(at)] + level) - H) * fade; land[square] = H[square]
ring_ = np.maximum(abs(xs), abs(zs)); rim = (ring_ > B - 2.1) & (ring_ < B + 2.9); land[rim] = np.minimum(np.minimum(H, level), Hs)[rim] - np.where(near, .25, .14)[rim]       # where the hand-surveyed square meets the rest
for x, z, r, y in T.PADS: k = np.hypot(xs - x, zs - z) < r; land[k] = np.minimum(land[k], y)
np.save(f"{OUT}/terrain.npy", np.round(land * 50).astype(np.int32))      # 2 cm steps
print("graded", int(near.sum()), "points; moved more than 0.5 m:", int((np.abs(land - H)[near] > .5).sum()))

chunks = []                                           # one record per sheet and 128 m chunk
for name, o in sheets.items():
    V, F, A = np.vstack(o.v), np.vstack(o.t), np.vstack(o.f)
    # split by chunk of the triangle centre, then weld identical corners
    cen = V[F].mean(1); cid = (np.floor(cen[:, 0] / CHUNK).astype(int) + 500) * 1000 + np.floor(cen[:, 2] / CHUNK).astype(int) + 500
    for c in np.unique(cid):
        f = F[cid == c]; ox, oz = (c // 1000 - 500 + .5) * CHUNK, (c % 1000 - 500 + .5) * CHUNK
        p = np.round((V[f.ravel()] - [ox, 0, oz]) * 100).astype(np.int16); fn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
        side = np.repeat((np.abs(fn[:, 1]) < .3 * np.linalg.norm(fn, axis=1) + 1e-12).astype(int) * (1 + np.arange(len(f)) // 2), 3)   # keep vertical faces unwelded
        u, inv = np.unique(np.column_stack([p, A[f.ravel()], side]), axis=0, return_inverse=True); inv = inv.ravel().reshape(-1, 3)
        inv = inv[(inv[:, 0] != inv[:, 1]) & (inv[:, 1] != inv[:, 2]) & (inv[:, 0] != inv[:, 2])].ravel()
        first, back = np.unique(inv, return_index=True); order = first[np.argsort(back)]                  # vertices in order of first use
        new = np.zeros(len(u), int); new[order] = np.arange(len(order))
        chunks.append((name, int(ox), int(oz), u[order, :3], u[order, 3:8], new[inv]))
print("tris", {n: sum(len(c[5]) // 3 for c in chunks if c[0] == n) for n in sheets})
pickle.dump({"chunks": chunks, "cover": cover.astype(np.uint8)}, open(f"{OUT}/ground.pkl", "wb"))
json.dump({"lamps": S.LAMPS, "trees": S.TREES + [(*t, "street") for t in ST.TREES], "meters": ST.METERS, "signals": ST.SIGNALS, "flagpole": S.FLAGPOLE}, open(f"{OUT}/square.json", "w"))
