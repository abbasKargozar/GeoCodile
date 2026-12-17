"""Exercise the upload endpoint with real workbooks and multipage PDF files."""
import io
import json
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import UploadFile
from openpyxl import Workbook

from main import confirm_data_payload, import_data_file, validate_data_payload
from modules.Data_Reader import handle_pdf_data, merge_multipage_pdf_tables, parse_single_cell_value, validate_dataframe_payload


FIXTURES = Path(__file__).parent / "fixtures"


async def upload(name, contents):
    response = await import_data_file(UploadFile(file=io.BytesIO(contents), filename=name))
    return json.loads(response.body)


class FileImportTests(unittest.IsolatedAsyncioTestCase):
    def test_standalone_detection_marker_is_preserved_and_flagged(self):
        for value in ("<", "<=", "≤", "<=1e-2"):
            self.assertEqual(parse_single_cell_value(value), (value, True))

    def test_validation_reports_empty_rows_columns_and_missing_values(self):
        payload = {"columns": ["Sample", "Fe", "Cu", "color"], "rows": [
            {"Sample": "001", "Fe": 0, "Cu": "NaN", "color": "#0000ff"},
            {"Sample": "", "Fe": None, "Cu": "NA", "color": "#0000ff"},
        ]}
        result = validate_dataframe_payload(payload)
        self.assertTrue(result["success"])
        self.assertTrue(any("Empty columns detected: Cu" in warning for warning in result["warnings"]))
        self.assertTrue(any("Empty rows detected: 2" in warning for warning in result["warnings"]))
        self.assertTrue(any("Missing values detected: 4" in warning for warning in result["warnings"]))
        self.assertFalse(any("Empty columns detected: Fe" in warning for warning in result["warnings"]))

    def test_pdf_element_header_nd_is_not_a_detection_limit_row(self):
        pages = [
            [[['Dy', 'Er', 'Eu', 'Fe', 'Gd', 'Hf', 'In', 'K', 'La', 'Li'],
              ['0.5', '0.4', '<0.1', '907', '<0.05', '<0.5', '<0.5', '<100', '3', '3']]],
            [[['Lu', 'Mg', 'Mn', 'Mo', 'Na', 'Nb', 'Nd', 'Ni', 'P', 'Pb'],
              ['<0.1', '547', '49', '1.9', '<100', '<1', '<0.5', '2', '109', '2']]],
        ]
        blocks = merge_multipage_pdf_tables(pages, [])
        self.assertEqual(len(blocks), 2)
        with patch('modules.Data_Reader.extract_raw_tables_from_pdf', return_value=pages):
            result = handle_pdf_data('test.pdf')
        self.assertEqual(result['metadata']['additional_tables'][0]['columns'][6], 'Nd')

    async def test_validate_and_confirm_preserve_safe_json(self):
        payload = {"columns": ["Sample", "Fe"], "rows": [{"Sample": "001", "Fe": float("inf")}]}
        for action in (validate_data_payload, confirm_data_payload):
            response = await action(payload)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(json.loads(response.body)["data"], [{"Sample": "001", "Fe": None}])

    async def test_preview_detects_encoding_using_entire_file(self):
        contents = ("Sample,Fe\n" + "001,12\n" * 2000 + "Müller,5\n").encode("cp1252")
        async def submit(**options):
            response = await import_data_file(UploadFile(file=io.BytesIO(contents), filename="samples.csv"), **options)
            return json.loads(response.body)
        preview = await submit(preview=True)
        self.assertTrue(preview["success"], preview.get("error"))
        self.assertEqual(preview["encoding"], "cp1252")
        imported = await submit(delimiter=preview["delimiter"], encoding=preview["encoding"])
        self.assertTrue(imported["success"], imported.get("error"))
        self.assertEqual(imported["data"][-1]["Sample"], "Müller")
        rejected = await submit(preview=True, delimiter="comma", encoding="utf-8-sig")
        self.assertFalse(rejected["success"])
        self.assertIn("Choose another encoding", rejected["error"])

    async def test_text_preview_and_confirmed_settings(self):
        contents = 'Sample;Fe\n"001";"12,5"\n'.encode("utf-8")
        async def submit(**options):
            response = await import_data_file(UploadFile(file=io.BytesIO(contents), filename="samples.tsv"), **options)
            return json.loads(response.body)
        preview = await submit(preview=True)
        self.assertTrue(preview["success"], preview.get("error"))
        self.assertEqual(preview["delimiter"], "semicolon")
        self.assertEqual(preview["rows"][1], ["001", "12,5"])
        imported = await submit(delimiter="semicolon", encoding="utf-8-sig")
        self.assertTrue(imported["success"], imported.get("error"))
        self.assertEqual(imported["data"], [{"Sample": "001", "Fe": 12.5}])
        changed_response = await import_data_file(
            UploadFile(file=io.BytesIO(b"Sample;Fe\n001;12\n"), filename="samples.csv"),
            preview=True, delimiter="pipe", encoding="utf-8-sig",
        )
        changed = json.loads(changed_response.body)
        self.assertTrue(changed["success"], changed.get("error"))
        self.assertEqual(changed["rows"][0], ["Sample;Fe"])

    async def test_binary_xls_preserves_ids_and_censored_values(self):
        payload = await upload("samples.XLS", (FIXTURES / "legacy.xls").read_bytes())
        self.assertTrue(payload["success"], payload["error"])
        self.assertEqual(payload["data"], [
            {"Sample": "001", "Fe": 12},
            {"Sample": "002", "Fe": "<0.05"},
        ])

    async def test_modern_excel_with_xls_suffix(self):
        workbook = Workbook()
        workbook.active.append(["Sample", "Cu"])
        workbook.active.append(["003", 19])
        contents = io.BytesIO()
        workbook.save(contents)
        payload = await upload("export.xls", contents.getvalue())
        self.assertTrue(payload["success"], payload["error"])
        self.assertEqual(payload["data"], [{"Sample": "003", "Cu": 19}])

    async def test_workbook_exposes_each_usable_sheet_in_tab_order(self):
        workbook = Workbook()
        workbook.active.title = "Cover"
        workbook.active.append(["Instructions"])
        for name, rows in [
            ("نمونه‌ها", [["Sample", "Cu"], ["003", 19]]),
            ("Empty", []),
            ("Assays", [["Zn", "Sample"], ["<0.1", "004"]]),
            ("Repeats", [["Sample", "Cu"], ["005", 31]]),
        ]:
            sheet = workbook.create_sheet(name)
            for row in rows:
                sheet.append(row)
        contents = io.BytesIO()
        workbook.save(contents)
        payload = await upload("samples.xlsx", contents.getvalue())
        self.assertTrue(payload["success"], payload["error"])
        meta = payload["metadata"]
        self.assertEqual(meta["sheets"], ["Cover", "نمونه‌ها", "Assays", "Repeats"])
        self.assertEqual(meta["active_sheet"], "نمونه‌ها")
        self.assertEqual(meta["source_sheet"], "نمونه‌ها")
        self.assertEqual(payload["data"], [{"Sample": "003", "Cu": 19}])
        self.assertEqual(meta["total_tables_extracted"], 3)
        assays, repeats = meta["additional_tables"]
        self.assertEqual([table["metadata"]["source_sheet"] for table in (assays, repeats)], ["Assays", "Repeats"])
        self.assertEqual(assays["table_index"], 1)
        self.assertEqual(assays["columns"], ["Zn", "Sample"])
        self.assertEqual(assays["row_count"], 1)
        self.assertEqual(assays["data"], [{"Zn": "<0.1", "Sample": "004"}])
        self.assertEqual(assays["metadata"]["sample_id_column"], "Sample")
        self.assertTrue(assays["warnings"])
        self.assertEqual(repeats["data"], [{"Sample": "005", "Cu": 31}])
        self.assertTrue(any("Cover" in warning for warning in payload["warnings"]))

    async def test_reads_continuations_and_distinct_tables_in_page_order(self):
        payload = await upload("tables.pdf", (FIXTURES / "multipage-tables.pdf").read_bytes())
        self.assertTrue(payload["success"], payload["error"])
        self.assertEqual(payload["data"], [
            {"Sample": "001", "Fe": 12},
            {"Sample": "002", "Fe": "<0.01"},
            {"Sample": "003", "Fe": 17},
        ])
        meta = payload["metadata"]
        self.assertEqual(meta["source_pages"], [1, 2, 3])
        self.assertEqual(meta["total_tables_extracted"], 3)
        reordered, different = meta["additional_tables"]
        self.assertEqual(reordered["data"], [{"Fe": 22, "Sample": "004"}])
        self.assertEqual(reordered["metadata"]["source_pages"], [4])
        self.assertEqual(different["data"], [{"Sample": "005", "Cu": 4, "Zn": 8}])
        self.assertEqual(different["metadata"]["source_pages"], [5])
        self.assertEqual(meta["page_count"], 6)
        self.assertTrue(any("page(s): 6" in warning for warning in payload["warnings"]))

    async def test_keeps_first_row_on_text_only_continuation(self):
        payload = await upload("rocks.pdf", (FIXTURES / "text-continuation.pdf").read_bytes())
        self.assertTrue(payload["success"], payload["error"])
        self.assertEqual(payload["data"], [
            {"Sample": "Alpha", "Lithology": "Basalt"},
            {"Sample": "Bravo", "Lithology": "Granite"},
            {"Sample": "Charlie", "Lithology": "Gneiss"},
        ])
        self.assertTrue(any("Page 2" in warning for warning in payload["warnings"]))
