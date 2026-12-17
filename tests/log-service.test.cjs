const test = require("node:test");
const assert = require("node:assert/strict");
require("../Script/LogService.js");
require("../Script/LogView.js");

test("censored-value guidance does not assume whether values were replaced", () => {
  const view = new LogView(null);
  const guidance = view.guidance("CALC", "DATA", "Replaced cells; below detection: half limit.");
  assert.match(guidance, /treatment/);
  assert.doesNotMatch(guidance, /preserved as written/);
});

test("plot errors provide relevant next steps", () => {
  const view = new LogView(null);
  assert.match(view.guidance("ERROR", "PLOT", "Confirm the dataset in Sheet before plotting."), /confirm its data/i);
  assert.match(view.guidance("ERROR", "PLOT", "Multiple columns match K2O."), /matching columns/i);
  assert.match(view.guidance("ERROR", "PLOT", "No visible samples match the current filter."), /filters/i);
});

test("log service retains reports and updates an independent view", () => {
  const rendered = [], counters = [], removed = [];
  const view = {render: (record, number) => rendered.push({record, number}),
    updateCounters: counts => counters.push({...counts}), remove: record => removed.push(record), clear() {}};
  const logger = new LogService(view);
  const audit = {dataset: "Rocks", table: {columns: ["SiO2"], rows: [{SiO2: 50}]}};
  const calculation = logger.log("CALC", "TAS", "Normalized", "saved time", audit);
  const error = logger.log("ERROR", "PLOT", "Failed");
  const warning = logger.log("WARN", "DATA", "Warning");
  assert.equal(calculation.audit, audit);
  assert.equal(rendered[0].number, 1);
  assert.equal(rendered[0].record.time, "saved time");
  logger.resolve([error, warning]);
  assert.deepEqual(removed, [error]);
  assert.deepEqual(logger.entries, [calculation, warning]);
  assert.deepEqual(counters.at(-1), {total: 2, info: 0, warn: 1, error: 0, calc: 1});
});

test("restore validates records and preserves calculation reports without a view", () => {
  const logger = new LogService();
  const audit = {table: {columns: ["A"], rows: [{A: 3}]}};
  logger.restore([{level: "CALC", category: "DATA", message: "Result", time: "original", audit},
    {level: "ERROR", category: "DATA", message: 123, time: "invalid"}, null]);
  assert.equal(logger.entries.length, 1);
  assert.equal(logger.entries[0].audit.table.rows[0].A, 3);
  logger.clear();
  assert.equal(logger.entries.length, 1);
  assert.equal(logger.entries[0].category, "SYSTEM");
  assert.deepEqual(logger.counts, {total: 1, info: 1, warn: 0, error: 0, calc: 0});
});
