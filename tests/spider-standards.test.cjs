const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("Spider standards load independently and cover every menu action", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  const catalog = context.SpiderStandards;
  const actions = [...fs.readFileSync("index.html", "utf8").matchAll(/data-action="(spider:[^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(Object.keys(catalog.standards).sort(), actions.sort());
  assert.equal(new Set(actions).size, actions.length);
  assert.ok(catalog.standards[catalog.defaultStandard]);
  assert.ok(catalog.standards[catalog.meanStandard]);
  for (const [id, standard] of Object.entries(catalog.standards)) {
    assert.ok(standard.name && standard.tab && standard.filename && standard.values, id);
    if (id !== catalog.meanStandard) assert.ok(Object.keys(standard.values).length, id);
  }
});
