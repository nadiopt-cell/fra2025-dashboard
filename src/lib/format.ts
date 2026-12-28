import type { Lang } from './types';

const nfCache = new Map<string, Intl.NumberFormat>();

function nf(lang: Lang, min: number, max: number) {
  const key = `${lang}-${min}-${max}`;
  let f = nfCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'en-US', {
      minimumFractionDigits: min,
      maximumFractionDigits: max,
    });
    nfCache.set(key, f);
  }
  return f;
}

export function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function fmtNum(v: unknown, lang: Lang, digits = 0, minDigits = 0): string {
  if (v === 'ns') return lang === 'ru' ? 'н.з.' : 'n.s.';
  if (!isNum(v)) return '—';
  return nf(lang, minDigits, digits).format(v);
}

export function fmtSigned(v: unknown, lang: Lang, digits = 0): string {
  if (!isNum(v)) return '—';
  const s = fmtNum(Math.abs(v), lang, digits);
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${s}`;
}

export function fmtPct(v: unknown, lang: Lang, digits = 1): string {
  if (!isNum(v)) return '—';
  return `${fmtNum(v, lang, digits)}%`;
}

const UNIT_LABELS: Record<string, { ru: string; en: string }> = {
  '1000 ha': { ru: 'тыс. га', en: 'thousand ha' },
  '1000 ha/yr': { ru: 'тыс. га/год', en: 'thousand ha/yr' },
  'million ha': { ru: 'млн га', en: 'million ha' },
  'million ha/yr': { ru: 'млн га/год', en: 'million ha/yr' },
  'million m3': { ru: 'млн м³', en: 'million m³' },
  'million tonnes': { ru: 'млн т', en: 'million t' },
  'million t': { ru: 'млн т', en: 'million t' },
  '%': { ru: '%', en: '%' },
  't/ha': { ru: 'т/га', en: 't/ha' },
  'm3/ha': { ru: 'м³/га', en: 'm³/ha' },
  '': { ru: '', en: '' },
};

export function unitLabel(unit: string | undefined, lang: Lang): string {
  if (!unit) return '';
  return UNIT_LABELS[unit]?.[lang] ?? unit;
}

export function fmtWithUnit(v: unknown, unit: string | undefined, lang: Lang, digits = 0): string {
  const u = unitLabel(unit, lang);
  const n = fmtNum(v, lang, digits);
  return u ? `${n} ${u}` : n;
}

export function countryName(c: { name_ru: string; name_en: string }, lang: Lang): string {
  return lang === 'ru' ? c.name_ru : c.name_en;
}
