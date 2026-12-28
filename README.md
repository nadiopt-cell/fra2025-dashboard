# FRA 2025 — интерактивный дашборд лесов мира

[![GitHub Pages](https://img.shields.io/badge/demo-live-1E4D3B?logo=githubpages&logoColor=white)](https://nadiopt-cell.github.io/fra2025-dashboard/)
[![License: CC BY 4.0](https://img.shields.io/badge/data%20license-CC%20BY%204.0-5F8D73)](https://creativecommons.org/licenses/by/4.0/)
[![FAO FRA 2025](https://img.shields.io/badge/source-FAO%20FRA%202025-C86A3D)](https://doi.org/10.4060/cd6709en)
[![React](https://img.shields.io/badge/React%2018-TypeScript-4F7C8A?logo=react&logoColor=white)](#стек)
[![Tests](https://img.shields.io/badge/Playwright-12%20passed-1E4D3B?logo=playwright&logoColor=white)](#тесты)
[![Data checks](https://img.shields.io/badge/data%20anchors-106%2F106%20passed-5F8D73)](#данные-и-воспроизводимость)

**Живой сайт:** **https://nadiopt-cell.github.io/fra2025-dashboard/** · **RU / EN** · светлая и тёмная темы · полностью статический сайт для GitHub Pages.

![Обзор дашборда](docs/screenshots/overview-ru-light.png)

Интерактивный обозреватель отчёта ФАО **Global Forest Resources Assessment 2025** (FRA 2025): площади лесов и обезлесение, состав лесов, запас древесины, биомасса и углерод, пожары и нарушения, управление и восстановление. React + TypeScript + Vite + Tailwind CSS + Apache ECharts, без бэкенда.

- **Первоисточник:** FAO. 2025. *Global Forest Resources Assessment 2025*. Rome. [doi:10.4060/cd6709en](https://doi.org/10.4060/cd6709en), ISBN 978-92-5-140082-1, **CC BY 4.0**.
- **Данные:** страновые bulk-выгрузки [FRA Online Platform](https://fra-data.fao.org/) (236 стран и территорий) + агрегированные таблицы отчёта (PDF).
- **Сертификат FAO elearning Academy:** [проверить](https://elearning.fao.org/admin/tool/certificate/index.php?code=2868931947NV).

> Это независимая адаптация. Она не является официальной публикацией ФАО; логотип ФАО не используется. Обозначения и границы на карте не выражают мнения ФАО.

## Возможности

- **6 вкладок** с hash-роутингом (`#/overview`, `#/extent`, `#/carbon`, `#/disturbances`, `#/governance`, `#/methodology`) — прямые ссылки на любую вкладку работают без 404.
- **Карта мира** (world-atlas 110m + topojson-client) с 5 переключаемыми слоями и дисклеймером о границах; 236 стран.
- **Глобальные настройки в URL:** язык `RU / EN`, тема `light / dark`, регион (Мир + 6 регионов ФАО), тогл **«Россия отдельно от Европы»**.
- **Экспорт из каждой карточки графика:** PNG (заголовок, подзаголовок и подпись `Source: FAO FRA 2025 · …` рисуются прямо на изображении) и CSV.
- **Бейджи охвата** (`CoverageBadge`) для показателей с охватом < 95% — например, первичные леса 85%, планы управления 93%, частные подкатегории 55%, насекомые 50%, болезни 39%, погода 33%, пожары 86–90%.
- **Просмотрщик исходных таблиц** на вкладке «О данных»: 20 таблиц, поиск, сортировка, скачивание CSV, матрица покрытия по 24 показателям, глоссарий.
- **Адаптивность:** 1440 / 1024 / 390 px без горизонтального скролла; ленивая загрузка JSON и чанков вкладок; шрифты системные, без внешних запросов.
- **Доступность и этика:** colorblind-safe палитра, `tabular-nums` для чисел, ссылки на оригинал и лицензию, дисклеймер ФАО.

### Что внутри вкладок

| Вкладка | Содержимое |
| --- | --- |
| **Обзор** (`overview`) | 6 KPI (площадь лесов 4 140 217 тыс. га, 32% суши, чистое изменение −4 122 тыс. га/год, первичные леса 1 176 142 тыс. га, углерод 713 908 млн т, ООПТ 812 953 тыс. га); карта мира: лесистость, чистое изменение 2015–2025, запас м³/га, ООПТ, первичные леса; климатические зоны (Tropical 45%, Boreal 28%, Temperate 17%, Subtropical 11%); топ-10 стран по 5 метрикам; карточка Российской Федерации; запас древесины, посаженные леса и OWL |
| **Площади и обезлесение** (`extent`) | Динамика площади лесов 1990–2025 по регионам и субрегионам; чистое изменение по регионам за 3 периода; расходящиеся столбцы «расширение vs обезлесение» (Fig. 7); обезлесение по регионам (Table 10) и климатическим зонам (Table 9); пояснение «почему чистое изменение ≠ обезлесение» (Box 3); OWL и прочие земли с древесным покровом |
| **Характеристики и углерод** (`carbon`) | Состав лесов: первичные / прочие естественные / плантации / прочие посаженные; интродуценты; запас древесины (всего и м³/га, тренд 1990–2025, первичные леса 206 452 млн м³); биомасса (3 пула); углерод (5 пулов + тренд); мангры, бамбук, каучук |
| **Нарушения и пожары** (`disturbances`) | Пожары 2007–2019 по регионам, переключатель «леса / все земли», пик 2015 г. — 149 млн га; доли пожаров 2019 по климатическим зонам; экстремумы 2023 (Канада, Чили, Греция/ЕС, Гавайи); вредители, болезни, погода (2020 и ряды 2002–2020 с min/max/avg); деградация лесов: 59 стран, 37% площади лесов, главный критерий 68% |
| **Управление и восстановление** (`governance`) | Целевое назначение лесов 2025 (100% stacked bar по регионам); ООПТ и долгосрочные планы управления 1990–2025; восстановление: 190 475 тыс. га обязательств vs 43 984 тыс. га выполнено (23,1%); собственность 2020 (гос. 71% / частн. 24% / проч. 4%); частные собственники; права управления гослесами 1990–2020 |
| **О данных** (`methodology`) | Матрица покрытия данными; 20 исходных таблиц с поиском, сортировкой и CSV; глоссарий (`n.s.`, `null`, первичный лес, OWL, пулы углерода и т. д.); условия CC BY 4.0, цитирование, ссылки на DOI, FRA Online Platform и сертификат |

### Скриншоты

| Углерод и биомасса | Управление: «Россия отдельно от Европы» |
| --- | --- |
| ![Характеристики и углерод](docs/screenshots/carbon-ru-light.png) | ![Управление без РФ](docs/screenshots/governance-excl-ru.png) |

| Тёмная тема, English | Мобильная версия 390×844 |
| --- | --- |
| ![Overview EN dark](docs/screenshots/overview-en-dark.png) | <img src="docs/screenshots/overview-mobile.png" width="300" alt="Mobile overview" /> |

### Тогл «Россия отдельно от Европы»

Пересчитывает европейские показатели без Российской Федерации (аналитический приём самого отчёта ФАО):

| Показатель по Европе | Европа | Европа без РФ |
| --- | --- | --- |
| Доля первичных лесов | 29,9% | 2,1% |
| Доля посаженных лесов | 7,7% | 28,8% |
| Леса производственного назначения | 54% | 45% |
| Частная собственность на леса (2020) | 10% | 53% |

Тогл влияет на состав лесов, целевое назначение, собственность и графики-тренды; значения берутся из строк `Europe, with data for the Russian Federation subtracted` таблиц отчёта и из страновых данных без `RUS`.
## Стек

- **Frontend:** Vite 5, React 18, TypeScript, Tailwind CSS 3.4, `lucide-react`.
- **Графики:** Apache ECharts 5 (`echarts/core` + модульная регистрация: bar, line, pie, map, visualMap, markLine), карта — `world-atlas/countries-110m.json` + `topojson-client` (сопоставление стран по ISO3).
- **ETL и проверка:** Python 3, `pymupdf` для чтения таблиц PDF; `validate_data.py` без внешних зависимостей.
- **Тесты:** Playwright (Chromium через установленный Chrome, `channel: 'chrome'`).
- **Деплой:** GitHub Pages, ветка `gh-pages` (собранный `dist/`), плюс готовый workflow для GitHub Actions.

## Структура репозитория

```text
├── SPEC.md                          # техническое задание
├── README.md
├── docs/
│   ├── deploy.workflow.yml          # шаблон GitHub Actions workflow (validate → build → deploy)
│   └── screenshots/                 # скриншоты для README
├── scripts/
│   ├── extract_data.py              # ETL: raw CSV + PDF → public/data/*.json
│   ├── validate_data.py             # 106 проверок-якорей, схем и покрытия
│   ├── pdf_tables.py                # чтение агрегированных таблиц из cd6709en.pdf
│   └── country_names_ru.json        # русские названия 236 стран/территорий
├── public/
│   ├── .nojekyll
│   ├── favicon.svg
│   └── data/                        # сгенерированные JSON (коммитятся)
│       ├── metadata.json            # версия, DOI, лицензия, глоссарий, матрица покрытия
│       ├── overview.json            # KPI, климатические зоны, топ-10, 236 стран для карты
│       ├── extent.json              # площади 1990–2025, net change, обезлесение, OWL
│       ├── characteristics.json     # состав, запас, биомасса, углерод, особые экосистемы
│       ├── disturbances.json        # пожары, вредители, болезни, погода, деградация
│       ├── governance.json          # назначение, ООПТ, планы управления, восстановление, собственность
│       └── tables.json              # исходные таблицы для вкладки «О данных»
├── src/
│   ├── App.tsx                      # каркас, hash-роутинг, шапка, hero, футер
│   ├── i18n/                        # ru.json, en.json (349 ключей), провайдер и t()
│   ├── lib/                         # dataLoader, formatters, export CSV/PNG, тема графиков, world map
│   ├── components/                  # ChartCard, EChart, CoverageBadge, KpiCard, Segmented, DisclaimerModal
│   └── views/                       # OverviewView, ExtentView, CarbonView, DisturbancesView, GovernanceView, MethodologyView
├── tests/e2e/smoke.spec.ts          # 12 Playwright-тестов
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
   # распаковать архив в raw/fra/bulk_wo/
   ```

2. **Отчёт** `cd6709en.pdf` (в `raw/cd6709en.pdf`) — агрегированные таблицы 9, 36, 39, 42, 44, 49, 50, 54, 55, 56, 59, 62, 65, 68, 71, 73, 74, 75, 76, 77, 79, 80 и рисунки 2 и 7. Они нужны там, где ФАО заполняет пропуски стран оценками (запас древесины, углерод, ООПТ, планы управления, собственность).

```bash
python -m pip install pymupdf
python scripts/extract_data.py      # пересобирает public/data/*.json
python scripts/validate_data.py     # 106 проверок; все должны быть PASS
```

`validate_data.py` сверяет ключевые агрегаты с контрольными значениями отчёта (площадь лесов 4 140 217 тыс. га, доли климатических зон 45/28/17/11%, чистое изменение −10 695 / −3 677 / −4 122 тыс. га/год, обезлесение 10,9 vs расширение 6,78 млн га/год, запас 629 941 млн м³, биомасса 708 858 млн т, углерод 713 908 млн т по 5 пулам, ООПТ 812 953 тыс. га, планы управления 2 129 285 тыс. га, восстановление 190 475 / 43 984 тыс. га, собственность 71/24/4%, пожары 261 / 127 млн га, вредители/болезни/погода 31 441 / 6 125 / 3 486 тыс. га, РФ 832 630 / +942 / 306 645 / 125 677), проверяет отсутствие `NaN/Infinity`, наличие бейджей покрытия и эффект тогла «Россия отдельно от Европы».

## Разработка

```bash
npm ci
npm run dev          # http://localhost:5173/fra2025-dashboard/
npm run build        # tsc --noEmit && vite build → dist/
npm run preview      # http://localhost:4173/fra2025-dashboard/
npm run test:e2e     # Playwright: 12 тестов (нужен установленный Chrome)
```

`base` для GitHub Pages задан в `vite.config.ts` (`/fra2025-dashboard/`, переопределяется переменной `VITE_BASE`). Все JSON грузятся только через `import.meta.env.BASE_URL + 'data/…'`, роутинг — через `window.location.hash`, поэтому прямые ссылки на вкладки работают без 404.

## Тесты

`tests/e2e/smoke.spec.ts` (Playwright, 12 тестов, все проходят):

- рендер обзора: 6 KPI, карта и графики, все JSON грузятся с префиксом `/fra2025-dashboard/data/`, 0 ошибок консоли и 0 ответов 404;
- все 6 вкладок в **RU** и **EN** рендерят непустые `<canvas>` (или таблицы для «О данных»), без «сырых» i18n-ключей;
- hash-навигация, переключение языка и темы с сохранением после перезагрузки;
- тогл «Россия отдельно от Европы» реально меняет цифры Европы (29,9% → 2,1%, 10% → 53%);
- фильтр региона влияет на график-тренд и сохраняется в URL;
- мобильный 390×844: нет горизонтального скролла страницы на всех вкладках;
- экспорт PNG (с подписью источника на изображении) и CSV;
- модалка «О проекте» со ссылками DOI и FAO elearning Academy, закрытие по Escape;
- бейджи охвата для показателей с охватом < 95%.

## Деплой

- **Живой сайт:** https://nadiopt-cell.github.io/fra2025-dashboard/ — GitHub Pages, источник `gh-pages` (собранный `dist/`, ветка `gh-pages`).
- **GitHub Actions (заготовка):** `docs/deploy.workflow.yml` (и локальная копия `.github/workflows/deploy.yml`) запускается на `push` в `main` и `workflow_dispatch` и выполняет цепочку `validate` (Python-проверка данных) → `build` (Node 22, `npm ci && npm run build`, `upload-pages-artifact`) → `deploy` (`actions/deploy-pages`). Чтобы включить этот способ, скопируйте `docs/deploy.workflow.yml` в `.github/workflows/deploy.yml`, отправьте его в репозиторий токеном с правом `workflow` и переключите источник Pages на **GitHub Actions**.

Обновление сайта вручную (текущая схема):

```bash
npm run build
# содержимое dist/ (включая .nojekyll) коммитится в ветку gh-pages
```

## Лицензия и цитирование

Данные и оригинальный отчёт распространяются по лицензии **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/).
При использовании указывайте: *FAO. 2025. Global Forest Resources Assessment 2025. Rome. https://doi.org/10.4060/cd6709en*.

Проверка сертификата FAO elearning Academy: https://elearning.fao.org/admin/tool/certificate/index.php?code=2868931947NV

Независимая адаптация: FRA 2025 Interactive Explorer. Использование логотипа ФАО запрещено.
