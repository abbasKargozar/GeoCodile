(function (root) {
  "use strict";

  class PlotCanvasController {
    constructor() { this.initialized = false; }

    init() {
      if (this.initialized) return;
      const toolbar = document.querySelector(".canvas-tool-group");
      if (!toolbar) return;
      this.initialized = true;
      for (const button of toolbar.querySelectorAll("[data-action]")) {
        button.addEventListener("click", event => {
          event.stopPropagation();
          const adapter = root.PlotWorkspace.activeFamily()?.canvasTools?.();
          if (!adapter) return;
          const action = button.dataset.action.replace("canvas:", "");
          if (action.startsWith("tool-")) {
            const tool = action.slice(5);
            if (adapter.tools.includes(tool)) adapter.select(tool);
          } else if (action === "zoom-in" || action === "zoom-out") adapter.zoom(action === "zoom-in" ? 1.25 : 1 / 1.25);
          else if (action === "reset-view") adapter.reset();
          this.sync();
        });
      }
    }

    sync() {
      const toolbar = document.querySelector(".canvas-tool-group");
      if (!toolbar) return;
      const adapter = root.PlotWorkspace.activeFamily()?.canvasTools?.();
      toolbar.hidden = !adapter;
      for (const button of toolbar.querySelectorAll("[data-action]")) {
        const action = button.dataset.action.replace("canvas:", "");
        if (!action.startsWith("tool-")) continue;
        const tool = action.slice(5), selected = adapter?.selected === tool;
        button.hidden = !adapter?.tools.includes(tool);
        button.classList.toggle("is-active", selected);
        button.setAttribute("aria-pressed", String(selected));
      }
      const labels = document.getElementById("sample-label-controls");
      if (labels) labels.hidden = !(adapter?.tools.includes("lasso") && adapter.selected === "lasso");
    }

    zoom(value, factor) { return Math.max(0.25, Math.min(10, (value || 1) * factor)); }

    startPan(event, stage) { return {pointerId: event.pointerId, x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop}; }

    movePan(gesture, event, stage) {
      if (!gesture || gesture.pointerId !== event.pointerId) return false;
      stage.scrollLeft = gesture.left - (event.clientX - gesture.x);
      stage.scrollTop = gesture.top - (event.clientY - gesture.y);
      return true;
    }

    resetScroll() {
      const stage = document.getElementById("plot-render-stage");
      if (stage) { stage.scrollLeft = 0; stage.scrollTop = 0; }
    }
  }

  root.PlotCanvas = new PlotCanvasController();
})(typeof window === "undefined" ? globalThis : window);
