const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function preview() {
  const labels = [];
  const scales = [];
  const textPositions = [], translations = [];
  const markers = [];
  const context = new Proxy({fillText: (text, x, y) => { labels.push(text); textPositions.push({text, x, y}); }, arc: (x, y, radius) => markers.push({x, y, radius}), translate: (x, y) => translations.push({x, y}), measureText: text => ({width: text.length * 8}), scale: (...args) => scales.push(args)}, {get(target, property) { return target[property] || (() => {}); }, set(target, property, value) { target[property] = value; return true; }});
  const canvas = {getContext: () => context, toDataURL: () => "data:image/png;base64,preview"};
  const document = {createElement: () => canvas};
  const scope = vm.createContext({document});
  scope.window = scope;
  vm.runInContext(fs.readFileSync("Script/ChemicalIdentity.js", "utf8"), scope);
  vm.runInContext(fs.readFileSync("Script/HarkerData.js", "utf8"), scope);
  vm.runInContext(fs.readFileSync("Script/HarkerPreview.js", "utf8"), scope);
  return {render: scope.HarkerPreview.render, labels, scales, canvas, textPositions, translations, markers};
}

test("trace preview keeps ppm and oxide units and excludes invalid values", () => {
  const {render, labels} = preview();
  const payload = {trace: true, columns: ["Zr (ppm)", "Yb", "MgO"], x: "Zr (ppm)", ys: ["Yb", "MgO"], basis: "raw",
    rows: [{"Zr (ppm)": 100, Yb: 2, MgO: 5}, {"Zr (ppm)": 120, Yb: "<1", MgO: 6}], include_audit: true, settings: {}};
  const result = render(payload);
  assert.deepEqual(JSON.parse(JSON.stringify(result.diagnostics)), [{column: "Yb", plotted: 1, excluded: 1}, {column: "MgO", plotted: 2, excluded: 0}]);
  assert.ok(labels.includes("Zr (ppm)"));
  assert.ok(labels.includes("Yb (ppm)"));
  assert.ok(labels.includes("MgO (wt.%)"));
  assert.equal(result.audit.unit.Yb, "ppm");
  assert.equal(result.audit.samples[1].panels.Yb.plotted, false);
  payload.columns[0] = payload.x = "Zr (ppb)";
  assert.throws(() => render(payload), /must be in ppm/);
});

test("index preview draws server values including negative values and preserves the audit", () => {
  const {render, labels} = preview();
  const audit = {samples: [{index_calculation: {value: -5}}]};
  const result = render({columns: ["SiO2"], x: "Larsen Index", ys: ["SiO2"], basis: "raw",
    rows: [{SiO2: 50}, {SiO2: 60}], include_audit: true, settings: {}}, {values: [-5, null], audit});
  assert.equal(result.points.length, 1);
  assert.equal(result.points[0][4], -5);
  assert.equal(result.diagnostics[0].excluded, 1);
  assert.equal(result.audit, audit);
  assert.ok(labels.includes("Larsen Index"));
});

test("preview plots valid raw values with independent axes and legend", () => {
  const {render, labels, scales, canvas} = preview();
  const payload = {columns: ["SiO2", "MgO", "CaO", "Group", "Color", "Symbol"], x: "SiO2", ys: ["MgO", "CaO"], basis: "raw",
    rows: [{SiO2: 50, MgO: 10, CaO: "<1", Group: "Basalt", Color: 4, Symbol: 16},
      {SiO2: 55, MgO: -2, CaO: 5, Group: "Granite", Color: "#ff0000", Symbol: 0}],
    settings: {font_size: 10, title_size: 11, x_label_size: 10, x_tick_size: 10, axis_width: 0.8, symbol_size: 60,
      legend_column: "Group", title: "Custom title", x_label: "Silica", y_axes: {MgO: {label: "Magnesia"}}}};
  const result = render(payload);
  assert.deepEqual(JSON.parse(JSON.stringify(result.diagnostics)), [{column: "MgO", plotted: 1, excluded: 1}, {column: "CaO", plotted: 1, excluded: 1}]);
  assert.equal(result.points.length, 2);
  for (const label of ["Custom title", "Silica", "Magnesia", "Legend", "Basalt", "Granite"]) assert.ok(labels.includes(label));
  assert.equal(result.image, "data:image/png;base64,preview");
  assert.equal(canvas.width, 1640);
  assert.equal(canvas.height, 930);
  assert.deepEqual(scales[0], [2, 2]);
  assert.equal(result.legend_bounds.length, 4);
  payload.settings.y_axes.MgO = {min: 20, max: 10};
  assert.throws(() => render(payload), /minimum/);
});

test("axis labels leave space for wide tick numbers and large fonts", () => {
  const {render, textPositions, translations} = preview();
  render({columns: ["SiO2", "TiO2"], x: "SiO2", ys: ["TiO2"], basis: "raw",
    rows: [{SiO2: 30, TiO2: 0.05001}, {SiO2: 35, TiO2: 0.07001}],
    settings: {x_label: "X label", x_tick_size: 30, x_label_size: 25, y_axes: {TiO2: {label: "Y label", tick_size: 30, label_size: 25}}}});
  const yTicks = textPositions.filter(position => position.text.startsWith("0.0"));
  const leftmostTick = Math.min(...yTicks.map(position => position.x - position.text.length * 8));
  assert.ok(translations[0].x + 25 * 1.333 / 2 < leftmostTick);
  const xLabel = textPositions.find(position => position.text === "X label");
  const xTicks = textPositions.filter(position => ["30", "31", "32", "33", "34", "35"].includes(position.text));
  assert.ok(xTicks.length > 0);
  assert.ok(xLabel.y - 25 * 1.333 / 2 > xTicks[0].y + 30 * 1.333);
});

test("preview exposes separate editing regions for each axis and the title", () => {
  const {render} = preview();
  const result = render({columns: ["SiO2", "MgO", "CaO"], x: "SiO2", ys: ["MgO", "CaO"], basis: "raw",
    rows: [{SiO2: 50, MgO: 5, CaO: 8}], settings: {}});
  const regions = JSON.parse(JSON.stringify(result.edit_regions));
  assert.deepEqual(regions.map(region => [region.section, region.column || null]),
    [["title", null], ["y-axes", "MgO"], ["x-axis", null], ["panel", "MgO"], ["y-axes", "CaO"], ["x-axis", null], ["panel", "CaO"]]);
  for (const region of regions) assert.ok(region.bounds.every(Number.isFinite));
});

test("partial normalization preserves missing values and validates oxide sets", () => {
  const {render} = preview();
  const payload = {columns: ["SiO2", "MgO", "FeO", "Fe2O3"], rows: [
    {SiO2: 50, MgO: 10, FeO: 5, Fe2O3: 5}, {SiO2: 60, MgO: 10, FeO: "<0.1", Fe2O3: 5}],
    x: "SiO2", ys: ["MgO"], basis: "anhydrous", allow_partial_oxides: true,
    settings: {font_size: 10, title_size: 11, x_label_size: 10, x_tick_size: 10, axis_width: 0.8, symbol_size: 60, y_axes: {}}};
  let result = render(payload);
  assert.equal(result.incomplete_count, 1);
  assert.equal(result.diagnostics[0].plotted, 1);
  assert.ok(Math.abs(result.points[0][4] - 50 / 70 * 100) < 1e-10);
  payload.allow_incomplete_rows = true;
  result = render(payload);
  assert.equal(result.diagnostics[0].plotted, 2);
  assert.ok(Math.abs(result.points[1][4] - 60 / 75 * 100) < 1e-10);
  payload.allow_partial_oxides = false;
  assert.throws(() => render(payload), /Incomplete oxide set/);
  assert.equal(render({basis: "raw", x: "SiO2 ppm", ys: ["MgO"]}), null);
});

test("calculation audit uses preview values and identifies exclusions", () => {
  const {render} = preview();
  const payload = {columns: ["SiO2", "MgO", "FeO"], x: "SiO2", ys: ["MgO"], basis: "anhydrous",
    allow_partial_oxides: true, include_audit: true, settings: {},
    rows: [{SiO2: 50, MgO: 10, FeO: 5}, {SiO2: 60, MgO: 10, FeO: "<0.1"}]};
  let audit = render(payload).audit;
  assert.equal(audit.samples[0].component_sum, 65);
  assert.ok(Math.abs(audit.samples[0].normalized.SiO2 - 50 / 65 * 100) < 1e-10);
  assert.match(audit.samples[1].panels.MgO.reason, /FeO/);
  payload.allow_incomplete_rows = true;
  audit = render(payload).audit;
  assert.equal(audit.samples[1].panels.MgO.plotted, true);
  assert.equal(audit.samples[1].component_sum, 70);
});

test("published Kilauea analysis plots raw and rescaled oxide values", () => {
  const {render} = preview();
  const sample = {SiO2: 48.29, TiO2: 2.33, Al2O3: 11.48, Fe2O3: 1.59, FeO: 10.03,
    MnO: 0.18, MgO: 13.58, CaO: 9.85, Na2O: 1.90, K2O: 0.44, P2O5: 0.23};
  const payload = {columns: Object.keys(sample), rows: [sample], x: "SiO2", ys: ["MgO"], basis: "raw", include_audit: true, settings: {}};
  let panel = render(payload).audit.samples[0].panels.MgO;
  assert.equal(panel.x, 48.29);
  assert.equal(panel.y, 13.58);
  payload.basis = "anhydrous";
  panel = render(payload).audit.samples[0].panels.MgO;
  const total = Object.values(sample).reduce((sum, value) => sum + value, 0);
  assert.ok(Math.abs(panel.x - 100 * 48.29 / total) < 1e-10);
  assert.ok(Math.abs(panel.y - 100 * 13.58 / total) < 1e-10);
});

test("every major-oxide preset plots the selected x and y values", () => {
  const {render} = preview();
  const sample = {SiO2: 48.29, TiO2: 2.33, Al2O3: 11.48, MgO: 13.58, CaO: 9.85};
  for (const x of Object.keys(sample)) {
    const y = x === "SiO2" ? "MgO" : "SiO2";
    const result = render({columns: Object.keys(sample), rows: [sample], x, ys: [y], basis: "raw", include_audit: true, settings: {}});
    assert.equal(result.audit.samples[0].panels[y].x, sample[x]);
    assert.equal(result.audit.samples[0].panels[y].y, sample[y]);
  }
});

test("narrow legends use more rows and preserve every entry", () => {
  const {render, canvas, labels} = preview();
  const payload = {columns: ["SiO2", "MgO", "Group"], x: "SiO2", ys: ["MgO"], basis: "raw",
    rows: ["A", "B", "C", "D"].map((group, index) => ({SiO2: 50 + index, MgO: 5 + index, Group: group})),
    settings: {legend_column: "Group", legend_width: 1}};
  const wide = render(payload);
  const wideHeight = canvas.height;
  payload.settings.legend_width = 0.2;
  const narrow = render(payload);
  assert.ok(canvas.height > wideHeight);
  assert.ok(narrow.legend_bounds[2] < wide.legend_bounds[2]);
  for (const label of ["A", "B", "C", "D"]) assert.ok(labels.includes(label));
});

test("legend entries expose separate hit areas and edited labels", () => {
  const {render, labels} = preview();
  const result = render({columns: ["SiO2", "MgO", "Group"], x: "SiO2", ys: ["MgO"], basis: "raw",
    rows: [{SiO2: 50, MgO: 5, Group: "A"}, {SiO2: 55, MgO: 6, Group: "B"}],
    settings: {legend_column: "Group", legend_labels: {"1": "Renamed"}, legend_font_size: 16, legend_row_spacing: 1.5}});
  assert.equal(result.legend_items.length, 2);
  assert.equal(result.legend_items[1].label, "Renamed");
  assert.ok(labels.includes("Renamed"));
  assert.notDeepEqual(Array.from(result.legend_items[0].bounds), Array.from(result.legend_items[1].bounds));
});

test("legend symbols can be resized without changing plotted markers", () => {
  const {render, markers} = preview();
  render({columns: ["SiO2", "MgO", "Group"], x: "SiO2", ys: ["MgO"], basis: "raw",
    rows: [{SiO2: 50, MgO: 5, Group: "A"}, {SiO2: 55, MgO: 6, Group: "B"}],
    settings: {symbol_size: 25, legend_column: "Group", legend_symbol_size: 100, legend_item_styles: {"1": {symbol_size: 400}}}});
  assert.deepEqual(markers.map(marker => marker.radius), [3.25, 3.25, 6.5, 13]);
});

test("right alignment places the symbol after the Persian label", () => {
  const {render, markers, textPositions} = preview();
  const result = render({columns: ["SiO2", "MgO", "Group"], x: "SiO2", ys: ["MgO"], basis: "raw",
    rows: [{SiO2: 50, MgO: 5, Group: "سنگ بازالت"}], settings: {legend_column: "Group", legend_align: "right"}});
  const label = textPositions.find(position => position.text === "سنگ بازالت");
  assert.ok(label.x < markers.at(-1).x);
  assert.equal(result.legend_items[0].label, "سنگ بازالت");
});

test("selected sample labels appear on each valid panel", () => {
  const {render, labels} = preview();
  render({columns: ["SiO2", "MgO", "CaO"], x: "SiO2", ys: ["MgO", "CaO"], basis: "raw",
    rows: [{SiO2: 50, MgO: 5, CaO: 3}, {SiO2: 55, MgO: 6, CaO: 2}], settings: {sample_labels: {"0": "Rock-1"}}});
  assert.equal(labels.filter(label => label === "Rock-1").length, 2);
});
