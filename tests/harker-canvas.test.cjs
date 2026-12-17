const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function canvas(family = {}) {
  const scope = vm.createContext({});
  scope.window = scope;
  vm.runInContext(fs.readFileSync("Script/HarkerCanvas.js", "utf8"), scope);
  return new scope.HarkerCanvas(family);
}

test("Harker canvas instances keep independent tools and cursors", () => {
  const first = canvas(), second = canvas();
  const image = {style: {}};
  first.tool = "pan";
  first.setCanvasCursor(image);
  assert.equal(image.style.cursor, "grab");
  assert.equal(second.tool, "pointer");
  second.tool = "lasso";
  second.setCanvasCursor(image);
  assert.equal(image.style.cursor, "crosshair");
});

test("panel hit regions are reconstructed for older saved plots", () => {
  const controller = canvas();
  const plot = {editRegions: [
    {section: "y-axes", column: "MgO", bounds: [0, 0.1, 0.2, 0.6]},
    {section: "x-axis", bounds: [0.2, 0.7, 0.5, 0.1]}
  ]};
  assert.deepEqual(JSON.parse(JSON.stringify(controller.panelRegions(plot))), [
    {section: "panel", column: "MgO", bounds: [0.2, 0.1, 0.5, 0.6]}
  ]);
  assert.equal(controller.plotWidth({zoom: 2, payload: {ys: ["MgO", "CaO"]}}), "min(200%, 1640px)");
});
