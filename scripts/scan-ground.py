"""Real ground, real trees and the real North Shore, from laser scans. Run after build-campus.mjs.

  public/campuses/ubcv.ground.gz   2049 x 2049 heights, 2 m apart, centimetres above sea level (row differences)
  public/campuses/ubcv.far.gz      Coast Mountains and Vancouver, 80 m apart, metres
  public/campuses/ubcv.trees.gz    x, z, height in decimetres, kind
"""
import gzip, json, os, re
from pathlib import Path
import numpy as np, shapefile, shapely
from pyproj import Transformer
from rasterio import features
from scipy import ndimage
from scipy.spatial import cKDTree
from shapely.affinity import affine_transform
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parent.parent
SCANS = Path(os.environ.get('SCANS', Path.home() / 'Library/Caches/ubc-rewind'))
campus, world = (json.loads((ROOT / f'public/campuses/{n}.json').read_text()) for n in ('ubcv', 'ubcv.world'))
(LNG0, LAT0), (MX, MZ) = world['origin'], world['scale']
X0, Z0 = -1500, -1300
flat = lambda g: affine_transform(shape(g), [MX, 0, 0, -MZ, -LNG0 * MX, LAT0 * MZ])
def pack(name, a):
    p = ROOT / f'public/campuses/ubcv.{name}.gz'; p.write_bytes(gzip.compress(a.tobytes(), 9, mtime=0)); print(p.name, a.shape, p.stat().st_size // 1024, 'KB')

dtm, dsm = np.load(SCANS / 'dtm.npy'), np.load(SCANS / 'dsm.npy')
sea = np.isnan(dtm)
ground = np.where(sea, -3, dtm).astype('f4')
soft = ndimage.gaussian_filter(ndimage.median_filter(ground, 3), .9)
cm = np.clip(np.round((soft[::2, ::2] + 10) * 100), 0, 65535).astype('<u2')
pack('ground', np.diff(cm.astype('<i4'), axis=1, prepend=0).astype('<i2'))

far = np.load(SCANS / 'far.npy')
pack('far', np.diff(np.round(np.maximum(far, -1)).astype('<i2'), axis=1, prepend=0).astype('<i2'))

canopy = np.nan_to_num(dsm - np.where(sea, 0, dtm)); canopy[sea] = 0
tall = lambda x, z, r=2: ndimage.map_coordinates(ndimage.maximum_filter(canopy, 2 * r + 1), [z - Z0, x - X0], order=0)
survey = np.array(world['trees'], float)
h = tall(survey[:, 0], survey[:, 1])
survey[:, 2] = np.where(survey[:, 2] > 0, survey[:, 2], np.where((h > 2) & (h < 60), h, 0))
trees = [survey]

built = np.zeros(canopy.shape, 'u1')
features.rasterize([(flat(f['geometry']).buffer(1.5), 1) for f in campus['buildings']['features']], out=built, transform=(1, 0, X0, 0, 1, Z0))
paved = features.rasterize([(shapely.Polygon(np.reshape(p[1], (-1, 2)), [np.reshape(r, (-1, 2)) for r in p[2:]]), 1) for p in world['hard']], canopy.shape, transform=(1, 0, X0, 0, 1, Z0))
wood = features.rasterize([(flat(f['geometry']), 1) for f in campus['forest']['features']], canopy.shape, transform=(1, 0, X0, 0, 1, Z0))

r = shapefile.Reader(str(SCANS / 'wang/tree_2021_pyjoined.shp')); f = [q[0] for q in r.fields[1:]]
# This file is in web map coordinates, unlike the buildings, which are in UTM.
web = Transformer.from_crs(3857, 4326, always_xy=True)
pt = np.array([s.points[0] for s in r.iterShapes()]); lng, lat = web.transform(*pt.T); x, z = (lng - LNG0) * MX, (LAT0 - lat) * MZ
assert np.abs(np.r_[x, z]).max() < 3200, 'the scanned trees are not on campus'
high = np.array([q[f.index('height')] or 0 for q in r.iterRecords()], float)
i, j = np.clip((z - Z0).astype(int), 0, 4096), np.clip((x - X0).astype(int), 0, 4096)
new = (cKDTree(survey[:, :2]).query(np.c_[x, z])[0] > 3.5) & (high > 3) & (high < 65) & (built[i, j] == 0) & (paved[i, j] == 0)
def leaf(h, x, z):            # conifers are the tall ones here; the rest is a stable coin toss
    toss = np.modf(np.abs(np.sin(x * 12.9898 + z * 78.233) * 43758.5453))[0]; return np.where((h > 24) | (toss > .55), 2, 0)
# The scan often splits one crown into many. Trust a height only as far as the national canopy scan backs it up,
# then let each tree claim the ground under its crown, tallest first, starting from UBC's own survey.
crown = lambda h: np.clip(.2 * h, 2.6, 6.5)
high = np.minimum(high, tall(x, z) * 1.15 + 1.5); new &= high > 3.5
def one_per_crown(t, taken):
    t = t[np.argsort(-t[:, 2])]; near = cKDTree(t[:, :2]); keep = np.ones(len(t), bool)
    if len(taken):
        d, k = cKDTree(taken[:, :2]).query(t[:, :2]); keep &= d > np.maximum(crown(taken[k, 2]), crown(t[:, 2])) * .85
    for i in range(len(t)):
        if keep[i]:
            q = np.array(near.query_ball_point(t[i, :2], crown(t[i, 2]))); keep[q[q > i]] = False
    return t[keep]
scan = one_per_crown(np.c_[x, z, high, leaf(high, x, z)][new], survey); trees.append(scan)
hull = shapely.concave_hull(shapely.MultiPoint(np.c_[x, z][::3]), .12)

# Pacific Spirit Park and the cliffs: every treetop the scan saw.
top = ndimage.gaussian_filter(canopy, 1.1); peak = (top == ndimage.maximum_filter(top, 7)) & (top > 6) & (built == 0) & (paved == 0)
covered = features.rasterize([(hull, 1)], canopy.shape, transform=(1, 0, X0, 0, 1, Z0)) > 0
rough = ndimage.uniform_filter(np.abs(canopy - ndimage.uniform_filter(canopy, 5)), 5)
peak &= ~covered & ((wood > 0) | (top > 13) | (rough > 2.2))
b, a = np.nonzero(peak); wild = np.c_[a + X0, b + Z0, canopy[b, a], leaf(canopy[b, a], a + X0, b + Z0)]; trees.append(wild[wild[:, 2] < 70])
print('trees: survey', len(survey), 'campus scan', len(scan), 'forest', len(wild))
t = np.concatenate(trees); pack('trees', np.round(t * [10, 10, 10, 1]).astype('<i2'))
