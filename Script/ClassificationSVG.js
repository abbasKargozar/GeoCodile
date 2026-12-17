(function (root) {
  "use strict";

  const style = root.ClassificationStyle;
  const escape = value => String(value).replace(/[&<>"']/g, char => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"})[char]);

  function visibleSamples(result, definition) {
    const plane = new root.ClassificationPlane(definition, {left: 90, top: 70, width: 810, height: 490});
    return result.samples.filter(sample => plane.contains(sample));
  }

  function chart(result, definition, title = "", settings = style.defaults()) {
    const left = 90, top = 70, width = 810, height = 490, axes = definition.axes;
    const plane = new root.ClassificationPlane(definition, {left, top, width, height});
    const x = number => plane.project(number, "x"), y = number => plane.project(number, "y");
    const lines = definition.boundaries.map(points => `<polyline points="${plane.points(points)}" fill="none" stroke="#343d47" stroke-width="1.4"/>`).join("");
    const texts = definition.labels.map(([horizontal, vertical, label]) => {
      const px = x(horizontal), py = y(vertical);
      if (!Number.isFinite(px) || !Number.isFinite(py) || typeof label !== "string") throw new Error("Invalid field label.");
      return `<text x="${px}" y="${py}" text-anchor="middle" font-size="${label.length > 17 ? 10 : 12}" fill="#51606e">${label.split("|").map((part, index) => `<tspan x="${px}" dy="${index ? 12 : 0}">${escape(part)}</tspan>`).join("")}</text>`;
    }).join("");
    const ticksX = axes.x.ticks.map(tick => `<line x1="${x(tick)}" y1="${top + height}" x2="${x(tick)}" y2="${top + height + 5}" stroke="#263238"/><text x="${x(tick)}" y="${top + height + 22}" text-anchor="middle">${tick}</text>`).join("");
    const ticksY = axes.y.ticks.map(tick => `<line x1="${left - 5}" y1="${y(tick)}" x2="${left}" y2="${y(tick)}" stroke="#263238"/><text x="${left - 11}" y="${y(tick) + 4}" text-anchor="end">${tick}</text>`).join("");
    const visible = result.samples.filter(sample => plane.contains(sample));
    const {groups, sampleStyles} = style.entries(visible, settings), legend = style.legend(groups, settings);
    const describe = (sample, axis) => {
      const value = sample[axis.key], precision = axis.precision;
      const formatted = Number.isInteger(precision) && precision >= 0 && precision <= 20 ? value.toFixed(precision) : String(value);
      return `${axis.tooltip || axis.label} ${formatted}`;
    };
    const points = visible.map(sample => `<g><title>${escape(sample.name)}: ${escape(describe(sample, axes.x))}, ${escape(describe(sample, axes.y))}${definition.tooltipUnit ? ` ${escape(definition.tooltipUnit)}` : ""}</title>${style.marker(x(sample[axes.x.key]), y(sample[axes.y.key]), settings.markerSize, sampleStyles.get(sample))}</g>`).join("");
    const svgHeight = 625 + legend.height;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 990 ${svgHeight}" role="img" aria-label="${escape(definition.ariaLabel)}"><rect width="990" height="${svgHeight}" fill="white"/><g font-family="sans-serif" font-size="13" fill="#263238"><text x="495" y="30" text-anchor="middle" font-size="18">${escape(title || definition.title)}</text><rect x="${left}" y="${top}" width="${width}" height="${height}" fill="none" stroke="#263238"/>${ticksX}${ticksY}<svg x="${left}" y="${top}" width="${width}" height="${height}" viewBox="${left} ${top} ${width} ${height}" overflow="hidden">${lines}${texts}${points}</svg><text x="495" y="610" text-anchor="middle">${escape(axes.x.label)}</text><text x="23" y="315" text-anchor="middle" transform="rotate(-90 23 315)">${escape(axes.y.label)}</text>${legend.svg}</g></svg>`;
  }

  root.ClassificationSVG = {chart, visibleSamples};
})(typeof window === "undefined" ? globalThis : window);
