const fs = require('node:fs');
const vm = require('node:vm');
const {spawnSync} = require('node:child_process');
const {performance} = require('node:perf_hooks');

const count = Number(process.argv[2] || 1300);
const format = process.argv[3] || 'png';
const timeout = Number(process.argv[4] || 90000);
if (!Number.isInteger(count) || count < 1 || !['png', 'jpeg', 'tiff', 'pdf', 'svg'].includes(format) || !Number.isFinite(timeout) || timeout < 1000) throw new Error('Usage: node scripts/benchmark_spider_legend_export.cjs COUNT FORMAT TIMEOUT_MS');
const context = {};
for (const file of ['SpiderStandards', 'SpiderData', 'SpiderSVG']) vm.runInNewContext(fs.readFileSync(`Script/${file}.js`, 'utf8'), context);
const columns = 'Cs Tl Rb Ba W Th U Nb Ta K La Ce Pb Pr Mo Sr P Nd F Sm Zr Hf Eu Sn Sb Ti Gd Tb Dy Li Y Ho Er Tm Yb Lu'.split(' ');
const row = Object.fromEntries(columns.map(element => [element, 1]));
const samples = context.SpiderData.prepare({columns, rows: Array(count).fill(row)}, 'ppm', 'spider:pm-sun-mcdonough-1989');
const svg = context.SpiderSVG.chart(samples, {legend: true});
const backend = `import base64, io, json, resource, sys, time
from PIL import Image
from modules.SpiderExport import export_spider
markup = sys.stdin.read()
start = time.perf_counter()
data = base64.b64decode(export_spider({'svg': markup, 'settings': {'format': sys.argv[1], 'dpi': 100, 'output_size': {'width': 400, 'height': 300, 'unit': 'px'}}})['image'])
if sys.argv[1] in ('png', 'jpeg', 'tiff'):
 with Image.open(io.BytesIO(data)) as image:
  assert image.size == (400, 300)
  assert image.format == {'png':'PNG', 'jpeg':'JPEG', 'tiff':'TIFF'}[sys.argv[1]]
elif sys.argv[1] == 'pdf':
 assert data.startswith(b'%PDF-')
else:
 assert b'<svg' in data
print(json.dumps({'export_ms':round((time.perf_counter()-start)*1000,1), 'bytes':len(data), 'peak_rss_mib':round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,1)}))`;
const start = performance.now();
const result = spawnSync('.venv/bin/python', ['-c', backend, format], {input: svg, encoding: 'utf8', maxBuffer: 1024 * 1024, timeout});
const summary = {samples: count, elements: columns.length, legend: true, format, svg_characters: svg.length, elapsed_ms: Math.round(performance.now() - start), status: result.error?.code || result.status, result: result.stdout.trim(), error: result.stderr.trim()};
console.log(JSON.stringify(summary));
if (result.status !== 0) process.exitCode = 1;
