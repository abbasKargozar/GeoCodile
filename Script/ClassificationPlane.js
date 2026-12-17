(function (root) {
  "use strict";

  class ClassificationPlane {
    constructor(definition, bounds) {
      if (!definition?.axes || !bounds) throw new Error("A two-dimensional definition and drawing bounds are required.");
      this.axes = definition.axes;
      this.bounds = bounds;
      for (const direction of ["x", "y"]) {
        const axis = this.axes[direction];
        if (!axis || typeof axis.key !== "string" || !axis.key || typeof axis.label !== "string" ||
            !Number.isFinite(axis.min) || !Number.isFinite(axis.max) || axis.min >= axis.max ||
            ![undefined, "linear", "log"].includes(axis.scale) || (axis.scale === "log" && axis.min <= 0) ||
            !Array.isArray(axis.ticks) || axis.ticks.some(tick => !this.validValue(tick, axis) || tick < axis.min || tick > axis.max)) {
          throw new Error(`Invalid ${direction} axis definition.`);
        }
        const span = axis.scale === "log" ? Math.log10(axis.max) - Math.log10(axis.min) : axis.max - axis.min;
        if (!Number.isFinite(span) || span <= 0) throw new Error(`Invalid ${direction} axis span.`);
      }
      if (![bounds.left, bounds.top, bounds.width, bounds.height].every(Number.isFinite) || bounds.width <= 0 || bounds.height <= 0) {
        throw new Error("Invalid drawing bounds.");
      }
    }

    validValue(value, axis) { return Number.isFinite(value) && (axis.scale !== "log" || value > 0); }

    fraction(value, direction) {
      const axis = this.axes[direction];
      if (!this.validValue(value, axis)) return null;
      const transform = axis.scale === "log" ? Math.log10 : number => number;
      return (transform(value) - transform(axis.min)) / (transform(axis.max) - transform(axis.min));
    }

    project(value, direction) {
      const fraction = this.fraction(value, direction);
      if (fraction === null) return null;
      return direction === "x" ? this.bounds.left + fraction * this.bounds.width : this.bounds.top + (1 - fraction) * this.bounds.height;
    }

    contains(sample) {
      return ["x", "y"].every(direction => {
        const axis = this.axes[direction], value = sample[axis.key];
        return this.validValue(value, axis) && value >= axis.min && value <= axis.max;
      });
    }

    points(points) {
      if (!Array.isArray(points) || points.length < 2) throw new Error("A boundary needs at least two coordinates.");
      return points.map(point => {
        if (!Array.isArray(point) || point.length !== 2) throw new Error("Invalid boundary coordinate.");
        const x = this.project(point[0], "x"), y = this.project(point[1], "y");
        if (x === null || y === null || !Number.isFinite(x) || !Number.isFinite(y)) throw new Error("Boundary coordinate is outside the axis domain.");
        return `${x.toFixed(2)},${y.toFixed(2)}`;
      }).join(" ");
    }
  }

  root.ClassificationPlane = ClassificationPlane;
})(typeof window === "undefined" ? globalThis : window);
