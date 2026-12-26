"""Roads UBC's own files leave out (mostly the University Endowment Lands, east of Wesbrook Mall), from OpenStreetMap.

Usage: python scripts/scan-roads.py [saved-osm.json]
Writes public/campuses/ubcv.roads.json: polygons in the same shape as "hard" in ubcv.world.json. ODbL, credit required.
"""
import json
import sys
from pathlib import Path

from shapely import make_valid
from shapely.geometry import LineString, MultiPolygon, Polygon, box
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parent.parent
OSM = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / 'Library/Caches/ubc-rewind/osm/osm.json'
CAMPUS = ROOT / 'public/campuses'
MAPPED = box(-1480, -1280, 2570, 2770)
LANE = 3.4
# Width in metres when nobody has written one down.
WIDTH = {'secondary': 7.4, 'secondary_link': 5, 'tertiary': 9, 'tertiary_link': 5, 'primary': 7.4, 'residential': 8, 'unclassified': 8, 'service': 5, 'busway': 7}

world = json.loads((CAMPUS / 'ubcv.world.json').read_text())
(lng, lat), (mx, mz) = world['origin'], world['scale']


def width(tags):
    for key in ('width', 'est_width'):
        try:
            return min(20, max(3, float(tags[key].split()[0])))
        except (KeyError, ValueError):
            pass
    kind = tags['highway']
    if tags.get('service') in ('parking_aisle', 'driveway', 'drive-through', 'alley'):
        return 4.5
    try:
        return max(int(tags['lanes']) * LANE + 0.8, 5)
    except (KeyError, ValueError):
        return WIDTH[kind]


def polygon(entry):
    rings = [[(r[i], r[i + 1]) for i in range(0, len(r), 2)] for r in entry[1:]]
    return make_valid(Polygon(rings[0], rings[1:]))


known = unary_union([polygon(h) for h in world['hard']])
roads = []
for e in json.loads(OSM.read_text())['elements']:
    tags = e.get('tags', {})
    if e['type'] != 'way' or tags.get('highway') not in WIDTH or tags.get('tunnel') == 'yes' or len(e.get('geometry', [])) < 2:
        continue
    line = LineString([((p['lon'] - lng) * mx, (lat - p['lat']) * mz) for p in e['geometry']])
    roads.append(line.buffer(width(tags) / 2, cap_style='round', join_style='round', quad_segs=3))
# Only what is missing. A sliver along the edge of a road we already have would only flicker.
gap = unary_union(roads).intersection(MAPPED).difference(known.buffer(0.3)).buffer(-0.7).buffer(0.7)
parts = [p.simplify(0.25) for p in (gap.geoms if isinstance(gap, MultiPolygon) else [gap]) if p.area > 25]
flat = lambda ring: [round(v, 1) for x, z in list(ring.coords)[:-1] for v in (x, z)]
out = [['road', flat(p.exterior), *(flat(r) for r in p.interiors if Polygon(r).area > 4)] for p in parts]
path = CAMPUS / 'ubcv.roads.json'
path.write_text(json.dumps({'credit': '© OpenStreetMap contributors, ODbL', 'hard': out}, ensure_ascii=False, separators=(',', ':')) + '\n')
print(f'{len(out)} pieces, {sum(p.area for p in parts) / 1e4:.1f} hectares, {path.stat().st_size // 1024} KB')
