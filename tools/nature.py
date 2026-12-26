"""Trees from lidar and ground colour from the 2021 photo.
usage: nature.py <data dir> <out dir> [preview.jpg]"""
import sys, json, numpy as np, rasterio, shapely
from scipy import ndimage as ndi
from shapely.geometry import shape, Polygon
from frame import local_to_utm, ll_to_local, BASE
import terrain_grid as T, square as S
from pack import write
DATA, OUT = sys.argv[1], sys.argv[2]
def raster(path, x, z, order=1, band=1):
    r = rasterio.open(path); a = r.read(band).astype(np.float32); c, w = ~r.transform * local_to_utm(x, z); return ndi.map_coordinates(a, [w - .5, c - .5], order=order, mode="nearest")
# 1 m canopy height
gx, gz = np.meshgrid(np.arange(T.X0, T.X1), np.arange(T.Z0, T.Z1)); H = T.load(DATA)
top = raster(f"{DATA}/elevation/highest-surface_1m_2017_utm18n.tif", gx, gz, 0) - BASE; h = np.where(top > -50, top - T.sample(H, gx, gz), 0)
blds = json.load(open(f"{OUT}/buildings.json")); polys = [Polygon(np.array(b["p"]).reshape(-1, 2) / 100) for b in blds]
from rasterio.features import rasterize
from affine import Affine
tr = Affine(1, 0, T.X0 - .5, 0, 1, T.Z0 - .5); mask = rasterize([(p.buffer(1.6), 1) for p in polys], h.shape, transform=tr).astype(bool)
h[mask] = 0; h = np.clip(h, 0, 45)
med = ndi.median_filter(h, 3); solid = ndi.uniform_filter((h > 2).astype(np.float32), 5); h = np.where((h > med + 6) & (solid < .3), med, h)       # wires, poles
sm = ndi.gaussian_filter(h, .8)
img = np.stack([raster(f"{DATA}/imagery/town-to-round-tops_pema2021_50cm.tif", gx, gz, 1, i) for i in (1, 2, 3)], -1)
blur = np.stack([ndi.uniform_filter(img[..., i], 3) for i in range(3)], -1); s = blur.sum(-1) + 1; green = (blur[..., 1] - (blur[..., 0] + blur[..., 2]) / 2) / s * 3
trees = []; taken = np.zeros(h.shape, bool)
# tallest first; each crown claims ground in proportion to its height
pk = (sm == ndi.maximum_filter(sm, 5)) & (sm > 3.2) & (solid > .28); r, c = np.where(pk); o = np.argsort(-sm[r, c]); r, c = r[o], c[o]
yy, xx = np.mgrid[-7:8, -7:8]; dd = np.hypot(xx, yy)
B = S.BOX
for j, i in zip(r, c):
    if taken[j, i]: continue
    ht = float(h[max(0, j - 1):j + 2, max(0, i - 1):i + 2].max()); x, z = T.X0 + i, T.Z0 + j
    if abs(x) < 47 and abs(z) < 47: continue                     # the square's own trees are placed by hand
    y0, y1, x0, x1 = max(0, j - 7), min(h.shape[0], j + 8), max(0, i - 7), min(h.shape[1], i + 8); win = h[y0:y1, x0:x1]; d = dd[y0 - j + 7:y1 - j + 7, x0 - i + 7:x1 - i + 7]
    rad = 1.2
    for q in (2, 3, 4, 5, 6, 7):
        ringm = (d > q - .7) & (d <= q + .3)
        if ringm.any() and np.median(win[ringm]) > .38 * ht: rad = q + .2
        else: break
    rad = min(rad, .2 * ht + 1.6); 
    if rad < 1.5 and ht > 9: continue                             # a pole, not a tree
    taken[y0:y1, x0:x1] |= d < max(1.8, rad * .82)
    trees.append((x, z, ht, rad, 1 if green[j, i] > .035 and blur[j, i].mean() < 125 else 0))
A = np.array(trees); print(len(A), "trees", "evergreen", int(A[:, 4].sum()), "height median", np.median(A[:, 2]))
# ground colour on the terrain grid, with crown shade and cars smoothed away
g2 = np.stack([ndi.median_filter(img[..., i][::2, ::2], 5) for i in range(3)], -1); g2 = np.stack([ndi.gaussian_filter(g2[..., i], 1) for i in range(3)], -1)
rows, cols = H.shape; col = np.zeros((rows, cols, 3)); a, b = min(rows, g2.shape[0]), min(cols, g2.shape[1]); col[:a, :b] = g2[:a, :b]; col[a:] = col[a - 1]; col[:, b:] = col[:, b - 1:b]
wood = ndi.gaussian_filter((ndi.uniform_filter((h > 4).astype(np.float32), 9) > .5).astype(np.float32), 2)[::2, ::2]; W = np.zeros((rows, cols)); W[:min(rows, wood.shape[0]), :min(cols, wood.shape[1])] = wood[:rows, :cols]
q = lambda v: np.round(v).astype(np.int32)
six = q(col[::2, ::2] / 4)                                                # 6 bits is plenty under a texture
write(f"{OUT}/nature.bin", {}, {"x": q(A[:, 0] * 10).astype(np.int16), "z": q(A[:, 1] * 5).astype(np.int16), "h": q(A[:, 2] * 5).astype(np.uint8), "r": q(A[:, 3] * 20).astype(np.uint8), "k": A[:, 4].astype(np.uint8),
      "cr": (six[..., 0], "grid"), "cg": (six[..., 1], "grid"), "cb": (six[..., 2], "grid"), "w": (q(W[::2, ::2] * 15), "grid")})
if len(sys.argv) > 3:
    from PIL import Image, ImageDraw
    im = Image.fromarray(np.clip(img[1000:2400, 200:1700], 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    for x, z, ht, rad, k in trees:
        X, Z = x - T.X0 - 200, z - T.Z0 - 1000; d.ellipse([X - rad, Z - rad, X + rad, Z + rad], outline=(0, 255, 0) if k else (255, 220, 0))
    im.save(sys.argv[3], quality=88)
