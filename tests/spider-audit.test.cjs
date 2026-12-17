const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const context = {};
vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
const standardIds = [...fs.readFileSync("index.html", "utf8").matchAll(/data-action="(spider:[^"]+)"/g)]
  .map(match => match[1]).filter(id => id !== "spider:norm-sample-mean");
const references = fs.readFileSync("reports/spider-comparison/geocodile-custom.tsv", "utf8").trimEnd().split("\n").slice(1)
  .map(line => line.split("\t"));

test("multi-element axes follow their documented sequence", () => {
  const longIds = ["spider:pm-sun-mcdonough-1989", "spider:nmorb-sun-mcdonough-1989"];
  const shortIds = ["spider:pyrolite-mcdonough-sun-1995", "spider:emorb-sun-mcdonough-1989", "spider:oib-sun-mcdonough-1989"];
  const crustIds = ["spider:crust-taylor-mclennan-1995-ucc", "spider:crust-taylor-mclennan-1995-lcc", "spider:crust-taylor-mclennan-1995-bcc"];
  const elements = ["K", "P", "Nd", "Sm", "Zr", "Hf"];
  const data = {columns: elements, rows: [Object.fromEntries(elements.map(element => [element, 1]))]};
  for (const id of [...longIds, ...shortIds, ...crustIds]) {
    const svg = context.SpiderSVG.chart(context.SpiderData.prepare(data, "ppm", id), {legend: false});
    const labels = [...svg.matchAll(/<text[^>]*>(K|P|Nd|Sm|Zr|Hf)<\/text>/g)].map(match => match[1]);
    assert.deepEqual(labels, shortIds.includes(id) ? ["K", "P", "Nd", "Zr", "Hf", "Sm"] : elements, id);
  }
  const dynamic = context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean", false, [0], {mode: "multi"});
  assert.deepEqual(Array.from(Object.keys(dynamic.standard.values)), elements);
});

test("multi-element charts preserve the full corresponding GCDkit axis order", () => {
  const models = {
    "spider:pm-sun-mcdonough-1989": "Primitive Mantle Long (Sun & McDonough 1989)",
    "spider:nmorb-sun-mcdonough-1989": "NMORB Long (Sun & McDonough 1989)",
    "spider:emorb-sun-mcdonough-1989": "EMORB (Sun & McDonough 1989)",
    "spider:oib-sun-mcdonough-1989": "OIB (Sun & McDonough 1989)",
    "spider:pyrolite-mcdonough-sun-1995": "Primitive mantle (McDonough & Sun 1995)"
  };
  const rows = fs.readFileSync("reports/spider-comparison/gcdkit.tsv", "utf8").trim().split(/\r?\n/).slice(1).map(line => line.split("\t"));
  for (const [id, model] of Object.entries(models)) {
    const expected = rows.filter(row => row[0] === model).map(row => row[1]);
    const data = {columns: expected, rows: [Object.fromEntries(expected.map(element => [element, 1]))]};
    const actual = Object.keys(context.SpiderData.prepare(data, "ppm", id).standard.values).filter(element => expected.includes(element));
    assert.ok(expected.length > 20, model);
    assert.deepEqual(actual, expected, model);
    if (id === "spider:pm-sun-mcdonough-1989") {
      const dynamic = context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean", false, [0], {mode: "multi"});
      assert.deepEqual(Array.from(Object.keys(dynamic.standard.values)), expected);
    }
  }
});

test("Pearce 1983 MORB reference agrees with the unchanged values in Pearce 1984", () => {
  const values = {Th: 0.2, Ce: 10, Hf: 2.4, Zr: 90, Sm: 3.3, Y: 30, Yb: 3.4};
  const data = {columns: Object.keys(values), rows: [values]};
  const result = context.SpiderData.prepare(data, "ppm", "spider:morb-pearce-1983");
  for (const [element, value] of Object.entries(values)) assert.equal(result.standard.values[element], value, element);
});

test("all static spider standards give equivalent ppm and ppb sample results", () => {
  for (const id of standardIds) {
    const element = id === "spider:sed-paas-mclennan-2001" ? "Cs" : references.find(row => row[0] === id && !/\d/.test(row[1]) && !(id === "spider:sed-paas-taylor-mclennan85" && row[1] === "Cs"))?.[1];
    assert.ok(element, id);
    const ppm = context.SpiderData.prepare({columns: [`${element} (ppm)`], rows: [{[`${element} (ppm)`]: 2}]}, "ppm", id);
    const ppb = context.SpiderData.prepare({columns: [`${element} (ppb)`], rows: [{[`${element} (ppb)`]: 2000}]}, "ppm", id);
    assert.deepEqual(Array.from(ppm.samples[0].values), Array.from(ppb.samples[0].values), id);
  }
});

test("all static spider standards omit missing, zero, negative and non-finite data", () => {
  for (const id of standardIds) {
    const element = id === "spider:sed-paas-mclennan-2001" ? "Cs" : references.find(row => row[0] === id && !/\d/.test(row[1]) && !(id === "spider:sed-paas-taylor-mclennan85" && row[1] === "Cs"))?.[1];
    const data = {columns: [element], rows: [{[element]: 1}, {[element]: 0}, {[element]: -1}, {[element]: ""}, {[element]: "NaN"}, {[element]: Infinity}]};
    const result = context.SpiderData.prepare(data, "ppm", id);
    assert.equal(result.samples.length, 1, id);
    assert.equal(result.skipped, 4, id);
    assert.ok(result.samples[0].values.some(value => value !== null && Number.isFinite(value)), id);
  }
});

test("chart escapes sample labels and supports a single highlighted element", () => {
  const data = {columns: ["Sample", "La"], rows: [{Sample: '<sample & "test">', La: 1}], selectedRowIndices: [0]};
  const result = context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean");
  const svg = context.SpiderSVG.chart(result, {highlight: true, highlightStart: "La", highlightEnd: "La"});
  assert.doesNotMatch(svg, /NaN|Infinity|<sample/);
  assert.match(svg, /&lt;sample &amp; &quot;test&quot;&gt;/);
});

test("dynamic sample mean includes zeros but ignores missing and negative values", () => {
  const data = {columns: ["La"], rows: [{La: 0}, {La: 2}, {La: ""}, {La: -5}, {La: 8}], selectedRowIndices: [0, 1, 2, 3]};
  const result = context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean");
  assert.equal(result.standard.values.La, 1);
  assert.equal(result.samples.at(-1).values[0], 8);
});

test("dynamic sample means preserve representable extreme values without overflowing", () => {
  for (const value of [Number.MIN_VALUE, Number.MAX_VALUE]) {
    const rows = [{La: value}, {La: value}];
    const result = context.SpiderData.prepare({columns: ["La"], rows}, "ppm", "spider:norm-sample-mean", false, [0, 1]);
    assert.equal(result.standard.values.La, value);
    assert.deepEqual(Array.from(result.samples, sample => sample.values[0]), [1, 1]);
    assert.doesNotMatch(context.SpiderSVG.chart(result), /NaN|Infinity/);
  }
  const rows = [{La: Number.MIN_VALUE, Ce: 1}, {La: 0, Ce: 1}, {La: 0, Ce: 1}];
  const result = context.SpiderData.prepare({columns: ["La", "Ce"], rows}, "ppm", "spider:norm-sample-mean", false, [0, 1, 2]);
  assert.equal(result.standard.values.La, 0);
  assert.ok(result.referenceMissing.includes("La"));
  assert.equal(result.standard.values.Ce, 1);
});

test("unit conversion rejects positive values that underflow to zero", () => {
  const data = {columns: ["K (ppb)", "K2O", "La"], rows: [{"K (ppb)": Number.MIN_VALUE, K2O: 1, La: 1}]};
  const result = context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean", false, [0], {mode: "multi"});
  assert.ok(result.standard.values.K > 0);
  assert.equal(result.samples[0].values[Object.keys(result.standard.values).indexOf("K")], 1);
  assert.equal(result.invalidReferenceValues, 1);
  const noFallback = context.SpiderData.prepare({columns: ["La (ppb)", "Ce"], rows: [{"La (ppb)": Number.MIN_VALUE, Ce: 1}]}, "ppm", "spider:norm-sample-mean", false, [0]);
  assert.equal(noFallback.standard.values.La, null);
  assert.equal(noFallback.invalidReferenceValues, 1);
  assert.ok(noFallback.referenceMissing.includes("La"));
  const options = {referenceMode: "manual", userReference: {La: {value: Number.MIN_VALUE, unit: "ppb"}}};
  assert.throws(() => context.SpiderData.prepare({columns: ["La"], rows: [{La: 1}]}, "ppm", "spider:norm-sample-mean", false, [], options), /La.*supported numerical range/);
});

test("dynamic references and plotted samples use the same elemental or oxide value", () => {
  const rows = [
    {Sample: "zero", K: 0, K2O: 1, P: 0, P2O5: 1, Ti: 0, TiO2: 1, La: 1},
    {Sample: "element", K: 100, K2O: 1, P: 100, P2O5: 1, Ti: 100, TiO2: 1, La: 1},
    {Sample: "fallback", K: -1, K2O: 0.01, P: "", P2O5: 0.01, Ti: "invalid", TiO2: 0.01, La: 1},
  ];
  const data = {columns: Object.keys(rows[0]), rows};
  const result = context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean", false, [0, 1, 2], {mode: "multi"});
  const elements = Object.keys(result.standard.values);
  for (const element of ["K", "P", "Ti"]) {
    const index = elements.indexOf(element);
    const reference = result.standard.values[element];
    assert.equal(result.samples[0].values[index], null, element);
    assert.equal(result.samples[1].values[index], 100 / reference, element);
    const fallbackValue = reference * 3 - 100;
    assert.ok(Math.abs(result.samples[2].values[index] - fallbackValue / reference) < 1e-12, element);
  }
  assert.equal(result.skipped, 3);
  assert.equal(result.invalidReferenceValues, 2);
  const manual = context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean", false, [], {
    mode: "multi", referenceMode: "manual", userReference: {K: {value: 50, unit: "ppm"}, La: {value: 1, unit: "ppm"}},
  });
  assert.equal(manual.samples[0].values[elements.indexOf("K")], null);
  assert.equal(manual.samples[1].values[elements.indexOf("K")], 2);
  assert.equal(manual.skipped, 1);
});

test("static elemental axes preserve zero and use oxide only for missing or invalid elements", () => {
  const columns = ["K", "K2O", "P", "P2O5", "Ti", "TiO2", "La"];
  const rows = [
    {K: 0, K2O: 1, P: 0, P2O5: 1, Ti: 0, TiO2: 1, La: 1},
    {K: "", K2O: 1, P: "", P2O5: 1, Ti: "", TiO2: 1, La: 1},
    {K: -1, K2O: 1, P: "invalid", P2O5: 1, Ti: Infinity, TiO2: 1, La: 1},
    {K: 10, K2O: 1, P: 20, P2O5: 1, Ti: 30, TiO2: 1, La: 1}
  ];
  for (const id of ["spider:crust-rudnick-gao-2003-ucc", "spider:sed-paas-taylor-mclennan85", "spider:chondrite-multi-thompson-1982"]) {
    for (const order of [columns, [...columns].reverse()]) {
      const result = context.SpiderData.prepare({columns: order, rows}, "ppm", id);
      const elements = Object.keys(result.standard.values);
      for (const [element, input] of [["K", 10], ["P", 20], ["Ti", 30]]) {
        const index = elements.indexOf(element);
        assert.equal(result.samples[0].values[index], null, `${id} ${element} zero`);
        assert.ok(result.samples[1].values[index] > 0, `${id} ${element} missing`);
        assert.equal(result.samples[2].values[index], result.samples[1].values[index], `${id} ${element} invalid`);
        assert.equal(result.samples[3].values[index], input / result.standard.values[element], `${id} ${element} priority`);
      }
      assert.equal(result.skipped, 3, id);
    }
  }
});

test("Pearce oxide axes preserve zero and fall back to elements only when necessary", () => {
  const columns = ["K", "K2O", "P", "P2O5", "Ti", "TiO2", "Sr"];
  const rows = [
    {K: 100, K2O: 0, P: 100, P2O5: 0, Ti: 100, TiO2: 0, Sr: 120},
    {K: 100, K2O: "", P: 100, P2O5: "", Ti: 100, TiO2: "", Sr: 120},
    {K: 100, K2O: -1, P: 100, P2O5: "invalid", Ti: 100, TiO2: Infinity, Sr: 120},
    {K: 100, K2O: 0.15, P: 100, P2O5: 0.12, Ti: 100, TiO2: 1.5, Sr: 120}
  ];
  for (const order of [columns, [...columns].reverse()]) {
    const result = context.SpiderData.prepare({columns: order, rows}, "ppm", "spider:morb-pearce-1983");
    const elements = Object.keys(result.standard.values);
    for (const oxide of ["K2O", "P2O5", "TiO2"]) {
      const index = elements.indexOf(oxide);
      assert.equal(result.samples[0].values[index], null, oxide);
      assert.ok(result.samples[1].values[index] > 0, oxide);
      assert.equal(result.samples[2].values[index], result.samples[1].values[index], oxide);
      assert.equal(result.samples[3].values[index], 1, oxide);
    }
    assert.equal(result.skipped, 3);
  }
});

test("spider renders 4000 samples and retains the full logarithmic range", () => {
  const columns = "Cs Tl Rb Ba W Th U Nb Ta K La Ce Pb Pr Mo Sr P Nd F Sm Zr Hf Eu Sn Sb Ti Gd Tb Dy Li Y Ho Er Tm Yb Lu".split(" ");
  const row = Object.fromEntries(columns.map(element => [element, 1]));
  const rows = Array.from({length: 4000}, () => ({...row}));
  rows[0].Cs = 0.000079;
  rows[3999].Lu = 7.4;
  const result = context.SpiderData.prepare({columns, rows}, "ppm", "spider:pm-sun-mcdonough-1989");
  const svg = context.SpiderSVG.chart(result, {legend: false});
  assert.equal(result.samples.length, 4000);
  assert.equal((svg.match(/<(?:circle|path) [^>]*fill="#[0-9a-f]{6}"\/>/g) || []).length, 4000 * 36);
  assert.equal((svg.match(/<polyline /g) || []).length, 4000);
  const colors = [...svg.matchAll(/<polyline [^>]*stroke="(#[0-9a-f]{6})"/g)].map(match => match[1]);
  for (let offset = 0; offset < 128; offset++) {
    const repeatedStyleColors = colors.filter((color, index) => index % 128 === offset);
    assert.equal(new Set(repeatedStyleColors).size, repeatedStyleColors.length);
  }
  assert.match(svg, />1e-2<\/text>/);
  assert.match(svg, />1e3<\/text>/);
  assert.doesNotMatch(svg, /NaN|Infinity/);
});

test("spider renders logarithmic ticks at both numeric extremes without invalid SVG coordinates", () => {
  const tiny = context.SpiderData.prepare({columns: ["La"], rows: [{La: 1.5e-322}]}, "ppm", "spider:crust-rudnick-gao-2003-ucc");
  assert.equal(tiny.samples[0].values[Object.keys(tiny.standard.values).indexOf("La")], Number.MIN_VALUE);
  for (const referenceLine of [true, false]) {
    const svg = context.SpiderSVG.chart(tiny, {referenceLine, legend: false});
    assert.match(svg, />1e-324<\/text>/);
    assert.doesNotMatch(svg, /NaN|Infinity/);
  }
  const data = {columns: ["La"], rows: [{La: Number.MAX_VALUE}]};
  const options = {mode: "ree", referenceMode: "manual", userReference: {La: {value: 1, unit: "ppm"}}};
  const large = context.SpiderData.prepare(data, "ppm", "spider:norm-sample-mean", false, [], options);
  const svg = context.SpiderSVG.chart(large, {referenceLine: false, legend: false});
  assert.match(svg, />1e309<\/text>/);
  assert.doesNotMatch(svg, /NaN|Infinity/);
});

test("spider omits normalized values outside the representable positive range", () => {
  const data = {columns: ["La"], rows: [{La: Number.MIN_VALUE}, {La: 31}]};
  const result = context.SpiderData.prepare(data, "ppm", "spider:crust-rudnick-gao-2003-ucc");
  assert.equal(result.skipped, 1);
  assert.equal(result.samples.length, 1);
  assert.throws(() => context.SpiderData.prepare({...data, rows: [data.rows[0]]}, "ppm", "spider:crust-rudnick-gao-2003-ucc"), /Check the input units and numerical range/);
  const options = {mode: "ree", referenceMode: "manual", userReference: {La: {value: 0.5, unit: "ppm"}}};
  assert.throws(() => context.SpiderData.prepare({columns: ["La"], rows: [{La: Number.MAX_VALUE}]}, "ppm", "spider:norm-sample-mean", false, [], options), /Check the input units and numerical range/);
});
