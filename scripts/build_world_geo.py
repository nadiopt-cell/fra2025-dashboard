#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build public/data/world-110m.geojson from world-atlas/countries-110m.json.

What it does
------------
1. Decodes the TopoJSON countries layer into GeoJSON polygons (delta + transform).
2. Drops Antarctica (the dashboard does not show it) and degenerate slivers.
3. Cuts polygons that cross the antimeridian (+/-180 deg) into parts that lie
   entirely in [-180, 180] using the `antimeridian` package (Russia, Fiji, USA,
   New Zealand, ...).  After the cut no ring has a segment with |dlon| > 180.
4. Maps each feature id (ISO 3166-1 numeric) to ISO3 via src/lib/worldIso.json and
   stores it as feature.properties.name (unique) + iso3.  Features without an ISO3
   match (Taiwan, Kosovo, W. Sahara, ...) get a synthetic name 'X-<slug>' so they
   are rendered as "no data" and never collide with FRA countries.
5. Rounds coordinates to 2 decimals (the source is a 1:110m dataset) and writes
   compact GeoJSON.

Run manually:  python scripts/build_world_geo.py
It is also invoked by scripts/extract_data.py, so `python scripts/extract_data.py`
regenerates both the JSON tables and the map geometry.

Requires:  pip install antimeridian shapely   (and `npm ci` for world-atlas)
"""
import json
import re
import warnings
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOPO_PATH = ROOT / "node_modules" / "world-atlas" / "countries-110m.json"
ISO_PATH = ROOT / "src" / "lib" / "worldIso.json"
OUT_PATH = ROOT / "public" / "data" / "world-110m.geojson"
SKIP_IDS = {"010"}  # Antarctica


def _decode_arcs(topo):
    transform = topo.get("transform")
    sx, sy = transform["scale"] if transform else (1.0, 1.0)
    tx, ty = transform["translate"] if transform else (0.0, 0.0)
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x += dx
            y += dy
            pts.append([x * sx + tx, y * sy + ty])
        arcs.append(pts)
    return arcs


def _ring_from_arcs(refs, arcs):
    ring = []
    for i, ref in enumerate(refs):
        pts = arcs[ref] if ref >= 0 else list(reversed(arcs[~ref]))
        ring.extend(pts if i == 0 else pts[1:])
    if ring and ring[0] != ring[-1]:
        ring.append(ring[0])
    return ring


def _clean_ring(ring):
    """Remove consecutive duplicates, close the ring, drop degenerate rings."""
    if not ring:
        return None
    out = [ring[0]]
    for p in ring[1:]:
        if p != out[-1]:
            out.append(p)
    if out[0] != out[-1]:
        out.append(out[0])
    distinct = {(round(p[0], 6), round(p[1], 6)) for p in out}
    if len(out) < 4 or len(distinct) < 3:
        return None
    return out


def _decode_geometry(geom, arcs):
    def poly_from_rings(refs_list):
        rings = []
        for idx, refs in enumerate(refs_list):
            cleaned = _clean_ring(_ring_from_arcs(refs, arcs))
            if idx == 0:
                if cleaned is None:
                    return None  # exterior ring is degenerate -> drop the whole polygon
                rings.append(cleaned)
            elif cleaned is not None:
                rings.append(cleaned)
        return rings

    if geom["type"] == "Polygon":
        poly = poly_from_rings(geom["arcs"])
        if poly is None:
            return None
        return {"type": "Polygon", "coordinates": poly}

    if geom["type"] == "MultiPolygon":
        polygons = []
        for polygon in geom["arcs"]:
            decoded = poly_from_rings(polygon)
            if decoded is not None:
                polygons.append(decoded)
        if not polygons:
            return None
        return {"type": "MultiPolygon", "coordinates": polygons}

    raise ValueError("unsupported geometry type: %s" % geom["type"])


def _slug(text):
    return re.sub(r"[^A-Za-z0-9]+", "_", text).strip("_") or "unknown"


def _round_coords(geometry, ndigits=2):
    def rc(pt):
        lon = round(min(180.0, max(-180.0, float(pt[0]))), ndigits)
        lat = round(min(90.0, max(-90.0, float(pt[1]))), ndigits)
        return [lon, lat]

    if geometry["type"] == "Polygon":
        return {"type": "Polygon", "coordinates": [[rc(p) for p in ring] for ring in geometry["coordinates"]]}
    return {"type": "MultiPolygon", "coordinates": [[[rc(p) for p in ring] for ring in poly] for poly in geometry["coordinates"]]}


def ring_jumps(geometry):
    """List of segments (ring index, start, end) whose |dlon| > 180."""
    polys = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
    jumps = []
    for poly in polys:
        for ring in poly:
            for a, b in zip(ring, ring[1:]):
                if abs(b[0] - a[0]) > 180.0:
                    jumps.append((a, b))
    return jumps


def iter_rings(geometry):
    polys = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
    for poly in polys:
        for ring in poly:
            yield ring


def build_world_geo(topology_path=TOPO_PATH, iso_path=ISO_PATH, out_path=OUT_PATH, verbose=True):
    try:
        from antimeridian import fix_geojson
    except ImportError as exc:  # pragma: no cover
        raise SystemExit("Install geometry dependencies: python -m pip install antimeridian shapely") from exc

    topo = json.loads(Path(topology_path).read_text(encoding="utf-8"))
    iso_map = json.loads(Path(iso_path).read_text(encoding="utf-8"))
    arcs = _decode_arcs(topo)
    features = []
    cut_names = []
    dropped_degenerate = []
    used_names = set()

    for geom in topo["objects"]["countries"]["geometries"]:
        gid = "" if geom.get("id") is None else str(geom["id"])
        if gid in SKIP_IDS:
            continue
        raw_name = (geom.get("properties") or {}).get("name", "unknown")
        iso3 = iso_map.get(gid)
        if iso3:
            name = iso3
        else:
            name = "X-" + (gid if gid else _slug(raw_name))
        if name in used_names:
            name = f"{name}-{len(used_names)}"
        used_names.add(name)

        decoded = _decode_geometry(geom, arcs)
        if decoded is None:
            dropped_degenerate.append(raw_name)
            continue

        feature = {
            "type": "Feature",
            "properties": {"name": name, "iso3": iso3, "name_en": raw_name},
            "geometry": decoded,
        }
        before = len(ring_jumps(decoded))
        # fix_winding=True: world-atlas rings are clockwise; antimeridian expects
        # RFC 7946 (counter-clockwise exteriors) and re-orients them safely.
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            fixed = fix_geojson(feature, fix_winding=True)
        after = len(ring_jumps(fixed["geometry"]))
        if after:
            raise ValueError(f"antimeridian fix failed for {raw_name}: {after} segments with |dlon| > 180")
        if before:
            cut_names.append(raw_name)
        fixed["geometry"] = _round_coords(fixed["geometry"])

        # final sanity check after rounding
        if ring_jumps(fixed["geometry"]):
            raise ValueError(f"rounding introduced antimeridian jump in {raw_name}")
        fixed["properties"] = {"name": name, "iso3": iso3, "name_en": raw_name}
        features.append(fixed)

    fc = {"type": "FeatureCollection", "features": features}
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(fc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    if verbose:
        n_points = sum(len(r) for f in features for r in iter_rings(f["geometry"]))
        print(f"  wrote {out_path.relative_to(ROOT)} ({out_path.stat().st_size / 1024:.1f} KB, "
              f"{len(features)} features, {n_points} vertices)")
        print(f"  antimeridian cut applied to: {', '.join(cut_names) or 'none'}")
        if dropped_degenerate:
            print(f"  dropped degenerate polygons: {', '.join(dropped_degenerate)}")
    return {"features": len(features), "cut": cut_names, "dropped": dropped_degenerate}


if __name__ == "__main__":
    build_world_geo()
