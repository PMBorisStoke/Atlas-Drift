"""What street photos and the 2021 aerial add beyond the square, in world metres (already on the lidar).
Chambersburg Street, square to Washington Street: KartaView 1299583 and 1299872 (CC BY-SA 4.0), PEMA 2021."""
from shapely.geometry import Polygon, box

# Pavement runs right up to the shopfronts here: x0, z0, x1, z1.
TO_WALLS = [(-184, -11.5, -30, -4), (-184, 4, -30, 11), (-137, 9, -112, 17)]
CAR_PARKS = [Polygon([(-183.5, -9.2), (-157, -9.2), (-157, -64), (-183.5, -64)])]
BRICK = [(-137.8, -11, -129.6, -9), (-121, -11, -112.4, -9.4), (-128, 9, -114, 16.4)]
STALL_X = [-153.6 + 6.75 * i for i in range(17)]
STALL_Z = (-4.3, 4.4)
METERS = [(x + .8, -6.75) for x in STALL_X[1:] if abs(x + 96) > 1] + [(x + .8, 6.6) for x in STALL_X[1:]]
# Young street trees the 2017 lidar shows only as a few points, or not at all: x, z, height, crown radius.
TREES = [(-176, 6.9, 6, 1.7), (-153, 6.9, 5.5, 1.5), (-134, 11.6, 8.5, 3.2), (-105, 6.9, 6, 1.8), (-66.5, 6.9, 5.8, 1.8)]
def roadside(x, z): return -190 < x < -30 and 5 < abs(z) < 8.5      # everything planted in this pavement is a broadleaf street tree

# Washington Street corner: pole x, z, arm bearing and length, heads along it, the way they face, name on the arm, bearing of the pole's own head.
SIGNALS = [dict(x=-183.6, z=7.6, to=0, arm=8.2, heads=[5.2, 8.0], face=270, name="Washington St", side=180), dict(x=-197.2, z=-7.4, to=180, arm=8.0, heads=[4.9, 7.8], face=90, name="Washington St", side=0),
           dict(x=-183.6, z=-7.4, to=0, arm=0, heads=[], face=270, side=0), dict(x=-197.2, z=7.6, to=0, arm=0, heads=[], face=90, side=180)]
