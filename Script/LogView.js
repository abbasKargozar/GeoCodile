(function (root) {
  "use strict";

  class LogView {
    constructor(document, addCalculationSheet, maxEntries = 500) {
      this.document = document;
      this.addCalculationSheet = addCalculationSheet;
      this.maxEntries = maxEntries;
      this.elements = new WeakMap();
    }

    guidance(level, category, message) {
      if (/confirm the dataset.*before plotting/i.test(message)) return "Open the source Sheet and confirm its data, then return to the diagram.";
      if (/multiple columns match|one unambiguous column/i.test(message)) return "Review the matching columns in the source Sheet and keep or rename the intended column before retrying.";
      if (/no visible samples match/i.test(message)) return "Check the source Sheet filters and make at least one sample visible before retrying.";
      if (/empty columns/i.test(message)) return "These columns contain no values. Review them in Sheet and fill or remove them if needed for your analysis.";
      if (/empty rows/i.test(message)) return "These rows contain no values. Check the row numbers in Sheet and fill or remove them if appropriate.";
      if (/missing values/i.test(message)) return "Empty and NA/NaN cells represent missing data. Review the affected cells; some calculations may skip samples with missing values.";
      if (/censored|below.detection/i.test(message)) return "Review the original detection limits and the treatment described in this entry or its calculation details before analysis.";
      if (/sample id/i.test(message)) return "Check whether the dataset has a sample ID column and give it a recognizable name if sample labels are needed.";
      if (/header row/i.test(message)) return "Check that the detected headers and imported rows match the source file.";
      if (level === "ERROR") return "The operation could not be completed. Check the message, source data and settings, then try again.";
      if (level === "WARN") return "Review the message and the relevant data or settings. A warning does not necessarily mean the operation failed.";
      if (level === "CALC") return "This entry records a calculation. Review its details when checking your results.";
      return "This entry records a routine activity or successful operation. No action is usually needed.";
    }

    render(record, total) {
      const document = this.document;
      const stream = document.getElementById("logs-console-stream");
      if (!stream) return;
      const {level, category, message, time: timeStr, audit} = record;
      const entry = document.createElement("div");
      entry.className = `log-entry log-level-${level.toLowerCase()}`;
      entry.dataset.logType = level.toLowerCase();

      const tsSpan = document.createElement("span");
      tsSpan.className = "log-timestamp";
      tsSpan.textContent = `[${timeStr}]`;

      const lvlSpan = document.createElement("span");
      lvlSpan.className = `log-level level-${level.toLowerCase()}`;
      lvlSpan.textContent = level.toUpperCase();

      const catSpan = document.createElement("span");
      catSpan.className = "log-category";
      catSpan.textContent = `[${category}]`;

      const msgSpan = document.createElement("span");
      msgSpan.className = "log-message";
      msgSpan.textContent = String(message || "");

      entry.append(tsSpan, lvlSpan, catSpan, msgSpan);
      const details = document.createElement("details");
      details.className = "log-guidance";
      const summary = document.createElement("summary");
      summary.textContent = "Help";
      const guidance = document.createElement("p");
      guidance.textContent = this.guidance(level, category, String(message || ""));
      details.append(summary, guidance);
      entry.appendChild(details);
      if (audit && typeof audit === "object") {
        const report = document.createElement("details");
        report.className = "log-report";
        const heading = document.createElement("summary");
        heading.textContent = "Calculation details";
        const download = document.createElement("button");
        download.type = "button";
        download.textContent = "Download report (JSON)";
        const content = document.createElement("pre");
        report.addEventListener("toggle", () => {
          if (report.open && !content.textContent) content.textContent = JSON.stringify(audit, null, 2);
        });
        download.addEventListener("click", () => {
          const url = URL.createObjectURL(new Blob([JSON.stringify(audit, null, 2)], {type: "application/json"}));
          const link = document.createElement("a");
          link.href = url;
          link.download = "geocodile-calculation-report.json";
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
        report.append(heading, download, content);
        entry.appendChild(report);
      }
      if (audit?.table && Array.isArray(audit.table.columns) && Array.isArray(audit.table.rows)) {
        const result = audit.table;
        const details = document.createElement("details"), heading = document.createElement("summary");
        details.className = "log-report";
        heading.textContent = `Normalized data snapshot (${result.rows.length} samples)`;
        const controls = document.createElement("div"), format = document.createElement("select");
        controls.className = "classification-bar";
        format.setAttribute("aria-label", "Table export format");
        for (const [value, label] of [["csv", "CSV"], ["xlsx", "Excel (XLSX)"]]) {
          const option = document.createElement("option"); option.value = value; option.textContent = label; format.appendChild(option);
        }
        const exportButton = document.createElement("button"), addButton = document.createElement("button"), status = document.createElement("p");
        exportButton.type = addButton.type = "button";
        exportButton.textContent = "Export table"; addButton.textContent = "Add to Sheet";
        status.setAttribute("role", "status");
        exportButton.addEventListener("click", async () => {
          exportButton.disabled = true;
          try {
            const response = await fetch("/api/data/export", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({columns: result.columns, rows: result.rows, format: format.value})});
            if (!response.ok) { const error = await response.json(); throw new Error(error.detail || "Table export failed."); }
            const url = URL.createObjectURL(await response.blob()), link = document.createElement("a");
            link.href = url; link.download = `normalized-data.${format.value}`; link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            status.textContent = `Exported ${format.value.toUpperCase()}.`;
          } catch (error) { status.textContent = `Export failed: ${error.message}`; }
          finally { exportButton.disabled = false; }
        });
        addButton.addEventListener("click", () => this.addCalculationSheet(result, audit.dataset));
        controls.append(format, exportButton, addButton);
        const wrapper = document.createElement("div"); wrapper.className = "classification-table";
        details.addEventListener("toggle", () => {
          if (!details.open || wrapper.children.length) return;
          const table = document.createElement("table"), header = table.createTHead().insertRow();
          for (const column of result.columns) { const cell = document.createElement("th"); cell.textContent = column; header.appendChild(cell); }
          const body = table.createTBody();
          for (const row of result.rows) {
            const tableRow = body.insertRow();
            for (const column of result.columns) { const cell = tableRow.insertCell(), value = row[column]; cell.textContent = typeof value === "number" && !Number.isInteger(value) ? value.toPrecision(8) : value ?? "—"; }
          }
          wrapper.appendChild(table);
        });
        details.append(heading, controls, status, wrapper); entry.appendChild(details);
      }
      stream.appendChild(entry);
      this.elements.set(record, entry);

      while (stream.children.length > this.maxEntries) {
        stream.removeChild(stream.firstElementChild);
      }

      stream.scrollTop = stream.scrollHeight;
    }

    remove(record) {
      this.elements.get(record)?.remove();
    }

    updateCounters(counts) {
      const document = this.document;
      const setTxt = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = String(val);
      };
      setTxt("log-count-total", counts.total);
      setTxt("log-count-info", counts.info);
      setTxt("cnt-log-activity", counts.info);
      setTxt("cnt-log-warnings", counts.warn);
      setTxt("cnt-log-errors", counts.error);
      setTxt("cnt-log-calcs", counts.calc);
      const badge = document.getElementById("badge-logs-alert");
      const alerts = counts.error + counts.warn;
      if (badge) { badge.textContent = String(alerts); badge.hidden = !alerts; }
      document.getElementById("cnt-log-errors")?.classList.toggle("has-errors", counts.error > 0);
    }

    clear() {
      const stream = this.document.getElementById("logs-console-stream");
      if (stream) stream.textContent = "";
      this.elements = new WeakMap();
    }
  }

  root.LogView = LogView;
})(globalThis);
