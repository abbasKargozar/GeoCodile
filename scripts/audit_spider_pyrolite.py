"""Compare live GeoCodile references and normalization with pyrolite 0.3.x."""
import csv
import json
import math
import subprocess
from pathlib import Path

import pandas as pd
import pyrolite
import pyrolite.geochem
from pyrolite.geochem.norm import get_reference_composition

ROOT = Path(__file__).resolve().parents[1]
NODE = "/opt/GapGPT/resources/bin/node"
PAIRS = {
    "spider:ree-sun-mcdonough-1989": "Chondrite_SM89",
    "spider:ree-mcdonough-sun-1995": "Chondrite_MS95",
    "spider:ree-palme-oneill-2014": "Chondrite_PON",
    "spider:pm-sun-mcdonough-1989": "PM_SM89",
    "spider:pyrolite-mcdonough-sun-1995": "Pyrolite_MS95",
    "spider:pm-palme-oneill-2014": "PM_PON",
    "spider:dm-workman-hart-2005": "DMM_WH2005",
    "spider:dm-salters-stracke-2004": "DM_SS2004",
    "spider:nmorb-sun-mcdonough-1989": "NMORB_SM89",
    "spider:emorb-sun-mcdonough-1989": "EMORB_SM89",
    "spider:oib-sun-mcdonough-1989": "OIB_SM89",
    "spider:crust-rudnick-gao-2003-ucc": "UCC_RG2003",
    "spider:crust-rudnick-gao-2014-ucc": "UCC_RG2014",
    "spider:crust-rudnick-gao-2003-lcc": "LCC_RG2003",
    "spider:crust-rudnick-gao-2003-bcc": "BCC_RG2003",
    "spider:sed-paas-taylor-mclennan85": "PAAS_TM1985",
    "spider:sed-paas-mclennan-2001": "PAAS_TM1985",
    "spider:sed-paas-pourmand-2012": "PAAS_Pourmand2012",
    "spider:sed-nasc-gromet-1984": "NASC_Gromet1984",
    "spider:sed-ucc-mclennan-2001": "UCC_McLennan2001",
}
NODE_CODE = r'''
const fs = require("node:fs"), vm = require("node:vm"), context = {};
vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
const output = {};
const columns = "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Ru Rh Pd Ag Cd In Sn Sb Te I Cs Ba La Ce Pr Nd Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Tl Pb Bi Th U Os Ir Pt Au".split(" ");
for (const id of JSON.parse(process.argv[1])) {
  try {
    const rows = [10, 20].map(value => Object.fromEntries(columns.map(element => [element, value])));
    const result = context.SpiderData.prepare({columns, rows}, "ppm", id);
    const elements = result.standard.diagramLabel ? Object.keys(result.standard.values) : "La Ce Pr Nd Sm Eu Gd Tb Dy Ho Er Tm Yb Lu".split(" ");
    output[id] = {values: result.standard.values, samples: Object.fromEntries(elements.map((element, index) => [element, result.samples.map(sample => sample.values[index])]))};
  } catch (error) { output[id] = {error: error.message}; }
}
process.stdout.write(JSON.stringify(output));
'''


def ppm(value, unit):
    if not isinstance(value, (int, float)) or not math.isfinite(value):
        return None
    if pd.isna(unit):
        return value
    scale = {"ppm": 1, "ppb": 0.001, "%": 10000, "wt%": 10000}
    return value * scale[unit] if unit in scale else None


def main():
    output = subprocess.check_output([NODE, "-e", NODE_CODE, json.dumps(list(PAIRS))], cwd=ROOT, text=True)
    actual = json.loads(output)
    rows = []
    for standard, model_name in PAIRS.items():
        if "error" in actual[standard]:
            print(standard, actual[standard]["error"])
            continue
        model = get_reference_composition(model_name)
        for element, app in actual[standard]["values"].items():
            if element not in model.comp or app is None or not isinstance(app, (int, float)) or app <= 0:
                continue
            other = ppm(model.comp[element], model.units.get(element))
            if other is None or other <= 0:
                continue
            samples = pd.DataFrame({element: [10.0, 20.0]})
            pyrolite_ratios = samples.pyrochem.normalize_to(reference=[other])[element].tolist()
            custom_ratios = samples.pyrochem.normalize_to(reference=[app])[element].tolist()
            app_ratios = actual[standard]["samples"][element]
            rows.append([standard, model_name, element, app, other, (app / other - 1), app_ratios[0],
                         pyrolite_ratios[0], app_ratios[1], pyrolite_ratios[1], custom_ratios[0], custom_ratios[1],
                         "unspecified; assumed ppm" if pd.isna(model.units.get(element)) else model.units.get(element)])
    target = ROOT / "reports/spider-comparison/pyrolite-comparison.tsv"
    with target.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.writer(stream, delimiter="\t")
        writer.writerow(["standard", "pyrolite_model", "element", "geocodile_ppm", "pyrolite_ppm", "reference_relative_difference", "geo_sample10", "pyro_sample10", "geo_sample20", "pyro_sample20", "pyro_custom_sample10", "pyro_custom_sample20", "pyrolite_unit"])
        writer.writerows(rows)
    differences = [row for row in rows if abs(row[5]) > 1e-8]
    print(f"pyrolite {pyrolite.__version__}: {len(rows)} element pairs; {len(differences)} different references")
    calculation_differences = [row for row in rows if any(a is None or abs(a / b - 1) > 1e-8 for a, b in ((row[6], row[10]), (row[8], row[11])))]
    print(f"Common-reference normalized values: {len(rows) * 2} comparisons; {len(calculation_differences)} element pairs differ")
    for row in differences:
        print(f"{row[0]} {row[2]}: GeoCodile={row[3]:g}, pyrolite={row[4]:g}, difference={100 * row[5]:+.4g}%")


if __name__ == "__main__":
    main()
