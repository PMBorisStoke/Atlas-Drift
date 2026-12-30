"""Canopy trees from lidar, kept off streets and buildings. Ground colour from land cover, not photos."""
from __future__ import annotations

import numpy as np
import shapely
from rasterio.features import rasterize
from affine import Affine
from scipy import ndimage as ndi
from shapely.geometry import Polygon

import grid


def bake(H, P, buildings, parsed, town, out_dir, cache=None, bbox=None, lat=0.0, lon=0.0):
    gx, gz = np.meshgrid(np.arange(grid.X0, grid.X1), np.arange(grid.Z0, grid.Z1))
    if P is not None and len(P):
        dsm = np.full(gx.shape, -1e9, np.float32)
        # Highest return that is not a building, water, or noise.
        veg = P[~np.isin(P[:, 3], (6, 7, 9, 17, 18))] if P.shape[1] > 3 else P
        ix = np.clip(np.round(veg[:, 0] - grid.X0).astype(int), 0, gx.shape[1] - 1)
        iz = np.clip(np.round(veg[:, 1] - grid.Z0).astype(int), 0, gx.shape[0] - 1)
        np.maximum.at(dsm, (iz, ix), veg[:, 2])
        ground = grid.sample(H, gx, gz)
        h = np.where(dsm > -1e8, dsm - ground, 0)
    else:
        h = np.zeros(gx.shape, np.float32)

    polys = [Polygon(np.array(b["p"]).reshape(-1, 2) / 100).buffer(0) for b in buildings]
    bpoly = shapely.unary_union(polys) if polys else None
    tr = Affine(1, 0, grid.X0 - 0.5, 0, 1, grid.Z0 - 0.5)
    mask = rasterize([(p.buffer(3.4 if parsed.get("veg") is None else 1.6), 1) for p in polys], h.shape, transform=tr).astype(bool) if polys else np.zeros(h.shape, bool)
    if town is not None and not town.is_empty:
        shapely.prepare(town)
        mask |= shapely.contains_xy(town.buffer(0.15 if parsed.get("veg") is not None else 1.2), gx, gz)
    paths = [r["geom"].buffer(max(2.2, (r.get("width") or 1.6) / 2 + 2.0) if parsed.get("veg") is None else (r.get("width") or 1.6) / 2) for r in parsed.get("roads") or [] if r.get("kind") in ("path", "footway", "cycleway", "bridleway", "steps") or r.get("boardwalk")]
    if paths:
        walk = shapely.unary_union(paths)
        shapely.prepare(walk)
        mask |= shapely.contains_xy(walk, gx, gz)
    for lm in parsed.get("landmarks") or []:
        keep = 11.0 if lm.get("kind") == "fountain" else 4.2 if lm.get("kind") in ("statue", "sculpture", "monument", "memorial") else 2.4
        mask |= (gx - lm["x"]) ** 2 + (gz - lm["z"]) ** 2 < keep ** 2
    Hs = grid.sample(H, gx, gz)
    slope = np.hypot(*np.gradient(Hs, 2.0))
    mask |= slope > 0.28
    mask |= np.abs(np.roll(Hs, 6, 0) - np.roll(Hs, -6, 0)) > 6
    mask |= np.abs(np.roll(Hs, 6, 1) - np.roll(Hs, -6, 1)) > 6
    h[mask] = 0
    h = np.clip(h, 0, 45)
    med = ndi.median_filter(h, 3)
    solid = ndi.uniform_filter((h > 2).astype(np.float32), 5)
    h = np.where((h > med + 6) & (solid < 0.3), med, h)
    sm = ndi.gaussian_filter(h, 0.8)
    trees, taken = [], np.zeros(h.shape, bool)
    pk = (sm == ndi.maximum_filter(sm, 5)) & (sm > 3.2) & (solid > 0.28)
    r, c = np.where(pk)
    o = np.argsort(-sm[r, c])
    r, c = r[o], c[o]
    yy, xx = np.mgrid[-7:8, -7:8]
    dd = np.hypot(xx, yy)
    for j, i in zip(r, c):
        if taken[j, i]:
            continue
        ht = float(h[max(0, j - 1):j + 2, max(0, i - 1):i + 2].max())
        x, z = grid.X0 + i, grid.Z0 + j
        y0, y1, x0, x1 = max(0, j - 7), min(h.shape[0], j + 8), max(0, i - 7), min(h.shape[1], i + 8)
        win = h[y0:y1, x0:x1]
        d = dd[y0 - j + 7:y1 - j + 7, x0 - i + 7:x1 - i + 7]
        rad = 1.2
        for q in (2, 3, 4, 5, 6, 7):
            ringm = (d > q - 0.7) & (d <= q + 0.3)
            if ringm.any() and np.median(win[ringm]) > 0.38 * ht:
                rad = q + 0.2
            else:
                break
        green = leafy(parsed, x, z)
        # With the aerial to tell trees from everything else, the survey's own crown size stands.
        rad = min(rad, 0.2 * ht + 1.6, 3.6) if green is None else min(rad, 0.5 * ht + 0.8, 7.2)
        palm = palm_region(lat, lon) and green is not None and ht > 5.5 and rad < 0.13 * ht + 1.2 and green > 0.08
        ht = min(ht, 24 if palm or green is not None else 16)
        if palm:
            rad = min(max(rad, 1.6), 2.3)
        if rad < 1.5 and ht > 9 and not palm:
            continue
        if green is not None and green < 0.02:
            continue                                                  # a lamp post, a sign, a lorry
        taken[y0:y1, x0:x1] |= d < max(1.8, rad * 0.82)
        kind = 1 if ht > 8 and rad < 0.18 * ht + 1.2 else 0
        if southwest(lat, lon):
            kind = 3
            ht = 3.4 + min(3.4, ht * 0.28)
            rad = max(2.0, min(3.6, rad * 0.85 + 0.8))
        elif palm_region(lat, lon):
            kind = (2 if palm else 4) if green is not None else 2 if (abs(int(x * 5 + z * 3)) % 10) < 3 else 4
        elif warm_broadleaf(lat, lon):
            kind = 4 if kind == 0 or (abs(int(x + z)) % 5) else 0
        elif kind == 1 and bpoly is not None and not bpoly.is_empty and bpoly.distance(shapely.Point(x, z)) < 90:
            kind = 4 if warm_broadleaf(lat, lon) or palm_region(lat, lon) else 0
        elif kind == 1 and not forest_town(lat, lon):
            kind = 0
        trees.append((x, z, min(ht, 24), max(rad, 0.2 * min(ht, 22) + 1.2) if green is None else max(rad, 1.2), kind))
    for x, z, species, leaf in parsed.get("trees") or []:
        if town is not None and not town.is_empty and town.buffer(1.2).contains(shapely.Point(x, z)):
            continue
        if any(r.get("kind") in ("path", "footway", "cycleway", "bridleway", "steps") and r["geom"].distance(shapely.Point(x, z)) < 3.2 for r in parsed.get("roads") or []):
            continue
        if any((lm["x"] - x) ** 2 + (lm["z"] - z) ** 2 < (11.0 if lm.get("kind") == "fountain" else 4.2 if lm.get("kind") in ("statue", "sculpture", "monument", "memorial") else 2.4) ** 2 for lm in parsed.get("landmarks") or []):
            continue
        ht, rad = (5.4, 2.4) if southwest(lat, lon) else (8.0, 3.0)
        kind = species_kind(species, leaf, lat, lon, x, z)
        if bpoly is not None and not bpoly.is_empty and bpoly.distance(shapely.Point(x, z)) < rad + 0.35:
            continue
        trees.append((x, z, ht, rad, kind))
    if cache and bbox and len(trees) < 40:
        extra = canopy_trees(cache, bbox, H, buildings, town, lat, lon)
        trees.extend(extra)
    kept = []
    for x, z, ht, rad, kind in trees:
        if bpoly is not None and not bpoly.is_empty:
            room = bpoly.distance(shapely.Point(x, z)) - 0.35
            if room < (rad if parsed.get("veg") is None else 1.1):
                continue
            rad = min(rad, max(room, 1.3))
        kept.append((x, z, ht, rad, kind))
    trees = kept
    A = np.array(trees) if trees else np.zeros((0, 5))
    print(len(A), "trees")

    rows, cols = H.shape
    col = np.zeros((rows, cols, 3))
    col[:] = (92, 118, 62)  # default lawn
    yy, xx = np.mgrid[0:rows, 0:cols]
    grit = ((xx * 13 + yy * 7) % 17) / 17
    col[grit > 0.78] = (138, 124, 86)
    col[(grit > 0.62) & (grit <= 0.78)] = (124, 112, 78)
    xs, zs = grid.mesh()
    if cache and bbox:
        try:
            import look as appearance
            tint = appearance.ground_tint(cache, *bbox, xs, zs)
            if tint is not None:
                col[:] = tint
        except Exception as e:
            print("ground tint skipped:", e)
    surf = parsed.get("surfaces")
    if surf is not None:
        import land
        i = np.clip(((xs - grid.X0) / land.STEP).astype(int), 0, surf.shape[1] - 1)
        j = np.clip(((zs - grid.Z0) / land.STEP).astype(int), 0, surf.shape[0] - 1)
        for c, rgb in ((land.SOIL, (158, 134, 96)), (land.GREEN, (92, 122, 58)), (land.ASPHALT, (112, 112, 108)), (land.CONCRETE, (160, 154, 142))):
            m = surf[j, i] == c
            col[m] = col[m] * 0.25 + np.array(rgb) * 0.75
    lawn = np.zeros(col.shape[:2], bool) if surf is not None else np.all(np.abs(col - (92, 118, 62)) < 28, axis=2) | (col[:, :, 1] > col[:, :, 0] + 4)
    col[lawn & (grit > 0.78)] = col[lawn & (grit > 0.78)] * 0.25 + np.array((168, 146, 104)) * 0.75
    col[lawn & (grit > 0.58) & (grit <= 0.78)] = col[lawn & (grit > 0.58) & (grit <= 0.78)] * 0.3 + np.array((142, 116, 76)) * 0.7
    col[lawn & (grit > 0.4) & (grit <= 0.58)] = col[lawn & (grit > 0.4) & (grit <= 0.58)] * 0.45 + np.array((112, 122, 70)) * 0.55
    if surf is None and bpoly is not None and not bpoly.is_empty:
        shapely.prepare(bpoly)
        if col.shape[:2] == gx.shape:
            yard_x, yard_z = gx, gz
        else:
            yard_z, yard_x = np.meshgrid(
                np.linspace(grid.Z0, grid.Z1, col.shape[0]),
                np.linspace(grid.X0, grid.X1, col.shape[1]),
                indexing="ij",
            )
        yard = shapely.contains_xy(bpoly.buffer(16), yard_x, yard_z) & ~shapely.contains_xy(bpoly.buffer(1.2), yard_x, yard_z)
        grit2 = ((xx * 29 + yy * 17) % 23) / 23
        col[yard & (grit2 > 0.82)] = (186, 164, 118)
        col[yard & (grit2 > 0.66) & (grit2 <= 0.82)] = (148, 112, 70)
        col[yard & (grit2 > 0.4) & (grit2 <= 0.66)] = (108, 132, 58)
        col[yard & (grit2 <= 0.4)] = (54, 108, 40)
    def paint(geoms, rgb):
        if not geoms:
            return
        u = shapely.unary_union(geoms)
        if u.is_empty:
            return
        shapely.prepare(u)
        k = shapely.contains_xy(u, xs, zs)
        col[k] = rgb
    paint(parsed.get("parks"), (78, 122, 58))
    paint(parsed.get("woods"), (52, 78, 42))
    paint(parsed.get("water"), (48, 78, 92))
    paint(parsed.get("lots"), (118, 114, 106))
    if lat < 37.2 and lon < -109:
        # Dry southwest towns should not keep a lawn default where NLCD missed.
        dry = np.all(np.abs(col - (92, 118, 62)) < 1.5, axis=2)
        col[dry] = (138, 124, 78)
    wood = ndi.gaussian_filter((ndi.uniform_filter((h > 4).astype(np.float32), 9) > 0.5).astype(np.float32), 2)
    W = np.zeros((rows, cols))
    W[: min(rows, wood.shape[0]), : min(cols, wood.shape[1])] = wood[:rows, :cols]
    np.savez(f"{out_dir}/nature.npz", trees=A, colour=col[::4, ::4], woods=W[::4, ::4])
    return A


def leafy(parsed, x, z):
    """How green the aerial is at a crown, or None without one."""
    veg = parsed.get("veg")
    if veg is None:
        return None
    import land
    i, j = int((x - grid.X0) / land.STEP), int((z - grid.Z0) / land.STEP)
    w = veg[max(0, j - 2):j + 3, max(0, i - 2):i + 3]
    return float(np.percentile(w, 75)) if w.size else 0.0


def palm_region(lat, lon):
    return (lat > 32 and lat < 36.8 and lon < -114) or (lat > 25 and lat < 31.2 and lon > -87.8) or (lat < 37.2 and lon < -109 and lon > -117.5)


def warm_broadleaf(lat, lon):
    return (lon > -106.8 and lon < -93 and lat < 36.7) or (lon >= -95 and lat < 36.8)


def forest_town(lat, lon):
    return lat >= 42 and lon < -116


def southwest(lat, lon):
    return lat < 37.5 and -109.2 <= lon <= -103


def species_kind(species, leaf, lat, lon, x, z):
    s = f"{species} {leaf}".lower()
    if any(k in s for k in ("palm", "washingtonia", "phoenix")):
        return 2 if palm_region(lat, lon) else 0
    if southwest(lat, lon) or any(k in s for k in ("juniper", "pinon", "pinyon", "piñon")):
        return 3
    if any(k in s for k in ("live oak", "magnolia", "ficus", "eucalyptus", "olive", "camphor")):
        return 4
    if any(k in s for k in ("pine", "fir", "spruce", "cedar", "cypress", "needle")):
        return 1
    if palm_region(lat, lon):
        return 2 if (abs(int(x * 3 + z * 7)) % 10) < 3 else 4
    if warm_broadleaf(lat, lon):
        return 4
    if lat > 42 and lon < -116:
        return 1
    return 0


def canopy_trees(cache, bbox, H, buildings, town, lat, lon):
    img = None
    appearance = None
    try:
        import look as appearance
        img = appearance.load_canopy(cache, *bbox)
    except Exception:
        img = None
    west, south, east, north = bbox
    naip = None
    if img is None:
        try:
            naip, _ = appearance.load_naip(cache, *bbox) if appearance else (None, None)
        except Exception:
            naip = None
        if naip is None:
            return []
        img = np.asarray(naip)
    out = []
    h, w = img.shape[:2]
    step = 10
    for x in np.arange(grid.X0 + 8, grid.X1 - 8, step):
        for z in np.arange(grid.Z0 + 8, grid.Z1 - 8, step):
            lon_p, lat_p = __import__("frame").local_to_ll(x, z)
            u = int(np.clip((float(lon_p) - west) / max(east - west, 1e-9) * (w - 1), 0, w - 1))
            v = int(np.clip((north - float(lat_p)) / max(north - south, 1e-9) * (h - 1), 0, h - 1))
            pix = img[v, u]
            if naip is not None:
                rgb = np.asarray(pix, dtype=np.float32).reshape(-1)[:3]
                lum = float(rgb @ [0.3, 0.59, 0.11])
                canopy = 0
                if 28 < lum < 190 and rgb[1] > rgb[0] + 8 and rgb[1] > rgb[2] + 4:
                    ndvi = (rgb[1] - rgb[0]) / max(1.0, rgb[1] + rgb[0])
                    if ndvi >= 0.08:
                        canopy = int(max(0, min(100, ndvi * 220 + (rgb[1] - rgb[2]) * 0.4)))
            else:
                canopy = int(pix) if np.isscalar(pix) or getattr(pix, "ndim", 1) == 0 else (0 if np.all(pix[:3] > 248) else int(max(0, 255 - int(pix[0]))))
            if canopy < 18:
                continue
            if town is not None and not town.is_empty and town.buffer(1.4).contains(shapely.Point(x, z)):
                continue
            ht = (4.2 + min(2.6, canopy / 28)) if southwest(lat, lon) else 7 + min(8, canopy / 12)
            rad = max(2.2, 0.24 * ht + 1.2)
            out.append((float(x), float(z), ht, rad, species_kind("", "", lat, lon, x, z)))
            if len(out) > 800:
                return out
    return out
