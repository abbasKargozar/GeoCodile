(function () {
  "use strict";

  const controlIds = ["harker-x", "harker-y", "harker-basis", "harker-partial", "harker-incomplete", "harker-font", "harker-font-bold", "harker-font-italic", "harker-font-size", "harker-axis-width", "harker-symbol-size", "harker-legend", "harker-legend-column", "harker-legend-width", "harker-legend-background", "harker-legend-background-color", "harker-legend-border", "harker-legend-border-color", "harker-legend-border-width", "harker-format", "harker-dpi", "harker-export-size", "harker-export-orientation", "harker-export-unit", "harker-export-width", "harker-export-height", "harker-title", "harker-title-size", "harker-x-label", "harker-x-label-size", "harker-x-tick-size", "harker-x-min", "harker-x-max", "harker-ticks", "harker-tick-length", "harker-tick-width", "harker-grid", "harker-grid-color", "harker-grid-width", "harker-grid-style"];

  class HarkerSettings {
    constructor(family, traceAxes) {
      this.family = family;
      this.controlIds = controlIds;
      this.traceAxes = traceAxes;
      this.initialized = false;
    }

    init() {
      const family = this.family;
      const node = id => document.getElementById(id);
      const updateReference = () => family.updateReference();
      const updateSelectionOverlay = (...args) => family.updateSelectionOverlay(...args);
      const updateYSettings = () => this.updateYSettings();
      const syncLegendToolbar = plot => this.syncLegendToolbar(plot);
      const updateLegendSettings = (...args) => family.updateLegendSettings(...args);
      const scheduleUpdate = kind => family.scheduleUpdate(kind);
      const syncPanelToolbar = plot => this.syncPanelToolbar(plot);
      const saveControls = plot => this.saveControls(plot);
      const syncTextStyles = plot => this.syncTextStyles(plot);
      const selectTraceDefaults = () => family.selectTraceDefaults();
      const newPlotFromSettings = () => family.newPlotFromSettings();
      const loadFonts = refresh => family.loadFonts(refresh);
      const filterDiagramFonts = query => family.filterDiagramFonts(query);
      if (this.initialized) return;
      this.initialized = true;
      node("panel-done").addEventListener("click", () => {
        if (!family.current) return;
        family.current.selectedPanel = null;
        syncPanelToolbar(family.current);
        const image = node("plot-canvas-mount-1").querySelector(".harker-image");
        if (image && family.current.selectionOverlay) updateSelectionOverlay(family.current, image, family.current.selectionOverlay);
      });
      node("panel-y-axis").addEventListener("change", () => {
        const plot = family.current, old = plot?.selectedPanel, next = node("panel-y-axis").value;
        if (!old || !next || old === next) return;
        const options = Array.from(node("harker-y").options), replacement = options.find(option => option.value === next);
        if (!replacement || replacement.disabled || replacement.selected) return;
        options.find(option => option.value === old).selected = false;
        replacement.selected = true;
        plot.selectedPanel = next;
        updateYSettings();
        syncPanelToolbar(plot);
        scheduleUpdate("data");
      });
      node("panel-x-axis").addEventListener("change", () => {
        const plot = family.current, value = node("panel-x-axis").value;
        if (!plot || plot.index || !Array.from(node("harker-x").options).some(option => option.value === value)) return;
        if (Array.from(node("harker-y").selectedOptions).some(option => option.value === value)) { node("panel-x-axis").value = node("harker-x").value; node("harker-status").textContent = "Choose an X axis different from the selected Y axes."; return; }
        node("harker-x").value = value;
        for (const option of node("harker-y").options) {
          option.disabled = option.value === value;
          if (option.disabled) option.selected = false;
        }
        updateReference(); updateYSettings(); syncPanelToolbar(plot); scheduleUpdate("data");
      });
      node("panel-remove").addEventListener("click", () => {
        const plot = family.current, selected = plot?.selectedPanel;
        if (!selected) return;
        const option = Array.from(node("harker-y").options).find(item => item.value === selected);
        if (!option) return;
        option.selected = false;
        plot.selectedPanel = null;
        updateYSettings(); syncPanelToolbar(plot);
        if (node("harker-y").selectedOptions.length) scheduleUpdate("data");
        else {
          clearTimeout(family.updateTimer); family.pendingUpdate = null; family.calculation.invalidate();
          plot.image = null; plot.payload = null; plot.editRegions = []; plot.points = [];
          family.imageData = null; family.lastPayload = null;
          node("plot-canvas-mount-1").replaceChildren();
          node("plot-empty-placeholder").hidden = false;
          node("legend-toolbar").hidden = true;
          node("harker-render").disabled = false;
          node("harker-status").textContent = "Diagram removed. Select a Y axis and refresh to draw another.";
          saveControls(plot);
        }
      });
      node("harker-render").addEventListener("click", () => {
        clearTimeout(family.updateTimer);
        family.pendingUpdate = null;
        return family.render();
      });
      node("harker-new-plot").addEventListener("click", newPlotFromSettings);
      node("harker-refresh-fonts").addEventListener("click", () => loadFonts(true));
      node("harker-font").addEventListener("input", async () => {
        if (!family.fontFamilies?.length) await loadFonts();
        if (!family.fontFamilies?.length) return;
        filterDiagramFonts(node("harker-font").value);
        node("harker-font-picker").hidden = false;
        node("harker-font-toggle").setAttribute("aria-expanded", "true");
      });
      node("harker-font-toggle").addEventListener("click", async () => {
        const picker = node("harker-font-picker"), toggle = node("harker-font-toggle");
        if (!picker.hidden) { picker.hidden = true; toggle.setAttribute("aria-expanded", "false"); return; }
        if (!family.fontFamilies?.length) await loadFonts();
        if (!family.fontFamilies?.length) return;
        filterDiagramFonts("");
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
      for (const id of ["harker-font-bold", "harker-font-italic"]) node(id).addEventListener("change", () => { syncTextStyles(family.current); updateYSettings(); scheduleUpdate("appearance"); });
      for (const [id, key] of [["harker-title-bold", "title_bold"], ["harker-title-italic", "title_italic"], ["harker-x-bold", "x_label_bold"], ["harker-x-italic", "x_label_italic"]]) node(id).addEventListener("change", () => {
        if (!family.current) return;
        (family.current.textStyles ||= {})[key] = node(id).checked;
        scheduleUpdate("appearance");
      });
      for (const id of ["harker-font-size", "harker-axis-width", "harker-symbol-size", "harker-legend-width", "harker-title", "harker-title-size", "harker-x-label", "harker-x-label-size", "harker-x-tick-size", "harker-x-min", "harker-x-max"]) {
        node(id).addEventListener("input", () => scheduleUpdate("appearance"));
      }
      for (const id of ["harker-partial", "harker-incomplete", "harker-legend-column"]) {
        node(id).addEventListener("change", () => scheduleUpdate("data"));
      }
      for (const id of ["harker-ticks", "harker-tick-length", "harker-tick-width", "harker-grid", "harker-grid-color", "harker-grid-width", "harker-grid-style", "harker-legend-background", "harker-legend-background-color", "harker-legend-border", "harker-legend-border-color", "harker-legend-border-width"]) node(id).addEventListener("change", () => scheduleUpdate("appearance"));
      node("sample-picker").addEventListener("change", () => family.canvas.syncSamplePicker(family.current));
      node("sample-picker-toggle").addEventListener("click", () => {
        const value = node("sample-picker").value;
        if (value !== "") family.canvas.selectSamples(family.current, [Number(value)], {additive: true, toggle: true});
      });
      node("sample-picker-clear").addEventListener("click", () => family.canvas.selectSamples(family.current, []));
      node("sample-label-column").addEventListener("change", () => { if (family.current) family.current.sampleLabelColumn = node("sample-label-column").value; });
      const changeSampleLabels = async remove => {
        const plot = family.current;
        if (!plot?.payload || !plot.selectedSamples?.length) { family.canvas.setSampleStatus("Select at least one sample first."); return; }
        const column = node("sample-label-column").value;
        if (!remove && !column) { family.canvas.setSampleStatus("Choose a column for sample labels."); return; }
        if (!plot.dataSnapshot?.isCurrent?.()) { family.canvas.setSampleStatus("Redraw the diagram from its source sheet before editing labels."); return; }
        const labels = {...plot.payload.settings.sample_labels};
        for (const index of plot.selectedSamples) {
          const value = plot.dataSnapshot.rows[index]?.[column];
          if (remove || value == null || String(value).trim() === "") delete labels[index];
          else labels[index] = String(value);
        }
        const updated = await updateLegendSettings(plot, {sample_labels: labels});
        if (updated && plot === family.current) family.canvas.setSampleStatus(remove ? "Labels removed from selected samples." : `Labels updated from ${column}.`);
      };
      node("sample-label-apply").addEventListener("click", () => changeSampleLabels(false));
      node("sample-label-remove").addEventListener("click", () => changeSampleLabels(true));
      node("legend-toolbar-close").addEventListener("click", () => {
        if (!family.current) return;
        family.current.legendSelected = false;
        family.current.selectedLegendId = undefined;
        syncLegendToolbar(family.current);
        const image = node("plot-canvas-mount-1").querySelector(".harker-image");
        if (image && family.current.selectionOverlay) updateSelectionOverlay(family.current, image, family.current.selectionOverlay);
      });
      const updateLegendFont = (key, value) => {
        if (!family.current?.payload || !family.current.legendSelected) return;
        const id = family.current.selectedLegendId;
        const field = {font: "family", size: "size", symbol_size: "symbolSize", bold: "bold", italic: "italic"}[key];
        if (id === undefined) return updateLegendSettings(family.current, window.PlotAppearance.harkerLegendSettings(window.PlotAppearance.legendModel({font: {[field]: value}})));
        const styles = window.PlotAppearance.harkerLegendItemStyles(family.current.payload.settings.legend_item_styles);
        styles[id] = {...styles[id], [field === "family" ? "font" : field]: value};
        const model = window.PlotAppearance.legendModel({items: {styles}});
        return updateLegendSettings(family.current, {legend_item_styles: window.PlotAppearance.harkerLegendSettings(model).legend_item_styles});
      };
      node("legend-toolbar-font").addEventListener("change", () => updateLegendFont("font", node("legend-toolbar-font").value.trim()));
      for (const key of ["bold", "italic"]) node(`legend-font-${key}`).addEventListener("change", () => updateLegendFont(key, node(`legend-font-${key}`).checked));
      node("legend-toolbar-font-toggle").addEventListener("click", async () => {
        const picker = node("legend-toolbar-font-list"), toggle = node("legend-toolbar-font-toggle");
        if (!picker.hidden) { picker.hidden = true; toggle.setAttribute("aria-expanded", "false"); return; }
        if (!family.fontFamilies?.length) await loadFonts();
        if (!family.fontFamilies?.length) return;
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
        if (family.current?.legendSelected) updateLegendSettings(family.current, {legend_align: node("legend-toolbar-align").value});
      });
      node("legend-toolbar-label").addEventListener("change", () => {
        if (family.current?.selectedLegendId === undefined) return;
        updateLegendSettings(family.current, {legend_labels: {...family.current.payload.settings.legend_labels, [family.current.selectedLegendId]: node("legend-toolbar-label").value}});
      });
      node("harker-legend-item").addEventListener("change", () => {
        if (!family.current) return;
        const value = node("harker-legend-item").value;
        family.current.legendSelected = true;
        family.current.selectedLegendId = value === "" ? undefined : (family.current.legendItems || []).find(item => String(item.id) === value)?.id;
        syncLegendToolbar(family.current);
      });
      for (const [id, key] of [["font", "font"], ["size", "size"], ["symbol-size", "symbol_size"], ["bold", "bold"], ["italic", "italic"]]) node(`harker-legend-${id}`).addEventListener("change", () => {
        if (!family.current?.payload) return;
        family.current.legendSelected = true;
        const field = node(`harker-legend-${id}`), value = id === "bold" || id === "italic" ? field.checked : id === "size" || id === "symbol-size" ? Number(field.value) : field.value.trim();
        return updateLegendFont(key, value);
      });
      node("harker-legend-align").addEventListener("change", () => { if (family.current?.payload) return updateLegendSettings(family.current, {legend_align: node("harker-legend-align").value}); });
      node("harker-legend-label").addEventListener("change", () => {
        if (family.current?.selectedLegendId === undefined) return;
        return updateLegendSettings(family.current, {legend_labels: {...family.current.payload.settings.legend_labels, [family.current.selectedLegendId]: node("harker-legend-label").value}});
      });
      for (const id of ["legend-toolbar-font", "legend-toolbar-size", "legend-toolbar-symbol-size", "legend-toolbar-label"]) {
        node(id).addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } });
      }
      window.PlotCanvas?.init();
      window.addEventListener?.("resize", () => {
        const image = node("plot-canvas-mount-1").querySelector(".harker-image");
        if (image && family.current?.selectionOverlay) updateSelectionOverlay(family.current, image, family.current.selectionOverlay);
      });
      if (window.ResizeObserver) {
        const observer = new ResizeObserver(() => {
          const image = node("plot-canvas-mount-1").querySelector(".harker-image");
          if (image && family.current?.selectionOverlay) updateSelectionOverlay(family.current, image, family.current.selectionOverlay);
        });
        observer.observe(node("plot-canvas-mount-1"));
      }
      node("harker-legend").addEventListener("change", () => {
        node("harker-legend-options").hidden = !node("harker-legend").checked;
        scheduleUpdate("data");
      });
      loadFonts();
      node("harker-basis").addEventListener("change", () => {
        node("harker-normalization-options").hidden = node("harker-basis").value !== "anhydrous";
        scheduleUpdate("data");
      });
      node("harker-x").addEventListener("change", () => {
        updateReference();
        if (family.current?.trace) {
          const missing = selectTraceDefaults();
          node("harker-status").textContent = missing.length ? `Missing published Y columns: ${missing.join(", ")}. You may select other axes for exploration.` : "Published Y axes selected.";
          updateYSettings();
          if (node("harker-y").selectedOptions.length) scheduleUpdate("data");
          return;
        }
        for (const option of node("harker-y").options) {
          option.disabled = option.value === node("harker-x").value;
          if (option.disabled) option.selected = false;
        }
        updateYSettings();
        scheduleUpdate("data");
      });
      node("harker-y").addEventListener("change", () => {
        if (family.current?.selectedPanel && !Array.from(node("harker-y").selectedOptions).some(option => option.value === family.current.selectedPanel)) family.current.selectedPanel = null;
        updateYSettings(); syncPanelToolbar(family.current); scheduleUpdate("data");
      });
    }

    readTextSettings(plot) {
      const model = window.PlotAppearance.readTextControls({
        title: {text: "harker-title", size: "harker-title-size"},
        font: {family: "harker-font", size: "harker-font-size", bold: "harker-font-bold", italic: "harker-font-italic"}
      });
      model.title.bold = plot?.textStyles?.title_bold;
      model.title.italic = plot?.textStyles?.title_italic;
      return window.PlotAppearance.harkerTextSettings(model);
    }

    readAxisSettings(plot) {
      const model = window.PlotAppearance.readAxisControls("harker", {xAxis: true, yAxes: plot?.ySettings || {}});
      return window.PlotAppearance.harkerAxisSettings(model);
    }

    settingsEditor() {
      return {containerId: "harker-settings", sectionSelector: ":scope > .harker-section", sectionPrefix: "harker-section-",
        selectSection: (section, column) => {
          if (section === "y-axes" && column) {
            for (const axis of document.getElementById("harker-y-settings").querySelectorAll(".harker-axis-section")) axis.open = axis.dataset.column === column;
          }
        }};
    }

    syncLegendToolbar(plot) {
      const node = id => document.getElementById(id);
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
      for (const key of ["bold", "italic"]) {
        node(`legend-font-${key}`).disabled = !enabled;
        node(`legend-font-${key}`).checked = style[key] ?? settings[`legend_${key}`] ?? settings[`font_${key}`] ?? false;
      }
      node("legend-toolbar-size").value = style.size || settings.legend_font_size || settings.font_size || 10;
      node("legend-toolbar-symbol-size").value = style.symbol_size || settings.legend_symbol_size || settings.symbol_size || 60;
      node("legend-toolbar-label").disabled = !enabled || !item;
      node("legend-toolbar-label").value = item?.label ?? "";
      const select = node("harker-legend-item");
      select.replaceChildren();
      for (const [value, label] of [["", "Entire legend"], ...(plot.legendItems || []).map(entry => [String(entry.id), entry.label])]) {
        const option = document.createElement("option"); option.value = value; option.textContent = label; select.appendChild(option);
      }
      select.value = item ? String(item.id) : "";
      node("harker-legend-label").disabled = !item;
      node("harker-legend-label").value = item?.label ?? "";
      for (const [id, value] of [["font", style.font || settings.legend_font || settings.font || "DejaVu Sans"], ["size", style.size || settings.legend_font_size || settings.font_size || 10], ["symbol-size", style.symbol_size || settings.legend_symbol_size || settings.symbol_size || 60], ["align", settings.legend_align || "left"]]) node(`harker-legend-${id}`).value = value;
      for (const key of ["bold", "italic"]) node(`harker-legend-${key}`).checked = style[key] ?? settings[`legend_${key}`] ?? settings[`font_${key}`] ?? false;
    }

    updateYSettings() {
      const plot = this.family.current;
      if (!plot) return;
      const node = id => document.getElementById(id);
      const container = node("harker-y-settings");
      container.replaceChildren();
      plot.ySettings ||= {};
      plot.openYSettings ||= {};
      for (const option of node("harker-y").selectedOptions) {
        const column = option.value;
        const values = plot.ySettings[column] ||= {};
        const section = document.createElement("details");
        section.className = "harker-axis-section";
        section.dataset.column = column;
        section.open = Boolean(plot.openYSettings[column]);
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
          input.addEventListener("input", () => { values[key] = input.value; this.family.scheduleUpdate("appearance"); });
          wrapper.appendChild(input);
          content.appendChild(wrapper);
          if (key === "label") {
            const styles = document.createElement("div");
            styles.className = "plot-font-styles";
            styles.setAttribute("role", "group");
            styles.setAttribute("aria-label", `${column} axis label style`);
            for (const [style, text, tag] of [["bold", "B", "strong"], ["italic", "I", "em"]]) {
              const label = document.createElement("label"), input = document.createElement("input"), span = document.createElement("span"), mark = document.createElement(tag);
              input.type = "checkbox";
              input.checked = values[`label_${style}`] ?? node(`harker-font-${style}`).checked;
              input.setAttribute("aria-label", `${style} ${column} axis label`);
              input.addEventListener("change", () => { values[`label_${style}`] = input.checked; this.family.scheduleUpdate("appearance"); });
              mark.textContent = text; span.appendChild(mark); label.append(input, span); styles.appendChild(label);
            }
            content.appendChild(styles);
          }
        }
        section.appendChild(content);
        container.appendChild(section);
      }
    }

    syncPanelToolbar(plot) {
      const node = id => document.getElementById(id);
      const toolbar = node("panel-toolbar"), selected = plot?.selectedPanel;
      toolbar.hidden = !selected || !plot?.image;
      if (toolbar.hidden) return;
      node("panel-toolbar-title").textContent = `Diagram: ${selected}`;
      const selectedAxes = new Set(Array.from(node("harker-y").selectedOptions, option => option.value));
      for (const [target, source] of [["panel-y-axis", "harker-y"], ["panel-x-axis", "harker-x"]]) {
        const select = node(target);
        select.replaceChildren(...Array.from(node(source).options, original => {
          const option = document.createElement("option");
          option.value = original.value;
          option.textContent = original.value;
          option.disabled = original.disabled || (target === "panel-y-axis" && selectedAxes.has(original.value) && original.value !== selected) || (target === "panel-x-axis" && selectedAxes.has(original.value));
          return option;
        }));
        select.value = target === "panel-y-axis" ? selected : node("harker-x").value;
      }
      node("panel-x-axis").disabled = !!plot.index;
    }

    updateSampleColumns(plot) {
      const labelColumn = document.getElementById("sample-label-column");
      labelColumn.replaceChildren(...["", ...plot.columns].map(column => { const option = document.createElement("option"); option.value = column; option.textContent = column || "Choose a column"; return option; }));
      labelColumn.value = plot.sampleLabelColumn || "";
    }

    saveControls(plot) {
      if (!plot) return;
      plot.controls = Object.fromEntries(this.controlIds.map(id => {
        const element = window.PlotExport.control(id);
        return [id, element.type === "checkbox" ? element.checked : element.multiple
          ? Array.from(element.selectedOptions, option => option.value) : element.value];
      }));
      plot.status = document.getElementById("harker-status").textContent;
    }

    syncTextStyles(plot) {
      if (!plot) return;
      const node = id => document.getElementById(id);
      for (const [id, key, global] of [["harker-title-bold", "title_bold", "bold"], ["harker-title-italic", "title_italic", "italic"], ["harker-x-bold", "x_label_bold", "bold"], ["harker-x-italic", "x_label_italic", "italic"]]) {
        node(id).checked = plot.textStyles?.[key] ?? node(`harker-font-${global}`).checked;
      }
    }

    restoreControls(plot) {
      const node = id => document.getElementById(id);
      for (const id of ["harker-x", "harker-y", "harker-legend-column"]) {
        const select = node(id);
        select.replaceChildren();
        const values = id === "harker-legend-column" ? ["", ...plot.columns] : id === "harker-x" && plot.index ? [plot.index.label] : plot.columns.filter(column => plot.trace ? (id === "harker-x" ? this.traceAxes.includes(this.family.elementName(column)) : this.family.oxide(column) || this.family.elementName(column)) : this.family.oxide(column));
        for (const value of values) {
          const option = document.createElement("option");
          option.value = value;
          option.textContent = value || "Sample names (automatic)";
          select.appendChild(option);
        }
      }
      const grid = window.PlotAppearance.gridDefaults(), legend = window.PlotAppearance.legendDefaults();
      const addedControlDefaults = {"harker-ticks": grid.ticks, "harker-tick-length": String(grid.tickLength), "harker-tick-width": String(grid.tickWidth), "harker-grid": grid.grid, "harker-grid-color": grid.gridColor, "harker-grid-width": String(grid.gridWidth), "harker-grid-style": grid.gridStyle, "harker-legend-background": legend.legendBackground, "harker-legend-background-color": legend.legendBackgroundColor, "harker-legend-border": legend.legendBorder, "harker-legend-border-color": legend.legendBorderColor, "harker-legend-border-width": String(legend.legendBorderWidth)};
      for (const id of this.controlIds) {
        const element = window.PlotExport.control(id), value = plot.controls[id] ?? addedControlDefaults[id];
        if (element.type === "checkbox") element.checked = value;
        else if (element.multiple) for (const option of element.options) option.selected = value.includes(option.value);
        else if (id === "harker-legend-width" && value === undefined) element.value = String(Math.round((plot.payload?.settings?.legend_width ?? 0.9) * 100));
        else if (value !== undefined) element.value = value;
      }
      for (const option of node("harker-y").options) option.disabled = option.value === node("harker-x").value;
      node("harker-x").disabled = !!plot.index;
      node("harker-basis").disabled = !!plot.index || !!plot.trace;
      node("harker-normalization-options").hidden = node("harker-basis").value !== "anhydrous";
      node("harker-legend-options").hidden = !node("harker-legend").checked;
      this.updateSampleColumns(plot);
      this.family.syncExportSizeControls();
      this.updateYSettings();
      this.syncTextStyles(plot);
    }

  }

  window.HarkerSettings = HarkerSettings;
})();
