"""Finds boulders and dry-stone walls in the lidar and stores each as a small solid.
A rock is a spot that stands above the bare earth and is smooth; bushes and trees scatter the laser.
usage: rocks.py <data dir> <work dir>"""
import sys, pickle, laspy, numpy as np
from scipy import ndimage as ndi
from scipy.spatial import ConvexHull, cKDTree
import terrain_grid as T
from frame import utm_to_local, BASE
DATA, W = sys.argv[1], sys.argv[2]
H = np.load(f"{W}/terrain.npy") / 50
S = .25; AREA = (-640, 4190, -400, 4440)
KEEP = [(-507.2, 4403.2, 6), (-482.3, 4303.6, 1.6), (-462.2, 4213.1, 1.3), (-474.9, 4238.1, 1.6), (-508.4, 4383, 1.3)]  # built by hand: monuments
x0, z0, x1, z1 = AREA; cols, rows = int((x1 - x0) / S), int((z1 - z0) / S)

def points(year, lo, hi):
    r = laspy.read(f"{DATA}/lidar/little-round-top_{year}.laz"); x, z = utm_to_local(np.array(r.x), np.array(r.y))
    k = (x > x0) & (x < x1) & (z > max(z0, lo)) & (z < min(z1, hi)) & ~np.isin(np.array(r.classification), (7, 18)) & (np.array(r.number_of_returns) < 3)
    x, z = x[k], z[k]; y = np.array(r.z)[k] - BASE; h = y - T.sample(H, x, z); k = (h > -.5) & (h < 5); return np.stack([x[k], y[k], z[k], h[k]], 1)

def smooth(p, r):
    """How far the returns around each point stray from a flat facet, in metres."""
    t = cKDTree(p[:, :3]); near = cKDTree(p[:, [0, 2]]); _, ix = near.query(p[:, [0, 2]], k=10, distance_upper_bound=r)
    ok = (ix < len(p)).sum(1) >= 6; ix = np.where(ix < len(p), ix, np.arange(len(p))[:, None]); q = p[ix][..., :3]; q = q - q.mean(1, keepdims=True)
    e = np.linalg.eigvalsh(np.einsum("nki,nkj->nij", q, q) / 10); return np.where(ok, np.sqrt(np.maximum(e[:, 0], 0)), 9)

out = []
for year, lo, hi, r in (("2025", -9e9, 9e9, .8),):
    p = points(year, lo, hi); rough = smooth(p, r); core = (rough < .085) & (p[:, 3] > .3)
    ij = lambda q: (((q[:, 2] - z0) / S).astype(int), ((q[:, 0] - x0) / S).astype(int))
    g = np.zeros((rows, cols)); np.maximum.at(g, ij(p[core]), p[core, 3])
    top = np.zeros((rows, cols)); np.maximum.at(top, ij(p), p[:, 3])
    fill = 3 if year == "2025" else 7
    f = ndi.grey_closing(g, fill); mask = ndi.binary_opening(f > .3, iterations=1)
    veg = ndi.uniform_filter((top > f + .6).astype(float), 5) > .3; mask &= ~veg
    for x, z, rr in KEEP: jj, ii = np.ogrid[:rows, :cols]; mask &= np.hypot(ii * S + x0 - x, jj * S + z0 - z) > rr
    # One seed per summit, so jumbled piles and long walls become separate stones.
    s = ndi.gaussian_filter(f * mask, 1.6); peak = mask & (s == ndi.maximum_filter(s, 7)); seeds, n = ndi.label(peak)
    lab = ndi.watershed_ift((255 * np.clip(1 - s / 5, 0, 1)).astype(np.uint8), np.where(mask, seeds, -1).astype(np.int32)); lab[(lab < 0) | ~mask] = 0
    for m, sl in enumerate(ndi.find_objects(lab), 1):
        if sl is None: continue
        jj, ii = np.nonzero(lab[sl] == m)
        if len(jj) < 8: continue
        x, z, h = (ii + sl[1].start + .5) * S + x0, (jj + sl[0].start + .5) * S + z0, f[sl][jj, ii]
        if h.max() < .4 or h.max() > 1.25 * np.sqrt(len(jj)) * S + .15: continue          # too slim: a trunk or a post
        y = T.sample(H, x, z)
        # Weathered shoulders: the rim sits lower than the back, and the foot spreads a little.
        own = np.pad(lab[sl] == m, 1); rim = ~ndi.binary_erosion(own)[1:-1, 1:-1][jj, ii]; h = np.where(rim, h * .68, h)
        fx, fz = x + (x - x.mean()) * .1, z + (z - z.mean()) * .1
        q = np.concatenate([np.stack([x, y + h, z], 1), np.stack([fx, y - .35, fz], 1)])
        hull = ConvexHull(q); v = q[hull.vertices]
        # Weld corners that sit close together; what is left is the stone's main facets.
        keep = []
        for a in v[np.argsort(-v[:, 1])]:
            if all(np.linalg.norm((a - b) * (1, 1.4, 1)) > .42 + .06 * np.sqrt(len(jj) * S * S) for b in keep): keep.append(a)
        if len(keep) < 5: continue
        v = np.array(keep); hull = ConvexHull(v, qhull_options="QJ"); c = v.mean(0); tris = []
        for t, e in zip(hull.simplices, hull.equations):
            a, b, d = v[t]; t = t if np.dot(np.cross(b - a, d - a), e[:3]) > 0 else t[::-1]
            if e[1] > -.9: tris.append(t)
        out.append((v[: ], np.array(tris)))
pickle.dump(out, open(f"{W}/rocks.pkl", "wb")); print(len(out), "stones,", sum(len(v) for v, _ in out), "corners,", sum(len(t) for _, t in out), "faces")
if len(sys.argv) > 3:
    from PIL import Image, ImageDraw
    im = Image.new("RGB", (cols * 2, rows * 2)); d = ImageDraw.Draw(im)
    for v, t in out:
        for a in t:
            q = v[a]; n = np.cross(q[1] - q[0], q[2] - q[0]); n = n / np.linalg.norm(n)
            if n[1] > .1: d.polygon([((X - x0) / S * 2, (Z - z0) / S * 2) for X, _, Z in q], fill=tuple([int(60 + 150 * max(0, n @ (-.5, .7, -.5)))] * 3))
    im.crop((560, 0, 1840, 2000)).save(sys.argv[3])
