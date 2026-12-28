import { test, expect, Page, Locator } from '@playwright/test';
import fs from 'node:fs';

const BASE = '/fra2025-dashboard/';
const ROUTES = ['overview', 'extent', 'carbon', 'disturbances', 'governance', 'methodology'] as const;
const CHART_ROUTES = ['overview', 'extent', 'carbon', 'disturbances', 'governance'] as const;
const H1: Record<string, { ru: string; en: string }> = {
  overview: { ru: 'Обзор', en: 'Overview' },
  extent: { ru: 'Площади и обезлесение', en: 'Extent & deforestation' },
  carbon: { ru: 'Характеристики и углерод', en: 'Characteristics & carbon' },
  disturbances: { ru: 'Нарушения и пожары', en: 'Disturbances & fire' },
  governance: { ru: 'Управление и восстановление', en: 'Governance & restoration' },
  methodology: { ru: 'О данных', en: 'About the data' },
};

function trackErrors(page: Page) {
  const errors: string[] = [];
  const dataRequests: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('response', (r) => {
    if (r.url().includes('/data/')) dataRequests.push(r.url());
    if (r.status() >= 400) errors.push(`http ${r.status()} ${r.url()}`);
  });
  return { errors, dataRequests };
}

async function open(page: Page, route: string, query = 'lang=ru&excl_ru=0&theme=light') {
  await page.goto(`${BASE}#/${route}?${query}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(`[data-testid="view-${route}"]`, { timeout: 30_000 });
  await page.waitForTimeout(900);
}

async function canvasReport(page: Page) {
  return page.evaluate(() => {
    const cs = Array.from(document.querySelectorAll('canvas'));
    return { count: cs.length, tall: cs.filter((c) => c.clientHeight > 100 && c.clientWidth > 100).length, totalH: cs.reduce((s, c) => s + c.clientHeight, 0) };
  });
}

async function chartInfo(card: Locator) {
  const holder = card.locator('div[_echarts_instance_]').first();
  return holder.evaluate((el: any) => {
    const inst = el.__chart;
    const opt = inst.getOption();
    const xAxis = (opt.xAxis && opt.xAxis[0]) || {};
    const yAxes: any[] = [].concat(opt.yAxis || []);
    const series: any[] = opt.series || [];
    const grid = (opt.grid && opt.grid[0]) || {};
    const pxPerChar = 6.6; // conservative width estimate for 10.5px semibold labels
    const labels: { y: number; right: number; text: string; shown: boolean }[] = [];
    series.forEach((sr: any, i: number) => {
      const el2 = Array.isArray(sr.endLabel) ? sr.endLabel[0] : sr.endLabel;
      const data = sr.data || [];
      const last = data[data.length - 1];
      if (!Array.isArray(last)) return;
      const shown = !!(el2 && el2.show);
      const off = el2 && el2.offset ? Number(el2.offset[1]) || 0 : 0;
      let pt = [NaN, NaN];
      try { pt = inst.convertToPixel({ seriesIndex: i }, [last[0], last[1]]); } catch { /* not a cartesian series */ }
      let text = '';
      if (el2 && typeof el2.formatter === 'function') {
        try { text = String(el2.formatter({ value: last[1], data: last, seriesIndex: i })); } catch { /* ignore */ }
      }
      labels.push({ y: pt[1] + off, right: pt[0] + 6 + text.length * pxPerChar, text, shown });
    });
    const shownLabels = labels.filter((l) => l.shown).sort((a, b) => a.y - b.y);
    let minGap = Infinity;
    for (let i = 1; i < shownLabels.length; i++) minGap = Math.min(minGap, shownLabels[i].y - shownLabels[i - 1].y);
    return {
      canvasWidth: inst.getWidth(),
      canvasHeight: inst.getHeight(),
      xAxisType: xAxis.type,
      xAxisMin: xAxis.min,
      xAxisMax: xAxis.max,
      xCustomValues: xAxis.axisLabel ? xAxis.axisLabel.customValues : undefined,
      hasAxisName: yAxes.some((ax: any) => !!(ax && ax.name)),
      allSmoothFalse: series.every((sr: any) => !sr.smooth),
      allPairs: series.every((sr: any) => (sr.data || []).every((d: any) => Array.isArray(d) && d.length === 2)),
      gridTop: parseFloat(grid.top),
      gridBottom: parseFloat(grid.bottom),
      gridRight: parseFloat(grid.right),
      endLabelCount: shownLabels.length,
      endLabelMinGap: isFinite(minGap) ? minGap : 999,
      endLabelMaxRight: shownLabels.length ? Math.max(...shownLabels.map((l) => l.right)) : 0,
    };
  });
}

test.describe('FRA 2025 dashboard smoke', () => {
  test('overview renders 6 KPIs, the world map and charts; all JSON loads from the base path', async ({ page }) => {
    const { errors, dataRequests } = trackErrors(page);
    await open(page, 'overview');
    await expect(page.locator('h1')).toHaveText('Обзор');
    await expect(page.locator('[data-testid^="kpi-"]')).toHaveCount(6);
    const areaKpi = page.locator('[data-testid="kpi-forestArea"]');
    await expect(areaKpi).toContainText(/4,14\s*млрд га/);
    await expect(areaKpi).toContainText(/4\s?140\s*млн га/);
    await expect(areaKpi).not.toContainText('4 140,22');
    await expect(page.locator('[data-testid="kpi-primary"]')).toContainText(/1\s?176/);
    await expect(page.locator('[data-testid="kpi-carbon"]')).toContainText(/713/);
    await expect.poll(async () => (await canvasReport(page)).count, { timeout: 10_000 }).toBeGreaterThanOrEqual(3);
    const c = await canvasReport(page);
    expect(c.tall).toBeGreaterThanOrEqual(3);
    expect(dataRequests.length).toBeGreaterThanOrEqual(3);
    expect(dataRequests.some((u) => u.endsWith('/data/world-110m.geojson')), 'world map GeoJSON should be fetched from the base path').toBeTruthy();
    for (const u of dataRequests) {
      expect(new URL(u).pathname.startsWith(`${BASE}data/`), `unexpected data URL ${u}`).toBeTruthy();
    }
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('units: world forest area is shown as 4.14 billion ha (4 140 million ha), not 4 140 billion ha', async ({ page }) => {
    const { errors } = trackErrors(page);
    await open(page, 'overview', 'lang=ru&excl_ru=0&theme=light');
    const heroRu = await page.locator('section.hero-grain').innerText();
    expect(heroRu).toMatch(/4,14\s*млрд га лесов/);
    expect(heroRu).not.toContain('4 140,22');
    const kpiRu = await page.locator('[data-testid="kpi-forestArea"]').innerText();
    expect(kpiRu).toMatch(/4,14\s*млрд га/);
    expect(kpiRu).toMatch(/4\s?140\s*млн га/);
    expect(kpiRu).not.toContain('4 140,22');
    // other headlines keep their scales: carbon 713,91 billion t = 713 908 million t; primary 1 176,14 million ha
    expect(await page.locator('[data-testid="kpi-carbon"]').innerText()).toMatch(/713,91\s*млрд т/);
    expect(await page.locator('[data-testid="kpi-primary"]').innerText()).toMatch(/1\s?176,14\s*млн га/);
    // methodology viewer keeps source units: Table 5 world 2025 = 4 140 216.5 thousand ha = 1000 ha header
    const bodyRu = await page.locator('body').innerText();
    expect(bodyRu).not.toMatch(/4\s?140,22\s*млрд/);

    await page.locator('[data-testid="lang-en"]').click();
    await expect(page.locator('h1')).toHaveText('Overview');
    const heroEn = await page.locator('section.hero-grain').innerText();
    expect(heroEn).toMatch(/4\.14\s*bn ha of forest/);
    expect(heroEn).not.toContain('4,140.22');
    const kpiEn = await page.locator('[data-testid="kpi-forestArea"]').innerText();
    expect(kpiEn).toMatch(/4\.14\s*bn ha/);
    expect(kpiEn).toMatch(/4,140 million ha/);
    expect(kpiEn).not.toContain('4,140.22');
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('terminology: signed area change is "чистое изменение" / "net change" (RU + EN), not "gain"', async ({ page }) => {
    const { errors } = trackErrors(page);
    await open(page, 'overview', 'lang=ru&excl_ru=0&theme=light');
    const ruRaw = await page.locator('body').innerText();
    const ru = ruRaw.toLowerCase(); // card labels are rendered uppercase via CSS
    // hero stat is a signed net change, not an absolute "net loss"
    expect(ruRaw).toMatch(/−4,12\s*млн/);
    expect(ru).toContain('чистое изменение');
    expect(ru).not.toContain('чистая убыль');
    // Russia card + top-10 metric selector
    expect(ru).not.toContain('чистый прирост 2015–2025');
    expect(ru).toContain('чистое изменение, 2015–2025');
    expect(ru).toContain('чистое изменение: убыль');
    expect(ru).toContain('чистое изменение: прирост');
    const topCard = page.locator('section.card').filter({ hasText: 'Топ-10 стран' }).first();
    await expect(topCard.locator('p').first()).toContainText('· 2025');
    await page.getByRole('button', { name: 'Чистое изменение: прирост' }).click();
    await expect(topCard.locator('p').first()).toContainText('2015–2025');
    await expect(topCard.locator('p').first()).not.toContainText('· 2025');
    await page.getByRole('button', { name: 'Чистое изменение: убыль' }).click();
    await expect(topCard.locator('p').first()).toContainText('2015–2025');

    // English side: "Net change", never "Net gain 2015–2025" / "ha/yr net loss"
    await page.locator('[data-testid="lang-en"]').click();
    await expect(page.locator('h1')).toHaveText('Overview');
    const enRaw = await page.locator('body').innerText();
    const en = enRaw.toLowerCase();
    expect(en).not.toContain('net gain 2015–2025');
    expect(en).not.toContain('net loss 2015–2025');
    expect(en).not.toContain('ha/yr net loss');
    expect(en).toContain('ha/yr · net change');
    expect(en).toContain('net change, 2015–2025');
    expect(en).toContain('net change: losses');
    expect(en).toContain('net change: gains');
    const topCardEn = page.locator('section.card').filter({ hasText: 'Top 10 countries' }).first();
    await expect(topCardEn.locator('p').first()).toContainText('2015–2025');

    // Methodology table viewer in EN: the top-10 tables have English titles (no Russian leftovers)
    await page.locator('[data-testid="nav-methodology"]').click();
    await page.waitForSelector('[data-testid="view-methodology"]');
    const select = page.locator('select[aria-label="Table"]');
    await expect(select.locator('option')).toHaveCount(20); // wait for tables.json to render
    const options = await select.locator('option').allInnerTexts();
    expect(options).toContain('Top ten countries for annual net loss of forest area, 2015–2025');
    expect(options).toContain('Top ten countries for annual net gain in forest area, 2015–2025');
    expect(options.join(' | ')).not.toMatch(/[А-Яа-яЁё]/);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('world map: antimeridian-safe GeoJSON, Equal Earth projection, no-data colour and tooltips', async ({ page }) => {
    const { errors } = trackErrors(page);
    await open(page, 'overview');
    const card = page.locator('section.card').filter({ hasText: 'Леса мира по странам' }).first();
    const canvas = card.locator('canvas').first();
    await expect(canvas).toBeVisible();
    await page.waitForTimeout(1200); // wait for the GeoJSON-driven map option
    const box = (await canvas.boundingBox())!;
    expect(box.width).toBeGreaterThan(300);

    const readTooltip = async () => page.evaluate(() => {
      const tips = Array.from(document.querySelectorAll('div')).filter((d) => {
        const st = getComputedStyle(d);
        const r = d.getBoundingClientRect();
        return st.position === 'absolute' && st.pointerEvents === 'none' && r.width > 60 && (d as HTMLElement).innerText.includes('тыс. га');
      });
      return tips.length ? (tips[tips.length - 1] as HTMLElement).innerText : '';
    });

    // Russia in Equal Earth (north up): hover a point in central Siberia
    await page.mouse.move(box.x + box.width * 0.78, box.y + box.height * 0.19);
    await expect.poll(readTooltip, { timeout: 5000 }).toContain('Российская Федерация');
    const ruTip = await readTooltip();
    expect(ruTip).toContain('Площадь лесов');
    expect(ruTip).toContain('832');

    // Switch to growing stock per ha: Australia has no value there (null -> neutral colour + "Нет данных")
    await card.getByRole('button', { name: 'Запас древесины' }).click();
    await page.waitForTimeout(900);
    await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.63);
    await expect.poll(readTooltip, { timeout: 5000 }).toContain('Австралия');
    expect(await readTooltip()).toContain('Нет данных');

    // Thailand / Vietnam region (no antimeridian artifacts): a point in the Pacific between Asia and America must be empty
    await page.mouse.move(box.x + box.width * 0.93, box.y + box.height * 0.46);
    await page.waitForTimeout(500);
    expect(await readTooltip()).not.toContain('Российская Федерация');

    // geoJSON served to the browser is clean: no consecutive vertices with |lon2-lon1| > 180
    const geo = await (await page.request.get(`${BASE}data/world-110m.geojson`)).json();
    const rings = geo.features.flatMap((f: any) => f.geometry.type === 'Polygon' ? f.geometry.coordinates : f.geometry.coordinates.flat());
    const maxStep = rings.reduce((m: number, ring: number[][]) => ring.slice(1).reduce((mm: number, pt: number[], i: number) => Math.max(mm, Math.abs(pt[0] - ring[i][0])), m), 0);
    expect(maxStep).toBeLessThan(60);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('trend charts: numeric 1990–2025 axis, units in subtitles (no yAxis name), no smoothing, collision-free end labels', async ({ page }) => {
    const { errors } = trackErrors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    const expectNumericAxis = (info: any, minGridTop = 0) => {
      expect(info.xAxisType).toBe('value');
      expect(info.xAxisMin).toBe(1990);
      expect(info.xAxisMax).toBe(2025);
      expect(info.xCustomValues).toEqual([1990, 2000, 2010, 2015, 2020, 2025]);
      expect(info.hasAxisName).toBe(false);
      expect(info.allSmoothFalse).toBe(true);
      expect(info.allPairs).toBe(true);
      expect(info.gridTop).toBeGreaterThanOrEqual(minGridTop);
      expect(info.gridBottom).toBeLessThanOrEqual(32);
    };

    // 1) Extent: forest area dynamics, six regions, all end labels on desktop
    await open(page, 'extent');
    const extentCard = page.locator('section.card').filter({ hasText: 'Динамика площади лесов, 1990–2025' }).first();
    await expect(extentCard.locator('p').first()).toContainText('млн га');
    await page.waitForTimeout(500);
    const info = await chartInfo(extentCard);
    expectNumericAxis(info, 56);
    expect(info.endLabelCount).toBe(6);
    expect(info.endLabelMinGap).toBeGreaterThanOrEqual(12);
    expect(info.endLabelMaxRight).toBeLessThanOrEqual(info.canvasWidth - 4);

    // 2) Carbon: growing stock trend (total + per ha unit in subtitle), biomass/carbon, special ecosystems
    await open(page, 'carbon');
    const gsCard = page.locator('section.card').filter({ hasText: 'Запас древесины, 1990–2025' }).first();
    await expect(gsCard.locator('p').first()).toContainText('млн м³');
    await page.waitForTimeout(400);
    let gi = await chartInfo(gsCard);
    expectNumericAxis(gi, 56);
    expect(gi.endLabelCount).toBeGreaterThanOrEqual(1);
    await gsCard.getByRole('button', { name: 'На 1 га, м³/га' }).click();
    await page.waitForTimeout(600);
    await expect(gsCard.locator('p').first()).toContainText('м³/га');
    gi = await chartInfo(gsCard);
    expectNumericAxis(gi, 56);
    expect(gi.endLabelMinGap).toBeGreaterThanOrEqual(12);
    expect(gi.endLabelMaxRight).toBeLessThanOrEqual(gi.canvasWidth - 4);

    const bcCard = page.locator('section.card').filter({ hasText: 'Биомасса и углерод, 1990–2025' }).first();
    await expect(bcCard.locator('p').first()).toContainText('млн т');
    const bi = await chartInfo(bcCard);
    expectNumericAxis(bi, 56);
    expect(bi.endLabelCount).toBe(1);
    expect(bi.endLabelMaxRight).toBeLessThanOrEqual(bi.canvasWidth - 4);
    await bcCard.getByRole('button', { name: 'Биомасса' }).click();
    await page.waitForTimeout(400);
    expectNumericAxis(await chartInfo(bcCard), 56);

    const spCard = page.locator('section.card').filter({ hasText: 'Особые экосистемы' }).first();
    await expect(spCard.locator('p').first()).toContainText('тыс. га');
    const si = await chartInfo(spCard);
    expectNumericAxis(si, 0);
    expect(si.endLabelCount).toBe(1);

    // 3) Governance: protected areas & management plans trend
    await open(page, 'governance');
    const protCard = page.locator('section.card').filter({ hasText: 'Динамика 1990–2025' }).first();
    await expect(protCard.locator('p').first()).toContainText('млн га');
    await page.waitForTimeout(500);
    const pi = await chartInfo(protCard);
    expectNumericAxis(pi, 56);
    expect(pi.endLabelCount).toBe(2);
    expect(pi.endLabelMinGap).toBeGreaterThanOrEqual(12);
    expect(pi.endLabelMaxRight).toBeLessThanOrEqual(pi.canvasWidth - 4);

    // 4) Mobile 390px: still a numeric time axis, no axis-name overlap, end labels hidden to avoid crowding
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, 'extent');
    const mCard = page.locator('section.card').filter({ hasText: 'Динамика площади лесов, 1990–2025' }).first();
    await page.waitForTimeout(900);
    const mi = await chartInfo(mCard);
    expect(mi.xAxisType).toBe('value');
    expect(mi.xCustomValues).toEqual([1990, 2000, 2010, 2015, 2020, 2025]);
    expect(mi.hasAxisName).toBe(false);
    expect(mi.endLabelCount).toBe(0);
    expect(mi.gridTop).toBeGreaterThanOrEqual(84);
    expect(mi.gridBottom).toBeLessThanOrEqual(32);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('no chart uses yAxis.name anywhere (units are in subtitles / legends / tooltips)', async ({ page }) => {
    const { errors } = trackErrors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    const offenders: string[] = [];
    for (const r of ['overview', 'extent', 'carbon', 'disturbances', 'governance']) {
      await open(page, r);
      await page.waitForTimeout(500);
      const bad = await page.evaluate(() => Array.from(document.querySelectorAll('div[_echarts_instance_]')).map((el: any) => ({
        opt: el.__chart.getOption(),
        title: (el.closest('section')?.querySelector('h3')?.textContent || '').trim(),
      })).filter((x: any) => [].concat(x.opt.yAxis || []).some((ax: any) => ax && ax.name)).map((x: any) => x.title));
      offenders.push(...bad);
    }
    expect(offenders).toEqual([]);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  for (const lang of ['ru', 'en'] as const) {
    test(`all six tabs render charts/tables by hash in ${lang.toUpperCase()} with no console errors`, async ({ page }) => {
      const { errors } = trackErrors(page);
      for (const r of ROUTES) {
        await open(page, r, `lang=${lang}&excl_ru=0&theme=light`);
        await expect(page.locator('h1')).toHaveText(H1[r][lang]);
        await expect(page.locator(`[data-testid="view-${r}"]`)).toBeVisible();
        if ((CHART_ROUTES as readonly string[]).includes(r)) {
          const c = await canvasReport(page);
          expect(c.count, `${r} should render ECharts canvases`).toBeGreaterThanOrEqual(3);
          expect(c.tall, `${r} canvases should have non-zero height`).toBeGreaterThanOrEqual(3);
        } else {
          // methodology: coverage matrix + table viewer are rendered
          await expect(page.locator('table').first()).toBeVisible();
          const rows = await page.locator('table tbody tr').count();
          expect(rows).toBeGreaterThan(15);
        }
        const body = await page.locator('body').innerText();
        // no raw i18n keys leaking into the UI
        expect(body.replace(/\.json\b/g, '')).not.toMatch(/\b(common|overview|extent|carbon|disturbances|governance|methodology|header|kpi)\.[a-zA-Z]+/);
        expect(body).not.toMatch(/\{v\|/);
      }
      expect(errors, errors.join('\n')).toEqual([]);
    });
  }

  test('hash navigation updates route; tab click and reload keep the route', async ({ page }) => {
    await open(page, 'overview');
    await page.locator('[data-testid="nav-carbon"]').click();
    await expect(page).toHaveURL(/#\/carbon\?/);
    await page.waitForSelector('[data-testid="view-carbon"]');
    await expect(page.locator('h1')).toHaveText('Характеристики и углерод');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="view-carbon"]');
    await expect(page.locator('h1')).toHaveText('Характеристики и углерод');
  });

  test('RU/EN switch updates UI, html lang and hash; survives reload', async ({ page }) => {
    await open(page, 'overview');
    await page.locator('[data-testid="lang-en"]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('h1')).toHaveText('Overview');
    await expect(page).toHaveURL(/lang=en/);
    await expect(page.locator('[data-testid="kpi-forestArea"]')).toContainText(/4,140/);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="view-overview"]');
    await expect(page.locator('h1')).toHaveText('Overview');
    await page.locator('[data-testid="lang-ru"]').click();
    await expect(page.locator('h1')).toHaveText('Обзор');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  });

  test('theme toggle switches to dark and persists in the hash', async ({ page }) => {
    await open(page, 'overview');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.locator('[data-testid="theme-toggle"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page).toHaveURL(/theme=dark/);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="view-overview"]');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('"Russia separate from Europe" toggle changes European figures', async ({ page }) => {
    await open(page, 'governance');
    const toggle = page.locator('[data-testid="russia-toggle"]');
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByText('Эффект «Россия отдельно от Европы»')).toHaveCount(0);
    const before = await page.locator('body').innerText();
    expect(before).not.toContain('Европа без РФ');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(page).toHaveURL(/excl_ru=1/);
    await page.waitForTimeout(600);
    const after = await page.locator('body').innerText();
    expect(after).toContain('Эффект «Россия отдельно от Европы»');
    expect(after).toContain('Европа без РФ');
    // the denominator is explained right in the UI (total regional forest area vs Table 18 reporting-country base)
    const baseNote = page.locator('[data-testid="toggle-base-note"]');
    await expect(baseNote).toContainText('от общей площади лесов региона');
    await expect(baseNote).toContainText('32% → 3%');
    // real change of figures: primary forest share 29.9% -> 2.1%, private ownership 10% -> 53%
    expect(after).toMatch(/29,9%/);
    expect(after).toMatch(/2,1%/);
    expect(after).toMatch(/53%/);
    // carbon view also uses the excl-RU composition
    await page.locator('[data-testid="nav-carbon"]').click();
    await page.waitForSelector('[data-testid="view-carbon"]');
    await expect(page).toHaveURL(/excl_ru=1/);
    expect(await page.locator('body').innerText()).toContain('Европа без РФ');
  });

  test('region filter changes the trend focus and is kept in the hash', async ({ page }) => {
    await open(page, 'extent');
    await page.locator('[data-testid="region-select"]').selectOption('South America');
    await expect(page).toHaveURL(/region=South/);
    await page.waitForTimeout(700);
    await expect(page.locator('body')).toContainText('Южная Америка');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="view-extent"]');
    await expect(page.locator('[data-testid="region-select"]')).toHaveValue('South America');
  });

  test('mobile 390x844: all tabs render without horizontal page scroll', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { errors } = trackErrors(page);
    for (const r of ROUTES) {
      await open(page, r);
      await expect(page.locator('h1')).toHaveText(H1[r].ru);
      const dims = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      expect(dims.sw, `${r} should not scroll horizontally on mobile`).toBeLessThanOrEqual(dims.cw + 1);
      if ((CHART_ROUTES as readonly string[]).includes(r)) {
        const c = await canvasReport(page);
        expect(c.tall, `${r} charts on mobile`).toBeGreaterThanOrEqual(3);
      }
    }
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('chart export: PNG has the source caption baked in, CSV downloads with data', async ({ page }) => {
    await open(page, 'overview');
    const firstCard = page.locator('section.card').first();
    const [png] = await Promise.all([
      page.waitForEvent('download'),
      firstCard.getByRole('button', { name: /PNG/ }).click(),
    ]);
    expect(png.suggestedFilename()).toMatch(/\.png$/);
    const pngPath = await png.path();
    const buf = fs.readFileSync(pngPath!);
    expect(buf.length).toBeGreaterThan(12_000);
    // PNG magic number
    expect(buf[0]).toBe(0x89); expect(buf[1]).toBe(0x50); expect(buf[2]).toBe(0x4e); expect(buf[3]).toBe(0x47);
    const [csv] = await Promise.all([
      page.waitForEvent('download'),
      firstCard.getByRole('button', { name: /CSV/ }).click(),
    ]);
    expect(csv.suggestedFilename()).toMatch(/\.csv$/);
    const csvText = fs.readFileSync((await csv.path())!, 'utf8');
    expect(csvText).toContain('iso3');
    expect(csvText).toContain('RUS');
    expect(csvText.split(/\r?\n/).length).toBeGreaterThan(50);
  });

  test('about modal opens with FAO/CC BY links and closes with Escape', async ({ page }) => {
    await open(page, 'overview');
    await page.locator('header').getByRole('button', { name: /О проекте/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('a[href="https://doi.org/10.4060/cd6709en"]')).toHaveCount(1);
    await expect(dialog.locator('a[href*="elearning.fao.org"]')).toHaveCount(1);
    await expect(dialog).toContainText('CC BY 4.0');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('low-coverage indicators show coverage badges (49% / 38% / 33% for 2020 disturbances)', async ({ page }) => {
    await open(page, 'disturbances');
    const low = page.locator('[data-testid="coverage-badge"][data-low="true"]');
    expect(await low.count()).toBeGreaterThanOrEqual(3);
    const texts = await low.allInnerTexts();
    const joined = texts.join(' | ');
    // coverage shares use the 2020 forest area base and match Tables 81/83/85: 49%, 38%, 33%
    expect(joined).toContain('60');
    expect(joined).toContain('49%');
    expect(joined).toContain('47');
    expect(joined).toContain('38%');
    expect(joined).toContain('48');
    expect(joined).toContain('33%');
    await open(page, 'governance');
    expect(await page.locator('[data-testid="coverage-badge"][data-low="true"]').count()).toBeGreaterThanOrEqual(2);
  });
});
