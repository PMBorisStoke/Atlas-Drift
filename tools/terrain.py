"""Bare-earth height grid in the game frame, from the USGS 1 m DEM (2024-25 survey).
usage: terrain.py <data dir> <out dir>"""
import sys, numpy as np
import terrain_grid as T
from pack import write
h = T.load(sys.argv[1])
write(f"{sys.argv[2]}/terrain.bin", {"x0": T.X0, "z0": T.Z0, "step": T.STEP, "scale": .01}, {"h": (np.round(h * 100).astype(np.int32), "grid")})
