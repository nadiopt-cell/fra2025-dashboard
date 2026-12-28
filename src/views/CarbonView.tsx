import React, { useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import { useI18n } from '../i18n';
import { useJson } from '../lib/useJson';
import { useChartTheme } from '../lib/chartTheme';
import ChartCard from '../components/ChartCard';
import Segmented from '../components/Segmented';
import CoverageBadge from '../components/CoverageBadge';
import { fmtNum, fmtPct } from '../lib/format';
import { FRA_YEARS, endLabelOffsets, niceScale, shortGroupName } from '../lib/trend';
import { useMediaQuery } from '../lib/useMediaQuery';

const REG6 = ['Africa', 'Asia', 'Europe', 'North and Central America', 'Oceania', 'South America'];
const POOLS = ['soil', 'ag', 'bg', 'litter', 'dw'] as const;
const BIO_POOLS = ['ag', 'bg', 'dw'] as const;
const SPECIAL = ['mangroves', 'bamboo', 'rubber'] as const;

export default function CarbonView() {
  const { t, tr, lang, groupName, region, exclRu } = useI18n();
  const ct = useChartTheme();
  const { data, loading, error } = useJson<any>(['characteristics.json']);
  const [gsMode, setGsMode] = useState<'total' | 'perHa'>('total');
  const [carbonMode, setCarbonMode] = useState<'world' | 'region'>('world');
  const [trendMetric, setTrendMetric] = useState<'biomass' | 'carbon'>('carbon');
  const [eco, setEco] = useState<string>('mangroves');
  const wide = useMediaQuery('(min-width: 1024px)');
  const ch = data?.['characteristics.json'];

  const palette = useMemo(() => ({
    primary: '#1e4d3b', natural: '#8fb39b', plantation: '#c86a3d', otherPlanted: '#d9b26f',
    pools: { soil: '#5b4a3f', ag: '#1e4d3b', bg: '#5f8d73', litter: '#d9b26f', dw: '#c86a3d' } as Record<string, string>,
    bio: { ag: '#1e4d3b', bg: '#5f8d73', dw: '#c86a3d' } as Record<string, string>,
  }), []);

  const compItems = (c: any, modes: 'abs' | 'pct') => {
    const total = c.total || 1;
    const vals = [c.primary, c.naturallyRegenerating - c.primary, c.plantation, c.otherPlanted];
    const keys = ['primary', 'natural', 'plantation', 'otherPlanted'];
    return keys.map((k, i) => ({ key: k, value: modes === 'abs' ? vals[i] : (vals[i] / total) * 100 }));
  };

  const compDonutOption = useMemo(() => {
    if (!ch) return {};
    const w = ch.composition.world;
    const colors = [palette.primary, palette.natural, palette.plantation, palette.otherPlanted];
    const items = compItems(w, 'abs');
    const slices = items.map((d, i) => {
      const name = t(`carbon.comp${d.key[0].toUpperCase()}${d.key.slice(1)}`);
      return { name, value: d.value, pct: (d.value / w.total) * 100, itemStyle: { color: colors[i] } };
    });
    const byName: Record<string, number> = Object.fromEntries(slices.map((d) => [d.name, d.pct]));
    return {
      tooltip: { ...ct.tooltip, trigger: 'item', formatter: (p: any) => `${p.name}<br/><b class="tnum">${fmtNum(p.value, lang, 0)} ${lang === 'ru' ? 'тыс. га' : 'k ha'}</b> · ${fmtNum(byName[p.name], lang, 1)}%` },
      legend: { bottom: 0, left: 0, right: 0, ...ct.legend, textStyle: { color: ct.muted, fontSize: 11 }, formatter: (name: string) => `${name}  ${fmtNum(byName[name], lang, 1)}%` },
      series: [{
        type: 'pie', radius: ['50%', '74%'], center: ['50%', '42%'], padAngle: 2, avoidLabelOverlap: true,
        itemStyle: { borderRadius: 5, borderColor: ct.card, borderWidth: 2 },
        label: { show: false }, labelLine: { show: false },
        data: slices,
      }],
    };
  }, [ch, lang, ct, t, palette]);

  const compDonutCsv = ch ? {
    filename: `fra2025_forest_composition_world_${lang}`,
    headers: ['category', 'area_1000ha', 'share_pct'],
    rows: compItems(ch.composition.world, 'abs').map((d) => [d.key, d.value, (d.value / ch.composition.world.total) * 100]),
  } : undefined;

  const regionKeys = useMemo(() => (exclRu ? REG6.map((r) => (r === 'Europe' ? 'Europe_excl_RU' : r)) : REG6), [exclRu]);
  const compOf = (key: string) => (key === 'World' ? ch.composition.world : key === 'Europe_excl_RU' ? ch.composition.europeExclRussia : ch.composition.byRegion[key]);

  const compBarOption = useMemo(() => {
    if (!ch) return {};
    const rows = ['World', ...regionKeys];
    const cats = ['primary', 'natural', 'plantation', 'otherPlanted'];
    const colors = [palette.primary, palette.natural, palette.plantation, palette.otherPlanted];
    return {
      grid: { left: 8, right: 14, top: wide ? 34 : 68, bottom: 6, containLabel: true },
      legend: { top: 0, left: 0, right: 0, ...ct.legend },
      tooltip: {
        ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' },
        formatter: (ps: any[]) => {
          const row = ps[0].name;
          const vals = ps.map((p) => `${p.marker}${p.seriesName}: <b class="tnum">${fmtNum(p.value, lang, 1)}%</b>`).join('<br/>');
          return `<div style="font-weight:600;margin-bottom:3px">${row}</div>${vals}`;
        },
      },
      xAxis: { type: 'value', max: 100, ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, formatter: '{value}%' } },
      yAxis: { type: 'category', data: [...rows].reverse().map((k) => groupName(k)), ...ct.axis, axisLabel: { color: ct.ink, fontSize: 11, width: 120, overflow: 'truncate' }, splitLine: { show: false } },
      series: cats.map((c, i) => ({
        name: t(`carbon.comp${c[0].toUpperCase()}${c.slice(1)}`), type: 'bar', stack: 'comp', barMaxWidth: 22,
        data: [...rows].reverse().map((k) => +(compItems(compOf(k), 'pct')[i].value).toFixed(1)),
        itemStyle: { color: colors[i], borderColor: ct.card, borderWidth: 0.6 },
        label: { show: i === 0, position: 'inside', color: '#fff', fontSize: 9.5, formatter: (p: any) => (p.value >= 10 ? `${fmtNum(p.value, lang, 0)}%` : '') },
      })),
    };
  }, [ch, regionKeys, lang, ct, t, groupName, palette, wide]);

  const compBarCsv = ch ? {
    filename: `fra2025_forest_composition_regions_${lang}`,
    headers: ['group', 'total_1000ha', 'primary_pct', 'other_natural_pct', 'plantation_pct', 'other_planted_pct'],
    rows: ['World', ...regionKeys].map((k) => { const c = compOf(k); const it = compItems(c, 'pct'); return [k, c.total, it[0].value, it[1].value, it[2].value, it[3].value]; }),
  } : undefined;

  // introduced species
  const introOption = useMemo(() => {
    if (!ch) return {};
    const rows = REG6.map((r) => ({ name: groupName(r), value: ch.composition.byRegion[r].introducedShareOfPlantation })).sort((a, b) => a.value - b.value);
    return {
      grid: { left: 8, right: 54, top: 6, bottom: 6, containLabel: true },
      tooltip: { ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any) => `${ps[0].name}<br/><b class="tnum">${fmtNum(ps[0].value, lang, 1)}%</b> · ${lang === 'ru' ? 'плантаций из интродуцентов' : 'of plantation area'}` },
      xAxis: { type: 'value', max: 100, ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, formatter: '{value}%' } },
      yAxis: { type: 'category', data: rows.map((r) => r.name), ...ct.axis, axisLabel: { color: ct.ink, fontSize: 11, width: 120, overflow: 'truncate' }, splitLine: { show: false } },
      series: [{ type: 'bar', barMaxWidth: 18, data: rows.map((r) => r.value), itemStyle: { color: ct.colors.sand, borderRadius: [0, 4, 4, 0] }, label: { show: true, position: 'right', color: ct.muted, fontSize: 10.5, formatter: (p: any) => `${fmtNum(p.value, lang, 0)}%` } }],
    };
  }, [ch, lang, ct, groupName]);

  const introCsv = ch ? {
    filename: `fra2025_introduced_species_${lang}`,
    headers: ['region', 'plantation_1000ha', 'introduced_1000ha', 'introduced_share_pct'],
    rows: REG6.map((r) => { const c = ch.composition.byRegion[r]; return [r, c.plantation, c.introduced, c.introducedShareOfPlantation]; }),
  } : undefined;

  // growing stock by region
  const gsKeys = REG6;
  const gsOption = useMemo(() => {
    if (!ch) return {};
    const rows = gsKeys.map((r) => ch.growingStock.y2025[r]);
    const unitTotal = lang === 'ru' ? 'млн м³' : 'million m³';
    const unitPerHa = lang === 'ru' ? 'м³/га' : 'm³/ha';
    return {
      grid: { left: 8, right: 44, top: wide ? 44 : 68, bottom: 4, containLabel: true },
      legend: { top: 0, left: 0, right: 0, ...ct.legend, data: [t('carbon.gsTotal'), t('carbon.gsPerHa')] },
      tooltip: {
        ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' },
        formatter: (ps: any[]) => `${ps[0]?.axisValueLabel ?? ''}<br/>` + ps.map((p: any) => `${p.marker}${p.seriesName}: <b class="tnum">${fmtNum(p.value, lang, 0)}</b> ${p.seriesIndex === 0 ? unitTotal : unitPerHa}`).join('<br/>'),
      },
      xAxis: { type: 'category', data: gsKeys.map((r) => groupName(r)), ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, interval: 0, rotate: 22, width: 76, overflow: 'truncate' }, splitLine: { show: false } },
      yAxis: [
        { type: 'value', ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, formatter: (v: number) => fmtNum(v, lang, 0) } },
        { type: 'value', ...ct.axis, splitLine: { show: false }, axisLabel: { color: ct.colors.sand, fontSize: 10 } },
      ],
      series: [
        { name: t('carbon.gsTotal'), type: 'bar', barMaxWidth: 30, data: rows.map((r: any) => r?.total ?? null), itemStyle: { color: ct.colors.forest, borderRadius: [4, 4, 0, 0] }, label: { show: true, position: 'top', color: ct.muted, fontSize: 9.5, formatter: (p: any) => fmtNum(p.value, lang, 0) } },
        { name: t('carbon.gsPerHa'), type: 'line', yAxisIndex: 1, data: rows.map((r: any) => r?.perHa ?? null), symbol: 'circle', symbolSize: 7, lineStyle: { width: 1.5, color: ct.colors.sand, type: 'dashed' }, itemStyle: { color: ct.colors.sand } },
      ],
    };
  }, [ch, lang, ct, t, groupName, wide]);

  const gsCsv = ch ? {
    filename: `fra2025_growing_stock_by_region_${lang}`,
    headers: ['region', 'total_million_m3', 'share_pct', 'per_ha_m3', 'primary_total_million_m3', 'primary_per_ha_m3'],
    rows: [...gsKeys, 'World'].map((r) => { const x = ch.growingStock.y2025[r]; return [r, x.total, x.share, x.perHa, x.primaryTotal, x.primaryPerHa]; }),
  } : undefined;

  // growing stock trend
  const focusKey = region === 'Europe' && exclRu ? 'Europe_excl_RU' : region;
  const GS_TREND_H = 310;
  const gsTrendOption = useMemo(() => {
    if (!ch) return {};
    const tr2 = ch.growingStock.trend;
    const src = gsMode === 'total' ? tr2.values : tr2.perHa;
    const unit = gsMode === 'total' ? (lang === 'ru' ? 'млн м³' : 'million m³') : 'м³/га';
    const digits = gsMode === 'total' ? 0 : 1;
    const keys = focusKey === 'World' ? ['World'] : [focusKey, 'World'];
    const colors: Record<string, string> = { [focusKey]: ct.colors.forest, World: focusKey === 'World' ? ct.colors.forest : ct.muted };
    const allValues = keys.flatMap((k) => src[k] || []);
    const scale = niceScale(allValues, { zeroBased: false });
    const gridTop = wide ? 58 : 84;
    const gridBottom = 26;
    const offsets = wide
      ? endLabelOffsets(keys.map((k) => ({ key: k, value: (src[k] || [])[src[k].length - 1] })), scale.min, scale.max, gridTop, GS_TREND_H - gridTop - gridBottom, 14)
      : {};
    return {
      grid: { left: wide ? 62 : 50, right: wide ? 148 : 12, top: gridTop, bottom: gridBottom, containLabel: false },
      legend: { top: 0, left: 0, right: 0, ...ct.legend },
      tooltip: {
        ...ct.tooltip, trigger: 'axis',
        axisPointer: { type: 'line', lineStyle: { color: ct.line, width: 1 } },
        valueFormatter: (v: any) => `${fmtNum(v, lang, digits)} ${unit}`,
      },
      xAxis: {
        type: 'value', min: FRA_YEARS[0], max: FRA_YEARS[FRA_YEARS.length - 1], ...ct.axis, splitLine: { show: false },
        axisLabel: { color: ct.muted, fontSize: 10, customValues: FRA_YEARS, formatter: (v: number) => String(v) },
        axisTick: { show: true, customValues: FRA_YEARS, lineStyle: { color: ct.line } },
      },
      yAxis: {
        type: 'value', min: scale.min, max: scale.max, interval: scale.interval, ...ct.axis,
        axisLabel: { color: ct.muted, fontSize: 10, formatter: (v: number) => fmtNum(v, lang, 0) },
      },
      series: keys.map((k) => {
        const arr = src[k] || [];
        const finalVal = arr[arr.length - 1];
        const isWorldRef = k === 'World' && focusKey !== 'World';
        return {
          name: k === 'World' ? (focusKey === 'World' ? groupName('World') : t('common.world')) : groupName(k),
          type: 'line',
          data: (tr2.years as number[]).map((y, i) => [y, arr[i]]),
          smooth: false, symbol: 'circle', symbolSize: isWorldRef ? 0 : 6, showSymbol: !isWorldRef,
          lineStyle: { width: isWorldRef ? 1.5 : 2.8, type: isWorldRef ? 'dashed' : 'solid', color: colors[k] },
          itemStyle: { color: colors[k] },
          endLabel: wide ? {
            show: true, distance: 6, offset: [0, offsets[k] || 0], color: colors[k], fontSize: 10.5, fontWeight: 600,
            formatter: () => `${shortGroupName(k, lang)} ${fmtNum(finalVal, lang, digits)}`,
          } : { show: false },
        };
      }),
    };
  }, [ch, gsMode, focusKey, lang, ct, t, groupName, wide]);

  const gsTrendCsv = ch ? {
    filename: `fra2025_growing_stock_trend_${lang}`,
    headers: ['group', ...ch.growingStock.trend.years.map(String)],
    rows: [focusKey, 'World'].filter((k, i, a) => a.indexOf(k) === i).map((k) => [k, ...ch.growingStock.trend.values[k]]),
  } : undefined;

  // biomass stacked
  const bioOption = useMemo(() => {
    if (!ch) return {};
    return {
      grid: { left: 8, right: 16, top: wide ? 46 : 70, bottom: 4, containLabel: true },
      legend: { top: 0, left: 0, right: 0, ...ct.legend },
      tooltip: { ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: any) => `${fmtNum(v, lang, 0)} ${lang === 'ru' ? 'млн т' : 'Mt'}` },
      xAxis: { type: 'category', data: gsKeys.map((r) => groupName(r)), ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, interval: 0, rotate: 22, width: 76, overflow: 'truncate' }, splitLine: { show: false } },
      yAxis: { type: 'value', ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, formatter: (v: number) => fmtNum(v, lang, 0) } },
      series: BIO_POOLS.map((p) => ({
        name: t(`carbon.bioPools.${p}`), type: 'bar', stack: 'bio', barMaxWidth: 34,
        data: gsKeys.map((r) => Math.round(ch.biomass.y2025[r]?.[p] ?? 0)),
        itemStyle: { color: palette.bio[p], borderColor: ct.card, borderWidth: 0.6 },
        label: { show: p === 'dw', position: 'top', color: ct.muted, fontSize: 9.5, formatter: (pp: any) => fmtNum(ch.biomass.y2025[gsKeys[pp.dataIndex]]?.total, lang, 0) },
      })),
    };
  }, [ch, lang, ct, t, groupName, palette, wide]);

  const bioCsv = ch ? {
    filename: `fra2025_biomass_2025_${lang}`,
    headers: ['region', 'aboveground_Mt', 'belowground_Mt', 'deadwood_Mt', 'total_Mt', 'total_per_ha_t'],
    rows: [...gsKeys, 'World'].map((r) => { const x = ch.biomass.y2025[r]; return [r, x.ag, x.bg, x.dw, x.total, x.totalPerHa]; }),
  } : undefined;

  // carbon donut / regions
  const carbonDonutOption = useMemo(() => {
    if (!ch) return {};
    const w = ch.carbon.y2025.World;
    const slices = POOLS.map((p) => {
      const name = t(`carbon.pools.${p}`);
      return { name, value: w[p], pct: (w[p] / w.total) * 100, itemStyle: { color: palette.pools[p] } };
    });
    const byName: Record<string, number> = Object.fromEntries(slices.map((d) => [d.name, d.pct]));
    return {
      tooltip: { ...ct.tooltip, trigger: 'item', formatter: (p: any) => `${p.name}<br/><b class="tnum">${fmtNum(p.value, lang, 0)} ${lang === 'ru' ? 'млн т' : 'Mt'}</b> · ${fmtNum(byName[p.name], lang, 1)}%` },
      legend: { bottom: 0, left: 0, right: 0, ...ct.legend, textStyle: { color: ct.muted, fontSize: 11 }, formatter: (name: string) => `${name}  ${fmtNum(byName[name], lang, 1)}%` },
      title: {
        text: fmtNum(w.total, lang, 0), subtext: `${lang === 'ru' ? 'млн т' : 'Mt'} · ${fmtNum(w.totalPerHa, lang, 0)} ${t('carbon.perHa')}`,
        left: 'center', top: '34%', textStyle: { color: ct.ink, fontSize: 20, fontWeight: 700 }, subtextStyle: { color: ct.muted, fontSize: 11 },
      },
      series: [{
        type: 'pie', radius: ['50%', '74%'], center: ['50%', '44%'], padAngle: 2, avoidLabelOverlap: true,
        itemStyle: { borderRadius: 5, borderColor: ct.card, borderWidth: 2 },
        label: { show: false }, labelLine: { show: false },
        data: slices,
      }],
    };
  }, [ch, lang, ct, t, palette]);

  const carbonRegionOption = useMemo(() => {
    if (!ch) return {};
    const colors = POOLS.map((p) => palette.pools[p]);
    return {
      grid: { left: 8, right: 16, top: wide ? 62 : 92, bottom: 4, containLabel: true },
      legend: { top: 0, left: 0, right: 0, ...ct.legend },
      tooltip: { ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: any) => `${fmtNum(v, lang, 0)} ${lang === 'ru' ? 'млн т' : 'Mt'}` },
      xAxis: { type: 'category', data: gsKeys.map((r) => groupName(r)), ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, interval: 0, rotate: 22, width: 76, overflow: 'truncate' }, splitLine: { show: false } },
      yAxis: { type: 'value', ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, formatter: (v: number) => fmtNum(v, lang, 0) } },
      series: POOLS.map((p) => ({
        name: t(`carbon.pools.${p}`), type: 'bar', stack: 'carb', barMaxWidth: 34,
        data: gsKeys.map((r) => Math.round(ch.carbon.y2025[r]?.[p] ?? 0)),
        itemStyle: { color: colors[POOLS.indexOf(p)], borderColor: ct.card, borderWidth: 0.6 },
        label: { show: p === 'soil', position: 'top', color: ct.muted, fontSize: 9.5, formatter: (pp: any) => fmtNum(ch.carbon.y2025[gsKeys[pp.dataIndex]]?.total, lang, 0) },
      })),
    };
  }, [ch, lang, ct, t, groupName, palette, wide]);

  const carbonCsv = useMemo(() => {
    if (!ch) return undefined;
    if (carbonMode === 'world') {
      const w = ch.carbon.y2025.World;
      return { filename: `fra2025_carbon_pools_world_${lang}`, headers: ['pool', 'million_t', 'share_pct', 'per_ha_t'], rows: POOLS.map((p) => [p, w[p], (w[p] / w.total) * 100, w[`${p}PerHa`]]) };
    }
    return { filename: `fra2025_carbon_by_region_${lang}`, headers: ['region', ...POOLS, 'total', 'total_per_ha'], rows: [...gsKeys, 'World'].map((r) => { const x = ch.carbon.y2025[r]; return [r, ...POOLS.map((p) => x[p]), x.total, x.totalPerHa]; }) };
  }, [ch, carbonMode, lang]);

  // biomass & carbon trend (world + focus region, numeric time axis)
  const TREND_H = 300;
  const trendOption = useMemo(() => {
    if (!ch) return {};
    const src = trendMetric === 'carbon' ? ch.carbon.trend : ch.biomass.trend;
    const unit = lang === 'ru' ? 'млн т' : 'Mt';
    const mainColor = trendMetric === 'carbon' ? ct.colors.terra : ct.colors.forest;
    const keys = focusKey === 'World' ? ['World'] : [focusKey, 'World'];
    const colors: Record<string, string> = { [focusKey]: mainColor, World: focusKey === 'World' ? mainColor : ct.muted };
    const allValues = keys.flatMap((k) => src.values[k] || []);
    const scale = niceScale(allValues, { zeroBased: false });
    const gridTop = wide ? 56 : 84;
    const gridBottom = 26;
    const offsets = wide
      ? endLabelOffsets(keys.map((k) => ({ key: k, value: src.values[k][src.values[k].length - 1] })), scale.min, scale.max, gridTop, TREND_H - gridTop - gridBottom, 14)
      : {};
    return {
      grid: { left: wide ? 62 : 50, right: wide ? 148 : 12, top: gridTop, bottom: gridBottom, containLabel: false },
      legend: { top: 0, left: 0, right: 0, ...ct.legend },
      tooltip: {
        ...ct.tooltip, trigger: 'axis',
        axisPointer: { type: 'line', lineStyle: { color: ct.line, width: 1 } },
        valueFormatter: (v: any) => `${fmtNum(v, lang, 0)} ${unit}`,
      },
      xAxis: {
        type: 'value', min: FRA_YEARS[0], max: FRA_YEARS[FRA_YEARS.length - 1], ...ct.axis, splitLine: { show: false },
        axisLabel: { color: ct.muted, fontSize: 10, customValues: FRA_YEARS, formatter: (v: number) => String(v) },
        axisTick: { show: true, customValues: FRA_YEARS, lineStyle: { color: ct.line } },
      },
      yAxis: {
        type: 'value', min: scale.min, max: scale.max, interval: scale.interval, ...ct.axis,
        axisLabel: { color: ct.muted, fontSize: 10, formatter: (v: number) => fmtNum(v, lang, 0) },
      },
      series: keys.map((k) => {
        const arr = src.values[k] || [];
        const finalVal = arr[arr.length - 1];
        const isWorldRef = k === 'World' && focusKey !== 'World';
        return {
          name: k === 'World' ? (focusKey === 'World' ? groupName('World') : t('common.world')) : groupName(k),
          type: 'line',
          data: (src.years as number[]).map((y, i) => [y, arr[i]]),
          smooth: false, symbol: 'circle', symbolSize: isWorldRef ? 0 : 6, showSymbol: !isWorldRef,
          lineStyle: { width: isWorldRef ? 1.5 : 2.8, type: isWorldRef ? 'dashed' : 'solid', color: colors[k] },
          itemStyle: { color: colors[k] },
          endLabel: wide ? {
            show: true, distance: 6, offset: [0, offsets[k] || 0], color: colors[k], fontSize: 10.5, fontWeight: 600,
            formatter: () => `${shortGroupName(k, lang)} ${fmtNum(finalVal, lang, 0)}`,
          } : { show: false },
        };
      }),
    };
  }, [ch, trendMetric, focusKey, lang, ct, t, groupName, wide]);

  // simpler trend csv (explicit)
  const trendCsvFinal = ch ? (() => {
    const src = trendMetric === 'carbon' ? ch.carbon.trend : ch.biomass.trend;
    const rows: any[] = [];
    if (focusKey !== 'World') rows.push([focusKey, ...(src.values[focusKey] || [])]);
    rows.push(['World', ...src.values.World]);
    return { filename: `fra2025_${trendMetric}_trend_${lang}`, headers: ['group', ...src.years.map(String)], rows };
  })() : undefined;

  // special ecosystems
  const sp = ch?.special?.[eco];
  const SPECIAL_H = 300;
  const specialOption = useMemo(() => {
    if (!sp) return {};
    const color = eco === 'mangroves' ? '#1e4d3b' : eco === 'bamboo' ? '#5f8d73' : '#c86a3d';
    const years = ch.growingStock.trend.years as number[];
    const scale = niceScale(sp.trend, { zeroBased: false });
    const gridTop = 18;
    const gridBottom = 26;
    const finalVal = sp.trend[sp.trend.length - 1];
    return {
      grid: { left: wide ? 58 : 48, right: wide ? 76 : 14, top: gridTop, bottom: gridBottom, containLabel: false },
      tooltip: {
        ...ct.tooltip, trigger: 'axis',
        axisPointer: { type: 'line', lineStyle: { color: ct.line, width: 1 } },
        valueFormatter: (v: any) => `${fmtNum(v, lang, 0)} ${lang === 'ru' ? 'тыс. га' : 'k ha'}`,
      },
      xAxis: {
        type: 'value', min: FRA_YEARS[0], max: FRA_YEARS[FRA_YEARS.length - 1], ...ct.axis, splitLine: { show: false },
        axisLabel: { color: ct.muted, fontSize: 10, customValues: FRA_YEARS, formatter: (v: number) => String(v) },
        axisTick: { show: true, customValues: FRA_YEARS, lineStyle: { color: ct.line } },
      },
      yAxis: {
        type: 'value', min: scale.min, max: scale.max, interval: scale.interval, ...ct.axis,
        axisLabel: { color: ct.muted, fontSize: 10, formatter: (v: number) => fmtNum(v, lang, 0) },
      },
      series: [{
        type: 'line', data: years.map((y, i) => [y, sp.trend[i]]), smooth: false, symbol: 'circle', symbolSize: 6, showSymbol: true,
        lineStyle: { width: 2.8, color }, itemStyle: { color }, areaStyle: { color, opacity: 0.08 },
        endLabel: wide ? { show: true, distance: 6, color, fontSize: 10.5, fontWeight: 600, formatter: () => fmtNum(finalVal, lang, 0) } : { show: false },
      }],
    };
  }, [sp, eco, ch, lang, ct, wide]);

  if (error) return <div className="card p-6 text-terra" role="alert">{error}</div>;
  if (loading || !ch) return <div className="card p-6 text-muted">{t('app.loading')}</div>;

  const w = ch.carbon.y2025.World;
  const gsW = ch.growingStock.y2025.World;

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <div className="rounded-xl border border-line bg-soft/70 px-4 py-3 flex items-start gap-2.5 text-[12.5px] leading-snug">
        <Info size={16} className="text-sage shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold">{t('carbon.revisionsTitle')}.</span> <span className="text-muted">{t('carbon.revisionsText')}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
        <ChartCard
          className="xl:col-span-5"
          title={t('carbon.compTitle')}
          subtitle={t('carbon.compSub')}
          source="Tables 15–30; FRA 2025 country reports"
          coverage={ch.coverage.primary}
          option={compDonutOption}
          height={330}
          csv={compDonutCsv}
          note={t('carbon.compNote')}
        />
        <ChartCard
          className="xl:col-span-7"
          title={t('carbon.compByRegion')}
          subtitle={exclRu ? `${t('governance.exclRu')} · ${t('carbon.compSub')}` : t('carbon.compSub')}
          source="Tables 15–30; FRA 2025 country reports"
          coverage={ch.coverage.primary}
          option={compBarOption}
          height={330}
          csv={compBarCsv}
          note={t('carbon.compBaseNote')}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
        <ChartCard
          className="xl:col-span-7"
          title={t('carbon.gsTitle')}
          subtitle={t('carbon.gsSub')}
          source="Tables 36, 39, p. 46"
          option={gsOption}
          height={310}
          csv={gsCsv}
          footer={<div className="mt-2 rounded-lg bg-soft border border-line px-3 py-2 text-[12px] text-ink/90">{t('carbon.gsPrimaryCallout', { value: fmtNum(gsW.primaryTotal, lang, 0) })}</div>}
        />
        <ChartCard
          className="xl:col-span-5"
          title={t('carbon.gsTrendTitle')}
          subtitle={t('carbon.gsTrendSub', { unit: gsMode === 'total' ? (lang === 'ru' ? 'млн м³' : 'million m³') : 'м³/га' })}
          source="Tables 42, 44, pp. 52–54"
          option={gsTrendOption}
          height={GS_TREND_H}
          csv={gsTrendCsv}
          controls={<Segmented options={[{ value: 'total', label: t('carbon.gsSeriesTotal') }, { value: 'perHa', label: t('carbon.gsSeriesPerHa') }]} value={gsMode} onChange={(v) => setGsMode(v as any)} ariaLabel={t('carbon.gsTrendTitle')} />}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
        <ChartCard
          className="xl:col-span-5"
          title={t('carbon.bioTitle')}
          subtitle={t('carbon.bioSub')}
          source="Table 49, p. 58"
          option={bioOption}
          height={320}
          csv={bioCsv}
        />
        <ChartCard
          className="xl:col-span-7"
          title={carbonMode === 'world' ? t('carbon.carbonTitle') : `${t('carbon.carbonTitle')} — ${lang === 'ru' ? 'по регионам' : 'by region'}`}
          subtitle={carbonMode === 'world' ? t('carbon.carbonSub', { value: fmtNum(w.total, lang, 0), perHa: fmtNum(w.totalPerHa, lang, 0) }) : t('carbon.carbonRegionSub')}
          source="Table 54, p. 62"
          option={carbonMode === 'world' ? carbonDonutOption : carbonRegionOption}
          height={320}
          csv={carbonCsv}
          controls={<Segmented options={[{ value: 'world', label: lang === 'ru' ? 'Пулы мира' : 'World pools' }, { value: 'region', label: lang === 'ru' ? 'По регионам' : 'By region' }]} value={carbonMode} onChange={(v) => setCarbonMode(v as any)} ariaLabel={t('carbon.carbonTitle')} />}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
        <ChartCard
          className="xl:col-span-7"
          title={t('carbon.trendTitle')}
          subtitle={t('carbon.trendSub')}
          source="Tables 50, 55, pp. 59, 64"
          option={trendOption}
          height={TREND_H}
          csv={trendCsvFinal}
          controls={<Segmented options={[{ value: 'biomass', label: t('carbon.trendBiomass') }, { value: 'carbon', label: t('carbon.trendCarbon') }]} value={trendMetric} onChange={(v) => setTrendMetric(v as any)} ariaLabel={t('carbon.trendTitle')} />}
        />
        <ChartCard
          className="xl:col-span-5"
          title={t('carbon.specialTitle')}
          subtitle={`${t(`carbon.special.${eco}`)} · ${t('carbon.specialTrend')} · ${lang === 'ru' ? 'тыс. га' : 'k ha'}`}
          source={sp?.source_tables || 'Tables 32–35'}
          coverage={sp?.coverage}
          option={specialOption}
          height={SPECIAL_H}
          controls={<Segmented options={SPECIAL.map((k) => ({ value: k, label: t(`carbon.special.${k}`) }))} value={eco} onChange={setEco} ariaLabel={t('carbon.specialTitle')} />}
          csv={sp ? {
            filename: `fra2025_${eco}_${lang}`,
            headers: ['year', 'area_1000ha'],
            rows: ch.growingStock.trend.years.map((y: number, i: number) => [y, sp.trend[i]]),
          } : undefined}
          footer={sp ? (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px]">
              <span className="tnum text-[17px] font-semibold">{fmtNum(sp.total2025 / 1000, lang, 2)} <span className="text-[11.5px] font-normal text-muted">{lang === 'ru' ? 'млн га' : 'M ha'}</span></span>
              <span className="text-muted">{t('carbon.specialTop')}:</span>
              {sp.top.slice(0, 3).map((c: any) => (
                <span key={c.iso3} className="rounded-full bg-soft border border-line px-2 py-0.5 text-[11.5px]">{lang === 'ru' ? c.name_ru : c.name_en} · <b className="tnum">{fmtNum(c.value / 1000, lang, 2)}</b></span>
              ))}
            </div>
          ) : undefined}
        />
      </div>
      <p className="text-[11.5px] text-muted px-1">{t('carbon.coverageNote')}</p>
    </div>
  );
}
