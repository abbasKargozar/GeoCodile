const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("resize handles change dimensions, enforce minimums and stop selection", () => {
  const listeners = new Map();
  const document = {
    readyState: "loading",
    addEventListener(name, handler) { listeners.set(name, handler); },
    removeEventListener(name) { listeners.delete(name); },
    createElement() { return {addEventListener(name, handler) { this[name] = handler; }}; }
  };
  const context = vm.createContext({document, GridSelection: class { cells = new Set(); }});
  context.window = context;
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "Script", "DatasetState.js"), "utf8"), context);
  for (const script of ["LogService", "LogView", "ImportService", "ProjectPersistence", "SheetOperations"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "Script", script + ".js"), "utf8"), context);
  context.ImportTables = {};
  context.SheetEdits = {};
  const source = fs.readFileSync(path.join(__dirname, "..", "Script", "AppCore.js"), "utf8")
    .replace(/\}\)\(\);\s*$/, "window.testResizeHandle = resizeHandle; })();");
  vm.runInContext(source, context);
  for (const [axis, start, move, expected] of [["column", 100, 10, 70], ["row", 100, 1, 24]]) {
    const sizes = [];
    const target = {getBoundingClientRect: () => ({width: 160, height: 30})};
    const handle = context.testResizeHandle(target, axis, size => sizes.push(size));
    let stopped = false;
    handle.pointerdown({button: 0, clientX: start, clientY: start, preventDefault() {}, stopPropagation() { stopped = true; }});
    listeners.get("pointermove")({clientX: move, clientY: move});
    assert.equal(sizes[0], expected);
    assert.equal(stopped, true);
    listeners.get("pointerup")();
    assert.equal(listeners.has("pointermove"), false);
  }
});
