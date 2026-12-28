import * as echarts from 'echarts/core';
import { feature } from 'topojson-client';
import topo from 'world-atlas/countries-110m.json';
import worldIso from './worldIso.json';

let registered = false;
export const WORLD_MAP_NAME = 'fra-world';

/**
 * Build a GeoJSON from world-atlas (110m) and register it in ECharts.
 * Feature "name" is replaced by the UN M49 numeric code (zero padded), which is
 * the key used by the FRA country CSV, so joins do not depend on country spelling.
 */
export function ensureWorldMap(): void {
  if (registered) return;
  const fc: any = feature(topo as any, (topo as any).objects.countries);
  fc.features = fc.features.filter((f: any) => String(f.id) !== '010');
  for (const f of fc.features) {
    const id = f.id === undefined || f.id === null ? '' : String(f.id);
    const iso = (worldIso as Record<string, string>)[id];
    f.properties = { ...(f.properties || {}), name: iso || `X${id || 'none'}` };
  }
  echarts.registerMap(WORLD_MAP_NAME as any, fc as any);
  registered = true;
}
