(function (root) {
  "use strict";

  class SheetOperations {
    constructor(options) {
      this.options = options;
      this.histories = new WeakMap();
    }

    get state() { return this.options.state; }

    history() {
      const dataset = this.options.activeDataset();
      if (!dataset) return null;
      if (!this.histories.has(dataset)) this.histories.set(dataset, new this.options.edits.History());
      return this.histories.get(dataset);
    }

    canReplay(direction) {
      const entry = this.history()?.[direction]?.at(-1);
      return Boolean(entry && (!this.state.committed || entry.viewOnly));
    }

    record(entry, redraw = true) {
      const history = this.history();
      if (!entry || !history || (this.state.committed && !entry.viewOnly)) return false;
      history.record(entry);
      this.options.changed(entry, redraw);
      return true;
    }

    replay(direction) {
      if (!this.canReplay(direction)) return false;
      const entry = this.history().replay(direction);
      this.options.changed(entry, true);
      this.options.replayed(direction, entry);
      return true;
    }

    cells(values, label, redraw = true) {
      if (this.state.committed) return false;
      return this.record(this.options.edits.cellEdit(this.state, values, label), redraw);
    }

    structure(next, label) {
      if (this.state.committed) return false;
      return this.record(this.options.edits.structureEdit(this.state, next, label));
    }

    move(axis, from, to) {
      if (this.state.committed) return false;
      const key = axis === "column" ? "columns" : "rows";
      const reordered = this.options.edits.reorder(this.state[key], from, to);
      return reordered ? this.structure({[key]: reordered}, `move ${axis}`) : false;
    }

    addColumn(name) {
      const sheet = this.state;
      if (sheet.committed || !sheet.columns.length || !name || !(name = name.trim())) return false;
      if (sheet.columns.some(column => column.toLowerCase() === name.toLowerCase())) {
        this.options.duplicateColumn(name);
        return false;
      }
      const dimensions = this.options.dimensions();
      const rows = sheet.rows.map(row => {
        const next = {...row, [name]: null};
        const height = dimensions?.rows.get(row);
        if (height !== undefined) dimensions.rows.set(next, height);
        return next;
      });
      return this.structure({columns: [...sheet.columns, name], meta: {...sheet.meta, [name]: "<chr>"}, rows}, `add ${name} column`);
    }

    renameColumn(previous, name) {
      if (this.state.committed) return false;
      const next = name.trim();
      if (previous === next) return false;
      const entry = this.options.edits.renameColumn(this.state, previous, next);
      if (!entry) { this.options.invalidColumn(next); return false; }
      const dimensions = this.options.dimensions();
      const width = dimensions?.columns.get(previous);
      const apply = entry.apply;
      entry.apply = forward => {
        const sourceRows = this.state.rows;
        apply(forward);
        this.state.rows.forEach((row, index) => {
          const height = dimensions?.rows.get(sourceRows[index]);
          if (height !== undefined) dimensions.rows.set(row, height);
        });
        if (width !== undefined) {
          dimensions.columns.delete(forward ? previous : next);
          dimensions.columns.set(forward ? next : previous, width);
        }
        this.options.renameFilters(forward ? previous : next, forward ? next : previous);
      };
      return this.record(entry);
    }

    deleteStructure(kind, names) {
      const sheet = this.state;
      if (sheet.committed || !names.size) return false;
      if (kind === "row") return this.structure({rows: sheet.rows.filter((_, index) => !names.has(index))}, "delete rows");
      const dimensions = this.options.dimensions();
      const rows = sheet.rows.map(row => {
        const next = Object.fromEntries(Object.entries(row).filter(([name]) => !names.has(name)));
        const height = dimensions?.rows.get(row);
        if (height !== undefined) dimensions.rows.set(next, height);
        return next;
      });
      return this.structure({columns: sheet.columns.filter(name => !names.has(name)),
        meta: Object.fromEntries(Object.entries(sheet.meta).filter(([name]) => !names.has(name))), rows}, "delete columns");
    }

    transpose() {
      const sheet = this.state;
      if (sheet.committed || !sheet.columns.length) return false;
      const columns = ["Attribute", ...sheet.rows.map((_, index) => `Row_${index + 1}`)];
      const rows = sheet.columns.map(column => {
        const row = {Attribute: column};
        sheet.rows.forEach((source, index) => { row[`Row_${index + 1}`] = source[column]; });
        return row;
      });
      const meta = Object.fromEntries(columns.map(column => [column, "<chr>"]));
      return this.structure({columns, rows, meta}, "transpose sheet");
    }

    reverseColumns() {
      if (this.state.committed || this.state.columns.length < 2) return false;
      return this.structure({columns: [...this.state.columns].reverse()}, "reverse columns");
    }

    addRow(valueForColumn) {
      if (this.state.committed || !this.state.columns.length) return false;
      const row = Object.fromEntries(this.state.columns.map(column => [column, valueForColumn(column)]));
      return this.structure({rows: [...this.state.rows, row]}, "add row");
    }

    addStyle(name, kind, styles) {
      const sheet = this.state;
      if (sheet.committed) return false;
      return this.structure({columns: [...sheet.columns, name], meta: {...sheet.meta, [name]: kind},
        rows: sheet.rows.map((row, index) => ({...row, [name]: styles[index % styles.length]}))}, `add ${name} column`);
    }
  }

  root.SheetOperations = SheetOperations;
})(globalThis);
