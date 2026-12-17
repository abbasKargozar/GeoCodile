const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function dataService() {
  const scope = vm.createContext({});
  scope.window = scope;
  vm.runInContext(fs.readFileSync("Script/ChemicalIdentity.js", "utf8"), scope);
  vm.runInContext(fs.readFileSync("Script/HarkerData.js", "utf8"), scope);
  return scope.HarkerData;
}

test("payload preparation preserves source rows and assigns automatic legends", () => {
  const service = dataService();
  const data = {columns: ["Sample", "SiO2", "MgO", "__geocodile_legend__", "ignored"], rowIndices: [4, 8],
    rows: [{Sample: "A", SiO2: 50, MgO: 10}, {Sample: "", SiO2: 60, MgO: 5}]};
  const snapshot = JSON.stringify(data);
  const payload = service.preparePayload(data, {}, {x: "SiO2", ys: ["MgO"], basis: "raw", legend: {group: {visible: true, column: ""}}, settings: {font_size: 10}});
  assert.equal(payload.settings.legend_column, "__geocodile_legend___");
  assert.equal(payload.rows[0].__geocodile_legend___, "A");
  assert.equal(payload.rows[1].__geocodile_legend___, "Sample 9");
  assert.equal(payload.columns.includes("ignored"), false);
  assert.equal(JSON.stringify(data), snapshot);
});

test("trace and index inputs are selected for their diagram family", () => {
  const service = dataService();
  const data = {columns: ["SiO2", "Zr (ppm)", "BaO", "Qz", "CaO_silicate", "Group"], rows: [{SiO2: 50}]};
  const options = {x: "SiO2", ys: ["SiO2"], basis: "raw", legend: {group: {visible: true, column: "Group"}}, settings: {}};
  const columns = plot => Array.from(service.preparePayload(data, plot, options).columns);
  assert.deepEqual(columns({trace: true}), ["SiO2", "Zr (ppm)", "Group"]);
  assert.deepEqual(columns({index: {name: "larsen"}}), ["SiO2", "BaO", "Group"]);
  assert.deepEqual(columns({index: {name: "di"}}), ["SiO2", "Qz", "Group"]);
  assert.deepEqual(columns({index: {name: "cia"}}), ["SiO2", "CaO_silicate", "Group"]);
});

test("normalization handles partial and incomplete samples and validates iron", () => {
  const service = dataService();
  const payload = {basis: "anhydrous", columns: ["SiO2", "MgO", "FeO"], x: "SiO2", ys: ["MgO"],
    rows: [{SiO2: 50, MgO: 10, FeO: 5}, {SiO2: 60, MgO: 10, FeO: null}], allow_partial_oxides: true};
  const metadata = service.prepareMetadata(payload);
  let prepared = service.prepareSamples(payload, metadata.components);
  assert.ok(Math.abs(prepared.samples[0].x - 50 / 65 * 100) < 1e-10);
  assert.ok(Number.isNaN(prepared.samples[1].x));
  assert.equal(prepared.incompleteCount, 1);
  payload.allow_incomplete_rows = true;
  prepared = service.prepareSamples(payload, metadata.components);
  assert.ok(Math.abs(prepared.samples[1].x - 60 / 70 * 100) < 1e-10);
  payload.columns.push("FeOT");
  assert.throws(() => service.prepareMetadata(payload), /Ambiguous iron/);
});

test("trace units and prepared index values are handled independently of the UI", () => {
  const service = dataService();
  const payload = {basis: "raw", trace: true, columns: ["Zr (ppm)", "MgO"], x: "Zr (ppm)", ys: ["MgO"], rows: [{"Zr (ppm)": 20, MgO: 5}]};
  const metadata = service.prepareMetadata(payload);
  assert.equal(metadata.units["Zr (ppm)"], "ppm");
  assert.equal(metadata.units.MgO, "wt.%");
  assert.equal(service.prepareSamples(payload, metadata.components, {values: [-5]}).samples[0].x, -5);
  payload.x = "Zr (ppb)";
  assert.throws(() => service.prepareMetadata(payload), /must be in ppm/);
});
