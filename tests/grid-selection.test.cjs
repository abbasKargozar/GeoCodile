const test = require("node:test");
const assert = require("node:assert/strict");
global.window = global;
require("../Script/SheetEdits.js");
require("../Script/GridSelection.js");

const columns = ["ID", "Fe:Mg", "Notes"];
const cell = (row, column) => ({kind: "cell", row, column});
const row = row => ({kind: "row", row});
const column = column => ({kind: "column", column});
const shift = {extend: true}, ctrl = {additive: true};
function sheet() {
  const s = new GridSelection();
  s.setView([1, 3, 4, 7], columns);
  return s;
}
function keys(rows, cols) {
  return new Set(rows.flatMap(r => cols.map(c => r + ":" + c)));
}

test("Shift expands and shrinks a backwards rectangle without selecting hidden rows", () => {
  const s = sheet();
  s.select(cell(7, "Notes"));
  s.select(cell(1, "ID"), shift);
  assert.deepEqual(s.cells, keys([1, 3, 4, 7], columns));
  s.select(cell(4, "Fe:Mg"), shift);
  assert.deepEqual(s.cells, keys([4, 7], ["Fe:Mg", "Notes"]));
});

test("row and column header selections have their own anchor and support toggling", () => {
  const s = sheet();
  s.select(row(4));
  s.select(row(1), shift);
  assert.deepEqual(s.cells, keys([1, 3, 4], columns));
  s.select(column("Notes"), shift);
  s.select(column("Fe:Mg"), shift);
  assert.deepEqual(s.cells, keys([1, 3, 4, 7], ["Fe:Mg", "Notes"]));
  s.select(column("Fe:Mg"), ctrl);
  assert.deepEqual(s.cells, keys([1, 3, 4, 7], ["Notes"]));
  assert.deepEqual(s.headers, new Set(["Notes"]));
});

test("Ctrl-drag preserves the previous selection when the rectangle shrinks", () => {
  const s = sheet();
  s.select(cell(1, "Notes"));
  const base = new Set(s.cells);
  s.select(cell(3, "ID"), ctrl);
  s.select(cell(7, "Fe:Mg"), {...ctrl, ...shift, base});
  s.select(cell(4, "ID"), {...ctrl, ...shift, base});
  assert.deepEqual(s.cells, new Set(["1:Notes", "3:ID", "4:ID"]));
});

test("a filter removes hidden targets and a sheet reset drops the previous anchor", () => {
  const s = sheet();
  s.select(cell(1, "Fe:Mg"));
  s.select(cell(7, "Fe:Mg"), shift);
  s.setView([3, 4], columns);
  assert.deepEqual(s.cells, keys([3, 4], ["Fe:Mg"]));
  s.select(cell(4, "ID"), shift);
  assert.deepEqual(s.cells, keys([4], ["ID"]));
  s.reset();
  s.select(cell(3, "Notes"), shift);
  assert.deepEqual(s.cells, keys([3], ["Notes"]));
});
