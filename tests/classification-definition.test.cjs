const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function load(...files) {
  const context = vm.createContext({});
  for (const file of files) vm.runInContext(fs.readFileSync(`Script/${file}.js`, "utf8"), context);
  return context;
}

test("TAS scientific definition is independent and immutable", () => {
  const {tas} = load("ClassificationDefinitions").ClassificationDefinitions;
  assert.equal(tas.reference, "Le Bas et al. (1986), Figures 1–2");
  assert.deepEqual(Array.from(tas.boundaries[0], point => Array.from(point)), [[41, 0], [41, 7], [52.5, 14]]);
  assert.equal(tas.axes.x.min, 37);
  assert.equal(tas.axes.y.max, 15);
  assert.equal(Object.isFrozen(tas.boundaries[0][0]), true);
  assert.match(tas.note, /approximate/);
  assert.match(tas.note, /not assigned automatically/);
});

test("renderer uses the supplied definition without browser state", () => {
  const context = load("ClassificationStyle", "ClassificationDefinitions", "ClassificationPlane", "ClassificationSVG");
  const definition = context.ClassificationDefinitions.tas;
  const samples = [{index: 0, name: "Inside", silica: 50, alkalis: 4}, {index: 1, name: "Outside", silica: 78, alkalis: 4}];
  const svg = context.ClassificationSVG.chart({samples}, definition);
  assert.match(svg, /polyline points="171\.00,560\.00 171\.00,331\.33 403\.88,102\.67"/);
  assert.match(svg, /Inside: SiO2 50/);
  assert.doesNotMatch(svg, /Outside: SiO2/);
  const altered = {...definition, title: "Independent definition", boundaries: [[[37, 0], [77, 15]]], labels: [], axes: definition.axes};
  const other = context.ClassificationSVG.chart({samples: []}, altered);
  assert.match(other, /Independent definition/);
  assert.match(other, /polyline points="90\.00,560\.00 900\.00,70\.00"/);
  assert.doesNotMatch(other, /Picrobasalt/);
});
