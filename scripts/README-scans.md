# Where the real shapes come from

You only need this to rebuild the scan files. The finished ones are already in `public/campuses/`.

| Source                                                                                                                                    | Used for                                              | Licence                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------- |
| [HRDEM 1 m](https://open.canada.ca/data/en/dataset/0fe65119-e96e-4a57-8bfe-9d9245fba06b), Natural Resources Canada (2016 laser scan here) | Ground height, and roofs of buildings missing below   | Open Government Licence - Canada                                  |
| [MRDEM 30 m](https://open.canada.ca/data/en/dataset/18752265-bda3-498c-a4ba-9dfb68cb98da), Natural Resources Canada                       | North Shore mountains, Bowen Island                   | Open Government Licence - Canada                                  |
| [Historically changed 3D UBC buildings and landscapes](https://doi.org/10.5683/SP3/QBKO8S), Nan Wang (2021 laser scan)                    | Roof shapes, trees the survey misses                  | CC BY 4.0, credit required                                        |
| [UBC geospatial open data](https://github.com/UBCGeodata/ubc-geospatial-opendata)                                                         | Footprints, paths, roads, lawns, doors, 9,324 trees   | Public domain (PDDL)                                              |
| [Copernicus Sentinel-2](https://dataspace.copernicus.eu/), 23 clear summer views                                                          | Roof colours, and which scanned trees are still there | Free and open. Credit: contains modified Copernicus Sentinel data |

## Rebuild

1. `pip install numpy scipy "shapely>=2.1" rasterio pyshp pyproj pillow`
2. `python scripts/fetch-scans.py`
3. From Nan Wang's page, download the 2021 building and 2021 tree shapefiles. Unzip both into `~/Library/Caches/ubc-rewind/wang/`, so `building_2021.shp` and `tree_2021_pyjoined.shp` sit there.
4. `python scripts/scan-buildings.py`
5. Save OpenStreetMap's answer to `scripts/extras.overpassql` as `~/Library/Caches/ubc-rewind/osm/osm.json`, then `python scripts/scan-extras.py` for the buildings, skybridges, canopies, fields and masts UBC's files leave out (ODbL, credit required)
6. `python scripts/fetch-sky.py`, then `python scripts/scan-ground.py`
7. `node scripts/build-street.mjs` for lamps, benches and stairs, and `node scripts/build-paths.mjs` for the paths students walk on, both from OpenStreetMap (ODbL, credit required). `node scripts/build-bus.mjs` does the same for the 99’s route and stops, and `python scripts/scan-roads.py` for the roads east of Wesbrook Mall
8. `python scripts/scan-roofs.py` for roof colours
9. `node scripts/build-homes.mjs` for the houses, shops and flats next to campus. It reads the same `osm.json` as step 5, and the 1 m laser scan for their heights
10. Save OpenStreetMap's answer to `scripts/streets.overpassql`, then `node scripts/build-beach.mjs saved.json` for Wreck Beach and its trails, and `node scripts/build-cars.mjs saved.json` for the lanes cars drive in and the car parks (ODbL, credit required)
11. `node scripts/thin-trees.mjs` last. From above, one wide oak looks like several trees, so this takes out the scanned ones that stand under a tree UBC's own survey already has

Set `SCANS` to keep the downloads somewhere else.

## Better sources to add by hand

These block scripts but open in a normal browser:

- [City of Vancouver LiDAR 2022](https://opendata.vancouver.ca/explore/dataset/lidar-2022/): about 49 points per square metre. Would sharpen roofs and show buildings finished between 2021 and 2022.
- [City of Vancouver aerial photos 2022](https://opendata.vancouver.ca/explore/dataset/orthophoto-imagery-2022/): 7.5 cm. Would give true roof and ground colours.
