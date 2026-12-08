(function () {
  "use strict";

  const node = id => document.getElementById(id);
  const titles = {data: "Data & axes", style: "Fonts, lines & symbols", title: "Diagram title", "x-axis": "X axis", "y-axes": "Y axes", legend: "Legend & grouping"};
  let initialized = false;

  function close() {
    node("options-panel-plot").classList.remove("is-editor-open");
    document.querySelector('[data-action="edit:plot-settings"]')?.setAttribute("aria-expanded", "false");
  }

  function open(section = null, column = null) {
    const panel = node("options-panel-plot"), settings = node("harker-settings"), message = node("plot-edit-message");
    panel.classList.add("is-editor-open");
    document.querySelector('[data-action="edit:plot-settings"]')?.setAttribute("aria-expanded", "true");
    message.hidden = !settings.hidden;
    if (settings.hidden) message.textContent = "Choose a major oxide variation diagram from the Harker menu first.";
    node("plot-editor-title").textContent = titles[section] || "Plot settings";
    for (const item of settings.querySelectorAll(":scope > .harker-section")) {
      item.hidden = Boolean(section && item.id !== `harker-section-${section}`);
      if (!item.hidden && section) item.open = true;
    }
    if (section === "y-axes" && column) {
      for (const axis of node("harker-y-settings").querySelectorAll(".harker-axis-section")) axis.open = axis.dataset.column === column;
    }
    panel.scrollTop = 0;
  }

  function updatePreview() {
    const image = node("plot-canvas-mount-1").querySelector(".harker-image");
    const preview = node("plot-export-preview-image"), page = node("plot-export-page");
    if (image) preview.src = image.src;
    const sizes = {a4: [210, 297], a3: [297, 420], a2: [420, 594], a1: [594, 841], a0: [841, 1189]};
    const selection = node("harker-export-size").value;
    let dimensions = sizes[selection];
    if (selection === "custom") dimensions = [Number(node("harker-export-width").value), Number(node("harker-export-height").value)];
    else if (dimensions && node("harker-export-orientation").value === "landscape") dimensions = [...dimensions].reverse();
    const ratio = dimensions && dimensions.every(value => Number.isFinite(value) && value > 0) ? dimensions[0] / dimensions[1] : image?.naturalWidth / image?.naturalHeight || 1;
    page.style.aspectRatio = String(Math.max(0.2, Math.min(5, ratio)));
  }

  async function openExport() {
    if (node("harker-settings").hidden || node("harker-export").disabled) { open(); return; }
    if (!await window.HarkerPlot.flushPendingUpdates()) return;
    updatePreview();
    node("plot-export-status").textContent = "";
    const dialog = node("plot-export-dialog");
    if (!dialog.open) dialog.showModal();
  }

  function init() {
    if (initialized) return;
    initialized = true;
    document.body.appendChild(node("options-panel-plot"));
    const exportSection = node("harker-section-export");
    node("plot-export-controls").appendChild(exportSection);
    exportSection.open = true;
    const panel = node("options-panel-plot"), header = panel.querySelector(".plot-editor-header");
    const movePanel = (left, top) => {
      const bounds = panel.getBoundingClientRect();
      panel.style.left = `${Math.max(0, Math.min(window.innerWidth - bounds.width, left))}px`;
      panel.style.top = `${Math.max(0, Math.min(window.innerHeight - bounds.height, top))}px`;
      panel.style.right = "auto";
    };
    let drag = null;
    header.addEventListener("pointerdown", event => {
      if (event.button !== 0 || event.target.closest("button")) return;
      const bounds = panel.getBoundingClientRect();
      drag = {pointer: event.pointerId, x: event.clientX - bounds.left, y: event.clientY - bounds.top};
      header.setPointerCapture(event.pointerId);
      header.classList.add("is-dragging");
      event.preventDefault();
    });
    header.addEventListener("pointermove", event => {
      if (drag && event.pointerId === drag.pointer) movePanel(event.clientX - drag.x, event.clientY - drag.y);
    });
    const stopDragging = event => {
      if (drag && event.pointerId === drag.pointer) { drag = null; header.classList.remove("is-dragging"); }
    };
    header.addEventListener("pointerup", stopDragging);
    header.addEventListener("pointercancel", stopDragging);
    header.addEventListener("keydown", event => {
      const direction = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
      if (!direction || event.target !== header) return;
      const bounds = panel.getBoundingClientRect(), step = event.shiftKey ? 30 : 10;
      movePanel(bounds.left + direction[0] * step, bounds.top + direction[1] * step);
      event.preventDefault();
    });
    window.addEventListener("resize", () => {
      if (!panel.classList.contains("is-editor-open") || !panel.style.left) return;
      const bounds = panel.getBoundingClientRect();
      movePanel(bounds.left, bounds.top);
    });
    node("plot-editor-close").addEventListener("click", close);
    node("plot-export-close").addEventListener("click", () => node("plot-export-dialog").close());
    for (const id of ["harker-export-size", "harker-export-orientation", "harker-export-width", "harker-export-height"]) {
      node(id).addEventListener("input", updatePreview);
      node(id).addEventListener("change", updatePreview);
    }
    new MutationObserver(() => { node("plot-export-status").textContent = node("harker-status").textContent; }).observe(node("harker-status"), {childList: true, characterData: true, subtree: true});
  }

  window.PlotEditor = {init, open, close, openExport};
})();
