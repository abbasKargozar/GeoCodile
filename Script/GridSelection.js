/* Selection coordinates stay tied to dataset rows while ranges follow the view. */
window.GridSelection = class GridSelection {
  constructor() {
    this.cells = new Set();
    this.reset();
  }

  reset() {
    this.cells.clear();
    this.anchor = this.lead = null;
    this.headerKind = null;
    this.headers = new Set();
  }

  setView(rows, columns) {
    this.rows = rows;
    this.columns = columns;
    this.rowPositions = new Map(rows.map((row, i) => [row, i]));
    this.columnPositions = new Map(columns.map((col, i) => [col, i]));
    for (const key of this.cells) {
      const [r, c] = SheetEdits.position(key);
      if (!this.rowPositions.has(r) || !this.columnPositions.has(c)) this.cells.delete(key);
    }
    const visible = t => t && (t.kind === "column" || this.rowPositions.has(t.row)) &&
      (t.kind === "row" || this.columnPositions.has(t.column));
    if (!visible(this.anchor)) this.anchor = null;
    if (!visible(this.lead)) this.lead = null;
    for (const header of this.headers) {
      if (this.headerKind === "row" ? !this.rowPositions.has(header) : !this.columnPositions.has(header)) this.headers.delete(header);
    }
  }

  select(target, {extend = false, additive = false, base = null, headerBase = null} = {}) {
    const previousHeaders = this.headerKind === target.kind ? this.headers : new Set();
    if (!extend || this.anchor?.kind !== target.kind) this.anchor = target;
    this.lead = target;
    const span = (items, a, b) => items.slice(Math.min(a, b), Math.max(a, b) + 1);
    const rows = target.kind === "column" ? this.rows : span(this.rows,
      this.rowPositions.get(this.anchor.row), this.rowPositions.get(target.row));
    const cols = target.kind === "row" ? this.columns : span(this.columns,
      this.columnPositions.get(this.anchor.column), this.columnPositions.get(target.column));
    const key = (r, c) => `${r}:${c}`;
    const remove = additive && !extend && rows.every(r => cols.every(c => this.cells.has(key(r, c))));
    if (!additive || base) this.cells.clear();
    if (base) for (const k of base) this.cells.add(k);
    for (const r of rows) for (const c of cols) {
      if (remove) this.cells.delete(key(r, c));
      else this.cells.add(key(r, c));
    }
    if (target.kind === "cell") {
      this.headerKind = null;
      this.headers = new Set();
    } else {
      const headers = base ? new Set(headerBase || []) : additive ? new Set(previousHeaders) : new Set();
      for (const value of target.kind === "row" ? rows : cols) {
        if (remove) headers.delete(value);
        else headers.add(value);
      }
      this.headerKind = target.kind;
      this.headers = headers;
    }
  }
};
