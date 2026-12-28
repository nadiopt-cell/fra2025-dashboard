import React from 'react';
import { Info } from 'lucide-react';
import { useI18n } from '../i18n';
import type { Coverage } from '../lib/types';

export function coverageText(c: Coverage, t: (k: string, p?: any) => string): string {
  const parts: string[] = [t('common.coverageBadge') + ':'];
  parts.push(`${c.countries} ${t('common.countries')}`);
  if (c.share_of_forest_pct !== null && c.share_of_forest_pct !== undefined) {
    parts.push(`${c.share_of_forest_pct}%`);
  }
  return parts.join(' ');
}

export default function CoverageBadge({ coverage, compact = false }: { coverage?: Coverage | null; compact?: boolean }) {
  const { t } = useI18n();
  if (!coverage) return null;
  const share = coverage.share_of_forest_pct;
  const low = share !== null && share !== undefined && share < 95;
  const title = [
    `${t('common.coverageBadge')}: ${coverage.countries} ${t('common.countries')}`,
    share !== null && share !== undefined ? `${share}%` : null,
    coverage.ref_year ? `${t('common.refYear')}: ${coverage.ref_year}` : null,
    coverage.source_table ? `${t('common.source')}: ${coverage.source_table}` : null,
    coverage.note ? coverage.note : null,
  ].filter(Boolean).join(' · ');
  return (
    <span
      title={title}
      data-testid="coverage-badge"
      data-low={low ? 'true' : 'false'}
      className={[
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] leading-4 tnum whitespace-nowrap',
        low
          ? 'border-terra/40 bg-terra/10 text-terra font-medium'
          : 'border-line bg-soft text-muted',
      ].join(' ')}
    >
      <Info size={11} strokeWidth={2.2} />
      {compact
        ? `${coverage.countries} · ${share !== null && share !== undefined ? `${share}%` : '—'}`
        : `${t('common.coverageBadge')}: ${coverage.countries} ${t('common.countries')}${share !== null && share !== undefined ? ` · ${share}%` : ''}`}
    </span>
  );
}
