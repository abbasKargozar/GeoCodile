const fs = require('node:fs');
const vm = require('node:vm');
const {performance} = require('node:perf_hooks');

const count = Number(process.argv[2]);
if (!Number.isInteger(count) || count < 1) throw new Error('Pass a positive sample count.');
const context = {};
for (const file of ['SpiderStandards', 'SpiderData', 'SpiderSVG']) {
  vm.runInNewContext(fs.readFileSync(`Script/${file}.js`, 'utf8'), context);
}
const columns = 'Cs Tl Rb Ba W Th U Nb Ta K La Ce Pb Pr Mo Sr P Nd F Sm Zr Hf Eu Sn Sb Ti Gd Tb Dy Li Y Ho Er Tm Yb Lu'.split(' ');
const row = Object.fromEntries(columns.map(element => [element, 1]));
const rows = Array.from({length: count}, () => ({...row}));
let start = performance.now();
const result = context.SpiderData.prepare({columns, rows}, 'ppm', 'spider:pm-sun-mcdonough-1989');
const prepareMs = performance.now() - start;
start = performance.now();
const svg = context.SpiderSVG.chart(result, {legend: false});
const svgMs = performance.now() - start;
const markers = (svg.match(/<(?:circle|path) [^>]*fill="#[0-9a-f]{6}"\/>/g) || []).length;
const lines = (svg.match(/<polyline /g) || []).length;
if (result.samples.length !== count || markers !== count * columns.length || lines !== count || /NaN|Infinity/.test(svg)) {
  throw new Error('Spider output failed sample, marker, line or coordinate validation.');
}
console.log(JSON.stringify({samples: count, elements: columns.length, prepare_ms: +prepareMs.toFixed(1), svg_ms: +svgMs.toFixed(1), svg_characters: svg.length, svg_tags: (svg.match(/</g) || []).length, markers, lines, peak_rss_mib: +(process.resourceUsage().maxRSS / 1024).toFixed(1)}));
