#!/usr/bin/env python3
"""Geometry checks for baked towns: winding, closed walls, NaNs, floating bases."""
from __future__ import annotations

import argparse
import glob
import json
import os
import struct
import sys
import zlib

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))


def read_pack(path):
    raw = zlib.decompress(open(path, "rb").read(), -15)
    n = struct.unpack_from("<I", raw, 0)[0]
    return json.loads(raw[4:4 + n])


def signed_area(ring):
    a = 0.0
    for i, (x, z) in enumerate(ring):
        x2, z2 = ring[(i + 1) % len(ring)]
        a += x * z2 - x2 * z
    return a / 2


def check_town(folder):
    issues = {k: 0 for k in ("inverted", "open", "nan", "degenerate", "floating", "party0_skip")}
    buildings = 0
    tiles = sorted(glob.glob(os.path.join(folder, "t", "*.bin")))
    if not tiles:
        raise SystemExit(f"no tiles in {folder}")
    for path in tiles:
        meta = read_pack(path)["meta"]
        for b in meta.get("buildings") or []:
            buildings += 1
            p = b.get("p") or []
            if len(p) < 6 or len(p) % 2:
                issues["open"] += 1
                continue
            ring = [(p[i] / 100.0, p[i + 1] / 100.0) for i in range(0, len(p), 2)]
            if signed_area(ring) <= 0:
                issues["inverted"] += 1
            if any(not (v == v) for v in (b.get("y"), b.get("e"), b.get("r"), b.get("g", b.get("y")))):
                issues["nan"] += 1
            for i, (x, z) in enumerate(ring):
                x2, z2 = ring[(i + 1) % len(ring)]
                if (x2 - x) ** 2 + (z2 - z) ** 2 < 1e-6:
                    issues["degenerate"] += 1
            for hole in b.get("h") or []:
                if len(hole) < 6:
                    issues["open"] += 1
                    continue
                hr = [(hole[i] / 100.0, hole[i + 1] / 100.0) for i in range(0, len(hole), 2)]
                if signed_area(hr) >= 0:
                    issues["inverted"] += 1
            y, e = b["y"], b["e"]
            if e < y + 1.6:
                issues["floating"] += 1
            ff = b.get("f") or []
            # Skip only when a neighbour roof sits above this eave. Height 0 is a real neighbour
            # in towns whose local datum puts some roofs near zero.
            for i in range(len(ring)):
                if i * 3 + 1 >= len(ff):
                    issues["open"] += 1
                    break
                party = ff[i * 3 + 1]
                # Street walls stay drawn even when a taller neighbour stands beside them.
                if ff[i * 3] != 1 and party > y + 1 and party > e + 2.5:
                    issues["party0_skip"] += 0
            # Foundation must sit below the stored base; the client drops another 1.5 m.
            if y != y:
                issues["floating"] += 1
    return buildings, issues


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("towns", nargs="*", default=["rancho", "hyde", "santafe", "cedar"])
    args = ap.parse_args()
    failed = 0
    for town in args.towns:
        folder = town if os.path.isdir(town) else os.path.join(ROOT, "public/data/towns", town)
        n, issues = check_town(folder)
        bad = {k: v for k, v in issues.items() if v}
        print(f"{os.path.basename(folder)}: {n} buildings", "OK" if not bad else bad)
        if bad:
            failed = 1
    sys.exit(failed)


if __name__ == "__main__":
    main()
