const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

class Element {
  constructor() { this.children = []; this.value = ""; this.checked = false; }
  append(...children) { this.children.push(...children); }
  appendChild(child) { this.children.push(child); }
  replaceChildren() { this.children = []; }
  setAttribute(name, value) { this[name] = value; }
}

test("settings controller flushes edits to the active plot and updates highlight options", () => {
  const fields = ["title-input", "line-width", "marker-size", "legend", "legend-column", "connect-gaps", "fill",
    "highlight", "title-bold", "title-italic", "highlight-start", "highlight-end", "fill-opacity",
    "highlight-color", "highlight-opacity", "axis-width", "number-size", "title-size", "ticks", "tick-length",
    "tick-width", "grid-color", "grid-width", "grid-style", "grid", "reference-line", "highlight-extra", "highlight-add",
    ...["item", "label", "width", "font", "size", "symbol-size", "align", "bold", "italic", "background", "background-color", "border", "border-color", "border-width"].map(name => `legend-${name}`)];
  const nodes = Object.fromEntries(fields.map(id => [`spider-${id}`, new Element()]));
  const context = {setTimeout, clearTimeout, document: {getElementById: id => nodes[id], createElement: () => new Element()}};
  for (const file of ["PlotAppearance.js", "SpiderSettings.js"]) vm.runInNewContext(fs.readFileSync(`Script/${file}`, "utf8"), context);
  const makePlot = () => ({columns: ["La", "K"], legendItem: "", result: {samples: []}, appearance: context.SpiderSettingsController.defaults(["La"])});
  const first = makePlot(), second = makePlot();
  let current = first, paints = 0;
  const settings = new context.SpiderSettingsController({getPlot: () => current, chart: () => "<svg/>", paint: () => paints++, draw: () => {}});
  settings.setup(["La"]);
  nodes["spider-title-input"].value = "First title";
  nodes["spider-title-input"].oninput();
  settings.flush();
  assert.equal(first.appearance.title, "First title");
  assert.equal(second.appearance.title, "");
  current = second;
  settings.setup(["La"]);
  settings.syncHighlightElements(["La", "K"]);
  nodes["spider-highlight-add"].onclick();
  assert.ok(nodes["spider-highlight-extra"].children[0].children[2].children.some(option => option.value === "K"));
  assert.equal(first.appearance.extraHighlights.length, 0);
  assert.equal(second.appearance.extraHighlights.length, 1);
  assert.ok(paints >= 2);
});
