const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("TAS groups samples, distinguishes repeated palette colors, and escapes legend labels", () => {
  const context = {};
  context.window = context;
  vm.runInNewContext(fs.readFileSync("Script/ClassificationStyle.js", "utf8"), context);
  const style = context.ClassificationStyle, settings = style.defaults();
  const samples = Array.from({length: 9}, (_, index) => ({index, name: `Sample ${index}`, row: {Group: `Group ${index}`}}));
  settings.legendColumn = "Group";
  settings.items["group:Group 0"] = {label: "<first>", color: "#123456", shape: "diamond"};
  const {groups, sampleStyles} = style.entries([...samples, {index: 10, name: "Other", row: {Group: "Group 0"}}], settings);
  assert.equal(groups.length, 9);
  assert.equal(sampleStyles.get(samples[0]).color, "#123456");
  assert.notEqual(groups[0].shape, groups[8].shape);
  assert.match(style.legend(groups, settings).svg, /&lt;first&gt;/);
  assert.equal(style.validate(settings), true);
  settings.legend = false;
  assert.equal(style.legend(groups, settings).height, 0);
  settings.items["group:Group 0"].color = 'red" onload="alert(1)';
  assert.equal(style.validate(settings), false);
});
