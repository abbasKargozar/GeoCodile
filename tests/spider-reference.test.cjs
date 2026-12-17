const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

class Element {
  constructor() { this.children = []; this.value = ""; this.textContent = ""; this.hidden = false; }
  append(...children) { this.children.push(...children); }
  appendChild(child) { this.children.push(child); }
  replaceChildren() { this.children = []; this.textContent = ""; }
  setAttribute(name, value) { this[name] = value; }
}

test("dynamic reference controller follows the selected plot and its source", () => {
  const ids = ["mean-picker", "mean-count", "mean-search", "mean-select-all", "mean-clear", "mean-list",
    "mean-element-mode", "mean-custom-elements", "reference-mode", "reference-samples", "user-reference",
    "user-reference-list", "reference-description", "reference-source", "supplement-options", "mean-options",
    "highlight-start", "highlight-end"];
  const nodes = Object.fromEntries(ids.map(id => [`spider-${id}`, new Element()]));
  const context = {document: {getElementById: id => nodes[id], createElement: () => new Element()}};
  for (const file of ["SpiderStandards.js", "SpiderData.js", "SpiderReference.js"]) {
    vm.runInNewContext(fs.readFileSync(`Script/${file}`, "utf8"), context);
  }
  const source = {columns: ["Sample", "La", "Ce"], allRows: [{Sample: "First", La: 1}, {Sample: "Second", Ce: 2}]};
  const makePlot = () => ({standardId: context.SpiderStandards.meanStandard, columns: source.columns, provider: () => source,
    elementMode: "ree", customElements: null, referenceMode: "samples", userReference: {},
    referenceRowIndices: [], appearance: {highlightStart: "La", highlightEnd: "Ce"}});
  const first = makePlot(), second = makePlot();
  let current = first, draws = 0;
  const controller = new context.SpiderReferenceController({getPlot: () => current, draw: () => draws++});
  assert.match(controller.markup(), /spider-reference-mode/);
  controller.setup();
  nodes["spider-mean-list"].children[0].children[0].checked = true;
  nodes["spider-mean-list"].children[0].children[0].onchange();
  assert.deepEqual(Array.from(first.referenceRowIndices), [0]);
  current = second;
  controller.setup();
  nodes["spider-mean-select-all"].onclick();
  assert.deepEqual(Array.from(second.referenceRowIndices), [0, 1]);
  assert.deepEqual(Array.from(first.referenceRowIndices), [0]);
  source.sourceActive = false;
  controller.setup();
  assert.match(nodes["spider-mean-list"].textContent, /source dataset/);
  nodes["spider-mean-clear"].onclick();
  nodes["spider-mean-select-all"].onclick();
  assert.equal(second.referenceRowIndices.length, 0);
  assert.ok(draws >= 3);
});
