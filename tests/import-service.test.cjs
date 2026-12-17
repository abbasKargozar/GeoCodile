const test = require("node:test");
const assert = require("node:assert/strict");
require("../Script/ImportService.js");
require("../Script/DatasetState.js");

function harness(fetch) {
  const datasetState = new DatasetState();
  const messages = [], activations = [];
  const options = {datasetState, fetch, logger: {log: (...args) => messages.push(args), restore() {}},
    errorMessage: value => typeof value === "string" ? value : "",
    enrich: (columns, rows, meta) => ({columns, rows, meta}),
    tables: {}, chooseTextOptions: async () => null, chooseLayout: async () => "separate",
    activateDataset: index => { activations.push(index); datasetState.activate(index, {search: "", rules: []}); },
    snapshot() {}, showLogs() {}, validateProject() {}, restoreProject: () => 0};
  return {service: new ImportService(options), options, datasetState, messages, activations};
}

test("an obsolete response cannot replace a newer upload", async () => {
  let resolveFirst;
  const firstResponse = new Promise(resolve => { resolveFirst = resolve; });
  let request = 0;
  const {service, datasetState} = harness(() => ++request === 1 ? firstResponse : Promise.resolve({ok: true, json: async () => ({columns: ["B"], data: [{B: 2}]})}));
  const oldUpload = service.upload({name: "old.xlsx", size: 1});
  await service.upload({name: "new.xlsx", size: 1});
  resolveFirst({ok: true, json: async () => ({columns: ["A"], data: [{A: 1}]})});
  await oldUpload;
  assert.equal(datasetState.datasets.length, 1);
  assert.equal(datasetState.state.datasetName, "new.xlsx");
});

test("cancellation while choosing table layout prevents adding sheets", async () => {
  let choose;
  const {service, options, datasetState} = harness(async () => ({ok: true, json: async () => ({columns: ["A"], data: [], metadata: {additional_tables: [{columns: ["B"], data: []}]}})}));
  options.chooseLayout = () => new Promise(resolve => { choose = resolve; });
  const upload = service.upload({name: "tables.xlsx", size: 1});
  while (!choose) await new Promise(resolve => setImmediate(resolve));
  service.cancel();
  choose("separate");
  await upload;
  assert.equal(datasetState.datasets.length, 0);
});

test("project validation happens before modifying the dataset", async () => {
  const project = {datasets: [{datasetName: "Rock", columns: ["A"], rows: [{A: 1}]}], plots: {version: 2}};
  const {service, options, datasetState, messages} = harness(async () => ({ok: true, json: async () => ({file_kind: "clutch", project})}));
  options.validateProject = () => { throw new Error("Unsupported plot version"); };
  await service.upload({name: "project.clutch", size: 1});
  assert.equal(datasetState.datasets.length, 0);
  assert.ok(messages.some(message => message[0] === "ERROR" && message[1] === "IMPORT" && message[2].includes("Unsupported plot version")));
  assert.ok(!messages.some(message => message[1] === "NETWORK"));
});

test("cancelling text import before upload does not report an upload in progress", async () => {
  const {service, messages} = harness(async () => { throw new Error("Unexpected request"); });
  await service.upload({name: "samples.csv", size: 1});
  assert.deepEqual(messages, []);
});

test("failed imports give file context without assuming a network failure", async () => {
  const {service, messages} = harness(async () => { throw new Error("Connection lost"); });
  await service.upload({name: "samples.xlsx", size: 1});
  assert.ok(messages.some(([level, category, message]) => level === "ERROR" && category === "IMPORT" && message.includes("samples.xlsx") && message.includes("Connection lost")));
});

test("text preview passes delimiter and encoding and reports server errors", async () => {
  const requests = [];
  const {service} = harness(async (_url, request) => {
    requests.push(request);
    return {ok: false, json: async () => ({detail: "Invalid delimiter"})};
  });
  await assert.rejects(service.preview("text", new AbortController().signal, {delimiter: ";", encoding: "utf-8"}), /Invalid delimiter/);
  assert.equal(requests[0].body.get("preview"), "true");
  assert.equal(requests[0].body.get("delimiter"), ";");
  assert.equal(requests[0].body.get("encoding"), "utf-8");
});
