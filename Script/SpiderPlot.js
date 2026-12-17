(function (root) {
  "use strict";

  const {standards, defaultStandard, meanStandard} = root.SpiderStandards;
  const {prepare, meanElements, elementsFor} = root.SpiderData;
  const {chart} = root.SpiderSVG;

  class SpiderPlotFamily extends root.PlotFamily {
    constructor() {
      super();
      this.settings = new root.SpiderSettingsController({getPlot: () => this.current, chart, paint: () => this.paint(), draw: () => this.draw()});
      this.reference = new root.SpiderReferenceController({getPlot: () => this.current, draw: () => this.draw(), onElementsChanged: elements => this.settings.syncHighlightElements(elements)});
      this.canvas = new root.SpiderCanvas({getPlot: () => this.current, isActive: () => this.active, chart, paint: () => this.paint(), syncLegendEditor: () => this.settings.syncLegendEditor()});
      this.svgPlot = this;
    }

    activate(target = this.current) {
      if (target && target !== this.current && this.active) this.settings.flush();
      this.current = target;
      const plot = this.current;
      if (!plot) return;
      root.PlotWorkspace.deactivateOthers("spider");
      const elements = plot.standardId === meanStandard ? meanElements({columns: plot.columns}, plot.elementMode, plot.customElements) : elementsFor(standards[plot.standardId]);
      this.active = true;
      root.PlotCanvas?.init();
      for (const id of ["harker-settings", "legend-toolbar", "panel-toolbar"]) document.getElementById(id).hidden = true;
      document.getElementById("spider-settings").hidden = false;
      document.getElementById("spider-toolbar").hidden = false;
      const tools = document.querySelector(".canvas-tool-group"), exportGroup = document.querySelector(".canvas-export-group");
      if (tools) tools.hidden = false;
      if (exportGroup) exportGroup.hidden = true;
      document.getElementById("plot-empty-placeholder").hidden = true;
      const mount = document.getElementById("plot-canvas-mount-1");
      const picker = this.reference.markup();
      mount.innerHTML = `<section class="spider-workspace" aria-label="Normalized element diagram">${picker}<div id="spider-chart"></div></section>`;
      this.reference.setup();
      document.getElementById("spider-unit").value = plot.unit;
      this.reference.sync();
      this.settings.setup(elements);
      document.getElementById("spider-chart").innerHTML = plot.svg;
      if (!plot.svg && plot.status) { const error = document.createElement("div"); error.className = plot.standardId === meanStandard && (plot.status.startsWith("Choose") || plot.status.startsWith("Enter at least")) ? "spider-mean-empty" : "harker-error"; error.textContent = plot.status; document.getElementById("spider-chart").appendChild(error); }
      document.getElementById("spider-status").textContent = plot.status;
      const exportButton = document.getElementById("spider-export");
      exportButton.disabled = !plot.svg;
      document.getElementById("spider-draw").onclick = () => this.draw();
      document.getElementById("spider-unit").onchange = () => this.draw();
      const useSelection = document.getElementById("spider-mean-use-selection");
      if (useSelection) useSelection.onclick = () => { const picker = document.getElementById("spider-mean-picker"); if (picker) { picker.open = true; picker.scrollIntoView({behavior: "smooth", block: "start"}); } };
      document.getElementById("spider-use-supplement").onchange = () => { this.settings.flush(); plot.useSupplement = document.getElementById("spider-use-supplement").checked; this.reference.sync(); this.draw(); };
      document.getElementById("spider-open-settings").onclick = () => root.PlotEditor?.open();
      document.getElementById("spider-open-title").onclick = () => { root.PlotEditor?.open("style"); document.getElementById("spider-title-input").focus(); };
      this.canvas.bind();
      exportButton.onclick = () => root.PlotEditor?.openExport();
      if (plot.needsRecalculation) {
        const data = plot.provider();
        if (data.sourceActive !== false && !data.sourceMissing) {
          plot.needsRecalculation = false;
          this.calculate();
          this.paint();
        } else {
          plot.status = this.sourceError(data);
          this.paint();
        }
      }
      this.canvas.updateView();
      root.PlotWorkspace.renderTabs();
    }

    calculate() {
      const plot = this.current;
      plot.svg = "";
      plot.result = null;
      try {
        const data = plot.provider();
        const sourceError = this.sourceError(data);
        if (sourceError) throw new Error(sourceError);
        if (!data.committed) throw new Error("Confirm the dataset in Sheet before plotting.");
        plot.columns = [...data.columns];
        if (this.active) this.settings.syncLegendColumns();
        const result = prepare(data, plot.unit, plot.standardId, plot.useSupplement, plot.referenceRowIndices, {mode: plot.elementMode, customElements: plot.customElements, referenceMode: plot.referenceMode, userReference: plot.userReference});
        plot.result = result;
        if (this.active) this.settings.syncLegendEditor();
        plot.svg = chart(result, plot.appearance);
        this.recoverFailure(plot);
        plot.status = `${result.samples.length} sample(s) plotted. ${result.skipped} non-positive or invalid value(s) omitted.${result.invalidReferenceValues ? ` ${result.invalidReferenceValues} invalid or negative reference value(s) ignored.` : ""}${result.missing.length ? ` Missing elements: ${result.missing.join(", ")}.` : ""}${result.referenceMissing.length ? ` No reference values for: ${result.referenceMissing.join(", ")}.` : ""}${result.supplemented ? ` Pr, Tb, Ho and Tm use ${standards[plot.standardId].supplement.name}.` : ""}`;
      } catch (error) { plot.status = error.message; this.recordFailure(plot); }
    }

    paint() {
      const plot = this.current;
      const status = document.getElementById("spider-status"), output = document.getElementById("spider-chart"), exportButton = document.getElementById("spider-export");
      output.innerHTML = plot.svg;
      if (!plot.svg) { const error = document.createElement("div"); error.className = plot.standardId === meanStandard && (plot.status.startsWith("Choose") || plot.status.startsWith("Enter at least")) ? "spider-mean-empty" : "harker-error"; error.textContent = plot.status; output.appendChild(error); }
      status.textContent = plot.status;
      exportButton.disabled = !plot.svg;
      this.canvas.updateView();
    }

    draw() {
      this.current.unit = document.getElementById("spider-unit").value;
      this.calculate();
      this.paint();
    }

    close(target = this.current) {
    const wasActive = this.active && target === this.current;
    if (wasActive) this.settings.flush();
    const index = this.collection.remove(target);
    if (index < 0) return;
    if (!wasActive) { if (target === this.current) this.current = this.collection.last(); root.PlotWorkspace.renderTabs(); return; }
    this.current = this.collection.last();
    if (this.current) { this.activate(this.current); return; }
    this.active = false;
    document.getElementById("spider-settings").hidden = true;
    document.getElementById("spider-toolbar").hidden = true;
    root.PlotEditor?.close();
    if (wasActive && !root.PlotWorkspace.activateOther(["harker", "classification"])) {
      document.getElementById("plot-canvas-mount-1").replaceChildren();
      document.getElementById("plot-empty-placeholder").hidden = false;
      const exportGroup = document.querySelector(".canvas-export-group");
      if (exportGroup) exportGroup.hidden = false;
    }
    root.PlotWorkspace.renderTabs();
  }

  openPlot({action, provider, source = null}) {
    return this.open(provider, source, action || defaultStandard);
  }

  redrawPlot() { return this.draw(); }

  canvasTools() { return this.canvas.canvasTools(); }

  settingsEditor() {
    return {containerId: "spider-settings", sectionSelector: ":scope > .spider-section", sectionPrefix: "spider-section-", titles: {style: "Title & appearance"}};
  }

  supportsProjectPersistence() { return true; }

  saveProject(sourceIndex) {
    if (this.active) this.settings.flush();
    return {active: this.active ? this.collection.items.indexOf(this.current) : -1, items: this.collection.items.map(plot => ({
      action: plot.standardId, title: plot.title, source: sourceIndex(plot.source), sourceName: plot.source ? plot.provider().name : plot.sourceName || "Dataset",
      state: {unit: plot.unit, elementMode: plot.elementMode, customElements: plot.customElements,
        referenceMode: plot.referenceMode, userReference: plot.userReference, referenceRowIndices: plot.referenceRowIndices,
        useSupplement: Boolean(plot.useSupplement), appearance: plot.appearance},
      view: {zoom: plot.zoom, tool: plot.tool}
    }))};
  }

  validateProjectItem(item, sources) {
    if (!standards[item.action] || item.state?.version !== 1) throw new Error(`Unsupported Spider diagram or state version: ${item.action}.`);
    const state = item.state.data, view = item.view;
    if (!state || !["ppm", "ppb"].includes(state.unit) || !["ree", "multi", "pge", "custom"].includes(state.elementMode) ||
        !["samples", "manual"].includes(state.referenceMode) || typeof state.useSupplement !== "boolean" ||
        !Array.isArray(state.referenceRowIndices) || !state.referenceRowIndices.every(index => Number.isInteger(index) && index >= 0) || new Set(state.referenceRowIndices).size !== state.referenceRowIndices.length ||
        !(state.customElements === null || (Array.isArray(state.customElements) && state.customElements.every(element => typeof element === "string"))) ||
        !state.userReference || Array.isArray(state.userReference) || typeof state.userReference !== "object" ||
        !state.appearance || Array.isArray(state.appearance) || typeof state.appearance !== "object" ||
        !state.appearance.legendLabels || !state.appearance.legendItemStyles || !Array.isArray(state.appearance.extraHighlights) ||
        !Number.isFinite(view.zoom) || view.zoom <= 0 || !["pointer", "pan"].includes(view.tool)) throw new Error(`Invalid Spider settings: ${item.title}.`);
    const source = item.source.dataset === null ? null : sources[item.source.dataset];
    if (source && state.referenceRowIndices.some(index => index >= source.rows.length)) throw new Error(`Invalid Spider reference sample: ${item.title}.`);
  }

  restoreProject(saved, {sources, providerFor}) {
    const restored = [];
    for (const item of saved.items) {
      this.validateProjectItem(item, sources);
      const source = item.source.dataset === null ? null : sources[item.source.dataset];
      const provider = providerFor(source), state = item.state.data;
      const plot = {provider, source, sourceName: item.source.name, standardId: item.action, title: item.title, ...state,
        columns: source ? [...source.columns] : [], zoom: item.view.zoom, tool: item.view.tool,
        svg: "", result: null, status: source ? "Select this diagram to recalculate it." : "This plot's source sheet was closed. Open a new plot from an available sheet.",
        legendItem: "", needsRecalculation: true};
      this.collection.add(plot);
      restored.push(plot);
    }
    if (restored.length && !this.current) this.current = restored[0];
    return restored;
  }

  open(provider, source = null, standardId = defaultStandard) {
    if (!standards[standardId]) throw new Error("Unknown normalization standard.");
    if (this.active) this.settings.flush();
    const data = provider();
    const elements = standardId === meanStandard ? meanElements(data) : elementsFor(standards[standardId]);
    this.current = {provider, source, standardId, elementMode: "ree", customElements: null, referenceMode: "samples", userReference: {}, referenceRowIndices: [], columns: [...data.columns], title: `${standards[standardId].tab} — ${data.name || "Dataset"}`, unit: "ppm", svg: "", status: "", zoom: 1, tool: "pointer", legendItem: "", appearance: root.SpiderSettingsController.defaults(elements)};
    this.collection.add(this.current);
    this.activate();
    this.draw();
  }

  deactivate() {
    if (!this.active) return;
    this.settings.flush();
    this.active = false;
    document.getElementById("spider-settings").hidden = true;
    document.getElementById("spider-toolbar").hidden = true;
    root.PlotEditor?.close();
  }

  retryFailed(source, isCurrent = () => true) {
    if (!source) return;
    const current = this.current, wasActive = this.active;
    for (const item of this.failedPlotsFor(source)) {
      if (!isCurrent()) break;
      const data = item.provider();
      if (!data.committed || data.sourceActive === false) continue;
      this.current = item;
      this.active = wasActive && item === current;
      if (this.active) this.draw(); else this.calculate();
    }
    this.current = current;
    this.active = wasActive;
  }

  prepareExport() { this.settings.flush(); return Boolean(this.current?.svg); }

  exportPreview() {
    if (!this.current?.svg) return null;
    const match = this.current.svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    return {svg: this.current.svg, width: Number(match?.[1]) || 920, height: Number(match?.[2]) || 510};
  }

  async exportPlot(settings) {
    const current = this.current, preview = this.exportPreview();
    if (!preview) throw new Error("Draw the diagram before exporting.");
    const filename = current.useSupplement ? standards[current.standardId].filename.replace(/\.svg$/, "-haskin-1968.svg") : standards[current.standardId].filename;
    return root.PlotExport.exportSvg(preview.svg, settings, filename.replace(/\.svg$/, ""));
  }

    activateLast() {
      const target = this.current || this.collection.last();
      if (!target) return false;
      this.activate(target);
      return true;
    }
  }

  root.SpiderPlot = new SpiderPlotFamily();
  root.PlotWorkspace?.register("spider", root.SpiderPlot);
})(typeof window === "undefined" ? globalThis : window);
