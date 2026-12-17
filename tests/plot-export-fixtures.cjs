const fs = require("node:fs");
const vm = require("node:vm");

const spiderContext = {};
vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), spiderContext);
vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), spiderContext);
vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), spiderContext);
const data = {columns: ["La", "Ce"], rows: [{La: 2, Ce: 4}]};
const result = spiderContext.SpiderData.prepare(data, "ppm", "spider:ree-sun-mcdonough-1989");
const spider = spiderContext.SpiderSVG.chart(result);

const classificationContext = {PlotFamily: class {}, PlotWorkspace: {register() {}}};
vm.runInNewContext(fs.readFileSync("Script/ClassificationStyle.js", "utf8"), classificationContext);
vm.runInNewContext(fs.readFileSync("Script/ClassificationDefinitions.js", "utf8"), classificationContext);
vm.runInNewContext(fs.readFileSync("Script/ClassificationPlane.js", "utf8"), classificationContext);
vm.runInNewContext(fs.readFileSync("Script/ClassificationTernary.js", "utf8"), classificationContext);
vm.runInNewContext(fs.readFileSync("Script/ClassificationSVG.js", "utf8"), classificationContext);
vm.runInNewContext(fs.readFileSync("Script/ClassificationWorkflows.js", "utf8"), classificationContext);
vm.runInNewContext(fs.readFileSync("Script/ClassificationPlot.js", "utf8"), classificationContext);
const classification = classificationContext.ClassificationPlot.chart({samples: [{name: "Sample A", silica: 50, alkalis: 4, index: 0}]});
const clippingDefinition = {title: "Clipping", ariaLabel: "Clipping", axes: {
  x: {key: "x", label: "X", min: 0, max: 10, ticks: [0, 10]},
  y: {key: "y", label: "Y", min: 0, max: 10, ticks: [0, 10]}
}, boundaries: [[[-10, 5], [20, 5]]], labels: []};
const classificationClipping = classificationContext.ClassificationSVG.chart({samples: []}, clippingDefinition);
const ternary = new classificationContext.ClassificationTernary({title: "Synthetic ternary", normalization: "closure", components: [
  {key: "top", label: "A"}, {key: "left", label: "B"}, {key: "right", label: "C"}
], grid: [0.5], boundaries: [[[1, 0, 0], [0, 1, 1]]]});
const classificationTernary = ternary.chart({samples: [{name: "Sample A", index: 0, top: 1, left: 1, right: 1}]});
process.stdout.write(JSON.stringify({spider, classification, classificationClipping, classificationTernary}));
