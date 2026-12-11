(function () {
  "use strict";

  const majorNames = ["SiO2", "TiO2", "Al2O3", "FeOT", "Fe2O3T", "FeO", "Fe2O3", "MnO", "MgO", "CaO", "Na2O", "K2O", "P2O5"];
  const axes = {"harker:xaxis-sio2": "SiO2", "harker:xaxis-mgo": "MgO", "harker:xaxis-al2o3": "Al2O3", "harker:xaxis-tio2": "TiO2", "harker:xaxis-caO": "CaO"};
  const indices = {
    "harker:xaxis-thornton-tuttle-di": {name: "di", label: "DI (provided normative minerals)", reference: "Thornton & Tuttle (1960), p. 665: sum of normative Qz, Or, Ab, Ne, Lc and Kp. Requires precomputed normative mineral wt.% columns; GeoCodile does not calculate CIPW norms."},
    "harker:xaxis-cia": {name: "cia", label: "CIA (McLennan CaO* approximation)", reference: "Nesbitt & Young (1982), p. 715; McLennan (1993), p. 297: phosphate correction followed by min(CaO, Na2O) in moles; CaO* is estimated."},
    "harker:xaxis-larsen-index": {name: "larsen", label: "Larsen Variation Index", reference: "Larsen (1938), pp. 505–507: combined Fe and Ca components normalized with major oxides to 100."},
    "harker:xaxis-mg-number": {name: "mg_number", label: "Mg# (ferrous FeO)", reference: "Rollinson & Pease (2021), section 3.3.2.1, pp. 72–73 (molar Mg#; here measured FeO is used)."},
    "harker:xaxis-feo-mgo": {name: "feo_mgo", label: "FeO(total) / MgO", reference: "Miyashiro (1974), Volcanic rock series in island arcs and active continental margins, p. 321."},
    "harker:xaxis-fe-number": {name: "fe_star", label: "Fe*", reference: "Frost et al. (2001), A Geochemical Classification for Granitic Rocks, p. 2036 (Fe*)."},
    "harker:xaxis-kuno-si": {name: "solidification", label: "Solidification Index", reference: "Kuno (1959), Origin of Cenozoic Petrographic Provinces, pp. 48–49."},
    "harker:xaxis-simpson-felsic": {name: "simpson_felsic", label: "Simpson Felsic Index", reference: "Simpson (1954), On the Graphical Representation of Differentiation Trends, p. 238."},
    "harker:xaxis-simpson-mafic": {name: "simpson_mafic", label: "Simpson Mafic Index", reference: "Simpson (1954), On the Graphical Representation of Differentiation Trends, p. 238."}
  };
  const referenceByAxis = {
    SiO2: "Harker (1909), The Natural History of Igneous Rocks, p. 118; Al-Mishwat & Dawod (2021), Figure 5, DOI 10.4236/ijg.2021.128038 (oxide vs SiO2 examples).",
    MgO: "Nigussie et al. (2023), Figure 5, DOI 10.2343/geochemj.GJ23009 (major oxides vs MgO in basalts).",
    Al2O3: "Al-Mishwat & Dawod (2021), Figure 10b, DOI 10.4236/ijg.2021.128038 (CaO vs Al2O3 in xenoliths).",
    TiO2: "Moberly et al. (2006), Figure F7, Proceedings ODP Scientific Results 203 (Al2O3, CaO, FeO and MgO vs TiO2 in basalt glass).",
    CaO: "Pierru et al. (2022), supplementary Figure S-8D, Science Advances 8, eabo1036, DOI 10.1126/sciadv.abo1036 (Al2O3 vs CaO in experimental melts and mafic-ultramafic lavas)."
  };
  const generalReference = "Rollinson & Pease (2021), Using Geochemical Data, 2nd ed., section 3.3, pp. 67–73, DOI 10.1017/9781108777834 (general bivariate variation diagrams).";
  function diagramReferences(column) {
    const index = Object.values(indices).find(item => item.label === column);
    if (index) return [index.reference];
    return [generalReference, referenceByAxis[oxide(column)]].filter(Boolean);
  }
  function updateReference() {
    const element = node("harker-reference");
    if (element) element.textContent = `Examples and method: ${diagramReferences(node("harker-x").value).join(" ")}`;
  }
  let getData = null;
  let imageData = null;
  let lastPayload = null;
  let requestId = 0;
  let initialized = false;
  let reportError = () => {};
  let plots = [];
  let activePlot = null;
  let nextPlotId = 1;
  let canvasTool = "pointer";
  let fontFamilies = null;
  let pendingUpdate = null;
  let updateTimer = null;
  let updatePromise = Promise.resolve(true);
  let cachedIndexPreview = null;
  const node = id => document.getElementById(id);
  async function drawPreview(payload) {
    if (fontFamilies && !fontFamilies.includes(payload.settings.font)) throw new Error("Font is not installed on the plotting system. Refresh the font list.");
    if (fontFamilies && payload.settings.legend_font && !fontFamilies.includes(payload.settings.legend_font)) throw new Error("Legend font is not installed on the plotting system. Refresh the font list.");
    if (fontFamilies && Object.values(payload.settings.legend_item_styles || {}).some(style => style.font && !fontFamilies.includes(style.font))) throw new Error("Legend item font is not installed on the plotting system. Refresh the font list.");
    let prepared = null;
    if (payload.index && window.HarkerPreview) {
      const request = {index: payload.index, columns: payload.columns, rows: payload.rows, x: payload.x, ys: payload.ys, basis: payload.basis};
      const key = JSON.stringify(request);
      if (cachedIndexPreview?.key === key) prepared = cachedIndexPreview.result;
      else {
        const response = await fetch("/api/plots/harker/index-preview", {method: "POST", headers: {"Content-Type": "application/json"}, body: key});
        const result = await response.json();
        if (!response.ok) throw new Error(result.detail || "Unable to calculate the index.");
        prepared = result;
        cachedIndexPreview = {key, result};
      }
    }
    const preview = window.HarkerPreview?.render(payload, prepared);
    if (preview) return preview;
    const response = await fetch("/api/plots/harker", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(payload)});
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || "Unable to draw the diagram.");
    result.image = `data:image/png;base64,${result.image}`;
    return result;
  }
  const controls = ["harker-x", "harker-y", "harker-basis", "harker-partial", "harker-incomplete", "harker-font", "harker-font-size", "harker-axis-width", "harker-symbol-size", "harker-legend", "harker-legend-column", "harker-legend-width", "harker-format", "harker-dpi", "harker-export-size", "harker-export-orientation", "harker-export-unit", "harker-export-width", "harker-export-height", "harker-title", "harker-title-size", "harker-x-label", "harker-x-label-size", "harker-x-tick-size", "harker-x-min", "harker-x-max"];

  function syncExportSizeControls() {
    const size = node("harker-export-size").value;
    node("harker-export-orientation-group").hidden = !["a4", "a3", "a2", "a1", "a0"].includes(size);
    node("harker-export-custom-group").hidden = size !== "custom";
  }

  function updateSelectionOverlay(plot, image, overlay) {
    const width = image.offsetWidth, height = image.offsetHeight;
    if (!width || !height) return;
    Object.assign(overlay.style, {left: `${image.offsetLeft}px`, top: `${image.offsetTop}px`, width: `${width}px`, height: `${height}px`});
    const selected = new Set(plot.selectedSamples || []), radiusX = 9 / width * 1000, radiusY = 9 / height * 1000;
    const paths = [];
    for (const point of plot.points || []) {
      if (!selected.has(point[0])) continue;
      const x = point[1] * 1000, y = point[2] * 1000;
      paths.push(`M ${x - radiusX} ${y} a ${radiusX} ${radiusY} 0 1 0 ${radiusX * 2} 0 a ${radiusX} ${radiusY} 0 1 0 ${-radiusX * 2} 0`);
    }
    const outline = paths.join(" ");
    overlay.children[0].setAttribute("d", outline);
    overlay.children[1].setAttribute("d", outline);
    const bounds = plot.legendBounds;
    for (const [handle, horizontal, vertical] of [[overlay.children[2], 1, 1], [overlay.children[4], 1, 0.5], [overlay.children[5], 0.5, 1]]) {
      if (bounds && canvasTool === "pointer") {
        handle.setAttribute("x", (bounds[0] + bounds[2] * horizontal) * 1000 - 5 / width * 1000);
        handle.setAttribute("y", (bounds[1] + bounds[3] * vertical) * 1000 - 5 / height * 1000);
        handle.setAttribute("width", 10 / width * 1000);
        handle.setAttribute("height", 10 / height * 1000);
        handle.setAttribute("visibility", "visible");
      } else handle.setAttribute("visibility", "hidden");
    }
    const boundary = overlay.children[3], insetX = 1 / width * 1000, insetY = 1 / height * 1000;
    boundary.setAttribute("x", insetX);
    boundary.setAttribute("y", insetY);
    boundary.setAttribute("width", 1000 - 2 * insetX);
    boundary.setAttribute("height", 1000 - 2 * insetY);
    const selectedItem = (plot.legendItems || []).find(item => item.id === plot.selectedLegendId), itemOutline = overlay.children[6];
    if (selectedItem && canvasTool === "pointer") {
      for (const [index, attr] of ["x", "y", "width", "height"].entries()) itemOutline.setAttribute(attr, selectedItem.bounds[index] * 1000);
      itemOutline.setAttribute("visibility", "visible");
    } else itemOutline.setAttribute("visibility", "hidden");
    const legendOutline = overlay.children[7];
    if (bounds && plot.legendSelected && canvasTool === "pointer") {
      for (const [index, attr] of ["x", "y", "width", "height"].entries()) legendOutline.setAttribute(attr, bounds[index] * 1000);
      legendOutline.setAttribute("visibility", "visible");
    } else legendOutline.setAttribute("visibility", "hidden");
  }

  function setCanvasCursor(image) {
    image.style.cursor = canvasTool === "pan" ? "grab" : canvasTool === "lasso" ? "crosshair" : "default";
  }

  function positionPlot(plot, image, overlay) {
    const transform = `translate3d(${plot.panX || 0}px, ${plot.panY || 0}px, 0)`;
    image.style.transform = transform;
    overlay.style.transform = transform;
  }

  function changeZoom(factor) {
    if (!activePlot?.image) return;
    const image = node("plot-canvas-mount-1").querySelector(".harker-image");
    if (!image) return;
    const stage = node("plot-render-stage"), viewport = stage.getBoundingClientRect(), before = image.getBoundingClientRect();
    const centerX = viewport.left + viewport.width / 2, centerY = viewport.top + viewport.height / 2;
    const x = (centerX - before.left) / before.width, y = (centerY - before.top) / before.height;
    activePlot.zoom = Math.max(0.25, Math.min(10, (activePlot.zoom || 1) * factor));
    image.style.width = `${100 * activePlot.zoom}%`;
    if (activePlot.selectionOverlay) updateSelectionOverlay(activePlot, image, activePlot.selectionOverlay);
    const after = image.getBoundingClientRect();
    activePlot.panX = (activePlot.panX || 0) - (after.left + x * after.width - centerX);
    activePlot.panY = (activePlot.panY || 0) - (after.top + y * after.height - centerY);
    positionPlot(activePlot, image, activePlot.selectionOverlay);
  }

  function updateYSettings() {
    if (!activePlot) return;
    const container = node("harker-y-settings");
    container.replaceChildren();
    activePlot.ySettings ||= {};
    activePlot.openYSettings ||= {};
    for (const option of node("harker-y").selectedOptions) {
      const column = option.value;
      const values = activePlot.ySettings[column] ||= {};
      const section = document.createElement("details");
      section.className = "harker-axis-section";
      section.dataset.column = column;
      section.open = Boolean(activePlot.openYSettings[column]);
      const plot = activePlot;
      section.addEventListener("toggle", () => { plot.openYSettings[column] = section.open; });
      const heading = document.createElement("summary");
      heading.textContent = `${column} axis`;
      section.appendChild(heading);
      const content = document.createElement("div");
      content.className = "harker-section-content";
      for (const [key, label, type, defaultValue] of [["label", "Label (blank for automatic)", "text", ""], ["label_size", "Label size (pt)", "number", "10"], ["tick_size", "Numbers size (pt)", "number", "10"], ["min", "Minimum (blank for automatic)", "number", ""], ["max", "Maximum (blank for automatic)", "number", ""]]) {
        const wrapper = document.createElement("label");
        wrapper.textContent = label;
        const input = document.createElement("input");
        input.type = type;
        input.value = values[key] ?? defaultValue;
        if (type === "number") input.step = "any";
        input.addEventListener("input", () => { values[key] = input.value; scheduleUpdate("appearance"); });
        wrapper.appendChild(input);
        content.appendChild(wrapper);
      }
      section.appendChild(content);
      container.appendChild(section);
    }
  }

  function syncLegendToolbar(plot) {
    const settings = plot.payload?.settings || {};
    const item = (plot.legendItems || []).find(entry => entry.id === plot.selectedLegendId);
    const style = item ? settings.legend_item_styles?.[item.id] || {} : {};
    const enabled = Boolean(plot.legendSelected && plot.legendBounds);
    node("legend-toolbar").hidden = !enabled;
    node("legend-toolbar-context").textContent = item ? "Legend item" : "Legend";
    node("legend-toolbar-label-group").hidden = !item;
    for (const id of ["legend-toolbar-font", "legend-toolbar-font-toggle", "legend-toolbar-font-list", "legend-toolbar-size", "legend-toolbar-symbol-size", "legend-toolbar-align"]) node(id).disabled = !enabled;
    if (!enabled) { node("legend-toolbar-font-list").hidden = true; node("legend-toolbar-font-toggle").setAttribute("aria-expanded", "false"); }
    node("legend-toolbar-align").value = settings.legend_align || "left";
    node("legend-toolbar-font").value = style.font || settings.legend_font || settings.font || "DejaVu Sans";
    node("legend-toolbar-size").value = style.size || settings.legend_font_size || settings.font_size || 10;
    node("legend-toolbar-symbol-size").value = style.symbol_size || settings.legend_symbol_size || settings.symbol_size || 60;
    node("legend-toolbar-label").disabled = !enabled || !item;
    node("legend-toolbar-label").value = item?.label ?? "";
  }

  async function updateLegendSettings(plot, changes, message = "Legend updated.") {
    if (!plot?.payload) return;
    const payload = {...plot.payload, settings: {...plot.payload.settings, ...changes}};
    const id = ++requestId;
    node("harker-render").disabled = true;
    try {
      const result = await drawPreview(payload);
      if (id !== requestId || plot !== activePlot) return;
      plot.payload = lastPayload = payload;
      plot.image = imageData = result.image;
      plot.legendBounds = result.legend_bounds;
      plot.legendItems = result.legend_items || [];
      plot.points = result.points || [];
      plot.editRegions = result.edit_regions || [];
      if (changes.legend_width !== undefined) node("harker-legend-width").value = String(Math.round(changes.legend_width * 100));
      showImage(plot);
      node("harker-status").textContent = message;
      saveControls(plot);
      return true;
    } catch (error) {
      if (id === requestId) { showError(error.message); syncLegendToolbar(plot); }
    } finally {
      if (id === requestId) node("harker-render").disabled = false;
    }
  }

  function scheduleUpdate(kind) {
    if (!activePlot?.payload) return;
    if (pendingUpdate?.plot === activePlot && pendingUpdate.kind === "data") kind = "data";
    pendingUpdate = {plot: activePlot, kind};
    clearTimeout(updateTimer);
    updateTimer = setTimeout(() => { flushPendingUpdates(); }, 300);
  }

  function flushPendingUpdates() {
    clearTimeout(updateTimer);
    updateTimer = null;
    const pending = pendingUpdate;
    pendingUpdate = null;
    if (!pending) return updatePromise;
    const run = async () => {
      if (pending.plot !== activePlot) return true;
      if (pending.kind === "data") return Boolean(await render());
      const changes = {
        font: node("harker-font").value, font_size: node("harker-font-size").value,
        axis_width: node("harker-axis-width").value, symbol_size: node("harker-symbol-size").value,
        legend_width: Number(node("harker-legend-width").value) / 100,
        title: node("harker-title").value, title_size: node("harker-title-size").value,
        x_label: node("harker-x-label").value, x_label_size: node("harker-x-label-size").value,
        x_tick_size: node("harker-x-tick-size").value, x_min: node("harker-x-min").value,
        x_max: node("harker-x-max").value, y_axes: JSON.parse(JSON.stringify(pending.plot.ySettings || {}))
      };
      return Boolean(await updateLegendSettings(pending.plot, changes, "Diagram appearance updated."));
    };
    updatePromise = updatePromise.then(run, run);
    return updatePromise;
  }

  function updateSampleColumns(plot) {
    const labelColumn = node("sample-label-column");
    labelColumn.replaceChildren(...["", ...plot.columns].map(column => { const option = document.createElement("option"); option.value = column; option.textContent = column || "Choose a column"; return option; }));
    labelColumn.value = plot.sampleLabelColumn || "";
  }

  function showImage(plot) {
    syncLegendToolbar(plot);
    const image = document.createElement("img");
    image.src = plot.image;
    image.alt = plot.title;
    image.title = "Click the title or an axis to edit it. Click or drag the legend to edit or move it.";
    image.className = "harker-image";
    image.draggable = false;
    setCanvasCursor(image);
    image.style.width = `${100 * (plot.zoom || 1)}%`;
    image.style.maxWidth = "none";
    let movingLegend = false;
    let gesture = null;
    const overlay = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    overlay.classList.add("harker-selection-overlay");
    overlay.setAttribute("viewBox", "0 0 1000 1000");
    overlay.setAttribute("preserveAspectRatio", "none");
    overlay.setAttribute("aria-hidden", "true");
    for (const [stroke, width] of [["white", "5"], ["#087c48", "2.5"]]) {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", stroke);
      path.setAttribute("stroke-width", width);
      path.setAttribute("vector-effect", "non-scaling-stroke");
      overlay.appendChild(path);
    }
    const addHandle = () => {
      const handle = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      handle.setAttribute("fill", "white"); handle.setAttribute("stroke", "#087c48");
      handle.setAttribute("stroke-width", "2"); handle.setAttribute("vector-effect", "non-scaling-stroke");
      overlay.appendChild(handle);
    };
    addHandle();
    const boundary = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    boundary.classList.add("harker-export-boundary");
    boundary.setAttribute("fill", "none");
    boundary.setAttribute("stroke", "#26805a");
    boundary.setAttribute("stroke-width", "1.5");
    boundary.setAttribute("stroke-dasharray", "6 4");
    boundary.setAttribute("vector-effect", "non-scaling-stroke");
    overlay.appendChild(boundary);
    addHandle(); addHandle();
    const itemOutline = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    itemOutline.setAttribute("fill", "none"); itemOutline.setAttribute("stroke", "#087c48");
    itemOutline.setAttribute("stroke-width", "2"); itemOutline.setAttribute("vector-effect", "non-scaling-stroke");
    overlay.appendChild(itemOutline);
    const legendOutline = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    legendOutline.setAttribute("fill", "none"); legendOutline.setAttribute("stroke", "#087c48");
    legendOutline.setAttribute("stroke-width", "2"); legendOutline.setAttribute("vector-effect", "non-scaling-stroke");
    overlay.appendChild(legendOutline);
    plot.selectionOverlay = overlay;
    positionPlot(plot, image, overlay);
    const position = event => {
      const rect = image.getBoundingClientRect();
      return [(event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height];
    };
    const legendHit = event => {
      const bounds = plot.legendBounds;
      if (!bounds) return false;
      const [x, y] = position(event);
      return x >= bounds[0] && x <= bounds[0] + bounds[2] && y >= bounds[1] && y <= bounds[1] + bounds[3];
    };
    const legendResizeHit = event => {
      if (!legendHit(event)) return false;
      const rect = image.getBoundingClientRect(), bounds = plot.legendBounds;
      const right = rect.left + (bounds[0] + bounds[2]) * rect.width, bottom = rect.top + (bounds[1] + bounds[3]) * rect.height;
      const nearRight = Math.abs(event.clientX - right) <= 9, nearBottom = Math.abs(event.clientY - bottom) <= 9;
      const middleX = Math.abs(event.clientX - (right - bounds[2] * rect.width / 2)) <= 9;
      const middleY = Math.abs(event.clientY - (bottom - bounds[3] * rect.height / 2)) <= 9;
      return nearRight && nearBottom ? "both" : nearRight && middleY ? "width" : nearBottom && middleX ? "height" : null;
    };
    const moveLegend = async (x, y, width, spacing) => {
      const changes = {legend_position: [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))]};
      if (width !== undefined) changes.legend_width = Math.max(0.2, Math.min(1, width));
      if (spacing !== undefined) changes.legend_row_spacing = Math.max(0.75, Math.min(3, spacing));
      await updateLegendSettings(plot, changes);
    };
    const inside = (point, polygon) => {
      let hit = false;
      for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
        const [x1, y1] = polygon[index], [x2, y2] = polygon[previous];
        if ((y1 > point[1]) !== (y2 > point[1]) && point[0] < (x2 - x1) * (point[1] - y1) / (y2 - y1) + x1) hit = !hit;
      }
      return hit;
    };
    const selectSamples = (indices, additive, toggle) => {
      const selected = new Set(additive ? plot.selectedSamples || [] : []);
      for (const index of indices) {
        if (toggle && selected.has(index)) selected.delete(index);
        else selected.add(index);
      }
      const values = [...selected];
      const success = plot.dataSnapshot?.selectSamples?.(values);
      if (success) { plot.selectedSamples = values; updateSelectionOverlay(plot, image, overlay); }
      node("harker-status").textContent = success ? `${values.length} sample(s) selected. Choose a column to add labels.` : "Redraw the diagram from its source sheet before selecting samples.";
    };
    image.addEventListener("pointerdown", event => {
      if (movingLegend || event.button !== 0) return;
      if (canvasTool === "pointer" && legendHit(event)) {
        event.preventDefault();
        const rect = image.getBoundingClientRect(), bounds = plot.legendBounds;
        const indicator = document.createElement("div");
        Object.assign(indicator.style, {position: "fixed", left: `${rect.left + bounds[0] * rect.width}px`, top: `${rect.top + bounds[1] * rect.height}px`, width: `${bounds[2] * rect.width}px`, height: `${bounds[3] * rect.height}px`, border: "2px dashed #087c48", background: "rgba(8,124,72,0.08)", boxSizing: "border-box", pointerEvents: "none", zIndex: "9999"});
        document.body.appendChild(indicator);
        const resizing = legendResizeHit(event);
        gesture = {legend: true, indicator, clientX: event.clientX, clientY: event.clientY, rect, bounds, moved: false, resizing};
        image.style.cursor = resizing === "width" ? "ew-resize" : resizing === "height" ? "ns-resize" : resizing ? "nwse-resize" : "grabbing";
        node("harker-status").textContent = resizing ? "Drag to resize the legend; columns adjust automatically." : "Click an item to edit it, or drag the legend to move it.";
        image.setPointerCapture(event.pointerId);
        return;
      }
      if (canvasTool === "pointer") {
        if (plot.legendSelected) { plot.legendSelected = false; plot.selectedLegendId = undefined; syncLegendToolbar(plot); updateSelectionOverlay(plot, image, overlay); }
        const [x, y] = position(event);
        const region = (plot.editRegions || []).find(item => x >= item.bounds[0] && x <= item.bounds[0] + item.bounds[2] && y >= item.bounds[1] && y <= item.bounds[1] + item.bounds[3]);
        if (region) window.PlotEditor?.open(region.section, region.column);
        return;
      }
      event.preventDefault();
      gesture = {points: canvasTool === "lasso" ? [position(event)] : [], clientX: event.clientX, clientY: event.clientY,
        panX: plot.panX || 0, panY: plot.panY || 0};
      if (canvasTool === "pan") image.style.cursor = "grabbing";
      if (canvasTool === "lasso") {
        gesture.rect = image.getBoundingClientRect();
        gesture.overlay = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        Object.assign(gesture.overlay.style, {position: "fixed", inset: "0", width: "100vw", height: "100vh", pointerEvents: "none", zIndex: "9999"});
        gesture.line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
        gesture.line.setAttribute("fill", "rgba(37,99,235,0.12)");
        gesture.line.setAttribute("stroke", "#2563eb");
        gesture.line.setAttribute("stroke-width", "2");
        gesture.overlay.appendChild(gesture.line);
        document.body.appendChild(gesture.overlay);
        gesture.screenPoints = `${event.clientX},${event.clientY}`;
      }
      image.setPointerCapture(event.pointerId);
    });
    image.addEventListener("pointermove", event => {
      if (!gesture) {
        if (canvasTool === "pointer" && !movingLegend) {
          const hit = legendResizeHit(event);
          const [x, y] = position(event);
          const editable = (plot.editRegions || []).some(item => x >= item.bounds[0] && x <= item.bounds[0] + item.bounds[2] && y >= item.bounds[1] && y <= item.bounds[1] + item.bounds[3]);
          image.style.cursor = hit === "width" ? "ew-resize" : hit === "height" ? "ns-resize" : hit ? "nwse-resize" : legendHit(event) ? "grab" : editable ? "pointer" : "default";
        }
        return;
      }
      if (gesture.legend) {
        const dx = event.clientX - gesture.clientX, dy = event.clientY - gesture.clientY;
        gesture.moved ||= Math.abs(dx) + Math.abs(dy) > 3;
        if (gesture.resizing) {
          if (gesture.resizing !== "height") gesture.indicator.style.width = `${Math.max(gesture.rect.width * 0.2, Math.min(gesture.rect.width, gesture.bounds[2] * gesture.rect.width + dx))}px`;
          if (gesture.resizing !== "width") gesture.indicator.style.height = `${Math.max(20, gesture.bounds[3] * gesture.rect.height + dy)}px`;
        }
        else gesture.indicator.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
        return;
      }
      if (canvasTool === "pan") {
        gesture.nextX = gesture.panX + event.clientX - gesture.clientX;
        gesture.nextY = gesture.panY + event.clientY - gesture.clientY;
        if (!gesture.frame && window.requestAnimationFrame) {
          const current = gesture;
          current.frame = window.requestAnimationFrame(() => {
            current.frame = null;
            plot.panX = current.nextX;
            plot.panY = current.nextY;
            positionPlot(plot, image, overlay);
          });
        } else if (!window.requestAnimationFrame) {
          plot.panX = gesture.nextX;
          plot.panY = gesture.nextY;
          positionPlot(plot, image, overlay);
        }
      } else {
        const rect = gesture.rect;
        gesture.points.push([(event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height]);
        gesture.screenPoints += ` ${event.clientX},${event.clientY}`;
        gesture.line.setAttribute("points", gesture.screenPoints);
      }
    });
    image.addEventListener("pointerup", event => {
      if (!gesture) return;
      if (gesture.legend) {
        const current = gesture;
        current.indicator.remove();
        gesture = null;
        setCanvasCursor(image);
        plot.legendSelected = true;
        if (current.moved) {
          const width = current.resizing && current.resizing !== "height" ? Math.max(0.2, Math.min(1, current.bounds[2] + (event.clientX - current.clientX) / current.rect.width)) : undefined;
          const spacing = current.resizing && current.resizing !== "width" ? (plot.payload.settings.legend_row_spacing || 1) * Math.max(0.1, 1 + (event.clientY - current.clientY) / (current.bounds[3] * current.rect.height)) : undefined;
          const x = current.bounds[0] + (width ?? current.bounds[2]) / 2 + (current.resizing ? 0 : (event.clientX - current.clientX) / current.rect.width);
          const y = 1 - (current.bounds[1] + current.bounds[3] / 2 + (current.resizing ? 0 : (event.clientY - current.clientY) / current.rect.height));
          moveLegend(x, y, width, spacing);
        } else if (!current.resizing) {
          const [x, y] = position(event);
          const item = (plot.legendItems || []).find(entry => x >= entry.bounds[0] && x <= entry.bounds[0] + entry.bounds[2] && y >= entry.bounds[1] && y <= entry.bounds[1] + entry.bounds[3]);
          plot.selectedLegendId = item?.id;
          syncLegendToolbar(plot);
          updateSelectionOverlay(plot, image, overlay);
          if (item) node("harker-status").textContent = "Edit the selected item in the toolbar, then press Enter.";
        } else { syncLegendToolbar(plot); updateSelectionOverlay(plot, image, overlay); }
        return;
      }
      const path = gesture.points;
      const startX = gesture.clientX, startY = gesture.clientY;
      path.push(position(event));
      if (gesture.frame) window.cancelAnimationFrame(gesture.frame);
      if (canvasTool === "pan" && gesture.nextX !== undefined) { plot.panX = gesture.nextX; plot.panY = gesture.nextY; positionPlot(plot, image, overlay); }
      gesture.overlay?.remove();
      gesture = null;
      setCanvasCursor(image);
      if (canvasTool === "lasso") {
        if (Math.hypot(event.clientX - startX, event.clientY - startY) < 4 && path.length <= 3) {
          const [x, y] = position(event), rect = image.getBoundingClientRect();
          let nearest = null, distance = 12;
          for (const point of plot.points || []) {
            const current = Math.hypot((point[1] - x) * rect.width, (point[2] - y) * rect.height);
            if (current < distance) { nearest = point; distance = current; }
          }
          selectSamples(nearest ? [nearest[0]] : [], event.shiftKey, true);
        } else if (path.length > 2) {
          const selected = [...new Set((plot.points || []).filter(point => inside([point[1], point[2]], path)).map(point => point[0]))];
          selectSamples(selected, event.shiftKey, false);
        }
      }
    });
    image.addEventListener("pointercancel", () => { if (gesture?.frame) window.cancelAnimationFrame(gesture.frame); gesture?.overlay?.remove(); gesture?.indicator?.remove(); gesture = null; setCanvasCursor(image); });
    image.addEventListener("dblclick", event => {
      const bounds = plot.legendBounds;
      if (!bounds) return;
      const rect = image.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width, y = (event.clientY - rect.top) / rect.height;
      const item = (plot.legendItems || []).find(entry => x >= entry.bounds[0] && x <= entry.bounds[0] + entry.bounds[2] && y >= entry.bounds[1] && y <= entry.bounds[1] + entry.bounds[3]);
      if (!item && x >= bounds[0] && x <= bounds[0] + bounds[2] && y >= bounds[1] && y <= bounds[1] + bounds[3]) {
        movingLegend = true;
        node("harker-status").textContent = "Click the new position for the legend; press Escape to cancel.";
      }
    });
    image.addEventListener("click", async event => {
      if (!movingLegend && canvasTool === "pointer" && event.detail === 1) {
        const [x, y] = position(event), rect = image.getBoundingClientRect();
        let nearest = null, distance = 12;
        for (const point of plot.points || []) {
          const current = Math.hypot((point[1] - x) * rect.width, (point[2] - y) * rect.height);
          if (current < distance) { nearest = point; distance = current; }
        }
        if (nearest) {
          node("harker-status").textContent = `Sample ${nearest[0] + 1}: ${plot.payload.x} = ${nearest[4]}, ${nearest[3]} = ${nearest[5]}${plot.payload.basis === "anhydrous" ? " (normalized)" : ""}`;
        }
      }
      if (!movingLegend || event.detail > 1 || !plot.payload) return;
      movingLegend = false;
      const rect = image.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, 1 - (event.clientY - rect.top) / rect.height));
      await moveLegend(x, y);
    });
    image.addEventListener("keydown", event => { if (event.key === "Escape") movingLegend = false; });
    image.tabIndex = 0;
    image.addEventListener("load", () => updateSelectionOverlay(plot, image, overlay));
    node("plot-canvas-mount-1").replaceChildren(image, overlay);
    updateSelectionOverlay(plot, image, overlay);
  }

  function saveControls(plot) {
    if (!plot) return;
    plot.controls = Object.fromEntries(controls.map(id => {
      const element = node(id);
      return [id, element.type === "checkbox" ? element.checked : element.multiple
        ? Array.from(element.selectedOptions, option => option.value) : element.value];
    }));
    plot.status = node("harker-status").textContent;
  }

  function restoreControls(plot) {
    for (const id of ["harker-x", "harker-y", "harker-legend-column"]) {
      const select = node(id);
      select.replaceChildren();
      const values = id === "harker-legend-column" ? ["", ...plot.columns] : id === "harker-x" && plot.index ? [plot.index.label] : plot.columns.filter(column => oxide(column));
      for (const value of values) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value || "Choose a column";
        select.appendChild(option);
      }
    }
    for (const id of controls) {
      const element = node(id), value = plot.controls[id];
      if (element.type === "checkbox") element.checked = value;
      else if (element.multiple) for (const option of element.options) option.selected = value.includes(option.value);
      else if (id === "harker-legend-width" && value === undefined) element.value = String(Math.round((plot.payload?.settings?.legend_width ?? 0.9) * 100));
      else if (value !== undefined) element.value = value;
    }
    for (const option of node("harker-y").options) option.disabled = option.value === node("harker-x").value;
    node("harker-x").disabled = !!plot.index;
    node("harker-basis").disabled = !!plot.index;
    node("harker-normalization-options").hidden = node("harker-basis").value !== "anhydrous";
    node("harker-legend-options").hidden = !node("harker-legend").checked;
    updateSampleColumns(plot);
    syncExportSizeControls();
    updateYSettings();
  }

  function renderTabs() {
    const strip = node("plot-tabs-strip");
    strip.replaceChildren();
    for (const plot of plots) {
      const group = document.createElement("div");
      group.className = `plot-subtab${plot === activePlot ? " is-active" : ""}`;
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = "plot-subtab-select";
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(plot === activePlot));
      tab.textContent = plot.title;
      tab.title = plot.title;
      tab.addEventListener("click", () => activatePlot(plot));
      const close = document.createElement("button");
      close.type = "button";
      close.className = "btn-close-subtab";
      close.textContent = "×";
      close.title = `Close ${plot.title}`;
      close.setAttribute("aria-label", close.title);
      close.addEventListener("click", () => closePlot(plot));
      group.append(tab, close);
      strip.appendChild(group);
    }
    node("badge-plot-count").textContent = String(plots.length);
  }

  function activatePlot(plot) {
    if (plot === activePlot) return;
    if (activePlot && node("harker-render").disabled && node("harker-status").textContent.startsWith("Drawing ")) {
      node("harker-status").textContent = activePlot.payload ? "Drawing cancelled; showing the previous diagram." : "Drawing cancelled; draw this diagram again.";
    }
    saveControls(activePlot);
    requestId++;
    activePlot = plot;
    getData = plot.getData;
    reportError = plot.reportError;
    lastPayload = plot.payload;
    imageData = plot.image;
    restoreControls(plot);
    updateReference();
    node("harker-status").textContent = plot.status;
    node("harker-render").disabled = false;
    node("harker-export").disabled = !lastPayload;
    node("harker-settings").hidden = false;
    node("plot-empty-placeholder").hidden = true;
    const mount = node("plot-canvas-mount-1");
    mount.replaceChildren();
    if (imageData) {
      showImage(plot);
    } else node("legend-toolbar").hidden = true;
    renderTabs();
  }

  function closePlot(plot) {
    const index = plots.indexOf(plot);
    if (index < 0) return;
    plots.splice(index, 1);
    if (plot === activePlot) {
      activePlot = null;
      requestId++;
      if (plots.length) activatePlot(plots[Math.min(index, plots.length - 1)]);
      else {
        lastPayload = null;
        imageData = null;
        node("harker-settings").hidden = true;
        node("harker-export").disabled = true;
        node("plot-canvas-mount-1").replaceChildren();
        node("plot-empty-placeholder").hidden = false;
        node("legend-toolbar").hidden = true;
        const tools = document.querySelector(".canvas-tool-group");
        if (tools) tools.hidden = true;
      }
    }
    renderTabs();
  }

  function showError(message) {
    node("harker-status").textContent = message;
    const panel = document.createElement("div");
    panel.className = "harker-error";
    panel.setAttribute("role", "alert");
    panel.textContent = message;
    if (!imageData) node("plot-canvas-mount-1").replaceChildren(panel);
    reportError(message);
  }

  function oxide(name) {
    const token = String(name).replace(/(?:\s|_|\(|\[)*(?:wt\.?\s*%|%|ppm|ppb|ug\/g|µg\/g|mg\/kg|g\/t)[\s)\]]*$/i, "").replace(/[\s_()[\]{}.-]+/g, "").toLowerCase();
    return majorNames.find(item => item.toLowerCase() === token) || null;
  }

  function plotIndexInput(name) {
    const token = String(name).replace(/(?:\s|_|\(|\[)*(?:wt\.?\s*%|%|ppm|ppb|ug\/g|µg\/g|mg\/kg|g\/t)[\s)\]]*$/i, "").replace(/[\s_()[\]{}.-]+/g, "").toLowerCase();
    return token === "bao" || token === "sro";
  }

  function normIndexInput(name) {
    return /^\s*(?:qz|or|ab|ne|lc|kp)\s*(?:\(\s*(?:wt\.?\s*)?%\s*\)|(?:wt\.?\s*)?%)?\s*$/i.test(name);
  }

  function init() {
    if (initialized) return;
    initialized = true;
    node("harker-render").addEventListener("click", () => {
      clearTimeout(updateTimer);
      pendingUpdate = null;
      return render();
    });
    node("harker-new-plot").addEventListener("click", newPlotFromSettings);
    node("harker-export").addEventListener("click", exportPlot);
    node("harker-refresh-fonts").addEventListener("click", () => loadFonts(true));
    node("harker-font-toggle").addEventListener("click", async () => {
      const picker = node("harker-font-picker"), toggle = node("harker-font-toggle");
      if (!picker.hidden) { picker.hidden = true; toggle.setAttribute("aria-expanded", "false"); return; }
      if (!fontFamilies?.length) await loadFonts();
      if (!fontFamilies?.length) return;
      picker.value = node("harker-font").value;
      picker.hidden = false;
      toggle.setAttribute("aria-expanded", "true");
    });
    node("harker-font-picker").addEventListener("change", () => {
      const picker = node("harker-font-picker");
      if (!picker.value) return;
      node("harker-font").value = picker.value;
      picker.hidden = true;
      node("harker-font-toggle").setAttribute("aria-expanded", "false");
      scheduleUpdate("appearance");
    });
    node("harker-font").addEventListener("change", () => scheduleUpdate("appearance"));
    for (const id of ["harker-font-size", "harker-axis-width", "harker-symbol-size", "harker-legend-width", "harker-title", "harker-title-size", "harker-x-label", "harker-x-label-size", "harker-x-tick-size", "harker-x-min", "harker-x-max"]) {
      node(id).addEventListener("input", () => scheduleUpdate("appearance"));
    }
    for (const id of ["harker-partial", "harker-incomplete", "harker-legend-column"]) {
      node(id).addEventListener("change", () => scheduleUpdate("data"));
    }
    node("harker-export-size").addEventListener("change", syncExportSizeControls);
    node("sample-label-column").addEventListener("change", () => { if (activePlot) activePlot.sampleLabelColumn = node("sample-label-column").value; });
    const changeSampleLabels = async remove => {
      const plot = activePlot;
      if (!plot?.payload || !plot.selectedSamples?.length) { node("harker-status").textContent = "Select at least one sample first."; return; }
      const column = node("sample-label-column").value;
      if (!remove && !column) { node("harker-status").textContent = "Choose a column for sample labels."; return; }
      if (!plot.dataSnapshot?.isCurrent?.()) { node("harker-status").textContent = "Redraw the diagram from its source sheet before editing labels."; return; }
      const labels = {...plot.payload.settings.sample_labels};
      for (const index of plot.selectedSamples) {
        const value = plot.dataSnapshot.rows[index]?.[column];
        if (remove || value == null || String(value).trim() === "") delete labels[index];
        else labels[index] = String(value);
      }
      const updated = await updateLegendSettings(plot, {sample_labels: labels});
      if (updated && plot === activePlot) node("harker-status").textContent = remove ? "Labels removed from selected samples." : `Labels updated from ${column}.`;
    };
    node("sample-label-apply").addEventListener("click", () => changeSampleLabels(false));
    node("sample-label-remove").addEventListener("click", () => changeSampleLabels(true));
    node("legend-toolbar-close").addEventListener("click", () => {
      if (!activePlot) return;
      activePlot.legendSelected = false;
      activePlot.selectedLegendId = undefined;
      syncLegendToolbar(activePlot);
      const image = node("plot-canvas-mount-1").querySelector(".harker-image");
      if (image && activePlot.selectionOverlay) updateSelectionOverlay(activePlot, image, activePlot.selectionOverlay);
    });
    const updateLegendFont = (key, value) => {
      if (!activePlot?.payload || !activePlot.legendSelected) return;
      const id = activePlot.selectedLegendId;
      if (id === undefined) return updateLegendSettings(activePlot, {[{font: "legend_font", size: "legend_font_size", symbol_size: "legend_symbol_size"}[key]]: value});
      const styles = activePlot.payload.settings.legend_item_styles || {};
      return updateLegendSettings(activePlot, {legend_item_styles: {...styles, [id]: {...styles[id], [key]: value}}});
    };
    node("legend-toolbar-font").addEventListener("change", () => updateLegendFont("font", node("legend-toolbar-font").value.trim()));
    node("legend-toolbar-font-toggle").addEventListener("click", async () => {
      const picker = node("legend-toolbar-font-list"), toggle = node("legend-toolbar-font-toggle");
      if (!picker.hidden) { picker.hidden = true; toggle.setAttribute("aria-expanded", "false"); return; }
      if (!fontFamilies?.length) await loadFonts();
      if (!fontFamilies?.length) return;
      picker.value = node("legend-toolbar-font").value;
      picker.hidden = false;
      toggle.setAttribute("aria-expanded", "true");
    });
    node("legend-toolbar-font-list").addEventListener("change", () => {
      const choice = node("legend-toolbar-font-list");
      if (!choice.value) return;
      node("legend-toolbar-font").value = choice.value;
      choice.hidden = true;
      node("legend-toolbar-font-toggle").setAttribute("aria-expanded", "false");
      updateLegendFont("font", node("legend-toolbar-font").value);
    });
    node("legend-toolbar-size").addEventListener("change", () => updateLegendFont("size", Number(node("legend-toolbar-size").value)));
    node("legend-toolbar-symbol-size").addEventListener("change", () => updateLegendFont("symbol_size", Number(node("legend-toolbar-symbol-size").value)));
    node("legend-toolbar-align").addEventListener("change", () => {
      if (activePlot?.legendSelected) updateLegendSettings(activePlot, {legend_align: node("legend-toolbar-align").value});
    });
    node("legend-toolbar-label").addEventListener("change", () => {
      if (activePlot?.selectedLegendId === undefined) return;
      updateLegendSettings(activePlot, {legend_labels: {...activePlot.payload.settings.legend_labels, [activePlot.selectedLegendId]: node("legend-toolbar-label").value}});
    });
    for (const id of ["legend-toolbar-font", "legend-toolbar-size", "legend-toolbar-symbol-size", "legend-toolbar-label"]) {
      node(id).addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } });
    }
    const toolbar = document.querySelector(".canvas-tool-group");
    if (toolbar) for (const button of toolbar.querySelectorAll("[data-action]")) {
      button.addEventListener("click", event => {
        event.stopPropagation();
        const action = button.dataset.action.replace("canvas:", "");
        if (action === "zoom-in" || action === "zoom-out") {
          changeZoom(action === "zoom-in" ? 1.25 : 1 / 1.25);
          return;
        }
        if (action === "reset-view") {
          if (activePlot?.image) { activePlot.zoom = 1; activePlot.panX = 0; activePlot.panY = 0; const stage = node("plot-render-stage"); stage.scrollLeft = 0; stage.scrollTop = 0; showImage(activePlot); }
          return;
        }
        canvasTool = action.replace("tool-", "");
        node("sample-label-controls").hidden = canvasTool !== "lasso";
        for (const item of toolbar.querySelectorAll("[data-action]")) {
          item.classList.toggle("is-active", item === button);
          if (item.dataset.action.startsWith("canvas:tool-")) item.setAttribute("aria-pressed", String(item === button));
        }
        const image = node("plot-canvas-mount-1").querySelector(".harker-image");
        if (image) { setCanvasCursor(image); updateSelectionOverlay(activePlot, image, activePlot.selectionOverlay); }
      });
    }
    window.addEventListener?.("resize", () => {
      const image = node("plot-canvas-mount-1").querySelector(".harker-image");
      if (image && activePlot?.selectionOverlay) updateSelectionOverlay(activePlot, image, activePlot.selectionOverlay);
    });
    if (window.ResizeObserver) {
      const observer = new ResizeObserver(() => {
        const image = node("plot-canvas-mount-1").querySelector(".harker-image");
        if (image && activePlot?.selectionOverlay) updateSelectionOverlay(activePlot, image, activePlot.selectionOverlay);
      });
      observer.observe(node("plot-canvas-mount-1"));
    }
    node("harker-legend").addEventListener("change", () => {
      node("harker-legend-options").hidden = !node("harker-legend").checked;
      if (!node("harker-legend").checked || node("harker-legend-column").value) scheduleUpdate("data");
    });
    loadFonts();
    node("harker-basis").addEventListener("change", () => {
      node("harker-normalization-options").hidden = node("harker-basis").value !== "anhydrous";
      scheduleUpdate("data");
    });
    node("harker-x").addEventListener("change", () => {
      updateReference();
      for (const option of node("harker-y").options) {
        option.disabled = option.value === node("harker-x").value;
        if (option.disabled) option.selected = false;
      }
      updateYSettings();
      scheduleUpdate("data");
    });
    node("harker-y").addEventListener("change", () => { updateYSettings(); scheduleUpdate("data"); });
  }

  async function loadFonts(refresh = false) {
    const button = node("harker-refresh-fonts");
    button.disabled = true;
    try {
      const response = await fetch(`/api/plots/harker/fonts${refresh ? "?refresh=true" : ""}`);
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.detail || "Unable to load system fonts. Please try again.");
      }
      const result = await response.json();
      const select = node("harker-font-list");
      const options = result.fonts.map(font => {
        const option = document.createElement("option");
        option.value = font;
        option.textContent = font;
        return option;
      });
      if (!options.length) throw new Error("No system fonts were found.");
      fontFamilies = result.fonts;
      select.replaceChildren(...options);
      const picker = node("legend-toolbar-font-list");
      picker.replaceChildren(...result.fonts.map(font => {
        const option = document.createElement("option"); option.value = font; option.textContent = font; return option;
      }));
      node("harker-font-picker").replaceChildren(...result.fonts.map(font => {
        const option = document.createElement("option"); option.value = font; option.textContent = font; return option;
      }));
      node("harker-font-error").hidden = true;
      node("legend-font-error").hidden = true;
      if (refresh) node("harker-status").textContent = `Loaded ${options.length} font families.`;
    } catch (error) {
      node("harker-status").textContent = error.message;
      node("legend-font-error").textContent = error.message;
      node("legend-font-error").hidden = false;
      node("harker-font-error").textContent = error.message;
      node("harker-font-error").hidden = false;
    } finally {
      button.disabled = false;
    }
  }

  function open(action, dataProvider, onError = () => {}, source = null, onCalculation = () => {}) {
    init();
    if (activePlot && node("harker-render").disabled && node("harker-status").textContent.startsWith("Drawing ")) {
      node("harker-status").textContent = activePlot.payload ? "Drawing cancelled; showing the previous diagram." : "Drawing cancelled; draw this diagram again.";
    }
    saveControls(activePlot);
    requestId++;
    getData = dataProvider;
    reportError = onError;
    const data = getData();
    const status = node("harker-status");
    const xSelect = node("harker-x");
    const ySelect = node("harker-y");
    const legendSelect = node("harker-legend-column");
    const previousLegend = legendSelect.value;
    node("harker-settings").hidden = false;
    xSelect.replaceChildren();
    ySelect.replaceChildren();
    legendSelect.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Choose a column";
    legendSelect.appendChild(placeholder);
    for (const column of data.columns) {
      const option = document.createElement("option");
      option.value = column;
      option.textContent = column;
      legendSelect.appendChild(option);
    }
    if (data.columns.includes(previousLegend)) legendSelect.value = previousLegend;
    else {
      const suggested = data.columns.find(column => /^(group|rock_type|lithology|unit|suite|category|type)$/i.test(column));
      if (suggested) legendSelect.value = suggested;
    }
    const columns = data.columns.filter(column => oxide(column));
    const index = indices[action] || null;
    const matching = index ? [index.label] : columns.filter(column => oxide(column) === axes[action]);
    if (index) {
      const option = document.createElement("option");
      option.value = index.label;
      option.textContent = index.label;
      xSelect.appendChild(option);
    }
    for (const column of columns) {
      const xOption = document.createElement("option");
      xOption.value = column;
      xOption.textContent = column;
      if (!index) xSelect.appendChild(xOption);
      const yOption = document.createElement("option");
      yOption.value = column;
      yOption.textContent = column;
      ySelect.appendChild(yOption);
    }
    if (matching.length === 1) xSelect.value = matching[0];
    xSelect.disabled = !!index;
    node("harker-basis").disabled = !!index;
    if (index) node("harker-basis").value = "raw";
    updateReference();
    for (const option of ySelect.options) {
      option.disabled = option.value === xSelect.value;
      option.selected = !option.disabled;
    }
    imageData = null;
    lastPayload = null;
    const plotId = nextPlotId++;
    activePlot = {id: plotId, index, title: `${index?.label || axes[action]} variation — ${data.name || "Dataset"} (${plotId})`, sourceName: data.name || "Dataset",
      columns: [...data.columns], getData: dataProvider, reportError: onError, reportCalculation: onCalculation, source, image: null, payload: null, status: ""};
    updateSampleColumns(activePlot);
    updateYSettings();
    plots.push(activePlot);
    node("harker-export").disabled = true;
    node("plot-canvas-mount-1").replaceChildren();
    node("plot-empty-placeholder").hidden = true;
    node("legend-toolbar").hidden = true;
    renderTabs();
    status.textContent = !data.committed ? "Confirm the dataset in Sheet before plotting." : !matching.length
      ? `${axes[action]} was not found. Choose another X column or check your data.` : matching.length > 1
        ? `Multiple ${axes[action]} columns found. Choose the X column explicitly.` : "Choose Y axes and draw the diagram.";
    if (!data.committed || !matching.length) showError(status.textContent);
    node("harker-render").disabled = !data.committed || !columns.length;
    const toolbar = document.querySelector(".plot-canvas-toolbar");
    if (toolbar) toolbar.hidden = false;
    const tools = document.querySelector(".canvas-tool-group");
    if (tools) tools.hidden = false;
    const actions = document.querySelector(".plot-subtabs-actions");
    if (actions) actions.hidden = true;
    saveControls(activePlot);
    if (data.committed && matching.length === 1 && columns.length > 1) render();
  }

  function newPlotFromSettings() {
    if (!activePlot) return;
    saveControls(activePlot);
    const source = activePlot;
    const plotId = nextPlotId++;
    const plot = {id: plotId, title: `${node("harker-x").value} variation — ${source.sourceName} (${plotId})`, sourceName: source.sourceName,
      columns: [...source.columns], index: source.index, getData: source.getData, reportError: source.reportError, reportCalculation: source.reportCalculation, source: source.source,
      controls: {...source.controls, "harker-y": [...source.controls["harker-y"]]},
      ySettings: JSON.parse(JSON.stringify(source.ySettings || {})), image: null, payload: null, status: "Choose settings and draw the diagram."};
    plots.push(plot);
    activatePlot(plot);
    render();
  }

  async function render() {
    const id = ++requestId;
    const status = node("harker-status");
    const data = getData();
    if (data.sourceActive === false) { showError("Return to this plot's source sheet before drawing again."); return; }
    if (!data.committed) { showError("Confirm the dataset in Sheet before plotting."); return; }
    const x = node("harker-x").value;
    const ys = Array.from(node("harker-y").selectedOptions, option => option.value);
    if (!ys.length) { showError("Select at least one Y axis."); return; }
    if (!data.rows.length) { showError("No visible samples match the current filter."); return; }
    const legendColumn = node("harker-legend").checked ? node("harker-legend-column").value : null;
    if (node("harker-legend").checked && !legendColumn) { showError("Choose a column for the legend."); return; }
    const relevant = data.columns.filter(column => oxide(column) || (activePlot?.index?.name === "larsen" && plotIndexInput(column)) || (activePlot?.index?.name === "di" && normIndexInput(column)) || /^(symbol|colou?r)$/i.test(column.trim()) || column === legendColumn);
    const rows = data.rows.map(row => Object.fromEntries(relevant.map(column => [column, row[column]])));
    node("harker-render").disabled = true;
    const plot = activePlot;
    status.textContent = `Drawing ${ys.length} panel(s) for ${rows.length} visible samples…`;
    try {
      const payload = {columns: relevant, rows, x, ys, index: plot.index?.name, basis: node("harker-basis").value,
        allow_partial_oxides: node("harker-partial").checked, allow_incomplete_rows: node("harker-incomplete").checked,
        settings: {font: node("harker-font").value, font_size: node("harker-font-size").value,
          axis_width: node("harker-axis-width").value, symbol_size: node("harker-symbol-size").value,
          legend_column: legendColumn, legend_width: Number(node("harker-legend-width").value) / 100, title: node("harker-title").value, title_size: node("harker-title-size").value,
          x_label: node("harker-x-label").value, x_label_size: node("harker-x-label-size").value,
          x_tick_size: node("harker-x-tick-size").value, x_min: node("harker-x-min").value,
          x_max: node("harker-x-max").value, y_axes: JSON.parse(JSON.stringify(plot.ySettings || {})), dpi: 110, interactive: true,
          legend_position: plot.payload?.settings?.legend_position || null,
          legend_font: plot.payload?.settings?.legend_font || undefined, legend_font_size: plot.payload?.settings?.legend_font_size,
          legend_symbol_size: plot.payload?.settings?.legend_symbol_size,
          sample_labels: plot.dataSnapshot?.isCurrent?.() ? plot.payload?.settings?.sample_labels || {} : {},
          legend_align: plot.payload?.settings?.legend_align || "left",
          legend_row_spacing: plot.payload?.settings?.legend_row_spacing, legend_labels: plot.payload?.settings?.legend_labels || {},
          legend_item_styles: plot.payload?.settings?.legend_item_styles || {}}};
      const result = await drawPreview({...payload, include_audit: true});
      if (id !== requestId || plot !== activePlot) return;
      if (!data.isCurrent()) { status.textContent = "Dataset changed; select the diagram again."; return; }
      imageData = result.image;
      lastPayload = payload;
      plot.image = imageData;
      plot.payload = payload;
      plot.legendBounds = result.legend_bounds;
      plot.legendItems = result.legend_items || [];
      plot.editRegions = result.edit_regions || [];
      if (!plot.legendBounds) { plot.legendSelected = false; plot.selectedLegendId = undefined; }
      plot.points = result.points || [];
      plot.selectedSamples = [];
      plot.dataSnapshot = data;
      plot.title = `${x} variation — ${data.name || "Dataset"} (${plot.id})`;
      showImage(plot);
      node("harker-export").disabled = false;
      renderTabs();
      const summary = result.diagnostics.map(item => `${item.column}: ${item.plotted} plotted, ${item.excluded} excluded`).join("; ");
      const components = result.components.length ? ` Normalized using: ${result.components.join(", ")}.` : "";
      const fallback = result.fallback_symbols.length ? ` Symbols approximated: ${result.fallback_symbols.join(", ")}.` : "";
      const partial = result.missing?.length ? ` Partial composition; missing columns: ${result.missing.join(", ")}.` : "";
      const incomplete = result.basis === "anhydrous" && result.incomplete_count ? ` ${result.incomplete_count} sample(s) have missing oxide values${payload.allow_incomplete_rows ? "; available oxides used" : "; excluded from normalization"}.` : "";
      status.textContent = `${summary}.${components}${partial}${incomplete}${fallback}`;
      const idColumn = data.columns.find(column => /^(sample|sample[ _]?(id|no|name)|id)$/i.test(column.trim()));
      const audit = result.audit ? {...result.audit, dataset: data.name || "Dataset", created_at: new Date().toISOString(),
        diagram_references: diagramReferences(x), reference_scope: "References illustrate variation diagrams or specific axis combinations; they do not validate this dataset, every selected Y axis, or the normalization choice.",
        total_sheet_rows: data.totalRows ?? rows.length, included_rows: rows.length, sample_id_column: idColumn || null,
        note: "Panel counts include valid values outside the visible axis limits. Rows excluded by the sheet filter are not included in this report.",
        axis_limits: {x: [payload.settings.x_min, payload.settings.x_max], y: payload.settings.y_axes}, diagnostics: result.diagnostics,
        samples: result.audit.samples.map((sample, index) => ({sheet_row: (data.rowIndices?.[index] ?? index) + 1,
          sample_id: idColumn ? data.rows[index][idColumn] ?? null : null, ...sample}))} : null;
      plot.reportCalculation?.(`${x} variation: ${ys.length} panel(s), ${rows.length} sample(s), ${payload.basis} basis. ${summary}.${components}${partial}${incomplete}${fallback}`, audit);
      saveControls(plot);
      return true;
    } catch (error) {
      if (id === requestId) showError(error.message);
    } finally {
      if (id === requestId) node("harker-render").disabled = false;
    }
  }

  async function exportPlot() {
    if (!await flushPendingUpdates()) return;
    if (!lastPayload) return;
    const plot = activePlot;
    const status = node("harker-status");
    const format = node("harker-format").value;
    const dpi = Number(node("harker-dpi").value);
    if (!Number.isFinite(dpi) || dpi < 72 || dpi > 600) {
      status.textContent = "Export DPI must be between 72 and 600.";
      return;
    }
    const preset = node("harker-export-size").value;
    const sizes = {a4: [210, 297], a3: [297, 420], a2: [420, 594], a1: [594, 841], a0: [841, 1189]};
    let outputSize = null;
    if (sizes[preset]) {
      const dimensions = node("harker-export-orientation").value === "landscape" ? [...sizes[preset]].reverse() : sizes[preset];
      outputSize = {width: dimensions[0], height: dimensions[1], unit: "mm"};
    } else if (preset === "custom") {
      outputSize = {width: Number(node("harker-export-width").value), height: Number(node("harker-export-height").value), unit: node("harker-export-unit").value};
      if (![outputSize.width, outputSize.height].every(value => Number.isFinite(value) && value > 0)) { status.textContent = "Enter positive output width and height."; return; }
      if (outputSize.unit === "px" && ![outputSize.width, outputSize.height].every(Number.isInteger)) { status.textContent = "Pixel dimensions must be whole numbers."; return; }
    }
    const payload = {...lastPayload, settings: {...lastPayload.settings, format, dpi, output_size: outputSize, interactive: false}};
    saveControls(plot);
    node("harker-export").disabled = true;
    try {
      const response = await fetch("/api/plots/harker", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(payload)});
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Export failed.");
      const mime = {png: "image/png", jpeg: "image/jpeg", tiff: "image/tiff", svg: "image/svg+xml", pdf: "application/pdf"}[format];
      const link = document.createElement("a");
      link.href = `data:${mime};base64,${result.image}`;
      link.download = `geocodile-variation.${format}`;
      link.click();
      if (plot === activePlot) status.textContent = `Exported ${format.toUpperCase()} at ${dpi} DPI. Vector formats preserve scalable lines and text.`;
    } catch (error) {
      if (plot === activePlot) status.textContent = `Export failed: ${error.message}`;
      plot.reportError(`Export failed: ${error.message}`);
    } finally {
      if (plot === activePlot) node("harker-export").disabled = !lastPayload;
    }
  }

  function reset() {
    clearTimeout(updateTimer);
    pendingUpdate = null;
    requestId++;
    plots = [];
    activePlot = null;
    imageData = null;
    lastPayload = null;
    if (!initialized) return;
    node("harker-settings").hidden = true;
    node("harker-export").disabled = true;
    node("plot-canvas-mount-1").replaceChildren();
    node("plot-empty-placeholder").hidden = false;
    node("legend-toolbar").hidden = true;
    node("plot-tabs-strip").replaceChildren();
    const badge = node("badge-plot-count");
    if (badge) badge.textContent = "0";
    const tools = document.querySelector(".canvas-tool-group");
    if (tools) tools.hidden = true;
  }

  function serialize(sourceIndex) {
    if (initialized) saveControls(activePlot);
    return {active: plots.indexOf(activePlot), items: plots.map(plot => ({
      title: plot.title, sourceName: plot.sourceName, source: sourceIndex(plot.source), columns: plot.columns, index: plot.index,
      controls: plot.controls, image: plot.image, payload: plot.payload, status: plot.status,
      ySettings: plot.ySettings, legendBounds: plot.legendBounds, legendItems: plot.legendItems, editRegions: plot.editRegions, points: plot.points, selectedSamples: plot.selectedSamples, sampleLabelColumn: plot.sampleLabelColumn
    }))};
  }

  function restore(saved, sources, providerFor, onError = () => {}, onCalculation = () => {}) {
    if (!saved || !Array.isArray(saved.items) || !saved.items.length) return;
    init();
    saveControls(activePlot);
    const restored = [];
    for (const item of saved.items) {
      if (!item || !Array.isArray(item.columns) || !item.columns.every(column => typeof column === "string") ||
          !item.controls || typeof item.controls !== "object" || !Array.isArray(item.controls["harker-y"])) continue;
      if (item.image != null && (typeof item.image !== "string" || !/^data:image\/png;base64,[a-z0-9+/=]+$/i.test(item.image))) continue;
      const source = Number.isInteger(item.source) && item.source >= 0 ? sources[item.source] || null : null;
      const plot = {id: nextPlotId++, title: String(item.title || "Restored diagram"),
        sourceName: String(item.sourceName || "Dataset"), source, columns: item.columns, index: Object.values(indices).find(index => index.name === item.index?.name) || null,
        controls: item.controls, image: item.image || null, ySettings: item.ySettings || item.payload?.settings?.y_axes || {}, legendBounds: item.legendBounds || null, legendItems: item.legendItems || [], editRegions: item.editRegions || [], points: item.points || [], selectedSamples: item.selectedSamples || [], sampleLabelColumn: item.sampleLabelColumn || "",
        payload: item.payload && typeof item.payload === "object" ? item.payload : null,
        status: String(item.status || "Restored diagram."), getData: providerFor(source), reportError: onError, reportCalculation: onCalculation};
      plots.push(plot);
      restored.push(plot);
    }
    if (!restored.length) return;
    const toolbar = document.querySelector(".plot-canvas-toolbar");
    if (toolbar) toolbar.hidden = false;
    const tools = document.querySelector(".canvas-tool-group");
    if (tools) tools.hidden = false;
    const actions = document.querySelector(".plot-subtabs-actions");
    if (actions) actions.hidden = true;
    activatePlot(restored[Number.isInteger(saved.active) ? saved.active : 0] || restored[0]);
  }

  window.HarkerPlot = {open, reset, exportPlot, flushPendingUpdates, serialize, restore, supports: action => Object.hasOwn(axes, action) || Object.hasOwn(indices, action), oxide};
})();
