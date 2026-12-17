import unittest
import json
import io
import csv

import pandas as pd
from pyrolite.comp.codata import renormalise

from modules.Classification import prepare_tas
from main import classification_tas_prepare, export_data_payload


class TasPreparationTests(unittest.TestCase):
    def setUp(self):
        self.row = {"Sample": "A", "SiO2": 49, "TiO2": 1, "Al2O3": 15, "MnO": 0.2,
                    "MgO": 8, "CaO": 10, "Na2O": 3, "K2O": 1, "P2O5": 0.3, "FeOT": 10,
                    "H2O+": 3, "CO2": 0.1, "LOI": 4}
        self.payload = {"columns": list(self.row), "rows": [self.row], "row_indices": [4]}

    def test_normalization_matches_pyrolite_and_preserves_source(self):
        result = prepare_tas(self.payload)
        components = result["audit"]["components"]
        reference = renormalise(pd.DataFrame([{name: self.row[name] for name in components}]), components=components, scale=100)
        row = result["rows"][0]
        for name in components:
            self.assertAlmostEqual(row[name], reference[name].iloc[0], places=10)
        self.assertAlmostEqual(sum(row[name] for name in components), 100)
        self.assertAlmostEqual(result["samples"][0]["alkalis"], row["Na2O"] + row["K2O"])
        self.assertEqual(row["Source row"], 5)
        self.assertEqual(self.row["SiO2"], 49)
        self.assertTrue(any("H2O+" in warning and "threshold" in warning for warning in result["warnings"]))

    def test_invalid_rows_are_reported_and_do_not_get_partial_normalization(self):
        bad = {**self.row, "Sample": "B", "MgO": "<0.1"}
        result = prepare_tas({**self.payload, "rows": [self.row, bad], "row_indices": [4, 7]})
        self.assertEqual(len(result["samples"]), 1)
        self.assertIsNone(result["rows"][1]["SiO2"])
        self.assertIn("MgO", result["rows"][1]["TAS status"])
        self.assertEqual(result["rows"][1]["Source row"], 8)

    def test_missing_or_ambiguous_inputs_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "Missing columns: MgO"):
            prepare_tas({**self.payload, "columns": [name for name in self.payload["columns"] if name != "MgO"]})
        with self.assertRaisesRegex(ValueError, "Multiple columns match: SiO2"):
            prepare_tas({**self.payload, "columns": self.payload["columns"] + ["SiO2 (wt.%)"]})
        with self.assertRaisesRegex(ValueError, "must be in wt"):
            prepare_tas({**self.payload, "columns": ["SiO2 (ppm)" if name == "SiO2" else name for name in self.payload["columns"]]})

    def test_unicode_oxide_headers_are_recognized(self):
        names = {"Na2O": "Na₂O (wt%)", "K2O": "K₂O (wt%)", "SiO2": "SiO₂"}
        row = {names.get(name, name): value for name, value in self.row.items()}
        result = prepare_tas({"columns": list(row), "rows": [row]})
        self.assertEqual(len(result["samples"]), 1)
        self.assertEqual(result["audit"]["column_mapping"]["Na2O"], "Na₂O (wt%)")

    def test_missing_alkalis_are_not_invented(self):
        row = {name: value for name, value in self.row.items() if name not in ("Na2O", "K2O")}
        with self.assertRaisesRegex(ValueError, "Missing columns: Na2O, K2O"):
            prepare_tas({"columns": list(row), "rows": [row]})

    def test_split_iron_is_not_double_counted_with_total(self):
        row = {**self.row, "FeO": 8, "Fe2O3": 2}
        result = prepare_tas({"columns": list(row), "rows": [row]})
        self.assertIn("FeO", result["audit"]["components"])
        self.assertIn("Fe2O3", result["audit"]["components"])
        self.assertNotIn("FeOT", result["audit"]["components"])
        self.assertTrue(any("double counting" in note for note in result["notes"]))
        self.assertFalse(any("double counting" in warning for warning in result["warnings"]))

    def test_routine_normalization_does_not_raise_warnings(self):
        row = {name: value for name, value in self.row.items() if name not in ("H2O+", "CO2")}
        result = prepare_tas({"columns": list(row), "rows": [row]})
        self.assertEqual(result["warnings"], [])
        self.assertTrue(any("not supplied" in note for note in result["notes"]))


class TasApiTests(unittest.IsolatedAsyncioTestCase):
    async def test_prepared_rows_export_as_csv(self):
        row = {"Sample": "One", "SiO2": 49, "TiO2": 1, "Al2O3": 15, "MnO": 0.2,
               "MgO": 8, "CaO": 10, "Na2O": 3, "K2O": 1, "P2O5": 0.3, "FeOT": 10}
        response = await classification_tas_prepare({"columns": list(row), "rows": [row]})
        result = json.loads(response.body)
        exported = await export_data_payload({"columns": result["columns"], "rows": result["rows"], "format": "csv"})
        rows = list(csv.DictReader(io.StringIO(exported.body.decode("utf-8-sig"))))
        self.assertEqual(rows[0]["Sample"], "One")
        self.assertEqual(rows[0]["TAS status"], "OK")
        self.assertAlmostEqual(float(rows[0]["SiO2"]), result["samples"][0]["silica"])


if __name__ == "__main__":
    unittest.main()
