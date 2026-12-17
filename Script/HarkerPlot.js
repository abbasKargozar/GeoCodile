(function () {
  "use strict";

  const traceAxes = {"harker:xaxis-zr": "Zr", "harker:xaxis-th": "Th", "harker:xaxis-nb": "Nb", "harker:xaxis-y": "Y", "harker:xaxis-cr": "Cr", "harker:xaxis-ni": "Ni"};
  const tracePresets = {
    Zr: {ys: ["SiO2", "TiO2", "Al2O3", "MgO", "CaO", "Na2O", "K2O", "Sc", "Y", "Nb"], rocks: "Madagascar tholeiitic and transitional lavas and rhyodacites"},
    Th: {ys: ["Ba", "Nb", "Rb", "Y", "Sr", "La", "Zr", "V"], rocks: "Kepez basalt, andesite and dacite"},
    Nb: {ys: ["Ba", "Rb", "Zr", "Th", "La", "Sm", "Gd", "Yb"], rocks: "Curaçao basaltic lavas and picrites"},
    Y: {ys: ["Cr"], rocks: "continental basalts and microgabbro, Tethyan Himalaya"},
    Cr: {ys: ["Ce"], rocks: "Kesem alkali and Megezez transitional basalts"},
    Ni: {ys: ["Cr"], rocks: "DSDP Leg 37 oceanic basalts"}
  };
  const axes = {"harker:xaxis-sio2": "SiO2", "harker:xaxis-mgo": "MgO", "harker:xaxis-al2o3": "Al2O3", "harker:xaxis-tio2": "TiO2", "harker:xaxis-caO": "CaO", ...traceAxes};
  const indices = {
    "harker:xaxis-thornton-tuttle-di": {name: "di", label: "DI (provided normative minerals)", reference: "Thornton & Tuttle (1960), p. 665: sum of normative Qz, Or, Ab, Ne, Lc and Kp. Requires normative mineral wt.% columns; the experimental CIPW calculation can create these in a separate table."},
    "harker:xaxis-cia": {name: "cia", label: "CIA (silicate CaO or estimate)", reference: "Nesbitt & Young (1982), p. 715; McLennan (1993), p. 297: uses supplied CaO_silicate, otherwise phosphate correction followed by min(CaO, Na2O) in moles. The approximation is not a measurement."},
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
    CaO: "Pierru et al. (2022), supplementary Figure S-8D, Science Advances 8, eabo1036, DOI 10.1126/sciadv.abo1036 (Al2O3 vs CaO in experimental melts and mafic-ultramafic lavas).",
    Zr: "Melluso et al. (2001), Figure 4: major and trace elements vs Zr.",
    Th: "Ekici (2016), Figure 6, DOI 10.1080/09853111.2015.1121796: trace elements vs Th.",
    Nb: "Hastie et al. (2016), Figure 2: trace elements vs Nb.",
    Y: "Vannay & Spring (1993), Figure 4, DOI 10.1144/GSL.SP.1993.074.01.17: Cr vs Y.",
    Cr: "Girum et al. (2023), Figure 9: trace elements vs Cr.",
    Ni: "Strong & Jamieson, DSDP Leg 37, Figure 5: Cr vs Ni."
  };
  const generalReference = "Rollinson & Pease (2021), Using Geochemical Data, 2nd ed., section 3.3, pp. 67–73, DOI 10.1017/9781108777834 (general bivariate variation diagrams).";
  class HarkerPlotFamily extends window.PlotFamily {
    constructor() {
      super();
      this.getData = null;
      this.imageData = null;
      this.lastPayload = null;
      this.calculation = new window.HarkerCalculation();
      this.canvas = new window.HarkerCanvas(this);
      this.settings = new window.HarkerSettings(this, Object.values(traceAxes));
      this.reportError = () => {};
      this.nextPlotId = 1;
      this.fontFamilies = null;
      this.pendingUpdate = null;
      this.updateTimer = null;
      this.updatePromise = Promise.resolve(true);
    }

    setCurrent(plot) { this.current = plot; this.active = Boolean(plot); }
    initialize() { this.settings.init(); }
    supports(action) { return Object.hasOwn(axes, action) || Object.hasOwn(indices, action); }
    oxide(name) { return window.HarkerData.oxide(name); }
    elementName(name) { return window.HarkerData.element(name); }
    showImage(plot) { return this.canvas.showImage(plot); }
    renderTabs() { window.PlotWorkspace.renderTabs(); }
    syncExportSizeControls() { window.PlotExport.syncSizeControls(); }
    isRenderCurrent(plot, id, snapshot = null) { return this.isRequestCurrent(plot, this.calculation.isCurrent(id), snapshot); }

    async render() {
      const node = id => document.getElementById(id);
      const id = this.calculation.begin();
      const status = node("harker-status");
      const data = this.getData();
      const sourceError = this.sourceError(data);
      if (sourceError) { this.showError(sourceError); return; }
      if (!data.committed) { this.showError("Confirm the dataset in Sheet before plotting."); return; }
      const x = node("harker-x").value;
      const ys = Array.from(node("harker-y").selectedOptions, option => option.value);
      if (!ys.length) { this.showError("Select at least one Y axis."); return; }
      if (!data.rows.length) { this.showError("No visible samples match the current filter."); return; }
      const legend = window.PlotAppearance.readLegendControls("harker");
      node("harker-render").disabled = true;
      const plot = this.current;
      status.textContent = `Drawing ${ys.length} panel(s) for ${data.rows.length} visible samples…`;
      try {
        const payload = window.HarkerData.preparePayload(data, plot, {x, ys, legend, basis: node("harker-basis").value,
          allowPartialOxides: node("harker-partial").checked, allowIncompleteRows: node("harker-incomplete").checked,
          settings: {...this.readTextSettings(plot),
            ...this.readAxisSettings(plot), symbol_size: node("harker-symbol-size").value,
            ...window.PlotAppearance.harkerLegendSettings(legend),
            ...plot.textStyles,
            dpi: 110, interactive: true,
            legend_position: plot.payload?.settings?.legend_position || null,
            legend_font: plot.payload?.settings?.legend_font || undefined, legend_font_size: plot.payload?.settings?.legend_font_size,
            legend_bold: plot.payload?.settings?.legend_bold, legend_italic: plot.payload?.settings?.legend_italic,
            legend_symbol_size: plot.payload?.settings?.legend_symbol_size,
            sample_labels: plot.dataSnapshot?.isCurrent?.() ? plot.payload?.settings?.sample_labels || {} : {},
            legend_align: plot.payload?.settings?.legend_align || "left",
            legend_row_spacing: plot.payload?.settings?.legend_row_spacing, legend_labels: plot.payload?.settings?.legend_labels || {},
            legend_item_styles: plot.payload?.settings?.legend_item_styles || {}}});
        const {rows} = payload;
        const result = await this.drawPreview({...payload, include_audit: true}, () => this.isRenderCurrent(plot, id, data));
        if (!this.isRenderCurrent(plot, id)) return;
        if (!this.isRenderCurrent(plot, id, data)) { status.textContent = "Dataset changed; select the diagram again."; return; }
        this.imageData = result.image;
        this.lastPayload = payload;
        plot.image = this.imageData;
        plot.payload = payload;
        this.recoverFailure(plot, plot.reportRecovered);
        this.recoverFailure(plot, plot.reportRecovered, "appearanceErrorRecords");
        node("plot-empty-placeholder").hidden = true;
        plot.legendBounds = result.legend_bounds;
        plot.legendItems = result.legend_items || [];
        plot.editRegions = result.edit_regions || [];
        if (!plot.legendBounds) { plot.legendSelected = false; plot.selectedLegendId = undefined; }
        plot.points = result.points || [];
        plot.selectedSamples = [];
        plot.dataSnapshot = data;
        plot.title = `${x} variation — ${data.name || "Dataset"} (${plot.id})`;
        this.showImage(plot);
        this.renderTabs();
        const summary = result.diagnostics.map(item => `${item.column}: ${item.plotted} plotted, ${item.excluded} excluded`).join("; ");
        const components = result.components.length ? ` Normalized using: ${result.components.join(", ")}.` : "";
        const fallback = result.fallback_symbols.length ? ` Symbols approximated: ${result.fallback_symbols.join(", ")}.` : "";
        const partial = result.missing?.length ? ` Partial composition; missing columns: ${result.missing.join(", ")}.` : "";
        const incomplete = result.basis === "anhydrous" && result.incomplete_count ? ` ${result.incomplete_count} sample(s) have missing oxide values${payload.allow_incomplete_rows ? "; available oxides used" : "; excluded from normalization"}.` : "";
        status.textContent = `${summary}.${components}${partial}${incomplete}${fallback}`;
        const idColumn = data.columns.find(column => /^(sample|sample[ _]?(id|no|name)|id)$/i.test(column.trim()));
        const audit = result.audit ? {...result.audit, dataset: data.name || "Dataset", created_at: new Date().toISOString(),
          diagram_references: this.diagramReferences(x), reference_scope: "References illustrate variation diagrams or specific axis combinations; they do not validate this dataset, every selected Y axis, or the normalization choice.",
          total_sheet_rows: data.totalRows ?? rows.length, included_rows: rows.length, sample_id_column: idColumn || null,
          note: "Panel counts include valid values outside the visible axis limits. Rows excluded by the sheet filter are not included in this report.",
          axis_limits: {x: [payload.settings.x_min, payload.settings.x_max], y: payload.settings.y_axes}, diagnostics: result.diagnostics,
          samples: result.audit.samples.map((sample, index) => ({sheet_row: (data.rowIndices?.[index] ?? index) + 1,
            sample_id: idColumn ? data.rows[index][idColumn] ?? null : null, ...sample}))} : null;
        plot.reportCalculation?.(`${x} variation: ${ys.length} panel(s), ${rows.length} sample(s), ${payload.basis} basis. ${summary}.${components}${partial}${incomplete}${fallback}`, audit);
        this.saveControls(plot);
        return true;
      } catch (error) {
        if (this.isRenderCurrent(plot, id)) {
          if (!this.isRenderCurrent(plot, id, data)) status.textContent = "Dataset changed; select the diagram again.";
          else this.showError(error.message);
        }
      } finally {
        if (this.calculation.isCurrent(id)) node("harker-render").disabled = false;
      }
    }

    openPlot({action, provider, source = null, callbacks = {}}) {
      return this.open(action, provider, callbacks.error, source, callbacks.calculation, callbacks.recovered);
    }

    redrawPlot() { return this.render(); }

    readTextSettings(plot) { return this.settings.readTextSettings(plot); }
    readAxisSettings(plot) { return this.settings.readAxisSettings(plot); }
    settingsEditor() { return this.settings.settingsEditor(); }
    syncLegendToolbar(plot) { return this.settings.syncLegendToolbar(plot); }
    updateYSettings() { return this.settings.updateYSettings(); }
    syncPanelToolbar(plot) { return this.settings.syncPanelToolbar(plot); }
    updateSampleColumns(plot) { return this.settings.updateSampleColumns(plot); }
    saveControls(plot) { return this.settings.saveControls(plot); }
    syncTextStyles(plot) { return this.settings.syncTextStyles(plot); }
    restoreControls(plot) { return this.settings.restoreControls(plot); }

    supportsProjectPersistence() { return true; }

    saveProject(sourceIndex) { return this.serialize(sourceIndex); }

    restoreProject(saved, {sources, providerFor, callbacks = {}, activate = true}) {
      return this.restore(saved, sources, providerFor, callbacks.error, callbacks.calculation, callbacks.recovered, {activate});
    }

    open(action, dataProvider, onError = () => {}, source = null, onCalculation = () => {}, onRecovered = () => {}) {
      const node = id => document.getElementById(id);
      this.initialize();
      window.PlotWorkspace.deactivateOthers("harker");
      const exportGroup = document.querySelector(".canvas-export-group");
      if (exportGroup) exportGroup.hidden = false;
      const existing = source && this.collection.items.find(plot => plot.source === source && plot.action === action);
      if (existing) {
        this.activate(existing);
        return;
      }
      if (this.current && node("harker-render").disabled && node("harker-status").textContent.startsWith("Drawing ")) {
        node("harker-status").textContent = this.current.payload ? "Drawing cancelled; showing the previous diagram." : "Drawing cancelled; draw this diagram again.";
      }
      this.saveControls(this.current);
      this.calculation.invalidate();
      this.getData = dataProvider;
      this.reportError = onError;
      const data = this.getData();
      const status = node("harker-status");
      const xSelect = node("harker-x");
      const ySelect = node("harker-y");
      const legendSelect = node("harker-legend-column");
      node("harker-legend").checked = true;
      node("harker-legend-options").hidden = false;
      node("harker-settings").hidden = false;
      xSelect.replaceChildren();
      ySelect.replaceChildren();
      legendSelect.replaceChildren();
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Sample names (automatic)";
      legendSelect.appendChild(placeholder);
      for (const column of data.columns) {
        const option = document.createElement("option");
        option.value = column;
        option.textContent = column;
        legendSelect.appendChild(option);
      }
      legendSelect.value = "";
      const trace = Object.hasOwn(traceAxes, action);
      const columns = data.columns.filter(column => this.oxide(column) || (trace && this.elementName(column)));
      const index = indices[action] || null;
      const matching = index ? [index.label] : columns.filter(column => (trace ? this.elementName(column) : this.oxide(column)) === axes[action]);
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
        if (!index && (!trace || Object.values(traceAxes).includes(this.elementName(column)))) xSelect.appendChild(xOption);
        const yOption = document.createElement("option");
        yOption.value = column;
        yOption.textContent = column;
        ySelect.appendChild(yOption);
      }
      if (matching.length === 1) xSelect.value = matching[0];
      xSelect.disabled = !!index;
      node("harker-basis").disabled = !!index || trace;
      if (index || trace) node("harker-basis").value = "raw";
      this.updateReference();
      let selectedCount = 0;
      for (const option of ySelect.options) {
        option.disabled = option.value === xSelect.value;
        option.selected = !option.disabled && selectedCount++ < 12;
      }
      const missingTraceAxes = trace ? this.selectTraceDefaults() : [];
      this.imageData = null;
      this.lastPayload = null;
      const plotId = this.nextPlotId++;
      this.setCurrent({id: plotId, action, index, trace, title: `${index?.label || axes[action]} variation — ${data.name || "Dataset"} (${plotId})`, sourceName: data.name || "Dataset",
        columns: [...data.columns], getData: dataProvider, reportError: onError, reportCalculation: onCalculation, reportRecovered: onRecovered, source, image: null, payload: null, status: ""});
      this.updateSampleColumns(this.current);
      this.updateYSettings();
      this.collection.add(this.current);
      node("plot-canvas-mount-1").replaceChildren();
      node("plot-empty-placeholder").hidden = true;
      node("legend-toolbar").hidden = true;
      node("panel-toolbar").hidden = true;
      this.renderTabs();
      status.textContent = !data.committed ? "Confirm the dataset in Sheet before plotting." : !matching.length
        ? `${axes[action]} was not found. Choose another X column or check your data.` : matching.length > 1
          ? `Multiple ${axes[action]} columns found. Choose the X column explicitly.` : trace && missingTraceAxes.length
            ? `Missing published Y columns: ${missingTraceAxes.join(", ")}. You may select other axes for exploration.` : "Choose Y axes and draw the diagram.";
      if (!data.committed || !matching.length) this.showError(status.textContent);
      node("harker-render").disabled = !data.committed || !columns.length;
      const toolbar = document.querySelector(".plot-canvas-toolbar");
      if (toolbar) toolbar.hidden = false;
      const tools = document.querySelector(".canvas-tool-group");
      if (tools) tools.hidden = false;
      const actions = document.querySelector(".plot-subtabs-actions");
      if (actions) actions.hidden = true;
      this.saveControls(this.current);
      if (data.committed && matching.length === 1 && ySelect.selectedOptions.length) this.render();
    }

    filterDiagramFonts(query) {
      const picker = document.getElementById("harker-font-picker");
      const matches = this.fontFamilies.filter(font => font.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
      const options = matches.map(font => {
        const option = document.createElement("option");
        option.value = font;
        option.textContent = font;
        return option;
      });
      if (!options.length) {
        const option = document.createElement("option");
        option.textContent = "No matching fonts";
        option.disabled = true;
        options.push(option);
      }
      picker.replaceChildren(...options);
      picker.selectedIndex = -1;
    }

    async loadFonts(refresh = false) {
      const node = id => document.getElementById(id);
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
        this.fontFamilies = result.fonts;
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

    showError(message, operation = "data") {
      const plot = this.current;
      document.getElementById("harker-status").textContent = message;
      const panel = document.createElement("div");
      panel.className = "harker-error";
      panel.setAttribute("role", "alert");
      panel.textContent = message;
      if (!this.imageData) document.getElementById("plot-canvas-mount-1").replaceChildren(panel);
      const record = this.reportError(message);
      this.recordFailure(plot, record, operation === "appearance" ? "appearanceErrorRecords" : "errorRecords");
    }

    selectTraceDefaults() {
      const node = id => document.getElementById(id);
      const preset = tracePresets[this.elementName(node("harker-x").value)];
      for (const option of node("harker-y").options) {
        const chemical = this.oxide(option.value) || this.elementName(option.value);
        option.disabled = option.value === node("harker-x").value;
        option.selected = !option.disabled && !!preset?.ys.includes(chemical);
      }
      return preset ? preset.ys.filter(name => !Array.from(node("harker-y").options).some(option => (this.oxide(option.value) || this.elementName(option.value)) === name)) : [];
    }

    newPlotFromSettings() {
      const source = this.current;
      if (!source) return;
      this.saveControls(source);
      const plotId = this.nextPlotId++;
      const plot = {id: plotId, title: `${document.getElementById("harker-x").value} variation — ${source.sourceName} (${plotId})`, sourceName: source.sourceName,
        columns: [...source.columns], index: source.index, trace: source.trace, getData: source.getData, reportError: source.reportError, reportCalculation: source.reportCalculation, reportRecovered: source.reportRecovered, source: source.source,
        controls: {...source.controls, "harker-y": [...source.controls["harker-y"]]},
        ySettings: JSON.parse(JSON.stringify(source.ySettings || {})), textStyles: {...source.textStyles}, image: null, payload: null, status: "Choose settings and draw the diagram."};
      this.collection.add(plot);
      this.activate(plot);
      this.render();
    }

    diagramReferences(column) {
      const index = Object.values(indices).find(item => item.label === column);
      if (index) return [index.reference];
      return [generalReference, referenceByAxis[this.oxide(column) || this.elementName(column)]].filter(Boolean);
    }

    updateReference() {
      const node = id => document.getElementById(id), reference = node("harker-reference");
      if (!reference) return;
      const axis = node("harker-x").value, preset = tracePresets[this.elementName(axis)];
      const missing = preset ? preset.ys.filter(name => !Array.from(node("harker-y").options).some(option => (this.oxide(option.value) || this.elementName(option.value)) === name)) : [];
      reference.textContent = `Examples and method: ${this.diagramReferences(axis).join(" ")}${preset ? ` Source samples: ${preset.rocks}. Default Y axes follow the cited figure; other selections are exploratory.${missing.length ? ` Published Y columns absent from this dataset: ${missing.join(", ")}.` : ""}` : ""}`;
    }

    setCanvasCursor(image) { return this.canvas.setCanvasCursor(image); }
    canvasTools() { return this.canvas.canvasTools(); }
    plotWidth(plot) { return this.canvas.plotWidth(plot); }
    changeZoom(factor) { return this.canvas.changeZoom(factor); }
    panelRegions(plot) { return this.canvas.panelRegions(plot); }
    positionPlot(plot, image, overlay) { return this.canvas.positionPlot(plot, image, overlay); }
    updateSelectionOverlay(plot, image, overlay) { return this.canvas.updateSelectionOverlay(plot, image, overlay); }

    scheduleUpdate(kind) {
      if (!this.current?.payload) return;
      if (this.pendingUpdate?.plot === this.current && this.pendingUpdate.kind === "data") kind = "data";
      this.pendingUpdate = {plot: this.current, kind};
      clearTimeout(this.updateTimer);
      this.updateTimer = setTimeout(() => { this.flushPendingUpdates(); }, 300);
    }

    activate(plot) {
      if (plot === this.current) return;
      window.PlotWorkspace.deactivateOthers("harker");
      const node = id => document.getElementById(id);
      const toolbar = document.querySelector(".plot-canvas-toolbar");
      if (toolbar) toolbar.hidden = false;
      const actions = document.querySelector(".plot-subtabs-actions");
      if (actions) actions.hidden = true;
      const exportGroup = document.querySelector(".canvas-export-group");
      if (exportGroup) exportGroup.hidden = false;
      const tools = document.querySelector(".canvas-tool-group");
      if (tools) tools.hidden = false;
      if (this.current && node("harker-render").disabled && node("harker-status").textContent.startsWith("Drawing ")) {
        node("harker-status").textContent = this.current.payload ? "Drawing cancelled; showing the previous diagram." : "Drawing cancelled; draw this diagram again.";
      }
      this.saveControls(this.current);
      this.calculation.invalidate();
      this.setCurrent(plot);
      this.getData = plot.getData;
      this.reportError = plot.reportError;
      this.lastPayload = plot.payload;
      this.imageData = plot.image;
      this.restoreControls(plot);
      this.updateReference();
      node("harker-status").textContent = plot.status;
      node("harker-render").disabled = false;
      node("harker-settings").hidden = false;
      node("plot-empty-placeholder").hidden = !!this.imageData;
      node("plot-canvas-mount-1").replaceChildren();
      if (this.imageData) this.showImage(plot);
      else { node("legend-toolbar").hidden = true; node("panel-toolbar").hidden = true; }
      this.renderTabs();
    }

    close(plot) {
      const index = this.collection.remove(plot);
      if (index < 0) return;
      if (plot === this.current) {
        this.setCurrent(null);
        this.calculation.invalidate();
        if (this.collection.items.length) this.activate(this.collection.nearest(index));
        else if (!window.PlotWorkspace.activateOther(["spider", "classification"])) {
          this.lastPayload = null;
          this.imageData = null;
          const node = id => document.getElementById(id);
          node("harker-settings").hidden = true;
          node("plot-canvas-mount-1").replaceChildren();
          node("plot-empty-placeholder").hidden = false;
          node("legend-toolbar").hidden = true;
          const tools = document.querySelector(".canvas-tool-group");
          if (tools) tools.hidden = true;
        }
      }
      this.renderTabs();
    }

    async drawPreview(payload, isCurrent = () => true) {
      return this.calculation.execute(payload, {fonts: this.fontFamilies, isCurrent});
    }

    async updateLegendSettings(plot, changes, message = "Legend updated.") {
      if (!plot?.payload) return;
      const payload = {...plot.payload, settings: {...plot.payload.settings, ...changes}};
      const view = plot.getData?.();
      const viewSnapshot = {isCurrent: () => view?.isViewCurrent?.() ?? true};
      const id = this.calculation.begin();
      const node = name => document.getElementById(name);
      node("harker-render").disabled = true;
      try {
        const result = await this.drawPreview(payload, () => this.isRequestCurrent(plot, this.calculation.isCurrent(id), viewSnapshot));
        if (!this.isRequestCurrent(plot, this.calculation.isCurrent(id))) return;
        if (!this.isRequestCurrent(plot, true, viewSnapshot)) { node("harker-status").textContent = "Dataset view changed; update the diagram again."; return; }
        plot.payload = this.lastPayload = payload;
        plot.image = this.imageData = result.image;
        this.recoverFailure(plot, plot.reportRecovered, "appearanceErrorRecords");
        plot.legendBounds = result.legend_bounds;
        plot.legendItems = result.legend_items || [];
        plot.points = result.points || [];
        plot.editRegions = result.edit_regions || [];
        if (changes.legend_width !== undefined) node("harker-legend-width").value = String(Math.round(changes.legend_width * 100));
        this.showImage(plot);
        node("harker-status").textContent = message;
        this.saveControls(plot);
        return true;
      } catch (error) {
        if (this.isRequestCurrent(plot, this.calculation.isCurrent(id))) {
          if (!this.isRequestCurrent(plot, true, viewSnapshot)) node("harker-status").textContent = "Dataset view changed; update the diagram again.";
          else { this.showError(error.message, "appearance"); this.syncLegendToolbar(plot); }
        }
      } finally {
        if (this.calculation.isCurrent(id)) node("harker-render").disabled = false;
      }
    }

    flushPendingUpdates() {
      clearTimeout(this.updateTimer);
      this.updateTimer = null;
      const pending = this.pendingUpdate;
      this.pendingUpdate = null;
      if (!pending) return this.updatePromise;
      const node = id => document.getElementById(id);
      const run = async () => {
        if (pending.plot !== this.current) return true;
        if (pending.kind === "data") return Boolean(await this.render());
        const changes = {
          ...this.readTextSettings(pending.plot),
          ...this.readAxisSettings(pending.plot), symbol_size: node("harker-symbol-size").value,
          ...window.PlotAppearance.harkerLegendSettings(window.PlotAppearance.readLegendControls("harker")),
          ...pending.plot.textStyles
        };
        return Boolean(await this.updateLegendSettings(pending.plot, changes, "Diagram appearance updated."));
      };
      this.updatePromise = this.updatePromise.then(run, run);
      return this.updatePromise;
    }

    async exportPlot(settings) {
      const selectedPlot = this.current;
      if (!await this.flushPendingUpdates()) {
        if (settings) throw new Error("Unable to prepare the diagram for export.");
        return;
      }
      if (this.current !== selectedPlot || !this.isActive()) throw new Error("The selected diagram changed. Open the export dialog again.");
      if (!this.lastPayload) throw new Error("Draw the diagram before exporting.");
      const plot = this.current;
      const status = document.getElementById("harker-status");
      let exportSettings;
      try { exportSettings = settings ?? window.PlotExport.readSettings(); }
      catch (error) { status.textContent = error.message; return; }
      const {format, dpi} = exportSettings;
      const payload = {...this.lastPayload, settings: {...this.lastPayload.settings, ...exportSettings, interactive: false}};
      this.saveControls(plot);
      try {
        await window.PlotExport.download("/api/plots/harker", payload, format, "geocodile-variation");
        if (!settings && plot === this.current) status.textContent = `Exported ${format.toUpperCase()} at ${dpi} DPI. Vector formats preserve scalable lines and text.`;
      } catch (error) {
        if (settings) throw error;
        if (plot === this.current) status.textContent = `Export failed: ${error.message}`;
        plot.reportError(`Export failed: ${error.message}`);
      }
    }

    async prepareExport() { return Boolean(await this.flushPendingUpdates()) && Boolean(this.current?.payload); }

    exportPreview() {
      if (!this.current?.payload || !this.current.image) return null;
      const image = document.getElementById("plot-canvas-mount-1").querySelector(".harker-image");
      return {src: this.current.image, width: image?.naturalWidth || 1, height: image?.naturalHeight || 1};
    }

    reset() {
      clearTimeout(this.updateTimer);
      this.updateTimer = null;
      this.pendingUpdate = null;
      this.calculation.invalidate();
      this.collection.clear();
      this.setCurrent(null);
      this.imageData = null;
      this.lastPayload = null;
      if (!this.settings.initialized) return;
      document.getElementById("harker-settings").hidden = true;
      document.getElementById("legend-toolbar").hidden = true;
      document.getElementById("panel-toolbar").hidden = true;
    }

    suspend() {
      if (this.current) this.saveControls(this.current);
      this.setCurrent(null);
      this.calculation.invalidate();
    }

    deactivate() { this.suspend(); }

    async retryFailed(source, isCurrent = () => true) {
      if (!this.settings.initialized || !source) return;
      const plots = this.collection.items;
      const candidates = this.failedPlotsFor(source);
      if (!candidates.length) return;
      const previous = this.current, restoreOther = window.PlotWorkspace.captureActive("harker");
      for (const plot of candidates) {
        if (!isCurrent() || !plots.includes(plot)) break;
        const data = plot.getData();
        if (!data.committed || data.sourceActive === false) break;
        if (this.current === plot) this.saveControls(plot);
        plot.columns = [...data.columns];
        if (!plot.image) {
          const matching = plot.index ? [plot.index.label] : plot.columns.filter(column => (plot.trace ? this.elementName(column) : this.oxide(column)) === axes[plot.action]);
          if (matching.length === 1) plot.controls["harker-x"] = matching[0];
          const usable = plot.columns.filter(column => plot.trace ? this.oxide(column) || this.elementName(column) : this.oxide(column));
          plot.controls["harker-y"] = usable.filter(column => column !== plot.controls["harker-x"]).slice(0, 12);
        }
        if (this.current === plot) { this.setCurrent(null); this.calculation.invalidate(); }
        this.activate(plot);
        if (!document.getElementById("harker-x").value || !document.getElementById("harker-y").selectedOptions.length) continue;
        await this.render();
        if (this.current !== plot) return;
        if (!isCurrent()) break;
      }
      if (restoreOther) restoreOther();
      else if (previous && plots.includes(previous)) { if (this.current === previous) { this.setCurrent(null); this.calculation.invalidate(); } this.activate(previous); }
    }

    serialize(sourceIndex) {
      if (this.settings.initialized) this.saveControls(this.current);
      const plots = this.collection.items;
      return {active: plots.indexOf(this.current), items: plots.map(plot => ({
        title: plot.title, action: plot.action, sourceName: plot.sourceName, source: sourceIndex(plot.source), columns: plot.columns, index: plot.index, trace: !!plot.trace,
        controls: plot.controls, image: plot.image, payload: plot.payload, status: plot.status,
        ySettings: plot.ySettings, textStyles: plot.textStyles, legendBounds: plot.legendBounds, legendItems: plot.legendItems, editRegions: plot.editRegions, points: plot.points, selectedSamples: plot.selectedSamples, sampleLabelColumn: plot.sampleLabelColumn
      }))};
    }

    restore(saved, sources, providerFor, onError = () => {}, onCalculation = () => {}, onRecovered = () => {}, {activate = true} = {}) {
      if (!saved || !Array.isArray(saved.items) || !saved.items.length) return [];
      this.initialize();
      this.saveControls(this.current);
      const restored = [];
      for (const item of saved.items) {
        if (!item || !Array.isArray(item.columns) || !item.columns.every(column => typeof column === "string") ||
            !item.controls || typeof item.controls !== "object" || !Array.isArray(item.controls["harker-y"])) continue;
        if (item.image != null && (typeof item.image !== "string" || !/^data:image\/png;base64,[a-z0-9+/=]+$/i.test(item.image))) continue;
        const source = Number.isInteger(item.source) && item.source >= 0 ? sources[item.source] || null : null;
        const plot = {id: this.nextPlotId++, action: typeof item.action === "string" ? item.action : null, title: String(item.title || "Restored diagram"),
          sourceName: String(item.sourceName || "Dataset"), source, columns: item.columns, trace: item.trace === true, index: Object.values(indices).find(index => index.name === item.index?.name) || null,
          controls: item.controls, image: item.image || null, ySettings: item.ySettings || item.payload?.settings?.y_axes || {}, textStyles: item.textStyles || {}, legendBounds: item.legendBounds || null, legendItems: item.legendItems || [], editRegions: item.editRegions || [], points: item.points || [], selectedSamples: item.selectedSamples || [], sampleLabelColumn: item.sampleLabelColumn || "",
          payload: item.payload && typeof item.payload === "object" ? item.payload : null,
          status: String(item.status || "Restored diagram."), getData: providerFor(source), reportError: onError, reportCalculation: onCalculation, reportRecovered: onRecovered};
        this.collection.add(plot);
        restored.push(plot);
      }
      if (!restored.length) return [];
      if (!activate) return restored;
      const toolbar = document.querySelector(".plot-canvas-toolbar");
      if (toolbar) toolbar.hidden = false;
      const tools = document.querySelector(".canvas-tool-group");
      if (tools) tools.hidden = false;
      const actions = document.querySelector(".plot-subtabs-actions");
      if (actions) actions.hidden = true;
      this.activate(restored[Number.isInteger(saved.active) ? saved.active : 0] || restored[0]);
      return restored;
    }
  }

  window.HarkerPlot = new HarkerPlotFamily();
  window.PlotWorkspace.register("harker", window.HarkerPlot);
})();
