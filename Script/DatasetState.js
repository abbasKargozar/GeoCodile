(function (root) {
  "use strict";

  class DatasetState {
    constructor() {
      this.datasets = [];
      this.state = {datasetName: "Untitled", columns: [], rows: [], meta: {}, committed: false};
      this.activeIndex = -1;
    }

    add(dataset) {
      return this.datasets.push(dataset) - 1;
    }

    addMany(datasets) {
      const firstIndex = this.datasets.length;
      this.datasets.push(...datasets);
      return firstIndex;
    }

    sync(filterState) {
      const dataset = this.datasets[this.activeIndex];
      if (!dataset) return;
      const {datasetName, columns, rows, meta, committed} = this.state;
      Object.assign(dataset, {datasetName, columns, rows, meta, committed,
        filterState: {search: filterState.search, rules: filterState.rules.map(rule => ({...rule}))}});
    }

    activate(index, filterState) {
      if (!Number.isInteger(index) || !this.datasets[index]) throw new RangeError("Invalid dataset index");
      this.sync(filterState);
      this.activeIndex = index;
      Object.assign(this.state, this.datasets[index]);
      return this.datasets[index];
    }

    remove(dataset) {
      const index = this.datasets.indexOf(dataset);
      if (index < 0) return null;
      const closingActive = index === this.activeIndex;
      this.datasets.splice(index, 1);
      if (closingActive) this.activeIndex = -1;
      else if (index < this.activeIndex) this.activeIndex--;
      return {closingActive, nextIndex: closingActive && this.datasets.length ? Math.min(index, this.datasets.length - 1) : -1};
    }

    clear() {
      Object.assign(this.state, {datasetName: "Untitled", columns: [], rows: [], meta: {}, committed: false});
      this.datasets.length = 0;
      this.activeIndex = -1;
    }
  }

  root.DatasetState = DatasetState;
})(globalThis);
