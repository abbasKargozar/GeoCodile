const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("shared SVG exporter sends the diagram and downloads the selected format", async () => {
  let request, download;
  const context = {
    document: {createElement: () => ({click() { download = {href: this.href, filename: this.download}; }})},
    fetch: async (url, options) => { request = {url, body: JSON.parse(options.body)}; return {ok: true, json: async () => ({image: "cGRm"})}; }
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync("Script/PlotExport.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/PlotEditor.js", "utf8"), context);
  await context.PlotEditor.exportSvg("<svg/>", {format: "pdf", dpi: 300}, "diagram");
  assert.equal(request.url, "/api/plots/spider/export");
  assert.equal(request.body.svg, "<svg/>");
  assert.equal(download.filename, "diagram.pdf");
  assert.equal(download.href, "data:application/pdf;base64,cGRm");
});

test("all export formats use the correct MIME type and file extension", async () => {
  let download;
  const context = {document: {createElement: () => ({click() { download = {href: this.href, filename: this.download}; }})},
    fetch: async () => ({ok: true, json: async () => ({image: "YWJj"})})};
  context.window = context;
  vm.runInNewContext(fs.readFileSync("Script/PlotExport.js", "utf8"), context);
  for (const [format, mime] of Object.entries({png: "image/png", jpeg: "image/jpeg", tiff: "image/tiff", svg: "image/svg+xml", pdf: "application/pdf"})) {
    await context.PlotExport.exportSvg("<svg/>", {format, dpi: 100}, "diagram");
    assert.equal(download.filename, `diagram.${format}`);
    assert.equal(download.href, `data:${mime};base64,YWJj`);
  }
});

test("export settings handle paper presets, orientations and custom units", () => {
  const names = ["format", "dpi", "size", "orientation", "unit", "width", "height"];
  const nodes = Object.fromEntries(names.map(name => [`plot-export-${name}`, {value: ""}]));
  Object.assign(nodes["plot-export-format"], {value: "png"});
  nodes["plot-export-dpi"].value = "300";
  const context = {document: {getElementById: id => nodes[id]}};
  context.window = context;
  vm.runInNewContext(fs.readFileSync("Script/PlotExport.js", "utf8"), context);
  for (const [preset, width, height] of [["a4", 210, 297], ["a3", 297, 420], ["a2", 420, 594], ["a1", 594, 841], ["a0", 841, 1189]]) {
    nodes["plot-export-size"].value = preset;
    for (const [orientation, expectedWidth, expectedHeight] of [["portrait", width, height], ["landscape", height, width]]) {
      nodes["plot-export-orientation"].value = orientation;
      const size = context.PlotExport.readSettings().output_size;
      assert.equal(size.width, expectedWidth);
      assert.equal(size.height, expectedHeight);
      assert.equal(size.unit, "mm");
    }
  }
  nodes["plot-export-size"].value = "auto";
  assert.equal(context.PlotExport.readSettings().output_size, null);
  nodes["plot-export-size"].value = "custom";
  nodes["plot-export-width"].value = "2.5";
  nodes["plot-export-height"].value = "4";
  for (const unit of ["mm", "in"]) {
    nodes["plot-export-unit"].value = unit;
    assert.equal(context.PlotExport.readSettings().output_size.unit, unit);
  }
  nodes["plot-export-unit"].value = "px";
  assert.throws(() => context.PlotExport.readSettings(), /whole numbers/);
  nodes["plot-export-width"].value = "0";
  assert.throws(() => context.PlotExport.readSettings(), /positive/);
  for (const dpi of ["71", "601", "invalid"]) {
    nodes["plot-export-dpi"].value = dpi;
    assert.throws(() => context.PlotExport.readSettings(), /between 72 and 600/);
  }
});

test("Spider uses the shared export dialog, preview, page settings, and format", async () => {
  class Element {
    constructor() { this.listeners = {}; this.style = {}; this.value = ""; this.hidden = false; this.disabled = false; this.classList = {add() {}, remove() {}, contains() { return false; }}; }
    addEventListener(name, handler) { (this.listeners[name] ||= []).push(handler); }
    appendChild() {}
    removeAttribute(name) { delete this[name]; }
    querySelector() { return null; }
    showModal() { this.open = true; }
    close() { this.open = false; }
  }
  const names = ["plot-canvas-mount-1", "plot-export-preview-image", "plot-export-page", "plot-export-size", "plot-export-orientation", "plot-export-orientation-group", "plot-export-custom-group", "plot-export-width", "plot-export-height", "plot-export-unit", "plot-export-submit", "plot-export-format", "plot-export-dpi", "plot-export-status", "plot-export-dialog", "plot-export-controls", "options-panel-plot", "plot-editor-close", "plot-editor-all", "plot-export-close"];
  const nodes = Object.fromEntries(names.map(name => [name, new Element()]));
  const header = new Element();
  nodes["options-panel-plot"].querySelector = () => header;
  nodes["plot-export-size"].value = "auto";
  nodes["plot-export-orientation"].value = "portrait";
  nodes["plot-export-format"].value = "png";
  nodes["plot-export-dpi"].value = "300";
  let exported;
  const family = {current: {}, exportPreview: () => ({svg: '<svg viewBox="0 0 920 460"/>', width: 920, height: 460}), exportPlot: async settings => { exported = settings; }};
  const context = {document: {getElementById: id => nodes[id], body: new Element(), querySelector: () => null}, addEventListener() {}, PlotWorkspace: {activeFamily: () => family}};
  context.window = context;
  vm.runInNewContext(fs.readFileSync("Script/PlotExport.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/PlotEditor.js", "utf8"), context);
  context.PlotEditor.init();
  await context.PlotEditor.openExport();
  assert.equal(nodes["plot-export-dialog"].open, true);
  assert.match(nodes["plot-export-preview-image"].src, /^data:image\/svg\+xml/);
  assert.equal(nodes["plot-export-page"].style.aspectRatio, "2");
  nodes["plot-export-size"].value = "a4";
  nodes["plot-export-orientation"].value = "landscape";
  nodes["plot-export-size"].listeners.change[0]();
  assert.equal(nodes["plot-export-orientation-group"].hidden, false);
  nodes["plot-export-format"].value = "pdf";
  await nodes["plot-export-submit"].listeners.click[0]();
  assert.equal(exported.format, "pdf");
  assert.equal(exported.dpi, 300);
  assert.equal(exported.output_size.width, 297);
  assert.equal(exported.output_size.height, 210);
  assert.match(nodes["plot-export-status"].textContent, /Exported PDF/);
  nodes["plot-export-dpi"].value = "700";
  await nodes["plot-export-submit"].listeners.click[0]();
  assert.match(nodes["plot-export-status"].textContent, /between 72 and 600/);
  family.current = {};
  await nodes["plot-export-submit"].listeners.click[0]();
  assert.match(nodes["plot-export-status"].textContent, /selected diagram changed/);
  family.prepareExport = async () => true;
  family.exportPreview = () => ({src: "data:image/png;base64,cHJldmlldw==", width: 600, height: 400});
  nodes["plot-export-dpi"].value = "300";
  nodes["plot-export-size"].value = "auto";
  await context.PlotEditor.openExport();
  assert.equal(nodes["plot-export-preview-image"].src, "data:image/png;base64,cHJldmlldw==");
  assert.equal(nodes["plot-export-page"].style.aspectRatio, "1.5");
  family.exportPlot = async () => { throw new Error("renderer failed"); };
  await nodes["plot-export-submit"].listeners.click[0]();
  assert.match(nodes["plot-export-status"].textContent, /renderer failed/);
  assert.equal(nodes["plot-export-submit"].disabled, false);
});

test("export preparation reports failures, retries and ignores obsolete operations", async () => {
  class Element {
    constructor() { this.listeners = {}; this.style = {}; this.value = ""; this.disabled = false; }
    addEventListener(name, handler) { this.listeners[name] = handler; }
    removeAttribute(name) { delete this[name]; }
    showModal() { this.open = true; }
    close() { this.open = false; this.listeners.close(); }
  }
  const ids = ["plot-export-dialog", "plot-export-close", "plot-export-submit", "plot-export-status", "plot-export-preview-image", "plot-export-page", "plot-export-size", "plot-export-orientation", "plot-export-orientation-group", "plot-export-custom-group", "plot-export-width", "plot-export-height", "plot-export-unit", "plot-export-format", "plot-export-dpi"];
  const nodes = Object.fromEntries(ids.map(id => [id, new Element()]));
  nodes["plot-export-size"].value = "auto";
  nodes["plot-export-format"].value = "png";
  nodes["plot-export-dpi"].value = "300";
  let prepare = async () => { throw new Error("data unavailable"); }, exports = 0;
  const family = {current: {}, prepareExport: () => prepare(), exportPreview: () => ({svg: "<svg/>", width: 1, height: 1}), exportPlot: async () => { exports++; }};
  const context = {document: {getElementById: id => nodes[id]}, PlotWorkspace: {activeFamily: () => family}};
  context.window = context;
  vm.runInNewContext(fs.readFileSync("Script/PlotExport.js", "utf8"), context);
  context.PlotExport.init();
  assert.equal(await context.PlotExport.openDialog(), false);
  assert.equal(nodes["plot-export-dialog"].open, true);
  assert.match(nodes["plot-export-status"].textContent, /data unavailable/);
  assert.equal(nodes["plot-export-submit"].disabled, false);
  prepare = async () => true;
  await context.PlotExport.submit();
  assert.equal(exports, 1);
  assert.match(nodes["plot-export-status"].textContent, /Exported PNG/);

  let finish;
  prepare = () => new Promise(resolve => { finish = resolve; });
  const pending = context.PlotExport.submit();
  assert.equal(nodes["plot-export-submit"].disabled, true);
  await context.PlotExport.submit();
  assert.equal(exports, 1);
  nodes["plot-export-dialog"].close();
  prepare = async () => true;
  await context.PlotExport.openDialog();
  finish(true);
  await pending;
  assert.equal(exports, 1);
  assert.equal(nodes["plot-export-status"].textContent, "");
  assert.equal(nodes["plot-export-submit"].disabled, false);
  prepare = () => new Promise(resolve => { finish = resolve; });
  const changed = context.PlotExport.submit();
  family.current = {};
  finish(true);
  await changed;
  assert.equal(exports, 1);
  assert.match(nodes["plot-export-status"].textContent, /selected diagram changed/);
});
