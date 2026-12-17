const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function context() {
  const root = {SpiderData: {elementsFor: standard => standard.elements}};
  vm.runInNewContext(fs.readFileSync("Script/PlotAccessibleData.js", "utf8"), root);
  return root;
}

test("Spider data exposes normalized values and missing elements without inventing values", () => {
  const root = context();
  root.SpiderPlot = {current: {result: {standard: {elements: ["La", "Ce"], referenceLabel: "CI"}, samples: [{name: "A", values: [2, null]}]}}};
  const data = root.PlotAccessibleData.model(root.SpiderPlot);
  assert.equal(data.count, 2);
  assert.deepEqual(Array.from(data.row(0)), ["A", "La", 2]);
  assert.deepEqual(Array.from(data.row(1)), ["A", "Ce", "Unavailable"]);
});

test("Harker data uses displayed point values and Classification excludes off-plot samples", () => {
  const root = context();
  root.HarkerPlot = {current: {payload: {x: "SiO2", basis: "anhydrous"}, points: [[0, 0.5, 0.5, "MgO", 55, 4]]}};
  assert.deepEqual(Array.from(root.PlotAccessibleData.model(root.HarkerPlot).row(0)), ["Sample 1", "SiO2", 55, "MgO", 4]);
  const sample = {name: "A", silica: 52, alkalis: 4};
  root.ClassificationPlot = {current: {result: {samples: [sample, {name: "outside"}]}, workflow: {definition: {axes: {x: {label: "SiO2", key: "silica"}, y: {label: "Alkalis", key: "alkalis"}}}, visibleSamples: result => result.samples.slice(0, 1)}}};
  const data = root.PlotAccessibleData.model(root.ClassificationPlot);
  assert.equal(data.count, 1);
  assert.deepEqual(Array.from(data.row(0)), ["A", 52, 4]);
});

test("Classification data describes axes and field labels without assigning a rock name", () => {
  const root = context();
  root.ClassificationPlot = {current: {result: {samples: []}, workflow: {definition: {
    axes: {x: {label: "Silica", min: 37, max: 77}, y: {label: "Alkalis", min: 0, max: 15}},
    labels: [[1, 2, "Basaltic|andesite"]], boundaries: [[[37, 0], [41, 3]]], note: "Rock names are not assigned automatically."
  }, visibleSamples: result => result.samples}}};
  const description = root.PlotAccessibleData.model(root.ClassificationPlot).description;
  assert.match(description, /Silica: 37 to 77/);
  assert.match(description, /Basaltic andesite/);
  assert.match(description, /not assigned automatically/);
  assert.equal(root.PlotAccessibleData.model(root.ClassificationPlot).boundaries[0], "Silica: 37, Alkalis: 0; Silica: 41, Alkalis: 3");
});
