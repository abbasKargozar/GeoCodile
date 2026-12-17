const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function createWorkspace() {
  class Element {
    constructor(type = "") {
      this.type = type; this.children = []; this.listeners = {}; this.attributes = {}; this.dataset = {};
      this.style = {}; this.classList = {add() {}, remove() {}, toggle() {}};
      this.hidden = false; this.checked = false; this.value = ""; this.textContent = ""; this.innerHTML = "";
    }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    setAttribute(name, value) { this.attributes[name] = value; }
    setPointerCapture() {}
    append(...items) { this.children.push(...items); }
    appendChild(item) { this.append(item); }
    replaceChildren(...items) { this.children = items; this.innerHTML = ""; }
    querySelector() { return null; }
    querySelectorAll() { return []; }
    get options() { return this.children; }
    get selectedOptions() { return this.children.filter(option => option.selected); }
  }
  const nodes = new Map();
  const getNode = id => {
    if (!nodes.has(id)) {
      const element = new Element();
      if (id === "harker-y") element.multiple = true;
      nodes.set(id, element);
    }
    return nodes.get(id);
  };
  const toolbar = new Element(), exports = new Element();
  const buttons = Object.fromEntries(["tool-pointer", "tool-pan", "tool-lasso", "zoom-in", "zoom-out", "reset-view"].map(action => {
    const button = new Element();
    button.dataset.action = `canvas:${action}`;
    return [action, button];
  }));
  toolbar.querySelectorAll = () => Object.values(buttons);
  const document = {
    getElementById: getNode,
    createElement: type => new Element(type),
    createElementNS: (_namespace, type) => new Element(type),
    querySelector: selector => selector === ".canvas-tool-group" ? toolbar : exports
  };
  const context = vm.createContext({document, setTimeout, clearTimeout, console,
    fetch: async url => url.includes("/fonts")
      ? {ok: true, json: async () => ({fonts: ["DejaVu Sans"]})}
      : {ok: true, json: async () => ({samples: [], rows: [], columns: [], warnings: [], audit: {}})}
  });
  context.window = context;
  for (const file of ["PlotAppearance.js", "PlotProjectFormat.js", "PlotTabs.js", "PlotCanvas.js", "LegendSelection.js", "PlotExport.js", "ChemicalIdentity.js", "HarkerData.js", "HarkerCalculation.js", "HarkerCanvas.js", "HarkerSettings.js", "HarkerPlot.js", "SpiderStandards.js", "SpiderData.js", "SpiderSVG.js", "SpiderReference.js", "SpiderSettings.js", "SpiderCanvas.js", "SpiderPlot.js", "ClassificationStyle.js", "ClassificationDefinitions.js", "ClassificationPlane.js", "ClassificationTernary.js", "ClassificationSVG.js", "ClassificationWorkflows.js", "ClassificationPlot.js"]) {
    vm.runInContext(fs.readFileSync(`Script/${file}`, "utf8"), context);
  }
  context.PlotEditor = {close() {}};
  const data = {name: "Dataset", columns: ["SiO2", "MgO", "La"], rows: [{SiO2: 50, MgO: 5, La: 1}],
    committed: false, sourceActive: true, isCurrent: () => true};
  return {context, nodes, toolbar, buttons, provider: () => data};
}

test("one canvas toolbar follows active families and exposes their supported tools", () => {
  const {context, nodes, toolbar, buttons, provider} = createWorkspace();
  const click = action => buttons[action].listeners.click({stopPropagation() {}});
  context.HarkerPlot.openPlot({action: "harker:xaxis-sio2", provider, source: {}});
  assert.equal(toolbar.hidden, false);
  assert.equal(buttons["tool-lasso"].hidden, false);
  click("tool-lasso");
  assert.equal(nodes.get("sample-label-controls").hidden, false);
  context.SpiderPlot.openPlot({action: "spider:ree-boynton-1984", provider, source: {}});
  assert.equal(buttons["tool-lasso"].hidden, true);
  assert.equal(nodes.get("sample-label-controls").hidden, true);
  click("tool-pan");
  assert.equal(context.SpiderPlot.current.tool, "pan");
  assert.equal(buttons["tool-pan"].attributes["aria-pressed"], "true");
  const spiderStage = nodes.get("plot-render-stage"), spiderChart = nodes.get("spider-chart");
  spiderStage.scrollLeft = 20; spiderStage.scrollTop = 30;
  spiderChart.onpointerdown({button: 0, pointerId: 1, clientX: 50, clientY: 60, target: {}, preventDefault() {}});
  spiderChart.onpointermove({pointerId: 2, clientX: 40, clientY: 40});
  assert.equal(spiderStage.scrollLeft, 20);
  spiderChart.onpointermove({pointerId: 1, clientX: 40, clientY: 40});
  assert.equal(spiderStage.scrollLeft, 30);
  assert.equal(spiderStage.scrollTop, 50);
  spiderChart.onpointerup({pointerId: 1});
  click("zoom-in");
  assert.equal(context.SpiderPlot.current.zoom, 1.25);
  click("reset-view");
  assert.equal(context.SpiderPlot.current.zoom, 1);
  context.ClassificationPlot.openPlot({action: "plot:class-tas-lebas1986", provider, source: {}});
  assert.equal(buttons["tool-lasso"].hidden, true);
  assert.equal(buttons["tool-pointer"].attributes["aria-pressed"], "true");
  click("zoom-in");
  assert.equal(context.ClassificationPlot.current.canvasZoom, 1.25);
  click("tool-pan");
  const stage = nodes.get("plot-render-stage"), chart = nodes.get("classification-chart");
  stage.scrollLeft = 20; stage.scrollTop = 30;
  chart.onpointerdown({button: 0, pointerId: 1, clientX: 50, clientY: 60, preventDefault() {}});
  chart.onpointermove({pointerId: 2, clientX: 40, clientY: 40});
  assert.equal(stage.scrollLeft, 20);
  chart.onpointermove({pointerId: 1, clientX: 40, clientY: 40});
  assert.equal(stage.scrollLeft, 30);
  assert.equal(stage.scrollTop, 50);
  chart.onpointerup({pointerId: 1});
  click("reset-view");
  assert.equal(context.ClassificationPlot.current.canvasZoom, 1);
  assert.equal(stage.scrollLeft, 0);
  context.HarkerPlot.activateLast();
  assert.equal(buttons["tool-lasso"].hidden, false);
  assert.equal(buttons["tool-lasso"].attributes["aria-pressed"], "true");
  context.PlotWorkspace.reset();
  assert.equal(toolbar.hidden, true);
  assert.equal(context.PlotCanvas.zoom(10, 1.25), 10);
  assert.equal(context.PlotCanvas.zoom(0.25, 0.8), 0.25);
});

const familyCases = [
  {name: "Harker", property: "HarkerPlot", action: "harker:xaxis-sio2"},
  {name: "Spider", property: "SpiderPlot", action: "spider:ree-boynton-1984"},
  {name: "Classification", property: "ClassificationPlot", action: "plot:class-tas-lebas1986"}
];

for (const {name, property, action} of familyCases) {
  test(`${name}: common tab lifecycle retains and closes the correct plots`, () => {
    const {context, nodes, provider} = createWorkspace(), family = context[property];
    for (let index = 0; index < 3; index++) family.openPlot({action, provider, source: {index}});
    assert.equal(family.count(), 3);
    const [first, second, third] = family.collection.items;
    assert.equal(family.current, third);
    nodes.get("plot-tabs-strip").children[0].children[0].listeners.click();
    assert.equal(family.current, first);
    assert.equal(family.isActive(), true);
    nodes.get("plot-tabs-strip").children[1].children[1].listeners.click();
    assert.equal(family.current, first);
    assert.equal(family.count(), 2);
    nodes.get("plot-tabs-strip").children[0].children[1].listeners.click();
    assert.equal(family.current, third);
    assert.equal(family.isActive(), true);
    nodes.get("plot-tabs-strip").children[0].children[1].listeners.click();
    assert.equal(family.count(), 0);
    assert.equal(family.isActive(), false);
    assert.equal(nodes.get("plot-empty-placeholder").hidden, false);
    assert.equal(nodes.get("badge-plot-count").textContent, "0");
  });

  test(`${name}: redraw refuses a different or closed source sheet`, async () => {
    const {context, nodes} = createWorkspace(), family = context[property];
    let sourceActive = true, sourceMissing = false;
    const provider = () => ({name: "A", columns: ["SiO2", "MgO", "La"], rows: [{SiO2: 50, MgO: 5, La: 1}],
      committed: false, sourceActive, sourceMissing, isCurrent: () => sourceActive});
    family.openPlot({action, provider, source: {}});
    sourceActive = false;
    await family.redrawPlot();
    const status = nodes.get(name === "Harker" ? "harker-status" : name === "Spider" ? "spider-status" : "classification-status");
    assert.match(status.textContent, /source sheet/);
    sourceMissing = true;
    await family.redrawPlot();
    assert.match(status.textContent, /source sheet was closed/);
  });
}

test("switching between real plot families and closing the active tab selects another family", () => {
  const {context, provider} = createWorkspace();
  const harker = context.HarkerPlot, spider = context.SpiderPlot, classification = context.ClassificationPlot;
  harker.openPlot({action: "harker:xaxis-sio2", provider, source: {}});
  const harkerPlot = harker.current;
  spider.openPlot({action: "spider:ree-boynton-1984", provider, source: {}});
  const spiderPlot = spider.current;
  classification.openPlot({action: "plot:class-tas-lebas1986", provider, source: {}});
  assert.equal(classification.isActive(), true);
  assert.equal(harker.isActive(), false);
  assert.equal(spider.isActive(), false);
  spider.activate(spiderPlot);
  assert.equal(spider.isActive(), true);
  assert.equal(classification.isActive(), false);
  spider.close(spiderPlot);
  assert.equal(harker.isActive(), true);
  assert.equal(harker.current, harkerPlot);
  harker.close(harkerPlot);
  assert.equal(classification.isActive(), true);
  assert.equal(classification.count(), 1);
  context.PlotWorkspace.reset();
  for (const family of [harker, spider, classification]) {
    assert.equal(family.count(), 0);
    assert.equal(family.isActive(), false);
  }
});

test("closing a selected tab in an inactive family does not retain the closed tab", () => {
  const {context, provider} = createWorkspace(), classification = context.ClassificationPlot;
  classification.openPlot({action: "plot:class-tas-lebas1986", provider, source: {}});
  const first = classification.current;
  classification.openPlot({action: "plot:class-tas-lebas1986", provider, source: {}});
  const second = classification.current;
  context.SpiderPlot.openPlot({action: "spider:ree-boynton-1984", provider, source: {}});
  classification.close(second);
  assert.equal(classification.current, first);
  assert.equal(context.SpiderPlot.isActive(), true);
  assert.equal(classification.isActive(), false);
});

test("TAS editor follows the selected tab and hides when switching families", () => {
  const {context, nodes, provider} = createWorkspace(), family = context.ClassificationPlot;
  family.openPlot({provider, source: {}});
  const first = family.current;
  nodes.get("classification-title-input").value = "First TAS";
  nodes.get("classification-title-input").oninput();
  family.openPlot({provider, source: {}});
  const second = family.current;
  assert.equal(nodes.get("classification-title-input").value, "");
  nodes.get("classification-title-input").value = "Second TAS";
  nodes.get("classification-title-input").oninput();
  family.activate(first);
  assert.equal(nodes.get("classification-title-input").value, "First TAS");
  assert.equal(second.diagramTitle, "Second TAS");
  context.SpiderPlot.openPlot({action: "spider:ree-boynton-1984", provider, source: {}});
  assert.equal(nodes.get("classification-settings").hidden, true);
  family.activate(second);
  assert.equal(nodes.get("classification-settings").hidden, false);
  assert.equal(nodes.get("classification-title-input").value, "Second TAS");
});

test("classification ignores older responses after a newer calculation succeeds", async () => {
  const {context, nodes} = createWorkspace(), requests = [], logs = [];
  context.fetch = () => new Promise((resolve, reject) => requests.push({resolve, reject}));
  const data = {name: "A", columns: ["SiO2"], rows: [{SiO2: 50}], sourceActive: true, isCurrent: () => true};
  const family = context.ClassificationPlot;
  family.openPlot({provider: () => data, callbacks: {log: (...args) => logs.push(args)}});
  const newer = family.redrawPlot();
  const result = name => ({samples: [{index: 0, name, silica: 50, alkalis: 5}], rows: [{}], columns: [], warnings: [], audit: {}});
  requests[1].resolve({ok: true, json: async () => result("new sample")});
  await newer;
  requests[0].resolve({ok: true, json: async () => result("old sample")});
  await new Promise(resolve => setImmediate(resolve));
  assert.match(nodes.get("classification-chart").innerHTML, /new sample/);
  assert.doesNotMatch(nodes.get("classification-chart").innerHTML, /old sample/);
  assert.equal(logs.length, 1);
});

test("classification ignores stale failures after the source view changes", async () => {
  const {context, nodes} = createWorkspace(), requests = [], logs = [];
  let revision = 0;
  context.fetch = () => new Promise((resolve, reject) => requests.push({resolve, reject}));
  const provider = () => {
    const captured = revision;
    return {name: "A", columns: ["SiO2"], rows: [{SiO2: 50}], sourceActive: true, isCurrent: () => captured === revision};
  };
  context.ClassificationPlot.openPlot({provider, callbacks: {log: (...args) => logs.push(args)}});
  revision++;
  requests[0].reject(new Error("obsolete calculation failure"));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(logs, []);
  assert.match(nodes.get("classification-status").textContent, /source sheet changed/);
  assert.equal(context.ClassificationPlot.current.result, null);
});

test("classification recovers every failed tab for its source without changing the selected plot", async () => {
  const {context, nodes} = createWorkspace();
  const family = context.ClassificationPlot, source = {}, otherSource = {};
  const logs = [], resolved = [], requests = [];
  let fixed = false;
  context.fetch = async (url, options) => {
    const sample = JSON.parse(options.body).rows[0].Sample;
    requests.push(sample);
    if (sample !== "other" && !fixed) return {ok: false, json: async () => ({detail: "Missing oxides"})};
    return {ok: true, json: async () => ({samples: [{index: 0, name: sample, silica: 50, alkalis: 5}], rows: [{}], columns: [], warnings: [], audit: {}})};
  };
  const provider = name => () => ({name, columns: ["Sample", "SiO2"], rows: [{Sample: name, SiO2: 50}], sourceActive: true, isCurrent: () => true});
  const callbacks = {log: (level, message) => { const record = {level, message}; logs.push(record); return record; }, resolve: records => resolved.push(...records)};
  family.openPlot({provider: provider("first"), source, callbacks});
  await new Promise(resolve => setImmediate(resolve));
  const first = family.current;
  family.openPlot({provider: provider("second"), source, callbacks});
  await new Promise(resolve => setImmediate(resolve));
  const second = family.current;
  family.openPlot({provider: provider("other"), source: otherSource, callbacks});
  await new Promise(resolve => setImmediate(resolve));
  const selected = family.current, selectedChart = nodes.get("classification-chart").innerHTML;
  assert.equal(first.failed, true);
  assert.equal(second.failed, true);
  fixed = true;
  await context.PlotWorkspace.retryFailed(source);
  assert.equal(first.failed, false);
  assert.equal(second.failed, false);
  assert.equal(resolved.length, 2);
  assert.ok(resolved.every(record => record.level === "ERROR"));
  assert.deepEqual(requests, ["first", "second", "other", "first", "second"]);
  assert.equal(family.current, selected);
  assert.equal(nodes.get("classification-chart").innerHTML, selectedChart);
  assert.match(first.svg, /first/);
  assert.match(second.svg, /second/);
  family.activate(first);
  assert.match(nodes.get("classification-chart").innerHTML, /first/);
  assert.equal(requests.length, 5);
});

test("failed classification retries remain eligible and preserve their errors", async () => {
  const {context} = createWorkspace();
  const source = {}, resolved = [];
  let succeeds = false;
  context.fetch = async () => succeeds
    ? {ok: true, json: async () => ({samples: [], rows: [], columns: [], warnings: [], audit: {}})}
    : {ok: false, json: async () => ({detail: "Missing oxides"})};
  const provider = () => ({name: "A", columns: ["SiO2"], rows: [], sourceActive: true, isCurrent: () => true});
  const callbacks = {log: (level, message) => ({level, message}), resolve: records => resolved.push(...records)};
  const family = context.ClassificationPlot;
  family.openPlot({provider, source, callbacks});
  await new Promise(resolve => setImmediate(resolve));
  await family.retryFailed(source);
  assert.equal(family.current.failed, true);
  assert.equal(resolved.length, 0);
  assert.equal(family.current.errorRecords.length, 2);
  succeeds = true;
  await family.retryFailed(source);
  assert.equal(family.current.failed, false);
  assert.equal(resolved.length, 2);
});

test("classification stops retrying and keeps its error when the source changes during recovery", async () => {
  const {context} = createWorkspace(), source = {}, resolved = [];
  let current = true, complete, calls = 0;
  context.fetch = () => {
    calls++;
    if (calls === 1) return Promise.resolve({ok: false, json: async () => ({detail: "Missing oxides"})});
    return new Promise(resolve => { complete = resolve; });
  };
  const family = context.ClassificationPlot;
  const provider = () => ({name: "A", columns: ["SiO2"], rows: [], sourceActive: true, isCurrent: () => current});
  family.openPlot({provider, source, callbacks: {log: (level, message) => ({level, message}), resolve: records => resolved.push(...records)}});
  await new Promise(resolve => setImmediate(resolve));
  const recovery = family.retryFailed(source, () => current);
  current = false;
  complete({ok: true, json: async () => ({samples: [], rows: [], columns: [], warnings: [], audit: {}})});
  await recovery;
  assert.equal(family.current.failed, true);
  assert.equal(family.current.errorRecords.length, 1);
  assert.equal(resolved.length, 0);
  assert.equal(family.current.result, null);
});

test("Spider recovers inactive failed plots without changing the selected family", async () => {
  const {context} = createWorkspace(), source = {};
  const data = {name: "A", columns: ["La", "SiO2", "MgO"], rows: [{La: 1, SiO2: 50, MgO: 5}], committed: false, sourceActive: true, isCurrent: () => true};
  const spider = context.SpiderPlot;
  spider.openPlot({action: "spider:ree-boynton-1984", provider: () => data, source});
  const first = spider.current;
  spider.openPlot({action: "spider:ree-mcdonough-sun-1995", provider: () => data, source});
  const second = spider.current;
  context.HarkerPlot.openPlot({action: "harker:xaxis-sio2", provider: () => data, source});
  const selected = context.HarkerPlot.current;
  data.committed = true;
  await spider.retryFailed(source);
  assert.equal(first.failed, false);
  assert.equal(second.failed, false);
  assert.match(first.svg, /<svg/);
  assert.match(second.svg, /<svg/);
  assert.equal(spider.isActive(), false);
  assert.equal(context.HarkerPlot.current, selected);
});

test("versioned projects restore Spider definition and selected tab alongside legacy Harker state", () => {
  const first = createWorkspace(), context = first.context;
  const harkerSource = {name: "Harker sheet", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: false};
  const spiderSource = {name: "Spider sheet", columns: ["La", "Ce", "Group"], rows: [{La: 2, Ce: 4, Group: "Basalt"}, {La: 4, Ce: 8, Group: "Basalt"}], committed: true};
  const provider = source => () => ({...source, allRows: source.rows, rowIndices: source.rows.map((_, index) => index), sourceActive: true, isCurrent: () => true});
  context.HarkerPlot.openPlot({action: "harker:xaxis-sio2", provider: provider(harkerSource), source: harkerSource});
  context.SpiderPlot.openPlot({action: "spider:norm-sample-mean", provider: provider(spiderSource), source: spiderSource});
  const spider = context.SpiderPlot.current;
  spider.elementMode = "custom"; spider.customElements = ["La", "Ce"]; spider.referenceMode = "manual";
  spider.userReference = {La: {value: "2", unit: "ppm"}, Ce: {value: "4", unit: "ppm"}};
  spider.referenceRowIndices = [0, 1]; spider.unit = "ppb";
  spider.appearance.legendX = 45; spider.appearance.extraHighlights = [{start: "La", end: "Ce", color: "#abcdef", opacity: 20}];
  Object.assign(spider.appearance, {legendColumn: "Group", legendWidth: 65, legendLabels: {0: "Custom basalt"}, legendItemStyles: {0: {symbolSize: 110, bold: true}}, legendBackground: false});
  Object.assign(spider.appearance, {title: "Restored title", titleSize: 24, titleBold: true, titleItalic: true});
  Object.assign(spider.appearance, {axisWidth: 2, ticks: "both", tickLength: 9, grid: false, gridStyle: "dashed"});
  spider.zoom = 1.5;
  const sources = [harkerSource, spiderSource];
  const saved = JSON.parse(JSON.stringify(context.PlotWorkspace.saveProject(source => sources.indexOf(source), sources.length)));
  assert.equal(saved.version, 1);
  assert.deepEqual(saved.items.map(item => item.family), ["harker", "spider"]);
  assert.equal(saved.active, saved.items[1].id);
  assert.equal(saved.items[1].source.dataset, 1);
  assert.equal(saved.items[1].state.data.userReference.La.value, "2");
  assert.equal(saved.items[1].view.zoom, 1.5);
  assert.equal("svg" in saved.items[1].state.data, false);
  const second = createWorkspace();
  const restoredSources = sources.map(source => ({...source}));
  const count = second.context.PlotWorkspace.restoreProject(saved, {sources: restoredSources, providerFor: provider});
  assert.equal(count, 2);
  assert.equal(second.context.HarkerPlot.count(), 1);
  assert.equal(second.context.SpiderPlot.count(), 1);
  const restored = second.context.SpiderPlot.current;
  assert.equal(second.context.SpiderPlot.isActive(), true);
  assert.equal(restored.source, restoredSources[1]);
  assert.equal(restored.referenceMode, "manual");
  assert.equal(restored.userReference.Ce.value, "4");
  assert.equal(restored.appearance.legendX, 45);
  assert.equal(restored.appearance.legendColumn, "Group");
  assert.equal(restored.appearance.legendWidth, 65);
  assert.equal(restored.appearance.legendItemStyles[0].symbolSize, 110);
  assert.equal(restored.appearance.legendBackground, false);
  assert.match(restored.svg, /Custom basalt/);
  assert.equal(restored.appearance.title, "Restored title");
  assert.equal(restored.appearance.titleSize, 24);
  assert.equal(restored.appearance.titleBold, true);
  assert.equal(restored.appearance.titleItalic, true);
  assert.match(restored.svg, /font-size="24" font-weight="bold" font-style="italic">Restored title/);
  assert.equal(restored.appearance.ticks, "both");
  assert.equal(restored.appearance.grid, false);
  assert.equal(restored.appearance.tickLength, 9);
  assert.match(restored.svg, /stroke="#222" stroke-width="2"/);
  assert.equal(restored.appearance.extraHighlights[0].color, "#abcdef");
  assert.equal(restored.zoom, 1.5);
  assert.match(restored.svg, /<svg/);
  assert.equal(restored.result.samples.length, 2);
});

test("project validation rejects unsupported Spider data before restoring any plot", () => {
  const {context} = createWorkspace(), source = {columns: ["La"], rows: [{La: 1}]};
  const item = {id: "a", family: "spider", action: "spider:unknown", title: "Unknown", source: {dataset: 0, name: "A"}, state: {version: 1, data: {}}, view: {}};
  const project = {version: 1, active: "a", items: [item]};
  assert.throws(() => context.PlotWorkspace.restoreProject(project, {sources: [source], providerFor: () => () => ({})}), /Unsupported Spider/);
  assert.equal(context.SpiderPlot.count(), 0);
  item.family = "future";
  assert.throws(() => context.PlotWorkspace.validateProject(project, [source]), /Unsupported project diagram family/);
  project.version = 2;
  assert.throws(() => context.PlotWorkspace.validateProject(project, [source]), /Unsupported plot workspace version/);
});

test("legacy Harker-only projects remain readable", () => {
  const first = createWorkspace(), source = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: false};
  const providerFor = item => () => ({...item, sourceActive: true, isCurrent: () => true});
  first.context.HarkerPlot.openPlot({action: "harker:xaxis-sio2", provider: providerFor(source), source});
  const legacy = JSON.parse(JSON.stringify(first.context.HarkerPlot.serialize(() => 0)));
  const second = createWorkspace();
  const count = second.context.PlotWorkspace.restoreProject(legacy, {sources: [source], providerFor});
  assert.equal(count, 1);
  assert.equal(second.context.HarkerPlot.current.source, source);
  assert.equal(second.context.HarkerPlot.current.action, "harker:xaxis-sio2");
});

test("restored Spider waits for its source sheet and redraws when that sheet becomes active", () => {
  const first = createWorkspace(), source = {name: "A", columns: ["La"], rows: [{La: 1}], committed: true};
  let active = true;
  const providerFor = item => () => ({...item, allRows: item.rows, rowIndices: [0], sourceActive: active, isCurrent: () => active});
  first.context.SpiderPlot.openPlot({action: "spider:ree-boynton-1984", provider: providerFor(source), source});
  const saved = JSON.parse(JSON.stringify(first.context.PlotWorkspace.saveProject(() => 0, 1)));
  const second = createWorkspace();
  active = false;
  second.context.PlotWorkspace.restoreProject(saved, {sources: [source], providerFor});
  assert.equal(second.context.SpiderPlot.current.source, source);
  assert.equal(second.context.SpiderPlot.current.svg, "");
  assert.match(second.nodes.get("spider-status").textContent, /source sheet/);
  active = true;
  second.context.SpiderPlot.activate(second.context.SpiderPlot.current);
  assert.match(second.context.SpiderPlot.current.svg, /<svg/);
});

test("project round-trip restores all three plot families and recalculates selected Classification", async () => {
  const first = createWorkspace(), context = first.context;
  const sources = [
    {name: "Harker", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: false},
    {name: "Spider", columns: ["La"], rows: [{La: 2}], committed: true},
    {name: "TAS", columns: ["Sample", "SiO2"], rows: [{Sample: "Original TAS", SiO2: 51}], committed: true}
  ];
  const providerFor = source => () => ({...source, allRows: source.rows, rowIndices: [0], sourceActive: true, isCurrent: () => true});
  context.HarkerPlot.openPlot({action: "harker:xaxis-sio2", provider: providerFor(sources[0]), source: sources[0]});
  context.SpiderPlot.openPlot({action: "spider:ree-boynton-1984", provider: providerFor(sources[1]), source: sources[1]});
  context.ClassificationPlot.openPlot({provider: providerFor(sources[2]), source: sources[2]});
  first.nodes.get("classification-title-input").value = "My TAS";
  first.nodes.get("classification-title-input").oninput();
  context.ClassificationPlot.current.sampleStyle.legendColumn = "Sample";
  context.ClassificationPlot.current.sampleStyle.items["group:Original TAS"] = {color: "#123456", shape: "diamond", label: "Selected"};
  const saved = JSON.parse(JSON.stringify(context.PlotWorkspace.saveProject(source => sources.indexOf(source), sources.length)));
  assert.deepEqual(saved.items.map(item => item.family), ["harker", "spider", "classification"]);
  assert.equal(saved.active, saved.items[2].id);
  assert.equal(saved.items[2].state.data.diagramTitle, "My TAS");
  assert.equal(saved.items[2].state.data.sampleStyle.legend, true);
  assert.equal(saved.items[2].state.data.sampleStyle.items["group:Original TAS"].color, "#123456");
  assert.equal(saved.items[2].source.dataset, 2);
  const second = createWorkspace(), requests = [], logs = [];
  second.context.fetch = async (url, options) => {
    if (url.includes("/fonts")) return {ok: true, json: async () => ({fonts: []})};
    requests.push(JSON.parse(options.body));
    return {ok: true, json: async () => ({samples: [{index: 0, name: "Restored TAS", silica: 51, alkalis: 4}], rows: [{}], columns: [], warnings: [], audit: {}})};
  };
  const restoredSources = sources.map(source => ({...source}));
  const count = second.context.PlotWorkspace.restoreProject(saved, {sources: restoredSources, providerFor,
    callbacks: {log: (level, message, audit) => logs.push({level, message, audit})}});
  assert.equal(count, 3);
  assert.equal(second.context.ClassificationPlot.isActive(), true);
  assert.equal(second.context.ClassificationPlot.current.source, restoredSources[2]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].rows[0].Sample, "Original TAS");
  assert.match(second.context.ClassificationPlot.current.svg, /Restored TAS/);
  assert.match(second.context.ClassificationPlot.current.svg, /Selected/);
  assert.match(second.context.ClassificationPlot.current.svg, /#123456/);
  assert.match(second.context.ClassificationPlot.current.svg, /My TAS/);
  assert.equal(second.nodes.get("classification-title-input").value, "My TAS");
  assert.equal(logs[0].level, "CALC");
  assert.equal(logs[0].audit.dataset, "TAS");
});

test("a registered ternary workflow opens, saves and restores independently of TAS", async () => {
  function register(context) {
    const definition = {action: "plot:class-synthetic-ternary", tabTitle: "Synthetic", workspaceTitle: "Synthetic ternary", note: "Test only", exportName: "synthetic",
      title: "Synthetic ternary", normalization: "closure", components: [{key: "a", label: "A"}, {key: "b", label: "B"}, {key: "c", label: "C"}]};
    const plane = new context.ClassificationTernary(definition);
    class SyntheticWorkflow extends context.ClassificationWorkflows.ClassificationWorkflow {
      constructor() { super(definition); this.preparingMessage = "Preparing synthetic"; this.logCategory = "Synthetic"; }
      async prepare(data) { return {samples: data.rows.map((row, index) => ({...row, index, name: `S${index}`, row}))}; }
      render(result, title, settings) { return plane.chart(result, title, settings); }
      visibleSamples(result) { return plane.prepare(result).samples.map(item => item.sample); }
      summarize(result) { return {status: `${result.samples.length} synthetic samples`, logs: [{level: "CALC", message: "Synthetic prepared"}]}; }
    }
    const workflow = new SyntheticWorkflow();
    context.ClassificationWorkflows.register(workflow);
    assert.throws(() => context.ClassificationWorkflows.register(workflow), /already registered/);
    assert.throws(() => context.ClassificationWorkflows.register(new context.ClassificationWorkflows.ClassificationWorkflow(definition)), /Invalid Classification workflow/);
  }
  const first = createWorkspace(), source = {name: "Samples", columns: ["a", "b", "c"], rows: [{a: 1, b: 2, c: 3}]};
  const providerFor = item => () => ({...item, sourceActive: true, isCurrent: () => true});
  const logs = [];
  register(first.context);
  first.context.ClassificationPlot.openPlot({action: "plot:class-synthetic-ternary", provider: providerFor(source), source, callbacks: {log: (...args) => logs.push(args)}});
  await new Promise(resolve => setImmediate(resolve));
  assert.match(first.context.ClassificationPlot.current.svg, /Synthetic ternary/);
  assert.equal(first.nodes.get("classification-status").textContent, "1 synthetic samples");
  assert.equal(logs[0][3], "Synthetic");
  first.nodes.get("classification-title-input").value = "Ternary title";
  first.nodes.get("classification-title-input").oninput();
  const saved = JSON.parse(JSON.stringify(first.context.PlotWorkspace.saveProject(() => 0, 1)));
  assert.equal(saved.items[0].action, "plot:class-synthetic-ternary");
  const second = createWorkspace();
  register(second.context);
  second.context.PlotWorkspace.restoreProject(saved, {sources: [source], providerFor});
  await new Promise(resolve => setImmediate(resolve));
  assert.match(second.context.ClassificationPlot.current.svg, /Ternary title/);
  assert.match(second.context.ClassificationPlot.current.svg, /S0: A: 1, B: 2, C: 3/);
  assert.equal(second.context.ClassificationPlot.current.workflow.definition.action, "plot:class-synthetic-ternary");
});

test("mixed projects preserve tab order and activate only the saved tab", () => {
  const first = createWorkspace(), source = {name: "Mixed", columns: ["SiO2", "MgO", "La"], rows: [{SiO2: 50, MgO: 5, La: 2}], committed: true};
  const providerFor = item => () => ({...item, allRows: item.rows, rowIndices: [0], sourceActive: true, isCurrent: () => true});
  first.context.SpiderPlot.openPlot({action: "spider:ree-boynton-1984", provider: providerFor(source), source});
  first.context.HarkerPlot.openPlot({action: "harker:xaxis-sio2", provider: providerFor(source), source});
  first.context.ClassificationPlot.openPlot({provider: providerFor(source), source});
  const project = JSON.parse(JSON.stringify(first.context.PlotWorkspace.saveProject(() => 0, 1)));
  assert.deepEqual(project.items.map(item => item.family), ["spider", "harker", "classification"]);
  for (const item of project.items) {
    const second = createWorkspace(), workspace = second.context.PlotWorkspace;
    const calls = [], deactivateOthers = workspace.deactivateOthers.bind(workspace);
    workspace.deactivateOthers = name => { calls.push(name); deactivateOthers(name); };
    project.active = item.id;
    assert.equal(workspace.restoreProject(project, {sources: [source], providerFor}), 3);
    assert.deepEqual(calls, [item.family]);
    const resaved = JSON.parse(JSON.stringify(workspace.saveProject(() => 0, 1)));
    assert.deepEqual(resaved.items.map(entry => entry.id), project.items.map(entry => entry.id));
    assert.equal(resaved.active, item.id);
    const selected = second.nodes.get("plot-tabs-strip").children.filter(group => group.children[0].attributes["aria-selected"] === "true");
    assert.equal(selected.length, 1);
    assert.equal(selected[0].children[0].textContent, item.title);
  }
});

test("importing projects preserves an existing selection when none is saved and remaps colliding IDs", () => {
  const first = createWorkspace(), source = {name: "A", columns: ["SiO2", "MgO", "La"], rows: [{SiO2: 50, MgO: 5, La: 2}], committed: true};
  const providerFor = item => () => ({...item, allRows: item.rows, rowIndices: [0], sourceActive: true, isCurrent: () => true});
  first.context.HarkerPlot.openPlot({action: "harker:xaxis-sio2", provider: providerFor(source), source});
  first.context.SpiderPlot.openPlot({action: "spider:ree-boynton-1984", provider: providerFor(source), source});
  const project = JSON.parse(JSON.stringify(first.context.PlotWorkspace.saveProject(() => 0, 1)));
  const empty = createWorkspace();
  project.active = null;
  empty.context.PlotWorkspace.restoreProject(project, {sources: [source], providerFor});
  assert.equal(empty.context.HarkerPlot.isActive(), false);
  assert.equal(empty.context.SpiderPlot.isActive(), false);
  assert.equal(empty.context.PlotWorkspace.saveProject(() => 0, 1).active, null);
  const second = createWorkspace(), workspace = second.context.PlotWorkspace;
  second.context.ClassificationPlot.openPlot({provider: providerFor(source), source});
  const existing = second.context.ClassificationPlot.current;
  project.active = null;
  workspace.restoreProject(project, {sources: [source], providerFor});
  assert.equal(second.context.ClassificationPlot.isActive(), true);
  assert.equal(second.context.ClassificationPlot.current, existing);
  project.active = project.items[1].id;
  workspace.restoreProject(project, {sources: [source], providerFor});
  const resaved = JSON.parse(JSON.stringify(workspace.saveProject(() => 0, 1)));
  assert.equal(resaved.items.length, 5);
  assert.equal(new Set(resaved.items.map(item => item.id)).size, 5);
  assert.deepEqual(resaved.items.slice(1, 3).map(item => item.id), project.items.map(item => item.id));
  assert.equal(resaved.active, resaved.items[4].id);
  assert.equal(second.context.SpiderPlot.current, second.context.SpiderPlot.collection.items[1]);
});

test("restored inactive Classification waits until selected and retains its own source", async () => {
  const first = createWorkspace(), source = {name: "TAS", columns: ["SiO2"], rows: [{SiO2: 50}], committed: true};
  const providerFor = item => () => ({...item, sourceActive: true, isCurrent: () => true});
  first.context.ClassificationPlot.openPlot({provider: providerFor(source), source});
  first.context.SpiderPlot.openPlot({action: "spider:ree-boynton-1984", provider: providerFor(source), source});
  const saved = JSON.parse(JSON.stringify(first.context.PlotWorkspace.saveProject(() => 0, 1)));
  const second = createWorkspace(), requests = [];
  second.context.fetch = async (url, options) => {
    requests.push({url, body: JSON.parse(options.body)});
    return {ok: true, json: async () => ({samples: [], rows: [], columns: [], warnings: [], audit: {}})};
  };
  second.context.PlotWorkspace.restoreProject(saved, {sources: [source], providerFor});
  assert.equal(second.context.SpiderPlot.isActive(), true);
  assert.equal(requests.length, 0);
  assert.equal(second.context.ClassificationPlot.current.source, source);
  second.context.ClassificationPlot.activate(second.context.ClassificationPlot.current);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].body.rows[0].SiO2, 50);
});

test("restored Classification waits for its source and recovers its error after the source becomes active", async () => {
  const first = createWorkspace(), sources = [
    {name: "A", columns: ["SiO2"], rows: [{SiO2: 45}]},
    {name: "B", columns: ["SiO2"], rows: [{SiO2: 55}]}
  ];
  let activeSource = sources[1];
  const providerFor = source => () => ({name: source?.name || "Missing", columns: source?.columns || [], rows: source?.rows || [],
    sourceMissing: !source, sourceActive: source === activeSource, isCurrent: () => source === activeSource});
  first.context.ClassificationPlot.openPlot({provider: providerFor(sources[0]), source: sources[0]});
  first.context.ClassificationPlot.openPlot({provider: providerFor(sources[1]), source: sources[1]});
  const saved = JSON.parse(JSON.stringify(first.context.PlotWorkspace.saveProject(source => sources.indexOf(source), sources.length)));
  const second = createWorkspace(), requests = [], errors = [], resolved = [];
  second.context.fetch = async (url, options) => {
    requests.push(JSON.parse(options.body));
    return {ok: true, json: async () => ({samples: [], rows: [], columns: [], warnings: [], audit: {}})};
  };
  activeSource = sources[0];
  second.context.PlotWorkspace.restoreProject(saved, {sources, providerFor, callbacks: {
    log: (level, message) => { const record = {level, message}; if (level === "ERROR") errors.push(record); return record; },
    resolve: records => resolved.push(...records)
  }});
  assert.equal(second.context.ClassificationPlot.count(), 2);
  assert.equal(second.context.ClassificationPlot.current.source, sources[1]);
  assert.equal(requests.length, 0);
  assert.match(second.nodes.get("classification-status").textContent, /source sheet/);
  assert.equal(errors.length, 1);
  activeSource = sources[1];
  second.context.ClassificationPlot.activate(second.context.ClassificationPlot.current);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests[0].rows[0].SiO2, 55);
  assert.equal(resolved[0], errors[0]);
  assert.equal(second.context.ClassificationPlot.current.failed, false);
});

test("Classification project validation rejects unknown settings, actions and versions", () => {
  const {context} = createWorkspace(), source = {columns: ["SiO2"], rows: [{SiO2: 50}]};
  const item = {id: "a", family: "classification", action: "plot:class-tas-lebas1986", title: "TAS", source: {dataset: 0, name: "A"}, state: {version: 1, data: {}}, view: {}};
  const saved = {version: 1, active: "a", items: [item]};
  assert.doesNotThrow(() => context.PlotWorkspace.validateProject(saved, [source]));
  item.state.data.future = true;
  assert.throws(() => context.PlotWorkspace.validateProject(saved, [source]), /Unsupported Classification settings/);
  item.state.data = {}; item.view.zoom = 2;
  assert.throws(() => context.PlotWorkspace.validateProject(saved, [source]), /Unsupported Classification settings/);
  item.view = {}; item.state.version = 2;
  assert.throws(() => context.PlotWorkspace.validateProject(saved, [source]), /Unsupported Classification/);
  item.state.version = 1; item.action = "plot:unknown";
  assert.throws(() => context.PlotWorkspace.validateProject(saved, [source]), /Unsupported Classification/);
  assert.equal(context.ClassificationPlot.count(), 0);
});

test("Classification with a missing source stays unbound after restoration and resaving", () => {
  const {context, nodes} = createWorkspace(), calls = [];
  context.fetch = (...args) => { calls.push(args); return Promise.reject(new Error("unexpected request")); };
  const saved = {version: 1, active: "a", items: [{id: "a", family: "classification", action: "plot:class-tas-lebas1986",
    title: "TAS — Closed sheet", source: {dataset: null, name: "Closed sheet"}, state: {version: 1, data: {}}, view: {}}]};
  const providerFor = source => () => ({name: source?.name || "Dataset", columns: [], rows: [], sourceMissing: !source,
    sourceActive: false, isCurrent: () => false});
  context.PlotWorkspace.restoreProject(saved, {sources: [], providerFor});
  assert.equal(context.ClassificationPlot.current.source, null);
  assert.match(nodes.get("classification-status").textContent, /source sheet was closed/);
  assert.equal(calls.length, 0);
  const resaved = context.PlotWorkspace.saveProject(() => null, 0);
  assert.equal(resaved.items[0].source.dataset, null);
  assert.equal(resaved.items[0].source.name, "Closed sheet");
});
