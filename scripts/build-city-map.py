"""Bake an OpenStreetMap extract of Metro Vancouver into lib/city-map.json.

Input: the JSON answer of an Overpass query (`out geom`) for the bounding box below:
coastline, natural=water, waterway=riverbank, leisure=park|nature_reserve and
highway=motorway|trunk|primary. See scripts/city-map.overpassql.

    python scripts/build-city-map.py osm.json        # needs shapely (pip install shapely)

Output units are the 3D city's map units (MAP.kmPerUnit km each), x to the east and
z to the south, centred on MAP.lat0 / MAP.lon0. Map data (c) OpenStreetMap contributors, ODbL.
"""
import json, math, sys
from shapely.geometry import LineString, Polygon, MultiPolygon, Point
from shapely.ops import linemerge, polygonize, unary_union

LAT0, LON0, KM = 49.24, -123.0, 0.5           # keep in step with MAP in lib/city.ts
S, W, N, E = 49.03, -123.30, 49.37, -122.72      # the part of the box that is drawn
KX = math.cos(math.radians(LAT0)) * 111.32 / KM
KZ = 111.2 / KM
WATER_SEEDS = [(49.20, -123.25), (49.30, -123.05), (49.34, -122.92), (49.05, -122.95), (49.28, -123.18), (49.12, -123.26)]

def xz(lat, lon):
    return ((lon - LON0) * KX, (LAT0 - lat) * KZ)

def line(geom):
    return [xz(p["lat"], p["lon"]) for p in geom]

frame = Polygon([xz(N, W), xz(N, E), xz(S, E), xz(S, W)])

def rings(poly, tol):
    poly = poly.simplify(tol, preserve_topology=True)
    out = []
    for p in (poly.geoms if isinstance(poly, MultiPolygon) else [poly]):
        if p.is_empty or p.area < 0.05:
            continue
        r = lambda c: [[round(x, 1), round(z, 1)] for x, z in list(c.coords)[:-1]]
        out.append([r(p.exterior)] + [r(i) for i in p.interiors if Polygon(i).area > 0.3])
    return out

def area_polys(el):
    if el["type"] == "way":
        pts = line(el["geometry"])
        return [Polygon(pts)] if len(pts) >= 4 and pts[0] == pts[-1] else []
    outers = [LineString(line(m["geometry"])) for m in el.get("members", []) if m.get("role") == "outer" and m.get("geometry")]
    inners = [LineString(line(m["geometry"])) for m in el.get("members", []) if m.get("role") == "inner" and m.get("geometry")]
    o = list(polygonize(unary_union(outers))) if outers else []
    i = list(polygonize(unary_union(inners))) if inners else []
    shape = unary_union(o)
    if i:
        shape = shape.difference(unary_union(i))
    return [shape] if not shape.is_empty else []

def main(path):
    els = json.load(open(path, encoding="utf-8"))["elements"]
    coast, water, parks, major, primary = [], [], [], [], []
    for el in els:
        t = el.get("tags", {})
        if t.get("natural") == "coastline" and el["type"] == "way":
            coast.append(LineString(line(el["geometry"])))
        elif t.get("natural") == "water" or t.get("waterway") == "riverbank":
            water += area_polys(el)
        elif t.get("leisure") in ("park", "nature_reserve"):
            parks += area_polys(el)
        elif el["type"] == "way" and t.get("highway") in ("motorway", "trunk"):
            major.append(LineString(line(el["geometry"])))
        elif el["type"] == "way" and t.get("highway") == "primary":
            primary.append(LineString(line(el["geometry"])))

    # Land: split the frame along the coastline and keep the faces with no water seed in them.
    cut = unary_union([c.intersection(frame) for c in coast] + [frame.exterior])
    seeds = [Point(*xz(*s)) for s in WATER_SEEDS]
    land = unary_union([f for f in polygonize(cut) if not any(f.contains(s) for s in seeds)])

    def clip_areas(polys, min_area):
        polys = [p.buffer(0).intersection(frame) for p in polys]
        return unary_union([p for p in polys if not p.is_empty and p.area >= min_area])

    def lines(ls, tol):
        merged = unary_union([l.intersection(frame) for l in ls])
        merged = linemerge(merged) if merged.geom_type == "MultiLineString" else merged
        geoms = [g.simplify(tol) for g in getattr(merged, "geoms", [merged])]
        return [[[round(x, 1), round(z, 1)] for x, z in g.coords] for g in geoms if g.length > 0.6]

    out = {
        "credit": "Map data (c) OpenStreetMap contributors, ODbL",
        "kmPerUnit": KM, "lat0": LAT0, "lon0": LON0,
        "bounds": [round(v, 1) for v in frame.bounds],
        "land": rings(land, 0.12),
        "water": rings(clip_areas(water, 1.0), 0.15),
        "parks": rings(clip_areas(parks, 1.5), 0.15),
        "major": lines(major, 0.15),
        "primary": lines(primary, 0.2),
    }
    dst = "lib/city-map.json"
    with open(dst, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print(dst, {k: len(v) for k, v in out.items() if isinstance(v, list)})

if __name__ == "__main__":
    main(sys.argv[1])
