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

test("shared text model preserves title and font values in each renderer's format", () => {
  const model = appearance();
  const settings = model.textModel({title: {text: "My title", size: 21, bold: false, italic: true}, font: {family: "DejaVu Sans", size: 12, bold: true, italic: false}});
  assert.deepEqual({...model.harkerTextSettings(settings)}, {title: "My title", title_size: 21, title_bold: false, title_italic: true, font: "DejaVu Sans", font_size: 12, font_bold: true, font_italic: false});
  assert.deepEqual({...model.spiderTextSettings(settings)}, {title: "My title", titleSize: 21, titleBold: false, titleItalic: true});
});

test("control reading preserves automatic titles and inherited Harker styles", () => {
  const model = appearance({title: {value: ""}, size: {value: "11"}, bold: {checked: true}, font: {value: "serif"}});
  const text = model.readTextControls({title: {text: "title", size: "size"}, font: {family: "font", bold: "bold"}});
  assert.deepEqual({...model.harkerTextSettings(text)}, {title: "", title_size: "11", font: "serif", font_bold: true});
  text.title.bold = false;
  assert.equal(model.harkerTextSettings(text).title_bold, false);
  assert.equal(model.harkerTextSettings(text).font_bold, true);
});
