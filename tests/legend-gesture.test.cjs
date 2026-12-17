const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const context = {};
vm.runInNewContext(fs.readFileSync("Script/LegendSelection.js", "utf8"), context);

test("legend gesture ignores other pointers and distinguishes clicks from drags in screen pixels", () => {
  const gesture = new context.LegendGesture({pointerId: 1, clientX: 20, clientY: 30}, "width");
  assert.equal(gesture.update({pointerId: 2, clientX: 200, clientY: 300}), null);
  assert.equal(gesture.update({pointerId: 1, clientX: 21, clientY: 31}).moved, false);
  assert.equal(gesture.update({pointerId: 1, clientX: 24, clientY: 30}).moved, true);
  assert.equal(gesture.update({pointerId: 1, clientX: 20, clientY: 30}).moved, true);
  assert.equal(gesture.handle, "width");
});

test("legend width and spacing share limits and selection clears the selected item", () => {
  assert.equal(context.LegendGesture.width(0.8, 500, 1000), 1);
  assert.equal(context.LegendGesture.width(0.5, -500, 1000), 0.2);
  assert.equal(context.LegendGesture.spacing(1, 1000, 100), 3);
  assert.equal(context.LegendGesture.spacing(1, -1000, 100), 0.75);
  const plot = {legendItem: "2"};
  context.LegendSelection.selectPlot(plot, true, "legendItem", "");
  assert.equal(plot.legendItem, "2");
  context.LegendSelection.selectPlot(plot, false, "legendItem", "");
  assert.equal(plot.legendSelected, false);
  assert.equal(plot.legendItem, "");
});
