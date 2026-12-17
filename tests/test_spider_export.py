import base64
import io
import unittest
from unittest import mock
import xml.etree.ElementTree as ET

import pdfplumber
from PIL import Image

from modules.SpiderExport import ExportDependencyError, MAX_SVG_CHARACTERS, MAX_SVG_TAGS, export_spider, load_cairosvg


SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect width="200" height="100" fill="white"/><line x1="10" y1="50" x2="190" y2="50" stroke="#ff0000"/><text x="20" y="35">Reference</text></svg>'


class ExportDependencyTests(unittest.TestCase):
    def test_missing_native_cairo_reports_actionable_dependency_error(self):
        with mock.patch("builtins.__import__", side_effect=OSError("cannot load cairo")):
            with self.assertRaisesRegex(ExportDependencyError, "Cairo native library"):
                load_cairosvg()

    def test_export_route_returns_service_unavailable_for_missing_cairo(self):
        import asyncio
        from fastapi import HTTPException
        from api.plots import spider_export

        with mock.patch("modules.SpiderExport.load_cairosvg", side_effect=ExportDependencyError("Cairo unavailable")):
            with self.assertRaises(HTTPException) as error:
                asyncio.run(spider_export({"svg": SVG, "settings": {"format": "pdf"}}))
        self.assertEqual(error.exception.status_code, 503)
        self.assertEqual(error.exception.detail, "Cairo unavailable")


class SpiderExportTests(unittest.TestCase):
    def export(self, output_format, output_size=None, dpi=100):
        result = export_spider({"svg": SVG, "settings": {"format": output_format, "dpi": dpi, "output_size": output_size}})
        return base64.b64decode(result["image"])

    def test_raster_formats_use_requested_size_and_dpi(self):
        for output_format, expected in [("png", "PNG"), ("jpeg", "JPEG"), ("tiff", "TIFF")]:
            with self.subTest(output_format=output_format):
                content = self.export(output_format, {"width": 400, "height": 400, "unit": "px"})
                with Image.open(io.BytesIO(content)) as image:
                    self.assertEqual(image.format, expected)
                    self.assertEqual(image.size, (400, 400))
                    self.assertAlmostEqual(image.info["dpi"][0], 100, delta=1)
                    self.assertEqual(image.convert("RGB").getpixel((0, 0)), (255, 255, 255))

    def test_vector_formats_preserve_page_size_and_text(self):
        size = {"width": 210, "height": 297, "unit": "mm"}
        svg = self.export("svg", size)
        root = ET.fromstring(svg)
        self.assertAlmostEqual(float(root.attrib["width"][:-2]), 210 / 25.4)
        self.assertIn(b"Reference", svg)
        pdf = self.export("pdf", size)
        with pdfplumber.open(io.BytesIO(pdf)) as document:
            page = document.pages[0]
            self.assertAlmostEqual(page.width, 210 / 25.4 * 72, delta=0.1)
            self.assertAlmostEqual(page.height, 297 / 25.4 * 72, delta=0.1)
            self.assertIn("Reference", page.extract_text())
            self.assertTrue(page.lines)

    def test_invalid_dimensions_and_external_svg_resources_are_rejected(self):
        for size in [{"width": 1.5, "height": 100, "unit": "px"}, {"width": 21000, "height": 10, "unit": "px"}]:
            with self.subTest(size=size), self.assertRaises(ValueError):
                self.export("png", size)
        for markup in ['<!DOCTYPE svg><svg/>', SVG.replace('<line ', '<image href="file:///etc/passwd"/><line ')]:
            with self.subTest(markup=markup), self.assertRaises(ValueError):
                export_spider({"svg": markup})

    def test_large_diagrams_export_and_still_validate_the_entire_svg(self):
        marker = '<circle cx="123.123456789" cy="45.123456789" r="3" fill="#1768ac"/>'
        markup = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">' + marker * 80000 + '</svg>'
        self.assertGreater(len(markup), 5_000_000)
        result = export_spider({"svg": markup, "settings": {"format": "svg"}})
        self.assertEqual(base64.b64decode(result["image"]).count(b'<circle '), 80000)
        with self.assertRaisesRegex(ValueError, "Unsupported SVG element"):
            export_spider({"svg": markup.replace('</svg>', '<image/></svg>'), "settings": {"format": "svg"}})
        with self.assertRaisesRegex(ValueError, "24 million character export limit"):
            export_spider({"svg": " " * (MAX_SVG_CHARACTERS + 1), "settings": {"format": "svg"}})
        with self.assertRaisesRegex(ValueError, "300,000 tag export limit"):
            export_spider({"svg": '<g/>' * (MAX_SVG_TAGS + 1), "settings": {"format": "svg"}})


if __name__ == "__main__":
    unittest.main()
