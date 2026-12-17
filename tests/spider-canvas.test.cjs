const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("an unfinished legend gesture cannot change another plot after switching tabs", () => {
  const legend = {getBBox: () => ({height: 100}), setAttribute() {}};
  const svg = {style: {}, viewBox: {baseVal: {height: 600}}, getBoundingClientRect: () => ({width: 920, height: 600})};
  const chartNode = {setAttribute() {}, setPointerCapture() {}, querySelector: selector => selector === "svg" ? svg : legend};
  const context = {
    document: {getElementById: id => id === "spider-chart" ? chartNode : {}},
    LegendSelection: {setSelected() {}, selectPlot(plot, value) { plot.legendSelected = value; }},
    LegendGesture: class { constructor(event) { this.pointerId = event.pointerId; } update(event) { return {dx: event.clientX, dy: event.clientY, moved: true}; } },
    PlotCanvas: {sync() {}, zoom: (value, factor) => value * factor, resetScroll() {}}
  };
  vm.runInNewContext(fs.readFileSync("Script/SpiderCanvas.js", "utf8"), context);
  const makePlot = () => ({tool: "pointer", zoom: 1, appearance: {legendWidth: 90, legendSpacing: 1}, result: {}});
  const first = makePlot(), second = makePlot();
  let current = first, paints = 0, active = true;
  const canvas = new context.SpiderCanvas({getPlot: () => current, isActive: () => active, chart: () => "<svg/>", paint: () => paints++, syncLegendEditor() {}});
  canvas.bind();
  const target = {closest: selector => selector === "[data-spider-legend]" ? legend : null, getAttribute: () => null};
  const event = {button: 0, pointerId: 1, clientX: 20, clientY: 20, target, preventDefault() {}};
  chartNode.onpointerdown(event);
  current = second;
  chartNode.onpointerup(event);
  assert.equal(first.appearance.legendX, undefined);
  assert.equal(second.appearance.legendX, undefined);
  assert.equal(paints, 0);
  canvas.bind();
  canvas.canvasTools().zoom(1.25);
  assert.equal(second.zoom, 1.25);
  active = false;
  chartNode.onpointerdown(event);
  assert.equal(second.legendSelected, undefined);
});

test("keyboard users can select, move, resize and deselect the Spider legend", () => {
  const legend = {getBBox: () => ({height: 100}), setAttribute() {}};
  const svg = {style: {}, viewBox: {baseVal: {height: 700}}};
  const chartNode = {setAttribute() {}, querySelector: selector => selector === "svg" ? svg : legend};
  const context = {
    document: {getElementById: id => id === "spider-chart" ? chartNode : {}},
    LegendSelection: {setSelected() {}, selectPlot(plot, value) { plot.legendSelected = value; }},
    LegendGesture: {width: (width, dx, total) => width + dx / total, spacing: (spacing, dy, height) => spacing + dy / height},
    PlotCanvas: {sync() {}}
  };
  vm.runInNewContext(fs.readFileSync("Script/SpiderCanvas.js", "utf8"), context);
  const plot = {tool: "pointer", zoom: 1, appearance: {legendWidth: 80, legendSpacing: 1}, result: {}};
  let paints = 0;
  const canvas = new context.SpiderCanvas({getPlot: () => plot, isActive: () => true, chart: () => "<svg/>", paint: () => paints++, syncLegendEditor() {}});
  canvas.bind();
  const key = (key, shiftKey = false) => chartNode.onkeydown({key, shiftKey, target: chartNode, preventDefault() {}});
  key("l"); assert.equal(plot.legendSelected, true);
  key("ArrowRight"); assert.equal(plot.appearance.legendX, 102);
  key("ArrowDown", true); assert.equal(plot.appearance.legendSpacing, 1.1);
  assert.equal(paints, 2);
  key("Escape"); assert.equal(plot.legendSelected, false);
});
