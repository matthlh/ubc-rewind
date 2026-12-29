"""True roof colours. Run after fetch-sky.py and scan-buildings.py.

A satellite pixel is 10 m wide, so it mixes roof, lawn and road. The outlines are already known exactly, so this
works out which single colour per roof (and per patch of ground) would add up to what the satellite saw.

  public/campuses/ubcv.roofs.json   { id: [[red, green, blue, plants], one per roof piece] }, thousandths of light reflected
"""
import json, os
from pathlib import Path
import numpy as np, shapely
from pyproj import Transformer
from rasterio import features
from scipy import ndimage, sparse
from scipy.sparse.linalg import lsqr
from shapely.geometry import Polygon
from shapely import transform as reshape

ROOT = Path(__file__).resolve().parent.parent
SCANS = Path(os.environ.get('SCANS', Path.home() / 'Library/Caches/ubc-rewind'))
world, scan = (json.loads((ROOT / f'public/campuses/ubcv.{n}.json').read_text()) for n in ('world', 'scan'))
(LNG0, LAT0), (MX, MZ) = world['origin'], world['scale']
sky = np.load(SCANS / 'sky.npz'); views, (X0, Y0, X1, Y1) = sky['views'], sky['box']
K = 5                                                      # fine cells per satellite pixel, so 2 m each
H, W = views.shape[2:]; h, w = H * K, W * K; cell = 10 / K
to_utm = Transformer.from_crs(4326, 32610, always_xy=True)
to_deg = Transformer.from_crs(32610, 4326, always_xy=True)
utm = lambda a: np.c_[to_utm.transform(LNG0 + a[:, 0] / MX, LAT0 - a[:, 1] / MZ)]
def poly(rings):
    p = Polygon(np.reshape(rings[0], (-1, 2)), [np.reshape(r, (-1, 2)) for r in rings[1:] if len(r) > 5]); p = p if p.is_valid else p.buffer(0)
    return reshape(p, utm)
grid = (cell, 0, X0, 0, -cell, Y1)
paint = lambda shapes, kind='int32': features.rasterize([(p, v) for p, v in shapes if not p.is_empty], (h, w), transform=grid, dtype=kind) if shapes else np.zeros((h, w), kind)

# What covers each fine cell: 1 wild, 2 lawn, 3 bed, 4 path, 5 road, 6 trees, 7 water, then one number per roof piece.
cover = np.ones((h, w), 'int32')
def lay(shapes, v): cover[paint([(s, 1) for s in shapes]) > 0] = v
lay([poly(s[1:]) for s in world['soft'] if s[0] == 'lawn'], 2); lay([poly(s[1:]) for s in world['soft'] if s[0] != 'lawn'], 3)
lay([poly(s[1:]) for s in world['hard'] if s[0] != 'road'], 4); lay([poly(s[1:]) for s in world['hard'] if s[0] == 'road'], 5)
dtm, dsm = np.load(SCANS / 'dtm.npy'), np.load(SCANS / 'dsm.npy')
E, N = np.meshgrid(X0 + (np.arange(w) + .5) * cell, Y1 - (np.arange(h) + .5) * cell)
lng, lat = to_deg.transform(E, N); gx, gz = (lng - LNG0) * MX + 1500, (LAT0 - lat) * MZ + 1300
tall = ndimage.map_coordinates(np.nan_to_num(dsm - dtm), [gz, gx], order=1, cval=0); land = ndimage.map_coordinates(np.nan_to_num(dtm, nan=-9), [gz, gx], order=0, cval=-9)
cover[tall > 3] = 6; cover[land < .2] = 7
pieces = [(b, i, poly(r[3:])) for b, v in scan.items() for i, r in enumerate(v[2])]
roofs = paint([(p, 8 + n) for n, (_, _, p) in enumerate(pieces)]); cover = np.where(roofs > 0, roofs, cover)

# Unknowns: a typical colour per ground kind, how each 50 m patch differs from it, the typical roof, each building, each piece.
ids = {b: n for n, b in enumerate(scan)}; size = np.array([p.area for *_, p in pieces])
patch = (np.arange(h)[:, None] // 25) * (w // 25 + 1) + np.arange(w)[None] // 25
ground = cover < 8; kinds = np.where(ground, cover, 0)
local, local_id = np.unique(np.where(ground, patch * 8 + cover, -1), return_inverse=True); local_id = local_id.reshape(h, w)
B0 = 9; P0 = B0 + len(ids); L0 = P0 + len(pieces); total = L0 + len(local)
owner = np.array([ids[b] for b, *_ in pieces]); k = np.maximum(cover - 8, 0)
terms = [np.where(ground, kinds, 8), np.where(ground, -1, B0 + owner[k]), np.where(ground, -1, P0 + k), np.where(ground, L0 + local_id, -1)]

near = ndimage.zoom(ndimage.binary_dilation(roofs > 0, iterations=20).astype('u1'), 1 / K, order=0) > 0; rows = np.flatnonzero(near)
seen = np.nanmedian(views, 0); noise = np.nanstd(views, 0).mean()
def mixing(dx, dy, blur=5.):
    """How much each fine cell adds to each satellite pixel, with the picture shifted by dx, dy metres."""
    r = 7; oy, ox = np.mgrid[-r:r + 1, -r:r + 1]
    g = np.exp(-((ox * cell) ** 2 + (oy * cell) ** 2) / (2 * blur ** 2)); keep = g > .01
    cy, cx = np.divmod(rows, W); I, J, V = [], [], []
    for a, b, v in zip(oy[keep], ox[keep], g[keep] / g[keep].sum()):
        y = np.clip(np.round((cy + .5) * K - .5 + a - dy / cell).astype(int), 0, h - 1); x = np.clip(np.round((cx + .5) * K - .5 + b + dx / cell).astype(int), 0, w - 1)
        for t in terms:
            u = t[y, x]; ok = u >= 0; I.append(np.flatnonzero(ok)); J.append(u[ok]); V.append(np.full(ok.sum(), v))
    return sparse.csr_matrix((np.concatenate(V), (np.concatenate(I), np.concatenate(J))), (len(rows), total))
# How far each unknown may stray from the one above it, against about .015 of error in the picture.
stray = np.r_[np.full(9, 9.), np.full(len(ids), .16), np.full(len(pieces), .1), np.full(len(local), .05)]
def solve(A, y, weight, steps=250):
    lean = sparse.diags(np.sqrt(weight) / .015)
    return stray * lsqr(lean @ A @ sparse.diags(stray), lean @ y, damp=1, iter_lim=steps, atol=1e-6, btol=1e-6)[0]
Y = seen.reshape(4, -1)[:, rows].T
best = None
for dx in range(-8, 9, 4):
    for dy in range(-8, 9, 4):
        A = mixing(dx, dy); e = np.median(np.abs(A @ solve(A, Y[:, 2], np.ones(len(rows)), 80) - Y[:, 2]))
        if best is None or e < best[0]: best = (e, dx, dy)
print('picture lines up best at', best[1:], 'typical error', round(best[0], 4))
A = mixing(*best[1:]); X = np.zeros((total, 4))
for c in range(4):
    weight = np.ones(len(rows))
    for _ in range(4): X[:, c] = solve(A, Y[:, c], weight); weight = 1 / np.maximum(1, np.abs(A @ X[:, c] - Y[:, c]) / .03)     # shadows and cranes shouldn't drag a roof along
colour = np.clip(X[8] + X[B0 + owner] + X[P0:L0], .02, .85)
blue, green, red, nir = colour.T; plants = np.clip((nir - red) / (nir + red), 0, 1)
out = {}
for (b, i, _), *v in zip(pieces, red, green, blue, plants): out.setdefault(b, []).append([int(round(q * 1000)) for q in v])
# From above these are the trees over them, as in scan-buildings.py. The game guesses the colour.
for b, fix in json.loads((ROOT / 'campuses/sources.json').read_text())['ubcv']['corrections'].items():
    if fix.get('roof') == 'record': out.pop(b, None)
(ROOT / 'public/campuses/ubcv.roofs.json').write_text(json.dumps(out, separators=(',', ':')))
print('ground', dict(zip('wild lawn bed path road trees water roof'.split(), (X[1:9, [2, 1, 0]] * 1000).round().astype(int).tolist())))
names = {f['properties']['id']: f['properties']['name'] for f in json.loads((ROOT / 'public/campuses/ubcv.json').read_text())['buildings']['features']}
print('roof brightness', np.percentile(green, [2, 10, 25, 50, 75, 90, 98]).round(3), 'planted over .45:', (plants > .45).sum())
main = {b: max((n for n, p in enumerate(pieces) if p[0] == b), key=lambda n: size[n]) for b in scan}
for b in sorted(scan, key=lambda b: -size[main[b]])[:45]: n = main[b]; print(f'{names[b][:44]:46}{size[n]:6.0f} m2  rgb {red[n]:.2f} {green[n]:.2f} {blue[n]:.2f}  plants {plants[n]:.2f}')
