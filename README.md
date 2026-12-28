# FRA 2025 — интерактивный дашборд лесов мира / Global Forest Resources Assessment 2025 Explorer

Статический дашборд на русском и английском языках по отчёту ФАО **Global Forest Resources Assessment 2025** (FRA 2025).
React + TypeScript + Vite + Tailwind CSS + Apache ECharts. Разворачивается на GitHub Pages без бэкенда.

- **Демо:** https://nadiopt-cell.github.io/fra2025-dashboard/
- **Первоисточник:** FAO. 2025. *Global Forest Resources Assessment 2025*. Rome. [doi:10.4060/cd6709en](https://doi.org/10.4060/cd6709en), ISBN 978-92-5-140082-1, лицензия **CC BY 4.0**.
- **Данные:** страновые выгрузки [FRA Online Platform](https://fra-data.fao.org/) (bulk download) + агрегированные таблицы отчёта (PDF).

> Это независимая адаптация. Она не является официальной публикацией ФАО; логотип ФАО не используется. Обозначения и границы на карте не выражают мнения ФАО.

## Экраны

| Вкладка | Что внутри |
| --- | --- |
| **Обзор** (`overview`) | 6 KPI-карточек, карта мира с 5 слоями (лесистость, чистое изменение 2015–2025, запас м³/га, ООПТ, первичные леса), климатические зоны, топ-10 стран (5 метрик), карточка Российской Федерации, дополнительные глобальные оценки |
| **Площади и обезлесение** (`extent`) | Динамика площади лесов 1990–2025 по регионам и субрегионам, чистое изменение по регионам, расходящиеся столбцы «расширение vs обезлесение», обезлесение по регионам и климатическим зонам, пояснение «почему чистое изменение ≠ обезлесение», OWL и прочие земли с древесным покровом |
| **Характеристики и углерод** (`carbon`) | Состав лесов (первичные / прочие естественные / плантации / прочие посаженные), интродуценты, запас древесины (всего, м³/га, тренд), биомасса (3 пула), углерод (5 пулов + тренд), мангры / бамбук / каучук |
| **Нарушения и пожары** (`disturbances`) | Пожары 2007–2019 по регионам (леса / все земли), доли по климатическим зонам 2019, экстремумы 2023, вредители / болезни / погода (2020 и ряды 2002–2020), национальные определения деградации лесов |
| **Управление и восстановление** (`governance`) | Целевое назначение лесов, ООПТ и планы управления 1990–2025, восстановление (обязательства vs результат), собственность 2020, частные собственники, права управления гослесами 1990–2020 |
| **О данных** (`methodology`) | Матрица покрытия (24 показателя), просмотрщик 20 исходных таблиц с поиском, сортировкой и экспортом CSV, глоссарий, лицензия и цитирование, ссылка на сертификат FAO elearning Academy |

Глобальные настройки (синхронизируются с URL hash `#/overview?lang=ru&excl_ru=1&theme=dark&region=Europe`):

- язык **RU / EN**;
- тема **светлая / тёмная**;
- регион (Мир + 6 регионов ФАО) — фокус графиков-трендов;
- тогл **«Россия отдельно от Европы»** — пересчитывает европейские показатели без Российской Федерации (первичные леса 29,9% → 2,1%, посаженные 7,7% → 28,8%, производственное назначение 54% → 45%, частная собственность 10% → 53%).

Каждая карточка графика умеет экспортировать **PNG** (с подписью `Source: FAO FRA 2025 · …` прямо на изображении) и **CSV**.

## Структура репозитория

```text
├── SPEC.md                        # техническое задание
├── .github/workflows/deploy.yml   # validate → build → deploy to GitHub Pages
├── scripts/
│   ├── extract_data.py            # ETL: raw CSV + PDF → public/data/*.json
│   ├── validate_data.py           # 106 проверок-якорей, схем и покрытия
│   ├── pdf_tables.py              # чтение агрегированных таблиц из cd6709en.pdf
│   └── country_names_ru.json      # русские названия 236 стран/территорий
├── public/
│   ├── .nojekyll
│   ├── favicon.svg
│   └── data/                      # сгенерированные JSON (коммитятся)
│       ├── metadata.json          # версия, DOI, лицензия, глоссарий, матрица покрытия
│       ├── overview.json          # KPI, климатические зоны, топ-10, 236 стран для карты
│       ├── extent.json            # площади 1990–2025, net change, обезлесение, OWL
│       ├── characteristics.json   # состав, запас, биомасса, углерод, особые экосистемы
│       ├── disturbances.json      # пожары, вредители, болезни, погода, деградация
│       ├── governance.json        # назначение, ООПТ, планы управления, восстановление, собственность
│       └── tables.json            # исходные таблицы для вкладки «О данных»
├── src/
│   ├── App.tsx                    # каркас, hash-роутинг, шапка, hero, футер
│   ├── i18n/                      # ru.json, en.json (349 ключей)
│   ├── lib/                       # dataLoader, formatters, export CSV/PNG, тема графиков, world map
│   ├── components/                # ChartCard, EChart, CoverageBadge, KpiCard, Segmented, DisclaimerModal
│   └── views/                     # OverviewView, ExtentView, CarbonView, DisturbancesView, GovernanceView, MethodologyView
├── tests/e2e/smoke.spec.ts        # 12 Playwright-тестов
├── playwright.config.ts
├── vite.config.ts
└── package.json
```

## Данные и воспроизводимость

Числа не вводятся вручную: `scripts/extract_data.py` собирает JSON из двух локальных источников в `raw/` (папка в `.gitignore`):

1. **Страновые данные FRA Online Platform** — `raw/fra/bulk_wo/` (236 стран и территорий):
   - `FRA_Years_*.csv` — площадь лесов, характеристики, запас, биомасса, углерод, назначение, собственность, права управления (1990–2025);
   - `Intervals_*.csv`, `Annual_*.csv`, `Annual_variables/5a_*.csv`, `5b_fire_*.csv` — нарушения и пожары;
   - `DegradedForest_*.csv` — национальные определения деградации.
   Скачать заново:
   ```bash
   curl -L -o raw/fra/bulk_wo.zip "https://fra-data.fao.org/api/file/bulk-download?assessmentName=fra&countryIso=WO&cycleName=2025&includeClimaticDomain=true&includeVoluntaryUpdates=false&lang=en"
   # распаковать в raw/fra/bulk_wo/
   ```
2. **Отчёт** `cd6709en.pdf` (в `raw/cd6709en.pdf`) — агрегированные таблицы 9, 36, 39, 42, 44, 49, 50, 54, 55, 56, 59, 62, 65, 68, 71, 73, 74, 75, 76, 77, 79, 80 и рисунки 2 и 7. Они нужны там, где ФАО заполняет пропуски стран оценками (запас древесины, углерод, ООПТ, планы управления, собственность).

```bash
python -m pip install pymupdf
python scripts/extract_data.py      # пересобирает public/data/*.json
python scripts/validate_data.py     # 106 проверок; все должны быть PASS
```

`validate_data.py` сверяет ключевые агрегаты с контрольными значениями отчёта (площадь лесов 4 140 217 тыс. га, чистое изменение −10 695 / −3 677 / −4 122 тыс. га/год, углерод 713 908 млн т и т. д.), проверяет отсутствие `NaN/Infinity`, наличие бейджей покрытия и эффект тогла «Россия отдельно от Европы».

## Разработка

```bash
npm ci
npm run dev          # http://localhost:5173/fra2025-dashboard/
npm run build        # tsc --noEmit && vite build → dist/
npm run preview      # http://localhost:4173/fra2025-dashboard/
npm run test:e2e     # Playwright (использует установленный Chrome, channel: chrome)
```

`base` для GitHub Pages задан в `vite.config.ts` (`/fra2025-dashboard/`, переопределяется переменной `VITE_BASE`). Все JSON грузятся только через `import.meta.env.BASE_URL + 'data/…'`, роутинг — через `window.location.hash`, поэтому прямые ссылки на вкладки работают без 404.

## Деплой

- **Живой сайт:** https://nadiopt-cell.github.io/fra2025-dashboard/ — GitHub Pages, источник `gh-pages` (собранный `dist/`, ветка `gh-pages`).
- **GitHub Actions (заготовка):** `.github/workflows/deploy.yml` (и его копия `docs/deploy.workflow.yml`) запускается на `push` в `main` и `workflow_dispatch` и выполняет цепочку `validate` (Python-проверка данных) → `build` (Node 22, `npm ci && npm run build`, `upload-pages-artifact`) → `deploy` (`actions/deploy-pages`). Чтобы включить этот способ, скопируйте `docs/deploy.workflow.yml` в `.github/workflows/deploy.yml`, отправьте его в репозиторий токеном с правом `workflow` и переключите источник Pages на **GitHub Actions**.

Обновление сайта вручную (текущая схема):

```bash
npm run build
# содержимое dist/ (включая .nojekyll) коммитится в ветку gh-pages
```

## Лицензия и цитирование

Данные и оригинальный отчёт — **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/).
При использовании указывайте: *FAO. 2025. Global Forest Resources Assessment 2025. Rome. https://doi.org/10.4060/cd6709en*.
Проверка сертификата FAO elearning Academy: https://elearning.fao.org/admin/tool/certificate/index.php?code=2868931947NV
