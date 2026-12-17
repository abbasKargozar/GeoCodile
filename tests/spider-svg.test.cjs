const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const context = {};
for (const file of ["SpiderStandards.js", "SpiderData.js", "SpiderSVG.js"]) {
  vm.runInNewContext(fs.readFileSync(`Script/${file}`, "utf8"), context);
}

function sample() {
  return context.SpiderData.prepare(
    {columns: ["Sample", "La", "Ce", "Nd"], rows: [{Sample: '<sample & "one">', La: 1, Ce: "", Nd: 2}]},
    "ppm", "spider:pm-sun-mcdonough-1989"
  );
}

test("SVG rendering is deterministic and independent of the UI", () => {
  const result = sample();
  const settings = {title: "A & B", legend: true};
  const before = JSON.stringify({result, settings});
  const svg = context.SpiderSVG.chart(result, settings);
  assert.equal(context.SpiderSVG.chart(result, settings), svg);
  assert.equal(JSON.stringify({result, settings}), before);
  assert.match(svg, /^<svg /);
  assert.match(svg, /A &amp; B/);
  assert.match(svg, /&lt;sample &amp; &quot;one&quot;&gt;/);
  assert.match(svg, /data-spider-legend="true"/);
  assert.match(svg, /data-legend-resize="width"/);
  assert.doesNotMatch(svg, /NaN|Infinity/);
});

test("SVG settings control gaps, grid, highlights and reference line", () => {
  const result = sample();
  const disconnected = context.SpiderSVG.chart(result, {connectGaps: false, grid: false, legend: false, referenceLine: false});
  const connected = context.SpiderSVG.chart(result, {connectGaps: true, gridColor: "#123456", highlight: true, highlightStart: "La", highlightEnd: "Nd", highlightColor: "#abcdef"});
  assert.doesNotMatch(disconnected, /<polyline /);
  assert.doesNotMatch(disconnected, /Normalization reference 1×/);
  assert.match(connected, /<polyline /);
  assert.match(connected, /stroke="#123456"/);
  assert.match(connected, /fill="#abcdef"/);
  assert.match(connected, /Normalization reference 1×/);
});
