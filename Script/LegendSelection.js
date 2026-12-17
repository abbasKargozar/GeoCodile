(function (root) {
  "use strict";

  class LegendSelection {
    constructor(outline, widthGrip, heightGrip, cornerGrip) {
      this.outline = outline;
      this.widthGrip = widthGrip;
      this.heightGrip = heightGrip;
      this.cornerGrip = cornerGrip;
      outline.classList.add("legend-selection-outline");
      widthGrip.classList.add("legend-selection-grip");
      heightGrip.classList.add("legend-selection-grip");
    }

    update(bounds, selected, width, height) {
      const visible = Boolean(bounds && selected);
      this.outline.setAttribute("visibility", visible ? "visible" : "hidden");
      this.widthGrip.setAttribute("visibility", visible ? "visible" : "hidden");
      this.heightGrip.setAttribute("visibility", visible ? "visible" : "hidden");
      this.cornerGrip.setAttribute("visibility", "hidden");
      if (!visible) return;
      for (const [index, attribute] of ["x", "y", "width", "height"].entries()) this.outline.setAttribute(attribute, bounds[index] * 1000);
      const grip = (element, x, y, gripWidth, gripHeight) => {
        element.setAttribute("x", x * 1000 - gripWidth / width * 500);
        element.setAttribute("y", y * 1000 - gripHeight / height * 500);
        element.setAttribute("width", gripWidth / width * 1000);
        element.setAttribute("height", gripHeight / height * 1000);
        element.setAttribute("rx", 3 / width * 1000);
        element.setAttribute("ry", 3 / height * 1000);
      };
      grip(this.widthGrip, bounds[0] + bounds[2], bounds[1] + bounds[3] / 2, 6, 16);
      grip(this.heightGrip, bounds[0] + bounds[2] / 2, bounds[1] + bounds[3], 16, 6);
    }

    static setSelected(element, selected) {
      if (element) element.classList.toggle("is-selected", Boolean(selected));
    }

    static selectPlot(plot, selected, itemKey, emptyValue) {
      plot.legendSelected = Boolean(selected);
      if (!selected && itemKey) plot[itemKey] = emptyValue;
    }
  }

  class LegendGesture {
    constructor(event, handle = null) {
      this.pointerId = event.pointerId;
      this.x = event.clientX;
      this.y = event.clientY;
      this.handle = handle;
      this.moved = false;
    }

    update(event) {
      if (event.pointerId !== this.pointerId) return null;
      const dx = event.clientX - this.x, dy = event.clientY - this.y;
      this.moved ||= Math.abs(dx) + Math.abs(dy) > 3;
      return {dx, dy, moved: this.moved, handle: this.handle};
    }

    static width(width, delta, total) {
      return Math.max(0.2, Math.min(1, width + delta / total));
    }

    static spacing(spacing, delta, height) {
      return Math.max(0.75, Math.min(3, spacing * Math.max(0.1, 1 + delta / height)));
    }
  }

  root.LegendSelection = LegendSelection;
  root.LegendGesture = LegendGesture;
})(typeof window !== "undefined" ? window : globalThis);
