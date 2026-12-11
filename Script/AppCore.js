/**
 * GeoCodile Phase 1 Core Engine
 * Bridges header.js ('geocodile:action'), workspace [data-action] buttons,
 * FastAPI file ingestion (/api/data/import), R/Pandas DataGrid, and DOM Logger.
 */
(function () {
  "use strict";

  const APP_STATE = {
    datasetName: "Untitled",
    columns: [],
    rows: [],
    meta: {},
    committed: false,
    activeUploadController: null
  };
  const DATASETS = [];
  let activeDatasetIndex = -1;

  const DEFAULT_SYMBOLS = [19, 15, 17, 18, 3, 4, 8, 1];

  const DEFAULT_PALETTE = [
    "#2563eb",
    "#dc2626",
    "#16a34a",
    "#d97706",
    "#9333ea",
    "#0891b2",
    "#db2777",
    "#4f46e5"
  ];

  const GROUP_CANDIDATES = ["Group", "Rock_Type", "Lithology", "Unit", "Suite", "Category", "Type"];
  const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
  const SNAPSHOT_DEBOUNCE_MS = 300;

  let plotPlaceholderHTML = null;
  let snapshotTimer = null;
  let gridSearchTerm = "";
  let advancedFilters = [];
  const gridSelection = new GridSelection();
  const selectedCells = gridSelection.cells;
  let visibleRowIndices = [];
  let selectionRows = null;
  let gridDrag = null;
  let highlightedElements = new Set();
  let renderedGridRows = new Map();
  let renderGridWindow = null;
  let gridRowOffsets = [];
  let gridScrollFrame = null;
  let searchTimer = null;
  let refreshFilterRules = () => {};
  const GRID_ROW_HEIGHT = 28;

  const isSymbolCol = (name) => String(name).toLowerCase() === "symbol";
  const isColorCol = (name) => /^colou?r$/i.test(String(name).trim());
  function resolveColor(value) {
    const text = String(value ?? "").trim();
    if (HEX_COLOR_RE.test(text)) return text;
    if (!/^\d+$/.test(text)) return "";
    const code = Number(text);
    if (code < 1 || code > 49) return "";
    const row = (code - 1) % 7;
    const column = Math.floor((code - 1) / 7);
    if (!row) return ["#000000", "#666666", "#808080", "#999999", "#b3b3b3", "#cccccc", "#e6e6e6"][column];
    const level = column ? [0, 96, 128, 160, 192, 224, 255][column] : row === 2 ? 204 : 255;
    const channels = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 1, 1], [1, 0, 1], [1, 1, 0]][row - 1];
    return "#" + channels.map(channel => (channel * level).toString(16).padStart(2, "0")).join("");
  }

  /* ========================================================================
     1. XSS-Safe DOM Logger
     ======================================================================== */
  const Logger = {
    maxEntries: 500,
    counts: { total: 0, info: 0, warn: 0, error: 0, calc: 0 },
    entries: [],

    guidance(level, category, message) {
      if (/empty columns/i.test(message)) return "These columns contain no values. Review them in Sheet and fill or remove them if needed for your analysis.";
      if (/empty rows/i.test(message)) return "These rows contain no values. Check the row numbers in Sheet and fill or remove them if appropriate.";
      if (/missing values/i.test(message)) return "Empty and NA/NaN cells represent missing data. Review the affected cells; some calculations may skip samples with missing values.";
      if (/censored|below.detection/i.test(message)) return "These values are preserved as written. Review the detection limits and choose an appropriate treatment before analysis.";
      if (/sample id/i.test(message)) return "Check whether the dataset has a sample ID column and give it a recognizable name if sample labels are needed.";
      if (/header row/i.test(message)) return "Check that the detected headers and imported rows match the source file.";
      if (level === "ERROR") return "The operation could not be completed. Check the message, source data and settings, then try again.";
      if (level === "WARN") return "Review the message and the relevant data or settings. A warning does not necessarily mean the operation failed.";
      if (level === "CALC") return "This entry records a calculation. Review its details when checking your results.";
      return "This entry records a routine activity or successful operation. No action is usually needed.";
    },

    log(level, category, message, savedTime = null, audit = null) {
      const stream = document.getElementById("logs-console-stream");
      const now = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      const timeStr = savedTime || `${now.getFullYear()}/${now.toLocaleString("en", { month: "short" }).toLowerCase()}/${pad(now.getDate())}  ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
      this.entries.push({level, category: String(category), message: String(message || ""), time: timeStr, ...(audit ? {audit} : {})});

      this.counts.total += 1;
      if (level === "INFO" || level === "OK") this.counts.info += 1;
      if (level === "WARN") this.counts.warn += 1;
      if (level === "ERROR") this.counts.error += 1;
      if (level === "CALC") this.counts.calc += 1;

      this._updateCounters();

      if (!stream) return;

      const entry = document.createElement("div");
      entry.className = `log-entry log-level-${level.toLowerCase()}`;
      entry.dataset.logType = level.toLowerCase();

      const tsSpan = document.createElement("span");
      tsSpan.className = "log-timestamp";
      tsSpan.textContent = `[${timeStr}]`;

      const lvlSpan = document.createElement("span");
      lvlSpan.className = `log-level level-${level.toLowerCase()}`;
      lvlSpan.textContent = level.toUpperCase();

      const catSpan = document.createElement("span");
      catSpan.className = "log-category";
      catSpan.textContent = `[${category}]`;

      const msgSpan = document.createElement("span");
      msgSpan.className = "log-message";
      msgSpan.textContent = `[${this.counts.total}][${timeStr}]: ${String(message || "")}`;

      entry.append(tsSpan, lvlSpan, catSpan, msgSpan);
      const details = document.createElement("details");
      details.className = "log-guidance";
      const summary = document.createElement("summary");
      summary.textContent = "Help";
      const guidance = document.createElement("p");
      guidance.textContent = this.guidance(level, category, String(message || ""));
      details.append(summary, guidance);
      entry.appendChild(details);
      if (audit && typeof audit === "object") {
        const report = document.createElement("details");
        report.className = "log-report";
        const heading = document.createElement("summary");
        heading.textContent = "Calculation details";
        const download = document.createElement("button");
        download.type = "button";
        download.textContent = "Download report (JSON)";
        const content = document.createElement("pre");
        report.addEventListener("toggle", () => {
          if (report.open && !content.textContent) content.textContent = JSON.stringify(audit, null, 2);
        });
        download.addEventListener("click", () => {
          const url = URL.createObjectURL(new Blob([JSON.stringify(audit, null, 2)], {type: "application/json"}));
          const link = document.createElement("a");
          link.href = url;
          link.download = "harker-calculation-report.json";
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
        report.append(heading, download, content);
        entry.appendChild(report);
      }
      stream.appendChild(entry);

      while (stream.children.length > this.maxEntries) {
        stream.removeChild(stream.firstElementChild);
      }

      stream.scrollTop = stream.scrollHeight;
    },

    _updateCounters() {
      const setTxt = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = String(val);
      };
      setTxt("log-count-total", this.counts.total);
      setTxt("log-count-info", this.counts.info);
      setTxt("cnt-log-activity", this.counts.info);
      setTxt("cnt-log-warnings", this.counts.warn);
      setTxt("cnt-log-errors", this.counts.error);
      setTxt("cnt-log-calcs", this.counts.calc);
      const badge = document.getElementById("badge-logs-alert");
      if (badge) { badge.textContent = String(this.counts.error); badge.hidden = !this.counts.error; }
      document.getElementById("cnt-log-errors")?.classList.toggle("has-errors", this.counts.error > 0);
    },

    clear() {
      const stream = document.getElementById("logs-console-stream");
      if (stream) stream.textContent = "";
      this.counts = { total: 0, info: 0, warn: 0, error: 0, calc: 0 };
      this.entries = [];
      this._updateCounters();
      this.log("INFO", "SYSTEM", "Console log history cleared.");
    },

    restore(entries) {
      if (!Array.isArray(entries)) return;
      for (const entry of entries) {
        if (!entry || !["INFO", "OK", "WARN", "ERROR", "CALC"].includes(entry.level) ||
            typeof entry.category !== "string" || typeof entry.message !== "string" || typeof entry.time !== "string") continue;
        this.log(entry.level, entry.category, entry.message, entry.time, entry.audit);
      }
    }
  };

  /* ========================================================================
     2. Workspace View Switcher (Sheet / Plot / Logs)
     ======================================================================== */
  function switchWorkspaceView(targetView) {
    const viewMap = {
      sheet: { panel: "viewport-sheet", tab: "tab-btn-sheet" },
      plot: { panel: "viewport-plot", tab: "tab-btn-plot" },
      logs: { panel: "viewport-logs", tab: "tab-btn-logs" }
    };

    if (!viewMap[targetView]) return;

    window.ThemeToggle?.setSidebarContext(targetView);

    const sidebarHeading = document.getElementById("sidebar-heading");
    if (sidebarHeading) sidebarHeading.textContent = targetView === "logs" ? "HELP" : "OPTIONS";

    Object.keys(viewMap).forEach((key) => {
      const isTarget = key === targetView;
      const panelEl = document.getElementById(viewMap[key].panel);
      const tabEl = document.getElementById(viewMap[key].tab);

      if (panelEl) {
        panelEl.classList.toggle("is-active", isTarget);
        panelEl.hidden = !isTarget;
        panelEl.style.display = isTarget ? "" : "none";
      }

      if (tabEl) {
        tabEl.classList.toggle("is-active", isTarget);
        tabEl.setAttribute("aria-selected", isTarget ? "true" : "false");
      }
    });

    document.querySelectorAll(".options-context-container").forEach((panel) => {
      const isTarget = panel.id === `options-panel-${targetView}`;
      panel.classList.toggle("is-active", isTarget);
      panel.classList.toggle("hidden", !isTarget);
      panel.hidden = !isTarget;
    });

    if (targetView === "sheet") {
      const emptyState = document.getElementById("sheet-empty-state");
      const gridContainer = document.getElementById("sheet-datagrid-state");
      const hasData = APP_STATE.columns.length > 0 || activeDatasetIndex >= 0;
      if (emptyState) emptyState.hidden = hasData;
      if (gridContainer) gridContainer.hidden = !hasData;
    }
  }

  /* ========================================================================
     3. Smart Auto-Generation of Symbol & Color Columns
     ======================================================================== */
  function enrichWithSymbolAndColor(columns, rows, existingMeta, preserveStyles = false) {
    const cols = Array.isArray(columns) ? [...columns] : [];
    const dataRows = Array.isArray(rows) ? rows : [];
    const meta = existingMeta && typeof existingMeta === "object" ? { ...existingMeta } : {};

    cols.forEach((col) => {
      if (!meta[col]) {
        // The reader already parses measurements as numbers. Numeric-looking
        // strings may be sample IDs ("001") and must stay text during paste/edit.
        const isNum = dataRows.some(r => typeof r[col] === "number");
        meta[col] = isNum ? "<dbl>" : "<chr>";
      }
    });
    if (preserveStyles) return { columns: cols, rows: dataRows, meta };

    const groupCol = cols.find((c) =>
      GROUP_CANDIDATES.some((cand) => cand.toLowerCase() === c.toLowerCase())
    );

    // Reuse an existing Symbol/Color column regardless of its casing
    // (writing to a hard-coded "Symbol" key would create a hidden, unrendered field).
    const symbolKey = cols.find(isSymbolCol);
    const colorKey = cols.find(isColorCol);

    const groupMap = new Map();
    let groupCounter = 0;

    dataRows.forEach((row, idx) => {
      let styleIdx;
      const groupVal = groupCol ? row[groupCol] : undefined;

      if (groupVal !== null && groupVal !== undefined && groupVal !== "") {
        const key = String(groupVal).trim();
        if (!groupMap.has(key)) groupMap.set(key, groupCounter++);
        styleIdx = groupMap.get(key);
      } else {
        styleIdx = idx % DEFAULT_SYMBOLS.length;
      }

      if (symbolKey && (row[symbolKey] === null || row[symbolKey] === undefined || row[symbolKey] === "")) row[symbolKey] = DEFAULT_SYMBOLS[styleIdx % DEFAULT_SYMBOLS.length];
      if (colorKey && (row[colorKey] === null || row[colorKey] === undefined || row[colorKey] === "")) row[colorKey] = DEFAULT_PALETTE[styleIdx % DEFAULT_PALETTE.length];
    });

    return { columns: cols, rows: dataRows, meta };
  }

  /* ========================================================================
     4. DataGrid Renderer & Sidebar Tools (Transpose / Reverse Columns)
     ======================================================================== */
  const histories = new WeakMap();
  const gridDimensions = new WeakMap();
  const DEFAULT_COLUMN_WIDTH = 110;
  const INDEX_COLUMN_WIDTH = 48;

  function resizeHandle(target, axis, onResize, onFinish) {
    const handle = document.createElement("span");
    handle.className = `grid-resize-handle grid-resize-${axis}`;
    handle.title = axis === "column" ? "Drag to resize column" : "Drag to resize row";
    handle.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      const start = axis === "column" ? event.clientX : event.clientY;
      const initial = axis === "column" ? target.getBoundingClientRect().width : target.getBoundingClientRect().height;
      let final = null;
      const move = moveEvent => {
        const position = axis === "column" ? moveEvent.clientX : moveEvent.clientY;
        final = Math.max(axis === "column" ? 48 : 24, Math.round(initial + position - start));
        onResize(final);
      };
      const finish = finishEvent => {
        document.removeEventListener("pointermove", move);
        document.removeEventListener("pointerup", finish);
        document.removeEventListener("pointercancel", finish);
        if (onFinish && final !== null) onFinish(initial, final, finishEvent?.type === "pointercancel");
      };
      document.addEventListener("pointermove", move);
      document.addEventListener("pointerup", finish);
      document.addEventListener("pointercancel", finish);
    });
    handle.addEventListener("click", event => event.stopPropagation());
    return handle;
  }
  let gridRevision = 0;
  let stopGridDragScroll = () => {};

  function activeHistory() {
    const dataset = DATASETS[activeDatasetIndex];
    if (!dataset) return null;
    if (!histories.has(dataset)) histories.set(dataset, new SheetEdits.History());
    return histories.get(dataset);
  }

  function updateHistoryButtons() {
    const history = activeHistory();
    ["undo", "redo"].forEach(direction => {
      const button = document.getElementById(`btn-grid-${direction}`);
      const entry = history?.[direction].at(-1);
      if (button) button.disabled = !entry || (APP_STATE.committed && !entry.viewOnly);
    });
  }

  function finishGridChange(entry, redraw) {
    gridRevision++;
    if (entry.structural) resetGridSelection();
    syncActiveDataset();
    if (redraw) {
      const table = document.getElementById("geochem-dataframe");
      const hadFocus = table?.contains(document.activeElement);
      renderDataGrid();
      if (hadFocus && !table.contains(document.activeElement)) table.focus({preventScroll: true});
    } else if (entry.viewOnly) updateHistoryButtons();
    else updateWorkspaceMetaUI();
    if (!entry.viewOnly) triggerAutoSnapshot();
  }

  function recordGridChange(entry, redraw = true) {
    const history = activeHistory();
    if (!entry || !history || (APP_STATE.committed && !entry.viewOnly)) return;
    history.record(entry);
    finishGridChange(entry, redraw);
  }

  function replayGridChange(direction) {
    const history = activeHistory();
    const next = history?.[direction].at(-1);
    if (!next || (APP_STATE.committed && !next.viewOnly)) return;
    const entry = history.replay(direction);
    if (!entry) return;
    finishGridChange(entry, true);
    Logger.log("INFO", "EDIT", `${direction === "undo" ? "Undid" : "Redid"}: ${entry.label}.`);
  }

  // A cell edit keeps only the changed values, including their original types.
  function changeGridCells(values, label, redraw = true) {
    recordGridChange(SheetEdits.cellEdit(APP_STATE, values, label), redraw);
  }

  function setGridCell(row, col, next) {
    changeGridCells([[row, col, next]], `edit ${col} in row ${row + 1}`, false);
  }

  // Structural commands replace arrays rather than changing them in place, so
  // an undo can restore the previous rows/order without cloning every cell.
  function changeGridStructure(next, label) {
    recordGridChange(SheetEdits.structureEdit(APP_STATE, next, label));
  }

  function moveGridItem(axis, from, to) {
    if (APP_STATE.committed) return;
    const key = axis === "column" ? "columns" : "rows";
    const reordered = SheetEdits.reorder(APP_STATE[key], from, to);
    if (!reordered) return;
    resetGridSelection();
    changeGridStructure({[key]: reordered}, `move ${axis}`);
  }

  function addGridColumn(name) {
    if (APP_STATE.committed || !APP_STATE.columns.length || !name) return;
    name = name.trim();
    if (!name) return;
    if (APP_STATE.columns.some(column => column.toLowerCase() === name.toLowerCase())) {
      Logger.log("WARN", "EDIT", `Column '${name}' already exists.`);
      return;
    }
    const dimensions = gridDimensions.get(DATASETS[activeDatasetIndex]);
    const rows = APP_STATE.rows.map(row => {
      const next = {...row, [name]: null};
      const height = dimensions?.rows.get(row);
      if (height !== undefined) dimensions.rows.set(next, height);
      return next;
    });
    changeGridStructure({columns: [...APP_STATE.columns, name], meta: {...APP_STATE.meta, [name]: "<chr>"}, rows}, `add ${name} column`);
  }

  function renameGridColumn(previous, name) {
    if (APP_STATE.committed) return;
    const next = name.trim();
    if (previous === next) return;
    const entry = SheetEdits.renameColumn(APP_STATE, previous, next);
    if (!entry) {
      window.alert(next ? "A column with this name already exists." : "Column name cannot be empty.");
      return;
    }
    const dimensions = gridDimensions.get(DATASETS[activeDatasetIndex]);
    const width = dimensions?.columns.get(previous);
    const apply = entry.apply;
    entry.apply = forward => {
      const sourceRows = APP_STATE.rows;
      apply(forward);
      APP_STATE.rows.forEach((row, index) => {
        const height = dimensions?.rows.get(sourceRows[index]);
        if (height !== undefined) dimensions.rows.set(row, height);
      });
      if (width !== undefined) {
        dimensions.columns.delete(forward ? previous : next);
        dimensions.columns.set(forward ? next : previous, width);
      }
      const from = forward ? previous : next;
      const to = forward ? next : previous;
      advancedFilters = advancedFilters.map(rule => rule.column === from ? {...rule, column: to} : rule);
    };
    recordGridChange(entry);
  }

  function resetGridSelection() {
    gridSelection.reset();
    gridDrag = null;
  }

  function paintGridSelection() {
    const table = document.getElementById("geochem-dataframe");
    const rows = new Map(), columns = new Map(), next = new Set(), selectedRows = new Set();
    for (const key of selectedCells) {
      const [rowIndex, name] = SheetEdits.position(key);
      selectedRows.add(rowIndex);
      const row = renderedGridRows.get(rowIndex);
      const col = gridSelection.columnPositions.get(name);
      if (col === undefined) continue;
      columns.set(col, (columns.get(col) || 0) + 1);
      if (!row) continue;
      next.add(row.cells[col + 1]);
      rows.set(row, (rows.get(row) || 0) + 1);
    }
    for (const [row, count] of rows) if (count === APP_STATE.columns.length) next.add(row.cells[0]);
    for (const [col, count] of columns) if (count === visibleRowIndices.length) next.add(table.tHead.rows[0].cells[col + 1]);
    // Small gestures on a large sheet should only touch cells that changed.
    for (const el of highlightedElements) if (!next.has(el)) el.classList.remove("is-selected");
    for (const el of next) if (!highlightedElements.has(el)) el.classList.add("is-selected");
    highlightedElements = next;
    const samples = selectedRows.size;
    const status = document.getElementById("status-selected-samples");
    if (status) status.textContent = `Selected: ${samples} sample${samples === 1 ? "" : "s"}`;
    const createButton = document.getElementById("btn-sidebar-selection-table");
    if (createButton) createButton.disabled = !visibleRowIndices.length || !APP_STATE.columns.length;
  }

  function selectGridTarget(target, options) {
    gridSelection.select(target, options);
    paintGridSelection();
  }

  function gridTarget(element) {
    const cell = element.closest("th, td");
    if (!cell) return null;
    if (cell.dataset.cellKey !== undefined) {
      return {kind: "cell", row: Number(cell.parentElement.dataset.rowIndex), column: APP_STATE.columns[cell.cellIndex - 1]};
    }
    if (cell.dataset.columnName !== undefined) return {kind: "column", column: cell.dataset.columnName};
    if (cell.parentElement.dataset.rowIndex !== undefined) return {kind: "row", row: Number(cell.parentElement.dataset.rowIndex)};
    return null;
  }

  function editGridCell(cell, replacement) {
    if (!cell?.classList.contains("df-cell-editable") || cell.isContentEditable || APP_STATE.committed) return;
    cell.contentEditable = "true";
    cell.focus();
    if (replacement !== undefined) cell.textContent = replacement;
    const range = document.createRange();
    range.selectNodeContents(cell);
    if (replacement !== undefined) range.collapse(false);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function bindGridSelection(table) {
    table.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.isPrimary || event.target.isContentEditable) return;
      const target = gridTarget(event.target);
      if (!target) return;
      const additive = event.ctrlKey || event.metaKey;
      const base = additive ? new Set(selectedCells) : null;
      const headerBase = additive && gridSelection.headerKind === target.kind ? new Set(gridSelection.headers) : null;
      selectGridTarget(target, {extend: event.shiftKey, additive, headerBase});
      if (event.target.closest("input, select, .df-symbol-button") && !additive && !event.shiftKey) return;
      if (event.pointerType === "mouse") {
        event.preventDefault();
        gridDrag = {kind: target.kind, base, headerBase};
      }
      table.focus({preventScroll: true});
    });
    table.addEventListener("pointerover", event => {
      if (!gridDrag || !(event.buttons & 1)) return;
      const target = gridTarget(event.target);
      const lead = gridSelection.lead;
      if (!target || target.kind !== gridDrag.kind || (target.row === lead?.row && target.column === lead?.column)) return;
      selectGridTarget(target, {extend: true, additive: !!gridDrag.base, base: gridDrag.base, headerBase: gridDrag.headerBase});
    });
    const finishDrag = () => { gridDrag = null; };
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
    table.addEventListener("click", event => {
      if (event.target.closest("input, select, .df-symbol-button") && (event.ctrlKey || event.metaKey || event.shiftKey)) event.preventDefault();
      if (event.detail === 0 && !event.target.isContentEditable) {
        const target = gridTarget(event.target);
        if (target) selectGridTarget(target, {extend: event.shiftKey, additive: event.ctrlKey || event.metaKey});
      }
    });
    table.addEventListener("dblclick", event => editGridCell(event.target.closest("td")));
    table.addEventListener("keydown", event => {
      if (event.target !== table || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
      if (!visibleRowIndices.length || !APP_STATE.columns.length) return;
      const directions = {ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1]};
      const step = directions[event.key];
      const lead = gridSelection.lead;
      let r = gridSelection.rowPositions.get(lead?.row) ?? 0;
      let c = gridSelection.columnPositions.get(lead?.column) ?? 0;
      if (step) {
        if (lead) {
          r = Math.max(0, Math.min(visibleRowIndices.length - 1, r + step[0]));
          c = Math.max(0, Math.min(APP_STATE.columns.length - 1, c + step[1]));
        }
        const wrapper = document.getElementById("datagrid-scroll-viewport");
        if (!renderedGridRows.has(visibleRowIndices[r]) && wrapper) {
          wrapper.scrollTop = gridRowOffsets[r];
          renderGridWindow?.();
        }
        selectGridTarget({kind: "cell", row: visibleRowIndices[r], column: APP_STATE.columns[c]}, {extend: event.shiftKey});
        renderedGridRows.get(visibleRowIndices[r])?.cells[c + 1]?.scrollIntoView({block: "nearest", inline: "nearest"});
        event.preventDefault();
      } else if (!APP_STATE.committed && (event.key === "F2" || event.key === "Enter" || event.key.length === 1)) {
        const cell = renderedGridRows.get(visibleRowIndices[r])?.cells[c + 1];
        if (!cell) return;
        if (!cell.classList.contains("df-cell-editable")) return;
        selectGridTarget({kind: "cell", row: visibleRowIndices[r], column: APP_STATE.columns[c]});
        editGridCell(cell, event.key.length === 1 ? event.key : undefined);
        event.preventDefault();
      }
    });
  }

  function openSymbolPicker(rowIndex, column, row) {
    if (APP_STATE.committed) return;
    const dialog = document.getElementById("symbol-picker-dialog");
    const options = document.getElementById("symbol-picker-options");
    const extra = document.getElementById("symbol-picker-extra");
    const source = DATASETS[activeDatasetIndex];
    const current = SymbolLibrary.resolve(row[column]);
    const colorColumn = APP_STATE.columns.find(isColorCol);
    const symbolColor = colorColumn ? resolveColor(row[colorColumn]) : "";
    const listeners = new AbortController();
    const eventOptions = {signal: listeners.signal};
    const applySymbol = symbol => {
      listeners.abort();
      dialog.close();
      if (source !== DATASETS[activeDatasetIndex] || APP_STATE.rows[rowIndex] !== row || APP_STATE.committed) return;
      changeGridCells([[rowIndex, column, symbol.value]], `edit ${column} in row ${rowIndex + 1}`);
      Logger.log("INFO", "EDIT", `Row ${rowIndex + 1} [${column}] updated to '${symbol.value}'.`);
    };
    const addChoice = (symbol, labelText, action = () => applySymbol(symbol)) => {
      const choice = document.createElement("button");
      const name = `${symbol.label}${typeof symbol.value === "number" ? ` (code ${symbol.value})` : ""}`;
      choice.type = "button";
      choice.className = "symbol-picker-option";
      if (symbolColor) choice.style.color = symbolColor;
      choice.title = name;
      choice.setAttribute("aria-label", name);
      choice.setAttribute("aria-pressed", String(symbol.value === current?.value));
      choice.innerHTML = SymbolLibrary.svg(symbol);
      const label = document.createElement("span");
      label.textContent = labelText;
      choice.appendChild(label);
      choice.addEventListener("click", action, eventOptions);
      options.appendChild(choice);
    };
    const showMain = () => {
      extra.replaceChildren();
      options.replaceChildren();
      for (const symbol of SymbolLibrary.entries) {
        addChoice(symbol, typeof symbol.value === "number" ? String(symbol.value)
          : symbol.value === "geocodile-logo" ? "GeoCodile" : "Custom");
      }
      for (const [kind, glyph, label] of [["upper", "A", "Uppercase"], ["lower", "a", "Lowercase"], ["number", "1", "Numbers"]]) {
        const preview = SymbolLibrary.textSymbol(kind, glyph);
        preview.label = label;
        addChoice(preview, label, () => showCategory(kind));
      }
    };
    const showCategory = kind => {
      extra.replaceChildren();
      options.replaceChildren();
      const back = document.createElement("button");
      back.type = "button";
      back.textContent = "← All symbols";
      back.className = "symbol-picker-back";
      back.addEventListener("click", showMain, eventOptions);
      extra.appendChild(back);
      if (kind === "number") {
        const container = document.createElement("div");
        container.className = "symbol-picker-number";
        const input = document.createElement("input");
        input.type = "number";
        input.min = "0";
        input.max = "3999";
        input.step = "1";
        input.value = "1";
        input.setAttribute("aria-label", "Number from 0 to 3999");
        const status = document.createElement("span");
        status.setAttribute("role", "status");
        for (const [format, label] of [["number", "Use number"], ["roman", "Use Roman"]]) {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = label;
          button.addEventListener("click", () => {
            const raw = input.value.trim();
            const number = /^(?:0|[1-9][0-9]{0,3})$/.test(raw) ? Number(raw) : NaN;
            const value = format === "roman" ? SymbolLibrary.roman(number) : raw;
            const symbol = value === null || !Number.isInteger(number) ? null : SymbolLibrary.textSymbol(format, value);
            if (symbol) applySymbol(symbol);
            else status.textContent = format === "roman" ? "Enter a whole number from 1 to 3999." : "Enter a whole number from 0 to 3999.";
          }, eventOptions);
          container.appendChild(button);
        }
        container.prepend(input);
        container.appendChild(status);
        extra.appendChild(container);
        for (let number = 0; number <= 9; number++) addChoice(SymbolLibrary.textSymbol("number", number), "Number");
        for (let number = 1; number <= 20; number++) addChoice(SymbolLibrary.textSymbol("roman", SymbolLibrary.roman(number)), "Roman");
      } else {
        const letters = kind === "upper" ? "ABCDEFGHIJKLMNOPQRSTUVWXYZ" : "abcdefghijklmnopqrstuvwxyz";
        for (const letter of letters) addChoice(SymbolLibrary.textSymbol(kind, letter), kind === "upper" ? "Uppercase" : "Lowercase");
      }
      options.firstElementChild?.focus();
    };
    showMain();
    dialog.querySelector(".symbol-picker-close").addEventListener("click", () => { listeners.abort(); dialog.close(); }, eventOptions);
    dialog.addEventListener("close", () => listeners.abort(), {once: true, signal: listeners.signal});
    dialog.showModal();
    (options.querySelector('[aria-pressed="true"]') || options.firstElementChild)?.focus();
  }

  function renderDataGrid() {
    stopGridDragScroll();
    const onboarding = document.getElementById("sheet-empty-state");
    const wrapper = document.getElementById("datagrid-scroll-viewport");
    const thead = document.querySelector("#geochem-dataframe thead");
    const tbody = document.getElementById("df-body-rows");
    const table = document.getElementById("geochem-dataframe");

    if (!thead || !tbody || !table) return;

    highlightedElements.clear();
    renderedGridRows = new Map();
    renderGridWindow = null;
    if (selectionRows !== APP_STATE.rows) {
      resetGridSelection();
      selectionRows = APP_STATE.rows;
    }
    if (APP_STATE.columns.length === 0) {
      const hasDataset = activeDatasetIndex >= 0;
      if (onboarding) onboarding.hidden = hasDataset;
      if (wrapper) wrapper.hidden = !hasDataset;
      thead.textContent = "";
      tbody.textContent = "";
      visibleRowIndices = [];
      gridSelection.setView([], []);
      paintGridSelection();
      updateWorkspaceMetaUI();
      return;
    }

    if (onboarding) onboarding.hidden = true;
    if (wrapper) wrapper.hidden = false;

    table.classList.toggle("is-committed", APP_STATE.committed);

    thead.textContent = "";
    tbody.textContent = "";

    const dataset = DATASETS[activeDatasetIndex];
    const colorColumn = APP_STATE.columns.find(isColorCol);
    if (!gridDimensions.has(dataset)) gridDimensions.set(dataset, {columns: new Map(), rows: new WeakMap()});
    const dimensions = gridDimensions.get(dataset);
    table.querySelector("colgroup")?.remove();
    const colgroup = document.createElement("colgroup");
    const indexCol = document.createElement("col");
    indexCol.style.width = `${INDEX_COLUMN_WIDTH}px`;
    colgroup.appendChild(indexCol);
    const widths = APP_STATE.columns.map(name => dimensions.columns.get(name) || DEFAULT_COLUMN_WIDTH);
    const setTableWidth = () => { table.style.width = `${INDEX_COLUMN_WIDTH + widths.reduce((sum, width) => sum + width, 0) + 150}px`; };
    setTableWidth();
    APP_STATE.columns.forEach((name, index) => {
      const col = document.createElement("col");
      col.style.width = `${widths[index]}px`;
      colgroup.appendChild(col);
    });
    const actionCol = document.createElement("col");
    actionCol.style.width = "150px";
    colgroup.appendChild(actionCol);
    table.insertBefore(colgroup, table.firstChild);

    const trHead = document.createElement("tr");
    const thIdx = document.createElement("th");
    thIdx.className = "df-cell-index";
    thIdx.textContent = "#";
    trHead.appendChild(thIdx);

    let draggedItem = null;
    let scrollFrame = null, scrollSpeed = 0;
    stopGridDragScroll = () => {
      scrollSpeed = 0;
      if (scrollFrame !== null) window.cancelAnimationFrame(scrollFrame);
      scrollFrame = null;
    };
    const scrollDuringDrag = () => {
      if (!draggedItem || !scrollSpeed || !wrapper) { scrollFrame = null; return; }
      if (draggedItem.axis === "row") wrapper.scrollTop += scrollSpeed;
      else wrapper.scrollLeft += scrollSpeed;
      scrollFrame = window.requestAnimationFrame(scrollDuringDrag);
    };
    if (wrapper) {
      wrapper.ondragover = event => {
        if (!draggedItem) return;
        const bounds = wrapper.getBoundingClientRect();
        scrollSpeed = draggedItem.axis === "row"
          ? SheetEdits.dragScrollSpeed(event.clientY, bounds.top, bounds.bottom)
          : SheetEdits.dragScrollSpeed(event.clientX, bounds.left, bounds.right);
        if (scrollSpeed && scrollFrame === null) scrollFrame = window.requestAnimationFrame(scrollDuringDrag);
      };
      wrapper.ondragleave = event => { if (!event.relatedTarget || !wrapper.contains(event.relatedTarget)) stopGridDragScroll(); };
      wrapper.ondrop = () => stopGridDragScroll();
    }
    const attachMove = (target, axis, index) => {
      const handle = document.createElement("button");
      handle.type = "button";
      handle.className = "grid-move-handle";
      handle.textContent = "⋮⋮";
      handle.draggable = !APP_STATE.committed;
      handle.disabled = APP_STATE.committed;
      handle.title = `Drag to move ${axis}; use arrow keys to move`;
      handle.setAttribute("aria-label", `Move ${axis} ${axis === "column" ? APP_STATE.columns[index] : index + 1}`);
      handle.addEventListener("pointerdown", event => event.stopPropagation());
      handle.addEventListener("dragstart", event => {
        draggedItem = {axis, index, dataset, revision: gridRevision, sourceRow: axis === "row" ? target.parentElement : null};
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", axis);
      });
      handle.addEventListener("dragend", () => {
        const wasRow = draggedItem?.axis === "row";
        draggedItem = null;
        stopGridDragScroll();
        if (wasRow) { renderedStart = -1; renderGridWindow?.(); }
      });
      handle.addEventListener("keydown", event => {
        const step = axis === "column" ? {ArrowLeft: -1, ArrowRight: 1}[event.key] : {ArrowUp: -1, ArrowDown: 1}[event.key];
        if (!step) return;
        event.preventDefault();
        event.stopPropagation();
        moveGridItem(axis, index, index + step);
      });
      target.addEventListener("dragover", event => { if (draggedItem?.axis === axis) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; } });
      target.addEventListener("drop", event => {
        if (draggedItem?.axis !== axis || draggedItem.dataset !== DATASETS[activeDatasetIndex] || draggedItem.revision !== gridRevision) return;
        event.preventDefault();
        stopGridDragScroll();
        moveGridItem(axis, draggedItem.index, index);
        draggedItem = null;
      });
      target.appendChild(handle);
    };

    APP_STATE.columns.forEach((colName, index) => {
      const th = document.createElement("th");
      const titleDiv = document.createElement("div");
      titleDiv.textContent = colName;
      titleDiv.className = "grid-header-label";
      th.title = colName;

      if (!APP_STATE.committed) {
        titleDiv.title = "Double-click to edit column name";
        titleDiv.addEventListener("dblclick", event => {
          event.stopPropagation();
          titleDiv.contentEditable = "true";
          titleDiv.focus();
          const range = document.createRange();
          range.selectNodeContents(titleDiv);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
        });
        titleDiv.addEventListener("keydown", event => {
          if (!titleDiv.isContentEditable || event.isComposing) return;
          if (event.key === "Escape" || event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            if (event.key === "Escape") titleDiv.textContent = colName;
            titleDiv.blur();
          }
        });
        titleDiv.addEventListener("blur", () => {
          if (!titleDiv.isContentEditable) return;
          titleDiv.removeAttribute("contenteditable");
          const name = titleDiv.textContent;
          titleDiv.textContent = colName;
          renameGridColumn(colName, name);
        });
      }

      th.dataset.columnName = colName;
      th.append(titleDiv);
      attachMove(th, "column", index);
      let previousWidth;
      th.appendChild(resizeHandle(th, "column", width => {
        if (previousWidth === undefined) previousWidth = dimensions.columns.get(colName) ?? null;
        widths[index] = width;
        dimensions.columns.set(colName, width);
        colgroup.children[index + 1].style.width = `${width}px`;
        setTableWidth();
      }, (initial, final, cancelled) => {
        const previous = previousWidth ?? undefined;
        previousWidth = undefined;
        if (cancelled || Math.round(initial) === final) {
          if (previous === undefined) dimensions.columns.delete(colName);
          else dimensions.columns.set(colName, previous);
          widths[index] = previous ?? DEFAULT_COLUMN_WIDTH;
          colgroup.children[index + 1].style.width = `${widths[index]}px`;
          setTableWidth();
          return;
        }
        recordGridChange(SheetEdits.dimensionEdit(dimensions.columns, colName, previous, final, `resize ${colName} column`), false);
      }));
      trHead.appendChild(th);
    });
    const addColumnHeader = document.createElement("th");
    const addColumnButton = document.createElement("button");
    addColumnButton.type = "button";
    addColumnButton.className = "grid-add-button";
    addColumnButton.textContent = "+ Create column";
    addColumnButton.disabled = APP_STATE.committed;
    addColumnButton.addEventListener("click", () => addGridColumn(window.prompt("New column name:", "")));
    addColumnHeader.appendChild(addColumnButton);
    trHead.appendChild(addColumnHeader);
    thead.appendChild(trHead);

    const visibleRows = APP_STATE.rows
      .map((rowObj, rowIdx) => ({ rowObj, rowIdx }))
      .filter(({ rowObj }) => {
        if (!gridSearchTerm) return true;
        return APP_STATE.columns.some((colName) =>
          String(rowObj[colName] ?? "").toLowerCase().includes(gridSearchTerm)
        );
      })
      .filter(({ rowObj }) => advancedFilters.every((rule) => {
        if (!rule.column || rule.value === "") return true;
        const raw = rowObj[rule.column];
        const left = Number(raw);
        const right = Number(rule.value);
        if (Number.isFinite(left) && Number.isFinite(right)) {
          return ({">": left > right, ">=": left >= right, "<": left < right, "<=": left <= right, "=": left === right, "!=": left !== right})[rule.operator];
        }
        const a = String(raw ?? "").toLowerCase();
        const b = String(rule.value).toLowerCase();
        return rule.operator === "!=" ? a !== b : rule.operator === "=" ? a === b : a.includes(b);
      }));

    visibleRowIndices = visibleRows.map(({rowIdx}) => rowIdx);
    gridSelection.setView(visibleRowIndices, APP_STATE.columns);
    gridDrag = null;
    const calculateOffsets = () => {
      gridRowOffsets = [0];
      for (const {rowObj} of visibleRows) gridRowOffsets.push(gridRowOffsets[gridRowOffsets.length - 1] + (dimensions.rows.get(rowObj) || GRID_ROW_HEIGHT));
    };
    calculateOffsets();
    let renderedStart = -1, renderedEnd = -1;
    const findRow = offset => {
      let low = 0, high = visibleRows.length;
      while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (gridRowOffsets[middle + 1] <= offset) low = middle + 1;
        else high = middle;
      }
      return low;
    };
    renderGridWindow = () => {
      const top = wrapper?.scrollTop || 0;
      const start = Math.max(0, findRow(top) - 8);
      const end = Math.min(visibleRows.length, findRow(top + (wrapper?.clientHeight || 600)) + 9);
      if (start === renderedStart && end === renderedEnd) return;
      renderedStart = start;
      renderedEnd = end;
      const editor = document.activeElement;
      if (editor?.isContentEditable && tbody.contains(editor)) editor.blur();
      let fragment = document.createDocumentFragment();
      const sourceRow = draggedItem?.axis === "row" && tbody.contains(draggedItem.sourceRow) ? draggedItem.sourceRow : null;
      const beforeSource = fragment;
      const afterSource = sourceRow ? document.createDocumentFragment() : null;
      let sourceSeen = false;
      renderedGridRows = new Map();
      highlightedElements.clear();
      const addSpacer = height => {
        if (!height) return;
        const spacer = document.createElement("tr");
        spacer.className = "df-virtual-spacer";
        const cell = document.createElement("td");
        cell.colSpan = APP_STATE.columns.length + 2;
        cell.style.height = `${height}px`;
        spacer.appendChild(cell);
        fragment.appendChild(spacer);
      };
      addSpacer(gridRowOffsets[start]);
      visibleRows.slice(start, end).forEach(({ rowObj, rowIdx }) => {
      if (sourceRow && !sourceSeen && rowIdx >= draggedItem.index) {
        fragment = afterSource;
        sourceSeen = true;
      }
      if (sourceRow && rowIdx === draggedItem.index) {
        sourceRow.style.position = "";
        sourceRow.style.opacity = "";
        renderedGridRows.set(rowIdx, sourceRow);
        return;
      }
      const tr = document.createElement("tr");
      tr.dataset.rowIndex = String(rowIdx);
      tr.style.height = `${dimensions.rows.get(rowObj) || GRID_ROW_HEIGHT}px`;
      renderedGridRows.set(rowIdx, tr);

      const tdIdx = document.createElement("td");
      tdIdx.className = "df-cell-index";
      tdIdx.textContent = String(rowIdx + 1);
      attachMove(tdIdx, "row", rowIdx);
      let previousHeight;
      tdIdx.appendChild(resizeHandle(tr, "row", height => {
        if (previousHeight === undefined) previousHeight = dimensions.rows.get(rowObj) ?? null;
        dimensions.rows.set(rowObj, height);
        tr.style.height = `${height}px`;
      }, (initial, final, cancelled) => {
        const previous = previousHeight ?? undefined;
        previousHeight = undefined;
        if (cancelled || Math.round(initial) === final) {
          if (previous === undefined) dimensions.rows.delete(rowObj);
          else dimensions.rows.set(rowObj, previous);
          tr.style.height = previous === undefined ? "" : `${previous}px`;
          return;
        }
        recordGridChange(SheetEdits.dimensionEdit(dimensions.rows, rowObj, previous, final, `resize row ${rowIdx + 1}`), false);
        calculateOffsets();
        renderedStart = -1;
        renderGridWindow();
      }));
      tr.appendChild(tdIdx);

      APP_STATE.columns.forEach((colName) => {
        const td = document.createElement("td");
        const cellKey = `${rowIdx}:${colName}`;
        td.dataset.cellKey = cellKey;
        const val = rowObj[colName];

        if (isSymbolCol(colName)) {
          const button = document.createElement("button");
          const symbol = SymbolLibrary.resolve(val);
          const description = symbol ? `${symbol.label} (${val})` : val == null || val === "" ? "No symbol" : `Unknown symbol: ${val}`;
          button.type = "button";
          button.className = "df-symbol-button";
          if (colorColumn) button.style.color = resolveColor(rowObj[colorColumn]);
          button.disabled = APP_STATE.committed;
          button.title = description;
          button.setAttribute("aria-label", `Symbol for row ${rowIdx + 1}: ${description}`);
          if (symbol) button.innerHTML = SymbolLibrary.svg(symbol);
          else button.textContent = val == null || val === "" ? "—" : String(val);
          button.addEventListener("click", event => {
            if (!event.ctrlKey && !event.metaKey && !event.shiftKey) openSymbolPicker(rowIdx, colName, rowObj);
          });
          td.appendChild(button);
        } else if (isColorCol(colName)) {
          const colorInput = document.createElement("input");
          colorInput.type = "color";
          colorInput.className = "df-input-color";
          colorInput.disabled = APP_STATE.committed;
          const resolvedColor = resolveColor(val);
          const hasColor = Boolean(resolvedColor);
          colorInput.value = resolvedColor || DEFAULT_PALETTE[0];
          colorInput.title = val == null ? "" : String(val);
          colorInput.classList.toggle("is-unset", !hasColor);
          colorInput.setAttribute("aria-label", `Color for row ${rowIdx + 1}`);
          colorInput.addEventListener("change", () => {
            setGridCell(rowIdx, colName, colorInput.value);
            colorInput.classList.remove("is-unset");
            tr.querySelectorAll(".df-symbol-button").forEach(button => { button.style.color = colorInput.value; });
          });
          td.appendChild(colorInput);
        } else {
          const isNull = val === null || val === undefined || val === "";
          td.textContent = isNull ? "NA" : String(val);
          td.title = isNull ? "" : String(val);
          td.classList.toggle("df-cell-na", isNull);
          td.classList.toggle(
            "df-cell-numeric",
            !isNull && APP_STATE.meta[colName] === "<dbl>" && typeof val === "number"
          );

          if (!APP_STATE.committed) {
            td.classList.add("df-cell-editable");
            td.title = isNull ? "Double-click or press Enter to edit" : String(val);

            td.addEventListener("keydown", (e) => {
              if (!td.isContentEditable || e.isComposing) return;
              if (e.key === "Escape" || e.key === "Enter") {
                e.preventDefault();
                if (e.key === "Escape") {
                  td.removeAttribute("contenteditable");
                  const saved = APP_STATE.rows[rowIdx][colName];
                  td.textContent = saved === "" ? "NA" : String(saved ?? "NA");
                }
                table.focus({preventScroll: true});
              }
            });

            td.addEventListener("blur", () => {
              if (!td.isContentEditable) return;
              td.removeAttribute("contenteditable");
              const prevVal = APP_STATE.rows[rowIdx][colName];
              const prevStr = prevVal == null || prevVal === "" ? "NA" : String(prevVal);

              if (td.textContent === prevStr) return;

              const parsed = SheetEdits.parseValue(td.textContent.trim(), APP_STATE.meta[colName]);
              setGridCell(rowIdx, colName, parsed);

              const shown = parsed === null ? "NA" : String(parsed);
              td.textContent = shown;
              td.title = parsed === null ? "" : shown;
              td.classList.toggle("df-cell-na", parsed === null);
              td.classList.toggle("df-cell-numeric", typeof parsed === "number");

              Logger.log(
                "INFO",
                "EDIT",
                `Cell (Row ${rowIdx + 1}, Col '${colName}') changed from '${prevStr}' to '${shown}'.`
              );
            });
          }
        }

        tr.appendChild(td);
      });

      fragment.appendChild(tr);
    });
      addSpacer(gridRowOffsets[visibleRows.length] - gridRowOffsets[end]);
      if (end === visibleRows.length) {
        const row = document.createElement("tr"), cell = document.createElement("td"), button = document.createElement("button");
        cell.colSpan = APP_STATE.columns.length + 2;
        cell.className = "grid-add-row-cell";
        button.type = "button";
        button.className = "grid-add-button";
        button.textContent = "+ Create row";
        button.disabled = APP_STATE.committed;
        button.addEventListener("click", () => dispatchAppAction("sheet:add-row"));
        cell.appendChild(button);
        row.appendChild(cell);
        fragment.appendChild(row);
      }
      if (sourceRow) {
        const sourceVisible = visibleRows.slice(start, end).some(({rowIdx}) => rowIdx === draggedItem.index);
        if (!sourceVisible) { sourceRow.style.position = "absolute"; sourceRow.style.opacity = "0"; }
        for (const child of Array.from(tbody.children)) if (child !== sourceRow) child.remove();
        tbody.insertBefore(beforeSource, sourceRow);
        tbody.appendChild(afterSource);
      } else tbody.replaceChildren(fragment);
      paintGridSelection();
    };
    renderGridWindow();
    updateWorkspaceMetaUI();
  }

  function updateWorkspaceMetaUI() {
    updateHistoryButtons();
    const setTxt = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };

    const rowCount = APP_STATE.rows.length;
    const colCount = APP_STATE.columns.length;
    const hasData = colCount > 0;

    setTxt("lbl-dataset-name", APP_STATE.datasetName);
    setTxt("lbl-grid-dimensions", `${rowCount} rows × ${colCount} cols`);
    setTxt("badge-sheet-count", String(rowCount));
    setTxt("status-dataset-counter", `${rowCount} Samples · ${colCount} Variables`);

    const lockStatus = document.getElementById("dataset-lock-status");
    if (lockStatus) {
      lockStatus.textContent = APP_STATE.committed ? "Data Confirmed" : hasData ? "Draft Dataset" : "No Active Dataset";
      lockStatus.classList.toggle("status-committed", APP_STATE.committed);
      lockStatus.classList.toggle("status-uncommitted", !APP_STATE.committed);
    }

    let naCount = 0;
    APP_STATE.rows.forEach((r) => {
      APP_STATE.columns.forEach((c) => {
        if (r[c] === null || r[c] === undefined || r[c] === "") naCount += 1;
      });
    });
    setTxt("df-stat-na", String(naCount));

    const pill = document.getElementById("sheet-validation-status");
    if (pill) {
      pill.textContent = APP_STATE.committed ? "Data confirmed and registered." : hasData ? "Review the imported values before confirming." : "No data loaded.";
    }

    const btnIds = [
      "btn-add-row",
      "btn-add-col",
      "btn-clean-na",
      "btn-validate-schema",
      "btn-clear-sheet",
      "btn-commit-dataframe",
      "btn-edit-dataframe",
      "btn-sidebar-validate",
      "btn-sidebar-edit",
      "btn-sidebar-iron",
      "btn-sidebar-confirm",
      "btn-sidebar-clear",
      "btn-sidebar-symbol",
      "btn-sidebar-color",
      "btn-sidebar-legend",
      "btn-sidebar-transpose",
      "btn-sidebar-reverse"
    ];

    btnIds.forEach((id) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      if (id === "btn-clear-sheet" || id === "btn-sidebar-clear") {
        btn.disabled = !hasData;
      } else if (id === "btn-edit-dataframe") {
        btn.disabled = !hasData || !APP_STATE.committed;
      } else if (id === "btn-sidebar-edit") {
        btn.disabled = !hasData || !APP_STATE.committed;
      } else {
        btn.disabled = !hasData || APP_STATE.committed;
      }
    });
  }

  function renderDatasetTabs() {
    const strip = document.getElementById("sheet-dataset-tabs");
    if (!strip) return;
    strip.textContent = "";
    DATASETS.forEach((dataset, index) => {
      const group = document.createElement("div");
      group.className = `sheet-dataset-tab-group${index === activeDatasetIndex ? " is-active" : ""}`;
      group.setAttribute("role", "presentation");
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = `sheet-dataset-tab${index === activeDatasetIndex ? " is-active" : ""}`;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(index === activeDatasetIndex));
      tab.textContent = dataset.datasetName;
      const pages = dataset.sourcePages;
      if (pages?.length) {
        const pageLabel = pages.length === 1 ? `p. ${pages[0]}` : `pp. ${pages[0]}–${pages[pages.length - 1]}`;
        tab.textContent += ` (${pageLabel})`;
      }
      tab.title = `${dataset.rows.length} rows × ${dataset.columns.length} columns`;
      tab.addEventListener("click", () => {
        if (index === activeDatasetIndex) return;
        activateDataset(index);
        focusActiveDatasetTab();
        Logger.log("INFO", "DATASET", `Switched to dataset '${dataset.datasetName}'.`);
      });
      const close = document.createElement("button");
      close.type = "button";
      close.className = "sheet-dataset-close";
      close.textContent = "×";
      close.title = `Close ${tab.textContent}`;
      close.setAttribute("aria-label", close.title);
      close.addEventListener("click", () => closeDataset(dataset));
      group.append(tab, close);
      strip.appendChild(group);
    });
  }

  function focusActiveDatasetTab() {
    document.querySelector('#sheet-dataset-tabs [aria-selected="true"]')?.focus();
  }

  function closeDataset(dataset) {
    const index = DATASETS.indexOf(dataset);
    if (index === -1) return;
    if (DATASETS.length === 1) {
      resetWorkspace({ cancelImport: false });
      document.querySelector('#sheet-empty-state [data-action="file:import-data"]')?.focus();
      return;
    }
    const closingActive = index === activeDatasetIndex;
    DATASETS.splice(index, 1);
    if (closingActive) {
      // The removed slot may now contain its neighbor. Don't sync the closed sheet into it.
      activeDatasetIndex = -1;
      activateDataset(Math.min(index, DATASETS.length - 1));
    } else {
      if (index < activeDatasetIndex) activeDatasetIndex--;
      renderDatasetTabs();
    }
    focusActiveDatasetTab();
    Logger.log("INFO", "DATASET", `Closed dataset '${dataset.datasetName}'.`);
  }

  function syncActiveDataset() {
    if (activeDatasetIndex < 0 || !DATASETS[activeDatasetIndex]) return;
    Object.assign(DATASETS[activeDatasetIndex], {
      datasetName: APP_STATE.datasetName, columns: APP_STATE.columns,
      rows: APP_STATE.rows, meta: APP_STATE.meta, committed: APP_STATE.committed,
      filterState: {search: gridSearchTerm, rules: advancedFilters.map(rule => ({...rule}))}
    });
  }

  function activateDataset(index) {
    // Commit an in-progress cell edit to its own sheet before changing the row references.
    const editor = document.activeElement;
    if (editor?.closest("#geochem-dataframe")) editor.blur();
    syncActiveDataset();
    activeDatasetIndex = index;
    Object.assign(APP_STATE, DATASETS[index]);
    resetGridSelection();
    clearTimeout(searchTimer);
    searchTimer = null;
    gridSearchTerm = DATASETS[index].filterState?.search || "";
    advancedFilters = (DATASETS[index].filterState?.rules || []).map(rule => ({...rule}));
    const search = document.getElementById("inp-grid-search");
    if (search) search.value = gridSearchTerm;
    const filterPanel = document.getElementById("advanced-filter-panel");
    if (filterPanel) filterPanel.hidden = true;
    refreshFilterRules();
    resetPlotReadiness();
    switchWorkspaceView("sheet");
    renderDatasetTabs();
    renderDataGrid();
    setValidationMessage(APP_STATE.committed
      ? "Data confirmed. Use Edit Data to unlock the sheet."
      : "Review the imported values before confirming.");
  }

  function openSelectionTableDialog(keys = new Set(selectedCells), visible = [...visibleRowIndices]) {
    if (!visible.length || !APP_STATE.columns.length) return;
    const dialog = document.getElementById("selection-table-dialog");
    if (!dialog || dialog.open) return;
    const form = dialog.querySelector("form");
    const name = form.elements.tableName;
    const selectedOption = form.querySelector('input[value="selected"]');
    const visibleOption = form.querySelector('input[value="visible"]');
    const source = DATASETS[activeDatasetIndex];
    const revision = gridRevision;
    const baseName = `${APP_STATE.datasetName} · Selection`;
    let proposedName = baseName, suffix = 2;
    while (DATASETS.some(dataset => dataset.datasetName === proposedName)) proposedName = `${baseName} ${suffix++}`;
    name.value = proposedName;
    selectedOption.disabled = !keys.size;
    selectedOption.checked = Boolean(keys.size);
    visibleOption.checked = !keys.size;
    const listeners = new AbortController();
    const options = {signal: listeners.signal};
    const close = () => { listeners.abort(); dialog.close(); };
    form.elements.cancel.addEventListener("click", close, options);
    dialog.addEventListener("cancel", event => { event.preventDefault(); close(); }, options);
    form.addEventListener("submit", event => {
      event.preventDefault();
      const tableName = name.value.trim();
      if (!tableName || DATASETS[activeDatasetIndex] !== source || gridRevision !== revision) return;
      const subset = SheetEdits.selectionTable(APP_STATE, selectedOption.checked ? keys : new Set(), visible);
      if (!subset.rows.length || !subset.columns.length) return;
      const dataset = {datasetName: tableName, columns: subset.columns, rows: subset.rows, meta: subset.meta, committed: false};
      const dimensions = gridDimensions.get(source);
      if (dimensions) {
        const copied = {columns: new Map([...dimensions.columns].filter(([column]) => subset.columns.includes(column))), rows: new WeakMap()};
        subset.sourceRows.forEach((rowIndex, index) => {
          const height = dimensions.rows.get(APP_STATE.rows[rowIndex]);
          if (height !== undefined) copied.rows.set(dataset.rows[index], height);
        });
        gridDimensions.set(dataset, copied);
      }
      close();
      DATASETS.push(dataset);
      activateDataset(DATASETS.length - 1);
      triggerAutoSnapshot();
      Logger.log("OK", "DATASET", `Created '${tableName}' with ${dataset.rows.length} rows and ${dataset.columns.length} columns.`);
    }, options);
    dialog.showModal();
    name.focus();
    name.select();
  }

  /* ========================================================================
     5. Matrix Operations: Transpose & Reverse Columns
     ======================================================================== */
  function addStyleColumn(kind) {
    if (APP_STATE.committed) return;
    const isSymbol = kind === "symbol";
    const column = APP_STATE.columns.find(isSymbol ? isSymbolCol : isColorCol);
    if (column) {
      Logger.log("INFO", "STYLE", `${isSymbol ? "Symbol" : "Color"} column already exists.`);
      return;
    }
    const name = isSymbol ? "Symbol" : "Color";
    const styles = isSymbol ? DEFAULT_SYMBOLS : DEFAULT_PALETTE;
    changeGridStructure({
      columns: [...APP_STATE.columns, name],
      meta: { ...APP_STATE.meta, [name]: kind },
      rows: APP_STATE.rows.map((row, index) => ({ ...row, [name]: styles[index % styles.length] }))
    }, `add ${name} column`);
    Logger.log("OK", "STYLE", `${name} column added.`);
  }

  function openIronEstimateDialog() {
    if (APP_STATE.committed || !APP_STATE.rows.length) return;
    const dialog = document.getElementById("iron-estimate-dialog");
    if (!dialog || dialog.open) return;
    const form = dialog.querySelector("form"), fields = form.elements;
    const status = document.getElementById("iron-estimate-status"), preview = document.getElementById("iron-estimate-preview");
    const dataset = DATASETS[activeDatasetIndex], revision = gridRevision;
    let proposed = null;
    form.reset();
    for (const name of ["total", "silica", "sodium", "potassium"]) {
      const select = fields[name];
      select.replaceChildren();
      for (const value of ["", ...APP_STATE.columns]) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value || "Choose a column";
        select.appendChild(option);
      }
    }
    const invalidate = () => {
      proposed = null;
      fields.apply.disabled = true;
      preview.textContent = "";
      status.textContent = "Choose inputs and preview the calculation before applying it.";
      const methodHelp = document.getElementById("iron-estimate-method-help");
      methodHelp.textContent = IronSpeciation.definitions[fields.method.value]?.guidance || "";
      methodHelp.hidden = !methodHelp.textContent;
      document.getElementById("iron-estimate-oxides").hidden = fields.method.value === "ratio";
      document.getElementById("iron-estimate-ratio").hidden = fields.method.value !== "ratio";
    };
    form.oninput = invalidate;
    form.onchange = invalidate;
    fields.cancel.onclick = () => dialog.close();
    fields.preview.onclick = () => {
      invalidate();
      const options = Object.fromEntries(["total", "basis", "method", "silica", "sodium", "potassium", "ratio"].map(name => [name, fields[name].value]));
      const inputs = options.method === "ratio" ? [options.total] : [options.total, options.silica, options.sodium, options.potassium];
      if (!options.total || !options.basis || !options.method || inputs.some(value => !value)) {
        status.textContent = "Choose the total-iron basis, method, and all required columns.";
        return;
      }
      if (new Set(inputs).size !== inputs.length || inputs.some(column => /(?:ppm|ppb|ug\/g|µg\/g|mg\/kg|g\/t)[\s)\]]*$/i.test(column))) {
        status.textContent = "Choose distinct columns measured in wt.%.";
        return;
      }
      if (APP_STATE.columns.some(column => column !== options.total && ["FeO", "Fe2O3"].includes(window.HarkerPlot?.oxide(column)))) {
        status.textContent = "Another FeO or Fe2O3 column already exists. Existing iron measurements cannot be overwritten.";
        return;
      }
      let originalColumn = options.total;
      if (["FeO", "Fe2O3"].includes(window.HarkerPlot?.oxide(options.total))) {
        const base = `Original ${options.total} (total as ${options.basis})`;
        originalColumn = base;
        let suffix = 2;
        while (APP_STATE.columns.some(column => column.toLowerCase() === originalColumn.toLowerCase())) originalColumn = `${base} ${suffix++}`;
      }
      const results = APP_STATE.rows.map(row => IronSpeciation.estimate(row, options));
      const valid = results.filter(result => result.reason === null).length;
      const extrapolated = results.filter(result => result.warnings?.length).length;
      const definition = IronSpeciation.definitions[options.method];
      status.textContent = `${valid} of ${results.length} rows can be estimated.${extrapolated ? ` ${extrapolated} outside the illustrative SiO2 range; see report.` : ""} ${definition.reference} Results are estimates; ${originalColumn === options.total ? "the original total-iron column remains unchanged" : `the original column will be preserved as '${originalColumn}'`}.`;
      const lines = results.slice(0, 10).map((result, index) => result.reason ? `Row ${index + 1}: ${result.reason}` : `Row ${index + 1}: FeO ${result.feo.toPrecision(7)}; Fe2O3 ${result.fe2o3.toPrecision(7)} wt.%`);
      preview.textContent = `${definition.formula}\nFeO(total) = FeO + ${IronSpeciation.factor} × Fe2O3\n${lines.join("\n")}${results.length > 10 ? "\n…" : ""}`;
      if (valid) {
        proposed = {options, results, definition, originalColumn};
        fields.apply.disabled = false;
      }
    };
    form.onsubmit = event => {
      event.preventDefault();
      if (!proposed || dataset !== DATASETS[activeDatasetIndex] || revision !== gridRevision || APP_STATE.committed) {
        invalidate();
        status.textContent = "The sheet changed. Close this dialog and preview the current sheet again.";
        return;
      }
      const {options, results, definition, originalColumn} = proposed;
      const dimensions = gridDimensions.get(dataset);
      const rows = APP_STATE.rows.map((row, index) => {
        const next = {...row};
        if (originalColumn !== options.total) {
          next[originalColumn] = next[options.total];
          delete next[options.total];
        }
        next.FeO = results[index].feo;
        next.Fe2O3 = results[index].fe2o3;
        const height = dimensions?.rows.get(row);
        if (height !== undefined) dimensions.rows.set(next, height);
        return next;
      });
      const audit = {dataset: APP_STATE.datasetName, method: options.method, reference: definition.reference, formula: definition.formula,
        conversion: `FeO(total) = FeO + ${IronSpeciation.factor} × Fe2O3`, total_column: options.total, retained_total_column: originalColumn, total_basis: options.basis,
        specified_ratio: options.method === "ratio" ? Number(options.ratio) : null, values_are_estimates: true,
        samples: results.map((result, index) => ({sheet_row: index + 1,
          raw_input: Object.fromEntries((options.method === "ratio" ? [options.total] : [options.total, options.silica, options.sodium, options.potassium]).map(column => [column, APP_STATE.rows[index][column] ?? null])), ...result}))};
      const meta = {...APP_STATE.meta};
      if (originalColumn !== options.total) {
        meta[originalColumn] = meta[options.total];
        delete meta[options.total];
      }
      const columns = APP_STATE.columns.flatMap(column => column === options.total ? [originalColumn, "FeO", "Fe2O3"] : [column]);
      changeGridStructure({columns, rows,
        meta: {...meta, FeO: "<dbl>", Fe2O3: "<dbl>"}}, "add estimated iron oxides");
      Logger.log("CALC", "IRON", `Estimated FeO and Fe2O3 for ${results.filter(result => result.reason === null).length} of ${results.length} rows; source values retained.`, null, audit);
      dialog.close();
    };
    invalidate();
    dialog.showModal();
  }

  function transposeDataGrid() {
    if (APP_STATE.committed || APP_STATE.columns.length === 0) return;

    const oldCols = APP_STATE.columns;
    const oldRows = APP_STATE.rows;

    const newCols = ["Attribute", ...oldRows.map((_, idx) => `Row_${idx + 1}`)];
    const newRows = oldCols.map((colName) => {
      const rowObj = { Attribute: colName };
      oldRows.forEach((r, idx) => {
        rowObj[`Row_${idx + 1}`] = r[colName];
      });
      return rowObj;
    });

    const newMeta = { Attribute: "<chr>" };
    oldRows.forEach((_, idx) => {
      newMeta[`Row_${idx + 1}`] = "<chr>";
    });

    changeGridStructure({ columns: newCols, rows: newRows, meta: newMeta }, "transpose sheet");
    Logger.log("INFO", "MATRIX", "Dataframe transposed (Rows <-> Columns).");
  }

  function reverseColumnsOrder() {
    if (APP_STATE.committed || APP_STATE.columns.length === 0) return;

    if (APP_STATE.columns.length < 2) return;
    changeGridStructure({ columns: [...APP_STATE.columns].reverse() }, "reverse columns");
    Logger.log("INFO", "MATRIX", "Column order reversed (LTR <-> RTL).");
  }

  /* ========================================================================
     6. Commit & Plot Readiness Workflow
     ======================================================================== */
  function resetPlotReadiness() {
    const emptyState = document.getElementById("plot-empty-state");
    if (emptyState && plotPlaceholderHTML !== null) emptyState.innerHTML = plotPlaceholderHTML;

    const dot = document.getElementById("plot-ready-dot");
    if (dot) dot.style.backgroundColor = "";
  }

  function buildDatasetPayload(committed = APP_STATE.committed) {
    return {
      dataset_name: APP_STATE.datasetName,
      committed,
      columns: APP_STATE.columns,
      meta: APP_STATE.meta,
      rows: APP_STATE.rows
    };
  }

  function setValidationMessage(message, isError = false) {
    ["sheet-validation-status", "sheet-validation-message"].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = message;
      el.classList.toggle("validation-error", isError);
      el.classList.toggle("validation-success", !isError && Boolean(message));
    });
  }

  async function validateDatasetOnServer() {
    if (APP_STATE.columns.length === 0) {
      setValidationMessage("Load data before validation.", true);
      return false;
    }

    const dataset = DATASETS[activeDatasetIndex];
    const revision = gridRevision;
    const isCurrent = () => dataset === DATASETS[activeDatasetIndex] && revision === gridRevision;
    try {
      const response = await fetch("/api/data/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildDatasetPayload(false))
      });
      const payload = await response.json();
      if (!isCurrent()) return false;
      if (!response.ok || payload.success === false) {
        const message = errorMessage(payload.error) || errorMessage(payload.detail) || "Data validation failed.";
        setValidationMessage(message, true);
        Logger.log("ERROR", "VALIDATION", message);
        return false;
      }

      const warningText = Array.isArray(payload.warnings) && payload.warnings.length
        ? ` Validated with ${payload.warnings.length} warning(s).`
        : " Data is valid.";
      setValidationMessage(`Validation complete.${warningText}`);
      (payload.warnings || []).forEach((warning) => Logger.log("WARN", "VALIDATION", errorMessage(warning)));
      Logger.log("OK", "VALIDATION", `Validated ${APP_STATE.rows.length} rows and ${APP_STATE.columns.length} columns.`);
      return true;
    } catch (err) {
      if (!isCurrent()) return false;
      setValidationMessage(`Validation service unavailable: ${err.message}`, true);
      Logger.log("ERROR", "VALIDATION", err.message);
      return false;
    }
  }

  async function commitDataframe() {
    if (APP_STATE.columns.length === 0 || APP_STATE.committed) return;

    const dataset = DATASETS[activeDatasetIndex];
    const revision = gridRevision;
    const isCurrent = () => dataset === DATASETS[activeDatasetIndex] && revision === gridRevision;
    const isValid = await validateDatasetOnServer();
    if (!isValid || !isCurrent()) return;

    try {
      const response = await fetch("/api/data/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildDatasetPayload(true))
      });
      const payload = await response.json();
      if (!isCurrent()) return;
      if (!response.ok || payload.success === false) {
        const message = errorMessage(payload.error) || errorMessage(payload.detail) || "Data confirmation failed.";
        setValidationMessage(message, true);
        Logger.log("ERROR", "COMMIT", message);
        return;
      }

      APP_STATE.committed = true;
      syncActiveDataset();
      renderDataGrid();

      const emptyState = document.getElementById("plot-empty-state");
      if (emptyState) {
        emptyState.textContent = "";
        const banner = document.createElement("div");
        banner.className = "plot-ready-banner";

        const h2 = document.createElement("h2");
        h2.textContent = "Everything is ready for plotting!";

        const p = document.createElement("p");
        p.textContent = `Dataset '${APP_STATE.datasetName}' (${APP_STATE.rows.length} samples) is confirmed and ready for plotting.`;

        banner.append(h2, p);
        emptyState.appendChild(banner);
      }

      const dot = document.getElementById("plot-ready-dot");
      if (dot) dot.style.backgroundColor = "#10b981";

      setValidationMessage("Data confirmed and registered for plotting.");
      Logger.log("OK", "COMMIT", `Dataset '${APP_STATE.datasetName}' confirmed and sent to backend.`);
      triggerAutoSnapshot();
    } catch (err) {
      if (!isCurrent()) return;
      setValidationMessage(`Confirmation service unavailable: ${err.message}`, true);
      Logger.log("ERROR", "COMMIT", err.message);
    }
  }

  function editDataframe() {
    if (APP_STATE.columns.length === 0) return;
    APP_STATE.committed = false;
    syncActiveDataset();
    renderDataGrid();
    setValidationMessage("Edit mode enabled. Confirm the data again when finished.");
    Logger.log("INFO", "EDIT", "Dataset unlocked for editing.");
    triggerAutoSnapshot();
  }

  /* ========================================================================
     7. File Upload & .nest Crash-Recovery Persistence
     ======================================================================== */
  let hiddenFileInput = null;

  function getOrCreateFileInput() {
    if (hiddenFileInput) return hiddenFileInput;

    hiddenFileInput = document.createElement("input");
    hiddenFileInput.type = "file";
    hiddenFileInput.accept = ".csv,.tsv,.txt,.psv,.dat,.xlsx,.xls,.xlsm,.ods,.pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff,.bmp,.clutch";
    hiddenFileInput.style.display = "none";
    document.body.appendChild(hiddenFileInput);

    hiddenFileInput.addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      await uploadFileToServer(file);
      hiddenFileInput.value = "";
    });

    return hiddenFileInput;
  }

  function openPasteDialog() {
    if (document.getElementById("paste-data-dialog")) return;

    const overlay = document.createElement("div");
    overlay.id = "paste-data-dialog";
    overlay.className = "data-input-dialog-backdrop";

    const dialog = document.createElement("section");
    dialog.className = "data-input-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "paste-data-title");

    const title = document.createElement("h2");
    title.id = "paste-data-title";
    title.textContent = "Paste geochemical data";

    const hint = document.createElement("p");
    hint.textContent = "Paste cells copied from Excel, LibreOffice, Google Sheets, or a tab-separated text file.";

    const textarea = document.createElement("textarea");
    textarea.id = "paste-data-textarea";
    textarea.rows = 12;
    textarea.placeholder = "Sample_ID\tSiO2\tMgO\nS-01\t52.1\t7.4";

    const actions = document.createElement("div");
    actions.className = "data-input-dialog-actions";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "Cancel";
    const load = document.createElement("button");
    load.type = "button";
    load.className = "btn-primary";
    load.textContent = "Load pasted data";
    actions.append(cancel, load);
    dialog.append(title, hint, textarea, actions);
    overlay.appendChild(dialog);
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    cancel.addEventListener("click", close);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) close();
    });
    dialog.addEventListener("keydown", (event) => {
      if (event.key === "Escape") close();
    });
    load.addEventListener("click", async () => {
      const text = textarea.value.trim();
      if (!text) return;
      close();
      const pastedFile = new File([text], "pasted-data.tsv", { type: "text/tab-separated-values" });
      await uploadFileToServer(pastedFile);
    });

    textarea.focus();
  }

  // FastAPI `detail`/`error` may be a string, an array of validation objects, or an object.
  function errorMessage(value) {
    if (value === null || value === undefined) return "";
    if (typeof value === "string") return value;
    if (Array.isArray(value)) return value.map((v) => (v && v.msg) || JSON.stringify(v)).join("; ");
    try {
      return JSON.stringify(value);
    } catch (_err) {
      return String(value);
    }
  }

  function chooseImportLayout(filename, tableCount, signal) {
    const dialog = document.getElementById("import-layout-dialog");
    const form = dialog.querySelector("form");
    form.reset();
    document.getElementById("import-layout-summary").textContent = `Found ${tableCount} tables in “${filename}”.`;
    dialog.showModal();
    return new Promise(resolve => {
      const listeners = new AbortController();
      const options = {signal: listeners.signal};
      const finish = layout => {
        listeners.abort();
        dialog.close();
        resolve(layout);
      };
      form.addEventListener("submit", event => {
        event.preventDefault();
        finish(form.elements.layout.value);
      }, options);
      form.elements.cancel.addEventListener("click", () => finish(null), options);
      dialog.addEventListener("cancel", event => {
        event.preventDefault();
        finish(null);
      }, options);
      signal.addEventListener("abort", () => finish(null), options);
    });
  }

  async function chooseTextImportOptions(file, signal) {
    const dialog = document.getElementById("text-import-dialog");
    const form = dialog.querySelector("form");
    const status = document.getElementById("text-import-status");
    const rows = document.getElementById("text-import-rows");
    document.getElementById("text-import-name").textContent = file.name;
    form.reset();
    dialog.showModal();
    return new Promise(resolve => {
      const listeners = new AbortController();
      const options = {signal: listeners.signal};
      let revision = 0;
      let ready = false;
      const finish = result => {
        listeners.abort();
        dialog.close();
        resolve(result);
      };
      const updatePreview = async (automatic = false) => {
        const current = ++revision;
        ready = false;
        form.querySelector('[type="submit"]').disabled = true;
        status.textContent = "Loading preview…";
        const data = new FormData();
        data.append("file", file);
        data.append("preview", "true");
        if (!automatic) {
          data.append("delimiter", form.elements.delimiter.value);
          data.append("encoding", form.elements.encoding.value);
        }
        try {
          const response = await fetch("/api/data/import", {method: "POST", body: data, signal});
          const result = await response.json();
          if (current !== revision || listeners.signal.aborted) return;
          if (!response.ok || !result.success) throw new Error(errorMessage(result.error) || errorMessage(result.detail) || "Preview failed.");
          form.elements.delimiter.value = result.delimiter;
          form.elements.encoding.value = result.encoding === "utf-8" ? "utf-8-sig" : result.encoding;
          rows.textContent = "";
          result.rows.forEach(values => {
            const row = document.createElement("tr");
            values.forEach(value => {
              const cell = document.createElement("td");
              cell.textContent = String(value ?? "");
              row.appendChild(cell);
            });
            rows.appendChild(row);
          });
          status.textContent = `Preview: first ${result.rows.length} rows. Check the settings before importing.` +
            (["cp1252", "cp1256", "latin-1"].includes(result.encoding) ? " Legacy encodings can be ambiguous; check special characters and change the encoding if needed." : "");
          ready = true;
          form.querySelector('[type="submit"]').disabled = false;
        } catch (error) {
          if (current !== revision || listeners.signal.aborted) return;
          rows.textContent = "";
          status.textContent = `Preview failed: ${error.message}. Try another setting.`;
        }
      };
      form.addEventListener("change", () => updatePreview(), options);
      form.addEventListener("submit", event => {
        event.preventDefault();
        if (ready) finish({delimiter: form.elements.delimiter.value, encoding: form.elements.encoding.value});
      }, options);
      form.elements.cancel.addEventListener("click", () => finish(null), options);
      dialog.addEventListener("cancel", event => { event.preventDefault(); finish(null); }, options);
      signal.addEventListener("abort", () => finish(null), options);
      updatePreview(true);
    });
  }

  async function uploadFileToServer(file) {
    if (APP_STATE.activeUploadController) {
      APP_STATE.activeUploadController.abort();
    }
    const controller = new AbortController();
    APP_STATE.activeUploadController = controller;

    Logger.log("INFO", "IMPORT", `Uploading file '${file.name}' (${(file.size / 1024).toFixed(1)} KB)...`);

    try {
      const textOptions = /\.(csv|tsv|txt|psv|dat)$/i.test(file.name)
        ? await chooseTextImportOptions(file, controller.signal) : null;
      if (controller.signal.aborted || (/\.(csv|tsv|txt|psv|dat)$/i.test(file.name) && !textOptions)) return;
      const formData = new FormData();
      formData.append("file", file);
      if (textOptions) {
        formData.append("delimiter", textOptions.delimiter);
        formData.append("encoding", textOptions.encoding);
      }
      const response = await fetch("/api/data/import", {
        method: "POST",
        body: formData,
        signal: controller.signal
      });

      let payload;
      try {
        payload = (await response.json()) ?? {};
      } catch (_err) {
        payload = { success: false, error: `Server returned a non-JSON response (HTTP ${response.status}).` };
      }

      if (controller.signal.aborted) return;
      if (!response.ok || payload.success === false) {
        const errMsg = errorMessage(payload.error) || errorMessage(payload.detail) || "File import failed.";
        Logger.log("ERROR", "IMPORT", errMsg);
        if (payload.info) Logger.log("INFO", "IMPORT", errorMessage(payload.info));
        switchWorkspaceView("logs");
        return;
      }

      if (Array.isArray(payload.warnings)) {
        payload.warnings.forEach((w) => Logger.log("WARN", "READER", errorMessage(w)));
      }

      const isProject = payload.file_kind === "clutch";
      if (isProject && Array.isArray(payload.project?.datasets)) {
        const project = payload.project;
        const restoredDatasets = project.datasets.map(saved => {
          if (!saved || !Array.isArray(saved.columns) || !saved.columns.every(column => typeof column === "string") ||
              !Array.isArray(saved.rows) || saved.rows.some(row => !row || typeof row !== "object" || Array.isArray(row))) {
            throw new Error("Invalid dataset in project file.");
          }
          const enriched = enrichWithSymbolAndColor(saved.columns, saved.rows, saved.meta, true);
          const filterState = saved.filterState && typeof saved.filterState === "object" ? {
            search: typeof saved.filterState.search === "string" ? saved.filterState.search : "",
            rules: Array.isArray(saved.filterState.rules) ? saved.filterState.rules.filter(rule => rule && typeof rule === "object") : []
          } : {search: "", rules: []};
          return {...enriched, datasetName: String(saved.datasetName || "Untitled"),
            sourcePages: Array.isArray(saved.sourcePages) ? saved.sourcePages : undefined,
            committed: Boolean(saved.committed), filterState};
        });
        const firstIndex = DATASETS.length;
        DATASETS.push(...restoredDatasets);
        if (restoredDatasets.length) {
          const selected = Number.isInteger(project.active_dataset) && project.active_dataset >= 0 && project.active_dataset < restoredDatasets.length ? project.active_dataset : 0;
          activateDataset(firstIndex + selected);
        }
        Logger.restore(project.logs);
        window.HarkerPlot?.restore(project.plots, restoredDatasets, plotDataProvider, message => Logger.log("ERROR", "HARKER", message), (message, audit) => Logger.log("CALC", "HARKER", message, null, audit));
        Logger.log("OK", "PROJECT", `Restored '${file.name}': ${restoredDatasets.length} sheet(s) and ${project.plots?.items?.length || 0} plot(s).`);
        return;
      }
      const additional = isProject ? [] : payload.metadata?.additional_tables;
      const tables = [payload, ...(additional || [])];
      const layout = tables.length > 1 ? await chooseImportLayout(file.name, tables.length, controller.signal) : "single";
      if (!layout || controller.signal.aborted) return;
      const imported = layout === "merged" ? [ImportTables.merge(tables)]
        : layout === "side-by-side" ? [ImportTables.mergeColumns(tables)] : tables;
      const datasets = imported.map((table, index) => {
        const meta = table.metadata || {};
        const enriched = enrichWithSymbolAndColor(table.columns, table.data, meta.column_meta, isProject || layout === "merged" || layout === "side-by-side");
        const datasetName = layout === "separate" ? `${file.name} · ${meta.source_sheet || `Table ${index + 1}`}`
          : (isProject && meta.dataset_name) || file.name;
        return { ...enriched, datasetName, sourcePages: meta.source_pages, committed: isProject && Boolean(meta.committed) };
      });
      const firstIndex = DATASETS.length;
      for (const dataset of datasets) DATASETS.push(dataset);
      activateDataset(firstIndex);
      if (!APP_STATE.committed) triggerAutoSnapshot();

      Logger.log(
        "OK",
        "IMPORT",
        layout === "merged" || layout === "side-by-side" ? `Combined ${tables.length} tables from '${file.name}' into one sheet (${APP_STATE.rows.length} rows).`
          : layout === "separate" ? `Loaded ${tables.length} tables from '${file.name}' into separate sheets.`
          : `Loaded '${APP_STATE.datasetName}': ${APP_STATE.rows.length} rows, ${APP_STATE.columns.length} columns.`
      );
    } catch (err) {
      if (err.name === "AbortError") {
        Logger.log("INFO", "IMPORT", `Upload of '${file.name}' cancelled.`);
        return;
      }
      Logger.log("ERROR", "NETWORK", `Upload error: ${err.message}`);
      switchWorkspaceView("logs");
    } finally {
      // Only clear the slot if it still belongs to this upload; a newer upload may have replaced it.
      if (APP_STATE.activeUploadController === controller) {
        APP_STATE.activeUploadController = null;
      }
    }
  }

  // Debounced so that rapid edits don't fire many large POSTs out of order.
  function triggerAutoSnapshot() {
    clearTimeout(snapshotTimer);
    snapshotTimer = setTimeout(sendSnapshot, SNAPSHOT_DEBOUNCE_MS);
  }

  async function sendSnapshot() {
    snapshotTimer = null;
    if (APP_STATE.columns.length === 0) return;
    try {
      const response = await fetch("/api/nest/snapshot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dataset_name: APP_STATE.datasetName,
          committed: APP_STATE.committed,
          columns: APP_STATE.columns,
          meta: APP_STATE.meta,
          rows: APP_STATE.rows
        })
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
    } catch (err) {
      Logger.log("WARN", "AUTOSAVE", `Autosnapshot failed: ${err.message}`);
    }
  }

  async function exportClutchProject() {
    const project = buildProjectPayload();
    if (!project.datasets.length && !project.plots.items.length) {
      Logger.log("WARN", "EXPORT", "Cannot save empty project. Load data first.");
      return;
    }

    try {
      const response = await fetch("/api/project/export-clutch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(project)
      });

      if (!response.ok) throw new Error("Failed to export .clutch project");

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const baseName = APP_STATE.datasetName.replace(/\.[a-z\d]+$/i, "");
      a.download = `${baseName || "project"}.clutch`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Some browsers (Safari) need the URL to stay alive a moment after click().
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      Logger.log("INFO", "PROJECT", `Project save requested as '${a.download}'.`);
    } catch (err) {
      Logger.log("ERROR", "PROJECT", err.message);
    }
  }

  function buildProjectPayload() {
    syncActiveDataset();
    const plots = window.HarkerPlot?.serialize(source => {
      const index = DATASETS.indexOf(source);
      return index < 0 ? null : index;
    }) || {active: -1, items: []};
    return {...buildDatasetPayload(), datasets: DATASETS.map(dataset => ({
      datasetName: dataset.datasetName, columns: dataset.columns, rows: dataset.rows, meta: dataset.meta,
      committed: dataset.committed, sourcePages: dataset.sourcePages, filterState: dataset.filterState
    })), active_dataset: activeDatasetIndex, plots, logs: Logger.entries.slice()};
  }

  function plotDataProvider(sourceDataset) {
    return () => {
      const dataset = DATASETS[activeDatasetIndex];
      const revision = gridRevision;
      const rowIndices = [...visibleRowIndices];
      const isCurrent = () => Boolean(sourceDataset) && dataset === sourceDataset && dataset === DATASETS[activeDatasetIndex] && revision === gridRevision;
      return {columns: APP_STATE.columns, rows: visibleRowIndices.map(index => APP_STATE.rows[index]), rowIndices, totalRows: APP_STATE.rows.length,
        name: APP_STATE.datasetName, sourceActive: Boolean(sourceDataset) && dataset === sourceDataset,
        committed: APP_STATE.committed,
        isCurrent,
        selectSamples: indices => {
          if (!isCurrent()) return false;
          resetGridSelection();
          for (const index of new Set(indices)) {
            const row = rowIndices[index];
            if (row === undefined) continue;
            for (const column of APP_STATE.columns) selectedCells.add(`${row}:${column}`);
            gridSelection.headers.add(row);
          }
          gridSelection.headerKind = "row";
          paintGridSelection();
          return true;
        }};
    };
  }

  /* ========================================================================
     8. Central Action Dispatcher (Handles BOTH Header & Workspace Buttons)
     ======================================================================== */
  function resetWorkspace({ cancelImport = true } = {}) {
    if (cancelImport && APP_STATE.activeUploadController) {
      APP_STATE.activeUploadController.abort();
      APP_STATE.activeUploadController = null;
    }

    APP_STATE.datasetName = "Untitled";
    APP_STATE.columns = [];
    APP_STATE.rows = [];
    APP_STATE.meta = {};
    APP_STATE.committed = false;
    DATASETS.length = 0;
    activeDatasetIndex = -1;
    resetGridSelection();
    gridSearchTerm = "";
    clearTimeout(snapshotTimer);
    snapshotTimer = null;
    if (hiddenFileInput) hiddenFileInput.value = "";

    resetPlotReadiness();
    switchWorkspaceView("sheet");
    renderDataGrid();
    renderDatasetTabs();
    updateWorkspaceMetaUI();
    setValidationMessage("Sheet cleared.");
    Logger.log("INFO", "WORKSPACE", "Workspace reset to clean state.");
  }

  function dispatchAppAction(action, triggerEl) {
    if (!action) return;

    if (window.HarkerPlot?.supports(action)) {
      switchWorkspaceView("plot");
      document.getElementById("plot-edit-message").hidden = true;
      const sourceDataset = DATASETS[activeDatasetIndex];
      window.HarkerPlot.open(action, plotDataProvider(sourceDataset), message => Logger.log("ERROR", "HARKER", message), sourceDataset, (message, audit) => Logger.log("CALC", "HARKER", message, null, audit));
      return;
    }

    switch (action) {
      case "edit:plot-data":
      case "edit:plot-settings":
      case "edit:plot-style":
      case "edit:plot-title":
      case "edit:plot-x-axis":
      case "edit:plot-y-axes":
      case "edit:plot-legend":
      case "edit:plot-samples":
      case "edit:plot-export": {
        switchWorkspaceView("plot");
        if (action === "edit:plot-export") { window.PlotEditor.openExport(); break; }
        if (action === "edit:plot-samples") {
          if (document.getElementById("harker-settings")?.hidden) { window.PlotEditor.open(); break; }
          window.PlotEditor.close();
          document.querySelector('[data-action="canvas:tool-lasso"]')?.click();
          document.getElementById("harker-status").textContent = "Click a sample or draw around samples, then choose a column in the toolbar to label them.";
          break;
        }
        window.PlotEditor.open(action === "edit:plot-settings" ? null : action.slice("edit:plot-".length));
        break;
      }
      case "export:active-plot-dialog": {
        window.PlotEditor.openExport();
        break;
      }
      case "stage:switch-view": {
        const targetView = (triggerEl && triggerEl.dataset && triggerEl.dataset.targetView) || "sheet";
        switchWorkspaceView(targetView);
        break;
      }

      case "file:import-data":
      case "file:open-project": {
        const input = getOrCreateFileInput();
        input.click();
        break;
      }

      case "file:paste-clipboard": {
        openPasteDialog();
        break;
      }

      case "file:save-project":
      case "file:save-project-as": {
        exportClutchProject();
        break;
      }

      case "file:new-workspace":
      case "sheet:clear-all": {
        resetWorkspace();
        break;
      }

      case "sheet:transpose": {
        transposeDataGrid();
        break;
      }

      case "sheet:selection-table": {
        openSelectionTableDialog();
        break;
      }

      case "sheet:reverse-columns": {
        reverseColumnsOrder();
        break;
      }

      case "sheet:add-symbol": {
        addStyleColumn("symbol");
        break;
      }

      case "sheet:estimate-iron": {
        openIronEstimateDialog();
        break;
      }

      case "sheet:add-color": {
        addStyleColumn("color");
        break;
      }

      case "sheet:add-legend": {
        addGridColumn("Legend");
        break;
      }

      case "sheet:commit-data": {
        commitDataframe();
        break;
      }

      case "sheet:validate": {
        validateDatasetOnServer();
        break;
      }

      case "sheet:edit": {
        editDataframe();
        break;
      }

      case "edit:undo":
      case "edit:redo": {
        switchWorkspaceView("sheet");
        replayGridChange(action.slice(5));
        break;
      }

      case "sheet:add-row": {
        if (APP_STATE.committed || APP_STATE.columns.length === 0) break;
        const emptyRow = {};
        APP_STATE.columns.forEach((c) => {
          emptyRow[c] = isSymbolCol(c) ? DEFAULT_SYMBOLS[0] : isColorCol(c) ? DEFAULT_PALETTE[0] : null;
        });
        changeGridStructure({ rows: [...APP_STATE.rows, emptyRow] }, "add row");
        Logger.log("INFO", "EDIT", `Added new row #${APP_STATE.rows.length}.`);
        break;
      }

      case "logs:clear": {
        Logger.clear();
        break;
      }

      default: {
        Logger.log("INFO", "ACTION", `Triggered action '${action}'.`);
        break;
      }
    }
  }

  /* ========================================================================
     9. Bootstrap & Event Listeners
     ======================================================================== */
  function clearGridCells(keys, label) {
    changeGridCells(Array.from(keys, key => [...SheetEdits.position(key), null]), label);
  }

  function deleteGridStructure(kind, names) {
    if (APP_STATE.committed || !names.size) return;
    if (kind === "row") {
      changeGridStructure({rows: APP_STATE.rows.filter((_, index) => !names.has(index))}, "delete rows");
      return;
    }
    const dimensions = gridDimensions.get(DATASETS[activeDatasetIndex]);
    const rows = APP_STATE.rows.map(row => {
      const next = Object.fromEntries(Object.entries(row).filter(([name]) => !names.has(name)));
      const height = dimensions?.rows.get(row);
      if (height !== undefined) dimensions.rows.set(next, height);
      return next;
    });
    changeGridStructure({
      columns: APP_STATE.columns.filter(name => !names.has(name)),
      meta: Object.fromEntries(Object.entries(APP_STATE.meta).filter(([name]) => !names.has(name))),
      rows
    }, "delete columns");
  }

  function deleteSelectedHeaders(kind) {
    const counts = new Map();
    for (const key of selectedCells) {
      const [row, column] = SheetEdits.position(key);
      const name = kind === "row" ? row : column;
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    const required = kind === "row" ? APP_STATE.columns.length : visibleRowIndices.length;
    if (!required) return;
    deleteGridStructure(kind, new Set([...counts].filter(([name, count]) => gridSelection.headerKind === kind && gridSelection.headers.has(name) && count === required).map(([name]) => name)));
  }

  function openGridMenu(event) {
    const cell = event.target.closest("td[data-cell-key]");
    const header = event.target.closest("th[data-column-name]");
    const rowHeader = event.target.closest("td.df-cell-index");
    if ((!cell && !header && !rowHeader) || cell?.isContentEditable || event.target.closest(".grid-resize-handle")) return;
    event.preventDefault();
    const table = document.getElementById("geochem-dataframe");
    table.focus({preventScroll: true});
    if (header) {
      const selected = visibleRowIndices.length > 0 && visibleRowIndices.every(row => selectedCells.has(`${row}:${header.dataset.columnName}`));
      if (!selected) selectGridTarget(gridTarget(header));
    } else if (rowHeader) {
      const rowIndex = Number(rowHeader.parentElement.dataset.rowIndex);
      if (!APP_STATE.columns.some(column => selectedCells.has(`${rowIndex}:${column}`))) selectGridTarget(gridTarget(rowHeader));
    } else if (!selectedCells.has(cell.dataset.cellKey)) selectGridTarget(gridTarget(cell));

    document.querySelector(".grid-context-menu")?.remove();
    const menu = document.createElement("div");
    menu.className = "grid-context-menu";
    menu.style.left = `${event.clientX}px`;
    menu.style.top = `${event.clientY}px`;
    const dataset = DATASETS[activeDatasetIndex];
    const revision = gridRevision;
    const keys = new Set(selectedCells);
    const visible = visibleRowIndices;
    const rows = new Set(Array.from(keys, key => SheetEdits.position(key)[0]));
    const columns = new Set(Array.from(keys, key => SheetEdits.position(key)[1]));
    if (header && !columns.size) columns.add(header.dataset.columnName);
    const canChange = () => !APP_STATE.committed && DATASETS[activeDatasetIndex] === dataset && gridRevision === revision;
    const commands = [["selection-table", "New table from selection"], ...(header
      ? [["delete-columns", columns.size > 1 ? "Delete columns" : "Delete column"]]
      : [["copy", "Copy"], ["cut", "Cut"], ["paste", "Paste"], ["clear", "Clear cell contents"], ["delete", rows.size > 1 ? "Delete rows" : "Delete row"]])];
    for (const [command, label] of commands) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.disabled = command !== "copy" && command !== "selection-table" && APP_STATE.committed;
      button.addEventListener("click", async () => {
        menu.remove();
        table.focus({preventScroll: true});
        if (DATASETS[activeDatasetIndex] !== dataset || gridRevision !== revision || (command !== "copy" && command !== "selection-table" && !canChange())) return;
        try {
          if (command === "selection-table") {
            openSelectionTableDialog(keys, visible);
          } else if (command === "copy" || command === "cut") {
            await navigator.clipboard.writeText(SheetEdits.toTSV(APP_STATE, keys, visible));
            if (command === "cut" && canChange()) clearGridCells(keys, "cut cells");
          } else if (command === "paste") {
            const text = await navigator.clipboard.readText();
            if (canChange()) changeGridCells(SheetEdits.pasteValues(APP_STATE, keys, visible, text), "paste cells");
          } else if (command === "clear") {
            clearGridCells(keys, "clear cells");
          } else if (command === "delete-columns") {
            deleteGridStructure("column", columns);
          } else {
            deleteGridStructure("row", rows);
          }
        } catch (err) {
          Logger.log("WARN", "CLIPBOARD", "Clipboard access failed. Try the keyboard shortcut.");
          setValidationMessage("Clipboard access failed. Use the keyboard shortcut instead.", true);
        }
      });
      menu.appendChild(button);
    }
    document.body.appendChild(menu);
    document.addEventListener("click", () => menu.remove(), {once: true});
  }

  function bindSheetCommands() {
    const grid = document.getElementById("datagrid-scroll-viewport");
    if (!grid) return;
    grid.addEventListener("scroll", () => {
      if (gridScrollFrame !== null) return;
      gridScrollFrame = requestAnimationFrame(() => {
        gridScrollFrame = null;
        renderGridWindow?.();
      });
    });
    const isTextEditor = target => target?.isContentEditable || target?.closest?.("textarea,input:not([type=color]),dialog,[role=dialog]");
    grid.addEventListener("contextmenu", openGridMenu);

    // The browser's clipboard events cover Ctrl/Cmd+C/X/V without requesting
    // asynchronous clipboard permission or clearing anything before a cut succeeds.
    for (const command of ["copy", "cut", "paste"]) document.addEventListener(command, event => {
      // A non-editable sheet may receive clipboard events targeted at the body.
      // Check focus as well, but leave other editors' native clipboard intact.
      const focus = document.activeElement;
      if (!grid.contains(focus) || !selectedCells.size || !event.clipboardData || isTextEditor(focus) || isTextEditor(event.target)) return;
      if (command !== "copy" && APP_STATE.committed) return;
      if (command === "paste") {
        if (!Array.from(event.clipboardData.types).includes("text/plain")) return;
        event.preventDefault();
        changeGridCells(SheetEdits.pasteValues(APP_STATE, selectedCells, visibleRowIndices, event.clipboardData.getData("text/plain")), "paste cells");
      } else {
        event.clipboardData.setData("text/plain", SheetEdits.toTSV(APP_STATE, selectedCells, visibleRowIndices));
        event.preventDefault();
        if (command === "cut") clearGridCells(selectedCells, "cut cells");
      }
    });

    document.addEventListener("keydown", event => {
      if (event.defaultPrevented || event.isComposing || event.altKey || isTextEditor(event.target) || document.getElementById("viewport-sheet")?.hidden) return;
      const accelerator = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const shortcut = key === "z" || key === "y" ? key : {KeyZ: "z", KeyY: "y"}[event.code];
      if (accelerator && shortcut) {
        event.preventDefault();
        const redo = shortcut === "y" || event.shiftKey;
        replayGridChange(redo ? "redo" : "undo");
      } else if (!accelerator && !APP_STATE.committed && grid.contains(event.target) && selectedCells.size && (key === "delete" || key === "backspace")) {
        event.preventDefault();
        const kind = gridSelection.lead?.kind;
        if (key === "delete" && (kind === "row" || kind === "column")) deleteSelectedHeaders(kind);
        else clearGridCells(selectedCells, "clear cells");
      }
    });
  }

  function initAppCore() {
    window.PlotEditor?.init();
    const table = document.getElementById("geochem-dataframe");
    if (table) bindGridSelection(table);
    const plotEmpty = document.getElementById("plot-empty-state");
    if (plotEmpty) plotPlaceholderHTML = plotEmpty.innerHTML;

    // A CustomEvent dispatched inside the document can reach both document and window
    // listeners; mark it so the same action is never dispatched twice.
    const handleAction = (e) => {
      if (e.__geocodileHandled) return;
      e.__geocodileHandled = true;
      if (e.detail && e.detail.action) {
        dispatchAppAction(e.detail.action, e.detail.source || e.detail.trigger || null);
      }
    };

    window.addEventListener("geocodile:action", handleAction);
    document.addEventListener("geocodile:action", handleAction);
    window.addEventListener("app:action", handleAction);

    document.addEventListener("click", (e) => {
      if (!(e.target instanceof Element)) return;
      const actionEl = e.target.closest("[data-action]");
      if (!actionEl) return;

      // header.js already dispatches 'geocodile:action' for #main-menu.
      if (actionEl.closest("#main-menu")) return;
      // Handled by ThemeToggle.js.
      if (actionEl.dataset.action === "theme:toggle") return;

      e.preventDefault();
      dispatchAppAction(actionEl.dataset.action, actionEl);
    });

    const searchInput = document.getElementById("inp-grid-search");
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          gridSearchTerm = searchInput.value.trim().toLowerCase();
          renderDataGrid();
        }, 200);
      });
    }

    const advancedPanel = document.getElementById("advanced-filter-panel");
    const rulesBox = document.getElementById("advanced-filter-rules");
    const renderFilterRules = refreshFilterRules = () => {
      if (!rulesBox) return;
      rulesBox.textContent = "";
      advancedFilters.forEach((rule, index) => {
        const row = document.createElement("div");
        row.className = "advanced-filter-rule";
        const col = document.createElement("select");
        APP_STATE.columns.forEach((name) => col.add(new Option(name, name)));
        col.value = rule.column;
        const op = document.createElement("select");
        [">=", "<=", "=", "!=", ">", "<"].forEach((value) => op.add(new Option(value, value)));
        op.value = rule.operator;
        const value = document.createElement("input");
        value.value = rule.value;
        value.placeholder = "value";
        [col, op, value].forEach((control) => control.addEventListener("input", () => { rule.column = col.value; rule.operator = op.value; rule.value = value.value; }));
        row.append(col, op, value);
        rulesBox.appendChild(row);
      });
    };
    document.getElementById("btn-advanced-filter")?.addEventListener("click", () => { advancedPanel.hidden = false; if (!advancedFilters.length) advancedFilters.push({ column: APP_STATE.columns[0] || "", operator: ">=", value: "" }); renderFilterRules(); });
    document.getElementById("btn-close-advanced-filter")?.addEventListener("click", () => { advancedPanel.hidden = true; });
    document.getElementById("btn-add-filter-rule")?.addEventListener("click", () => { advancedFilters.push({ column: APP_STATE.columns[0] || "", operator: ">=", value: "" }); renderFilterRules(); });
    document.getElementById("btn-apply-filter")?.addEventListener("click", () => { renderDataGrid(); Logger.log("INFO", "FILTER", `Applied ${advancedFilters.length} advanced filter condition(s).`); });
    document.getElementById("btn-clear-filter")?.addEventListener("click", () => { advancedFilters = []; gridSearchTerm = ""; if (searchInput) searchInput.value = ""; renderDataGrid(); if (advancedPanel) advancedPanel.hidden = true; });

    bindSheetCommands();
    updateWorkspaceMetaUI();

    Logger.log("OK", "CORE", "GeoCodile Phase 1 Action Dispatcher & DataGrid initialized.");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAppCore);
  } else {
    initAppCore();
  }
})();
