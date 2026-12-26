"""Cuts the baked world into 512 m tiles, so a visitor only downloads what is around them.
base.bin has a coarse version of everywhere; trees.bin every tree; t/<column>_<row>.bin the detail.
usage: tiles.py <work dir> <public/data dir>"""
import sys, os, json, pickle, glob, shapely, numpy as np
import terrain_grid as T
from pack import write
from square import MONUMENTS
W, OUT = sys.argv[1], sys.argv[2]
TILE = 512; N = TILE // T.STEP
h = np.load(f"{W}/terrain.npy"); g = pickle.load(open(f"{W}/ground.pkl", "rb")); nat = np.load(f"{W}/nature.npz"); blds = json.load(open(f"{W}/buildings.json")); sq = json.load(open(f"{W}/square.json"))
os.makedirs(f"{OUT}/t", exist_ok=True); [os.remove(f) for f in glob.glob(f"{OUT}/t/*.bin")]
key = lambda x, z: (int((x - T.X0) // TILE), int((z - T.Z0) // TILE))
ground, builds, rocks = {}, {}, {}
for v, f in pickle.load(open(f"{W}/rocks.pkl", "rb")): rocks.setdefault(key(v[:, 0].mean(), v[:, 2].mean()), []).append((v, f))
for c in g["chunks"]: ground.setdefault(key(c[1], c[2]), []).append(c)
for b in blds:
    p = np.array(b["p"]).reshape(-1, 2) / 100; b.pop("q", None); b.pop("c", None); b.pop("name", None); builds.setdefault(key(*p.mean(0)), []).append(b)
fences = {}
for kind, lines in json.load(open(f"{W}/fences.json")).items():   # cut at tile edges; [kind, x, z, x, z, ...] in decimetres
    for l in lines:
        l = shapely.LineString(l); x0, z0, x1, z1 = l.bounds
        for i in range(key(x0, z0)[0], key(x1, z0)[0] + 1):
            for j in range(key(x0, z0)[1], key(x0, z1)[1] + 1):
                bit = l.intersection(shapely.box(T.X0 + i * TILE, T.Z0 + j * TILE, T.X0 + (i + 1) * TILE, T.Z0 + (j + 1) * TILE))
                for c in getattr(bit, "geoms", [bit]):
                    if c.geom_type == "LineString" and c.length > .5: fences.setdefault((i, j), []).append([kind] + np.round(np.array(c.coords) * 10).astype(int).ravel().tolist())
def colour(at):
    c = nat["colour"][at]; return {k: (q(c[..., n], .25), "grid") for n, k in enumerate("rgb")} | {"w": (q(nat["woods"][at], 7), "grid")}
q = lambda v, k: np.round(np.asarray(v) * k).astype(np.int32)
sizes = {}
for j in range(-(-(h.shape[0] - 1) // N)):
    for i in range(-(-(h.shape[1] - 1) // N)):
        hh = h[j * N:(j + 1) * N, i * N:(i + 1) * N]; cs = ground.get((i, j), []); rows, v0, i0 = [], 0, 0
        for name, ox, oz, p, a, ix in cs: rows.append([name, ox, oz, v0, len(p), i0, len(ix)]); v0 += len(p); i0 += len(ix)
        arrays = {"h": (hh, "grid"), "cover": g["cover"][j * N:(j + 1) * N, i * N:(i + 1) * N].copy(), **colour(np.s_[j * N // 4:(j + 1) * N // 4, i * N // 4:(i + 1) * N // 4])}
        if cs: arrays |= {"p": (np.concatenate([c[3] for c in cs]).T, "delta"), "a": np.concatenate([c[4] for c in cs]).astype(np.uint8).T.copy(), "i": (np.concatenate([c[5] + r[3] for c, r in zip(cs, rows)]), "index")}
        if rs := rocks.get((i, j)):  # boulders: corners in centimetres from the tile's middle, then faces
            c = (T.X0 + (i + .5) * TILE, 0, T.Z0 + (j + .5) * TILE)
            arrays |= {"rv": (np.concatenate([q(v - c, 100) for v, _ in rs]).T, "delta"), "rn": np.array([(len(v), len(f)) for v, f in rs], np.uint8), "rf": np.concatenate([f for _, f in rs]).astype(np.uint8)}
        sizes[f"{i}_{j}"] = write(f"{OUT}/t/{i}_{j}.bin", {"ground": rows, "buildings": builds.get((i, j), []), "fences": fences.get((i, j), [])}, arrays)
A = nat["trees"]
R = np.array([v.mean(0) for rs in rocks.values() for v, _ in rs])                       # tall boulders and monuments are not trees
A = A[(np.hypot(A[:, :1] - np.array(MONUMENTS)[:, 0], A[:, 1:2] - np.array(MONUMENTS)[:, 1]).min(1) > 6) & ((A[:, 2] > 4.5) | (np.hypot(A[:, :1] - R[:, 0], A[:, 1:2] - R[:, 2]).min(1) > 2.2))]
A = A[np.lexsort((A[:, 0], np.floor(A[:, 1] / 16)))]; H = h / 50
y = T.sample(H, A[:, 0], A[:, 1])
t = write(f"{OUT}/trees.bin", {}, {"v": (np.stack([q(A[:, 0], 5), q(A[:, 1], 5), q(y, 10), q(A[:, 2], 5), q(A[:, 3], 10), q(A[:, 4], 1)]), "delta")})
b = write(f"{OUT}/base.bin", {"x0": T.X0, "z0": T.Z0, "step": T.STEP, "scale": .02, "cols": h.shape[1], "rows": h.shape[0], "tile": TILE, "square": sq},
    {"h": (h[::8, ::8], "grid"), **colour(np.s_[::2, ::2])})
s = sorted(sizes.values()); print(f"base {b // 1024} KB, trees {t // 1024} KB, {len(s)} tiles {sum(s) // 1024} KB, median {s[len(s) // 2] // 1024} KB, largest {s[-1] // 1024} KB; square", {k: v // 1024 for k, v in sizes.items() if k in ("1_0", "2_0", "1_1", "2_1")})
