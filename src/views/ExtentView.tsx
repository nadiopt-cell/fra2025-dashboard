import React, { useMemo, useState } from 'react';
import { Info, TreePine, AlertTriangle } from 'lucide-react';
import { useI18n } from '../i18n';
import { useJson } from '../lib/useJson';
import { useChartTheme } from '../lib/chartTheme';
import ChartCard from '../components/ChartCard';
import Segmented from '../components/Segmented';
import { fmtNum, fmtSigned } from '../lib/format';
import { FRA_YEARS, endLabelOffsets, niceScale, shortGroupName } from '../lib/trend';
import { useMediaQuery } from '../lib/useMediaQuery';

const REG6 = ['Africa', 'Asia', 'Europe', 'North and Central America', 'Oceania', 'South America'];

export default function ExtentView() {
  const { t, tr, lang, groupName, region } = useI18n();
  const ct = useChartTheme();
  const { data, loading, error } = useJson<any>(['extent.json']);
  const [sub, setSub] = useState<string>('');
  const [period, setPeriod] = useState<number>(2);
  const [mode, setMode] = useState<string>('gross');
  const wide = useMediaQuery('(min-width: 1024px)');
  const ex = data?.['extent.json'];

  const years = ex?.areaSeries.years || [];
  const subregions: string[] = useMemo(() => {
    if (!ex || region === 'World') return [];
    const subs = Object.keys(ex.areaSeries.bySubregion).filter((k) => !REG6.includes(k));
    const regionSubs = new Set<string>();
    // membership is implied by data: subregion keys of the selected region
    const map: Record<string, string[]> = {
      Africa: ['Eastern and Southern Africa', 'Northern Africa', 'Western and Central Africa'],
      Asia: ['East Asia', 'South and Southeast Asia', 'Western and Central Asia'],
      'North and Central America': ['Caribbean', 'Central America', 'North America'],
    };
    for (const s of map[region] || []) if (subs.includes(s)) regionSubs.add(s);
    return Array.from(regionSubs);
  }, [ex, region]);

  // ---------------- trend chart (1990-2025, numeric time axis, no smoothing)
  const trendSeries = useMemo(() => {
    if (!ex) return [];
    const palette = ct.regionPalette;
    const series: { key: string; values: number[]; color: string; dashed?: boolean; width?: number }[] = [];
    if (region === 'World') {
      REG6.forEach((r, i) => series.push({ key: r, values: ex.areaSeries.byRegion[r], color: palette[i], width: 2.2 }));
    } else if (sub) {
      const vals = ex.areaSeries.bySubregion[sub] || ex.areaSeries.byRegion[sub];
      series.push({ key: sub, values: vals, color: palette[0], width: 2.8 });
    } else {
      series.push({ key: region, values: ex.areaSeries.byRegion[region], color: palette[0], width: 3 });
      subregions.forEach((s, i) => series.push({ key: s, values: ex.areaSeries.bySubregion[s], color: palette[i + 1], width: 2 }));
    }
    return series;
  }, [ex, region, sub, subregions, ct]);

  const TREND_HEIGHT = 350;

  const trendOption = useMemo(() => {
    if (!ex) return {};
    const values = trendSeries.flatMap((s) => s.values.map((v: number) => v / 1000));
    const scale = niceScale(values, { zeroBased: region === 'World' });
    const gridTop = wide ? 62 : 92;
    const gridBottom = 26;
    const plotTop = gridTop;
    const plotHeight = TREND_HEIGHT - gridTop - gridBottom;
    const endItems = trendSeries.map((s) => ({ key: s.key, value: s.values[s.values.length - 1] / 1000 }));
    const offsets = wide ? endLabelOffsets(endItems, scale.min, scale.max, plotTop, plotHeight, 14) : {};
    const unit = lang === 'ru' ? 'млн га' : 'M ha';
    return {
      color: trendSeries.map((s) => s.color),
      grid: { left: wide ? 54 : 46, right: wide ? 176 : 12, top: gridTop, bottom: gridBottom, containLabel: false },
      legend: { top: 0, left: 0, right: 0, ...ct.legend, itemGap: 10 },
      tooltip: {
        ...ct.tooltip, trigger: 'axis',
        axisPointer: { type: 'line', lineStyle: { color: ct.line, width: 1 } },
        valueFormatter: (v: any) => `${fmtNum(v, lang, 2)} ${unit}`,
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
      series: trendSeries.map((s) => {
        const finalVal = s.values[s.values.length - 1] / 1000;
        return {
          name: groupName(s.key), type: 'line',
          data: FRA_YEARS.map((y, i) => [y, +(s.values[i] / 1000).toFixed(2)]),
          smooth: false, symbol: 'circle', symbolSize: 6, showSymbol: true,
          lineStyle: { width: s.width || 2, type: s.dashed ? 'dashed' : 'solid' },
          itemStyle: { color: s.color }, emphasis: { focus: 'series' },
          endLabel: wide ? {
            show: true, distance: 6, offset: [0, offsets[s.key] || 0], color: s.color, fontSize: 10.5, fontWeight: 600,
            formatter: () => `${shortGroupName(s.key, lang)} ${fmtNum(finalVal, lang, 0)}`,
          } : { show: false },
        };
      }),
    };
  }, [ex, trendSeries, lang, ct, groupName, wide, region]);

  const trendCsv = ex ? {
    filename: `fra2025_forest_area_trend_${lang}`,
    headers: ['group', ...years.map(String)],
    rows: trendSeries.map((s) => [s.key, ...s.values]),
  } : undefined;

  // ---------------- net change bar
  const netOption = useMemo(() => {
    if (!ex) return {};
    const labels = REG6.map((r) => groupName(r));
    const vals = REG6.map((r) => ex.netChange.byRegion[r][period]);
    return {
      grid: { left: 8, right: 20, top: 18, bottom: 4, containLabel: true },
      tooltip: { ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any) => `${ps[0].name}<br/><b class="tnum">${fmtSigned(ps[0].value, lang, 0)} ${lang === 'ru' ? 'тыс. га/год' : 'k ha/yr'}</b>` },
      xAxis: { type: 'category', data: labels, ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, interval: 0, rotate: 24, width: 70, overflow: 'truncate' }, splitLine: { show: false } },
      yAxis: { type: 'value', ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, formatter: (v: number) => fmtNum(v, lang, 0) } },
      series: [{
        type: 'bar', barMaxWidth: 38,
        data: vals.map((v: number, i: number) => ({
          value: v, itemStyle: { color: v < 0 ? ct.colors.terra : ct.colors.blue, opacity: region === 'World' || region === REG6[i] ? 1 : 0.35, borderRadius: v < 0 ? [0, 0, 4, 4] : [4, 4, 0, 0] },
        })),
        label: { show: true, position: 'top', color: ct.muted, fontSize: 9.5, formatter: (p: any) => fmtSigned(p.value, lang, 0) },
      }],
    };
  }, [ex, period, lang, ct, groupName, region]);

  const netCsv = ex ? {
    filename: `fra2025_net_change_${ex.netChange.periods[period]}_${lang}`,
    headers: ['region', 'annual_net_change_1000ha', 'pct_per_year'],
    rows: REG6.map((r) => [r, ex.netChange.byRegion[r][period], ex.netChange.pct_byRegion[r][period]]),
  } : undefined;

  // ---------------- dynamics chart
  const dynOption = useMemo(() => {
    if (!ex) return {};
    const periods = ex.gross.periods.map((p: string) => p.replace('-', '–'));
    if (mode === 'gross') {
      return {
        grid: { left: 8, right: 16, top: wide ? 44 : 68, bottom: 6, containLabel: true },
        legend: { top: 0, left: 0, ...ct.legend },
        tooltip: { ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: any) => `${fmtSigned(v, lang, 2)} ${lang === 'ru' ? 'млн га/год' : 'M ha/yr'}` },
        xAxis: { type: 'category', data: periods, ...ct.axis, splitLine: { show: false } },
        yAxis: { type: 'value', ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, formatter: (v: number) => fmtNum(v, lang, 0) } },
        series: [
          { name: t('extent.grossSeries.expansion'), type: 'bar', barMaxWidth: 34, data: ex.gross.expansion, itemStyle: { color: ct.colors.blue, borderRadius: [4, 4, 0, 0] }, label: { show: true, position: 'top', color: ct.colors.blue, fontSize: 11, fontWeight: 600, formatter: (p: any) => `+${fmtNum(p.value, lang, 2)}` } },
          { name: t('extent.grossSeries.deforestation'), type: 'bar', barMaxWidth: 34, data: ex.gross.deforestation.map((v: number) => -v), itemStyle: { color: ct.colors.terra, borderRadius: [0, 0, 4, 4] }, label: { show: true, position: 'bottom', color: ct.colors.terra, fontSize: 11, fontWeight: 600, formatter: (p: any) => `−${fmtNum(Math.abs(p.value), lang, 2)}` } },
        ],
      };
    }
    if (mode === 'region') {
      const rows = REG6.map((r) => ({ name: groupName(r), value: ex.deforestationByRegion.byRegion[r][period], key: r })).sort((a: any, b: any) => a.value - b.value);
      return {
        grid: { left: 8, right: 64, top: 8, bottom: 8, containLabel: true },
        tooltip: { ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any) => `${ps[0].name}<br/><b class="tnum">${fmtNum(ps[0].value, lang, 1)} ${lang === 'ru' ? 'тыс. га/год' : 'k ha/yr'}</b>` },
        xAxis: { type: 'value', ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, formatter: (v: number) => fmtNum(v, lang, 0) } },
        yAxis: { type: 'category', data: rows.map((r: any) => r.name), ...ct.axis, axisLabel: { color: ct.ink, fontSize: 11, width: 130, overflow: 'truncate' }, splitLine: { show: false } },
        series: [{ type: 'bar', barMaxWidth: 24, data: rows.map((r: any) => ({ value: r.value, itemStyle: { color: r.key === region || region === 'World' ? ct.colors.terra : ct.colors.terraLight, borderRadius: [0, 4, 4, 0] } })), label: { show: true, position: 'right', color: ct.muted, fontSize: 10.5, formatter: (p: any) => fmtNum(p.value, lang, 0) } }],
      };
    }
    const domains = ex.deforestationByDomain.domains.filter((d: string) => d !== 'Total');
    return {
      grid: { left: 8, right: 16, top: wide ? 44 : 68, bottom: 6, containLabel: true },
      legend: { top: 0, left: 0, ...ct.legend },
      tooltip: { ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: any) => `${fmtNum(v, lang, 2)} ${lang === 'ru' ? 'млн га/год' : 'M ha/yr'}` },
      xAxis: { type: 'category', data: domains, ...ct.axis, axisLabel: { color: ct.ink, fontSize: 11 }, splitLine: { show: false } },
      yAxis: { type: 'value', ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, formatter: (v: number) => fmtNum(v, lang, 0) } },
      series: periods.map((p: string, i: number) => ({
        name: p, type: 'bar', barMaxWidth: 26, data: domains.map((d: string) => ex.deforestationByDomain.values[d][i]),
        itemStyle: { color: [ct.colors.terra, ct.colors.terraLight, ct.colors.sand][i], borderRadius: [3, 3, 0, 0] },
      })),
    };
  }, [ex, mode, period, lang, ct, t, tr, groupName, region, wide]);

  const dynCsv = useMemo(() => {
    if (!ex) return undefined;
    if (mode === 'gross') return { filename: `fra2025_expansion_deforestation_${lang}`, headers: ['period', 'expansion_million_ha', 'deforestation_million_ha'], rows: ex.gross.periods.map((p: string, i: number) => [p, ex.gross.expansion[i], -ex.gross.deforestation[i]]) };
    if (mode === 'region') return { filename: `fra2025_deforestation_region_${ex.deforestationByRegion.periods[period]}_${lang}`, headers: ['region', 'deforestation_1000ha_per_year'], rows: REG6.map((r) => [r, ex.deforestationByRegion.byRegion[r][period]]) };
    const doms = ex.deforestationByDomain.domains;
    return { filename: `fra2025_deforestation_domain_${lang}`, headers: ['domain', ...ex.deforestationByDomain.periods], rows: doms.map((d: string) => [d, ...ex.deforestationByDomain.values[d]]) };
  }, [ex, mode, period, lang]);

  // ---------------- OWL
  const owlOption = useMemo(() => {
    if (!ex) return {};
    const rows = REG6.map((r) => ({ name: groupName(r), value: ex.owl.y2025[r] / 1000 })).sort((a, b) => a.value - b.value);
    return {
      grid: { left: 8, right: 48, top: 4, bottom: 4, containLabel: true },
      tooltip: { ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any) => `${ps[0].name}<br/><b class="tnum">${fmtNum(ps[0].value, lang, 1)} ${lang === 'ru' ? 'млн га' : 'M ha'}</b>` },
      xAxis: { type: 'value', ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10 } },
      yAxis: { type: 'category', data: rows.map((r) => r.name), ...ct.axis, axisLabel: { color: ct.ink, fontSize: 11, width: 130, overflow: 'truncate' }, splitLine: { show: false } },
      series: [{ type: 'bar', barMaxWidth: 22, data: rows.map((r) => r.value), itemStyle: { color: ct.colors.sage, borderRadius: [0, 4, 4, 0] }, label: { show: true, position: 'right', color: ct.muted, fontSize: 10.5, formatter: (p: any) => fmtNum(p.value, lang, 0) } }],
    };
  }, [ex, lang, ct, groupName]);

  const owlCsv = ex ? {
    filename: `fra2025_owl_2025_${lang}`,
    headers: ['region', 'owl_1000ha', ...ex.owl.years.map((y: number) => `owl_${y}`)],
    rows: REG6.map((r) => [r, ex.owl.y2025[r], ...ex.owl.byRegion[r]]),
  } : undefined;

  // ---------------- other land with tree cover
  const olcCats = ['palms', 'treeOrchards', 'agroforestry', 'urban', 'other'];
  const olcOption = useMemo(() => {
    if (!ex) return {};
    const rows = [...REG6].reverse();
    const colors = [ct.colors.sand, ct.colors.sage, ct.colors.forest, ct.colors.blue, ct.colors.gray];
    return {
      grid: { left: 8, right: 16, top: 40, bottom: 8, containLabel: true },
      legend: { top: 0, left: 0, right: 0, ...ct.legend },
      tooltip: { ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: any) => `${fmtNum(v, lang, 2)} ${lang === 'ru' ? 'млн га' : 'M ha'}` },
      xAxis: { type: 'category', data: rows.map((r) => groupName(r)), ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, interval: 0, rotate: 20, width: 80, overflow: 'truncate' }, splitLine: { show: false } },
      yAxis: { type: 'value', ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10 } },
      series: olcCats.map((c, i) => ({
        name: t(`extent.categories.${c}`), type: 'bar', stack: 'olc', barMaxWidth: 36,
        data: rows.map((r) => +((ex.otherLandWithTreeCover.byRegion[r]?.[c] || 0) / 1000).toFixed(2)),
        itemStyle: { color: colors[i], borderColor: ct.card, borderWidth: 0.6 },
      })),
    };
  }, [ex, lang, ct, t, groupName, wide]);

  const olcCsv = ex ? {
    filename: `fra2025_other_land_tree_cover_${lang}`,
    headers: ['region', ...olcCats],
    rows: REG6.map((r) => [r, ...olcCats.map((c) => ex.otherLandWithTreeCover.byRegion[r]?.[c])]),
  } : undefined;

  if (error) return <div className="card p-6 text-terra" role="alert">{error}</div>;
  if (loading || !ex) return <div className="card p-6 text-muted">{t('app.loading')}</div>;

  const focusName = sub ? groupName(sub) : groupName(region);
  const periods = ex.netChange.periods.map((p: string) => p.replace('-', '–'));

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
        <ChartCard
          className="xl:col-span-7"
          title={t('extent.trendTitle')}
          subtitle={t('extent.trendSub', { focus: focusName })}
          source={`${ex.areaSeries.source_table}, p. ${ex.areaSeries.page}`}
          option={trendOption}
          height={TREND_HEIGHT}
          csv={trendCsv}
          controls={subregions.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              <button type="button" onClick={() => setSub('')} className={`rounded-full border px-2.5 py-1 text-[11.5px] ${sub === '' ? 'bg-forest text-white border-forest' : 'border-line text-muted hover:text-ink'}`}>{groupName(region)}</button>
              {subregions.map((s) => (
                <button key={s} type="button" onClick={() => setSub(s)} className={`rounded-full border px-2.5 py-1 text-[11.5px] ${sub === s ? 'bg-forest text-white border-forest' : 'border-line text-muted hover:text-ink'}`}>{groupName(s)}</button>
              ))}
            </div>
          ) : undefined}
        />
        <ChartCard
          className="xl:col-span-5"
          title={t('extent.netTitle')}
          subtitle={t('extent.netSub')}
          source={`${ex.netChange.source_table}, p. ${ex.netChange.page}`}
          option={netOption}
          height={350}
          csv={netCsv}
          controls={<Segmented options={ex.netChange.periods.map((p: string, i: number) => ({ value: String(i), label: periods[i] }))} value={String(period)} onChange={(v) => setPeriod(Number(v))} ariaLabel={t('extent.periodLabel')} />}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
        <ChartCard
          className="xl:col-span-7"
          title={t('extent.dynamicsTitle')}
          subtitle={mode === 'gross' ? `${t('extent.modes.gross')} · ${lang === 'ru' ? 'млн га/год' : 'M ha/yr'}` : mode === 'region' ? `${t('extent.modes.region')} · ${periods[period]} · ${lang === 'ru' ? 'тыс. га/год' : 'k ha/yr'}` : `${t('extent.modes.domain')} · ${lang === 'ru' ? 'млн га/год' : 'M ha/yr'}`}
          source={mode === 'gross' ? `Fig. 7, p. ${ex.gross.page}` : mode === 'region' ? `Table 10, p. ${ex.deforestationByRegion.page}` : `Table 9, p. ${ex.deforestationByDomain.page}`}
          option={dynOption}
          height={350}
          csv={dynCsv}
          controls={<Segmented options={[{ value: 'gross', label: t('extent.modes.gross') }, { value: 'region', label: t('extent.modes.region') }, { value: 'domain', label: t('extent.modes.domain') }]} value={mode} onChange={setMode} ariaLabel={t('extent.dynamicsTitle')} />}
          note={mode === 'gross' ? t('extent.grossNote') : mode === 'region' ? t('extent.regionNote') : t('extent.domainNote')}
        />
        <div className="xl:col-span-5 flex flex-col gap-4 sm:gap-5">
          <section className="card p-5 flex-1 flex flex-col">
            <div className="flex items-center gap-2 text-terra">
              <TreePine size={18} />
              <span className="text-[11.5px] uppercase tracking-wide font-semibold">{t('extent.cumulative')}</span>
            </div>
            <div className="mt-2 flex items-baseline gap-2 flex-wrap">
              <span className="tnum text-[40px] leading-none font-semibold text-ink">{fmtNum(ex.gross.cumulativeDeforestation, lang, 0)}</span>
              <span className="text-sm text-muted">{lang === 'ru' ? 'млн га' : 'million ha'}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5 text-[12px]">
              {ex.gross.periods.map((p: string, i: number) => (
                <span key={p} className="rounded-full border border-line bg-soft px-2.5 py-1 tnum">
                  {p.replace('-', '–')}: <b className="text-terra">−{fmtNum(ex.gross.deforestation[i], lang, 2)}</b> / <b className="text-blue">+{fmtNum(ex.gross.expansion[i], lang, 2)}</b>
                </span>
              ))}
            </div>
            <div className="mt-4 rounded-xl bg-terra/10 border border-terra/25 p-3.5 text-[12.5px] leading-relaxed text-ink/90">
              <div className="font-semibold mb-1 flex items-center gap-1.5"><Info size={14} className="text-terra" /> {t('extent.boxTitle')}</div>
              {t('extent.boxText')}
            </div>
          </section>
          <section className="card p-4 flex items-start gap-3">
            <AlertTriangle size={16} className="text-sand shrink-0 mt-0.5" />
            <div className="text-[12px] leading-snug text-muted">
              <span className="font-semibold text-ink block mb-0.5">OWL · {fmtNum(ex.owl.y2025.World / 1000, lang, 2)} {lang === 'ru' ? 'млн га' : 'M ha'}</span>
              {t('extent.owlWarn')}
            </div>
          </section>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
        <ChartCard
          className="xl:col-span-5"
          title={t('extent.owlTitle')}
          subtitle={t('extent.owlSub', { value: fmtNum(ex.owl.y2025.World / 1000, lang, 2) })}
          source={`${ex.owl.source_tables.join(', ')}`}
          page={40}
          coverage={ex.owl.coverage}
          option={owlOption}
          height={300}
          csv={owlCsv}
          note={t('extent.owlWarn')}
        />
        <ChartCard
          className="xl:col-span-7"
          title={t('extent.otherTreeTitle')}
          subtitle={t('extent.otherTreeSub')}
          source={`${ex.otherLandWithTreeCover.source_table}, p. ${ex.otherLandWithTreeCover.page}`}
          coverage={olcCats.map((c) => ex.otherLandWithTreeCover.coverage[c])}
          option={olcOption}
          height={300}
          csv={olcCsv}
        />
      </div>
    </div>
  );
}
