const fs = require("node:fs");
const vm = require("node:vm");
const context = {};
vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
const ids = [...fs.readFileSync("index.html", "utf8").matchAll(/data-action="(spider:[^"]+)"/g)].map(match => match[1]);
const columns = "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Ru Rh Pd Ag Cd In Sn Sb Te I Cs Ba La Ce Pr Nd Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Tl Pb Bi Th U Os Ir Pt Au K2O P2O5 TiO2".split(" ");
const rows = [10, 20].map(value => Object.fromEntries(columns.map(column => [column, value])));
const data = {columns, rows, allRows: rows, rowIndices: [0, 1], selectedRowIndices: [0, 1]};
const results = ["id\telement\treference\tsample10\tsample20"];
for (const id of ids) {
  const result = context.SpiderData.prepare(data, "ppm", id, false, [0, 1]);
  const elements = result.standard.diagramLabel ? Object.keys(result.standard.values) : "La Ce Pr Nd Sm Eu Gd Tb Dy Ho Er Tm Yb Lu".split(" ");
  elements.forEach((element, index) => {
    const reference = result.standard.values[element];
    if (reference > 0 && result.samples[0].values[index] !== null && result.samples[1].values[index] !== null) {
      results.push([id, element, reference, result.samples[0].values[index], result.samples[1].values[index]].join("\t"));
    }
  });
}
fs.writeFileSync(process.argv[2], results.join("\n") + "\n");
