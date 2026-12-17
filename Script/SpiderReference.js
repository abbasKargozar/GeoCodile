(function (root) {
  "use strict";

  const {standards, meanStandard} = root.SpiderStandards;
  const {meanElements} = root.SpiderData;

  class SpiderReferenceController {
    constructor({getPlot, draw, onElementsChanged = () => {}}) {
      function syncMeanElements() {
        const plot = getPlot();
        const mode = document.getElementById("spider-mean-element-mode"), custom = document.getElementById("spider-mean-custom-elements");
        if (!mode || !custom || plot.standardId !== meanStandard) return;
        mode.value = plot.elementMode;
        custom.hidden = plot.elementMode !== "custom";
        custom.replaceChildren();
        const available = meanElements({columns: plot.columns}, "custom");
        const selected = new Set(plot.customElements ?? available);
        for (const element of available) {
          const label = document.createElement("label"), checkbox = document.createElement("input"), text = document.createElement("span");
          checkbox.type = "checkbox";
          checkbox.checked = selected.has(element);
          checkbox.onchange = () => {
            if (checkbox.checked) selected.add(element); else selected.delete(element);
            plot.customElements = [...selected];
            syncMeanHighlightElements();
            renderUserReference();
            draw();
          };
          text.textContent = element;
          label.append(checkbox, text);
          custom.appendChild(label);
        }
      }

      function syncMeanHighlightElements() {
        const plot = getPlot();
        onElementsChanged(meanElements({columns: plot.columns}, plot.elementMode, plot.customElements));
      }

      function renderMeanPicker() {
        const plot = getPlot();
        const list = document.getElementById("spider-mean-list");
        if (!list || plot.standardId !== meanStandard) return;
        const data = plot.provider(), search = document.getElementById("spider-mean-search");
        const count = document.getElementById("spider-mean-count");
        const rows = data.sourceActive === false ? [] : data.allRows || data.rows || [];
        const nameColumn = (data.columns || []).find(column => /^(sample|sample[ _-]?id|name|id)$/i.test(String(column).trim()));
        const query = search.value.trim().toLowerCase();
        const selected = new Set(plot.referenceRowIndices);
        count.textContent = `${selected.size} selected`;
        list.replaceChildren();
        rows.forEach((row, index) => {
          const rowIndex = data.allRows ? index : (data.rowIndices || [])[index] ?? index;
          const name = nameColumn && String(row[nameColumn] ?? "").trim() || `Sample ${rowIndex + 1}`;
          if (!`${name} ${rowIndex + 1}`.toLowerCase().includes(query)) return;
          const label = document.createElement("label"), checkbox = document.createElement("input"), text = document.createElement("span");
          checkbox.type = "checkbox";
          checkbox.checked = selected.has(rowIndex);
          checkbox.onchange = () => {
            if (checkbox.checked) selected.add(rowIndex); else selected.delete(rowIndex);
            plot.referenceRowIndices = [...selected];
            count.textContent = `${selected.size} selected`;
            syncReference();
            draw();
          };
          text.textContent = `${name} · ${rowIndex + 1}`;
          label.append(checkbox, text);
          list.appendChild(label);
        });
        if (data.sourceActive === false) list.textContent = "Return to the source dataset to choose reference samples.";
        else if (!list.children.length) list.textContent = "No samples match your search.";
      }

      function renderUserReference() {
        const plot = getPlot();
        const list = document.getElementById("spider-user-reference-list");
        if (!list || plot.standardId !== meanStandard) return;
        list.replaceChildren();
        for (const element of meanElements({columns: plot.columns}, plot.elementMode, plot.customElements)) {
          const row = document.createElement("div"), label = document.createElement("label"), input = document.createElement("input"), unit = document.createElement("select");
          const entry = plot.userReference[element] || {value: "", unit: "ppm"};
          row.className = "spider-user-reference-row";
          label.textContent = element;
          input.type = "number"; input.min = "0"; input.step = "any"; input.placeholder = "Value"; input.value = entry.value;
          input.setAttribute("aria-label", `${element} reference value`);
          unit.setAttribute("aria-label", `${element} reference unit`);
          for (const value of ["ppm", "ppb", "wt%"]) { const option = document.createElement("option"); option.value = value; option.textContent = value; unit.appendChild(option); }
          unit.value = entry.unit;
          input.oninput = () => { plot.userReference[element] = {value: input.value, unit: unit.value}; draw(); };
          unit.onchange = () => { plot.userReference[element] = {value: input.value, unit: unit.value}; draw(); };
          row.append(label, input, unit);
          list.appendChild(row);
        }
      }

      function syncReferenceMode() {
        const plot = getPlot();
        const selector = document.getElementById("spider-reference-mode"), samples = document.getElementById("spider-reference-samples"), manual = document.getElementById("spider-user-reference");
        if (!selector || !samples || !manual) return;
        selector.value = plot.referenceMode;
        samples.hidden = plot.referenceMode !== "samples";
        manual.hidden = plot.referenceMode !== "manual";
        document.getElementById("spider-mean-count").textContent = plot.referenceMode === "manual" ? "User-defined values" : `${plot.referenceRowIndices.length} selected`;
        renderUserReference();
      }

      function setupMeanPicker() {
        const plot = getPlot();
        const picker = document.getElementById("spider-mean-picker");
        if (!picker || plot.standardId !== meanStandard) return;
        picker.open = plot.meanPickerOpen !== false;
        picker.ontoggle = () => { plot.meanPickerOpen = picker.open; };
        const mode = document.getElementById("spider-mean-element-mode");
        if (mode) mode.onchange = () => { plot.elementMode = mode.value; syncMeanElements(); syncMeanHighlightElements(); renderUserReference(); draw(); };
        syncMeanElements();
        const referenceMode = document.getElementById("spider-reference-mode");
        if (referenceMode) referenceMode.onchange = () => { plot.referenceMode = referenceMode.value; syncReferenceMode(); syncReference(); draw(); };
        document.getElementById("spider-mean-search").oninput = renderMeanPicker;
        document.getElementById("spider-mean-select-all").onclick = () => {
          const data = plot.provider();
          if (data.sourceActive === false) return;
          const rows = data.allRows || data.rows || [];
          plot.referenceRowIndices = rows.map((_, index) => data.allRows ? index : (data.rowIndices || [])[index] ?? index);
          renderMeanPicker(); syncReference(); draw();
        };
        document.getElementById("spider-mean-clear").onclick = () => { plot.referenceRowIndices = []; renderMeanPicker(); syncReference(); draw(); };
        renderMeanPicker();
        syncReferenceMode();
      }

      function syncReference() {
        const plot = getPlot();
        const standard = standards[plot.standardId];
        const meanOptions = document.getElementById("spider-mean-options");
        if (meanOptions) meanOptions.hidden = plot.standardId !== meanStandard;
        if (plot.standardId === meanStandard) {
          document.getElementById("spider-reference-description").textContent = plot.referenceMode === "manual" ? "User-defined reference values; blank elements are omitted. Visible samples are plotted." : `${plot.referenceRowIndices.length} selected reference sample(s). Visible samples are plotted; missing and negative reference values are excluded, and zero values are included in the mean.`;
          document.getElementById("spider-reference-source").textContent = `${plot.referenceMode === "manual" ? "Enter elemental reference values in the selected unit." : "Arithmetic mean calculated independently for each element in the source dataset."} K2O, P2O5 and TiO2 are converted to elements; unitless oxide columns use wt%. Valid elemental values, including zero, take priority; oxide values are used only when elemental values are missing or invalid. Zero values cannot be plotted on the logarithmic axis.`;
          document.getElementById("spider-supplement-options").hidden = true;
          return;
        }
        document.getElementById("spider-reference-description").textContent = `Visible rows; ${standard.referenceLabel || "CI chondrite"} reference values in ppm${standard.oxideAxes ? `; oxide reference values and unitless oxide columns use wt%. Elemental ${Object.values(standard.oxideAxes).map(axis => axis.element).join(", ")} converted to oxides. Valid oxide values, including zero, take priority; elemental values fill missing or invalid oxide values` : ""}${standard.elementOxides ? "; unitless oxide columns use wt%. Valid elemental values, including zero, take priority; oxide values are converted where elemental values are missing or invalid" : ""}.${standard.oxideAxes || standard.elementOxides ? " Zero values cannot be plotted on the logarithmic axis." : ""}`;
        document.getElementById("spider-reference-source").textContent = `${standard.name}${standard.table ? `, ${standard.table}` : ""}.${standard.doi ? ` DOI: ${standard.doi}` : ""}${standard.sourceNote ? ` ${standard.sourceNote}` : ""}${plot.useSupplement && standard.supplement ? ` Pr, Tb, Ho and Tm: ${standard.supplement.name}.` : ""}`;
        document.getElementById("spider-supplement-options").hidden = !standard.supplement;
        document.getElementById("spider-use-supplement").checked = Boolean(plot.useSupplement);
      }


      this.setup = setupMeanPicker;
      this.sync = syncReference;
      this.markup = () => getPlot().standardId === meanStandard ? '<div class="spider-mean-picker spider-mean-elements"><label for="spider-mean-element-mode">Elements</label><select id="spider-mean-element-mode"><option value="ree">REE</option><option value="multi">Multi-element</option><option value="pge">PGE</option><option value="custom">Custom elements</option></select><p>REE follows the rare-earth sequence; multi-element uses the application’s extended sequence, inspired by Sun &amp; McDonough (1989). Published figures may use different subsets and orders. PGE follows Barnes et al. (1988). Custom elements use the multi-element sequence, followed by PGE and remaining elements in atomic order.</p><div id="spider-mean-custom-elements" class="spider-mean-custom-elements" hidden></div></div><details id="spider-mean-picker" class="spider-mean-picker"><summary><span>Reference</span><span id="spider-mean-count"></span></summary><div class="spider-mean-picker-content"><label for="spider-reference-mode">Reference source</label><select id="spider-reference-mode"><option value="samples">Selected samples</option><option value="manual">User-defined values</option></select><div id="spider-reference-samples"><p>Choose samples to calculate the reference mean for each element.</p><div class="spider-mean-picker-controls"><input id="spider-mean-search" type="search" placeholder="Search samples" aria-label="Search reference samples"><button type="button" id="spider-mean-select-all">Select all</button><button type="button" id="spider-mean-clear">Clear</button></div><div id="spider-mean-list" class="spider-mean-list" aria-label="Reference samples"></div></div><div id="spider-user-reference" hidden><p>Enter positive values for the elements to normalize. Blank elements are omitted.</p><div id="spider-user-reference-list" class="spider-user-reference-list"></div></div></div></details>' : "";
    }
  }

  root.SpiderReferenceController = SpiderReferenceController;
})(typeof window === "undefined" ? globalThis : window);
