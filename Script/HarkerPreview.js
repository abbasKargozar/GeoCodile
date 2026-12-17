(function () {
  "use strict";

  const shapes = ["square", "circle", "up", "plus", "cross", "diamond", "down", "square", "star", "diamond", "circle", "down", "square", "circle", "square", "square", "circle", "up", "diamond", "circle", "circle", "circle", "square", "diamond", "up", "down"];
  const custom = {"rectangle-open": "square", "rectangle-solid": "square", "pentagon-open": "pentagon", "pentagon-solid": "pentagon", "hexagon-open": "hexagon", "hexagon-solid": "hexagon", "star-open": "star", "star-solid": "star"};
  const approximated = new Set(["7", "8", "9", "10", "11", "12", "13", "14", "rectangle-open", "rectangle-solid"]);
  const {number} = window.HarkerData;

  function colorFor(value) {
    const text = String(value ?? "").trim();
    if (/^#[0-9a-f]{6}$/i.test(text)) return text;
    if (!/^\d+$/.test(text)) return "#2563eb";
    const code = Number(text);
    if (code < 1 || code > 49) return "#2563eb";
    const row = (code - 1) % 7, column = Math.floor((code - 1) / 7);
    if (!row) return ["#000000", "#666666", "#808080", "#999999", "#b3b3b3", "#cccccc", "#e6e6e6"][column];
    const level = column ? [0, 96, 128, 160, 192, 224, 255][column] : row === 2 ? 204 : 255;
    const channels = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 1, 1], [1, 0, 1], [1, 1, 0]][row - 1];
    return "#" + channels.map(channel => (channel * level).toString(16).padStart(2, "0")).join("");
  }

  function markerFor(value) {
    const text = String(value ?? "19");
    if (/^\d+$/.test(text) && Number(text) < shapes.length) return {shape: shapes[Number(text)], filled: Number(text) >= 15, fallback: approximated.has(text)};
    if (custom[text]) return {shape: custom[text], filled: text.endsWith("-solid"), fallback: approximated.has(text)};
    const match = /^text:(upper|lower|number|roman):([A-Za-z0-9]{1,15})$/.exec(text);
    if (match) return {shape: "text", text: match[2], filled: true, fallback: false};
    return {shape: "circle", filled: true, fallback: !["19", "", "None"].includes(text)};
  }

  function setting(value, fallback, min, max, name) {
    const result = value === undefined ? fallback : Number(value);
    if (!Number.isFinite(result) || result < min || result > max) throw new Error(`${name} must be between ${min} and ${max}.`);
    return result;
  }

  function range(values, options) {
    let min = Infinity, max = -Infinity;
    for (const value of values) if (Number.isFinite(value)) { min = Math.min(min, value); max = Math.max(max, value); }
    if (min === Infinity) { min = 0; max = 1; }
    if (min === max) { const delta = Math.abs(min) * 0.05 || 0.05; min -= delta; max += delta; }
    else { const delta = (max - min) * 0.05; min -= delta; max += delta; }
    for (const [key, assign] of [["min", value => { min = value; }], ["max", value => { max = value; }]]) {
      if (options[key] !== "" && options[key] != null) {
        const value = Number(options[key]);
        if (!Number.isFinite(value)) throw new Error("Axis limits must be finite numbers.");
        assign(value);
      }
    }
    if (min >= max) throw new Error("Axis minimum must be less than maximum.");
    return [min, max];
  }

  function ticks(min, max) {
    const rough = (max - min) / 5, magnitude = 10 ** Math.floor(Math.log10(rough));
    const ratio = rough / magnitude, step = (ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 5 ? 5 : 10) * magnitude;
    const result = [];
    for (let index = Math.ceil(min / step); index * step <= max + step * 1e-9 && result.length < 20; index++) result.push(index * step);
    return result;
  }

  function drawMarker(context, marker, color, x, y, size) {
    const radius = Math.sqrt(size) * 0.65;
    context.strokeStyle = color; context.fillStyle = color; context.lineWidth = 1;
    context.beginPath();
    if (marker.shape === "text") {
      context.font = `${Math.max(8, radius * 2)}px serif`; context.textAlign = "center"; context.textBaseline = "middle";
      context.fillText(marker.text, x, y); return;
    }
    if (marker.shape === "circle") context.arc(x, y, radius, 0, Math.PI * 2);
    else if (marker.shape === "square") context.rect(x - radius, y - radius, radius * 2, radius * 2);
    else if (marker.shape === "plus" || marker.shape === "cross") {
      if (marker.shape === "plus") { context.moveTo(x - radius, y); context.lineTo(x + radius, y); context.moveTo(x, y - radius); context.lineTo(x, y + radius); }
      else { context.moveTo(x - radius, y - radius); context.lineTo(x + radius, y + radius); context.moveTo(x - radius, y + radius); context.lineTo(x + radius, y - radius); }
    } else {
      const count = marker.shape === "diamond" ? 4 : marker.shape === "pentagon" ? 5 : marker.shape === "hexagon" ? 6 : marker.shape === "star" ? 10 : 3;
      const angle = marker.shape === "down" ? Math.PI / 2 : -Math.PI / 2;
      for (let index = 0; index < count; index++) {
        const length = marker.shape === "star" && index % 2 ? radius * 0.4 : radius;
        const px = x + Math.cos(angle + index * Math.PI * 2 / count) * length, py = y + Math.sin(angle + index * Math.PI * 2 / count) * length;
        if (!index) context.moveTo(px, py); else context.lineTo(px, py);
      }
      context.closePath();
    }
    if (marker.filled && marker.shape !== "plus" && marker.shape !== "cross") context.fill();
    context.stroke();
  }

  function render(payload, preparedIndex = null) {
    const metadata = window.HarkerData.prepareMetadata(payload);
    if (!metadata) return null;
    const {rows, x, ys, settings} = payload;
    const {components, missing, units} = metadata;
    const axisLabel = column => window.ChemicalIdentity.unit(column) ? column : `${column} (${units[column]})`;
    const fontSize = setting(settings.font_size, 10, 5, 30, "font_size");
    const titleSize = setting(settings.title_size, 11, 5, 40, "title_size");
    const xLabelSize = setting(settings.x_label_size, fontSize, 5, 40, "x_label_size");
    const xTickSize = setting(settings.x_tick_size, fontSize, 5, 40, "x_tick_size");
    const axisWidth = setting(settings.axis_width, 0.8, 0.3, 5, "axis_width");
    const tickLength = setting(settings.tick_length, 3.5, 0, 20, "tick_length") * 1.333;
    const tickWidth = setting(settings.tick_width, 0.8, 0.3, 5, "tick_width") * 1.333;
    const gridWidth = setting(settings.grid_width, 0.7, 0.2, 5, "grid_width") * 1.333;
    const tickDirection = settings.ticks || "out", gridStyle = settings.grid_style || "solid", gridColor = settings.grid_color || "#dddddd";
    if (!["out", "in", "inout", "none"].includes(tickDirection) || !["solid", "dashed", "dotted"].includes(gridStyle) || !/^#[0-9a-f]{6}$/i.test(gridColor)) throw new Error("Invalid axis or grid settings.");
    const symbolSize = setting(settings.symbol_size, 60, 2, 400, "symbol_size");
    const symbolColumn = payload.columns.find(column => column.toLowerCase() === "symbol");
    const colorColumn = payload.columns.find(column => /^(color|colour)$/i.test(column.trim()));
    const prepared = window.HarkerData.prepareSamples(payload, components, preparedIndex);
    const {incompleteCount} = prepared;
    const samples = prepared.samples.map(sample => ({...sample,
      marker: markerFor(symbolColumn ? sample.row[symbolColumn] : 19), color: colorFor(colorColumn ? sample.row[colorColumn] : null)}));
    const fallbacks = new Set();
    const legends = new Map();
    samples.forEach((sample, index) => {
      if (sample.marker.fallback) fallbacks.add(String(sample.row[symbolColumn] ?? "None"));
      if (settings.legend_column && Number.isFinite(sample.x) && sample.values.some(Number.isFinite)) {
        const value = sample.row[settings.legend_column];
        if (value && typeof value === "object") throw new Error("Legend values must be text or numbers.");
        const label = String(value ?? "").trim() || "(Unspecified)";
        const key = JSON.stringify([label, sample.marker.shape, sample.marker.text, sample.marker.filled, sample.color]);
        if (!legends.has(key)) legends.set(key, {id: index, label, marker: sample.marker, color: sample.color});
      }
    });
    if (legends.size > 24) throw new Error("The legend has more than 24 group and symbol combinations; choose a more specific filter or grouping column.");
    const columns = Math.min(3, ys.length), panelRows = Math.ceil(ys.length / columns), panelWidth = 410, panelHeight = 345;
    const width = columns * panelWidth;
    const legendWidth = width * setting(settings.legend_width, 0.9, 0.2, 1, "legend_width");
    const legendFontSize = setting(settings.legend_font_size, fontSize, 5, 40, "legend_font_size");
    const legendFont = settings.legend_font || settings.font || "DejaVu Sans";
    const legendSymbolSize = setting(settings.legend_symbol_size, symbolSize, 2, 400, "legend_symbol_size");
    const legendAlign = settings.legend_align || "left";
    if (!["left", "right"].includes(legendAlign)) throw new Error("Invalid legend alignment.");
    const itemStyles = settings.legend_item_styles || {};
    const largestLegendFont = Math.max(legendFontSize, ...Object.values(itemStyles).map(style => setting(style.size, legendFontSize, 5, 40, "legend item font size")));
    const largestLegendSymbol = Math.max(legendSymbolSize, ...Object.values(itemStyles).map(style => setting(style.symbol_size, legendSymbolSize, 2, 400, "legend item symbol size")));
    const legendSpacing = setting(settings.legend_row_spacing, 1, 0.75, 3, "legend_row_spacing");
    const legendRowHeight = Math.max(largestLegendFont * 1.333 + 8, Math.sqrt(largestLegendSymbol) * 1.3 + 8, 26 * legendSpacing);
    const legendHeaderHeight = Math.max(30, legendFontSize * 1.333 + 12);
    const legendColumns = Math.max(1, Math.min(4, legends.size, Math.floor(legendWidth / 180)));
    const legendHeight = legends.size ? Math.ceil(legends.size / legendColumns) * (legendRowHeight + 4) + legendHeaderHeight + 15 : 0;
    const height = panelRows * panelHeight + 45 + legendHeight;
    const canvas = document.createElement("canvas"); canvas.width = width * 2; canvas.height = height * 2;
    const context = canvas.getContext("2d");
    context.scale(2, 2);
    const font = settings.font || "DejaVu Sans";
    const setFont = (size, bold = settings.font_bold, italic = settings.font_italic) => { context.font = `${italic ? "italic " : ""}${bold ? "bold " : ""}${size * 1.333}px ${JSON.stringify(font)}, sans-serif`; };
    context.fillStyle = "white"; context.fillRect(0, 0, width, height);
    context.fillStyle = "black"; context.textAlign = "center"; context.textBaseline = "middle";
    let title = payload.basis === "raw" ? "As reported" : "Anhydrous: available major oxides normalized to 100 wt.%";
    if (payload.basis === "anhydrous" && (missing.length || (incompleteCount && payload.allow_incomplete_rows))) title += " — partial compositions";
    setFont(titleSize, settings.title_bold ?? settings.font_bold, settings.title_italic ?? settings.font_italic); context.fillText(settings.title || `${x} variation diagrams — ${title}`, width / 2, 20);
    const diagnostics = [], points = [], editRegions = [{section: "title", bounds: [0, 0, 1, Math.min(45 / height, 1)]}];
    ys.forEach((column, panel) => {
      const options = settings.y_axes?.[column] || {};
      const labelSize = setting(options.label_size || undefined, fontSize, 5, 40, "Y axis label size");
      const tickSize = setting(options.tick_size || undefined, fontSize, 5, 40, "Y axis numbers size");
      const valid = samples.filter(sample => Number.isFinite(sample.x) && Number.isFinite(sample.values[panel]));
      diagnostics.push({column, plotted: valid.length, excluded: samples.length - valid.length});
      const [xmin, xmax] = range(valid.map(sample => sample.x), {min: settings.x_min, max: settings.x_max});
      const [ymin, ymax] = range(valid.map(sample => sample.values[panel]), options);
      const xTicks = ticks(xmin, xmax), yTicks = ticks(ymin, ymax);
      const tickText = tick => Number(tick.toPrecision(6)).toString();
      setFont(tickSize);
      const yTickWidth = Math.max(0, ...yTicks.map(tick => context.measureText(tickText(tick)).width));
      const labelHeight = labelSize * 1.333, xTickHeight = xTickSize * 1.333, xLabelHeight = xLabelSize * 1.333;
      const leftMargin = Math.max(78, yTickWidth + labelHeight + 23);
      const bottomMargin = Math.max(48, xTickHeight + xLabelHeight + 21);
      const left = (panel % columns) * panelWidth + leftMargin, top = Math.floor(panel / columns) * panelHeight + 56;
      const plotWidth = Math.max(1, panelWidth - leftMargin - 22), plotHeight = Math.max(1, panelHeight - 56 - bottomMargin);
      editRegions.push({section: "y-axes", column, bounds: [(panel % columns) * panelWidth / width, top / height, leftMargin / width, plotHeight / height]});
      editRegions.push({section: "x-axis", bounds: [left / width, (top + plotHeight) / height, plotWidth / width, bottomMargin / height]});
      editRegions.push({section: "panel", column, bounds: [left / width, top / height, plotWidth / width, plotHeight / height]});
      const px = value => left + (value - xmin) / (xmax - xmin) * plotWidth;
      const py = value => top + plotHeight - (value - ymin) / (ymax - ymin) * plotHeight;
      if (settings.grid !== false) {
        context.strokeStyle = gridColor; context.lineWidth = gridWidth;
        context.setLineDash(gridStyle === "dashed" ? [6, 4] : gridStyle === "dotted" ? [2, 3] : []);
        for (const tick of xTicks) { context.beginPath(); context.moveTo(px(tick), top); context.lineTo(px(tick), top + plotHeight); context.stroke(); }
        for (const tick of yTicks) { context.beginPath(); context.moveTo(left, py(tick)); context.lineTo(left + plotWidth, py(tick)); context.stroke(); }
        context.setLineDash([]);
      }
      context.strokeStyle = "black"; context.lineWidth = axisWidth * 1.333; context.strokeRect(left, top, plotWidth, plotHeight);
      if (tickDirection !== "none") {
        const inward = tickDirection === "in" ? tickLength : tickDirection === "inout" ? tickLength / 2 : 0;
        const outward = tickDirection === "out" ? tickLength : tickDirection === "inout" ? tickLength / 2 : 0;
        context.lineWidth = tickWidth;
        for (const tick of xTicks) { context.beginPath(); context.moveTo(px(tick), top + plotHeight - inward); context.lineTo(px(tick), top + plotHeight + outward); context.stroke(); }
        for (const tick of yTicks) { context.beginPath(); context.moveTo(left - outward, py(tick)); context.lineTo(left + inward, py(tick)); context.stroke(); }
      }
      context.fillStyle = "black"; context.textBaseline = "top"; context.textAlign = "center"; setFont(xTickSize);
      for (const tick of xTicks) context.fillText(tickText(tick), px(tick), top + plotHeight + 5);
      context.textBaseline = "middle"; context.textAlign = "right"; setFont(tickSize);
      for (const tick of yTicks) context.fillText(tickText(tick), left - 7, py(tick));
      context.textAlign = "center"; context.textBaseline = "middle"; setFont(xLabelSize, settings.x_label_bold ?? settings.font_bold, settings.x_label_italic ?? settings.font_italic);
      context.fillText(settings.x_label || (preparedIndex ? x : payload.trace ? axisLabel(x) : `${x} (wt.%)`), left + plotWidth / 2, top + plotHeight + 13 + xTickHeight + xLabelHeight / 2);
      context.save(); context.translate(left - 15 - yTickWidth - labelHeight / 2, top + plotHeight / 2); context.rotate(-Math.PI / 2); setFont(labelSize, options.label_bold ?? settings.font_bold, options.label_italic ?? settings.font_italic);
      context.fillText(options.label || (payload.trace ? axisLabel(column) : `${column} (wt.%)`), 0, 0); context.restore();
      context.save(); context.beginPath(); context.rect(left, top, plotWidth, plotHeight); context.clip(); context.globalAlpha = 0.85;
      samples.forEach((sample, index) => {
        const value = sample.values[panel];
        if (!Number.isFinite(sample.x) || !Number.isFinite(value)) return;
        const xpos = px(sample.x), ypos = py(value);
        drawMarker(context, sample.marker, sample.color, xpos, ypos, symbolSize);
        if (xpos >= left && xpos <= left + plotWidth && ypos >= top && ypos <= top + plotHeight) points.push([index, xpos / width, ypos / height, column, sample.x, value]);
      });
      context.restore();
      context.fillStyle = "black"; context.textAlign = "left"; context.textBaseline = "bottom"; context.direction = "inherit"; setFont(fontSize);
      samples.forEach((sample, index) => {
        const label = settings.sample_labels?.[index], value = sample.values[panel];
        if (label == null || label === "" || !Number.isFinite(sample.x) || !Number.isFinite(value)) return;
        const xpos = px(sample.x), ypos = py(value);
        if (xpos >= left && xpos <= left + plotWidth && ypos >= top && ypos <= top + plotHeight) context.fillText(String(label), xpos + 8, ypos - 8);
      });
      if (!valid.length) { context.fillStyle = "black"; context.textAlign = "center"; setFont(fontSize); context.fillText("No valid samples", left + plotWidth / 2, top + plotHeight / 2); }
    });
    let legendBounds = null, legendItems = [];
    if (legends.size) {
      const entries = [...legends.values()], count = legendColumns, legendRows = Math.ceil(entries.length / count);
      const boxHeight = legendHeaderHeight + legendRows * legendRowHeight;
      const center = settings.legend_position || [0.5, (legendHeight / 2) / height];
      const left = center[0] * width - legendWidth / 2, top = (1 - center[1]) * height - boxHeight / 2;
      const backgroundColor = settings.legend_background_color || "#ffffff", borderColor = settings.legend_border_color || "#cccccc";
      if (!/^#[0-9a-f]{6}$/i.test(backgroundColor) || !/^#[0-9a-f]{6}$/i.test(borderColor)) throw new Error("Invalid legend colors.");
      const borderWidth = setting(settings.legend_border_width, 1, 0.2, 5, "legend_border_width");
      context.save();
      if (settings.legend_background !== false) { context.fillStyle = backgroundColor; context.fillRect(left, top, legendWidth, boxHeight); }
      if (settings.legend_border !== false) { context.strokeStyle = borderColor; context.lineWidth = borderWidth; context.strokeRect(left, top, legendWidth, boxHeight); }
      context.restore();
      const legendStyle = (bold, italic) => `${italic ? "italic " : ""}${bold ? "bold " : ""}`;
      const legendBold = settings.legend_bold ?? settings.font_bold, legendItalic = settings.legend_italic ?? settings.font_italic;
      const setLegendFont = () => { context.font = `${legendStyle(legendBold, legendItalic)}${legendFontSize * 1.333}px ${JSON.stringify(legendFont)}, sans-serif`; };
      context.fillStyle = "black"; context.textAlign = "center"; context.textBaseline = "middle"; setLegendFont(); context.fillText("Legend", left + legendWidth / 2, top + legendHeaderHeight / 2);
      entries.forEach((entry, index) => {
        const cellWidth = legendWidth / count, row = Math.floor(index / count), cellLeft = left + (index % count) * cellWidth;
        const label = settings.legend_labels?.[entry.id] ?? entry.label;
        const style = itemStyles[entry.id] || {};
        const itemSymbolSize = style.symbol_size ?? legendSymbolSize, radius = Math.sqrt(itemSymbolSize) * 0.65;
        const rightAligned = legendAlign === "right";
        const xpos = rightAligned ? cellLeft + cellWidth - Math.max(15, radius + 5) : cellLeft + Math.max(15, radius + 5);
        const ypos = top + legendHeaderHeight + row * legendRowHeight + legendRowHeight / 2;
        const textX = xpos + (rightAligned ? -1 : 1) * (radius + 7);
        drawMarker(context, entry.marker, entry.color, xpos, ypos, itemSymbolSize); context.fillStyle = "black";
        context.font = `${legendStyle(style.bold ?? legendBold, style.italic ?? legendItalic)}${(style.size ?? legendFontSize) * 1.333}px ${JSON.stringify(style.font || legendFont)}, sans-serif`; context.textAlign = legendAlign;
        context.direction = rightAligned ? "rtl" : "ltr";
        context.fillText(label, textX, ypos, Math.max(1, rightAligned ? textX - cellLeft - 3 : cellLeft + cellWidth - textX - 3));
        legendItems.push({id: entry.id, label, bounds: [cellLeft / width, (top + legendHeaderHeight + row * legendRowHeight) / height, cellWidth / width, legendRowHeight / height]});
      });
      context.direction = "inherit";
      legendBounds = [left / width, top / height, legendWidth / width, boxHeight / height];
    }
    const auditColumns = payload.basis === "anhydrous" ? components : [x, ...ys];
    const audit = preparedIndex ? (payload.include_audit ? preparedIndex.audit : null) : !payload.include_audit ? null : {
      engine: "GeoCodile browser preview", basis: payload.basis, unit: payload.trace ? units : "wt.% (assumed when not specified)",
      x, y: ys, components, missing_components: missing,
      formula: payload.basis === "anhydrous" ? "normalized oxide = valid input oxide / sum of valid components × 100" : "Values are plotted as reported; no normalization is applied.",
      allow_partial_oxides: !!payload.allow_partial_oxides, allow_incomplete_rows: !!payload.allow_incomplete_rows,
      samples: samples.map(sample => {
        const input = Object.fromEntries(auditColumns.map(column => [column, sample.row[column] ?? null]));
        const cleaned = Object.fromEntries(auditColumns.map(column => [column, Number.isFinite(number(sample.row[column])) ? number(sample.row[column]) : null]));
        const sum = payload.basis === "anhydrous" ? Object.values(cleaned).reduce((total, value) => total + (value ?? 0), 0) : null;
        return {input, valid_input: cleaned, component_sum: sum,
          normalized: sample.normalized && Object.fromEntries(Object.entries(sample.normalized).map(([column, value]) => [column, Number.isFinite(value) ? value : null])),
          panels: Object.fromEntries(ys.map((column, index) => {
            const plotted = Number.isFinite(sample.x) && Number.isFinite(sample.values[index]);
            let reason = null;
            if (!plotted) {
              const invalid = auditColumns.filter(key => cleaned[key] === null);
              reason = payload.basis === "anhydrous" && !(sum > 0) ? "No positive component sum"
                : payload.basis === "anhydrous" && !payload.allow_incomplete_rows && invalid.length ? `Incomplete composition: ${invalid.join(", ")}`
                : `Missing, nonnumeric, nonfinite or negative axis value: ${[x, column].filter(key => cleaned[key] === null).join(", ")}`;
            }
            return [column, {plotted, x: Number.isFinite(sample.x) ? sample.x : null, y: Number.isFinite(sample.values[index]) ? sample.values[index] : null, reason}];
          }))};
      })
    };
    return {image: canvas.toDataURL("image/png"), diagnostics, points, edit_regions: editRegions, legend_bounds: legendBounds, legend_items: legendItems,
      basis: payload.basis, components, fallback_symbols: [...fallbacks].sort(), missing, incomplete_count: incompleteCount, audit};
  }

  window.HarkerPreview = {render};
})();
