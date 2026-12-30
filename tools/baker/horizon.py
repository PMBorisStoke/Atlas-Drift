"""The country around a town as far as the eye can see: hills, mountains and valley floor.

One fan of points around the origin, close together nearby and far apart in the distance, with heights
from the national elevation service and colours from the national aerial. Nothing is drawn by hand."""
from __future__ import annotations

import io
import os
import sys

import numpy as np
from PIL import Image

import fetch, frame, grid, look
import rasterio

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from pack import write

FAR = 70000
TURN, RINGS = 600, 100


def box(reach):
    lon, lat = frame.local_to_ll(np.array([-reach, reach, -reach, reach]), np.array([-reach, -reach, reach, reach]))
    return float(lon.min()), float(lat.min()), float(lon.max()), float(lat.max())


def fetched(path, url, bb, size, **kw):
    if not os.path.exists(path):
        r = fetch.get(url, params={"bbox": ",".join(map(str, bb)), "bboxSR": "4326", "imageSR": "4326", "size": f"{size},{size}",
                                   "adjustAspectRatio": "false", "f": "image", **kw}, timeout=120)
        open(path, "wb").write(r.content)
    return path


def at(a, bb, lon, lat):
    v = (bb[3] - lat) / (bb[3] - bb[1]) * a.shape[0] - 0.5
    u = (lon - bb[0]) / (bb[2] - bb[0]) * a.shape[1] - 0.5
    u, v = np.clip(u, 0, a.shape[1] - 1.001), np.clip(v, 0, a.shape[0] - 1.001)
    i, j = u.astype(int), v.astype(int)
    p, q = (u - i), (v - j)
    if a.ndim == 3:
        p, q = p[..., None], q[..., None]
    return (a[j, i] * (1 - p) + a[j, i + 1] * p) * (1 - q) + (a[j + 1, i] * (1 - p) + a[j + 1, i + 1] * p) * q


def bake(cache, out):
    r = np.concatenate([[0.0], np.geomspace(260, FAR, RINGS - 1)])
    a = np.arange(TURN) / TURN * 2 * np.pi
    x, z = np.outer(r, np.sin(a)), -np.outer(r, np.cos(a))
    lon, lat = frame.local_to_ll(x, z)
    h, c = np.zeros(x.shape), np.zeros(x.shape + (3,))
    for reach, size in ((FAR, 1800), (12000, 1600), (2500, 1200)):       # finer pictures nearer by
        bb, k = box(reach), r <= reach
        dem = rasterio.open(fetched(f"{cache}/far-dem-{reach}.tif", fetch.IMAGE, bb, size, format="tiff", pixelType="F32", interpolation="RSP_BilinearInterpolation")).read(1).astype(float)
        dem = np.where(np.isfinite(dem) & (dem > -500) & (dem < 9000), dem, 0.0)
        h[k] = at(dem, bb, lon[k], lat[k])
        img = Image.open(fetched(f"{cache}/far-aerial-{reach}.jpg", look.USGS_IMAGERY, bb, size, format="jpg")).convert("RGB")
        # Average over the ground each point stands for, so that far slopes don't sparkle.
        c[k] = at(np.asarray(img.resize((size // 4, size // 4), Image.BOX), dtype=np.float32), bb, lon[k], lat[k])
    h -= frame.BASE + r[:, None] ** 2 * 0.87 / (2 * 6371000)              # the earth falls away, less the bend of light
    # Under the town itself the fan stays well below the real ground.
    m = 8
    inside = (x > grid.X0 + m) & (x < grid.X1 - m) & (z > grid.Z0 + m) & (z < grid.Z1 - m)
    h[inside] -= 25
    h[~inside & (r[:, None] < 3000)] -= 0.6
    n = write(f"{out}/horizon.bin", {"r": np.round(r, 1).tolist(), "turn": TURN},
              {"h": (np.round(h * 5).clip(-32000, 32000).astype(np.int32), "grid"), **{k: (np.round(c[..., i] / 4).astype(np.int32), "grid") for i, k in enumerate("rgb")}})
    print("horizon", n // 1024, "KB, highest", round(float(h.max())), "m")
