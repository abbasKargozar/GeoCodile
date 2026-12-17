const test = require("node:test");
const assert = require("node:assert/strict");
require("../Script/DatasetState.js");

const filters = (search = "", rules = []) => ({search, rules});
const sheet = name => ({datasetName: name, columns: ["SiO2"], rows: [{SiO2: 50}], meta: {}, committed: false});

test("switching sheets saves edits and independent filter snapshots", () => {
  const service = new DatasetState();
  const first = sheet("First"), second = sheet("Second");
  assert.equal(service.addMany([first, second]), 0);
  service.activate(0, filters());
  service.state.rows = [{SiO2: 60}];
  service.state.committed = true;
  const rules = [{column: "SiO2", value: "50"}];
  service.activate(1, filters("query", rules));
  rules[0].value = "changed";
  assert.equal(first.rows[0].SiO2, 60);
  assert.equal(first.committed, true);
  assert.equal(first.filterState.rules[0].value, "50");
  assert.equal(service.state.datasetName, "Second");
  service.activate(0, filters());
  assert.equal(service.state.datasetName, "First");
  assert.equal(service.state.rows[0].SiO2, 60);
});

test("removing active and inactive sheets preserves the correct dataset", () => {
  const service = new DatasetState();
  const first = sheet("First"), second = sheet("Second"), third = sheet("Third");
  service.addMany([first, second, third]);
  service.activate(1, filters());
  assert.deepEqual(service.remove(first), {closingActive: false, nextIndex: -1});
  assert.equal(service.activeIndex, 0);
  service.state.datasetName = "Unsaved second";
  assert.deepEqual(service.remove(second), {closingActive: true, nextIndex: 0});
  service.activate(0, filters());
  assert.equal(third.datasetName, "Third");
  assert.equal(service.state.datasetName, "Third");
  assert.equal(service.remove(first), null);
});

test("clear retains shared references and invalid activation does not change state", () => {
  const service = new DatasetState();
  const state = service.state, datasets = service.datasets;
  service.add(sheet("First"));
  service.activate(0, filters());
  assert.throws(() => service.activate(5, filters()), RangeError);
  assert.equal(service.activeIndex, 0);
  service.clear();
  assert.equal(service.state, state);
  assert.equal(service.datasets, datasets);
  assert.deepEqual(datasets, []);
  assert.equal(state.datasetName, "Untitled");
  assert.equal(service.activeIndex, -1);
});
