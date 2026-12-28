import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, BookOpen, Database, Download, ExternalLink, FileJson, Scale as ScaleIcon, Search, ShieldAlert } from 'lucide-react';
import { useI18n } from '../i18n';
import { useJson } from '../lib/useJson';
import CoverageBadge from '../components/CoverageBadge';
import { fmtNum, fmtSigned } from '../lib/format';
import { downloadCsv } from '../lib/export';

const GROUP_ORDER = ['extent', 'characteristics', 'carbon', 'governance', 'disturbances'];

export default function MethodologyView() {
  const { t, lang } = useI18n();
  const { data, loading, error } = useJson<any>(['metadata.json', 'tables.json']);
  const [tableId, setTableId] = useState<string>('');
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<string>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const meta = data?.['metadata.json'];
  const tables: any[] = data?.['tables.json']?.tables || [];
  const active = tables.find((x) => x.id === tableId) || tables[0];

  const cols = active?.columns || [];
  const rows = useMemo(() => {
    if (!active) return [];
    const q = query.trim().toLowerCase();
    let r = active.rows.map((row: any, i: number) => ({ ...row, __i: i }));
    if (q) {
      r = r.filter((row: any) => cols.some((c: any) => String(row[c.key] ?? '').toLowerCase().includes(q) || String(row[lang === 'ru' ? 'group_ru' : 'group_en'] ?? '').toLowerCase().includes(q)));
    }
    if (sortKey) {
      const col = cols.find((c: any) => c.key === sortKey);
      r = [...r].sort((a: any, b: any) => {
        const va = a[sortKey], vb = b[sortKey];
        if (va === null || va === undefined || va === '') return 1;
        if (vb === null || vb === undefined || vb === '') return -1;
        if (col?.format === 'num' || col?.format === 'int') return sortDir === 'asc' ? Number(va) - Number(vb) : Number(vb) - Number(va);
        return sortDir === 'asc' ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
      });
    }
    return r;
  }, [active, query, sortKey, sortDir, cols, lang]);

  if (error) return <div className="card p-6 text-terra" role="alert">{error}</div>;
  if (loading || !meta || !active) return <div className="card p-6 text-muted">{t('app.loading')}</div>;

  const covRows = [...meta.coverage].sort((a: any, b: any) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || String(a.id).localeCompare(String(b.id)));

  const toggleSort = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(key); setSortDir('asc'); }
  };

  const cellText = (col: any, v: any): string => {
    if (v === null || v === undefined) return '—';
    if (v === 'ns') return t('common.ns');
    if (col.format === 'num') {
      const n = Number(v);
      if (!Number.isFinite(n)) return String(v);
      if (col.key.startsWith('p') && /^p\d$/.test(col.key) && active.id === 'table6_net_change') return fmtSigned(n, lang, n % 1 === 0 ? 0 : 1);
      if ((col.key.endsWith('Pct') || col.key.includes('pct') || col.key === 'pct') && active.id.includes('ownership')) return `${fmtNum(n, lang, 0)}%`;
      return fmtNum(n, lang, Math.abs(n) >= 100 || Number.isInteger(n) ? 0 : 1);
    }
    if (col.format === 'int') return fmtNum(Number(v), lang, 0);
    return String(v);
  };

  const activeTitle = lang === 'ru' ? active.title_ru : active.title_en;
  const tableCsv = () => {
    const headers = cols.map((c: any) => (lang === 'ru' ? c.label_ru : c.label_en) + (c.unit ? `, ${c.unit}` : ''));
    const dataRows = rows.map((r: any) => cols.map((c: any) => r[c.key]));
    downloadCsv(`FRA2025_${active.id}_${lang}`, headers, dataRows);
  };

  const cards = [
    { icon: <Database size={18} />, title: t('methodology.sourceTitle'), text: t('methodology.sourceText'), links: [
      { href: 'https://doi.org/10.4060/cd6709en', label: 'DOI: 10.4060/cd6709en' },
      { href: 'https://www.fao.org/forest-resources-assessment', label: 'fao.org/forest-resources-assessment' },
      { href: 'https://fra-data.fao.org/', label: 'fra-data.fao.org' },
    ] },
    { icon: <ScaleIcon size={18} />, title: t('methodology.licenseTitle'), text: t('methodology.licenseText'), links: [
      { href: 'https://creativecommons.org/licenses/by/4.0/', label: 'CC BY 4.0' },
    ] },
    { icon: <BookOpen size={18} />, title: t('methodology.certificateTitle'), text: t('methodology.certificateText'), links: [
      { href: 'https://elearning.fao.org/admin/tool/certificate/index.php?code=2868931947NV', label: t('methodology.certLabel') },
    ] },
    { icon: <ShieldAlert size={18} />, title: t('methodology.disclaimerTitle'), text: t('methodology.disclaimerText'), links: [] },
  ];

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <section className="card p-5">
        <div className="flex items-start gap-3">
          <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest/10 text-forest"><FileJson size={20} /></div>
          <div>
            <h2 className="text-lg font-semibold">{t('methodology.introTitle')}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink/90 max-w-5xl">{t('methodology.introText')}</p>
            <p className="mt-2 text-[12px] leading-relaxed text-muted max-w-5xl">{t('methodology.dataText')}</p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {cards.map((c) => (
            <div key={c.title} className="rounded-xl border border-line bg-soft/50 p-4">
              <div className="flex items-center gap-2 font-semibold text-[14px]"><span className="text-forest">{c.icon}</span>{c.title}</div>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{c.text}</p>
              {c.links.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px]">
                  {c.links.map((l) => <a key={l.href} className="text-forest font-medium hover:underline inline-flex items-center gap-1" href={l.href} target="_blank" rel="noreferrer">{l.label} <ExternalLink size={11} /></a>)}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="card p-4 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-semibold">{t('methodology.coverageTitle')}</h2>
            <p className="mt-0.5 text-[12.5px] text-muted max-w-3xl leading-snug">{t('methodology.coverageSub')}</p>
          </div>
        </div>
        <div className="mt-3 overflow-x-auto scroll-thin">
          <table className="tbl w-full min-w-[760px] text-[12.5px]">
            <thead>
              <tr className="text-left border-b border-line">
                <th className="py-2 pr-3">{t('methodology.coverageGroup')}</th>
                <th className="py-2 pr-3">{t('methodology.coverageVariable')}</th>
                <th className="py-2 pr-3 text-right">{t('methodology.coverageCountries')}</th>
                <th className="py-2 pr-3 w-[30%]">{t('methodology.coverageShare')}</th>
                <th className="py-2 pr-3">{t('methodology.coverageYear')}</th>
                <th className="py-2">{t('methodology.coverageSource')}</th>
              </tr>
            </thead>
            <tbody>
              {covRows.map((c: any) => {
                const share = c.share_of_forest_pct;
                const low = share !== null && share < 95;
                return (
                  <tr key={c.id} className="border-b border-line/60 align-middle">
                    <td className="py-1.5 pr-3 text-muted whitespace-nowrap">{t(`methodology.groups.${c.group}`)}</td>
                    <td className="py-1.5 pr-3">{lang === 'ru' ? c.variable_ru : c.variable_en}{c.note_ru && lang === 'ru' ? <span className="text-muted"> *</span> : null}</td>
                    <td className="py-1.5 pr-3 text-right tnum">{c.countries}</td>
                    <td className="py-1.5 pr-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 rounded-full bg-soft overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${Math.min(100, share ?? 0)}%`, background: low ? 'var(--c-terra)' : 'var(--c-sage)' }} />
                        </div>
                        <span className={`tnum w-12 text-right ${low ? 'text-terra font-semibold' : 'text-muted'}`}>{share !== null && share !== undefined ? `${fmtNum(share, lang, 1)}%` : '—'}</span>
                      </div>
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap text-muted">{c.ref_year}</td>
                    <td className="py-1.5 whitespace-nowrap text-muted">{c.source_table}{c.page ? `, p. ${c.page}` : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-semibold">{t('methodology.tablesTitle')}</h2>
            <p className="mt-0.5 text-[12.5px] text-muted">{t('methodology.tablesSub')}</p>
          </div>
          <button type="button" onClick={tableCsv} className="inline-flex items-center gap-1.5 self-start rounded-lg bg-forest px-3 py-1.5 text-[12.5px] font-medium text-white hover:opacity-90">
            <Download size={14} /> {t('methodology.downloadCsv')}
          </button>
        </div>
        <div className="mt-3 grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-4 xl:col-span-3 flex flex-col gap-2">
            <select
              value={active.id}
              onChange={(e) => { setTableId(e.target.value); setQuery(''); setSortKey(''); }}
              className="w-full rounded-lg border border-line bg-card px-2.5 py-2 text-[12.5px]"
              aria-label={t('methodology.tableSelect')}
            >
              {tables.map((x) => <option key={x.id} value={x.id}>{lang === 'ru' ? x.title_ru : x.title_en}</option>)}
            </select>
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('methodology.search')}
                className="w-full rounded-lg border border-line bg-card pl-8 pr-2.5 py-2 text-[12.5px]"
              />
            </div>
            <div className="rounded-lg border border-line bg-soft/60 px-3 py-2 text-[11.5px] text-muted leading-relaxed">
              <div><b className="text-ink">{lang === 'ru' ? 'Таблица' : 'Table'}:</b> {active.source_table}{active.page ? `, p. ${active.page}` : ''}</div>
              <div><b className="text-ink">{t('methodology.unit')}:</b> {active.unit}</div>
              <div><b className="text-ink">{t('common.refYear')}:</b> {active.ref_year}</div>
              <div className="mt-0.5">{t('methodology.rowsCount', { n: rows.length })} · {t('methodology.sortHint')}</div>
              {active.coverage && <div className="mt-1.5"><CoverageBadge coverage={active.coverage} /></div>}
            </div>
            {active.note_ru && lang === 'ru' && <p className="text-[11px] text-muted leading-snug px-1">{active.note_ru}</p>}
          </div>
          <div className="lg:col-span-8 xl:col-span-9 min-w-0">
            <div className="overflow-auto scroll-thin max-h-[440px] rounded-lg border border-line">
              <table className="tbl w-full text-[12px] border-collapse">
                <thead className="sticky top-0 z-10 bg-card">
                  <tr className="border-b border-line">
                    {cols.map((c: any) => (
                      <th key={c.key} className="px-2.5 py-2 text-left whitespace-nowrap bg-card cursor-pointer select-none hover:text-ink" onClick={() => toggleSort(c.key)} title={t('methodology.sortHint')}>
                        <span className="inline-flex items-center gap-1">
                          {lang === 'ru' ? c.label_ru : c.label_en}
                          {sortKey === c.key ? (sortDir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />) : <ArrowUpDown size={11} className="opacity-30" />}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r: any) => (
                    <tr key={r.__i} className="border-b border-line/50">
                      {cols.map((c: any) => {
                        const v = r[c.key];
                        const isText = c.format === 'text';
                        const display = c.key === 'group' ? (lang === 'ru' ? r.group_ru : r.group_en) : c.key === 'country_en' && lang === 'ru' ? (r.country_ru || v) : cellText(c, v);
                        return <td key={c.key} className={`px-2.5 py-1.5 whitespace-nowrap ${isText ? '' : 'tnum text-right'} ${c.key === 'group' ? 'font-medium' : ''}`}>{display}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <section className="card p-4 sm:p-5">
        <h2 className="text-[16px] font-semibold">{t('methodology.glossaryTitle')}</h2>
        <p className="mt-0.5 text-[12.5px] text-muted">{t('methodology.glossarySub')}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {meta.glossary.map((g: any) => (
            <div key={g.term} className="rounded-xl border border-line bg-soft/40 p-3.5">
              <div className="text-[12.5px] font-semibold text-forest">{lang === 'ru' ? g.term_ru : g.term}</div>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">{lang === 'ru' ? g.def_ru : g.def_en}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="card p-5 border-l-4 border-l-sage">
        <h2 className="text-[15px] font-semibold">{t('methodology.citationTitle')}</h2>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink/90">{t('methodology.citationText')}</p>
        <p className="mt-1 text-[11.5px] text-muted">{t('app.footerNote')} · {t('app.footerBuilt')}: {meta.meta.build_date}</p>
      </section>
    </div>
  );
}
