import React, { useMemo, useState } from 'react';
import { Download, HandHeart, Scale, ShieldCheck, Trees } from 'lucide-react';
import { useI18n } from '../i18n';
import { useJson } from '../lib/useJson';
import { useChartTheme } from '../lib/chartTheme';
import ChartCard from '../components/ChartCard';
import Segmented from '../components/Segmented';
import { fmtNum } from '../lib/format';
import { downloadCsv } from '../lib/export';
import { FRA_YEARS, endLabelOffsets, niceScale, shortGroupName } from '../lib/trend';
import { useMediaQuery } from '../lib/useMediaQuery';

const REG6 = ['Africa', 'Asia', 'Europe', 'North and Central America', 'Oceania', 'South America'];
const DESIG = ['production', 'multipleUse', 'soilWater', 'biodiversity', 'social', 'other'];
const YEARS_R = [1990, 2000, 2010, 2015, 2020];

function pickGroup(block: any, key: string) {
  if (!block) return null;
  if (key === 'World') return block.world;
  if (key === 'Europe_excl_RU') return block.europeExclRussia;
  return block.byRegion?.[key] ?? block.bySubregion?.[key] ?? null;
}

export default function GovernanceView() {
  const { t, tr, lang, groupName, region, exclRu } = useI18n();
  const ct = useChartTheme();
  const { data, loading, error } = useJson<any>(['governance.json']);
  const [rightsYear, setRightsYear] = useState<string>('2020');
  const wide = useMediaQuery('(min-width: 1024px)');
  const gov = data?.['governance.json'];

  const focusKey = region === 'Europe' && exclRu ? 'Europe_excl_RU' : region;
  const regionKeys = useMemo(() => (exclRu ? REG6.map((r) => (r === 'Europe' ? 'Europe_excl_RU' : r)) : REG6), [exclRu]);
  const rowsWithWorld = useMemo(() => ['World', ...regionKeys], [regionKeys]);

  // ---------- designation 2025
  const desigColors = ['#1e4d3b', '#4f7c8a', '#5f8d73', '#d9a94e', '#c86a3d', '#b8c0b9'];
  const designOption = useMemo(() => {
    if (!gov) return {};
    const rows = rowsWithWorld;
    return {
      grid: { left: 8, right: 14, top: wide ? 40 : 64, bottom: 4, containLabel: true },
      legend: { top: 0, left: 0, right: 0, ...ct.legend },
      tooltip: {
        ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' },
        formatter: (ps: any[]) => {
          const key = [...rows].reverse()[ps[0].dataIndex];
          const d = gov.designation2025.data[key];
          return `<div style="font-weight:600;margin-bottom:3px">${ps[0].name}</div>` + ps.map((p, i) => `${p.marker}${p.seriesName}: <b class="tnum">${fmtNum(d.shares[i], lang, 1)}%</b> · ${fmtNum(d.areas[i], lang, 0)} ${lang === 'ru' ? 'тыс. га' : 'k ha'}`).join('<br/>');
        },
      },
      xAxis: { type: 'value', max: 100, ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, formatter: '{value}%' } },
      yAxis: { type: 'category', data: [...rows].reverse().map((k) => groupName(k)), ...ct.axis, axisLabel: { color: ct.ink, fontSize: 11, width: 120, overflow: 'truncate' }, splitLine: { show: false } },
      series: DESIG.map((c, i) => ({
        name: t(`governance.cats.${c}`), type: 'bar', stack: 'desig', barMaxWidth: 22,
        data: [...rows].reverse().map((k) => +(gov.designation2025.data[k]?.shares?.[i] ?? 0).toFixed(1)),
        itemStyle: { color: desigColors[i], borderColor: ct.card, borderWidth: 0.6 },
      })),
    };
  }, [gov, rowsWithWorld, lang, ct, t, groupName, wide]);

  const designCsv = gov ? {
    filename: `fra2025_designation_2025_${lang}`,
    headers: ['group', 'forest_area_1000ha', ...DESIG.flatMap((c) => [`${c}_1000ha`, `${c}_pct`])],
    rows: rowsWithWorld.map((k) => { const d = gov.designation2025.data[k]; return [k, d.total, ...DESIG.flatMap((_, i) => [d.areas[i], d.shares[i]])]; }),
  } : undefined;

  // ---------- protected & management trend (numeric time axis, 1990-2025)
  const PROT_TREND_H = 330;
  const protTrendOption = useMemo(() => {
    if (!gov) return {};
    const p = pickGroup(gov.protected.trend, focusKey);
    const m = pickGroup(gov.managementPlans.trend, focusKey);
    const seriesDefs = [
      { key: 'protected', name: `${t('governance.protectedSeries')} · ${groupName(focusKey)}`, short: t('governance.protectedSeries'), arr: p.area.map((v: number) => +(v / 1000).toFixed(2)), color: ct.colors.forest },
      { key: 'mgmt', name: `${t('governance.mgmtSeries')} · ${groupName(focusKey)}`, short: t('governance.mgmtSeries'), arr: m.area.map((v: number) => +(v / 1000).toFixed(2)), color: ct.colors.blue },
    ];
    const scale = niceScale(seriesDefs.flatMap((d) => d.arr), { zeroBased: true });
    const gridTop = wide ? 58 : 84;
    const gridBottom = 26;
    const offsets = wide
      ? endLabelOffsets(seriesDefs.map((d) => ({ key: d.key, value: d.arr[d.arr.length - 1] })), scale.min, scale.max, gridTop, PROT_TREND_H - gridTop - gridBottom, 14)
      : {};
    return {
      grid: { left: wide ? 54 : 46, right: wide ? 156 : 12, top: gridTop, bottom: gridBottom, containLabel: false },
      legend: { top: 0, left: 0, right: 0, ...ct.legend },
      tooltip: {
        ...ct.tooltip, trigger: 'axis',
        axisPointer: { type: 'line', lineStyle: { color: ct.line, width: 1 } },
        valueFormatter: (v: any) => `${fmtNum(v, lang, 2)} ${lang === 'ru' ? 'млн га' : 'M ha'}`,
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
      series: seriesDefs.map((d) => {
        const finalVal = d.arr[d.arr.length - 1];
        return {
          name: d.name, type: 'line',
          data: FRA_YEARS.map((y, i) => [y, d.arr[i]]),
          smooth: false, symbol: 'circle', symbolSize: 6, showSymbol: true,
          lineStyle: { width: 2.6, color: d.color }, itemStyle: { color: d.color },
          emphasis: { focus: 'series' },
          endLabel: wide ? {
            show: true, distance: 6, offset: [0, offsets[d.key] || 0], color: d.color, fontSize: 10.5, fontWeight: 600,
            formatter: () => `${d.key === 'protected' ? (lang === 'ru' ? 'ООПТ' : 'Protected') : (lang === 'ru' ? 'Планы' : 'Plans')} ${fmtNum(finalVal, lang, 1)}`,
          } : { show: false },
        };
      }),
    };
  }, [gov, focusKey, lang, ct, t, groupName, wide]);

  const protY = gov ? pickGroup(gov.protected.y2025, focusKey) : null;
  const mngtY = gov ? pickGroup(gov.managementPlans.y2025, focusKey) : null;
  const protCsv = gov ? {
    filename: `fra2025_protected_management_trend_${lang}`,
    headers: ['year', 'protected_1000ha', 'management_plans_1000ha'],
    rows: FRA_YEARS.map((y, i) => [y, pickGroup(gov.protected.trend, focusKey).area[i], pickGroup(gov.managementPlans.trend, focusKey).area[i]]),
  } : undefined;

  // ---------- restoration
  const rest = gov?.restoration;
  const restRows = rest ? [...REG6.map((r) => ({ key: r, ...rest.byRegion[r] })), { key: 'World', ...rest.world }] : [];

  // ---------- ownership 2020
  const ownOption = useMemo(() => {
    if (!gov) return {};
    const rows = rowsWithWorld;
    const keys = ['publicPct', 'privatePct', 'otherPct'];
    const names = [t('governance.ownPublic'), t('governance.ownPrivate'), t('governance.ownOther')];
    const colors = ['#1e4d3b', '#4f7c8a', '#b8c0b9'];
    return {
      grid: { left: 8, right: 14, top: wide ? 40 : 64, bottom: 4, containLabel: true },
      legend: { top: 0, left: 0, right: 0, ...ct.legend },
      tooltip: {
        ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' },
        formatter: (ps: any[]) => {
          const key = [...rows].reverse()[ps[0].dataIndex];
          const d = pickGroup(gov.ownership2020, key);
          const labels = ['public', 'private', 'other'];
          const areas = [d.publicArea, d.privateArea, d.otherArea];
          const pcts = [d.publicPct, d.privatePct, d.otherPct];
          return `<div style="font-weight:600;margin-bottom:3px">${ps[0].name}</div>` + ps.map((p, i) => `${p.marker}${p.seriesName}: <b class="tnum">${fmtNum(p.value, lang, 1)}%</b> · ${fmtNum(areas[i], lang, 0)} ${lang === 'ru' ? 'тыс. га' : 'k ha'}`).join('<br/>');
        },
      },
      xAxis: { type: 'value', max: 100, ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, formatter: '{value}%' } },
      yAxis: { type: 'category', data: [...rows].reverse().map((k) => groupName(k)), ...ct.axis, axisLabel: { color: ct.ink, fontSize: 11, width: 120, overflow: 'truncate' }, splitLine: { show: false } },
      series: keys.map((k, i) => ({
        name: names[i], type: 'bar', stack: 'own', barMaxWidth: 22,
        data: [...rows].reverse().map((key) => pickGroup(gov.ownership2020, key)?.[k] ?? 0),
        itemStyle: { color: colors[i], borderColor: ct.card, borderWidth: 0.6 },
        label: { show: true, position: 'inside', color: i === 2 ? ct.ink : '#fff', fontSize: 9.5, formatter: (p: any) => (p.value >= 8 ? `${fmtNum(p.value, lang, 0)}%` : '') },
      })),
    };
  }, [gov, rowsWithWorld, lang, ct, t, groupName, wide]);

  const ownCsv = gov ? {
    filename: `fra2025_ownership_2020_${lang}`,
    headers: ['group', 'public_1000ha', 'public_pct', 'private_1000ha', 'private_pct', 'other_1000ha', 'other_pct'],
    rows: rowsWithWorld.map((k) => { const d = pickGroup(gov.ownership2020, k); return [k, d.publicArea, d.publicPct, d.privateArea, d.privatePct, d.otherArea, d.otherPct]; }),
  } : undefined;

  // ---------- private types
  const privOption = useMemo(() => {
    if (!gov) return {};
    const rows = [...REG6].reverse();
    const keys = ['individuals', 'business', 'indigenous'];
    const names = [t('governance.privateTypes.individuals'), t('governance.privateTypes.business'), t('governance.privateTypes.indigenous')];
    const colors = ['#5f8d73', '#4f7c8a', '#d9a94e'];
    return {
      grid: { left: 8, right: 14, top: wide ? 44 : 66, bottom: 4, containLabel: true },
      legend: { top: 0, left: 0, right: 0, ...ct.legend },
      tooltip: { ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: any) => `${fmtNum(v, lang, 1)}%` },
      xAxis: { type: 'value', max: 100, ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, formatter: '{value}%' } },
      yAxis: { type: 'category', data: rows.map((r) => groupName(r)), ...ct.axis, axisLabel: { color: ct.ink, fontSize: 11, width: 120, overflow: 'truncate' }, splitLine: { show: false } },
      series: keys.map((k, i) => ({
        name: names[i], type: 'bar', stack: 'priv', barMaxWidth: 20,
        data: rows.map((r) => gov.privateTypes2020.byRegion[r]?.[k]?.pct ?? 0),
        itemStyle: { color: colors[i], borderColor: ct.card, borderWidth: 0.6 },
      })),
    };
  }, [gov, lang, ct, t, groupName, wide]);

  const privCsv = gov ? {
    filename: `fra2025_private_forest_types_2020_${lang}`,
    headers: ['region', 'countries', 'availability_pct', 'individuals_1000ha', 'individuals_pct', 'business_1000ha', 'business_pct', 'indigenous_1000ha', 'indigenous_pct'],
    rows: [...REG6, 'World'].map((r) => { const d = r === 'World' ? gov.privateTypes2020.world : gov.privateTypes2020.byRegion[r]; return [r, d.countries, d.availability, d.individuals.area, d.individuals.pct, d.business.area, d.business.pct, d.indigenous.area, d.indigenous.pct]; }),
  } : undefined;

  // ---------- management rights trend by selected year
  const rightsOption = useMemo(() => {
    if (!gov) return {};
    const yi = YEARS_R.indexOf(Number(rightsYear));
    const keys = ['publicAdmin', 'business', 'indigenous', 'other', 'unknown'];
    const colors = ['#1e4d3b', '#4f7c8a', '#d9a94e', '#8a6a8f', '#b8c0b9'];
    const rows = [...REG6].reverse();
    const labels = keys.map((k) => t(`governance.rights.${k}`));
    return {
      grid: { left: 8, right: 14, top: 38, bottom: 4, containLabel: true },
      legend: { top: 0, left: 0, right: 0, ...ct.legend },
      tooltip: { ...ct.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: any) => `${fmtNum(v, lang, 1)}%` },
      xAxis: { type: 'value', max: 100, ...ct.axis, axisLabel: { color: ct.muted, fontSize: 10, formatter: '{value}%' } },
      yAxis: { type: 'category', data: rows.map((r) => groupName(r)), ...ct.axis, axisLabel: { color: ct.ink, fontSize: 11, width: 120, overflow: 'truncate' }, splitLine: { show: false } },
      series: keys.map((k, i) => ({
        name: labels[i], type: 'bar', stack: 'rights', barMaxWidth: 20,
        data: rows.map((r) => gov.rightsTrend.byRegion[r]?.[yi]?.[i] ?? 0),
        itemStyle: { color: colors[i], borderColor: ct.card, borderWidth: 0.6 },
        label: { show: true, position: 'inside', color: i >= 3 ? ct.ink : '#fff', fontSize: 9, formatter: (p: any) => (p.value >= 12 ? `${fmtNum(p.value, lang, 0)}%` : '') },
      })),
    };
  }, [gov, rightsYear, lang, ct, t, groupName, wide]);

  const rightsCsv = gov ? {
    filename: `fra2025_management_rights_${rightsYear}_${lang}`,
    headers: ['region', 'publicAdmin_pct', 'business_pct', 'indigenous_pct', 'other_pct', 'unknown_pct'],
    rows: [...REG6, 'World'].map((r) => { const v = r === 'World' ? gov.rightsTrend.world : gov.rightsTrend.byRegion[r]; return [r, ...v[YEARS_R.indexOf(Number(rightsYear))]]; }),
  } : undefined;

  if (error) return <div className="card p-6 text-terra" role="alert">{error}</div>;
  if (loading || !gov) return <div className="card p-6 text-muted">{t('app.loading')}</div>;

  const tg = gov.europeExclRussia;

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      {exclRu && (
        <section className="card p-4 sm:p-5 border-terra/40 bg-terra/[0.04]">
          <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-5">
            <div className="md:max-w-xs">
              <h3 className="text-[15px] font-semibold flex items-center gap-2"><Scale size={16} className="text-terra" /> {t('governance.toggleTitle')}</h3>
              <p className="mt-1 text-[12px] text-muted leading-snug">{t('governance.toggleText')}</p>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 flex-1">
              {(['primaryShare', 'plantedShare', 'productionShare', 'privateShare'] as const).map((k) => (
                <div key={k} className="rounded-xl bg-card border border-line px-3 py-2.5">
                  <div className="text-[10.5px] uppercase tracking-wide text-muted leading-tight">{t(`governance.toggle${k[0].toUpperCase()}${k.slice(1).replace('Share', '')}`)}</div>
                  <div className="tnum mt-1.5 flex items-baseline gap-1.5 flex-wrap">
                    <span className="text-[13px] text-muted line-through decoration-muted/60">{fmtNum(tg[k].incl, lang, 1)}%</span>
                    <span className="text-muted">→</span>
                    <span className="text-[19px] font-semibold text-terra">{fmtNum(tg[k].excl, lang, 1)}%</span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-muted">
                    {t('governance.exclRu')}
                    {(k === 'primaryShare' || k === 'plantedShare') && <span> · {t('governance.toggleBaseShort')}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <p data-testid="toggle-base-note" className="mt-3 pt-2.5 border-t border-terra/20 text-[11.5px] leading-snug text-muted">{t('governance.toggleBaseNote')}</p>
        </section>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
        <ChartCard
          className="xl:col-span-7"
          title={t('governance.desigTitle')}
          subtitle={exclRu ? `${t('governance.desigSub')} · ${t('governance.exclRu')}` : t('governance.desigSub')}
          source="Tables 56, 59, 62, 65, 68, pp. 71–82"
          option={designOption}
          height={360}
          csv={designCsv}
          note={t('governance.desigNote')}
        />
        <section className="xl:col-span-5 card p-4 sm:p-5 flex flex-col">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[15px] sm:text-base font-semibold">{t('governance.restorationTitle')}</h3>
              <p className="mt-0.5 text-[12.5px] text-muted leading-snug">{t('governance.restorationSub')}</p>
            </div>
            <button
              type="button" onClick={() => downloadCsv(`fra2025_restoration_${lang}`, ['group', 'committed_1000ha', 'restored_1000ha', 'pct'], restRows.map((r) => [r.key, r.committed, r.restored, r.pct]))}
              className="no-print inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-[11px] text-ink/80 hover:bg-soft shrink-0" title="CSV"
            ><Download size={12} /> CSV</button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-soft border border-line p-3.5">
              <div className="text-[11px] uppercase tracking-wide text-muted">{t('governance.restorationCommitted')}</div>
              <div className="tnum mt-1 text-[24px] font-semibold leading-none">{fmtNum(rest.world.committed, lang, 0)}</div>
              <div className="text-[11px] text-muted mt-1">{lang === 'ru' ? 'тыс. га' : 'k ha'}</div>
            </div>
            <div className="rounded-xl bg-forest/10 border border-forest/25 p-3.5">
              <div className="text-[11px] uppercase tracking-wide text-muted">{t('governance.restorationRestored')}</div>
              <div className="tnum mt-1 text-[24px] font-semibold leading-none text-forest">{fmtNum(rest.world.restored, lang, 0)}</div>
              <div className="text-[11px] text-muted mt-1">{lang === 'ru' ? 'тыс. га' : 'k ha'} · {fmtNum(rest.world.pct, lang, 1)}% {t('governance.restorationPct')}</div>
            </div>
          </div>
          <div className="mt-4 space-y-2.5 flex-1">
            {restRows.map((r: any) => (
              <div key={r.key}>
                <div className="flex items-baseline justify-between gap-2 text-[11.5px]">
                  <span className={r.key === 'World' ? 'font-semibold' : 'text-ink/90'}>{groupName(r.key)}</span>
                  <span className="tnum text-muted">{fmtNum(r.restored, lang, 0)} / {fmtNum(r.committed, lang, 0)} · <b className="text-ink">{fmtNum(r.pct, lang, 1)}%</b></span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-soft overflow-hidden border border-line/60">
                  <div className="h-full rounded-full bg-forest" style={{ width: `${Math.min(100, r.pct)}%` }} />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-snug text-muted">{t('governance.restorationNote')}</p>
        </section>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
        <ChartCard
          className="xl:col-span-7"
          title={t('governance.trendTitle')}
          subtitle={t('governance.trendSub', { focus: groupName(focusKey) })}
          source="Tables 73, 75, pp. 87–89"
          coverage={gov.coverage.managementPlans}
          option={protTrendOption}
          height={330}
          csv={protCsv}
          footer={(
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              <div className="rounded-lg bg-soft border border-line px-3 py-2 flex items-center gap-2.5">
                <ShieldCheck size={18} className="text-forest shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10.5px] uppercase tracking-wide text-muted leading-tight">{t('governance.protected2025')} · {groupName(focusKey)}</div>
                  <div className="tnum text-[14px] font-semibold leading-tight">{fmtNum(protY.area, lang, 0)} <span className="text-[11px] font-normal text-muted">{lang === 'ru' ? 'тыс. га' : 'k ha'} · {fmtNum(protY.pct, lang, 1)}%</span></div>
                </div>
              </div>
              <div className="rounded-lg bg-soft border border-line px-3 py-2 flex items-center gap-2.5">
                <Trees size={18} className="text-blue shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10.5px] uppercase tracking-wide text-muted leading-tight">{t('governance.mgmt2025')} · {groupName(focusKey)}</div>
                  <div className="tnum text-[14px] font-semibold leading-tight">{fmtNum(mngtY.area, lang, 0)} <span className="text-[11px] font-normal text-muted">{lang === 'ru' ? 'тыс. га' : 'k ha'} · {fmtNum(mngtY.pct, lang, 1)}%</span></div>
                </div>
              </div>
            </div>
          )}
        />
        <ChartCard
          className="xl:col-span-5"
          title={t('governance.ownershipTitle')}
          subtitle={exclRu ? `${t('governance.ownershipSub')} · ${t('governance.exclRu')}` : t('governance.ownershipSub')}
          source="Table 77, p. 94"
          option={ownOption}
          height={330}
          csv={ownCsv}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
        <ChartCard
          className="xl:col-span-5"
          title={t('governance.privateTypesTitle')}
          subtitle={t('governance.privateTypesSub')}
          source="Table 79, p. 96"
          coverage={gov.coverage.privateTypes}
          option={privOption}
          height={320}
          csv={privCsv}
          note={t('governance.coverageOwnership')}
        />
        <ChartCard
          className="xl:col-span-7"
          title={t('governance.rightsTrendTitle')}
          subtitle={t('governance.rightsTrendSub')}
          source="Tables 80; FRA 2025 country data (4b)"
          coverage={gov.coverage.managementRights}
          option={rightsOption}
          height={320}
          csv={rightsCsv}
          controls={<Segmented options={YEARS_R.map((y) => ({ value: String(y), label: String(y) }))} value={rightsYear} onChange={setRightsYear} ariaLabel={t('governance.rightsTrendTitle')} />}
          note={t('governance.trendOwnershipRightsNote')}
        />
      </div>
    </div>
  );
}
