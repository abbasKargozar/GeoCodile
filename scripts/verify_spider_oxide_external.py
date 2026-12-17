"""Compare selected elemental values with pyrolite and GCDkit normalization."""
import json
import os
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import pandas as pd
import pyrolite.geochem

ROOT = Path(__file__).resolve().parents[1]
NODE = "/opt/GapGPT/resources/bin/node"
RUNTIME = Path("/home/charlie/.local/opt/geocodile-r")
NODE_CODE = r'''
const fs = require("node:fs"), vm = require("node:vm"), context = {};
vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
const columns = ["K", "K2O", "P", "P2O5", "Ti", "TiO2", "La"];
const rows = [
  {K:0,K2O:1,P:0,P2O5:1,Ti:0,TiO2:1,La:1},
  {K:"",K2O:1,P:"",P2O5:1,Ti:"",TiO2:1,La:1},
  {K:-1,K2O:1,P:"invalid",P2O5:1,Ti:"invalid",TiO2:1,La:1},
  {K:10,K2O:1,P:20,P2O5:1,Ti:30,TiO2:1,La:1}
];
const result = context.SpiderData.prepare({columns,rows}, "ppm", "spider:crust-rudnick-gao-2003-ucc");
const elements = Object.keys(result.standard.values);
process.stdout.write(JSON.stringify({reference:result.standard.values, samples:result.samples.map(sample => Object.fromEntries(["K","P","Ti"].map(element => [element,sample.values[elements.indexOf(element)]]))), skipped:result.skipped}));
'''


def main():
    app = json.loads(subprocess.check_output([NODE, "-e", NODE_CODE], cwd=ROOT, text=True))
    elements = ["K", "P", "Ti"]
    converted = pd.DataFrame({"K2O": [10000.0], "P2O5": [10000.0], "TiO2": [10000.0]}).pyrochem.convert_chemistry(to=elements).iloc[0]
    selected = pd.DataFrame([[0.0, 0.0, 0.0], converted.tolist(), converted.tolist(), [10.0, 20.0, 30.0]], columns=elements, index=["zero", "missing", "invalid", "positive"])
    reference = pd.DataFrame([[app["reference"][element] for element in elements]], columns=elements, index=["UCC"])
    pyrolite_result = selected.pyrochem.normalize_to(reference=reference.iloc[0].to_numpy())
    runtime_lib = RUNTIME / "usr/lib/R"
    environment = os.environ.copy()
    environment.update({"R_HOME": str(runtime_lib), "R_LIBS_SITE": str(runtime_lib / "site-library"), "TCL_LIBRARY": str(RUNTIME / "usr/share/tcltk/tcl8.6"), "TK_LIBRARY": str(RUNTIME / "usr/share/tcltk/tk8.6"), "LD_LIBRARY_PATH": ":".join(str(path) for path in [runtime_lib / "lib", RUNTIME / "usr/lib/x86_64-linux-gnu", RUNTIME / "usr/lib/x86_64-linux-gnu/blas", RUNTIME / "usr/lib/x86_64-linux-gnu/lapack"])})
    with tempfile.TemporaryDirectory() as directory:
        sample_path, reference_path, output_path = [Path(directory) / name for name in ("samples.csv", "reference.csv", "output.csv")]
        selected.to_csv(sample_path)
        reference.to_csv(reference_path)
        subprocess.run([str(runtime_lib / "bin/exec/R"), "--vanilla", "--slave", f"--file={ROOT / 'scripts/gcdkit_spider_oxide_check.R'}", "--args", str(sample_path), str(reference_path), str(output_path)], cwd=ROOT, env=environment, check=True)
        gcdkit_result = pd.read_csv(output_path, index_col=0).rename(columns={f"{element}N": element for element in elements})[elements]
    assert gcdkit_result.loc["zero"].isna().all()
    assert np.allclose(pyrolite_result.iloc[1:].to_numpy(), gcdkit_result.iloc[1:].to_numpy(), rtol=1e-10, atol=0)
    assert app["skipped"] == 3
    for row_index, name in enumerate(selected.index):
        for element in elements:
            value = app["samples"][row_index][element]
            if name == "zero":
                assert value is None and pyrolite_result.loc[name, element] == 0
            else:
                assert np.isclose(value, pyrolite_result.loc[name, element], rtol=2e-5, atol=0), (name, element, value, pyrolite_result.loc[name, element])
    print("Pyrolite and GCDkit agree on nine positive ratios; Pyrolite returns zero and GCDkit returns NA for the three zeros.")
    print("GeoCodile omits the three zeros and agrees on nine positive ratios within conversion tolerance.")
    print("Pyrolite performs the oxide conversion independently; GCDkit receives those selected elemental values. Neither tool decides GeoCodile's conflicting-column precedence.")


if __name__ == "__main__":
    main()
