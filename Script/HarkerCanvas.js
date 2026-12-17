(function () {
  "use strict";

  class HarkerCanvas {
    constructor(family) {
      this.family = family;
      this.tool = "pointer";
      this.samplePickerPlot = null;
      this.samplePickerPoints = null;
    }

    setSampleStatus(message) {
      const status = document.getElementById("sample-selection-status");
      if (status) status.textContent = message;
      const legacy = document.getElementById("harker-status");
      if (legacy) legacy.textContent = message;
    }

    syncSamplePicker(plot) {
      const picker = document.getElementById("sample-picker"), toggle = document.getElementById("sample-picker-toggle"), clear = document.getElementById("sample-picker-clear");
      if (!picker || !toggle || !clear || !plot) return;
      if (this.samplePickerPlot !== plot || this.samplePickerPoints !== plot.points) {
        const previous = this.samplePickerPlot === plot ? picker.value : "";
        const snapshot = plot.dataSnapshot, rows = snapshot?.rows || [];
        const nameColumn = (snapshot?.columns || []).find(column => /^(sample|sample[ _-]?(id|no|name)|name|id)$/i.test(String(column).trim()));
        const indices = [...new Set((plot.points || []).map(point => point[0]).filter(index => Number.isInteger(index) && index >= 0 && index < rows.length))].sort((first, second) => first - second);
        const options = indices.map(index => {
          const option = document.createElement("option"), name = nameColumn && String(rows[index]?.[nameColumn] ?? "").trim();
          option.value = String(index);
          option.textContent = `${name || `Sample ${index + 1}`} (row ${(snapshot.rowIndices?.[index] ?? index) + 1})`;
          return option;
        });
        picker.replaceChildren(...options);
        if (indices.some(index => String(index) === previous)) picker.value = previous;
        this.samplePickerPlot = plot;
        this.samplePickerPoints = plot.points;
      }
      const current = picker.value === "" ? null : Number(picker.value), selected = plot.selectedSamples || [];
      toggle.disabled = current === null || !Number.isInteger(current);
      toggle.textContent = selected.includes(current) ? "Deselect sample" : "Select sample";
      clear.disabled = !selected.length;
      this.setSampleStatus(!plot.dataSnapshot ? "Refresh the diagram from its source sheet to select samples." : `${selected.length} sample(s) selected.`);
    }

    selectSamples(plot, indices, {additive = false, toggle = false} = {}) {
      if (!plot || plot !== this.family.current || !this.family.isActive()) return false;
      const selected = new Set(additive ? plot.selectedSamples || [] : []);
      for (const index of indices) {
        if (toggle && selected.has(index)) selected.delete(index);
        else selected.add(index);
      }
      const values = [...selected];
      if (!plot.dataSnapshot?.selectSamples?.(values)) {
        this.setSampleStatus("Redraw the diagram from its source sheet before selecting samples.");
        return false;
      }
      plot.selectedSamples = values;
      const image = document.getElementById("plot-canvas-mount-1")?.querySelector(".harker-image");
      if (image && plot.selectionOverlay) this.updateSelectionOverlay(plot, image, plot.selectionOverlay);
      this.syncSamplePicker(plot);
      this.setSampleStatus(`${values.length} sample(s) selected. Choose a column to add labels.`);
      return true;
    }

    showImage(plot) {
      const node = id => document.getElementById(id);
      const syncTextStyles = plot => this.family.syncTextStyles(plot);
      const syncLegendToolbar = plot => this.family.syncLegendToolbar(plot);
      const syncPanelToolbar = plot => this.family.syncPanelToolbar(plot);
      const updateLegendSettings = (...args) => this.family.updateLegendSettings(...args);
      const setCanvasCursor = image => this.setCanvasCursor(image);
      const plotWidth = plot => this.plotWidth(plot);
      const positionPlot = (...args) => this.positionPlot(...args);
      const updateSelectionOverlay = (...args) => this.updateSelectionOverlay(...args);
      const panelRegions = plot => this.panelRegions(plot);
      syncTextStyles(plot);
      syncLegendToolbar(plot);
      syncPanelToolbar(plot);
      const image = document.createElement("img");
      image.src = plot.image;
      image.alt = plot.title;
      image.title = "Click a diagram to edit it. Press L to select the legend, arrow keys to move it, Shift and arrow keys to resize, and Escape to deselect.";
      image.setAttribute("aria-describedby", "plot-legend-keyboard-help");
      image.className = "harker-image";
      image.draggable = false;
      setCanvasCursor(image);
      image.style.width = plotWidth(plot);
      image.style.maxWidth = "none";
      let movingLegend = false;
      let gesture = null;
      const overlay = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      overlay.classList.add("harker-selection-overlay");
      overlay.setAttribute("viewBox", "0 0 1000 1000");
      overlay.setAttribute("preserveAspectRatio", "none");
      overlay.setAttribute("aria-hidden", "true");
      for (const [stroke, width] of [["white", "5"], ["#087c48", "2.5"]]) {
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", stroke);
        path.setAttribute("stroke-width", width);
        path.setAttribute("vector-effect", "non-scaling-stroke");
        overlay.appendChild(path);
      }
      const addHandle = () => {
        const handle = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        handle.setAttribute("fill", "white"); handle.setAttribute("stroke", "#087c48");
        handle.setAttribute("stroke-width", "2"); handle.setAttribute("vector-effect", "non-scaling-stroke");
        overlay.appendChild(handle);
      };
      addHandle();
      const boundary = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      boundary.classList.add("harker-export-boundary");
      boundary.setAttribute("fill", "none");
      boundary.setAttribute("stroke", "#26805a");
      boundary.setAttribute("stroke-width", "1.5");
      boundary.setAttribute("stroke-dasharray", "6 4");
      boundary.setAttribute("vector-effect", "non-scaling-stroke");
      overlay.appendChild(boundary);
      addHandle(); addHandle();
      const itemOutline = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      itemOutline.setAttribute("fill", "none"); itemOutline.setAttribute("stroke", "#087c48");
      itemOutline.setAttribute("stroke-width", "2"); itemOutline.setAttribute("vector-effect", "non-scaling-stroke");
      overlay.appendChild(itemOutline);
      const legendOutline = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      legendOutline.setAttribute("fill", "none"); legendOutline.setAttribute("stroke", "#087c48");
      legendOutline.setAttribute("stroke-width", "2"); legendOutline.setAttribute("vector-effect", "non-scaling-stroke");
      overlay.appendChild(legendOutline);
      plot.legendSelection = new window.LegendSelection(legendOutline, overlay.children[4], overlay.children[5], overlay.children[2]);
      const panelOutline = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      panelOutline.setAttribute("fill", "none"); panelOutline.setAttribute("stroke", "#2563eb");
      panelOutline.setAttribute("stroke-width", "2"); panelOutline.setAttribute("vector-effect", "non-scaling-stroke");
      overlay.appendChild(panelOutline);
      plot.selectionOverlay = overlay;
      positionPlot(plot, image, overlay);
      const position = event => {
        const rect = image.getBoundingClientRect();
        return [(event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height];
      };
      const legendHit = event => {
        const bounds = plot.legendBounds;
        if (!bounds) return false;
        const [x, y] = position(event);
        return x >= bounds[0] && x <= bounds[0] + bounds[2] && y >= bounds[1] && y <= bounds[1] + bounds[3];
      };
      const legendResizeHit = event => {
        if (!legendHit(event)) return false;
        const rect = image.getBoundingClientRect(), bounds = plot.legendBounds;
        const right = rect.left + (bounds[0] + bounds[2]) * rect.width, bottom = rect.top + (bounds[1] + bounds[3]) * rect.height;
        const nearRight = Math.abs(event.clientX - right) <= 9, nearBottom = Math.abs(event.clientY - bottom) <= 9;
        const middleX = Math.abs(event.clientX - (right - bounds[2] * rect.width / 2)) <= 9;
        const middleY = Math.abs(event.clientY - (bottom - bounds[3] * rect.height / 2)) <= 9;
        return nearRight && nearBottom ? "both" : nearRight && middleY ? "width" : nearBottom && middleX ? "height" : null;
      };
      const moveLegend = async (x, y, width, spacing) => {
        const changes = {legend_position: [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))]};
        if (width !== undefined) changes.legend_width = Math.max(0.2, Math.min(1, width));
        if (spacing !== undefined) changes.legend_row_spacing = Math.max(0.75, Math.min(3, spacing));
        return await updateLegendSettings(plot, changes);
      };
      const inside = (point, polygon) => {
        let hit = false;
        for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
          const [x1, y1] = polygon[index], [x2, y2] = polygon[previous];
          if ((y1 > point[1]) !== (y2 > point[1]) && point[0] < (x2 - x1) * (point[1] - y1) / (y2 - y1) + x1) hit = !hit;
        }
        return hit;
      };
      const selectSamples = (indices, additive, toggle) => this.selectSamples(plot, indices, {additive, toggle});
      image.addEventListener("pointerdown", event => {
        if (movingLegend || event.button !== 0) return;
        if (this.tool === "pointer" && legendHit(event)) {
          window.LegendSelection.selectPlot(plot, true);
          plot.selectedPanel = null;
          syncPanelToolbar(plot);
          updateSelectionOverlay(plot, image, overlay);
          event.preventDefault();
          const rect = image.getBoundingClientRect(), bounds = plot.legendBounds;
          const indicator = document.createElement("div");
          Object.assign(indicator.style, {position: "fixed", left: `${rect.left + bounds[0] * rect.width}px`, top: `${rect.top + bounds[1] * rect.height}px`, width: `${bounds[2] * rect.width}px`, height: `${bounds[3] * rect.height}px`, border: "2px dashed #087c75", boxSizing: "border-box", pointerEvents: "none", zIndex: "9999"});
          document.body.appendChild(indicator);
          const resizing = legendResizeHit(event);
          gesture = {legend: true, indicator, clientX: event.clientX, clientY: event.clientY, rect, bounds, resizing, interaction: new window.LegendGesture(event, resizing)};
          image.style.cursor = resizing === "width" ? "ew-resize" : resizing === "height" ? "ns-resize" : resizing ? "nwse-resize" : "grabbing";
          node("harker-status").textContent = resizing ? "Drag to resize the legend; columns adjust automatically." : "Click an item to edit it, or drag the legend to move it.";
          image.setPointerCapture(event.pointerId);
          return;
        }
        if (this.tool === "pointer") {
          if (plot.legendSelected) { window.LegendSelection.selectPlot(plot, false, "selectedLegendId", undefined); syncLegendToolbar(plot); updateSelectionOverlay(plot, image, overlay); }
          const [x, y] = position(event);
          const region = [...(plot.editRegions || []).filter(item => item.section !== "panel"), ...panelRegions(plot)].find(item => x >= item.bounds[0] && x <= item.bounds[0] + item.bounds[2] && y >= item.bounds[1] && y <= item.bounds[1] + item.bounds[3]);
          if (region?.section === "panel") {
            plot.selectedPanel = region.column;
            syncPanelToolbar(plot);
            updateSelectionOverlay(plot, image, overlay);
            node("harker-status").textContent = `Selected ${region.column} diagram. Change its Y axis or remove it; X is shared.`;
          } else if (region) window.PlotEditor?.open(region.section, region.column);
          return;
        }
        event.preventDefault();
        gesture = {points: this.tool === "lasso" ? [position(event)] : [], clientX: event.clientX, clientY: event.clientY,
          panX: plot.panX || 0, panY: plot.panY || 0};
        if (this.tool === "pan") image.style.cursor = "grabbing";
        if (this.tool === "lasso") {
          gesture.rect = image.getBoundingClientRect();
          gesture.overlay = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          Object.assign(gesture.overlay.style, {position: "fixed", inset: "0", width: "100vw", height: "100vh", pointerEvents: "none", zIndex: "9999"});
          gesture.line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
          gesture.line.setAttribute("fill", "rgba(37,99,235,0.12)");
          gesture.line.setAttribute("stroke", "#2563eb");
          gesture.line.setAttribute("stroke-width", "2");
          gesture.overlay.appendChild(gesture.line);
          document.body.appendChild(gesture.overlay);
          gesture.screenPoints = `${event.clientX},${event.clientY}`;
        }
        image.setPointerCapture(event.pointerId);
      });
      image.addEventListener("pointermove", event => {
        if (!gesture) {
          if (this.tool === "pointer" && !movingLegend) {
            const hit = legendResizeHit(event);
            const hovered = legendHit(event);
            if (plot.legendHovered !== hovered) { plot.legendHovered = hovered; updateSelectionOverlay(plot, image, overlay); }
            image.title = hovered ? "Drag to move the legend; drag its handles to resize" : "Click a diagram to change its axes or remove it; click the title or an axis to edit its appearance.";
            const [x, y] = position(event);
            const editable = [...(plot.editRegions || []), ...panelRegions(plot)].some(item => x >= item.bounds[0] && x <= item.bounds[0] + item.bounds[2] && y >= item.bounds[1] && y <= item.bounds[1] + item.bounds[3]);
            image.style.cursor = hit === "width" ? "ew-resize" : hit === "height" ? "ns-resize" : hit ? "nwse-resize" : legendHit(event) ? "grab" : editable ? "pointer" : "default";
          }
          return;
        }
        if (gesture.legend) {
          const movement = gesture.interaction.update(event);
          if (!movement) return;
          const {dx, dy} = movement;
          if (gesture.resizing) {
            if (gesture.resizing !== "height") gesture.indicator.style.width = `${Math.max(gesture.rect.width * 0.2, Math.min(gesture.rect.width, gesture.bounds[2] * gesture.rect.width + dx))}px`;
            if (gesture.resizing !== "width") gesture.indicator.style.height = `${Math.max(20, gesture.bounds[3] * gesture.rect.height + dy)}px`;
          }
          else gesture.indicator.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
          return;
        }
        if (this.tool === "pan") {
          gesture.nextX = gesture.panX + event.clientX - gesture.clientX;
          gesture.nextY = gesture.panY + event.clientY - gesture.clientY;
          if (!gesture.frame && window.requestAnimationFrame) {
            const current = gesture;
            current.frame = window.requestAnimationFrame(() => {
              current.frame = null;
              plot.panX = current.nextX;
              plot.panY = current.nextY;
              positionPlot(plot, image, overlay);
            });
          } else if (!window.requestAnimationFrame) {
            plot.panX = gesture.nextX;
            plot.panY = gesture.nextY;
            positionPlot(plot, image, overlay);
          }
        } else {
          const rect = gesture.rect;
          gesture.points.push([(event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height]);
          gesture.screenPoints += ` ${event.clientX},${event.clientY}`;
          gesture.line.setAttribute("points", gesture.screenPoints);
        }
      });
      image.addEventListener("pointerleave", () => {
        if (!gesture && plot.legendHovered) { plot.legendHovered = false; updateSelectionOverlay(plot, image, overlay); }
      });
      image.addEventListener("pointerup", event => {
        if (!gesture) return;
        if (gesture.legend) {
          const current = gesture;
          const movement = current.interaction.update(event);
          if (!movement) return;
          current.indicator.remove();
          gesture = null;
          setCanvasCursor(image);
          window.LegendSelection.selectPlot(plot, true);
          if (movement.moved) {
            const width = current.resizing && current.resizing !== "height" ? window.LegendGesture.width(current.bounds[2], movement.dx, current.rect.width) : undefined;
            const spacing = current.resizing && current.resizing !== "width" ? window.LegendGesture.spacing(plot.payload.settings.legend_row_spacing || 1, movement.dy, current.bounds[3] * current.rect.height) : undefined;
            const x = current.bounds[0] + (width ?? current.bounds[2]) / 2 + (current.resizing ? 0 : (event.clientX - current.clientX) / current.rect.width);
            const y = 1 - (current.bounds[1] + current.bounds[3] / 2 + (current.resizing ? 0 : (event.clientY - current.clientY) / current.rect.height));
            moveLegend(x, y, width, spacing);
          } else if (!current.resizing) {
            const [x, y] = position(event);
            const item = (plot.legendItems || []).find(entry => x >= entry.bounds[0] && x <= entry.bounds[0] + entry.bounds[2] && y >= entry.bounds[1] && y <= entry.bounds[1] + entry.bounds[3]);
            plot.selectedLegendId = item?.id;
            syncLegendToolbar(plot);
            updateSelectionOverlay(plot, image, overlay);
            if (item) { window.PlotEditor?.open("legend"); node("harker-status").textContent = "Edit the selected legend item in plot settings."; }
          } else { syncLegendToolbar(plot); updateSelectionOverlay(plot, image, overlay); }
          return;
        }
        const path = gesture.points;
        const startX = gesture.clientX, startY = gesture.clientY;
        path.push(position(event));
        if (gesture.frame) window.cancelAnimationFrame(gesture.frame);
        if (this.tool === "pan" && gesture.nextX !== undefined) { plot.panX = gesture.nextX; plot.panY = gesture.nextY; positionPlot(plot, image, overlay); }
        gesture.overlay?.remove();
        gesture = null;
        setCanvasCursor(image);
        if (this.tool === "lasso") {
          if (Math.hypot(event.clientX - startX, event.clientY - startY) < 4 && path.length <= 3) {
            const [x, y] = position(event), rect = image.getBoundingClientRect();
            let nearest = null, distance = 12;
            for (const point of plot.points || []) {
              const current = Math.hypot((point[1] - x) * rect.width, (point[2] - y) * rect.height);
              if (current < distance) { nearest = point; distance = current; }
            }
            selectSamples(nearest ? [nearest[0]] : [], event.shiftKey, true);
          } else if (path.length > 2) {
            const selected = [...new Set((plot.points || []).filter(point => inside([point[1], point[2]], path)).map(point => point[0]))];
            selectSamples(selected, event.shiftKey, false);
          }
        }
      });
      image.addEventListener("pointercancel", event => { if (gesture?.legend && event?.pointerId !== undefined && event.pointerId !== gesture.interaction.pointerId) return; if (gesture?.frame) window.cancelAnimationFrame(gesture.frame); gesture?.overlay?.remove(); gesture?.indicator?.remove(); gesture = null; setCanvasCursor(image); });
      image.addEventListener("dblclick", event => {
        const bounds = plot.legendBounds;
        if (!bounds) return;
        const rect = image.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width, y = (event.clientY - rect.top) / rect.height;
        const item = (plot.legendItems || []).find(entry => x >= entry.bounds[0] && x <= entry.bounds[0] + entry.bounds[2] && y >= entry.bounds[1] && y <= entry.bounds[1] + entry.bounds[3]);
        if (!item && x >= bounds[0] && x <= bounds[0] + bounds[2] && y >= bounds[1] && y <= bounds[1] + bounds[3]) {
          movingLegend = true;
          node("harker-status").textContent = "Click the new position for the legend; press Escape to cancel.";
        }
      });
      image.addEventListener("click", async event => {
        if (!movingLegend && this.tool === "pointer" && event.detail === 1) {
          const [x, y] = position(event), rect = image.getBoundingClientRect();
          let nearest = null, distance = 12;
          for (const point of plot.points || []) {
            const current = Math.hypot((point[1] - x) * rect.width, (point[2] - y) * rect.height);
            if (current < distance) { nearest = point; distance = current; }
          }
          if (nearest) {
            node("harker-status").textContent = `Sample ${nearest[0] + 1}: ${plot.payload.x} = ${nearest[4]}, ${nearest[3]} = ${nearest[5]}${plot.payload.basis === "anhydrous" ? " (normalized)" : ""}`;
          }
        }
        if (!movingLegend || event.detail > 1 || !plot.payload) return;
        movingLegend = false;
        const rect = image.getBoundingClientRect();
        const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
        const y = Math.max(0, Math.min(1, 1 - (event.clientY - rect.top) / rect.height));
        await moveLegend(x, y);
      });
      image.addEventListener("keydown", event => { if (event.key === "Escape") movingLegend = false; });
      image.addEventListener("keydown", async event => {
        if (plot !== this.family.current || !plot.legendBounds || !plot.payload) return;
        const announce = message => { const status = node("plot-keyboard-status"); if (status) status.textContent = message; };
        if (event.key.toLowerCase() === "l") {
          window.LegendSelection.selectPlot(plot, !plot.legendSelected);
          announce(plot.legendSelected ? "Legend selected. Use arrow keys to move it or Shift and arrow keys to resize it." : "Legend deselected.");
          syncLegendToolbar(plot); updateSelectionOverlay(plot, image, overlay); event.preventDefault();
          return;
        }
        if (event.key === "Escape" && plot.legendSelected) {
          window.LegendSelection.selectPlot(plot, false, "selectedLegendId", undefined);
          announce("Legend deselected.");
          syncLegendToolbar(plot); updateSelectionOverlay(plot, image, overlay); event.preventDefault();
          return;
        }
        const direction = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
        if (!direction || !plot.legendSelected) return;
        const bounds = plot.legendBounds, rect = image.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = bounds[0] + bounds[2] / 2, y = 1 - bounds[1] - bounds[3] / 2;
        const width = event.shiftKey && direction[0] ? window.LegendGesture.width(bounds[2], direction[0] * 10, rect.width) : undefined;
        const spacing = event.shiftKey && direction[1] ? window.LegendGesture.spacing(plot.payload.settings.legend_row_spacing || 1, direction[1] * 10, bounds[3] * rect.height) : undefined;
        event.preventDefault();
        const updated = await moveLegend(x + (event.shiftKey ? 0 : direction[0] * 10 / rect.width), y - (event.shiftKey ? 0 : direction[1] * 10 / rect.height), width, spacing);
        if (updated) announce(event.shiftKey ? "Legend resized." : "Legend moved.");
        if (plot === this.family.current && (document.activeElement === image || document.activeElement === document.body)) node("plot-canvas-mount-1").querySelector(".harker-image")?.focus();
      });
      image.addEventListener("keydown", event => {
        if ((event.key === "Delete" || event.key === "Backspace") && plot === this.family.current && plot.selectedPanel) {
          event.preventDefault();
          node("panel-remove").click();
        }
      });
      image.tabIndex = 0;
      image.addEventListener("load", () => updateSelectionOverlay(plot, image, overlay));
      node("plot-canvas-mount-1").replaceChildren(image, overlay);
      updateSelectionOverlay(plot, image, overlay);
      this.syncSamplePicker(plot);
    }

    setCanvasCursor(image) {
      image.style.cursor = this.tool === "pan" ? "grab" : this.tool === "lasso" ? "crosshair" : "default";
    }

    canvasTools() {
      return {tools: ["pointer", "pan", "lasso"], selected: this.tool,
        select: tool => {
          this.tool = tool;
          const image = document.getElementById("plot-canvas-mount-1").querySelector(".harker-image");
          if (image) { this.setCanvasCursor(image); this.updateSelectionOverlay(this.family.current, image, this.family.current.selectionOverlay); }
        },
        zoom: factor => this.changeZoom(factor),
        reset: () => {
          const plot = this.family.current;
          if (!plot?.image) return;
          plot.zoom = 1; plot.panX = 0; plot.panY = 0;
          window.PlotCanvas.resetScroll();
          this.showImage(plot);
        }};
    }

    plotWidth(plot) {
      const zoom = plot.zoom || 1, panels = Math.min(3, Math.max(1, plot.payload?.ys?.length || 1));
      return `min(${100 * zoom}%, ${410 * panels * zoom}px)`;
    }

    changeZoom(factor) {
      const plot = this.family.current;
      if (!plot?.image) return;
      const image = document.getElementById("plot-canvas-mount-1").querySelector(".harker-image");
      if (!image) return;
      const stage = document.getElementById("plot-render-stage"), viewport = stage.getBoundingClientRect(), before = image.getBoundingClientRect();
      const centerX = viewport.left + viewport.width / 2, centerY = viewport.top + viewport.height / 2;
      const x = (centerX - before.left) / before.width, y = (centerY - before.top) / before.height;
      plot.zoom = window.PlotCanvas.zoom(plot.zoom, factor);
      image.style.width = this.plotWidth(plot);
      if (plot.selectionOverlay) this.updateSelectionOverlay(plot, image, plot.selectionOverlay);
      const after = image.getBoundingClientRect();
      plot.panX = (plot.panX || 0) - (after.left + x * after.width - centerX);
      plot.panY = (plot.panY || 0) - (after.top + y * after.height - centerY);
      this.positionPlot(plot, image, plot.selectionOverlay);
    }

    panelRegions(plot) {
      const regions = plot.editRegions || [], panels = regions.filter(region => region.section === "panel");
      if (panels.length) return panels;
      const yAxes = regions.filter(region => region.section === "y-axes"), xAxes = regions.filter(region => region.section === "x-axis");
      return yAxes.flatMap((axis, index) => {
        const xAxis = xAxes[index];
        return xAxis ? [{section: "panel", column: axis.column, bounds: [xAxis.bounds[0], axis.bounds[1], xAxis.bounds[2], axis.bounds[3]]}] : [];
      });
    }

    positionPlot(plot, image, overlay) {
      const transform = `translate3d(${plot.panX || 0}px, ${plot.panY || 0}px, 0)`;
      image.style.transform = transform;
      overlay.style.transform = transform;
    }

    updateSelectionOverlay(plot, image, overlay) {
      const width = image.offsetWidth, height = image.offsetHeight;
      if (!width || !height) return;
      Object.assign(overlay.style, {left: `${image.offsetLeft}px`, top: `${image.offsetTop}px`, width: `${width}px`, height: `${height}px`});
      const selected = new Set(plot.selectedSamples || []), radiusX = 9 / width * 1000, radiusY = 9 / height * 1000;
      const paths = [];
      for (const point of plot.points || []) {
        if (!selected.has(point[0])) continue;
        const x = point[1] * 1000, y = point[2] * 1000;
        paths.push(`M ${x - radiusX} ${y} a ${radiusX} ${radiusY} 0 1 0 ${radiusX * 2} 0 a ${radiusX} ${radiusY} 0 1 0 ${-radiusX * 2} 0`);
      }
      const outline = paths.join(" ");
      overlay.children[0].setAttribute("d", outline);
      overlay.children[1].setAttribute("d", outline);
      plot.legendSelection.update(plot.legendBounds, this.tool === "pointer" && (plot.legendSelected || plot.legendHovered), width, height);
      const boundary = overlay.children[3], insetX = 1 / width * 1000, insetY = 1 / height * 1000;
      boundary.setAttribute("x", insetX);
      boundary.setAttribute("y", insetY);
      boundary.setAttribute("width", 1000 - 2 * insetX);
      boundary.setAttribute("height", 1000 - 2 * insetY);
      const selectedItem = (plot.legendItems || []).find(item => item.id === plot.selectedLegendId), itemOutline = overlay.children[6];
      if (selectedItem && this.tool === "pointer") {
        for (const [index, attr] of ["x", "y", "width", "height"].entries()) itemOutline.setAttribute(attr, selectedItem.bounds[index] * 1000);
        itemOutline.setAttribute("visibility", "visible");
      } else itemOutline.setAttribute("visibility", "hidden");
      const panelOutline = overlay.children[8], panel = this.panelRegions(plot).find(region => region.column === plot.selectedPanel);
      if (panel && this.tool === "pointer") {
        for (const [index, attr] of ["x", "y", "width", "height"].entries()) panelOutline.setAttribute(attr, panel.bounds[index] * 1000);
        panelOutline.setAttribute("visibility", "visible");
      } else panelOutline.setAttribute("visibility", "hidden");
    }

  }

  window.HarkerCanvas = HarkerCanvas;
})();
