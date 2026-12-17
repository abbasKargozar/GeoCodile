(function(root) {
  "use strict";

  const {standards, defaultStandard} = root.SpiderStandards;
  const {elementsFor} = root.SpiderData;

  const colors = ["#1768ac", "#c13b35", "#24834c", "#963cab", "#c57610", "#008b8b", "#8a5434", "#6454a3"];
  const linePatterns = ["", "7 3", "2 3", "7 3 2 3"];
  function seriesStyle(index, markersVisible = true) {
    const markerVariants = markersVisible ? 4 : 1;
    const cycle = Math.floor(index / (colors.length * markerVariants * linePatterns.length));
    let color = colors[index % colors.length];
    if (cycle) {
      const hue = ((index % colors.length) * 45 + cycle * 137.508) % 360;
      const lightness = 0.30 + (cycle % 9) * 0.028, amplitude = 0.62 * Math.min(lightness, 1 - lightness);
      const channel = offset => {
        const position = (offset + hue / 30) % 12;
        return Math.round(255 * (lightness - amplitude * Math.max(-1, Math.min(position - 3, 9 - position, 1)))).toString(16).padStart(2, "0");
      };
      color = `#${channel(0)}${channel(8)}${channel(4)}`;
    }
    return {color, marker: Math.floor(index / colors.length) % 4, dash: linePatterns[Math.floor(index / (colors.length * markerVariants)) % linePatterns.length]};
  }
  function seriesMarker(x, y, radius, style) {
    if (radius <= 0) return "";
    const {color, marker} = style;
    if (marker === 0) return `<circle cx="${x}" cy="${y}" r="${radius}" fill="${color}"/>`;
    const path = marker === 1 ? `M${x - radius} ${y - radius}h${2 * radius}v${2 * radius}h${-2 * radius}Z` : marker === 2 ? `M${x} ${y - radius}L${x + radius} ${y + radius}H${x - radius}Z` : `M${x} ${y - radius}L${x + radius} ${y} ${x} ${y + radius} ${x - radius} ${y}Z`;
    return `<path d="${path}" fill="${color}"/>`;
  }
  const escape = value => String(value).replace(/[&<>"']/g, character => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"})[character]);

  function chart(result, settings = {}) {
    const standard = result.standard || standards[result.standardId || defaultStandard], elements = elementsFor(standard);
    let low = Infinity, high = -Infinity;
    for (const sample of result.samples) {
      for (const value of sample.values) {
        if (value === null) continue;
        const exponent = Math.log10(value);
        if (exponent < low) low = exponent;
        if (exponent > high) high = exponent;
      }
    }
    low = Math.floor(low);
    high = Math.ceil(high);
    if (settings.referenceLine !== false) { low = Math.min(low, -1); high = Math.max(high, 1); }
    if (high === low) high++;
    const left = 82, right = 860, top = 58, bottom = 450;
    const groupStyles = new Map(), legendEntries = [];
    const sampleStyles = result.samples.map((sample, index) => {
      if (!settings.legendColumn) {
        const style = seriesStyle(index, (settings.markerSize ?? 3) > 0);
        legendEntries.push({name: sample.name, ...style});
        return style;
      }
      const name = String(sample.row?.[settings.legendColumn] ?? "").trim() || "(Unspecified)";
      if (!groupStyles.has(name)) {
        const style = seriesStyle(groupStyles.size, (settings.markerSize ?? 3) > 0);
        groupStyles.set(name, style);
        legendEntries.push({name, ...style});
      }
      return groupStyles.get(name);
    });
    const legendWidth = Math.max(184, Math.min(920, 920 * (settings.legendWidth ?? 90) / 100));
    const legendColumns = Math.max(1, Math.min(4, Math.floor(legendWidth / 180), legendEntries.length || 1));
    const legendRowHeight = Math.max(26, (settings.legendSize ?? 10) * 1.5 + 8) * (settings.legendSpacing ?? 1);
    const legendHeight = 30 + Math.ceil(legendEntries.length / legendColumns) * legendRowHeight;
    const height = 510 + (settings.legend === false ? 0 : legendHeight);
    const x = index => elements.length === 1 ? (left + right) / 2 : left + index * (right - left) / (elements.length - 1);
    const yExponent = exponent => bottom - (exponent - low) / (high - low) * (bottom - top);
    const y = value => yExponent(Math.log10(value));
    const referenceLabel = standard.referenceLabel || "CI chondrite";
    const title = settings.title || `${standard.diagramLabel || "REE"} / ${referenceLabel} — ${standard.name}${result.supplemented ? ` + ${standard.supplement.name}` : ""}`;
    const axisWidth = settings.axisWidth ?? 1, numberSize = settings.numberSize ?? 13, titleSize = settings.titleSize ?? 17;
    const dash = settings.gridStyle === "dashed" ? ' stroke-dasharray="6 4"' : settings.gridStyle === "dotted" ? ' stroke-dasharray="2 3"' : "";
    const gridColor = /^#[0-9a-f]{6}$/i.test(settings.gridColor || "") ? settings.gridColor : "#dddddd";
    const gridWidth = settings.gridWidth ?? 0.7, direction = settings.ticks || "out";
    const tickLength = settings.tickLength ?? 3.5, tickWidth = settings.tickWidth ?? 0.8;
    const inward = direction === "in" ? tickLength : direction === "both" ? tickLength / 2 : 0, outward = direction === "out" ? tickLength : direction === "both" ? tickLength / 2 : 0;
    const pieces = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 920 ${height}" role="img" aria-label="${escape(referenceLabel)} normalized ${standard.diagramLabel ? "multi-element" : "rare earth element"} diagram">`, `<rect width="920" height="${height}" fill="white"/>`, `<g font-family="sans-serif" font-size="${numberSize}" fill="#222">`, `<text x="460" y="25" text-anchor="middle" font-size="${titleSize}" font-weight="${settings.titleBold ? "bold" : "normal"}" font-style="${settings.titleItalic ? "italic" : "normal"}">${escape(title)}</text>`];
    if (result.supplemented) pieces.push(`<text x="460" y="43" text-anchor="middle" font-size="10">Pr, Tb, Ho and Tm: ${escape(standard.supplement.name)}</text>`);
    const highlights = settings.highlight ? [{start: settings.highlightStart, end: settings.highlightEnd, color: settings.highlightColor, opacity: settings.highlightOpacity}, ...(settings.extraHighlights || [])] : [];
    for (const highlight of highlights) {
      const start = elements.indexOf(highlight.start), end = elements.indexOf(highlight.end);
      if (start >= 0 && end >= 0) {
        const spacing = (right - left) / (elements.length - 1);
        const from = Math.max(left, x(Math.min(start, end)) - spacing / 2), to = Math.min(right, x(Math.max(start, end)) + spacing / 2);
        const color = /^#[0-9a-f]{6}$/i.test(highlight.color || "") ? highlight.color : "#ffe08a";
        const opacity = Math.max(0, Math.min(1, Number(highlight.opacity ?? 30) / 100));
        pieces.push(`<rect x="${from}" y="${top}" width="${to - from}" height="${bottom - top}" fill="${color}" fill-opacity="${opacity}"/>`);
      }
    }
    const tickStep = Math.max(1, Math.ceil((high - low) / 12));
    for (let exponent = low; exponent <= high; exponent += tickStep) {
      const position = yExponent(exponent);
      if (settings.grid !== false) pieces.push(`<line x1="${left}" y1="${position}" x2="${right}" y2="${position}" stroke="${gridColor}" stroke-width="${gridWidth}"${dash}/>`);
      if (direction !== "none") pieces.push(`<line x1="${left - outward}" y1="${position}" x2="${left + inward}" y2="${position}" stroke="#222" stroke-width="${tickWidth}"/>`);
      pieces.push(`<text x="${left - 10}" y="${position + 4}" text-anchor="end">1e${exponent}</text>`);
    }
    elements.forEach((element, index) => {
      if (settings.grid !== false) pieces.push(`<line x1="${x(index)}" y1="${top}" x2="${x(index)}" y2="${bottom}" stroke="${gridColor}" stroke-width="${gridWidth}"${dash}/>`);
      if (direction !== "none") pieces.push(`<line x1="${x(index)}" y1="${bottom - inward}" x2="${x(index)}" y2="${bottom + outward}" stroke="#222" stroke-width="${tickWidth}"/>`);
      pieces.push(`<text x="${x(index)}" y="${bottom + 22}" text-anchor="middle">${element}</text>`);
    });
    if (settings.referenceLine !== false) pieces.push(`<line x1="${left}" y1="${y(1)}" x2="${right}" y2="${y(1)}" stroke="#4b5563" stroke-width="1.5" stroke-dasharray="6 4" aria-label="Normalization reference 1×"/>`);
    pieces.push(`<path d="M${left} ${top}V${bottom}H${right}" fill="none" stroke="#222" stroke-width="${axisWidth}"/><text transform="translate(20 255) rotate(-90)" text-anchor="middle">Sample / ${escape(referenceLabel)}</text>`);
    result.samples.forEach((sample, sampleIndex) => {
      const style = sampleStyles[sampleIndex], color = style.color;
      let segment = [];
      const flush = () => {
        if (segment.length > 1) {
          if (settings.fill) {
            const opacity = Math.max(0, Math.min(1, Number(settings.fillOpacity ?? 15) / 100));
            const firstX = segment[0].split(",")[0], lastX = segment[segment.length - 1].split(",")[0];
            pieces.push(`<polygon points="${firstX},${bottom} ${segment.join(" ")} ${lastX},${bottom}" fill="${color}" fill-opacity="${opacity}"/>`);
          }
          pieces.push(`<polyline points="${segment.join(" ")}" fill="none" stroke="${color}" stroke-width="${settings.lineWidth ?? 1.5}"${style.dash ? ` stroke-dasharray="${style.dash}"` : ""}/>`);
        }
        segment = [];
      };
      sample.values.forEach((value, index) => {
        if (value === null) { if (!settings.connectGaps) flush(); return; }
        const pointX = x(index), pointY = y(value);
        segment.push(`${pointX},${pointY}`);
        pieces.push(seriesMarker(pointX, pointY, settings.markerSize ?? 3, style));
      });
      flush();
    });
    if (settings.legend !== false && legendEntries.length) {
      const legendX = settings.legendX ?? (920 - legendWidth) / 2, legendY = settings.legendY ?? 490;
      const font = escape(settings.legendFont || "sans-serif"), size = settings.legendSize ?? 10;
      const align = settings.legendAlign === "right" ? "right" : "left";
      const background = /^#[0-9a-f]{6}$/i.test(settings.legendBackgroundColor || "") ? settings.legendBackgroundColor : "#ffffff", border = /^#[0-9a-f]{6}$/i.test(settings.legendBorderColor || "") ? settings.legendBorderColor : "#cccccc";
      const borderWidth = Math.max(0.2, Math.min(5, Number(settings.legendBorderWidth ?? 1)));
      pieces.push(`<g data-spider-legend="true" transform="translate(${legendX} ${legendY})"><title>Drag to move the legend; drag its handles to resize</title><rect data-legend-frame="true" width="${legendWidth}" height="${legendHeight}" fill="${settings.legendBackground === false ? "none" : background}" stroke="${settings.legendBorder === false ? "none" : border}" stroke-width="${borderWidth}" pointer-events="all"/><text x="${legendWidth / 2}" y="20" text-anchor="middle" font-family="${font}" font-size="${size * 1.333}" font-weight="${settings.legendBold ? "bold" : "normal"}" font-style="${settings.legendItalic ? "italic" : "normal"}">Legend</text>`);
      legendEntries.forEach((entry, index) => {
        const style = settings.legendItemStyles?.[index] || {}, cellWidth = legendWidth / legendColumns;
        const cellX = index % legendColumns * cellWidth, cellY = 30 + Math.floor(index / legendColumns) * legendRowHeight;
        const symbolX = align === "right" ? cellX + cellWidth - 14 : cellX + 14, textX = align === "right" ? symbolX - 10 : symbolX + 10;
        const radius = Math.sqrt(style.symbolSize ?? settings.legendSymbolSize ?? 60) * 0.65;
        const label = settings.legendLabels?.[index] ?? entry.name;
        const symbolY = cellY + legendRowHeight / 2;
        pieces.push(`<g data-legend-item="${index}"><rect x="${cellX}" y="${cellY}" width="${cellWidth}" height="${legendRowHeight}" fill="transparent"/><line x1="${symbolX - 8}" y1="${symbolY}" x2="${symbolX + 8}" y2="${symbolY}" stroke="${entry.color}" stroke-width="${settings.lineWidth ?? 1.5}"${entry.dash ? ` stroke-dasharray="${entry.dash}"` : ""}/>${seriesMarker(symbolX, symbolY, radius, entry)}<text x="${textX}" y="${symbolY}" dominant-baseline="middle" text-anchor="${align === "right" ? "end" : "start"}" font-family="${escape(style.font || settings.legendFont || "sans-serif")}" font-size="${(style.size ?? size) * 1.333}" font-weight="${(style.bold ?? settings.legendBold) ? "bold" : "normal"}" font-style="${(style.italic ?? settings.legendItalic) ? "italic" : "normal"}">${escape(label)}</text></g>`);
      });
      pieces.push(`<rect data-legend-resize="width" x="${legendWidth - 8}" y="0" width="8" height="${legendHeight}" fill="transparent"/><rect data-legend-resize="height" x="0" y="${legendHeight - 8}" width="${legendWidth}" height="8" fill="transparent"/><rect data-legend-grip="true" x="${legendWidth - 5}" y="${legendHeight / 2 - 8}" width="6" height="16" rx="3" fill="#087c75" opacity="0" pointer-events="none"/><rect data-legend-grip="true" x="${legendWidth / 2 - 8}" y="${legendHeight - 5}" width="16" height="6" rx="3" fill="#087c75" opacity="0" pointer-events="none"/></g>`);
    }
    pieces.push("</g></svg>");
    return pieces.join("");
  }

  root.SpiderSVG = {chart};
})(typeof window === "undefined" ? globalThis : window);
