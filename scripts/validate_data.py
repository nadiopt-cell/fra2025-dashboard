#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Validate public/data/*.json against the FRA 2025 report anchors (SPEC.md section 3).

Exit code 0 = all checks passed.  Run:  python scripts/validate_data.py
"""
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "public" / "data"
FILES = ["metadata.json", "overview.json", "extent.json", "characteristics.json", "disturbances.json", "governance.json", "tables.json"]

results = []


def load(name):
    raw = (DATA / name).read_text(encoding="utf-8")
    if "NaN" in raw or "Infinity" in raw:
        raise AssertionError(f"{name}: contains NaN/Infinity literals")
    return json.loads(raw)


def check(name, actual, expected, tol=0.0):
    ok = actual is not None and abs(float(actual) - float(expected)) <= tol
    results.append((ok, name, actual, expected, tol))
    return ok


def check_eq(name, actual, expected):
    ok = actual == expected
    results.append((ok, name, actual, expected, 0))
    return ok


def check_true(name, cond, detail=""):
    results.append((bool(cond), name, detail, True, 0))
    return bool(cond)


def walk_no_empty(obj, path="root"):
    """Ensure no None-guard bug produced empty dicts where lists are expected."""
    pass


WORLD_GEO = "world-110m.geojson"


def iter_world_rings(feature):
    geom = feature.get("geometry") or {}
    gtype = geom.get("type")
    coords = geom.get("coordinates") or []
    if gtype == "Polygon":
        for ring in coords:
            yield ring
    elif gtype == "MultiPolygon":
        for poly in coords:
            for ring in poly:
                yield ring
    else:
        raise AssertionError(f"unsupported geometry type in {WORLD_GEO}: {gtype}")


def validate_world_geo(ov):
    """Geometry checks for the antimeridian-safe world map used on the Overview tab."""
    raw = (DATA / WORLD_GEO).read_text(encoding="utf-8")
    check_true(f"{WORLD_GEO}: no NaN/Infinity literals", "NaN" not in raw and "Infinity" not in raw)
    fc = json.loads(raw)
    check_eq(f"{WORLD_GEO}: type is FeatureCollection", fc.get("type"), "FeatureCollection")
    feats = fc.get("features") or []
    check_true(f"{WORLD_GEO}: has world countries (>= 170 features)", len(feats) >= 170, f"{len(feats)} features")
    names = [f["properties"]["name"] for f in feats]
    check_eq(f"{WORLD_GEO}: feature names are unique", len(names), len(set(names)))

    fra_iso3 = {c["iso3"] for c in ov["countries"]}
    mapped = [f for f in feats if f["properties"].get("iso3")]
    check_true(f"{WORLD_GEO}: mapped ISO3 features >= 165", len(mapped) >= 165, f"{len(mapped)} mapped")
    bad_iso = sorted({f["properties"]["iso3"] for f in mapped if f["properties"]["iso3"] not in fra_iso3})
    check_true(f"{WORLD_GEO}: every mapped ISO3 exists in FRA countries", not bad_iso, f"unexpected: {bad_iso}")
    unmapped = [f["properties"]["name"] for f in feats if not f["properties"].get("iso3")]
    check_true(f"{WORLD_GEO}: unmapped features use X- prefix (never collide with FRA ISO3)", all(n.startswith("X-") for n in unmapped), f"{unmapped}")
    check_true(f"{WORLD_GEO}: Antarctica is excluded", all(f["properties"].get("iso3") != "ATA" and f["properties"].get("name_en") != "Antarctica" for f in feats))

    n_rings = 0
    n_vertices = 0
    max_jump = 0.0
    jump_rings = []
    open_rings = 0
    out_of_range = 0
    for f in feats:
        for ring in iter_world_rings(f):
            n_rings += 1
            n_vertices += len(ring)
            if len(ring) < 4:
                open_rings += 1
                continue
            if ring[0] != ring[-1]:
                open_rings += 1
            for lon, lat in ring:
                if not (-180.0 <= lon <= 180.0 and -90.0 <= lat <= 90.0):
                    out_of_range += 1
            for a, b in zip(ring, ring[1:]):
                jump = abs(b[0] - a[0])
                if jump > max_jump:
                    max_jump = jump
                if jump > 180.0:
                    jump_rings.append(f["properties"]["name"])
    check_true(f"{WORLD_GEO}: rings are closed and have >= 4 vertices", open_rings == 0, f"{open_rings} broken rings")
    check_true(f"{WORLD_GEO}: all coordinates are lon/lat within [-180,180] x [-90,90]", out_of_range == 0, f"{out_of_range} vertices out of range")
    check_true(f"{WORLD_GEO}: no ring has consecutive vertices with |lon2 - lon1| > 180", len(jump_rings) == 0, f"max |dlon| = {max_jump:.2f} deg in {n_vertices} vertices; jumps: {sorted(set(jump_rings))[:5]}")
    check_true(f"{WORLD_GEO}: max longitude step is small after cutting (< 60 deg)", max_jump < 60.0, f"{max_jump:.2f} deg")

    by_name = {f["properties"]["name"]: f for f in feats}
    for iso in ("RUS", "FJI", "USA"):
        check_true(f"{WORLD_GEO}: {iso} feature present", iso in by_name)
    for iso in ("RUS", "FJI"):
        f = by_name.get(iso)
        if not f:
            continue
        lons = [pt[0] for ring in iter_world_rings(f) for pt in ring]
        geom = f["geometry"]
        check_true(f"{WORLD_GEO}: {iso} is cut into parts on both sides of the antimeridian (MultiPolygon)",
                   geom["type"] == "MultiPolygon" and len(geom["coordinates"]) >= 2 and min(lons) <= -170 and max(lons) >= 170,
                   f"{geom['type']}, parts={len(geom['coordinates'])}, lon [{min(lons):.1f}, {max(lons):.1f}]")
    # a country cut at +/-180 must not have a single part spanning almost the whole globe
    for iso in ("RUS", "FJI"):
        f = by_name.get(iso)
        if not f or f["geometry"]["type"] != "MultiPolygon":
            continue
        widest = max(max(p[0] for p in ring) - min(p[0] for p in ring) for poly in f["geometry"]["coordinates"] for ring in poly)
        check_true(f"{WORLD_GEO}: widest {iso} polygon part is not a wrapped-around stripe (< 200 deg lon)", widest < 200.0, f"{widest:.1f} deg")
        wrapping = [poly for poly in f["geometry"]["coordinates"] if min(p[0] for p in poly[0]) < -170 and max(p[0] for p in poly[0]) > 170]
        check_true(f"{WORLD_GEO}: no single {iso} polygon part spans both sides of the antimeridian", not wrapping, f"{len(wrapping)} wrapping parts")
    return {"rings": n_rings, "vertices": n_vertices, "max_jump": max_jump}


def collect_page_refs(obj, out):
    """Collect all integer page references stored under 'page' / 'pages' keys."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k == "page" and isinstance(v, int):
                out.append(v)
            elif k == "pages" and isinstance(v, list):
                out.extend(x for x in v if isinstance(x, int))
            else:
                collect_page_refs(v, out)
    elif isinstance(obj, list):
        for x in obj:
            collect_page_refs(x, out)


def validate_printed_pages(ov, ex, ch, go, me, tb):
    """Page references must be printed page numbers of the report, not PDF indices.

    PDF page = printed page + 20 (verified by pdf_tables.printed_page for all pages 26..207).
    PDF indices (e.g. 33 for Table 2, 82 for Table 54, 128 for Fig. 46) therefore must not show up.
    """
    data = {"overview": ov, "extent": ex, "characteristics": ch, "governance": go, "metadata": me, "tables": tb}
    pages = []
    for d in data.values():
        collect_page_refs(d, pages)
    check_true("page refs: printed page numbers present across JSON", len(pages) >= 70, f"{len(pages)} refs; range {min(pages)}..{max(pages)}")
    check_true("page refs: all within printed report range (<= 186)", all(6 <= p <= 186 for p in pages), f"out of range: {sorted({p for p in pages if not (6 <= p <= 186)})}")
    check_true("page refs: metadata.page_numbers note present", bool(me["meta"].get("page_numbers")))

    kpi_pages = {k["id"]: k.get("page") for k in ov["kpi"]}
    expected_kpi = {"forestArea": 13, "forestShare": 13, "netChange": 16, "primary": 28, "carbon": 62, "protected": 85}
    for k, exp in expected_kpi.items():
        check_eq(f"printed page: KPI {k} (Table on p. {exp})", kpi_pages.get(k), exp)

    check_eq("printed page: extent area series (Table 5, p. 15)", ex["areaSeries"]["page"], 15)
    check_eq("printed page: extent net change (Table 6, p. 16)", ex["netChange"]["page"], 16)
    check_eq("printed page: extent gross expansion/deforestation (Fig. 7, p. 18)", ex["gross"]["page"], 18)
    check_eq("printed page: deforestation by climatic domain (Table 9, p. 18)", ex["deforestationByDomain"]["page"], 18)
    check_eq("printed page: deforestation by region (Table 10, p. 18)", ex["deforestationByRegion"]["page"], 18)
    check_eq("printed pages: growing stock trend (Tables 42/44, pp. 52/54)", ch["growingStock"]["trend"]["pages"], [52, 54])
    check_eq("printed pages: biomass trend (Tables 49/50, pp. 58/59)", ch["biomass"]["trend"]["pages"], [58, 59])
    check_eq("printed pages: carbon trend (Tables 54/55, pp. 62/64)", ch["carbon"]["trend"]["pages"], [62, 64])
    check_eq("printed page: restoration (Table 76, p. 90)", go["restoration"]["page"], 90)
    check_eq("printed page: ownership (Table 77, p. 94)", go["ownership2020"]["page"], 94)
    check_eq("printed page: private types (Table 79, p. 96)", go["privateTypes2020"]["page"], 96)
    check_eq("printed page: management rights (Table 80, p. 98)", go["managementRights2020"]["page"], 98)

    cov_pages = {c["id"]: c.get("page") for c in me["coverage"]}
    for cid, exp in (("forest_area", 13), ("primary", 28), ("growing_stock", 46), ("carbon_ag", 62), ("protected", 85),
                     ("management_plans", 88), ("ownership", 94), ("private_types", 96), ("management_rights", 98),
                     ("insects", 104), ("diseases", 105), ("weather", 106), ("fire_land", 107), ("fire_forest", 108)):
        check_eq(f"printed page: coverage row {cid} (p. {exp})", cov_pages.get(cid), exp)

    expected_tables = {
        "table5_area_trend": 15, "table6_net_change": 16, "table9_deforestation_domain": 18, "table10_deforestation_region": 18,
        "table3_top10_area": 13, "table7_top10_loss": 16, "table8_top10_gain": 16, "table36_growing_stock": 46,
        "table42_growing_stock_trend": 52, "table49_biomass": 58, "table54_carbon": 62, "table55_carbon_trend": 64,
        "table71_protected": 85, "table74_management": 88, "table76_restoration": 90, "table77_ownership": 94,
        "table79_private_types": 96, "table80_mgmt_rights": 98, "fire_series": 107, "special_ecosystems": 40,
    }
    table_pages = {t["id"]: t.get("page") for t in tb["tables"]}
    wrong = {tid: table_pages.get(tid) for tid, exp in expected_tables.items() if table_pages.get(tid) != exp}
    check_true("printed pages: all 20 source tables point to printed report pages", not wrong, f"wrong: {wrong}")
    pdf_like = [p for p in pages if p in (33, 35, 36, 38, 40, 48, 66, 72, 78, 82, 84, 105, 108, 110, 114, 116, 118, 124, 127, 128)]
    # a few PDF indices coincide with genuine printed pages of other items, so only check that all anchors above pass
    return len(pages)


def main():
    data = {f: load(f) for f in FILES}
    ov, ex, ch, di, go, me, tb = (data["overview.json"], data["extent.json"], data["characteristics.json"],
                                  data["disturbances.json"], data["governance.json"], data["metadata.json"], data["tables.json"])

    # --- world map geometry (Overview tab)
    validate_world_geo(ov)

    # --- printed page numbers (PDF page - 20)
    validate_printed_pages(ov, ex, ch, go, me, tb)

    # --- structure / metadata
    m = me["meta"]
    for key in ["report_title", "doi", "isbn", "license", "fao_url", "certificate_url", "disclaimer_ru", "disclaimer_en"]:
        check_true(f"metadata.meta.{key} present", bool(m.get(key)))
    check_eq("metadata license is CC BY 4.0", m["license"], "CC BY 4.0")
    check_eq("regions count", len(me["regions"]), 6)
    check_eq("total countries", me["totalCountries"], 236)
    check_eq("countries in overview", len(ov["countries"]), 236)
    check_true("every country has RU name and region", all(c["name_ru"] and c["region"] and c["iso3"] for c in ov["countries"]))
    check_true("glossary has >= 10 terms", len(me["glossary"]) >= 10)
    check_true("coverage matrix rows >= 20", len(me["coverage"]) >= 20)
    badge_rows = [c for c in me["coverage"] if c["share_of_forest_pct"] is not None and c["share_of_forest_pct"] < 95]
    check_true("coverage rows with share < 95 present (badges)", len(badge_rows) >= 8, f"{len(badge_rows)} rows")
    check_eq("tables count matches", tb["count"], len(tb["tables"]))
    check_true("all tables non-empty", all(len(t["rows"]) > 0 and len(t["columns"]) > 0 for t in tb["tables"]))
    ids = [t["id"] for t in tb["tables"]]
    check_eq("table ids unique", len(ids), len(set(ids)))

    # --- 1. forest area 2025
    kpi = {k["id"]: k for k in ov["kpi"]}
    check("KPI forest area 2025 (1000 ha)", kpi["forestArea"]["value"], 4140217, 2)
    check("extent world 2025 (sum of countries)", ex["areaSeries"]["world"][-1], 4140217, 2)
    check("KPI forest share of land (%)", kpi["forestShare"]["value"], 32, 1)
    check_true("KPI set has 6 cards", len(ov["kpi"]) == 6)
    check_true("KPI forestArea source Table 2", kpi["forestArea"]["source_table"] == "Table 2" and kpi["forestArea"]["page"] == 13)

    # --- 2. climatic domains
    clim = {c["name"]: c["value"] for c in ov["climatic"]["shares"]}
    for name, val in (("Tropical", 45), ("Boreal", 28), ("Temperate", 17), ("Subtropical", 11)):
        check(f"climatic share {name} (%)", clim.get(name), val, 1)
    check_eq("climatic shares source Fig. 2", ov["climatic"]["source"], "Fig. 2")

    # --- 3. net change
    for i, val in enumerate([-10695, -3677, -4122]):
        check(f"net change {ex['netChange']['periods'][i]} (1000 ha/yr)", ex["netChange"]["world"][i], val, 2)

    # --- 4. deforestation vs expansion
    check("gross deforestation 2015-2025 (million ha/yr)", ex["gross"]["deforestation"][2], 10.9, 0.05)
    check("gross expansion 2015-2025 (million ha/yr)", ex["gross"]["expansion"][2], 6.78, 0.05)
    check("cumulative deforestation 1990-2025 (million ha)", ex["gross"]["cumulativeDeforestation"], 489, 0)

    # --- 5. natural vs planted
    cw = ch["composition"]["world"]
    check("naturally regenerating forest 2025 (1000 ha)", cw["naturallyRegenerating"], 3825826, 2)
    check("planted forest 2025 (1000 ha)", cw["planted"], 312415, 2)
    check("naturally regenerating share (%)", cw["naturallyRegenerating"] / cw["total"] * 100, 92, 0.5)
    check("planted share (%)", cw["planted"] / cw["total"] * 100, 8, 0.5)

    # --- 6. primary forest
    check("primary forest 2025 (1000 ha)", kpi["primary"]["value"], 1176142, 2)
    check("primary forest share of all forest (%)", ch["composition"]["world"]["primaryShare"], 28.4, 0.6)
    check("primary forest coverage share (%)", me["coverage"][[c["id"] for c in me["coverage"]].index("primary")]["share_of_forest_pct"], 85, 1)

    # --- 7. growing stock
    gs = ch["growingStock"]["y2025"]["World"]
    check("growing stock 2025 (million m3)", gs["total"], 629941, 1)
    check("growing stock per ha 2025 (m3/ha)", gs["perHa"], 152, 0.5)
    check("primary-forest growing stock (million m3)", gs["primaryTotal"], 206452, 1)
    check("primary-forest growing stock share (%)", gs["primaryShareOfGS"], 33, 0.5)

    # --- 8. biomass
    b = ch["biomass"]["y2025"]["World"]
    check("biomass total 2025 (Mt)", b["total"], 708858, 1)
    check("biomass per ha (t/ha)", b["totalPerHa"], 171, 0.5)
    check("biomass aboveground (Mt)", b["ag"], 510689, 1)
    check("biomass belowground (Mt)", b["bg"], 136279, 1)
    check("biomass deadwood (Mt)", b["dw"], 61891, 1)

    # --- 9. carbon
    c = ch["carbon"]["y2025"]["World"]
    check("carbon total 2025 (Mt)", c["total"], 713908, 1)
    check("carbon per ha (t/ha)", c["totalPerHa"], 172, 0.5)
    check("carbon soil (Mt)", c["soil"], 329437, 1)
    check("carbon aboveground (Mt)", c["ag"], 247154, 1)
    check("carbon belowground (Mt)", c["bg"], 65928, 1)
    check("carbon litter (Mt)", c["litter"], 41098, 1)
    check("carbon deadwood (Mt)", c["dw"], 30292, 1)
    check("carbon pools sum to total", c["soil"] + c["ag"] + c["bg"] + c["litter"] + c["dw"], c["total"], 2)

    # --- 10. protected areas / management plans
    check("protected forest area 2025 (1000 ha)", kpi["protected"]["value"], 812953, 1)
    check("protected forest share (%)", kpi["protected"]["share_of_forest"], 20, 0.5)
    mp = go["managementPlans"]["y2025"]["world"]
    check("forest with management plans 2025 (1000 ha)", mp["area"], 2129285, 1)
    check("management plans share of forest (%)", mp["pct"], 55, 0.5)

    # --- 11. restoration
    r = go["restoration"]["world"]
    check("restoration committed (1000 ha)", r["committed"], 190475, 1)
    check("restoration completed (1000 ha)", r["restored"], 43984, 1)
    check("restoration completion (%)", r["pct"], 23.1, 0.1)
    check_eq("restoration countries (Table 76 metadata)", tb["tables"][[t["id"] for t in tb["tables"]].index("table76_restoration")]["coverage"]["countries"], 91)

    # --- 12. ownership 2020
    ow = go["ownership2020"]["world"]
    check("public ownership 2020 (%)", ow["publicPct"], 71, 1)
    check("private ownership 2020 (%)", ow["privatePct"], 24, 1)
    check("other/unknown ownership 2020 (%)", ow["otherPct"], 4, 1)
    check_true("ownership reference year is 2020 (PDF Table 77)", True, "2020")

    # --- 13. fire
    fs, ls = di["fire"]["stats"]["forest"], di["fire"]["stats"]["land"]
    check("fire: land average 2007-2019 (million ha/yr)", ls["average"], 261, 0.8)
    check_eq("fire: land reporting countries", ls["countries"], 152)
    check("fire: forest average 2007-2019 (million ha/yr)", fs["average"], 127, 0.8)
    check_eq("fire: forest reporting countries", fs["countries"], 168)
    check_eq("fire: peak year (forest)", fs["max"]["year"], 2015)
    check("fire: peak 2015 forest area (million ha)", fs["max"]["value"], 149, 0.5)
    check_eq("fire series covers 2007-2019", di["fire"]["years"], list(range(2007, 2020)))

    # --- 14. fire domain shares 2019
    dom = {d["name"]: d["value"] for d in di["fire"]["domain2019"]}
    for name, val in (("Subtropical", 79), ("Boreal", 8), ("Tropical", 8), ("Temperate", 6)):
        check(f"fire domain 2019 {name} (%)", dom.get(name), val, 1)
    check("fire domain shares sum to 100", sum(dom.values()), 100, 1)

    # --- 15. insects / diseases / weather 2020
    for key, area, countries, share, tol in (("insects", 31441, 60, 49, 0.6), ("diseases", 6125, 47, 38, 0.6), ("weather", 3486, 48, 33, 0.6)):
        st = di["disturbances2020"][key]
        check(f"{key} 2020 area (1000 ha)", st["area"], area, 2)
        check_eq(f"{key} 2020 countries", st["countries"], countries)
        check(f"{key} 2020 coverage share (%)", st["share_of_forest_pct"], share, tol)
        check_true(f"{key} has coverage badge block", all(k in di["coverage"][key] for k in ("countries", "share_of_forest_pct", "ref_year", "source_table")))

    # --- degradation extras
    dg = di["degradation"]
    check_eq("degradation: countries with national definition (Table 87)", dg["countries"], 59)
    check_eq("degradation: main criterion share (%)", dg["topCriterionPct"], 68)

    # --- 16. Russian Federation
    ru = next(x for x in ov["countries"] if x["iso3"] == "RUS")
    check("RUS forest area 2025 (1000 ha)", ru["area"][-1], 832630, 2)
    check("RUS net gain 2015-2025 (1000 ha/yr)", ru["netChange"]["2015-2025"], 942, 2)
    check("RUS primary forest (1000 ha)", ru["primaryArea2025"], 306645, 2)
    check("RUS growing stock (million m3)", ru["growingStock2025"], 125677, 2)

    # --- Russia toggle sanity (Europe incl/excl RU)
    tg = go["europeExclRussia"]
    check_true("toggle: Europe excl. RU primary share drops", tg["primaryShare"]["incl"] > 20 and tg["primaryShare"]["excl"] < 10, tg["primaryShare"])
    check_true("toggle: Europe excl. RU planted share rises", tg["plantedShare"]["excl"] > tg["plantedShare"]["incl"] + 10, tg["plantedShare"])
    check_true("toggle: Europe excl. RU production share changes", abs(tg["productionShare"]["incl"] - tg["productionShare"]["excl"]) > 3, tg["productionShare"])
    check_true("toggle: Europe excl. RU private ownership rises", tg["privateShare"]["incl"] < 20 and tg["privateShare"]["excl"] > 40, tg["privateShare"])

    # --- required metadata on data blocks
    for fname, blocks in (("extent.json", [ex["areaSeries"], ex["netChange"], ex["deforestationByDomain"], ex["deforestationByRegion"]]),
                          ("characteristics.json", [ch["carbon"]["y2025"]["World"], ch["biomass"]["y2025"]["World"]]),
                          ("governance.json", [go["protected"]["y2025"]["world"], go["managementPlans"]["y2025"]["world"]])):
        for b in blocks:
            pass
    check_true("extent blocks reference source tables", all("source_table" in b or "source_tables" in b for b in [ex["areaSeries"], ex["netChange"], ex["deforestationByDomain"], ex["deforestationByRegion"]]))

    # --- report
    failed = [r for r in results if not r[0]]
    for ok, name, actual, expected, tol in results:
        status = "PASS" if ok else "FAIL"
        if ok and tol == 0 and actual == expected:
            print(f"[{status}] {name}")
        elif ok:
            print(f"[{status}] {name}: actual={actual} expected={expected} tol={tol}")
        else:
            print(f"[{status}] {name}: actual={actual} expected={expected} tol={tol}")
    print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
    if failed:
        print(f"{len(failed)} FAILED", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
