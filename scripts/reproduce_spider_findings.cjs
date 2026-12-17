const fs = require("node:fs");
const vm = require("node:vm");

const context = {};
vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
const data = {columns: ["K2O", "P2O5", "TiO2", "La"], rows: [{K2O: 1, P2O5: 1, TiO2: 1, La: 1}], selectedRowIndices: [0]};
const dynamic = context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean", false, [0], {mode: "multi"});
console.log("Dynamic multi-element axes:", Object.keys(dynamic.standard.values).join(", "));

const columns = "Cs Tl Rb Ba W Th U Nb Ta K La Ce Pb Pr Mo Sr P Nd F Sm Zr Hf Eu Sn Sb Ti Gd Tb Dy Li Y Ho Er Tm Yb Lu".split(" ");
const row = Object.fromEntries(columns.map(element => [element, 1]));
for (const size of [1000, 4000]) {
  try {
    const result = context.SpiderData.prepare({columns, rows: Array(size).fill(row)}, "ppm", "spider:pm-sun-mcdonough-1989");
    context.SpiderSVG.chart(result, {legend: false});
    console.log(`${size} samples: rendered`);
  } catch (error) {
    console.log(`${size} samples: ${error.name}: ${error.message}`);
  }
}
const tiny = context.SpiderData.prepare({columns: ["La"], rows: [{La: 1.5e-322}]}, "ppm", "spider:crust-rudnick-gao-2003-ucc");
console.log("Subnormal sample SVG has non-finite coordinates:", /NaN|Infinity/.test(context.SpiderSVG.chart(tiny)));
