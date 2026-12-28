import * as echarts from 'echarts/core';

export const WORLD_MAP_NAME = 'fra-world';

/**
 * Antimeridian-safe world geometry (110m) built by scripts/build_world_geo.py from
 * world-atlas and stored next to the other data files. Coordinates are plain
 * lon/lat in [-180, 180]; polygons crossing +/-180 (Russia, Fiji) are already cut.
 */
export const WORLD_GEO_URL = `${import.meta.env.BASE_URL}data/world-110m.geojson`;

let pending: Promise<any> | null = null;

/** Fetch the GeoJSON through BASE_URL and register it as an ECharts map (cached). */
export function loadWorldMap(): Promise<any> {
  if (!pending) {
    pending = fetch(WORLD_GEO_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`Failed to load ${WORLD_GEO_URL}: ${r.status}`);
        return r.json();
      })
      .then((geo) => {
        echarts.registerMap(WORLD_MAP_NAME as any, geo as any);
        return geo;
      })
      .catch((e) => {
        pending = null; // allow a retry after a transient failure
        throw e;
      });
  }
  return pending;
}
