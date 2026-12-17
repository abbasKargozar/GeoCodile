(function (root) {
  "use strict";

  class ProjectPersistence {
    constructor(options) {
      this.options = options;
      this.timer = null;
      this.pending = null;
      this.sending = false;
      this.generation = 0;
    }

    buildProjectPayload() {
      const {datasetState, logger} = this.options;
      const datasets = datasetState.datasets;
      this.options.syncDataset();
      const plots = this.options.savePlots(source => {
        const index = datasets.indexOf(source);
        return index < 0 ? null : index;
      }, datasets.length) || {version: 1, active: null, items: []};
      return {...this.options.datasetPayload(), datasets: datasets.map(dataset => ({
        datasetName: dataset.datasetName, columns: dataset.columns, rows: dataset.rows, meta: dataset.meta,
        committed: dataset.committed, sourcePages: dataset.sourcePages, filterState: dataset.filterState
      })), active_dataset: datasetState.activeIndex, plots, logs: logger.entries.slice()};
    }

    async saveProject() {
      const {logger} = this.options;
      try {
        const project = this.buildProjectPayload();
        if (!project.datasets.length && !project.plots.items.length) {
          logger.log("WARN", "EXPORT", "Cannot save empty project. Load data first.");
          return;
        }
        const baseName = project.dataset_name.replace(/\.[a-z\d]+$/i, "");
        const filename = `${baseName || "project"}.clutch`;
        const response = await this.options.fetch("/api/project/export-clutch", {
          method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(project)
        });
        if (!response.ok) throw new Error("Failed to export .clutch project");
        await this.options.download(await response.blob(), filename);
        logger.log("INFO", "PROJECT", `Project save requested as '${filename}'.`);
      } catch (error) {
        logger.log("ERROR", "PROJECT", error.message);
      }
    }

    scheduleSnapshot() {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        this.timer = null;
        this.captureSnapshot();
      }, this.options.delay ?? 300);
    }

    cancelSnapshot() {
      clearTimeout(this.timer);
      this.timer = null;
      this.pending = null;
      this.generation++;
    }

    captureSnapshot() {
      try {
        const payload = this.options.datasetPayload();
        if (!payload.columns.length) return;
        this.pending = {body: JSON.stringify(payload), generation: this.generation};
        return this.flushSnapshots();
      } catch (error) {
        this.options.logger.log("WARN", "AUTOSAVE", `Autosnapshot failed: ${error.message}`);
      }
    }

    async flushSnapshots() {
      if (this.sending) return;
      this.sending = true;
      try {
        while (this.pending) {
          const snapshot = this.pending;
          this.pending = null;
          try {
            const response = await this.options.fetch("/api/nest/snapshot", {
              method: "POST", headers: {"Content-Type": "application/json"}, body: snapshot.body
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
          } catch (error) {
            if (snapshot.generation === this.generation) this.options.logger.log("WARN", "AUTOSAVE", `Autosnapshot failed: ${error.message}`);
          }
        }
      } finally {
        this.sending = false;
      }
    }
  }

  root.ProjectPersistence = ProjectPersistence;
})(globalThis);
