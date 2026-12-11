const test = require("node:test");
const assert = require("node:assert/strict");
global.window = {};
require("../Script/SheetEdits.js");
const { History, position, cellEdit, structureEdit, dimensionEdit, toTSV, pasteValues, selectionTable } = window.SheetEdits;

test("renaming a column preserves values and metadata through undo and redo", () => {
  const sheet = {columns: ["sample", "SiO2"], rows: [{sample: "A", SiO2: 42}], meta: {sample: "<chr>", SiO2: "<dbl>"}};
  const history = new History();
  assert.equal(window.SheetEdits.renameColumn(sheet, "SiO2", "SAMPLE"), null);
  assert.equal(window.SheetEdits.renameColumn(sheet, "SiO2", ""), null);
  history.record(window.SheetEdits.renameColumn(sheet, "SiO2", "silica"));
  assert.equal(sheet.rows[0].silica, 42);
  assert.equal(sheet.meta.silica, "<dbl>");
  assert.equal(sheet.columns[1], "silica");
  history.replay("undo");
  assert.equal(sheet.rows[0].SiO2, 42);
  history.replay("redo");
  assert.equal(sheet.rows[0].silica, 42);
});

test("column dragging scrolls toward the nearby edge only", () => {
  const speed = window.SheetEdits.dragScrollSpeed;
  assert.ok(speed(101, 100, 500) < speed(150, 100, 500));
  assert.equal(speed(300, 100, 500), 0);
  assert.ok(speed(499, 100, 500) > speed(450, 100, 500));
  assert.equal(speed(99, 100, 500), 0);
});

function samples() {
  return {
    columns: ["ID", "Fe:Mg"], meta: { ID: "<chr>", "Fe:Mg": "<dbl>" },
    rows: [{ ID: 'A\t"B"\nC', "Fe:Mg": 4.1 }, { ID: "hidden", "Fe:Mg": 0 }, { ID: "007", "Fe:Mg": 3 }]
  };
}

test("cut and paste a filtered rectangle with original types and embedded punctuation", () => {
  const sheet = samples(), history = new History();
  const visible = [0, 2];
  const selection = new Set(["2:Fe:Mg", "2:ID", "0:Fe:Mg", "0:ID"]);
  const original = structuredClone(sheet.rows);
  const tsv = toTSV(sheet, selection, visible);
  assert.equal(tsv, '"A\t""B""\nC"\t4.1\n007\t3');
  history.record(cellEdit(sheet, Array.from(selection, key => [...position(key), null]), "cut"));
  assert.deepEqual(sheet.rows.map(row => row.ID), [null, "hidden", null]);
  history.replay("undo");
  assert.deepEqual(sheet.rows, original);
  history.replay("redo");
  history.record(cellEdit(sheet, pasteValues(sheet, new Set(["0:ID"]), visible, tsv + "\r\n"), "paste"));
  assert.deepEqual(sheet.rows, original);
});

test("deleting rows, undoing and then starting a new edit discards redo", () => {
  const sheet = samples(), history = new History();
  const original = structuredClone(sheet.rows);
  history.record(cellEdit(sheet, [[2, "Fe:Mg", 12]], "edit"));
  history.record(structureEdit(sheet, { rows: sheet.rows.slice(1) }, "delete first row"));
  assert.equal(sheet.rows[1]["Fe:Mg"], 12);
  history.record(cellEdit(sheet, [[1, "ID", "X"]], "rename"));
  for (let n = 0; n < 3; n++) history.replay("undo");
  assert.deepEqual(sheet.rows, original);
  history.replay("redo");
  history.record(cellEdit(sheet, [[0, "ID", "new branch"]], "rename"));
  assert.equal(history.replay("redo"), undefined);
  assert.equal(sheet.rows.length, 3);
  assert.equal(sheet.rows[0].ID, "new branch");
});

test("pasting one value fills only selected cells; a matrix stops at visible bounds", () => {
  const sheet = samples();
  const values = pasteValues(sheet, new Set(["0:Fe:Mg", "2:Fe:Mg"]), [0, 2], "9.2");
  assert.deepEqual(values, [[0, "Fe:Mg", 9.2], [2, "Fe:Mg", 9.2]]);
  assert.deepEqual(pasteValues(sheet, new Set(["2:Fe:Mg"]), [0, 2], "5\t6\n7\t8"), [[2, "Fe:Mg", 5]]);
  assert.equal(cellEdit(sheet, [[2, "ID", "007"]], "unchanged"), null);
});

test("resize and column deletion undo in order and discard stale redo", () => {
  const sheet = samples(), history = new History(), widths = new Map(), heights = new WeakMap();
  const row = sheet.rows[0];
  history.record(dimensionEdit(widths, "ID", undefined, 240, "resize column"));
  history.record(dimensionEdit(heights, row, undefined, 50, "resize row"));
  const oldRows = sheet.rows;
  history.record(structureEdit(sheet, {
    columns: ["ID"], meta: {ID: "<chr>"}, rows: sheet.rows.map(row => ({ID: row.ID}))
  }, "delete column"));
  history.replay("undo");
  assert.equal(sheet.rows, oldRows);
  assert.deepEqual(sheet.columns, ["ID", "Fe:Mg"]);
  history.replay("undo");
  assert.equal(heights.has(row), false);
  history.replay("undo");
  assert.equal(widths.has("ID"), false);
  history.replay("redo");
  history.replay("redo");
  history.replay("redo");
  assert.equal(widths.get("ID"), 240);
  assert.equal(heights.get(row), 50);
  assert.deepEqual(sheet.columns, ["ID"]);
  history.replay("undo");
  history.record(dimensionEdit(widths, "ID", 240, 300, "resize again"));
  assert.equal(history.replay("redo"), undefined);
  assert.equal(dimensionEdit(widths, "ID", 300, 300, "no change"), null);
});

test("new tables retain filtered order, types, sparse selections and independent rows", () => {
  const sheet = samples();
  const selected = selectionTable(sheet, new Set(["2:ID", "0:Fe:Mg", "1:ID"]), [0, 2]);
  assert.deepEqual(selected.columns, ["ID", "Fe:Mg"]);
  assert.deepEqual(selected.sourceRows, [0, 2]);
  assert.deepEqual(selected.rows, [{ID: null, "Fe:Mg": 4.1}, {ID: "007", "Fe:Mg": null}]);
  assert.deepEqual(selected.meta, sheet.meta);
  selected.rows[1].ID = "edited";
  assert.equal(sheet.rows[2].ID, "007");
  const visible = selectionTable(sheet, new Set(), [2, 0]);
  assert.deepEqual(visible.rows, [sheet.rows[2], sheet.rows[0]]);
  assert.notEqual(visible.rows[0], sheet.rows[2]);
  assert.deepEqual(selectionTable(sheet, new Set(["2:Fe:Mg"]), [2]).columns, ["Fe:Mg"]);
});

test("new tables preserve dense and partially selected rows", () => {
  const sheet = samples();
  const result = selectionTable(sheet, new Set(["0:ID", "0:Fe:Mg", "2:ID"]), [2, 0]);
  assert.deepEqual(result.sourceRows, [2, 0]);
  assert.deepEqual(result.rows, [{ID: "007", "Fe:Mg": null}, {ID: sheet.rows[0].ID, "Fe:Mg": 4.1}]);
});
