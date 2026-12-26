"""Downloads the ground, surface and mountain heights that the scan scripts read (about 300 MB of requests).

  python scripts/fetch-scans.py

Saves dtm.npy, dsm.npy and far.npy in ~/Library/Caches/ubc-rewind (or $SCANS).
The building and tree scans need a separate download: see README-scans.md.
"""
import json, os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np, rasterio
from pyproj import Transformer
from rasterio.windows import Window
from scipy.ndimage import map_coordinates

ROOT = Path(__file__).resolve().parent.parent
SCANS = Path(os.environ.get('SCANS', Path.home() / 'Library/Caches/ubc-rewind'))
LNG0, LAT0 = json.loads((ROOT / 'campuses/sources.json').read_text())['ubcv']['view']['center']
MX, MZ = 111320 * np.cos(np.radians(LAT0)), 110574
TO_CANADA = Transformer.from_crs(4326, 3979, always_xy=True)
BUCKET = 'https://canelevation-dem.s3.ca-central-1.amazonaws.com/'

def sample(url, xs, zs, name, missing):
    X, Z = np.meshgrid(xs, zs)
    E, N = TO_CANADA.transform(LNG0 + X / MX, LAT0 - Z / MZ)
    with rasterio.open(url) as s:
        c, r = ~s.transform * (E, N)
        nodata = s.nodata
    c, r = c - .5, r - .5
    c0, r0, c1, r1 = int(c.min()) - 2, int(r.min()) - 2, int(c.max()) + 3, int(r.max()) + 3
    A = np.full((r1 - r0, c1 - c0), -99, 'f4')
    def block(at):
        h, w = min(1024, r1 - at[0]), min(1024, c1 - at[1])
        with rasterio.open(url) as s:
            a = s.read(1, window=Window(at[1], at[0], w, h), boundless=True, fill_value=nodata).astype('f4')
        a[(a == nodata) | (a < -500) | (a > 6000)] = -99
        A[at[0] - r0:at[0] - r0 + h, at[1] - c0:at[1] - c0 + w] = a
    with ThreadPoolExecutor(8) as pool: list(pool.map(block, [(i, j) for i in range(r0, r1, 1024) for j in range(c0, c1, 1024)]))
    G = map_coordinates(A, [r - r0, c - c0], order=1, mode='nearest').astype('f4')
    G[G < -20] = missing
    np.save(SCANS / name, G)
    print(name, G.shape, np.nanmin(G), np.nanmax(G))

if __name__ == '__main__':
    SCANS.mkdir(parents=True, exist_ok=True)
    for kind in ('dtm', 'dsm'):
        sample(f'{BUCKET}hrdem-mosaic-1m/2_3-mosaic-1m-{kind}.tif', np.arange(-1500, 2597), np.arange(-1300, 2797), f'{kind}.npy', np.nan)
    sample(f'{BUCKET}mrdem-30/mrdem-30-dsm.tif', np.arange(-40000, 40001, 80), np.arange(-45000, 15001, 80), 'far.npy', 0)
