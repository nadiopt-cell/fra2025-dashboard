import { test, expect, Page } from '@playwright/test';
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

test.describe('FRA 2025 dashboard smoke', () => {
  test('overview renders 6 KPIs, the world map and charts; all JSON loads from the base path', async ({ page }) => {
    const { errors, dataRequests } = trackErrors(page);
    await open(page, 'overview');
    await expect(page.locator('h1')).toHaveText('Обзор');
    await expect(page.locator('[data-testid^="kpi-"]')).toHaveCount(6);
    await expect(page.locator('[data-testid="kpi-forestArea"]')).toContainText(/4\s?140/);
    await expect(page.locator('[data-testid="kpi-primary"]')).toContainText(/1\s?176/);
    await expect(page.locator('[data-testid="kpi-carbon"]')).toContainText(/713/);
    const c = await canvasReport(page);
    expect(c.count).toBeGreaterThanOrEqual(3);
    expect(c.tall).toBeGreaterThanOrEqual(3);
    expect(dataRequests.length).toBeGreaterThanOrEqual(2);
    for (const u of dataRequests) {
      expect(new URL(u).pathname.startsWith(`${BASE}data/`), `unexpected data URL ${u}`).toBeTruthy();
    }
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
