const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const context = vm.createContext({});
for (const file of ["ClassificationStyle", "ClassificationTernary"]) vm.runInContext(fs.readFileSync(`Script/${file}.js`, "utf8"), context);
const definition = () => ({title: "Synthetic ternary", normalization: "closure", components: [
  {key: "top", label: "A"}, {key: "left", label: "B"}, {key: "right", label: "C"}
], grid: [0.5], boundaries: [[[1, 0, 0], [0, 1, 1]]], labels: [{point: [1, 1, 1], text: "Field & one"}]});

test("ternary closure maps vertices, edges and center without changing input", () => {
  const plane = new context.ClassificationTernary(definition());
  for (const [values, expected] of [[[1, 0, 0], [495, 75]], [[0, 1, 0], [215, 560]], [[0, 0, 1], [775, 560]], [[0, 1, 1], [495, 560]]]) {
    const point = plane.project(values);
    assert.deepEqual([point.x, point.y], expected);
  }
  const values = [10, 10, 10], center = plane.project(values);
  assert.deepEqual(values, [10, 10, 10]);
  assert.ok(Math.abs(center.x - 495) < 1e-10);
  assert.ok(Math.abs(center.y - (75 + 560 + 560) / 3) < 1e-10);
  assert.deepEqual(Array.from(plane.normalize([Number.MAX_VALUE, Number.MAX_VALUE, 0])), [0.5, 0.5, 0]);
  assert.deepEqual(Array.from(plane.normalize([Number.MIN_VALUE, Number.MIN_VALUE, 0])), [0.5, 0.5, 0]);
});

test("ternary omits invalid samples and draws styles, legend and grid", () => {
  const plane = new context.ClassificationTernary(definition());
  const result = {samples: [{name: "A&B", index: 0, top: 1, left: 1, right: 0, row: {Group: "One"}},
    {name: "Zero", top: 0, left: 0, right: 0}, {name: "Negative", top: -1, left: 1, right: 1},
    {name: "Missing", top: 1, left: null, right: 1}, {name: "Infinite", top: Infinity, left: 1, right: 1}]};
  const prepared = plane.prepare(result), settings = context.ClassificationStyle.defaults();
  settings.legendColumn = "Group";
  settings.items["group:One"] = {color: "#123456", shape: "diamond", label: "Group 1"};
  assert.equal(prepared.samples.length, 1);
  assert.equal(prepared.omitted.length, 4);
  const svg = plane.chart(result, "", settings);
  assert.match(svg, /Field &amp; one/);
  assert.match(svg, /A&amp;B: A: 1, B: 1, C: 0/);
  assert.match(svg, /Group 1/);
  assert.match(svg, /#123456/);
  assert.equal((svg.match(/stroke="#e0e4e8"/g) || []).length, 3);
  assert.doesNotMatch(svg, /Negative:|NaN|Infinity/);
});

test("ternary rejects ambiguous definitions and invalid geometry", () => {
  assert.throws(() => new context.ClassificationTernary({...definition(), normalization: undefined}), /explicit closure/);
  const duplicate = definition(); duplicate.components[1].key = "top";
  assert.throws(() => new context.ClassificationTernary(duplicate), /distinct components/);
  const badGrid = definition(); badGrid.grid = [1];
  assert.throws(() => new context.ClassificationTernary(badGrid), /grid fractions/);
  const badBoundary = definition(); badBoundary.boundaries = [[[1, 0, 0], [0, 0, 0]]];
  assert.throws(() => new context.ClassificationTernary(badBoundary).chart({samples: []}), /Invalid ternary coordinate/);
});
