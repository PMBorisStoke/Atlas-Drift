"""The game's world frame: metres from the centre of Lincoln Square, x east, z south, heights NAVD88 minus BASE."""
from pyproj import CRS, Transformer
import numpy as np

LAT0, LON0 = 39.8309, -77.2311
BASE = 130.0   # subtracted from every elevation so heights stay small
LOCAL = CRS.from_proj4(f"+proj=tmerc +lat_0={LAT0} +lon_0={LON0} +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +units=m +no_defs")
_utm = Transformer.from_crs("EPSG:26918", LOCAL, always_xy=True)
_utm_i = Transformer.from_crs(LOCAL, "EPSG:26918", always_xy=True)
_ll = Transformer.from_crs("EPSG:4326", LOCAL, always_xy=True)

def utm_to_local(e, n):
    x, y = _utm.transform(e, n); return np.asarray(x), -np.asarray(y)

def local_to_utm(x, z):
    e, n = _utm_i.transform(x, -np.asarray(z)); return np.asarray(e), np.asarray(n)

def ll_to_local(lon, lat):
    x, y = _ll.transform(lon, lat); return np.asarray(x), -np.asarray(y)
