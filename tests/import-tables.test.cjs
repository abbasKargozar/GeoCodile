const test = require("node:test");
const assert = require("node:assert/strict");
global.window = {};
require("../Script/ImportTables.js");
const { merge, mergeColumns } = window.ImportTables;

test("combine horizontal PDF sections in row order without losing duplicate headers", () => {
  const tables = [
    {columns: ["name", "Fe"], data: [{name: "A", Fe: 1}, {name: "B", Fe: 2}], metadata: {source_pages: [1]}},
    {columns: ["Fe", "Cu"], data: [{Fe: 3, Cu: "<0.1"}, {Fe: 4, Cu: 0}], metadata: {source_pages: [2]}}
  ];
  const result = mergeColumns(tables);
  assert.deepEqual(result.columns, ["name", "Fe", "Fe_2", "Cu"]);
  assert.deepEqual(result.data, [{name: "A", Fe: 1, Fe_2: 3, Cu: "<0.1"}, {name: "B", Fe: 2, Fe_2: 4, Cu: 0}]);
  assert.deepEqual(result.metadata.source_pages, [1, 2]);
  assert.throws(() => mergeColumns([tables[0], {...tables[1], data: tables[1].data.slice(1)}]), /row counts differ/);
});

test("append PDF tables in reading order, aligning reordered and differing headers by name", () => {
  const tables = [
    { columns: ["Sample", "Fe"], data: [{ Sample: "001", Fe: 0 }, { Sample: "002", Fe: "<0.01" }],
      metadata: { source_pages: [1, 2], additional_tables: [] } },
    { columns: ["Fe", "Sample"], data: [{ Fe: 22, Sample: "003" }], metadata: { source_pages: [2] } },
    { columns: ["Sample", "Cu", "Checked"], data: [{ Sample: "004", Cu: null, Checked: false }],
      metadata: { source_pages: [3] } }
  ];
  const original = structuredClone(tables);
  const sheet = merge(tables);
  assert.deepEqual(sheet, {
    columns: ["Sample", "Fe", "Cu", "Checked"],
    data: [
      { Sample: "001", Fe: 0, Cu: null, Checked: null },
      { Sample: "002", Fe: "<0.01", Cu: null, Checked: null },
      { Sample: "003", Fe: 22, Cu: null, Checked: null },
      { Sample: "004", Fe: null, Cu: null, Checked: false }
    ],
    metadata: { row_count: 4, column_count: 4, source_pages: [1, 2, 3] }
  });
  sheet.data[0].Sample = "edited";
  assert.deepEqual(tables, original);
});

test("retain workbook origins and compatible type hints, deferring conflicting types to the grid", () => {
  const { metadata } = merge([
    { columns: ["ID", "Fe"], data: [{ ID: "01", Fe: 5 }],
      metadata: { source_sheet: "Rocks", column_meta: { ID: "<chr>", Fe: "<dbl>" } } },
    { columns: ["ID", "Fe", "Zn"], data: [{ ID: "02", Fe: "trace", Zn: 7 }],
      metadata: { source_sheet: "Water", column_meta: { ID: "<chr>", Fe: "<chr>", Zn: "<dbl>" } } }
  ]);
  assert.deepEqual(metadata.sheets, ["Rocks", "Water"]);
  assert.deepEqual(metadata.column_meta, { ID: "<chr>", Zn: "<dbl>" });
});

test("spreadsheet header names that overlap JavaScript object properties are valid columns", () => {
  const tables = [
    { columns: ["__proto__", "constructor"], data: [JSON.parse('{"__proto__":"ABC"}')] },
    { columns: ["flag"], data: [{ flag: "" }] }
  ];
  const { data } = merge(tables);
  assert.deepEqual(data, [
    { ["__proto__"]: "ABC", constructor: null, flag: null },
    { ["__proto__"]: null, constructor: null, flag: "" }
  ]);
});
