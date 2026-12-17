(function (root) {
  "use strict";

  class LogService {
    constructor(view, clock = () => new Date()) {
      this.view = view;
      this.clock = clock;
      this.entries = [];
      this.counts = {total: 0, info: 0, warn: 0, error: 0, calc: 0};
    }

    log(level, category, message, savedTime = null, audit = null) {
      const now = this.clock();
      const pad = value => String(value).padStart(2, "0");
      const time = savedTime || `${now.getFullYear()}/${now.toLocaleString("en", {month: "short"}).toLowerCase()}/${pad(now.getDate())}  ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
      const record = {level, category: String(category), message: String(message || ""), time, ...(audit ? {audit} : {})};
      this.entries.push(record);
      this.counts.total++;
      if (level === "INFO" || level === "OK") this.counts.info++;
      if (level === "WARN") this.counts.warn++;
      if (level === "ERROR") this.counts.error++;
      if (level === "CALC") this.counts.calc++;
      this.view?.updateCounters(this.counts);
      this.view?.render(record, this.counts.total);
      return record;
    }

    resolve(records) {
      const resolved = new Set((records || []).filter(record => record?.level === "ERROR"));
      if (!resolved.size) return;
      this.entries = this.entries.filter(record => {
        if (!resolved.has(record)) return true;
        this.view?.remove(record);
        this.counts.total--;
        this.counts.error--;
        return false;
      });
      this.view?.updateCounters(this.counts);
    }

    clear() {
      this.view?.clear();
      this.counts = {total: 0, info: 0, warn: 0, error: 0, calc: 0};
      this.entries = [];
      this.view?.updateCounters(this.counts);
      this.log("INFO", "SYSTEM", "Console log history cleared.");
    }

    restore(entries) {
      if (!Array.isArray(entries)) return;
      for (const entry of entries) {
        if (!entry || !["INFO", "OK", "WARN", "ERROR", "CALC"].includes(entry.level) ||
            typeof entry.category !== "string" || typeof entry.message !== "string" || typeof entry.time !== "string") continue;
        this.log(entry.level, entry.category, entry.message, entry.time, entry.audit);
      }
    }
  }

  root.LogService = LogService;
})(globalThis);
