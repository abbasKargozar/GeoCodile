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
  const selectIds = ["harker-x", "harker-y", "harker-basis", "harker-font", "harker-legend-column", "harker-format", "harker-export-size", "harker-export-orientation", "harker-export-unit", "legend-toolbar-font-list", "legend-toolbar-align", "sample-label-column"];
  const checkboxIds = ["harker-partial", "harker-incomplete", "harker-legend"];
  const ids = ["harker-render", "harker-new-plot", "harker-export", "harker-refresh-fonts", "harker-normalization-options", "harker-legend-options", "harker-legend-width", "legend-toolbar", "legend-toolbar-context", "legend-toolbar-label-group", "legend-toolbar-close", "legend-toolbar-font", "legend-toolbar-font-toggle", "legend-font-error", "legend-toolbar-size", "legend-toolbar-symbol-size", "legend-toolbar-label", "harker-settings", "harker-status", "plot-canvas-mount-1", "plot-empty-placeholder", "plot-tabs-strip", "badge-plot-count", "harker-font-size", "harker-axis-width", "harker-symbol-size", "harker-dpi", "harker-font-list", "harker-y-settings", "harker-title", "harker-title-size", "harker-x-label", "harker-x-label-size", "harker-x-tick-size", "harker-x-min", "harker-x-max", ...selectIds, ...checkboxIds];
  const nodes = Object.fromEntries(ids.map(id => [id, new Element(selectIds.includes(id) ? "select-one" : checkboxIds.includes(id) ? "checkbox" : "")]));
  for (const id of ["harker-export-orientation-group", "harker-export-custom-group", "harker-export-width", "harker-export-height", "sample-label-controls", "sample-label-apply", "sample-label-remove", "harker-font-toggle", "harker-font-picker", "harker-font-error"]) nodes[id] = new Element();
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
    if (url.includes("/fonts")) return {ok: true, json: async () => ({fonts: ["DejaVu Sans"]})};
    const payload = JSON.parse(options.body);
    requests.push(payload);
    return {ok: true, json: async () => ({image: `image${requests.length}`, diagnostics: [], components: [], fallback_symbols: [], basis: payload.basis, legend_bounds: [0.1, 0.1, 0.2, 0.2], points: [[0, 0.5, 0.5, "MgO"]]})};
  }});
  context.window = context;
  if (previewRenderer) context.HarkerPreview = {render: previewRenderer};
  vm.runInContext(fs.readFileSync("Script/HarkerPlot.js", "utf8"), context);
  return {nodes, requests, buttons, plot: context.HarkerPlot};
}

const flush = () => new Promise(resolve => setImmediate(resolve));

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
  assert.equal(await plot.flushPendingUpdates(), true);
  assert.equal(previews.length, 2);
  assert.equal(previews[1].settings.font_size, "16");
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

test("export size controls send paper and custom pixel dimensions", async () => {
  const {nodes, requests, plot} = workspace();
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  nodes["harker-export-size"].value = "a3";
  nodes["harker-export-size"].listeners.change();
  assert.equal(nodes["harker-export-orientation-group"].hidden, false);
  nodes["harker-export-orientation"].value = "landscape";
  await plot.exportPlot();
  assert.deepEqual(requests.at(-1).settings.output_size, {width: 420, height: 297, unit: "mm"});
  nodes["harker-export-size"].value = "custom";
  nodes["harker-export-size"].listeners.change();
  assert.equal(nodes["harker-export-custom-group"].hidden, false);
  nodes["harker-export-unit"].value = "px";
  nodes["harker-export-width"].value = "1200";
  nodes["harker-export-height"].value = "800";
  await plot.exportPlot();
  assert.deepEqual(requests.at(-1).settings.output_size, {width: 1200, height: 800, unit: "px"});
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

test("zoom buttons scale the plot and reset restores the original view", async () => {
  const {nodes, buttons, plot} = workspace();
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  const click = {stopPropagation() {}};
  const image = nodes["plot-canvas-mount-1"].children[0];
  buttons[2].listeners.click(click);
  assert.equal(image.style.width, "125%");
  buttons[3].listeners.click(click);
  assert.equal(image.style.width, "100%");
  buttons[2].listeners.click(click);
  buttons[5].listeners.click(click);
  assert.equal(nodes["plot-canvas-mount-1"].children[0].style.width, "100%");
});

test("dragging the legend moves only the legend and redraws on release", async () => {
  const {nodes, requests, plot} = workspace();
  const data = {name: "A", columns: ["SiO2", "MgO"], rows: [{SiO2: 50, MgO: 5}], committed: true, sourceActive: true, isCurrent: () => true};
  plot.open("harker:xaxis-sio2", () => data);
  await flush();
  const image = nodes["plot-canvas-mount-1"].children[0];
  const event = (x, y) => ({clientX: x, clientY: y, button: 0, pointerId: 1, preventDefault() {}});
  image.listeners.pointermove(event(12, 12));
  assert.equal(image.style.cursor, "grab");
  image.listeners.pointerdown(event(12, 12));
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
