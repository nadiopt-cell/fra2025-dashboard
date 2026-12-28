import React, { useMemo, useState } from 'react';
import { Flame, AlertTriangle } from 'lucide-react';
import { useI18n } from '../i18n';
import { useJson } from '../lib/useJson';
import { useChartTheme } from '../lib/chartTheme';
import ChartCard from '../components/ChartCard';
import Segmented from '../components/Segmented';
import { fmtNum } from '../lib/format';

const REG6 = ['Africa', 'Asia', 'Europe', 'North and Central America', 'Oceania', 'South America'];

export default function DisturbancesView() {
  const { t, tr, lang, groupName } = useI18n();
  const ct = useChartTheme();
  const { data, loading, error } = useJson<any>(['disturbances.json']);
  const [fireType, setFireType] = useState<'forest' | 'land'>('forest');
  const [seriesType, setSeriesType] = useState<'insects' | 'diseases' | 'weather'>('insects');
  const di = data?.['disturbances.json'];

  const fireColors = ['#1e4d3b', '#3f7459', '#5f8d73', '#8fb39b', '#c86a3d', '#4f7c8a'];
  const fireOption = useMemo(() => {
    if (!di) return {};
    const f = di.fire;
    const ys = f.years.map(String);
    return {
      grid: { left: 8, right: 14, top: 40, bottom: 6, containLabel: true },
      legend: { top: 0, left: 0, right: 0, ...ct.legend },
      tooltip: {
        ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' },
        valueFormatter: (v: any) => `${fmtNum(v, lang, 1)} ${lang === 'ru' ? 'млн га' : 'M ha'}`,
        formatter: (ps: any[]) => `<div style="font-weight:600;margin-bottom:3px">${ps[0].axisValue}</div>${ps.map((p) => `${p.marker}${p.seriesName}: <b class="tnum">${fmtNum(p.value, lang, 1)}</b>`).join('<br/>')}<div style="margin-top:4px;border-top:1px solid ${ct.line};padding-top:3px" class="tnum">${t('common.total')}: <b>${fmtNum(ps.reduce((s, p) => s + (p.value || 0), 0), lang, 1)}</b></div>`,
      },
      xAxis: { type: 'category', data: ys, ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10 }, splitLine: { show: false } },
      yAxis: { type: 'value', ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10 }, name: lang === 'ru' ? 'млн га' : 'M ha', nameTextStyle: { color: ct.muted, fontSize: 10 } },
      series: REG6.map((r, i) => ({
        name: groupName(r), type: 'bar', stack: 'fire', barMaxWidth: 28,
        data: f[fireType].byRegion[r],
        itemStyle: { color: fireColors[i], borderColor: ct.card, borderWidth: 0.4 },
        markLine: i === 0 ? {
          symbol: 'none', silent: true, lineStyle: { color: ct.colors.terra, type: 'dashed', width: 1.4 },
          label: { show: false },
          data: [{ xAxis: '2015' }],
        } : undefined,
      })),
    };
  }, [di, fireType, lang, ct, groupName, t]);

  const fireStats = di?.fire.stats[fireType];
  const fireCsv = di ? {
    filename: `fra2025_fire_${fireType}_2007_2019_${lang}`,
    headers: ['year', ...REG6, 'world'],
    rows: di.fire.years.map((y: number, i: number) => [y, ...REG6.map((r) => di.fire[fireType].byRegion[r][i]), di.fire[fireType].world[i]]),
  } : undefined;

  const domainOption = useMemo(() => {
    if (!di) return {};
    const colors: Record<string, string> = { Subtropical: ct.colors.terra, Boreal: ct.colors.blue, Tropical: ct.colors.forest, Temperate: ct.colors.sage };
    const slices = di.fire.domain2019.map((d: any) => ({ name: groupName(d.name), value: d.value, itemStyle: { color: colors[d.name] } }));
    const byName: Record<string, number> = Object.fromEntries(slices.map((d: any) => [d.name, d.value]));
    return {
      tooltip: { ...ct.tooltip, trigger: 'item', formatter: (p: any) => `${p.name} · <b>${fmtNum(p.value, lang, 0)}%</b>` },
      legend: { bottom: 0, left: 0, right: 0, ...ct.legend, textStyle: { color: ct.muted, fontSize: 11 }, formatter: (name: string) => `${name}  ${fmtNum(byName[name], lang, 0)}%` },
      series: [{
        type: 'pie', radius: ['50%', '76%'], center: ['50%', '42%'], padAngle: 2, avoidLabelOverlap: true,
        itemStyle: { borderRadius: 5, borderColor: ct.card, borderWidth: 2 },
        label: { show: false }, labelLine: { show: false },
        data: slices,
      }],
    };
  }, [di, lang, ct, groupName]);

  const distOption = useMemo(() => {
    if (!di) return {};
    const types = ['insects', 'diseases', 'weather'];
    const vals = types.map((k) => di.disturbances2020[k].area);
    const colors = [ct.colors.sage, ct.colors.sand, ct.colors.blue];
    return {
      grid: { left: 8, right: 64, top: 10, bottom: 6, containLabel: true },
      tooltip: { ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any) => `${ps[0].name}<br/><b class="tnum">${fmtNum(ps[0].value, lang, 0)} ${lang === 'ru' ? 'тыс. га' : 'k ha'}</b>` },
      xAxis: { type: 'value', ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, formatter: (v: number) => fmtNum(v, lang, 0) } },
      yAxis: { type: 'category', data: types.map((k) => t(`disturbances.distTypes.${k}`)), ...ct.axis, axisLabel: { color: ct.ink, fontSize: 11.5 }, splitLine: { show: false } },
      series: [{
        type: 'bar', barMaxWidth: 26,
        data: vals.map((v, i) => ({ value: v, itemStyle: { color: colors[i], borderRadius: [0, 4, 4, 0] } })),
        label: { show: true, position: 'right', color: ct.muted, fontSize: 10.5, formatter: (p: any) => fmtNum(p.value, lang, 0) },
      }],
    };
  }, [di, lang, ct, t]);

  const distCsv = di ? {
    filename: `fra2025_disturbances_2020_${lang}`,
    headers: ['type', 'area_1000ha', 'countries', 'share_of_forest_pct', 'min_2002_2020', 'max_2002_2020', 'avg_2002_2020'],
    rows: ['insects', 'diseases', 'weather'].map((k) => { const s = di.disturbances2020[k]; const rg = di.annualSeries[k].range; return [k, s.area, s.countries, s.share_of_forest_pct, rg.min.value, rg.max.value, rg.avg]; }),
  } : undefined;

  const seriesOption = useMemo(() => {
    if (!di) return {};
    const years = di.annualSeries[seriesType].years.map(String);
    const colors: Record<string, string> = { insects: ct.colors.sage, diseases: ct.colors.sand, weather: ct.colors.blue };
    proc: {
      const line = (k: string, primary: boolean) => ({
        name: t(`disturbances.distTypes.${k}`), type: 'line', data: di.annualSeries[k].world, smooth: 0.25, symbol: 'circle', symbolSize: primary ? 5 : 3,
        lineStyle: { width: primary ? 2.8 : 1.4, color: colors[k], opacity: primary ? 1 : 0.45 }, itemStyle: { color: colors[k], opacity: primary ? 1 : 0.45 }, z: primary ? 5 : 2,
      });
      return {
        grid: { left: 8, right: 16, top: 36, bottom: 6, containLabel: true },
        legend: { top: 0, left: 0, ...ct.legend },
        tooltip: { ...ct.tooltip, trigger: 'axis', valueFormatter: (v: any) => `${fmtNum(v, lang, 0)} ${lang === 'ru' ? 'тыс. га' : 'k ha'}` },
        xAxis: { type: 'category', data: years, boundaryGap: false, ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10 }, splitLine: { show: false } },
        yAxis: { type: 'value', scale: true, ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, formatter: (v: number) => fmtNum(v, lang, 0) }, name: lang === 'ru' ? 'тыс. га' : 'k ha', nameTextStyle: { color: ct.muted, fontSize: 10 } },
        series: ['insects', 'diseases', 'weather'].map((k) => line(k, k === seriesType)),
      };
    }
  }, [di, seriesType, lang, ct, t]);

  const seriesCsv = di ? {
    filename: `fra2025_disturbances_series_2002_2020_${lang}`,
    headers: ['year', 'insects_1000ha', 'diseases_1000ha', 'weather_1000ha'],
    rows: di.annualSeries.insects.years.map((y: number, i: number) => [y, di.annualSeries.insects.world[i], di.annualSeries.diseases.world[i], di.annualSeries.weather.world[i]]),
  } : undefined;

  const domainCsv = di ? {
    filename: `fra2025_fire_domain_2019_${lang}`,
    headers: ['domain', 'share_pct'],
    rows: di.fire.domain2019.map((d: any) => [d.name, d.value]),
  } : undefined;

  if (error) return <div className="card p-6 text-terra" role="alert">{error}</div>;
  if (loading || !di) return <div className="card p-6 text-muted">{t('app.loading')}</div>;

  const range = di.annualSeries[seriesType].range;
  const deg = di.degradation;
  const maxCrit = Math.max(...deg.criteria.map((c: any) => c.count));
  void tr;

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
        <ChartCard
          className="xl:col-span-7"
          title={t('disturbances.fireTitle')}
          subtitle={`${t('disturbances.fireAvg', { avg: fmtNum(fireStats.average, lang, 1), countries: fireStats.countries })}${fireType === 'forest' && fireStats.max.year === 2015 ? ` · ${t('disturbances.firePeak', { value: fmtNum(fireStats.max.value, lang, 1) })}` : ''}`}
          source={fireType === 'forest' ? 'Fig. 46, p. 128' : 'Fig. 45, p. 127'}
          page={fireType === 'forest' ? 128 : 127}
          coverage={di.coverage[fireType === 'forest' ? 'fire_forest' : 'fire_land']}
          option={fireOption}
          height={350}
          csv={fireCsv}
          controls={<Segmented options={[{ value: 'forest', label: t('disturbances.fireForest') }, { value: 'land', label: t('disturbances.fireLand') }]} value={fireType} onChange={(v) => setFireType(v as any)} ariaLabel={t('disturbances.fireTitle')} />}
          note={t('disturbances.noteFire')}
        />
        <ChartCard
          className="xl:col-span-5"
          title={t('disturbances.fireDomainTitle')}
          subtitle={t('disturbances.fireDomainSub')}
          source="Fire section, p. 128; Key findings"
          option={domainOption}
          height={350}
          csv={domainCsv}
          note={t('disturbances.fireDomainNote')}
        />
      </div>

      <section>
        <div className="flex items-baseline justify-between gap-3 mb-2.5 flex-wrap">
          <div>
            <h2 className="text-[15px] font-semibold">{t('disturbances.extremesTitle')}</h2>
            <p className="text-[12px] text-muted">{t('disturbances.extremesSub')}</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          {(['canada', 'chile', 'greece', 'hawaii'] as const).map((k, i) => (
            <div key={k} className="card p-4 flex flex-col gap-1.5 border-t-4 border-t-terra/70">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wide text-muted">{t(`disturbances.extremes.${k}.title`)}</span>
                <Flame size={15} className="text-terra" />
              </div>
              <div className="tnum text-[19px] font-semibold leading-tight">{t(`disturbances.extremes.${k}.value`)}</div>
              <p className="text-[12px] leading-snug text-muted">{t(`disturbances.extremes.${k}.text`)}</p>
              <span className="mt-auto pt-1 text-[10.5px] text-muted/80">2023 · FRA 2025, p. 108</span>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
        <ChartCard
          className="xl:col-span-5"
          title={t('disturbances.distTitle')}
          subtitle={t('disturbances.distSub')}
          source="Tables 81, 83, 85, pp. 124–126"
          coverage={[di.coverage.insects, di.coverage.diseases, di.coverage.weather]}
          option={distOption}
          height={280}
          csv={distCsv}
          note={t('disturbances.noteDouble')}
        />
        <ChartCard
          className="xl:col-span-7"
          title={t('disturbances.seriesTitle')}
          subtitle={t('disturbances.seriesSub', { type: t(`disturbances.distTypes.${seriesType}`) })}
          source="Tables 82, 84, 86 (annual country data, 2002–2020)"
          coverage={di.coverage[seriesType]}
          option={seriesOption}
          height={280}
          csv={seriesCsv}
          controls={<Segmented options={['insects', 'diseases', 'weather'].map((k) => ({ value: k, label: t(`disturbances.distTypes.${k}`) }))} value={seriesType} onChange={(v) => setSeriesType(v as any)} ariaLabel={t('disturbances.seriesTitle')} />}
          footer={(
            <div className="mt-2 grid grid-cols-3 gap-2 text-[11.5px]">
              <div className="rounded-lg bg-soft border border-line px-3 py-2">
                <div className="text-muted">{t('common.min')} · {range.min.year}</div>
                <div className="tnum font-semibold text-[14px]">{fmtNum(range.min.value, lang, 0)} <span className="text-[10.5px] font-normal text-muted">{lang === 'ru' ? 'тыс. га' : 'k ha'}</span></div>
              </div>
              <div className="rounded-lg bg-soft border border-line px-3 py-2">
                <div className="text-muted">{t('common.avg')} · 2002–2020</div>
                <div className="tnum font-semibold text-[14px]">{fmtNum(range.avg, lang, 0)} <span className="text-[10.5px] font-normal text-muted">{lang === 'ru' ? 'тыс. га' : 'k ha'}</span></div>
              </div>
              <div className="rounded-lg bg-soft border border-line px-3 py-2">
                <div className="text-muted">{t('common.max')} · {range.max.year}</div>
                <div className="tnum font-semibold text-[14px]">{fmtNum(range.max.value, lang, 0)} <span className="text-[10.5px] font-normal text-muted">{lang === 'ru' ? 'тыс. га' : 'k ha'}</span></div>
              </div>
            </div>
          )}
        />
      </div>

      <section className="card p-5">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
          <div>
            <h3 className="text-[15px] sm:text-base font-semibold">{t('disturbances.degradationTitle')}</h3>
            <p className="text-[12.5px] text-muted mt-0.5">{t('disturbances.degradationSub')}</p>
          </div>
          <span className="text-[11px] text-muted rounded-full border border-line bg-soft px-2.5 py-1">Table 87 · Ch. 7</span>
        </div>
        <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-soft border border-line p-3.5">
              <div className="tnum text-[30px] leading-none font-semibold text-forest">{deg.countries}</div>
              <div className="mt-1.5 text-[11.5px] leading-tight text-muted">{t('disturbances.degradationCountries')}</div>
            </div>
            <div className="rounded-xl bg-soft border border-line p-3.5">
              <div className="tnum text-[30px] leading-none font-semibold text-forest">{fmtNum(deg.share_of_forest_pct, lang, 0)}%</div>
              <div className="mt-1.5 text-[11.5px] leading-tight text-muted">{t('disturbances.degradationShare')}</div>
            </div>
            <div className="rounded-xl bg-terra/10 border border-terra/25 p-3.5">
              <div className="tnum text-[30px] leading-none font-semibold text-terra">{fmtNum(deg.topCriterionPct, lang, 0)}%</div>
              <div className="mt-1.5 text-[11.5px] leading-tight text-muted">{t('disturbances.degradationMain')}</div>
            </div>
            <p className="col-span-3 text-[12px] leading-snug text-muted">
              {t('disturbances.degradationMonitor', { n: deg.monitorCountries, total: deg.definitions })}
            </p>
          </div>
          <div className="lg:col-span-7">
            <div className="flex items-baseline justify-between gap-2 mb-2">
              <h4 className="text-[13px] font-semibold">{t('disturbances.degradationCriteriaTitle')}</h4>
              <span className="text-[10.5px] text-muted hidden sm:inline">{t('disturbances.degradationMainLabel')}</span>
            </div>
            <div className="space-y-1.5">
              {deg.criteria.slice(0, 6).map((c: any, i: number) => (
                <div key={c.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5">
                  <span className="text-[11.5px] leading-tight text-ink/90 truncate" title={lang === 'ru' ? c.label_ru : c.label_en}>{lang === 'ru' ? c.label_ru : c.label_en}</span>
                  <span className="tnum text-[11px] text-muted">{c.count} · {fmtNum(c.pct, lang, 0)}%</span>
                  <div className="col-span-2 h-1.5 rounded-full bg-soft overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${(c.count / maxCrit) * 100}%`, background: i === 0 ? ct.colors.terra : ct.colors.sage }} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-2.5 text-[11px] text-muted">{t('disturbances.degradationCriteriaNote', { n: deg.csvCountriesYes })}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
