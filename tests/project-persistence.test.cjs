const test = require("node:test");
const assert = require("node:assert/strict");
require("../Script/ProjectPersistence.js");
require("../Script/DatasetState.js");

function harness(fetch) {
  const datasetState = new DatasetState(), entries = [], downloads = [];
  const first = {datasetName: "rocks.xlsx", columns: ["SiO2"], rows: [{SiO2: 50}], meta: {}, committed: true};
  datasetState.add(first);
  datasetState.activate(0, {search: "", rules: []});
  const options = {datasetState, logger: {entries, log: (...args) => entries.push({level: args[0], category: args[1], message: args[2]})}, fetch,
    syncDataset: () => datasetState.sync({search: "", rules: []}),
    datasetPayload: () => ({dataset_name: datasetState.state.datasetName, columns: datasetState.state.columns, rows: datasetState.state.rows, meta: datasetState.state.meta, committed: datasetState.state.committed}),
    savePlots: sourceIndex => ({version: 1, active: 0, items: [{source: sourceIndex(first)}]}),
    download: (blob, filename) => downloads.push({blob, filename})};
  return {service: new ProjectPersistence(options), datasetState, entries, downloads};
}

test("project save captures all state and keeps its original filename", async () => {
  let finish, request;
  const {service, datasetState, downloads} = harness((_url, options) => { request = options; return new Promise(resolve => { finish = resolve; }); });
  datasetState.state.rows = [{SiO2: 60}];
  const save = service.saveProject();
  datasetState.state.datasetName = "other.xlsx";
  finish({ok: true, blob: async () => "project blob"});
  await save;
  const project = JSON.parse(request.body);
  assert.equal(project.datasets[0].rows[0].SiO2, 60);
  assert.equal(project.plots.items[0].source, 0);
  assert.equal(project.active_dataset, 0);
  assert.deepEqual(downloads, [{blob: "project blob", filename: "rocks.clutch"}]);
});

test("snapshots serialize requests and keep only the latest pending state", async () => {
  let finish;
  const requests = [];
  const {service, datasetState} = harness((_url, request) => {
    requests.push(JSON.parse(request.body));
    return requests.length === 1 ? new Promise(resolve => { finish = resolve; }) : Promise.resolve({ok: true});
  });
  const first = service.captureSnapshot();
  datasetState.state.rows = [{SiO2: 60}];
  service.captureSnapshot();
  datasetState.state.rows = [{SiO2: 70}];
  service.captureSnapshot();
  assert.equal(requests.length, 1);
  finish({ok: true});
  await first;
  assert.deepEqual(requests.map(request => request.rows[0].SiO2), [50, 70]);
});

test("reset discards a queued snapshot and ignores stale errors", async () => {
  let finish;
  const requests = [];
  const {service, entries} = harness((_url, request) => { requests.push(request); return new Promise(resolve => { finish = resolve; }); });
  const first = service.captureSnapshot();
  service.captureSnapshot();
  service.cancelSnapshot();
  finish({ok: false, status: 500});
  await first;
  assert.equal(requests.length, 1);
  assert.equal(entries.length, 0);
});

test("snapshot and project failures are recorded", async () => {
  const {service, entries} = harness(async () => ({ok: false, status: 503}));
  await service.captureSnapshot();
  await service.saveProject();
  assert.deepEqual(entries.map(entry => [entry.level, entry.category]), [["WARN", "AUTOSAVE"], ["ERROR", "PROJECT"]]);
});
