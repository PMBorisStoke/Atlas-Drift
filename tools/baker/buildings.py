"""Footprints with one floor level, foundations into the slope, and roofs fitted to lidar."""
from __future__ import annotations

import json
import os
from multiprocessing import get_context

import numpy as np
import shapely
from scipy import ndimage as ndi
from shapely.geometry import LineString, Point, Polygon, box
from shapely.strtree import STRtree

import frame, grid
from osm import DRIVE


_split = None                                  # set just before the worker processes are forked


def _run_split(b):
    return _split(b)


def cut(g, ang, axis, at):
    ca, sa = np.cos(ang), np.sin(ang)
    d = np.array([ca, sa]) if axis == 0 else np.array([-sa, ca])
    e = np.array([-d[1], d[0]])
    c = d * at
    big = 2000
    half = Polygon([c - e * big, c + e * big, c + e * big + d * big, c - e * big + d * big])
    return g.difference(half), g.intersection(half)


def solid(g):
    return g.geom_type == "Polygon" and g.area > 14 and g.buffer(-1.1).area > 0.22 * g.area


def fit_all(parsed, H, P, out_dir):
    WORLD = box(grid.X0 + 8, grid.Z0 + 8, grid.X1 - 8, grid.Z1 - 8)
    B = []
    for b in parsed["buildings"]:
        g = shapely.simplify(b["g"].buffer(0), 0.12)
        if g.is_empty or not WORLD.contains(g.centroid):
            continue
        for q in getattr(g, "geoms", [g]):
            if q.geom_type != "Polygon" or q.area < 12:
                continue
            q = shapely.geometry.polygon.orient(q, 1)
            B.append(dict(g=q, id=b["id"], name=b.get("name"), cls=b.get("cls") or "",
                          h=b.get("h"), n=b.get("n"), rc=hex_colour(b.get("roof_colour") or b.get("colour")),
                          wc=hex_colour(b.get("wall_colour") or b.get("colour")),
                          roof_shape=b.get("roof_shape"), roof_height=b.get("roof_height"),
                          material=b.get("material"), architecture=b.get("architecture"),
                          gw=b.get("gw"), ga=b.get("ga"), da=b.get("da"), gx=b.get("gx"), gz=b.get("gz"), gs=b.get("gs"),
                          shop=1 if b.get("shop") or b.get("storefront") or b.get("amenity") in ("restaurant", "cafe", "bar", "fast_food", "bank", "pharmacy") else 0,
                          brand=b.get("brand"), amenity=b.get("amenity"), office=b.get("office"), cuisine=b.get("cuisine"),
                          roof_material=b.get("roof_material"), win=b.get("win"), storefront=b.get("storefront"), min_h=b.get("min_h"),
                          roof_levels=b.get("roof_levels")))
    tree = STRtree([b["g"] for b in B]) if B else None
    keep = []
    for i, b in enumerate(B):
        dup = False
        if tree is not None:
            for j in tree.query(b["g"]):
                if j != i and B[j]["g"].intersection(b["g"]).area > 0.5 * b["g"].area and (B[j]["g"].area, j) > (b["g"].area, i):
                    dup = True
                    break
        if not dup:
            keep.append(b)
    B = keep
    print(len(B), "buildings")

    pts = index_points(P)

    def points(g):
        if pts is None:
            return np.zeros((0, 5))
        x0, z0, x1, z1 = g.bounds
        a, b = np.searchsorted(pts["xs"], [np.floor(x0), np.floor(x1) + 1])
        q = pts["P"][a:b]
        return q[shapely.contains_xy(g, q[:, 0], q[:, 1])]

    def main_axis(g):
        c = np.array(g.exterior.coords)
        d = np.diff(c, axis=0)
        L = np.hypot(*d.T)
        a = np.arctan2(d[:, 1], d[:, 0]) * 4
        return np.arctan2((L * np.sin(a)).sum(), (L * np.cos(a)).sum()) / 4

    def fit(b):
        g = b["g"]
        ang = main_axis(g)
        ca, sa = np.cos(ang), np.sin(ang)
        R = np.array(g.exterior.coords)
        U = R @ [ca, sa]
        V = R @ [-sa, ca]
        u0, u1, v0, v1 = U.min(), U.max(), V.min(), V.max()
        base = float(grid.sample(H, R[:, 0], R[:, 1]).min())
        near = b.get("pts")
        inner = g.buffer(-0.35)
        q = points(inner) if near is None else near[shapely.contains_xy(inner, near[:, 0], near[:, 1])]
        q = q[q[:, 2] > base + 2] if len(q) else q
        # Trees over the roof: skip returns classified as vegetation when we have classes.
        if len(q) and q.shape[1] > 3:
            roofish = q[(q[:, 3] != 3) & (q[:, 3] != 4) & (q[:, 3] != 5)]
            if len(roofish) >= max(10, 0.2 * len(q)):
                q = roofish
            smooth = q[q[:, 4] < 0.35]
            if len(smooth) >= max(10, 0.2 * len(q)):
                q = smooth
            elif g.area < 400 and np.percentile(q[:, 2], 90) > base + 9:
                q = q[:0]                              # nothing but tree to be seen
        out = dict(a=ang, base=base)

        def typical():
            h = b["h"] or ((b["n"] or 0) * 3.1 + (b.get("roof_levels") or 0) * 1.6) or (3.2 if g.area < 60 else 6.5)
            retail = (b.get("cls") or "") in ("retail", "commercial", "supermarket") or b.get("shop") or b.get("storefront")
            if retail and (b.get("n") or 0) < 2 and not (b.get("h") and b["h"] >= 7):
                h = min(h, 5.7) if not b.get("h") else h
                if not b.get("h"):
                    h = 5.7
            if b.get("min_h"):
                h = h + b["min_h"] if not b["h"] or b["h"] <= b["min_h"] + 1.2 else h
            h = min(h, 9) if g.area < 400 and not b["n"] and not b["h"] else h
            shape = (b.get("roof_shape") or "").lower()
            house = b.get("cls") in ("house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "yes", None) and g.area < 700 and h < 12 and (b.get("n") or 0) < 3
            town = (not house) and (g.area > 220 or (b["n"] or 0) >= 3 or h >= 8.4 or b["cls"] in ("commercial", "retail", "apartments", "industrial", "school", "church", "office", "hotel"))
            span = max(4.0, min(u1 - u0, v1 - v0))
            rise = b.get("roof_height") or max(1.4, min(2.8, span * 0.28))
            ax = 0 if u1 - u0 > v1 - v0 else 1
            tagged_flat = bool(b.get("roof_tagged")) and shape in ("flat", "skillion")
            if tagged_flat or (not house and (shape in ("flat", "skillion") or (not shape and town) or (town and shape in ("hip", "hipped", "pyramidal", "gable", "gabled")))):
                out.update(dict(t="flat" if shape != "skillion" else "shed", e=base + h, r=base + h + (rise if shape == "skillion" else 0), ax=ax))
            elif shape in ("hip", "hipped", "pyramidal", "half_hipped"):
                out.update(dict(t="hip", ax=ax, m=0.5, e=base + max(2.4, h - rise), r=base + h))
            elif shape in ("gabled", "gable", "gambrel", "mansard", "round", "saltbox"):
                out.update(dict(t="gable", ax=ax, m=0.35 if shape == "saltbox" else 0.5, e=base + max(2.4, h - rise), r=base + h))
            else:
                hip = 32 < frame.LAT0 < 36.8 and frame.LON0 < -114
                out.update(dict(t="flat", e=base + h, r=base + h) if town else dict(t="hip" if hip else "gable", ax=ax, m=0.5, e=base + h, r=base + h + rise))
            out["lidar"] = 0
            return out

        if len(q) < 12:
            out |= typical()
            house = b.get("cls") in ("house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "yes", None) and g.area < 700 and (b.get("n") or 0) < 3 and (out.get("e", base) - base) < 9.2
            tagged_flat = bool(b.get("roof_tagged")) and str(b.get("roof_shape") or "").lower() in ("flat", "skillion")
            if house and not tagged_flat and out.get("t") in ("flat", "shed"):
                rise = 2.1
                out.update(dict(t="gable", m=0.5, e=base + max(2.6, (out.get("e") or base + 3) - rise), r=base + max(4.8, (out.get("e") or base + 3))))
            if house and not tagged_flat:
                out["r"] = float(max(out.get("r") or 0, (out.get("e") or base + 2.6) + 1.6))
            return out
        if len(q) > 500:
            q = q[:: len(q) // 400]
        u, v, h = q[:, 0] * ca + q[:, 1] * sa, -q[:, 0] * sa + q[:, 1] * ca, q[:, 2]
        best = None

        def score(pred, cost):
            return np.minimum(np.abs(h - pred), 1.2).mean() + cost

        def lad(A):
            w = np.ones(len(h))
            for _ in range(5):
                c = np.linalg.lstsq(A * w[:, None], h * w, rcond=None)[0]
                w = 1 / np.sqrt(np.maximum(np.abs(h - A @ c), 0.06))
            return c

        med = np.median(h)
        best = (score(med, 0), dict(t="flat", e=med, r=med))
        for ax, (t, t0, t1, o, o0, o1) in enumerate([(v, v0, v1, u, u0, u1), (u, u0, u1, v, v0, v1)]):
            w = t1 - t0
            L = o1 - o0
            c = lad(np.column_stack([np.ones_like(t), t - t0]))
            s = score(c[0] + c[1] * (t - t0), 0.035)
            if s < best[0] and abs(c[1]) > 0.02 and abs(c[1]) * w < 7 and abs(c[1]) < 1.2:
                best = (s, dict(t="shed", ax=ax, e=c[0], r=c[0] + c[1] * w))
            for m in (0.3, 0.4, 0.5, 0.6, 0.7):
                f = np.where(t < t0 + m * w, (t - t0) / (m * w), (t1 - t) / ((1 - m) * w))
                c = lad(np.column_stack([np.ones_like(t), f]))
                if c[1] < 0.5:
                    continue
                s = score(c[0] + c[1] * f, 0.05 + 0.01 * (m != 0.5))
                if s < best[0]:
                    best = (s, dict(t="gable", ax=ax, m=m, e=c[0], r=c[0] + c[1]))
                if m == 0.5 and L > w * 0.9:
                    f2 = np.minimum(f, np.minimum(o - o0, o1 - o) / (w / 2))
                    c = lad(np.column_stack([np.ones_like(t), f2]))
                    s = score(c[0] + c[1] * f2, 0.06)
                    if c[1] > 0.5 and s < best[0]:
                        best = (s, dict(t="hip", ax=ax, m=m, e=c[0], r=c[0] + c[1]))
        s, d = best
        if (g.area < 260 and s > 0.35 or g.area < 1000 and s > 0.85) and max(d["e"], d["r"]) > base + 12:
            return typical()
        d["e"] = float(max(d["e"], base + 2.2))
        d["r"] = float(max(d["r"], base + 2.2))
        # The survey saw this roof, so its form and height stand; type and tags only guess where it did not.
        out |= d
        out["lidar"] = max(0.01, round(float(s), 2))
        return out

    def split(b, depth=0):
        """A building with wings or a stepped roof is cut along its own axes wherever two simpler roofs fit clearly better."""
        f = fit(b)
        whole = b | f
        if depth >= 4 or b.get("min_h") or not f["lidar"] or f["lidar"] < 0.24 or b["g"].area < 45:
            return [whole]
        # Candidate cuts only need this building's own points, and not all of a big one's.
        near = points(b["g"])
        near = near[:: max(1, len(near) // 3000)]
        R = np.array(b["g"].exterior.coords)
        best = (f["lidar"] - (0.05 if depth else 0.06), None)
        lines = []
        for axis, d in enumerate(([np.cos(f["a"]), np.sin(f["a"])], [-np.sin(f["a"]), np.cos(f["a"])])):
            t = R @ d
            lines += [(axis, x) for x in np.arange(t.min() + 2, t.max() - 2, max(1.0, np.ptp(t) / 22))]
            lines += [(axis, x) for x in np.unique(np.round(t, 1)) if t.min() + 2 < x < t.max() - 2]
        for axis, x in lines:
            parts = cut(b["g"], f["a"], axis, x)
            if not all(solid(q) for q in parts):
                continue
            fs = [fit(b | {"g": q, "pts": near}) for q in parts]
            if not all(k["lidar"] for k in fs):
                continue
            w = np.array([q.area for q in parts])
            got = (w * [k["lidar"] for k in fs]).sum() / w.sum()
            if got < best[0]:
                best = (got, parts)
        if best[1] is None:
            return [whole]
        return [r for q in best[1] for r in split(b | {"g": shapely.geometry.polygon.orient(q.buffer(0), 1)}, depth + 1)]

    global _split
    _split = split
    with get_context("fork").Pool(min(4, os.cpu_count() or 1)) as pool:
        whole_b = B
        B = []
        for src, parts in zip(whole_b, pool.map(_run_split, whole_b, chunksize=4)):
            if src.get("gx") is not None and len(parts) > 1:     # the driveway meets one wing only
                at = Point(float(src["gx"]), float(src["gz"]))
                own = min(parts, key=lambda q: q["g"].exterior.distance(at))
                for q in parts:
                    if q is not own:
                        q["gw"] = q["ga"] = q["da"] = q["gx"] = q["gz"] = None
            B.extend(parts)
    print(len(B), "roof parts")
    if parsed.get("aerial"):
        import look
        look.part_roofs(B, *parsed["aerial"])

    for b in B:
        if b.get("lidar"):
            continue
        retail = (b.get("cls") or "") in ("retail", "commercial", "supermarket") or b.get("shop") or b.get("storefront")
        rise = float(b.get("e") or b["base"]) - float(b["base"])
        if retail and (b.get("n") or 0) < 2 and not (b.get("h") and b["h"] >= 7) and rise >= 7:
            b["t"] = "flat"
            b["e"] = float(b["base"] + 5.7)
            b["r"] = float(b["e"])

    roads = [r["geom"] for r in parsed["roads"] if r["kind"] in DRIVE or r["kind"] in ("residential", "unclassified", "tertiary", "secondary", "primary")]
    lots = [g for g in parsed.get("lots") or [] if g is not None and not g.is_empty]
    rt = STRtree(roads) if roads else None
    lt = STRtree(lots) if lots else None
    tree = STRtree([b["g"] for b in B]) if B else None

    def roof_at(b, x, z):
        ca, sa = np.cos(b["a"]), np.sin(b["a"])
        R = np.array(b["g"].exterior.coords)
        U = R @ [ca, sa]
        V = R @ [-sa, ca]
        u, v = x * ca + z * sa, -x * sa + z * ca
        t, T0, o, O0 = (v, V, u, U) if b.get("ax", 0) == 0 else (u, U, v, V)
        if b["t"] == "flat":
            return np.full(np.shape(x), b["e"])
        t0, w = T0.min(), np.ptp(T0)
        if b["t"] == "shed":
            return b["e"] + (b["r"] - b["e"]) * (t - t0) / max(w, 0.1)
        f = np.where(t < t0 + b["m"] * w, (t - t0) / (b["m"] * w), (t0 + w - t) / ((1 - b["m"]) * w))
        if b["t"] == "hip":
            f = np.minimum(f, np.minimum(o - O0.min(), O0.max() - o) / (w / 2))
        return b["e"] + (b["r"] - b["e"]) * f

    for b in B:
        c = np.array(b["g"].exterior.coords)
        E = []
        for p, q in zip(c[:-1], c[1:]):
            d = q - p
            L = np.hypot(*d)
            if L < 0.05:
                E.append([0, 0])
                continue
            n = np.array([d[1], -d[0]]) / L
            hid = []
            for t in (0.12, 0.5, 0.88):
                m = p + d * t + n * 0.55
                hs = [float(roof_at(B[j], m[0], m[1])) for j in (tree.query(Point(m)) if tree is not None else []) if B[j] is not b and B[j]["g"].contains(Point(m))]
                hid.append(max(hs) if hs else None)
            known = [v for v in hid if v is not None]
            # 0 means "no neighbour" only while eaves sit above zero. Store a value at or below the base otherwise.
            # A neighbour that covers only part of the edge must not clip the whole wall: the exposed
            # remainder would float as a band and read as a beam into the sky.
            party = float(np.median(known)) if known and len(known) == len(hid) else float(min(0.0, b["base"] - 1))
            m = (p + q) / 2
            ray = LineString([m + n * 0.6, m + n * 28])
            road = [r for r in (rt.query(ray) if rt is not None else []) if roads[r].intersects(ray)]
            lot_hit = [j for j in (lt.query(ray) if lt is not None else []) if lots[j].intersects(ray)]
            dist_r = min((LineString([m, m + n * 28]).intersection(roads[r]).distance(Point(m)) for r in road), default=99)
            dist_l = min((lots[j].distance(Point(m)) for j in lot_hit), default=99)
            dist = min(dist_r, dist_l)
            faces = (road or lot_hit) and dist < 28
            blocked = any(B[j] is not b and B[j]["g"].intersects(LineString([m + n * 1.2, m + n * min(dist, 28)])) for j in tree.query(ray)) if faces and tree is not None else True
            E.append([1 if faces and not blocked else 0, round(party, 2)])
        b["edges"] = E

    def land(p, q):
        d = q - p
        L = np.hypot(*d)
        n = np.array([d[1], -d[0]]) / max(L, 0.01)
        t = np.linspace(0.04, 0.96, max(3, int(L / 1.5)))[:, None]
        m = p + d * t + n * 0.5
        return grid.sample(H, m[:, 0], m[:, 1])

    whole = {}
    for b in B:
        c = np.array(b["g"].exterior.coords)
        b["land"] = [land(p, q) for p, q in zip(c[:-1], c[1:])]
        # Lowest ground under the footprint and a 1.5 m skirt, so walls never float on a slope.
        xs = np.linspace(b["g"].bounds[0], b["g"].bounds[2], max(3, int((b["g"].bounds[2] - b["g"].bounds[0]) / 1.5)))
        zs = np.linspace(b["g"].bounds[1], b["g"].bounds[3], max(3, int((b["g"].bounds[3] - b["g"].bounds[1]) / 1.5)))
        xx, zz = np.meshgrid(xs, zs)
        inside = shapely.contains_xy(b["g"].buffer(1.2), xx, zz)
        if inside.any():
            b["base"] = float(min(b["base"], grid.sample(H, xx[inside], zz[inside]).min()))
        for (front, party), l, p, q in zip(b["edges"], b["land"], c[:-1], c[1:]):
            if party < b["base"] + 1:
                whole.setdefault(b["id"], []).append((np.hypot(*(q - p)), front, float(l.mean()), float(l.max())))
    for b in B:
        w = whole.get(b["id"]) or [(1, 0, b["base"], b["base"])]
        f = [e for e in w if e[1]] or w
        L = np.array([e[0] for e in f])
        g = float((L * [e[2] for e in f]).sum() / L.sum())
        # One floor for the whole building, never floating more than a short step above the lowest corner.
        b["floor"] = min(max(g, b["base"]), b["base"] + 3.2, b["e"] - 2.1)

    kept = []
    for b in B:
        c = np.array(b["g"].exterior.coords)
        L = np.hypot(*np.diff(c, axis=0).T)
        k = np.array([e[1] < b["base"] + 1 for e in b["edges"]])
        need = float((L[k] * [l.mean() for l, o in zip(b["land"], k) if o]).sum() / L[k].sum()) + 2.1 - b["e"] if k.any() and L[k].sum() > 1 else 0
        if need > 1.8 and not str(b["id"]).startswith("w"):
            continue
        if need > 0:
            b["e"] += need
            b["r"] += need
        b["floor"] = min(b["floor"], b["e"] - 2.1)
        kept.append(b)
    B = kept
    # Party walls were measured before buried shells were dropped. Recompute them on the
    # buildings that remain, otherwise a clipped wall can float where its neighbour vanished.
    tree = STRtree([b["g"] for b in B]) if B else None
    for b in B:
        c = np.array(b["g"].exterior.coords)
        E = []
        for p, q in zip(c[:-1], c[1:]):
            d = q - p
            L = np.hypot(*d)
            if L < 0.05:
                E.append([0, 0])
                continue
            n = np.array([d[1], -d[0]]) / L
            hid = []
            for t in (0.12, 0.5, 0.88):
                m = p + d * t + n * 0.55
                hs = [float(roof_at(B[j], m[0], m[1])) for j in (tree.query(Point(m)) if tree is not None else []) if B[j] is not b and B[j]["g"].contains(Point(m))]
                hid.append(max(hs) if hs else None)
            known = [v for v in hid if v is not None]
            party = float(np.median(known)) if known and len(known) == len(hid) else float(min(0.0, b["base"] - 1))
            m = (p + q) / 2
            ray = LineString([m + n * 0.6, m + n * 28])
            road = [r for r in (rt.query(ray) if rt is not None else []) if roads[r].intersects(ray)]
            lot_hit = [j for j in (lt.query(ray) if lt is not None else []) if lots[j].intersects(ray)]
            dist_r = min((LineString([m, m + n * 28]).intersection(roads[r]).distance(Point(m)) for r in road), default=99)
            dist_l = min((lots[j].distance(Point(m)) for j in lot_hit), default=99)
            dist = min(dist_r, dist_l)
            faces = (road or lot_hit) and dist < 28
            blocked = any(B[j] is not b and B[j]["g"].intersects(LineString([m + n * 1.2, m + n * min(dist, 28)])) for j in tree.query(ray)) if faces and tree is not None else True
            E.append([1 if faces and not blocked else 0, round(party, 2)])
        b["edges"] = E

    out = []
    for b in B:
        c = np.array(b["g"].exterior.coords)[:-1]
        o = dict(id=str(b["id"]), p=np.round(c * 100).astype(int).ravel().tolist(), y=round(b["base"], 2), t=b["t"],
                 a=round(float(b["a"]), 4), e=round(b["e"], 2), r=round(b["r"], 2), g=round(b["floor"], 2),
                 f=[v for e, l in zip(b["edges"], b["land"]) for v in (e[0], round(e[1], 1), round(float(l.max()), 1))])
        holes = []
        for inn in b["g"].interiors:
            ring = shapely.geometry.polygon.orient(Polygon(inn), -1)
            hc = np.array(ring.exterior.coords)[:-1]
            if len(hc) < 3:
                continue
            holes.append(np.round(hc * 100).astype(int).ravel().tolist())
            for p, q in zip(hc, np.vstack([hc[1:], hc[:1]])):
                d = q - p
                L = np.hypot(*d) or 1
                nrm = np.array([d[1], -d[0]]) / L
                m = (p + q) / 2 + nrm * 0.4
                gnd = float(grid.sample(H, m[0], m[1]))
                o["f"].extend([0, round(float(min(0.0, b["base"] - 1)), 1), round(gnd, 1)])
        if holes:
            o["h"] = holes
        for k in ("ax", "m", "n", "name", "rc", "wc", "brand", "amenity", "office", "cuisine"):
            if b.get(k) is not None:
                o[k] = b[k]
        if b.get("material"):
            o["mat"] = str(b["material"])
        if b.get("roof_material"):
            o["rm"] = str(b["roof_material"])
        if b.get("win"):
            o["win"] = str(b["win"])
        if b.get("min_h"):
            o["mh"] = round(float(b["min_h"]), 2)
            o["g"] = round(b["floor"] + float(b["min_h"]), 2)
        if b.get("shop") or b.get("storefront"):
            o["shop"] = 1
            o["sf"] = 1
        if b["cls"]:
            o["c"] = b["cls"]
        if b.get("gx") is not None:
            gw, ga, da, gx, gz = snap_garage(c, float(b["gx"]), float(b["gz"]), b.get("da"))
            o["gw"] = gw
            o["ga"] = round(ga, 2)
            o["da"] = round(da, 2)
            if b.get("gs"):
                o["gs"] = b["gs"]
            o["gx"] = round(gx, 2)
            o["gz"] = round(gz, 2)
        if b.get("roof_tagged") and str(b.get("roof_shape") or "").lower() in ("flat", "skillion"):
            o["rf"] = 1
        house = (b.get("cls") or "yes") in ("house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "yes") and b["g"].area < 700 and (b.get("n") or 0) < 3 and (o["e"] - o["y"]) < 9.2
        if house and not o.get("rf") and not b.get("lidar"):
            if o.get("t") in ("flat", "shed"):
                o["t"] = "gable"
            o["r"] = round(max(float(o["r"]), float(o["e"]) + 1.6), 2)
        out.append(o)
    if parsed.get("surfaces") is not None:
        front_doors(out)
    open(f"{out_dir}/buildings.json", "w").write("[\n" + ",\n".join(json.dumps(o, separators=(",", ":")) for o in out) + "\n]")
    print("kept", len(out), "lidar-fitted", sum(1 for b in B if b.get("lidar")))
    return out


def front_doors(out):
    """One front door per house: beside the garage where there is room, otherwise on the longest street wall."""
    homes = {}
    for o in out:
        if (o.get("c") or "yes") in ("house", "detached", "residential", "bungalow", "semidetached_house", "yes") and not o.get("shop") or o.get("c") == "apartments" and o["e"] - o["g"] < 6.5:
            homes.setdefault(o["id"], []).append(o)
    for parts in homes.values():
        best = None
        for o in parts:
            c = np.array(o["p"]).reshape(-1, 2) / 100
            o["dw"] = -1
            for i in range(len(c)):
                L = float(np.hypot(*(c[(i + 1) % len(c)] - c[i])))
                if o["f"][i * 3] != 1 or L < 1.7 or o["f"][i * 3 + 1] > o["y"] + 1:
                    continue
                spans = [(0.0, L)]
                if o.get("gw") == i:
                    w = (o.get("gs") or 3) / 2 + 0.25
                    spans = [(0.0, o["ga"] - w), (o["ga"] + w, L)]
                for a, b in spans:
                    if b - a < 1.5:
                        continue
                    # Beside a garage the door sits close to it; on a wall of its own, off the middle.
                    at = a + 0.95 if a > 0 else b - 0.95 if b < L else a + (b - a) * (0.36 if L > 4 else 0.5)
                    score = min(b - a, 9)
                    if best is None or score > best[0]:
                        best = (score, o, i, at)
        if best:
            best[1]["dw"], best[1]["da"] = best[2], round(best[3], 2)


def snap_garage(ring, gx, gz, door_at):
    """Place the garage on the exported wall nearest the driveway attachment."""
    best = None
    n = len(ring)
    for i in range(n):
        p, q = ring[i], ring[(i + 1) % n]
        dx, dz = float(q[0] - p[0]), float(q[1] - p[1])
        length = (dx * dx + dz * dz) ** 0.5 or 1.0
        t = max(0.0, min(1.0, ((gx - p[0]) * dx + (gz - p[1]) * dz) / (length * length)))
        px, pz = float(p[0] + dx * t), float(p[1] + dz * t)
        dist = ((gx - px) ** 2 + (gz - pz) ** 2) ** 0.5
        if best is None or dist < best[0]:
            best = (dist, i, length, t * length, px, pz)
    _, wall, length, garage_at, px, pz = best
    garage_at = min(length - 1.2, max(1.2, garage_at))
    door = float(door_at) if door_at is not None else min(length - 1.2, max(1.2, length * 0.28))
    door = min(length - 1.1, max(1.1, door))
    if abs(door - garage_at) < 1.5:
        door = min(length - 1.1, max(1.1, garage_at - 2.4 if garage_at > length * 0.5 else garage_at + 2.4))
    return wall, garage_at, door, px, pz


def roughness(P):
    """How sharply the highest surface bends around each point. A roof is made of planes, a tree crown is not."""
    x0, z0 = np.floor(P[:, 0].min()), np.floor(P[:, 1].min())
    i, j = (P[:, 1] - z0).astype(int), (P[:, 0] - x0).astype(int)
    a = np.full((i.max() + 1, j.max() + 1), -np.inf)
    np.maximum.at(a, (i, j), P[:, 2])
    gap = ~np.isfinite(a)
    if gap.any():
        a = a[tuple(ndi.distance_transform_edt(gap, return_distances=False, return_indices=True))]
    bend = np.zeros_like(a)
    bend[1:-1] = np.abs(a[2:] + a[:-2] - 2 * a[1:-1])
    bend[:, 1:-1] = np.maximum(bend[:, 1:-1], np.abs(a[:, 2:] + a[:, :-2] - 2 * a[:, 1:-1]))
    return ndi.median_filter(bend, 3)[i, j]


def index_points(P):
    if P is None or len(P) == 0:
        return None
    P = np.column_stack([P[:, :4], roughness(P)])
    order = np.lexsort((P[:, 1], np.floor(P[:, 0])))
    P = P[order]
    return {"P": P, "xs": np.floor(P[:, 0])}


def hex_colour(c):
    if not c:
        return None
    named = {"red": "8a3a32", "brown": "6b4a32", "grey": "8a8a86", "gray": "8a8a86", "white": "d8d4cc",
             "black": "2a2a2a", "green": "4a6a48", "blue": "3a4a6a", "beige": "cbbfa8", "tan": "c4b496",
             "cream": "e4d8c0", "yellow": "d2c07a", "orange": "c4783a", "pink": "c48a8a", "silver": "b0b0aa"}
    s = str(c).strip().lower()
    if s in named:
        return named[s]
    if s.startswith("#") and len(s) == 7:
        return s[1:]
    if len(s) == 6 and all(ch in "0123456789abcdef" for ch in s):
        return s
    return None
