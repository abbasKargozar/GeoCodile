import csv
import importlib.util
import io
import unittest

from fastapi import HTTPException
from openpyxl import load_workbook

from main import export_data_payload


class TableExportTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.payload = {
            "columns": ["Sample", "Fe", "Note"],
            "rows": [
                {"Sample": "001", "Fe": 12.5, "Note": 'text, "quoted"'},
                {"Sample": "نمونه", "Fe": None, "Note": "=1+1"},
            ],
        }

    async def test_delimited_formats_preserve_data(self):
        for file_format, delimiter in (("csv", ","), ("tsv", "\t"), ("txt", "\t"), ("psv", "|")):
            response = await export_data_payload({**self.payload, "format": file_format})
            contents = response.body.decode("utf-8-sig")
            self.assertEqual(list(csv.reader(io.StringIO(contents), delimiter=delimiter)), [
                ["Sample", "Fe", "Note"], ["001", "12.5", 'text, "quoted"'], ["نمونه", "", "=1+1"]
            ])

    async def test_xlsx_preserves_types_and_literal_text(self):
        response = await export_data_payload({**self.payload, "format": "xlsx"})
        workbook = load_workbook(io.BytesIO(response.body))
        sheet = workbook.active
        self.assertEqual(list(sheet.values), [
            ("Sample", "Fe", "Note"), ("001", 12.5, 'text, "quoted"'), ("نمونه", None, "=1+1")
        ])
        self.assertEqual(sheet["C3"].data_type, "s")

    @unittest.skipUnless(importlib.util.find_spec("xlwt"), "xlwt is not installed")
    async def test_xls_is_a_real_workbook(self):
        import xlrd
        response = await export_data_payload({**self.payload, "format": "xls"})
        sheet = xlrd.open_workbook(file_contents=response.body).sheet_by_index(0)
        self.assertEqual(sheet.row_values(1), ["001", 12.5, 'text, "quoted"'])
        self.assertEqual(sheet.row_values(2), ["نمونه", "", "=1+1"])

    async def test_rejects_invalid_format_and_oversized_xls(self):
        with self.assertRaises(HTTPException) as invalid:
            await export_data_payload({**self.payload, "format": "pdf"})
        self.assertEqual(invalid.exception.status_code, 400)
        with self.assertRaises(HTTPException) as oversized:
            await export_data_payload({"format": "xls", "columns": [str(index) for index in range(257)], "rows": []})
        self.assertEqual(oversized.exception.status_code, 400)
