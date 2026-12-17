const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function appearance(nodes = {}) {
  const context = {document: {getElementById: id => nodes[id]}};
  context.window = context;
  vm.runInNewContext(fs.readFileSync("Script/PlotAppearance.js", "utf8"), context);
  return context.PlotAppearance;
}

test("axis model adapts shared directions and preserves family-specific axes", () => {
  const appearanceModel = appearance(), yAxes = {MgO: {label: "Magnesia", min: "0", max: "10", tick_size: "12"}};
  const model = appearanceModel.axisModel({axis: {width: 2, numberSize: 15}, ticks: {direction: "both", length: 8, width: 1},
    grid: {visible: false, color: "#123456", width: 0.7, style: "dashed"}, xAxis: {label: "Silica", min: "0", max: ""}, yAxes});
  const harker = appearanceModel.harkerAxisSettings(model), spider = appearanceModel.spiderAxisSettings(model);
  assert.deepEqual(JSON.parse(JSON.stringify(harker)), {axis_width: 2, ticks: "inout", tick_length: 8, tick_width: 1, grid: false, grid_color: "#123456", grid_width: 0.7, grid_style: "dashed", x_label: "Silica", x_min: "0", x_max: "", y_axes: yAxes});
  assert.deepEqual({...spider}, {axisWidth: 2, numberSize: 15, ticks: "both", tickLength: 8, tickWidth: 1, grid: false, gridColor: "#123456", gridWidth: 0.7, gridStyle: "dashed"});
  yAxes.MgO.label = "changed";
  assert.equal(harker.y_axes.MgO.label, "Magnesia");
});

test("control reader normalizes Harker's tick direction without altering numeric input", () => {
  const values = {"axis-width": "1.5", ticks: "inout", "tick-length": "0", "tick-width": "0.8", grid: false,
    "grid-color": "#dddddd", "grid-width": "0.7", "grid-style": "dotted", "x-label": "", "x-label-size": "11", "x-tick-size": "10", "x-min": "0", "x-max": ""};
  const nodes = Object.fromEntries(Object.entries(values).map(([key, value]) => [`harker-${key}`, key === "grid" ? {checked: value} : {value}]));
  const appearanceModel = appearance(nodes), model = appearanceModel.readAxisControls("harker", {xAxis: true});
  assert.equal(model.ticks.direction, "both");
  assert.equal(appearanceModel.harkerAxisSettings(model).ticks, "inout");
  assert.equal(appearanceModel.spiderAxisSettings(model).ticks, "both");
  assert.equal(model.ticks.length, "0");
  assert.equal(model.xAxis.min, "0");
  assert.equal(model.grid.visible, false);
});
