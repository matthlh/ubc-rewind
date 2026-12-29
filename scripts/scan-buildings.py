"""Turns laser scans of campus into clean building shapes: real roof levels, slopes and rooftop blocks.

  python scripts/scan-buildings.py            every building
  python scripts/scan-buildings.py Koerner    only names containing "Koerner", with a preview picture

Needs numpy, scipy, shapely>=2.1, rasterio, pyshp, pyproj, pillow, and the source files that
scripts/README-scans.md lists, in ~/Library/Caches/ubc-rewind (or $SCANS).
"""
import json, os, sys, time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
import shapefile, shapely
from pyproj import Transformer
from rasterio import features
from scipy import ndimage
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
from shapely.affinity import affine_transform, rotate
from shapely.geometry import shape, box, MultiPolygon, Polygon
from shapely.geometry.polygon import orient

ROOT = Path(__file__).resolve().parent.parent
SCANS = Path(os.environ.get('SCANS', Path.home() / 'Library/Caches/ubc-rewind'))
SOURCE = json.loads((ROOT / 'campuses/sources.json').read_text())['ubcv']
LNG0, LAT0 = SOURCE['view']['center']
# Where the scan is of trees and not of the roof: a flat roof at the height in the record instead.
BY_RECORD = {id for id, fix in SOURCE['corrections'].items() if fix.get('roof') == 'record'}
MX, MZ = 111320 * np.cos(np.radians(LAT0)), 110574
GX0, GZ0 = -1500, -1300            # corner of the 1 m ground and surface grids
UTM = Transformer.from_crs(26910, 4326, always_xy=True)
CELL, SMALLEST = .4, 5.            # metres, square metres

ground = np.load(SCANS / 'dtm.npy', mmap_mode='r')
surface = np.load(SCANS / 'dsm.npy', mmap_mode='r')

def at(grid, x, z):
    v = ndimage.map_coordinates(np.asarray(grid[max(0, int(np.min(z)) - GZ0 - 3):int(np.max(z)) - GZ0 + 4, max(0, int(np.min(x)) - GX0 - 3):int(np.max(x)) - GX0 + 4]),
        [np.asarray(z) - GZ0 - max(0, int(np.min(z)) - GZ0 - 3), np.asarray(x) - GX0 - max(0, int(np.min(x)) - GX0 - 3)], order=1, mode='nearest')
    return np.nan_to_num(v)

def polygons(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [p for q in getattr(g, 'geoms', []) for p in polygons(q)]

def heading(g):
    """The direction most of the walls run, so roofs are cut square to the building."""
    tot = 0j
    for p in polygons(g):
        c = np.array(p.exterior.coords); d = np.diff(c, axis=0); L = np.hypot(*d.T); tot += np.sum(L * np.exp(4j * np.arctan2(d[:, 1], d[:, 0])))
    return np.degrees(np.angle(tot) / 4)

def roof_of(name, g, points):
    """[(polygon, a, b, c)] where height = a*x + b*z + c."""
    turn, mid = heading(g), g.centroid
    h = rotate(g, -turn, origin=mid)
    x0, z0, x1, z1 = h.bounds
    x0 -= 1.2; z0 -= 1.2
    W, H = int((x1 - x0) / CELL) + 4, int((z1 - z0) / CELL) + 4
    X, Z = np.meshgrid(x0 + (np.arange(W) + .5) * CELL, z0 + (np.arange(H) + .5) * CELL)
    t = np.radians(turn); RX = mid.x + (X - mid.x) * np.cos(t) - (Z - mid.y) * np.sin(t); RZ = mid.y + (X - mid.x) * np.sin(t) + (Z - mid.y) * np.cos(t)
    if points is not None:
        f = LinearNDInterpolator(points[:, :2] , points[:, 2]); hgt = f(RX, RZ)
        if np.isnan(hgt).any(): bad = np.isnan(hgt); hgt[bad] = NearestNDInterpolator(points[:, :2], points[:, 2])(RX[bad], RZ[bad])
    else: hgt = at(surface, RX, RZ)
    earth = at(ground, RX, RZ)
    core = features.rasterize([(h.buffer(-.75), 1)], (H, W), transform=(CELL, 0, x0, 0, CELL, z0)) if not h.buffer(-.75).is_empty else np.zeros((H, W), 'u1')
    solid = features.rasterize([(h, 1)], (H, W), transform=(CELL, 0, x0, 0, CELL, z0), all_touched=True)
    if core.sum() < 12: core = solid
    # Walls blur the scan near the edge, so carry the roof outwards from half a metre in.
    def spread(a, ok): return a[tuple(ndimage.distance_transform_edt(~ok, return_distances=False, return_indices=True))]
    hgt = ndimage.median_filter(spread(hgt, core > 0), 5)
    soft = ndimage.gaussian_filter(hgt, 1.)
    gz, gx = np.gradient(soft, CELL)
    slope = np.hypot(gx, gz)
    # Steps between levels are steeper than any roof on campus.
    step = np.maximum(ndimage.maximum_filter(hgt, 3) - ndimage.minimum_filter(hgt, 3), 0) > 1.1
    face = np.where(slope < .13, 0, 1 + (np.round(np.arctan2(gz, gx) / (np.pi / 2)).astype(int) % 4))
    face = ndimage.median_filter(face, 7)
    label = np.zeros((H, W), int); n = 0
    for k in range(5):
        lab, m = ndimage.label((face == k) & ~step)
        label[lab > 0] = lab[lab > 0] + n; n += m
    # Flat neighbours at different heights can touch through a gentle blur, so split those by height as well.
    out = np.zeros_like(label); n = 0
    for i, sl in enumerate(ndimage.find_objects(label), 1):
        m = label[sl] == i
        v = hgt[sl][m]
        if face[sl][m][0] == 0 and np.ptp(np.percentile(v, [4, 96])) > .9:
            hist, edges = np.histogram(v, np.arange(v.min() - .3, v.max() + .6, .3)); hist = ndimage.gaussian_filter1d(hist.astype(float), 1)
            top = [j for j in range(len(hist)) if hist[j] > len(v) * .04 and hist[j] == hist[max(0, j - 2):j + 3].max()]
            if len(top) > 1:
                c = edges[top] + .15; near = np.abs(hgt[sl][..., None] - c).argmin(-1)
                for j in range(len(top)):
                    lab, k = ndimage.label(m & (near == j)); out[sl][lab > 0] = lab[lab > 0] + n; n += k
                continue
        n += 1; out[sl][m] = n
    size = np.bincount(out.ravel(), weights=(solid.ravel() > 0)) * CELL * CELL; size[0] = 0
    # Drop slivers: anything a metre-wide brush can't fit into.
    keep = np.zeros(len(size), bool)
    for i, sl in enumerate(ndimage.find_objects(out), 1):
        if sl and size[i] >= SMALLEST and ndimage.binary_erosion(np.pad(out[sl] == i, 1), iterations=2).sum() * CELL * CELL > 1.2: keep[i] = True
    if not keep.any(): out[:] = 1; keep = np.array([False, True])
    ok = keep[out]
    out = spread(out, ok)
    # Fit each piece, then join touching pieces that describe the same surface.
    fits = {}
    def fit(i):
        m = (out == i) & ok & (core > 0)
        if m.sum() < 8: m = out == i
        x, z, y = RX[m] - mid.x, RZ[m] - mid.y, hgt[m]
        A = np.c_[x, z, np.ones(len(x))]
        p = np.linalg.lstsq(A, y, rcond=None)[0]
        for _ in range(3):
            r = np.abs(A @ p - y); good = r <= max(.15, np.percentile(r, 80)); p = np.linalg.lstsq(A[good], y[good], rcond=None)[0]
        if np.hypot(p[0], p[1]) < .07 or np.hypot(p[0], p[1]) > 1.6: p = np.array([0, 0, np.median(y)])
        return p
    ids = [i for i in np.unique(out) if i]
    for i in ids: fits[i] = fit(i)
    merged = True
    while merged and len(fits) > 1:
        merged = False
        pairs = set()
        for a, b in ((out[:, 1:], out[:, :-1]), (out[1:], out[:-1])):
            d = a != b; pairs |= set(map(tuple, np.unique(np.sort(np.c_[a[d], b[d]], 1), axis=0)))
        for a, b in sorted(pairs):
            if a not in fits or b not in fits: continue
            m = ndimage.binary_dilation(out == a) & ndimage.binary_dilation(out == b)
            x, z = RX[m] - mid.x, RZ[m] - mid.y
            gap = np.abs((fits[a][0] - fits[b][0]) * x + (fits[a][1] - fits[b][1]) * z + fits[a][2] - fits[b][2]).mean()
            bend = np.hypot(*(fits[a][:2] - fits[b][:2]))
            if gap < .45 and bend < .09: out[out == b] = a; del fits[b]; fits[a] = fit(a); merged = True
    raw = [(shape(s), int(v)) for s, v in features.shapes(out.astype('int32'), transform=(CELL, 0, x0, 0, CELL, z0))]
    neat = shapely.coverage_simplify([p for p, _ in raw], .55 if g.area > 150 else .4) if len(raw) > 1 else [p for p, _ in raw]
    res = []
    for p, (_, i) in zip(neat, raw):
        a, b, c = fits[i]
        for q in polygons(p.intersection(h)):
            if q.area < 1.5: continue
            q = rotate(q, turn, origin=mid)
            y = a * (q.centroid.x - mid.x) + b * (q.centroid.y - mid.y) + c
            if y - float(at(ground, [q.centroid.x], [q.centroid.y])[0]) < 1.9 and q.area > 12: continue   # an open court, not a roof
            res.append((q, a, b, c - a * mid.x - b * mid.y))
    return res

def work(job):
    p, g, pts = job
    g = shape(g)
    if not g.is_valid: g = g.buffer(0)
    ring = g.buffer(1.5)
    edge = np.array([q for r in polygons(ring) for q in shapely.segmentize(r.exterior, 2).coords])
    base = at(ground, edge[:, 0], edge[:, 1])
    low, floor = float(base.min()), float(np.median(base))
    want = p['height']
    parts, how = [], 'record'
    try:
        if p['id'] in BY_RECORD: pass
        elif pts is not None: parts, how = roof_of(p['name'], g, pts), 'scan 2021'
        elif (p['year'] or 1990) < 2016: parts, how = roof_of(p['name'], g, None), 'scan 2016'
    except Exception as e: parts, how = [], f'record ({type(e).__name__}: {e})'
    if parts:
        area = np.array([q.area for q, *_ in parts]); top = np.array([a * q.centroid.x + b * q.centroid.y + c for q, a, b, c in parts])
        mean = (area * top).sum() / area.sum() - floor
        # Not built yet when the scan was flown, or mostly missing from it.
        if area.sum() < .45 * g.area or mean < 1.8 or ((p['year'] or 0) >= 2020 and mean < .5 * want): parts, how = [], 'record'
    if not parts: parts = [(q, 0, 0, floor + want) for q in polygons(g)]
    cm = lambda ring: [round(float(v), 2) for c in ring.coords[:-1] for v in c]
    return {'id': p['id'], 'name': p['name'], 'how': how, 'floor': round(floor, 2), 'low': round(low, 2),
        'roofs': [[round(float(a), 4), round(float(b), 4), round(float(c), 2), cm(q.exterior), *[cm(r) for r in q.interiors if Polygon(r).area > 2]] for q, a, b, c in ((orient(q), a, b, c) for q, a, b, c in parts)]}

def jobs(only):
    d = json.loads((ROOT / 'public/campuses/ubcv.json').read_text())
    r = shapefile.Reader(str(SCANS / 'wang/building_2021.shp'))
    flat = lambda g: affine_transform(shape(g), [MX, 0, 0, -MZ, -LNG0 * MX, LAT0 * MZ])
    todo = [(f['properties'], flat(f['geometry'])) for f in d['buildings']['features'] if not only or only.lower() in f['properties']['name'].lower()]
    boxes, cache = [], {}
    for i in range(len(r)):
        b = r.shape(i).bbox; lng, lat = UTM.transform([b[0], b[2], b[0], b[2]], [b[1], b[3], b[3], b[1]]); x = (np.array(lng) - LNG0) * MX; z = (LAT0 - np.array(lat)) * MZ
        boxes.append(box(x.min(), z.min(), x.max(), z.max()))
    def load(i):
        if i not in cache:
            s = r.shape(i); q = np.array(s.points); lng, lat = UTM.transform(q[:, 0], q[:, 1])
            a = np.c_[(lng - LNG0) * MX, (LAT0 - lat) * MZ, np.array(s.z)]
            a = a[np.lexsort((-a[:, 2], a[:, 1].round(2), a[:, 0].round(2)))]     # one point per spot, the highest
            k = a[:, :2].round(2); cache[i] = a[np.r_[True, (k[1:] != k[:-1]).any(1)]]
        return cache[i]
    tree = shapely.STRtree(boxes)
    for p, g in todo:
        b, got = g.buffer(2).bounds, []
        for i in tree.query(g):
            a = load(i); m = (a[:, 0] > b[0]) & (a[:, 0] < b[2]) & (a[:, 1] > b[1]) & (a[:, 1] < b[3]); got.append(a[m])
        pts = np.concatenate(got) if got else np.zeros((0, 3))
        if len(pts):
            inside = shapely.contains_xy(g.buffer(1.2), pts[:, 0], pts[:, 1]); pts = pts[inside]
            if inside.sum() < 25 or shapely.MultiPoint(pts[:, :2]).convex_hull.area < .5 * g.area: pts = np.zeros((0, 3))
        yield p, g.__geo_interface__, pts if len(pts) else None

if __name__ == '__main__':
    only, t0 = (sys.argv[1] if len(sys.argv) > 1 else ''), time.time()
    todo = list(jobs(only)); print(len(todo), 'buildings loaded', round(time.time() - t0, 1), 's', flush=True)
    with ProcessPoolExecutor(8) as pool: done = list(pool.map(work, todo, chunksize=4))
    from collections import Counter
    print(Counter(d['how'][:20] for d in done), 'roof pieces', sum(len(d['roofs']) for d in done), round(time.time() - t0, 1), 's')
    for d in done:
        if '(' in d['how']: print(d['name'], d['how'])
    if only: Path('/tmp/scan-preview.json').write_text(json.dumps(done))
    else:
        out = {d['id']: [d['floor'], d['low'], d['roofs']] for d in done}
        (ROOT / 'public/campuses/ubcv.scan.json').write_text(json.dumps(out, separators=(',', ':'))); print(os.path.getsize(ROOT / 'public/campuses/ubcv.scan.json') // 1024, 'KB')
