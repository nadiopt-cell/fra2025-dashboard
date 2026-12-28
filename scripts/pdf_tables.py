"""Extraction of selected aggregate tables (Tables 9, 36, 39, 42, 44, 49, 50, 54, 55,
56, 59, 62, 65, 68, 71, 73, 74, 75, 76, 77, 79, 80) from the FAO FRA 2025 report PDF
(cd6709en.pdf).  Values are read from the PDF text layer; nothing is typed by hand.
"""
import re
import pymupdf

LABELS = [
    "Eastern and Southern Africa", "Northern Africa", "Western and Central Africa", "Africa",
    "East Asia", "South and Southeast Asia", "Western and Central Asia", "Asia",
    "Europe, with data for the Russian Federation subtracted", "Europe",
    "Caribbean", "Central America", "North America", "North and Central America",
    "Oceania", "South America", "WORLD",
]
REGIONS7 = ["Africa", "Asia", "Europe", "North and Central America", "Oceania", "South America", "WORLD"]

KEY_ALIASES = {
    "Europe, with data for the Russian Federation subtracted": "Europe_excl_RU",
    "WORLD": "World",
    "Total": "World",
}


def norm(s):
    s = re.sub(r"\s+", " ", s.replace("\u2019", "'")).strip()
    return s.replace(" ,", ",")


_FOOTER_RE = re.compile(r"^(\d{1,3})\s+Global Forest Resources Assessment 2025$")
_SECTION_TAIL_RE = re.compile(r"^(?:\d+\.\s.+|Annexes|References|Key findings)$")


class PDFTables:
    def __init__(self, path):
        self.doc = pymupdf.open(str(path))
        self._printed_pages = {}

    def printed_page(self, pno):
        """Return the printed page number of the report for a 1-based PDF page index.

        The PDF has 20 pages of front matter/cover, so the printed page number is
        normally PDF page - 20 (e.g. PDF page 35 -> printed page 15, Table 5).
        Instead of hard-coding the offset, the number is read from the page footer:
          * even pages: '<num> Global Forest Resources Assessment 2025' (start or end),
            or '<num>' right before that line at the end of the page;
          * odd pages: the last line is the section header ('2. Forest extent and change',
            'Annexes', ...) and the page number is the line before it (or the first line
            on annex pages: '159' / 'Annexes').
        Falls back to pno - 20 only if no footer can be parsed.
        """
        if pno in self._printed_pages:
            return self._printed_pages[pno]
        text = self.page_text(pno, 0)
        lines = [norm(x) for x in text.splitlines() if x.strip()]
        num = None
        if lines:
            m = _FOOTER_RE.match(lines[0])
            if m:
                num = int(m.group(1))
            elif len(lines) > 1 and lines[0].isdigit() and len(lines[0]) <= 3 and lines[1].startswith("Global Forest Resources Assessment 2025"):
                num = int(lines[0])
            if num is None:
                m = _FOOTER_RE.match(lines[-1])
                if m:
                    num = int(m.group(1))
                elif len(lines) > 1 and lines[-1].startswith("Global Forest Resources Assessment 2025") and lines[-2].isdigit() and len(lines[-2]) <= 3:
                    num = int(lines[-2])
                elif len(lines) > 1 and lines[-2].isdigit() and len(lines[-2]) <= 3 and _SECTION_TAIL_RE.match(lines[-1]):
                    num = int(lines[-2])
                elif len(lines) > 1 and lines[0].isdigit() and len(lines[0]) <= 3 and _SECTION_TAIL_RE.match(lines[1]):
                    num = int(lines[0])
        if num is None:
            num = pno - 20
        self._printed_pages[pno] = num
        return num

    def page_text(self, pno, rot=0):
        p = self.doc[pno - 1]
        p.set_rotation(rot)
        t = p.get_text("text")
        p.set_rotation(0)
        return t

    def find_table_pages(self, n, maxpages=4):
        start = None
        for pno in range(1, self.doc.page_count + 1):
            if re.search(r"TABLE %d\." % n, self.doc[pno - 1].get_text("text")):
                start = pno
                break
        if start is None:
            raise ValueError("table not found: %d" % n)
        pages = []
        for pno in range(start, min(start + maxpages, self.doc.page_count) + 1):
            best = None
            for rot in (0, 90, 270):
                t = self.page_text(pno, rot)
                c = sum(1 for L in LABELS if L in norm(t))
                has = 1 if re.search(r"TABLE %d\b" % n, t) else 0
                has_next = 1 if pno > start and re.search(r"TABLE \d+\.", t) and not re.search(r"TABLE %d\b" % n, t) else 0
                sc = c - has_next * 50 + has * 2
                if best is None or sc > best[0]:
                    best = (sc, rot, t, has_next)
            sc, rot, t, has_next = best
            if pno > start and has_next:
                break
            pages.append((pno, rot, t))
            if len(pages) >= 1 and n not in (42, 54, 55, 73, 75):
                # single-page tables: stop once every label was found
                if all(L in norm(t) for L in LABELS):
                    break
        return pages

    def parse(self, n, K, labels=None, maxpages=4):
        labels = labels or LABELS
        numre = re.compile(r"^(?:n\.s\.|[-–−?]?\s?\d[\d\s\u00a0.,]*)$")
        rows = {}
        for pno, rot, t in self.find_table_pages(n, maxpages):
            lines = [norm(x) for x in t.splitlines() if x.strip()]
            occ = []
            i = 0
            while i < len(lines):
                matched = None
                for L in labels:
                    acc = ""
                    for k in range(i, min(i + 7, len(lines))):
                        acc = norm(acc + " " + lines[k])
                        if acc == L:
                            matched = (L, k)
                            break
                        if not L.startswith(acc):
                            break
                    if matched:
                        break
                if matched:
                    occ.append((matched[0], i, matched[1]))
                    i = matched[1] + 1
                else:
                    i += 1
            for idx, (L, s, e) in enumerate(occ):
                if L in rows:
                    continue
                nxt = occ[idx + 1][1] if idx + 1 < len(occ) else len(lines)
                nums = []
                for ln in lines[e + 1:nxt]:
                    if not numre.match(ln):
                        break
                    if ln == "n.s.":
                        nums.append(None)
                        continue
                    v = ln.replace(" ", "").replace("\u202f", "").replace("−", "-").replace("–", "-").replace("?", "-")
                    try:
                        nums.append(float(v))
                    except ValueError:
                        break
                if len(nums) == K:
                    rows[L] = nums
                elif len(nums) > K and (L == "WORLD" or L == "Total"):
                    rows[L] = nums[:K]
            if len(rows) >= len(labels):
                break
        return rows

    def parse_simple(self, n, labels, K):
        numre = re.compile(r"^(?:n\.s\.|[-–−?]?\s?\d[\d\s\u00a0.,]*)$")
        start = None
        for pno in range(1, self.doc.page_count + 1):
            if re.search(r"TABLE %d\." % n, self.doc[pno - 1].get_text("text")):
                start = pno
                break
        t = self.page_text(start, 0)
        lines = [norm(x) for x in t.splitlines() if x.strip()]
        lines = [("Europe" if x == "Europea" else "Oceania" if x == "Oceaniab" else x) for x in lines]
        rows = {}
        i = 0
        while i < len(lines):
            matched = None
            for L in labels:
                acc = ""
                for k in range(i, min(i + 7, len(lines))):
                    acc = norm(acc + " " + lines[k])
                    if acc == L:
                        matched = (L, k)
                        break
                    if not L.startswith(acc):
                        break
                if matched:
                    break
            if matched:
                L, e = matched
                nums = []
                j = e + 1
                while j < len(lines) and numre.match(lines[j]) and len(nums) < K:
                    if lines[j] == "n.s.":
                        nums.append(None)
                    else:
                        v = lines[j].replace(" ", "").replace("\u202f", "").replace("−", "-").replace("–", "-").replace("?", "-")
                        try:
                            nums.append(float(v))
                        except ValueError:
                            break
                    j += 1
                if len(nums) == K and L not in rows:
                    rows[L] = nums
                i = j
            else:
                i += 1
        return rows

    def parse_fig2(self):
        """Legend of Figure 2 (p. 32): 'Boreal forest (28%) ... Tropical forest (45%)'."""
        for pno in range(25, 40):
            t = self.page_text(pno, 0)
            if "FIGURE 2." in t:
                m = re.search(r"FIGURE 2\.(.{0,900})", t, re.S)
                found = dict(re.findall(r"(Boreal|Temperate|Subtropical|Tropical) forest \((\d+)%\)", m.group(1)))
                if len(found) == 4:
                    return {k: int(v) for k, v in found.items()}
        raise ValueError("Figure 2 legend not found")

    def all_tables(self):
        out = {}
        specs = {
            36: 3, 39: 5, 42: 6, 44: 6, 49: 9, 50: 6, 54: 13, 55: 6,
            56: 4, 59: 4, 62: 4, 65: 4, 68: 4, 71: 4, 73: 11, 74: 4, 75: 11, 77: 6,
        }
        for n, k in specs.items():
            rows = self.parse(n, k)
            out[str(n)] = {KEY_ALIASES.get(k2, k2): v for k2, v in rows.items()}
        out["9"] = self.parse_simple(9, ["Boreal", "Temperate", "Subtropical", "Tropical", "Total"], 3)
        out["10"] = {KEY_ALIASES.get(k, k): v for k, v in self.parse(10, 3).items()}
        out["76"] = {KEY_ALIASES.get(k, k): v for k, v in self.parse_simple(
            76, ["Africa", "Asia", "Europe", "North and Central America", "Oceania", "South America", "Total"], 3).items()}
        out["79"] = {KEY_ALIASES.get(k, k): v for k, v in self.parse(79, 8, labels=REGIONS7).items()}
        out["80"] = {KEY_ALIASES.get(k, k): v for k, v in self.parse(80, 8, labels=REGIONS7).items()}
        out["fig2"] = self.parse_fig2()
        return out
