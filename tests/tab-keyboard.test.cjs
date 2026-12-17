const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("arrow and Home/End keys activate and focus tabs including after a rerender", () => {
  let handler, focused, selected = 0;
  const list = {querySelectorAll: () => tabs, querySelector: () => tabs[selected]};
  const tabs = [0, 1, 2].map(index => ({closest: () => list, click() { selected = index; }, focus() { focused = index; }}));
  const document = {addEventListener: (type, callback) => { if (type === "keydown") handler = callback; }};
  vm.runInNewContext(fs.readFileSync("Script/TabKeyboard.js", "utf8"), {document});
  const press = (index, key) => { let prevented = false; handler({key, target: {closest: () => tabs[index]}, preventDefault() { prevented = true; }}); return prevented; };
  assert.equal(press(2, "ArrowRight"), true); assert.equal(selected, 0); assert.equal(focused, 0);
  press(0, "End"); assert.equal(selected, 2); assert.equal(focused, 2);
  press(2, "Home"); assert.equal(selected, 0); assert.equal(focused, 0);
});
