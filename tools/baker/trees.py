"""Canopy trees from lidar, kept off streets and buildings. Ground colour from land cover, not photos."""
from __future__ import annotations

import numpy as np
import shapely
from rasterio.features import rasterize
from affine import Affine
from scipy import ndimage as ndi
from shapely.geometry import Polygon

import grid


def bake(H, P, buildings, parsed, town, out_dir, cache=None, bbox=None):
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

    polys = [Polygon(np.array(b["p"]).reshape(-1, 2) / 100) for b in buildings]
    tr = Affine(1, 0, grid.X0 - 0.5, 0, 1, grid.Z0 - 0.5)
    mask = rasterize([(p.buffer(1.6), 1) for p in polys], h.shape, transform=tr).astype(bool) if polys else np.zeros(h.shape, bool)
    if town is not None and not town.is_empty:
        shapely.prepare(town)
        mask |= shapely.contains_xy(town.buffer(1.2), gx, gz)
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
        rad = min(rad, 0.2 * ht + 1.6)
        if rad < 1.5 and ht > 9:
            continue
        taken[y0:y1, x0:x1] |= d < max(1.8, rad * 0.82)
        trees.append((x, z, ht, rad, 1 if ht > 8 and rad < 0.18 * ht + 1.2 else 0))
    A = np.array(trees) if trees else np.zeros((0, 5))
    print(len(A), "trees")

    rows, cols = H.shape
    col = np.zeros((rows, cols, 3))
    col[:] = (92, 118, 62)  # default lawn
    xs, zs = grid.mesh()
    if cache and bbox:
        try:
            import look as appearance
            tint = appearance.ground_tint(cache, *bbox, xs, zs)
            if tint is not None:
                col[:] = tint
        except Exception as e:
            print("ground tint skipped:", e)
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
    wood = ndi.gaussian_filter((ndi.uniform_filter((h > 4).astype(np.float32), 9) > 0.5).astype(np.float32), 2)
    W = np.zeros((rows, cols))
    W[: min(rows, wood.shape[0]), : min(cols, wood.shape[1])] = wood[:rows, :cols]
    np.savez(f"{out_dir}/nature.npz", trees=A, colour=col[::4, ::4], woods=W[::4, ::4])
    return A
