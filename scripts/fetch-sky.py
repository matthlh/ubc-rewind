"""Downloads clear satellite views of campus, for true roof colours. Needs numpy, rasterio, pyproj.

Copernicus Sentinel-2 surface reflectance, 10 m, free and open. Saves $SCANS/sky.npz:
  views  (view, band, row, col), reflectance 0 to 1, bands blue green red near-infrared
"""
import json, os, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np, rasterio
from pyproj import Transformer
from rasterio.windows import from_bounds

SCANS = Path(os.environ.get('SCANS', Path.home() / 'Library/Caches/ubc-rewind'))
WEST, SOUTH, EAST, NORTH = -123.272, 49.240, -123.222, 49.281
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MAX_RETRY='4', GDAL_HTTP_RETRY_DELAY='1')

ask = {'collections': ['sentinel-2-l2a'], 'intersects': {'type': 'Point', 'coordinates': [-123.249, 49.262]}, 'datetime': '2024-04-01T00:00:00Z/2026-12-01T00:00:00Z', 'query': {'eo:cloud_cover': {'lt': 1}}, 'limit': 100}
req = urllib.request.Request('https://earth-search.aws.element84.com/v1/search', json.dumps(ask).encode(), {'content-type': 'application/json', 'user-agent': 'campus-map-build/1.0'})
found = [f for f in json.load(urllib.request.urlopen(req, timeout=60))['features'] if '-05-01' <= f['properties']['datetime'][4:10] <= '-09-10' and '10UDV' in f['id']]
print(len(found), 'clear summer views', found[0]['properties'].get('earthsearch:boa_offset_applied'))

to_utm = Transformer.from_crs(4326, 32610, always_xy=True)
xs, ys = to_utm.transform([WEST, EAST, WEST, EAST], [SOUTH, SOUTH, NORTH, NORTH])
box = [np.floor(min(xs) / 10) * 10, np.floor(min(ys) / 10) * 10, np.ceil(max(xs) / 10) * 10, np.ceil(max(ys) / 10) * 10]

def read(f):
    offset = 0 if f['properties'].get('earthsearch:boa_offset_applied', True) else -1000
    out = []
    for band in ('blue', 'green', 'red', 'nir'):
        with rasterio.open('/vsicurl/' + f['assets'][band]['href']) as r:
            assert r.crs.to_epsg() == 32610
            a = r.read(1, window=from_bounds(*box, r.transform)).astype('f4')
        out.append(np.where(a > 0, (a + offset) / 10000, np.nan))
    return np.stack(out)

with ThreadPoolExecutor(8) as pool: views = np.stack(list(pool.map(read, found)))
np.savez_compressed(SCANS / 'sky.npz', views=views, box=box, days=[f['properties']['datetime'][:10] for f in found])
print(views.shape, 'missing', np.isnan(views).mean(), 'typical', np.nanmedian(views, axis=(0, 2, 3)))
