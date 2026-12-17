(function () {
  "use strict";

  const node = id => document.getElementById(id);
  const titles = {data: "Data & axes", style: "Fonts, lines & symbols", title: "Overall title", "x-axis": "X axis", "y-axes": "Y axes", legend: "Legend & grouping"};
  let initialized = false;
  let editorFamily = null;
  let opener = null;

  function setExpanded(expanded) {
    document.querySelectorAll('[data-action="edit:plot-settings"], #spider-open-settings').forEach(button => button.setAttribute("aria-expanded", String(expanded)));
  }

  function close(restoreFocus = false) {
    editorFamily = null;
    node("options-panel-plot").classList.remove("is-editor-open");
    setExpanded(false);
    if (restoreFocus && opener?.isConnected && opener.getClientRects?.().length !== 0) opener.focus();
    opener = null;
  }

  function open(section = null, column = null) {
    const panel = node("options-panel-plot"), message = node("plot-edit-message");
    const newlyOpened = !panel.classList.contains("is-editor-open");
    if (newlyOpened) opener = document.activeElement;
    editorFamily = window.PlotWorkspace.activeFamily();
    const adapter = editorFamily?.settingsEditor?.();
    const settings = adapter ? node(adapter.containerId) : null;
    panel.classList.add("is-editor-open");
    setExpanded(true);
    message.hidden = Boolean(settings);
    if (!settings) message.textContent = editorFamily ? "Plot settings are not available for this diagram." : "Choose a diagram to edit its settings.";
    node("plot-editor-title").textContent = adapter?.titles?.[section] || titles[section] || "Plot settings";
    node("plot-editor-all").hidden = !section;
    for (const item of settings?.querySelectorAll(adapter.sectionSelector) || []) {
      item.hidden = Boolean(section && item.id !== `${adapter.sectionPrefix}${section}`);
      item.open = Boolean(!item.hidden && section);
    }
    adapter?.selectSection?.(section, column);
    panel.scrollTop = 0;
    if (newlyOpened) node("plot-editor-close")?.focus();
  }

  function syncActiveFamily() {
    if (node("options-panel-plot")?.classList.contains("is-editor-open") && editorFamily !== window.PlotWorkspace.activeFamily()) open();
  }

  function openExport() { return window.PlotExport.openDialog(); }

  function init() {
    if (initialized) return;
    initialized = true;
    document.body.appendChild(node("options-panel-plot"));
    window.PlotExport.init();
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
    node("plot-editor-close").addEventListener("click", () => close(true));
    panel.addEventListener("keydown", event => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      close(true);
    });
    node("plot-editor-all").addEventListener("click", () => open());
  }

  window.PlotEditor = {init, open, close, syncActiveFamily, openExport, exportSvg: (svg, settings, filename) => window.PlotExport.exportSvg(svg, settings, filename)};
})();
