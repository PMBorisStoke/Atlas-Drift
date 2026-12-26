"""Cuts a baked town into the same 512 m pack format Gettysburg uses."""
from __future__ import annotations

import glob
import json
import os
import pickle

import numpy as np
import shapely

import frame, grid
import os, sys
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from pack import write

TILE = 512
WOOD = 1024


def pack_town(work: str, out: str, furniture: dict, places: list, meta_extra: dict):
    N = TILE // grid.STEP
    h = np.load(f"{work}/terrain.npy")
    g = pickle.load(open(f"{work}/ground.pkl", "rb"))
    nat = np.load(f"{work}/nature.npz")
    blds = json.load(open(f"{work}/buildings.json"))
    for d in "tw":
        os.makedirs(f"{out}/{d}", exist_ok=True)
        for f in glob.glob(f"{out}/{d}/*.bin"):
            os.remove(f)
    key = lambda x, z: (int((x - grid.X0) // TILE), int((z - grid.Z0) // TILE))
    ground, builds, fences = {}, {}, {}
    for c in g["chunks"]:
        ground.setdefault(key(c[1], c[2]), []).append(c)
    for b in blds:
        p = np.array(b["p"]).reshape(-1, 2) / 100
        builds.setdefault(key(*p.mean(0)), []).append(b)
    for kind, lines in json.load(open(f"{work}/fences.json")).items():
        for l in lines:
            l = shapely.LineString(l)
            x0, z0, x1, z1 = l.bounds
            for i in range(key(x0, z0)[0], key(x1, z0)[0] + 1):
                for j in range(key(x0, z0)[1], key(x0, z1)[1] + 1):
                    bit = l.intersection(shapely.box(grid.X0 + i * TILE, grid.Z0 + j * TILE, grid.X0 + (i + 1) * TILE, grid.Z0 + (j + 1) * TILE))
                    for c in getattr(bit, "geoms", [bit]):
                        if c.geom_type == "LineString" and c.length > 0.5:
                            fences.setdefault((i, j), []).append([kind] + np.round(np.array(c.coords) * 10).astype(int).ravel().tolist())

    def colour(at):
        c = nat["colour"][at]
        return {k: (q(c[..., n], 0.25), "grid") for n, k in enumerate("rgb")} | {"w": (q(nat["woods"][at], 7), "grid")}

    q = lambda v, k: np.round(np.asarray(v) * k).astype(np.int32)
    sizes = {}
    H = h / 50
    for j in range(-(-(h.shape[0] - 1) // N)):
        for i in range(-(-(h.shape[1] - 1) // N)):
            hh = h[j * N:(j + 1) * N + 1, i * N:(i + 1) * N + 1]
            if hh.shape[0] < 2 or hh.shape[1] < 2:
                continue
            cs = ground.get((i, j), [])
            rows, v0, i0 = [], 0, 0
            for name, ox, oz, p, a, ix in cs:
                rows.append([name, ox, oz, v0, len(p), i0, len(ix)])
                v0 += len(p)
                i0 += len(ix)
            cover = g["cover"][j * N:(j + 1) * N + 1, i * N:(i + 1) * N + 1]
            arrays = {"h": (hh, "grid"), "cover": cover.copy(), **colour(np.s_[j * N // 4:(j + 1) * N // 4 + 1, i * N // 4:(i + 1) * N // 4 + 1])}
            if cs:
                arrays |= {"p": (np.concatenate([c[3] for c in cs]).T, "delta"), "a": np.concatenate([c[4] for c in cs]).astype(np.uint8).T.copy(),
                           "i": (np.concatenate([c[5] + r[3] for c, r in zip(cs, rows)]), "index")}
            sizes[f"{i}_{j}"] = write(f"{out}/t/{i}_{j}.bin", {"ground": rows, "buildings": builds.get((i, j), []), "fences": fences.get((i, j), []), "markers": []}, arrays)

    A = nat["trees"]
    t = []
    woods = []
    if len(A):
        A = A[np.lexsort((A[:, 0], np.floor(A[:, 1] / 16)))]
        y = grid.sample(H, A[:, 0], A[:, 1])
        area = np.floor((A[:, :2] - (grid.X0, grid.Z0)) / WOOD).astype(int)
        woods = np.unique(area, axis=0).tolist()
        for a in woods:
            k = (area == a).all(1)
            B = A[k]
            t.append(write(f"{out}/w/{a[0]}_{a[1]}.bin", {}, {"v": (np.stack([q(B[:, 0], 5), q(B[:, 1], 5), q(y[k], 10), q(B[:, 2], 5), q(B[:, 3], 10), q(B[:, 4], 1)]), "delta")}))
    else:
        woods = [[0, 0]]
        t.append(write(f"{out}/w/0_0.bin", {}, {"v": (np.zeros((6, 0)), "delta")}))

    lamps = furniture.get("lamps") or []
    square = {"lamps": lamps[:80], "trees": [], "flagpole": [0, 0], "furniture": furniture}
    meta = {"x0": grid.X0, "z0": grid.Z0, "step": grid.STEP, "scale": 0.02, "cols": h.shape[1], "rows": h.shape[0],
            "tile": TILE, "square": square, "woods": woods, "coarse": 0.1,
            "geo": frame.ll_series(grid.X0, grid.Z0, grid.X1, grid.Z1), **meta_extra}
    b = write(f"{out}/base.bin", meta, {"h": (np.round(h[::8, ::8] / 5), "grid"), **colour(np.s_[::4, ::4])})
    s = sorted(sizes.values()) or [0]
    print(f"base {b // 1024} KB, trees {sum(t) // 1024} KB in {len(t)}, {len(s)} tiles {sum(s) // 1024} KB, median {s[len(s) // 2] // 1024} KB, largest {s[-1] // 1024} KB")
    json.dump({"places": places, **meta_extra, "tiles": {k: v for k, v in sizes.items()},
               "bytes": {"base": b, "trees": sum(t), "tiles": sum(s), "total": b + sum(t) + sum(s)}},
              open(f"{out}/town.json", "w"))
    return sizes
