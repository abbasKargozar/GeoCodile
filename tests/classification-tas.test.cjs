const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("TAS prepares data on the server and records its table in the calculation log", async () => {
  class Element {
    constructor() { this.children = []; this.listeners = {}; this.attributes = {}; this.hidden = false; this.textContent = ""; this.value = "csv"; }
    append(...items) { this.children.push(...items); }
    appendChild(item) { this.children.push(item); }
    replaceChildren(...items) { this.children = items; }
    setAttribute(name, value) { this.attributes[name] = value; }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    createTHead() { return this; }
    createTBody() { return this; }
    insertRow() { const row = new Element(); this.children.push(row); return row; }
    insertCell() { const cell = new Element(); this.children.push(cell); return cell; }
  }
  const nodes = new Map();
  const document = {getElementById: id => { if (!nodes.has(id)) nodes.set(id, new Element()); return nodes.get(id); },
    createElement: () => new Element(), querySelector: () => new Element()};
  const logs = [];
  const result = {columns: ["Sample", "SiO2", "TAS status"], rows: [{Sample: "A&B", SiO2: 50, "TAS status": "OK"}],
    samples: [{name: "A&B", silica: 50, alkalis: 4, index: 0}], warnings: ["Input warning"], audit: {components: ["SiO2"]}};
  let sent;
  const context = {document, setTimeout, URL, HarkerPlot: {suspend() {}, renderTabs() {}, activateLast: () => true}, SpiderPlot: {deactivate() {}},
    fetch: async (url, request) => { sent = {url, body: JSON.parse(request.body)}; return {ok: true, json: async () => result}; }};
  context.window = context;
  vm.runInNewContext(fs.readFileSync("Script/PlotTabs.js", "utf8"), context);
  context.PlotWorkspace.register("harker", {renderTab() {}, count: () => 0, deactivate: context.HarkerPlot.suspend, activateLast: context.HarkerPlot.activateLast});
  context.PlotWorkspace.register("spider", {renderTab() {}, count: () => 0, deactivate: context.SpiderPlot.deactivate, activateLast: () => false});
  vm.runInNewContext(fs.readFileSync("Script/ClassificationStyle.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/ClassificationDefinitions.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/ClassificationPlane.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/ClassificationSVG.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/ClassificationWorkflows.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/ClassificationPlot.js", "utf8"), context);
  assert.equal(context.ClassificationPlot instanceof context.PlotFamily, true);
  const data = {name: "Source", committed: false, sourceActive: true, columns: ["SiO2", "Group"], rows: [{SiO2: 40, Group: "Basalt"}], rowIndices: [3], isCurrent: () => true};
  context.ClassificationPlot.open(() => data, {}, {log: (...args) => logs.push(args)});
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(sent.url, "/api/plots/classification/tas/prepare");
  assert.equal(sent.body.row_indices[0], 3);
  assert.match(nodes.get("classification-chart").innerHTML, /A&amp;B/);
  const requestBeforeEdit = sent;
  nodes.get("classification-legend-column").value = "Group";
  nodes.get("classification-legend-column").onchange();
  nodes.get("classification-marker-color").value = "#123456";
  nodes.get("classification-marker-color").oninput();
  nodes.get("classification-marker-shape").value = "triangle";
  nodes.get("classification-marker-shape").onchange();
  assert.match(nodes.get("classification-chart").innerHTML, /Basalt/);
  assert.match(nodes.get("classification-chart").innerHTML, /fill="#123456"/);
  assert.equal(context.ClassificationPlot.current.sampleStyle.items["group:Basalt"].shape, "triangle");
  assert.equal(sent, requestBeforeEdit);
  nodes.get("classification-title-input").value = "Rocks & minerals";
  nodes.get("classification-title-input").oninput();
  assert.match(nodes.get("classification-chart").innerHTML, /Rocks &amp; minerals/);
  assert.equal(sent, requestBeforeEdit);
  nodes.get("classification-title-input").value = "";
  nodes.get("classification-title-input").oninput();
  assert.match(nodes.get("classification-chart").innerHTML, /TAS — Le Bas et al. \(1986\)/);
  assert.equal(nodes.get("classification-settings").hidden, false);
  assert.match(nodes.get("classification-status").textContent, /normalized to 100/);
  assert.equal(logs[0][0], "CALC");
  assert.equal(logs[0][2].table.rows[0].Sample, "A&B");
  assert.equal(logs[0][2].table.columns[1], "SiO2");
  assert.equal(logs[1][0], "WARN");
  const strip = new Element();
  context.ClassificationPlot.renderTab(strip);
  assert.equal(strip.children[0].children[0].attributes["aria-selected"], "true");
  assert.equal(strip.children[0].children[1].attributes["aria-label"], "Close TAS Le Bas (1986) — Source");
  strip.children[0].children[1].listeners.click();
  assert.equal(context.ClassificationPlot.count(), 0);
  assert.equal(nodes.get("classification-settings").hidden, true);
});
