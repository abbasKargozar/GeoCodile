"""Major-oxide variation diagrams and explicit compositional preparation."""
import base64
import io
import math
import re
import threading
import warnings

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.lines import Line2D
from matplotlib.text import Text
from matplotlib.collections import Collection
from matplotlib.patches import Patch
import numpy as np
import pandas as pd

from modules.ChemicalIdentity import parse_chemical_header

MAJOR = ("SiO2", "TiO2", "Al2O3", "FeOT", "Fe2O3T", "FeO", "Fe2O3", "MnO", "MgO", "CaO", "Na2O", "K2O", "P2O5")
INDEX_INPUTS = (*MAJOR, "BaO", "SrO")
REQUIRED = ("SiO2", "TiO2", "Al2O3", "MnO", "MgO", "CaO", "Na2O", "K2O", "P2O5")
IRON = ("FeOT", "Fe2O3T", "FeO", "Fe2O3")
MARKERS = {0: ("s", False), 1: ("o", False), 2: ("^", False), 3: ("+", False), 4: ("x", False), 5: ("D", False), 6: ("v", False), 7: ("s", False), 8: ("*", False), 9: ("D", False), 10: ("o", False), 11: ("v", False), 12: ("s", False), 13: ("o", False), 14: ("s", False), 15: ("s", True), 16: ("o", True), 17: ("^", True), 18: ("D", True), 19: ("o", True), 20: (".", True), 21: ("o", True), 22: ("s", True), 23: ("D", True), 24: ("^", True), 25: ("v", True)}
CUSTOM_MARKERS = {"rectangle-open": ("s", False), "rectangle-solid": ("s", True), "pentagon-open": ("p", False), "pentagon-solid": ("p", True), "hexagon-open": ("h", False), "hexagon-solid": ("h", True), "star-open": ("*", False), "star-solid": ("*", True)}
LOCK = threading.Lock()
FONT_CACHE = None


def display_text(text, base_dir=None):
    if re.search(r"[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]", text):
        import arabic_reshaper
        from bidi.algorithm import get_display
        return get_display(arabic_reshaper.reshape(text), base_dir=base_dir)
    return text


def resolve_color(value):
    text = str(value).strip() if value is not None else ""
    if re.fullmatch(r"#[0-9a-fA-F]{6}", text):
        return text
    if not re.fullmatch(r"[0-9]+", text):
        return "#2563eb"
    code = int(text)
    if not 1 <= code <= 49:
        return "#2563eb"
    row, column = (code - 1) % 7, (code - 1) // 7
    if row == 0:
        return ("#000000", "#666666", "#808080", "#999999", "#b3b3b3", "#cccccc", "#e6e6e6")[column]
    level = (0, 96, 128, 160, 192, 224, 255)[column] if column else (204 if row == 2 else 255)
    channels = ((1, 0, 0), (0, 1, 0), (0, 0, 1), (0, 1, 1), (1, 0, 1), (1, 1, 0))[row - 1]
    return "#" + "".join(f"{channel * level:02x}" for channel in channels)


def available_fonts(refresh=False):
    global FONT_CACHE
    with LOCK:
        if FONT_CACHE is None or refresh:
            known = {entry.fname for entry in font_manager.fontManager.ttflist}
            for path in font_manager.findSystemFonts():
                if path not in known:
                    try:
                        font_manager.fontManager.addfont(path)
                    except (OSError, RuntimeError, ValueError):
                        continue
            FONT_CACHE = sorted({entry.name for entry in font_manager.fontManager.ttflist}, key=str.casefold)
        return FONT_CACHE.copy()


def prepare_harker(payload):
    if payload.get("index"):
        return prepare_index_plot(payload)
    if payload.get("trace"):
        return prepare_trace_plot(payload)
    columns, rows = payload.get("columns"), payload.get("rows")
    if not isinstance(columns, list) or not isinstance(rows, list) or not rows:
        raise ValueError("A nonempty table is required.")
    if any(not isinstance(row, dict) for row in rows):
        raise ValueError("Every sample must be an object.")
    parsed = {col: parse_chemical_header(col) for col in columns if isinstance(col, str)}
    recognised = {col: item for col, item in parsed.items() if item["normalized"] in MAJOR}
    x = payload.get("x")
    ys = payload.get("ys")
    if x not in recognised or not isinstance(ys, list) or not ys or len(ys) > 12 or len(set(ys)) != len(ys):
        raise ValueError("Choose an oxide X axis and between 1 and 12 distinct Y axes.")
    if any(col not in recognised or col == x for col in ys):
        raise ValueError("Y axes must be distinct oxide columns different from X.")
    basis = payload.get("basis", "raw")
    if basis not in ("raw", "anhydrous"):
        raise ValueError("Unknown data basis.")
    relevant = [x, *ys]
    components = []
    incomplete_count = 0
    if basis == "anhydrous":
        from pyrolite.comp.codata import renormalise
        by_name = {}
        for col, item in recognised.items():
            by_name.setdefault(item["normalized"], []).append(col)
        missing = [name for name in REQUIRED if name not in by_name]
        irons = [name for name in IRON if name in by_name]
        if not irons:
            missing.append("iron oxide")
        if any(len(columns_for_name) != 1 for columns_for_name in by_name.values()):
            raise ValueError("Anhydrous normalization requires one unambiguous column per oxide.")
        total_iron = [name for name in ("FeOT", "Fe2O3T") if name in irons]
        if len(total_iron) > 1 or (total_iron and len(irons) > 1):
            raise ValueError("Ambiguous iron: total iron and other iron columns cannot be normalized together. Keep only the intended iron representation.")
        if (missing or not irons) and not payload.get("allow_partial_oxides", False):
            raise ValueError("Incomplete oxide set. Missing: " + (", ".join(missing) or "none") + ". Enable normalization with available oxides to proceed with an explicitly partial composition.")
        names = [name for name in REQUIRED if name in by_name] + irons
        components = [by_name[name][0] for name in names]
        if any(col not in components for col in relevant):
            raise ValueError("Selected axes must belong to the normalization components.")
        relevant = components
    for col in relevant:
        unit = recognised[col]["unit"]
        if unit not in (None, "%"):
            raise ValueError(f"Column '{col}' has unit '{unit}'; major oxides must be in wt.%.")
    frame = pd.DataFrame.from_records(rows, columns=relevant)
    for col in relevant:
        frame[col] = pd.to_numeric(frame[col], errors="coerce")
    frame = frame.replace([np.inf, -np.inf], np.nan)
    frame = frame.mask(frame < 0)
    valid_input = frame.copy() if payload.get("include_audit") else None
    if basis == "anhydrous":
        complete = frame.notna().all(axis=1) & (frame.sum(axis=1) > 0)
        incomplete_count = int((~complete).sum())
        valid = (frame.sum(axis=1) > 0) if payload.get("allow_incomplete_rows", False) else complete
        with warnings.catch_warnings():
            warnings.filterwarnings("ignore", message="Non-positive entries found.*")
            frame = renormalise(frame.where(valid), components=components, scale=100)
    return frame, {"x": x, "ys": ys, "basis": basis, "components": components, "total": len(rows), "missing": missing if basis == "anhydrous" else [], "incomplete_count": incomplete_count, "valid_input": valid_input}


def prepare_trace_plot(payload):
    columns, rows, x, ys = (payload.get(key) for key in ("columns", "rows", "x", "ys"))
    if not isinstance(columns, list) or not isinstance(rows, list) or not rows or any(not isinstance(row, dict) for row in rows):
        raise ValueError("A nonempty table is required.")
    parsed = {column: parse_chemical_header(column) for column in columns if isinstance(column, str)}
    allowed = {column: item for column, item in parsed.items() if item["category"] == "element" or item["normalized"] in MAJOR}
    if x not in allowed or allowed[x]["normalized"] not in ("Zr", "Th", "Nb", "Y", "Yb", "Cr", "Ni") or allowed[x]["category"] != "element":
        raise ValueError("Choose a supported trace-element X axis.")
    if not isinstance(ys, list) or not ys or len(ys) > 12 or len(set(ys)) != len(ys) or any(column not in allowed or column == x for column in ys):
        raise ValueError("Choose between 1 and 12 distinct chemical Y axes different from X.")
    if payload.get("basis", "raw") != "raw":
        raise ValueError("Trace-element diagrams require values as reported.")
    units = {}
    for column in [x, *ys]:
        item = allowed[column]
        expected = ("ppm", "ug/g", "µg/g", "mg/kg", "g/t") if item["category"] == "element" else ("%",)
        if item["unit"] not in expected:
            raise ValueError(f"Column '{column}' must be in {'ppm' if item['category'] == 'element' else 'wt.%'}.")
        units[column] = "ppm" if item["category"] == "element" else "wt.%"
    frame = pd.DataFrame.from_records(rows, columns=[x, *ys])
    for column in frame:
        frame[column] = pd.to_numeric(frame[column], errors="coerce")
    frame = frame.replace([np.inf, -np.inf], np.nan).mask(lambda values: values < 0)
    return frame, {"x": x, "ys": ys, "basis": "raw", "components": [], "total": len(rows), "missing": [],
                   "incomplete_count": 0, "valid_input": frame.copy() if payload.get("include_audit") else None,
                   "trace": True, "units": units}


def prepare_index_plot(payload):
    from modules.Differentiation import DEFINITIONS, calculate_index

    name, columns, rows, ys = (payload.get(key) for key in ("index", "columns", "rows", "ys"))
    if name not in DEFINITIONS:
        raise ValueError("Unknown differentiation index.")
    if payload.get("basis", "raw") != "raw":
        raise ValueError("Index diagrams currently require values as reported.")
    if not isinstance(columns, list) or not isinstance(rows, list) or not rows or any(not isinstance(row, dict) for row in rows):
        raise ValueError("A nonempty table is required.")
    recognised = {column: parse_chemical_header(column) for column in columns if isinstance(column, str)}
    recognised = {column: item for column, item in recognised.items() if item["normalized"] in INDEX_INPUTS}
    if name == "cia":
        for column in columns:
            if isinstance(column, str) and re.fullmatch(r"\s*CaO[_ ]silicate\s*(?:\(\s*(?:wt\.?\s*)?%\s*\)|(?:wt\.?\s*)?%)?\s*", column, re.IGNORECASE):
                recognised[column] = {"normalized": "CaO_silicate", "unit": "%"}
    if name == "di":
        for column in columns:
            if not isinstance(column, str):
                continue
            match = re.fullmatch(r"\s*(qz|or|ab|ne|lc|kp)\s*(?:\(\s*(?:wt\.?\s*)?%\s*\)|(?:wt\.?\s*)?%)?\s*", column, re.IGNORECASE)
            if match:
                canonical = {"qz": "Qz", "or": "Or", "ab": "Ab", "ne": "Ne", "lc": "Lc", "kp": "Kp"}[match.group(1).lower()]
                recognised[column] = {"normalized": canonical, "unit": "%"}
    if not isinstance(ys, list) or not ys or len(ys) > len(MAJOR) or len(set(ys)) != len(ys) or any(column not in recognised or recognised[column]["normalized"] not in MAJOR for column in ys):
        raise ValueError(f"Choose between 1 and {len(MAJOR)} distinct oxide Y axes.")
    by_name = {}
    for column, item in recognised.items():
        if item["unit"] not in (None, "%"):
            raise ValueError(f"Column '{column}' must be in wt.%.")
        if item["normalized"] in by_name:
            raise ValueError(f"Multiple {item['normalized']} columns; choose an unambiguous dataset.")
        by_name[item["normalized"]] = column
    traces = [calculate_index(name, {key: row.get(column) for key, column in by_name.items()}) for row in rows]
    if not any(trace["value"] is not None for trace in traces):
        reasons = list(dict.fromkeys(trace["reason"] for trace in traces if trace["reason"]))
        raise ValueError("No sample has a valid index. " + "; ".join(reasons[:3]))
    x = str(payload.get("x") or name)
    if x in recognised:
        raise ValueError("The index name conflicts with an oxide column.")
    frame = pd.DataFrame.from_records(rows, columns=ys)
    for column in ys:
        frame[column] = pd.to_numeric(frame[column], errors="coerce")
    frame = frame.replace([np.inf, -np.inf], np.nan).mask(lambda values: values < 0)
    frame[x] = [trace["value"] for trace in traces]
    return frame, {"x": x, "ys": ys, "basis": "raw", "components": [], "total": len(rows), "missing": [],
                   "incomplete_count": 0, "index": name, "traces": traces, "by_name": by_name}


def harker_audit(payload, frame, info):
    if info.get("index"):
        samples = []
        for position, trace in enumerate(info["traces"]):
            panels = {}
            for column in info["ys"]:
                value = frame.iloc[position][column]
                plotted = trace["value"] is not None and pd.notna(value)
                panels[column] = {"plotted": plotted, "x": trace["value"], "y": float(value) if pd.notna(value) else None,
                                  "reason": None if plotted else trace["reason"] or f"Invalid {column}."}
            samples.append({"input": {column: payload["rows"][position].get(column) for column in info["by_name"].values()},
                            "index_calculation": trace, "panels": panels})
        return {"engine": "GeoCodile server", "basis": "raw", "unit": "wt.% (assumed when not specified)",
                "x": info["x"], "y": info["ys"], "formula": info["traces"][0]["formula"], "samples": samples}
    columns = info["components"] if info["basis"] == "anhydrous" else [info["x"], *info["ys"]]
    samples = []
    for index, row in enumerate(payload["rows"]):
        cleaned = {column: None if pd.isna(info["valid_input"].iloc[index][column]) else float(info["valid_input"].iloc[index][column]) for column in columns}
        values = {column: None if pd.isna(frame.iloc[index][column]) else float(frame.iloc[index][column]) for column in columns}
        total = sum(value for value in cleaned.values() if value is not None) if info["basis"] == "anhydrous" else None
        panels = {}
        for column in info["ys"]:
            plotted = values[info["x"]] is not None and values[column] is not None
            invalid = [key for key in columns if cleaned[key] is None]
            reason = None
            if not plotted:
                if info["basis"] == "anhydrous" and not total:
                    reason = "No positive component sum"
                elif info["basis"] == "anhydrous" and not payload.get("allow_incomplete_rows") and invalid:
                    reason = "Incomplete composition: " + ", ".join(invalid)
                else:
                    reason = "Missing, nonnumeric, nonfinite or negative axis value: " + ", ".join(key for key in (info["x"], column) if cleaned[key] is None)
            panels[column] = {"plotted": plotted, "x": values[info["x"]], "y": values[column], "reason": reason}
        samples.append({"input": {column: row.get(column) for column in columns}, "valid_input": cleaned,
                        "component_sum": total, "normalized": values if info["basis"] == "anhydrous" else None, "panels": panels})
    return {"engine": "GeoCodile server (pandas and pyrolite)", "basis": info["basis"], "unit": info.get("units", "wt.% (assumed when not specified)"),
            "x": info["x"], "y": info["ys"], "components": info["components"], "missing_components": info["missing"],
            "formula": "normalized oxide = valid input oxide / sum of valid components × 100" if info["basis"] == "anhydrous" else "Values are plotted as reported; no normalization is applied.",
            "allow_partial_oxides": bool(payload.get("allow_partial_oxides")), "allow_incomplete_rows": bool(payload.get("allow_incomplete_rows")), "samples": samples}


def prepare_index_preview(payload):
    if not payload.get("index"):
        raise ValueError("An index is required for this preview.")
    frame, info = prepare_index_plot(payload)
    values = [None if pd.isna(value) else float(value) for value in frame[info["x"]]]
    return {"values": values, "audit": harker_audit(payload, frame, info)}


def marker_for(value):
    text = str(value if value is not None else "19")
    if text.isdigit() and int(text) in MARKERS:
        return MARKERS[int(text)]
    if text in CUSTOM_MARKERS:
        return CUSTOM_MARKERS[text]
    match = re.fullmatch(r"text:(upper|lower|number|roman):([A-Za-z0-9]{1,15})", text)
    if match:
        return ("$" + match.group(2) + "$", True)
    return ("o", True)


def render_harker(payload):
    frame, info = prepare_harker(payload)
    settings = payload.get("settings") or {}
    if not isinstance(settings, dict):
        raise ValueError("Invalid plot settings.")
    font = settings.get("font", "DejaVu Sans")
    if not isinstance(font, str) or font not in available_fonts():
        raise ValueError("Font is not installed on the plotting system. Refresh the font list.")
    font_weight = "bold" if settings.get("font_bold") is True else "normal"
    font_style = "italic" if settings.get("font_italic") is True else "normal"
    def numeric_setting(name, default, low, high):
        try:
            value = float(settings.get(name, default))
        except (TypeError, ValueError):
            raise ValueError(f"Invalid {name}.")
        if not math.isfinite(value) or not low <= value <= high:
            raise ValueError(f"{name} must be between {low} and {high}.")
        return value
    font_size = numeric_setting("font_size", 10, 5, 30)
    axis_width = numeric_setting("axis_width", 0.8, 0.3, 5)
    tick_length = numeric_setting("tick_length", 3.5, 0, 20)
    tick_width = numeric_setting("tick_width", 0.8, 0.3, 5)
    grid_width = numeric_setting("grid_width", 0.7, 0.2, 5)
    tick_direction = settings.get("ticks", "out")
    grid_style = settings.get("grid_style", "solid")
    grid_color = settings.get("grid_color", "#dddddd")
    if tick_direction not in ("in", "out", "inout", "none") or grid_style not in ("solid", "dashed", "dotted") or not isinstance(grid_color, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", grid_color):
        raise ValueError("Invalid axis or grid settings.")
    symbol_size = numeric_setting("symbol_size", 60, 2, 400)
    legend_width = numeric_setting("legend_width", 0.9, 0.2, 1)
    legend_font_size = numeric_setting("legend_font_size", font_size, 5, 40)
    legend_symbol_size = numeric_setting("legend_symbol_size", symbol_size, 2, 400)
    legend_align = settings.get("legend_align", "left")
    if legend_align not in ("left", "right"):
        raise ValueError("Invalid legend alignment.")
    legend_background_color = settings.get("legend_background_color", "#ffffff")
    legend_border_color = settings.get("legend_border_color", "#cccccc")
    if any(not isinstance(color, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", color) for color in (legend_background_color, legend_border_color)):
        raise ValueError("Invalid legend colors.")
    legend_border_width = numeric_setting("legend_border_width", 1, 0.2, 5)
    legend_row_spacing = numeric_setting("legend_row_spacing", 1, 0.75, 3)
    legend_font = settings.get("legend_font") or font
    legend_weight = "bold" if settings.get("legend_bold", settings.get("font_bold")) else "normal"
    legend_style = "italic" if settings.get("legend_italic", settings.get("font_italic")) else "normal"
    if not isinstance(legend_font, str) or legend_font not in available_fonts():
        raise ValueError("Legend font is not installed on the plotting system.")
    legend_labels = settings.get("legend_labels") or {}
    if not isinstance(legend_labels, dict) or any(not isinstance(key, str) or not key.isdigit() or not isinstance(value, str) for key, value in legend_labels.items()):
        raise ValueError("Invalid legend labels.")
    sample_labels = settings.get("sample_labels") or {}
    if not isinstance(sample_labels, dict) or any(not isinstance(key, str) or not key.isdigit() or not isinstance(value, str) or len(value) > 500 for key, value in sample_labels.items()):
        raise ValueError("Invalid sample labels.")
    legend_item_styles = settings.get("legend_item_styles") or {}
    if not isinstance(legend_item_styles, dict):
        raise ValueError("Invalid legend item styles.")
    for key, style in legend_item_styles.items():
        if not isinstance(key, str) or not key.isdigit() or not isinstance(style, dict):
            raise ValueError("Invalid legend item styles.")
        if "font" in style and (not isinstance(style["font"], str) or style["font"] not in available_fonts()):
            raise ValueError("Legend item font is not installed on the plotting system.")
        if "size" in style:
            try:
                item_size = float(style["size"])
            except (TypeError, ValueError):
                raise ValueError("Invalid legend item font size.")
            if not math.isfinite(item_size) or not 5 <= item_size <= 40:
                raise ValueError("Invalid legend item font size.")
        if "symbol_size" in style:
            try:
                item_symbol_size = float(style["symbol_size"])
            except (TypeError, ValueError):
                raise ValueError("Invalid legend item symbol size.")
            if not math.isfinite(item_symbol_size) or not 2 <= item_symbol_size <= 400:
                raise ValueError("Invalid legend item symbol size.")
    title_size = numeric_setting("title_size", 11, 5, 40)
    x_label_size = numeric_setting("x_label_size", font_size, 5, 40)
    x_tick_size = numeric_setting("x_tick_size", font_size, 5, 40)
    axis_settings = settings.get("y_axes") or {}
    if not isinstance(axis_settings, dict):
        raise ValueError("Invalid Y axis settings.")
    def limits(options):
        result = []
        for name in ("min", "max"):
            value = options.get(name)
            if value is None or value == "":
                result.append(None)
                continue
            try:
                value = float(value)
            except (TypeError, ValueError):
                raise ValueError("Axis limits must be numbers.")
            if not math.isfinite(value):
                raise ValueError("Axis limits must be finite.")
            result.append(value)
        if all(value is not None for value in result) and result[0] >= result[1]:
            raise ValueError("Axis minimum must be less than maximum.")
        return result
    x_limits = limits({"min": settings.get("x_min"), "max": settings.get("x_max")})
    legend_position = settings.get("legend_position")
    if legend_position is not None:
        if (not isinstance(legend_position, list) or len(legend_position) != 2 or
                any(not isinstance(value, (int, float)) or not math.isfinite(value) or not 0 <= value <= 1 for value in legend_position)):
            raise ValueError("Invalid legend position.")
    dpi = numeric_setting("dpi", 140, 72, 600)
    output_format = settings.get("format", "png")
    if output_format not in ("png", "jpeg", "tiff", "svg", "pdf"):
        raise ValueError("Unsupported export format.")
    output_size = settings.get("output_size")
    page_size = None
    if output_size is not None:
        if not isinstance(output_size, dict) or output_size.get("unit") not in ("mm", "in", "px"):
            raise ValueError("Invalid output dimensions or unit.")
        try:
            dimensions = [float(output_size[key]) for key in ("width", "height")]
        except (KeyError, TypeError, ValueError):
            raise ValueError("Output width and height must be numbers.")
        if any(not math.isfinite(value) or value <= 0 for value in dimensions):
            raise ValueError("Output width and height must be positive.")
        unit = output_size["unit"]
        if unit == "px" and any(not value.is_integer() for value in dimensions):
            raise ValueError("Pixel dimensions must be whole numbers.")
        divisor = {"mm": 25.4, "in": 1, "px": dpi}[unit]
        page_size = [value / divisor for value in dimensions]
        if any(value < 0.1 or value > 100 for value in page_size):
            raise ValueError("Output dimensions must be between 0.1 and 100 inches.")
        if output_format in ("png", "jpeg", "tiff") and (any(value * dpi > 20000 for value in page_size) or math.prod(page_size) * dpi * dpi > 80000000):
            raise ValueError("Raster output exceeds 80 megapixels or 20,000 pixels per side; reduce the size or DPI.")
    rows = payload["rows"]
    legend_column = settings.get("legend_column")
    if legend_column is not None and (not isinstance(legend_column, str) or legend_column not in payload["columns"]):
        raise ValueError("Choose a valid column for the legend.")
    symbol_col = next((col for col in payload["columns"] if col.lower() == "symbol"), None)
    color_col = next((col for col in payload["columns"] if col.strip().lower() in ("color", "colour")), None)
    groups = {}
    legend_entries = {}
    valid_any = frame[info["x"]].notna() & frame[info["ys"]].notna().any(axis=1)
    fallback_symbols = set()
    for index, row in enumerate(rows):
        symbol = row.get(symbol_col) if symbol_col else 19
        marker = marker_for(symbol)
        if str(symbol) in {"7", "8", "9", "10", "11", "12", "13", "14", "rectangle-open", "rectangle-solid"}:
            fallback_symbols.add(str(symbol))
        if marker == ("o", True) and str(symbol) not in ("16", "19", "None", ""):
            fallback_symbols.add(str(symbol))
        color = resolve_color(row.get(color_col)) if color_col else "#2563eb"
        group = groups.setdefault(marker, {"indices": [], "colors": []})
        group["indices"].append(index)
        group["colors"].append(color)
        if legend_column and valid_any.iloc[index]:
            value = row.get(legend_column)
            if isinstance(value, (list, dict)):
                raise ValueError("Legend values must be text or numbers.")
            label = str(value).strip() if value is not None else ""
            legend_entries.setdefault((label or "(Unspecified)", marker, color), index)
    if len(legend_entries) > 24:
        raise ValueError("The legend has more than 24 group and symbol combinations; choose a more specific filter or grouping column.")
    count = len(info["ys"])
    cols = min(3, count)
    panels = math.ceil(count / cols)
    legend_columns = max(1, min(4, len(legend_entries), int(legend_width * cols * 410 / 180)))
    diagnostics = []
    with LOCK, matplotlib.rc_context({"font.family": [font, "DejaVu Sans"], "font.size": font_size, "font.weight": font_weight, "font.style": font_style, "axes.labelweight": font_weight, "axes.linewidth": axis_width, "xtick.major.width": axis_width, "ytick.major.width": axis_width}):
        largest_legend_font = max([legend_font_size] + [float(style.get("size", legend_font_size)) for style in legend_item_styles.values()])
        largest_legend_symbol = max([legend_symbol_size] + [float(style.get("symbol_size", legend_symbol_size)) for style in legend_item_styles.values()])
        row_height = max(largest_legend_font * 1.333 + 8, math.sqrt(largest_legend_symbol) * 1.3 + 8, 26 * legend_row_spacing)
        header_height = max(30, legend_font_size * 1.333 + 12)
        legend_height = (math.ceil(len(legend_entries) / legend_columns) * (row_height + 4) + header_height + 15) / 100 if legend_entries else 0
        figure, axes = plt.subplots(panels, cols, figsize=(4.1 * cols, 3.45 * panels + 0.45 + legend_height), squeeze=False)
        try:
            for axis, y in zip(axes.flat, info["ys"]):
                valid = frame[info["x"]].notna() & frame[y].notna()
                diagnostics.append({"column": y, "plotted": int(valid.sum()), "excluded": int((~valid).sum())})
                x_values = frame[info["x"]].to_numpy()
                y_values = frame[y].to_numpy()
                valid_values = valid.to_numpy()
                for marker, group in groups.items():
                    indices = np.asarray(group["indices"])
                    selected = valid_values[indices]
                    if not selected.any():
                        continue
                    indices = indices[selected]
                    colors = np.asarray(group["colors"])[selected]
                    shape, filled = marker
                    style = {"color": colors} if shape in ("+", "x") or shape.startswith("$") else {
                        "facecolors": colors if filled else "none", "edgecolors": colors}
                    axis.scatter(x_values[indices], y_values[indices], marker=shape, s=symbol_size,
                                 linewidths=0.8, alpha=0.85, **style)
                options = axis_settings.get(y) or {}
                if not isinstance(options, dict):
                    raise ValueError("Invalid Y axis settings.")
                def y_size(name):
                    try:
                        value = float(options.get(name) or font_size)
                    except (TypeError, ValueError):
                        raise ValueError("Invalid Y axis font size.")
                    if not math.isfinite(value) or not 5 <= value <= 40:
                        raise ValueError("Y axis font size must be between 5 and 40.")
                    return value
                def trace_label(column):
                    return column if re.search(r"(?:wt\.?\s*%|%|ppm|ug/g|µg/g|mg/kg|g/t)[\s)\]]*$", column, re.IGNORECASE) else f"{column} ({info['units'][column]})"
                x_default = trace_label(info["x"]) if info.get("trace") else f"{info['x']} (wt.%)"
                y_default = trace_label(y) if info.get("trace") else f"{y} (wt.%)"
                axis.set_xlabel(settings.get("x_label") or x_default, fontsize=x_label_size,
                                fontweight="bold" if settings.get("x_label_bold", settings.get("font_bold")) else "normal",
                                fontstyle="italic" if settings.get("x_label_italic", settings.get("font_italic")) else "normal")
                axis.set_ylabel(options.get("label") or y_default, fontsize=y_size("label_size"),
                                fontweight="bold" if options.get("label_bold", settings.get("font_bold")) else "normal",
                                fontstyle="italic" if options.get("label_italic", settings.get("font_italic")) else "normal")
                axis.tick_params(axis="x", labelsize=x_tick_size, direction="out" if tick_direction == "none" else tick_direction, length=0 if tick_direction == "none" else tick_length, width=tick_width)
                axis.tick_params(axis="y", labelsize=y_size("tick_size"), direction="out" if tick_direction == "none" else tick_direction, length=0 if tick_direction == "none" else tick_length, width=tick_width)
                axis.set_xlim(*x_limits)
                axis.set_ylim(*limits(options))
                if settings.get("grid", True):
                    axis.grid(True, color=grid_color, linewidth=grid_width, linestyle={"solid": "-", "dashed": "--", "dotted": ":"}[grid_style])
                else:
                    axis.grid(False)
                for key, label in sample_labels.items():
                    index = int(key)
                    if index >= len(frame) or not valid_values[index] or not label:
                        continue
                    x_value, y_value = x_values[index], y_values[index]
                    if axis.get_xlim()[0] <= x_value <= axis.get_xlim()[1] and axis.get_ylim()[0] <= y_value <= axis.get_ylim()[1]:
                        axis.annotate(display_text(label), (x_value, y_value), xytext=(6, 6), textcoords="offset points", fontsize=font_size, ha="left", va="bottom")
                if not valid.any():
                    axis.text(0.5, 0.5, "No valid samples", transform=axis.transAxes, ha="center")
            for axis in list(axes.flat)[count:]:
                axis.set_visible(False)
            title = "As reported" if info["basis"] == "raw" else "Anhydrous: available major oxides normalized to 100 wt.%"
            if info["basis"] == "anhydrous" and (info["missing"] or (info["incomplete_count"] and payload.get("allow_incomplete_rows"))):
                title += " — partial compositions"
            figure_width = cols * 410
            figure_height = panels * 345 + 45 + legend_height * 100
            figure.suptitle(settings.get("title") or f"{info['x']} variation diagrams — {title}", fontsize=title_size,
                            fontweight="bold" if settings.get("title_bold", settings.get("font_bold")) else "normal",
                            fontstyle="italic" if settings.get("title_italic", settings.get("font_italic")) else "normal",
                            y=1 - 20 / figure_height, va="center")
            renderer = figure.canvas.get_renderer()
            for panel, (axis, y) in enumerate(zip(axes.flat, info["ys"])):
                options = axis_settings.get(y) or {}
                label_size = float(options.get("label_size") or font_size)
                tick_width = max((tick.get_window_extent(renderer).width for tick in axis.get_yticklabels() if tick.get_visible()), default=0)
                left_margin = max(78, tick_width + label_size * 1.333 + 23)
                bottom_margin = max(48, x_tick_size * 1.333 + x_label_size * 1.333 + 21)
                left = panel % cols * 410 + left_margin
                top = panel // cols * 345 + 56
                axis.set_position([left / figure_width, 1 - (top + 345 - 56 - bottom_margin) / figure_height,
                                   max(1, 410 - left_margin - 22) / figure_width, max(1, 345 - 56 - bottom_margin) / figure_height])
            legend = None
            ordered_indices = []
            if legend_entries:
                handles = []
                for (label, (shape, filled), color), index in legend_entries.items():
                    marker_size = float(legend_item_styles.get(str(index), {}).get("symbol_size", legend_symbol_size))
                    item_label = legend_labels.get(str(index), label)
                    display_label = display_text(item_label, "R" if legend_align == "right" else "L")
                    handles.append(Line2D([0], [0], linestyle="None", marker=shape, color=color,
                                          markerfacecolor=color if filled else "none", markeredgecolor=color,
                                          markersize=math.sqrt(marker_size), label=display_label, alpha=0.85))
                positions = [index for column in range(legend_columns) for index in range(column, len(handles), legend_columns)]
                ordered_indices = [list(legend_entries.values())[index] for index in positions]
                handles = [handles[index] for index in positions]
                center_x, center_y = legend_position if legend_position is not None else (0.5, legend_height * 50 / figure_height)
                legend_options = {"loc": "center left", "borderaxespad": 0,
                                  "bbox_to_anchor": (center_x - legend_width / 2, center_y, legend_width, 0),
                                  "bbox_transform": figure.transFigure, "mode": "expand"}
                legend = figure.legend(handles=handles, title="Legend", ncols=legend_columns, frameon=True,
                                       markerfirst=legend_align == "left",
                                       prop={"family": legend_font, "size": legend_font_size, "weight": legend_weight, "style": legend_style}, title_fontsize=legend_font_size,
                                       labelspacing=max(0, row_height / (legend_font_size * 1.333) - 1), **legend_options)
                frame = legend.get_frame()
                frame.set_alpha(None)
                frame.set_facecolor(legend_background_color if settings.get("legend_background", True) else "none")
                frame.set_edgecolor(legend_border_color if settings.get("legend_border", True) else "none")
                frame.set_linewidth(legend_border_width)
                legend.get_title().set_fontfamily([legend_font, "DejaVu Sans"])
                legend.get_title().set_fontweight(legend_weight)
                legend.get_title().set_fontstyle(legend_style)
                for index, text in zip(ordered_indices, legend.get_texts()):
                    style = legend_item_styles.get(str(index), {})
                    text.set_fontfamily([style.get("font", legend_font), "DejaVu Sans"])
                    text.set_fontsize(float(style.get("size", legend_font_size)))
                    text.set_fontweight("bold" if style.get("bold", settings.get("legend_bold", settings.get("font_bold"))) else "normal")
                    text.set_fontstyle("italic" if style.get("italic", settings.get("legend_italic", settings.get("font_italic"))) else "normal")
                legend.set_in_layout(False)
                figure.canvas.draw()
                renderer = figure.canvas.get_renderer()
                cell_width = legend_width * figure_width / legend_columns
                for text in legend.get_texts():
                    available = max(1, cell_width - math.sqrt(largest_legend_symbol) * 1.3 - 22)
                    measured = text.get_window_extent(renderer).width
                    if measured > available:
                        text.set_fontsize(text.get_fontsize() * available / measured)
            if page_size:
                original_width, original_height = figure.get_size_inches()
                scale = min(page_size[0] / original_width, page_size[1] / original_height)
                content_width = original_width * scale / page_size[0]
                content_height = original_height * scale / page_size[1]
                offset_x, offset_y = (1 - content_width) / 2, (1 - content_height) / 2
                for axis in axes.flat:
                    position = axis.get_position()
                    axis.set_position([offset_x + position.x0 * content_width, offset_y + position.y0 * content_height,
                                       position.width * content_width, position.height * content_height])
                title_artist = figure._suptitle
                if title_artist is not None:
                    title_x, title_y = title_artist.get_position()
                    title_artist.set_position((offset_x + title_x * content_width, offset_y + title_y * content_height))
                if legend is not None:
                    legend.set_bbox_to_anchor((offset_x + (center_x - legend_width / 2) * content_width,
                                               offset_y + center_y * content_height, legend_width * content_width, 0), transform=figure.transFigure)
                for artist in figure.findobj():
                    if isinstance(artist, Text):
                        artist.set_fontsize(artist.get_fontsize() * scale)
                    elif isinstance(artist, Line2D):
                        artist.set_linewidth(artist.get_linewidth() * scale)
                        artist.set_markersize(artist.get_markersize() * scale)
                    elif isinstance(artist, Collection):
                        if hasattr(artist, "get_sizes"):
                            artist.set_sizes(artist.get_sizes() * scale * scale)
                        artist.set_linewidths(artist.get_linewidths() * scale)
                    elif isinstance(artist, Patch):
                        artist.set_linewidth(artist.get_linewidth() * scale)
                figure.set_size_inches(*page_size)
            buffer = io.BytesIO()
            if output_format == "png":
                figure.set_dpi(dpi)
            figure.savefig(buffer, format=output_format, dpi=dpi)
            if output_format != "png":
                figure.canvas.draw()
            legend_bounds = None
            legend_items = []
            if legend is not None:
                bounds = legend.get_window_extent().transformed(figure.transFigure.inverted())
                legend_bounds = [bounds.x0, 1 - bounds.y1, bounds.width, bounds.height]
                renderer = figure.canvas.get_renderer()
                original_labels = {index: label for (label, _, _), index in legend_entries.items()}
                for index, text in zip(ordered_indices, legend.get_texts()):
                    item_bounds = text.get_window_extent(renderer).transformed(figure.transFigure.inverted())
                    legend_items.append({"id": index, "label": legend_labels.get(str(index), original_labels[index]), "bounds": [item_bounds.x0, 1 - item_bounds.y1, item_bounds.width, item_bounds.height]})
                legend_items.sort(key=lambda item: list(legend_entries.values()).index(item["id"]))
            points = []
            edit_regions = []
            if output_format == "png" and settings.get("interactive"):
                renderer = figure.canvas.get_renderer()
                if figure._suptitle is not None:
                    title_bounds = figure._suptitle.get_window_extent(renderer).expanded(1.1, 1.5).transformed(figure.transFigure.inverted())
                    edit_regions.append({"section": "title", "bounds": [title_bounds.x0, 1 - title_bounds.y1, title_bounds.width, title_bounds.height]})
                for axis, y in zip(axes.flat, info["ys"]):
                    valid = (frame[info["x"]].notna() & frame[y].notna()).to_numpy()
                    indices = np.flatnonzero(valid)
                    coordinates = np.column_stack((frame[info["x"]].to_numpy()[indices], frame[y].to_numpy()[indices]))
                    positions = figure.transFigure.inverted().transform(axis.transData.transform(coordinates))
                    bounds = axis.get_position()
                    tight = axis.get_tightbbox(renderer).transformed(figure.transFigure.inverted())
                    edit_regions.append({"section": "y-axes", "column": y, "bounds": [tight.x0, 1 - bounds.y1, max(0, bounds.x0 - tight.x0), bounds.height]})
                    edit_regions.append({"section": "x-axis", "bounds": [bounds.x0, 1 - bounds.y0, bounds.width, max(0, bounds.y0 - tight.y0)]})
                    edit_regions.append({"section": "panel", "column": y, "bounds": [bounds.x0, 1 - bounds.y1, bounds.width, bounds.height]})
                    for index, (x_position, y_position), (x_value, y_value) in zip(indices, positions, coordinates):
                        if bounds.x0 <= x_position <= bounds.x1 and bounds.y0 <= y_position <= bounds.y1:
                            points.append([int(index), round(float(x_position), 6), round(float(1 - y_position), 6), y, float(x_value), float(y_value)])
        finally:
            plt.close(figure)
    return {"image": base64.b64encode(buffer.getvalue()).decode("ascii"), "diagnostics": diagnostics,
            "basis": info["basis"], "components": info["components"], "total": info["total"],
            "fallback_symbols": sorted(fallback_symbols), "missing": info["missing"], "incomplete_count": info["incomplete_count"], "format": output_format, "legend_bounds": legend_bounds, "legend_items": legend_items, "points": points, "edit_regions": edit_regions, "audit": harker_audit(payload, frame, info) if payload.get("include_audit") else None}
