const test = require("node:test");
const assert = require("node:assert/strict");
global.window = {};
require("../Script/SheetEdits.js");
require("../Script/SheetOperations.js");
require("../Script/DatasetState.js");

function harness() {
  const datasets = new DatasetState(), dimensions = new WeakMap(), changes = [], replayed = [];
  let rules = [{column: "A"}];
  const options = {state: datasets.state, edits: window.SheetEdits,
    activeDataset: () => datasets.datasets[datasets.activeIndex],
    dimensions: () => dimensions.get(datasets.datasets[datasets.activeIndex]),
    changed: (entry, redraw) => { changes.push({entry, redraw}); datasets.sync({search: "", rules}); },
    replayed: (direction, entry) => replayed.push([direction, entry.label]),
    duplicateColumn() {}, invalidColumn() {},
    renameFilters: (from, to) => { rules = rules.map(rule => rule.column === from ? {...rule, column: to} : rule); }};
  const sheet = name => ({datasetName: name, columns: ["A", "B"], rows: [{A: 1, B: 2}], meta: {A: "<dbl>", B: "<dbl>"}, committed: false});
  const first = sheet("First"), second = sheet("Second");
  datasets.addMany([first, second]);
  datasets.activate(0, {search: "", rules: []});
  const service = new SheetOperations(options);
  return {service, datasets, dimensions, changes, replayed, first, second, rules: () => rules};
}

test("each dataset keeps its own history and redo is cleared by a new edit", () => {
  const {service, datasets} = harness();
  service.cells([[0, "A", 10]], "first edit");
  datasets.activate(1, {search: "", rules: []});
  assert.equal(service.canReplay("undo"), false);
  service.cells([[0, "B", 20]], "second edit");
  datasets.activate(0, {search: "", rules: []});
  service.replay("undo");
  assert.equal(datasets.state.rows[0].A, 1);
  service.cells([[0, "B", 30]], "new edit");
  assert.equal(service.canReplay("redo"), false);
  datasets.activate(1, {search: "", rules: []});
  service.replay("undo");
  assert.equal(datasets.state.rows[0].B, 2);
});

test("confirmed sheets block data edits but allow view-only history", () => {
  const {service, datasets} = harness();
  const widths = new Map();
  service.cells([[0, "A", 10]], "edit");
  service.record(window.SheetEdits.dimensionEdit(widths, "A", undefined, 150, "resize"));
  datasets.state.committed = true;
  assert.equal(service.cells([[0, "A", 20]], "blocked"), false);
  assert.equal(service.replay("undo"), true);
  assert.equal(widths.has("A"), false);
  assert.equal(service.replay("undo"), false);
  assert.equal(datasets.state.rows[0].A, 10);
});

test("renaming preserves dimensions and updates filters through undo and redo", () => {
  const {service, datasets, dimensions, first, rules} = harness();
  const originalRow = datasets.state.rows[0];
  const sizes = {columns: new Map([["A", 175]]), rows: new WeakMap([[originalRow, 42]])};
  dimensions.set(first, sizes);
  service.renameColumn("A", "X");
  assert.equal(sizes.columns.get("X"), 175);
  assert.equal(sizes.rows.get(datasets.state.rows[0]), 42);
  assert.equal(rules()[0].column, "X");
  service.replay("undo");
  assert.equal(sizes.columns.get("A"), 175);
  assert.equal(rules()[0].column, "A");
  service.replay("redo");
  assert.equal(datasets.state.rows[0].X, 1);
  assert.equal(rules()[0].column, "X");
});

test("structural operations are reversible", () => {
  const {service, datasets} = harness();
  service.addRow(() => null);
  service.addColumn("C");
  service.deleteStructure("column", new Set(["B"]));
  service.transpose();
  assert.deepEqual(datasets.state.columns, ["Attribute", "Row_1", "Row_2"]);
  for (let count = 0; count < 4; count++) service.replay("undo");
  assert.deepEqual(datasets.state.columns, ["A", "B"]);
  assert.deepEqual(datasets.state.rows, [{A: 1, B: 2}]);
});
