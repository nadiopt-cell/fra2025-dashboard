import { fmtNum, fmtSigned } from './format';
import type { Lang } from './types';

/** Build the 6 headline KPI cards from overview.json data. */
export function kpis(ov: any, lang: Lang, t: (k: string, p?: any) => string) {
  const get = (id: string) => ov.kpi.find((k: any) => k.id === id);
  const a = get('forestArea');
  const s = get('forestShare');
  const n = get('netChange');
  const p = get('primary');
  const c = get('carbon');
  const pr = get('protected');
  const bn = lang === 'ru' ? 'млрд га' : 'bn ha';
  const mha = lang === 'ru' ? 'млн га' : 'M ha';
  const mhaYr = lang === 'ru' ? 'млн га/год' : 'M ha/yr';
  const bnT = lang === 'ru' ? 'млрд т' : 'Gt';
  return [
    // a.value is stored in 1 000 ha: 4 140 217 thousand ha = 4 140 million ha = 4.14 billion ha
    { id: 'forestArea', label: t('kpi.forestArea.label'), value: fmtNum(a.value / 1_000_000, lang, 2), unit: bn, sub: t('kpi.forestArea.sub', { mlnHa: fmtNum(a.value / 1000, lang, 0) }), source: `${a.source_table}, p. ${a.page}`, icon: '🌳', tone: 'default' as const },
    { id: 'forestShare', label: t('kpi.forestShare.label'), value: `${fmtNum(s.value, lang, 0)}%`, sub: t('kpi.forestShare.sub'), source: `${s.source_table}, p. ${s.page}`, tone: 'forest' as const },
    { id: 'netChange', label: t('kpi.netChange.label'), value: fmtSigned(n.value / 1000, lang, 2), unit: mhaYr, sub: t('kpi.netChange.sub'), source: `${n.source_table}, p. ${n.page}`, tone: 'terra' as const },
    { id: 'primary', label: t('kpi.primary.label'), value: fmtNum(p.value / 1000, lang, 2), unit: mha, sub: t('kpi.primary.sub', { share: fmtNum(p.share_of_forest, lang, 1) }), source: `${p.source_table}, p. ${p.page}`, tone: 'default' as const },
    { id: 'carbon', label: t('kpi.carbon.label'), value: fmtNum(c.value / 1000, lang, 2), unit: bnT, sub: t('kpi.carbon.sub', { perHa: fmtNum(c.per_ha, lang, 0) }), source: `${c.source_table}, p. ${c.page}`, tone: 'forest' as const },
    { id: 'protected', label: t('kpi.protected.label'), value: fmtNum(pr.value / 1000, lang, 2), unit: mha, sub: t('kpi.protected.sub', { share: fmtNum(pr.share_of_forest, lang, 1) }), source: `${pr.source_table}, p. ${pr.page}`, tone: 'blue' as const },
  ];
}
