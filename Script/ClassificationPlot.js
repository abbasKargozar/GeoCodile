(function (root) {
  "use strict";

  const workflows = root.ClassificationWorkflows;
  const action = workflows.defaultAction;
  const style = root.ClassificationStyle;
  const node = id => document.getElementById(id);
  const escape = value => String(value).replace(/[&<>"']/g, char => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"})[char]);

  class ClassificationPlot extends root.PlotFamily {
    constructor() {
      super();
      this.action = action;
      this.svgPlot = this;
    }

    chart(result, title = "", settings = style.defaults()) { return (this.current?.workflow || workflows.get(action)).render(result, title, settings); }

  async draw(plot = this.current, {background = false, isCurrent = () => true} = {}) {
    if (!plot || !this.collection.items.includes(plot) || (!background && (!this.active || plot !== this.current))) return;
    const request = ++plot.request;
    const status = node("classification-status"), canvas = node("classification-chart");
    plot.result = null;
    plot.svg = "";
    if (!background) {
      canvas.replaceChildren();
      status.textContent = plot.workflow.preparingMessage;
    }
    const acceptsRequest = () => isCurrent() && this.collection.items.includes(plot) && request === plot.request &&
      (background || this.isRequestCurrent(plot, true));
    let data;
    try {
      data = plot.provider();
      const sourceError = this.sourceError(data);
      if (sourceError) throw new Error(sourceError);
      const result = await plot.workflow.prepare(data);
      if (!acceptsRequest()) return;
      if (data.isCurrent && !data.isCurrent()) { if (!background) status.textContent = "The source sheet changed. Return to it and refresh the diagram."; return; }
      plot.result = result;
      plot.sourceColumns = [...data.columns];
      plot.resultIsCurrent = data.isCurrent;
      plot.svg = plot.workflow.render(plot.result, plot.diagramTitle, plot.sampleStyle);
      if (!background) this.syncStyleControls();
      if (!background) { canvas.innerHTML = plot.svg; this.applyCanvasView(); }
      const summary = plot.workflow.summarize(result, data);
      plot.status = summary.status;
      if (!background) status.textContent = plot.status;
      this.recoverFailure(plot, plot.callbacks.resolve);
      for (const record of summary.logs) plot.callbacks.log?.(record.level, record.message, record.audit, plot.workflow.logCategory);
    } catch (error) {
      if (!acceptsRequest()) return;
      if (data?.isCurrent && !data.isCurrent() && data.sourceActive !== false) {
        if (!background) status.textContent = "The source sheet changed. Return to it and refresh the diagram.";
        return;
      }
      plot.svg = ""; plot.status = error.message;
      if (!background) {
        try { canvas.innerHTML = plot.workflow.render({samples: []}, plot.diagramTitle, plot.sampleStyle); }
        catch { canvas.replaceChildren(); }
        status.textContent = error.message;
      }
      const record = plot.callbacks.log?.("ERROR", error.message, undefined, plot.workflow.logCategory);
      this.recordFailure(plot, record);
    }
  }

  activate(target = this.current) {
    if (!target) return;
    this.current = target;
    root.PlotWorkspace.deactivateOthers("classification");
    this.active = true;
    root.PlotCanvas?.init();
    for (const id of ["harker-settings", "spider-settings", "spider-toolbar", "legend-toolbar", "panel-toolbar"]) node(id).hidden = true;
    node("classification-settings").hidden = false;
    const titleInput = node("classification-title-input");
    titleInput.value = target.diagramTitle || "";
    titleInput.oninput = () => {
      target.diagramTitle = titleInput.value;
      if (target.result) {
        target.svg = target.workflow.render(target.result, target.diagramTitle, target.sampleStyle);
        node("classification-chart").innerHTML = target.svg;
        this.applyCanvasView();
      }
    };
    this.bindStyleControls(target);
    const tools = document.querySelector(".canvas-tool-group"), exports = document.querySelector(".canvas-export-group");
    if (tools) tools.hidden = false;
    if (exports) exports.hidden = true;
    node("plot-empty-placeholder").hidden = true;
    node("plot-canvas-mount-1").innerHTML = `<section class="classification-workspace"><div class="classification-bar"><strong>${escape(target.workflow.definition.workspaceTitle)}</strong><button type="button" id="classification-refresh">Refresh diagram</button><button type="button" id="classification-export">Export diagram</button></div><p class="classification-note">${escape(target.workflow.definition.note)}</p><p id="classification-status" class="classification-status" role="status"></p><div id="classification-chart"></div></section>`;
    node("classification-refresh").onclick = () => this.draw();
    node("classification-export").textContent = "Export diagram";
    node("classification-export").onclick = () => root.PlotEditor?.openExport();
    const canvas = node("classification-chart"), stage = node("plot-render-stage"), selected = this.current;
    let pan = null;
    canvas.onpointerdown = event => {
      if (event.button !== 0 || selected.canvasTool !== "pan") return;
      pan = root.PlotCanvas.startPan(event, stage);
      canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
    };
    canvas.onpointermove = event => { if (pan) root.PlotCanvas.movePan(pan, event, stage); };
    canvas.onpointerup = canvas.onpointercancel = event => { if (pan?.pointerId === event.pointerId) pan = null; };
    if (this.current.result && this.current.resultIsCurrent?.()) {
      node("classification-chart").innerHTML = this.current.svg;
      node("classification-status").textContent = this.current.status;
      this.applyCanvasView();
    } else this.draw();
    root.PlotWorkspace.renderTabs();
  }

  close(target) {
    const index = this.collection.remove(target);
    if (index < 0) return;
    const wasActive = this.active && this.current === target;
    if (wasActive) {
      this.deactivate();
      this.current = this.collection.last();
      if (this.current) this.activate(this.current);
      else if (!root.PlotWorkspace.activateOther(["harker", "spider"])) {
        root.PlotEditor?.close();
        node("plot-canvas-mount-1").replaceChildren();
        node("plot-empty-placeholder").hidden = false;
      }
    } else if (this.current === target) this.current = this.collection.last();
    root.PlotWorkspace.renderTabs();
  }

  openPlot({action: diagramAction = action, provider, source = null, callbacks = {}}) {
    if (!workflows.has(diagramAction)) throw new Error("Unknown classification diagram.");
    return this.open(provider, source, callbacks, diagramAction);
  }

  redrawPlot() { return this.draw(); }

  applyCanvasView() {
    const svg = node("classification-chart")?.querySelector?.("svg"), plot = this.current;
    if (!svg || !plot) return;
    const zoom = plot.canvasZoom || 1;
    svg.style.width = `${zoom * 100}%`;
    const height = Number(plot.svg.match(/viewBox="0 0 990 ([\d.]+)"/)?.[1]) || 625;
    svg.style.maxWidth = `min(${990 * zoom}px, calc((100vh - 260px) * ${990 / height * zoom}))`;
    svg.style.cursor = plot.canvasTool === "pan" ? "grab" : "default";
  }

  canvasTools() {
    return {tools: ["pointer", "pan"], selected: this.current.canvasTool || "pointer",
      select: tool => { this.current.canvasTool = tool; this.applyCanvasView(); },
      zoom: factor => { this.current.canvasZoom = root.PlotCanvas.zoom(this.current.canvasZoom, factor); this.applyCanvasView(); },
      reset: () => { this.current.canvasZoom = 1; root.PlotCanvas.resetScroll(); this.applyCanvasView(); }};
  }

  settingsEditor() {
    return {containerId: "classification-settings", sectionSelector: ":scope > .spider-section", sectionPrefix: "classification-section-", titles: {style: "Title & appearance"}};
  }

  syncStyleControls() {
    const plot = this.current, settings = plot.sampleStyle;
    const column = node("classification-legend-column"), selected = settings.legendColumn;
    column.replaceChildren();
    for (const value of ["", ...plot.sourceColumns]) {
      const option = document.createElement("option"); option.value = value; option.textContent = value || "Sample names"; column.appendChild(option);
    }
    if (selected && !plot.sourceColumns.includes(selected)) {
      const option = document.createElement("option"); option.value = selected; option.textContent = `${selected} (unavailable)`; column.appendChild(option);
    }
    column.value = selected;
    const visible = plot.workflow.visibleSamples(plot.result || {samples: []});
    const groups = style.entries(visible, settings).groups, selector = node("classification-legend-item");
    selector.replaceChildren();
    for (const group of groups) {
      const option = document.createElement("option"); option.value = group.key; option.textContent = group.name; selector.appendChild(option);
    }
    if (!groups.some(group => group.key === plot.selectedStyle)) plot.selectedStyle = groups[0]?.key || "";
    selector.value = plot.selectedStyle;
    const group = groups.find(entry => entry.key === plot.selectedStyle);
    for (const id of ["classification-legend-item", "classification-legend-label", "classification-marker-color", "classification-marker-shape"]) node(id).disabled = !group;
    node("classification-legend-label").value = group?.label || "";
    node("classification-marker-color").value = group?.color || "#1769aa";
    node("classification-marker-shape").value = group?.shape || "circle";
    for (const [id, key] of [["marker-size", "markerSize"], ["legend-size", "legendSize"], ["legend-background-color", "legendBackgroundColor"], ["legend-border-color", "legendBorderColor"]]) node(`classification-${id}`).value = settings[key];
    for (const [id, key] of [["legend", "legend"], ["legend-background", "legendBackground"], ["legend-border", "legendBorder"]]) node(`classification-${id}`).checked = settings[key];
  }

  bindStyleControls(plot) {
    const repaint = () => {
      if (plot.result) {
        plot.svg = plot.workflow.render(plot.result, plot.diagramTitle, plot.sampleStyle);
        node("classification-chart").innerHTML = plot.svg;
        this.applyCanvasView();
      }
    };
    const group = node("classification-legend-column");
    group.onchange = () => { plot.sampleStyle.legendColumn = group.value; plot.selectedStyle = ""; this.syncStyleControls(); repaint(); };
    node("classification-legend-item").onchange = event => { plot.selectedStyle = event.target.value; this.syncStyleControls(); };
    for (const [id, key] of [["legend", "legend"], ["legend-background", "legendBackground"], ["legend-border", "legendBorder"]]) {
      const field = node(`classification-${id}`); field.onchange = () => { plot.sampleStyle[key] = field.checked; repaint(); };
    }
    for (const [id, key] of [["legend-background-color", "legendBackgroundColor"], ["legend-border-color", "legendBorderColor"]]) {
      const field = node(`classification-${id}`); field.oninput = field.onchange = () => { plot.sampleStyle[key] = field.value; repaint(); };
    }
    for (const [id, key, min, max] of [["marker-size", "markerSize", 1, 15], ["legend-size", "legendSize", 7, 30]]) {
      const field = node(`classification-${id}`);
      field.oninput = field.onchange = () => { if (field.value === "" || !Number.isFinite(Number(field.value))) return; plot.sampleStyle[key] = Math.max(min, Math.min(max, Number(field.value))); repaint(); };
    }
    for (const [id, key] of [["legend-label", "label"], ["marker-color", "color"], ["marker-shape", "shape"]]) {
      const field = node(`classification-${id}`);
      field.oninput = field.onchange = () => {
        if (!plot.selectedStyle) return;
        plot.sampleStyle.items[plot.selectedStyle] = {...plot.sampleStyle.items[plot.selectedStyle], [key]: field.value};
        repaint();
      };
    }
    this.syncStyleControls();
  }

  deactivate() {
    if (!this.active) return;
    this.active = false;
    node("classification-settings").hidden = true;
  }

  supportsProjectPersistence() { return true; }

  saveProject(sourceIndex) {
    return {active: this.active ? this.collection.items.indexOf(this.current) : -1, items: this.collection.items.map(plot => ({
      action: plot.workflow.definition.action, title: plot.title, source: sourceIndex(plot.source),
      sourceName: plot.source ? plot.provider().name : plot.sourceName, state: {diagramTitle: plot.diagramTitle || "", sampleStyle: plot.sampleStyle}, view: {}
    }))};
  }

  validateProjectItem(item) {
    if (!workflows.has(item.action) || item.state.version !== 1) throw new Error(`Unsupported Classification diagram or state version: ${item.action}.`);
    if (Object.keys(item.state.data).some(key => !["diagramTitle", "sampleStyle"].includes(key)) || (item.state.data.diagramTitle !== undefined && typeof item.state.data.diagramTitle !== "string") || (item.state.data.sampleStyle !== undefined && !style.validate(item.state.data.sampleStyle)) || Object.keys(item.view).length) throw new Error(`Unsupported Classification settings: ${item.title}.`);
  }

  restoreProject(saved, {sources, providerFor, callbacks = {}}) {
    const restored = [];
    for (const item of saved.items) {
      this.validateProjectItem(item);
      const source = item.source.dataset === null ? null : sources[item.source.dataset];
      const plot = {provider: providerFor(source), source, callbacks, workflow: workflows.get(item.action), sourceName: item.source.name,
        title: item.title, diagramTitle: item.state.data.diagramTitle || "", sampleStyle: item.state.data.sampleStyle || style.defaults(), sourceColumns: source?.columns || [], request: 0, result: null, svg: ""};
      this.collection.add(plot);
      restored.push(plot);
    }
    if (restored.length && !this.current) this.current = restored[0];
    return restored;
  }

  open(provider, source, callbacks = {}, diagramAction = action) {
    const data = provider();
    const workflow = workflows.get(diagramAction);
    if (!workflow) throw new Error("Unknown classification diagram.");
    this.current = {provider, source, callbacks, workflow, sourceName: data.name || "Dataset", sourceColumns: [...data.columns], sampleStyle: style.defaults(), request: 0, result: null, diagramTitle: "", title: `${workflow.definition.tabTitle} — ${data.name || "Dataset"}`, svg: ""};
    this.collection.add(this.current);
    this.activate(this.current);
  }

  async exportPlot(settings) {
    return root.PlotExport.exportSvg(this.current?.svg, settings, this.current?.workflow.definition.exportName);
  }

  exportPreview() {
    if (!this.current?.svg) return null;
    const height = Number(this.current.svg.match(/viewBox="0 0 990 ([\d.]+)"/)?.[1]) || 625;
    return {svg: this.current.svg, width: 990, height};
  }

  async retryFailed(source, isCurrent = () => true) {
    for (const plot of this.failedPlotsFor(source)) {
      if (!isCurrent()) break;
      if (!this.collection.items.includes(plot) || plot.provider().sourceActive === false) continue;
      const background = !this.active || this.current !== plot;
      await this.draw(plot, {background, isCurrent});
    }
  }
  }

  root.ClassificationPlot = new ClassificationPlot();
  root.PlotWorkspace.register("classification", root.ClassificationPlot);
})(typeof window === "undefined" ? globalThis : window);
