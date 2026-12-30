"""USGS lidar points in the local frame: x, z, height, classification."""
from __future__ import annotations

import hashlib
import os

import laspy
import numpy as np
from pyproj import Transformer

import ept, fetch, frame


def load_points(cache: str, west: float, south: float, east: float, north: float, pad=40.0):
    P = from_cloud(cache, west, south, east, north)
    if P is not None:
        return P
    paths = fetch.fetch_lidar(west, south, east, north, cache)
    # Reading the tiles takes a minute; the thinned points do not change between bakes.
    key = hashlib.sha1(repr((sorted(map(os.path.basename, paths)), west, south, east, north, frame.BASE)).encode()).hexdigest()[:12]
    saved = os.path.join(cache, f"points-{key}.npy")
    if os.path.exists(saved):
        return np.load(saved)
    chunks = []
    for path in paths:
        try:
            las = laspy.read(path)
        except Exception as e:
            print("could not read", path, e)
            continue
        x = np.asarray(las.x)
        y = np.asarray(las.y)
        z = np.asarray(las.z)
        cls = np.asarray(las.classification)
        crs = None
        try:
            crs = las.header.parse_crs()
        except Exception:
            crs = None
        lon, lat = to_lonlat(x, y, crs)
        # Clip to the padded bbox before projecting.
        k = (lon >= west - 0.002) & (lon <= east + 0.002) & (lat >= south - 0.002) & (lat <= north + 0.002)
        if not k.any():
            continue
        zz = np.asarray(z[k], float)
        # Some 3DEP LPC tiles are in US feet.
        if np.nanmedian(zz) > 1200 and np.nanmedian(zz) > 2.2 * max(abs(frame.BASE), 200):
            zz = zz * 0.3048
        lx, lz = frame.ll_to_local(lon[k], lat[k])
        Q = np.column_stack([lx, lz, zz - frame.BASE, cls[k]])
        Q = thin(Q)
        chunks.append(Q)
        print("lidar points", os.path.basename(path), int(k.sum()), "kept", len(Q))
    if not chunks:
        return np.zeros((0, 4))
    P = np.vstack(chunks)
    P = P[(P[:, 3] != 7) & (P[:, 3] != 18)]
    P = thin(P)
    print("lidar kept", len(P), "half-metre samples")
    np.save(saved, P)
    return P


def from_cloud(cache, west, south, east, north):
    """The newest dense survey in the public cloud copy; None when there isn't one."""
    pad = 0.0006
    w, s, e, n = west - pad, south - pad, east + pad, north + pad
    saved = os.path.join(cache, "points-" + hashlib.sha1(repr((west, south, east, north, frame.BASE)).encode()).hexdigest()[:12] + "-cloud.npy")
    if os.path.exists(saved):
        return np.load(saved)
    try:
        box = (*ept.merc(w, s), *ept.merc(e, n))
        area = (box[2] - box[0]) * (box[3] - box[1]) * np.cos(np.radians((s + n) / 2)) ** 2
        for q in ept.surveys(ept.state(west, south, east, north), w, s, e, n, cache):
            if ept.year(q["name"]) < 2008 or sum(v for _, v in ept.blocks(q, box, 0.35)) < 1.2 * area:
                continue
            L = ept.read(q, box)
            lx, lz = frame.ll_to_local(*ept.unmerc(L[:, 0], L[:, 1]))
            P = np.column_stack([lx, lz, L[:, 2] - frame.BASE, L[:, 3]])
            P = P[(P[:, 3] != 7) & (P[:, 3] != 18)]
            P = P[P[:, 2] < np.percentile(P[:, 2], 99.9) + 60]
            P = thin(P)
            print("lidar kept", len(P), "half-metre samples from", q["name"])
            np.save(saved, P)
            return P
    except Exception as err:
        print("cloud lidar failed:", err)
    return None


def thin(P, step=0.5):
    if len(P) == 0:
        return P
    ix = np.floor(P[:, 0] / step).astype(np.int64)
    iz = np.floor(P[:, 1] / step).astype(np.int64)
    key = (ix + 500_000) * 1_000_003 + (iz + 500_000)
    order = np.lexsort((-P[:, 2], key))
    P = P[order]
    _, first = np.unique(key[order], return_index=True)
    return P[first]


def to_lonlat(x, y, crs):
    if crs is None:
        # Already geographic?
        if np.nanmax(np.abs(x)) <= 180 and np.nanmax(np.abs(y)) <= 90:
            return np.asarray(x), np.asarray(y)
        t = Transformer.from_crs("EPSG:3857", "EPSG:4326", always_xy=True)
        return t.transform(x, y)
    t = Transformer.from_crs(crs, "EPSG:4326", always_xy=True)
    return t.transform(x, y)


def dsm_grid(P, H):
    """Highest return on the 1 m lattice, plus a canopy mask."""
    import grid
    if len(P) == 0:
        return None
    step = 1
    xs = np.arange(grid.X0, grid.X1 + 0.1, step)
    zs = np.arange(grid.Z0, grid.Z1 + 0.1, step)
    dsm = np.full((len(zs), len(xs)), -1e9, np.float32)
    ix = np.clip(np.round((P[:, 0] - grid.X0) / step).astype(int), 0, len(xs) - 1)
    iz = np.clip(np.round((P[:, 1] - grid.Z0) / step).astype(int), 0, len(zs) - 1)
    np.maximum.at(dsm, (iz, ix), P[:, 2])
    dsm[dsm < -1e8] = np.nan
    return dsm
