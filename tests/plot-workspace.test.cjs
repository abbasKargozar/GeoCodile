const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function workspace() {
  const strip = {children: [], replaceChildren() { this.children = []; }};
  const badge = {};
  const canvas = {cleared: false, replaceChildren() { this.cleared = true; }};
  const placeholder = {hidden: true}, tools = {hidden: false};
  const elements = {"plot-tabs-strip": strip, "badge-plot-count": badge, "plot-canvas-mount-1": canvas, "plot-empty-placeholder": placeholder};
  const document = {getElementById: id => elements[id] || null, querySelector: () => tools};
  const context = {document};
  context.window = context;
  vm.runInNewContext(fs.readFileSync("Script/PlotTabs.js", "utf8"), context);
  return {workspace: context.PlotWorkspace, PlotCollection: context.PlotCollection, PlotFamily: context.PlotFamily, strip, badge, canvas, placeholder, tools};
}

test("plot family instances keep selections and reset state independently", () => {
  const {PlotFamily} = workspace();
  class ExampleFamily extends PlotFamily {
    activate(plot) { this.current = plot; this.active = true; }
    close(plot) { this.collection.remove(plot); }
  }
  const first = new ExampleFamily(), second = new ExampleFamily();
  const firstPlot = {}, otherPlot = {};
  first.collection.add(firstPlot);
  first.activate(firstPlot);
  second.collection.add(otherPlot);
  second.activate(otherPlot);
  const restore = first.captureActive();
  first.deactivate();
  assert.equal(first.isActive(), false);
  restore();
  assert.equal(first.current, firstPlot);
  assert.equal(first.isActive(), true);
  first.reset();
  restore();
  assert.equal(first.count(), 0);
  assert.equal(first.isActive(), false);
  assert.equal(second.count(), 1);
  assert.equal(second.current, otherPlot);
});

test("plot family contract rejects missing implementations and unsupported persistence", () => {
  const {PlotFamily} = workspace();
  class IncompleteFamily extends PlotFamily {}
  assert.throws(() => PlotFamily.validate(new IncompleteFamily()), /openPlot.*activate.*close.*redrawPlot.*exportPlot.*retryFailed/);
  class Family extends PlotFamily {
    openPlot() {} activate() {} close() {} redrawPlot() {} exportPlot() {} retryFailed() {}
  }
  const family = new Family();
  assert.equal(PlotFamily.validate(family), family);
  assert.equal(family.supportsProjectPersistence(), false);
  assert.throws(() => family.saveProject(), /not supported/);
  assert.throws(() => family.restoreProject(), /not supported/);
  class InvalidPersistence extends Family { supportsProjectPersistence() { return true; } }
  assert.throws(() => PlotFamily.validate(new InvalidPersistence()), /saveProject.*restoreProject/);
});

test("all registered plot families implement the common contract", () => {
  const document = {getElementById: () => null, querySelector: () => null};
  const context = vm.createContext({document, setTimeout, clearTimeout, console});
  context.window = context;
  for (const file of ["PlotTabs.js", "ChemicalIdentity.js", "HarkerData.js", "HarkerCalculation.js", "HarkerCanvas.js", "HarkerSettings.js", "HarkerPlot.js", "SpiderStandards.js", "SpiderData.js", "SpiderSVG.js", "SpiderReference.js", "SpiderSettings.js", "SpiderCanvas.js", "SpiderPlot.js", "ClassificationStyle.js", "ClassificationDefinitions.js", "ClassificationPlane.js", "ClassificationSVG.js", "ClassificationWorkflows.js", "ClassificationPlot.js"]) {
    vm.runInContext(fs.readFileSync(`Script/${file}`, "utf8"), context);
  }
  for (const name of ["HarkerPlot", "SpiderPlot", "ClassificationPlot"]) {
    assert.equal(context.PlotFamily.validate(context[name]), context[name]);
  }
  assert.equal(context.HarkerPlot.supportsProjectPersistence(), true);
  assert.equal(context.SpiderPlot.supportsProjectPersistence(), true);
  assert.equal(context.ClassificationPlot.supportsProjectPersistence(), true);
  assert.equal(context.HarkerPlot.settingsEditor().containerId, "harker-settings");
  assert.equal(context.SpiderPlot.settingsEditor().containerId, "spider-settings");
  assert.equal(context.ClassificationPlot.settingsEditor().containerId, "classification-settings");
});

test("workspace exposes the currently active family", () => {
  const result = workspace();
  const first = {isActive: () => false}, second = {isActive: () => true};
  result.workspace.register("first", first);
  result.workspace.register("second", second);
  assert.equal(result.workspace.activeFamily(), second);
  second.isActive = () => false;
  assert.equal(result.workspace.activeFamily(), null);
});

test("common open and redraw operations forward to each family's implementation", () => {
  const context = vm.createContext({document: {getElementById: () => null}, setTimeout, clearTimeout, console});
  context.window = context;
  for (const file of ["PlotTabs.js", "ChemicalIdentity.js", "HarkerData.js", "HarkerCalculation.js", "HarkerCanvas.js", "HarkerSettings.js", "HarkerPlot.js", "SpiderStandards.js", "SpiderData.js", "SpiderSVG.js", "SpiderReference.js", "SpiderSettings.js", "SpiderCanvas.js", "SpiderPlot.js", "ClassificationStyle.js", "ClassificationDefinitions.js", "ClassificationPlane.js", "ClassificationSVG.js", "ClassificationWorkflows.js", "ClassificationPlot.js"]) {
    vm.runInContext(fs.readFileSync(`Script/${file}`, "utf8"), context);
  }
  const provider = () => ({}), source = {}, callbacks = {error() {}, calculation() {}, recovered() {}, log() {}};
  const harker = context.HarkerPlot, spider = context.SpiderPlot, classification = context.ClassificationPlot;
  let received;
  harker.open = (...args) => { received = args; };
  harker.openPlot({action: "harker:xaxis-sio2", provider, source, callbacks});
  assert.deepEqual(received, ["harker:xaxis-sio2", provider, callbacks.error, source, callbacks.calculation, callbacks.recovered]);
  spider.open = (...args) => { received = args; };
  spider.openPlot({action: "spider:ree-boynton-1984", provider, source, callbacks});
  assert.deepEqual(received, [provider, source, "spider:ree-boynton-1984"]);
  classification.open = (...args) => { received = args; };
  classification.openPlot({action: "plot:class-tas-lebas1986", provider, source, callbacks});
  assert.deepEqual(received, [provider, source, callbacks, "plot:class-tas-lebas1986"]);
  assert.throws(() => classification.openPlot({action: "unsupported", provider}), /Unknown classification/);
  harker.render = () => "harker redraw";
  spider.draw = () => "spider redraw";
  classification.draw = () => "classification redraw";
  assert.equal(harker.redrawPlot(), "harker redraw");
  assert.equal(spider.redrawPlot(), "spider redraw");
  assert.equal(classification.redrawPlot(), "classification redraw");
});

test("plot collection keeps retained tabs ordered and chooses a valid fallback", () => {
  const {PlotCollection} = workspace();
  const items = [], plots = new PlotCollection(items);
  const first = {title: "first"}, second = {title: "second"}, third = {title: "third"};
  assert.equal(plots.add(first), first);
  plots.add(second);
  plots.add(third);
  assert.equal(plots.remove(second), 1);
  assert.equal(plots.nearest(1), third);
  assert.equal(plots.last(), third);
  assert.equal(plots.remove({}), -1);
  assert.deepEqual(items, [first, third]);
  assert.equal(plots.remove(third), 1);
  assert.equal(plots.nearest(1), first);
  plots.clear();
  assert.equal(items.length, 0);
  assert.equal(plots.last(), null);
  assert.equal(plots.nearest(0), null);
});

test("workspace renders registered plot families and counts their tabs", () => {
  const {workspace: plots, strip, badge} = workspace();
  let spiderCount = 2;
  plots.register("spider", {count: () => spiderCount, renderTab: target => target.children.push("spider"), deactivate() {}, activateLast: () => true});
  plots.register("classification", {count: () => 1, renderTab: target => target.children.push("classification"), deactivate() {}, activateLast: () => true});
  plots.renderTabs();
  assert.deepEqual(strip.children, ["spider", "classification"]);
  assert.equal(badge.textContent, "3");
  spiderCount = 0;
  plots.renderTabs();
  assert.equal(badge.textContent, "1");
  assert.equal(strip.children.length, 2);
});

test("workspace deactivates other families and selects the first available fallback", () => {
  const {workspace: plots} = workspace();
  const calls = [];
  const family = (name, available) => ({count: () => Number(available), renderTab() {},
    deactivate: () => calls.push(`deactivate ${name}`), activateLast: () => { calls.push(`activate ${name}`); return available; }});
  plots.register("harker", family("harker", false));
  plots.register("spider", family("spider", true));
  plots.register("classification", family("classification", true));
  plots.deactivateOthers("classification");
  assert.deepEqual(calls, ["deactivate harker", "deactivate spider"]);
  calls.length = 0;
  assert.equal(plots.activateOther(["harker", "spider", "classification"]), true);
  assert.deepEqual(calls, ["activate harker", "activate spider"]);
  assert.equal(plots.activateOther(["missing", "harker"]), false);
});

test("workspace finds the active SVG exporter without depending on a diagram type", () => {
  const {workspace: plots} = workspace();
  let active = false;
  const exporter = {exportPreview: () => ({svg: "<svg/>"})};
  plots.register("future-diagram", {svgPlot: exporter, isActive: () => active});
  assert.equal(plots.activeSvgPlot(), null);
  active = true;
  assert.equal(plots.activeSvgPlot(), exporter);
});

test("workspace resets all diagram families and the shared canvas", () => {
  const {workspace: plots, strip, badge, canvas, placeholder, tools} = workspace();
  const calls = [];
  for (const name of ["harker", "spider", "classification"]) {
    plots.register(name, {reset: () => calls.push(name), renderTab() {}, count: () => 0});
  }
  strip.children.push("old tab");
  plots.reset();
  assert.deepEqual(calls, ["harker", "spider", "classification"]);
  assert.deepEqual(strip.children, []);
  assert.equal(badge.textContent, "0");
  assert.equal(canvas.cleared, true);
  assert.equal(placeholder.hidden, false);
  assert.equal(tools.hidden, true);
});

test("workspace retries families in order and stops when the source changes", async () => {
  const {workspace: plots} = workspace();
  const calls = [], source = {};
  let release, current = true;
  plots.register("first", {retryFailed: async value => { calls.push(value); await new Promise(resolve => { release = resolve; }); }});
  plots.register("second", {retryFailed: () => calls.push("second")});
  const pending = plots.retryFailed(source, () => current);
  assert.deepEqual(calls, [source]);
  current = false;
  release();
  await pending;
  assert.deepEqual(calls, [source]);
  current = true;
  plots.register("first", {retryFailed: () => calls.push("first")});
  await plots.retryFailed(source, () => current);
  assert.deepEqual(calls, [source, "first", "second"]);
});

test("workspace captures the selected plot of another active family", () => {
  const {workspace: plots} = workspace();
  let selected = "first", restored;
  plots.register("family", {isActive: () => true, captureActive: () => { const target = selected; return () => { restored = target; }; }});
  assert.equal(plots.captureActive("family"), null);
  const restore = plots.captureActive("harker");
  selected = "second";
  restore();
  assert.equal(restored, "first");
});
