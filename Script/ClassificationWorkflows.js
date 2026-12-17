(function (root) {
  "use strict";

  class ClassificationWorkflow {
    constructor(definition) { this.definition = definition; }
    async prepare() { throw new Error("Classification preparation is not implemented."); }
    render() { throw new Error("Classification rendering is not implemented."); }
    visibleSamples() { throw new Error("Classification sample filtering is not implemented."); }
    summarize() { throw new Error("Classification result summary is not implemented."); }
  }

  class TasWorkflow extends ClassificationWorkflow {
    constructor() {
      super(root.ClassificationDefinitions.tas);
      this.preparingMessage = "Preparing anhydrous oxide data…";
      this.logCategory = "TAS";
    }

    async prepare(data) {
      const response = await fetch(this.definition.endpoint, {method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({columns: data.columns, rows: data.rows, row_indices: data.rowIndices})});
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Normalization failed.");
      return {...result, samples: result.samples.map(sample => ({...sample, row: data.rows[sample.index] || {}}))};
    }

    render(result, title, settings) { return root.ClassificationSVG.chart(result, this.definition, title, settings); }
    visibleSamples(result) { return root.ClassificationSVG.visibleSamples(result, this.definition); }

    summarize(result, data) {
      const outside = result.samples.length - this.visibleSamples(result).length;
      const omitted = result.rows.length - result.samples.length;
      return {status: `${result.samples.length - outside} sample(s) shown; ${outside} outside the displayed axes; ${omitted} omitted. Oxides normalized to 100 wt.% excluding H2O and CO2.`,
        logs: [{level: "CALC", message: `Normalized ${result.samples.length} of ${result.rows.length} visible samples for TAS; ${omitted} omitted. Open the data snapshot for the table and export.`,
          audit: {...result.audit, dataset: data.name, scope: "visible rows", table: {columns: result.columns, rows: result.rows}}},
        ...result.warnings.map(message => ({level: "WARN", message}))]};
    }
  }

  const workflows = new Map();
  function register(workflow) {
    const definition = workflow?.definition;
    if (!definition || typeof definition.action !== "string" || !definition.action ||
        ["workspaceTitle", "tabTitle", "note", "exportName"].some(key => typeof definition[key] !== "string") ||
        typeof workflow.preparingMessage !== "string" || typeof workflow.logCategory !== "string" ||
        ["prepare", "render", "visibleSamples", "summarize"].some(key => typeof workflow[key] !== "function" || workflow[key] === ClassificationWorkflow.prototype[key])) {
      throw new Error("Invalid Classification workflow.");
    }
    if (workflows.has(definition.action)) throw new Error(`Classification workflow already registered: ${definition.action}.`);
    workflows.set(definition.action, workflow);
    return workflow;
  }
  function get(action) { return workflows.get(action); }
  const defaultAction = root.ClassificationDefinitions.tas.action;
  register(new TasWorkflow());
  root.ClassificationWorkflows = Object.freeze({ClassificationWorkflow, register, get, has: action => workflows.has(action), defaultAction});
})(typeof window === "undefined" ? globalThis : window);
