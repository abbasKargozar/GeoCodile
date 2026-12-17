const fs = require("node:fs");
const vm = require("node:vm");
const {spawnSync} = require("node:child_process");

const context = {};
vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
const columns = "Cs Tl Rb Ba W Th U Nb Ta K La Ce Pb Pr Mo Sr P Nd F Sm Zr Hf Eu Sn Sb Ti Gd Tb Dy Li Y Ho Er Tm Yb Lu".split(" ");
const row = Object.fromEntries(columns.map(element => [element, 1]));
const backend = `import base64, io, re, sys, xml.etree.ElementTree as ET
from modules.SpiderExport import export_spider
from PIL import Image
output_format = sys.argv[1]
count = int(sys.argv[2])
settings = {'format': output_format, 'dpi': 100, 'output_size': {'width': 400, 'height': 300, 'unit': 'px'}}
markup = sys.stdin.read()
content = base64.b64decode(export_spider({'svg': markup, 'settings': settings})['image'])
if output_format == 'svg':
 markers = re.findall(r'<(?:circle|path) [^>]*fill="#[0-9a-f]{6}"/>', markup)
 assert len(markers) >= count * 36
 exported = ET.fromstring(content)
 exported_markers = [element for element in exported.iter() if element.tag.rsplit('}', 1)[-1] in ('circle', 'path') and re.fullmatch(r'#[0-9a-f]{6}', element.get('fill', ''))]
 assert len(exported_markers) == len(markers)
elif output_format == 'pdf':
 assert content.startswith(b'%PDF-')
else:
 with Image.open(io.BytesIO(content)) as image:
  assert image.format == {'png': 'PNG', 'jpeg': 'JPEG', 'tiff': 'TIFF'}[output_format]
  assert image.size == (400, 300)
print('verified')`;
const counts = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [1000, 1300, 4000];
for (const count of counts) {
  const result = context.SpiderData.prepare({columns, rows: Array(count).fill(row)}, "ppm", "spider:pm-sun-mcdonough-1989");
  for (const legend of count === 1300 ? [false, true] : [false]) {
    const svg = context.SpiderSVG.chart(result, {legend});
    const formats = count === 1300 && !legend ? ["svg", "png", "jpeg", "tiff", "pdf"] : count === 1000 ? ["svg"] : ["svg", "png"];
    for (const format of formats) {
      const process = spawnSync(".venv/bin/python", ["-c", backend, format, String(count)], {input: svg, encoding: "utf8", maxBuffer: 1024 * 1024});
      if (process.status !== 0) throw new Error(process.stderr || `Backend exited ${process.status}`);
      console.log(`${count} samples: ${svg.length} characters; legend ${legend}; ${format} export ${process.stdout.trim()}`);
    }
  }
}
