"""Bare-earth height grid in the game frame, from the USGS 1 m DEM (2024-25 survey).
usage: terrain.py <data dir> <work dir>"""
import sys, numpy as np
import terrain_grid as T
np.save(f"{sys.argv[2]}/terrain.npy", np.round(T.load(sys.argv[1]) * 50).astype(np.int32))      # 2 cm steps
