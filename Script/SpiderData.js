(function (root) {
  "use strict";

  const {standards, defaultStandard, meanStandard, crustElementOxides} = root.SpiderStandards;
  const chemicalSymbols = "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Th U".split(" ");
  const elementColumns = data => {
    const found = {};
    for (const column of data.columns || []) {
      const match = String(column).trim().match(/^([a-z]{1,2}(?:\d?o\d?)?)\s*(?:[_\s]*[([]?\s*(?:ppm|ppb|µg\/g|μg\/g|ug\/g|mg\/kg|ng\/g|wt\.?\s*%|%)\s*[)\]]?)?$/i);
      const symbol = match && (chemicalSymbols.find(item => item.toLowerCase() === match[1].toLowerCase()) || Object.keys(crustElementOxides).find(item => crustElementOxides[item].oxide.toLowerCase() === match[1].toLowerCase()));
      if (symbol) found[symbol] = null;
    }
    return found;
  };
  const meanOrders = {
    ree: Object.keys(standards[defaultStandard].values),
    multi: Object.keys(standards["spider:pm-sun-mcdonough-1989"].values),
    pge: Object.keys(standards["spider:pge-mcdonough-sun-1995"].values)
  };
  const customOrder = [...new Set([...meanOrders.multi, ...meanOrders.pge, ...chemicalSymbols])];
  function meanElements(data, mode = "ree", customElements = null) {
    const available = elementColumns(data);
    const order = mode === "custom" ? customOrder : meanOrders[mode] || meanOrders.ree;
    const selected = customElements === null ? null : new Set(customElements);
    return order.filter(element => Object.hasOwn(available, element) && (mode !== "custom" || !selected || selected.has(element)));
  }
  const elementsFor = standard => standard.diagramLabel ? Object.keys(standard.values) : Object.keys(standards[defaultStandard].values);
  function prepare(data, defaultUnit, standardId = defaultStandard, useSupplement = false, selectedRows = data.selectedRowIndices, elementOptions = {}) {
    let standard = standards[standardId];
    if (!standard) throw new Error("Unknown normalization standard.");
    if (standardId === meanStandard) {
      const elements = meanElements(data, elementOptions.mode, elementOptions.customElements ?? null);
      if (!elements.length) throw new Error(elementOptions.mode === "custom" ? "Choose at least one available custom element." : "No columns match the selected element group.");
      standard = {...standard, ...(elementOptions.referenceMode === "manual" ? {name: "User-defined values", referenceLabel: "user-defined reference"} : {}), values: Object.fromEntries(elements.map(element => [element, null]))};
    }
    const elements = elementsFor(standard);
    const supplemented = Boolean(useSupplement && standard.supplement);
    const reference = {...standard.values, ...(supplemented ? standard.supplement.values : {})};
    const columns = {};
    for (const column of data.columns || []) {
      const match = String(column).trim().match(/^([a-z]{1,2}(?:\d?o\d?)?)\s*(?:[_\s]*[([]?\s*(ppm|ppb|µg\/g|μg\/g|ug\/g|mg\/kg|ng\/g|wt\.?\s*%|%)\s*[)\]]?)?$/i);
      if (!match) continue;
      const symbol = match[1].toLowerCase();
      const element = elements.find(item => item.toLowerCase() === symbol || standard.oxideAxes?.[item]?.element.toLowerCase() === symbol || standard.elementOxides?.[item]?.oxide.toLowerCase() === symbol);
      if (!element) continue;
      const oxide = standard.oxideAxes?.[element], elementOxide = standard.elementOxides?.[element];
      const isOxideColumn = Boolean((oxide && symbol === element.toLowerCase()) || (elementOxide && symbol === elementOxide.oxide.toLowerCase()));
      const candidates = columns[element] || (columns[element] = []);
      if (candidates.some(candidate => candidate.isOxideColumn === Boolean(isOxideColumn))) throw new Error(`Multiple columns match ${element}; retain only one of each element or oxide before plotting.`);
      const unit = (match[2] || (isOxideColumn ? "wt%" : defaultUnit)).toLowerCase().replace(/\s/g, "");
      const ppmFactor = unit === "ppb" || unit === "ng/g" ? 0.001 : unit.includes("%") ? 10000 : 1;
      const candidate = {name: column, factor: oxide ? ppmFactor / (10000 * (isOxideColumn ? 1 : oxide.fraction)) : ppmFactor * (elementOxide && isOxideColumn ? elementOxide.fraction : 1), isOxideColumn};
      if ((oxide && isOxideColumn) || (elementOxide && !isOxideColumn)) candidates.unshift(candidate); else candidates.push(candidate);
    }
    if (!Object.keys(columns).length) throw new Error(`No ${standard.diagramLabel ? "element" : "REE"} columns found. Use names such as La, Ce_ppm or Nd (ppb).`);
    function sourceValue(row, element) {
      let invalid = 0;
      for (const column of columns[element] || []) {
        const raw = row[column.name];
        if (raw === null || raw === undefined || String(raw).trim() === "") continue;
        const value = Number(raw), converted = value * column.factor;
        if (!Number.isFinite(value) || value < 0 || !Number.isFinite(converted) || (value > 0 && converted === 0)) { invalid++; continue; }
        return {value: converted, invalid};
      }
      return {value: null, invalid};
    }
    let invalidReferenceValues = 0;
    if (standardId === meanStandard && elementOptions.referenceMode === "manual") {
      for (const element of elements) {
        const entry = elementOptions.userReference?.[element];
        if (entry?.value === undefined || entry.value === null || String(entry.value).trim() === "") continue;
        const value = Number(entry.value), factors = {ppm: 1, ppb: 0.001, "wt%": 10000};
        if (!Object.hasOwn(factors, entry.unit || "ppm") || !Number.isFinite(value) || value <= 0 || !Number.isFinite(value * factors[entry.unit || "ppm"]) || value * factors[entry.unit || "ppm"] === 0) throw new Error(`Enter a positive finite reference value for ${element} within the supported numerical range.`);
        reference[element] = value * factors[entry.unit || "ppm"];
      }
      if (!elements.some(element => reference[element] > 0)) throw new Error("Enter at least one positive reference value above the diagram.");
      standard.values = reference;
    } else if (standardId === meanStandard) {
      const indices = [...new Set(selectedRows || [])];
      if (!indices.length) throw new Error("Choose one or more reference samples above the diagram.");
      const allRows = data.allRows || data.rows || [];
      const rows = indices.map(index => data.allRows ? allRows[index] : allRows[(data.rowIndices || allRows.map((_, rowIndex) => rowIndex)).indexOf(index)]).filter(Boolean);
      if (rows.length !== indices.length) throw new Error("Some reference samples are no longer available. Select the reference samples again.");
      for (const element of elements) {
        const values = [];
        for (const row of rows) {
          const selected = sourceValue(row, element);
          invalidReferenceValues += selected.invalid;
          if (selected.value !== null) values.push(selected.value);
        }
        if (!values.length) reference[element] = null;
        else {
          let maximum = 0;
          for (const value of values) if (value > maximum) maximum = value;
          if (maximum === 0) reference[element] = 0;
          else {
            let scaledSum = 0;
            for (const value of values) scaledSum += value / maximum;
            reference[element] = maximum * (scaledSum / values.length);
          }
        }
      }
      standard.values = reference;
    }
    const referenceMissing = elements.filter(element => !reference[element]);
    const nameColumn = (data.columns || []).find(column => /^(sample|sample[ _-]?id|name|id)$/i.test(String(column).trim()));
    let skipped = 0;
    const samples = (data.rows || []).map((row, index) => {
      const values = elements.map(element => {
        const candidates = columns[element];
        if (!candidates || !reference[element]) return null;
        const selected = sourceValue(row, element);
        if (selected.value === null) { if (selected.invalid) skipped++; return null; }
        const normalized = selected.value / reference[element];
        if (Number.isFinite(normalized) && normalized > 0) return normalized;
        skipped++;
        return null;
      });
      const label = nameColumn && String(row[nameColumn] ?? "").trim();
      return {name: label || `Sample ${(data.rowIndices || [])[index] + 1 || index + 1}`, values, row: {...row}};
    }).filter(sample => sample.values.some(value => value !== null));
    const valueLabel = standard.diagramLabel ? "element" : "REE";
    if (!samples.length) throw new Error(referenceMissing.length ? `No positive numeric ${valueLabel} values with available reference values. Reference values unavailable for: ${referenceMissing.join(", ")}.` : `No plottable positive numeric ${valueLabel} values are available. Check the input units and numerical range.`);
    return {samples, skipped, invalidReferenceValues, missing: elements.filter(element => !columns[element]), referenceMissing, standardId, supplemented, standard};
  }

  root.SpiderData = {prepare, meanElements, elementsFor};
})(typeof window === "undefined" ? globalThis : window);
