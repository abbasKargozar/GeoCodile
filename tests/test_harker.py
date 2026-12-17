import base64
import io
import unittest
from unittest.mock import patch

import numpy as np
import matplotlib
from PIL import Image

from modules.Harker import Line2D, available_fonts, prepare_harker, prepare_index_preview, render_harker, resolve_color


class HarkerTests(unittest.TestCase):
    def test_grid_settings_are_used_in_svg_export(self):
        payload = {"columns": ["SiO2", "MgO"], "rows": [{"SiO2": 50, "MgO": 5}],
                   "x": "SiO2", "ys": ["MgO"], "basis": "raw",
                   "settings": {"format": "svg", "grid": True, "grid_color": "#123456", "grid_width": 2,
                                "grid_style": "dashed", "ticks": "in"}}
        svg = base64.b64decode(render_harker(payload)["image"]).decode()
        self.assertIn("#123456", svg)
        self.assertIn("stroke-dasharray", svg)
        payload["settings"]["grid"] = False
        self.assertNotIn("#123456", base64.b64decode(render_harker(payload)["image"]).decode())
        payload["settings"]["ticks"] = "invalid"
        with self.assertRaisesRegex(ValueError, "axis or grid"):
            render_harker(payload)

    def test_trace_axes_render_reported_values_and_panel_exclusions(self):
        for element in ("Zr", "Th", "Nb", "Y", "Yb", "Cr", "Ni"):
            with self.subTest(element=element):
                payload = {"columns": [element, "La (ppm)", "MgO"], "rows": [
                    {element: 100, "La (ppm)": 12, "MgO": 4},
                    {element: 110, "La (ppm)": "<2", "MgO": 5}],
                    "x": element, "ys": ["La (ppm)", "MgO"], "trace": True,
                    "basis": "raw", "include_audit": True, "settings": {"format": "svg"}}
                result = render_harker(payload)
                self.assertEqual([panel["plotted"] for panel in result["diagnostics"]], [1, 2])
                self.assertEqual(result["audit"]["samples"][0]["panels"]["La (ppm)"]["x"], 100)
                self.assertEqual(result["audit"]["unit"]["MgO"], "wt.%")
                self.assertIn(f"{element} (ppm)", base64.b64decode(result["image"]).decode())

    def test_trace_rejects_wrong_units_and_normalization(self):
        payload = {"columns": ["Zr (ppb)", "MgO"], "rows": [{"Zr (ppb)": 100, "MgO": 4}],
                   "x": "Zr (ppb)", "ys": ["MgO"], "trace": True}
        with self.assertRaisesRegex(ValueError, "must be in ppm"):
            prepare_harker(payload)
        payload.update(columns=["Zr", "MgO"], x="Zr", basis="anhydrous")
        with self.assertRaisesRegex(ValueError, "as reported"):
            prepare_harker(payload)

    def test_index_preview_matches_rendered_calculation_and_exclusions(self):
        payload = {"columns": ["MgO", "FeO", "SiO2"], "rows": [
            {"MgO": 8, "FeO": 5, "SiO2": 50}, {"MgO": None, "FeO": 5, "SiO2": 60}],
            "index": "mg_number", "x": "Mg#", "ys": ["SiO2"], "basis": "raw", "include_audit": True}
        preview = prepare_index_preview(payload)
        rendered = render_harker(payload)
        self.assertEqual(preview["audit"], rendered["audit"])
        self.assertAlmostEqual(preview["values"][0], 100 * (8 / 40.304) / (8 / 40.304 + 5 / 71.844))
        self.assertIsNone(preview["values"][1])
        self.assertFalse(preview["audit"]["samples"][1]["panels"]["SiO2"]["plotted"])

    def test_cia_larsen_and_di_plot_inputs(self):
        sample = {"SiO2": 49.26, "Al2O3": 13.64, "Fe2O3": 1.72, "FeO": 7.76, "MnO": 0.12,
                  "MgO": 8.31, "CaO": 8.42, "Na2O": 1.9, "K2O": 5.02, "BaO": 0.22, "SrO": 0.07, "P2O5": 0.75,
                  "Qz": 20, "Or": 25, "Ab": 30, "Ne": 0, "Lc": 0, "Kp": 0}
        for index in ("cia", "larsen", "di"):
            with self.subTest(index=index):
                payload = {"columns": list(sample), "rows": [sample], "index": index, "x": index,
                           "ys": ["SiO2"], "include_audit": True, "settings": {"format": "svg"}}
                result = render_harker(payload)
                self.assertEqual(result["diagnostics"][0]["plotted"], 1)
                self.assertIsNotNone(result["audit"]["samples"][0]["index_calculation"]["value"])

    def test_solidification_plot_and_audit_use_published_iron_convention(self):
        sample = {"MgO": 7.7, "FeO": 9.4, "Fe2O3": 2.8, "Na2O": 1.3, "K2O": 0.3, "SiO2": 49.7}
        payload = {"columns": list(sample), "rows": [sample, {**sample, "Fe2O3": None}],
                   "index": "solidification", "x": "Solidification Index", "ys": ["MgO", "SiO2"],
                   "basis": "raw", "include_audit": True, "settings": {"format": "svg"}}
        result = render_harker(payload)
        self.assertTrue(base64.b64decode(result["image"]).lstrip().startswith(b"<?xml"))
        self.assertEqual(result["diagnostics"], [{"column": "MgO", "plotted": 1, "excluded": 1},
                                                 {"column": "SiO2", "plotted": 1, "excluded": 1}])
        trace = result["audit"]["samples"][0]["index_calculation"]
        self.assertAlmostEqual(trace["value"], 100 * 7.7 / 21.5)
        self.assertEqual(trace["inputs_wt_percent"]["Fe2O3"], 2.8)
        self.assertIn("Missing Fe2O3", result["audit"]["samples"][1]["index_calculation"]["reason"])

    def test_index_plot_rejects_ambiguous_headers_and_normalization(self):
        payload = {"columns": ["MgO", "FeO", "MgO (%)"], "rows": [{"MgO": 1, "FeO": 2}],
                   "index": "mg_number", "x": "Mg#", "ys": ["MgO"], "basis": "raw"}
        with self.assertRaisesRegex(ValueError, "Multiple MgO"):
            prepare_harker(payload)
        payload["columns"] = ["MgO", "FeO"]
        payload["basis"] = "anhydrous"
        with self.assertRaisesRegex(ValueError, "as reported"):
            prepare_harker(payload)

    def test_index_plot_explains_when_all_samples_lack_required_inputs(self):
        payload = {"columns": ["MgO", "FeO"], "rows": [{"MgO": 7, "FeO": 8}],
                   "index": "solidification", "x": "Solidification Index", "ys": ["MgO"], "basis": "raw"}
        with self.assertRaisesRegex(ValueError, "Missing Fe2O3"):
            prepare_harker(payload)
    def test_each_major_oxide_axis_uses_the_selected_values(self):
        sample = {"SiO2": 48.29, "TiO2": 2.33, "Al2O3": 11.48, "MgO": 13.58, "CaO": 9.85}
        for x in sample:
            y = "MgO" if x == "SiO2" else "SiO2"
            with self.subTest(x=x):
                payload = {"columns": list(sample), "rows": [sample], "x": x, "ys": [y], "basis": "raw"}
                frame, _ = prepare_harker(payload)
                self.assertEqual(frame.loc[0, x], sample[x])
                self.assertEqual(frame.loc[0, y], sample[y])

    def test_published_kilauea_analysis_raw_and_rescaled_values(self):
        sample = {"SiO2": 48.29, "TiO2": 2.33, "Al2O3": 11.48, "Fe2O3": 1.59, "FeO": 10.03,
                  "MnO": 0.18, "MgO": 13.58, "CaO": 9.85, "Na2O": 1.90, "K2O": 0.44, "P2O5": 0.23}
        payload = {"columns": list(sample), "rows": [sample], "x": "SiO2", "ys": ["MgO"], "basis": "raw"}
        frame, _ = prepare_harker(payload)
        self.assertEqual(frame.loc[0, "SiO2"], 48.29)
        self.assertEqual(frame.loc[0, "MgO"], 13.58)
        payload["basis"] = "anhydrous"
        frame, info = prepare_harker(payload)
        total = sum(sample[column] for column in info["components"])
        self.assertAlmostEqual(frame.loc[0, "SiO2"], 100 * 48.29 / total)
        self.assertAlmostEqual(frame.loc[0, "MgO"], 100 * 13.58 / total)
        self.assertAlmostEqual(frame.loc[0].sum(), 100)

    def test_gcdkit_colors_and_hex_are_drawn_from_colour_column(self):
        self.assertEqual(resolve_color(1), "#000000")
        self.assertEqual(resolve_color("4"), "#0000ff")
        self.assertEqual(resolve_color(49), "#ffff00")
        self.assertEqual(resolve_color("#Ab12cd"), "#Ab12cd")
        self.assertEqual(resolve_color(50), "#2563eb")
        payload = {"columns": ["SiO2", "MgO", "Colour"], "rows": [
            {"SiO2": 50, "MgO": 8, "Colour": 4},
            {"SiO2": 55, "MgO": 5, "Colour": "#ff0000"}],
            "x": "SiO2", "ys": ["MgO"], "settings": {"format": "svg"}}
        svg = base64.b64decode(render_harker(payload)["image"]).decode()
        self.assertIn("#0000ff", svg)
        self.assertIn("#ff0000", svg)

    def test_raw_preserves_values_and_excludes_censored_per_panel(self):
        payload = {"columns": ["SiO2", "MgO", "CaO"], "rows": [
            {"SiO2": 50, "MgO": 8, "CaO": "<0.1"},
            {"SiO2": 60, "MgO": None, "CaO": 3}],
            "x": "SiO2", "ys": ["MgO", "CaO"], "basis": "raw"}
        frame, _ = prepare_harker(payload)
        self.assertEqual(frame.loc[0, "SiO2"], 50)
        result = render_harker(payload)
        self.assertEqual(result["diagnostics"], [{"column": "MgO", "plotted": 1, "excluded": 1},
                                                  {"column": "CaO", "plotted": 1, "excluded": 1}])
        self.assertTrue(base64.b64decode(result["image"]).startswith(b"\x89PNG\r\n\x1a\n"))

    def test_normalization_uses_complete_major_oxide_set_and_preserves_input(self):
        sample = {"SiO2": 50, "TiO2": 1, "Al2O3": 15, "FeOT": 10, "MnO": 0.2,
                  "MgO": 8, "CaO": 10, "Na2O": 3, "K2O": 1, "P2O5": 0.3}
        rows = [sample, {**sample, "MgO": None}]
        payload = {"columns": list(sample), "rows": rows, "x": "SiO2", "ys": ["MgO"], "basis": "anhydrous"}
        frame, info = prepare_harker(payload)
        self.assertAlmostEqual(frame.iloc[0].sum(), 100)
        self.assertAlmostEqual(frame.loc[0, "SiO2"], 50 / sum(sample.values()) * 100)
        self.assertTrue(frame.iloc[1].isna().all())
        self.assertEqual(sample["SiO2"], 50)
        self.assertEqual(len(info["components"]), 10)

    def test_incomplete_or_ambiguous_compositions_are_rejected(self):
        payload = {"columns": ["SiO2", "MgO"], "rows": [{"SiO2": 50, "MgO": 5}],
                   "x": "SiO2", "ys": ["MgO"], "basis": "anhydrous"}
        with self.assertRaisesRegex(ValueError, "Incomplete oxide set"):
            prepare_harker(payload)
        sample = {"SiO2": 50, "TiO2": 1, "Al2O3": 15, "FeOT": 10, "Fe2O3": 1, "MnO": 0.2,
                  "MgO": 8, "CaO": 10, "Na2O": 3, "K2O": 1, "P2O5": 0.3}
        payload.update(columns=list(sample), rows=[sample])
        with self.assertRaisesRegex(ValueError, "Ambiguous iron"):
            prepare_harker(payload)

    def test_partial_normalization_requires_explicit_options(self):
        payload = {"columns": ["SiO2", "MgO", "FeO", "Fe2O3"], "rows": [
            {"SiO2": 50, "MgO": 10, "FeO": 5, "Fe2O3": 5},
            {"SiO2": 60, "MgO": 10, "FeO": "<0.1", "Fe2O3": 5}],
            "x": "SiO2", "ys": ["MgO"], "basis": "anhydrous", "allow_partial_oxides": True}
        strict, info = prepare_harker(payload)
        self.assertAlmostEqual(strict.loc[0, "SiO2"], 50 / 70 * 100)
        self.assertTrue(strict.iloc[1].isna().all())
        self.assertEqual(info["incomplete_count"], 1)
        self.assertIn("Na2O", info["missing"])
        payload["allow_incomplete_rows"] = True
        partial, _ = prepare_harker(payload)
        self.assertAlmostEqual(partial.loc[1, "SiO2"], 60 / 75 * 100)
        self.assertTrue(np.isnan(partial.loc[1, "FeO"]))

    def test_audit_reports_actual_normalized_values_and_exclusions(self):
        payload = {"columns": ["SiO2", "MgO", "FeO"], "rows": [
            {"SiO2": 50, "MgO": 10, "FeO": 5}, {"SiO2": 60, "MgO": 10, "FeO": "<0.1"}],
            "x": "SiO2", "ys": ["MgO"], "basis": "anhydrous", "allow_partial_oxides": True, "include_audit": True}
        audit = render_harker(payload)["audit"]
        self.assertEqual(audit["samples"][0]["component_sum"], 65)
        self.assertAlmostEqual(audit["samples"][0]["normalized"]["SiO2"], 50 / 65 * 100)
        self.assertTrue(audit["samples"][0]["panels"]["MgO"]["plotted"])
        self.assertIn("FeO", audit["samples"][1]["panels"]["MgO"]["reason"])
        payload["allow_incomplete_rows"] = True
        audit = render_harker(payload)["audit"]
        self.assertTrue(audit["samples"][1]["panels"]["MgO"]["plotted"])
        self.assertEqual(audit["samples"][1]["component_sum"], 70)

    def test_export_formats_and_custom_settings(self):
        payload = {"columns": ["SiO2", "MgO"], "rows": [{"SiO2": 50, "MgO": 8}],
                   "x": "SiO2", "ys": ["MgO"], "settings": {"font": "DejaVu Serif", "font_size": 14,
                   "axis_width": 2, "symbol_size": 80, "dpi": 200}}
        for fmt, signature in (("png", b"\x89PNG"), ("jpeg", b"\xff\xd8\xff"), ("tiff", b"II*\x00"), ("pdf", b"%PDF"), ("svg", b"<?xml")):
            payload["settings"]["format"] = fmt
            content = base64.b64decode(render_harker(payload)["image"])
            self.assertTrue(content.startswith(signature))
            if fmt in ("png", "jpeg", "tiff"):
                self.assertAlmostEqual(Image.open(io.BytesIO(content)).info["dpi"][0], 200, delta=1)
        payload["settings"]["dpi"] = 10000
        with self.assertRaisesRegex(ValueError, "dpi"):
            render_harker(payload)

    def test_bold_italic_in_svg_export(self):
        payload = {"columns": ["SiO2", "MgO"], "rows": [{"SiO2": 50, "MgO": 8}],
                   "x": "SiO2", "ys": ["MgO"], "settings": {"format": "svg", "font_bold": True,
                   "font_italic": True, "title": "Styled title"}}
        with matplotlib.rc_context({"svg.fonttype": "none"}):
            svg = base64.b64decode(render_harker(payload)["image"]).decode()
        title = next(line for line in svg.splitlines() if "Styled title" in line)
        self.assertIn("italic", title)
        self.assertIn("700", title)
        payload["settings"].update({"title_bold": False, "title_italic": False, "x_label": "Custom X",
                                    "x_label_bold": False, "x_label_italic": True,
                                    "y_axes": {"MgO": {"label": "Custom Y", "label_bold": True, "label_italic": False}}})
        with matplotlib.rc_context({"svg.fonttype": "none"}):
            svg = base64.b64decode(render_harker(payload)["image"]).decode()
        title = next(line for line in svg.splitlines() if "Styled title" in line)
        x_label = next(line for line in svg.splitlines() if "Custom X" in line)
        y_label = next(line for line in svg.splitlines() if "Custom Y" in line)
        self.assertNotIn("italic", title)
        self.assertNotIn("700", title)
        self.assertIn("italic", x_label)
        self.assertNotIn("700", x_label)
        self.assertIn("700", y_label)
        self.assertNotIn("italic", y_label)

    def test_system_fonts_and_grouped_legend(self):
        fonts = available_fonts(refresh=True)
        self.assertIn("DejaVu Sans", fonts)
        payload = {"columns": ["SiO2", "MgO", "Group", "Symbol", "Color"], "rows": [
            {"SiO2": 50, "MgO": 8, "Group": "Basalt", "Symbol": 16, "Color": "#ff0000"},
            {"SiO2": 55, "MgO": 5, "Group": "Granite", "Symbol": 0, "Color": "#0000ff"},
            {"SiO2": 60, "MgO": None, "Group": "Not plotted"}],
            "x": "SiO2", "ys": ["MgO"], "settings": {"font": fonts[0], "format": "svg", "legend_column": "Group"}}
        with matplotlib.rc_context({"svg.fonttype": "none"}):
            svg = base64.b64decode(render_harker(payload)["image"]).decode()
        self.assertIn("Basalt", svg)
        self.assertIn("Granite", svg)
        self.assertNotIn("Not plotted", svg)
        payload["settings"]["legend_column"] = "Absent"
        with self.assertRaisesRegex(ValueError, "legend"):
            render_harker(payload)
        payload["settings"]["font"] = "A font that does not exist 12345"
        with self.assertRaisesRegex(ValueError, "Font is not installed"):
            render_harker(payload)

    def test_axis_settings_title_and_legend_position(self):
        payload = {"columns": ["SiO2", "MgO", "Group"], "rows": [
            {"SiO2": 50, "MgO": 8, "Group": "Basalt"}], "x": "SiO2", "ys": ["MgO"],
            "settings": {"format": "svg", "legend_column": "Group", "legend_position": [0.7, 0.6],
                         "title": "Custom title", "title_size": 16, "x_label": "Silica", "x_min": 40, "x_max": 60,
                         "y_axes": {"MgO": {"label": "Magnesia", "min": 0, "max": 10, "tick_size": 12}}}}
        with matplotlib.rc_context({"svg.fonttype": "none"}):
            result = render_harker(payload)
        svg = base64.b64decode(result["image"]).decode()
        for label in ("Custom title", "Silica", "Magnesia", "Legend", "Basalt"):
            self.assertIn(label, svg)
        self.assertNotIn(">Group<", svg)
        self.assertIsNotNone(result["legend_bounds"])
        payload["settings"]["y_axes"]["MgO"]["min"] = 11
        with self.assertRaisesRegex(ValueError, "minimum"):
            render_harker(payload)

    def test_legend_width_changes_layout_in_export(self):
        payload = {"columns": ["SiO2", "MgO", "Group"], "rows": [
            {"SiO2": 50 + index, "MgO": 5 + index, "Group": label}
            for index, label in enumerate(["A", "B", "C", "D"])],
            "x": "SiO2", "ys": ["MgO"],
            "settings": {"format": "svg", "legend_column": "Group", "legend_position": [0.5, 0.5], "legend_width": 1}}
        wide = render_harker(payload)["legend_bounds"]
        payload["settings"]["legend_width"] = 0.2
        narrow = render_harker(payload)["legend_bounds"]
        self.assertLess(narrow[2], wide[2])
        self.assertGreater(narrow[3], wide[3])
        payload["settings"]["legend_width"] = 0.1
        with self.assertRaisesRegex(ValueError, "legend_width"):
            render_harker(payload)

    def test_legend_background_and_border_in_export(self):
        payload = {"columns": ["SiO2", "MgO", "Group"], "rows": [{"SiO2": 50, "MgO": 8, "Group": "Basalt"}],
                   "x": "SiO2", "ys": ["MgO"], "settings": {"format": "svg", "legend_column": "Group",
                   "legend_background_color": "#123456", "legend_border_color": "#abcdef", "legend_border_width": 2}}
        svg = base64.b64decode(render_harker(payload)["image"]).decode()
        self.assertIn("#123456", svg)
        self.assertIn("#abcdef", svg)
        payload["settings"].update(legend_background=False, legend_border=False)
        svg = base64.b64decode(render_harker(payload)["image"]).decode()
        self.assertNotIn("#123456", svg)
        self.assertNotIn("#abcdef", svg)

    def test_edited_legend_label_and_font_in_export(self):
        payload = {"columns": ["SiO2", "MgO", "Group"], "rows": [
            {"SiO2": 50, "MgO": 8, "Group": "Basalt"}, {"SiO2": 55, "MgO": 6, "Group": "Granite"}],
            "x": "SiO2", "ys": ["MgO"], "settings": {"format": "svg", "legend_column": "Group",
            "legend_font": "DejaVu Sans", "legend_font_size": 18, "legend_row_spacing": 1.5, "legend_labels": {"1": "Edited"},
            "legend_symbol_size": 100, "legend_item_styles": {"1": {"font": "DejaVu Sans", "size": 24, "symbol_size": 400}}}}
        with matplotlib.rc_context({"svg.fonttype": "none"}), patch("modules.Harker.Line2D", wraps=Line2D) as line:
            result = render_harker(payload)
        self.assertEqual([call.kwargs["markersize"] for call in line.call_args_list], [10, 20])
        svg = base64.b64decode(result["image"]).decode()
        self.assertIn("Edited", svg)
        self.assertIn("24px", svg)
        self.assertNotIn(">Granite<", svg)
        self.assertEqual(result["legend_items"][1]["id"], 1)
        self.assertEqual(result["legend_items"][1]["label"], "Edited")

    def test_export_legend_position_and_long_labels(self):
        names = ["serpantinite", "termolite actinolite schist", "harzorgite serpantine", "wbstrite serpantine"]
        payload = {"columns": ["SiO2", "MgO", "CaO", "Al2O3", "Group"],
                   "rows": [{"SiO2": 50 + index, "MgO": 8, "CaO": 5, "Al2O3": 10, "Group": name} for index, name in enumerate(names)],
                   "x": "SiO2", "ys": ["MgO", "CaO", "Al2O3"], "settings": {"format": "png", "legend_column": "Group",
                   "legend_position": [0.5, 0.2], "legend_width": 0.45, "legend_font_size": 18}}
        result = render_harker(payload)
        left, top, width, height = result["legend_bounds"]
        self.assertAlmostEqual(left + width / 2, 0.5, delta=0.001)
        self.assertAlmostEqual(1 - top - height / 2, 0.2, delta=0.001)
        items = result["legend_items"]
        self.assertEqual([item["label"] for item in items], names)
        self.assertLess(items[0]["bounds"][0] + items[0]["bounds"][2], items[1]["bounds"][0])
        self.assertLess(items[1]["bounds"][0] + items[1]["bounds"][2], items[2]["bounds"][0])
        self.assertGreater(items[3]["bounds"][1], items[0]["bounds"][1])

    def test_custom_output_dimensions_for_raster_and_vector(self):
        payload = {"columns": ["SiO2", "MgO", "Group"], "rows": [{"SiO2": 50, "MgO": 8, "Group": "Basalt"}],
                   "x": "SiO2", "ys": ["MgO"], "settings": {"format": "png", "dpi": 100, "legend_column": "Group",
                   "legend_position": [0.5, 0.2], "output_size": {"width": 800, "height": 600, "unit": "px"}}}
        result = render_harker(payload)
        image = Image.open(io.BytesIO(base64.b64decode(result["image"])))
        self.assertEqual(image.size, (800, 600))
        self.assertAlmostEqual(result["legend_bounds"][0] + result["legend_bounds"][2] / 2, 0.5, delta=0.002)
        payload["settings"].update({"format": "svg", "output_size": {"width": 210, "height": 297, "unit": "mm"}})
        svg = base64.b64decode(render_harker(payload)["image"]).decode()
        self.assertIn('width="595.275591pt"', svg)
        self.assertIn('height="841.889764pt"', svg)
        payload["settings"]["output_size"] = {"width": -1, "height": 100, "unit": "px"}
        with self.assertRaisesRegex(ValueError, "positive"):
            render_harker(payload)

    def test_sample_labels_are_exported_for_valid_panels(self):
        payload = {"columns": ["SiO2", "MgO", "CaO"], "rows": [{"SiO2": 50, "MgO": 8, "CaO": 3}, {"SiO2": 55, "MgO": 6, "CaO": 2}],
                   "x": "SiO2", "ys": ["MgO", "CaO"], "settings": {"format": "svg", "sample_labels": {"0": "Rock-1"}}}
        with matplotlib.rc_context({"svg.fonttype": "none"}):
            svg = base64.b64decode(render_harker(payload)["image"]).decode()
        self.assertEqual(svg.count(">Rock-1</text>"), 2)
        payload["settings"]["sample_labels"] = {"bad": "invalid"}
        with self.assertRaisesRegex(ValueError, "sample labels"):
            render_harker(payload)

    def test_persian_legend_is_shaped_in_export_and_retains_editable_text(self):
        payload = {"columns": ["SiO2", "MgO", "Group"], "rows": [{"SiO2": 50, "MgO": 8, "Group": "سنگ بازالت"}],
                   "x": "SiO2", "ys": ["MgO"], "settings": {"format": "svg", "legend_column": "Group", "legend_align": "right"}}
        with matplotlib.rc_context({"svg.fonttype": "none"}), patch("modules.Harker.Line2D", wraps=Line2D) as line:
            result = render_harker(payload)
        self.assertNotEqual(line.call_args_list[0].kwargs["label"], "سنگ بازالت")
        self.assertEqual(result["legend_items"][0]["label"], "سنگ بازالت")
        self.assertIn(line.call_args_list[0].kwargs["label"], base64.b64decode(result["image"]).decode())
        payload["settings"]["legend_align"] = "invalid"
        with self.assertRaisesRegex(ValueError, "alignment"):
            render_harker(payload)

    def test_interaction_points_follow_normalized_values_and_axis_limits(self):
        payload = {"columns": ["SiO2", "MgO"], "rows": [{"SiO2": 50, "MgO": 10}, {"SiO2": 20, "MgO": 20}],
                   "x": "SiO2", "ys": ["MgO"], "basis": "anhydrous", "allow_partial_oxides": True,
                   "settings": {"interactive": True, "x_min": 70, "x_max": 90}}
        result = render_harker(payload)
        self.assertEqual(len(result["points"]), 1)
        index, x_position, y_position, column, x_value, y_value = result["points"][0]
        self.assertEqual((index, column), (0, "MgO"))
        self.assertTrue(0 < x_position < 1 and 0 < y_position < 1)
        self.assertAlmostEqual(x_value, 50 / 60 * 100)
        self.assertAlmostEqual(y_value, 10 / 60 * 100)

    def test_interactive_plot_exposes_axis_and_title_edit_regions(self):
        payload = {"columns": ["SiO2", "MgO", "CaO"], "rows": [{"SiO2": 50, "MgO": 5, "CaO": 8}],
                   "x": "SiO2", "ys": ["MgO", "CaO"], "settings": {"interactive": True}}
        regions = render_harker(payload)["edit_regions"]
        self.assertEqual([region.get("column") for region in regions if region["section"] == "y-axes"], ["MgO", "CaO"])
        self.assertEqual([region.get("column") for region in regions if region["section"] == "panel"], ["MgO", "CaO"])
        self.assertEqual(sum(region["section"] == "x-axis" for region in regions), 2)
        self.assertTrue(any(region["section"] == "title" for region in regions))
        self.assertTrue(all(len(region["bounds"]) == 4 for region in regions))

    def test_rejects_non_weight_percent_and_invalid_axis(self):
        payload = {"columns": ["SiO2 ppm", "MgO"], "rows": [{"SiO2 ppm": 50, "MgO": 5}],
                   "x": "SiO2 ppm", "ys": ["MgO"]}
        with self.assertRaisesRegex(ValueError, "wt.%"):
            prepare_harker(payload)
        payload["x"] = "MgO"
        with self.assertRaisesRegex(ValueError, "different from X"):
            prepare_harker(payload)


if __name__ == "__main__":
    unittest.main()
