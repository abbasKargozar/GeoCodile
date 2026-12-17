(function (root) {
  "use strict";

  class SpiderCanvas {
    constructor({getPlot, isActive, chart, paint, syncLegendEditor}) {
      function updateView() {
        const plot = getPlot();
        const chartNode = document.getElementById("spider-chart"), svg = chartNode.querySelector("svg");
        chartNode.setAttribute("data-tool", plot.tool);
        const legend = chartNode.querySelector("[data-spider-legend]");
        root.LegendSelection.setSelected(legend, plot.legendSelected && plot.tool === "pointer");
        if (svg) { svg.style.width = `${plot.zoom * 100}%`; svg.style.cursor = plot.tool === "pan" ? "grab" : "default"; }
        root.PlotCanvas?.sync();
      }

      function bind() {
        const plot = getPlot();
        const chartNode = document.getElementById("spider-chart"), stage = document.getElementById("plot-render-stage");
        chartNode.tabIndex = 0;
        chartNode.setAttribute("role", "group");
        chartNode.setAttribute("aria-label", "Spider diagram. Press L to select the legend, arrow keys to move it, Shift and arrow keys to resize, and Escape to deselect.");
        let drag = null;
        const isCurrent = () => isActive() && getPlot() === plot;
        const announce = message => { const status = document.getElementById("plot-keyboard-status"); if (status) status.textContent = message; };
        chartNode.onkeydown = event => {
          if (!isCurrent() || event.target !== chartNode || !plot.result || plot.appearance.legend === false) return;
          const legend = chartNode.querySelector("[data-spider-legend]"), svg = chartNode.querySelector("svg");
          if (!legend || !svg) return;
          if (event.key.toLowerCase() === "l") {
            root.LegendSelection.selectPlot(plot, !plot.legendSelected);
            announce(plot.legendSelected ? "Legend selected. Use arrow keys to move it or Shift and arrow keys to resize it." : "Legend deselected.");
            syncLegendEditor(); updateView(); event.preventDefault();
            return;
          }
          if (event.key === "Escape" && plot.legendSelected) {
            root.LegendSelection.selectPlot(plot, false, "legendItem", "");
            announce("Legend deselected.");
            syncLegendEditor(); updateView(); event.preventDefault();
            return;
          }
          const direction = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
          if (!direction || !plot.legendSelected) return;
          const width = Math.max(184, 920 * plot.appearance.legendWidth / 100), bounds = legend.getBBox(), height = svg.viewBox.baseVal.height;
          if (event.shiftKey) {
            if (direction[0]) plot.appearance.legendWidth = root.LegendGesture.width(width / 920, direction[0] * 10, 920) * 100;
            if (direction[1]) plot.appearance.legendSpacing = root.LegendGesture.spacing(plot.appearance.legendSpacing, direction[1] * 10, bounds.height);
          } else {
            plot.appearance.legendX = Math.max(0, Math.min(920 - width, (plot.appearance.legendX ?? (920 - width) / 2) + direction[0] * 10));
            plot.appearance.legendY = Math.max(0, Math.min(height - bounds.height, (plot.appearance.legendY ?? 490) + direction[1] * 10));
          }
          event.preventDefault(); syncLegendEditor(); plot.svg = chart(plot.result, plot.appearance); paint();
          announce(event.shiftKey ? "Legend resized." : "Legend moved.");
        };
        chartNode.onpointerdown = event => {
          if (!isCurrent()) return;
          if (event.button !== 0) return;
          const legend = event.target.closest?.("[data-spider-legend]");
          if (plot.tool === "pointer" && legend) {
            root.LegendSelection.selectPlot(plot, true);
            updateView();
            const svg = chartNode.querySelector("svg"), rect = svg.getBoundingClientRect(), bounds = legend.getBBox(), item = event.target.closest("[data-legend-item]"), handle = event.target.getAttribute("data-legend-resize");
            const width = Math.max(184, 920 * plot.appearance.legendWidth / 100), viewHeight = svg.viewBox.baseVal.height;
            drag = {kind: "legend", x: event.clientX, y: event.clientY, rect, viewHeight, legend, item: item?.getAttribute("data-legend-item"), handle, left: plot.appearance.legendX ?? (920 - width) / 2, top: plot.appearance.legendY ?? 490, width, height: bounds.height, spacing: plot.appearance.legendSpacing, interaction: new root.LegendGesture(event, handle)};
            chartNode.setPointerCapture(event.pointerId); event.preventDefault();
          } else if (plot.tool === "pan") { drag = {kind: "pan", interaction: root.PlotCanvas.startPan(event, stage)}; chartNode.setPointerCapture(event.pointerId); event.preventDefault(); }
          else if (plot.legendSelected) { root.LegendSelection.selectPlot(plot, false, "legendItem", ""); syncLegendEditor(); updateView(); }
        };
        chartNode.onpointermove = event => {
          if (!isCurrent()) return;
          if (!drag) return;
          if (drag.kind === "pan") { root.PlotCanvas.movePan(drag.interaction, event, stage); return; }
          const movement = drag.interaction.update(event);
          if (!movement) return;
          const {dx, dy} = movement;
          if (!drag.handle) drag.legend.setAttribute("transform", `translate(${drag.left + dx * 920 / drag.rect.width} ${drag.top + dy * drag.viewHeight / drag.rect.height})`);
        };
        chartNode.onpointerup = event => {
          if (!isCurrent()) return;
          if (drag?.kind === "pan" && event.pointerId !== drag.interaction.pointerId) return;
          if (drag?.kind === "legend") {
            const movement = drag.interaction.update(event);
            if (!movement) return;
            const dx = movement.dx * 920 / drag.rect.width, dy = movement.dy * drag.viewHeight / drag.rect.height;
            if (movement.moved && drag.handle === "width") plot.appearance.legendWidth = root.LegendGesture.width(drag.width / 920, dx, 920) * 100;
            else if (movement.moved && drag.handle === "height") plot.appearance.legendSpacing = root.LegendGesture.spacing(drag.spacing, dy, drag.height);
            else if (movement.moved) { plot.appearance.legendX = Math.max(0, Math.min(920 - drag.width, drag.left + dx)); plot.appearance.legendY = Math.max(0, Math.min(drag.viewHeight - drag.height, drag.top + dy)); }
            else if (!drag.handle && drag.item !== undefined) { plot.legendItem = drag.item; root.PlotEditor?.open("legend"); }
            syncLegendEditor(); if (plot.result) { plot.svg = chart(plot.result, plot.appearance); paint(); }
          }
          drag = null;
        };
        chartNode.onpointercancel = event => { if (!isCurrent()) return; if (drag && event?.pointerId !== undefined && event.pointerId !== drag.interaction.pointerId) return; drag = null; if (plot.result) { plot.svg = chart(plot.result, plot.appearance); paint(); } };
      }

      function canvasTools() {
        return {tools: ["pointer", "pan"], selected: getPlot().tool,
          select: tool => { getPlot().tool = tool; updateView(); },
          zoom: factor => { getPlot().zoom = root.PlotCanvas.zoom(getPlot().zoom, factor); updateView(); },
          reset: () => { getPlot().zoom = 1; root.PlotCanvas.resetScroll(); updateView(); }};
      }


      Object.assign(this, {bind, updateView, canvasTools});
    }
  }

  root.SpiderCanvas = SpiderCanvas;
})(typeof window === "undefined" ? globalThis : window);
