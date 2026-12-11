(function (root) {
  "use strict";

  const factor = 2 * 71.844 / 159.687;
  const definitions = {
    volcanic: {formula: "Ox = 0.93 - 0.0042 SiO2 - 0.022 (Na2O + K2O)", reference: "Le Maitre (1976), pp. 188–189, DOI 10.1007/BF00399603", guidance: "For volcanic rocks: an empirical relation estimates the FeO / (FeO + Fe2O3) weight ratio from SiO2, Na2O and K2O (wt.%). Use when these inputs are available and a volcanic-rock estimate is appropriate. It represents an average trend, not the sample's measured oxidation state."},
    plutonic: {formula: "Ox = 0.88 - 0.0016 SiO2 - 0.027 (Na2O + K2O)", reference: "Le Maitre (1976), pp. 188–189, DOI 10.1007/BF00399603", guidance: "For plutonic rocks: an empirical relation estimates the FeO / (FeO + Fe2O3) weight ratio from SiO2, Na2O and K2O (wt.%). Use when these inputs are available and a plutonic-rock estimate is appropriate. It represents an average trend, not the sample's measured oxidation state."},
    ratio: {formula: "r = Fe2O3 / FeO (oxide weight ratio)", reference: "User-specified weight ratio; Middlemost (1989), DOI 10.1016/0009-2541(89)90011-9, discusses standardized ratios for volcanic rocks.", guidance: "Applies the same Fe2O3 / FeO oxide weight ratio you enter to every row. Use when a justified ratio is available from a suitable reference or independent information. The ratio is an assumption, not a measurement; assess its suitability for your samples."}
  };

  function numeric(value, label) {
    if (value === null || value === undefined || typeof value === "boolean" || (typeof value === "string" && !value.trim())) throw new Error(`Missing ${label}.`);
    if (typeof value !== "number" && (typeof value !== "string" || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()))) throw new Error(`Invalid ${label}; use a nonnegative numerical value.`);
    const result = Number(value);
    if (!Number.isFinite(result) || result < 0) throw new Error(`Invalid ${label}; use a nonnegative numerical value.`);
    return result;
  }

  function estimate(row, options) {
    const definition = definitions[options.method];
    if (!definition || !["FeOT", "Fe2O3T"].includes(options.basis)) throw new Error("Choose a valid method and total-iron basis.");
    const used = {};
    try {
      const total = numeric(row[options.total], "total iron");
      used[options.total] = total;
      const totalAsFeO = options.basis === "FeOT" ? total : total * factor;
      let ox, ratio;
      const warnings = [];
      if (options.method === "ratio") {
        ratio = numeric(options.ratio, "Fe2O3 / FeO ratio");
        ox = 1 / (1 + ratio);
      } else {
        const silica = numeric(row[options.silica], "SiO2");
        const sodium = numeric(row[options.sodium], "Na2O");
        const potassium = numeric(row[options.potassium], "K2O");
        used[options.silica] = silica; used[options.sodium] = sodium; used[options.potassium] = potassium;
        if (silica < 30 || silica > 80) warnings.push("SiO2 is outside 30–80 wt.%; this extrapolates beyond the range discussed for the volcanic regression by Middlemost (1989).");
        ox = options.method === "volcanic" ? 0.93 - 0.0042 * silica - 0.022 * (sodium + potassium)
          : 0.88 - 0.0016 * silica - 0.027 * (sodium + potassium);
        if (!(ox >= 0 && ox <= 1)) throw new Error("Le Maitre predicted a ratio outside 0–1.");
      }
      const denominator = ox + factor * (1 - ox);
      const sum = totalAsFeO / denominator;
      const feo = ox * sum, fe2o3 = (1 - ox) * sum;
      return {feo, fe2o3, ox, total_as_feo: totalAsFeO, input: used, warnings, reason: null};
    } catch (error) {
      return {feo: null, fe2o3: null, input: used, reason: error.message};
    }
  }

  root.IronSpeciation = {estimate, definitions, factor};
})(typeof window === "undefined" ? globalThis : window);
