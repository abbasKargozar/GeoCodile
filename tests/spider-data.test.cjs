const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function loadData() {
  const context = {};
  for (const file of ["SpiderStandards.js", "SpiderData.js"]) vm.runInNewContext(fs.readFileSync(`Script/${file}`, "utf8"), context);
  return context.SpiderData;
}

test("standalone preparation normalizes mixed units without mutating input", () => {
  const service = loadData();
  const data = {columns: ["Sample", "La (ppm)", "Ce (ppb)"], rows: [{Sample: "A", "La (ppm)": 0.474, "Ce (ppb)": 1224}]};
  const before = JSON.stringify(data);
  const result = service.prepare(data, "ppm", "spider:ree-sun-mcdonough-1989");
  assert.equal(result.samples[0].name, "A");
  assert.equal(result.samples[0].values[0], 2);
  assert.equal(result.samples[0].values[1], 2);
  assert.equal(JSON.stringify(data), before);
});

test("dynamic reference uses selected source rows and the same oxide fallback as samples", () => {
  const service = loadData();
  const data = {columns: ["K", "K2O"], rowIndices: [3, 9], rows: [{K: 0, K2O: 1}, {K: 100, K2O: 1}]};
  const result = service.prepare(data, "ppm", "spider:norm-sample-mean", false, [3, 9], {mode: "multi"});
  assert.equal(result.standard.values.K, 50);
  assert.equal(result.samples.length, 1);
  assert.equal(result.samples[0].values[0], 2);
  assert.equal(result.skipped, 1);
  assert.throws(() => service.prepare(data, "ppm", "spider:norm-sample-mean", false, [12], {mode: "multi"}), /no longer available/);
});

test("custom element selection follows the standard order", () => {
  const service = loadData();
  const elements = service.meanElements({columns: ["Yb", "La", "Ce"]}, "custom", ["Yb", "La"]);
  assert.deepEqual(Array.from(elements), ["La", "Yb"]);
  assert.throws(() => service.prepare({columns: ["La"], rows: [{La: 1}]}, "ppm", "spider:norm-sample-mean", false, [], {mode: "custom", customElements: []}), /Choose at least one/);
});
