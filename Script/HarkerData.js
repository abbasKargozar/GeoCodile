(function () {
  "use strict";

  const required = ["SiO2", "TiO2", "Al2O3", "MnO", "MgO", "CaO", "Na2O", "K2O", "P2O5"];
  const iron = ["FeOT", "Fe2O3T", "FeO", "Fe2O3"];
  const major = [...required, ...iron];
  const {token, element, unit, hasConcentrationUnit} = window.ChemicalIdentity;
  const oxide = name => window.ChemicalIdentity.find(name, major);

  function number(value) {
    if (value === null || value === undefined || (typeof value === "string" && !value.trim())) return NaN;
    if (typeof value === "boolean") return Number(value);
    if (typeof value !== "number" && (typeof value !== "string" || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()))) return NaN;
    const result = Number(value);
    return Number.isFinite(result) && result >= 0 ? result : NaN;
  }

  function preparePayload(data, plot, options) {
    let legendColumn = options.legend.group.visible ? options.legend.group.column : null;
    const automaticLegend = legendColumn === "";
    if (automaticLegend) {
      legendColumn = "__geocodile_legend__";
      while (data.columns.includes(legendColumn)) legendColumn += "_";
    }
    const relevant = data.columns.filter(column => oxide(column) || (plot.trace && element(column)) || (plot.index?.name === "larsen" && ["bao", "sro"].includes(token(column))) || (plot.index?.name === "di" && /^\s*(?:qz|or|ab|ne|lc|kp)\s*(?:\(\s*(?:wt\.?\s*)?%\s*\)|(?:wt\.?\s*)?%)?\s*$/i.test(column)) || (plot.index?.name === "cia" && /^\s*CaO[_ ]silicate\s*(?:\(\s*(?:wt\.?\s*)?%\s*\)|(?:wt\.?\s*)?%)?\s*$/i.test(column)) || /^(symbol|colou?r)$/i.test(column.trim()) || column === legendColumn);
    const nameColumn = automaticLegend && data.columns.find(column => /^(sample|sample[ _-]?id|name|id)$/i.test(String(column).trim()));
    if (automaticLegend) relevant.push(legendColumn);
    const rows = data.rows.map((row, index) => {
      const values = Object.fromEntries(relevant.map(column => [column, row[column]]));
      if (automaticLegend) values[legendColumn] = data.rows.length > 24 ? "Samples" : (nameColumn && String(row[nameColumn] ?? "").trim()) || `Sample ${(data.rowIndices || [])[index] + 1 || index + 1}`;
      return values;
    });
    return {columns: relevant, rows, x: options.x, ys: options.ys, index: plot.index?.name, trace: !!plot.trace, basis: options.basis,
      allow_partial_oxides: options.allowPartialOxides, allow_incomplete_rows: options.allowIncompleteRows,
      settings: {...options.settings, legend_column: legendColumn}};
  }

  function prepareMetadata(payload) {
    if (!["raw", "anhydrous"].includes(payload.basis)) return null;
    const {x, ys} = payload;
    let components = [], missing = [];
    if (payload.basis === "anhydrous") {
      const byName = new Map();
      for (const column of payload.columns) {
        const name = oxide(column);
        if (name) byName.set(name, [...(byName.get(name) || []), column]);
      }
      missing = required.filter(name => !byName.has(name));
      const irons = iron.filter(name => byName.has(name));
      if (!irons.length) missing.push("iron oxide");
      if ([...byName.values()].some(columns => columns.length !== 1)) throw new Error("Anhydrous normalization requires one unambiguous column per oxide.");
      const totals = ["FeOT", "Fe2O3T"].filter(name => irons.includes(name));
      if (totals.length > 1 || (totals.length && irons.length > 1)) throw new Error("Ambiguous iron: total iron and other iron columns cannot be normalized together. Keep only the intended iron representation.");
      if (missing.length && !payload.allow_partial_oxides) throw new Error(`Incomplete oxide set. Missing: ${missing.join(", ")}. Enable normalization with available oxides to proceed with an explicitly partial composition.`);
      components = [...required.filter(name => byName.has(name)), ...irons].map(name => byName.get(name)[0]);
      if ([x, ...ys].some(column => !components.includes(column))) throw new Error("Selected axes must belong to the normalization components.");
    }
    const units = {};
    if (payload.trace) {
      if (payload.basis !== "raw") throw new Error("Trace-element diagrams require values as reported.");
      for (const column of [x, ...ys]) {
        const isOxide = !!oxide(column);
        const detectedUnit = unit(column);
        if (detectedUnit && !(isOxide ? ["%", "wt%", "wt.%"] : ["ppm", "ug/g", "µg/g", "mg/kg", "g/t"]).includes(detectedUnit)) throw new Error(`Column '${column}' must be in ${isOxide ? "wt.%" : "ppm"}.`);
        units[column] = isOxide ? "wt.%" : "ppm";
      }
    } else if ((payload.basis === "raw" ? [x, ...ys] : components).some(hasConcentrationUnit)) return null;
    return {components, missing, units};
  }

  function prepareSamples(payload, components, preparedIndex) {
    let incompleteCount = 0;
    const samples = payload.rows.map((row, index) => {
      let values = null;
      if (payload.basis === "anhydrous") {
        const parts = components.map(column => number(row[column]));
        const sum = parts.reduce((total, value) => total + (Number.isFinite(value) ? value : 0), 0);
        const complete = parts.every(Number.isFinite) && sum > 0;
        if (!complete) incompleteCount++;
        const valid = sum > 0 && (complete || payload.allow_incomplete_rows);
        values = Object.fromEntries(components.map((column, componentIndex) => [column, valid ? parts[componentIndex] / sum * 100 : NaN]));
      }
      return {row, normalized: values, x: preparedIndex ? preparedIndex.values[index] : values ? values[payload.x] : number(row[payload.x]), values: payload.ys.map(column => values ? values[column] : number(row[column]))};
    });
    return {samples, incompleteCount};
  }

  window.HarkerData = {oxide, element, number, preparePayload, prepareMetadata, prepareSamples};
})();
