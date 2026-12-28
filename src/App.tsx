import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen, Flame, Globe2, Info, Landmark, Languages, Leaf, LineChart, Map as MapIcon, Moon, Sun, Trees,
} from 'lucide-react';
import { I18nProvider, useI18n } from './i18n';
import type { Lang, RegionName, Theme } from './lib/types';
import { loadData } from './lib/data';
import { useJson } from './lib/useJson';
import { fmtNum, fmtSigned } from './lib/format';
import DisclaimerModal from './components/DisclaimerModal';

const OverviewView = lazy(() => import('./views/OverviewView'));
const ExtentView = lazy(() => import('./views/ExtentView'));
const CarbonView = lazy(() => import('./views/CarbonView'));
const DisturbancesView = lazy(() => import('./views/DisturbancesView'));
const GovernanceView = lazy(() => import('./views/GovernanceView'));
const MethodologyView = lazy(() => import('./views/MethodologyView'));

export type Route = 'overview' | 'extent' | 'carbon' | 'disturbances' | 'governance' | 'methodology';
const ROUTES: Route[] = ['overview', 'extent', 'carbon', 'disturbances', 'governance', 'methodology'];
const REGION_OPTIONS: RegionName[] = ['World', 'Africa', 'Asia', 'Europe', 'North and Central America', 'Oceania', 'South America'];

interface AppState {
  route: Route;
  lang: Lang;
  theme: Theme;
  exclRu: boolean;
  region: RegionName;
}

function defaults(): AppState {
  return { route: 'overview', lang: 'ru', theme: 'light', exclRu: false, region: 'World' };
}

function parseHash(): AppState {
  const st = defaults();
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (!hash) return st;
  const [path, query = ''] = hash.split('?');
  const r = path.replace(/\/+$/, '') as Route;
  if (ROUTES.includes(r)) st.route = r;
  const q = new URLSearchParams(query);
  const lang = q.get('lang');
  if (lang === 'ru' || lang === 'en') st.lang = lang;
  const theme = q.get('theme');
  if (theme === 'light' || theme === 'dark') st.theme = theme;
  st.exclRu = q.get('excl_ru') === '1' || q.get('excl_ru') === 'true';
  const region = q.get('region') as RegionName | null;
  if (region && REGION_OPTIONS.includes(region)) st.region = region;
  return st;
}

function buildHash(st: AppState): string {
  const q = new URLSearchParams();
  q.set('lang', st.lang);
  q.set('excl_ru', st.exclRu ? '1' : '0');
  q.set('theme', st.theme);
  if (st.region !== 'World') q.set('region', st.region);
  return `#/${st.route}?${q.toString()}`;
}

const NAV: { id: Route; key: string; icon: React.ReactNode }[] = [
  { id: 'overview', key: 'nav.overview', icon: <MapIcon size={15} /> },
  { id: 'extent', key: 'nav.extent', icon: <LineChart size={15} /> },
  { id: 'carbon', key: 'nav.carbon', icon: <Leaf size={15} /> },
  { id: 'disturbances', key: 'nav.disturbances', icon: <Flame size={15} /> },
  { id: 'governance', key: 'nav.governance', icon: <Landmark size={15} /> },
  { id: 'methodology', key: 'nav.methodology', icon: <BookOpen size={15} /> },
];

function BrandMark() {
  return (
    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-forest text-white shadow-sm" aria-hidden="true">
      <svg viewBox="0 0 32 32" width="22" height="22" fill="none">
        <path d="M16 4l7 9h-4l5 7h-5v4h5v3H8v-3h5v-4H8l5-7h-4z" fill="currentColor" opacity="0.95" />
      </svg>
    </span>
  );
}

function Header({
  state, update, onAbout,
}: { state: AppState; update: (patch: Partial<AppState>) => void; onAbout: () => void }) {
  const { t, groupName } = useI18n();
  return (
    <header className="sticky top-0 z-40 no-print border-b border-line bg-bg/90 backdrop-blur supports-[backdrop-filter]:bg-bg/80">
      <div className="mx-auto max-w-[1440px] px-3 sm:px-5 lg:px-8">
        <div className="flex h-14 items-center justify-between gap-3">
          <button type="button" className="flex items-center gap-2.5 min-w-0 text-left" onClick={() => update({ route: 'overview' })} aria-label="FRA 2025">
            <BrandMark />
            <span className="min-w-0">
              <span className="block text-[13.5px] font-semibold leading-tight tracking-tight truncate">{t('app.title')}</span>
              <span className="block text-[10.5px] uppercase tracking-[0.14em] text-muted leading-tight truncate">FAO FRA 2025 · Interactive Explorer</span>
            </span>
          </button>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="seg" role="group" aria-label={t('header.lang')}>
              {(['ru', 'en'] as Lang[]).map((l) => (
                <button key={l} type="button" data-testid={`lang-${l}`} aria-pressed={state.lang === l} onClick={() => update({ lang: l })} className="!px-2 !py-1 uppercase font-semibold tracking-wide">
                  {l}
                </button>
              ))}
            </div>
            <button
              type="button" data-testid="theme-toggle"
              onClick={() => update({ theme: state.theme === 'light' ? 'dark' : 'light' })}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-card text-ink hover:bg-soft"
              title={state.theme === 'light' ? t('header.dark') : t('header.light')}
              aria-label={t('header.theme')}
            >
              {state.theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            </button>
            <button
              type="button" onClick={onAbout}
              className="hidden sm:inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 text-[12px] text-ink hover:bg-soft"
              title={t('header.about')}
            >
              <Info size={14} /> {t('header.about')}
            </button>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto scroll-thin -mx-1 px-1 pb-1.5" aria-label="main navigation">
          {NAV.map((n) => {
            const active = state.route === n.id;
            return (
              <button
                key={n.id}
                type="button"
                data-testid={`nav-${n.id}`}
                onClick={() => update({ route: n.id })}
                aria-current={active ? 'page' : undefined}
                className={[
                  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-colors border',
                  active ? 'bg-forest text-white border-forest shadow-sm' : 'border-transparent text-muted hover:text-ink hover:bg-soft',
                ].join(' ')}
              >
                {n.icon}
                {t(n.key)}
              </button>
            );
          })}
        </nav>
      </div>
      <div className="border-t border-line bg-card/70">
        <div className="mx-auto max-w-[1440px] px-3 sm:px-5 lg:px-8 py-1.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px]">
          <label className="inline-flex items-center gap-1.5 text-muted">
            <Globe2 size={14} />
            <span className="hidden sm:inline">{t('header.region')}:</span>
            <select
              data-testid="region-select"
              value={state.region}
              onChange={(e) => update({ region: e.target.value as RegionName })}
              className="rounded-lg border border-line bg-card px-2 py-1 text-[12px] text-ink"
              title={t('header.regionHint')}
            >
              {REGION_OPTIONS.map((r) => (
                <option key={r} value={r}>{groupName(r)}</option>
              ))}
            </select>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer select-none" title={t('header.russiaTitle')}>
            <button
              type="button"
              role="switch"
              aria-checked={state.exclRu}
              data-testid="russia-toggle"
              onClick={() => update({ exclRu: !state.exclRu })}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${state.exclRu ? 'bg-terra border-terra' : 'bg-line border-line'}`}
            >
              <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${state.exclRu ? 'translate-x-[18px]' : 'translate-x-[3px]'}`} />
            </button>
            <span className={state.exclRu ? 'text-terra font-medium' : 'text-muted'}>{t('header.russia')}</span>
          </label>
          <span className="ml-auto hidden lg:inline-flex items-center gap-1.5 text-[11px] text-muted" title={t('app.footerNote')}>
            <Trees size={13} /> {t('app.badge')}
          </span>
        </div>
      </div>
    </header>
  );
}

function Hero({ route, onAbout }: { route: Route; onAbout: () => void }) {
  const { t, lang } = useI18n();
  const [ov, setOv] = useState<any>(null);
  useEffect(() => {
    loadData('overview.json').then(setOv).catch(() => undefined);
  }, []);
  const area = ov?.kpi?.find((k: any) => k.id === 'forestArea')?.value;
  const share = ov?.kpi?.find((k: any) => k.id === 'forestShare')?.value;
  const net = ov?.kpi?.find((k: any) => k.id === 'netChange')?.value;
  return (
    <section className="hero-grain text-white">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-5 sm:py-6 flex flex-col lg:flex-row lg:items-end gap-4 lg:gap-8">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] uppercase tracking-[0.18em] text-white/65 font-medium">{t('app.heroKicker')}</p>
          <h1 className="mt-1.5 text-[22px] sm:text-[28px] lg:text-[30px] font-semibold leading-[1.12] tracking-tight">{t(`nav.${route}`)}</h1>
          <p className="mt-2 max-w-3xl text-[13px] sm:text-sm text-white/80 leading-snug">{t('app.subtitle')}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded-full bg-white/12 border border-white/15 px-2.5 py-0.5 text-white/85">{t('app.badge')}</span>
            <button type="button" onClick={onAbout} className="rounded-full bg-white/12 border border-white/15 px-2.5 py-0.5 text-white/85 hover:bg-white/20">
              FAO FRA 2025 · doi:10.4060/cd6709en
            </button>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3 shrink-0 lg:min-w-[360px]">
          <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-2.5 backdrop-blur-sm">
            <div className="tnum text-lg sm:text-xl font-semibold leading-none">{area ? fmtNum(area / 1_000_000, lang, 2) : '—'}</div>
            <div className="mt-1 text-[10.5px] leading-tight text-white/70">{lang === 'ru' ? 'млрд га лесов' : 'bn ha of forest'}<br />2025</div>
          </div>
          <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-2.5 backdrop-blur-sm">
            <div className="tnum text-lg sm:text-xl font-semibold leading-none">{share !== undefined ? fmtNum(share, lang, 0) + '%' : '—'}</div>
            <div className="mt-1 text-[10.5px] leading-tight text-white/70">{lang === 'ru' ? 'суши под лесом' : 'of land is forest'}<br />2025</div>
          </div>
          <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-2.5 backdrop-blur-sm">
            <div className="tnum text-lg sm:text-xl font-semibold leading-none">{net !== undefined ? fmtSigned(net / 1000, lang, 2) + ' ' + (lang === 'ru' ? 'млн' : 'M') : '—'}</div>
            <div className="mt-1 text-[10.5px] leading-tight text-white/70">{lang === 'ru' ? 'га в год · чистое изменение' : 'ha/yr · net change'}<br />2015–2025</div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer({ onAbout }: { onAbout: () => void }) {
  const { t } = useI18n();
  const [meta, setMeta] = useState<any>(null);
  useEffect(() => { loadData('metadata.json').then(setMeta).catch(() => undefined); }, []);
  return (
    <footer className="mt-10 border-t border-line bg-card/60">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-7 grid gap-5 md:grid-cols-3 text-[12px] leading-relaxed text-muted">
        <div>
          <div className="flex items-center gap-2 text-ink font-semibold mb-1.5"><Trees size={15} /> {t('app.title')}</div>
          <p>{t('app.footerNote')}</p>
          <button type="button" onClick={onAbout} className="mt-2 inline-flex items-center gap-1 text-forest font-medium hover:underline">
            <Info size={13} /> {t('methodology.introTitle')}
          </button>
        </div>
        <div>
          <div className="font-semibold text-ink mb-1.5">{t('methodology.sourceTitle')}</div>
          <p>{t('app.footerSource')}</p>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
            <a className="text-forest hover:underline" href="https://doi.org/10.4060/cd6709en" target="_blank" rel="noreferrer">DOI</a>
            <a className="text-forest hover:underline" href="https://www.fao.org/forest-resources-assessment" target="_blank" rel="noreferrer">fao.org/forest-resources-assessment</a>
            <a className="text-forest hover:underline" href="https://fra-data.fao.org/" target="_blank" rel="noreferrer">fra-data.fao.org</a>
          </div>
          <p className="mt-1.5 text-[11px]">{t('app.footerData')}{meta?.meta?.data_download_date ? ` · ${meta.meta.data_download_date}` : ''}</p>
        </div>
        <div>
          <div className="font-semibold text-ink mb-1.5">{t('methodology.licenseTitle')}</div>
          <p>{t('app.footerLicense')} · <a className="text-forest hover:underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></p>
          <a className="mt-1.5 inline-flex items-center gap-1 text-forest hover:underline" href="https://elearning.fao.org/admin/tool/certificate/index.php?code=2868931947NV" target="_blank" rel="noreferrer">
            {t('app.footerCert')} <span className="text-muted">↗</span>
          </a>
          <p className="mt-1.5 text-[11px]">{t('app.footerBuilt')}: {meta?.meta?.build_date || '—'}</p>
        </div>
      </div>
    </footer>
  );
}

function Loading() {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-20 text-muted" data-testid="loading">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-forest" />
      <span className="text-sm">{t('app.loading')}</span>
    </div>
  );
}

function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="card p-6 text-center my-8" role="alert">
      <p className="font-semibold text-terra">{t('app.loadError')}</p>
      <p className="mt-1 text-xs text-muted break-all">{message}</p>
      <button type="button" onClick={onRetry} className="mt-3 rounded-lg bg-forest px-3 py-1.5 text-sm text-white">{t('app.retry')}</button>
    </div>
  );
}

function Shell({ state, update, onAbout }: { state: AppState; update: (p: Partial<AppState>) => void; onAbout: () => void }) {
  const [metaState, setMetaState] = useState<{ loading: boolean; error: string | null }>({ loading: true, error: null });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let alive = true;
    setMetaState({ loading: true, error: null });
    loadData('metadata.json')
      .then(() => { if (alive) setMetaState({ loading: false, error: null }); })
      .catch((e) => { if (alive) setMetaState({ loading: false, error: String(e?.message || e) }); });
    return () => { alive = false; };
  }, [nonce]);

  let content: React.ReactNode;
  if (metaState.error) {
    content = <ErrorBox message={metaState.error} onRetry={() => setNonce((n) => n + 1)} />;
  } else if (metaState.loading) {
    content = <Loading />;
  } else {
    const props: any = { key: state.route };
    const map: Record<Route, React.ReactNode> = {
      overview: <OverviewView {...props} />,
      extent: <ExtentView {...props} />,
      carbon: <CarbonView {...props} />,
      disturbances: <DisturbancesView {...props} />,
      governance: <GovernanceView {...props} />,
      methodology: <MethodologyView {...props} />,
    };
    content = (
      <Suspense fallback={<Loading />}>
        <div data-testid={`view-${state.route}`} className="animate-[fadeIn_.25s_ease]">{map[state.route]}</div>
      </Suspense>
    );
  }
  return (
    <div className="min-h-screen flex flex-col">
      <Header state={state} update={update} onAbout={onAbout} />
      <Hero route={state.route} onAbout={onAbout} />
      <main className="flex-1 mx-auto w-full max-w-[1440px] px-3 sm:px-5 lg:px-8 pt-5 sm:pt-6 pb-4">
        {content}
      </main>
      <Footer onAbout={onAbout} />
    </div>
  );
}

export default function App() {
  const [state, setState] = useState<AppState>(() => parseHash());
  const [aboutOpen, setAboutOpen] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
    document.documentElement.lang = state.lang;
    document.title = state.lang === 'ru' ? 'FRA 2025 — леса мира | Интерактивный обозреватель' : 'FRA 2025 — Global forests | Interactive Explorer';
  }, [state.theme, state.lang]);

  useEffect(() => {
    const hash = buildHash(state);
    if (window.location.hash !== hash) {
      try { window.history.replaceState(null, '', hash); } catch { window.location.hash = hash; }
    }
  }, [state]);

  useEffect(() => {
    const sync = () => setState(parseHash());
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);

  const update = useCallback((patch: Partial<AppState>) => {
    setState((prev) => {
      const next = { ...prev, ...patch };
      const hash = buildHash(next);
      if (window.location.hash !== hash) {
        try { window.history.pushState(null, '', hash); } catch { window.location.hash = hash; }
      }
      return next;
    });
  }, []);

  const openAbout = useCallback(() => setAboutOpen(true), []);
  const closeAbout = useCallback(() => setAboutOpen(false), []);

  return (
    <I18nProvider lang={state.lang} theme={state.theme} exclRu={state.exclRu} region={state.region}>
      <Shell state={state} update={update} onAbout={openAbout} />
      <DisclaimerModal open={aboutOpen} onClose={closeAbout} />
    </I18nProvider>
  );
}
