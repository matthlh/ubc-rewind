"""What UBC's own files leave out: other buildings, skybridges, canopies, sports fields and tall masts.

  python scripts/scan-extras.py       run after scan-buildings.py and before scan-ground.py

Positions come from OpenStreetMap (ODbL: credit is required), saved as $SCANS/osm/osm.json by asking
https://overpass-api.de/api/interpreter for the query in scripts/extras.overpassql.
Heights come from the same laser scans as everything else.
"""
import importlib.util, json, os
from pathlib import Path
import numpy as np, shapely
from shapely import STRtree
from shapely.geometry import Point, Polygon
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('scan', HERE / 'scan-buildings.py'); scan = importlib.util.module_from_spec(spec); spec.loader.exec_module(scan)
ROOT, SCANS, MX, MZ, LNG0, LAT0 = scan.ROOT, scan.SCANS, scan.MX, scan.MZ, scan.LNG0, scan.LAT0
# Below ground, with a lawn or a garden on top. UBC lists them with a height, so they came out as solid blocks.
UNDER = ['Rose Garden Parkade', 'University Boulevard Lot']
# A glass room with a carriage in it, which landmarks.js builds.
GLASS = ['Rodney Graham Millennial Time Machine']

at = lambda p: ((p['lon'] - LNG0) * MX, (LAT0 - p['lat']) * MZ)
cm = lambda ring: [round(float(v), 2) for c in list(ring.coords)[:-1] for v in c]
def outline(e):
    if len(e.get('geometry') or []) > 3: return Polygon([at(p) for p in e['geometry']]).buffer(0)
    rings = {k: [Polygon([at(p) for p in m['geometry']]).buffer(0) for m in e.get('members', []) if m.get('role') == k and len(m.get('geometry') or []) > 3] for k in ('outer', 'inner')}
    return unary_union(rings['outer']).difference(unary_union(rings['inner'])) if rings['outer'] else None
def above(g):
    """Ground height, and how far the scan saw something standing above it."""
    x0, z0, x1, z1 = g.bounds; X, Z = np.meshgrid(np.arange(np.floor(x0), x1 + 1), np.arange(np.floor(z0), z1 + 1)); m = shapely.contains_xy(g, X, Z)
    if m.sum() < 3: X, Z = np.array([g.centroid.x]), np.array([g.centroid.y]); m = np.array([True])
    base = scan.at(scan.ground, X[m], Z[m]); return base, scan.at(scan.surface, X[m], Z[m]) - base

elements = [(e, e.get('tags') or {}) for e in json.loads((SCANS / 'osm/osm.json').read_text())['elements']]
campus = json.loads((ROOT / 'public/campuses/ubcv.json').read_text())['buildings']['features']
ours = [scan.affine_transform(scan.shape(f['geometry']), [MX, 0, 0, -MZ, -LNG0 * MX, LAT0 * MZ]).buffer(0) for f in campus]
tree = STRtree(ours); near = unary_union([g.simplify(3).buffer(60, quad_segs=2) for g in ours]); wide = near.buffer(200, quad_segs=2); shapely.prepare(near); shapely.prepare(wide)
out = {'under': [f['properties']['id'] for f in campus if f['properties']['name'] in UNDER + GLASS], 'buildings': [], 'scan': {}, 'roofs': [], 'bridges': [], 'fields': [], 'lanes': [], 'masts': [], 'fountains': []}
assert len(out['under']) == len(UNDER + GLASS)

USE = {'apartments': ('Housing', 'Apartments'), 'residential': ('Housing', 'Apartments'), 'terrace': ('Housing', 'Townhouses'), 'greenhouse': ('Operations', 'Greenhouse'), 'shed': ('Operations', 'Shed'), 'grandstand': ('Athletics', 'Grandstand'), 'university': ('Academic', 'Building')}
for e, t in elements:
    kind = t.get('building')
    if not kind: continue
    g = outline(e)
    if g is None or g.is_empty or not near.contains(g.centroid): continue
    g = g.simplify(.12); base, high = above(g); floor, lift = float(np.median(base)), float(np.percentile(high, 60)); level = lambda k, or_: float(t.get(k) or or_)
    if kind == 'roof':
        # A roof on posts. One on top of a parkade only stands a storey above the deck.
        top = floor + (lift if lift > 2.4 else 4.2); post = min(top - floor, 3.4) if t.get('layer') == '2' else top - floor
        out['roofs'] += [[round(top, 2), round(post, 2), int(t.get('power') == 'generator'), cm(orient(p).exterior)] for p in scan.polygons(g)]
    elif kind in ('bridge', 'corridor'):
        low, high_ = level('building:min_level', 1), level('building:levels', 2)
        if high_ <= low or high_ < 1: continue
        tall = (high_ - low) * 4; ends = float(np.max(base)); top = floor + lift if lift > tall else ends + high_ * 4
        out['bridges'] += [[round(max(top - tall, ends + 2.6), 2), round(max(top, ends + 5.6), 2), cm(orient(p).exterior)] for p in scan.polygons(g)]
    elif g.area > 24 and sum(g.intersection(ours[i]).area for i in tree.query(g)) < .2 * g.area:
        use, plain = USE.get(kind, ('Other', 'Building')); storeys = int(float(t.get('building:levels') or 0)); small = g.area < 120
        # Something tall and ragged over a shed is a tree, not the shed.
        cap = 5 if small else 13 if use == 'Housing' and kind != 'apartments' or g.area < 900 else 45
        seen = 2.2 < lift < cap and np.percentile(high, 80) - np.percentile(high, 35) < 4
        height = float(t['height'].split()[0]) if t.get('height') else storeys * 3.2 + .8 if storeys else lift if seen else 3.2 if g.area < 90 else 9.6 if use == 'Housing' else 4.5
        p = {'id': f"OSM{e['type'][0]}{e['id']}", 'name': t.get('name') or plain, 'code': '', 'year': None, 'height': round(height, 1), 'use': use, 'home': use == 'Housing', 'area': round(g.area), 'built': 'Other', 'floors': storeys or max(1, round(height / 3.4))}
        got = scan.work(({**p, 'year': 1990 if seen else 2026}, g.__geo_interface__, None))
        ll = lambda ring: [[round(x / MX + LNG0, 6), round(LAT0 - z / MZ, 6)] for x, z in ring.coords]
        out['buildings'].append({'type': 'Feature', 'properties': p, 'geometry': {'type': 'MultiPolygon', 'coordinates': [[ll(q.exterior), *map(ll, q.interiors)] for q in map(orient, scan.polygons(g))]}})
        out['scan'][p['id']] = [got['floor'], got['low'], got['roofs']]

# Fields: what they are for, the surface, and the rectangle the lines are measured from.
for e, t in elements:
    if t.get('leisure') not in ('pitch', 'track'): continue
    line = [at(p) for p in e.get('geometry') or []]; sport = (t.get('sport') or '').split(';')[0]; g = outline(e)
    if t['leisure'] == 'track' and g is not None and g.length > 250:
        # The map has its inside and outside edges and says there are eight lanes.
        ring = max(scan.polygons(g), key=lambda q: q.area); lap = Polygon(ring.exterior); wide_ = 2 * ring.area / (ring.exterior.length + ring.interiors[0].length)
        out['lanes'] = [cm(q.exterior) + cm(q.exterior)[:2] for n in range(9) for q in scan.polygons(lap.buffer(-.06 - n * (wide_ - .12) / 8).simplify(.04))]; print('track', round(wide_, 1), 'm wide')
    if g is None or g.is_empty or g.area < 20 or not wide.contains(g.centroid): continue
    for p in scan.polygons(g.simplify(.15)):
        c = np.array(p.minimum_rotated_rectangle.exterior.coords)[:4]; a, b = c[1] - c[0], c[3] - c[0]
        if np.hypot(*a) < np.hypot(*b): a, b = b, a
        mid, turn = c.mean(0), np.arctan2(a[1], a[0]); p = orient(p)
        out['fields'].append([t['leisure'], sport or 'multi', t.get('surface') or ('grass' if sport in ('soccer', 'rugby', 'softball') else ''), [round(float(v), 3) for v in (*mid, turn, np.hypot(*a), np.hypot(*b))], cm(p.exterior), *[cm(r) for r in p.interiors]])

# Floodlights and radio masts: x, z, height, what for (0 light, 1 radio), height of whatever it stands on, lit direction.
pitches = STRtree([Polygon(np.reshape(f[4], (-1, 2))) for f in out['fields']]); shapes = pitches.geometries
for e, t in elements:
    kind = t.get('tower:type', '')
    if e['type'] != 'node' or t.get('man_made') not in ('mast', 'tower') or not ('lighting' in kind or 'communication' in kind) or t.get('highway'): continue
    x, z = at(e); p = Point(x, z)
    if not wide.contains(p): continue
    lit = 'lighting' in kind; roof = 0
    if t.get('tower:construction') == 'building':
        i = tree.query(p.buffer(6), predicate='intersects')
        if len(i): roof = float(np.percentile(above(p.buffer(4))[1], 70))
    height = float(t.get('height') or (14 if lit else 30)); height = max(4, height - roof) if roof else height
    look = shapes[pitches.nearest(p)].centroid
    out['masts'].append([round(x, 1), round(z, 1), round(height, 1), 0 if lit else 1, round(roof, 1), round(float(np.arctan2(look.x - x, look.y - z)), 2)])

for e, t in elements:
    if t.get('amenity') != 'fountain': continue
    g = outline(e) if e['type'] == 'way' else None; p = Point(at(e)) if e['type'] == 'node' else g and g.centroid
    if p and wide.contains(p): out['fountains'].append([round(p.x, 1), round(p.y, 1), round(float(np.sqrt(g.area / np.pi)), 1) if g else 1.6, int(e['type'] == 'way' and t.get('natural') == 'water')])

path = ROOT / 'public/campuses/ubcv.extras.json'; path.write_text(json.dumps(out, separators=(',', ':'), ensure_ascii=False))
print({k: len(v) for k, v in out.items()}, path.stat().st_size // 1024, 'KB')
