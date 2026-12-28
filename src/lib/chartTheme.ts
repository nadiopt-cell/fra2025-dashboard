import { useI18n } from '../i18n';

/** Palette for ECharts — colorblind-safe, matches the CSS variables of both themes. */
export function useChartTheme() {
  const { theme, lang } = useI18n();
  const dark = theme === 'dark';
  const ink = dark ? '#e9efe9' : '#1f2924';
  const muted = dark ? '#9bb0a2' : '#66736b';
  const line = dark ? '#253a2f' : '#e2e6df';
  const card = dark ? '#15221b' : '#ffffff';
  return {
    dark, lang, ink, muted, line, card,
    forest: '#1e4d3b', sages: ['#1e4d3b', '#3f7459', '#5f8d73', '#8fb39b', '#b7cfbf'],
    colors: {
      forest: '#3f7459', sage: '#8fb39b', lightSage: '#c7dccd',
      terra: '#c86a3d', terraLight: '#e3a07c', sand: '#d9b26f', blue: '#4f7c8a', blueLight: '#8fb5c2',
      plum: '#8a6a8f', gray: '#9aa39c', ink, muted, line, card,
    },
    // categorical palette for regions (colorblind-safe, no red/green pairs)
    // Okabe-Ito colourblind-safe palette: six clearly distinct hues for FAO regions
    regionPalette: ['#009E73', '#E69F00', '#0072B2', '#CC79A7', '#56B4E9', '#D55E00', '#6b6b6b'],
    axis: {
      axisLine: { lineStyle: { color: line } },
      axisTick: { show: false },
      axisLabel: { color: muted, fontSize: 11 },
      splitLine: { lineStyle: { color: line, type: 'dashed' as const, opacity: 0.8 } },
    },
    tooltip: {
      backgroundColor: card,
      borderColor: line,
      borderWidth: 1,
      textStyle: { color: ink, fontSize: 12 },
      extraCssText: 'box-shadow: 0 8px 24px rgba(0,0,0,.14); border-radius: 10px; max-width: 320px; white-space: normal;',
    },
    legend: { textStyle: { color: muted, fontSize: 11 }, inactiveColor: dark ? '#4a5b50' : '#b9c2bb', itemWidth: 12, itemHeight: 8, icon: 'roundRect' },
  };
}

export type ChartTheme = ReturnType<typeof useChartTheme>;
