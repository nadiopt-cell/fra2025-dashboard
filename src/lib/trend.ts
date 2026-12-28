import type { Lang } from './types';

/** Reference years of the FRA 2025 time series. */
export const FRA_YEARS = [1990, 2000, 2010, 2015, 2020, 2025];

export interface AxisScale { min: number; max: number; interval: number; }

/** "Nice" linear y-axis scale for a set of values (optionally zero-based). */
export function niceScale(values: number[], opts: { zeroBased?: boolean } = {}): AxisScale {
  const vals = values.filter((v) => Number.isFinite(v));
  if (!vals.length) return { min: 0, max: 1, interval: 0.5 };
  const dmin = Math.min(...vals);
  const dmax = Math.max(...vals);
  const zero = opts.zeroBased ?? (dmin <= 0 || (dmax > 0 ? dmin / dmax < 0.35 : false));
  let lo = zero ? Math.min(0, dmin) : dmin;
  let hi = dmax;
  if (hi === lo) hi = lo + (Math.abs(lo) > 0 ? Math.abs(lo) * 0.1 : 1);
  if (!zero) {
    const pad = (hi - lo) * 0.12;
    lo -= pad;
    hi += pad;
  }
  const rawStep = (hi - lo) / 5;
  const mag = Math.pow(10, Math.floor(Math.log10(Math.max(rawStep, 1e-9))));
  const norm = rawStep / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const nmin = zero ? 0 : Math.floor(lo / step) * step;
  const nmax = Math.ceil(hi / step) * step;
  return { min: +nmin.toPrecision(8), max: +nmax.toPrecision(8), interval: +step.toPrecision(8) };
}

/**
 * Collision-free vertical offsets (px) for right-side end labels.
 * Each label would sit at the y of its final value; labels closer than minGap
 * are pushed apart symmetrically and kept inside [plotTop, plotTop + plotHeight].
 */
export function endLabelOffsets(
  items: { key: string; value: number }[], axisMin: number, axisMax: number, plotTop: number, plotHeight: number, minGap = 14,
): Record<string, number> {
  const n = items.length;
  if (!n) return {};
  const span = axisMax - axisMin || 1;
  const pts = items.map((it) => ({ ...it, py: plotTop + (1 - (it.value - axisMin) / span) * plotHeight }));
  const order = [...pts].sort((a, b) => a.py - b.py);
  const ys = order.map((p) => p.py);
  // forward pass: push down when too close
  for (let i = 1; i < n; i++) if (ys[i] - ys[i - 1] < minGap) ys[i] = ys[i - 1] + minGap;
  // if the last label leaves the plot, shift the whole group up (never above plotTop)
  const bottom = plotTop + plotHeight;
  if (ys[n - 1] > bottom) {
    const shift = ys[n - 1] - bottom;
    for (let i = 0; i < n; i++) ys[i] -= shift;
    if (ys[0] < plotTop) {
      const up = plotTop - ys[0];
      for (let i = 0; i < n; i++) ys[i] += up;
    }
  }
  const offsets: Record<string, number> = {};
  order.forEach((p, i) => { offsets[p.key] = Math.round((ys[i] - p.py) * 10) / 10; });
  return offsets;
}

/** Short region/subregion labels for line-end labels (RU/EN). */
const SHORT_NAMES: Record<string, { ru: string; en: string }> = {
  'World': { ru: 'Мир', en: 'World' },
  'Africa': { ru: 'Африка', en: 'Africa' },
  'Asia': { ru: 'Азия', en: 'Asia' },
  'Europe': { ru: 'Европа', en: 'Europe' },
  'North and Central America': { ru: 'Сев. и Центр. Америка', en: 'N. & C. America' },
  'Oceania': { ru: 'Океания', en: 'Oceania' },
  'South America': { ru: 'Юж. Америка', en: 'S. America' },
  'Eastern and Southern Africa': { ru: 'Вост. и Юж. Африка', en: 'E. & S. Africa' },
  'Northern Africa': { ru: 'Северная Африка', en: 'North Africa' },
  'Western and Central Africa': { ru: 'Зап. и Центр. Африка', en: 'W. & C. Africa' },
  'East Asia': { ru: 'Восточная Азия', en: 'East Asia' },
  'South and Southeast Asia': { ru: 'Юж. и Юго-Вост. Азия', en: 'S. & SE Asia' },
  'Western and Central Asia': { ru: 'Зап. и Центр. Азия', en: 'W. & C. Asia' },
  'Caribbean': { ru: 'Карибы', en: 'Caribbean' },
  'Central America': { ru: 'Центр. Америка', en: 'C. America' },
  'North America': { ru: 'Северная Америка', en: 'North America' },
  'Europe_excl_RU': { ru: 'Европа без РФ', en: 'Europe excl. RF' },
};

export function shortGroupName(key: string, lang: Lang): string {
  const s = SHORT_NAMES[key];
  if (!s) return key;
  return lang === 'ru' ? s.ru : s.en;
}
