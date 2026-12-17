(function (root) {
  "use strict";

  function model(family) {
    const plot = family?.current;
    if (!plot) return null;
    if (family === root.SpiderPlot && plot.result) {
      const result = plot.result, elements = root.SpiderData.elementsFor(result.standard);
      return {columns: ["Sample", "Element", "Normalized value"], count: result.samples.length * elements.length,
        description: `Values normalized to ${result.standard.referenceLabel || result.standard.name}. Missing or omitted values are marked as unavailable.`,
        row(index) { const sample = result.samples[Math.floor(index / elements.length)], element = index % elements.length; return [sample.name, elements[element], sample.values[element] ?? "Unavailable"]; }};
    }
    if (family === root.HarkerPlot && plot.payload && Array.isArray(plot.points)) {
      const points = plot.points, payload = plot.payload;
      return {columns: ["Sample", "X axis", "X value", "Y axis", "Y value"], count: points.length,
        description: `Points within the displayed axes; data basis: ${payload.basis || "as reported"}. Sample numbers refer to the plotted dataset order.`,
        row(index) { const point = points[index]; return [`Sample ${point[0] + 1}`, payload.x, point[4], point[3], point[5]]; }};
    }
    if (family === root.ClassificationPlot && plot.result) {
      const samples = plot.workflow.visibleSamples(plot.result), definition = plot.workflow.definition, axes = definition.axes;
      const bounds = [axes.x, axes.y].filter(axis => Number.isFinite(axis.min) && Number.isFinite(axis.max))
        .map(axis => `${axis.label}: ${axis.min} to ${axis.max}`).join("; ");
      const labels = (definition.labels || []).map(label => Array.isArray(label) ? label[2] : null)
        .filter(label => typeof label === "string").map(label => label.replaceAll("|", " "));
      const description = ["Samples within the displayed classification axes; values use the same preparation as the diagram.",
        bounds && `Axis ranges: ${bounds}.`, labels.length && `Diagram field labels: ${labels.join(", ")}.`,
        definition.note].filter(Boolean).join(" ");
      return {columns: ["Sample", axes.x.label, axes.y.label], count: samples.length,
        description, boundaries: (definition.boundaries || []).map(line => line.map(point => `${axes.x.label}: ${point[0]}, ${axes.y.label}: ${point[1]}`).join("; ")),
        row(index) { const sample = samples[index]; return [sample.name, sample[axes.x.key], sample[axes.y.key]]; }};
    }
    return null;
  }

  function init() {
    const node = id => document.getElementById(id), dialog = node("plot-accessible-data-dialog");
    if (!dialog) return;
    const head = node("plot-accessible-data-head"), body = node("plot-accessible-data-body"), previous = node("plot-accessible-data-previous"), next = node("plot-accessible-data-next");
    let data = null, page = 0;
    const pageSize = 50;
    function render() {
      head.replaceChildren(); body.replaceChildren();
      const header = document.createElement("tr");
      for (const label of data.columns) { const cell = document.createElement("th"); cell.scope = "col"; cell.textContent = label; header.appendChild(cell); }
      head.appendChild(header);
      const start = page * pageSize, end = Math.min(start + pageSize, data.count);
      for (let index = start; index < end; index++) {
        const row = document.createElement("tr");
        for (const value of data.row(index)) { const cell = document.createElement("td"); cell.textContent = String(value ?? "Unavailable"); row.appendChild(cell); }
        body.appendChild(row);
      }
      previous.disabled = page === 0; next.disabled = end >= data.count;
      node("plot-accessible-data-page").textContent = data.count ? `Rows ${start + 1}–${end} of ${data.count}` : "No plotted values";
    }
    node("plot-accessible-data-open").addEventListener("click", () => {
      data = model(root.PlotWorkspace.activeFamily()); page = 0;
      if (!data) data = {columns: [], count: 0, description: "No plotted data are currently available.", row() { return []; }};
      node("plot-accessible-data-description").textContent = data.description;
      const boundaries = node("plot-accessible-boundaries"), boundaryList = node("plot-accessible-boundary-list");
      boundaries.hidden = !data.boundaries?.length; boundaries.open = false; boundaryList.replaceChildren();
      for (const line of data.boundaries || []) { const item = document.createElement("li"); item.textContent = line; boundaryList.appendChild(item); }
      node("plot-accessible-data-caption").textContent = root.PlotWorkspace.activeFamily()?.current?.title || "Plot data";
      render(); dialog.showModal();
    });
    node("plot-accessible-data-close").addEventListener("click", () => dialog.close());
    previous.addEventListener("click", () => { if (page) { page--; render(); } });
    next.addEventListener("click", () => { if ((page + 1) * pageSize < data.count) { page++; render(); } });
  }

  root.PlotAccessibleData = {model, init};
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", init, {once: true});
})(typeof window === "undefined" ? globalThis : window);
