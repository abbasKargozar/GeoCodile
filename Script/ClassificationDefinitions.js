(function (root) {
  "use strict";

  const tas = {
    action: "plot:class-tas-lebas1986",
    title: "TAS — Le Bas et al. (1986)",
    tabTitle: "TAS Le Bas (1986)",
    workspaceTitle: "Volcanic TAS",
    ariaLabel: "Total alkali silica diagram, Le Bas et al. 1986",
    reference: "Le Bas et al. (1986), Figures 1–2",
    note: "Le Bas et al. (1986), Figures 1–2. Non-pyroclastic volcanic rocks; interpretation is descriptive. Fresh, unaltered samples are recommended. Some intersection coordinates in the published figure are approximate. Rock names are not assigned automatically. Basanite/tephrite and trachyte/trachydacite require additional normative information.",
    endpoint: "/api/plots/classification/tas/prepare",
    exportName: "tas-le-bas-1986",
    axes: {x: {key: "silica", min: 37, max: 77, ticks: [37, 42, 47, 52, 57, 62, 67, 72, 77], label: "SiO₂ (wt.%)", tooltip: "SiO2"},
      y: {key: "alkalis", min: 0, max: 15, ticks: [0, 3, 6, 9, 12, 15], label: "Na₂O + K₂O (wt.%)", tooltip: "Na2O+K2O", precision: 3}},
    tooltipUnit: "wt.%",
    boundaries: [
      [[41, 0], [41, 7], [52.5, 14]], [[41, 3], [45, 3]],
      [[45, 0], [45, 5], [49.4, 7.3], [53, 9.3], [57.6, 11.7], [61, 13.5]],
      [[45, 9.4], [49.4, 7.3], [52, 5]], [[48.4, 11.5], [53, 9.3], [57, 5.9]],
      [[52.5, 14], [57.6, 11.7], [63, 7]], [[45, 5], [52, 5], [57, 5.9], [63, 7], [69, 8]],
      [[52, 0], [52, 5]], [[57, 0], [57, 5.9]], [[63, 0], [63, 7]], [[69, 13], [69, 8], [74.5, 3]]
    ],
    labels: [
      [38.5, 11.3, "Foidite"], [43, 1.4, "Picrobasalt"], [48.3, 2.2, "Basalt"],
      [54.5, 2, "Basaltic|andesite"], [60, 2, "Andesite"], [66, 3.1, "Dacite"], [73.2, 7, "Rhyolite"],
      [47.5, 5.8, "Trachybasalt"], [52.5, 6.5, "Basaltic|trachyandesite"], [56.8, 8.6, "Trachyandesite"],
      [64, 10.4, "Trachyte / trachydacite"], [43.5, 6.6, "Tephrite / basanite"],
      [48.5, 9.1, "Phonotephrite"], [52.8, 11.7, "Tephriphonolite"], [56.1, 14.2, "Phonolite"]
    ]
  };

  function freeze(value) {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  }

  root.ClassificationDefinitions = Object.freeze({tas: freeze(tas)});
})(typeof window === "undefined" ? globalThis : window);
