import base64
import io
import json
import os
import shutil
import subprocess
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

import pdfplumber
from PIL import Image

from modules.Harker import render_harker
from modules.SpiderExport import export_spider


ROOT = Path(__file__).resolve().parents[1]
FORMATS = {"png": "PNG", "jpeg": "JPEG", "tiff": "TIFF", "svg": "SVG", "pdf": "PDF"}


class PlotExportMatrixTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        node = os.environ.get("GEOCODILE_NODE") or shutil.which("node")
        if not node:
            raise unittest.SkipTest("Node.js is needed to generate real Spider and Classification SVG fixtures")
        result = subprocess.run([node, "tests/plot-export-fixtures.cjs"], cwd=ROOT, capture_output=True, text=True, check=True)
        cls.diagrams = json.loads(result.stdout)

    def export(self, family, output_format, size, dpi=100):
        settings = {"format": output_format, "dpi": dpi, "output_size": size}
        if family == "harker":
            payload = {"columns": ["SiO2", "MgO"], "rows": [{"SiO2": 50, "MgO": 8}], "x": "SiO2", "ys": ["MgO"], "settings": settings}
            result = render_harker(payload)
        else:
            result = export_spider({"svg": self.diagrams[family], "settings": settings})
        return base64.b64decode(result["image"])

    def test_all_families_export_all_formats_at_pixel_size(self):
        for family in ("harker", "spider", "classification", "classificationTernary"):
            for output_format, expected in FORMATS.items():
                with self.subTest(family=family, format=output_format):
                    content = self.export(family, output_format, {"width": 400, "height": 300, "unit": "px"})
                    if output_format in ("png", "jpeg", "tiff"):
                        with Image.open(io.BytesIO(content)) as image:
                            self.assertEqual(image.format, expected)
                            self.assertEqual(image.size, (400, 300))
                            self.assertAlmostEqual(image.info["dpi"][0], 100, delta=1)
                    elif output_format == "pdf":
                        with pdfplumber.open(io.BytesIO(content)) as document:
                            self.assertEqual(len(document.pages), 1)
                            self.assertAlmostEqual(document.pages[0].width, 288, delta=0.1)
                            self.assertAlmostEqual(document.pages[0].height, 216, delta=0.1)
                            if family == "classification":
                                self.assertIn("Basaltic", document.pages[0].extract_text())
                    else:
                        root = ET.fromstring(content)
                        self.assertTrue(root.tag.endswith("svg"))
                        self.assertTrue(root.attrib.get("viewBox"))
                        for dimension, expected_points in (("width", 288), ("height", 216)):
                            value = root.attrib[dimension]
                            points = float(value[:-2]) * (72 if value.endswith("in") else 1)
                            self.assertAlmostEqual(points, expected_points, delta=0.1)
                        if family == "classification":
                            self.assertIn("Basaltic", "".join(root.itertext()))

    def test_physical_sizes_and_orientations_match_raster_and_pdf(self):
        sizes = [({"width": 50.8, "height": 25.4, "unit": "mm"}, 2, 1),
                 ({"width": 1.5, "height": 2.5, "unit": "in"}, 1.5, 2.5),
                 ({"width": 210, "height": 297, "unit": "mm"}, 210 / 25.4, 297 / 25.4),
                 ({"width": 297, "height": 210, "unit": "mm"}, 297 / 25.4, 210 / 25.4)]
        for family in ("harker", "spider", "classification", "classificationTernary"):
            for size, width, height in sizes:
                with self.subTest(family=family, size=size):
                    png = self.export(family, "png", size, dpi=72)
                    with Image.open(io.BytesIO(png)) as image:
                        self.assertAlmostEqual(image.width, width * 72, delta=1)
                        self.assertAlmostEqual(image.height, height * 72, delta=1)
                    pdf = self.export(family, "pdf", size, dpi=72)
                    with pdfplumber.open(io.BytesIO(pdf)) as document:
                        self.assertAlmostEqual(document.pages[0].width, width * 72, delta=0.1)
                        self.assertAlmostEqual(document.pages[0].height, height * 72, delta=0.1)

    def test_automatic_sizes_and_invalid_settings(self):
        for family in ("harker", "spider", "classification", "classificationTernary"):
            with self.subTest(family=family):
                with Image.open(io.BytesIO(self.export(family, "png", None, dpi=100))) as image:
                    self.assertGreater(image.width, 0)
                    self.assertGreater(image.height, 0)
                for size in ({"width": 0, "height": 300, "unit": "px"}, {"width": 1.5, "height": 300, "unit": "px"}, {"width": 1, "height": 2, "unit": "km"}):
                    with self.subTest(size=size), self.assertRaises(ValueError):
                        self.export(family, "png", size)
                for dpi in (71, 601):
                    with self.subTest(dpi=dpi), self.assertRaises(ValueError):
                        self.export(family, "png", None, dpi=dpi)
                for dpi in (72, 600):
                    with self.subTest(dpi=dpi):
                        self.assertTrue(self.export(family, "svg", {"width": 400, "height": 300, "unit": "px"}, dpi=dpi))
                with self.assertRaises(ValueError):
                    self.export(family, "png", {"width": 20001, "height": 300, "unit": "px"}, dpi=300)
                with self.assertRaises(ValueError):
                    self.export(family, "bmp", None)

    def test_classification_text_spans_do_not_bypass_svg_validation(self):
        svg = self.diagrams["classification"].replace("<tspan ", '<tspan onclick="alert(1)" ', 1)
        with self.assertRaisesRegex(ValueError, "External SVG resources"):
            export_spider({"svg": svg})

    def test_classification_boundaries_are_clipped_in_raster_export(self):
        png = self.export("classificationClipping", "png", {"width": 990, "height": 625, "unit": "px"}, dpi=96)
        with Image.open(io.BytesIO(png)).convert("RGB") as image:
            self.assertEqual(image.getpixel((50, 315)), (255, 255, 255))
            self.assertNotEqual(image.getpixel((200, 315)), (255, 255, 255))
            self.assertEqual(image.getpixel((950, 315)), (255, 255, 255))


if __name__ == "__main__":
    unittest.main()
