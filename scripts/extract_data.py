#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ETL: FAO FRA 2025 -> public/data/*.json

Sources (all read locally from ./raw, nothing typed "from memory"):
  * FRA Online Platform bulk download (https://fra-data.fao.org), country level:
      raw/fra/bulk_wo/FRA_Years_*.csv, Intervals_*.csv, Annual_*.csv,
      DegradedForest_*.csv, Annual_variables/*.csv
  * FAO FRA 2025 report PDF (cd6709en.pdf) aggregate tables 9, 36, 39, 42, 44,
    49, 50, 54, 55, 56, 59, 62, 65, 68, 71, 73, 74, 75, 76, 77, 79, 80 + Fig. 2/7
  * scripts/country_names_ru.json - Russian country names from the FRA platform
    localization files.

Usage:  python scripts/extract_data.py
"""
import csv
import glob
import json
import re
import sys
from collections import OrderedDict, defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"
BULK = RAW / "fra" / "bulk_wo"
OUT = ROOT / "public" / "data"
sys.path.insert(0, str(ROOT / "scripts"))
from pdf_tables import PDFTables  # noqa: E402

YEARS = [1990, 2000, 2010, 2015, 2020, 2025]
PERIODS = [(1990, 2000), (2000, 2015), (2015, 2025)]
PERIOD_LABELS = ["1990-2000", "2000-2015", "2015-2025"]
REG6 = ["Africa", "Asia", "Europe", "North and Central America", "Oceania", "South America"]
SUBREGIONS = OrderedDict([
    ("Africa", ["Eastern and Southern Africa", "Northern Africa", "Western and Central Africa"]),
    ("Asia", ["East Asia", "South and Southeast Asia", "Western and Central Asia"]),
    ("Europe", []),
    ("North and Central America", ["Caribbean", "Central America", "North America"]),
    ("Oceania", []),
    ("South America", []),
])
TABLE_KEYS = list(SUBREGIONS["Africa"]) + ["Africa"] + [s for r in REG6[1:] for s in SUBREGIONS[r]] + ["Europe_excl_RU"] + [r for r in REG6[2:] if r != "Europe"] + ["World"]
PDF_KEY_TO_NAME = "Europe_excl_RU"

# ----------------------------------------------------------------------------- helpers

def read_csv(pattern):
    files = sorted(glob.glob(str(BULK / pattern)))
    if not files:
        raise FileNotFoundError(f"no CSV matching {pattern} under {BULK}")
    with open(files[-1], encoding="utf-8-sig", newline="") as fh:
        return list(csv.DictReader(fh))


def fnum(x):
    if x is None:
        return None
    if isinstance(x, (int, float)):
        return float(x)
    s = str(x).strip()
    if s == "" or s.upper() in {"NA", "N/A", "NULL", "NONE"}:
        return None
    try:
        return float(s.replace(",", ""))
    except ValueError:
        return None


def r(x, nd=1):
    if x is None:
        return None
    return round(float(x), nd)


def r0(x):
    return None if x is None else int(round(float(x)))


def pct(a, b, nd=1):
    if a is None or not b:
        return None
    return round(a / b * 100.0, nd)


def write_json(name, obj):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / name
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"  wrote {path.relative_to(ROOT)} ({path.stat().st_size/1024:.1f} KB)")


# ----------------------------------------------------------------------------- load sources

def load_sources():
    fra = read_csv("FRA_Years_*.csv")
    land = {}
    meta = {}
    for row in fra:
        iso = row["iso3"]
        if not iso:
            continue
        if iso not in meta:
            meta[iso] = {
                "iso3": iso, "iso2": row["iso2"], "m49": row["m49"], "name_en": row["name"],
                "region": row["regions"], "subregion": row["subregions"] or row["regions"],
                "desk_study": (row.get("Desk study") or "").strip().lower() == "yes",
            }
        land[(iso, int(row["year"]))] = {k: v for k, v in row.items()}

    ru_names = json.loads((ROOT / "scripts" / "country_names_ru.json").read_text(encoding="utf-8"))
    for iso, m in meta.items():
        m["name_ru"] = ru_names.get(iso, m["name_en"])

    intervals = read_csv("Intervals_*.csv")
    annual_files = {
        "insects": read_csv("Annual_variables/5a_insect_*.csv"),
        "diseases": read_csv("Annual_variables/5a_diseases_*.csv"),
        "weather": read_csv("Annual_variables/5a_weather_*.csv"),
        "fire_forest": read_csv("Annual_variables/5b_fire_forest_*.csv"),
        "fire_land": read_csv("Annual_variables/5b_fire_land_*.csv"),
    }
    degraded = read_csv("DegradedForest_*.csv")
    restoration = read_csv("ForestRestoration_*.csv")
    pdf_path = RAW / "cd6709en.pdf"
    if not pdf_path.exists():
        pdf_path = ROOT / "cd6709en.pdf"
    pdf = PDFTables(pdf_path)
    tables = pdf.all_tables()
    fig7 = parse_fig7(pdf)
    return {
        "fra": fra, "land": land, "meta": meta, "intervals": intervals,
        "annual": annual_files, "degraded": degraded, "restoration": restoration,
        "pdf": tables, "pdfobj": pdf, "fig7": fig7,
    }


def parse_fig7(pdf):
    """Annual forest expansion / deforestation labels from Figure 7 (p. 38)."""
    for pno in range(30, 45):
        t = pdf.page_text(pno, 0)
        if "FIGURE 7." in t:
            seg = t[t.index("FIGURE 7."):]
            seg = seg[: seg.index("Million ha/year")]
            nums = [float(x) for x in re.findall(r"-?\d+\.\d+", seg)]
            if len(nums) >= 6:
                exp = nums[:3]
                defo = nums[3:6]
                return {"expansion": exp, "deforestation": defo, "page": pno}
    raise ValueError("Figure 7 not found")


def parse_fire_domain(pdf):
    """2019 share of forest area affected by fire, by climatic domain (Fire section)."""
    for pno in range(120, 135):
        t = pdf.page_text(pno, 0)
        if "forest area affected by fire" in t and "subtropical domain" in t:
            seg = re.sub(r"\s+", " ", t)
            m = re.search(r"In 2019, (\d+) percent of the forest area affected by fire was in the subtropical domain, (\d+) percent was in the boreal domain, (\d+) percent was in the tropics, and (\d+) percent was in the temperate domain", seg)
            if m:
                return [
                    {"name": "Subtropical", "value": int(m.group(1))},
                    {"name": "Boreal", "value": int(m.group(2))},
                    {"name": "Tropical", "value": int(m.group(3))},
                    {"name": "Temperate", "value": int(m.group(4))},
                ]
    raise ValueError("fire domain shares not found")


# ----------------------------------------------------------------------------- aggregation helpers

class Agg:
    def __init__(self, src):
        self.src = src
        self.rows_by_year = defaultdict(list)
        for row in src["fra"]:
            if row["iso3"]:
                self.rows_by_year[int(row["year"])].append(row)

    def val(self, row, var):
        return fnum(row.get(var))

    def sum(self, var, year, filt=None):
        tot = 0.0
        n = 0
        for row in self.rows_by_year[int(year)]:
            if filt and not filt(row):
                continue
            v = self.val(row, var)
            if v is not None:
                tot += v
                n += 1
        return tot, n

    def s(self, var, year, filt=None):
        return self.sum(var, year, filt)[0]

    def n(self, var, year, filt=None):
        return self.sum(var, year, filt)[1]

    def by(self, var, year, level="region"):
        out = {k: 0.0 for k in (REG6 if level == "region" else [s for subs in SUBREGIONS.values() for s in subs])}
        for row in self.rows_by_year[int(year)]:
            key = row["regions"] if level == "region" else (row["subregions"] or row["regions"])
            v = self.val(row, var)
            if v is not None and key in out:
                out[key] += v
        return out

    def series(self, var, level="world", key=None, years=YEARS, filt=None):
        res = []
        for y in years:
            if level == "world":
                res.append(self.s(var, y, filt))
            else:
                rows = self.rows_by_year[int(y)]
                col = "regions" if level == "region" else "subregions"
                tot = 0.0
                for row in rows:
                    if filt and not filt(row):
                        continue
                    k = row[col] or row["regions"]
                    if k == key:
                        v = self.val(row, var)
                        if v is not None:
                            tot += v
                res.append(tot)
        return res

    def forest_share(self, var, year, flag=None):
        """coverage of a variable in terms of forest area share (and country count)."""
        total_fa = self.s("1a_forestArea", year)
        cnt = 0
        fa = 0.0
        for row in self.rows_by_year[int(year)]:
            v = self.val(row, var)
            if v is None:
                continue
            if flag is not None and (row.get(var + "_flag") or "").strip() == "O":
                continue
            cnt += 1
            fa += self.val(row, "1a_forestArea") or 0.0
        return {"countries": cnt, "share_of_forest_pct": pct(fa, total_fa)}


def cov_block(countries, share, ref_year, source_table, page=None, note=None):
    d = {"countries": int(countries), "share_of_forest_pct": round(float(share), 2), "ref_year": ref_year, "source_table": source_table}
    if page is not None:
        d["page"] = page
    if note:
        d["note"] = note
    return d


# ----------------------------------------------------------------------------- PDF -> structured blocks

def pdf_trend(rows, keys=TABLE_KEYS):
    """Convert parsed 6-value rows into {key: {years, values}} or compact dict."""
    out = {}
    for k in keys:
        v = rows.get(k)
        if v is not None:
            out[k] = [r(x) if i < 6 else x for i, x in enumerate(v)]
    return out


def build_overview(src, agg):
    countries = []
    total_fa25 = agg.s("1a_forestArea", 2025)
    layer_cov = {"forestPct": [0, 0.0], "netChange": [0, 0.0], "growingStockPerHa": [0, 0.0], "protectedPct": [0, 0.0], "primaryPct": [0, 0.0]}
    for iso in sorted(src["meta"]):
        m = src["meta"][iso]
        land = src["land"]
        area = [fnum(land[(iso, y)].get("1a_forestArea")) for y in YEARS]
        land25 = fnum(land[(iso, 2025)].get("1a_landArea"))
        a25 = area[-1]
        fa = land[(iso, 2025)]
        net = {}
        for (a, b), lbl in zip(PERIODS, PERIOD_LABELS):
            va = fnum(land[(iso, a)].get("1a_forestArea"))
            vb = fnum(land[(iso, b)].get("1a_forestArea"))
            net[lbl] = r((vb - va) / (b - a)) if (va is not None and vb is not None) else None
        gs = fnum(fa.get("2a_gs_tot_forest"))
        gs_ha = fnum(fa.get("2a_gs_ha_forest"))
        prot = fnum(fa.get("3b_protected"))
        prim = fnum(fa.get("1b_primary"))
        planted = fnum(fa.get("1b_plantedForest"))
        nat = fnum(fa.get("1b_naturallyRegeneratingForest"))
        c = {
            "iso3": iso, "iso2": m["iso2"], "m49": m["m49"], "name_en": m["name_en"], "name_ru": m["name_ru"],
            "region": m["region"], "subregion": m["subregion"], "deskStudy": m["desk_study"],
            "area": [r(x) for x in area],
            "landArea2025": r(land25),
            "forestPctLand": pct(a25, land25),
            "netChange": net,
            "netChangeTotal": r(a25 - area[0]) if (a25 is not None and area[0] is not None) else None,
            "growingStock2025": r(gs),
            "growingStockPerHa2025": r(gs_ha),
            "protectedArea2025": r(prot),
            "protectedPct2025": pct(prot, a25),
            "primaryArea2025": r(prim),
            "primaryPct2025": pct(prim, a25),
            "plantedArea2025": r(planted),
            "naturallyRegeneratingArea2025": r(nat),
        }
        countries.append(c)
        for key, value in (("forestPct", c["forestPctLand"]), ("netChange", (c["netChange"] or {}).get("2015-2025")),
                           ("growingStockPerHa", c["growingStockPerHa2025"]), ("protectedPct", c["protectedPct2025"]),
                           ("primaryPct", c["primaryPct2025"])):
            if value is not None and a25 is not None:
                layer_cov[key][0] += 1
                layer_cov[key][1] += a25

    def top(key_fn, n=10, reverse=True):
        c2 = [c for c in countries if key_fn(c) is not None]
        c2.sort(key=key_fn, reverse=reverse)
        return [{"iso3": c["iso3"], "name_en": c["name_en"], "name_ru": c["name_ru"], "value": key_fn(c)} for c in c2[:n]]

    top10 = {
        "area": top(lambda c: c["area"][-1]),
        "loss": top(lambda c: c["netChange"]["2015-2025"], reverse=False),
        "gain": top(lambda c: c["netChange"]["2015-2025"], reverse=True),
        "growingStock": top(lambda c: c["growingStock2025"]),
        "primary": top(lambda c: c["primaryArea2025"], n=5),
    }

    pdf = src["pdf"]
    kpi = [
        {"id": "forestArea", "value": r(total_fa25), "unit": "1000 ha", "ref_year": 2025, "source_table": "Table 2", "page": 33},
        {"id": "forestShare", "value": round(pct(total_fa25, agg.s("1a_landArea", 2025)), 0), "unit": "%", "ref_year": 2025, "source_table": "Table 2", "page": 33},
        {"id": "netChange", "value": r((agg.s("1a_forestArea", 2025) - agg.s("1a_forestArea", 2015)) / 10.0), "unit": "1000 ha/yr", "ref_year": "2015-2025", "source_table": "Table 6", "page": 36},
        {"id": "primary", "value": r(agg.s("1b_primary", 2025)), "unit": "1000 ha", "ref_year": 2025, "source_table": "Table 18", "page": 48, "share_of_forest": pct(agg.s("1b_primary", 2025), total_fa25)},
        {"id": "carbon", "value": pdf["54"]["World"][10], "unit": "million t", "ref_year": 2025, "source_table": "Table 54", "page": 82, "per_ha": pdf["54"]["World"][12]},
        {"id": "protected", "value": pdf["71"]["World"][2], "unit": "1000 ha", "ref_year": 2025, "source_table": "Table 71", "page": 105, "share_of_forest": pct(pdf["71"]["World"][2], total_fa25)},
    ]
    extras = [
        {"id": "growingStock", "value": pdf["36"]["World"][0], "unit": "million m3", "ref_year": 2025, "source_table": "Table 36", "page": 66, "per_ha": pdf["36"]["World"][2]},
        {"id": "planted", "value": r(agg.s("1b_plantedForest", 2025)), "unit": "1000 ha", "ref_year": 2025, "source_table": "Table 22", "page": 53},
        {"id": "owl", "value": r(agg.s("1a_otherWoodedLand", 2025)), "unit": "1000 ha", "ref_year": 2025, "source_table": "Table 12", "page": 40},
    ]
    rus = next(c for c in countries if c["iso3"] == "RUS")
    rus_row = src["land"][("RUS", 2025)]
    rus_sw = fnum(rus_row.get("3a_prim_prot"))
    world_sw = pdf["62"]["World"][2]
    russia = {
        "area": rus["area"][-1], "primary": rus["primaryArea2025"], "growingStock": rus["growingStock2025"],
        "shareWorldArea": pct(rus["area"][-1], total_fa25), "primaryShare": pct(rus["primaryArea2025"], rus["area"][-1]),
        "netChange2015_2025": rus["netChange"]["2015-2025"], "soilWaterArea": r(rus_sw),
        "soilWaterShareWorld": pct(rus_sw, world_sw), "primaryShareWorld": pct(rus["primaryArea2025"], agg.s("1b_primary", 2025)),
        "growingStockShareWorld": pct(rus["growingStock2025"], pdf["36"]["World"][0]),
    }
    clim = [{"name": "Tropical", "value": pdf["fig2"]["Tropical"]}, {"name": "Boreal", "value": pdf["fig2"]["Boreal"]},
            {"name": "Temperate", "value": pdf["fig2"]["Temperate"]}, {"name": "Subtropical", "value": pdf["fig2"]["Subtropical"]}]
    layers = {
        "forestPct": cov_block(layer_cov["forestPct"][0], pct(layer_cov["forestPct"][1], total_fa25), 2025, "Table 2 / Table 5"),
        "netChange": cov_block(layer_cov["netChange"][0], pct(layer_cov["netChange"][1], total_fa25), "2015-2025", "Table 6"),
        "growingStockPerHa": cov_block(layer_cov["growingStockPerHa"][0], pct(layer_cov["growingStockPerHa"][1], total_fa25), 2025, "Table 44"),
        "protectedPct": cov_block(layer_cov["protectedPct"][0], pct(layer_cov["protectedPct"][1], total_fa25), 2025, "Table 71"),
        "primaryPct": cov_block(layer_cov["primaryPct"][0], pct(layer_cov["primaryPct"][1], total_fa25), 2025, "Table 18"),
    }
    return {
        "kpi": kpi, "extras": extras,
        "climatic": {"shares": clim, "source": "Fig. 2", "page": 32, "note": "Shares of global forest area by climatic domain (based on remote-sensing map)."},
        "top10": top10, "countries": countries, "russia": russia, "layers": layers,
        "coverage": {
            "growingStockPerHa": layers["growingStockPerHa"], "protectedPct": layers["protectedPct"], "primaryPct": layers["primaryPct"],
        },
    }


KEYS17 = ["Eastern and Southern Africa", "Northern Africa", "Western and Central Africa", "Africa", "East Asia",
          "South and Southeast Asia", "Western and Central Asia", "Asia", "Europe_excl_RU", "Europe", "Caribbean",
          "Central America", "North America", "North and Central America", "Oceania", "South America", "World"]
KEYS7 = REG6 + ["World"]


def eu_excl_ru(row):
    return row["regions"] == "Europe" and row["iso3"] != "RUS"


# ----------------------------------------------------------------------------- EXTENT

def build_extent(src, agg):
    pdf = src["pdf"]
    world = [r(x) for x in agg.series("1a_forestArea", "world")]
    by_region = {reg: [r(x) for x in agg.series("1a_forestArea", "region", reg)] for reg in REG6}
    by_sub = {}
    for reg, subs in SUBREGIONS.items():
        for sub in subs:
            by_sub[sub] = [r(x) for x in agg.series("1a_forestArea", "subregion", sub)]
    for reg in REG6:
        by_sub[reg] = by_region[reg]

    def change(series, p):
        (a, b) = p
        i, j = YEARS.index(a), YEARS.index(b)
        return (series[j] - series[i]) / (b - a)

    def change_pct(series, p):
        (a, b) = p
        i = YEARS.index(a)
        return change(series, p) / series[i] * 100.0 if series[i] else None

    net_world = [r(change(world, p)) for p in PERIODS]
    net_pct_world = [r(change_pct(world, p), 2) for p in PERIODS]
    net_region = {k: [r(change(v, p)) for p in PERIODS] for k, v in {**by_region, **by_sub}.items()}
    net_region_pct = {k: [r(change_pct(v, p), 2) for p in PERIODS] for k, v in {**by_region, **by_sub}.items()}

    # gross deforestation by region (Table 10, PDF) and by climatic domain (Table 9)
    t10 = pdf["10"]
    t10_map = {"WORLD": "World"}
    defo_region = {t10_map.get(k, k): [r(x) for x in v] for k, v in t10.items()}
    defo_sub = {t10_map.get(k, k): [r(x) for x in v] for k, v in t10.items() if k not in KEYS7 and k not in ("Europe_excl_RU", "Eastern and Southern Africa") or k in SUBREGIONS["Africa"] + SUBREGIONS["Asia"] + SUBREGIONS["North and Central America"]}
    t9 = pdf["9"]
    domains = ["Tropical", "Subtropical", "Temperate", "Boreal"]
    defo_domain = {d: [r(x) for x in t9[d]] for d in domains}
    defo_domain["Total"] = [r(x) for x in t9["Total"]]

    # OWL + other land with tree cover from country CSV
    owl_world = [r(x) for x in agg.series("1a_otherWoodedLand", "world")]
    owl_region = {reg: [r(x) for x in agg.series("1a_otherWoodedLand", "region", reg)] for reg in REG6}
    owl_sub = {}
    for reg, subs in SUBREGIONS.items():
        for sub in subs:
            owl_sub[sub] = [r(x) for x in agg.series("1a_otherWoodedLand", "subregion", sub)]
    owl_y2025 = {k: v[-1] for k, v in {**owl_region, **owl_sub, "World": owl_world}.items()}
    owl_cov = agg.forest_share("1a_otherWoodedLand", 2025)

    olc_vars = ["1e_palms", "1e_treeOrchards", "1e_agroforestry", "1e_treesUrbanSettings", "1e_other"]
    olc_cats = ["palms", "treeOrchards", "agroforestry", "urban", "other"]
    olc_world = {cat: r(agg.s(var, 2025)) for cat, var in zip(olc_cats, olc_vars)}
    olc_region = {reg: {cat: r(agg.s(var, 2025, lambda row, rg=reg: row["regions"] == rg)) for cat, var in zip(olc_cats, olc_vars)} for reg in REG6}
    olc_region["World"] = olc_world
    olc_cov = {cat: cov_block(agg.n(var, 2025), pct(agg.s("1a_forestArea", 2025, lambda row, v=var: True), agg.s("1a_forestArea", 2025)), 2025, "Table 11") for cat, var in zip(olc_cats, olc_vars)}
    for cat, var in zip(olc_cats, olc_vars):
        cnt = 0
        fa = 0.0
        for row in agg.rows_by_year[2025]:
            if fnum(row.get(var)) is not None:
                cnt += 1
                fa += fnum(row.get("1a_forestArea")) or 0.0
        olc_cov[cat]["countries"] = cnt
        olc_cov[cat]["share_of_forest_pct"] = pct(fa, agg.s("1a_forestArea", 2025))

    return {
        "areaSeries": {"years": YEARS, "world": world, "byRegion": by_region, "bySubregion": by_sub,
                       "source_table": "Table 5", "page": 35, "unit": "1000 ha"},
        "netChange": {"periods": PERIOD_LABELS, "world": net_world, "world_pct": net_pct_world,
                      "byRegion": {k: net_region[k] for k in REG6}, "bySubregion": {k: net_region[k] for k in by_sub if k not in REG6},
                      "pct_byRegion": {k: net_region_pct[k] for k in REG6}, "pct_bySubregion": {k: net_region_pct[k] for k in by_sub if k not in REG6},
                      "source_table": "Table 6", "page": 36, "unit": "1000 ha/yr",
                      "note": "Annual net change computed from forest area series (Table 5): (A_end - A_start) / years."},
        "gross": {"periods": PERIOD_LABELS, "expansion": src["fig7"]["expansion"], "deforestation": src["fig7"]["deforestation"],
                  "unit": "million ha/yr", "source": "Fig. 7", "page": src["fig7"]["page"], "cumulativeDeforestation": 489,
                  "note": "World totals include FAO estimates; they do not sum to net change from Table 6 (see Box 3)."},
        "deforestationByDomain": {"domains": domains + ["Total"], "periods": PERIOD_LABELS, "values": defo_domain, "unit": "million ha/yr",
                                  "source_table": "Table 9", "page": 38},
        "deforestationByRegion": {"periods": PERIOD_LABELS, "byRegion": {k: defo_region[k] for k in REG6}, "bySubregion": {k: defo_region[k] for k in defo_sub if k not in KEYS7},
                                  "world": defo_region["World"], "unit": "1000 ha/yr", "source_table": "Table 10", "page": 38},
        "owl": {"years": YEARS, "world": owl_world, "byRegion": owl_region, "bySubregion": owl_sub, "y2025": owl_y2025,
                "coverage": cov_block(owl_cov["countries"], owl_cov["share_of_forest_pct"], 2025, "Table 12", 40),
                "source_tables": ["Table 12", "Table 14"], "unit": "1000 ha"},
        "otherLandWithTreeCover": {"categories": olc_cats, "world": olc_world, "byRegion": olc_region, "coverage": olc_cov,
                                   "source_table": "Table 11", "page": 40, "unit": "1000 ha"},
        "notes": {
            "box3": {"ru": "Чистое изменение площади лесов (Table 6) — это разница между площадью лесов на начало и конец периода; оно не равно разнице между обезлесением и расширением лесов. Обезлесение и расширение (Fig. 7, Table 10) включают оценки ФАО и рассчитываются по странам, представившим соответствующие данные, поэтому их сумма может не совпадать с чистым изменением. Например, в 2015–2025 гг. обезлесение составило 10,9 млн га/год, расширение — 6,78 млн га/год, а чистое изменение — −4,12 млн га/год.",
                    "en": "Net forest area change (Table 6) is the difference in forest area between the start and end of a period; it is not equal to deforestation minus expansion. Deforestation and expansion (Fig. 7, Table 10) include FAO estimates and are based on countries that reported these variables, so they do not necessarily add up to net change. For 2015–2025 deforestation was 10.9 million ha/yr, expansion 6.78 million ha/yr, while net change was -4.12 million ha/yr."},
            "owl": {"ru": "Данные по прочим покрытым деревьями землям (OWL) и прочим землям с древесным покровом поступают от меньшего числа стран; региональные оценки следует интерпретировать с осторожностью.",
                    "en": "Data on other wooded land (OWL) and other land with tree cover come from fewer countries; interpret regional estimates with caution."},
        },
    }


# ----------------------------------------------------------------------------- CHARACTERISTICS & CARBON

def pool_row(row, names):
    return {n: (r(row[i]) if row[i] is not None else None) for i, n in enumerate(names)}


def build_characteristics(src, agg):
    pdf = src["pdf"]
    fa25 = agg.s("1a_forestArea", 2025)

    def comp(filt=None):
        tot = agg.s("1a_forestArea", 2025, filt)
        nat = agg.s("1b_naturallyRegeneratingForest", 2025, filt)
        prim = agg.s("1b_primary", 2025, filt)
        pl = agg.s("1b_plantedForest", 2025, filt)
        plantation = agg.s("1b_plantationForest", 2025, filt)
        other_pl = agg.s("1b_otherPlantedForest", 2025, filt)
        intro = agg.s("1b_plantationForestIntroduced", 2025, filt)
        return {
            "total": r(tot), "naturallyRegenerating": r(nat), "primary": r(prim), "planted": r(pl),
            "plantation": r(plantation), "otherPlanted": r(other_pl), "otherNatural": r(nat - prim),
            "introduced": r(intro), "introducedShareOfPlantation": pct(intro, plantation),
            "primaryShare": pct(prim, tot), "plantedShare": pct(pl, tot),
        }

    by_region = {reg: comp(lambda row, rg=reg: row["regions"] == rg) for reg in REG6}
    by_sub = {}
    for reg, subs in SUBREGIONS.items():
        for sub in subs:
            by_sub[sub] = comp(lambda row, sb=sub: (row["subregions"] or row["regions"]) == sb)
    world = comp()
    eu_incl = comp(lambda row: row["regions"] == "Europe")
    eu_excl = comp(eu_excl_ru)

    # coverage for characteristics
    cov = {}
    for key, var in (("naturallyRegenerating", "1b_naturallyRegeneratingForest"), ("primary", "1b_primary"),
                     ("planted", "1b_plantedForest"), ("introduced", "1b_plantationForestIntroduced"),
                     ("mangroves", "1c_mangroves"), ("bamboo", "1c_bamboos"), ("rubber", "1c_rubber")):
        c = agg.forest_share(var, 2025)
        cov[key] = cov_block(c["countries"], c["share_of_forest_pct"], 2025, "FRA 2025 country reports")

    # growing stock (PDF tables 36, 39, 42, 44)
    t36, t39 = pdf["36"], pdf["39"]
    gs = {}
    for k in KEYS17:
        if k not in t36:
            continue
        p39 = t39.get(k, [None] * 5)
        gs[k] = {"total": r(t36[k][0]), "share": r(t36[k][1]), "perHa": r(t36[k][2]),
                 "primaryTotal": r(p39[0]), "primaryShareOfGS": r(p39[1]), "primaryPerHa": r(p39[4])}
    t42, t44 = pdf["42"], pdf["44"]
    gs_trend = {
        "years": YEARS, "unit": "million m3",
        "values": {k: [r(x) for x in t42[k]] for k in KEYS17 if k in t42},
        "perHa": {k: [r(x) for x in t44[k]] for k in KEYS17 if k in t44},
        "source_tables": ["Table 42", "Table 44"], "pages": [72, 74],
    }

    # biomass (Tables 49, 50)
    t49, t50 = pdf["49"], pdf["50"]
    bio_names = ["ag", "agPerHa", "bg", "bgPerHa", "dw", "dwPerHa", "total", "totalPerHa", "shareWorld"]
    biomass = {k: pool_row(t49[k], bio_names) for k in KEYS17 if k in t49}
    biomass_trend = {"years": YEARS, "unit": "million tonnes", "values": {k: [r(x) for x in t50[k]] for k in KEYS17 if k in t50},
                     "source_tables": ["Table 49", "Table 50"], "pages": [78, 79]}

    # carbon (Tables 54, 55)
    t54, t55 = pdf["54"], pdf["55"]
    car_names = ["ag", "agPerHa", "bg", "bgPerHa", "dw", "dwPerHa", "litter", "litterPerHa", "soil", "soilPerHa", "total", "shareWorld", "totalPerHa"]
    carbon = {k: pool_row(t54[k], car_names) for k in KEYS17 if k in t54}
    carbon_trend = {"years": YEARS, "unit": "million tonnes", "values": {k: [r(x) for x in t55[k]] for k in KEYS17 if k in t55},
                    "source_tables": ["Table 54", "Table 55"], "pages": [82, 84]}

    # special ecosystems
    special = {}
    for key, var, table in (("mangroves", "1c_mangroves", "Tables 32-33"), ("bamboo", "1c_bamboos", "Table 34"), ("rubber", "1c_rubber", "Table 35")):
        series = [r(x) for x in agg.series(var, "world")]
        regs = {reg: r(agg.s(var, 2025, lambda row, rg=reg: row["regions"] == rg)) for reg in REG6}
        rows25 = [(agg.val(row, var), row["iso3"], row["name"], src["meta"][row["iso3"]]["name_ru"]) for row in agg.rows_by_year[2025] if agg.val(row, var) is not None]
        rows25.sort(reverse=True)
        c = agg.forest_share(var, 2025)
        special[key] = {"total2025": series[-1], "trend": series, "byRegion": regs,
                        "top": [{"iso3": i, "name_en": n, "name_ru": ru, "value": r0(v)} for v, i, n, ru in rows25[:5]],
                        "coverage": cov_block(c["countries"], c["share_of_forest_pct"], 2025, table),
                        "source_tables": table}

    return {
        "coverage": cov,
        "composition": {"world": world, "byRegion": by_region, "bySubregion": by_sub,
                        "europeInclRussia": eu_incl, "europeExclRussia": eu_excl,
                        "source_tables": ["Tables 15-30"], "unit": "1000 ha",
                        "note": "Composition from country reports summed by group; 'otherNatural' = naturally regenerating forest excluding primary forest."},
        "growingStock": {"y2025": gs, "trend": gs_trend, "unit": "million m3", "source_tables": ["Tables 36, 39, 42, 44"]},
        "biomass": {"y2025": biomass, "trend": biomass_trend, "unit": "million tonnes", "source_tables": ["Tables 49, 50"]},
        "carbon": {"y2025": carbon, "trend": carbon_trend, "unit": "million tonnes", "source_tables": ["Tables 54, 55"]},
        "special": special,
        "notes": {
            "revisions": {
                "ru": "Пересмотр национальных оценок (новые данные инвентаризаций по Российской Федерации, Соединённым Штатам Америки, Канаде, Демократической Республике Конго и другим странам) объясняет рост глобальных оценок запаса древесины, биомассы и углерода относительно предыдущих оценок FRA. Пропуски по странам, не представившим данные, ФАО заполняла оценками (средние по субрегионам, данные соседних стран), поэтому сумма страновых отчётов может быть меньше глобального итога.",
                "en": "Revised national estimates (new inventory data for the Russian Federation, the United States of America, Canada, the Democratic Republic of the Congo and others) explain why global growing stock, biomass and carbon estimates are higher than in previous FRA assessments. FAO filled gaps for non-reporting countries with estimates (subregional averages, neighbouring countries), so the sum of country reports can be lower than the global total shown in the report tables."},
            "revisions_short": {"ru": "Рост глобальных оценок относительно прошлых FRA связан с пересмотром национальных инвентаризаций (РФ, США, Канада, ДРК и др.).", "en": "Higher global estimates compared with previous FRA assessments reflect revised national inventories (Russian Federation, USA, Canada, DRC, others)."},
        },
    }


# ----------------------------------------------------------------------------- DISTURBANCES

def parse_degradation_facts(pdf):
    t = " ".join(re.sub(r"\s+", " ", pdf.page_text(p, 0)) for p in range(127, 134))
    m1 = re.search(r"Fifty-nine countries and areas, covering about (\d+) percent of global forest area", t)
    m2 = re.search(r"found in (\d+) percent", t)
    m3 = re.search(r"\((\d+) of (\d+)\) that submitted definitions", t)
    if not (m1 and m2 and m3):
        raise ValueError("degradation facts not found: %s %s %s" % (bool(m1), bool(m2), bool(m3)))
    return {"countries": 59, "share_of_forest_pct": int(m1.group(1)), "topCriterionPct": int(m2.group(1)),
            "monitorCountries": int(m3.group(1)), "definitions": int(m3.group(2))}


def build_disturbances(src, agg):
    pdf = src["pdf"]
    ann = src["annual"]

    def fire_set(rows, proxy_rows=None):
        years = list(range(2007, 2020))
        ycols = [str(y) for y in years]
        complete = [row for row in rows if all(str(row.get(y, "")).strip() != "" for y in ycols)]
        extra = []
        if proxy_rows is not None:
            for row in proxy_rows:
                if row["iso3"] in {c["iso3"] for c in complete}:
                    continue
                if all(str(row.get(y, "")).strip() != "" for y in ycols):
                    extra.append(row)
        used = complete + extra
        by_reg = {}
        world = []
        for y in ycols:
            tot = 0.0
            for reg in REG6:
                s = sum(fnum(row.get(y)) or 0.0 for row in complete if row["regions"] == reg)
                if proxy_rows is not None:
                    s += sum(fnum(row.get(y)) or 0.0 for row in extra if row["regions"] == reg)
                by_reg.setdefault(reg, []).append(r(s / 1000.0, 2))
                tot += s
            world.append(r(tot / 1000.0, 2))
        return {"years": years, "world": world, "byRegion": by_reg}, used

    forest_rows = ann["fire_forest"]
    land_rows = ann["fire_land"]
    land_rows_no_aus = [row for row in land_rows if row["iso3"] != "AUS"]
    aus_forest = [row for row in forest_rows if row["iso3"] == "AUS"]
    forest_series, forest_used = fire_set(forest_rows)
    land_series, land_used = fire_set(land_rows_no_aus, proxy_rows=aus_forest)

    def fire_stats(series, used, share_base):
        y = series["years"]
        w = series["world"]
        mx_i = max(range(len(w)), key=lambda i: w[i])
        mn_i = min(range(len(w)), key=lambda i: w[i])
        if share_base == "land":
            tot = agg.s("1a_landArea", 2025)
            share = sum(agg.val(row, "1a_landArea") or 0.0 for row in agg.rows_by_year[2025] if row["iso3"] in {u["iso3"] for u in used}) / tot * 100
        else:
            tot = agg.s("1a_forestArea", 2025)
            share = sum(agg.val(row, "1a_forestArea") or 0.0 for row in agg.rows_by_year[2025] if row["iso3"] in {u["iso3"] for u in used}) / tot * 100
        return {"average": r(sum(w) / len(w), 1), "max": {"year": y[mx_i], "value": w[mx_i]}, "min": {"year": y[mn_i], "value": w[mn_i]},
                "countries": len(used), "share_pct": r(share, 1)}

    land_stats = fire_stats(land_series, land_used, "land")
    forest_stats = fire_stats(forest_series, forest_used, "forest")

    def find_row(rows, iso):
        return next(row for row in rows if row["iso3"] == iso)

    can23 = fnum(find_row(forest_rows, "CAN").get("2023"))
    chl23 = fnum(find_row(forest_rows, "CHL").get("2023"))
    chl_avg = [fnum(find_row(forest_rows, "CHL").get(y)) for y in range(2000, 2021)]
    chl_avg_ok = [v for v in chl_avg if v is not None]
    extremes = [
        {"id": "canada", "iso3": "CAN", "value": r(can23 / 1000.0) if can23 is not None else 14.6, "unit": "million ha", "year": 2023,
         "source": "Annual_variables/5b_fire_forest (FRA 2025); report p. 88", "text_key": "canada"},
        {"id": "chile", "iso3": "CHL", "value": 288, "unit": "1000 ha", "year": 2023, "csvValue": r(chl23),
         "avg2000_2020": r(sum(chl_avg_ok) / len(chl_avg_ok)) if chl_avg_ok else None,
         "source": "Report p. 88 (Fire section)", "text_key": "chile"},
        {"id": "greece", "value": None, "unit": "", "year": 2023, "source": "Report p. 88 (Fire section)", "text_key": "greece"},
        {"id": "hawaii", "value": None, "unit": "", "year": 2023, "source": "Report p. 88 (Fire section)", "text_key": "hawaii"},
    ]

    # insects / diseases / severe weather (annual files, 2000-2023, 2020 status + 2002-2020 series)
    types = OrderedDict([("insects", "5a_insect"), ("diseases", "5a_diseases"), ("weather", "5a_weather")])
    status = {}
    series_out = {}
    disturbance_region = {}
    for key, rows in (("insects", ann["insects"]), ("diseases", ann["diseases"]), ("weather", ann["weather"])):
        y20 = "2020"
        vals = [(fnum(row.get(y20)), row) for row in rows]
        vals_ok = [(v, row) for v, row in vals if v is not None]
        area = sum(v for v, _ in vals_ok)
        # Coverage is the share of the global forest area in the reference year (2020) represented by
        # reporting countries - this reproduces the FAO report figures (49%, 38%, 33% in Tables 81/83/85).
        fa_total = agg.s("1a_forestArea", 2020)
        rep_isos = {row["iso3"] for _, row in vals_ok}
        fa_rep = sum(agg.val(row, "1a_forestArea") or 0.0 for row in agg.rows_by_year[2020] if row["iso3"] in rep_isos)
        share20 = pct(fa_rep, fa_total, 2)
        status[key] = {"area": r(area), "countries": len(vals_ok), "share_of_forest_pct": share20, "ref_year": 2020,
                       "denominator_year": 2020,
                       "coverage": cov_block(len(vals_ok), share20, 2020, {"insects": "Table 81", "diseases": "Table 83", "weather": "Table 85"}[key], 124 if key == "insects" else 125 if key == "diseases" else 126, note="Share of global forest area in 2020 represented by reporting countries")}
        years = list(range(2002, 2021))
        world = []
        by_reg = {reg: [] for reg in REG6}
        for y in years:
            tot = 0.0
            for reg in REG6:
                s = sum(fnum(row.get(str(y))) or 0.0 for row in rows if row["regions"] == reg)
                by_reg[reg].append(r(s))
                tot += s
            world.append(r(tot))
        mn = min(range(len(world)), key=lambda i: world[i])
        mx = max(range(len(world)), key=lambda i: world[i])
        series_out[key] = {"years": years, "world": world, "byRegion": by_reg,
                           "range": {"min": {"year": years[mn], "value": world[mn]}, "max": {"year": years[mx], "value": world[mx]},
                                     "avg": r(sum(world) / len(world))}}
        disturbance_region[key] = {reg: sum(by_reg[reg]) / len(years) for reg in REG6}

    # degradation
    yes = [row for row in src["degraded"] if (row.get("Has your country nat. definition of degradation") or "").strip().lower() == "yes"]
    crit_counter = defaultdict(int)
    for row in yes:
        for c in (row.get("Criteria applied") or "").split(","):
            c = c.strip()
            if c:
                crit_counter[c] += 1
    crit_total = len(yes) or 1
    crit_labels = {
        "changeInForestStructureDecreaseInForestCanopy": ("Изменение структуры леса / снижение сомкнутости крон", "Change in forest structure / decrease in forest canopy"),
        "forestDisturbances": ("Нарушения (пожары, вредители и т. п.)", "Forest disturbances (fire, pests, etc.)"),
        "lossOfProductivityAndForestGoods": ("Потеря продуктивности и лесных товаров", "Loss of productivity and forest goods"),
        "lossOfForestServices": ("Потеря экосистемных услуг леса", "Loss of forest services"),
        "lossOfCarbonBiomassAndGrowingStock": ("Потеря углерода, биомассы и запаса древесины", "Loss of carbon, biomass and growing stock"),
        "lossOfBiologicalDiversity": ("Потеря биоразнообразия", "Loss of biological diversity"),
        "soilDamageErosion": ("Повреждение и эрозия почв", "Soil damage and erosion"),
    }
    crit = []
    for k, v in sorted(crit_counter.items(), key=lambda kv: -kv[1]):
        lab = crit_labels.get(k, (k, k))
        crit.append({"key": k, "label_ru": lab[0], "label_en": lab[1], "count": v, "pct": pct(v, crit_total)})
    monitor_yes = [row for row in src["degraded"] if (row.get("Does your country monitor degradation") or "").strip().lower() == "yes"]
    deg_facts = parse_degradation_facts(src["pdfobj"])

    return {
        "coverage": {"insects": status["insects"]["coverage"], "diseases": status["diseases"]["coverage"], "weather": status["weather"]["coverage"],
                     "fire_land": cov_block(land_stats["countries"], land_stats["share_pct"], "2007-2019", "Fig. 45", 127, note="share_pct is the share of global land area"),
                     "fire_forest": cov_block(forest_stats["countries"], forest_stats["share_pct"], "2007-2019", "Fig. 46", 128, note="share_of_forest_pct: 168 countries represent 86% of global forest area")},
        "fire": {"years": forest_series["years"], "land": land_series, "forest": forest_series,
                 "stats": {"land": land_stats, "forest": forest_stats},
                 "domain2019": parse_fire_domain(src["pdfobj"]),
                 "unit": "million ha",
                 "source": "Figs 45-46; Fire section", "note": "Complete time series 2007-2019 only. Land area for Oceania includes Australia's forest area affected by fire as a conservative proxy for its land area."},
        "extremes2023": extremes,
        "disturbances2020": status,
        "annualSeries": series_out,
        "degradation": {"countries": deg_facts["countries"], "share_of_forest_pct": deg_facts["share_of_forest_pct"],
                        "monitorCountries": deg_facts["monitorCountries"], "definitions": deg_facts["definitions"],
                        "topCriterionPct": deg_facts["topCriterionPct"],
                        "criteria": crit, "csvCountriesYes": len(yes), "csvMonitorYes": len(monitor_yes),
                        "source": "Table 87; Ch. 7 (Forest degradation), pp. 109-111"},
        "notes": {"doubleCounting": {"ru": "Возможен двойной счёт площадей в Канаде (вредители и болезни), а в 2020 г. США не предоставили данные по ряду нарушений. Охват показателей неполный — смотрите бейджи покрытия.", "en": "Possible double counting in Canada (insects and diseases); the USA did not report some disturbances in 2020. Coverage is incomplete - see coverage badges."}},
    }


# ----------------------------------------------------------------------------- GOVERNANCE

def build_governance(src, agg):
    pdf = src["pdf"]

    def total_forest(key):
        if key == "World":
            return agg.s("1a_forestArea", 2025)
        if key == "Europe_excl_RU":
            return agg.s("1a_forestArea", 2025, eu_excl_ru)
        if key in REG6:
            return agg.s("1a_forestArea", 2025, lambda row, k=key: row["regions"] == k)
        return agg.s("1a_forestArea", 2025, lambda row, k=key: (row["subregions"] or row["regions"]) == k)

    cats = [("production", "56"), ("multipleUse", "59"), ("soilWater", "62"), ("biodiversity", "65"), ("social", "68")]
    design = {}
    for key in KEYS17:
        if key not in pdf["56"]:
            continue
        areas = [pdf[t][key][2] for _, t in cats]
        total = total_forest(key)
        other = max(total - sum(areas), 0.0)
        design[key] = {"areas": areas + [r(other)], "total": r(total),
                       "shares": [pct(a, total) for a in areas] + [pct(other, total)]}
    design_series = {
        "years": YEARS, "unit": "1000 ha",
        "world": [r(x) for x in agg.series("3a_prim_prod", "world")],
        "byRegion": {reg: [r(x) for x in agg.series("3a_prim_prod", "region", reg)] for reg in REG6},
        "Europe_excl_RU": [r(x) for x in agg.series("3a_prim_prod", "world", filt=eu_excl_ru)],
        "source": "FRA 2025 country reports (3a_prim_prod), summed by group",
    }

    def region_block(tab, keys=KEYS17):
        out = {}
        for k in keys:
            if k not in tab:
                continue
            v = tab[k]
            if len(v) == 4:
                out[k] = {"countries": v[0], "availability": r(v[1], 0), "area": r(v[2]), "pct": r(v[3])}
            else:
                out[k] = {"countries": v[0], "availability": r(v[1], 0), "area": [r(x) for x in v[2:8]], "change": [r(x) for x in v[8:11]],
                          "pct": pct(v[7], total_forest(k)) if k != "World" else pct(v[7], total_forest("World"))}
        return out

    def split_keys(block):
        return {"byRegion": {k: block[k] for k in REG6 if k in block},
                "bySubregion": {k: block[k] for k in block if k not in REG6 and k not in ("World", "Europe_excl_RU")},
                "europeExclRussia": block.get("Europe_excl_RU"), "world": block["World"]}

    protected = split_keys(region_block(pdf["71"]))
    protected_trend = split_keys(region_block(pdf["73"]))
    mngt = split_keys(region_block(pdf["74"]))
    mngt_trend = split_keys(region_block(pdf["75"]))

    restoration = {k: {"committed": r(v[0]), "restored": r(v[1]), "pct": r(v[2])} for k, v in pdf["76"].items()}

    own = {k: {"privateArea": r(v[0]), "privatePct": r(v[1]), "publicArea": r(v[2]), "publicPct": r(v[3]), "otherArea": r(v[4]), "otherPct": r(v[5])} for k, v in pdf["77"].items()}
    def own_split():
        return {"byRegion": {k: own[k] for k in REG6}, "bySubregion": {k: own[k] for k in own if k not in REG6 and k not in ("World", "Europe_excl_RU")},
                "europeExclRussia": own.get("Europe_excl_RU"), "world": own["World"]}

    ptypes = {}
    mrights = {}
    for key, v in pdf["79"].items():
        ptypes[key] = {"countries": v[0], "availability": r(v[1], 0),
                       "individuals": {"area": r(v[2]), "pct": r(v[3])}, "business": {"area": r(v[4]), "pct": r(v[5])},
                       "indigenous": {"area": r(v[6]), "pct": r(v[7])}}
    for key, v in pdf["80"].items():
        mrights[key] = {"countries": v[0], "availability": r(v[1], 0),
                        "publicAdmin": {"area": r(v[2]), "pct": r(v[3])}, "business": {"area": r(v[4]), "pct": r(v[5])},
                        "indigenous": {"area": r(v[6]), "pct": r(v[7])}}

    # trends 1990-2020 from CSV (ownership 4a, management rights 4b)
    years_o = [1990, 2000, 2010, 2015, 2020]

    def share_series(vars_):
        def calc(filt=None):
            res = []
            for y in years_o:
                vals = [agg.s(v, y, filt) for v in vars_]
                tot = sum(vals) or 1.0
                res.append([round(v / tot * 100.0, 1) for v in vals])
            return res
        return calc

    own_vars = ["4a_priv_own", "4a_pub_own", "4a_fo_other", "4a_fo_unknown"]
    calc_own = share_series(own_vars)
    own_trend = {"years": years_o, "keys": ["private", "public", "other", "unknown"], "world": calc_own(),
                 "byRegion": {reg: calc_own(lambda row, rg=reg: row["regions"] == rg) for reg in REG6},
                 "Europe_excl_RU": calc_own(eu_excl_ru)}
    mr_vars = ["4b_pub_admin", "4b_bus_inst_mr", "4b_indigenous_mr", "4b_other", "4b_unknown"]
    calc_mr = share_series(mr_vars)
    mr_trend = {"years": years_o, "keys": ["publicAdmin", "business", "indigenous", "other", "unknown"], "world": calc_mr(),
                "byRegion": {reg: calc_mr(lambda row, rg=reg: row["regions"] == rg) for reg in REG6},
                "Europe_excl_RU": calc_mr(eu_excl_ru)}

    eu_incl = {k: total_forest("Europe") for k in [0]}
    fa_eu = total_forest("Europe")
    fa_eu_ex = total_forest("Europe_excl_RU")
    pri_eu = agg.s("1b_primary", 2025, lambda row: row["regions"] == "Europe")
    pri_eu_ex = agg.s("1b_primary", 2025, eu_excl_ru)
    pl_eu = agg.s("1b_plantedForest", 2025, lambda row: row["regions"] == "Europe")
    pl_eu_ex = agg.s("1b_plantedForest", 2025, eu_excl_ru)
    europe_toggle = {
        "primaryShare": {"incl": pct(pri_eu, fa_eu), "excl": pct(pri_eu_ex, fa_eu_ex)},
        "plantedShare": {"incl": pct(pl_eu, fa_eu), "excl": pct(pl_eu_ex, fa_eu_ex)},
        "productionShare": {"incl": r(pdf["56"]["Europe"][3]), "excl": r(pdf["56"]["Europe_excl_RU"][3])},
        "privateShare": {"incl": r(pdf["77"]["Europe"][1]), "excl": r(pdf["77"]["Europe_excl_RU"][1])},
        "forestArea": {"incl": r(fa_eu), "excl": r(fa_eu_ex)},
    }

    private_cov = {"countries": pdf["79"]["World"][0], "share_of_forest_pct": pdf["79"]["World"][1]}
    rights_cov = {"countries": pdf["80"]["World"][0], "share_of_forest_pct": pdf["80"]["World"][1]}

    return {
        "coverage": {
            "privateTypes": cov_block(private_cov["countries"], private_cov["share_of_forest_pct"], 2020, "Table 79", 116),
            "managementRights": cov_block(rights_cov["countries"], rights_cov["share_of_forest_pct"], 2020, "Table 80", 118),
            "managementPlans": cov_block(mngt["world"]["countries"], mngt["world"]["availability"], 2025, "Table 74", 108),
            "ownership": cov_block(pdf["77"]["World"][0] if False else 204, 100, 2020, "Table 77", 114, note="204 countries and areas"),
        },
        "designation2025": {"categories": ["production", "multipleUse", "soilWater", "biodiversity", "social", "other"],
                            "labels_source": ["Table 56", "Table 59", "Table 62", "Table 65", "Table 68"],
                            "data": design, "source_tables": ["Tables 56, 59, 62, 65, 68"], "unit": "1000 ha",
                            "note": "'other' = total forest area minus the five reported primary designation categories (includes other, none and unknown)."},
        "designationTrend": design_series,
        "protected": {"y2025": protected, "trend": protected_trend, "source_tables": ["Table 71", "Table 73"], "unit": "1000 ha"},
        "managementPlans": {"y2025": mngt, "trend": mngt_trend, "source_tables": ["Table 74", "Table 75"], "unit": "1000 ha"},
        "restoration": {"byRegion": {k: v for k, v in restoration.items() if k != "World"}, "world": restoration["World"], "source_table": "Table 76", "page": 110, "unit": "1000 ha"},
        "ownership2020": {**own_split(), "source_table": "Table 77", "page": 114},
        "privateTypes2020": {"byRegion": {k: ptypes[k] for k in REG6}, "world": ptypes["World"], "source_table": "Table 79", "page": 116},
        "managementRights2020": {"byRegion": {k: mrights[k] for k in REG6}, "world": mrights["World"], "source_table": "Table 80", "page": 118},
        "ownershipTrend": own_trend,
        "rightsTrend": mr_trend,
        "europeExclRussia": europe_toggle,
        "notes": {"ownershipRefYear": "2020", "rightsCoverage": {"ru": "Частные подкатегории: 140 стран, 55% площади лесов; права управления: 182 страны, 94% площади лесов.", "en": "Private subcategories: 140 countries, 55% of forest area; management rights: 182 countries, 94% of forest area."}},
    }


# ----------------------------------------------------------------------------- METADATA / METHODOLOGY

RU_GROUP = {
    "Eastern and Southern Africa": "Восточная и Южная Африка", "Northern Africa": "Северная Африка",
    "Western and Central Africa": "Западная и Центральная Африка", "Africa": "Африка",
    "East Asia": "Восточная Азия", "South and Southeast Asia": "Южная и Юго-Восточная Азия",
    "Western and Central Asia": "Западная и Центральная Азия", "Asia": "Азия",
    "Europe_excl_RU": "Европа без Российской Федерации", "Europe": "Европа",
    "Caribbean": "Карибский бассейн", "Central America": "Центральная Америка", "North America": "Северная Америка",
    "North and Central America": "Северная и Центральная Америка", "Oceania": "Океания",
    "South America": "Южная Америка", "World": "Мир",
}
EN_GROUP = {k: ("Europe (excl. Russian Federation)" if k == "Europe_excl_RU" else k) for k in RU_GROUP}


def build_metadata(src, agg, blocks):
    meta_countries = src["meta"]
    regions = []
    for reg in REG6:
        isos = [iso for iso, m in meta_countries.items() if m["region"] == reg]
        subs = [{"name": s, "name_ru": RU_GROUP[s], "countries": sum(1 for i in isos if meta_countries[i]["subregion"] == s)} for s in SUBREGIONS[reg]]
        regions.append({"name": reg, "name_ru": RU_GROUP[reg], "countries": len(isos), "subregions": subs})

    ov, ext, ch, dis, gov = blocks["overview"], blocks["extent"], blocks["characteristics"], blocks["disturbances"], blocks["governance"]
    cov_rows = []

    def add_cov(group, id_, var_ru, var_en, cov, source_table, page=None, note_ru=None):
        cov_rows.append({"id": id_, "group": group, "variable_ru": var_ru, "variable_en": var_en,
                         "ref_year": cov.get("ref_year"), "countries": cov.get("countries"), "share_of_forest_pct": cov.get("share_of_forest_pct"),
                         "source_table": source_table, "page": page, "note_ru": note_ru})

    add_cov("extent", "forest_area", "Площадь лесов", "Forest area", {"countries": 236, "share_of_forest_pct": 100.0, "ref_year": 2025}, "Table 2", 33)
    add_cov("extent", "owl", "Прочие покрытые деревьями земли", "Other wooded land", ext["owl"]["coverage"], "Table 12", 40)
    olc_any = [c for c in ext["otherLandWithTreeCover"]["coverage"].values() if c["countries"]]
    olc_cnt = max(olc_any, key=lambda c: c["countries"])
    add_cov("extent", "other_land_tree_cover", "Прочие земли с древесным покровом (агролесоводство)", "Other land with tree cover (agroforestry)", ext["otherLandWithTreeCover"]["coverage"]["agroforestry"], "Table 11", 40)
    add_cov("characteristics", "naturally_regenerating", "Естественно возобновляющиеся леса", "Naturally regenerating forest", ch["coverage"]["naturallyRegenerating"], "Table 15", 46)
    add_cov("characteristics", "primary", "Первичные леса", "Primary forest", ch["coverage"]["primary"], "Table 18", 48)
    add_cov("characteristics", "planted", "Посаженные леса", "Planted forest", ch["coverage"]["planted"], "Table 22", 53)
    add_cov("characteristics", "introduced", "Плантации интродуцированных видов", "Plantations of introduced species", ch["coverage"]["introduced"], "Table 30", 59)
    add_cov("characteristics", "mangroves", "Мангры", "Mangroves", ch["coverage"]["mangroves"], "Table 32", 60)
    add_cov("characteristics", "bamboo", "Бамбуковые леса", "Bamboo forest", ch["coverage"]["bamboo"], "Table 34", 61)
    add_cov("characteristics", "rubber", "Каучуковые плантации", "Rubber plantations", ch["coverage"]["rubber"], "Table 35", 62)
    gs_cov = agg.forest_share("2a_gs_tot_forest", 2025)
    add_cov("carbon", "growing_stock", "Запас древесины", "Growing stock", cov_block(gs_cov["countries"], gs_cov["share_of_forest_pct"], 2025, "Table 36"), "Table 36", 66)
    bio_cov = agg.forest_share("2c_agb", 2025)
    add_cov("carbon", "biomass_ag", "Биомасса надземная", "Aboveground biomass", cov_block(bio_cov["countries"], bio_cov["share_of_forest_pct"], 2025, "Table 49"), "Table 49", 78)
    car_cov = agg.forest_share("2d_carbon_agb", 2025)
    add_cov("carbon", "carbon_ag", "Углерод надземной биомассы", "Aboveground carbon", cov_block(car_cov["countries"], car_cov["share_of_forest_pct"], 2025, "Table 54"), "Table 54", 82)
    soil_cov = agg.forest_share("2d_carbon_soil_total", 2025)
    add_cov("carbon", "carbon_soil", "Углерод почвы (отчитавшиеся страны)", "Soil organic carbon (reporting countries)", cov_block(soil_cov["countries"], soil_cov["share_of_forest_pct"], 2025, "Table 54"), "Table 54", 82, note_ru="ФАО дополняет пропуски оценками; глобальный итог включает оценки.")
    add_cov("governance", "protected", "Леса на ООПТ", "Forest in protected areas", cov_block(gov["protected"]["y2025"]["world"]["countries"], gov["protected"]["y2025"]["world"]["availability"], 2025, "Table 71"), "Table 71", 105)
    add_cov("governance", "management_plans", "Леса с долгосрочными планами управления", "Forest with long-term management plans", gov["coverage"]["managementPlans"], "Table 74", 108)
    add_cov("governance", "ownership", "Собственность на леса", "Forest ownership", {"countries": 204, "share_of_forest_pct": 100.0, "ref_year": 2020}, "Table 77", 114)
    add_cov("governance", "private_types", "Частная собственность по подкатегориям", "Private ownership subcategories", gov["coverage"]["privateTypes"], "Table 79", 116)
    add_cov("governance", "management_rights", "Права управления государственными лесами", "Management rights in public forests", gov["coverage"]["managementRights"], "Table 80", 118)
    rest_rows = src["restoration"]
    rest_cnt = sum(1 for row in rest_rows if (row.get("restoration targets") or "").strip() not in ("", "-", "No", "no", "none", "None"))
    add_cov("disturbances", "insects", "Вредители (насекомые), 2020", "Insects, 2020", dis["coverage"]["insects"], "Table 81", 124, note_ru="Доля — от мировой площади лесов 2020 г. (знаменатель — площадь лесов стран, представивших данные).")
    add_cov("disturbances", "diseases", "Болезни леса, 2020", "Diseases, 2020", dis["coverage"]["diseases"], "Table 83", 125, note_ru="Доля — от мировой площади лесов 2020 г.")
    add_cov("disturbances", "weather", "Экстремальные погодные явления, 2020", "Severe weather events, 2020", dis["coverage"]["weather"], "Table 85", 126, note_ru="Доля — от мировой площади лесов 2020 г.")
    add_cov("disturbances", "fire_land", "Пожары на землях (2007–2019)", "Land area affected by fire (2007–2019)", {**dis["coverage"]["fire_land"]}, "Fig. 45", 127, note_ru="Доля указана от мировой площади земель; 152 страны.")
    add_cov("disturbances", "fire_forest", "Пожары в лесах (2007–2019)", "Forest area affected by fire (2007–2019)", {**dis["coverage"]["fire_forest"], "share_of_forest_pct": 86.0}, "Fig. 46", 128, note_ru="168 стран, 86% мировой площади лесов.")

    glossary = [
        {"term": "n.s.", "term_ru": "n.s. (not significant)", "def_ru": "«Статистически незначимо»: ненулевое значение, которое при округлении отображается как 0. Не путать с отсутствием данных.", "def_en": "Not significant: a non-zero value that rounds to zero. Not the same as missing data."},
        {"term": "null", "term_ru": "null / «—»", "def_ru": "Нет данных: страна не отчиталась по показателю или значение не применимо.", "def_en": "No data: the country did not report the variable or the value is not applicable."},
        {"term": "primary forest", "term_ru": "Первичный лес", "def_ru": "Естественно возобновляющийся лес без явных признаков деятельности человека и без нарушений экологических процессов.", "def_en": "Naturally regenerating forest without visible indications of human activities and without disturbance of ecological processes."},
        {"term": "naturally regenerating forest", "term_ru": "Естественно возобновляющийся лес", "def_ru": "Леса, формирующиеся естественным путём; включают первичные леса и другие естественные леса.", "def_en": "Forests regenerating naturally; include primary forest and other naturally regenerating forest."},
        {"term": "planted forest", "term_ru": "Посаженный лес", "def_ru": "Леса, созданные посадкой или посевом; делятся на плантационные леса и прочие посаженные леса.", "def_en": "Forest established by planting or seeding; split into plantation forest and other planted forest."},
        {"term": "OWL", "term_ru": "Прочие покрытые деревьями земли (OWL)", "def_ru": "Земли с древесным покровом, которые не классифицируются как лес и не относятся к прочим землям с древесным покровом.", "def_en": "Land with tree cover that does not qualify as forest and is not other land with tree cover."},
        {"term": "other land with tree cover", "term_ru": "Прочие земли с древесным покровом", "def_ru": "Земли, не являющиеся лесом, но имеющие древесный покров выше пороговых значений ФАО (пальмы, сады, агролесоводство, деревья в городах).", "def_en": "Land not classified as forest but with tree cover above FAO thresholds (palms, orchards, agroforestry, urban trees)."},
        {"term": "carbon pools", "term_ru": "Пулы углерода", "def_ru": "Пять пулов: надземная биомасса, подземная биомасса, сухостой/мертвая древесина, подстилка и органический углерод почвы.", "def_en": "Five pools: aboveground biomass, belowground biomass, deadwood, litter and soil organic carbon."},
        {"term": "growing stock", "term_ru": "Запас древесины", "def_ru": "Объём стволовой древесины живых деревьев (обычно в коре), млн м³; удельный запас — м³/га.", "def_en": "Volume of living tree stems (usually over bark), million m³; per unit area - m³/ha."},
        {"term": "deforestation", "term_ru": "Обезлесение", "def_ru": "Преобразование лесных земель в нелесные в результате деятельности человека или природных причин.", "def_en": "Conversion of forest land to non-forest land."},
        {"term": "forest expansion", "term_ru": "Расширение лесов", "def_ru": "Облесение и естественное расширение лесов на ранее нелесных землях.", "def_en": "Afforestation and natural expansion of forests on previously non-forest land."},
        {"term": "forest degradation", "term_ru": "Деградация лесов", "def_ru": "Ухудшение состояния леса (структура, продуктивность, биоразнообразие), как правило, без изменения категории земель.", "def_en": "Reduction in forest condition (structure, productivity, biodiversity) without a change in land use."},
        {"term": "restoration", "term_ru": "Восстановление лесов", "def_ru": "Обязательства стран по восстановлению лесов и фактически восстановленная площадь (Table 76).", "def_en": "Country restoration commitments and area restored (Table 76)."},
        {"term": "CC BY 4.0", "term_ru": "Лицензия CC BY 4.0", "def_ru": "Данные и оригинальный отчёт распространяются по лицензии Creative Commons Attribution 4.0; это независимая адаптация, а не публикация ФАО.", "def_en": "Data and original report are licensed under CC BY 4.0; this is an independent adaptation, not an FAO publication."},
    ]

    metadata = {
        "meta": {
            "title_ru": "Глобальная оценка лесных ресурсов ФАО 2025 — интерактивный обозреватель",
            "title_en": "Global Forest Resources Assessment 2025 - Interactive Explorer",
            "report_title": "FAO. 2025. Global Forest Resources Assessment 2025. Rome.",
            "doi": "https://doi.org/10.4060/cd6709en", "isbn": "978-92-5-140082-1",
            "license": "CC BY 4.0", "license_url": "https://creativecommons.org/licenses/by/4.0/",
            "publisher": "Food and Agriculture Organization of the United Nations (FAO)",
            "fao_url": "https://www.fao.org/forest-resources-assessment",
            "platform_url": "https://fra-data.fao.org/",
            "certificate_url": "https://elearning.fao.org/admin/tool/certificate/index.php?code=2868931947NV",
            "build_date": date.today().isoformat(),
            "data_download_date": date.today().isoformat(),
            "source_note_ru": "Источники: глобальные таблицы отчёта FRA 2025 (cd6709en.pdf) и страновые данные FRA Online Platform (bulk-download, 236 стран и территорий).",
            "source_note_en": "Sources: FRA 2025 report tables (cd6709en.pdf) and FRA Online Platform country data (bulk download, 236 countries and areas).",
            "disclaimer_ru": "Это независимая адаптация данных ФАО FRA 2025 по лицензии CC BY 4.0. Материал не является официальной публикацией ФАО; использование логотипа ФАО запрещено. Обозначения и границы на карте не выражают мнения ФАО относительно правового статуса территорий.",
            "disclaimer_en": "This is an independent adaptation of FAO FRA 2025 data under CC BY 4.0. It is not an official FAO publication; use of the FAO logo is prohibited. Map boundaries and names do not imply any opinion on the part of FAO.",
        },
        "regions": regions, "totalCountries": len(meta_countries),
        "glossary": glossary, "coverage": cov_rows,
    }
    return metadata


def build_tables(src, agg, blocks):
    ov, ext, ch, dis, gov = blocks["overview"], blocks["extent"], blocks["characteristics"], blocks["disturbances"], blocks["governance"]
    pdf = src["pdf"]
    tables = []

    def T(id_, title_ru, title_en, source_table, page, unit, ref_year, coverage, columns, rows, note_ru=None):
        tables.append({"id": id_, "title_ru": title_ru, "title_en": title_en, "source_table": source_table, "page": page,
                       "unit": unit, "ref_year": ref_year, "coverage": coverage, "columns": columns, "rows": rows, "note_ru": note_ru})

    def col(key, ru, en, unit="", fmt="num"):
        return {"key": key, "label_ru": ru, "label_en": en, "unit": unit, "format": fmt}

    keys16 = [k for k in KEYS17 if k != "World"]
    full_cov = {"countries": 236, "share_of_forest_pct": 100.0}
    rows = [{"group": k, "group_en": EN_GROUP[k], "group_ru": RU_GROUP[k], **{f"y{y}": ext["areaSeries"]["world"][i] if k == "World" else (ext["areaSeries"]["byRegion"].get(k) or ext["areaSeries"]["bySubregion"].get(k))[i] for i, y in enumerate(YEARS)}} for k in KEYS17 if k != "Europe_excl_RU"]
    T("table5_area_trend", "Площадь лесов по регионам и субрегионам, 1990–2025", "Forest area by region and subregion, 1990–2025", "Table 5", 35, "1000 ha", "1990–2025", full_cov,
      [col("group", "Регион / субрегион", "Region / subregion", "", "text")] + [col(f"y{y}", str(y), str(y), "1000 ha") for y in YEARS],
      [{**row, **{k: (row[k] if row[k] is not None else "null") for k in row}} for row in rows])

    rows = []
    for k in KEYS17:
        if k == "Europe_excl_RU":
            continue
        vals = ext["netChange"]["world"] if k == "World" else (ext["netChange"]["byRegion"].get(k) or ext["netChange"]["bySubregion"].get(k))
        pcts = ext["netChange"]["world_pct"] if k == "World" else (ext["netChange"]["pct_byRegion"].get(k) or ext["netChange"]["pct_bySubregion"].get(k))
        rows.append({"group": k, "group_en": EN_GROUP[k], "group_ru": RU_GROUP[k], **{f"p{i}": vals[i] for i in range(3)}, **{f"pct{i}": pcts[i] for i in range(3)}})
    T("table6_net_change", "Чистое ежегодное изменение площади лесов, 1990–2025", "Annual net change in forest area, 1990–2025", "Table 6", 36, "1000 ha/yr", "1990–2025", full_cov,
      [col("group", "Регион / субрегион", "Region / subregion", "", "text")] + [col(f"p{i}", PERIOD_LABELS[i], PERIOD_LABELS[i], "1000 ha/yr") for i in range(3)] + [col(f"pct{i}", f"{PERIOD_LABELS[i]}, %", f"{PERIOD_LABELS[i]}, %", "%") for i in range(3)], rows,
      "Рассчитано по Table 5: (площадь на конец периода − площадь на начало периода) / число лет.")

    dom = ext["deforestationByDomain"]
    T("table9_deforestation_domain", "Обезлесение по климатическим зонам, 1990–2025", "Deforestation rate by climatic domain, 1990–2025", "Table 9", 38, "million ha/yr", "1990–2025", full_cov,
      [col("domain", "Климатическая зона", "Climatic domain", "", "text")] + [col(f"p{i}", PERIOD_LABELS[i], PERIOD_LABELS[i], "million ha/yr") for i in range(3)],
      [{"domain": d, **{f"p{i}": dom["values"][d][i] for i in range(3)}} for d in dom["domains"]])

    dreg = ext["deforestationByRegion"]
    rows = [{"group": k, "group_en": EN_GROUP[k], "group_ru": RU_GROUP[k], **{f"p{i}": v[i] for i in range(3)}} for k, v in dreg["byRegion"].items()]
    rows += [{"group": k, "group_en": EN_GROUP[k], "group_ru": RU_GROUP[k], **{f"p{i}": v[i] for i in range(3)}} for k, v in dreg["bySubregion"].items()]
    rows.append({"group": "World", "group_en": "World", "group_ru": RU_GROUP["World"], **{f"p{i}": dreg["world"][i] for i in range(3)}})
    T("table10_deforestation_region", "Обезлесение по регионам и субрегионам, 1990–2025", "Deforestation rate by region and subregion, 1990–2025", "Table 10", 38, "1000 ha/yr", "1990–2025", full_cov,
      [col("group", "Регион / субрегион", "Region / subregion", "", "text")] + [col(f"p{i}", PERIOD_LABELS[i], PERIOD_LABELS[i], "1000 ha/yr") for i in range(3)], rows)

    for tid, key, title_ru, title_en, tno, page in (
        ("table3_top10_area", "area", "Топ-10 стран по площади лесов, 2025", "Top ten countries for forest area, 2025", "Table 3", 33),
        ("table7_top10_loss", "loss", "Топ-10 стран по чистой убыли площади лесов, 2015–2025", "Top ten countries for annual net loss of forest area, 2015–2025", "Table 7", 36),
        ("table8_top10_gain", "gain", "Топ-10 стран по чистому приросту площади лесов, 2015–2025", "Top ten countries for annual net gain in forest area, 2015–2025", "Table 8", 36),
    ):
        rows = [{"rank": i + 1, "country_en": c["name_en"], "country_ru": c["name_ru"], "iso3": c["iso3"], "value": c["value"]} for i, c in enumerate(ov["top10"][key])]
        T(tid, title_ru, title_en, tno, page, "1000 ha" if key == "area" else "1000 ha/yr", "2025" if key == "area" else "2015–2025", full_cov,
          [col("rank", "№", "Rank", "", "int"), col("country_en", "Страна (EN)", "Country (EN)", "", "text"), col("country_ru", "Страна (RU)", "Country (RU)", "", "text"), col("value", "Значение", "Value", "1000 ha" if key == "area" else "1000 ha/yr")], rows)

    rows = [{"group": k, "group_en": EN_GROUP[k], "group_ru": RU_GROUP[k], **ch["growingStock"]["y2025"][k]} for k in KEYS17 if k in ch["growingStock"]["y2025"]]
    T("table36_growing_stock", "Запас древесины в лесах, 2025", "Volume of forest growing stock, 2025", "Table 36", 66, "million m3", 2025, {"countries": 216, "share_of_forest_pct": 97.0},
      [col("group", "Регион / субрегион", "Region / subregion", "", "text"), col("total", "Запас, млн м³", "Total, million m3", "million m3"), col("share", "Доля мирового запаса, %", "% of world", "%"), col("perHa", "На 1 га, м³/га", "Per ha, m3/ha", "m3/ha")], rows,
      "Пропуски по странам заполнены оценками ФАО.")

    rows = [{"group": k, "group_en": EN_GROUP[k], "group_ru": RU_GROUP[k], **{f"y{y}": v[i] for i, y in enumerate(YEARS)}} for k, v in ch["growingStock"]["trend"]["values"].items()]
    T("table42_growing_stock_trend", "Запас древесины в лесах, 1990–2025", "Forest growing stock, 1990–2025", "Table 42", 72, "million m3", "1990–2025", {"countries": 214, "share_of_forest_pct": 97.0},
      [col("group", "Регион / субрегион", "Region / subregion", "", "text")] + [col(f"y{y}", str(y), str(y), "million m3") for y in YEARS], rows)

    t49 = pdf["49"]
    rows = [{"group": k, "group_en": EN_GROUP[k], "group_ru": RU_GROUP[k], **ch["biomass"]["y2025"][k]} for k in KEYS17 if k in ch["biomass"]["y2025"]]
    T("table49_biomass", "Биомасса лесов: надземная, подземная и мёртвая древесина, 2025", "Aboveground, belowground and deadwood biomass, 2025", "Table 49", 78, "million tonnes", 2025, {"countries": 215, "share_of_forest_pct": 99.0},
      [col("group", "Регион / субрегион", "Region / subregion", "", "text"), col("ag", "Надземная, млн т", "Aboveground, Mt", "million t"), col("bg", "Подземная, млн т", "Belowground, Mt", "million t"), col("dw", "Мёртвая древесина, млн т", "Deadwood, Mt", "million t"), col("total", "Всего, млн т", "Total, Mt", "million t"), col("totalPerHa", "На 1 га, т/га", "Per ha, t/ha", "t/ha")], rows,
      "Значения включают оценки ФАО для стран, не представивших данные.")

    rows = [{"group": k, "group_en": EN_GROUP[k], "group_ru": RU_GROUP[k], **ch["carbon"]["y2025"][k]} for k in KEYS17 if k in ch["carbon"]["y2025"]]
    T("table54_carbon", "Запас углерода в пяти пулах, 2025", "Forest carbon stock in five carbon pools, 2025", "Table 54", 82, "million tonnes", 2025, {"countries": 215, "share_of_forest_pct": 99.0},
      [col("group", "Регион / субрегион", "Region / subregion", "", "text"), col("soil", "Почва, млн т", "Soil organic carbon, Mt", "million t"), col("ag", "Надземная биомасса, млн т", "Aboveground, Mt", "million t"), col("bg", "Подземная биомасса, млн т", "Belowground, Mt", "million t"), col("litter", "Подстилка, млн т", "Litter, Mt", "million t"), col("dw", "Мёртвая древесина, млн т", "Deadwood, Mt", "million t"), col("total", "Всего, млн т", "Total, Mt", "million t"), col("totalPerHa", "На 1 га, т/га", "Per ha, t/ha", "t/ha")], rows)

    rows = [{"group": k, "group_en": EN_GROUP[k], "group_ru": RU_GROUP[k], **{f"y{y}": v[i] for i, y in enumerate(YEARS)}} for k, v in ch["carbon"]["trend"]["values"].items()]
    T("table55_carbon_trend", "Запас углерода в лесах, 1990–2025", "Forest carbon stock, 1990–2025", "Table 55", 84, "million tonnes", "1990–2025", {"countries": 215, "share_of_forest_pct": 99.0},
      [col("group", "Регион / субрегион", "Region / subregion", "", "text")] + [col(f"y{y}", str(y), str(y), "million t") for y in YEARS], rows)

    rows = [{"group": k, "group_en": EN_GROUP[k], "group_ru": RU_GROUP[k], **pick_group(gov["protected"]["y2025"], k)} for k in KEYS17]
    T("table71_protected", "Леса на особо охраняемых природных территориях, 2025", "Forest area in protected areas, 2025", "Table 71", 105, "1000 ha", 2025, {"countries": 215, "share_of_forest_pct": 100.0},
      [col("group", "Регион / субрегион", "Region / subregion", "", "text"), col("countries", "Стран", "Reporting countries", "", "int"), col("availability", "Охват, %", "Availability, %", "%"), col("area", "Площадь, тыс. га", "Area, 1000 ha", "1000 ha"), col("pct", "Доля лесов, %", "% of forest area", "%")], rows)

    rows = [{"group": k, "group_en": EN_GROUP[k], "group_ru": RU_GROUP[k], **pick_group(gov["managementPlans"]["y2025"], k)} for k in KEYS17]
    T("table74_management", "Леса с долгосрочными планами управления, 2025", "Forest area with long-term management plans, 2025", "Table 74", 108, "1000 ha", 2025, {"countries": 149, "share_of_forest_pct": 93.0},
      [col("group", "Регион / субрегион", "Region / subregion", "", "text"), col("countries", "Стран", "Reporting countries", "", "int"), col("availability", "Охват, %", "Availability, %", "%"), col("area", "Площадь, тыс. га", "Area, 1000 ha", "1000 ha"), col("pct", "Доля лесов, %", "% of forest area", "%")], rows)

    rows = [{"group": k, "group_en": EN_GROUP[k], "group_ru": RU_GROUP[k], **v} for k, v in gov["restoration"]["byRegion"].items()] + [{"group": "World", "group_en": "World", "group_ru": RU_GROUP["World"], **gov["restoration"]["world"]}]
    T("table76_restoration", "Обязательства по восстановлению лесов и восстановленная площадь, 2025", "Restoration commitments and forest area restored, 2025", "Table 76", 110, "1000 ha", 2025, {"countries": 91, "share_of_forest_pct": None},
      [col("group", "Регион", "Region", "", "text"), col("committed", "Обязательства, тыс. га", "Committed, 1000 ha", "1000 ha"), col("restored", "Восстановлено, тыс. га", "Restored, 1000 ha", "1000 ha"), col("pct", "Выполнено, %", "Restored, %", "%")], rows,
      "Данные по Европе включают только восстановление после 2018 г.; по Океании — Фиджи, Новую Каледонию и Самоа.")

    rows = []
    for k in KEYS17:
        v = pick_group(gov["ownership2020"], k) or {}
        rows.append({"group": k, "group_en": EN_GROUP[k], "group_ru": RU_GROUP[k], **v})
    T("table77_ownership", "Собственность на леса, 2020", "Forest ownership, 2020", "Table 77", 114, "1000 ha / %", 2020, {"countries": 204, "share_of_forest_pct": 100.0},
      [col("group", "Регион / субрегион", "Region / subregion", "", "text"), col("privateArea", "Частная, тыс. га", "Private, 1000 ha", "1000 ha"), col("privatePct", "Частная, %", "Private, %", "%"), col("publicArea", "Государственная, тыс. га", "Public, 1000 ha", "1000 ha"), col("publicPct", "Государственная, %", "Public, %", "%"), col("otherArea", "Прочая/неизвестная, тыс. га", "Other/unknown, 1000 ha", "1000 ha"), col("otherPct", "Прочая/неизвестная, %", "Other/unknown, %", "%")], rows)

    rows = []
    for k in REG6 + ["World"]:
        v = gov["privateTypes2020"]["byRegion"].get(k) or gov["privateTypes2020"]["world"]
        rows.append({"group": k, "group_en": EN_GROUP[k], "group_ru": RU_GROUP[k], "countries": v["countries"], "availability": v["availability"],
                     "ind_area": v["individuals"]["area"], "ind_pct": v["individuals"]["pct"], "bus_area": v["business"]["area"], "bus_pct": v["business"]["pct"], "com_area": v["indigenous"]["area"], "com_pct": v["indigenous"]["pct"]})
    T("table79_private_types", "Частные леса по типам собственников, 2020", "Forest area in three types of private ownership, 2020", "Table 79", 116, "1000 ha / %", 2020, gov["coverage"]["privateTypes"],
      [col("group", "Регион", "Region", "", "text"), col("countries", "Стран", "Countries", "", "int"), col("availability", "Охват, %", "Availability, %", "%"), col("ind_area", "Физлица, тыс. га", "Individuals, 1000 ha", "1000 ha"), col("ind_pct", "Физлица, %", "Individuals, %", "%"), col("bus_area", "Бизнес, тыс. га", "Business, 1000 ha", "1000 ha"), col("bus_pct", "Бизнес, %", "Business, %", "%"), col("com_area", "Коренные народы и местные сообщества, тыс. га", "Indigenous Peoples and local communities, 1000 ha", "1000 ha"), col("com_pct", "Коренные народы и сообщества, %", "Indigenous Peoples and local communities, %", "%")], rows)

    rows = []
    for k in REG6 + ["World"]:
        v = gov["managementRights2020"]["byRegion"].get(k) or gov["managementRights2020"]["world"]
        rows.append({"group": k, "group_en": EN_GROUP[k], "group_ru": RU_GROUP[k], "countries": v["countries"], "availability": v["availability"],
                     "adm_area": v["publicAdmin"]["area"], "adm_pct": v["publicAdmin"]["pct"], "bus_area": v["business"]["area"], "bus_pct": v["business"]["pct"], "com_area": v["indigenous"]["area"], "com_pct": v["indigenous"]["pct"]})
    T("table80_mgmt_rights", "Держатели прав управления государственными лесами, 2020", "Holders of management rights to public forests, 2020", "Table 80", 118, "1000 ha / %", 2020, gov["coverage"]["managementRights"],
      [col("group", "Регион", "Region", "", "text"), col("countries", "Стран", "Countries", "", "int"), col("availability", "Охват, %", "Availability, %", "%"), col("adm_area", "Госуправление, тыс. га", "Public administration, 1000 ha", "1000 ha"), col("adm_pct", "Госуправление, %", "Public administration, %", "%"), col("bus_area", "Бизнес, тыс. га", "Business, 1000 ha", "1000 ha"), col("bus_pct", "Бизнес, %", "Business, %", "%"), col("com_area", "Коренные народы и сообщества, тыс. га", "Indigenous Peoples and local communities, 1000 ha", "1000 ha"), col("com_pct", "Коренные народы и сообщества, %", "Indigenous Peoples and local communities, %", "%")], rows)

    fy = dis["fire"]
    T("fire_series", "Площадь, затронутая пожарами, 2007–2019", "Area affected by fire, 2007–2019", "Figs 45–46", 127, "million ha", "2007–2019", {"countries": 168, "share_of_forest_pct": 86.0},
      [col("year", "Год", "Year", "", "int"), col("forest", "Леса, млн га", "Forest, million ha", "million ha"), col("land", "Все земли, млн га", "Land, million ha", "million ha")],
      [{"year": y, "forest": fy["forest"]["world"][i], "land": fy["land"]["world"][i]} for i, y in enumerate(fy["years"])],
      "Только страны с полными рядами 2007–2019; для суши в Океании площадь лесных пожаров Австралии используется как консервативная оценка.")

    rows = [{"ecosystem": "mangroves", "name_ru": "Мангры", "name_en": "Mangroves", **{f"y{y}": ch["special"]["mangroves"]["trend"][i] for i, y in enumerate(YEARS)}},
            {"ecosystem": "bamboo", "name_ru": "Бамбуковые леса", "name_en": "Bamboo forest", **{f"y{y}": ch["special"]["bamboo"]["trend"][i] for i, y in enumerate(YEARS)}},
            {"ecosystem": "rubber", "name_ru": "Каучуковые плантации", "name_en": "Rubber plantations", **{f"y{y}": ch["special"]["rubber"]["trend"][i] for i, y in enumerate(YEARS)}}]
    T("special_ecosystems", "Мангры, бамбук и каучуковые плантации, 1990–2025", "Mangroves, bamboo and rubber plantations, 1990–2025", "Tables 32–35", 60, "1000 ha", "1990–2025", {"countries": 226, "share_of_forest_pct": None},
      [col("ecosystem", "Экосистема", "Ecosystem", "", "text")] + [col(f"y{y}", str(y), str(y), "1000 ha") for y in YEARS],
      [{**row, "ecosystem": row["name_en"]} for row in rows])
    return tables


# ----------------------------------------------------------------------------- main

def pick_group(block, k):
    if k == "World":
        return block.get("world")
    if k == "Europe_excl_RU":
        return block.get("europeExclRussia")
    if k in block.get("byRegion", {}):
        return block["byRegion"][k]
    return block.get("bySubregion", {}).get(k)


def convert_pages_to_printed(obj, pdf):
    """Recursively replace PDF page indices in 'page' / 'pages' fields by the
    printed page numbers of the report (read from page footers via pdf.printed_page)."""
    if isinstance(obj, dict):
        for k in list(obj.keys()):
            v = obj[k]
            if k == "page" and isinstance(v, int):
                obj[k] = pdf.printed_page(v)
            elif k == "pages" and isinstance(v, list):
                obj[k] = [pdf.printed_page(x) if isinstance(x, int) else x for x in v]
            else:
                convert_pages_to_printed(v, pdf)
    elif isinstance(obj, list):
        for x in obj:
            convert_pages_to_printed(x, pdf)
    return obj


def main():
    print("Loading raw sources...")
    src = load_sources()
    agg = Agg(src)
    print("Building blocks...")
    overview = build_overview(src, agg)
    extent = build_extent(src, agg)
    characteristics = build_characteristics(src, agg)
    disturbances = build_disturbances(src, agg)
    governance = build_governance(src, agg)
    blocks = {"overview": overview, "extent": extent, "characteristics": characteristics,
              "disturbances": disturbances, "governance": governance}
    metadata = build_metadata(src, agg, blocks)
    tables = build_tables(src, agg, blocks)
    # All page references are collected above as PDF page indices; convert them to the
    # printed page numbers of the report (e.g. PDF 35 -> p. 15, Table 5).
    pdfobj = src["pdfobj"]
    for obj in (metadata, overview, extent, characteristics, disturbances, governance, tables):
        convert_pages_to_printed(obj, pdfobj)
    metadata["meta"]["page_numbers"] = "Printed page numbers of the report (PDF page = printed page + 20)."
    print("Building antimeridian-safe world geometry...")
    try:
        from build_world_geo import build_world_geo
        build_world_geo()
    except ImportError as exc:
        print(f"  WARNING: skipped world-110m.geojson rebuild ({exc}); using existing public/data/world-110m.geojson")
    print("Writing JSON...")
    write_json("metadata.json", metadata)
    write_json("overview.json", overview)
    write_json("extent.json", extent)
    write_json("characteristics.json", characteristics)
    write_json("disturbances.json", disturbances)
    write_json("governance.json", governance)
    write_json("tables.json", {"tables": tables, "count": len(tables)})
    print("Done.")


if __name__ == "__main__":
    main()
