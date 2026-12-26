"""2 m height grid shared by every bake step."""
from __future__ import annotations

import numpy as np
from scipy import ndimage as ndi

X0 = Z0 = X1 = Z1 = 0.0
STEP = 2


def configure(x0, z0, x1, z1, step=2):
    global X0, Z0, X1, Z1, STEP
    X0, Z0, X1, Z1, STEP = float(x0), float(z0), float(x1), float(z1), int(step)


def sample(h, x, z, step=None):
    """Height on the drawn triangles (split from lower-left to upper-right, as in terrain.ts)."""
    step = STEP if step is None else step
    fx, fz = (np.asarray(x) - X0) / step, (np.asarray(z) - Z0) / step
    i = np.clip(np.floor(fx).astype(int), 0, h.shape[1] - 2)
    j = np.clip(np.floor(fz).astype(int), 0, h.shape[0] - 2)
    u, v = fx - i, fz - j
    a, b, c, d = h[j, i], h[j, i + 1], h[j + 1, i], h[j + 1, i + 1]
    return np.where(u + v <= 1, a + (b - a) * u + (c - a) * v, d + (c - d) * (1 - u) + (b - d) * (1 - v))


def mesh():
    return np.meshgrid(np.arange(X0, X1 + 1e-6, STEP), np.arange(Z0, Z1 + 1e-6, STEP))


def fill_voids(a, bad):
    if bad.any():
        i = ndi.distance_transform_edt(bad, return_distances=False, return_indices=True)
        a = a.copy()
        a[bad] = a[tuple(i)][bad]
    return a
