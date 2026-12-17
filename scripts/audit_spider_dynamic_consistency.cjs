const fs = require("node:fs");
const vm = require("node:vm");

const context = {};
vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
const data = {
  columns: ["Sample", "K", "K2O"],
  rows: [{Sample: "A", K: 0, K2O: 1}, {Sample: "B", K: 100, K2O: 1}],
  selectedRowIndices: [0, 1],
};
const result = context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean", false, undefined, {mode: "multi"});
console.log(JSON.stringify({
  input: data.rows,
  referenceKppm: result.standard.values.K,
  normalizedSamples: result.samples.map(sample => ({name: sample.name, value: sample.values[0]})),
  skipped: result.skipped,
  invalidReferenceValues: result.invalidReferenceValues,
}, null, 2));
