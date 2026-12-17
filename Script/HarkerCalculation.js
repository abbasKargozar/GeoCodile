(function () {
  "use strict";

  class HarkerCalculation {
    constructor({request = (...args) => fetch(...args), preview = () => window.HarkerPreview} = {}) {
      this.request = request;
      this.preview = preview;
      this.revision = 0;
      this.indexCache = null;
    }

    begin() { return ++this.revision; }

    invalidate() { this.revision++; }

    isCurrent(revision) { return revision === this.revision; }

    async execute(payload, {fonts = null, isCurrent = () => true} = {}) {
      if (fonts && !fonts.includes(payload.settings.font)) throw new Error("Font is not installed on the plotting system. Refresh the font list.");
      if (fonts && payload.settings.legend_font && !fonts.includes(payload.settings.legend_font)) throw new Error("Legend font is not installed on the plotting system. Refresh the font list.");
      if (fonts && Object.values(payload.settings.legend_item_styles || {}).some(style => style.font && !fonts.includes(style.font))) throw new Error("Legend item font is not installed on the plotting system. Refresh the font list.");
      if (!isCurrent()) return null;
      const renderer = this.preview();
      let prepared = null;
      if (payload.index && renderer) {
        const request = {index: payload.index, columns: payload.columns, rows: payload.rows, x: payload.x, ys: payload.ys, basis: payload.basis};
        const key = JSON.stringify(request);
        if (this.indexCache?.key === key) prepared = this.indexCache.result;
        else {
          const response = await this.request("/api/plots/harker/index-preview", {method: "POST", headers: {"Content-Type": "application/json"}, body: key});
          const result = await response.json();
          if (!isCurrent()) return null;
          if (!response.ok) throw new Error(result.detail || "Unable to calculate the index.");
          prepared = result;
          this.indexCache = {key, result};
        }
      }
      const preview = await renderer?.render(payload, prepared);
      if (!isCurrent()) return null;
      if (preview) return preview;
      const response = await this.request("/api/plots/harker", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(payload)});
      const result = await response.json();
      if (!isCurrent()) return null;
      if (!response.ok) throw new Error(result.detail || "Unable to draw the diagram.");
      result.image = `data:image/png;base64,${result.image}`;
      return result;
    }
  }

  window.HarkerCalculation = HarkerCalculation;
})();
