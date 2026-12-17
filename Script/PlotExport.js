(function (root) {
  "use strict";

  class PlotExportService {
    constructor() {
      this.paperSizes = {a4: [210, 297], a3: [297, 420], a2: [420, 594], a1: [594, 841], a0: [841, 1189]};
      this.legacyControls = {"harker-format": "plot-export-format", "harker-dpi": "plot-export-dpi", "harker-export-size": "plot-export-size", "harker-export-orientation": "plot-export-orientation", "harker-export-unit": "plot-export-unit", "harker-export-width": "plot-export-width", "harker-export-height": "plot-export-height"};
      this.target = null;
      this.initialized = false;
      this.session = 0;
      this.busy = false;
    }

    control(id) { return document.getElementById(this.legacyControls[id] || id) || document.getElementById(id); }

    init() {
      if (this.initialized) return;
      this.initialized = true;
      document.getElementById("plot-export-close").addEventListener("click", () => document.getElementById("plot-export-dialog").close());
      document.getElementById("plot-export-dialog").addEventListener("close", () => { this.session++; this.target = null; this.busy = false; });
      document.getElementById("plot-export-submit").addEventListener("click", () => this.submit());
      for (const id of ["harker-export-size", "harker-export-orientation", "harker-export-width", "harker-export-height"]) {
        this.control(id).addEventListener("input", () => this.updatePreview());
        this.control(id).addEventListener("change", () => this.updatePreview());
      }
    }

    async openDialog() {
      const family = root.PlotWorkspace.activeFamily(), plot = family?.current;
      const session = ++this.session;
      this.target = family && plot ? {family, plot, preview: null} : null;
      this.busy = true;
      const image = document.getElementById("plot-export-preview-image");
      image.removeAttribute("src");
      this.setStatus("Preparing diagram…", true);
      const dialog = document.getElementById("plot-export-dialog");
      if (!dialog.open) dialog.showModal();
      try {
        await this.prepare(this.target);
        if (session !== this.session) return false;
        this.updatePreview();
        this.setStatus("", false);
        return true;
      } catch (error) {
        if (session === this.session) this.setStatus(`Preparation failed: ${error.message}`, false);
        return false;
      } finally { if (session === this.session) this.busy = false; }
    }

    setStatus(message, disabled) {
      document.getElementById("plot-export-status").textContent = message;
      document.getElementById("plot-export-submit").disabled = disabled;
    }

    async prepare(target) {
      if (!target || typeof target.family.exportPreview !== "function") throw new Error("Choose a diagram to export.");
      if (root.PlotWorkspace.activeFamily() !== target.family || target.family.current !== target.plot) throw new Error("The selected diagram changed. Open the export dialog again.");
      if (target.family.prepareExport && !await target.family.prepareExport()) throw new Error("Draw the diagram before exporting.");
      if (root.PlotWorkspace.activeFamily() !== target.family || target.family.current !== target.plot) throw new Error("The selected diagram changed. Open the export dialog again.");
      const preview = await target.family.exportPreview();
      if (root.PlotWorkspace.activeFamily() !== target.family || target.family.current !== target.plot) throw new Error("The selected diagram changed. Open the export dialog again.");
      if (!preview || (!preview.svg && !preview.src)) throw new Error("Draw the diagram before exporting.");
      target.preview = preview;
    }

    updatePreview() {
      this.syncSizeControls();
      if (!this.target?.preview) return;
      const preview = this.target.preview, image = document.getElementById("plot-export-preview-image");
      image.src = preview.svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(preview.svg)}` : preview.src;
      const dimensions = this.pageDimensions();
      const ratio = dimensions && dimensions.every(value => Number.isFinite(value) && value > 0) ? dimensions[0] / dimensions[1] : preview.width / preview.height || 1;
      document.getElementById("plot-export-page").style.aspectRatio = String(Math.max(0.2, Math.min(5, ratio)));
    }

    async submit() {
      if (this.busy) return;
      const target = this.target, session = this.session;
      if (!target || root.PlotWorkspace.activeFamily() !== target.family || target.family.current !== target.plot) {
        this.setStatus("The selected diagram changed. Open the export dialog again.", false);
        return;
      }
      let settings;
      try { settings = this.readSettings(); }
      catch (error) { this.setStatus(error.message, false); return; }
      this.busy = true;
      this.setStatus("Preparing diagram…", true);
      try {
        await this.prepare(target);
        if (session !== this.session) return;
        this.updatePreview();
        this.setStatus("Exporting diagram…", true);
        await target.family.exportPlot(settings);
        if (session === this.session) this.setStatus(`Exported ${settings.format.toUpperCase()} at ${settings.dpi} DPI. Vector formats preserve scalable lines and text.`, false);
      } catch (error) { if (session === this.session) this.setStatus(`Export failed: ${error.message}`, false); }
      finally { if (session === this.session) this.busy = false; }
    }

    syncSizeControls() {
      const selection = this.control("harker-export-size").value;
      (document.getElementById("plot-export-orientation-group") || document.getElementById("harker-export-orientation-group")).hidden = !Object.hasOwn(this.paperSizes, selection);
      (document.getElementById("plot-export-custom-group") || document.getElementById("harker-export-custom-group")).hidden = selection !== "custom";
    }

    pageDimensions() {
      const node = id => this.control(id), selection = node("harker-export-size").value;
      if (selection === "custom") return [Number(node("harker-export-width").value), Number(node("harker-export-height").value)];
      const dimensions = this.paperSizes[selection];
      if (!dimensions) return null;
      return node("harker-export-orientation").value === "landscape" ? [...dimensions].reverse() : [...dimensions];
    }

    readSettings() {
      const node = id => this.control(id);
      const format = node("harker-format").value, dpi = Number(node("harker-dpi").value);
      if (!Number.isFinite(dpi) || dpi < 72 || dpi > 600) throw new Error("Export DPI must be between 72 and 600.");
      const preset = node("harker-export-size").value;
      let outputSize = null;
      if (Object.hasOwn(this.paperSizes, preset)) {
        const dimensions = this.pageDimensions();
        outputSize = {width: dimensions[0], height: dimensions[1], unit: "mm"};
      } else if (preset === "custom") {
        outputSize = {width: Number(node("harker-export-width").value), height: Number(node("harker-export-height").value), unit: node("harker-export-unit").value};
        if (![outputSize.width, outputSize.height].every(value => Number.isFinite(value) && value > 0)) throw new Error("Enter positive output width and height.");
        if (outputSize.unit === "px" && ![outputSize.width, outputSize.height].every(Number.isInteger)) throw new Error("Pixel dimensions must be whole numbers.");
      }
      return {format, dpi, output_size: outputSize};
    }

    async download(endpoint, payload, format, filename) {
      const response = await fetch(endpoint, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(payload)});
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Export failed.");
      const mime = {png: "image/png", jpeg: "image/jpeg", tiff: "image/tiff", svg: "image/svg+xml", pdf: "application/pdf"}[format];
      const link = document.createElement("a");
      link.href = `data:${mime};base64,${result.image}`;
      link.download = `${filename}.${format}`;
      link.click();
    }

    async exportSvg(svg, settings, filename) {
      if (!svg) throw new Error("Draw the diagram before exporting.");
      return this.download("/api/plots/spider/export", {svg, settings}, settings.format, filename);
    }
  }

  root.PlotExport = new PlotExportService();
})(typeof window === "undefined" ? globalThis : window);
