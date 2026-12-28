import React, { useCallback, useRef } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import EChart from './EChart';
import CoverageBadge from './CoverageBadge';
import { useI18n } from '../i18n';
import { useChartTheme } from '../lib/chartTheme';
import { downloadCsv, downloadPng } from '../lib/export';
import type { Coverage } from '../lib/types';

export interface CsvPayload {
  filename: string;
  headers: string[];
  rows: (string | number | null | undefined)[][];
}

interface Props {
  title: string;
  subtitle?: string;
  source: string;
  page?: number | string;
  coverage?: Coverage | Coverage[] | null;
  option: any;
  height?: number;
  controls?: React.ReactNode;
  footer?: React.ReactNode;
  note?: string;
  csv?: CsvPayload;
  className?: string;
  exportTitle?: string;
}

export default function ChartCard({
  title, subtitle, source, page, coverage, option, height = 320, controls, footer, note, csv, className = '', exportTitle,
}: Props) {
  const { t, lang } = useI18n();
  const ct = useChartTheme();
  const instRef = useRef<any>(null);
  const onInit = useCallback((inst: any) => { instRef.current = inst; }, []);
  const covs: Coverage[] = coverage ? (Array.isArray(coverage) ? coverage : [coverage]) : [];
  const sourceFull = `${t('common.source')}: FAO FRA 2025 · ${source}${page ? `, p. ${page}` : ''}`;

  const handlePng = () => {
    downloadPng(instRef.current, {
      title, subtitle: subtitle ? subtitle.replace(/<[^>]+>/g, '') : undefined,
      source: `Source: FAO FRA 2025 · ${source}${page ? `, p. ${page}` : ''}`,
      filename: exportTitle || title, dark: ct.dark,
    });
  };
  const handleCsv = () => {
    if (!csv) return;
    downloadCsv(csv.filename, csv.headers, csv.rows);
  };

  return (
    <section className={`card p-4 sm:p-5 flex flex-col min-w-0 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-[260px]">
          <h3 className="text-[15px] sm:text-base font-semibold leading-snug text-ink">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs sm:text-[13px] text-muted leading-snug" dangerouslySetInnerHTML={{ __html: subtitle }} />}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0 max-w-full no-print">{controls}</div>
      </div>
      {covs.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {covs.map((c, i) => <CoverageBadge key={`${c.source_table || 'c'}-${i}`} coverage={c} />)}
        </div>
      )}
      <div className="mt-2 flex-1 min-w-0">
        <EChart option={option} height={height} onInit={onInit} ariaLabel={title} />
      </div>
      {footer}
      {note && <p className="mt-2 text-[11.5px] leading-snug text-muted">{note}</p>}
      <div className="mt-3 pt-2.5 border-t border-line flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
        <span className="leading-snug">{sourceFull}</span>
        <span className="flex items-center gap-1 no-print">
          <button type="button" onClick={handlePng} className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 hover:bg-soft text-ink/80" title={t('common.png')}>
            <Download size={12} /> {t('common.png')}
          </button>
          {csv && (
            <button type="button" onClick={handleCsv} className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 hover:bg-soft text-ink/80" title={t('common.csv')}>
              <FileSpreadsheet size={12} /> {t('common.csv')}
            </button>
          )}
        </span>
      </div>
    </section>
  );
}
