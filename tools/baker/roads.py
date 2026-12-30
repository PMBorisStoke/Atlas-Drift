"""Road surfaces, clean junctions, curbs, sidewalks, paint, and terrain graded under the streets."""
from __future__ import annotations

import pickle

import mapbox_earcut as earcut
import numpy as np
import shapely
from scipy import ndimage as ndi
from shapely.geometry import LineString, Point, Polygon, box
import shapely.ops
from shapely.ops import unary_union
from shapely.prepared import prep

import frame
import grid
from osm import DRIVE

CURB, CHUNK, CELL = 0.15, 128, 8
ROAD_Z, WALK_Z, PAINT_Z = 0.04, 0.04 + CURB, 0.055
ASPHALT, CONCRETE, PAVERS, GRASS, PLAIN, GRAVEL = 8, 6, 7, 11, 16, 14
COL = dict(road=("#7b7b79", ASPHALT), lot=("#5e5e5c", ASPHALT), walk=("#a9a59b", CONCRETE), curb=("#b4b0a6", CONCRETE),
           grass=("#5f7f3a", GRASS), yard=("#6d7a3c", GRASS), soil=("#a58c66", GRAVEL), white=("#dcdcd6", PLAIN), yellow=("#d6a93a", PLAIN), blue=("#3a6ea5", PLAIN),
           avenue=("#7d7a75", ASPHALT), track=("#a08f74", GRAVEL), bridge=("#8a8680", CONCRETE),
           water=("#3d6d7c", PLAIN), pool=("#4fb3c4", PLAIN), board=("#8a6a45", 13))


def trail_dirt(r):
    s = str(r.get("surface") or "").lower()
    if r.get("boardwalk") or s in ("wood", "boardwalk"):
        return False
    if s in ("asphalt", "concrete", "paved", "paving_stones"):
        return False
    if s in ("gravel", "fine_gravel", "compacted", "dirt", "earth", "ground", "mud", "grass", "sand"):
        return True
    return r.get("kind") == "path" or (r.get("kind") == "footway" and r.get("footway") != "sidewalk")


def rgb8(hexc):
    c = np.array([int(hexc[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return np.round(np.sqrt(c) * 255).astype(int)


def split_long_tris(V, F, max_edge=10.0):
    """Split any ground triangle whose edge is longer than a sidewalk bay.

    Earcut on a unioned sidewalk or lot can join distant corners and loft a
    wide strip across the plaza, which reads as a beam into the sky.
    """
    verts = [tuple(map(float, p)) for p in V]
    faces = [tuple(map(int, f)) for f in F]
    out = []
    stack = faces[:]
    guard = 0
    while stack and guard < 400000:
        guard += 1
        i, j, k = stack.pop()
        a, b, c = verts[i], verts[j], verts[k]
        edges = [
            (np.hypot(a[0] - b[0], a[1] - b[1]), i, j, a, b),
            (np.hypot(b[0] - c[0], b[1] - c[1]), j, k, b, c),
            (np.hypot(c[0] - a[0], c[1] - a[1]), k, i, c, a),
        ]
        length, p, q, u, v = max(edges, key=lambda row: row[0])
        if length <= max_edge:
            out.append((i, j, k))
            continue
        mid = ((u[0] + v[0]) / 2, (u[1] + v[1]) / 2)
        m = len(verts)
        verts.append(mid)
        other = k if p != k and q != k else i if p != i and q != i else j
        stack.append((p, m, other))
        stack.append((m, q, other))
    return np.array(verts, float), np.array(out, int)


def cover_from_mesh(sheet, xs, zs):
    """Mark grid samples that sit on a horizontal pavement triangle."""
    paved = np.zeros(xs.shape, bool)
    if not sheet.v:
        return paved
    V = np.vstack(sheet.v)
    F = np.vstack(sheet.t)
    A = np.vstack(sheet.f)
    step = float(grid.STEP)
    x0, z0 = float(grid.X0), float(grid.Z0)
    rows, cols = xs.shape
    layers = A[F[:, 0], 4]
    for tri in F[np.isin(layers, (ASPHALT, CONCRETE, PAVERS))]:
        a, b, c = V[tri[0]], V[tri[1]], V[tri[2]]
        area = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])
        if abs(area) < 0.05:
            continue
        minx, maxx = min(a[0], b[0], c[0]), max(a[0], b[0], c[0])
        minz, maxz = min(a[2], b[2], c[2]), max(a[2], b[2], c[2])
        i0 = max(0, int((minx - x0) / step) - 1)
        i1 = min(cols - 1, int((maxx - x0) / step) + 1)
        j0 = max(0, int((minz - z0) / step) - 1)
        j1 = min(rows - 1, int((maxz - z0) / step) + 1)
        px = xs[j0:j1 + 1, i0:i1 + 1]
        pz = zs[j0:j1 + 1, i0:i1 + 1]
        v0x, v0z = c[0] - a[0], c[2] - a[2]
        v1x, v1z = b[0] - a[0], b[2] - a[2]
        v2x, v2z = px - a[0], pz - a[2]
        dot00 = v0x * v0x + v0z * v0z
        dot01 = v0x * v1x + v0z * v1z
        dot02 = v0x * v2x + v0z * v2z
        dot11 = v1x * v1x + v1z * v1z
        dot12 = v1x * v2x + v1z * v2z
        den = dot00 * dot11 - dot01 * dot01
        if abs(den) < 1e-10:
            continue
        u = (dot11 * dot02 - dot01 * dot12) / den
        v = (dot00 * dot12 - dot01 * dot02) / den
        paved[j0:j1 + 1, i0:i1 + 1] |= (u >= -0.02) & (v >= -0.02) & (u + v <= 1.02)
    return paved


def point_in_pavement(x, z, a, b, c):
    v0x, v0z = c[0] - a[0], c[2] - a[2]
    v1x, v1z = b[0] - a[0], b[2] - a[2]
    v2x, v2z = x - a[0], z - a[2]
    dot00 = v0x * v0x + v0z * v0z
    dot01 = v0x * v1x + v0z * v1z
    dot02 = v0x * v2x + v0z * v2z
    dot11 = v1x * v1x + v1z * v1z
    dot12 = v1x * v2x + v1z * v2z
    den = dot00 * dot11 - dot01 * dot01
    if abs(den) < 1e-10:
        return False
    u = (dot11 * dot02 - dot01 * dot12) / den
    v = (dot00 * dot12 - dot01 * dot02) / den
    return u >= -0.02 and v >= -0.02 and u + v <= 1.02


def polys(g):
    if g is None or g.is_empty:
        return
    for p in getattr(g, "geoms", [g]):
        if p.geom_type == "Polygon" and p.area > 0.003:
            yield p
        elif p.geom_type in ("MultiPolygon", "GeometryCollection"):
            yield from polys(p)


class Out:
    def __init__(self):
        self.v, self.t, self.f = [], [], []


def tapered_water(w):
    """River and stream ribbons with rounded, narrowing ends instead of blunt rectangles."""
    g = w["geom"]
    half = max(0.45, float(w.get("width") or 3.2) / 2)
    if g is None or g.is_empty:
        return Polygon()
    if w.get("kind") == "river" or g.length < 18:
        return g.buffer(half, cap_style=2, join_style=1)
    parts = []
    n = max(8, int(g.length / 2.2))
    for i in range(n):
        a = g.interpolate(i / n, normalized=True)
        b = g.interpolate((i + 1) / n, normalized=True)
        along = min(i, n - 1 - i) / max(1.0, 16.0 / 2.2)
        t = min(1.0, along)
        width = half * (0.08 + 0.92 * t * t * (3 - 2 * t))
        parts.append(LineString([(a.x, a.y), (b.x, b.y)]).buffer(width, cap_style=2, join_style=1))
    return unary_union(parts) if parts else g.buffer(half, cap_style=2)


def side_strip(line, inner, outer, side):
    """Sidewalk ribbon parallel to one side of the carriageway."""
    try:
        a = line.parallel_offset(inner, side, join_style=1)
        b = line.parallel_offset(outer, side, join_style=1)
    except Exception:
        return Polygon()
    parts = []
    for ia in getattr(a, "geoms", [a]):
        if ia.is_empty or ia.geom_type != "LineString":
            continue
        nearest = min((ib for ib in getattr(b, "geoms", [b]) if ib.geom_type == "LineString" and not ib.is_empty),
                      key=lambda ib: ia.distance(ib), default=None)
        if nearest is None:
            continue
        coords = list(ia.coords) + list(nearest.coords)[::-1]
        if len(coords) >= 4:
            poly = Polygon(coords).buffer(0)
            if not poly.is_empty:
                parts.append(poly)
    if not parts:
        return Polygon()
    return unary_union(parts)


def bake(H, parsed, buildings_union, out_dir):
    WORLD = box(grid.X0 + 4, grid.Z0 + 4, grid.X1 - 4, grid.Z1 - 4)
    Hs = ndi.gaussian_filter(H, 1.0)

    suburb = {"residential", "unclassified", "living_street", "tertiary", "secondary", "primary"}
    import land
    land.measure_streets(parsed, suburb)
    if buildings_union is not None and not buildings_union.is_empty:
        for r in parsed["roads"]:
            if r["kind"] not in suburb or r.get("measured") or r.get("walk") or r.get("bridge"):
                continue
            if r["geom"].distance(buildings_union) < 18:
                sw = min(2.2, float(r.get("sidewalk") or 1.8))
                r["walk_left"] = r["walk_right"] = r["walk"] = True
                r["sidewalk_left"] = r["sidewalk_right"] = r["sidewalk"] = sw
    mapped_walks = [r["geom"].buffer(max(0.9, r["width"] / 2), cap_style=2) for r in parsed["roads"] if r["kind"] == "footway" and (r.get("footway") == "sidewalk" or (not r.get("name") and r.get("footway") != "crossing"))]
    mapped_u = unary_union(mapped_walks) if mapped_walks else Polygon()

    drive, walks, dirt, bridges, sidewalks = [], [], [], [], []
    named = []
    drive_lines = []
    for r in parsed["roads"]:
        g = r["geom"]
        if not g.intersects(WORLD):
            continue
        half = r["width"] / 2
        buf = g.buffer(half, cap_style=2, join_style=1)
        if r["bridge"] or r["layer"] > 0:
            bridges.append((r, buf))
            continue
        if r["kind"] == "steps":
            continue
        if r["kind"] in ("footway", "path", "cycleway", "pedestrian") and r["kind"] != "pedestrian":
            walks.append((r, buf))
            continue
        if r["kind"] in ("track", "bridleway"):
            dirt.append(buf)
            continue
        if r["kind"] in DRIVE or r["kind"] in ("pedestrian", "living_street"):
            if r.get("service") == "parking_aisle":
                # Parking aisles stay driveable but also guide stall orientation.
                drive.append(buf)
                drive_lines.append(r)
            else:
                drive.append(buf)
                drive_lines.append(r)
            sw_l = float(r.get("sidewalk_left") or (r.get("sidewalk") if r.get("walk_left") else 0) or 0)
            sw_r = float(r.get("sidewalk_right") or (r.get("sidewalk") if r.get("walk_right") else 0) or 0)
            if r.get("walk_left") and sw_l > 0.4:
                sidewalks.append(side_strip(g, half + (r.get("gap_left") or 0), half + (r.get("gap_left") or 0) + sw_l, "left"))
            if r.get("walk_right") and sw_r > 0.4:
                sidewalks.append(side_strip(g, half + (r.get("gap_right") or 0), half + (r.get("gap_right") or 0) + sw_r, "right"))
            if r.get("walk") and not r.get("walk_left") and not r.get("walk_right") and float(r.get("sidewalk") or 0) > 0.4:
                sw = float(r.get("sidewalk") or 0)
                sidewalks.append(g.buffer(half + sw, cap_style=2, join_style=1).difference(buf))
            if r.get("separate") and not mapped_u.is_empty:
                gap = g.buffer(half + 4.6, cap_style=2, join_style=1).difference(buf).intersection(mapped_u.buffer(1.4))
                if not gap.is_empty:
                    sidewalks.append(gap)
            if r["name"]:
                named.append(r)
        else:
            dirt.append(buf)

    bulbs = culdesac_bulbs(parsed, drive_lines)
    bulbs = fit_bulbs_from_naip(parsed, bulbs)
    parsed["circles"] = [{"x": b[0], "z": b[1], "r": b[2]} for b in bulbs]
    for bulb in bulbs:
        flared = flared_culdesac(bulb, drive_lines)
        drive.append(flared if flared is not None else Point(bulb[0], bulb[1]).buffer(bulb[2], 36))
    town = unary_union(drive).intersection(WORLD) if drive else Polygon()
    if not town.is_empty:
        town = town.buffer(1.8, join_style=1).buffer(-1.8)  # round junction mouths without mitre spikes
        town = shapely.make_valid(shapely.simplify(town, 0.06))
    walk = Polygon()
    if sidewalks:
        walk = unary_union([s for s in sidewalks if s is not None and not s.is_empty]).intersection(WORLD)
        if not town.is_empty and not walk.is_empty:
            # Wrap junctions only where a sidewalk already exists; do not invent walks on bare roads.
            apron = walk.buffer(1.15, join_style=1).difference(town)
            walk = walk.union(apron)
            walk = walk.buffer(0.28, join_style=1).buffer(-0.18, join_style=1)
            walk = walk.difference(town).difference(buildings_union.buffer(-0.15) if not buildings_union.is_empty else Polygon())
            walk = shapely.make_valid(shapely.simplify(walk, 0.05))
    drive_u = unary_union([r["geom"].buffer(r["width"] / 2 + 1.1, cap_style=2) for r in drive_lines]) if drive_lines else Polygon()
    # Fill leftover grass wedges where two sidewalks meet at a junction.
    if drive_lines and not town.is_empty and not walk.is_empty:
        joins = []
        ends = []
        for r in drive_lines:
            if not r.get("walk"):
                continue
            ends.append(r["geom"].coords[0])
            ends.append(r["geom"].coords[-1])
        for i, a in enumerate(ends):
            for b in ends[i + 1:]:
                if (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 < 2.4 ** 2:
                    joins.append(Point(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)).buffer(2.2, 12))
                    break
        if joins:
            walk = walk.union(unary_union(joins).difference(town))
    kept_walks = []
    for r, buf in walks:
        # Mapped sidewalks that sit on the generated pavement clash at crooked angles; keep true paths.
        if r.get("footway") == "crossing":
            continue
        mapped_sidewalk = r.get("footway") == "sidewalk" or r["kind"] == "footway" and not r.get("name")
        if mapped_sidewalk and not walk.is_empty and r["geom"].distance(walk) < 1.6:
            continue
        kept_walks.append((r, buf))
    paved_walks, dirt_walks, board_walks = [], [], []
    for r, buf in kept_walks:
        if r.get("boardwalk"):
            board_walks.append(buf)
        else:
            (dirt_walks if trail_dirt(r) else paved_walks).append(buf)
    foot = unary_union(paved_walks).intersection(WORLD).difference(town).difference(walk) if paved_walks else Polygon()
    trail = unary_union(dirt_walks).intersection(WORLD).difference(town).difference(walk) if dirt_walks else Polygon()
    board = unary_union(board_walks).intersection(WORLD).difference(town).difference(walk) if board_walks else Polygon()
    carriage = unary_union(drive).intersection(WORLD) if drive else Polygon()
    if not carriage.is_empty or not town.is_empty:
        # Keep concrete off every carriageway and the rounded junction mouths.
        block = carriage.buffer(0.03) if not carriage.is_empty else Polygon()
        if not town.is_empty:
            block = block.union(town) if not block.is_empty else town
        if walk is not None and not walk.is_empty:
            walk = shapely.make_valid(walk.difference(block))
        if foot is not None and not foot.is_empty:
            foot = shapely.make_valid(foot.difference(block))
    # Cul-de-sac bulbs need the same sidewalk and curb wrap as the street that ends in them.
    if bulbs and town is not None and not town.is_empty:
        rings = []
        for bulb in bulbs:
            flared = flared_culdesac(bulb, drive_lines)
            body = flared if flared is not None else Point(bulb[0], bulb[1]).buffer(bulb[2], 36)
            rings.append(body.buffer(1.7, 12).difference(body.buffer(0.04, 8)))
        bulb_walk = unary_union(rings).intersection(WORLD).difference(town)
        if buildings_union is not None and not buildings_union.is_empty:
            bulb_walk = bulb_walk.difference(buildings_union.buffer(0.04))
        if not bulb_walk.is_empty:
            walk = bulb_walk if walk is None or walk.is_empty else shapely.make_valid(walk.union(bulb_walk).difference(town))
        # Street sidewalks stop at the bulb. The wrap above carries the walk around the outside only.
        for bulb in bulbs:
            bx, bz, br = bulb
            if walk is not None and not walk.is_empty:
                walk = shapely.make_valid(walk.difference(Point(bx, bz).buffer(max(1.0, br - 0.2), 24)))
            # Keep sidewalks and curbs off the incoming throat.
            approach = None
            for road in drive_lines:
                if road["geom"].distance(Point(bx, bz)) < 4.5:
                    approach = road
                    break
            if approach is not None and walk is not None and not walk.is_empty:
                station = approach["geom"].project(Point(bx, bz))
                a = approach["geom"].interpolate(max(0.0, station - br - 2.0))
                b = approach["geom"].interpolate(min(approach["geom"].length, station + br + 2.0))
                throat = LineString([(a.x, a.y), (b.x, b.y)]).buffer(max(1.6, approach["width"] / 2 - 0.15), cap_style=2)
                walk = shapely.make_valid(walk.difference(throat))
                town = shapely.make_valid(town.union(throat.intersection(Point(bx, bz).buffer(br + 1.0, 16))))
    retail = []
    for b in parsed.get("buildings") or []:
        cls = b.get("cls") or ""
        if b.get("shop") or b.get("storefront") or cls in ("retail", "commercial", "supermarket"):
            if b.get("g") is not None and not b["g"].is_empty:
                retail.append(b["g"])
    retail_pads = Polygon()
    if retail:
        # Pad each shop on its own. Subtracting the merged retail union swallows doors that overlap a neighbour.
        retail_pads = unary_union([g.buffer(1.6 if parsed.get("slabs") is not None else 5.0, 8).difference(g) for g in retail]).intersection(WORLD)
        if town is not None and not town.is_empty:
            retail_pads = retail_pads.difference(town)
        if buildings_union is not None and not buildings_union.is_empty:
            retail_pads = retail_pads.difference(buildings_union.buffer(0.04))
        if not retail_pads.is_empty:
            walk = retail_pads if walk is None or walk.is_empty else shapely.make_valid(walk.union(retail_pads))
    mapped_lots = parsed["lots"]
    if parsed.get("asphalt"):
        # Asphalt seen from the air joins the mapped car parks; concrete goes with the paths.
        parsed["lots"] = [*parsed["lots"], *parsed["asphalt"]]
    if parsed.get("slabs"):
        mapped = unary_union([g.buffer(0) for g in mapped_lots]) if mapped_lots else Polygon()
        slabs = unary_union(parsed["slabs"]).intersection(WORLD).difference(unary_union([g for g in (town, walk, buildings_union, mapped) if g is not None and not g.is_empty]))
        foot = unary_union(list(polys(shapely.make_valid(slabs if foot is None or foot.is_empty else foot.union(slabs)))))
    lots = unary_union([g.buffer(0) for g in parsed["lots"]]).intersection(WORLD).difference(buildings_union).difference(town).difference(walk) if parsed["lots"] else Polygon()
    if parsed.get("slabs") and not lots.is_empty:
        lots = unary_union(list(polys(shapely.make_valid(lots.difference(foot)))))
    parsed["bulbs"] = bulbs
    parsed["cul_bulbs"] = bulbs
    drives_home = seen_drives(parsed, buildings_union, town, WORLD) if parsed.get("surfaces") is not None else house_drives(parsed, buildings_union, town)
    parsed["home_drives"] = getattr(house_drives, "rings", [])
    if not drives_home.is_empty:
        if walk is not None and not walk.is_empty:
            walk = shapely.make_valid(walk.difference(drives_home.buffer(0.1)))
        walk = drives_home if walk is None or walk.is_empty else walk.union(drives_home)
        if not town.is_empty:
            walk = walk.difference(town.buffer(0.04))
        elif not carriage.is_empty:
            walk = walk.difference(carriage)
    # Later driveway and road cuts must not strip the concrete apron in front of shops.
    if retail_pads is not None and not retail_pads.is_empty:
        walk = retail_pads if walk is None or walk.is_empty else shapely.make_valid(walk.union(retail_pads))
        if lots is not None and not lots.is_empty:
            lots = shapely.make_valid(lots.difference(retail_pads.buffer(0.02)))
    dirt_u = unary_union(dirt).intersection(WORLD).difference(town).difference(walk) if dirt else Polygon()
    parks = unary_union(parsed["parks"]).intersection(WORLD).difference(town).difference(walk) if parsed["parks"] else Polygon()

    # Smooth each road's grade so the surface follows the hill without tearing.
    grade = Hs.copy()
    if not town.is_empty:
        grade = road_grade(Hs, parsed["roads"], town)

    sheets = {"ground": Out(), "paint": Out()}

    def ground(x, z, src=None):
        src = grade if src is None else src
        return grid.sample(src, x, z)

    def emit(sheet, verts, tris, kind, ao=1.0):
        o = sheets[sheet]
        n = sum(len(a) for a in o.v)
        c, layer = COL[kind]
        k = rgb8(c)
        o.v.append(np.asarray(verts, float))
        o.t.append(np.asarray(tris) + n)
        o.f.append(np.tile([*k, int(255 * np.sqrt(ao)), layer], (len(verts), 1)))

    def flat(g, kind, off, sheet="ground", cell=None, src=None):
        cell = cell or CELL
        V, F, n = [], [], 0
        for P in polys(g):
            x0, z0, x1, z1 = P.bounds
            pp = prep(P)
            i0, i1 = int((x0 - grid.X0) // cell), int((x1 - grid.X0) // cell)
            j0, j1 = int((z0 - grid.Z0) // cell), int((z1 - grid.Z0) // cell)
            for j in range(j0, j1 + 1):
                row = P.intersection(box(x0 - 1, grid.Z0 + j * cell, x1 + 1, grid.Z0 + (j + 1) * cell))
                if row.is_empty:
                    continue
                rx0, _, rx1, _ = row.bounds
                for i in range(max(i0, int((rx0 - grid.X0) // cell)), min(i1, int((rx1 - grid.X0) // cell)) + 1):
                    a, b = grid.X0 + i * cell, grid.Z0 + j * cell
                    for tri in ([(a, b), (a, b + cell), (a + cell, b)], [(a + cell, b), (a, b + cell), (a + cell, b + cell)]):
                        t = Polygon(tri)
                        if pp.contains(t):
                            V += tri
                            F.append([n, n + 1, n + 2])
                            n += 3
                            continue
                        for q in polys(row.intersection(t)):
                            rings = [np.array(q.exterior.coords)[:-1]] + [np.array(h.coords)[:-1] for h in q.interiors]
                            pts = np.vstack(rings)
                            idx = earcut.triangulate_float64(pts, np.cumsum([len(r) for r in rings]).astype(np.uint32)).reshape(-1, 3)
                            V += [tuple(p) for p in pts]
                            F += (idx + n).tolist()
                            n += len(pts)
        if not V:
            return
        V = np.array(V)
        F = np.array(F)
        V, F = split_long_tris(V, F, 10.0)
        y = ground(V[:, 0], V[:, 1], src) + (off(V[:, 0], V[:, 1]) if callable(off) else off)
        base = grid.sample(Hs, V[:, 0], V[:, 1])
        y = np.clip(y, base - 3.2, base + 4.2)
        a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
        ar = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
        F[ar > 0] = F[ar > 0][:, [0, 2, 1]]
        emit(sheet, np.column_stack([V[:, 0], y, V[:, 1]]), F, kind)

    def densify(line, d):
        return np.array(line.segmentize(d).coords)

    def wall(line, kind, lo, hi, outward, src=None):
        p = densify(line, 4.0)
        g = ground(p[:, 0], p[:, 1], src)
        a = g + (lo(p[:, 0], p[:, 1]) if callable(lo) else lo)
        b = g + (hi(p[:, 0], p[:, 1]) if callable(hi) else hi)
        V, F = [], []
        for i in range(len(p) - 1):
            n = len(V)
            V += [(p[i, 0], a[i], p[i, 1]), (p[i + 1, 0], a[i + 1], p[i + 1, 1]), (p[i + 1, 0], b[i + 1], p[i + 1, 1]), (p[i, 0], b[i], p[i, 1])]
            F += [[n, n + 1, n + 2], [n, n + 2, n + 3]] if outward > 0 else [[n, n + 2, n + 1], [n, n + 3, n + 2]]
        if V:
            emit("ground", V, F, kind)

    def raised(area, faces, kinds, hfun):
        if area.is_empty:
            return
        if area is None or area.is_empty or area.boundary is None:
            return
        edge = area.boundary.intersection(faces.buffer(0.03))
        stone = edge.buffer(0.16, cap_style=2, join_style=2).intersection(area)
        flat(stone, "curb", hfun)
        for g, k in kinds:
            flat(g.difference(stone), k, hfun)
        for p in polys(area):
            q = shapely.geometry.polygon.orient(p, 1)
            for r in [q.exterior, *q.interiors]:
                m = r.intersection(faces.buffer(0.03))
                m = shapely.line_merge(m) if m.geom_type != "LineString" else m
                for l in getattr(m, "geoms", [m]):
                    if l.geom_type == "LineString" and l.length > 0.05:
                        mid = l.interpolate(0.5 * l.length)
                        q0 = l.interpolate(min(l.length, 0.5 * l.length + 0.02))
                        dx, dz = q0.x - mid.x, q0.y - mid.y
                        k = np.hypot(dx, dz) or 1
                        left = Point(mid.x - dz / k * 0.08, mid.y + dx / k * 0.08)
                        wall(l, "curb", -0.05, hfun, -1 if area.contains(left) else 1)

    def skirt(g, kind, top):
        for p in polys(g):
            q = shapely.geometry.polygon.orient(p, 1)
            for r in [q.exterior, *q.interiors]:
                wall(r, kind, -0.3, top, 1)

    print("roads")
    if bulbs and walk is not None and not walk.is_empty:
        for bulb in bulbs:
            bx, bz, br = bulb
            for road in drive_lines:
                if road["geom"].distance(Point(bx, bz)) >= 4.5:
                    continue
                station = road["geom"].project(Point(bx, bz))
                a = road["geom"].interpolate(max(0.0, station - br - 2.0))
                b = road["geom"].interpolate(min(road["geom"].length, station + br + 2.0))
                throat = LineString([(a.x, a.y), (b.x, b.y)]).buffer(max(1.6, road["width"] / 2 - 0.2), cap_style=2)
                walk = shapely.make_valid(walk.difference(throat))
                break
    # A sidewalk drawn a hand's breadth from the street is a mapping offset, not a strip of lawn.
    if town is not None and not town.is_empty and walk is not None and not walk.is_empty:
        stop = unary_union([town, buildings_union.buffer(0.1), *(g for g in (foot, drives_home, lots) if g is not None and not g.is_empty)])
        gap = town.buffer(0.9, join_style=2).intersection(walk.buffer(0.9, join_style=2)).difference(stop)
        walk = unary_union(list(polys(shapely.make_valid(walk.union(gap).buffer(0.02, join_style=2).difference(stop)))))
    if town is not None and not town.is_empty:
        # Lanes through a car park are laid with the car park's asphalt, not the street's.
        inner = [r["geom"].buffer(r["width"] / 2 + 0.6, cap_style=2) for r in drive_lines if r["kind"] == "service"] if parsed.get("asphalt") else []
        outer = unary_union([r["geom"].buffer(r["width"] / 2 + 0.6, cap_style=2) for r in drive_lines if r["kind"] != "service"]) if inner else Polygon()
        yardway = unary_union(inner).intersection(town).difference(outer) if inner else Polygon()
        yardway = unary_union(list(polys(yardway)))
        if not yardway.is_empty:
            flat(yardway, "lot", ROAD_Z)
        flat(town.difference(yardway) if not yardway.is_empty else town, "road", ROAD_Z)
        if walk is not None and not walk.is_empty:
            raised(walk, town, [(walk, "walk")], lambda x, z: WALK_Z)
        else:
            curb = town.boundary.buffer(0.16, cap_style=2, join_style=2)
            flat(curb, "curb", WALK_Z)
            skirt(walk, "walk", WALK_Z)
        # Where the street meets grass directly the curb still stands; without it the lawn's edge showed as a green step.
        open_to = [g for g in (walk, foot, trail, board, drives_home, lots) if g is not None and not g.is_empty]
        side = unary_union(list(polys(town.buffer(0.18, join_style=2).difference(town)))).difference(unary_union([g.buffer(0.3) for g in open_to]) if open_to else Polygon())
        side = unary_union([g for g in polys(side) if g.area > 0.18 * 1.2]).intersection(WORLD.buffer(-1))
        raised(side, town, [], lambda x, z: WALK_Z)
    if foot is not None and not foot.is_empty:
        flat(foot, "walk", ROAD_Z + 0.01)
        skirt(foot, "walk", ROAD_Z + 0.01)
    if trail is not None and not trail.is_empty:
        flat(trail, "track", ROAD_Z + 0.01)
        skirt(trail, "track", ROAD_Z + 0.01)
    if board is not None and not board.is_empty:
        flat(board, "board", ROAD_Z + 0.02)
        skirt(board, "board", ROAD_Z + 0.02)
    for g in parsed.get("pools") or []:
        flat(g.buffer(0.45, join_style=1), "walk", ROAD_Z + 0.03)
        flat(g, "pool", ROAD_Z + 0.05)
    waters = parsed.get("waters") or []
    if waters:
        river = unary_union([tapered_water(w) for w in waters]).intersection(WORLD)
        if not river.is_empty:
            flat(river, "water", 0.03)
    if lots is not None and not lots.is_empty:
        lots = shapely.make_valid(lots)
        if lots.boundary is None or lots.is_empty:
            lots = Polygon()
    if lots is not None and not lots.is_empty and lots.boundary is not None:
        lot_edge = lots.boundary.difference(town.buffer(0.4)).buffer(0.18, cap_style=2, join_style=2).intersection(lots)
        flat(lots.difference(lot_edge), "lot", ROAD_Z - 0.005)
        flat(lot_edge, "curb", ROAD_Z + 0.01)
        skirt(lots, "lot", ROAD_Z - 0.005)
        paint_stalls(parsed, lots, buildings_union, flat, WORLD)
    if dirt_u is not None and not dirt_u.is_empty:
        flat(dirt_u, "track", ROAD_Z - 0.005)
        skirt(dirt_u, "track", ROAD_Z - 0.005)
    if parks is not None and not parks.is_empty:
        flat(parks, "grass", 0.012)
    bare = shapely.unary_union(parsed["soil"]) if parsed.get("soil") else Polygon()
    if not bare.is_empty:
        for g in (town, walk, foot, lots, buildings_union, drives_home):
            if g is not None and not g.is_empty:
                bare = bare.difference(g.buffer(0.03))
        flat(bare.intersection(WORLD), "soil", 0.02)
    if town is not None and not town.is_empty:
        rim = town.buffer(2.35, 8).difference(town.buffer(0.02))
        if foot is not None and not foot.is_empty:
            rim = rim.difference(foot.buffer(0.02))
        if walk is not None and not walk.is_empty:
            rim = rim.difference(walk.buffer(0.02))
        if buildings_union is not None and not buildings_union.is_empty:
            rim = rim.difference(buildings_union.buffer(0.08))
        if lots is not None and not lots.is_empty:
            rim = rim.difference(lots.buffer(0.02))
        rim = rim.difference(bare)
        if not rim.is_empty:
            flat(rim.intersection(WORLD), "grass", 0.03)
    if not drives_home.is_empty:
        flat(drives_home.intersection(WORLD), "walk", WALK_Z + 0.08)
        yard = drives_home.buffer(2.15, 8).difference(drives_home.buffer(0.02))
        if town is not None and not town.is_empty:
            yard = yard.difference(town.buffer(0.04))
        if walk is not None and not walk.is_empty:
            yard = yard.difference(walk.buffer(0.02))
        for g in (foot, lots):
            if g is not None and not g.is_empty:
                yard = yard.difference(g.buffer(0.02))
        if buildings_union is not None and not buildings_union.is_empty:
            yard = yard.difference(buildings_union.buffer(0.08))
        yard = yard.difference(bare)
        if not yard.is_empty:
            flat(yard.intersection(WORLD), "grass", 0.02)
    # Parks and curb grass are painted after walks; put the shop plaza back on top.
    if retail_pads is not None and not retail_pads.is_empty:
        # Only the pad cut back from streets and buildings: the whole one paves over the road.
        flat(retail_pads, "walk", WALK_Z)

    # Bridges sit above the ground and do not pull the terrain up.
    for r, buf in bridges:
        deck = buf.intersection(WORLD)
        if deck.is_empty:
            continue
        # Lift to the higher of the two banks, plus a small clearance.
        zs = [float(grid.sample(Hs, *np.array(r["geom"].coords[0]))), float(grid.sample(Hs, *np.array(r["geom"].coords[-1])))]
        lift = max(zs) + 0.55
        flat(deck, "bridge", 0.0, src=np.full_like(Hs, lift) if Hs.size else Hs)
        # The constant-height sample above is wrong if src is a grid; emit a flat deck instead.
        # Re-draw as a true constant deck:
        # (flat() already sampled src; using a constant grid works.)

    print("paint")
    # Lines stop at junctions with other public streets.
    public = [r for r in parsed["roads"] if r["kind"] in DRIVE and r["kind"] != "service"]
    halts = shapely.STRtree([r["geom"].buffer(r["width"] / 2 + 1.5, cap_style=2) for r in public]) if public else None

    def stripe(line, off, kind, dash):
        try:
            c = line.offset_curve(off) if abs(off) > 0.01 else line
        except Exception:
            return
        tang = np.subtract(line.coords[-1], line.coords[0])
        cut = []
        for i in halts.query(line) if halts is not None else []:
            q = public[i]["geom"]
            d = np.subtract(q.coords[-1], q.coords[0])
            if abs(np.dot(d, tang)) < 0.8 * np.hypot(*d) * np.hypot(*tang):
                cut.append(halts.geometries[i])
        c = c.difference(unary_union(cut)) if cut else c
        bits = []
        for g in getattr(c, "geoms", [c]):
            if g.geom_type != "LineString" or g.length < 1:
                continue
            if dash is None:
                bits.append(g.buffer(0.055, cap_style=2))
            else:
                bits += [shapely.ops.substring(g, s, min(g.length, s + dash[0])).buffer(0.05, cap_style=2) for s in np.arange(2, g.length - 1, sum(dash))]
        bits = [b.intersection(town) for b in bits]
        bits = [p for b in bits for p in polys(b)]
        if bits:
            flat(shapely.MultiPolygon(bits), kind, PAINT_Z, "paint", cell=64)

    for r in parsed["roads"]:
        if r["kind"] in ("trunk", "primary", "secondary", "tertiary") and r["geom"].intersects(WORLD) and not r["bridge"]:
            g = r["geom"].intersection(WORLD)
            for l in getattr(g, "geoms", [g]):
                if l.geom_type == "LineString" and l.length > 16:
                    paint_lanes(r, l, stripe)
    for m in parsed["marks"]:
        if m["kind"] != "crossing":
            continue
        # Zebra bars across the nearest road.
        p = Point(m["x"], m["z"])
        near = min(parsed["roads"], key=lambda r: r["geom"].distance(p), default=None)
        if not near:
            continue
        s = near["geom"].interpolate(near["geom"].project(p))
        # Continental bars run with traffic and stay inside the carriageway.
        d = 1.2
        a = near["geom"].interpolate(max(0, near["geom"].project(p) - d))
        b = near["geom"].interpolate(min(near["geom"].length, near["geom"].project(p) + d))
        dx, dz = b.x - a.x, b.y - a.y
        L = np.hypot(dx, dz) or 1
        tx, tz = dx / L, dz / L
        nx, nz = -tz, tx
        usable = max(3.2, near["width"] - 0.8)
        bars = max(4, min(9, int(round(usable / 0.85))))
        gap = usable / bars
        for i in range(bars):
            off = (i - (bars - 1) / 2) * gap
            cx, cz = s.x + nx * off, s.y + nz * off
            bar = LineString([(cx - tx * 1.55, cz - tz * 1.55), (cx + tx * 1.55, cz + tz * 1.55)]).buffer(0.16, cap_style=2)
            if not town.is_empty:
                flat(bar.intersection(town), "white", PAINT_Z, "paint")
    for r in parsed["roads"]:
        if r.get("footway") != "crossing" or not r["geom"].intersects(WORLD):
            continue
        p = r["geom"].interpolate(0.5, normalized=True)
        near = min((q for q in parsed["roads"] if q["kind"] in DRIVE), key=lambda q: q["geom"].distance(p), default=None)
        if not near:
            continue
        s = near["geom"].interpolate(near["geom"].project(p))
        a = near["geom"].interpolate(max(0, near["geom"].project(p) - 1.2))
        b = near["geom"].interpolate(min(near["geom"].length, near["geom"].project(p) + 1.2))
        dx, dz = b.x - a.x, b.y - a.y
        L = np.hypot(dx, dz) or 1
        tx, tz = dx / L, dz / L
        nx, nz = -tz, tx
        usable = max(3.2, near["width"] - 0.8)
        bars = max(4, min(9, int(round(usable / 0.85))))
        gap = usable / bars
        for i in range(bars):
            off = (i - (bars - 1) / 2) * gap
            cx, cz = s.x + nx * off, s.y + nz * off
            bar = LineString([(cx - tx * 1.55, cz - tz * 1.55), (cx + tx * 1.55, cz + tz * 1.55)]).buffer(0.16, cap_style=2)
            if not town.is_empty:
                flat(bar.intersection(town), "white", PAINT_Z, "paint")

    # Cover raster: punch terrain only where the emitted pavement mesh actually lands.
    xs, zs = grid.mesh()
    low = unary_union([g for g in (town, lots, foot, dirt_u) if g is not None and not g.is_empty]) if True else Polygon()
    over = low.union(walk) if walk is not None and not walk.is_empty else low
    if retail_pads is not None and not retail_pads.is_empty:
        over = retail_pads if over is None or over.is_empty else over.union(retail_pads)
    REACH = 2.9
    def within(g):
        if g is None or g.is_empty:
            return np.zeros(xs.shape, bool)
        shapely.prepare(g)
        return shapely.contains_xy(g, xs, zs)
    paved = cover_from_mesh(sheets["ground"], xs, zs)
    home_hide = np.zeros(xs.shape, bool) if drives_home.is_empty else within(drives_home.buffer(0.12, 8))
    home_on = np.zeros(xs.shape, bool) if drives_home.is_empty else within(drives_home.buffer(1.7, 8))
    on = paved
    near = within(over.buffer(REACH, 4) if over is not None and not over.is_empty else Polygon())
    lane = within(low.buffer(REACH - 0.3, 4) if not low.is_empty else low)
    duck = ndi.binary_dilation(on, iterations=1) & ~on
    # Duck, do not punch. A punched coarse quad can hide ground the pavement mesh never covers.
    cover = np.where(on | duck | home_on, 2, 0).astype(np.uint8)
    level = grid.sample(grade, xs, zs)
    graded = np.where(on | home_on, level - 0.12, np.where(lane, level - 0.03, level + 0.10))
    dist, at = ndi.distance_transform_edt(~near, return_indices=True)
    fade = np.clip(1 - dist / 3, 0, 1)
    land = H + (np.where(near, graded, (graded - level)[tuple(at)] + level) - H) * fade
    np.save(f"{out_dir}/terrain.npy", np.round(land * 50).astype(np.int32))
    print("graded", int(near.sum()), "points")

    chunks = []
    for name, o in sheets.items():
        if not o.v:
            continue
        V, F, A = np.vstack(o.v), np.vstack(o.t), np.vstack(o.f)
        cen = V[F].mean(1)
        cid = (np.floor(cen[:, 0] / CHUNK).astype(int) + 500) * 1000 + np.floor(cen[:, 2] / CHUNK).astype(int) + 500
        for c in np.unique(cid):
            f = F[cid == c]
            ox, oz = (c // 1000 - 500 + 0.5) * CHUNK, (c % 1000 - 500 + 0.5) * CHUNK
            p = np.round((V[f.ravel()] - [ox, 0, oz]) * 100).astype(np.int16)
            fn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
            side = np.repeat((np.abs(fn[:, 1]) < 0.3 * np.linalg.norm(fn, axis=1) + 1e-12).astype(int) * (1 + np.arange(len(f)) // 2), 3)
            u, inv = np.unique(np.column_stack([p, A[f.ravel()], side]), axis=0, return_inverse=True)
            inv = inv.ravel().reshape(-1, 3)
            inv = inv[(inv[:, 0] != inv[:, 1]) & (inv[:, 1] != inv[:, 2]) & (inv[:, 0] != inv[:, 2])].ravel()
            first, back = np.unique(inv, return_index=True)
            order = first[np.argsort(back)]
            new = np.zeros(len(u), int)
            new[order] = np.arange(len(order))
            chunks.append((name, int(ox), int(oz), u[order, :3], u[order, 3:8], new[inv]))
    print("tris", {n: sum(len(c[5]) // 3 for c in chunks if c[0] == n) for n in sheets})
    pickle.dump({"chunks": chunks, "cover": cover}, open(f"{out_dir}/ground.pkl", "wb"))
    road_cut = town if town is not None and not town.is_empty else carriage
    if road_cut is not None and not road_cut.is_empty:
        cut = road_cut.buffer(0.04)
        if walk is not None and not walk.is_empty:
            walk = shapely.make_valid(walk.difference(cut))
        if foot is not None and not foot.is_empty:
            foot = shapely.make_valid(foot.difference(cut))
    walks_all = walk if walk is not None else Polygon()
    if foot is not None and not foot.is_empty:
        walks_all = walks_all.union(foot) if not walks_all.is_empty else foot
    if road_cut is not None and not road_cut.is_empty and walks_all is not None and not walks_all.is_empty:
        walks_all = shapely.make_valid(walks_all.difference(road_cut.buffer(0.04)))
    # Rejoin house drives after the road cut so each apron still meets the curb.
    if not drives_home.is_empty:
        keep = drives_home if carriage.is_empty else drives_home.difference(carriage.buffer(0.02))
        walks_all = keep if walks_all is None or walks_all.is_empty else shapely.make_valid(walks_all.union(keep))
        if not carriage.is_empty:
            walks_all = shapely.make_valid(walks_all.difference(carriage.buffer(0.02)))
        elif town is not None and not town.is_empty:
            walks_all = shapely.make_valid(walks_all.difference(town.buffer(0.02)))
    return land, town, walks_all, named


def paint_lots(parsed, lots, buildings_union, town, flat):
    """White stall dividers, yellow bay edges, and a few blue accessible stalls, clipped to each lot."""
    aisles = [r["geom"] for r in parsed["roads"] if r.get("service") == "parking_aisle" or (r["kind"] == "service" and r.get("service") == "parking_aisle")]
    aisle_u = unary_union([g.buffer(2.6, cap_style=2) for g in aisles]) if aisles else Polygon()
    buildings = buildings_union if buildings_union is not None and not buildings_union.is_empty else Polygon()
    for lot in polys(lots):
        inner = lot.buffer(-0.55)
        if inner.is_empty or inner.area < 40:
            continue
        # Everything a stall is cut by, once per lot: buffering the whole town for each stall took minutes.
        by = unary_union(list(polys(buildings.intersection(shapely.box(*lot.buffer(12).bounds)))))
        near_wall, front = by.buffer(0.4), by.buffer(4.2)
        blocked = unary_union([near_wall, *polys(aisle_u.intersection(lot)), *polys(town.intersection(lot))])
        axis = lot_axis(lot, aisles)
        ca, sa = np.cos(axis), np.sin(axis)
        # Work in lot-local metres: u along the primary axis, v across it.
        minx, minz, maxx, maxz = inner.bounds
        corners = np.array([[minx, minz], [minx, maxz], [maxx, minz], [maxx, maxz]])
        U = corners @ [ca, sa]
        V = corners @ [-sa, ca]
        u0, u1, v0, v1 = U.min(), U.max(), V.min(), V.max()
        stall_w, stall_d, aisle_w = 2.7, 5.2, 6.2
        v = v0 + 0.4
        row = 0
        ada_left = 2
        while v + stall_d < v1 - 0.3:
            u = u0 + 0.4
            while u + stall_w < u1 - 0.3:
                poly = stall_poly(u, v, stall_w, stall_d, ca, sa)
                clipped = poly.intersection(inner).difference(blocked)
                if clipped.is_empty or clipped.area < stall_w * stall_d * 0.45:
                    u += stall_w
                    continue
                # Divider on the leading edge of the stall.
                a = local_pt(u, v, ca, sa)
                b = local_pt(u, v + stall_d, ca, sa)
                line = LineString([a, b]).buffer(0.055, cap_style=2).intersection(inner)
                kind = "white"
                if ada_left and row == 0 and u < u0 + stall_w * 3:
                    kind = "blue"
                    ada_left -= 1
                    pad = stall_poly(u + 0.15, v + 0.15, stall_w - 0.3, stall_d - 0.3, ca, sa).intersection(inner)
                    if not pad.is_empty:
                        flat(pad, "blue", PAINT_Z, "paint")
                if not line.is_empty:
                    line = line.difference(front)
                    if not line.is_empty:
                        flat(line, kind, PAINT_Z, "paint")
                u += stall_w
            # Closing divider of the last stall in the row.
            a = local_pt(min(u, u1 - 0.3), v, ca, sa)
            b = local_pt(min(u, u1 - 0.3), v + stall_d, ca, sa)
            line = LineString([a, b]).buffer(0.055, cap_style=2).intersection(inner)
            line = line.difference(front)
            if not line.is_empty:
                flat(line, "white", PAINT_Z, "paint")
            # Bay edge along the aisle, kept off the pedestrian apron in front of shops.
            a = local_pt(u0 + 0.4, v + stall_d, ca, sa)
            b = local_pt(u1 - 0.4, v + stall_d, ca, sa)
            edge = LineString([a, b]).buffer(0.05, cap_style=2).intersection(inner)
            edge = edge.difference(front)
            if not edge.is_empty:
                flat(edge, "yellow", PAINT_Z, "paint")
            v += stall_d
            row += 1
            if row % 2 == 0:
                v += aisle_w  # drive aisle between double-loaded rows
            else:
                v += 0.35


def paint_stalls(parsed, lots, buildings_union, flat, world):
    """Bay lines along both sides of every mapped parking aisle, wherever the ground beside it is paved."""
    aisles = [r for r in parsed["roads"] if r.get("service") == "parking_aisle"]
    ways = [r["geom"].buffer(r["width"] / 2 - 0.2, cap_style=2) for r in parsed["roads"] if r["kind"] in DRIVE]
    tree, lot_tree = shapely.STRtree(ways), shapely.STRtree(list(polys(lots)))
    walls = prep(buildings_union.buffer(0.5)) if buildings_union is not None and not buildings_union.is_empty else None
    taken, bars = [], []
    seen = {}
    WIDE, DEEP = 2.7, 5.3
    for r in aisles:
        g = r["geom"].intersection(world)
        for l in getattr(g, "geoms", [g]):
            if l.geom_type != "LineString" or l.length < 8:
                continue
            half = max(3.2, r["width"] / 2 + 1.1)
            for side in (-1, 1):
                run = False
                for i in range(int(l.length / WIDE)):
                    a, b = l.interpolate(i * WIDE), l.interpolate((i + 1) * WIDE)
                    dx, dz = b.x - a.x, b.y - a.y
                    k = np.hypot(dx, dz) or 1
                    nx, nz = -dz / k * side, dx / k * side
                    q = Polygon([(a.x + nx * half, a.y + nz * half), (b.x + nx * half, b.y + nz * half), (b.x + nx * (half + DEEP), b.y + nz * (half + DEEP)), (a.x + nx * (half + DEEP), a.y + nz * (half + DEEP))])
                    c = q.centroid
                    ok = lot_tree.query(q, predicate="intersects")
                    ok = len(ok) and sum(lot_tree.geometries[n].intersection(q).area for n in ok) > 0.8 * q.area
                    ok = ok and not len(tree.query(q.buffer(-0.4), predicate="intersects")) and not (walls and walls.intersects(q))
                    cell = (round(c.x / 2.0), round(c.y / 2.0))
                    ok = ok and not any((cell[0] + u, cell[1] + v) in seen for u in (-1, 0, 1) for v in (-1, 0, 1) if seen.get((cell[0] + u, cell[1] + v), (id(l), side)) != (id(l), side))
                    if ok:
                        seen[cell] = (id(l), side)
                        for e in ([b] if run else [a, b]):
                            bars.append(LineString([(e.x + nx * half, e.y + nz * half), (e.x + nx * (half + DEEP), e.y + nz * (half + DEEP))]).buffer(0.05, cap_style=2))
                    run = bool(ok)
    print("bay lines", len(bars))
    if bars:
        flat(shapely.MultiPolygon(bars), "white", PAINT_Z, "paint", cell=64)


def paint_lanes(r, l, stripe):
    """Lane lines the American way: yellow between directions and on a one-way street's left edge, white dashes between lanes."""
    t = r.get("tags") or {}
    n = str(t.get("lanes") or "")
    n = int(float(n)) if n.replace(".", "", 1).isdigit() else 0
    n = n or max(1 if r["oneway"] else 2, int(r["width"] // 3.3))
    lane = r["width"] / n
    left = -1                                                         # z runs south, so a positive offset is to the right
    if r["oneway"]:
        stripe(l, left * (r["width"] / 2 - 0.35), "yellow", None)
        mids = [left * (r["width"] / 2 - lane * i) for i in range(1, n)]
    else:
        fwd = n / 2
        for s in (-0.12, 0.12):
            stripe(l, s, "yellow", None)
        mids = [lane * i for i in range(1, int(fwd))] + [-lane * i for i in range(1, int(fwd))] if n % 2 == 0 else []
    for m in mids:
        stripe(l, m, "white", (3.05, 9.15))                           # 10 ft dash, 30 ft gap


def lot_axis(lot, aisles):
    if aisles:
        near = min(aisles, key=lambda g: g.distance(lot.centroid))
        if near.distance(lot) < 18 and near.length > 4:
            a, b = near.coords[0], near.coords[-1]
            return float(np.arctan2(b[1] - a[1], b[0] - a[0]))
    rect = lot.minimum_rotated_rectangle
    c = np.array(rect.exterior.coords)
    d = np.diff(c, axis=0)
    i = int(np.argmax(np.hypot(*d.T)))
    return float(np.arctan2(d[i, 1], d[i, 0]))


def local_pt(u, v, ca, sa):
    return (u * ca - v * sa, u * sa + v * ca)


def stall_poly(u, v, w, d, ca, sa):
    pts = [local_pt(u, v, ca, sa), local_pt(u + w, v, ca, sa), local_pt(u + w, v + d, ca, sa), local_pt(u, v + d, ca, sa)]
    return Polygon(pts)


def _pavement_rgb(rgb):
    r, g, b = [int(v) for v in rgb]
    lum = r * 0.3 + g * 0.59 + b * 0.11
    if lum < 38 or lum > 172:
        return False
    if g > r + 10 and g > b + 6:
        return False
    return max(r, g, b) - min(r, g, b) < 34


def _lawn_rgb(rgb):
    r, g, b = [int(v) for v in rgb]
    lum = r * 0.3 + g * 0.59 + b * 0.11
    return lum > 36 and lum < 168 and g > r + 8 and g > b + 4


def _drive_rgb(rgb):
    """Concrete or asphalt on a driveway, including bright suburban slabs."""
    if _lawn_rgb(rgb):
        return False
    r, g, b = [int(v) for v in rgb]
    lum = r * 0.3 + g * 0.59 + b * 0.11
    if lum < 78 or lum > 228:
        return False
    if r > g + 22 and r > b + 16:
        return False
    return max(r, g, b) - min(r, g, b) < 52


def fit_bulbs_from_naip(parsed, bulbs):
    """Size and nudge a turning bulb from NAIP pavement. Missing imagery keeps the default."""
    img = parsed.get("_naip_img")
    bbox = parsed.get("_naip_bbox")
    if img is None or not bbox:
        return bulbs
    west, south, east, north = bbox
    px = np.asarray(img)
    h, w = px.shape[:2]
    fitted = []
    for bx, bz, br in bulbs:
        hits = []
        for dz in np.arange(-18, 18.1, 0.9):
            for dx in np.arange(-18, 18.1, 0.9):
                if dx * dx + dz * dz > 18 * 18:
                    continue
                lat, lon = frame.local_to_ll(bx + dx, bz + dz)
                u = (lon - west) / max(east - west, 1e-12)
                v = (north - lat) / max(north - south, 1e-12)
                if u < 0 or v < 0 or u > 1 or v > 1:
                    continue
                rgb = px[min(h - 1, max(0, int(round(v * (h - 1))))), min(w - 1, max(0, int(round(u * (w - 1)))))]
                if _pavement_rgb(rgb):
                    hits.append((bx + dx, bz + dz))
        if len(hits) < 36:
            fitted.append((bx, bz, br))
            continue
        seed = min(hits, key=lambda p: (p[0] - bx) ** 2 + (p[1] - bz) ** 2)
        if (seed[0] - bx) ** 2 + (seed[1] - bz) ** 2 > 25:
            fitted.append((bx, bz, br))
            continue
        blob = [p for p in hits if (p[0] - seed[0]) ** 2 + (p[1] - seed[1]) ** 2 < 16 ** 2]
        if len(blob) < 36:
            fitted.append((bx, bz, br))
            continue
        cx = sum(p[0] for p in blob) / len(blob)
        cz = sum(p[1] for p in blob) / len(blob)
        radius = max(7.0, min(15.0, (len(blob) * 0.9 * 0.9 / np.pi) ** 0.5))
        ox, oz = cx - bx, cz - bz
        off = (ox * ox + oz * oz) ** 0.5
        if off > 4:
            ox, oz = ox * 4 / off, oz * 4 / off
        fitted.append((bx + ox, bz + oz, radius))
    return fitted


def flared_culdesac(bulb, drive_lines):
    """Street ribbon, reverse-curve neck fillets, and the turnaround as one polygon."""
    bx, bz, radius = bulb
    best = None
    for road in drive_lines:
        if road.get("kind") not in DRIVE or road.get("service") == "driveway":
            continue
        geom = road["geom"]
        d = geom.distance(Point(bx, bz))
        if d > max(6.0, radius):
            continue
        coords = list(geom.coords)
        if len(coords) < 2:
            continue
        end = coords[-1] if Point(coords[-1]).distance(Point(bx, bz)) < Point(coords[0]).distance(Point(bx, bz)) else coords[0]
        prev = coords[-2] if end == coords[-1] else coords[1]
        if Point(end).distance(Point(bx, bz)) > radius + 2.5 and d > 4.5:
            continue
        if best is None or d < best[0]:
            best = (d, road, end, prev)
    if best is None:
        return None
    _, road, end, prev = best
    dx, dz = end[0] - prev[0], end[1] - prev[1]
    length = float(np.hypot(dx, dz) or 1)
    dirx, dirz = dx / length, dz / length
    half = max(1.7, float(road["width"]) / 2)
    if radius < half + 1.2:
        return None
    fillet = max(4.2, min(8.5, radius - half + 0.8))
    leftx, leftz = -dirz, dirx
    fillets = []
    for side in (1, -1):
        ox = bx + leftx * side * (half + fillet) - dirx * (radius + fillet + 8)
        oz = bz + leftz * side * (half + fillet) - dirz * (radius + fillet + 8)
        fx, fz = ox - bx, oz - bz
        b = 2 * (fx * dirx + fz * dirz)
        c = fx * fx + fz * fz - (radius + fillet) ** 2
        disc = b * b - 4 * c
        if disc < 0:
            return None
        roots = [(-b - disc ** 0.5) / 2, (-b + disc ** 0.5) / 2]
        hits = [(ox + dirx * t, oz + dirz * t) for t in roots]
        hits.sort(key=lambda p: (p[0] - bx) * dirx + (p[1] - bz) * dirz)
        cx, cz = hits[0]
        road_pt = (cx - leftx * side * fillet, cz - leftz * side * fillet)
        vx, vz = cx - bx, cz - bz
        span = float(np.hypot(vx, vz) or 1)
        bulb_pt = (bx + vx / span * radius, bz + vz / span * radius)
        fillets.append((road_pt, bulb_pt, (cx, cz)))
    left, right = fillets
    back = radius + fillet + 6
    ring = [(left[0][0] - dirx * back, left[0][1] - dirz * back)]
    ring += _minor_arc(left[2], fillet, left[0], left[1])
    ring += _bulb_arc((bx, bz), radius, left[1], right[1], (dirx, dirz))[1:]
    ring += _minor_arc(right[2], fillet, right[1], right[0])[1:]
    ring.append((right[0][0] - dirx * back, right[0][1] - dirz * back))
    shape = Polygon(ring)
    if not shape.is_valid:
        shape = shapely.make_valid(shape)
    if shape.is_empty or shape.geom_type != "Polygon":
        return None
    return shape


def _minor_arc(center, radius, a, b, step=0.35):
    a0 = np.arctan2(a[1] - center[1], a[0] - center[0])
    a1 = np.arctan2(b[1] - center[1], b[0] - center[0])
    sweep = a1 - a0
    while sweep > np.pi:
        sweep -= 2 * np.pi
    while sweep < -np.pi:
        sweep += 2 * np.pi
    n = max(2, int(np.ceil(abs(sweep) * radius / step)))
    return [(center[0] + np.cos(a0 + sweep * i / n) * radius, center[1] + np.sin(a0 + sweep * i / n) * radius) for i in range(n + 1)]


def _bulb_arc(center, radius, a, b, direction, step=0.4):
    a0 = np.arctan2(a[1] - center[1], a[0] - center[0])
    a1 = np.arctan2(b[1] - center[1], b[0] - center[0])
    def sweep(ccw):
        s = a1 - a0
        if ccw:
            while s <= 0:
                s += 2 * np.pi
        else:
            while s >= 0:
                s -= 2 * np.pi
        return s
    ccw = True
    mid = a0 + sweep(True) / 2
    if np.cos(mid) * direction[0] + np.sin(mid) * direction[1] < 0:
        ccw = False
    s = sweep(ccw)
    n = max(4, int(np.ceil(abs(s) * radius / step)))
    return [(center[0] + np.cos(a0 + s * i / n) * radius, center[1] + np.sin(a0 + s * i / n) * radius) for i in range(n + 1)]


def culdesac_bulbs(parsed, drive_lines):
    """Turning circles and suburban dead ends, as round asphalt bulbs."""
    bulbs = []
    for c in parsed.get("circles") or []:
        bulbs.append((float(c["x"]), float(c["z"]), float(c.get("r") or 12.8)))
    suburb = {"residential", "living_street"}
    streets = [r for r in drive_lines if r["kind"] in DRIVE and r.get("service") != "driveway"]
    # A street that ends at a bridge continues; it is not a cul-de-sac.
    links = streets + [r for r in parsed.get("roads") or [] if r.get("bridge") and r["kind"] in DRIVE]
    for r in streets:
        if r["kind"] not in suburb:
            continue
        coords = list(r["geom"].coords)
        for end in (coords[0], coords[-1]):
            if not (-500 < end[0] < 500 and -500 < end[1] < 500):
                continue
            junction = any(o is not r and Point(end).distance(o["geom"]) < 2.4 for o in links)
            if junction:
                continue
            if any((end[0] - b[0]) ** 2 + (end[1] - b[1]) ** 2 < 64 for b in bulbs):
                continue
            bulbs.append((float(end[0]), float(end[1]), max(11.2, r["width"] * 1.7)))
    kept = []
    for b in bulbs:
        if not (-500 < b[0] < 500 and -500 < b[1] < 500):
            continue
        if streets and min(Point(b[0], b[1]).distance(r["geom"]) for r in streets) > 3.5:
            continue
        kept.append(b)
    return kept


def _naip_rgb(parsed, x, y):
    img = parsed.get("_naip_img")
    bbox = parsed.get("_naip_bbox")
    if img is None or not bbox:
        return None
    west, south, east, north = bbox
    px = np.asarray(img)
    h, w = px.shape[:2]
    lat, lon = frame.local_to_ll(x, y)
    u = (lon - west) / max(east - west, 1e-12)
    v = (north - lat) / max(north - south, 1e-12)
    if u < 0 or v < 0 or u > 1 or v > 1:
        return None
    return px[min(h - 1, max(0, int(round(v * (h - 1))))), min(w - 1, max(0, int(round(u * (w - 1)))))]


def _drive_pavement(parsed, line):
    """Drop an inferred driveway only when NAIP shows the path is not paved."""
    if parsed.get("_naip_img") is None or not parsed.get("_naip_bbox") or line is None or line.length < 1.2:
        return True
    concrete = lawn = n = 0
    coords = list(line.coords)
    ax, ay = coords[0]
    bx, by = coords[-1]
    dx, dy = bx - ax, by - ay
    span = float(np.hypot(dx, dy) or 1)
    ux, uy = dx / span, dy / span
    for t in np.linspace(0.18, 0.82, 5):
        p = line.interpolate(float(t), normalized=True)
        hit = grass = False
        for side in (0.0, 1.1, -1.1):
            rgb = _naip_rgb(parsed, p.x - uy * side, p.y + ux * side)
            if rgb is None:
                continue
            if _drive_rgb(rgb):
                hit = True
            elif _lawn_rgb(rgb):
                grass = True
        n += 1
        if hit:
            concrete += 1
        elif grass:
            lawn += 1
    # Sample past the sidewalk so the curb itself is not mistaken for a driveway.
    mouth = line.interpolate(min(3.4, max(1.6, line.length * 0.45)))
    mouth_rgb = _naip_rgb(parsed, mouth.x, mouth.y)
    curb_cut = mouth_rgb is not None and _drive_rgb(mouth_rgb)
    if concrete >= 2 or (curb_cut and concrete >= 1):
        return True
    if n > 0 and lawn >= 3 and concrete == 0:
        return False
    return True


def seen_drives(parsed, buildings_union, town, world):
    """Garages where the aerial shows paving running from the street to a wall; the drive follows it."""
    import land
    surf = parsed["surfaces"]
    paved = np.isin(surf, (land.ASPHALT, land.CONCRETE, land.SOIL)) * np.where(surf == land.SOIL, 0.35, 1.0)
    house_drives.rings = []
    roads = [r for r in parsed["roads"] if r["kind"] in DRIVE and r["kind"] != "service" and not r.get("bridge")]
    if not roads or town is None or town.is_empty:
        return Polygon()
    tree = shapely.STRtree([r["geom"] for r in roads])
    others = shapely.STRtree([b["g"] for b in parsed["buildings"]])
    rim = shapely.STRtree(list(getattr(town.boundary.segmentize(8), "geoms", [town.boundary])))
    house = {"house", "detached", "residential", "bungalow", "semidetached_house", "yes", "", None}
    out = []
    for b in parsed["buildings"]:
        g = b["g"]
        if b.get("cls") not in house or not 60 < g.area < 900 or b.get("shop") or b.get("name"):
            continue
        g = b["g"] = shapely.geometry.polygon.orient(g, 1)
        c = np.array(g.exterior.coords)
        best = None
        for i, (p, q) in enumerate(zip(c[:-1], c[1:])):
            d = q - p
            L = float(np.hypot(*d))
            if L < 4.4:
                continue
            u = d / L
            n = np.array([u[1], -u[0]])
            m = (p + q) / 2
            ray = LineString([m + n * 0.3, m + n * 34])
            hit = [ray.intersection(roads[k]["geom"]).distance(Point(m)) for k in tree.query(ray, predicate="intersects")]
            if not hit:
                continue
            far = min(hit)
            for wide in (5.0, 3.0):
                if L < wide + 0.4:
                    continue
                for at in np.arange(wide / 2 + 0.2, L - wide / 2 - 0.1, 0.6):
                    o = p + u * at
                    s, t = np.meshgrid(np.arange(-wide / 2 + 0.4, wide / 2 - 0.3, 0.6), np.arange(0.9, far, 0.6))
                    x, z = o[0] + u[0] * s + n[0] * t, o[1] + u[1] * s + n[1] * t
                    a, e = ((x - grid.X0) / land.STEP).astype(int), ((z - grid.Z0) / land.STEP).astype(int)
                    if a.min() < 0 or e.min() < 0 or a.max() >= paved.shape[1] or e.max() >= paved.shape[0]:
                        continue
                    got = float(paved[e, a].mean())
                    score = got + (0.12 if wide > 4 else 0) - 0.003 * far
                    if got > 0.72 and (best is None or score > best[0]):
                        best = (score, i, at, L, o, n, u, wide, far)
        if best is None:
            continue
        _, i, at, L, o, n, u, wide, far = best
        strip = Polygon([o - u * wide / 2, o + u * wide / 2, o + u * wide / 2 + n * far, o - u * wide / 2 + n * far])
        near = shapely.union_all([b2 for b2 in (others.geometries[k] for k in others.query(strip)) if b2 is not g and b2.intersects(strip)])
        strip = strip.difference(town).difference(g).difference(near)
        strip = max(polys(strip), key=lambda s: s.area, default=None)
        if strip is None or strip.distance(town) > 0.6 or strip.distance(Point(*o)) > 1:
            continue
        # The front door goes on the longer side of the same wall.
        door = at - wide / 2 - 1.3 if at > L / 2 else at + wide / 2 + 1.3
        b["gw"], b["ga"], b["da"] = i, float(at), float(np.clip(door, 0.7, L - 0.7)) if 0.6 < door < L - 0.6 else -1.0
        b["gx"], b["gz"], b["gs"] = float(o[0]), float(o[1]), float(wide)
        house_drives.rings.append(strip)
        out.append(strip)
    print("drives seen", len(out))
    return unary_union(out).intersection(world) if out else Polygon()


def house_drives(parsed, buildings_union, town):
    """Short paved drives from house fronts to the curb."""
    roads = [r for r in parsed["roads"] if r["kind"] in DRIVE and r.get("service") != "driveway" and not r.get("bridge")]
    if not roads or town is None or town.is_empty:
        return Polygon()
    house = {"house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "yes"}
    parts = []
    for b in parsed.get("buildings") or []:
        g = b.get("g")
        if g is None or g.area > 900 or g.area < 36 or b.get("cls") not in house:
            continue
        g = shapely.geometry.polygon.orient(g, 1)
        front = min(roads, key=lambda r: g.exterior.distance(r["geom"]))
        if g.exterior.distance(front["geom"]) < 0.25 or g.exterior.distance(front["geom"]) > 36:
            continue
        coords = list(g.exterior.coords)
        pick = None
        for p0, p1 in zip(coords, coords[1:]):
            mx, mz = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
            ex, ez = p1[0] - p0[0], p1[1] - p0[1]
            el = (ex * ex + ez * ez) ** 0.5 or 1
            if el < 2.4:
                continue
            nx, nz = ez / el, -ex / el
            hit_pt = front["geom"].interpolate(front["geom"].project(Point(mx, mz)))
            fx, fz = hit_pt.x - mx, hit_pt.y - mz
            fl = (fx * fx + fz * fz) ** 0.5 or 1
            facing = (fx / fl) * nx + (fz / fl) * nz
            if facing < 0.12:
                continue
            score = facing * 8 + el * 0.15 - fl
            if pick is None or score > pick[0]:
                pick = (score, Point(mx, mz), hit_pt)
        if pick is None:
            for p0, p1 in zip(coords, coords[1:]):
                mx, mz = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
                el = ((p1[0] - p0[0]) ** 2 + (p1[1] - p0[1]) ** 2) ** 0.5
                if el < 2.4:
                    continue
                hit_pt = front["geom"].interpolate(front["geom"].project(Point(mx, mz)))
                fl = hit_pt.distance(Point(mx, mz))
                if fl < 1.2 or fl > 36:
                    continue
                score = el * 0.2 - fl
                if pick is None or score > pick[0]:
                    pick = (score, Point(mx, mz), hit_pt)
        if pick is None:
            continue
        edge, hit = pick[1], pick[2]
        # Aim the drive at a garage bay on the street wall, not the wall midpoint.
        coords_wall = None
        best_d = 1e9
        ring_coords = list(g.exterior.coords)
        for i, (p0, p1) in enumerate(zip(ring_coords, ring_coords[1:])):
            mx, mz = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
            d = (mx - edge.x) ** 2 + (mz - edge.y) ** 2
            if d < best_d:
                best_d = d
                coords_wall = (i, p0, p1)
        garage = None
        if coords_wall:
            i, p0, p1 = coords_wall
            el = ((p1[0] - p0[0]) ** 2 + (p1[1] - p0[1]) ** 2) ** 0.5 or 1
            garage_at = min(el - 2.2, max(2.2, el * 0.68))
            edge = Point(p0[0] + (p1[0] - p0[0]) * garage_at / el, p0[1] + (p1[1] - p0[1]) * garage_at / el)
            garage = (i, garage_at, min(el - 1.2, max(1.2, el * 0.28)), edge)
            hit = front["geom"].interpolate(front["geom"].project(edge))
        # The curb is the paved edge, including a cul-de-sac bulb.
        curb = town.boundary.interpolate(town.boundary.project(edge))
        for bx, bz, br in parsed.get("cul_bulbs") or []:
            dxb, dzb = edge.x - bx, edge.y - bz
            dist = (dxb * dxb + dzb * dzb) ** 0.5 or 1
            if br - 0.2 < dist < br + 42:
                bulb_curb = Point(bx + dxb / dist * br, bz + dzb / dist * br)
                if bulb_curb.distance(edge) <= curb.distance(edge) + 2.4:
                    curb = bulb_curb
        dx, dz = edge.x - curb.x, edge.y - curb.y
        L = (dx * dx + dz * dz) ** 0.5 or 1
        if L < 0.2:
            continue
        inner = Point(curb.x - dx / L * 0.7, curb.y - dz / L * 0.7)
        line = LineString([(inner.x, inner.y), (edge.x, edge.y)])
        drive_poly = line.buffer(1.45, cap_style=2, join_style=2).union(curb.buffer(1.7, 8))
        drive_poly = drive_poly.difference(g.buffer(-0.02))
        if drive_poly.is_empty or drive_poly.area < 2.5:
            continue
        mapped = [r for r in parsed.get("roads") or [] if r.get("service") == "driveway" and r.get("geom") is not None]
        if any(g.distance(r["geom"]) < 3.2 or line.distance(r["geom"]) < 2.2 for r in mapped):
            continue
        if not _drive_pavement(parsed, line):
            continue
        parts.append({"poly": drive_poly, "edge": edge, "curb": curb, "half": 1.45, "building": b, "garage": garage, "line": line})
    if not parts:
        house_drives.rings = []
        return Polygon()
    kept = []
    for item in parts:
        half = item["half"]
        part = item["line"].buffer(half, cap_style=2, join_style=2).union(item["curb"].buffer(half + 0.25, 8))
        for prev in kept:
            if part.intersection(prev["poly"]).area > 0.25:
                half = max(1.05, half - 0.22)
                part = item["line"].buffer(half, cap_style=2, join_style=2).union(item["curb"].buffer(half + 0.2, 8))
                if part.intersection(prev["poly"]).area > 0.35:
                    cut = part.difference(prev["poly"].buffer(0.12))
                    if not cut.is_empty and cut.distance(item["edge"]) < 1.8 and cut.distance(town) < 0.7:
                        part = cut
        if buildings_union is not None and not buildings_union.is_empty:
            part = part.difference(buildings_union.buffer(-0.04))
        if part.is_empty or part.distance(town) > 0.45:
            part = item["line"].buffer(1.15, cap_style=2, join_style=2)
            if buildings_union is not None and not buildings_union.is_empty:
                part = part.difference(buildings_union.buffer(-0.04))
        kept.append({"poly": part, "edge": item["edge"], "curb": item["curb"], "building": item.get("building"), "garage": item.get("garage"), "line": item.get("line")})
    house_drives.rings = []
    world = box(grid.X0 + 4, grid.Z0 + 4, grid.X1 - 4, grid.Z1 - 4)
    final = []
    for item in kept:
        part = item["poly"].intersection(world)
        pieces = [geom for geom in getattr(part, "geoms", [part]) if getattr(geom, "geom_type", "") == "Polygon" and geom.area > 1.2]
        touching = [geom for geom in pieces if geom.distance(town) <= 0.7 and geom.distance(item["edge"]) <= 1.8]
        if not touching and item.get("line") is not None:
            rebuilt = item["line"].buffer(1.15, cap_style=2, join_style=2).intersection(world)
            if buildings_union is not None and not buildings_union.is_empty:
                rebuilt = rebuilt.difference(buildings_union.buffer(-0.04))
            touching = [geom for geom in getattr(rebuilt, "geoms", [rebuilt]) if getattr(geom, "geom_type", "") == "Polygon" and geom.area > 1.2]
        kept_here = []
        for geom in touching:
            for prev in final:
                if geom.intersection(prev).area > 0.3:
                    cut = geom.difference(prev.buffer(0.1))
                    polys_cut = [g for g in getattr(cut, "geoms", [cut]) if getattr(g, "geom_type", "") == "Polygon" and g.area > 1.2]
                    geom = max(polys_cut, key=lambda g: g.area) if polys_cut else Polygon()
            if geom.is_empty or geom.area < 1.2 or geom.distance(town) > 0.55 or geom.distance(item["edge"]) > 1.6:
                rebuilt = item.get("line")
                if rebuilt is None:
                    continue
                geom = rebuilt.buffer(1.05, cap_style=2, join_style=2).intersection(world)
                if buildings_union is not None and not buildings_union.is_empty:
                    geom = geom.difference(buildings_union.buffer(-0.04))
                if geom.is_empty or geom.distance(town) > 0.55 or geom.distance(item["edge"]) > 1.6:
                    continue
            for piece in getattr(geom, "geoms", [geom]):
                if getattr(piece, "geom_type", "") != "Polygon" or piece.area < 1.2:
                    continue
                if piece.distance(town) > 0.55 or piece.distance(item["edge"]) > 1.6:
                    continue
                if any(piece.equals(prev) or piece.intersection(prev).area > 0.92 * min(piece.area, prev.area) for prev in final):
                    continue
                house_drives.rings.append(piece)
                final.append(piece)
                kept_here.append(piece)
        garage = item.get("garage")
        building = item.get("building")
        if garage and building and kept_here and min(g.distance(garage[3]) for g in kept_here) <= 1.3:
            building["gw"], building["ga"], building["da"] = garage[0], garage[1], garage[2]
            building["gx"], building["gz"] = float(garage[3].x), float(garage[3].y)
    return unary_union(final) if final else Polygon()


def road_grade(H, roads, town):
    """Pull the height grid toward a smoothed centre-line profile so grades stay continuous through junctions."""
    acc = H.copy()
    wsum = np.zeros_like(H)
    hsum = np.zeros_like(H)
    xs, zs = grid.mesh()
    for r in roads:
        if r["bridge"] or r["kind"] not in DRIVE:
            continue
        g = r["geom"]
        if g.length < 2:
            continue
        n = max(2, int(g.length / 4))
        pts = np.array([g.interpolate(i / n, normalized=True).coords[0] for i in range(n + 1)])
        ys = grid.sample(H, pts[:, 0], pts[:, 1])
        # Smooth the profile along the street.
        if len(ys) >= 5:
            k = np.ones(5) / 5
            ys = np.convolve(ys, k, mode="same")
            ys[0], ys[-1] = grid.sample(H, pts[0, 0], pts[0, 1]), grid.sample(H, pts[-1, 0], pts[-1, 1])
        sw = max(float(r.get("sidewalk_left") or 0), float(r.get("sidewalk_right") or 0), float(r.get("sidewalk") or 0), 1.4)
        rad = r["width"] / 2 + sw + 8.5
        for (x, z), y in zip(pts, ys):
            i0 = max(0, int((x - rad - grid.X0) / grid.STEP))
            i1 = min(H.shape[1] - 1, int((x + rad - grid.X0) / grid.STEP) + 1)
            j0 = max(0, int((z - rad - grid.Z0) / grid.STEP))
            j1 = min(H.shape[0] - 1, int((z + rad - grid.Z0) / grid.STEP) + 1)
            for j in range(j0, j1 + 1):
                for i in range(i0, i1 + 1):
                    d = np.hypot(grid.X0 + i * grid.STEP - x, grid.Z0 + j * grid.STEP - z)
                    if d <= rad:
                        w = 1 - d / rad
                        hsum[j, i] += y * w
                        wsum[j, i] += w
    m = wsum > 0.05
    acc[m] = hsum[m] / wsum[m]
    return ndi.gaussian_filter(acc, 0.7)
