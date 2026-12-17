const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function editor() {
  const classes = new Set(), nodes = {};
  for (const id of ["options-panel-plot", "plot-edit-message", "plot-editor-title", "plot-editor-all"]) nodes[id] = {hidden: false, textContent: ""};
  nodes["options-panel-plot"].classList = {add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name)};
  const button = {isConnected: true, focus() { document.activeElement = this; }, setAttribute(name, value) { this[name] = value; }};
  const spiderButton = {setAttribute(name, value) { this[name] = value; }};
  nodes["plot-editor-close"] = {focus() { document.activeElement = this; }};
  const document = {getElementById: id => nodes[id], activeElement: button, querySelectorAll: () => [button, spiderButton]};
  let active = null;
  const context = {document, PlotWorkspace: {activeFamily: () => active}, PlotExport: {init() {}}, addEventListener() {}};
  context.window = context;
  vm.runInNewContext(fs.readFileSync("Script/PlotEditor.js", "utf8"), context);
  return {editor: context.PlotEditor, nodes, button, spiderButton, document, activate: family => { active = family; }};
}

test("editor uses the active family's adapter for sections and specific controls", () => {
  const view = editor(), sections = [{id: "custom-section-data"}, {id: "custom-section-legend"}];
  let selected;
  view.nodes["custom-settings"] = {querySelectorAll: selector => { assert.equal(selector, ".custom-section"); return sections; }};
  view.activate({settingsEditor: () => ({containerId: "custom-settings", sectionSelector: ".custom-section", sectionPrefix: "custom-section-", titles: {legend: "Custom legend"}, selectSection: (...args) => { selected = args; }})});
  view.editor.open("legend", "sample");
  assert.equal(view.button["aria-expanded"], "true");
  assert.equal(view.spiderButton["aria-expanded"], "true");
  assert.equal(view.document.activeElement, view.nodes["plot-editor-close"]);
  assert.equal(view.nodes["plot-editor-title"].textContent, "Custom legend");
  assert.equal(view.nodes["plot-edit-message"].hidden, true);
  assert.equal(sections[0].hidden, true);
  assert.equal(sections[1].open, true);
  assert.deepEqual(selected, ["legend", "sample"]);
  view.editor.open();
  assert.equal(sections[0].hidden, false);
  assert.equal(sections[1].open, false);
});

test("an open editor follows family changes and handles unsupported or absent settings", () => {
  const view = editor(), section = {id: "other-section-data"};
  view.nodes["other-settings"] = {querySelectorAll: () => [section]};
  const family = {settingsEditor: () => ({containerId: "other-settings", sectionSelector: ".section", sectionPrefix: "other-section-"})};
  view.activate(family);
  view.editor.open("data");
  assert.equal(section.open, true);
  view.activate({settingsEditor: () => null});
  view.editor.syncActiveFamily();
  assert.match(view.nodes["plot-edit-message"].textContent, /not available/);
  assert.equal(view.nodes["plot-editor-all"].hidden, true);
  view.activate(null);
  view.editor.syncActiveFamily();
  assert.match(view.nodes["plot-edit-message"].textContent, /Choose a diagram/);
  view.activate(family);
  view.editor.syncActiveFamily();
  assert.equal(view.nodes["plot-edit-message"].hidden, true);
  assert.equal(section.open, false);
  view.editor.close();
  assert.equal(view.button["aria-expanded"], "false");
  assert.equal(view.spiderButton["aria-expanded"], "false");
});

test("closing the editor can restore focus to its opener", () => {
  const view = editor();
  view.editor.open();
  view.editor.open("legend");
  view.editor.close(true);
  assert.equal(view.document.activeElement, view.button);
  assert.equal(view.button["aria-expanded"], "false");
});

test("Escape closes the settings panel and restores focus", () => {
  const view = editor(), handlers = {};
  const panel = view.nodes["options-panel-plot"];
  const header = {addEventListener() {}};
  panel.querySelector = () => header;
  panel.addEventListener = (type, handler) => { handlers[type] = handler; };
  view.nodes["plot-editor-close"].addEventListener = () => {};
  view.nodes["plot-editor-all"].addEventListener = () => {};
  view.document.body = {appendChild() {}};
  view.editor.init();
  view.editor.open();
  let prevented = false, stopped = false;
  handlers.keydown({key: "Escape", preventDefault() { prevented = true; }, stopPropagation() { stopped = true; }});
  assert.equal(prevented, true);
  assert.equal(stopped, true);
  assert.equal(panel.classList.contains("is-editor-open"), false);
  assert.equal(view.document.activeElement, view.button);
});
