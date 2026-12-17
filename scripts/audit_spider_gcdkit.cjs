const fs = require("node:fs");
const vm = require("node:vm");

const matches = {
  "spider:ree-mcdonough-sun-1995": "REE chondrite (McDonough & Sun 1995)",
  "spider:ree-boynton-1984": "REE chondrite (Boynton 1984)",
  "spider:ree-nakamura-1974": "REE chondrite (Nakamura 1974)",
  "spider:ree-anders-grevesse-1989": "REE chondrite (Anders & Grevesse 1989)",
  "spider:ree-palme-oneill-2014": "REE chondrite (Palme & O'Neill 2014)",
  "spider:pm-sun-mcdonough-1989": "Primitive Mantle Long (Sun & McDonough 1989)",
  "spider:pyrolite-mcdonough-sun-1995": "Primitive mantle (McDonough & Sun 1995)",
  "spider:nmorb-sun-mcdonough-1989": "NMORB Long (Sun & McDonough 1989)",
  "spider:emorb-sun-mcdonough-1989": "EMORB (Sun & McDonough 1989)",
  "spider:oib-sun-mcdonough-1989": "OIB (Sun & McDonough 1989)",
  "spider:morb-pearce-1983": "MORB (Pearce 1983)",
  "spider:org-pearce-1984": "ORG (Pearce et al. 1984)",
  "spider:chondrite-multi-thompson-1982": "Chondrites (Thompson 1982)",
  "spider:crust-taylor-mclennan-1995-ucc": "Upper Continental Crust (Taylor & McLennan 1995)",
  "spider:crust-taylor-mclennan-1995-lcc": "Lower Continental Crust (Taylor & McLennan 1995)",
  "spider:crust-taylor-mclennan-1995-bcc": "Bulk Continental Crust (Taylor & McLennan 1995)"
};
const lines = fs.readFileSync(process.argv[2], "utf8").trimEnd().split("\n").slice(1);
const reference = lines.map(line => {
  const [model, element, standard, sample10, sample20] = line.split("\t");
  return {model, element, standard: Number(standard), sample10: Number(sample10), sample20: Number(sample20)};
});
const custom = new Map();
for (const line of fs.readFileSync("reports/spider-comparison/gcdkit-custom.tsv", "utf8").trimEnd().split("\n").slice(1)) {
  const [id, element, sample10, sample20] = line.split("\t");
  custom.set(`${id}\t${element}`, [Number(sample10), Number(sample20)]);
}
const customCounts = new Map();
for (const line of fs.readFileSync("reports/spider-comparison/geocodile-custom.tsv", "utf8").trimEnd().split("\n").slice(1)) {
  const [id, element, , sample10, sample20] = line.split("\t");
  const expected = custom.get(`${id}\t${element}`);
  if (!expected) throw new Error(`Missing custom GCDkit result: ${id} ${element}`);
  if (![...expected, Number(sample10), Number(sample20)].every(Number.isFinite)) throw new Error(`Invalid custom result: ${id} ${element}`);
  const count = customCounts.get(id) || {total: 0, different: 0};
  count.total++;
  if (Math.max(Math.abs(Number(sample10) / expected[0] - 1), Math.abs(Number(sample20) / expected[1] - 1)) > 1e-8) count.different++;
  customCounts.set(id, count);
}
const context = {};
vm.runInNewContext(fs.readFileSync("Script/SpiderStandards.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderData.js", "utf8"), context);
vm.runInNewContext(fs.readFileSync("Script/SpiderSVG.js", "utf8"), context);
const html = fs.readFileSync("index.html", "utf8");
const entries = [...html.matchAll(/data-action="(spider:[^"]+)"[^>]*>([^<]+)<\/li>/g)]
  .map(match => ({id: match[1], title: match[2].replaceAll("&amp;", "&")}));
const elements = [...new Set(reference.map(row => row.element).concat("La Ce Pr Nd Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Y Ni Os Ir Ru Rh Pt Pd Au Cu K2O P2O5 TiO2".split(" ")))];
const rows = [10, 20].map(value => Object.fromEntries(elements.map(element => [element, value])));
const data = {columns: elements, rows, allRows: rows, rowIndices: [0, 1], selectedRowIndices: [0, 1]};
const detail = ["standard\tmodel\telement\tgeocodile_reference\tgcdkit_reference\tgeocodile_10\tgcdkit_10\trelative_difference"];
const report = ["# مقایسه نمودارهای Spider با GCDkit 6.3.0", "", "دو نمونه مصنوعی با مقدار ۱۰ و ۲۰ برای هر ستون، واحد ppm برای عناصر و wt% برای اکسیدها، با تابع واقعی `spider(..., plot=FALSE)` در GCDkit و تابع `SpiderData.prepare` مقایسه شدند. هر عنصر مشترک مستقلاً بر اساس نام آن تطبیق داده شده است؛ تعداد اختلاف‌ها بر اساس آستانه نسبی ۱e-۸ محاسبه شده است. این آزمون ترتیب محورها، ظاهر و خروجی ترسیمی را تأیید نمی‌کند.", "", "آزمون سفارشی مقادیر مرجع GeoCodile را به GCDkit می‌دهد و فقط محاسبات را مقایسه می‌کند؛ بنابراین صحت مستقل مقادیر مرجع را اثبات نمی‌کند. نتیجه به شکل تعداد عناصر / تعداد اختلاف آمده است.", "", "| نمودار GeoCodile | مرجع داخلی GCDkit | عناصر مشترک | اختلاف داخلی | آزمون سفارشی |", "|---|---|---:|---:|---:|"];
for (const entry of entries) {
  const model = matches[entry.id];
  const customResult = customCounts.get(entry.id);
  const customLabel = customResult ? `${customResult.total} / ${customResult.different}` : "انجام نشد";
  let prepared;
  try { prepared = context.SpiderData.prepare(data, "ppm", entry.id); }
  catch (error) {
    report.push(`| ${entry.title} | ${model || "معادل داخلی شناسایی نشد"} | — | ${entry.id.includes("sample-mean") ? "نیازمند تنظیم نمونه مرجع" : `خطا: ${error.message}`} | ${customLabel} |`);
    continue;
  }
  if (!model) { report.push(`| ${entry.title} | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | ${customLabel} |`); continue; }
  const standard = prepared.standard.values;
  const ownElements = prepared.standard.diagramLabel ? Object.keys(standard) : "La Ce Pr Nd Sm Eu Gd Tb Dy Ho Er Tm Yb Lu".split(" ");
  let count = 0, different = 0;
  for (const expected of reference.filter(row => row.model === model)) {
    const index = ownElements.indexOf(expected.element);
    if (index < 0 || !Number.isFinite(expected.standard) || expected.standard <= 0 || !standard[expected.element]) continue;
    const actual10 = prepared.samples[0].values[index], actual20 = prepared.samples[1].values[index];
    if (actual10 === null || actual20 === null || !Number.isFinite(expected.sample10) || !Number.isFinite(expected.sample20)) continue;
    const difference = Math.max(Math.abs(actual10 / expected.sample10 - 1), Math.abs(actual20 / expected.sample20 - 1));
    count++;
    if (difference > 1e-8) different++;
    detail.push([entry.id, model, expected.element, standard[expected.element], expected.standard, actual10, expected.sample10, difference].join("\t"));
  }
  report.push(`| ${entry.title} | ${model} | ${count} | ${different} | ${customLabel} |`);
}
report.push("", "## موارد اختلاف مرجع داخلی", "", "| نمودار | عنصر | مرجع GeoCodile | مرجع GCDkit |", "|---|---|---:|---:|");
for (const row of detail.slice(1)) {
  const [id, , element, ownReference, gcdReference, , , difference] = row.split("\t");
  if (Number(difference) > 1e-8) report.push(`| ${id} | ${element} | ${ownReference} | ${gcdReference} |`);
}
report.push("", "مقادیر خام GCDkit در `gcdkit.tsv` و اختلاف‌های عنصر به عنصر در `details.tsv` ثبت شده‌اند. نبود معادل در جدول به معنی نبود روش مشابه یا خطای GeoCodile نیست. تفاوت دو استاندارد همنام نیز لزوماً خطای یکی از برنامه‌ها نیست و به بررسی منبع اصلی نیاز دارد.", "", "آزمون از نمونه‌های مثبت و کامل استفاده می‌کند. داده مفقود، صفر، مقادیر منفی، واحدهای ترکیبی، محاسبه مستقل میانگین پویا، ترتیب عناصر و رسم بصری در GCDkit در این مقایسه بررسی نشده‌اند. در آزمون سفارشی میانگین مرجع محاسبه‌شده توسط GeoCodile به GCDkit داده می‌شود؛ بنابراین خودِ محاسبه میانگین به صورت مستقل آزمون نشده است.", "");
fs.writeFileSync(process.argv[3], report.join("\n"));
fs.writeFileSync(process.argv[4], detail.join("\n") + "\n");
