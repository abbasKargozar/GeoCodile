"""Compare the current TAS geometry and normalization with independent references."""

import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess

import numpy as np
import pandas as pd
import pyrolite
from pyrolite.comp.codata import renormalise
from pyrolite.util.classification import TAS

from modules.Classification import prepare_tas


ROOT = Path(__file__).resolve().parents[1]
GCDKIT = Path.home() / ".local/opt/geocodile-r/usr/lib/R/site-library/GCDkit/Diagrams/Classification/English/TAS.r"


def distance(point, first, second):
    delta = (second[0] - first[0], second[1] - first[1])
    length = delta[0] ** 2 + delta[1] ** 2
    position = max(0, min(1, sum((point[index] - first[index]) * delta[index] for index in (0, 1)) / length)) if length else 0
    return math.hypot(*(point[index] - first[index] - position * delta[index] for index in (0, 1)))


def min_distance(point, lines):
    return min(distance(point, first, second) for line in lines for first, second in zip(line, line[1:]))


def main():
    node = os.environ.get("GEOCODILE_NODE") or shutil.which("node")
    if not node:
        raise RuntimeError("Set GEOCODILE_NODE to the Node.js executable.")
    script = "require('./Script/ClassificationDefinitions.js'); console.log(JSON.stringify(globalThis.ClassificationDefinitions.tas.boundaries))"
    lines = json.loads(subprocess.check_output([node, "-e", script], cwd=ROOT, text=True))
    source = GCDKIT.read_text(encoding="utf-8")
    pattern = r'lines\d+=list\("lines",x=c\(([^)]*)\),y=c\(([^)]*)\)'
    gcd_lines = []
    for xs, ys in re.findall(pattern, source):
        gcd_lines.append(list(zip([float(value) for value in xs.split(",")], [float(value) for value in ys.split(",")])))
    probes = {
        "lower_shared_intersection": (52, 5),
        "upper_left_continuation": (51.39, 14.5),
        "upper_right_continuation": (62.7, 14.4),
        "lower_right_continuation": (76, 1),
    }
    print("Geometry distances in oxide-coordinate units (probe choices approximate; zero means on a line):")
    for name, point in probes.items():
        print(f"  {name}: GeoCodile={min_distance(point, lines):.4f}; GCDkit={min_distance(point, gcd_lines):.4f}")
    print(f"GCDkit file: {GCDKIT} (labelled 1991; menu labelled 1986)")
    print(f"Pyrolite {pyrolite.__version__}; LeMaitre polygon model, not a digitization of Le Bas 1986")
    model = TAS(which_model="LeMaitre")
    points = pd.DataFrame([[48, 2], [55, 3], [60, 3], [67, 3], [49, 6], [55, 12]], columns=["SiO2", "Na2O + K2O"])
    print("Pyrolite interior examples:", list(model.predict(points)))
    row = {"SiO2": 49, "TiO2": 1, "Al2O3": 15, "MnO": 0.2, "MgO": 8, "CaO": 10,
           "Na2O": 3, "K2O": 1, "P2O5": 0.3, "FeOT": 10}
    result = prepare_tas({"columns": list(row), "rows": [row]})
    components = result["audit"]["components"]
    reference = renormalise(pd.DataFrame([row]), components=components, scale=100)
    error = max(abs(result["rows"][0][component] - reference[component].iloc[0]) for component in components)
    split = {name: value for name, value in row.items() if name != "FeOT"}
    split.update({"FeO": 9, "Fe2O3": 159.688 / (2 * 71.844)})
    split_result = prepare_tas({"columns": list(split), "rows": [split]})
    print(f"Normalization: max absolute difference from Pyrolite={error:.3g} wt.%")
    print(f"Equal iron expressed as FeOT versus split FeO/Fe2O3: SiO2={result['samples'][0]['silica']:.6f} versus {split_result['samples'][0]['silica']:.6f} wt.%")
    assert np.isfinite(error)


if __name__ == "__main__":
    main()
