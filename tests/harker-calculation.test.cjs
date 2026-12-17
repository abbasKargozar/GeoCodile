const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function service(options) {
  const scope = vm.createContext({});
  scope.window = scope;
  vm.runInContext(fs.readFileSync("Script/HarkerCalculation.js", "utf8"), scope);
  return new scope.HarkerCalculation(options);
}

function payload(index = null) {
  return {index, columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], x: "SiO2", ys: ["MgO"], basis: "raw", settings: {font: "Available"}};
}

test("local rendering and server fallback use the same execution service", async () => {
  const requests = [];
  let local = true;
  const calculation = service({preview: () => ({render: () => local ? {image: "preview"} : null}),
    request: async (url, options) => { requests.push([url, JSON.parse(options.body)]); return {ok: true, json: async () => ({image: "encoded"})}; }});
  assert.equal((await calculation.execute(payload())).image, "preview");
  assert.equal(requests.length, 0);
  local = false;
  assert.equal((await calculation.execute(payload())).image, "data:image/png;base64,encoded");
  assert.equal(requests[0][0], "/api/plots/harker");
  await assert.rejects(calculation.execute(payload(), {fonts: ["Other"]}), /Font is not installed/);
});

test("index preparation is cached for appearance changes and refreshed for changed data", async () => {
  const requests = [];
  const calculation = service({preview: () => ({render: (input, index) => ({image: String(index.values[0])})}),
    request: async (url, options) => { requests.push([url, JSON.parse(options.body)]); return {ok: true, json: async () => ({values: [requests.length]})}; }});
  const input = payload("cia");
  assert.equal((await calculation.execute(input)).image, "1");
  assert.equal((await calculation.execute({...input, settings: {font: "Other"}})).image, "1");
  assert.equal(requests.length, 1);
  assert.equal((await calculation.execute({...input, rows: [{SiO2: 60}]})).image, "2");
  assert.equal(requests[0][0], "/api/plots/harker/index-preview");
});

test("obsolete index responses do not overwrite newer cache or trigger rendering", async () => {
  const pending = [];
  let renders = 0;
  const calculation = service({preview: () => ({render: (input, index) => { renders++; return {image: String(index.values[0])}; }}),
    request: () => new Promise(resolve => pending.push(resolve))});
  const first = calculation.begin();
  const oldRun = calculation.execute(payload("cia"), {isCurrent: () => calculation.isCurrent(first)});
  const second = calculation.begin();
  const newRun = calculation.execute(payload("cia"), {isCurrent: () => calculation.isCurrent(second)});
  pending[1]({ok: true, json: async () => ({values: [2]})});
  assert.equal((await newRun).image, "2");
  pending[0]({ok: true, json: async () => ({values: [1]})});
  assert.equal(await oldRun, null);
  assert.equal(renders, 1);
  assert.equal((await calculation.execute(payload("cia"))).image, "2");
  assert.equal(pending.length, 2);
});

test("invalidation suppresses stale server errors and prevents fallback", async () => {
  let complete;
  let calls = 0;
  const calculation = service({preview: () => ({render: () => { throw new Error("unexpected render"); }}),
    request: () => { calls++; return new Promise(resolve => { complete = resolve; }); }});
  const revision = calculation.begin();
  const run = calculation.execute(payload("cia"), {isCurrent: () => calculation.isCurrent(revision)});
  calculation.invalidate();
  complete({ok: false, json: async () => ({detail: "obsolete error"})});
  assert.equal(await run, null);
  assert.equal(calls, 1);
  const failure = service({preview: () => null, request: async () => ({ok: false, json: async () => ({detail: "server error"})})});
  await assert.rejects(failure.execute(payload()), /server error/);
});
