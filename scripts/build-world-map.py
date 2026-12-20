#!/usr/bin/env python3
"""Bake lib/world-map.json for the world job city from Natural Earth 1:110m land.

Source: Natural Earth, ne_110m_land (public domain),
https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_land.geojson

Usage: python3 scripts/build-world-map.py path/to/ne_110m_land.geojson [lib/world-map.json]
Projection: equirectangular, x = lon * SCALE, z = -lat * SCALE (north is -z), Antarctica dropped.
"""
import json
import sys

SCALE = 0.3
MIN_LAT = -58.0


def project(lon, lat):
    return [round(lon * SCALE, 2), round(-lat * SCALE, 2)]


def thin(ring, step=0.25):
    """Drop points closer than `step` units to the last kept one (keeps the shape at this scale)."""
    out = [ring[0]]
    for p in ring[1:]:
        if abs(p[0] - out[-1][0]) + abs(p[1] - out[-1][1]) >= step:
            out.append(p)
    return out if len(out) >= 4 else []


def main():
    src = sys.argv[1]
    dst = sys.argv[2] if len(sys.argv) > 2 else 'lib/world-map.json'
    data = json.load(open(src, encoding='utf-8'))
    land = []
    for f in data['features']:
        g = f['geometry']
        polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
        for poly in polys:
            outer = poly[0]
            if max(lat for _, lat in outer) < MIN_LAT:
                continue
            rings = [thin([project(lon, lat) for lon, lat in r]) for r in poly]
            rings = [r for r in rings if r]
            if rings and len(rings[0]) >= 4:
                land.append(rings)
    out = {'credit': 'Natural Earth (public domain)', 'scale': SCALE, 'land': land}
    json.dump(out, open(dst, 'w'), separators=(',', ':'))
    print(dst, len(land), 'polygons')


if __name__ == '__main__':
    main()
