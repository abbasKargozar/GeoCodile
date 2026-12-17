(function (root) {
  "use strict";

  const escape = value => String(value).replace(/[&<>"']/g, char => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"})[char]);
  const vertices = [[495, 75], [215, 560], [775, 560]];

  class ClassificationTernary {
    constructor(definition) {
      if (!definition || !Array.isArray(definition.components) || definition.components.length !== 3 ||
          definition.components.some(component => !component || typeof component.key !== "string" || !component.key || typeof component.label !== "string") ||
          new Set(definition.components.map(component => component.key)).size !== 3 || definition.normalization !== "closure") {
        throw new Error("A ternary definition requires three distinct components and explicit closure normalization.");
      }
      if (definition.grid !== undefined && (!Array.isArray(definition.grid) || definition.grid.some(value => !Number.isFinite(value) || value <= 0 || value >= 1))) {
        throw new Error("Invalid ternary grid fractions.");
      }
      if ((definition.boundaries !== undefined && !Array.isArray(definition.boundaries)) ||
          (definition.labels !== undefined && !Array.isArray(definition.labels))) throw new Error("Invalid ternary geometry.");
      this.definition = definition;
    }

    normalize(values) {
      if (!Array.isArray(values) || values.length !== 3 || values.some(value => !Number.isFinite(value) || value < 0)) return null;
      const maximum = Math.max(...values);
      if (maximum === 0) return null;
      const scaled = values.map(value => value / maximum), total = scaled.reduce((sum, value) => sum + value, 0);
      return scaled.map(value => value / total);
    }

    project(values) {
      const fractions = this.normalize(values);
      if (!fractions) return null;
      return {x: fractions.reduce((sum, value, index) => sum + value * vertices[index][0], 0),
        y: fractions.reduce((sum, value, index) => sum + value * vertices[index][1], 0), fractions};
    }

    prepare(result) {
      if (!Array.isArray(result?.samples)) throw new Error("A sample array is required.");
      const samples = [], omitted = [];
      for (const sample of result.samples) {
        const values = this.definition.components.map(component => sample?.[component.key]);
        const position = this.project(values);
        if (position) samples.push({sample, values, position});
        else omitted.push(sample);
      }
      return {samples, omitted};
    }

    coordinates(values) {
      const point = this.project(values);
      if (!point) throw new Error("Invalid ternary coordinate.");
      return `${point.x.toFixed(2)},${point.y.toFixed(2)}`;
    }

    chart(result, title = "", settings = root.ClassificationStyle.defaults()) {
      const definition = this.definition, style = root.ClassificationStyle, prepared = this.prepare(result);
      const grid = (definition.grid || []).flatMap(fraction => [0, 1, 2].map(index => {
        const first = [0, 0, 0], second = [0, 0, 0], others = [0, 1, 2].filter(other => other !== index);
        first[index] = second[index] = fraction;
        first[others[0]] = second[others[1]] = 1 - fraction;
        return `<polyline points="${this.coordinates(first)} ${this.coordinates(second)}" fill="none" stroke="#e0e4e8" stroke-width="1"/>`;
      })).join("");
      const boundaries = (definition.boundaries || []).map(points => {
        if (!Array.isArray(points) || points.length < 2) throw new Error("A ternary boundary needs at least two coordinates.");
        return `<polyline points="${points.map(point => this.coordinates(point)).join(" ")}" fill="none" stroke="#343d47" stroke-width="1.4"/>`;
      }).join("");
      const labels = (definition.labels || []).map(label => {
        if (!label || typeof label.text !== "string") throw new Error("Invalid ternary field label.");
        const position = this.project(label.point);
        if (!position) throw new Error("Invalid ternary field label coordinate.");
        return `<text x="${position.x}" y="${position.y}" text-anchor="middle" font-size="12" fill="#51606e">${escape(label.text)}</text>`;
      }).join("");
      const {groups, sampleStyles} = style.entries(prepared.samples.map(item => item.sample), settings);
      const points = prepared.samples.map(({sample, values, position}) => {
        const detail = definition.components.map((component, index) => `${component.label}: ${values[index]}`).join(", ");
        return `<g><title>${escape(sample.name)}: ${escape(detail)}</title>${style.marker(position.x, position.y, settings.markerSize, sampleStyles.get(sample))}</g>`;
      }).join("");
      const legend = style.legend(groups, settings), height = 625 + legend.height;
      const vertexLabels = [[495, 57, "middle"], [203, 584, "end"], [787, 584, "start"]].map(([x, y, anchor], index) =>
        `<text x="${x}" y="${y}" text-anchor="${anchor}">${escape(definition.components[index].label)}</text>`).join("");
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 990 ${height}" role="img" aria-label="${escape(definition.ariaLabel || definition.title)}"><rect width="990" height="${height}" fill="white"/><g font-family="sans-serif" font-size="13" fill="#263238"><text x="495" y="28" text-anchor="middle" font-size="18">${escape(title || definition.title)}</text>${grid}<polygon points="${vertices.map(vertex => vertex.join(",")).join(" ")}" fill="none" stroke="#263238"/>${boundaries}${labels}${points}${vertexLabels}${legend.svg}</g></svg>`;
    }
  }

  root.ClassificationTernary = ClassificationTernary;
})(typeof window === "undefined" ? globalThis : window);
