const fs = require("node:fs");
const vm = require("node:vm");
const context = {};
vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);

const mixed = {columns: ["K", "K2O", "La"], rows: [{K: 0, K2O: 1, La: 1}]};
for (const id of ["spider:crust-rudnick-gao-2003-ucc", "spider:sed-paas-taylor-mclennan85", "spider:chondrite-multi-thompson-1982"]) {
  const result = context.SpiderData.prepare(mixed, "ppm", id);
  const index = Object.keys(result.standard.values).indexOf("K");
  console.log(`${id}: K=${result.samples[0].values[index]}, skipped=${result.skipped}`);
}
const dynamic = context.SpiderData.prepare(mixed, "ppm", "spider:norm-sample-mean", false, [], {
  mode: "multi", referenceMode: "manual", userReference: {K: {value: 100, unit: "ppm"}, La: {value: 1, unit: "ppm"}}
});
console.log(`dynamic: K=${dynamic.samples[0].values[Object.keys(dynamic.standard.values).indexOf("K")]}, skipped=${dynamic.skipped}`);

const tiny = {columns: ["La"], rows: [{La: Number.MIN_VALUE}, {La: Number.MIN_VALUE}]};
try {
  const result = context.SpiderData.prepare(tiny, "ppm", "spider:norm-sample-mean", false, [0, 1]);
  console.log(`dynamic minimum reference=${result.standard.values.La}`);
} catch (error) {
  console.log(`dynamic minimum reference failed: ${error.message}`);
}

const rows = Array.from({length: 9}, (_, index) => ({Sample: `sample ${index + 1}`, La: index + 1, Ce: index + 1}));
const result = context.SpiderData.prepare({columns: ["Sample", "La", "Ce"], rows}, "ppm");
const svg = context.SpiderSVG.chart(result, {legend: false});
const curves = [...svg.matchAll(/<polyline [^>]*stroke="([^"]+)"[^>]*?(?:stroke-dasharray="([^"]+)")?\/>/g)];
const legend = context.SpiderSVG.chart(result);
const entries = [...legend.matchAll(/<g data-legend-item="\d+">(.*?)<\/g>/g)].map(match => match[1]);
console.log(`first and ninth sample: colors=${curves[0][1]}, ${curves[8][1]}; markers=${entries[0].includes("<circle ") ? "circle" : "other"}, ${entries[8].includes("<path ") ? "path" : "other"}`);
const noMarkers = context.SpiderSVG.chart(result, {legend: false, markerSize: 0});
const noMarkerCurves = [...noMarkers.matchAll(/<polyline [^>]*stroke="([^"]+)"[^>]*?(?:stroke-dasharray="([^"]+)")?\/>/g)];
console.log(`first and ninth sample without markers: line styles=${noMarkerCurves[0][2] || "solid"}, ${noMarkerCurves[8][2] || "solid"}`);
