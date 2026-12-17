(function (root) {
  "use strict";

  class PlotAppearance {
    static textModel({title = {}, font = {}} = {}) {
      return {title: {...title}, font: {...font}};
    }

    static readTextControls(fields) {
      const read = group => Object.fromEntries(Object.entries(group || {}).map(([key, id]) => {
        const field = document.getElementById(id);
        return [key, key === "bold" || key === "italic" ? field.checked : field.value];
      }));
      return this.textModel({title: read(fields.title), font: read(fields.font)});
    }

    static harkerTextSettings(model) {
      const result = {}, names = {title: {text: "title", size: "title_size", bold: "title_bold", italic: "title_italic"},
        font: {family: "font", size: "font_size", bold: "font_bold", italic: "font_italic"}};
      for (const [group, keys] of Object.entries(names)) {
        for (const [key, backend] of Object.entries(keys)) if (model[group]?.[key] !== undefined) result[backend] = model[group][key];
      }
      return result;
    }

    static spiderTextSettings(model) {
      const result = {}, names = {text: "title", size: "titleSize", bold: "titleBold", italic: "titleItalic"};
      for (const [key, name] of Object.entries(names)) if (model.title?.[key] !== undefined) result[name] = model.title[key];
      return result;
    }

    static legendDefaults() {
      return {legend: true, legendWidth: 90, legendSymbolSize: 60, legendAlign: "left", legendBackground: true, legendBackgroundColor: "#ffffff", legendBorder: true, legendBorderColor: "#cccccc", legendBorderWidth: 1};
    }

    static legendModel({group = {}, layout = {}, font = {}, frame = {}, items = null} = {}) {
      return {group: {...group}, layout: {...layout}, font: {...font}, frame: {...frame},
        items: items ? {labels: {...items.labels}, styles: Object.fromEntries(Object.entries(items.styles || {}).map(([id, style]) => [id, {...style}]))} : undefined};
    }

    static readLegendControls(prefix) {
      const field = name => document.getElementById(`${prefix}-legend${name ? `-${name}` : ""}`);
      return this.legendModel({group: {visible: field("").checked, column: field("column").value},
        layout: {width: Number(field("width").value)}, frame: {background: field("background").checked,
          backgroundColor: field("background-color").value, border: field("border").checked,
          borderColor: field("border-color").value, borderWidth: field("border-width").value}});
    }

    static harkerLegendSettings(model) {
      const result = this.axisSettings(model, {layout: {align: "legend_align", spacing: "legend_row_spacing"},
        font: {family: "legend_font", size: "legend_font_size", symbolSize: "legend_symbol_size", bold: "legend_bold", italic: "legend_italic"},
        frame: {background: "legend_background", backgroundColor: "legend_background_color", border: "legend_border", borderColor: "legend_border_color", borderWidth: "legend_border_width"}});
      if (model.layout?.width !== undefined) result.legend_width = model.layout.width / 100;
      if (model.items?.labels !== undefined) result.legend_labels = {...model.items.labels};
      if (model.items?.styles !== undefined) result.legend_item_styles = Object.fromEntries(Object.entries(model.items.styles).map(([id, style]) => {
        const {symbolSize, ...rest} = style;
        return [id, symbolSize === undefined ? rest : {...rest, symbol_size: symbolSize}];
      }));
      return result;
    }

    static spiderLegendSettings(model) {
      const result = this.axisSettings(model, {group: {visible: "legend", column: "legendColumn"}, layout: {width: "legendWidth", align: "legendAlign", spacing: "legendSpacing"},
        font: {family: "legendFont", size: "legendSize", symbolSize: "legendSymbolSize", bold: "legendBold", italic: "legendItalic"},
        frame: {background: "legendBackground", backgroundColor: "legendBackgroundColor", border: "legendBorder", borderColor: "legendBorderColor", borderWidth: "legendBorderWidth"}});
      if (model.items?.labels !== undefined) result.legendLabels = {...model.items.labels};
      if (model.items?.styles !== undefined) result.legendItemStyles = Object.fromEntries(Object.entries(model.items.styles).map(([id, style]) => [id, {...style}]));
      return result;
    }

    static harkerLegendItemStyles(styles = {}) {
      return Object.fromEntries(Object.entries(styles).map(([id, style]) => {
        const {symbol_size, ...rest} = style;
        return [id, symbol_size === undefined ? rest : {...rest, symbolSize: symbol_size}];
      }));
    }

    static gridDefaults() {
      return {ticks: "out", tickLength: 3.5, tickWidth: 0.8, grid: true, gridColor: "#dddddd", gridWidth: 0.7, gridStyle: "solid"};
    }

    static axisModel({axis = {}, ticks = {}, grid = {}, xAxis = {}, yAxes = {}} = {}) {
      return {axis: {...axis}, ticks: {...ticks}, grid: {...grid}, xAxis: {...xAxis},
        yAxes: Object.fromEntries(Object.entries(yAxes).map(([name, settings]) => [name, {...settings}]))};
    }

    static readAxisControls(prefix, {numberSize = false, xAxis = false, yAxes = {}} = {}) {
      const field = name => document.getElementById(`${prefix}-${name}`);
      const grid = this.readGrid(prefix);
      const axis = {width: field("axis-width").value};
      if (numberSize) axis.numberSize = field("number-size").value;
      const x = xAxis ? {label: field("x-label").value, labelSize: field("x-label-size").value,
        tickSize: field("x-tick-size").value, min: field("x-min").value, max: field("x-max").value} : {};
      return this.axisModel({axis, ticks: {direction: grid.ticks === "inout" ? "both" : grid.ticks, length: grid.tickLength, width: grid.tickWidth},
        grid: {visible: grid.grid, color: grid.gridColor, width: grid.gridWidth, style: grid.gridStyle}, xAxis: x, yAxes});
    }

    static axisSettings(model, names) {
      const result = {};
      for (const [group, fields] of Object.entries(names)) {
        for (const [key, name] of Object.entries(fields)) if (model[group]?.[key] !== undefined) result[name] = model[group][key];
      }
      return result;
    }

    static harkerAxisSettings(model) {
      const settings = this.axisSettings(model, {axis: {width: "axis_width"}, ticks: {direction: "ticks", length: "tick_length", width: "tick_width"},
        grid: {visible: "grid", color: "grid_color", width: "grid_width", style: "grid_style"},
        xAxis: {label: "x_label", labelSize: "x_label_size", tickSize: "x_tick_size", min: "x_min", max: "x_max"}});
      if (settings.ticks === "both") settings.ticks = "inout";
      if (model.yAxes !== undefined) settings.y_axes = JSON.parse(JSON.stringify(model.yAxes));
      return settings;
    }

    static spiderAxisSettings(model) {
      return this.axisSettings(model, {axis: {width: "axisWidth", numberSize: "numberSize"},
        ticks: {direction: "ticks", length: "tickLength", width: "tickWidth"},
        grid: {visible: "grid", color: "gridColor", width: "gridWidth", style: "gridStyle"}});
    }

    static readGrid(prefix) {
      const field = name => document.getElementById(`${prefix}-${name}`);
      return {ticks: field("ticks").value, tickLength: field("tick-length").value, tickWidth: field("tick-width").value,
        grid: field("grid").checked, gridColor: field("grid-color").value, gridWidth: field("grid-width").value, gridStyle: field("grid-style").value};
    }

    static readLegendFrame(prefix) {
      const field = name => document.getElementById(`${prefix}-legend-${name}`);
      return {legendBackground: field("background").checked, legendBackgroundColor: field("background-color").value,
        legendBorder: field("border").checked, legendBorderColor: field("border-color").value, legendBorderWidth: field("border-width").value};
    }

    static backendSettings(settings) {
      const names = {ticks: "ticks", tickLength: "tick_length", tickWidth: "tick_width", grid: "grid", gridColor: "grid_color", gridWidth: "grid_width", gridStyle: "grid_style",
        legendBackground: "legend_background", legendBackgroundColor: "legend_background_color", legendBorder: "legend_border", legendBorderColor: "legend_border_color", legendBorderWidth: "legend_border_width"};
      return Object.fromEntries(Object.entries(settings).filter(([key]) => Object.hasOwn(names, key)).map(([key, value]) => [names[key], value]));
    }
  }

  root.PlotAppearance = PlotAppearance;
})(typeof window !== "undefined" ? window : globalThis);
