import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

interface Props {
  label: string;
  value: string;
  unit?: string;
  sub?: string;
  source?: string;
  tone?: 'default' | 'terra' | 'blue' | 'forest';
  icon?: React.ReactNode;
  trend?: number | null;
  testId?: string;
}

export default function KpiCard({ label, value, unit, sub, source, tone = 'default', icon, trend, testId }: Props) {
  const toneRing: Record<string, string> = {
    default: 'border-l-forest',
    terra: 'border-l-terra',
    blue: 'border-l-blue',
    forest: 'border-l-sage',
  };
  return (
    <div data-testid={testId} className={`card p-4 border-l-4 ${toneRing[tone]} flex flex-col gap-1 min-w-0`}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12px] font-medium uppercase tracking-wide text-muted leading-tight">{label}</span>
        {icon && <span className="text-sage opacity-80">{icon}</span>}
      </div>
      <div className="flex items-baseline gap-1.5 flex-wrap">
        <span className="tnum text-[26px] sm:text-[28px] leading-none font-semibold text-ink">{value}</span>
        {unit && <span className="text-[12.5px] text-muted">{unit}</span>}
        {trend !== undefined && trend !== null && (
          <span className={`tnum inline-flex items-center text-[12px] font-medium ${trend < 0 ? 'text-terra' : trend > 0 ? 'text-blue' : 'text-muted'}`}>
            {trend < 0 ? <ArrowDownRight size={14} /> : trend > 0 ? <ArrowUpRight size={14} /> : <Minus size={14} />}
          </span>
        )}
      </div>
      {sub && <p className="text-[11.5px] leading-snug text-muted">{sub}</p>}
      {source && <p className="mt-auto pt-1 text-[10.5px] text-muted/80">{source}</p>}
    </div>
  );
}
