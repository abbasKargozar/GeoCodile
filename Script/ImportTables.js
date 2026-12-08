/* Append imported table rows under their original column names. */
(function () {
  "use strict";

  function merge(tables) {
    const columns = [...new Set(tables.flatMap(table => table.columns))];
    const data = [];
    const pages = new Set();
    const sheets = new Set();
    const types = new Map();

    for (const table of tables) {
      const meta = table.metadata || {};
      for (const page of meta.source_pages || []) pages.add(page);
      if (meta.source_sheet) sheets.add(meta.source_sheet);

      const present = new Set(table.columns);
      for (const name of present) {
        const hint = meta.column_meta && Object.hasOwn(meta.column_meta, name)
          ? meta.column_meta[name] : undefined;
        if (!types.has(name)) types.set(name, hint);
        else if (types.get(name) !== hint) types.set(name, undefined);
      }

      for (const row of table.data) {
        data.push(Object.fromEntries(columns.map(name => [
          name, present.has(name) && Object.hasOwn(row, name) ? row[name] : null
        ])));
      }
    }

    // A table's own header row, sample column or list of additional tables
    // doesn't describe the combined sheet. Keep only shared types and sources.
    const metadata = { row_count: data.length, column_count: columns.length };
    if (pages.size) metadata.source_pages = [...pages];
    if (sheets.size) metadata.sheets = [...sheets];
    const hints = [...types].filter(([, type]) => type != null);
    if (hints.length) metadata.column_meta = Object.fromEntries(hints);
    return { columns, data, metadata };
  }

  function mergeColumns(tables) {
    const rowCount = tables[0]?.data.length || 0;
    if (tables.some(table => table.data.length !== rowCount)) {
      throw new Error("Cannot combine tables side by side: their row counts differ. Check the extracted tables or import them separately.");
    }
    const columns = [];
    const data = Array.from({length: rowCount}, () => ({}));
    const pages = new Set();
    const types = {};
    const used = new Set();
    for (const table of tables) {
      for (const page of table.metadata?.source_pages || []) pages.add(page);
      for (const name of table.columns) {
        let target = name;
        let suffix = 2;
        while (used.has(target)) target = `${name}_${suffix++}`;
        used.add(target);
        columns.push(target);
        const hint = table.metadata?.column_meta;
        if (hint && Object.hasOwn(hint, name)) Object.defineProperty(types, target, {value: hint[name], enumerable: true, configurable: true});
        table.data.forEach((row, index) => {
          Object.defineProperty(data[index], target, {value: Object.hasOwn(row, name) ? row[name] : null, enumerable: true, writable: true, configurable: true});
        });
      }
    }
    const metadata = {row_count: rowCount, column_count: columns.length};
    if (pages.size) metadata.source_pages = [...pages];
    if (Object.keys(types).length) metadata.column_meta = types;
    return {columns, data, metadata};
  }

  window.ImportTables = { merge, mergeColumns };
})();
