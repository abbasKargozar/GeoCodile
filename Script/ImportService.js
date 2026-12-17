(function (root) {
  "use strict";

  class ImportService {
    constructor(options) {
      this.options = options;
      this.controller = null;
    }

    cancel() {
      if (this.controller) this.controller.abort();
      this.controller = null;
    }

    async preview(file, signal, settings = null) {
      const data = new FormData();
      data.append("file", file);
      data.append("preview", "true");
      if (settings) {
        data.append("delimiter", settings.delimiter);
        data.append("encoding", settings.encoding);
      }
      const response = await this.options.fetch("/api/data/import", {method: "POST", body: data, signal});
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(this.options.errorMessage(result.error) || this.options.errorMessage(result.detail) || "Preview failed.");
      return result;
    }

    prepareProject(project) {
      const datasets = project.datasets.map(saved => {
        if (!saved || !Array.isArray(saved.columns) || !saved.columns.every(column => typeof column === "string") ||
            !Array.isArray(saved.rows) || saved.rows.some(row => !row || typeof row !== "object" || Array.isArray(row))) {
          throw new Error("Invalid dataset in project file.");
        }
        const enriched = this.options.enrich(saved.columns, saved.rows, saved.meta, true);
        const filterState = saved.filterState && typeof saved.filterState === "object" ? {
          search: typeof saved.filterState.search === "string" ? saved.filterState.search : "",
          rules: Array.isArray(saved.filterState.rules) ? saved.filterState.rules.filter(rule => rule && typeof rule === "object") : []
        } : {search: "", rules: []};
        return {...enriched, datasetName: String(saved.datasetName || "Untitled"),
          sourcePages: Array.isArray(saved.sourcePages) ? saved.sourcePages : undefined,
          committed: Boolean(saved.committed), filterState};
      });
      this.options.validateProject(project.plots, datasets);
      const selected = Number.isInteger(project.active_dataset) && project.active_dataset >= 0 && project.active_dataset < datasets.length ? project.active_dataset : 0;
      return {datasets, selected};
    }

    prepareTables(file, payload, layout, isProject) {
      const tables = [payload, ...(!isProject ? payload.metadata?.additional_tables || [] : [])];
      const imported = layout === "merged" ? [this.options.tables.merge(tables)]
        : layout === "side-by-side" ? [this.options.tables.mergeColumns(tables)] : tables;
      const datasets = imported.map((table, index) => {
        const meta = table.metadata || {};
        const enriched = this.options.enrich(table.columns, table.data, meta.column_meta, isProject || layout === "merged" || layout === "side-by-side");
        const datasetName = layout === "separate" ? `${file.name} · ${meta.source_sheet || `Table ${index + 1}`}`
          : (isProject && meta.dataset_name) || file.name;
        return {...enriched, datasetName, sourcePages: meta.source_pages, committed: isProject && Boolean(meta.committed)};
      });
      return {tables, datasets};
    }

    async upload(file) {
      this.cancel();
      const controller = new AbortController();
      this.controller = controller;
      const options = this.options;
      const {logger} = options;
      try {
        const isText = /\.(csv|tsv|txt|psv|dat)$/i.test(file.name);
        const textOptions = isText ? await options.chooseTextOptions(file, controller.signal) : null;
        if (controller.signal.aborted || (isText && !textOptions)) return;
        logger.log("INFO", "IMPORT", `Importing file '${file.name}' (${(file.size / 1024).toFixed(1)} KB)...`);
        const formData = new FormData();
        formData.append("file", file);
        if (textOptions) {
          formData.append("delimiter", textOptions.delimiter);
          formData.append("encoding", textOptions.encoding);
        }
        const response = await options.fetch("/api/data/import", {method: "POST", body: formData, signal: controller.signal});
        let payload;
        try { payload = (await response.json()) ?? {}; }
        catch (_error) { payload = {success: false, error: `Server returned a non-JSON response (HTTP ${response.status}).`}; }
        if (controller.signal.aborted) return;
        if (!response.ok || payload.success === false) {
          logger.log("ERROR", "IMPORT", options.errorMessage(payload.error) || options.errorMessage(payload.detail) || "File import failed.");
          if (payload.info) logger.log("INFO", "IMPORT", options.errorMessage(payload.info));
          options.showLogs();
          return;
        }
        if (Array.isArray(payload.warnings)) payload.warnings.forEach(warning => logger.log("WARN", "READER", options.errorMessage(warning)));
        const isProject = payload.file_kind === "clutch";
        if (isProject && Array.isArray(payload.project?.datasets)) {
          const project = payload.project;
          const {datasets, selected} = this.prepareProject(project);
          const firstIndex = options.datasetState.addMany(datasets);
          if (datasets.length) options.activateDataset(firstIndex + selected);
          logger.restore(project.logs);
          const restoredPlots = options.restoreProject(project.plots, datasets);
          logger.log("OK", "PROJECT", `Restored '${file.name}': ${datasets.length} sheet(s) and ${restoredPlots} plot(s).`);
          return;
        }
        const tableCount = 1 + (!isProject ? payload.metadata?.additional_tables?.length || 0 : 0);
        const layout = tableCount > 1 ? await options.chooseLayout(file.name, tableCount, controller.signal) : "single";
        if (!layout || controller.signal.aborted) return;
        const {tables, datasets} = this.prepareTables(file, payload, layout, isProject);
        const firstIndex = options.datasetState.addMany(datasets);
        options.activateDataset(firstIndex);
        const state = options.datasetState.state;
        if (!state.committed) options.snapshot();
        logger.log("OK", "IMPORT", layout === "merged" || layout === "side-by-side" ? `Combined ${tables.length} tables from '${file.name}' into one sheet (${state.rows.length} rows).`
          : layout === "separate" ? `Loaded ${tables.length} tables from '${file.name}' into separate sheets.`
          : `Loaded '${state.datasetName}': ${state.rows.length} rows, ${state.columns.length} columns.`);
      } catch (error) {
        if (error.name === "AbortError") {
          logger.log("INFO", "IMPORT", `Upload of '${file.name}' cancelled.`);
          return;
        }
        if (controller.signal.aborted) return;
        logger.log("ERROR", "IMPORT", `Could not import '${file.name}': ${error.message}`);
        options.showLogs();
      } finally {
        if (this.controller === controller) this.controller = null;
      }
    }
  }

  root.ImportService = ImportService;
})(globalThis);
