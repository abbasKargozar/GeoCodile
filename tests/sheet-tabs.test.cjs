const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// Run the real actions, uploads and tab click handlers with just the DOM nodes
// this interaction needs. Different row counts expose accidental overwrites.
function workspace(fetchError = null, withGrid = false) {
  const document = {};
  class Control {
    children = [];
    listeners = {};
    attributes = {};
    dataset = {};
    style = {};
    classList = {toggle() {}};
    set textContent(value) { this.text = value; this.children = []; }
    get textContent() { return this.text; }
    setAttribute(name, value) { this.attributes[name] = value; }
    addEventListener(name, listener) { this.listeners[name] = listener; }
    append(...items) { this.children.push(...items); }
    appendChild(item) { this.append(item); }
    prepend(...items) { this.children.unshift(...items); }
    replaceChildren(...items) { this.children = items; }
    querySelector(selector) { return selector === '[aria-pressed="true"]' ? this.children.find(child => child.attributes["aria-pressed"] === "true") : null; }
    get firstElementChild() { return this.children[0]; }
    focus() { document.activeElement = this; }
    select() {}
    remove() {}
    closest() { return null; }
    contains(element) { return element === this; }
    click() { this.listeners.click?.({target: this}); }
  }
  const strip = new Control(), open = new Control(), empty = new Control(), search = new Control();
  const form = new EventTarget(), dialog = new EventTarget(), summary = new Control();
  form.elements = {layout: {value: ""}, cancel: new EventTarget()};
  form.reset = () => { form.elements.layout.value = "merged"; };
  dialog.querySelector = selector => selector === "form" ? form : null;
  dialog.showModal = () => { assert.ok(!dialog.open); dialog.open = true; };
  dialog.close = () => { dialog.open = false; };
  const subsetForm = new EventTarget(), subsetDialog = new EventTarget(), tableName = new Control();
  const symbolDialog = new EventTarget(), symbolOptions = new Control(), symbolExtra = new Control(), symbolClose = new EventTarget();
  symbolDialog.querySelector = selector => selector === ".symbol-picker-close" ? symbolClose : null;
  symbolDialog.showModal = () => { symbolDialog.open = true; };
  symbolDialog.close = () => { symbolDialog.open = false; symbolDialog.dispatchEvent(new Event("close")); };
  const selectedOption = {}, visibleOption = {};
  subsetForm.elements = {tableName, cancel: new EventTarget()};
  subsetForm.querySelector = selector => selector.includes('"selected"') ? selectedOption : visibleOption;
  subsetDialog.querySelector = () => subsetForm;
  subsetDialog.showModal = () => { subsetDialog.open = true; };
  subsetDialog.close = () => { subsetDialog.open = false; };
  const logs = new Control();
  const grid = withGrid ? new Control() : null;
  const documentListeners = {};
  const nodes = {"sheet-dataset-tabs": strip, "sheet-empty-state": empty, "inp-grid-search": search,
    "viewport-logs": logs,
    "cnt-log-errors": new Control(), "cnt-log-warnings": new Control(), "cnt-log-calcs": new Control(), "badge-logs-alert": new Control(),
    "import-layout-dialog": dialog, "import-layout-summary": summary, "selection-table-dialog": subsetDialog,
    "symbol-picker-dialog": symbolDialog, "symbol-picker-options": symbolOptions, "symbol-picker-extra": symbolExtra,
    "datagrid-scroll-viewport": grid};
  const selected = () => strip.children.map(group => group.children[0]).find(tab => tab.attributes["aria-selected"] === "true");
  Object.assign(document, {
    readyState: "complete", body: new Control(), addEventListener(name, listener) { documentListeners[name] = listener; },
    createElement: () => new Control(), getElementById: id => nodes[id],
    querySelectorAll: () => [], querySelector: selector => ({
      '#sheet-dataset-tabs [aria-selected="true"]': selected(),
      '#sheet-empty-state [data-action="file:import-data"]': open
    })[selector]
  });
  const actions = {};
  let payload;
  const page = vm.createContext({
    document, AbortController, FormData: class { append() {} },
    fetch: async () => {
      if (fetchError) throw fetchError;
      return {ok: true, json: async () => payload};
    },
    setTimeout() {}, clearTimeout() {},
    addEventListener: (name, callback) => { actions[name] = callback; }
  });
  page.window = page;
  for (const script of ["SheetEdits", "SheetOperations", "GridSelection", "ImportTables", "ImportService", "ProjectPersistence", "SymbolLibrary", "DatasetState", "LogService", "LogView", "AppCore"]) {
    let source = fs.readFileSync(path.join(__dirname, "..", "Script", script + ".js"), "utf8");
    if (script === "AppCore") source = source.replace(/\}\)\(\);\s*$/, "window.testSubset = {openSelectionTableDialog, openSymbolPicker, openGridMenu, dispatchAppAction, addGridColumn, moveGridItem, buildProjectPayload, plotDataProvider, datasetAt(index) { return DATASETS[index]; }, Logger, setFilter(value) { gridSearchTerm = value; }, setView(rows, keys) { setVisibleRowIndices(rows); selectedCells.clear(); for (const key of keys) selectedCells.add(key); }, selectHeader(rows, targets) { setVisibleRowIndices(rows); gridSelection.setView(rows, APP_STATE.columns); for (const [index, target] of targets.entries()) gridSelection.select(target, {additive: index > 0}); }, state: APP_STATE}; })();");
    vm.runInContext(source, page);
  }
  actions["geocodile:action"]({detail: {action: "file:import-data"}});
  const input = document.body.children[0];
  function load(name, result) {
    payload = result;
    return input.listeners.change({target: {files: [{name, size: 12}]}});
  }
  return {page, strip, open, empty, search, document, nodes, selected, load, form, dialog, summary, logs, grid, documentListeners, subsetForm, subsetDialog, tableName, selectedOption, visibleOption, symbolDialog, symbolOptions, symbolExtra, testSubset: page.testSubset};
}

test("calculation results remain available as a table after log restore", () => {
  const {nodes, testSubset} = workspace();
  const stream = new nodes["cnt-log-calcs"].constructor();
  nodes["logs-console-stream"] = stream;
  const audit = {dataset: "Rocks", table: {columns: ["Sample", "SiO2"], rows: [{Sample: "A", SiO2: 50}]}};
  testSubset.Logger.log("CALC", "TAS", "Normalized", null, audit);
  const saved = testSubset.Logger.entries.slice();
  testSubset.Logger.clear();
  testSubset.Logger.restore(saved);
  const resultEntry = stream.children.at(-1);
  const tableDetails = resultEntry.children.find(child => child.children?.[0]?.textContent === "Normalized data snapshot (1 samples)");
  assert.ok(tableDetails);
  assert.equal(tableDetails.children[1].children[1].textContent, "Export table");
  assert.equal(tableDetails.children[1].children[2].textContent, "Add to Sheet");
  assert.equal(testSubset.Logger.entries.at(-1).audit.table.rows[0].SiO2, 50);
  tableDetails.children[1].children[2].click();
  assert.equal(testSubset.datasetAt(0).datasetName, "Rocks · TAS normalized");
  assert.equal(testSubset.state.rows[0].SiO2, 50);
});

test("project restores all sheets, active sheet and recorded logs", async () => {
  const {load, strip, testSubset} = workspace();
  const project = {datasets: [
    {datasetName: "A", columns: ["SiO2"], rows: [{SiO2: 50}], committed: true},
    {datasetName: "B", columns: ["MgO"], rows: [{MgO: 8}], committed: false}
  ], active_dataset: 1, plots: {active: -1, items: []},
  logs: [{level: "WARN", category: "READER", message: "Original warning", time: "original time"}]};
  await load("project.clutch", {file_kind: "clutch", project});
  assert.equal(strip.children.length, 2);
  assert.equal(testSubset.state.datasetName, "B");
  const saved = testSubset.buildProjectPayload();
  assert.equal(saved.datasets.length, 2);
  assert.equal(saved.active_dataset, 1);
  assert.ok(saved.logs.some(entry => entry.message === "Original warning" && entry.time === "original time"));
});

test("project import validates plot data before adding sheets and binds plots to imported sheets", async () => {
  const {page, load, strip, testSubset} = workspace();
  const calls = [];
  page.PlotWorkspace = {
    validateProject(plots, sources) { calls.push(["validate", plots, sources]); if (plots.version === 2) throw new Error("Unsupported plot version"); },
    restoreProject(plots, options) { calls.push(["restore", plots, options]); return plots.items.length; },
    saveProject(sourceIndex, count) { return {version: 1, active: null, items: [], sourceIndex: sourceIndex(testSubset.datasetAt(1)), count}; }
  };
  const sheet = name => ({datasetName: name, columns: ["La"], rows: [{La: 1}], committed: true});
  await load("first.clutch", {file_kind: "clutch", project: {datasets: [sheet("Existing")], plots: {version: 1, items: []}}});
  const plots = {version: 1, active: null, items: []};
  await load("second.clutch", {file_kind: "clutch", project: {datasets: [sheet("Imported")], plots}});
  assert.equal(strip.children.length, 2);
  const options = calls.filter(call => call[0] === "restore")[1][2];
  assert.equal(options.sources.length, 1);
  assert.equal(options.sources[0], testSubset.datasetAt(1));
  assert.equal(options.providerFor(options.sources[0])().name, "Imported");
  assert.equal(testSubset.buildProjectPayload().plots.sourceIndex, 1);
  await load("future.clutch", {file_kind: "clutch", project: {datasets: [sheet("Rejected")], plots: {version: 2, items: []}}});
  assert.equal(strip.children.length, 2);
  assert.ok(testSubset.Logger.entries.some(entry => entry.level === "ERROR" && entry.message.includes("Unsupported plot version")));
});

test("plot data providers stay bound to their source sheet and visible rows", async () => {
  const {load, strip, testSubset} = workspace();
  const project = {datasets: [
    {datasetName: "A", columns: ["SiO2"], rows: [{SiO2: 50}, {SiO2: 60}], committed: true},
    {datasetName: "B", columns: ["MgO"], rows: [{MgO: 8}], committed: false}
  ], active_dataset: 0, plots: {active: -1, items: []}};
  await load("project.clutch", {file_kind: "clutch", project});
  const sourceA = testSubset.datasetAt(0), sourceB = testSubset.datasetAt(1);
  const providerA = testSubset.plotDataProvider(sourceA), providerB = testSubset.plotDataProvider(sourceB);
  testSubset.setView([1], []);
  const snapshotA = providerA();
  assert.equal(snapshotA.sourceActive, true);
  assert.equal(snapshotA.rows[0].SiO2, 60);
  assert.equal(snapshotA.isCurrent(), true);
  testSubset.setView([0], []);
  assert.equal(snapshotA.isCurrent(), false);
  strip.children[1].children[0].click();
  testSubset.setView([0], []);
  const inactiveA = providerA(), activeB = providerB();
  assert.equal(inactiveA.name, "A");
  assert.equal(inactiveA.sourceActive, false);
  assert.equal(inactiveA.sourceMissing, false);
  assert.equal(inactiveA.rows.length, 0);
  assert.equal(inactiveA.allRows.length, 0);
  assert.equal(inactiveA.columns.includes("MgO"), false);
  assert.equal(inactiveA.committed, true);
  assert.equal(inactiveA.selectSamples([0]), false);
  assert.equal(activeB.name, "B");
  assert.equal(activeB.rows[0].MgO, 8);
  assert.equal(activeB.committed, false);
  assert.equal(snapshotA.isCurrent(), false);
  strip.children[0].children[1].click();
  const closedA = providerA();
  assert.equal(closedA.sourceMissing, true);
  assert.equal(closedA.sourceActive, false);
  assert.equal(closedA.rows.length, 0);
  assert.equal(closedA.columns.length, 0);
  assert.equal(providerB().rows[0].MgO, 8);
});

test("returning to the same sheet or filter does not revive an old plot snapshot", async () => {
  const {load, strip, testSubset} = workspace();
  await load("project.clutch", {file_kind: "clutch", project: {datasets: [
    {datasetName: "A", columns: ["SiO2"], rows: [{SiO2: 50}, {SiO2: 60}], committed: true},
    {datasetName: "B", columns: ["MgO"], rows: [{MgO: 8}], committed: true}
  ], active_dataset: 0, plots: {active: -1, items: []}}});
  const provider = testSubset.plotDataProvider(testSubset.datasetAt(0));
  testSubset.setView([0], []);
  const beforeFilter = provider();
  testSubset.setView([1], []);
  testSubset.setView([0], []);
  assert.equal(beforeFilter.isCurrent(), false);
  assert.equal(beforeFilter.isViewCurrent(), false);
  const beforeSwitch = provider();
  strip.children[1].children[0].click();
  strip.children[0].children[0].click();
  testSubset.setView([0], []);
  assert.equal(beforeSwitch.isCurrent(), false);
  assert.equal(beforeSwitch.isViewCurrent(), false);
  assert.equal(provider().isCurrent(), true);
});

test("add legend and custom columns, rows and reorder them with undo", async () => {
  const {load, testSubset} = workspace();
  await load("source.xlsx", {columns: ["Sample", "Fe"], data: [{Sample: "A", Fe: 1}, {Sample: "B", Fe: 2}]});
  const {state, dispatchAppAction, addGridColumn, moveGridItem} = testSubset;
  dispatchAppAction("sheet:add-legend");
  assert.deepEqual(Array.from(state.columns), ["Sample", "Fe", "Legend"]);
  assert.equal(state.rows[0].Legend, null);
  addGridColumn("Group");
  addGridColumn("group");
  assert.deepEqual(Array.from(state.columns), ["Sample", "Fe", "Legend", "Group"]);
  dispatchAppAction("sheet:add-row");
  assert.equal(state.rows.length, 3);
  moveGridItem("row", 0, 1);
  assert.deepEqual(Array.from(state.rows, row => row.Sample), ["B", "A", null]);
  moveGridItem("column", 3, 0);
  assert.deepEqual(Array.from(state.columns), ["Group", "Sample", "Fe", "Legend"]);
  dispatchAppAction("edit:undo");
  dispatchAppAction("edit:undo");
  assert.deepEqual(Array.from(state.columns), ["Sample", "Fe", "Legend", "Group"]);
  assert.deepEqual(Array.from(state.rows, row => row.Sample), ["A", "B", null]);
  state.committed = true;
  moveGridItem("row", 0, 1);
  addGridColumn("Blocked");
  assert.deepEqual(Array.from(state.rows, row => row.Sample), ["A", "B", null]);
  assert.equal(state.columns.includes("Blocked"), false);
});

test("project retains logs beyond the visible console limit", async () => {
  const first = workspace();
  for (let index = 0; index < 510; index++) first.testSubset.Logger.log("INFO", "TEST", `entry ${index}`);
  const saved = first.testSubset.buildProjectPayload().logs;
  const second = workspace();
  second.testSubset.Logger.restore(saved);
  assert.ok(second.testSubset.Logger.entries.some(entry => entry.message === "entry 0"));
  assert.ok(second.testSubset.Logger.entries.some(entry => entry.message === "entry 509"));
});

test("log counters and alert badge track, restore and clear recorded events", () => {
  const {nodes, testSubset} = workspace();
  const logger = testSubset.Logger;
  logger.log("WARN", "TEST", "warning");
  assert.equal(nodes["badge-logs-alert"].textContent, "1");
  assert.equal(nodes["badge-logs-alert"].hidden, false);
  logger.log("ERROR", "TEST", "error");
  logger.log("CALC", "HARKER", "calculation");
  assert.equal(nodes["cnt-log-warnings"].textContent, "1");
  assert.equal(nodes["cnt-log-errors"].textContent, "1");
  assert.equal(nodes["cnt-log-calcs"].textContent, "1");
  assert.equal(nodes["badge-logs-alert"].textContent, "2");
  assert.equal(nodes["badge-logs-alert"].hidden, false);
  const entries = logger.entries.slice();
  logger.clear();
  assert.equal(nodes["cnt-log-calcs"].textContent, "0");
  assert.equal(nodes["badge-logs-alert"].hidden, true);
  logger.restore(entries);
  assert.equal(nodes["cnt-log-calcs"].textContent, "1");
  assert.equal(nodes["badge-logs-alert"].textContent, "2");
});

test("resolving a plot error removes only that log entry", () => {
  const {nodes, testSubset} = workspace();
  const logger = testSubset.Logger;
  const recovered = logger.log("ERROR", "HARKER", "Confirm the dataset");
  const unrelated = logger.log("ERROR", "HARKER", "Another plot failed");
  logger.log("WARN", "TEST", "Other warning");
  logger.resolve([recovered]);
  assert.equal(nodes["cnt-log-errors"].textContent, "1");
  assert.equal(logger.entries.includes(recovered), false);
  assert.equal(logger.entries.includes(unrelated), true);
  assert.equal(nodes["cnt-log-warnings"].textContent, "1");
  assert.equal(nodes["badge-logs-alert"].textContent, "2");
  logger.resolve([unrelated]);
  assert.equal(nodes["badge-logs-alert"].textContent, "1");
  assert.equal(nodes["badge-logs-alert"].hidden, false);
});

test("choose letters and Roman numerals without overwriting numbered symbols", async () => {
  const {load, testSubset, symbolOptions, symbolExtra} = workspace();
  await load("samples.xls", {columns: ["Symbol"], data: [{Symbol: 1}]});
  const openPicker = () => testSubset.openSymbolPicker(0, "Symbol", testSubset.state.rows[0]);
  const choose = label => symbolOptions.children.find(child => child.attributes["aria-label"] === label).click();
  openPicker();
  choose("Uppercase");
  choose("upper Z");
  assert.equal(testSubset.state.rows[0].Symbol, "text:upper:Z");
  testSubset.dispatchAppAction("edit:undo");
  assert.equal(testSubset.state.rows[0].Symbol, 1);
  openPicker();
  choose("Lowercase");
  choose("lower a");
  assert.equal(testSubset.state.rows[0].Symbol, "text:lower:a");
  openPicker();
  choose("Numbers");
  const numberControls = symbolExtra.children[1];
  numberControls.children[0].value = "49";
  numberControls.children[2].click();
  assert.equal(testSubset.state.rows[0].Symbol, "text:roman:XLIX");
  openPicker();
  choose("Numbers");
  choose("number 1");
  assert.equal(testSubset.state.rows[0].Symbol, "text:number:1");
  openPicker();
  choose("GeoCodile logo");
  assert.equal(testSubset.state.rows[0].Symbol, "geocodile-logo");
});

test("symbol picker preserves imported zero and supports undo and redo", async () => {
  const {load, testSubset, symbolDialog, symbolOptions} = workspace();
  await load("samples.xls", {columns: ["Sample", "Symbol"], data: [{Sample: "A", Symbol: 0}]});
  assert.equal(testSubset.state.rows[0].Symbol, 0);
  testSubset.openSymbolPicker(0, "Symbol", testSubset.state.rows[0]);
  assert.equal(symbolDialog.open, true);
  assert.equal(symbolOptions.children[0].attributes["aria-pressed"], "true");
  symbolOptions.children[1].click();
  assert.equal(testSubset.state.rows[0].Symbol, 1);
  testSubset.dispatchAppAction("edit:undo");
  assert.equal(testSubset.state.rows[0].Symbol, 0);
  testSubset.dispatchAppAction("edit:redo");
  assert.equal(testSubset.state.rows[0].Symbol, 1);
});

test("letter and number previews inherit the sample color", async () => {
  const {load, testSubset, symbolOptions} = workspace();
  await load("samples.xls", {columns: ["Symbol", "Color"], data: [{Symbol: 1, Color: "#ca1234"}]});
  testSubset.openSymbolPicker(0, "Symbol", testSubset.state.rows[0]);
  symbolOptions.children.find(child => child.attributes["aria-label"] === "Uppercase").click();
  assert.equal(symbolOptions.children[0].style.color, "#ca1234");
});

test("GCDkit numeric Colour values color symbol previews without replacing the code", async () => {
  const {load, symbolOptions, testSubset} = workspace();
  await load("samples.xlsx", {columns: ["Symbol", "Colour"], data: [{Symbol: 17, Colour: 4}]});
  const row = testSubset.state.rows[0];
  testSubset.openSymbolPicker(0, "Symbol", row);
  assert.equal(symbolOptions.children[0].style.color, "#0000ff");
  assert.equal(row.Colour, 4);
});

test("a failed upload opens the error log", async () => {
  const {load, logs} = workspace(new Error("Failed to fetch"));
  await load("samples.xls", null);
  assert.equal(logs.hidden, false);
});

test("create an independent named table from a filtered selection", async () => {
  const {strip, selected, load, search, subsetForm, subsetDialog, tableName, selectedOption, testSubset} = workspace();
  await load("source.xlsx", {columns: ["Sample", "Fe"], data: [{Sample: "A", Fe: 1}, {Sample: "B", Fe: 2}, {Sample: "C", Fe: 3}]});
  testSubset.setView([0, 2], ["0:Fe", "2:Sample"]);
  testSubset.setFilter("sample filter");
  testSubset.openSelectionTableDialog();
  assert.equal(subsetDialog.open, true);
  assert.equal(selectedOption.checked, true);
  tableName.value = "Filtered result";
  subsetForm.dispatchEvent(new Event("submit", {cancelable: true}));
  assert.equal(subsetDialog.open, false);
  assert.equal(selected().textContent, "Filtered result");
  assert.equal(selected().title, "2 rows × 2 columns");
  assert.equal(JSON.stringify(testSubset.state.rows), JSON.stringify([{Sample: null, Fe: 1}, {Sample: "C", Fe: null}]));
  testSubset.state.rows[1].Sample = "changed";
  strip.children[0].children[0].click();
  assert.equal(testSubset.state.rows[2].Sample, "C");
  assert.equal(search.value, "sample filter");
});

test("sidebar and context menu open table creation with the current selection", async () => {
  const {load, document, nodes, subsetDialog, subsetForm, selectedOption, testSubset} = workspace();
  await load("source.xlsx", {columns: ["Sample"], data: [{Sample: "A"}]});
  testSubset.setView([0], ["0:Sample"]);
  testSubset.dispatchAppAction("sheet:selection-table");
  assert.equal(subsetDialog.open, true);
  subsetForm.elements.cancel.dispatchEvent(new Event("click"));
  assert.equal(subsetDialog.open, false);
  nodes["geochem-dataframe"] = document.createElement("table");
  const cell = {dataset: {cellKey: "0:Sample"}};
  const target = {closest(selector) { return selector === "td[data-cell-key]" ? cell : null; }};
  testSubset.openGridMenu({target, clientX: 1, clientY: 1, preventDefault() {}});
  const menu = document.body.children.at(-1);
  assert.equal(menu.children[0].textContent, "New table from selection");
  menu.children[0].click();
  assert.equal(subsetDialog.open, true);
  assert.equal(selectedOption.checked, true);
});

test("Delete removes selected headers, preserves hidden rows and supports undo and redo", async () => {
  const {load, grid, documentListeners, testSubset} = workspace(null, true);
  await load("source.xlsx", {columns: ["Sample", "Fe", "Cu"], data: [
    {Sample: "A", Fe: 1, Cu: 10}, {Sample: "hidden", Fe: 2, Cu: 20}, {Sample: "C", Fe: 3, Cu: 30}
  ]});
  const pressDelete = () => {
    let prevented = false;
    documentListeners.keydown({target: grid, key: "Delete", preventDefault() { prevented = true; }});
    assert.equal(prevented, true);
  };
  testSubset.selectHeader([0, 2], [{kind: "row", row: 0}, {kind: "row", row: 2}]);
  pressDelete();
  assert.deepEqual(Array.from(testSubset.state.rows, row => row.Sample), ["hidden"]);
  testSubset.dispatchAppAction("edit:undo");
  assert.deepEqual(Array.from(testSubset.state.rows, row => row.Sample), ["A", "hidden", "C"]);
  testSubset.dispatchAppAction("edit:redo");
  assert.deepEqual(Array.from(testSubset.state.rows, row => row.Sample), ["hidden"]);
  testSubset.dispatchAppAction("edit:undo");
  testSubset.selectHeader([0, 2], [{kind: "column", column: "Fe"}, {kind: "column", column: "Cu"}]);
  pressDelete();
  assert.deepEqual(Array.from(testSubset.state.columns), ["Sample"]);
  assert.equal(testSubset.state.rows[1].Fe, undefined);
  testSubset.dispatchAppAction("edit:undo");
  assert.equal(testSubset.state.rows[1].Fe, 2);
  assert.equal(testSubset.state.rows[1].Cu, 20);
});

test("Delete keeps cell edits and mixed selections safe", async () => {
  const {load, grid, documentListeners, testSubset} = workspace(null, true);
  await load("source.xlsx", {columns: ["Sample", "Fe"], data: [{Sample: "A", Fe: 1}, {Sample: "B", Fe: 2}]});
  const pressDelete = target => documentListeners.keydown({target, key: "Delete", preventDefault() {}});
  testSubset.selectHeader([0, 1], [{kind: "cell", row: 0, column: "Fe"}]);
  pressDelete(grid);
  assert.equal(testSubset.state.rows.length, 2);
  assert.equal(testSubset.state.rows[0].Fe, null);
  testSubset.dispatchAppAction("edit:undo");
  testSubset.selectHeader([0, 1], [{kind: "cell", row: 1, column: "Fe"}, {kind: "row", row: 0}]);
  pressDelete(grid);
  assert.deepEqual(Array.from(testSubset.state.rows, row => row.Sample), ["B"]);
  testSubset.dispatchAppAction("edit:undo");
  testSubset.selectHeader([0, 1], [{kind: "row", row: 0}]);
  testSubset.state.committed = true;
  pressDelete(grid);
  assert.equal(testSubset.state.rows.length, 2);
  testSubset.state.committed = false;
  pressDelete({isContentEditable: true});
  assert.equal(testSubset.state.rows.length, 2);
  testSubset.selectHeader([0, 1], [
    {kind: "row", row: 0}, {kind: "cell", row: 1, column: "Fe"}, {kind: "column", column: "Sample"}
  ]);
  pressDelete(grid);
  assert.deepEqual(Array.from(testSubset.state.columns), ["Fe"]);
});

test("closing sheets preserves survivors and moves focus to a useful control", async () => {
  const {strip, open, empty, search, document, selected, load} = workspace();
  function close(name) {
    const button = strip.children.map(group => group.children[1]).find(button => button.attributes["aria-label"] === "Close " + name);
    assert.ok(button, "missing close button for " + name);
    button.click();
  }
  for (const [index, name] of ["A", "B", "C", "D"].entries()) {
    await load(name, {columns: ["Sample"], data: Array.from({length: index + 1}, () => ({Sample: name}))});
  }
  strip.children[1].children[0].click();
  assert.equal(selected().textContent, "B");
  search.value = "keep my filter";
  close("A");
  assert.equal(selected().textContent, "B");
  assert.equal(search.value, "keep my filter");
  assert.equal(document.activeElement, selected());
  close("B");
  assert.equal(selected().textContent, "C");
  assert.equal(selected().title, "3 rows × 1 columns");
  strip.children[1].children[0].click();
  close("D");
  assert.equal(selected().textContent, "C");
  assert.equal(document.activeElement, selected());
  assert.equal(empty.hidden, true);
  close("C");
  assert.equal(strip.children.length, 0);
  assert.equal(empty.hidden, false);
  assert.equal(document.activeElement, open);
});

test("a PDF can join pages side by side through the import dialog", async () => {
  const {load, form, dialog, selected, testSubset} = workspace();
  const pending = load("samples.pdf", {file_kind: "pdf", columns: ["name", "Fe"], data: [{name: "A", Fe: 1}],
    metadata: {additional_tables: [{columns: ["Cu"], data: [{Cu: 2}]}]}});
  await new Promise(setImmediate);
  assert.equal(dialog.open, true);
  form.elements.layout.value = "side-by-side";
  form.dispatchEvent(new Event("submit", {cancelable: true}));
  await pending;
  assert.equal(selected().title, "1 rows × 3 columns");
  assert.deepEqual(JSON.parse(JSON.stringify(testSubset.state.rows)), [{name: "A", Fe: 1, Cu: 2}]);
});

test("a workbook waits for a choice, can open named tabs, and defaults back to one merged sheet", async () => {
  const {strip, selected, load, form, dialog, summary} = workspace();
  const workbook = {file_kind: "spreadsheet", columns: ["Sample", "Fe"], data: [{Sample: "A", Fe: 3}],
    metadata: {source_sheet: "Rocks", additional_tables: [
      {columns: ["Cu", "Sample"], data: [{Sample: "B", Cu: 9}], metadata: {source_sheet: "Water"}}
    ]}};
  const begin = async name => {
    const done = load(name, workbook);
    await new Promise(setImmediate);
    assert.equal(dialog.open, true);
    assert.ok(summary.textContent.includes(name));
    assert.equal(form.elements.layout.value, "merged");
    return {done};
  };
  const labels = () => strip.children.map(group => group.children[0].textContent);
  const submit = () => form.dispatchEvent(new Event("submit", {cancelable: true}));
  const split = await begin("first.xlsx");
  assert.deepEqual(labels(), []);
  form.elements.layout.value = "separate";
  submit();
  await split.done;
  assert.deepEqual(labels(), ["first.xlsx · Rocks", "first.xlsx · Water"]);
  const joined = await begin("second.xlsx");
  submit();
  await joined.done;
  assert.equal(selected().title, "2 rows × 3 columns");
  assert.equal(selected().textContent, "second.xlsx");
  const existing = labels();
  for (const target of ["button", "escape"]) {
    const cancelled = await begin("cancel.xlsx");
    if (target === "button") form.elements.cancel.dispatchEvent(new Event("click"));
    else dialog.dispatchEvent(new Event("cancel", {cancelable: true}));
    await cancelled.done;
    assert.deepEqual(labels(), existing);
  }
  const stale = await begin("stale.xlsx");
  await load("single.xlsx", {columns: ["Sample"], data: [{Sample: "Z"}]});
  await stale.done;
  assert.equal(dialog.open, false);
  assert.deepEqual(labels(), [...existing, "single.xlsx"]);
});
