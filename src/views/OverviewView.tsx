import React, { useEffect, useMemo, useState } from 'react';
import { geoEqualEarth } from 'd3-geo';
import { kpis } from '../lib/kpiBuilder';
import { useI18n } from '../i18n';
import { useJson } from '../lib/useJson';
import { useChartTheme } from '../lib/chartTheme';
import ChartCard from '../components/ChartCard';
import Segmented from '../components/Segmented';
import KpiCard from '../components/KpiCard';
import { loadWorldMap, WORLD_MAP_NAME } from '../lib/world';
import { fmtNum, fmtSigned } from '../lib/format';

const LAYERS = ['forestPct', 'netChange', 'growingStockPerHa', 'protectedPct', 'primaryPct'] as const;
type LayerKey = typeof LAYERS[number];
const TOP_METRICS = ['area', 'loss', 'gain', 'growingStock', 'primary'] as const;

// Equal Earth (equal-area) projection, evaluated in lon/lat degrees by ECharts.
// d3-geo returns screen-oriented y (north = smaller y), which matches ECharts' y-down
// canvas coordinates; we verify orientation and tooltips in the e2e suite.
const EQUAL_EARTH = geoEqualEarth();
const EQUAL_EARTH_PROJECTION = {
  project: (point: number[]) => EQUAL_EARTH(point as [number, number]) as number[],
  unproject: (point: number[]) => EQUAL_EARTH.invert!(point as [number, number]) as number[],
};

// Explicit neutral colours for regions without a value (null / not reported / not in FRA).
const NO_DATA_LIGHT = '#c7ccc7';
const NO_DATA_DARK = '#7b7672';

function layerValue(c: any, layer: LayerKey): number | null {
  if (layer === 'netChange') return c.netChange?.['2015-2025'] ?? null;
  if (layer === 'forestPct') return c.forestPctLand;
  if (layer === 'growingStockPerHa') return c.growingStockPerHa2025;
  if (layer === 'protectedPct') return c.protectedPct2025;
  if (layer === 'primaryPct') return c.primaryPct2025;
  return null;
}

export default function OverviewView() {
  const { t, tr, lang, groupName, countryName } = useI18n();
  const ct = useChartTheme();
  const { data, loading, error } = useJson<any>(['overview.json']);
  const [layer, setLayer] = useState<LayerKey>('forestPct');
  const [topMetric, setTopMetric] = useState<string>('area');
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    let alive = true;
    loadWorldMap()
      .then(() => { if (alive) setMapReady(true); })
      .catch((e) => console.error('world map failed to load', e));
    return () => { alive = false; };
  }, []);

  const ov = data?.['overview.json'];

  const kpiCards = useMemo(() => {
    if (!ov) return [];
    return kpis(ov, lang, t).map((k: any) => ({ ...k, testId: `kpi-${k.id}` }));
  }, [ov, lang, t]);

  const byIso = useMemo(() => {
    const m = new Map<string, any>();
    for (const c of ov?.countries || []) m.set(c.iso3, c);
    return m;
  }, [ov]);

  const mapOption = useMemo(() => {
    if (!ov || !mapReady) return {};
    const layerMeta = tr(`overview.layers.${layer}`);
    const noDataColor = ct.dark ? NO_DATA_DARK : NO_DATA_LIGHT;
    // Only countries with a numeric value are passed to visualMap; everything else
    // (null values and territories outside FRA) keeps the explicit neutral areaColor.
    const rows = ov.countries
      .map((c: any) => ({ name: c.iso3, value: layerValue(c, layer) }))
      .filter((d: any) => d.value !== null && d.value !== undefined);
    const seq = layer !== 'netChange';
    // Forest cover uses the full 0-100% scale (the maximum in the data is 96%).
    const maxByLayer: Record<string, number> = { forestPct: 100, growingStockPerHa: 250, protectedPct: 60, primaryPct: 100 };
    const maxV = seq ? maxByLayer[layer] : 1000;
    const colors = seq
      ? (ct.dark ? ['#1c3a2c', '#2f6249', '#5a9374', '#9cc2a7', '#d7e6d8'] : ['#e3ece4', '#b9d3bf', '#7fae8c', '#4c8163', '#1e4d3b'])
      : (ct.dark ? ['#e08b5f', '#a35634', '#3d4a52', '#356475', '#8fc3d3'] : ['#c0562a', '#e3a07c', '#f2e6d2', '#9fc6d2', '#3f6f80']);
    return {
      animationDuration: 500,
      tooltip: {
        ...ct.tooltip,
        trigger: 'item',
        formatter: (p: any) => {
          const c = byIso.get(p.name);
          if (!c) return '';
          const v = layerValue(c, layer);
          const unit = layerMeta?.unit || '';
          const main = v === null || v === undefined ? t('overview.noDataMap') : `${fmtSigned(v, lang, 0)} ${unit}`;
          const lines = [
            `<div style="font-weight:600;font-size:13px;margin-bottom:2px">${countryName(c)}</div>`,
            `<div style="color:${ct.muted};font-size:11px;margin-bottom:4px">${groupName(c.region)}${c.subregion && c.subregion !== c.region ? ` · ${groupName(c.subregion)}` : ''}</div>`,
            `<div style="display:flex;justify-content:space-between;gap:14px"><span>${layerMeta?.label || ''}</span><b class="tnum">${main}</b></div>`,
            `<div style="height:1px;background:${ct.line};margin:5px 0"></div>`,
            `<div style="display:flex;justify-content:space-between;gap:14px"><span>${t('kpi.forestArea.label')}</span><span class="tnum">${fmtNum(c.area?.[5], lang, 0)} ${lang === 'ru' ? 'тыс. га' : 'k ha'}</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:14px"><span>${t('kpi.primary.label')}</span><span class="tnum">${c.primaryPct2025 !== null && c.primaryPct2025 !== undefined ? fmtNum(c.primaryPct2025, lang, 1) + '%' : '—'}</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:14px"><span>${t('overview.layers.growingStockPerHa.label')}</span><span class="tnum">${c.growingStockPerHa2025 !== null && c.growingStockPerHa2025 !== undefined ? fmtNum(c.growingStockPerHa2025, lang, 0) + ' ' + t('overview.layers.growingStockPerHa.unit') : '—'}</span></div>`,
          ];
          return lines.join('');
        },
      },
      visualMap: {
        type: 'continuous', min: seq ? 0 : -1000, max: maxV, left: 10, bottom: 38, itemWidth: 10, itemHeight: 96,
        text: seq ? [fmtNum(maxV, lang, 0) + unitShort(layer), '0'] : ['+1000', '−1000'],
        textStyle: { color: ct.muted, fontSize: 10 }, calculable: false, inRange: { color: colors },
        outOfRange: { color: noDataColor },
        formatter: (v: any) => fmtNum(v, lang, 0),
      },
      // Legend entry for regions without data: neutral swatch + localized caption.
      graphic: [{
        type: 'group', left: 10, bottom: 8, silent: true,
        children: [
          { type: 'rect', shape: { x: 0, y: 0, width: 12, height: 12, r: 2 }, style: { fill: noDataColor, stroke: ct.muted, lineWidth: 0.6 } },
          { type: 'text', x: 18, y: 6, style: { text: t('overview.noDataMap'), fill: ct.muted, font: '11px "IBM Plex Sans", Inter, system-ui, sans-serif', align: 'left', verticalAlign: 'middle' } },
        ],
      }],
      series: [{
        type: 'map', map: WORLD_MAP_NAME, nameProperty: 'name', projection: EQUAL_EARTH_PROJECTION as any,
        data: rows, roam: false, zoom: 1.16, selectedMode: false, animationDurationUpdate: 400,
        itemStyle: { areaColor: noDataColor, borderColor: ct.card, borderWidth: 0.6 },
        emphasis: { itemStyle: { areaColor: ct.colors.sand, borderColor: ct.card, borderWidth: 1 }, label: { show: false } },
      }],
    };
  }, [ov, mapReady, layer, lang, ct, byIso, t, tr, countryName, groupName]);

  const mapCsv = useMemo(() => {
    if (!ov) return undefined;
    return {
      filename: `fra2025_map_${layer}_${lang}`,
      headers: ['iso3', 'name_en', 'name_ru', 'region', 'value', 'unit'],
      rows: ov.countries.map((c: any) => [c.iso3, c.name_en, c.name_ru, c.region, layerValue(c, layer), tr(`overview.layers.${layer}`)?.unit || '']),
    };
  }, [ov, layer, lang, tr]);

  const climateOption = useMemo(() => {
    if (!ov) return {};
    const palette: Record<string, string> = { Tropical: '#1e4d3b', Boreal: '#4f7c8a', Temperate: '#8fb39b', Subtropical: '#d9a94e' };
    const slices = ov.climatic.shares.map((s: any) => ({ name: groupName(s.name), value: s.value, itemStyle: { color: palette[s.name] } }));
    const byName: Record<string, number> = Object.fromEntries(slices.map((d: any) => [d.name, d.value]));
    return {
      tooltip: { ...ct.tooltip, trigger: 'item', formatter: (p: any) => `${p.name} · <b>${fmtNum(p.value, lang, 0)}%</b>` },
      legend: { bottom: 0, left: 0, right: 0, ...ct.legend, textStyle: { color: ct.muted, fontSize: 11 }, formatter: (name: string) => `${name}  ${fmtNum(byName[name], lang, 0)}%` },
      series: [{
        type: 'pie', radius: ['52%', '76%'], center: ['50%', '42%'], padAngle: 2, avoidLabelOverlap: true,
        itemStyle: { borderRadius: 6, borderColor: ct.card, borderWidth: 2 },
        label: { show: false }, labelLine: { show: false },
        data: slices,
      }],
    };
  }, [ov, lang, ct, groupName]);

  const climateCsv = ov ? {
    filename: `fra2025_climatic_domains_${lang}`,
    headers: ['domain', 'share_pct'],
    rows: ov.climatic.shares.map((s: any) => [s.name, s.value]),
  } : undefined;

  const topOption = useMemo(() => {
    if (!ov) return {};
    const items = [...(ov.top10[topMetric] || [])];
    const isLoss = topMetric === 'loss';
    const isGain = topMetric === 'gain';
    // horizontal bars: lowest at the bottom
    if (!isLoss && !isGain) items.sort((a: any, b: any) => a.value - b.value);
    else items.sort((a: any, b: any) => isLoss ? b.value - a.value : a.value - b.value);
    const unit = topMetric === 'area' || topMetric === 'primary' ? (lang === 'ru' ? 'тыс. га' : 'k ha') : topMetric === 'growingStock' ? (lang === 'ru' ? 'млн м³' : 'million m³') : (lang === 'ru' ? 'тыс. га/год' : 'k ha/yr');
    const color = isLoss ? ct.colors.terra : isGain ? ct.colors.blue : ct.colors.forest;
    const scale = topMetric === 'growingStock' ? 1 : 1;
    return {
      grid: { left: 6, right: 76, top: 6, bottom: 6, containLabel: true },
      tooltip: {
        ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any) => {
          const p = ps[0];
          return `<div style="font-weight:600">${p.name}</div><div class="tnum">${fmtSigned(p.value, lang, 0)} ${unit}</div>`;
        },
      },
      xAxis: { type: 'value', ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, formatter: (v: number) => fmtNum(v, lang, 0) } },
      yAxis: { type: 'category', data: items.map((c: any) => countryName(c)), ...ct.axis, axisLabel: { color: ct.ink, fontSize: 11, width: 148, overflow: 'truncate' }, splitLine: { show: false } },
      series: [{
        type: 'bar', barWidth: items.length > 6 ? 15 : 20, data: items.map((c: any) => c.value),
        itemStyle: { color, borderRadius: isLoss ? [0, 4, 4, 0] : [0, 4, 4, 0] },
        label: { show: true, position: 'right', color: ct.muted, fontSize: 10.5, formatter: (p: any) => fmtSigned(p.value, lang, 0) },
      }],
    };
  }, [ov, topMetric, lang, ct, countryName]);

  const topCsv = ov ? {
    filename: `fra2025_top10_${topMetric}_${lang}`,
    headers: ['rank', 'iso3', 'name_en', 'name_ru', 'value'],
    rows: (ov.top10[topMetric] || []).map((c: any, i: number) => [i + 1, c.iso3, c.name_en, c.name_ru, c.value]),
  } : undefined;

  if (error) return <div className="card p-6 text-terra" role="alert">{error}</div>;
  if (loading || !ov) return <div className="card p-6 text-muted">{t('app.loading')}</div>;

  const rus = ov.russia;
  const layerMeta = tr(`overview.layers.${layer}`);

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {kpiCards.map((k: any) => <KpiCard key={k.id} {...k} />)}
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
        <ChartCard
          className="xl:col-span-8"
          title={t('overview.mapTitle')}
          subtitle={layerMeta?.sub || t('overview.mapSub')}
          source={t('overview.mapSource')}
          coverage={ov.layers[layer]}
          option={mapOption}
          height={470}
          csv={mapCsv}
          exportTitle={`FRA2025_${t('overview.mapTitle')}_${layerMeta?.label || layer}`}
          controls={<Segmented options={LAYERS.map((l) => ({ value: l, label: tr(`overview.layers.${l}`).label }))} value={layer} onChange={(v) => setLayer(v as LayerKey)} ariaLabel={t('overview.layerLabel')} />}
          note={`${t('overview.mapNote')}`}
        />
        <ChartCard
          className="xl:col-span-4"
          title={t('overview.climateTitle')}
          subtitle={t('overview.climateSub')}
          source="Fig. 2, p. 12"
          option={climateOption}
          height={392}
          csv={climateCsv}
          note={t('overview.climateNote')}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
        <ChartCard
          className="xl:col-span-7"
          title={t('overview.topTitle')}
          subtitle={t('overview.topSub', { period: topMetric === 'loss' || topMetric === 'gain' ? '2015–2025' : '2025' })}
          source="Tables 3, 7, 8, 20, 37"
          option={topOption}
          height={370}
          csv={topCsv}
          controls={<Segmented options={TOP_METRICS.map((m) => ({ value: m, label: tr(`overview.topMetrics.${m}`) }))} value={topMetric} onChange={setTopMetric} ariaLabel={t('overview.topTitle')} />}
        />
        <div className="xl:col-span-5 flex flex-col gap-4 sm:gap-5">
          <section className="card overflow-hidden">
            <div className="hero-grain text-white px-5 py-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold">{t('overview.russiaTitle')}</h3>
                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px]">RU · №1</span>
              </div>
              <p className="mt-1 text-[12px] text-white/80 leading-snug">{t('overview.russiaSub')}</p>
            </div>
            <div className="p-4 grid grid-cols-2 gap-x-4 gap-y-3">
              <MiniStat label={t('overview.russiaArea')} value={`${fmtNum(rus.area, lang, 0)}`} unit={lang === 'ru' ? 'тыс. га' : 'k ha'} />
              <MiniStat label={t('overview.russiaNet')} value={fmtSigned(rus.netChange2015_2025, lang, 0)} unit={lang === 'ru' ? 'тыс. га/год' : 'k ha/yr'} tone="blue" />
              <MiniStat label={t('overview.russiaPrimary')} value={fmtNum(rus.primary, lang, 0)} unit={lang === 'ru' ? 'тыс. га' : 'k ha'} sub={`${fmtNum(rus.primaryShare, lang, 1)}% · ${fmtNum(rus.primaryShareWorld, lang, 0)}% ${t('carbon.shareOfWorld')}`} />
              <MiniStat label={t('overview.russiaGS')} value={fmtNum(rus.growingStock, lang, 0)} unit={lang === 'ru' ? 'млн м³' : 'million m³'} sub={`${fmtNum(rus.growingStockShareWorld, lang, 1)}% ${t('carbon.shareOfWorld')}`} />
              <div className="col-span-2 rounded-xl bg-soft border border-line px-3.5 py-3">
                <div className="text-[11px] uppercase tracking-wide text-muted">{t('overview.russiaSW')}</div>
                <div className="mt-1 flex items-baseline gap-2 flex-wrap">
                  <span className="tnum text-lg font-semibold">{fmtNum(rus.soilWaterArea, lang, 0)}</span>
                  <span className="text-[11.5px] text-muted">{lang === 'ru' ? 'тыс. га' : 'k ha'}</span>
                  <span className="tnum ml-auto rounded-full bg-terra/10 text-terra px-2 py-0.5 text-[11.5px] font-semibold">{t('overview.russiaSWSub', { share: fmtNum(rus.soilWaterShareWorld, lang, 0) })}</span>
                </div>
              </div>
            </div>
            <p className="px-4 pb-3 text-[10.5px] text-muted">{t('overview.russiaNote')}</p>
          </section>
          <section className="card p-4">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold">{t('overview.extrasTitle')}</h3>
              <span className="text-[11px] text-muted">{t('overview.extrasSub')}</span>
            </div>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {ov.extras.map((e: any) => (
                <div key={e.id} className="rounded-xl border border-line bg-soft/50 px-3 py-2.5">
                  <div className="text-[10.5px] uppercase tracking-wide text-muted leading-tight">{t(`kpi.${e.id}.label`)}</div>
                  <div className="tnum mt-1 text-[17px] font-semibold leading-none">
                    {e.id === 'owl' ? fmtNum(e.value / 1000, lang, 2) : fmtNum(e.value, lang, 0)}
                    <span className="ml-1 text-[11px] font-normal text-muted">{e.id === 'owl' ? (lang === 'ru' ? 'млн га' : 'M ha') : e.unit === 'million m3' ? (lang === 'ru' ? 'млн м³' : 'M m³') : lang === 'ru' ? 'тыс. га' : 'k ha'}</span>
                  </div>
                  <div className="mt-1 text-[10.5px] text-muted leading-tight">{t(`kpi.${e.id}.sub`, { perHa: e.per_ha ?? '' })} · {e.source_table}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function unitShort(layer: LayerKey): string {
  if (layer === 'forestPct' || layer === 'protectedPct' || layer === 'primaryPct') return '%';
  if (layer === 'growingStockPerHa') return ' m³/ha';
  return '';
}

function MiniStat({ label, value, unit, sub, tone }: { label: string; value: string; unit?: string; sub?: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[10.5px] uppercase tracking-wide text-muted leading-tight">{label}</div>
      <div className="mt-0.5 flex items-baseline gap-1 flex-wrap">
        <span className={`tnum text-[19px] font-semibold leading-none ${tone === 'blue' ? 'text-blue' : 'text-ink'}`}>{value}</span>
        {unit && <span className="text-[11px] text-muted">{unit}</span>}
      </div>
      {sub && <div className="mt-0.5 text-[10.5px] text-muted leading-tight">{sub}</div>}
    </div>
  );
}

