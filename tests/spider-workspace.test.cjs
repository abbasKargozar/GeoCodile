const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const {spawnSync} = require("node:child_process");

test("Spider opens in a plot tab, updates while typing and restores its chart after switching", async () => {
  class Element {
    constructor() { this.children = []; this.listeners = {}; this.hidden = false; this.value = ""; this.innerHTML = ""; this.classList = {toggle() {}}; }
    append(...elements) { this.children.push(...elements); }
    appendChild(element) { this.children.push(element); }
    replaceChildren() { this.children = []; this.innerHTML = ""; }
    setAttribute(name, value) { this[name] = value; }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    querySelector() { return null; }
  }
  const ids = ["harker-settings", "legend-toolbar", "panel-toolbar", "plot-empty-placeholder", "plot-canvas-mount-1", "plot-render-stage", "spider-settings", "spider-toolbar", "spider-unit", "spider-chart", "spider-status", "spider-export", "spider-draw", "spider-title-input", "spider-line-width", "spider-marker-size", "spider-legend", "spider-open-settings", "spider-pointer", "spider-pan", "spider-zoom-in", "spider-zoom-out", "spider-reset"];
  ids.push(...["axis-width", "number-size", "title-size", "title-bold", "title-italic", "ticks", "tick-length", "tick-width", "grid", "grid-color", "grid-width", "grid-style"].map(name => `spider-${name}`));
  ids.push(...["connect-gaps", "fill", "fill-opacity", "highlight", "highlight-start", "highlight-end", "highlight-color", "highlight-opacity", "open-title", "section-style"].map(name => `spider-${name}`));
  ids.push("spider-legend-column");
  ids.push("spider-reference-line", "spider-reference-description", "spider-reference-source", "spider-supplement-options", "spider-use-supplement", "spider-highlight-add", "spider-highlight-extra");
  ids.push("spider-mean-options", "spider-mean-use-selection", "spider-mean-picker", "spider-mean-count", "spider-mean-search", "spider-mean-select-all", "spider-mean-clear", "spider-mean-list", "spider-mean-element-mode", "spider-mean-custom-elements");
  ids.push("spider-reference-mode", "spider-reference-samples", "spider-user-reference", "spider-user-reference-list");
  ids.push(...["width", "item", "label", "font", "size", "symbol-size", "align", "bold", "italic"].map(name => `spider-legend-${name}`), "spider-section-legend");
  ids.push(...["background", "background-color", "border", "border-color", "border-width"].map(name => `spider-legend-${name}`));
  const nodes = Object.fromEntries(ids.map(id => [id, new Element()]));
  const tools = new Element(), exports = new Element(), strip = new Element();
  nodes["plot-tabs-strip"] = strip;
  nodes["badge-plot-count"] = new Element();
  let suspended = 0, selectedHarker = 0;
  const context = {
    setTimeout, clearTimeout,
    document: {getElementById: id => nodes[id], createElement: () => new Element(), querySelector: selector => selector === ".canvas-tool-group" ? tools : exports},
    HarkerPlot: {suspend: () => suspended++, renderTabs: () => { strip.replaceChildren(); context.SpiderPlot.renderTab(strip); }, activateLast: () => { selectedHarker++; return true; }}
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync("Script/PlotAppearance.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/PlotTabs.js", "utf8"), context);
  context.PlotWorkspace.register("harker", {renderTab() {}, count: () => 0, deactivate: context.HarkerPlot.suspend, activateLast: context.HarkerPlot.activateLast});
  vm.runInNewContext(fs.readFileSync("Script/LegendSelection.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderReference.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSettings.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderCanvas.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderPlot.js", "utf8"), context);
  assert.equal(context.SpiderPlot instanceof context.PlotFamily, true);
  const source = {}, data = {name: "Rocks", columns: ["La", "Rb", "Group", "K", "K2O"], rows: [{La: 0.237, Rb: 2, Group: "Basalt", K: 1000, K2O: 0.4}], committed: false, sourceActive: true};
  context.SpiderPlot.open(() => data, source);
  assert.match(nodes["spider-status"].textContent, /Confirm the dataset/);
  data.committed = true;
  context.SpiderPlot.retryFailed(source);
  assert.equal(context.SpiderPlot.count(), 1);
  assert.match(nodes["plot-canvas-mount-1"].innerHTML, /spider-workspace/);
  assert.match(nodes["spider-chart"].innerHTML, /<svg/);
  let exportDialogOpened = false;
  context.PlotEditor = {openExport: () => { exportDialogOpened = true; }, close() {}};
  nodes["spider-export"].onclick();
  assert.equal(exportDialogOpened, true);
  let exportRequest, downloaded;
  context.PlotExport = {exportSvg: async (svg, settings, filename) => { exportRequest = {svg, settings}; downloaded = `${filename}.${settings.format}`; }};
  await context.SpiderPlot.exportPlot({format: "pdf", dpi: 300, output_size: null});
  assert.match(exportRequest.svg, /<svg/);
  assert.equal(exportRequest.settings.format, "pdf");
  assert.match(downloaded, /\.pdf$/);
  const chartNode = nodes["spider-chart"], previousQuery = chartNode.querySelector;
  const legend = {classList: {toggle() {}}, getBBox: () => ({height: 140}), setAttribute(name, value) { this[name] = value; }};
  const svg = {style: {}, viewBox: {baseVal: {height: 600}}, getBoundingClientRect: () => ({width: 920, height: 600})};
  chartNode.querySelector = selector => selector === "svg" ? svg : selector === "[data-spider-legend]" ? legend : null;
  chartNode.setPointerCapture = () => {};
  const legendTarget = (handle = null, item = "0") => ({closest: selector => selector === "[data-spider-legend]" ? legend : item === null ? null : {getAttribute: () => item}, getAttribute: () => handle});
  const pointer = (x, y, target = legendTarget(), pointerId = 1) => ({button: 0, pointerId, clientX: x, clientY: y, target, preventDefault() {}});
  let openedSection = null;
  context.PlotEditor.open = section => { openedSection = section; };
  chartNode.onpointerdown(pointer(10, 10));
  chartNode.onpointerup(pointer(11, 10));
  assert.equal(openedSection, "legend");
  assert.equal(context.SpiderPlot.current.legendItem, "0");
  const previousX = context.SpiderPlot.current.appearance.legendX;
  chartNode.onpointerdown(pointer(10, 10, legendTarget(null, null)));
  chartNode.onpointermove(pointer(40, 10, legendTarget(null, null), 2));
  chartNode.onpointerup(pointer(40, 10, legendTarget(null, null), 2));
  assert.equal(context.SpiderPlot.current.appearance.legendX, previousX);
  chartNode.onpointermove(pointer(30, 10));
  chartNode.onpointerup(pointer(30, 10));
  assert.equal(context.SpiderPlot.current.appearance.legendX, 66);
  chartNode.onpointerdown(pointer(10, 10, legendTarget("width", null)));
  chartNode.onpointermove(pointer(56, 10));
  chartNode.onpointerup(pointer(56, 10));
  assert.equal(context.SpiderPlot.current.appearance.legendWidth, 95);
  chartNode.onpointerdown(pointer(10, 10, legendTarget("height", null)));
  chartNode.onpointermove(pointer(10, 80));
  chartNode.onpointerup(pointer(10, 80));
  assert.equal(context.SpiderPlot.current.appearance.legendSpacing, 1.5);
  chartNode.onpointerdown(pointer(10, 10, legendTarget(null, null)));
  chartNode.onpointermove(pointer(60, 10));
  chartNode.onpointercancel(pointer(60, 10));
  assert.equal(context.SpiderPlot.current.appearance.legendX, 66);
  chartNode.querySelector = previousQuery;
  assert.equal(strip.children[0].children[0].textContent, "REE — Rocks");
  assert.equal(exports.hidden, true);
  assert.ok(nodes["spider-legend-item"].children.some(option => option.value === "0"));
  assert.ok(nodes["spider-legend-column"].children.some(option => option.value === "Group"));
  nodes["spider-legend-column"].value = "Group";
  nodes["spider-legend-column"].onchange();
  assert.match(nodes["spider-chart"].innerHTML, />Basalt<\/text>/);
  nodes["spider-legend-item"].onchange({target: {value: "0"}});
  nodes["spider-legend-label"].value = "Edited basalt";
  nodes["spider-legend-label"].oninput();
  assert.match(nodes["spider-chart"].innerHTML, />Edited basalt<\/text>/);
  nodes["spider-legend-background-color"].value = "#f1e2d3";
  nodes["spider-legend-background-color"].onchange();
  nodes["spider-legend-border"].checked = false;
  nodes["spider-legend-border"].onchange();
  assert.match(nodes["spider-chart"].innerHTML, /fill="#f1e2d3" stroke="none"/);
  data.sourceActive = false;
  nodes["spider-title-input"].value = "Updated title";
  nodes["spider-title-input"].oninput();
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.match(nodes["spider-chart"].innerHTML, /Updated title/);
  nodes["spider-ticks"].value = "both";
  nodes["spider-tick-length"].value = "12";
  nodes["spider-grid"].checked = false;
  nodes["spider-grid"].onchange();
  assert.equal(context.SpiderPlot.current.appearance.ticks, "both");
  assert.equal(context.SpiderPlot.current.appearance.tickLength, 12);
  assert.equal(context.SpiderPlot.current.appearance.grid, false);
  assert.doesNotMatch(nodes["spider-chart"].innerHTML, /stroke="#dddddd"/);
  assert.doesNotMatch(nodes["spider-status"].textContent, /Return to this plot/);
  data.sourceActive = true;
  context.SpiderPlot.deactivate();
  nodes["spider-chart"].innerHTML = "";
  strip.children[0].children[0].listeners.click();
  assert.match(nodes["spider-chart"].innerHTML, /<svg/);
  assert.equal(nodes["spider-legend-column"].value, "Group");
  nodes["spider-highlight-add"].onclick();
  assert.equal(nodes["spider-highlight-extra"].children.length, 1);
  assert.match(nodes["spider-chart"].innerHTML, /fill="#a8d8ff"/);
  nodes["spider-highlight-extra"].children[0].children[0].children[1].onclick();
  assert.equal(nodes["spider-highlight-extra"].children.length, 0);
  context.SpiderPlot.open(() => data, source, "spider:ree-mcdonough-sun-1995");
  assert.equal(context.SpiderPlot.count(), 2);
  assert.equal(strip.children[1].children[0].textContent, "REE CI (1995) — Rocks");
  assert.match(nodes["spider-reference-source"].textContent, /McDonough & Sun \(1995\)/);
  context.SpiderPlot.open(() => data, source, "spider:ree-boynton-1984");
  assert.equal(context.SpiderPlot.count(), 3);
  assert.equal(strip.children[2].children[0].textContent, "REE Boynton (1984) — Rocks");
  assert.match(nodes["spider-reference-description"].textContent, /volatile-free chondrite/);
  assert.match(nodes["spider-reference-source"].textContent, /Boynton \(1984\)/);
  assert.match(nodes["spider-chart"].innerHTML, /REE \/ volatile-free chondrite — Boynton \(1984\)/);
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:ree-nakamura-1974");
  assert.equal(strip.children[2].children[0].textContent, "REE Nakamura (1974) — Rocks");
  assert.equal(nodes["spider-supplement-options"].hidden, false);
  assert.equal(nodes["spider-use-supplement"].checked, false);
  assert.match(nodes["spider-status"].textContent, /No reference values for: Pr, Tb, Ho, Tm/);
  nodes["spider-use-supplement"].checked = true;
  nodes["spider-use-supplement"].onchange();
  assert.match(nodes["spider-reference-source"].textContent, /Haskin et al\. \(1968\)/);
  assert.match(nodes["spider-chart"].innerHTML, /Pr, Tb, Ho and Tm: Haskin et al\. \(1968\)/);
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  assert.equal(nodes["spider-supplement-options"].hidden, true);
  context.SpiderPlot.open(() => data, source, "spider:ree-evensen-1978");
  assert.equal(context.SpiderPlot.count(), 3);
  assert.equal(strip.children[2].children[0].textContent, "REE Evensen (1978) — Rocks");
  assert.match(nodes["spider-reference-description"].textContent, /CI chondrite/);
  assert.match(nodes["spider-reference-source"].textContent, /Evensen et al\. \(1978\)/);
  assert.match(nodes["spider-reference-source"].textContent, /Table 3.*Tb uses 0\.03745 ppm.*prints 0\.3745 ppm/);
  assert.match(nodes["spider-reference-source"].textContent, /0\.1531 × 0\.2446 = 0\.03744826 ppm.*Boynton \(1984\), Table 3\.3/);
  assert.match(nodes["spider-chart"].innerHTML, /REE \/ CI chondrite — Evensen et al\. \(1978\)/);
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:ree-taylor-mclennan-1985");
  assert.equal(context.SpiderPlot.count(), 3);
  assert.equal(strip.children[2].children[0].textContent, "REE Taylor & McLennan (1985) — Rocks");
  assert.match(nodes["spider-reference-description"].textContent, /volatile-free chondrite/);
  assert.match(nodes["spider-reference-source"].textContent, /Taylor & McLennan \(1985\)/);
  assert.match(nodes["spider-chart"].innerHTML, /REE \/ volatile-free chondrite — Taylor &amp; McLennan \(1985\)/);
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:ree-anders-grevesse-1989");
  assert.equal(context.SpiderPlot.count(), 3);
  assert.equal(strip.children[2].children[0].textContent, "REE Anders & Grevesse (1989) — Rocks");
  assert.match(nodes["spider-reference-description"].textContent, /CI chondrite/);
  assert.match(nodes["spider-reference-source"].textContent, /Anders & Grevesse \(1989\)/);
  assert.match(nodes["spider-chart"].innerHTML, /REE \/ CI chondrite — Anders &amp; Grevesse \(1989\)/);
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:ree-palme-oneill-2014");
  assert.equal(context.SpiderPlot.count(), 3);
  assert.equal(strip.children[2].children[0].textContent, "REE Palme & O'Neill (2014) — Rocks");
  assert.match(nodes["spider-reference-description"].textContent, /CI chondrite/);
  assert.match(nodes["spider-reference-source"].textContent, /Palme & O'Neill \(2014\)/);
  assert.match(nodes["spider-chart"].innerHTML, /REE \/ CI chondrite — Palme &amp; O&apos;Neill \(2014\)/);
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:pm-sun-mcdonough-1989");
  assert.equal(strip.children[2].children[0].textContent, "Primitive Mantle — Rocks");
  assert.match(nodes["spider-reference-description"].textContent, /primitive mantle/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ primitive mantle — Sun &amp; McDonough \(1989\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "K"));
  assert.equal(nodes["spider-highlight-start"].value, "Cs");
  nodes["spider-highlight-add"].onclick();
  assert.equal(nodes["spider-highlight-extra"].children[0].children[2].value, "Cs");
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  assert.equal(nodes["spider-highlight-start"].value, "La");
  assert.ok(!nodes["spider-highlight-start"].children.some(option => option.value === "K"));
  context.SpiderPlot.open(() => data, source, "spider:pyrolite-mcdonough-sun-1995");
  assert.equal(strip.children[2].children[0].textContent, "Pyrolite (1995) — Rocks");
  assert.match(nodes["spider-reference-description"].textContent, /primitive mantle \/ pyrolite/);
  assert.match(nodes["spider-reference-source"].textContent, /McDonough & Sun \(1995\)/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ primitive mantle \/ pyrolite — McDonough &amp; Sun \(1995\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "K"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:pm-palme-oneill-2014");
  assert.equal(strip.children[2].children[0].textContent, "Primitive Mantle Palme & O'Neill (2014) — Rocks");
  assert.match(nodes["spider-reference-description"].textContent, /primitive mantle/);
  assert.match(nodes["spider-reference-source"].textContent, /Palme & O'Neill \(2014\)/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ primitive mantle — Palme &amp; O&apos;Neill \(2014\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "K"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:dm-workman-hart-2005");
  assert.equal(strip.children[2].children[0].textContent, "DMM Workman & Hart (2005) — Rocks");
  assert.match(nodes["spider-reference-description"].textContent, /depleted MORB mantle/);
  assert.match(nodes["spider-reference-source"].textContent, /Workman & Hart \(2005\)/);
  assert.match(nodes["spider-reference-source"].textContent, /0\.006 wt% K2O.*conversion does not imply additional measurement precision/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ depleted MORB mantle — Workman &amp; Hart \(2005\)/);
  assert.match(nodes["spider-status"].textContent, /No reference values for: Tm/);
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:dm-salters-stracke-2004");
  assert.equal(strip.children[2].children[0].textContent, "DMM Salters & Stracke (2004) — Rocks");
  assert.match(nodes["spider-reference-description"].textContent, /depleted mantle/);
  assert.match(nodes["spider-reference-source"].textContent, /Salters & Stracke \(2004\), Table 6/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ depleted mantle — Salters &amp; Stracke \(2004\)/);
  assert.doesNotMatch(nodes["spider-status"].textContent, /No reference values for: Tm/);
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:nmorb-sun-mcdonough-1989");
  assert.equal(strip.children[2].children[0].textContent, "N-MORB (1989) — Rocks");
  assert.match(nodes["spider-reference-description"].textContent, /N-MORB/);
  assert.match(nodes["spider-reference-source"].textContent, /Sun & McDonough \(1989\), Table 1/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ N-MORB — Sun &amp; McDonough \(1989\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "K"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:emorb-sun-mcdonough-1989");
  assert.equal(strip.children[2].children[0].textContent, "E-MORB (1989) — Rocks");
  assert.match(nodes["spider-reference-description"].textContent, /E-MORB/);
  assert.match(nodes["spider-reference-source"].textContent, /Sun & McDonough \(1989\), Table 1/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ E-MORB — Sun &amp; McDonough \(1989\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "K"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:oib-sun-mcdonough-1989");
  assert.equal(strip.children[2].children[0].textContent, "OIB (1989) — Rocks");
  assert.match(nodes["spider-reference-description"].textContent, /OIB/);
  assert.match(nodes["spider-reference-source"].textContent, /Sun & McDonough \(1989\), Table 1/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ OIB — Sun &amp; McDonough \(1989\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "K"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:morb-pearce-1983");
  assert.equal(strip.children[2].children[0].textContent, "MORB Pearce (1983) — Rocks");
  assert.match(nodes["spider-reference-description"].textContent, /oxide reference values and unitless oxide columns use wt%/);
  assert.match(nodes["spider-reference-description"].textContent, /oxide values, including zero, take priority.*Zero values cannot be plotted/);
  assert.match(nodes["spider-reference-source"].textContent, /Pearce \(1983\).*USGS Open-File Report 88-9/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ MORB — Pearce \(1983\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "K2O"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:org-pearce-1984");
  assert.equal(strip.children[2].children[0].textContent, "ORG Pearce et al. (1984) — Rocks");
  assert.match(nodes["spider-reference-description"].textContent, /ocean ridge granite \(ORG\).*Elemental K converted/);
  assert.match(nodes["spider-reference-source"].textContent, /Pearce et al\. \(1984\), Table 3.*Yb uses 8 ppm/);
  assert.match(nodes["spider-reference-source"].textContent, /3\.4 × 0\.25\^\(0\.4 − 1\).*7\.81 ppm/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ ocean ridge granite \(ORG\) — Pearce et al\. \(1984\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "K2O"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:chondrite-multi-thompson-1982");
  assert.equal(strip.children[2].children[0].textContent, "Chondrite Thompson (1982) — Rocks");
  assert.match(nodes["spider-reference-source"].textContent, /Thompson \(1982\).*Appendix 1.*0\.328 ppm/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ chondrite — Thompson \(1982\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "Ba"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  for (const year of [2003, 2014]) {
    context.SpiderPlot.open(() => data, source, `spider:crust-rudnick-gao-${year}-ucc`);
    assert.equal(strip.children[2].children[0].textContent, `UCC Rudnick & Gao (${year}) — Rocks`);
    assert.match(nodes["spider-reference-source"].textContent, new RegExp(`Rudnick & Gao \\(${year}\\), Table 3`));
    assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ upper continental crust \(UCC\)/);
    strip.children[2].children[1].listeners.click();
    assert.equal(context.SpiderPlot.count(), 2);
  }
  context.SpiderPlot.open(() => data, source, "spider:crust-rudnick-gao-2003-mcc");
  assert.equal(strip.children[2].children[0].textContent, "MCC Rudnick & Gao (2003) — Rocks");
  assert.match(nodes["spider-reference-source"].textContent, /Rudnick & Gao \(2003\), Table 5/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ middle continental crust \(MCC\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "La"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:crust-rudnick-gao-2003-lcc");
  assert.equal(strip.children[2].children[0].textContent, "LCC Rudnick & Gao (2003) — Rocks");
  assert.match(nodes["spider-reference-source"].textContent, /Rudnick & Gao \(2003\), Table 8/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ lower continental crust \(LCC\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "La"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:crust-rudnick-gao-2003-bcc");
  assert.equal(strip.children[2].children[0].textContent, "BCC Rudnick & Gao (2003) — Rocks");
  assert.match(nodes["spider-reference-source"].textContent, /Rudnick & Gao \(2003\), Table 11/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ bulk continental crust \(BCC\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "La"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  for (const [layer, label] of [["ucc", "UCC"], ["lcc", "Lower crust"], ["bcc", "Bulk crust"]]) {
    context.SpiderPlot.open(() => data, source, `spider:crust-taylor-mclennan-1995-${layer}`);
    assert.equal(strip.children[2].children[0].textContent, `${label} Taylor & McLennan (1995) — Rocks`);
    assert.match(nodes["spider-reference-source"].textContent, /Taylor & McLennan \(1995\), Table 3.*1985/);
    assert.match(nodes["spider-chart"].innerHTML, /Taylor &amp; McLennan \(1995\)/);
    strip.children[2].children[1].listeners.click();
    assert.equal(context.SpiderPlot.count(), 2);
  }
  context.SpiderPlot.open(() => data, source, "spider:crust-wedepohl-1995");
  assert.equal(strip.children[2].children[0].textContent, "Continental crust Wedepohl (1995) — Rocks");
  assert.match(nodes["spider-reference-source"].textContent, /Wedepohl \(1995\), Table 2.*western European/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ continental crust \(Wedepohl\) — Wedepohl \(1995\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "La"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:sed-paas-taylor-mclennan85");
  assert.equal(strip.children[2].children[0].textContent, "PAAS Taylor & McLennan (1985) — Rocks");
  assert.match(nodes["spider-reference-source"].textContent, /Table 2\.9.*Cs is 15 ppm.*1989/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ post-Archean Australian shale \(PAAS\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "Y"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:sed-paas-pourmand-2012");
  assert.equal(strip.children[2].children[0].textContent, "PAAS Pourmand et al. (2012) — Rocks");
  assert.match(nodes["spider-reference-source"].textContent, /Table 6.*1\.053/);
  assert.match(nodes["spider-chart"].innerHTML, /REE \+ Y \/ post-Archean Australian shale \(PAAS\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "Y"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:sed-nasc-gromet-1984");
  assert.equal(strip.children[2].children[0].textContent, "NASC Gromet et al. (1984) — Rocks");
  assert.match(nodes["spider-reference-source"].textContent, /Table 3, column 12.*undried/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ North American shale composite \(NASC\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "La"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:sed-es-haskin-1966");
  assert.equal(strip.children[2].children[0].textContent, "ES Haskin & Haskin (1966) — Rocks");
  assert.match(nodes["spider-reference-source"].textContent, /Haskin & Haskin \(1966\), Table 1.*Dy was not reported/);
  assert.match(nodes["spider-chart"].innerHTML, /REE \+ Y \/ European shale composite \(ES\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "Y"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:sed-ucc-mclennan-2001");
  assert.equal(strip.children[2].children[0].textContent, "UCC McLennan (2001) — Rocks");
  assert.match(nodes["spider-reference-source"].textContent, /Table 5.*1985/);
  assert.match(nodes["spider-chart"].innerHTML, /Multi-element \/ upper continental crust \(UCC\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "Sc"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:sed-seawater-alibo-nozak-1999");
  assert.equal(strip.children[2].children[0].textContent, "Seawater Alibo & Nozaki (1999) — Rocks");
  assert.match(nodes["spider-reference-source"].textContent, /Table 1.*5 m.*pmol\/kg/);
  assert.match(nodes["spider-chart"].innerHTML, /REE \+ Y \/ surface seawater \(5 m\)/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "Y"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  data.columns.push("Ni", "Pd (ppb)");
  data.rows[0].Ni = 10500;
  data.rows[0]["Pd (ppb)"] = 545;
  context.SpiderPlot.open(() => data, source, "spider:pge-naldrett-duke-1980");
  assert.equal(strip.children[2].children[0].textContent, "PGE Naldrett & Duke (1980) — Rocks");
  assert.match(nodes["spider-reference-source"].textContent, /Naldrett & Duke \(1980\), Table 2.*McDonough & Sun \(1995\)/);
  assert.match(nodes["spider-chart"].innerHTML, /Ni-PGE-Au-Cu \/ CI chondrite/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "Pd"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:pge-barnes-1985-mantle");
  assert.equal(strip.children[2].children[0].textContent, "PGE mantle Barnes et al. (1988) — Rocks");
  assert.match(nodes["spider-reference-source"].textContent, /Table 1.*1985.*1988/);
  assert.match(nodes["spider-chart"].innerHTML, /Ni-PGE-Au-Cu \/ estimated mantle/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "Pd"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  context.SpiderPlot.open(() => data, source, "spider:pge-mcdonough-sun-1995");
  assert.equal(strip.children[2].children[0].textContent, "PGE CI McDonough & Sun (1995) — Rocks");
  assert.match(nodes["spider-reference-source"].textContent, /Table 2.*PGE and Au/);
  assert.match(nodes["spider-chart"].innerHTML, /Ni-PGE-Au-Cu \/ CI chondrite/);
  assert.ok(nodes["spider-highlight-start"].children.some(option => option.value === "Rh"));
  strip.children[2].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 2);
  data.columns.splice(-2);
  strip.children[0].children[0].listeners.click();
  assert.match(nodes["spider-chart"].innerHTML, /Updated title/);
  assert.match(nodes["spider-reference-source"].textContent, /Sun & McDonough \(1989\)/);
  strip.children[1].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 1);
  assert.equal(suspended, 74);
  strip.children[0].children[1].listeners.click();
  assert.equal(context.SpiderPlot.count(), 0);
  assert.equal(selectedHarker, 1);
  data.columns = ["Sample", "La", "K"];
  data.rows = [{Sample: "First", La: 2, K: 3}, {Sample: "Second", La: 6, K: 9}];
  data.allRows = data.rows;
  context.SpiderPlot.open(() => data, source, "spider:norm-sample-mean");
  assert.equal(nodes["spider-mean-list"].children.length, 2);
  assert.equal(nodes["spider-chart"].children.at(-1).className, "spider-mean-empty");
  const firstCheckbox = nodes["spider-mean-list"].children[0].children[0];
  firstCheckbox.checked = true;
  firstCheckbox.onchange();
  assert.match(nodes["spider-chart"].innerHTML, /<svg/);
  assert.equal(nodes["spider-mean-count"].textContent, "1 selected");
  nodes["spider-highlight-add"].onclick();
  assert.ok(!nodes["spider-highlight-extra"].children[0].children[2].children.some(option => option.value === "K"));
  nodes["spider-mean-element-mode"].value = "custom";
  nodes["spider-mean-element-mode"].onchange();
  assert.ok(nodes["spider-highlight-extra"].children[0].children[2].children.some(option => option.value === "K"));
  assert.equal(nodes["spider-mean-custom-elements"].hidden, false);
  const elementLabels = nodes["spider-mean-custom-elements"].children;
  const potassiumCheckbox = elementLabels.find(label => label.children[1].textContent === "K").children[0];
  potassiumCheckbox.checked = false;
  potassiumCheckbox.onchange();
  const elementCheckbox = elementLabels.find(label => label.children[1].textContent === "La").children[0];
  elementCheckbox.checked = false;
  elementCheckbox.onchange();
  assert.match(nodes["spider-status"].textContent, /Choose at least one available custom element/);
  elementCheckbox.checked = true;
  elementCheckbox.onchange();
  assert.match(nodes["spider-chart"].innerHTML, /<svg/);
  nodes["spider-mean-search"].value = "Second";
  nodes["spider-mean-search"].oninput();
  assert.equal(nodes["spider-mean-list"].children.length, 1);
  assert.match(nodes["spider-mean-list"].children[0].children[1].textContent, /Second/);
  nodes["spider-mean-select-all"].onclick();
  assert.equal(nodes["spider-mean-count"].textContent, "2 selected");
  nodes["spider-mean-clear"].onclick();
  assert.equal(nodes["spider-mean-count"].textContent, "0 selected");
  nodes["spider-reference-mode"].value = "manual";
  nodes["spider-reference-mode"].onchange();
  assert.equal(nodes["spider-reference-samples"].hidden, true);
  assert.equal(nodes["spider-user-reference"].hidden, false);
  assert.match(nodes["spider-status"].textContent, /Enter at least one positive reference/);
  const manualRow = nodes["spider-user-reference-list"].children[0];
  manualRow.children[1].value = "1000";
  manualRow.children[1].oninput();
  manualRow.children[2].value = "ppb";
  manualRow.children[2].onchange();
  assert.match(nodes["spider-chart"].innerHTML, /user-defined reference/);
  nodes["spider-reference-mode"].value = "samples";
  nodes["spider-reference-mode"].onchange();
  nodes["spider-reference-mode"].value = "manual";
  nodes["spider-reference-mode"].onchange();
  assert.equal(nodes["spider-user-reference-list"].children[0].children[1].value, "1000");
  assert.equal(nodes["spider-user-reference-list"].children[0].children[2].value, "ppb");
});

test("McDonough and Sun CI PGE normalizes table 2 in mixed units", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const row = {"Ni (ppm)": 10500, "Os (ppb)": 490, "Ir (ppb)": 455, "Ru (ppb)": 710, "Rh (ppb)": 130, "Pt (ppb)": 1010, "Pd (ppb)": 550, "Au (ppb)": 140, "Cu (ppm)": 120};
  const result = context.SpiderData.prepare({columns: Object.keys(row), rows: [row]}, "ppm", "spider:pge-mcdonough-sun-1995");
  assert.equal(result.referenceMissing.length, 0);
  assert.equal(result.samples[0].values.length, 9);
  for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
  assert.match(context.SpiderSVG.chart(result), /CI chondrite.*McDonough &amp; Sun \(1995\)/);
  const other = context.SpiderData.prepare({columns: ["Rh (ppb)"], rows: [{"Rh (ppb)": 130}]}, "ppm", "spider:pge-naldrett-duke-1980");
  assert.ok(Math.abs(other.samples[0].values.filter(value => value !== null)[0] - 0.65) < 1e-12);
});

test("Barnes mantle PGE normalizes table 1 estimates in mixed units", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const row = {"Ni (ppm)": 2000, "Os (ppb)": 4.2, "Ir (ppb)": 4.4, "Ru (ppb)": 5.6, "Rh (ppb)": 1.6, "Pt (ppb)": 8.3, "Pd (ppb)": 4.4, "Au (ppb)": 1.2, "Cu (ppm)": 28};
  const result = context.SpiderData.prepare({columns: Object.keys(row), rows: [row]}, "ppm", "spider:pge-barnes-1985-mantle");
  assert.match(result.standard.sourceNote, /mantle fragments row.*Sun \(1982\).*separate estimated mantle row/);
  assert.equal(result.standard.values.Ni, 0.2 * 10000);
  assert.equal(result.standard.values.Cu, 0.0028 * 10000);
  assert.equal(result.referenceMissing.length, 0);
  assert.equal(result.samples[0].values.length, 9);
  for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
  assert.match(context.SpiderSVG.chart(result), /estimated mantle.*Barnes et al\. \(1988\)/);
  const chondrite = context.SpiderData.prepare({columns: ["Pd (ppb)"], rows: [{"Pd (ppb)": 4.4}]}, "ppm", "spider:pge-naldrett-duke-1980");
  assert.ok(Math.abs(chondrite.samples[0].values.filter(value => value !== null)[0] - 4.4 / 545) < 1e-12);
});

test("Naldrett PGE pattern normalizes mixed units and states the combined references", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const row = {"Ni (ppm)": 10500, "Os (ppb)": 514, "Ir (ppb)": 540, "Ru (ppb)": 690, "Rh (ppb)": 200, "Pt (ppb)": 1020, "Pd (ppb)": 545, "Au (ppb)": 152, "Cu (ppm)": 120};
  const result = context.SpiderData.prepare({columns: Object.keys(row), rows: [row]}, "ppm", "spider:pge-naldrett-duke-1980");
  assert.match(result.standard.sourceNote, /Naldrett & Duke \(1980\), Table 2.*p\. 1419/);
  assert.match(result.standard.sourceNote, /Ni and Cu: McDonough & Sun \(1995\), Table 2/);
  assert.equal(result.standard.doi, "10.1126/science.208.4451.1417");
  assert.equal(result.referenceMissing.length, 0);
  assert.equal(result.samples[0].values.length, 9);
  for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
  const svg = context.SpiderSVG.chart(result);
  assert.match(svg, /Naldrett &amp; Duke \(1980\).*McDonough &amp; Sun \(1995\)/);
  assert.match(svg, />Ni<.*>Os<.*>Ir<.*>Ru<.*>Rh<.*>Pt<.*>Pd<.*>Au<.*>Cu</);
});

test("Alibo and Nozaki seawater converts 5 m pmol per kg to mass units", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {La: [7.29, 138.90547], Ce: [5.55, 140.116], Pr: [1.27, 140.90766], Nd: [6.64, 144.242], Sm: [1.49, 150.36], Eu: [0.42, 151.964], Gd: [2.09, 157.25], Tb: [0.39, 158.92535], Dy: [2.54, 162.5], Y: [71.4, 88.90584], Ho: [0.69, 164.93033], Er: [2.07, 167.259], Tm: [0.31, 168.93422], Yb: [1.75, 173.045], Lu: [0.27, 174.9668]};
  const standard = "spider:sed-seawater-alibo-nozak-1999";
  for (const [unit, multiplier] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, [amount, mass]]) => [name, amount * mass * 1e-9 * multiplier]));
    const result = context.SpiderData.prepare({columns: Object.keys(row), rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    assert.equal(result.samples[0].values.length, 15);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /surface seawater \(5 m\).*Alibo &amp; Nozaki \(1999\)/);
  }
  const carbonate = context.SpiderData.prepare({columns: ["La", "Y"], rows: [{La: 1, Y: 1}]}, "ppm", standard);
  assert.ok(Math.abs(carbonate.samples[0].values[0] - 1 / (7.29 * 138.90547e-9)) < 1e-6);
  assert.ok(Number.isFinite(carbonate.samples[0].values[9]));
});

test("McLennan 2001 UCC normalizes table 5 and accepts oxide units", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Cs: 4.6, Tl: 0.75, Rb: 112, Ba: 550, W: 2, Th: 10.7, U: 2.8, Nb: 12, Ta: 1, K: 28000, La: 30, Ce: 64, Pb: 17, Pr: 7.1, Mo: 1.5, Sr: 350, P: 700, Nd: 26, Sm: 4.5, Zr: 190, Hf: 5.8, Eu: 0.88, Sn: 5.5, Sb: 0.2, Ti: 4100, Gd: 3.8, Tb: 0.64, Dy: 3.5, Li: 20, Y: 22, Ho: 0.80, Er: 2.3, Tm: 0.33, Yb: 2.2, Lu: 0.32, Sc: 13.6, V: 107, Cr: 83, Co: 17, Ni: 44, Cu: 25, Zn: 71};
  const standard = "spider:sed-ucc-mclennan-2001";
  for (const [unit, multiplier] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * multiplier]));
    const result = context.SpiderData.prepare({columns: Object.keys(row), rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /upper continental crust \(UCC\).*McLennan \(2001\)/);
  }
  const potassium = 2 * 39.0983 / (2 * 39.0983 + 15.999), phosphorus = 2 * 30.973762 / (2 * 30.973762 + 5 * 15.999), titanium = 47.867 / (47.867 + 2 * 15.999);
  const row = {"K2O (wt%)": 28000 / (10000 * potassium), "P2O5 (wt%)": 700 / (10000 * phosphorus), "TiO2 (wt%)": 4100 / (10000 * titanium), "Tl (ppb)": 750};
  const result = context.SpiderData.prepare({columns: Object.keys(row), rows: [row]}, "ppm", standard);
  for (const value of result.samples[0].values.filter(value => value !== null)) assert.ok(Math.abs(value - 1) < 1e-12);
  const previous = context.SpiderData.prepare({columns: ["Nb"], rows: [{Nb: 12}]}, "ppm", "spider:crust-taylor-mclennan-1995-ucc");
  assert.notEqual(previous.samples[0].values.filter(value => value !== null)[0], 1);
});

test("European shale normalizes the Haskin reference in ppm and ppb", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {La: 41.1, Ce: 81.3, Pr: 10.4, Nd: 40.1, Sm: 7.30, Eu: 1.52, Gd: 6.03, Tb: 1.05, Dy: 6.20, Y: 31.8, Ho: 1.20, Er: 3.55, Tm: 0.56, Yb: 3.29, Lu: 0.58};
  const standard = "spider:sed-es-haskin-1966";
  for (const [unit, multiplier] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * multiplier]));
    const result = context.SpiderData.prepare({columns: Object.keys(row), rows: [row]}, unit, standard);
    assert.deepEqual(Array.from(result.referenceMissing), ["Dy"]);
    assert.equal(result.samples[0].values.length, Object.keys(values).length);
    assert.equal(result.samples[0].values[8], null);
    for (const value of result.samples[0].values.filter(value => value !== null)) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /European shale composite \(ES\).*Haskin &amp; Haskin \(1966\)/);
  }
});

test("Gromet NASC normalizes table 3 values and reports unavailable REE", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Cs: 5.16, Rb: 125, Ba: 636, W: 2.1, Th: 12.3, U: 2.66, Ta: 1.12, K2O: 3.8, La: 31.1, Ce: 66.7, Sr: 142, Nd: 27.4, Sm: 5.59, Zr: 200, Hf: 6.30, Eu: 1.18, Sb: 2.09, Tb: 0.85, Yb: 3.06, Lu: 0.456, Sc: 14.9, Cr: 124.5, Co: 25.7, Ni: 58, As: 28.4, Br: 0.69};
  const standard = "spider:sed-nasc-gromet-1984";
  for (const [unit, multiplier] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, /\d/.test(name) ? value : value * multiplier]));
    row.Pr = multiplier;
    const result = context.SpiderData.prepare({columns: Object.keys(row), rows: [row]}, unit, standard);
    assert.deepEqual(Array.from(result.referenceMissing), ["Pr", "Gd", "Dy", "Ho", "Er", "Tm"]);
    assert.equal(result.samples[0].values.filter(value => value === null).length, 6);
    for (const value of result.samples[0].values.filter(value => value !== null)) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /NASC.*Gromet et al\. \(1984\)/);
  }
});

test("Pourmand PAAS normalizes published REE and Y values in ppm and ppb", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {La: 44.56, Ce: 88.25, Pr: 10.15, Nd: 37.32, Sm: 6.884, Eu: 1.215, Gd: 6.043, Tb: 0.8914, Dy: 5.325, Y: 27.31, Ho: 1.053, Er: 3.075, Tm: 0.4510, Yb: 3.012, Lu: 0.4386};
  const standard = "spider:sed-paas-pourmand-2012";
  for (const [unit, multiplier] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * multiplier]));
    const result = context.SpiderData.prepare({columns: Object.keys(row), rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    assert.equal(result.samples[0].values.length, Object.keys(values).length);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /PAAS.*Pourmand et al\. \(2012\)/);
  }
});

test("PAAS normalizes the reproduced 1985 values and accepts oxide units", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Cs: 15, Rb: 160, Ba: 650, W: 2.7, Th: 14.6, U: 3.1, Nb: 19, K2O: 3.7, La: 38, Ce: 80, Pb: 20, Pr: 8.9, Mo: 1, Sr: 200, P2O5: 0.16, Nd: 32, Sm: 5.6, Zr: 210, Hf: 5, Eu: 1.1, Sn: 4, TiO2: 1, Gd: 4.7, Tb: 0.77, Dy: 4.4, Li: 75, Y: 27, Ho: 1, Er: 2.9, Tm: 0.4, Yb: 2.8, Lu: 0.43, Sc: 16, V: 150, Cr: 110, Co: 23, Ni: 55, Cu: 50, Zn: 85, Ga: 20, Bi: 0.25, B: 100};
  const standard = "spider:sed-paas-taylor-mclennan85";
  for (const [unit, multiplier] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, /\d/.test(name) ? value : value * multiplier]));
    const result = context.SpiderData.prepare({columns: Object.keys(row), rows: [row]}, unit, standard);
    assert.deepEqual(Array.from(result.referenceMissing), []);
    assert.equal(result.samples[0].values.length, Object.keys(values).length);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /post-Archean Australian shale \(PAAS\).*Taylor &amp; McLennan \(1985\)/);
  }
});

test("PAAS uses the original 1985 Cs reference", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const standard = "spider:sed-paas-taylor-mclennan85";
  const result = context.SpiderData.prepare({columns: ["Cs", "La"], rows: [{Cs: 15, La: 38}]}, "ppm", standard);
  assert.ok(!result.referenceMissing.includes("Cs"));
  assert.equal(result.samples[0].values[0], 1);
  assert.equal(context.SpiderData.prepare({columns: ["Cs"], rows: [{Cs: 6}]}, "ppm", standard).samples[0].values[0], 0.4);
});

test("McLennan 2001 PAAS uses the complete published Table 3 column", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Cs: 6, Rb: 160, Ba: 650, Th: 14.6, Nb: 18, Ta: 1.28, La: 38.2, Pb: 20, Zr: 210, Hf: 5, Ti: 6000, Sc: 16, V: 140, Cr: 100, Co: 20, Ni: 60};
  const id = "spider:sed-paas-mclennan-2001";
  const result = context.SpiderData.prepare({columns: Object.keys(values), rows: [values, {...values, Cs: 15}]}, "ppm", id);
  assert.deepEqual(Array.from(result.referenceMissing), []);
  assert.deepEqual(Array.from(result.samples[0].values), Object.keys(values).map(() => 1));
  assert.equal(result.samples[1].values[0], 2.5);
  assert.equal(result.standard.table, "Table 3");
  assert.equal(result.standard.doi, "10.1029/2000GC000109");
  assert.equal(Object.hasOwn(result.standard.values, "Ce"), false);
  const oxide = context.SpiderData.prepare({columns: ["TiO2"], rows: [{TiO2: 1}]}, "ppm", id);
  assert.ok(Math.abs(oxide.samples[0].values[10] - (10000 * 47.867 / (47.867 + 2 * 15.999)) / 6000) < 1e-12);
});

test("Wedepohl continental crust normalizes table 2 and converts elemental and oxide units", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Cs: 3.4, Tl: 0.52, Rb: 78, Ba: 584, W: 1, Th: 8.5, U: 1.7, Nb: 19, Ta: 1.1, K: 21400, La: 30, Ce: 60, Pb: 14.8, Pr: 6.7, Mo: 1.1, Sr: 333, P: 757, Nd: 27, F: 525, Sm: 5.3, Zr: 203, Hf: 4.9, Eu: 1.3, Sn: 2.3, Sb: 0.3, Ti: 4010, Gd: 4, Tb: 0.65, Dy: 3.8, Li: 18, Y: 24, Ho: 0.8, Er: 2.1, Tm: 0.3, Yb: 2, Lu: 0.35};
  const standard = "spider:crust-wedepohl-1995", columns = Object.keys(values);
  for (const [unit, multiplier] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * multiplier]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    assert.equal(result.samples[0].values.length, columns.length);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /continental crust \(Wedepohl\).*Wedepohl \(1995\)/);
  }
  const potassium = 2 * 39.0983 / (2 * 39.0983 + 15.999), phosphorus = 2 * 30.973762 / (2 * 30.973762 + 5 * 15.999), titanium = 47.867 / (47.867 + 2 * 15.999);
  const row = {"K2O (wt%)": 21400 / (10000 * potassium), "P2O5 (wt%)": 757 / (10000 * phosphorus), "TiO2 (wt%)": 4010 / (10000 * titanium), "Tl (ppb)": 520};
  const result = context.SpiderData.prepare({columns: Object.keys(row), rows: [row]}, "ppm", standard);
  for (const value of result.samples[0].values.filter(value => value !== null)) assert.ok(Math.abs(value - 1) < 1e-12);
  const other = context.SpiderData.prepare({columns: ["Rb"], rows: [{Rb: 78}]}, "ppm", "spider:crust-rudnick-gao-2003-bcc");
  assert.notEqual(other.samples[0].values[2], 1);
});

test("Taylor and McLennan crust layers use 1995 table 3 and preserve unavailable phosphorus", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const potassiumFraction = 2 * 39.0983 / (2 * 39.0983 + 15.999);
  const titaniumFraction = 47.867 / (47.867 + 2 * 15.999);
  for (const [layer, values] of Object.entries({
    ucc: {Rb: 112, Ba: 550, La: 30, Ce: 64, Nd: 26, Eu: 0.88, Tl: 0.75, Th: 10.7, P: 700, K: 28000, Ti: 3000},
    lcc: {Rb: 5.3, Ba: 150, La: 11, Ce: 23, Nd: 12.7, Eu: 1.17, Tl: 0.23, Th: 1.06, P: null, K: 2800, Ti: 6000},
    bcc: {Rb: 32, Ba: 250, La: 16, Ce: 33, Nd: 16, Eu: 1.1, Tl: 0.36, Th: 3.5, P: null, K: 9100, Ti: 5400}
  })) {
    const standard = `spider:crust-taylor-mclennan-1995-${layer}`;
    for (const [unit, multiplier] of [["ppm", 1], ["ppb", 1000]]) {
      const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value === null ? 1 : value * multiplier]));
      const result = context.SpiderData.prepare({columns: Object.keys(row), rows: [row]}, unit, standard);
      for (const value of result.samples[0].values.filter(value => value !== null)) assert.ok(Math.abs(value - 1) < 1e-12);
      assert.equal(result.referenceMissing.includes("P"), values.P === null);
      assert.match(context.SpiderSVG.chart(result), /Taylor &amp; McLennan \(1995\)/);
    }
    const row = {"K2O (wt%)": values.K / (10000 * potassiumFraction), "TiO2 (wt%)": values.Ti / (10000 * titaniumFraction), "Tl (ppb)": values.Tl * 1000};
    const result = context.SpiderData.prepare({columns: Object.keys(row), rows: [row]}, "ppm", standard);
    for (const value of result.samples[0].values.filter(value => value !== null)) assert.ok(Math.abs(value - 1) < 1e-12);
  }
});

test("BCC normalizes table 11 values and accepts oxide and elemental inputs", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Cs: 2, Tl: 0.5, Rb: 49, Ba: 456, W: 1, Th: 5.6, U: 1.3, Nb: 8, Ta: 0.7, K2O: 1.81, La: 20, Ce: 43, Pb: 11, Pr: 4.9, Mo: 0.8, Sr: 320, P2O5: 0.13, Nd: 20, F: 553, Sm: 3.9, Zr: 132, Hf: 3.7, Eu: 1.1, Sn: 1.7, Sb: 0.2, TiO2: 0.72, Gd: 3.7, Tb: 0.6, Dy: 3.6, Li: 16, Y: 19, Ho: 0.77, Er: 2.1, Tm: 0.28, Yb: 1.9, Lu: 0.30};
  const standard = "spider:crust-rudnick-gao-2003-bcc", columns = Object.keys(values);
  for (const [unit, multiplier] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, /\d/.test(name) ? value : value * multiplier]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    assert.equal(result.samples[0].values.length, columns.length);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /bulk continental crust \(BCC\).*Rudnick &amp; Gao \(2003\)/);
  }
  const fraction = 2 * 39.0983 / (2 * 39.0983 + 15.999);
  const result = context.SpiderData.prepare({columns: ["K (ppm)", "K2O (wt%)", "Rb (ppb)"], rows: [{"K (ppm)": 18100 * fraction, "K2O (wt%)": 3.62, "Rb (ppb)": 49000}, {"K (ppm)": "", "K2O (wt%)": 1.81, "Rb (ppb)": 49000}]}, "ppm", standard);
  for (const sample of result.samples) for (const index of [2, 9]) assert.ok(Math.abs(sample.values[index] - 1) < 1e-12);
  const lower = context.SpiderData.prepare({columns: ["Rb"], rows: [{Rb: 49}]}, "ppm", "spider:crust-rudnick-gao-2003-lcc");
  assert.notEqual(lower.samples[0].values[2], 1);
});

test("LCC normalizes table 8 values and accepts oxide and elemental inputs", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Cs: 0.3, Tl: 0.32, Rb: 11, Ba: 259, W: 0.6, Th: 1.2, U: 0.2, Nb: 5, Ta: 0.6, K2O: 0.61, La: 8, Ce: 20, Pb: 4, Pr: 2.4, Mo: 0.6, Sr: 348, P2O5: 0.10, Nd: 11, F: 570, Sm: 2.8, Zr: 68, Hf: 1.9, Eu: 1.1, Sn: 1.7, Sb: 0.1, TiO2: 0.82, Gd: 3.1, Tb: 0.48, Dy: 3.1, Li: 13, Y: 16, Ho: 0.68, Er: 1.9, Tm: 0.24, Yb: 1.5, Lu: 0.25};
  const standard = "spider:crust-rudnick-gao-2003-lcc", columns = Object.keys(values);
  for (const [unit, multiplier] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, /\d/.test(name) ? value : value * multiplier]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    assert.equal(result.samples[0].values.length, columns.length);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /lower continental crust \(LCC\).*Rudnick &amp; Gao \(2003\)/);
  }
  const fraction = 2 * 39.0983 / (2 * 39.0983 + 15.999);
  const result = context.SpiderData.prepare({columns: ["K (ppm)", "K2O (wt%)", "Rb (ppb)"], rows: [{"K (ppm)": 6100 * fraction, "K2O (wt%)": 1.22, "Rb (ppb)": 11000}, {"K (ppm)": "", "K2O (wt%)": 0.61, "Rb (ppb)": 11000}]}, "ppm", standard);
  for (const sample of result.samples) for (const index of [2, 9]) assert.ok(Math.abs(sample.values[index] - 1) < 1e-12);
  const middle = context.SpiderData.prepare({columns: ["Rb"], rows: [{Rb: 11}]}, "ppm", "spider:crust-rudnick-gao-2003-mcc");
  assert.notEqual(middle.samples[0].values[2], 1);
});

test("MCC normalizes table 5 values and accepts oxide and elemental inputs", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Cs: 2.2, Tl: 0.27, Rb: 65, Ba: 532, W: 0.60, Th: 6.5, U: 1.3, Nb: 10, Ta: 0.6, K2O: 2.30, La: 24, Ce: 53, Pb: 15.2, Pr: 5.8, Mo: 0.60, Sr: 282, P2O5: 0.15, Nd: 25, F: 524, Sm: 4.6, Zr: 149, Hf: 4.4, Eu: 1.4, Sn: 1.30, Sb: 0.28, TiO2: 0.69, Gd: 4.0, Tb: 0.7, Dy: 3.8, Li: 12, Y: 20, Ho: 0.82, Er: 2.3, Tm: 0.32, Yb: 2.2, Lu: 0.4};
  const standard = "spider:crust-rudnick-gao-2003-mcc", columns = Object.keys(values);
  for (const [unit, multiplier] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, /\d/.test(name) ? value : value * multiplier]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    assert.equal(result.samples[0].values.length, columns.length);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /middle continental crust \(MCC\).*Rudnick &amp; Gao \(2003\)/);
  }
  const fraction = 2 * 39.0983 / (2 * 39.0983 + 15.999);
  const result = context.SpiderData.prepare({columns: ["K (ppm)", "K2O (wt%)", "Rb (ppb)"], rows: [{"K (ppm)": 23000 * fraction, "K2O (wt%)": 4.6, "Rb (ppb)": 65000}, {"K (ppm)": "", "K2O (wt%)": 2.3, "Rb (ppb)": 65000}]}, "ppm", standard);
  for (const sample of result.samples) for (const index of [2, 9]) assert.ok(Math.abs(sample.values[index] - 1) < 1e-12);
  const upper = context.SpiderData.prepare({columns: ["Rb"], rows: [{Rb: 65}]}, "ppm", "spider:crust-rudnick-gao-2003-ucc");
  assert.notEqual(upper.samples[0].values[2], 1);
});

test("UCC standards normalize published oxide and trace values for both editions", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const row = {K2O: 2.8, P2O5: 0.15, TiO2: 0.64, Rb: 84, Ba: 628, La: 31, Ce: 63, Yb: 1.96, Th: 10.5, U: 2.7};
  const columns = Object.keys(row);
  for (const year of [2003, 2014]) {
    const standard = `spider:crust-rudnick-gao-${year}-ucc`;
    const result = context.SpiderData.prepare({columns, rows: [row]}, "ppm", standard);
    assert.equal(result.referenceMissing.length, 0);
    for (const value of result.samples[0].values.filter(value => value !== null)) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), new RegExp(`Rudnick &amp; Gao \\(${year}\\)`));
    const ppb = context.SpiderData.prepare({columns: ["Rb (ppb)", "K2O (wt%)"], rows: [{"Rb (ppb)": 84000, "K2O (wt%)": 2.8}]}, "ppm", standard);
    for (const value of ppb.samples[0].values.filter(value => value !== null)) assert.ok(Math.abs(value - 1) < 1e-12);
    const mixed = context.SpiderData.prepare({columns: ["K2O", "K"], rows: [{K2O: 2.8, K: 100}]}, "ppm", standard);
    assert.ok(mixed.samples[0].values[9] < 0.01);
  }
});

test("Thompson chondrite uses published sequence and supports elemental and oxide values", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Ba: 6.9, Rb: 0.35, Th: 0.042, K: 120, Nb: 0.35, Ta: 0.02, La: 0.328, Ce: 0.865, Sr: 11.8, Nd: 0.63, P: 46, Sm: 0.203, Zr: 6.84, Hf: 0.2, Ti: 620, Tb: 0.052, Y: 2, Tm: 0.034, Yb: 0.22};
  const standard = "spider:chondrite-multi-thompson-1982", columns = Object.keys(values);
  for (const [unit, multiplier] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * multiplier]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    const svg = context.SpiderSVG.chart(result);
    assert.ok(svg.indexOf(">Ba</text>") < svg.indexOf(">Rb</text>"));
    assert.ok(svg.indexOf(">Zr</text>") < svg.indexOf(">Hf</text>"));
  }
  const potassium = 2 * 39.0983 / (2 * 39.0983 + 15.999), phosphorus = 2 * 30.973762 / (2 * 30.973762 + 5 * 15.999), titanium = 47.867 / (47.867 + 2 * 15.999);
  const rows = [{K: 120, K2O: 2, P2O5: 46 / (10000 * phosphorus), TiO2: 620 / (10000 * titanium)}, {K: "", K2O: 120 / (10000 * potassium), P2O5: 46 / (10000 * phosphorus), TiO2: 620 / (10000 * titanium)}];
  for (const oxideColumns of [["K", "K2O", "P2O5", "TiO2"], ["K2O", "K", "P2O5", "TiO2"]]) {
    const result = context.SpiderData.prepare({columns: oxideColumns, rows}, "ppm", standard);
    for (const sample of result.samples) for (const index of [3, 10, 14]) assert.ok(Math.abs(sample.values[index] - 1) < 1e-12);
  }
});

test("Pearce ORG uses table 3 and the calculated Yb correction", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {K2O: 0.4, Rb: 4, Ba: 50, Th: 0.8, Ta: 0.7, Nb: 10, Ce: 35, Hf: 9, Zr: 340, Sm: 9, Y: 70, Yb: 8};
  const rayleighYb = 3.4 * 0.25 ** (0.4 - 1);
  assert.ok(Math.abs(rayleighYb - values.Yb) < 0.2);
  const columns = Object.keys(values), standard = "spider:org-pearce-1984";
  for (const [unit, factor] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, name === "K2O" ? value : value * factor]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    assert.equal(result.samples[0].values.length, 12);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    const svg = context.SpiderSVG.chart(result, {highlight: true, highlightStart: "Hf", highlightEnd: "Zr", highlightColor: "#abcdef"});
    assert.match(svg, /Multi-element \/ ocean ridge granite \(ORG\) — Pearce et al\. \(1984\)/);
    assert.match(svg, /fill="#abcdef"/);
    assert.ok(svg.indexOf(">Hf</text>") < svg.indexOf(">Zr</text>"));
  }
  const fraction = 2 * 39.0983 / (2 * 39.0983 + 15.999);
  const mixed = context.SpiderData.prepare({columns: ["K (ppm)", "Rb (ppb)", "Yb"], rows: [{"K (ppm)": 4000 * fraction, "Rb (ppb)": 8000, Yb: -1}]}, "ppm", standard);
  assert.ok(Math.abs(mixed.samples[0].values[0] - 1) < 1e-12);
  assert.equal(mixed.samples[0].values[1], 2);
  assert.equal(mixed.samples[0].values[11], null);
  assert.equal(mixed.skipped, 1);
  assert.throws(() => context.SpiderData.prepare({columns: ["K2O", "K2O (wt%)"], rows: [{K2O: 1, "K2O (wt%)": 1}]}, "ppm", standard), /Multiple columns match K2O/);
});

test("Pearce oxide axes prefer oxide values and use elemental fallback per sample", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const fraction = 2 * 39.0983 / (2 * 39.0983 + 15.999);
  const rows = [
    {K2O: 0.4, K: 8000 * fraction, Rb: 4},
    {K2O: "", K: 4000 * fraction, Rb: 4},
    {K2O: "invalid", K: 4000 * fraction, Rb: 4},
    {K2O: 0.4, K: -1, Rb: 4},
    {K2O: -1, K: -1, Rb: 4}
  ];
  for (const columns of [["K", "K2O", "Rb"], ["K2O", "K", "Rb"]]) {
    const result = context.SpiderData.prepare({columns, rows}, "ppm", "spider:org-pearce-1984");
    for (const sample of result.samples.slice(0, 4)) assert.ok(Math.abs(sample.values[0] - 1) < 1e-12);
    assert.equal(result.samples[4].values[0], null);
    assert.equal(result.skipped, 1);
  }
  const result = context.SpiderData.prepare({columns: ["K", "K2O", "P", "P2O5", "Ti", "TiO2"], rows: [{K: 1, K2O: 0.15, P: 1, P2O5: 0.12, Ti: 1, TiO2: 1.5}]}, "ppm", "spider:morb-pearce-1983");
  for (const index of [1, 8, 12]) assert.ok(Math.abs(result.samples[0].values[index] - 1) < 1e-12);
});

test("Pearce MORB uses published element order and oxide reference units", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Sr: 120, K2O: 0.15, Rb: 2, Ba: 20, Th: 0.2, Ta: 0.18, Nb: 3.5, Ce: 10, P2O5: 0.12, Zr: 90, Hf: 2.4, Sm: 3.3, TiO2: 1.5, Y: 30, Yb: 3.4};
  const columns = Object.keys(values), standard = "spider:morb-pearce-1983";
  for (const [unit, factor] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, /\d/.test(name) ? value : value * factor]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.match(result.standard.sourceNote, /Figure 3a, p\. 233.*Pearce et al\. \(1981\)/);
    assert.match(result.standard.sourceNote, /oxide interpretation.*USGS Open-File Report 88-9/);
    assert.equal(result.referenceMissing.length, 0);
    assert.equal(result.samples[0].values.length, 15);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    const svg = context.SpiderSVG.chart(result, {highlight: true, highlightStart: "Sr", highlightEnd: "K2O", highlightColor: "#abcdef"});
    assert.match(svg, /Multi-element \/ MORB — Pearce \(1983\)/);
    assert.match(svg, /fill="#abcdef"/);
    assert.ok(svg.indexOf(">Sr</text>") < svg.indexOf(">K2O</text>"));
    assert.ok(svg.indexOf(">K2O</text>") < svg.indexOf(">Rb</text>"));
  }
  const oxide = context.SpiderData.prepare({columns: ["K2O (ppm)", "P2O5 (ppb)", "TiO2 (wt.%)"], rows: [{"K2O (ppm)": 1500, "P2O5 (ppb)": 1200000, "TiO2 (wt.%)": 1.5}]}, "ppm", standard);
  for (const index of [1, 8, 12]) assert.ok(Math.abs(oxide.samples[0].values[index] - 1) < 1e-12);
  const fractions = [2 * 39.0983 / (2 * 39.0983 + 15.999), 2 * 30.973762 / (2 * 30.973762 + 5 * 15.999), 47.867 / (47.867 + 2 * 15.999)];
  const elemental = context.SpiderData.prepare({columns: ["K (ppm)", "P (ppb)", "Ti (ppm)"], rows: [{"K (ppm)": 1500 * fractions[0], "P (ppb)": 1200000 * fractions[1], "Ti (ppm)": 15000 * fractions[2]}]}, "ppm", standard);
  for (const index of [1, 8, 12]) assert.ok(Math.abs(elemental.samples[0].values[index] - 1) < 1e-12);
  assert.throws(() => context.SpiderData.prepare({columns: ["K", "K (ppm)"], rows: [{K: 1, "K (ppm)": 1}]}, "ppm", standard), /Multiple columns match K2O/);
});

test("Sun and McDonough OIB normalizes table 1 in ppm and ppb", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Cs: 0.387, Tl: 0.077, Rb: 31.0, Ba: 350, W: 0.560, Th: 4.00, U: 1.02, Nb: 48.0, Ta: 2.70, K: 12000, La: 37.0, Ce: 80.0, Pb: 3.20, Pr: 9.70, Mo: 2.40, Sr: 660, P: 2700, Nd: 38.5, F: 1150, Sm: 10.0, Zr: 280, Hf: 7.80, Eu: 3.00, Sn: 2.7, Sb: 0.03, Ti: 17200, Gd: 7.620, Tb: 1.050, Dy: 5.600, Li: 5.6, Y: 29, Ho: 1.06, Er: 2.62, Tm: 0.350, Yb: 2.16, Lu: 0.300};
  const columns = Object.keys(values), standard = "spider:oib-sun-mcdonough-1989";
  for (const [unit, factor] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * factor]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    assert.equal(result.samples[0].values.length, columns.length);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /Multi-element \/ OIB — Sun &amp; McDonough \(1989\)/);
  }
  const mixed = context.SpiderData.prepare({columns: ["Cs (ppb)", "K (ppm)", "La"], rows: [{"Cs (ppb)": 387, "K (ppm)": 24000, La: -1}]}, "ppm", standard);
  assert.ok(Math.abs(mixed.samples[0].values[columns.indexOf("Cs")] - 1) < 1e-12);
  assert.equal(mixed.samples[0].values[columns.indexOf("K")], 2);
  assert.equal(mixed.samples[0].values[columns.indexOf("La")], null);
  assert.equal(mixed.skipped, 1);
  assert.notEqual(context.SpiderData.prepare({columns, rows: [values]}, "ppm", "spider:emorb-sun-mcdonough-1989").samples[0].values[0], 1);
});

test("Sun and McDonough E-MORB normalizes table 1 in ppm and ppb", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Cs: 0.063, Tl: 0.013, Rb: 5.04, Ba: 57, W: 0.092, Th: 0.60, U: 0.18, Nb: 8.30, Ta: 0.47, K: 2100, La: 6.30, Ce: 15.0, Pb: 0.60, Pr: 2.05, Mo: 0.47, Sr: 155, P: 620, Nd: 9.00, F: 250, Sm: 2.60, Zr: 73, Hf: 2.03, Eu: 0.91, Sn: 0.8, Sb: 0.01, Ti: 6000, Gd: 2.970, Tb: 0.530, Dy: 3.550, Li: 3.5, Y: 22, Ho: 0.790, Er: 2.31, Tm: 0.356, Yb: 2.37, Lu: 0.354};
  const columns = Object.keys(values), standard = "spider:emorb-sun-mcdonough-1989";
  for (const [unit, factor] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * factor]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    assert.equal(result.samples[0].values.length, columns.length);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /Multi-element \/ E-MORB — Sun &amp; McDonough \(1989\)/);
  }
  const mixed = context.SpiderData.prepare({columns: ["Cs (ppb)", "K (ppm)", "La"], rows: [{"Cs (ppb)": 63, "K (ppm)": 4200, La: -1}]}, "ppm", standard);
  assert.ok(Math.abs(mixed.samples[0].values[columns.indexOf("Cs")] - 1) < 1e-12);
  assert.equal(mixed.samples[0].values[columns.indexOf("K")], 2);
  assert.equal(mixed.samples[0].values[columns.indexOf("La")], null);
  assert.equal(mixed.skipped, 1);
  assert.notEqual(context.SpiderData.prepare({columns, rows: [values]}, "ppm", "spider:nmorb-sun-mcdonough-1989").samples[0].values[0], 1);
});

test("Sun and McDonough N-MORB normalizes table 1 in ppm and ppb", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Cs: 0.007, Tl: 0.0014, Rb: 0.56, Ba: 6.3, W: 0.01, Th: 0.12, U: 0.047, Nb: 2.33, Ta: 0.132, K: 600, La: 2.5, Ce: 7.5, Pb: 0.3, Pr: 1.32, Mo: 0.31, Sr: 90, P: 510, Nd: 7.3, F: 210, Sm: 2.63, Zr: 74, Hf: 2.05, Eu: 1.02, Sn: 1.1, Sb: 0.01, Ti: 7600, Gd: 3.68, Tb: 0.67, Dy: 4.55, Li: 4.3, Y: 28, Ho: 1.01, Er: 2.97, Tm: 0.456, Yb: 3.05, Lu: 0.455};
  const columns = Object.keys(values), standard = "spider:nmorb-sun-mcdonough-1989";
  for (const [unit, factor] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * factor]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    assert.equal(result.samples[0].values.length, columns.length);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /Multi-element \/ N-MORB — Sun &amp; McDonough \(1989\)/);
  }
  const mixed = context.SpiderData.prepare({columns: ["Cs (ppb)", "K (ppm)", "La"], rows: [{"Cs (ppb)": 7, "K (ppm)": 1200, La: -1}]}, "ppm", standard);
  assert.ok(Math.abs(mixed.samples[0].values[columns.indexOf("Cs")] - 1) < 1e-12);
  assert.equal(mixed.samples[0].values[columns.indexOf("K")], 2);
  assert.equal(mixed.samples[0].values[columns.indexOf("La")], null);
  assert.equal(mixed.skipped, 1);
  assert.notEqual(context.SpiderData.prepare({columns, rows: [values]}, "ppm", "spider:pm-sun-mcdonough-1989").samples[0].values[0], 1);
});

test("Salters and Stracke depleted mantle normalizes table 6 in ppm and ppb", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Cs: 0.00132, Tl: 0.00038, Rb: 0.088, Ba: 1.20, W: 0.0035, Th: 0.0137, U: 0.0047, Nb: 0.210, Ta: 0.0138, K: 60, La: 0.234, Ce: 0.772, Pb: 0.0232, Pr: 0.131, Mo: 0.025, Sr: 9.80, P: 40.7, Nd: 0.713, F: 11.0, Sm: 0.270, Zr: 7.94, Hf: 0.199, Eu: 0.107, Sn: 0.10, Sb: 0.0026, Ti: 798, Gd: 0.395, Tb: 0.075, Dy: 0.531, Li: 0.70, Y: 4.07, Ho: 0.122, Er: 0.371, Tm: 0.060, Yb: 0.401, Lu: 0.063};
  const columns = Object.keys(values), standard = "spider:dm-salters-stracke-2004";
  for (const [unit, factor] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * factor]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    assert.equal(result.samples[0].values.length, columns.length);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /Salters &amp; Stracke \(2004\)/);
  }
  const mixed = context.SpiderData.prepare({columns: ["Cs (ppb)", "K (ppm)", "Tm"], rows: [{"Cs (ppb)": 1.32, "K (ppm)": 120, Tm: -1}]}, "ppm", standard);
  assert.ok(Math.abs(mixed.samples[0].values[columns.indexOf("Cs")] - 1) < 1e-12);
  assert.equal(mixed.samples[0].values[columns.indexOf("K")], 2);
  assert.equal(mixed.samples[0].values[columns.indexOf("Tm")], null);
  assert.equal(mixed.skipped, 1);
  assert.notEqual(context.SpiderData.prepare({columns, rows: [values]}, "ppm", "spider:dm-workman-hart-2005").samples[0].values[0], 1);
});

test("Workman and Hart DMM normalizes available elements and reports missing Tm", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const potassium = 0.006 * 10000 * (2 * 39.0983 / (2 * 39.0983 + 15.999));
  const values = {Rb: 0.05, Ba: 0.563, Th: 0.0079, U: 0.0032, Nb: 0.1485, Ta: 0.0096, K: potassium, La: 0.192, Ce: 0.55, Pb: 0.018, Pr: 0.107, Sr: 7.664, Nd: 0.581, Sm: 0.239, Zr: 5.082, Hf: 0.157, Eu: 0.096, Ti: 716.3, Gd: 0.358, Tb: 0.07, Dy: 0.505, Y: 3.328, Ho: 0.115, Er: 0.348, Tm: null, Yb: 0.365, Lu: 0.058};
  const columns = Object.keys(values), standard = "spider:dm-workman-hart-2005";
  for (const [unit, factor] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value === null ? 1 : value * factor]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.deepEqual(Array.from(result.referenceMissing), ["Tm"]);
    for (const [index, value] of result.samples[0].values.entries()) {
      if (columns[index] === "Tm") assert.equal(value, null);
      else assert.ok(Math.abs(value - 1) < 1e-12);
    }
    assert.match(context.SpiderSVG.chart(result), /Multi-element \/ depleted MORB mantle — Workman &amp; Hart \(2005\)/);
  }
  const mixed = context.SpiderData.prepare({columns: ["K (ppm)", "U (ppb)", "La"], rows: [{"K (ppm)": 2 * potassium, "U (ppb)": 3.2, La: -1}]}, "ppm", standard);
  assert.equal(mixed.samples[0].values[columns.indexOf("K")], 2);
  assert.ok(Math.abs(mixed.samples[0].values[columns.indexOf("U")] - 1) < 1e-12);
  assert.equal(mixed.samples[0].values[columns.indexOf("La")], null);
  assert.equal(mixed.skipped, 1);
  assert.throws(() => context.SpiderData.prepare({columns: ["Tm"], rows: [{Tm: 1}]}, "ppm", standard), /Reference values unavailable for: Tm/);
});

test("Palme and O'Neill primitive mantle normalizes multi-element data in ppm and ppb", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Cs: 0.018, Tl: 0.0041, Rb: 0.605, Ba: 6.85, W: 0.012, Th: 0.0849, U: 0.0229, Nb: 0.595, Ta: 0.043, K: 260, La: 0.6832, Ce: 1.7529, Pb: 0.185, Pr: 0.2657, Mo: 0.047, Sr: 22, P: 87, Nd: 1.341, F: 25, Sm: 0.4347, Zr: 10.3, Hf: 0.3014, Eu: 0.1665, Sn: 0.14, Sb: 0.0054, Ti: 1265, Gd: 0.5855, Tb: 0.1075, Dy: 0.7239, Li: 1.6, Y: 4.13, Ho: 0.1597, Er: 0.4684, Tm: 0.07383, Yb: 0.4774, Lu: 0.07083};
  const columns = Object.keys(values), standard = "spider:pm-palme-oneill-2014";
  for (const [unit, factor] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * factor]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    assert.equal(result.samples[0].values.length, columns.length);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /Multi-element \/ primitive mantle — Palme &amp; O&apos;Neill \(2014\)/);
  }
  const mixed = context.SpiderData.prepare({columns: ["K (ppm)", "U (ppb)", "La"], rows: [{"K (ppm)": 520, "U (ppb)": 22.9, La: -1}]}, "ppm", standard);
  assert.equal(mixed.samples[0].values[columns.indexOf("K")], 2);
  assert.ok(Math.abs(mixed.samples[0].values[columns.indexOf("U")] - 1) < 1e-12);
  assert.equal(mixed.samples[0].values[columns.indexOf("La")], null);
  assert.equal(mixed.skipped, 1);
  assert.notEqual(context.SpiderData.prepare({columns, rows: [values]}, "ppm", "spider:pyrolite-mcdonough-sun-1995").samples[0].values[0], 1);
});

test("McDonough and Sun pyrolite normalizes multi-element data in ppm and ppb", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Cs: 0.021, Tl: 0.0035, Rb: 0.6, Ba: 6.6, W: 0.029, Th: 0.0795, U: 0.0203, Nb: 0.658, Ta: 0.037, K: 240, La: 0.648, Ce: 1.675, Pb: 0.15, Pr: 0.254, Mo: 0.05, Sr: 19.9, P: 90, Nd: 1.25, F: 25, Sm: 0.406, Zr: 10.5, Hf: 0.283, Eu: 0.154, Sn: 0.13, Sb: 0.0055, Ti: 1205, Gd: 0.544, Tb: 0.099, Dy: 0.674, Li: 1.6, Y: 4.3, Ho: 0.149, Er: 0.438, Tm: 0.068, Yb: 0.441, Lu: 0.0675};
  const columns = Object.keys(values), standard = "spider:pyrolite-mcdonough-sun-1995";
  for (const [unit, factor] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * factor]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    assert.equal(result.samples[0].values.length, columns.length);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /Multi-element \/ primitive mantle \/ pyrolite — McDonough &amp; Sun \(1995\)/);
  }
  const mixed = context.SpiderData.prepare({columns: ["K (ppm)", "U (ppb)", "La"], rows: [{"K (ppm)": 480, "U (ppb)": 20.3, La: -1}]}, "ppm", standard);
  assert.equal(mixed.samples[0].values[columns.indexOf("K")], 2);
  assert.ok(Math.abs(mixed.samples[0].values[columns.indexOf("U")] - 1) < 1e-12);
  assert.equal(mixed.samples[0].values[columns.indexOf("La")], null);
  assert.equal(mixed.skipped, 1);
  assert.notEqual(context.SpiderData.prepare({columns, rows: [values]}, "ppm", "spider:pm-sun-mcdonough-1989").samples[0].values[0], 1);
});

test("Primitive mantle multi-element reference normalizes and plots its own ordered elements", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {Cs: 0.0079, Tl: 0.005, Rb: 0.635, Ba: 6.989, W: 0.02, Th: 0.085, U: 0.021, Nb: 0.713, Ta: 0.041, K: 250, La: 0.687, Ce: 1.775, Pb: 0.071, Pr: 0.276, Mo: 0.063, Sr: 21.1, P: 95, Nd: 1.354, F: 26, Sm: 0.444, Zr: 11.2, Hf: 0.309, Eu: 0.168, Sn: 0.17, Sb: 0.005, Ti: 1300, Gd: 0.596, Tb: 0.108, Dy: 0.737, Li: 1.6, Y: 4.55, Ho: 0.164, Er: 0.48, Tm: 0.074, Yb: 0.493, Lu: 0.074};
  const columns = Object.keys(values), standard = "spider:pm-sun-mcdonough-1989";
  for (const [unit, factor] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * factor]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.equal(result.samples[0].values.length, columns.length);
    assert.equal(result.referenceMissing.length, 0);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    const svg = context.SpiderSVG.chart(result, {highlight: true, highlightStart: "K", highlightEnd: "La", highlightColor: "#abcdef"});
    assert.match(svg, /Multi-element \/ primitive mantle — Sun &amp; McDonough \(1989\)/);
    assert.match(svg, /Sample \/ primitive mantle/);
    assert.match(svg, /fill="#abcdef"/);
    assert.ok(svg.indexOf(">Cs</text>") < svg.indexOf(">K</text>"));
    assert.ok(svg.indexOf(">K</text>") < svg.indexOf(">Lu</text>"));
  }
  const mixed = context.SpiderData.prepare({columns: ["K (ppm)", "U (ppb)", "La"], rows: [{"K (ppm)": 500, "U (ppb)": 21, La: -1}]}, "ppm", standard);
  assert.equal(mixed.samples[0].values[columns.indexOf("K")], 2);
  assert.ok(Math.abs(mixed.samples[0].values[columns.indexOf("U")] - 1) < 1e-12);
  assert.equal(mixed.samples[0].values[columns.indexOf("La")], null);
  assert.equal(mixed.skipped, 1);
  const bulk = context.SpiderData.prepare({columns: ["Cs (ppm)", "Pb (ppb)"], rows: [{"Cs (ppm)": 0.032, "Pb (ppb)": 185}]}, "ppm", standard);
  assert.ok(Math.abs(bulk.samples[0].values[columns.indexOf("Cs")] - 0.032 / 0.0079) < 1e-12);
  assert.ok(Math.abs(bulk.samples[0].values[columns.indexOf("Pb")] - 0.185 / 0.071) < 1e-12);
  assert.equal(bulk.standard.table, "Table 1, footnote b");
  assert.match(bulk.standard.sourceNote, /recommended for mantle-normalized diagrams/);
  assert.throws(() => context.SpiderData.prepare({columns: ["K", "K_ppm"], rows: [{K: 1, K_ppm: 2}]}, "ppm", standard), /Multiple columns match K/);
});

test("Palme and O'Neill CI reference normalizes REE in ppm and ppb", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {La: 0.2414, Ce: 0.6194, Pr: 0.0939, Nd: 0.4737, Sm: 0.1536, Eu: 0.05883, Gd: 0.2069, Tb: 0.03797, Dy: 0.2558, Ho: 0.05644, Er: 0.1655, Tm: 0.02609, Yb: 0.1687, Lu: 0.02503};
  const columns = Object.keys(values), standard = "spider:ree-palme-oneill-2014";
  for (const [unit, factor] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * factor]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /Palme &amp; O&apos;Neill \(2014\)/);
  }
  const mixed = context.SpiderData.prepare({columns: ["La (ppm)", "Ce (ppb)", "Pr"], rows: [{"La (ppm)": 0.4828, "Ce (ppb)": 619.4, Pr: -1}]}, "ppm", standard);
  assert.equal(mixed.samples[0].values[0], 2);
  assert.ok(Math.abs(mixed.samples[0].values[1] - 1) < 1e-12);
  assert.equal(mixed.samples[0].values[2], null);
  assert.equal(mixed.skipped, 1);
  assert.notEqual(context.SpiderData.prepare({columns, rows: [values]}, "ppm", "spider:ree-anders-grevesse-1989").samples[0].values[0], 1);
});

test("Anders and Grevesse CI reference normalizes REE in ppm and ppb", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {La: 0.2347, Ce: 0.6032, Pr: 0.0891, Nd: 0.4524, Sm: 0.1471, Eu: 0.0560, Gd: 0.1966, Tb: 0.0363, Dy: 0.2427, Ho: 0.0556, Er: 0.1589, Tm: 0.0242, Yb: 0.1625, Lu: 0.0243};
  const columns = Object.keys(values), standard = "spider:ree-anders-grevesse-1989";
  for (const [unit, factor] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * factor]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /Anders &amp; Grevesse \(1989\)/);
  }
  const mixed = context.SpiderData.prepare({columns: ["La (ppm)", "Ce (ppb)", "Pr"], rows: [{"La (ppm)": 0.4694, "Ce (ppb)": 603.2, Pr: -1}]}, "ppm", standard);
  assert.equal(mixed.samples[0].values[0], 2);
  assert.ok(Math.abs(mixed.samples[0].values[1] - 1) < 1e-12);
  assert.equal(mixed.samples[0].values[2], null);
  assert.equal(mixed.skipped, 1);
  assert.notEqual(context.SpiderData.prepare({columns, rows: [values]}, "ppm", "spider:ree-evensen-1978").samples[0].values[0], 1);
});

test("Taylor and McLennan reference normalizes REE in ppm and ppb", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {La: 0.367, Ce: 0.957, Pr: 0.137, Nd: 0.711, Sm: 0.231, Eu: 0.087, Gd: 0.306, Tb: 0.058, Dy: 0.381, Ho: 0.0851, Er: 0.249, Tm: 0.0356, Yb: 0.248, Lu: 0.0381};
  const columns = Object.keys(values), standard = "spider:ree-taylor-mclennan-1985";
  for (const [unit, factor] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * factor]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    assert.match(result.standard.table, /Appendix 2, p\. 298/);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /Taylor &amp; McLennan \(1985\)/);
    assert.match(context.SpiderSVG.chart(result), /Sample \/ volatile-free chondrite/);
  }
  const mixed = context.SpiderData.prepare({columns: ["La (ppm)", "Ce (ppb)", "Pr"], rows: [{"La (ppm)": 0.734, "Ce (ppb)": 957, Pr: -1}]}, "ppm", standard);
  assert.equal(mixed.samples[0].values[0], 2);
  assert.ok(Math.abs(mixed.samples[0].values[1] - 1) < 1e-12);
  assert.equal(mixed.samples[0].values[2], null);
  assert.equal(mixed.skipped, 1);
  assert.ok(mixed.missing.includes("Nd"));
  assert.notEqual(context.SpiderData.prepare({columns, rows: [values]}, "ppm", "spider:ree-evensen-1978").samples[0].values[0], 1);
});

test("Evensen CI reference normalizes every element in ppm and ppb", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {La: 0.2446, Ce: 0.6379, Pr: 0.09637, Nd: 0.4738, Sm: 0.1540, Eu: 0.05802, Gd: 0.2043, Tb: 0.03745, Dy: 0.2541, Ho: 0.05670, Er: 0.1660, Tm: 0.02561, Yb: 0.1651, Lu: 0.02539};
  const columns = Object.keys(values), standard = "spider:ree-evensen-1978";
  for (const [unit, factor] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * factor]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standard);
    assert.equal(result.referenceMissing.length, 0);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(result), /Evensen et al\. \(1978\)/);
  }
  const mixed = context.SpiderData.prepare({columns: ["La (ppm)", "Ce (ppb)", "Pr"], rows: [{"La (ppm)": 0.4892, "Ce (ppb)": 637.9, Pr: -1}]}, "ppm", standard);
  assert.equal(mixed.samples[0].values[0], 2);
  assert.ok(Math.abs(mixed.samples[0].values[1] - 1) < 1e-12);
  assert.equal(mixed.samples[0].values[2], null);
  assert.equal(mixed.skipped, 1);
  assert.ok(mixed.missing.includes("Nd"));
  assert.notEqual(context.SpiderData.prepare({columns, rows: [values]}, "ppm").samples[0].values[0], 1);
});

test("Nakamura uses only published values unless Haskin supplementation is selected", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {La: 0.329, Ce: 0.865, Pr: 0.112, Nd: 0.630, Sm: 0.203, Eu: 0.077, Gd: 0.276, Tb: 0.047, Dy: 0.343, Ho: 0.070, Er: 0.225, Tm: 0.030, Yb: 0.220, Lu: 0.0339};
  const columns = Object.keys(values), data = {columns, rows: [values]}, standard = "spider:ree-nakamura-1974";
  const original = context.SpiderData.prepare(data, "ppm", standard);
  assert.deepEqual([...original.referenceMissing], ["Pr", "Tb", "Ho", "Tm"]);
  assert.equal(original.skipped, 0);
  assert.equal(original.samples[0].values.filter(value => value === null).length, 4);
  for (const value of original.samples[0].values.filter(value => value !== null)) assert.ok(Math.abs(value - 1) < 1e-12);
  for (const [unit, factor] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * factor]));
    const combined = context.SpiderData.prepare({columns, rows: [row]}, unit, standard, true);
    assert.equal(combined.referenceMissing.length, 0);
    for (const value of combined.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    assert.match(context.SpiderSVG.chart(combined, {title: "Custom title"}), /Pr, Tb, Ho and Tm: Haskin et al\. \(1968\)/);
  }
  assert.throws(() => context.SpiderData.prepare({columns: ["Pr"], rows: [{Pr: 1}]}, "ppm", standard), /Reference values unavailable for: Pr, Tb, Ho, Tm/);
  assert.equal(context.SpiderData.prepare({columns: ["Pr"], rows: [{Pr: 0.112}]}, "ppm", standard, true).samples[0].values[2], 1);
});

test("Boynton chondrite values normalize REE in ppm and ppb", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {La: 0.310, Ce: 0.808, Pr: 0.122, Nd: 0.600, Sm: 0.195, Eu: 0.0735, Gd: 0.259, Tb: 0.0474, Dy: 0.322, Ho: 0.0718, Er: 0.210, Tm: 0.0324, Yb: 0.209, Lu: 0.0322};
  const columns = Object.keys(values), standardId = "spider:ree-boynton-1984";
  for (const [unit, factor] of [["ppm", 1], ["ppb", 1000]]) {
    const row = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * factor]));
    const result = context.SpiderData.prepare({columns, rows: [row]}, unit, standardId);
    for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
    const svg = context.SpiderSVG.chart(result);
    assert.match(svg, /Boynton \(1984\)/);
    assert.match(svg, /Sample \/ volatile-free chondrite/);
  }
  const mixed = context.SpiderData.prepare({columns: ["La (ppm)", "Ce (ppb)", "Pr"], rows: [{"La (ppm)": 0.620, "Ce (ppb)": 808, Pr: -1}]}, "ppm", standardId);
  assert.equal(mixed.samples[0].values[0], 2);
  assert.equal(mixed.samples[0].values[1], 1);
  assert.equal(mixed.samples[0].values[2], null);
  assert.equal(mixed.skipped, 1);
  assert.ok(mixed.missing.includes("Nd"));
});

test("McDonough and Sun CI values normalize all REE in ppm and ppb", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const values = {La: 0.237, Ce: 0.613, Pr: 0.0928, Nd: 0.457, Sm: 0.148, Eu: 0.0563, Gd: 0.199, Tb: 0.0361, Dy: 0.246, Ho: 0.0546, Er: 0.160, Tm: 0.0247, Yb: 0.161, Lu: 0.0246};
  const data = {columns: Object.keys(values), rows: [values]};
  const result = context.SpiderData.prepare(data, "ppm", "spider:ree-mcdonough-sun-1995");
  for (const value of result.samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
  const ppb = {columns: data.columns, rows: [Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value * 1000]))]};
  for (const value of context.SpiderData.prepare(ppb, "ppb", "spider:ree-mcdonough-sun-1995").samples[0].values) assert.ok(Math.abs(value - 1) < 1e-12);
  assert.notEqual(context.SpiderData.prepare(data, "ppm").samples[0].values[1], 1);
  assert.match(context.SpiderSVG.chart(result), /McDonough &amp; Sun \(1995\)/);
});

test("Spider displays independent highlights and the 1× normalization reference", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const result = context.SpiderData.prepare({columns: ["La", "Ce"], rows: [{La: 23.7, Ce: 61.2}]}, "ppm");
  const svg = context.SpiderSVG.chart(result, {grid: false, highlight: true, highlightStart: "La", highlightEnd: "Ce", highlightColor: "#abcdef", extraHighlights: [{start: "Sm", end: "Eu", color: "#aabbcc", opacity: 50}]});
  assert.match(svg, /fill="#abcdef"/);
  assert.match(svg, /fill="#aabbcc" fill-opacity="0.5"/);
  assert.match(svg, /aria-label="Normalization reference 1×"/);
  assert.match(svg, />1e0<\/text>/);
  assert.doesNotMatch(context.SpiderSVG.chart(result, {referenceLine: false}), /Normalization reference 1×/);
});

test("Spider legend groups sample curves by selected column", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const result = context.SpiderData.prepare({columns: ["La", "Ce", "Group"], rows: [{La: 1, Ce: 2, Group: "Basalt"}, {La: 2, Ce: 3, Group: "Basalt"}, {La: 3, Ce: 4, Group: "Rhyolite"}, {La: 4, Ce: 5, Group: ""}]}, "ppm");
  const svg = context.SpiderSVG.chart(result, {legendColumn: "Group"});
  assert.equal((svg.match(/>Basalt<\/text>/g) || []).length, 1);
  assert.match(svg, />Rhyolite<\/text>/);
  assert.match(svg, />\(Unspecified\)<\/text>/);
  assert.deepEqual([...svg.matchAll(/<polyline [^>]*stroke="([^"]+)"/g)].map(match => match[1]), ["#1768ac", "#1768ac", "#c13b35", "#24834c"]);
});

test("Spider distinguishes repeated colors and keeps legend symbols and lines in sync", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const rows = Array.from({length: 129}, (_, index) => ({Sample: `Sample ${index + 1}`, La: 1 + index, Ce: 2 + index}));
  const result = context.SpiderData.prepare({columns: ["Sample", "La", "Ce"], rows}, "ppm");
  const svg = context.SpiderSVG.chart(result);
  const lines = [...svg.matchAll(/<polyline [^>]*stroke="([^"]+)"[^>]*?(?:stroke-dasharray="([^"]+)")?\/>/g)];
  const entries = [...svg.matchAll(/<g data-legend-item="\d+">(.*?)<\/g>/g)].map(match => match[1]);
  assert.equal(lines.length, 129);
  assert.equal(entries.length, 129);
  assert.match(entries[0], /<circle /);
  assert.match(entries[8], /<path /);
  assert.match(entries[32], /stroke-dasharray="7 3"/);
  assert.notEqual(lines[0][1], lines[128][1]);
  for (let index = 0; index < entries.length; index++) {
    const legendLine = entries[index].match(/<line [^>]*stroke="([^"]+)"[^>]*?(?:stroke-dasharray="([^"]+)")?\/>/);
    assert.equal(legendLine[1], lines[index][1]);
    assert.equal(legendLine[2], lines[index][2]);
  }
  const groupedRows = [...rows.slice(0, 9).map((row, index) => ({...row, Group: `Group ${index}`})), {...rows[8], Group: "Group 8"}];
  const grouped = context.SpiderSVG.chart(context.SpiderData.prepare({columns: ["Sample", "La", "Ce", "Group"], rows: groupedRows}, "ppm"), {legendColumn: "Group"});
  const groupedLines = [...grouped.matchAll(/<polyline [^>]*stroke="([^"]+)"[^>]*\/>/g)];
  assert.equal(groupedLines[8][1], groupedLines[9][1]);
  assert.equal((grouped.match(/>Group 8<\/text>/g) || []).length, 1);
  assert.match(grouped, /<g data-legend-item="8">.*?<path /);
  const withoutMarkers = context.SpiderSVG.chart(result, {markerSize: 0});
  const noMarkerLines = [...withoutMarkers.matchAll(/<polyline [^>]*stroke="([^"]+)"[^>]*?(?:stroke-dasharray="([^"]+)")?\/>/g)];
  assert.equal(noMarkerLines[0][1], noMarkerLines[8][1]);
  assert.equal(noMarkerLines[0][2], undefined);
  assert.equal(noMarkerLines[8][2], "7 3");
  assert.notEqual(noMarkerLines[0][1], noMarkerLines[32][1]);
  const noMarkerEntries = [...withoutMarkers.matchAll(/<g data-legend-item="\d+">(.*?)<\/g>/g)].map(match => match[1]);
  assert.match(noMarkerEntries[8], /stroke-dasharray="7 3"/);
});

test("Spider diagram with a legend is well-formed standalone SVG", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const result = context.SpiderData.prepare({columns: ["Sample", "La"], rows: [{Sample: "A & B", La: 1}]}, "ppm");
  const svg = context.SpiderSVG.chart(result);
  const parsed = spawnSync("python3", ["-c", "import sys, xml.etree.ElementTree as ET; ET.fromstring(sys.stdin.read())"], {input: svg, encoding: "utf8"});
  assert.equal(parsed.status, 0, parsed.stderr);
});

test("Spider axis options control ticks and grid in the exported SVG", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const result = context.SpiderData.prepare({columns: ["La", "Ce"], rows: [{La: 0.237, Ce: 0.612}]}, "ppm");
  const svg = context.SpiderSVG.chart(result, {ticks: "none", grid: true, gridColor: "#123456", gridStyle: "dashed", gridWidth: 2, titleSize: 21, numberSize: 15});
  assert.match(svg, /stroke="#123456" stroke-width="2" stroke-dasharray="6 4"/);
  assert.match(svg, /font-size="21"/);
  const styled = context.SpiderSVG.chart(result, {ticks: "both", tickLength: 12, tickWidth: 2, titleBold: true, titleItalic: true});
  assert.match(styled, /font-weight="bold" font-style="italic"/);
  assert.match(styled, /y1="444" x2="82" y2="456" stroke="#222" stroke-width="2"/);
  assert.doesNotMatch(context.SpiderSVG.chart(result, {grid: false}), /stroke="#dddddd"/);
});

test("Spider connects gaps and shades selected ranges without creating values", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const result = context.SpiderData.prepare({columns: ["La", "Nd", "Sm"], rows: [{La: 0.237, Nd: 0.467, Sm: 0.306}]}, "ppm");
  const separated = context.SpiderSVG.chart(result, {legend: false});
  const connected = context.SpiderSVG.chart(result, {legend: false, connectGaps: true, fill: true, fillOpacity: 25, highlight: true, highlightStart: "Nd", highlightEnd: "Ce", highlightColor: "#abcdef", highlightOpacity: 40});
  assert.equal((separated.match(/<polyline /g) || []).length, 1);
  assert.match(connected, /<polyline points="82,[^ ]+ [^ ]+ [^\"]+"/);
  assert.match(connected, /<polygon .*fill-opacity="0.25"/);
  assert.match(connected, /fill="#abcdef" fill-opacity="0.4"/);
  assert.equal((connected.match(/<circle /g) || []).length, 3);
  assert.equal(result.samples[0].values[1], null);
});

test("Selected sample means normalize visible samples independently for each element", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const rows = [{La: 0, "Ce (ppb)": 1000}, {La: 4, "Ce (ppb)": ""}, {La: 6, "Ce (ppb)": 2000}];
  const data = {columns: ["La", "Ce (ppb)", "Sample"], rows: [rows[2]], rowIndices: [2], allRows: rows, selectedRowIndices: [0, 1]};
  const result = context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean");
  assert.equal(result.samples[0].values[0], 3);
  assert.equal(result.samples[0].values[1], 2);
  assert.match(context.SpiderSVG.chart(result), /selected sample mean/);
  assert.throws(() => context.SpiderData.prepare({...data, selectedRowIndices: []}, "ppm", "spider:norm-sample-mean"), /Choose one or more reference samples/);
  assert.throws(() => context.SpiderData.prepare({...data, selectedRowIndices: [9]}, "ppm", "spider:norm-sample-mean"), /no longer available/);
  const single = context.SpiderData.prepare({columns: ["La"], rows: [{La: 2}], selectedRowIndices: [0]}, "ppm", "spider:norm-sample-mean");
  assert.doesNotMatch(context.SpiderSVG.chart(single), /NaN|Infinity/);
});

test("Selected sample mean element groups follow their reference sequences", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const row = {Pd: 2, Ce: 2, Ni: 2, La: 2, Rb: 2, Os: 2, Ag: 2};
  const data = {columns: Object.keys(row), rows: [row], selectedRowIndices: [0]};
  const prepare = (mode, customElements) => context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean", false, [0], {mode, customElements});
  assert.deepEqual(Array.from(Object.keys(prepare("ree").standard.values)), ["La", "Ce"]);
  assert.deepEqual(Array.from(Object.keys(prepare("multi").standard.values)), ["Rb", "La", "Ce"]);
  assert.deepEqual(Array.from(Object.keys(prepare("pge").standard.values)), ["Ni", "Os", "Pd"]);
  assert.deepEqual(Array.from(Object.keys(prepare("custom", ["Pd", "Ag", "La", "Rb"]).standard.values)), ["Rb", "La", "Pd", "Ag"]);
  assert.throws(() => prepare("custom", []), /Choose at least one/);
  assert.throws(() => context.SpiderData.prepare({columns: ["Ag"], rows: [{Ag: 1}]}, "ppm", "spider:norm-sample-mean", false, [0], {mode: "ree"}), /No columns match/);
});

test("User-defined references normalize mixed units and reject invalid values", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const data = {columns: ["La (ppm)", "Ce (ppb)", "Nd (ppm)"], rows: [{"La (ppm)": 2, "Ce (ppb)": 4000, "Nd (ppm)": 5}]};
  const options = {mode: "ree", referenceMode: "manual", userReference: {La: {value: "1000", unit: "ppb"}, Ce: {value: "0.0002", unit: "wt%"}}};
  const result = context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean", false, [], options);
  assert.deepEqual(Array.from(result.samples[0].values), [2, 2, null]);
  assert.deepEqual(Array.from(result.referenceMissing), ["Nd"]);
  assert.match(context.SpiderSVG.chart(result), /user-defined reference/);
  assert.throws(() => context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean", false, [], {...options, userReference: {La: {value: 0, unit: "ppm"}}}), /positive finite.*La/);
  assert.throws(() => context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean", false, [], {...options, userReference: {La: {value: "NaN", unit: "ppm"}}}), /positive finite.*La/);
  assert.throws(() => context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean", false, [], {...options, userReference: {}}), /Enter at least one/);
});

test("Dynamic normalization converts oxide inputs and averages mixed elemental and oxide rows", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const potassium = 2 * 39.0983 / (2 * 39.0983 + 15.999);
  const phosphorus = 2 * 30.973762 / (2 * 30.973762 + 5 * 15.999);
  const titanium = 47.867 / (47.867 + 2 * 15.999);
  const rows = [
    {K: 100, K2O: 9, "P2O5 (ppb)": 2000, "TiO2 (ppm)": 4, La: 1},
    {K: -1, K2O: 0.02, "P2O5 (ppb)": 4000, "TiO2 (ppm)": 8, La: 2},
    {K: "", K2O: 0.04, "P2O5 (ppb)": 6000, "TiO2 (ppm)": 12, La: 3}
  ];
  const data = {columns: Object.keys(rows[0]), rows, selectedRowIndices: [0, 1]};
  const result = context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean", false, [0, 1], {mode: "multi"});
  assert.deepEqual(Array.from(Object.keys(result.standard.values)), ["K", "La", "P", "Ti"]);
  assert.ok(Math.abs(result.standard.values.K - (100 + 200 * potassium) / 2) < 1e-10);
  assert.ok(Math.abs(result.standard.values.P - 3 * phosphorus) < 1e-12);
  assert.ok(Math.abs(result.standard.values.Ti - 6 * titanium) < 1e-12);
  assert.ok(Math.abs(result.samples[2].values[0] - 400 * potassium / result.standard.values.K) < 1e-12);
  assert.ok(Math.abs(result.samples[2].values[2] - 2) < 1e-12);
  assert.ok(Math.abs(result.samples[2].values[3] - 2) < 1e-12);
  assert.equal(result.invalidReferenceValues, 1);
  assert.match(context.SpiderSVG.chart(result), />K<\/text>/);
  assert.throws(() => context.SpiderData.prepare({columns: ["K2O", "K2O (ppm)"], rows: [{K2O: 1, "K2O (ppm)": 1}]}, "ppm", "spider:norm-sample-mean", false, [0], {mode: "multi"}), /Multiple columns match K/);
});

test("Dynamic custom and manual references use elemental values for oxide-only inputs", () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
  const potassium = 2 * 39.0983 / (2 * 39.0983 + 15.999);
  const data = {columns: ["K2O", "P2O5", "TiO2"], rows: [{K2O: 1, P2O5: 1, TiO2: 1}], selectedRowIndices: [0]};
  const selected = context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean", false, [0], {mode: "custom", customElements: ["Ti", "K"]});
  assert.deepEqual(Array.from(Object.keys(selected.standard.values)), ["K", "Ti"]);
  assert.deepEqual(Array.from(selected.samples[0].values), [1, 1]);
  const manual = context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean", false, [], {mode: "multi", referenceMode: "manual", userReference: {K: {value: 10000 * potassium, unit: "ppm"}}});
  assert.deepEqual(Array.from(Object.keys(manual.standard.values)), ["K", "P", "Ti"]);
  assert.ok(Math.abs(manual.samples[0].values[0] - 1) < 1e-12);
  assert.deepEqual(Array.from(manual.referenceMissing), ["P", "Ti"]);
});
