"""The 2 m height grid shared by every bake step."""
import numpy as np, rasterio
from square import PADS
from scipy import ndimage as ndi
from frame import local_to_utm, BASE
X0, Z0, X1, Z1, STEP = -2776, -2668, 1832, 5524, 2      # the whole battlefield, in whole 512 m tiles

def load(data):
    r = rasterio.open(f"{data}/elevation/bare-earth_1m_2025_utm18n.tif"); a = r.read(1).astype(np.float64)
    bad = a < 0
    if bad.any():
        i = ndi.distance_transform_edt(bad, return_distances=False, return_indices=True); a = a[tuple(i)]
    a = ndi.gaussian_filter(a, 0.6)
    gx, gz = np.meshgrid(np.arange(X0, X1 + 1, STEP), np.arange(Z0, Z1 + 1, STEP))
    c, w = ~r.transform * local_to_utm(gx, gz)
    # Beyond its edge the survey would be smeared out flat. A thin rim is fine; anything more means the wrong file (the town's instead of battlefield/).
    out = ((c < 0) | (w < 0) | (c > r.width) | (w > r.height)).mean()
    if out > 0.06: raise SystemExit(f"{r.name} leaves {out:.0%} of the map without heights. Use the battlefield folder as its README says.")
    h = ndi.map_coordinates(a, [w - .5, c - .5], order=1, mode="nearest") - BASE
    for x, z, r, y in PADS: k = np.hypot(gx - x, gz - z) < r; h[k] = np.minimum(h[k], y)
    return h

def sample(h, x, z, step=STEP):
    """Height on the drawn triangles (split from lower-left to upper-right, as in terrain.ts)."""
    fx, fz = (np.asarray(x) - X0) / step, (np.asarray(z) - Z0) / step
    i, j = np.clip(np.floor(fx).astype(int), 0, h.shape[1] - 2), np.clip(np.floor(fz).astype(int), 0, h.shape[0] - 2); u, v = fx - i, fz - j
    a, b, c, d = h[j, i], h[j, i + 1], h[j + 1, i], h[j + 1, i + 1]
    return np.where(u + v <= 1, a + (b - a) * u + (c - a) * v, d + (c - d) * (1 - u) + (b - d) * (1 - v))
