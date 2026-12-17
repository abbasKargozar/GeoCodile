(function (root) {
  "use strict";

  const palette = ["#1769aa", "#c23d39", "#25824f", "#993da4", "#c67510", "#008d8d", "#87543b", "#6550a0"];
  const shapes = ["circle", "square", "triangle", "diamond"];
  const escape = value => String(value).replace(/[&<>"']/g, char => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"})[char]);
  const color = value => /^#[0-9a-f]{6}$/i.test(value || "");

  function defaults() {
    return {legend: true, legendColumn: "", legendBackground: true, legendBackgroundColor: "#ffffff",
      legendBorder: true, legendBorderColor: "#cccccc", legendSize: 12, markerSize: 4.5, items: {}};
  }

  function validate(settings) {
    if (!settings || Array.isArray(settings) || typeof settings !== "object") return false;
    const keys = Object.keys(defaults());
    if (Object.keys(settings).some(key => !keys.includes(key))) return false;
    if (typeof settings.legend !== "boolean" || typeof settings.legendColumn !== "string" ||
        typeof settings.legendBackground !== "boolean" || !color(settings.legendBackgroundColor) ||
        typeof settings.legendBorder !== "boolean" || !color(settings.legendBorderColor) ||
        !Number.isFinite(settings.legendSize) || settings.legendSize < 7 || settings.legendSize > 30 ||
        !Number.isFinite(settings.markerSize) || settings.markerSize < 1 || settings.markerSize > 15 ||
        !settings.items || Array.isArray(settings.items) || typeof settings.items !== "object") return false;
    return Object.values(settings.items).every(item => item && typeof item === "object" && !Array.isArray(item) &&
      Object.keys(item).every(key => ["label", "color", "shape"].includes(key)) &&
      (item.label === undefined || typeof item.label === "string") &&
      (item.color === undefined || color(item.color)) &&
      (item.shape === undefined || shapes.includes(item.shape)));
  }

  function entries(samples, settings) {
    const groups = new Map(), sampleStyles = new Map();
    for (const sample of samples) {
      const name = settings.legendColumn ? String(sample.row?.[settings.legendColumn] ?? "").trim() || "(Unspecified)" : String(sample.name);
      const key = settings.legendColumn ? `group:${name}` : `sample:${sample.index}`;
      if (!groups.has(key)) {
        const index = groups.size, item = Object.prototype.hasOwnProperty.call(settings.items, key) ? settings.items[key] : {};
        groups.set(key, {key, name, label: item.label ?? name, color: item.color || palette[index % palette.length],
          shape: item.shape || shapes[Math.floor(index / palette.length) % shapes.length]});
      }
      sampleStyles.set(sample, groups.get(key));
    }
    return {groups: [...groups.values()], sampleStyles};
  }

  function marker(x, y, size, style) {
    const attrs = `fill="${style.color}" stroke="white" stroke-width="1"`;
    if (style.shape === "square") return `<rect x="${x - size}" y="${y - size}" width="${size * 2}" height="${size * 2}" ${attrs}/>`;
    if (style.shape === "triangle") return `<path d="M${x} ${y - size} L${x + size} ${y + size} H${x - size} Z" ${attrs}/>`;
    if (style.shape === "diamond") return `<path d="M${x} ${y - size} L${x + size} ${y} ${x} ${y + size} ${x - size} ${y} Z" ${attrs}/>`;
    return `<circle cx="${x}" cy="${y}" r="${size}" ${attrs}/>`;
  }

  function legend(groups, settings) {
    if (!settings.legend || !groups.length) return {svg: "", height: 0};
    const columns = Math.min(4, groups.length), rows = Math.ceil(groups.length / columns);
    const rowHeight = Math.max(27, settings.legendSize + 10), height = 40 + rows * rowHeight;
    const entriesSvg = groups.map((entry, index) => {
      const x = 30 + (index % columns) * 225, y = 34 + Math.floor(index / columns) * rowHeight;
      return `<g data-classification-legend-item="${index}">${marker(x, y, settings.markerSize, entry)}<text x="${x + 12}" y="${y}" dominant-baseline="middle" font-size="${settings.legendSize}">${escape(entry.label)}</text></g>`;
    }).join("");
    return {height, svg: `<g data-classification-legend="true" transform="translate(45 625)"><rect width="900" height="${height - 8}" fill="${settings.legendBackground ? settings.legendBackgroundColor : "none"}" stroke="${settings.legendBorder ? settings.legendBorderColor : "none"}"/><text x="450" y="18" text-anchor="middle" font-size="${settings.legendSize}">Legend</text>${entriesSvg}</g>`};
  }

  root.ClassificationStyle = {defaults, validate, entries, marker, legend};
})(typeof window === "undefined" ? globalThis : window);
