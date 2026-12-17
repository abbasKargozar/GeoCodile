/* Reversible sheet changes and plain-text spreadsheet clipboard formatting. */
(function () {
  "use strict";

  class History {
    constructor() {
      this.undo = [];
      this.redo = [];
    }

    record(entry) {
      entry.apply(true);
      this.undo.push(entry);
      if (this.undo.length > 100) this.undo.shift();
      this.redo.length = 0;
    }

    replay(direction) {
      const entry = this[direction].pop();
      if (entry) {
        entry.apply(direction === "redo");
        this[direction === "undo" ? "redo" : "undo"].push(entry);
      }
      return entry;
    }
  }

  function position(key) {
    const split = key.indexOf(":");
    return [Number(key.slice(0, split)), key.slice(split + 1)];
  }

  function cellEdit(sheet, values, label) {
    const patches = [];
    for (const [row, col, next] of values) {
      const previous = sheet.rows[row][col];
      if (!Object.is(previous, next)) patches.push([row, col, previous, next]);
    }
    if (!patches.length) return null;
    return { label, apply(forward) {
      for (const [row, col, previous, next] of patches) sheet.rows[row][col] = forward ? next : previous;
    } };
  }

  function structureEdit(sheet, next, label) {
    const previous = Object.fromEntries(Object.keys(next).map(key => [key, sheet[key]]));
    return { label, structural: true, apply(forward) {
      Object.assign(sheet, forward ? next : previous);
    } };
  }

  function renameColumn(sheet, previous, next) {
    if (!next || previous === next || !sheet.columns.includes(previous) ||
        sheet.columns.some(column => column !== previous && column.toLowerCase() === next.toLowerCase())) return null;
    const renameKey = object => Object.fromEntries(Object.entries(object).map(([key, value]) => [key === previous ? next : key, value]));
    return structureEdit(sheet, {
      columns: sheet.columns.map(column => column === previous ? next : column),
      rows: sheet.rows.map(renameKey),
      meta: renameKey(sheet.meta)
    }, `rename ${previous} to ${next}`);
  }

  function dimensionEdit(dimensions, key, previous, next, label) {
    if (Object.is(previous, next)) return null;
    return {label, viewOnly: true, apply(forward) {
      const value = forward ? next : previous;
      if (value === undefined) dimensions.delete(key);
      else dimensions.set(key, value);
    }};
  }

  function reorder(items, from, to) {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= items.length || to >= items.length || from === to) return null;
    const result = [...items];
    const [item] = result.splice(from, 1);
    result.splice(to, 0, item);
    return result;
  }

  function dragScrollSpeed(position, left, right) {
    if (!Number.isFinite(position) || right <= left || position < left || position > right) return 0;
    const edge = Math.min(64, (right - left) / 2);
    if (position < left + edge) return -Math.ceil(20 * (left + edge - position) / edge);
    if (position > right - edge) return Math.ceil(20 * (position - (right - edge)) / edge);
    return 0;
  }

  function parseValue(text, type) {
    if (text === "" || text.toUpperCase() === "NA") return null;
    const numeric = Number(text);
    return type === "<dbl>" && Number.isFinite(numeric) ? numeric : text;
  }

  // Quote embedded tabs, quotes and line breaks the same way desktop sheets do.
  function toTSV(sheet, selected, visibleRows) {
    const rowSet = new Set();
    const colSet = new Set();
    for (const key of selected) {
      const [row, col] = position(key);
      rowSet.add(row);
      colSet.add(col);
    }
    const columns = sheet.columns.filter(col => colSet.has(col));
    return visibleRows.filter(row => rowSet.has(row)).map(row => columns.map(col => {
      if (!selected.has(`${row}:${col}`)) return "";
      const value = String(sheet.rows[row][col] ?? "");
      return /["\t\r\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
    }).join("\t")).join("\n");
  }

  function fromTSV(text) {
    const rows = [];
    let row = [], field = "", quoted = false, atFieldStart = true;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '"' && (quoted || atFieldStart)) {
        if (quoted && text[i + 1] === '"') { field += '"'; i++; }
        else quoted = !quoted;
        atFieldStart = false;
      } else if (!quoted && ch === "\t") {
        row.push(field); field = ""; atFieldStart = true;
      } else if (!quoted && (ch === "\n" || ch === "\r")) {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(field); rows.push(row); row = []; field = ""; atFieldStart = true;
      } else {
        field += ch; atFieldStart = false;
      }
    }
    if (!rows.length || row.length || !atFieldStart) { row.push(field); rows.push(row); }
    return rows;
  }

  function pasteValues(sheet, selected, visibleRows, text) {
    if (!selected.size) return [];
    const matrix = fromTSV(text);
    const cells = Array.from(selected, position);
    const changes = [];
    const add = (row, col, value) => changes.push([row, col, parseValue(value, sheet.meta[col])]);
    if (matrix.length === 1 && matrix[0].length === 1) {
      cells.forEach(([row, col]) => add(row, col, matrix[0][0]));
    } else {
      const rows = new Set(cells.map(([row]) => row));
      const cols = new Set(cells.map(([, col]) => col));
      const rowStart = visibleRows.findIndex(row => rows.has(row));
      const colStart = sheet.columns.findIndex(col => cols.has(col));
      if (rowStart < 0 || colStart < 0) return [];
      matrix.forEach((line, dy) => {
        const row = visibleRows[rowStart + dy];
        if (row === undefined) return;
        line.forEach((value, dx) => {
          const col = sheet.columns[colStart + dx];
          if (col !== undefined) add(row, col, value);
        });
      });
    }
    return changes;
  }

  function selectionTable(sheet, selected, visibleRows) {
    const selectedRows = new Set(), selectedColumns = new Set();
    const rowCounts = new Map(), knownColumns = new Set(sheet.columns);
    const visible = new Set(visibleRows);
    for (const key of selected) {
      const [row, column] = position(key);
      if (!visible.has(row)) continue;
      selectedRows.add(row);
      selectedColumns.add(column);
      if (knownColumns.has(column)) rowCounts.set(row, (rowCounts.get(row) || 0) + 1);
    }
    const columns = selected.size ? sheet.columns.filter(column => selectedColumns.has(column)) : [...sheet.columns];
    const sourceRows = selected.size ? visibleRows.filter(row => selectedRows.has(row)) : [...visibleRows];
    const rows = sourceRows.map(row => {
      const result = {};
      const allSelected = !selected.size || rowCounts.get(row) === columns.length;
      const source = sheet.rows[row];
      for (const column of columns) {
        const value = allSelected || selected.has(`${row}:${column}`) ? source[column] ?? null : null;
        if (column === "__proto__") Object.defineProperty(result, column, {value, enumerable: true, writable: true, configurable: true});
        else result[column] = value;
      }
      return result;
    });
    const meta = Object.fromEntries(columns.filter(column => Object.hasOwn(sheet.meta, column)).map(column => [column, sheet.meta[column]]));
    return {columns, rows, meta, sourceRows};
  }

  function classifyReplacementValue(value) {
    if (value == null) return {kind: "missing"};
    if (typeof value !== "string") return {kind: "other"};
    const text = value.trim();
    if (/^(?:|na|n\/a|nan|null|none)$/i.test(text)) return {kind: "missing"};
    const match = /^\s*(?:<=?|≤)\s*([+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?)\s*$/i.exec(text);
    if (match) return {kind: "censored", limit: Number(match[1].replace(",", "."))};
    if (/^(?:<|<=|≤|bdl|b\.d\.l\.|nd|n\.d\.|dl|<\s*dl|<\s*lod|lod)$/i.test(text)) return {kind: "censored"};
    return {kind: "other"};
  }

  function replacementPreview(sheet, columns, settings) {
    const changes = [], unresolved = [], noNumericValues = [], statistics = Object.create(null);
    for (const column of columns) {
      if (!sheet.columns.includes(column)) continue;
      if ([settings.censored, settings.missing].some(method => method === "mean" || method === "median")) {
        const numbers = sheet.rows.map(row => row[column]).map(value => {
          if (typeof value === "number") return value;
          if (typeof value === "string" && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) return Number(value);
          return NaN;
        }).filter(Number.isFinite).sort((first, second) => first - second);
        if (numbers.length) {
          const middle = Math.floor(numbers.length / 2);
          statistics[column] = {count: numbers.length, mean: numbers.reduce((sum, number) => sum + number / numbers.length, 0),
            median: numbers.length % 2 ? numbers[middle] : numbers[middle - 1] / 2 + numbers[middle] / 2};
        }
      }
      sheet.rows.forEach((row, index) => {
        const value = row[column];
        const classification = classifyReplacementValue(value);
        let next = value;
        if (classification.kind === "censored" && settings.censored !== "keep") {
          if (settings.censored === "missing") next = null;
          else if (settings.censored === "value") next = settings.censoredValue;
          else if (settings.censored === "mean" || settings.censored === "median") {
            if (!statistics[column]) { noNumericValues.push([index, column, value]); return; }
            next = statistics[column][settings.censored];
          }
          else if (settings.censored === "half") {
            const limit = classification.limit === undefined ? settings.limits[column] : classification.limit;
            if (Number.isFinite(limit) && limit > 0) next = limit / 2;
            else { unresolved.push([index, column, value]); return; }
          }
        } else if (classification.kind === "missing") {
          if (settings.missing === "value") next = settings.missingValue;
          else if (settings.missing === "mean" || settings.missing === "median") {
            if (!statistics[column]) { noNumericValues.push([index, column, value]); return; }
            next = statistics[column][settings.missing];
          }
        }
        if (!Object.is(value, next)) changes.push([index, column, next, value]);
      });
    }
    return {changes, unresolved, noNumericValues, statistics};
  }

  window.SheetEdits = { History, position, cellEdit, structureEdit, renameColumn, dimensionEdit, reorder, dragScrollSpeed, parseValue, toTSV, pasteValues, selectionTable, classifyReplacementValue, replacementPreview };
})();
