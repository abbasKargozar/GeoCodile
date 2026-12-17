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

test("legend model preserves grouping, frame, layout and item styles across adapters", () => {
  const api = appearance();
  const model = api.legendModel({group: {visible: false, column: "Group"}, layout: {width: 60, align: "right", spacing: 1.5},
    font: {family: "serif", size: 12, symbolSize: 80, bold: true, italic: false},
    frame: {background: false, backgroundColor: "#abcdef", border: true, borderColor: "#123456", borderWidth: 2},
    items: {labels: {0: "Basalt"}, styles: {0: {font: "serif", size: 14, symbolSize: 100, bold: false}}}});
  const harker = api.harkerLegendSettings(model), spider = api.spiderLegendSettings(model);
  assert.equal(harker.legend_width, 0.6);
  assert.equal(harker.legend_background, false);
  assert.equal(harker.legend_item_styles[0].symbol_size, 100);
  assert.equal(spider.legend, false);
  assert.equal(spider.legendColumn, "Group");
  assert.equal(spider.legendWidth, 60);
  assert.equal(spider.legendLabels[0], "Basalt");
  assert.equal(spider.legendItemStyles[0].symbolSize, 100);
  assert.equal(api.harkerLegendItemStyles(harker.legend_item_styles)[0].symbolSize, 100);
  model.items.styles[0].size = 25;
  assert.equal(spider.legendItemStyles[0].size, 14);
});

test("partial legend updates do not reset grouping or item styles", () => {
  const api = appearance(), model = api.legendModel({font: {bold: false}});
  assert.deepEqual({...api.harkerLegendSettings(model)}, {legend_bold: false});
  assert.deepEqual({...api.spiderLegendSettings(model)}, {legendBold: false});
});

test("legend controls retain automatic grouping and hidden legend", () => {
  const values = {"": false, column: "", width: "90", background: true, "background-color": "#ffffff", border: false, "border-color": "#cccccc", "border-width": "1"};
  const nodes = Object.fromEntries(Object.entries(values).map(([key, value]) => [`spider-legend${key ? `-${key}` : ""}`, typeof value === "boolean" ? {checked: value} : {value}]));
  const api = appearance(nodes), settings = api.spiderLegendSettings(api.readLegendControls("spider"));
  assert.equal(settings.legend, false);
  assert.equal(settings.legendColumn, "");
  assert.equal(settings.legendWidth, 90);
  assert.equal(settings.legendBorder, false);
});
