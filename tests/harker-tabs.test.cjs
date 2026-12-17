const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function workspace(previewRenderer = null) {
  class Element {
    constructor(type = "") { this.type = type; this.children = []; this.listeners = {}; this.attributes = {}; this.dataset = {}; this.style = {}; this.classList = {add() {}, toggle() {}}; this.offsetWidth = 100; this.offsetHeight = 100; this.offsetLeft = 0; this.offsetTop = 0; this.hidden = false; this.checked = false; this._value = ""; this.textContent = ""; }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    click() { return this.listeners.click?.({target: this}); }
    setAttribute(name, value) { this.attributes[name] = value; }
    append(...items) { this.children.push(...items); }
    appendChild(item) { this.append(item); }
    querySelector() { return this.children[0] || null; }
    getBoundingClientRect() { return {left: 0, top: 0, width: 100, height: 100}; }
    setPointerCapture() {}
    remove() {}
    replaceChildren(...items) { this.children = items; if (this.type === "select-one") this._value = items[0]?.value || ""; }
    get options() { return this.children; }
    get selectedOptions() { return this.children.filter(option => option.selected); }
    get value() { return this._value; }
    set value(value) { this._value = value; }
  }
  const selectIds = ["harker-x", "harker-y", "harker-basis", "harker-font", "harker-legend-column", "harker-format", "harker-export-size", "harker-export-orientation", "harker-export-unit", "legend-toolbar-font-list", "legend-toolbar-align", "sample-label-column", "sample-picker", "panel-y-axis", "panel-x-axis", "harker-ticks", "harker-grid-style"];
  const checkboxIds = ["harker-partial", "harker-incomplete", "harker-legend", "harker-font-bold", "harker-font-italic", "harker-title-bold", "harker-title-italic", "harker-x-bold", "harker-x-italic", "legend-font-bold", "legend-font-italic", "harker-grid"];
  const ids = ["harker-render", "harker-new-plot", "harker-export", "harker-refresh-fonts", "harker-normalization-options", "harker-legend-options", "harker-legend-width", "legend-toolbar", "legend-toolbar-context", "legend-toolbar-label-group", "legend-toolbar-close", "legend-toolbar-font", "legend-toolbar-font-toggle", "legend-font-error", "legend-toolbar-size", "legend-toolbar-symbol-size", "legend-toolbar-label", "harker-settings", "harker-status", "plot-canvas-mount-1", "plot-empty-placeholder", "plot-tabs-strip", "badge-plot-count", "harker-font-size", "harker-axis-width", "harker-symbol-size", "harker-dpi", "harker-font-list", "harker-y-settings", "harker-title", "harker-title-size", "harker-x-label", "harker-x-label-size", "harker-x-tick-size", "harker-x-min", "harker-x-max", ...selectIds, ...checkboxIds];
  const nodes = Object.fromEntries(ids.map(id => [id, new Element(selectIds.includes(id) ? "select-one" : checkboxIds.includes(id) ? "checkbox" : "")]));
  for (const id of ["harker-tick-length", "harker-tick-width", "harker-grid-color", "harker-grid-width"]) nodes[id] = new Element();
  for (const id of ["item", "label", "font", "size", "symbol-size", "align", "bold", "italic"]) nodes[`harker-legend-${id}`] = new Element(id === "item" || id === "align" ? "select-one" : "");
  for (const id of ["background", "background-color", "border", "border-color", "border-width"]) nodes[`harker-legend-${id}`] = new Element(id === "background" || id === "border" ? "checkbox" : "");
  Object.assign(nodes["harker-ticks"], {_value: "out"});
  Object.assign(nodes["harker-grid-style"], {_value: "solid"});
  nodes["harker-tick-length"].value = "3.5"; nodes["harker-tick-width"].value = "0.8";
  nodes["harker-grid-color"].value = "#dddddd"; nodes["harker-grid-width"].value = "0.7"; nodes["harker-grid"].checked = true;
  for (const id of ["harker-export-orientation-group", "harker-export-custom-group", "harker-export-width", "harker-export-height", "sample-label-controls", "sample-picker-toggle", "sample-picker-clear", "sample-selection-status", "sample-label-apply", "sample-label-remove", "harker-font-toggle", "harker-font-picker", "harker-font-error", "panel-toolbar", "panel-toolbar-title", "panel-remove", "panel-done", "harker-section-legend"]) nodes[id] = new Element();
  nodes["harker-y"].multiple = true;
  Object.assign(nodes["harker-basis"], {_value: "raw"});
  Object.assign(nodes["harker-font"], {_value: "DejaVu Sans"});
  Object.assign(nodes["harker-format"], {_value: "png"});
  nodes["harker-dpi"].value = "300";
  nodes["harker-export-size"].value = "auto";
  nodes["harker-export-orientation"].value = "portrait";
  nodes["harker-export-unit"].value = "mm";
  nodes["harker-export-width"].value = "210";
  nodes["harker-export-height"].value = "297";
  nodes["harker-legend-width"].value = "90";
  nodes["harker-title-size"].value = "11";
  nodes["harker-x-label-size"].value = "10";
  nodes["harker-x-tick-size"].value = "10";
  const requests = [];
  nodes["plot-render-stage"] = new Element();
  nodes["plot-render-stage"].scrollLeft = 0;
  nodes["plot-render-stage"].scrollTop = 0;
  const buttons = ["tool-pointer", "tool-pan", "zoom-in", "zoom-out", "tool-lasso", "reset-view"].map(tool => {
    const button = new Element();
    button.dataset = {action: `canvas:${tool}`};
    button.classList = {toggle() {}};
    return button;
  });
  const toolbar = {querySelectorAll: () => buttons};
  const document = {getElementById: id => nodes[id], createElement: () => new Element(), createElementNS: () => new Element(), body: new Element(), querySelector: selector => selector === ".canvas-tool-group" ? toolbar : null};
  const context = vm.createContext({document, console, setTimeout, clearTimeout, fetch: async (url, options) => {
    if (url.includes("/fonts")) return {ok: true, json: async () => ({fonts: ["DejaVu Sans", "Liberation Serif", "Calligra"]})};
    const payload = JSON.parse(options.body);
    requests.push(payload);
    return {ok: true, json: async () => ({image: `image${requests.length}`, diagnostics: [], components: [], fallback_symbols: [], basis: payload.basis, legend_bounds: [0.1, 0.1, 0.2, 0.2], points: [[0, 0.5, 0.5, "MgO"]]})};
  }});
  context.window = context;
  if (previewRenderer) context.HarkerPreview = {render: previewRenderer};
  vm.runInContext(fs.readFileSync("Script/PlotAppearance.js", "utf8"), context);
  vm.runInContext(fs.readFileSync("Script/PlotTabs.js", "utf8"), context);
  vm.runInContext(fs.readFileSync("Script/PlotCanvas.js", "utf8"), context);
  vm.runInContext(fs.readFileSync("Script/LegendSelection.js", "utf8"), context);
  vm.runInContext(fs.readFileSync("Script/PlotExport.js", "utf8"), context);
  vm.runInContext(fs.readFileSync("Script/ChemicalIdentity.js", "utf8"), context);
  vm.runInContext(fs.readFileSync("Script/HarkerData.js", "utf8"), context);
  vm.runInContext(fs.readFileSync("Script/HarkerCalculation.js", "utf8"), context);
  vm.runInContext(fs.readFileSync("Script/HarkerCanvas.js", "utf8"), context);
  vm.runInContext(fs.readFileSync("Script/HarkerSettings.js", "utf8"), context);
  vm.runInContext(fs.readFileSync("Script/HarkerPlot.js", "utf8"), context);
  return {nodes, requests, buttons, plot: context.HarkerPlot, PlotFamily: context.PlotFamily};
}

test("Harker inherits shared plot-family lifecycle", () => {
  const {plot, PlotFamily} = workspace();
  assert.equal(plot instanceof PlotFamily, true);
  assert.equal(Object.hasOwn(plot, "render"), false);
  assert.equal(Object.hasOwn(plot, "initialize"), false);
  assert.equal(plot.count(), 0);
  assert.equal(plot.isActive(), false);
  assert.equal(plot.activateLast(), false);
});

test("settings controls are bound only once across repeated initialization", () => {
  const {plot, nodes} = workspace();
  plot.initialize();
  const listener = nodes["harker-grid"].listeners.change;
  assert.equal(typeof listener, "function");
  plot.initialize();
  assert.equal(nodes["harker-grid"].listeners.change, listener);
  assert.equal(plot.settings.initialized, true);
});

test("reset discards a pending Harker render and leaves the family empty", async () => {
  let complete;
  const {plot, nodes} = workspace(() => new Promise(resolve => { complete = resolve; }));
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  assert.equal(typeof complete, "function");
  plot.reset();
  complete({image: "data:image/png;base64,preview", diagnostics: [], components: [], fallback_symbols: [], points: []});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(plot.count(), 0);
  assert.equal(plot.isActive(), false);
  assert.equal(nodes["harker-settings"].hidden, true);
  assert.equal(plot.exportPreview(), null);
  assert.equal(plot.serialize(() => 0).items.length, 0);
});

test("Harker discards a failed render after its source snapshot becomes stale", async () => {
  let rejectRender, revision = 0;
  const errors = [];
  const {plot, nodes} = workspace(() => new Promise((resolve, reject) => { rejectRender = reject; }));
  const provider = () => {
    const captured = revision;
    return {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true,
      sourceActive: true, isCurrent: () => captured === revision, isViewCurrent: () => captured === revision};
  };
  plot.open("harker:xaxis-sio2", provider, message => errors.push(message));
  revision++;
  rejectRender(new Error("obsolete render failure"));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(errors, []);
  assert.match(nodes["harker-status"].textContent, /Dataset changed/);
  assert.equal(plot.current.image, null);
});

test("Harker discards outdated legend changes and their errors", async () => {
  let revision = 0, rejectRender;
  const errors = [];
  const {plot, nodes} = workspace(() => ({image: "data:image/png;base64,preview", diagnostics: [], components: [], fallback_symbols: [], points: []}));
  const provider = () => {
    const captured = revision;
    return {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true,
      sourceActive: true, isCurrent: () => captured === revision, isViewCurrent: () => captured === revision};
  };
  plot.open("harker:xaxis-sio2", provider, message => errors.push(message));
  await new Promise(resolve => setImmediate(resolve));
  const originalPayload = plot.current.payload;
  plot.drawPreview = () => new Promise((resolve, reject) => { rejectRender = reject; });
  const pending = plot.updateLegendSettings(plot.current, {legend_width: 0.5});
  revision++;
  rejectRender(new Error("obsolete legend failure"));
  await pending;
  assert.equal(plot.current.payload, originalPayload);
  assert.deepEqual(errors, []);
  assert.match(nodes["harker-status"].textContent, /Dataset view changed/);
});

test("failed diagram retries for its own confirmed dataset with newly added iron columns", async () => {
  let renders = 0;
  const recovered = [], errors = [];
  const {plot} = workspace(() => { renders++; return {image: "data:image/png;base64,preview", diagnostics: [], components: [], fallback_symbols: [], points: []}; });
  const source = {}, other = {};
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: false, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data, message => { const entry = {message}; errors.push(entry); return entry; }, source, () => {}, records => recovered.push(...records));
  data.columns = ["SiO2", "MgO", "FeO", "Fe2O3"];
  data.rows[0].FeO = 3; data.rows[0].Fe2O3 = 1; data.committed = true;
  await plot.retryFailed(other);
  assert.equal(renders, 0);
  await plot.retryFailed(source);
  assert.equal(renders, 1);
  assert.equal(recovered[0], errors[0]);
  const saved = plot.serialize(() => 0);
  assert.ok(saved.items[0].payload.ys.includes("FeO"));
  assert.ok(saved.items[0].payload.ys.includes("Fe2O3"));
});

test("Harker retries multiple failed plots and restores the previously selected plot", async () => {
  const recovered = [], source = {};
  const {plot} = workspace(() => ({image: "data:image/png;base64,preview", diagnostics: [], components: [], fallback_symbols: [], points: []}));
  const data = {name: "A", columns: ["SiO2", "MgO", "Al2O3"], rows: [{SiO2: 50, MgO: 5, Al2O3: 15}], committed: false, sourceActive: true, isCurrent: () => true};
  const recordError = message => ({level: "ERROR", message});
  const recordRecovery = records => recovered.push(...records);
  plot.open("harker:xaxis-sio2", () => data, recordError, source, () => {}, recordRecovery);
  const first = plot.current;
  plot.open("harker:xaxis-mgo", () => data, recordError, source, () => {}, recordRecovery);
  const second = plot.current;
  data.committed = true;
  await plot.retryFailed(source);
  assert.equal(first.failed, false);
  assert.equal(second.failed, false);
  assert.equal(recovered.length, 2);
  assert.equal(plot.current, second);
  assert.ok(first.image);
  assert.ok(second.image);
});

test("axis and grid controls update the active preview and export payload", async () => {
  const previews = [];
  const {plot, nodes} = workspace(payload => { previews.push(payload); return {image: "data:image/png;base64,preview", diagnostics: [], components: [], fallback_symbols: [], points: []}; });
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await new Promise(resolve => setTimeout(resolve, 0));
  nodes["harker-grid"].checked = false;
  nodes["harker-ticks"].value = "inout";
  nodes["harker-legend-background-color"].value = "#123456";
  nodes["harker-legend-border"].checked = false;
  nodes["harker-grid"].listeners.change();
  await plot.flushPendingUpdates();
  assert.equal(previews.at(-1).settings.grid, false);
  assert.equal(previews.at(-1).settings.ticks, "inout");
  assert.equal(previews.at(-1).settings.legend_background_color, "#123456");
  assert.equal(previews.at(-1).settings.legend_border, false);
  assert.equal(plot.serialize(() => 0).items[0].payload.settings.grid, false);
});

const flush = () => new Promise(resolve => setImmediate(resolve));

test("new Harker plots enable an automatic sample legend independently", async () => {
  const previews = [];
  const {nodes, plot} = workspace(payload => {
    previews.push(payload);
    return {image: "data:image/png;base64,preview", diagnostics: [], components: [], fallback_symbols: [], points: []};
  });
  const data = {name: "A", columns: ["Sample", "SiO2", "MgO"], rows: [{Sample: "A1", SiO2: 50, MgO: 5}, {Sample: "A2", SiO2: 51, MgO: 4}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  assert.equal(nodes["harker-legend"].checked, true);
  const payload = previews.at(-1), column = payload.settings.legend_column;
  assert.deepEqual(payload.rows.map(row => row[column]), ["A1", "A2"]);
  nodes["harker-legend"].checked = false;
  nodes["harker-legend"].listeners.change();
  await plot.flushPendingUpdates();
  assert.equal(previews.at(-1).settings.legend_column, null);
  plot.open("harker:xaxis-mgo", () => data);
  await flush();
  assert.equal(nodes["harker-legend"].checked, true);
});

test("Harker groups by the chosen column and keeps it after legend styling", async () => {
  const previews = [];
  const {plot, nodes} = workspace(payload => { previews.push(payload); return {image: "data:image/png;base64,preview", diagnostics: [], components: [], fallback_symbols: [], points: []}; });
  const data = {name: "A", columns: ["SiO2", "MgO", "Group"], rows: [{SiO2: 50, MgO: 5, Group: "Basalt"}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await new Promise(resolve => setTimeout(resolve, 0));
  nodes["harker-legend-column"].value = "Group";
  nodes["harker-legend-column"].listeners.change();
  await plot.flushPendingUpdates();
  assert.equal(previews.at(-1).settings.legend_column, "Group");
  assert.equal(previews.at(-1).rows[0].Group, "Basalt");
  nodes["harker-legend-background"].checked = false;
  nodes["harker-legend-background"].listeners.change();
  await plot.flushPendingUpdates();
  assert.equal(previews.at(-1).settings.legend_column, "Group");
  assert.equal(previews.at(-1).settings.legend_background, false);
  assert.equal(plot.serialize(() => 0).items[0].controls["harker-legend-column"], "Group");
});

test("selecting a panel changes its axis and can remove the last diagram", async () => {
  const previews = [];
  const {nodes, plot} = workspace(payload => {
    previews.push(payload);
    return {image: "data:image/png;base64,YQ==", diagnostics: [], components: [], fallback_symbols: [], basis: payload.basis,
      points: [], edit_regions: payload.ys.map((column, index) => ({section: "panel", column, bounds: [index * 0.5, 0.2, 0.5, 0.5]}))};
  });
  const columns = ["SiO2", "MgO", "CaO", "TiO2"];
  const data = {name: "A", columns, rows: [{SiO2: 50, MgO: 5, CaO: 4, TiO2: 1}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  nodes["harker-y"].options.find(option => option.value === "TiO2").selected = false;
  nodes["harker-y"].listeners.change();
  await plot.flushPendingUpdates();
  let image = nodes["plot-canvas-mount-1"].children[0];
  image.listeners.pointerdown({clientX: 25, clientY: 40, button: 0});
  assert.equal(nodes["panel-toolbar"].hidden, false);
  assert.equal(nodes["panel-y-axis"].value, "MgO");
  nodes["panel-y-axis"].value = "TiO2";
  nodes["panel-y-axis"].listeners.change();
  await plot.flushPendingUpdates();
  assert.deepEqual(Array.from(previews.at(-1).ys), ["CaO", "TiO2"]);
  assert.equal(nodes["panel-y-axis"].value, "TiO2");
  nodes["panel-x-axis"].value = "MgO";
  nodes["panel-x-axis"].listeners.change();
  await plot.flushPendingUpdates();
  assert.equal(previews.at(-1).x, "MgO");
  assert.deepEqual(Array.from(previews.at(-1).ys), ["CaO", "TiO2"]);
  nodes["panel-remove"].click();
  await plot.flushPendingUpdates();
  assert.deepEqual(Array.from(previews.at(-1).ys), ["CaO"]);
  image = nodes["plot-canvas-mount-1"].children[0];
  image.listeners.pointerdown({clientX: 25, clientY: 40, button: 0});
  nodes["panel-remove"].click();
  assert.equal(nodes["plot-canvas-mount-1"].children.length, 0);
  assert.equal(plot.exportPreview(), null);
  assert.equal(nodes["harker-y"].selectedOptions.length, 0);
});

test("trace plots retain element axes and use the browser preview", async () => {
  const previews = [];
  const {nodes, requests, plot} = workspace(payload => { previews.push(payload); return {image: "data:image/png;base64,YQ==", diagnostics: [], components: [], fallback_symbols: [], basis: payload.basis, points: [], edit_regions: []}; });
  const data = {name: "A", columns: ["Zr (ppm)", "La (ppm)", "MgO"], rows: [{"Zr (ppm)": 100, "La (ppm)": 12, MgO: 4}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-zr", () => data);
  await flush();
  assert.equal(requests.length, 0);
  assert.equal(previews[0].trace, true);
  assert.equal(previews[0].x, "Zr (ppm)");
  assert.deepEqual(Array.from(previews[0].ys), ["MgO"]);
  assert.equal(nodes["harker-basis"].disabled, true);
  const saved = plot.serialize(() => 0);
  assert.equal(saved.items[0].trace, true);
  const restored = workspace();
  restored.plot.restore(saved, [{}], () => () => data);
  assert.deepEqual(Array.from(restored.nodes["harker-y"].options, option => option.value), data.columns);
  assert.equal(restored.nodes["harker-basis"].disabled, true);
});

test("trace defaults follow the cited figures instead of column order", async () => {
  const columns = ["Ni", "Cr", "Ce", "Y", "Th", "Nb", "Zr", "Ba", "Rb", "Sr", "La", "V", "Sm", "Gd", "Yb", "MgO", "SiO2", "TiO2", "Al2O3", "CaO", "Na2O", "K2O", "Sc"];
  const presets = {zr: ["SiO2", "TiO2", "Al2O3", "MgO", "CaO", "Na2O", "K2O", "Sc", "Y", "Nb"], th: ["Ba", "Nb", "Rb", "Y", "Sr", "La", "Zr", "V"], nb: ["Ba", "Rb", "Zr", "Th", "La", "Sm", "Gd", "Yb"], y: ["Cr"], cr: ["Ce"], ni: ["Cr"]};
  for (const [axis, expected] of Object.entries(presets)) {
    const {nodes, plot} = workspace();
    const data = {columns, rows: [Object.fromEntries(columns.map(column => [column, 1]))], committed: false, isCurrent: () => true};
    plot.open(`harker:xaxis-${axis}`, () => data);
    assert.deepEqual(Array.from(nodes["harker-y"].selectedOptions, option => option.value).sort(), expected.sort());
  }
});

test("appearance changes update the local preview without fetching plot data", async () => {
  const previews = [];
  const calculations = [];
  const {nodes, requests, plot} = workspace(payload => {
    previews.push(payload);
    return {image: "data:image/png;base64,YQ==", diagnostics: [], components: [], fallback_symbols: [], basis: payload.basis, points: []};
  });
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data, undefined, null, message => calculations.push(message));
  await flush();
  nodes["harker-font-size"].value = "16";
  nodes["harker-font-size"].listeners.input();
  nodes["harker-font-bold"].checked = true;
  nodes["harker-font-italic"].checked = true;
  nodes["harker-font-bold"].listeners.change();
  nodes["harker-font-italic"].listeners.change();
  assert.equal(await plot.flushPendingUpdates(), true);
  assert.equal(previews.length, 2);
  assert.equal(previews[1].settings.font_size, "16");
  assert.equal(previews[1].settings.font_bold, true);
  assert.equal(previews[1].settings.font_italic, true);
  assert.equal(requests.length, 0);
  assert.equal(calculations.length, 1);
  assert.match(calculations[0], /SiO2 variation/);
});

test("diagram font picker lists installed fonts and applies a selection", async () => {
  const {nodes, plot} = workspace();
  nodes["harker-font-picker"].hidden = true;
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  await nodes["harker-font-toggle"].listeners.click();
  assert.equal(nodes["harker-font-picker"].hidden, false);
  assert.equal(nodes["harker-font-picker"].children[0].value, "DejaVu Sans");
  nodes["harker-font"].value = "Custom typed font";
  nodes["harker-font-picker"].value = "DejaVu Sans";
  nodes["harker-font-picker"].listeners.change();
  assert.equal(nodes["harker-font"].value, "DejaVu Sans");
  assert.equal(nodes["harker-font-picker"].hidden, true);
});

test("title font style can differ from the global style and survives redraw", async () => {
  const previews = [];
  const {nodes, plot} = workspace(payload => {
    previews.push(payload);
    return {image: "data:image/png;base64,YQ==", diagnostics: [], components: [], fallback_symbols: [], points: []};
  });
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  nodes["harker-title-bold"].checked = true;
  nodes["harker-title-bold"].listeners.change();
  await plot.flushPendingUpdates();
  assert.equal(previews.at(-1).settings.title_bold, true);
  assert.equal(previews.at(-1).settings.font_bold, false);
  await nodes["harker-render"].click();
  assert.equal(previews.at(-1).settings.title_bold, true);
});

test("typing filters installed fonts and reports when there are no matches", async () => {
  const {nodes, plot} = workspace();
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  nodes["harker-font"].value = "CAL";
  await nodes["harker-font"].listeners.input();
  assert.equal(nodes["harker-font-picker"].hidden, false);
  assert.deepEqual(nodes["harker-font-picker"].children.map(option => option.value), ["Calligra"]);
  nodes["harker-font"].value = "no such font";
  await nodes["harker-font"].listeners.input();
  assert.equal(nodes["harker-font-picker"].children[0].textContent, "No matching fonts");
  assert.equal(nodes["harker-font-picker"].children[0].disabled, true);
});

test("export size controls send paper and custom pixel dimensions", async () => {
  const {nodes, requests, plot} = workspace();
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  nodes["harker-export-size"].value = "a3";
  plot.syncExportSizeControls();
  assert.equal(nodes["harker-export-orientation-group"].hidden, false);
  nodes["harker-export-orientation"].value = "landscape";
  await plot.exportPlot();
  assert.deepEqual(requests.at(-1).settings.output_size, {width: 420, height: 297, unit: "mm"});
  nodes["harker-export-size"].value = "custom";
  plot.syncExportSizeControls();
  assert.equal(nodes["harker-export-custom-group"].hidden, false);
  nodes["harker-export-unit"].value = "px";
  nodes["harker-export-width"].value = "1200";
  nodes["harker-export-height"].value = "800";
  await plot.exportPlot();
  assert.deepEqual(requests.at(-1).settings.output_size, {width: 1200, height: 800, unit: "px"});
});

test("reopening a diagram for the same source reuses its tab", async () => {
  const {nodes, plot} = workspace();
  const source = {};
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data, undefined, source);
  await flush();
  plot.open("harker:xaxis-sio2", () => data, undefined, source);
  assert.equal(nodes["badge-plot-count"].textContent, "1");
  plot.open("harker:xaxis-sio2", () => data, undefined, {});
  await flush();
  assert.equal(nodes["badge-plot-count"].textContent, "2");
});

test("plot tabs retain images and settings, export the selected plot and close independently", async () => {
  const {nodes, requests, plot} = workspace();
  const data = {name: "A", columns: ["SiO2", "MgO", "CaO"], rows: [{SiO2: 50, MgO: 5, CaO: 3}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  assert.equal(nodes["badge-plot-count"].textContent, "1");
  assert.equal(nodes["plot-canvas-mount-1"].children[0].src, "data:image/png;base64,image1");
  nodes["harker-basis"].value = "anhydrous";
  nodes["harker-new-plot"].click();
  await flush();
  assert.equal(nodes["badge-plot-count"].textContent, "2");
  assert.equal(requests[1].basis, "anhydrous");
  nodes["plot-tabs-strip"].children[0].children[0].click();
  assert.equal(nodes["plot-canvas-mount-1"].children[0].src, "data:image/png;base64,image1");
  await plot.exportPlot();
  assert.equal(requests[2].basis, "raw");
  nodes["plot-tabs-strip"].children[0].children[1].click();
  assert.equal(nodes["badge-plot-count"].textContent, "1");
  assert.equal(nodes["plot-canvas-mount-1"].children[0].src, "data:image/png;base64,image2");
  nodes["plot-tabs-strip"].children[0].children[1].click();
  assert.equal(nodes["badge-plot-count"].textContent, "0");
  assert.equal(nodes["plot-empty-placeholder"].hidden, false);
});

test("redrawing an old plot cannot use the currently active different sheet", async () => {
  const {nodes, requests, plot} = workspace();
  let sourceActive = true;
  const provider = () => ({name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive, isCurrent: () => sourceActive});
  plot.open("harker:xaxis-sio2", provider);
  await flush();
  sourceActive = false;
  await nodes["harker-render"].click();
  assert.equal(requests.length, 1);
  assert.match(nodes["harker-status"].textContent, /source sheet/);
  assert.equal(nodes["plot-canvas-mount-1"].children[0].src, "data:image/png;base64,image1");
});

test("project serialization restores plot tabs, settings, source and export data", async () => {
  const first = workspace();
  const source = {};
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  first.plot.open("harker:xaxis-sio2", () => data, () => {}, source);
  await flush();
  first.nodes["harker-basis"].value = "anhydrous";
  first.nodes["harker-new-plot"].click();
  await flush();
  const saved = JSON.parse(JSON.stringify(first.plot.serialize(item => item === source ? 0 : null)));
  const second = workspace();
  const restoredSource = {};
  second.plot.restore(saved, [restoredSource], item => {
    assert.equal(item, restoredSource);
    return () => data;
  });
  await flush();
  assert.equal(second.requests.length, 0);
  assert.equal(second.nodes["badge-plot-count"].textContent, "2");
  assert.equal(second.nodes["plot-canvas-mount-1"].children[0].src, "data:image/png;base64,image2");
  assert.equal(second.nodes["harker-basis"].value, "anhydrous");
  second.nodes["plot-tabs-strip"].children[0].children[0].click();
  await second.plot.exportPlot();
  assert.equal(second.requests[0].basis, "raw");
});

test("axis settings and moved legend survive redraw and export", async () => {
  const {nodes, requests, plot} = workspace();
  const data = {name: "A", columns: ["SiO2", "MgO", "Group"], rows: [{SiO2: 50, MgO: 5, Group: "A"}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  nodes["harker-title"].value = "My title";
  nodes["harker-x-min"].value = "40";
  const yControls = nodes["harker-y-settings"].children;
  assert.equal(yControls[0].open, false);
  assert.equal(yControls[0].children[0].textContent, "MgO axis");
  yControls[0].children[1].children[0].children[0].value = "Magnesia";
  yControls[0].children[1].children[0].children[0].listeners.input();
  await nodes["harker-render"].click();
  assert.equal(requests[1].settings.title, "My title");
  assert.equal(requests[1].settings.x_min, "40");
  assert.equal(requests[1].settings.y_axes.MgO.label, "Magnesia");
  const image = nodes["plot-canvas-mount-1"].children[0];
  image.listeners.dblclick({clientX: 20, clientY: 20});
  await image.listeners.click({clientX: 70, clientY: 40, detail: 1});
  assert.deepEqual(requests[2].settings.legend_position, [0.7, 0.6]);
  await plot.exportPlot();
  assert.deepEqual(requests[3].settings.legend_position, [0.7, 0.6]);
  assert.equal(requests[3].settings.interactive, false);
});

test("lasso selects samples represented inside its path", async () => {
  const {nodes, buttons, plot} = workspace();
  let selected;
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true,
    sourceActive: true, isCurrent: () => true, selectSamples: indices => { selected = indices; return true; }};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  buttons[4].listeners.click({stopPropagation() {}});
  const image = nodes["plot-canvas-mount-1"].children[0];
  const event = (x, y) => ({clientX: x, clientY: y, button: 0, pointerId: 1, preventDefault() {}});
  image.listeners.pointerdown(event(30, 30));
  image.listeners.pointermove(event(70, 30));
  image.listeners.pointermove(event(70, 70));
  image.listeners.pointermove(event(30, 70));
  image.listeners.pointerup(event(30, 30));
  assert.deepEqual(Array.from(selected), [0]);
  assert.match(nodes["harker-status"].textContent, /1 sample/);
  const overlay = nodes["plot-canvas-mount-1"].children[1];
  assert.match(overlay.children[1].attributes.d, /M /);
  assert.equal(overlay.children[3].attributes["stroke-dasharray"], "6 4");
  assert.equal(overlay.children[3].attributes.width, 980);
  buttons[1].listeners.click({stopPropagation() {}});
  assert.equal(buttons[1].attributes["aria-pressed"], "true");
  assert.equal(buttons[4].attributes["aria-pressed"], "false");
  assert.equal(image.style.cursor, "grab");
  image.listeners.pointerdown(event(50, 50));
  assert.equal(image.style.cursor, "grabbing");
  image.listeners.pointermove(event(35, 35));
  image.listeners.pointerup(event(35, 35));
  assert.equal(image.style.transform, "translate3d(-15px, -15px, 0)");
  assert.equal(overlay.style.transform, image.style.transform);
  assert.equal(image.style.cursor, "grab");
  buttons[5].listeners.click({stopPropagation() {}});
  assert.equal(nodes["plot-canvas-mount-1"].children[0].style.transform, "translate3d(0px, 0px, 0)");
});

test("click selection labels the selected sample and exports its chosen column", async () => {
  const {nodes, buttons, requests, plot} = workspace();
  let selected;
  const data = {name: "A", columns: ["SiO2", "MgO", "Sample_ID"], rows: [{SiO2: 50, MgO: 5, Sample_ID: "Rock-1"}], committed: true,
    sourceActive: true, isCurrent: () => true, selectSamples: indices => { selected = indices; return true; }};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  buttons[4].listeners.click({stopPropagation() {}});
  assert.equal(nodes["sample-label-controls"].hidden, false);
  const image = nodes["plot-canvas-mount-1"].children[0];
  const event = (x, y, shiftKey = false) => ({clientX: x, clientY: y, button: 0, pointerId: 1, shiftKey, preventDefault() {}});
  image.listeners.pointerdown(event(50, 50));
  image.listeners.pointerup(event(50, 50));
  assert.deepEqual(Array.from(selected), [0]);
  nodes["sample-label-column"].value = "Sample_ID";
  await nodes["sample-label-apply"].click();
  await flush();
  assert.equal(requests.at(-1).settings.sample_labels[0], "Rock-1");
  await plot.exportPlot();
  assert.equal(requests.at(-1).settings.sample_labels[0], "Rock-1");
  const updated = nodes["plot-canvas-mount-1"].children[0];
  updated.listeners.pointerdown(event(50, 50, true));
  updated.listeners.pointerup(event(50, 50, true));
  assert.deepEqual(Array.from(selected), []);
});

test("sample picker selects, labels, removes labels and rejects a stale sheet", async () => {
  const {nodes, buttons, requests, plot} = workspace();
  let selected = [], current = true;
  const data = {name: "A", columns: ["SiO2", "MgO", "Sample_ID"], rows: [{SiO2: 50, MgO: 5, Sample_ID: "Rock-1"}], rowIndices: [7], committed: true,
    sourceActive: true, isCurrent: () => current, selectSamples: indices => { if (!current) return false; selected = indices; return true; }};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  buttons[4].listeners.click({stopPropagation() {}});
  assert.equal(nodes["sample-picker"].children[0].textContent, "Rock-1 (row 8)");
  nodes["sample-picker-toggle"].click();
  assert.deepEqual(Array.from(selected), [0]);
  assert.equal(nodes["sample-picker-toggle"].textContent, "Deselect sample");
  nodes["sample-label-column"].value = "Sample_ID";
  await nodes["sample-label-apply"].click();
  assert.equal(requests.at(-1).settings.sample_labels[0], "Rock-1");
  assert.match(nodes["sample-selection-status"].textContent, /Labels updated/);
  await nodes["sample-label-remove"].click();
  assert.equal(requests.at(-1).settings.sample_labels[0], undefined);
  current = false;
  nodes["sample-picker-clear"].click();
  assert.deepEqual(Array.from(plot.current.selectedSamples), [0]);
  assert.match(nodes["sample-selection-status"].textContent, /Redraw/);
  current = true;
  nodes["sample-picker-clear"].click();
  assert.deepEqual(Array.from(selected), []);
  assert.equal(nodes["sample-picker-clear"].disabled, true);
});

test("sample picker and pointer selection share the same multiple-sample state", async () => {
  const {nodes, buttons, plot} = workspace(() => ({image: "preview", diagnostics: [], components: [], fallback_symbols: [], legend_bounds: null,
    points: [[0, 0.2, 0.2, "MgO", 50, 5], [1, 0.8, 0.8, "MgO", 60, 3]]}));
  let selected = [];
  const data = {name: "A", columns: ["SiO2", "MgO", "Sample_ID"], rows: [{SiO2: 50, MgO: 5, Sample_ID: "Same"}, {SiO2: 60, MgO: 3, Sample_ID: "Same"}], rowIndices: [3, 8], committed: true,
    sourceActive: true, isCurrent: () => true, selectSamples: indices => { selected = indices; return true; }};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  buttons[4].listeners.click({stopPropagation() {}});
  assert.deepEqual(nodes["sample-picker"].children.map(option => option.textContent), ["Same (row 4)", "Same (row 9)"]);
  nodes["sample-picker-toggle"].click();
  nodes["sample-picker"].value = "1";
  nodes["sample-picker"].listeners.change();
  nodes["sample-picker-toggle"].click();
  assert.deepEqual(Array.from(selected), [0, 1]);
  const image = nodes["plot-canvas-mount-1"].children[0];
  const event = {clientX: 80, clientY: 80, button: 0, pointerId: 1, shiftKey: true, preventDefault() {}};
  image.listeners.pointerdown(event); image.listeners.pointerup(event);
  assert.deepEqual(Array.from(selected), [0]);
  assert.equal(nodes["sample-picker-toggle"].textContent, "Select sample");
});

test("zoom buttons scale the plot and reset restores the original view", async () => {
  const {nodes, buttons, plot} = workspace();
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  const click = {stopPropagation() {}};
  const image = nodes["plot-canvas-mount-1"].children[0];
  buttons[2].listeners.click(click);
  assert.equal(image.style.width, "min(125%, 512.5px)");
  buttons[3].listeners.click(click);
  assert.equal(image.style.width, "min(100%, 410px)");
  buttons[2].listeners.click(click);
  buttons[5].listeners.click(click);
  assert.equal(nodes["plot-canvas-mount-1"].children[0].style.width, "min(100%, 410px)");
});

test("dragging the legend moves only the legend and redraws on release", async () => {
  const {nodes, requests, plot} = workspace();
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  const image = nodes["plot-canvas-mount-1"].children[0];
  const overlay = nodes["plot-canvas-mount-1"].children[1];
  const event = (x, y) => ({clientX: x, clientY: y, button: 0, pointerId: 1, preventDefault() {}});
  assert.equal(overlay.children[7].attributes.visibility, "hidden");
  image.listeners.pointermove(event(12, 12));
  assert.equal(image.style.cursor, "grab");
  assert.equal(overlay.children[7].attributes.visibility, "visible");
  assert.equal(overlay.children[4].attributes.visibility, "visible");
  assert.equal(overlay.children[5].attributes.visibility, "visible");
  image.listeners.pointerleave();
  assert.equal(overlay.children[7].attributes.visibility, "hidden");
  image.listeners.pointerdown(event(12, 12));
  assert.equal(overlay.children[7].attributes.visibility, "visible");
  image.listeners.pointermove(event(32, 22));
  assert.equal(requests.length, 1);
  assert.equal(image.style.transform, "translate3d(0px, 0px, 0)");
  image.listeners.pointerup(event(32, 22));
  await flush();
  assert.equal(requests.length, 2);
  assert.ok(Math.abs(requests[1].settings.legend_position[0] - 0.4) < 1e-9);
  assert.ok(Math.abs(requests[1].settings.legend_position[1] - 0.7) < 1e-9);
});

test("legend resize updates width without redrawing during the drag", async () => {
  const {nodes, requests, plot} = workspace();
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  const image = nodes["plot-canvas-mount-1"].children[0];
  const event = (x, y) => ({clientX: x, clientY: y, button: 0, pointerId: 1, preventDefault() {}});
  image.listeners.pointermove(event(29, 29));
  assert.equal(image.style.cursor, "nwse-resize");
  image.listeners.pointerdown(event(29, 29));
  image.listeners.pointermove(event(49, 29));
  assert.equal(requests.length, 1);
  image.listeners.pointerup(event(49, 29));
  await flush();
  assert.ok(Math.abs(requests[1].settings.legend_width - 0.4) < 1e-9);
  assert.equal(nodes["harker-legend-width"].value, "40");
});

test("cancelled legend drags do not update Harker and ignore other pointers", async () => {
  const {nodes, requests, plot} = workspace();
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  const image = nodes["plot-canvas-mount-1"].children[0];
  const event = (x, y, pointerId = 1) => ({clientX: x, clientY: y, button: 0, pointerId, preventDefault() {}});
  image.listeners.pointerdown(event(12, 12));
  image.listeners.pointermove(event(40, 40, 2));
  image.listeners.pointerup(event(40, 40, 2));
  assert.equal(requests.length, 1);
  image.listeners.pointermove(event(32, 22));
  image.listeners.pointercancel(event(32, 22));
  image.listeners.pointerup(event(32, 22));
  await flush();
  assert.equal(requests.length, 1);
});

test("legend items can be selected and edited alongside legend font", async () => {
  const payloads = [];
  const {nodes, plot} = workspace(payload => {
    payloads.push(JSON.parse(JSON.stringify(payload)));
    return {image: "data:image/png;base64,preview", diagnostics: [], components: [], fallback_symbols: [],
      legend_bounds: [0.1, 0.1, 0.7, 0.7], legend_items: [{id: 0, label: payload.settings.legend_labels?.[0] ?? "Basalt", bounds: [0.15, 0.3, 0.3, 0.2]}], points: []};
  });
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  const image = nodes["plot-canvas-mount-1"].children[0];
  const event = (x, y) => ({clientX: x, clientY: y, button: 0, pointerId: 1, preventDefault() {}});
  assert.equal(nodes["legend-toolbar-font"].disabled, true);
  assert.equal(nodes["legend-toolbar-size"].disabled, true);
  assert.equal(nodes["legend-toolbar-symbol-size"].disabled, true);
  assert.equal(nodes["legend-toolbar"].hidden, true);
  assert.ok(nodes["legend-toolbar-font-list"].options.some(option => option.value === "DejaVu Sans"));
  image.listeners.pointerdown(event(25, 40));
  assert.equal(nodes["legend-toolbar"].hidden, true);
  image.listeners.pointerup(event(25, 40));
  assert.equal(nodes["legend-toolbar"].hidden, false);
  assert.equal(nodes["legend-toolbar-context"].textContent, "Legend item");
  assert.equal(nodes["legend-toolbar-label-group"].hidden, false);
  assert.equal(nodes["legend-toolbar-font-list"].disabled, false);
  assert.equal(nodes["legend-toolbar-label"].value, "Basalt");
  assert.equal(nodes["legend-toolbar-label"].disabled, false);
  await nodes["legend-toolbar-font-toggle"].click();
  assert.equal(nodes["legend-toolbar-font-list"].hidden, false);
  assert.equal(nodes["legend-toolbar-font-toggle"].attributes["aria-expanded"], "true");
  nodes["legend-toolbar-font-list"].value = "DejaVu Sans";
  nodes["legend-toolbar-font-list"].listeners.change();
  assert.equal(nodes["legend-toolbar-font-list"].hidden, true);
  await flush();
  assert.equal(payloads.at(-1).settings.legend_item_styles[0].font, "DejaVu Sans");
  nodes["legend-toolbar-label"].value = "New basalt";
  await nodes["legend-toolbar-label"].listeners.change();
  await flush();
  assert.equal(payloads.at(-1).settings.legend_labels[0], "New basalt");
  nodes["legend-toolbar-size"].value = "18";
  await nodes["legend-toolbar-size"].listeners.change();
  await flush();
  assert.equal(payloads.at(-1).settings.legend_item_styles[0].size, 18);
  assert.equal(nodes["legend-toolbar-label"].value, "New basalt");
  nodes["legend-toolbar-symbol-size"].value = "120";
  await nodes["legend-toolbar-symbol-size"].listeners.change();
  await flush();
  assert.equal(payloads.at(-1).settings.legend_item_styles[0].symbol_size, 120);
  const updatedImage = nodes["plot-canvas-mount-1"].children[0];
  updatedImage.listeners.pointerdown(event(90, 90));
  assert.equal(nodes["legend-toolbar"].hidden, true);
  assert.equal(nodes["legend-toolbar-font"].disabled, true);
  assert.equal(nodes["legend-toolbar-symbol-size"].disabled, true);
  updatedImage.listeners.pointerdown(event(45, 15));
  updatedImage.listeners.pointerup(event(45, 15));
  assert.equal(nodes["legend-toolbar-context"].textContent, "Legend");
  assert.equal(nodes["legend-toolbar-label-group"].hidden, true);
  assert.equal(nodes["legend-toolbar-font"].disabled, false);
  assert.equal(nodes["legend-toolbar-label"].disabled, true);
  nodes["legend-toolbar-symbol-size"].value = "80";
  await nodes["legend-toolbar-symbol-size"].listeners.change();
  await flush();
  assert.equal(payloads.at(-1).settings.legend_symbol_size, 80);
  nodes["legend-toolbar-align"].value = "right";
  await nodes["legend-toolbar-align"].listeners.change();
  await flush();
  assert.equal(payloads.at(-1).settings.legend_align, "right");
  nodes["harker-legend-item"].value = "0";
  nodes["harker-legend-item"].listeners.change();
  assert.equal(nodes["harker-legend-label"].value, "New basalt");
  nodes["harker-legend-label"].value = "Edited from settings";
  await nodes["harker-legend-label"].listeners.change();
  assert.equal(payloads.at(-1).settings.legend_labels[0], "Edited from settings");
  nodes["harker-legend-size"].value = "20";
  await nodes["harker-legend-size"].listeners.change();
  assert.equal(payloads.at(-1).settings.legend_item_styles[0].size, 20);
  nodes["legend-toolbar-close"].listeners.click();
  assert.equal(nodes["legend-toolbar"].hidden, true);
  assert.equal(nodes["legend-toolbar-font"].disabled, true);
});

test("legend side handles resize width and height independently", async () => {
  const payloads = [];
  const {nodes, plot} = workspace(payload => { payloads.push(payload); return {image: "data:image/png;base64,preview", diagnostics: [], components: [], fallback_symbols: [], legend_bounds: [0.1, 0.1, 0.7, 0.7], points: []}; });
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  let image = nodes["plot-canvas-mount-1"].children[0];
  const event = (x, y) => ({clientX: x, clientY: y, button: 0, pointerId: 1, preventDefault() {}});
  image.listeners.pointermove(event(79, 45));
  assert.equal(image.style.cursor, "ew-resize");
  image.listeners.pointerdown(event(79, 45));
  image.listeners.pointermove(event(69, 45));
  image.listeners.pointerup(event(69, 45));
  await flush();
  assert.ok(Math.abs(payloads.at(-1).settings.legend_width - 0.6) < 1e-9);
  assert.equal(payloads.at(-1).settings.legend_row_spacing, undefined);
  image = nodes["plot-canvas-mount-1"].children[0];
  image.listeners.pointermove(event(45, 79));
  assert.equal(image.style.cursor, "ns-resize");
  image.listeners.pointerdown(event(45, 79));
  image.listeners.pointermove(event(45, 99));
  image.listeners.pointerup(event(45, 99));
  await flush();
  assert.ok(payloads.at(-1).settings.legend_row_spacing > 1);
  assert.ok(Math.abs(payloads.at(-1).settings.legend_width - 0.6) < 1e-9);
});

test("fast preview and legend movement do not call the plotting API", async () => {
  let calls = 0;
  const {nodes, requests, plot} = workspace(payload => ({image: `data:image/png;base64,preview${++calls}`,
    diagnostics: [], components: [], fallback_symbols: [], basis: payload.basis,
    legend_bounds: [0.1, 0.1, 0.2, 0.2], points: []}));
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  assert.equal(requests.length, 0);
  const image = nodes["plot-canvas-mount-1"].children[0];
  image.listeners.dblclick({clientX: 20, clientY: 20});
  await image.listeners.click({clientX: 70, clientY: 40, detail: 1});
  assert.equal(requests.length, 0);
  assert.equal(calls, 2);
  await plot.exportPlot();
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].settings.legend_position, [0.7, 0.6]);
});
