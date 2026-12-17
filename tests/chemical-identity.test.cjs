const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("chemical identification and units are available independently of Harker", () => {
  const scope = vm.createContext({});
  vm.runInContext(fs.readFileSync("Script/ChemicalIdentity.js", "utf8"), scope);
  const identity = scope.ChemicalIdentity;
  assert.equal(identity.element("La_ppm"), "La");
  assert.equal(identity.element("Zr (ppb)"), "Zr");
  assert.equal(identity.find("Si_O2 (wt.%)", ["SiO2", "MgO"]), "SiO2");
  assert.equal(identity.unit("SiO2 (wt.%)"), "wt.%");
  assert.equal(identity.unit("La_ppb"), "ppb");
  assert.equal(identity.unit("La"), null);
  assert.equal(identity.hasConcentrationUnit("La (ppm)"), true);
  assert.equal(identity.hasConcentrationUnit("SiO2 (%)"), false);
  assert.equal(identity.element("Sample"), null);
});
