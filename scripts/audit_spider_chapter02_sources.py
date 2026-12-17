"""Compare exported references with the tables checked in the Chapter02 PDFs."""

import csv
import math
from pathlib import Path


REPORTS = Path(__file__).resolve().parents[1] / "reports/spider-comparison"
TABLES = {
    "spider:chondrite-multi-thompson-1982": {
        "Ba": 6.9, "Rb": 0.35, "Th": 0.042, "K": 120, "Nb": 0.35,
        "Ta": 0.02, "La": 0.328, "Ce": 0.865, "Sr": 11.8, "Nd": 0.63,
        "P": 46, "Sm": 0.203, "Zr": 6.84, "Hf": 0.2, "Ti": 620,
        "Tb": 0.052, "Y": 2, "Tm": 0.034, "Yb": 0.22,
    },
    "spider:ree-taylor-mclennan-1985": {
        "La": 0.367, "Ce": 0.957, "Pr": 0.137, "Nd": 0.711, "Sm": 0.231,
        "Eu": 0.087, "Gd": 0.306, "Tb": 0.058, "Dy": 0.381, "Ho": 0.0851,
        "Er": 0.249, "Tm": 0.0356, "Yb": 0.248, "Lu": 0.0381,
    },
    "spider:sed-paas-taylor-mclennan85": {
        "Cs": 15, "Rb": 160, "Ba": 650, "W": 2.7, "Th": 14.6, "U": 3.1,
        "Nb": 19, "K": 3.7 * 10000 * (2 * 39.0983) / (2 * 39.0983 + 15.999),
        "La": 38, "Ce": 80, "Pb": 20, "Pr": 8.9, "Mo": 1, "Sr": 200,
        "P": 0.16 * 10000 * (2 * 30.973762) / (2 * 30.973762 + 5 * 15.999),
        "Nd": 32, "Sm": 5.6, "Zr": 210, "Hf": 5, "Eu": 1.1, "Sn": 4,
        "Ti": 10000 * 47.867 / (47.867 + 2 * 15.999), "Gd": 4.7, "Tb": 0.77,
        "Dy": 4.4, "Li": 75, "Y": 27, "Ho": 1, "Er": 2.9, "Tm": 0.4,
        "Yb": 2.8, "Lu": 0.43, "Sc": 16, "V": 150, "Cr": 110, "Co": 23,
        "Ni": 55, "Cu": 50, "Zn": 85, "Ga": 20, "Bi": 0.25, "B": 100,
    },
    "spider:sed-es-haskin-1966": {
        "La": 41.1, "Ce": 81.3, "Pr": 10.4, "Nd": 40.1, "Sm": 7.3,
        "Eu": 1.52, "Gd": 6.03, "Tb": 1.05, "Y": 31.8, "Ho": 1.2,
        "Er": 3.55, "Tm": 0.56, "Yb": 3.29, "Lu": 0.58,
    },
}

with (REPORTS / "geocodile-current.tsv").open(encoding="utf-8", newline="") as stream:
    actual = {
        (row["id"], row["element"]): float(row["reference"])
        for row in csv.DictReader(stream, delimiter="\t")
    }

failures = []
if ("spider:sed-es-haskin-1966", "Dy") in actual:
    failures.append("Haskin 1966 did not report Dy in the European shale This work column")
for standard, values in TABLES.items():
    for element, expected in values.items():
        found = actual.get((standard, element))
        if found is None or not math.isclose(found, expected, rel_tol=1e-12):
            failures.append(f"{standard} {element}: expected {expected}, got {found}")

if failures:
    raise SystemExit("\n".join(failures))
print(f"Verified {sum(map(len, TABLES.values()))} values against the transcribed Chapter02 tables.")
