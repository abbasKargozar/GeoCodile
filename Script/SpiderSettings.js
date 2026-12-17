(function (root) {
  "use strict";

  class SpiderSettingsController {
    constructor({getPlot, chart, paint, draw}) {
      let appearanceTimer = null;
      let applyPendingAppearance = null;
      let currentElements = [];
      let refreshHighlights = () => {};

      function flushAppearance() {
        clearTimeout(appearanceTimer);
        appearanceTimer = null;
        if (applyPendingAppearance) { const apply = applyPendingAppearance; applyPendingAppearance = null; apply(); }
      }

      function syncLegendColumns() {
        const plot = getPlot();
        const select = document.getElementById("spider-legend-column");
        select.replaceChildren();
        for (const column of ["", ...plot.columns]) {
          const option = document.createElement("option");
          option.value = column;
          option.textContent = column || "Sample names (automatic)";
          select.appendChild(option);
        }
        if (!plot.columns.includes(plot.appearance.legendColumn)) plot.appearance.legendColumn = "";
        select.value = plot.appearance.legendColumn;
      }

      function legendNames() {
        const plot = getPlot();
        if (!plot.result) return [];
        const names = plot.result.samples.map(sample => plot.appearance.legendColumn ? String(sample.row?.[plot.appearance.legendColumn] ?? "").trim() || "(Unspecified)" : sample.name);
        return plot.appearance.legendColumn ? [...new Set(names)] : names;
      }

      function syncLegendEditor() {
        const plot = getPlot();
        const settings = plot.appearance, select = document.getElementById("spider-legend-item"), names = legendNames();
        select.replaceChildren();
        for (const [value, label] of [["", "Entire legend"], ...names.map((name, index) => [String(index), name])]) {
          const option = document.createElement("option"); option.value = value; option.textContent = label; select.appendChild(option);
        }
        if (plot.legendItem !== "" && Number(plot.legendItem) >= names.length) plot.legendItem = "";
        select.value = plot.legendItem;
        const selected = plot.legendItem !== "", style = selected ? settings.legendItemStyles[plot.legendItem] || {} : {};
        document.getElementById("spider-legend-label").disabled = !selected;
        document.getElementById("spider-legend-label").value = selected ? settings.legendLabels[plot.legendItem] ?? names[Number(plot.legendItem)] : "";
        for (const [id, value] of [["width", settings.legendWidth], ["font", style.font ?? settings.legendFont], ["size", style.size ?? settings.legendSize], ["symbol-size", style.symbolSize ?? settings.legendSymbolSize], ["align", settings.legendAlign]]) document.getElementById(`spider-legend-${id}`).value = value;
        for (const key of ["bold", "italic"]) document.getElementById(`spider-legend-${key}`).checked = style[key] ?? settings[key === "bold" ? "legendBold" : "legendItalic"];
        for (const [id, value] of [["background-color", settings.legendBackgroundColor], ["border-color", settings.legendBorderColor], ["border-width", settings.legendBorderWidth]]) document.getElementById(`spider-legend-${id}`).value = value;
        document.getElementById("spider-legend-background").checked = settings.legendBackground;
        document.getElementById("spider-legend-border").checked = settings.legendBorder;
      }

      function setup(elements) {
        const plot = getPlot();
        currentElements = elements;
        document.getElementById("spider-title-input").value = plot.appearance.title;
        document.getElementById("spider-line-width").value = plot.appearance.lineWidth;
        document.getElementById("spider-marker-size").value = plot.appearance.markerSize;
        document.getElementById("spider-legend").checked = plot.appearance.legend;
        syncLegendColumns();
        syncLegendEditor();
        for (const [id, key] of [["connect-gaps", "connectGaps"], ["fill", "fill"], ["highlight", "highlight"], ["title-bold", "titleBold"], ["title-italic", "titleItalic"]]) document.getElementById(`spider-${id}`).checked = plot.appearance[key];
        for (const id of ["spider-highlight-start", "spider-highlight-end"]) {
          const select = document.getElementById(id);
          select.replaceChildren();
          for (const element of elements) { const option = document.createElement("option"); option.value = element; option.textContent = element; select.appendChild(option); }
        }
        for (const [id, key] of [["fill-opacity", "fillOpacity"], ["highlight-start", "highlightStart"], ["highlight-end", "highlightEnd"], ["highlight-color", "highlightColor"], ["highlight-opacity", "highlightOpacity"]]) document.getElementById(`spider-${id}`).value = plot.appearance[key];
        for (const [id, key] of [["axis-width", "axisWidth"], ["number-size", "numberSize"], ["title-size", "titleSize"], ["ticks", "ticks"], ["tick-length", "tickLength"], ["tick-width", "tickWidth"], ["grid-color", "gridColor"], ["grid-width", "gridWidth"], ["grid-style", "gridStyle"]]) document.getElementById(`spider-${id}`).value = plot.appearance[key];
        document.getElementById("spider-grid").checked = plot.appearance.grid;
        document.getElementById("spider-reference-line").checked = plot.appearance.referenceLine;
        const updateAppearance = () => {
          for (const id of ["spider-line-width", "spider-marker-size", "spider-axis-width", "spider-number-size", "spider-title-size", "spider-tick-length", "spider-tick-width", "spider-grid-width", "spider-fill-opacity", "spider-highlight-opacity"]) {
            const field = document.getElementById(id);
            if (field.value === "" || !Number.isFinite(Number(field.value))) return;
          }
          const number = (id, minimum, maximum, fallback) => { const value = Number(document.getElementById(`spider-${id}`).value); return Number.isFinite(value) ? Math.max(minimum, Math.min(maximum, value)) : fallback; };
          const text = root.PlotAppearance.readTextControls({title: {text: "spider-title-input", size: "spider-title-size", bold: "spider-title-bold", italic: "spider-title-italic"}});
          text.title.text = text.title.text.trim();
          text.title.size = number("title-size", 8, 40, 17);
          const axes = root.PlotAppearance.readAxisControls("spider", {numberSize: true});
          axes.axis.width = number("axis-width", 0.3, 5, 1);
          axes.axis.numberSize = number("number-size", 7, 30, 13);
          axes.ticks.length = number("tick-length", 0, 20, 3.5);
          axes.ticks.width = number("tick-width", 0.3, 5, 0.8);
          axes.grid.width = number("grid-width", 0.2, 5, 0.7);
          const previousLegendColumn = plot.appearance.legendColumn;
          const legend = root.PlotAppearance.legendModel({group: {visible: document.getElementById("spider-legend").checked, column: document.getElementById("spider-legend-column").value}});
          plot.appearance = {...plot.appearance, ...root.PlotAppearance.spiderTextSettings(text), ...root.PlotAppearance.spiderLegendSettings(legend), lineWidth: number("line-width", 0.5, 8, 1.5), markerSize: number("marker-size", 0, 12, 3),
            ...root.PlotAppearance.spiderAxisSettings(axes),
            connectGaps: document.getElementById("spider-connect-gaps").checked, fill: document.getElementById("spider-fill").checked, fillOpacity: number("fill-opacity", 0, 100, 15), highlight: document.getElementById("spider-highlight").checked, highlightStart: document.getElementById("spider-highlight-start").value, highlightEnd: document.getElementById("spider-highlight-end").value, highlightColor: document.getElementById("spider-highlight-color").value, highlightOpacity: number("highlight-opacity", 0, 100, 30), extraHighlights: plot.appearance.extraHighlights, referenceLine: document.getElementById("spider-reference-line").checked};
          if (previousLegendColumn !== plot.appearance.legendColumn) { plot.legendItem = ""; plot.appearance.legendLabels = {}; plot.appearance.legendItemStyles = {}; syncLegendEditor(); }
          if (plot.result) { plot.svg = chart(plot.result, plot.appearance); paint(); }
          else draw();
        };
        const appearanceFields = ["spider-title-input", "spider-title-bold", "spider-title-italic", "spider-line-width", "spider-marker-size", "spider-legend", "spider-legend-column", "spider-axis-width", "spider-number-size", "spider-title-size", "spider-ticks", "spider-tick-length", "spider-tick-width", "spider-grid", "spider-reference-line", "spider-grid-color", "spider-grid-width", "spider-grid-style", "spider-connect-gaps", "spider-fill", "spider-fill-opacity", "spider-highlight", "spider-highlight-start", "spider-highlight-end", "spider-highlight-color", "spider-highlight-opacity"];
        for (const id of appearanceFields) {
          const field = document.getElementById(id);
          field.oninput = () => { clearTimeout(appearanceTimer); applyPendingAppearance = updateAppearance; appearanceTimer = setTimeout(flushAppearance, 150); };
          field.onchange = () => { clearTimeout(appearanceTimer); applyPendingAppearance = updateAppearance; flushAppearance(); };
        }
        document.getElementById("spider-legend-item").onchange = event => { plot.legendItem = event.target.value; syncLegendEditor(); };
        const updateLegend = () => {
          const settings = plot.appearance, selected = plot.legendItem !== "";
          const numeric = (id, min, max) => { const value = document.getElementById(`spider-legend-${id}`).value; return value === "" || !Number.isFinite(Number(value)) ? null : Math.max(min, Math.min(max, Number(value))); };
          const width = numeric("width", 20, 100), size = numeric("size", 5, 40), symbol = numeric("symbol-size", 2, 400);
          const borderWidth = numeric("border-width", 0.2, 5);
          if (width === null || size === null || symbol === null || borderWidth === null) return;
          const legend = root.PlotAppearance.readLegendControls("spider");
          legend.group = {};
          legend.layout = {width, align: document.getElementById("spider-legend-align").value};
          legend.frame.borderWidth = borderWidth;
          const font = document.getElementById("spider-legend-font").value.trim() || "sans-serif";
          const style = {font, size, symbolSize: symbol, bold: document.getElementById("spider-legend-bold").checked, italic: document.getElementById("spider-legend-italic").checked};
          if (selected) {
            legend.items = root.PlotAppearance.legendModel({items: {labels: settings.legendLabels, styles: settings.legendItemStyles}}).items;
            legend.items.styles[plot.legendItem] = {...legend.items.styles[plot.legendItem], ...style};
            legend.items.labels[plot.legendItem] = document.getElementById("spider-legend-label").value;
          } else legend.font = {family: font, size, symbolSize: symbol, bold: style.bold, italic: style.italic};
          Object.assign(settings, root.PlotAppearance.spiderLegendSettings(legend));
          if (plot.result) { plot.svg = chart(plot.result, settings); paint(); }
        };
        for (const id of ["width", "label", "font", "size", "symbol-size", "align", "bold", "italic", "background", "background-color", "border", "border-color", "border-width"]) {
          const field = document.getElementById(`spider-legend-${id}`);
          field.oninput = updateLegend; field.onchange = updateLegend;
        }
        const renderHighlights = () => {
          const container = document.getElementById("spider-highlight-extra");
          container.replaceChildren();
          plot.appearance.extraHighlights.forEach((highlight, index) => {
            const card = document.createElement("div"), header = document.createElement("div"), title = document.createElement("span"), remove = document.createElement("button");
            card.className = "spider-highlight-card"; header.className = "spider-highlight-card-header";
            title.textContent = `Range ${index + 2}`;
            remove.type = "button"; remove.className = "spider-highlight-remove"; remove.textContent = "×"; remove.setAttribute("aria-label", `Remove highlight range ${index + 2}`);
            remove.onclick = () => { plot.appearance.extraHighlights.splice(index, 1); renderHighlights(); updateAppearance(); };
            header.append(title, remove); card.appendChild(header);
            for (const [key, labelText] of [["start", "From element"], ["end", "To element"], ["color", "Highlight color"], ["opacity", "Highlight opacity (%)"]]) {
              const label = document.createElement("label"), field = document.createElement(key === "start" || key === "end" ? "select" : "input");
              label.textContent = labelText; label.htmlFor = `spider-highlight-${index}-${key}`; field.id = label.htmlFor;
              if (key === "start" || key === "end") for (const element of currentElements) { const option = document.createElement("option"); option.value = element; option.textContent = element; field.appendChild(option); }
              else if (key === "color") field.type = "color";
              else { field.type = "number"; field.min = "0"; field.max = "100"; }
              field.value = highlight[key];
              const update = () => { if (key === "opacity" && (field.value === "" || !Number.isFinite(Number(field.value)))) return; highlight[key] = key === "opacity" ? Math.max(0, Math.min(100, Number(field.value))) : field.value; updateAppearance(); };
              field.oninput = update; field.onchange = update;
              card.append(label, field);
            }
            container.appendChild(card);
          });
        };
        document.getElementById("spider-highlight-add").onclick = () => { plot.appearance.extraHighlights.push({start: currentElements[0], end: currentElements[0], color: "#a8d8ff", opacity: 30}); document.getElementById("spider-highlight").checked = true; renderHighlights(); updateAppearance(); };
        refreshHighlights = renderHighlights;
        renderHighlights();
      }

      function syncHighlightElements(elements) {
        const plot = getPlot();
        currentElements = elements;
        for (const [id, key] of [["spider-highlight-start", "highlightStart"], ["spider-highlight-end", "highlightEnd"]]) {
          const select = document.getElementById(id);
          select.replaceChildren();
          for (const element of elements) { const option = document.createElement("option"); option.value = element; option.textContent = element; select.appendChild(option); }
          if (!elements.includes(plot.appearance[key])) plot.appearance[key] = key === "highlightStart" ? elements[0] : elements.at(-1);
          select.value = plot.appearance[key] || "";
        }
        refreshHighlights();
      }

      Object.assign(this, {setup, flush: flushAppearance, syncLegendColumns, syncLegendEditor, syncHighlightElements});
    }

    static defaults(elements) {
      return {...root.PlotAppearance.legendDefaults(), ...root.PlotAppearance.gridDefaults(), title: "", titleBold: false, titleItalic: false, lineWidth: 1.5, markerSize: 3, legendColumn: "", legendSpacing: 1, legendFont: "sans-serif", legendSize: 10, legendBold: false, legendItalic: false, legendLabels: {}, legendItemStyles: {}, axisWidth: 1, numberSize: 13, titleSize: 17, referenceLine: true, connectGaps: true, fill: false, fillOpacity: 15, highlight: false, highlightStart: elements[0], highlightEnd: elements.at(-1), highlightColor: "#ffe08a", highlightOpacity: 30, extraHighlights: []};
    }
  }

  root.SpiderSettingsController = SpiderSettingsController;
})(typeof window === "undefined" ? globalThis : window);
