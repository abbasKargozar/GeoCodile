(function (root) {
  "use strict";

  class PlotTabs {
    static append(strip, plot, selected, activate, close) {
      const group = document.createElement("div");
      const tab = document.createElement("button"), closeButton = document.createElement("button");
      group.className = `plot-subtab${selected ? " is-active" : ""}`;
      tab.type = "button"; tab.className = "plot-subtab-select"; tab.textContent = plot.title; tab.title = plot.title;
      tab.setAttribute("role", "tab"); tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      tab.addEventListener("click", () => activate(plot));
      closeButton.type = "button"; closeButton.className = "btn-close-subtab"; closeButton.textContent = "×";
      closeButton.title = `Close ${plot.title}`; closeButton.setAttribute("aria-label", closeButton.title);
      closeButton.addEventListener("click", () => {
        const restoreFocus = document.activeElement === closeButton;
        close(plot);
        if (restoreFocus) (strip.querySelector?.('[role="tab"][aria-selected="true"]') || document.getElementById("tab-btn-plot"))?.focus();
      });
      group.append(tab, closeButton); strip.appendChild(group);
    }
  }

  class PlotCollection {
    constructor(items = []) {
      this.items = items;
    }

    add(plot) {
      this.items.push(plot);
      return plot;
    }

    remove(plot) {
      const index = this.items.indexOf(plot);
      if (index >= 0) this.items.splice(index, 1);
      return index;
    }

    last() { return this.items.at(-1) || null; }

    nearest(index) { return this.items[Math.min(index, this.items.length - 1)] || null; }

    clear() { this.items.length = 0; }

    renderTabs(strip, selected, activate, close) {
      for (const plot of this.items) PlotTabs.append(strip, plot, plot === selected, activate, close);
    }
  }

  class PlotFamily {
    static validate(family) {
      const required = ["openPlot", "activate", "close", "redrawPlot", "exportPlot", "retryFailed"];
      const missing = required.filter(name => typeof family?.[name] !== "function" || family[name] === PlotFamily.prototype[name]);
      if (typeof family?.supportsProjectPersistence !== "function") missing.push("supportsProjectPersistence");
      else if (family.supportsProjectPersistence()) {
        for (const name of ["saveProject", "restoreProject"]) {
          if (typeof family[name] !== "function" || family[name] === PlotFamily.prototype[name]) missing.push(name);
        }
      }
      if (missing.length) throw new TypeError(`Incomplete plot family contract: ${missing.join(", ")}`);
      return family;
    }

    constructor() {
      this.collection = new PlotCollection();
      this.current = null;
      this.active = false;
    }

    openPlot() { throw new Error("Plot family must implement openPlot."); }

    redrawPlot() { throw new Error("Plot family must implement redrawPlot."); }

    supportsProjectPersistence() { return false; }

    settingsEditor() { return null; }

    saveProject() { throw new Error("Project persistence is not supported by this plot family."); }

    restoreProject() { throw new Error("Project persistence is not supported by this plot family."); }

    count() { return this.collection.items.length; }

    isActive() { return this.active; }

    isRequestCurrent(plot, latest, snapshot = null) {
      return Boolean(latest && this.isActive() && this.current === plot && (!snapshot?.isCurrent || snapshot.isCurrent()));
    }

    failedPlotsFor(source) {
      return source ? this.collection.items.filter(plot => plot.failed && plot.source === source) : [];
    }

    recordFailure(plot, record, key = "errorRecords") {
      if (!plot) return;
      if (key === "errorRecords") plot.failed = true;
      if (record) (plot[key] ||= []).push(record);
    }

    recoverFailure(plot, resolve, key = "errorRecords") {
      if (key === "errorRecords") plot.failed = false;
      if (plot[key]?.length) resolve?.(plot[key]);
      plot[key] = [];
    }

    sourceError(data) {
      if (data.sourceMissing) return "This plot's source sheet was closed. Open a new plot from an available sheet.";
      if (data.sourceActive === false) return "Return to this plot's source sheet before drawing again.";
      return null;
    }

    deactivate() { this.active = false; }

    renderTab(strip) {
      this.collection.renderTabs(strip, this.active ? this.current : null, plot => this.activate(plot), plot => this.close(plot));
    }

    activateLast() {
      const target = this.collection.last();
      if (!target) return false;
      this.activate(target);
      return true;
    }

    captureActive() {
      const target = this.current;
      return () => { if (this.collection.items.includes(target)) this.activate(target); };
    }

    reset() {
      this.deactivate();
      this.collection.clear();
      this.current = null;
    }
  }

  class PlotWorkspace {
    constructor() {
      this.families = new Map();
      this.projectIds = new WeakMap();
      this.allocatedProjectIds = new Set();
      this.nextProjectId = 1;
      this.tabOrder = [];
    }

    register(name, family) {
      if (family instanceof PlotFamily) PlotFamily.validate(family);
      this.families.set(name, family);
    }

    projectId(plot) {
      if (!this.projectIds.has(plot)) {
        let id;
        do { id = `plot-${this.nextProjectId++}`; } while (this.allocatedProjectIds.has(id));
        this.projectIds.set(plot, id);
        this.allocatedProjectIds.add(id);
      }
      return this.projectIds.get(plot);
    }

    orderedPlots() {
      const available = [];
      for (const [name, family] of this.families) {
        if (!Array.isArray(family.collection?.items)) return null;
        for (const plot of family.collection.items) available.push({name, family, plot});
      }
      const live = new Set(available.map(entry => entry.plot));
      this.tabOrder = this.tabOrder.filter(entry => live.has(entry.plot));
      const known = new Set(this.tabOrder.map(entry => entry.plot));
      this.tabOrder.push(...available.filter(entry => !known.has(entry.plot)));
      return this.tabOrder.slice();
    }

    saveProject(sourceIndex, datasetCount) {
      const items = [], records = new Map();
      let active = null;
      for (const [name, family] of this.families) {
        if (!family.count()) continue;
        if (!family.supportsProjectPersistence?.() || !["harker", "spider", "classification"].includes(name)) throw new Error(`Project saving is not yet supported for ${name} diagrams. Close them before saving.`);
        const saved = family.saveProject(sourceIndex);
        for (const [index, item] of saved.items.entries()) {
          const plot = family.collection.items[index], id = this.projectId(plot);
          const isHarker = name === "harker";
          const data = isHarker ? {legacy: item} : item.state;
          records.set(plot, {id, family: name, action: item.action || "harker:legacy", title: item.title,
            source: {dataset: item.source, name: item.sourceName || "Dataset"},
            state: {version: 1, data: JSON.parse(JSON.stringify(data))}, view: isHarker ? {} : JSON.parse(JSON.stringify(item.view))});
          if (family.isActive() && family.current === plot) active = id;
        }
      }
      for (const entry of this.orderedPlots() || []) if (records.has(entry.plot)) items.push(records.get(entry.plot));
      return root.PlotProjectFormat.validate({version: 1, active, items}, {datasetCount});
    }

    validateProject(saved, sources) {
      if (saved == null || (saved.version === undefined && Array.isArray(saved.items))) return;
      root.PlotProjectFormat.validate(saved, {datasetCount: sources.length});
      const rejectExtras = (value, allowed) => {
        if (Object.keys(value).some(key => !allowed.includes(key))) throw new Error("Project contains unsupported plot fields that cannot be preserved.");
      };
      rejectExtras(saved, ["version", "active", "items"]);
      for (const item of saved.items) {
        rejectExtras(item, ["id", "family", "action", "title", "source", "state", "view"]);
        rejectExtras(item.source, ["dataset", "name"]);
        rejectExtras(item.state, ["version", "data"]);
        if (item.family === "spider") {
          rejectExtras(item.state.data, ["unit", "elementMode", "customElements", "referenceMode", "userReference", "referenceRowIndices", "useSupplement", "appearance"]);
          rejectExtras(item.view, ["zoom", "tool"]);
          this.families.get("spider").validateProjectItem(item, sources);
        }
        else if (item.family === "classification") this.families.get("classification").validateProjectItem(item);
        else if (item.family === "harker") {
          const legacy = item.state?.data?.legacy;
          if (item.state.version !== 1 || !legacy || !Array.isArray(legacy.columns) || !legacy.columns.every(column => typeof column === "string") ||
              !legacy.controls || !Array.isArray(legacy.controls["harker-y"]) ||
              (legacy.image != null && (typeof legacy.image !== "string" || !/^data:image\/png;base64,[a-z0-9+/=]+$/i.test(legacy.image)))) throw new Error(`Invalid Harker diagram: ${item.title}.`);
          rejectExtras(item.state.data, ["legacy"]);
          rejectExtras(item.view, []);
          rejectExtras(legacy, ["title", "action", "sourceName", "source", "columns", "index", "trace", "controls", "image", "payload", "status", "ySettings", "textStyles", "legendBounds", "legendItems", "editRegions", "points", "selectedSamples", "sampleLabelColumn"]);
        } else throw new Error(`Unsupported project diagram family: ${item.family}.`);
      }
    }

    restoreProject(saved, {sources, providerFor, callbacks = {}}) {
      if (!saved) return 0;
      this.validateProject(saved, sources);
      const harker = this.families.get("harker"), spider = this.families.get("spider"), classification = this.families.get("classification");
      if (saved.version === undefined) return harker?.restoreProject(saved, {sources, providerFor, callbacks})?.length || 0;
      const previousOrder = this.orderedPlots() || [];
      const harkerItems = saved.items.filter(item => item.family === "harker");
      const spiderItems = saved.items.filter(item => item.family === "spider");
      const classificationItems = saved.items.filter(item => item.family === "classification");
      const legacyItems = harkerItems.map(item => ({...item.state.data.legacy, source: item.source.dataset}));
      const selectedHarker = harkerItems.findIndex(item => item.id === saved.active);
      const restoredHarker = harkerItems.length ? harker.restoreProject({active: selectedHarker, items: legacyItems}, {sources, providerFor, callbacks, activate: false}) : [];
      const restoredSpider = spiderItems.length ? spider.restoreProject({items: spiderItems}, {sources, providerFor}) : [];
      const restoredClassification = classificationItems.length ? classification.restoreProject({items: classificationItems}, {sources, providerFor, callbacks}) : [];
      const restored = new Map();
      for (const [items, plots, family] of [[harkerItems, restoredHarker, harker], [spiderItems, restoredSpider, spider], [classificationItems, restoredClassification, classification]]) {
        items.forEach((item, index) => restored.set(item.id, {name: item.family, family, plot: plots[index]}));
      }
      const additions = saved.items.map(item => {
        const entry = restored.get(item.id);
        if (!this.allocatedProjectIds.has(item.id)) {
          this.projectIds.set(entry.plot, item.id);
          this.allocatedProjectIds.add(item.id);
        } else this.projectId(entry.plot);
        return entry;
      });
      this.tabOrder = previousOrder.concat(additions);
      const selected = restored.get(saved.active);
      if (selected) selected.family.activate(selected.plot);
      this.renderTabs();
      return restoredHarker.length + restoredSpider.length + restoredClassification.length;
    }

    renderTabs() {
      const strip = document.getElementById("plot-tabs-strip"), badge = document.getElementById("badge-plot-count");
      if (strip) {
        strip.replaceChildren();
        const entries = this.orderedPlots();
        if (entries) for (const {family, plot} of entries) PlotTabs.append(strip, plot, family.isActive() && family.current === plot, item => family.activate(item), item => family.close(item));
        else for (const family of this.families.values()) family.renderTab(strip);
      }
      if (badge) badge.textContent = String([...this.families.values()].reduce((total, family) => total + family.count(), 0));
      root.PlotEditor?.syncActiveFamily?.();
      root.PlotCanvas?.sync();
    }

    deactivateOthers(name) {
      for (const [familyName, family] of this.families) if (familyName !== name) family.deactivate();
    }

    activeSvgPlot() {
      for (const family of this.families.values()) if (family.svgPlot && family.isActive()) return family.svgPlot;
      return null;
    }

    activeFamily() {
      for (const family of this.families.values()) if (family.isActive?.()) return family;
      return null;
    }

    captureActive(excludedName) {
      for (const [name, family] of this.families) {
        if (name !== excludedName && family.isActive?.()) return family.captureActive?.() || null;
      }
      return null;
    }

    async retryFailed(source, isCurrent = () => true) {
      for (const family of this.families.values()) {
        if (!isCurrent()) return;
        await family.retryFailed?.(source, isCurrent);
      }
    }

    reset() {
      for (const family of this.families.values()) family.reset?.();
      document.getElementById("plot-canvas-mount-1")?.replaceChildren();
      const placeholder = document.getElementById("plot-empty-placeholder");
      if (placeholder) placeholder.hidden = false;
      const tools = document.querySelector(".canvas-tool-group");
      if (tools) tools.hidden = true;
      this.renderTabs();
    }

    activateOther(names) {
      for (const name of names) {
        const family = this.families.get(name);
        if (family?.activateLast()) return true;
      }
      return false;
    }
  }

  root.PlotTabs = PlotTabs;
  root.PlotCollection = PlotCollection;
  root.PlotFamily = PlotFamily;
  root.PlotWorkspace = new PlotWorkspace();
})(typeof window === "undefined" ? globalThis : window);
