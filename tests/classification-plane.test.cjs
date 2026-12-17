const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const context = vm.createContext({});
for (const file of ["ClassificationStyle", "ClassificationPlane", "ClassificationSVG"]) {
  vm.runInContext(fs.readFileSync(`Script/${file}.js`, "utf8"), context);
}

function example() {
  return {title: "Synthetic", ariaLabel: "Synthetic diagram", axes: {
    x: {key: "ratio", label: "Zr/Ti", scale: "log", min: 0.01, max: 100, ticks: [0.01, 1, 100]},
    y: {key: "measure", label: "Other axis", min: -10, max: 10, ticks: [-10, 0, 10]}
  }, boundaries: [[[0.001, -20], [1000, 20]]], labels: [[1, 0, "Test field"]]};
}

test("two-dimensional renderer handles log and linear axes without TAS-specific labels", () => {
  const definition = example();
  const result = {samples: [{name: "Inside", index: 0, ratio: 1, measure: 0},
    {name: "Invalid", index: 1, ratio: 0, measure: 0}, {name: "Outside", index: 2, ratio: 1000, measure: 0}]};
  const svg = context.ClassificationSVG.chart(result, definition);
  assert.match(svg, /polyline points="-112\.50,805\.00 1102\.50,-175\.00"/);
  assert.match(svg, /<svg x="90" y="70" width="810" height="490" viewBox="90 70 810 490" overflow="hidden">/);
  assert.match(svg, /Inside: Zr\/Ti 1, Other axis 0/);
  assert.doesNotMatch(svg, /Invalid:|Outside:|SiO2|Na2O/);
  assert.equal(context.ClassificationSVG.visibleSamples(result, definition).length, 1);
  assert.match(svg, /cx="495" cy="315"/);
});

test("two-dimensional renderer rejects invalid domains and geometry", () => {
  const definition = example();
  definition.axes.x.min = 0;
  assert.throws(() => context.ClassificationSVG.chart({samples: []}, definition), /Invalid x axis/);
  const invalidBoundary = example();
  invalidBoundary.boundaries = [[[0, 0], [1, 1]]];
  assert.throws(() => context.ClassificationSVG.chart({samples: []}, invalidBoundary), /outside the axis domain/);
  const invalidLabel = example();
  invalidLabel.labels = [[0, 1, "Invalid"]];
  assert.throws(() => context.ClassificationSVG.chart({samples: []}, invalidLabel), /Invalid field label/);
});
