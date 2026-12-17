"""Tests for backend reader dispatch without an HTTP request."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from modules import Data_Reader, RawReaders
from modules.ImportService import read_import_file


class ImportServiceTests(unittest.TestCase):
    def test_text_preview_and_import_preserve_identifiers_and_censored_values(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "samples.csv"
            path.write_text("Sample;Fe\n001;<0.05\n", encoding="utf-8")
            preview = json.loads(read_import_file(path, preview=True))
            self.assertEqual(preview["delimiter"], "semicolon")
            self.assertEqual(preview["rows"][1], ["001", "<0.05"])
            result = json.loads(read_import_file(path, preview["delimiter"], preview["encoding"]))
            self.assertEqual(result["data"], [{"Sample": "001", "Fe": "<0.05"}])

    def test_project_dispatch_and_compatibility_exports(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "saved.clutch"
            path.write_text(json.dumps({"format": "GeoCodile.Clutch", "dataset_name": "Rocks", "columns": ["Fe"], "rows": [{"Fe": 3}]}))
            result = json.loads(read_import_file(path))
            self.assertEqual(result["file_kind"], "clutch")
            self.assertEqual(result["project"]["dataset_name"], "Rocks")
            self.assertIs(Data_Reader.read_delimited_file_raw, RawReaders.read_delimited_file_raw)
            self.assertIs(Data_Reader.extract_raw_tables_from_pdf, RawReaders.extract_raw_tables_from_pdf)

    def test_preview_error_does_not_expose_temporary_path(self):
        path = Path("/tmp/reader-secret.csv")
        with patch("modules.ImportService.read_delimited_file_raw", side_effect=ValueError(f"Cannot read {path}")):
            result = json.loads(read_import_file(path, preview=True))
        self.assertFalse(result["success"])
        self.assertNotIn(str(path), result["error"])
        self.assertIn("uploaded file", result["error"])

    def test_other_formats_dispatch_to_existing_reader(self):
        path = Path("sample.pdf")
        with patch("modules.ImportService.process_file_by_type", return_value='{"success": true}') as reader:
            result = json.loads(read_import_file(path))
        self.assertTrue(result["success"])
        reader.assert_called_once_with(str(path))


if __name__ == "__main__":
    unittest.main()
