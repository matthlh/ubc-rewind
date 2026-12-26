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
extras = json.loads((ROOT / 'public/campuses/ubcv.extras.json').read_text())
standing = [f for f in campus['buildings']['features'] if f['properties']['id'] not in extras['under']] + extras['buildings']
features.rasterize([(flat(f['geometry']).buffer(1.5), 1) for f in standing], out=built, transform=(1, 0, X0, 0, 1, Z0))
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

# Crowns the scan saw that no tree above accounts for, mostly the big old ones along the malls.
# Fill the biggest gap first with a tree as wide as the gap, standing on the nearest ground that is not paved.
spread = lambda h, kind: np.clip(np.where(kind == 2, .2, .34) * h, 1.8, 8)
t = np.concatenate(trees); i, j = np.round(t[:, 1] - Z0).astype(int), np.round(t[:, 0] - X0).astype(int); ok = (i >= 0) & (j >= 0) & (i < canopy.shape[0]) & (j < canopy.shape[1])
r = np.round(spread(t[:, 2], t[:, 3])).astype(int); held = np.zeros(canopy.shape, bool)
for k in np.unique(r):
    m = np.ones(canopy.shape, bool); s = ok & (r == k); m[i[s], j[s]] = False; held |= ndimage.distance_transform_edt(m) <= k
solid = ndimage.binary_dilation(built > 0, iterations=2)
close = features.rasterize([(flat(f['geometry']).buffer(70), 1) for f in standing], canopy.shape, transform=(1, 0, X0, 0, 1, Z0)) > 0
smooth = ndimage.median_filter(canopy, 5); open_ = (smooth > 4.5) & (smooth < 45) & ~solid & close & ~held
# Cranes, lamp rows and parked trucks are flat or thin. Crowns are rough and at least three metres across.
open_ = ndimage.binary_opening(open_, iterations=1); free = (paved == 0) & ~solid; toward = ndimage.distance_transform_edt(~free, return_distances=False, return_indices=True)
near_kind, extra = cKDTree(survey[:, :2]), []
for _ in range(14):
    gap = ndimage.distance_transform_edt(open_); peak = (gap == ndimage.maximum_filter(gap, 7)) & (gap >= 1.5); b, a = np.nonzero(peak)
    if not len(b): break
    order = np.argsort(-gap[b, a], kind='stable'); b, a = b[order], a[order]; q = cKDTree(np.c_[a, b]); keep = np.ones(len(b), bool)
    for n in range(len(b)):
        if keep[n]: hit = np.array(q.query_ball_point([a[n], b[n]], max(3.5, gap[b[n], a[n]] * 1.3))); keep[hit[hit > n]] = False
    b, a = b[keep], a[keep]; h = ndimage.maximum_filter(smooth, 5)[b, a]
    d, n = near_kind.query(np.c_[a + X0, b + Z0]); kind = np.where(d < 25, survey[n, 3], leaf(h, a + X0, b + Z0)); kind = np.where((h > 27), 2, kind)
    zz, xx = toward[0][b, a], toward[1][b, a]; r = np.round(np.maximum(spread(h, kind), np.minimum(gap[b, a], 8))).astype(int)
    good = np.hypot(zz - b, xx - a) < 4.5; extra.append(np.c_[xx + X0 + .5, zz + Z0 + .5, h, kind][good])
    for k in np.unique(r):
        m = np.ones(canopy.shape, bool); s = r == k; m[b[s], a[s]] = False; open_ &= ndimage.distance_transform_edt(m) > k
extra = np.concatenate(extra)
# Two crowns may lean out over one path from the same spot. Keep the taller.
extra = extra[np.argsort(-extra[:, 2], kind='stable')]; keep = np.ones(len(extra), bool); q = cKDTree(extra[:, :2])
for n in range(len(extra)):
    if keep[n]: hit = np.array(q.query_ball_point(extra[n, :2], 3)); keep[hit[hit > n]] = False
extra = extra[keep & (cKDTree(t[:, :2]).query(extra[:, :2])[0] > 2.5)]; trees.append(extra); print('gaps filled', len(extra))
# The scans are years old. Drop trees where this summer's satellite views show no green at all: someone built there.
sky = np.load(SCANS / 'sky.npz'); recent = np.nanmedian(sky['views'][[str(d) >= '2025' for d in sky['days']]], 0); green = (recent[3] - recent[2]) / (recent[3] + recent[2])
def alive(t, least):
    e, n = Transformer.from_crs(4326, 32610, always_xy=True).transform(LNG0 + t[:, 0] / MX, LAT0 - t[:, 1] / MZ)
    return t[~(ndimage.map_coordinates(green, [(sky['box'][3] - n) / 10 - .5, (e - sky['box'][0]) / 10 - .5], order=1, mode='nearest') < least)]
trees[1:] = [alive(q, .36) for q in trees[1:]]; print('still green', [len(q) for q in trees])
print('trees: survey', len(survey), 'campus scan', len(scan), 'forest', len(wild))
t = np.concatenate(trees); pack('trees', np.round(t * [10, 10, 10, 1]).astype('<i2'))
