(function (root) {
  "use strict";

  const VERSION = 1;
  const isObject = value => value !== null && Object.prototype.toString.call(value) === "[object Object]";
  const isName = value => typeof value === "string" && value.trim().length > 0;

  function assertJson(value, path, ancestors = new Set()) {
    if (value === null || typeof value === "string" || typeof value === "boolean") return;
    if (typeof value === "number" && Number.isFinite(value)) return;
    if (!Array.isArray(value) && !isObject(value)) throw new TypeError(`${path} must contain JSON values only.`);
    if (ancestors.has(value)) throw new TypeError(`${path} must not contain circular references.`);
    if (Object.getOwnPropertySymbols(value).length) throw new TypeError(`${path} must contain JSON properties only.`);
    ancestors.add(value);
    if (Array.isArray(value)) {
      if (Object.keys(value).some(key => !/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length)) throw new TypeError(`${path} must contain JSON array items only.`);
      for (let index = 0; index < value.length; index++) {
        if (!(index in value)) throw new TypeError(`${path}[${index}] must contain a JSON value.`);
        assertJson(value[index], `${path}[${index}]`, ancestors);
      }
    } else {
      if (Object.getOwnPropertyNames(value).some(key => {
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        return !descriptor.enumerable || !("value" in descriptor);
      })) throw new TypeError(`${path} must contain enumerable JSON properties only.`);
      for (const [key, item] of Object.entries(value)) assertJson(item, `${path}.${key}`, ancestors);
    }
    ancestors.delete(value);
  }

  function validate(workspace, {datasetCount} = {}) {
    if (!isObject(workspace)) throw new TypeError("Plot workspace must be an object.");
    if (workspace.version !== VERSION) throw new TypeError(`Unsupported plot workspace version: ${String(workspace.version)}.`);
    if (!Array.isArray(workspace.items)) throw new TypeError("Plot workspace items must be an array.");
    if (datasetCount !== undefined && (!Number.isInteger(datasetCount) || datasetCount < 0)) throw new TypeError("Dataset count must be a non-negative integer.");
    const ids = new Set();
    for (const [index, plot] of workspace.items.entries()) {
      const path = `items[${index}]`;
      if (!isObject(plot)) throw new TypeError(`${path} must be an object.`);
      if (!isName(plot.id) || ids.has(plot.id)) throw new TypeError(`${path}.id must be non-empty and unique.`);
      ids.add(plot.id);
      if (!isName(plot.family) || !isName(plot.action)) throw new TypeError(`${path} must identify its family and action.`);
      if (typeof plot.title !== "string") throw new TypeError(`${path}.title must be a string.`);
      if (!isObject(plot.source) || typeof plot.source.name !== "string" ||
          !(plot.source.dataset === null || (Number.isInteger(plot.source.dataset) && plot.source.dataset >= 0))) {
        throw new TypeError(`${path}.source must contain a sheet name and dataset index or null.`);
      }
      if (plot.source.dataset !== null && datasetCount !== undefined && plot.source.dataset >= datasetCount) {
        throw new RangeError(`${path}.source.dataset is outside the project datasets.`);
      }
      if (!isObject(plot.state) || !Number.isInteger(plot.state.version) || plot.state.version < 1 || !isObject(plot.state.data)) {
        throw new TypeError(`${path}.state must contain a positive version and a data object.`);
      }
      if (!isObject(plot.view)) throw new TypeError(`${path}.view must be an object.`);
    }
    if (workspace.active !== null && (!isName(workspace.active) || !ids.has(workspace.active))) {
      throw new TypeError("Plot workspace active must be null or an existing plot id.");
    }
    assertJson(workspace, "plot workspace");
    return workspace;
  }

  function create(items = [], active = null) {
    return validate({version: VERSION, active, items});
  }

  root.PlotProjectFormat = Object.freeze({VERSION, create, validate});
})(typeof window === "undefined" ? globalThis : window);
