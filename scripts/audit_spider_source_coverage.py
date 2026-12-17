"""Compare current Spider reference values with existing source transcriptions.

The evidence files record previous readings, not new independent readings. A
matching transcription is evidence of coverage, not proof of correctness.
"""

import ast
import csv
import math
from collections import Counter, defaultdict
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
REPORTS = ROOT / "reports/spider-comparison"
CURRENT = REPORTS / "stage50-current.tsv"
OUTPUT = REPORTS / "stage50-source-coverage.tsv"


def read_rows(path):
    with path.open(encoding="utf-8", newline="") as stream:
        return list(csv.DictReader(stream, delimiter="\t"))


current = {(row["id"], row["element"]): row for row in read_rows(CURRENT)}
evidence = defaultdict(list)
for filename, quality, value_field in (
    ("source-check.tsv", "primary", "primary_ppm"),
    ("source-check-additional.tsv", "primary", "primary_ppm"),
    ("source-check-continued.tsv", "primary", "source_ppm"),
    ("source-check-secondary.tsv", "secondary", "secondary_value"),
):
    for row in read_rows(REPORTS / filename):
        key = (row["standard"], row["element"])
        evidence[key].append((quality, float(row[value_field]), row["source"]))

# These transcriptions were subsequently checked against the primary sources.
tree = ast.parse((ROOT / "scripts/audit_spider_chapter02_sources.py").read_text(encoding="utf-8"))
assignment = next(node for node in tree.body if isinstance(node, ast.Assign)
                  and any(isinstance(target, ast.Name) and target.id == "TABLES" for target in node.targets))
tables = eval(compile(ast.Expression(assignment.value), "<existing transcription>", "eval"), {"__builtins__": {}})
chapter_sources = {
    "spider:chondrite-multi-thompson-1982": "Thompson 1982, Appendix 1, print p. 105, Chapter02 PDF p. 58",
    "spider:ree-taylor-mclennan-1985": "Taylor & McLennan 1985, Appendix 2, print p. 298, PDF p. 317",
    "spider:sed-paas-taylor-mclennan85": "Taylor & McLennan 1985, Table 2.9, print pp. 28–29, PDF pp. 47–48; oxides converted",
    "spider:sed-es-haskin-1966": "Haskin & Haskin 1966, Table 1, print p. 508, PDF p. 2, European shales This work",
}
for standard, values in tables.items():
    for element, value in values.items():
        evidence[(standard, element)].append(("primary", value, chapter_sources[standard]))

supplemental = (
    ("spider:morb-pearce-1983", "primary", {
        "Sr": 120, "K2O": 0.15, "Rb": 2, "Ba": 20, "Th": 0.2,
        "Ta": 0.18, "Nb": 3.5, "Ce": 10, "P2O5": 0.12, "Zr": 90,
        "Hf": 2.4, "Sm": 3.3, "TiO2": 1.5, "Y": 30, "Yb": 3.4,
    }, "Pearce 1983, Figure 3a, print p. 233, PDF p. 4; K, P, Ti oxide interpretation from USGS 88-9"),
    ("spider:pge-naldrett-duke-1980", "primary", {
        "Os": .514, "Ir": .540, "Ru": .690, "Rh": .200,
        "Pt": 1.020, "Pd": .545, "Au": .152,
    }, "Naldrett & Duke 1980, Table 2, print p. 1419, PDF p. 3; CI ppb converted to ppm"),
    ("spider:sed-paas-mclennan-2001", "primary", {
        "Cs": 6, "Rb": 160, "Ba": 650, "Th": 14.6, "Nb": 18, "Ta": 1.28,
        "La": 38.2, "Pb": 20, "Zr": 210, "Hf": 5, "Ti": 6000, "Sc": 16,
        "V": 140, "Cr": 100, "Co": 20, "Ni": 60,
    }, "McLennan 2001, Table 3, PDF p. 17, PAAS column; compilation of multiple sources"),
    ("spider:dm-workman-hart-2005", "primary", {
        "K": 0.006 * 10000 * (2 * 39.0983) / (2 * 39.0983 + 15.999),
    }, "Workman & Hart 2005, Table 3, bulk DMM rounded K2O wt% converted to K ppm"),
    ("spider:pge-naldrett-duke-1980", "primary", {"Ni": 10500, "Cu": 120},
     "McDonough & Sun 1995, Table 2, CI; intentionally combined with Naldrett & Duke"),
    ("spider:pge-barnes-1985-mantle", "secondary", {"Ni": 2000, "Cu": 28},
     "Barnes et al. 1988, Table 1 and footnote b, mantle fragments; attributed to Sun 1982"),
)
for standard, quality, values, source in supplemental:
    for element, value in values.items():
        evidence[(standard, element)].append((quality, value, source))

with OUTPUT.open("w", encoding="utf-8", newline="") as stream:
    writer = csv.writer(stream, delimiter="\t")
    writer.writerow(["standard", "element", "current_value", "unit", "coverage", "matched_sources", "conflicting_sources"])
    counts = Counter()
    for key, row in current.items():
        if key[0] == "spider:norm-sample-mean":
            continue
        actual = float(row["reference"])
        matched, conflicting = [], []
        for quality, expected, source in evidence[key]:
            entry = f"{quality}: {source} [transcribed={expected:g}]"
            (matched if math.isclose(actual, expected, rel_tol=1e-10, abs_tol=0) else conflicting).append(entry)
        coverage = "primary" if any(item.startswith("primary:") for item in matched) else "secondary" if matched else "unverified"
        counts[coverage] += 1
        if conflicting:
            counts["conflicting"] += 1
        unit = "wt% oxide" if key[1] in {"K2O", "P2O5", "TiO2"} else "ppm"
        writer.writerow([*key, row["reference"], unit, coverage, " | ".join(matched), " | ".join(conflicting)])

print(f"{len({key[0] for key in current if key[0] != 'spider:norm-sample-mean'})} fixed standards; "
      + ", ".join(f"{name}={counts[name]}" for name in ("primary", "secondary", "unverified", "conflicting")))
print(OUTPUT)
