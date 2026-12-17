const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const context = vm.createContext({});
vm.runInContext(fs.readFileSync("Script/PlotProjectFormat.js", "utf8"), context);
const format = context.PlotProjectFormat;

function sample(id, family, dataset = 0) {
  return {id, family, action: `${family}:example`, title: id, source: {dataset, name: "Rocks"},
    state: {version: 1, data: {selected: ["La", "Ce"], unit: "ppm"}}, view: {zoom: 1}};
}

test("the versioned envelope round-trips heterogeneous tabs without mutation", () => {
  const items = [sample("a", "harker"), sample("b", "spider", 1), sample("c", "classification", null)];
  const envelope = format.create(items, "b");
  const restored = JSON.parse(JSON.stringify(envelope));
  assert.equal(format.VERSION, 1);
  assert.equal(format.validate(restored, {datasetCount: 2}), restored);
  assert.equal(restored.active, "b");
  assert.deepEqual(restored.items.map(plot => plot.family), ["harker", "spider", "classification"]);
  assert.equal(restored.items[2].source.dataset, null);
  assert.deepEqual(restored.items[1].state.data.selected, ["La", "Ce"]);
});

test("invalid versions, duplicate IDs and dangling selection are rejected", () => {
  const item = sample("a", "harker");
  assert.throws(() => format.validate({version: 2, active: null, items: []}), /Unsupported/);
  assert.throws(() => format.validate({active: -1, items: []}), /Unsupported/);
  assert.throws(() => format.create([item, item], "a"), /unique/);
  assert.throws(() => format.create([item], "missing"), /existing plot id/);
});

test("sheet references and family state are checked independently", () => {
  const item = sample("a", "spider", 2);
  assert.throws(() => format.validate({version: 1, active: "a", items: [item]}, {datasetCount: 2}), /outside/);
  assert.throws(() => format.create([{...item, source: {dataset: -1, name: "A"}}]), /source/);
  assert.throws(() => format.create([{...item, state: {version: 0, data: {}}}]), /state/);
  assert.throws(() => format.create([{...item, state: {version: 1, data: []}}]), /state/);
  assert.doesNotThrow(() => format.create([sample("future", "future-family")]));
});

test("invalid JSON values are rejected instead of being changed by serialization", () => {
  for (const value of [NaN, Infinity, undefined, () => {}]) {
    const item = sample("a", "harker");
    item.state.data.value = value;
    assert.throws(() => format.create([item]), /JSON/);
  }
  const item = sample("a", "harker");
  item.view.self = item.view;
  assert.throws(() => format.create([item]), /circular/);
  const sparse = sample("b", "spider");
  sparse.view.values = Array(1);
  assert.throws(() => format.create([sparse]), /JSON/);
  const hidden = sample("c", "spider");
  Object.defineProperty(hidden.view, "hidden", {value: 1});
  assert.throws(() => format.create([hidden]), /JSON/);
  const extra = sample("d", "spider");
  extra.state.data.selected.extra = 1;
  assert.throws(() => format.create([extra]), /JSON/);
});
