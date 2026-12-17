import copy
import unittest

from modules.Classification import prepare_tas
from modules.PreparationContract import tas_result, validate_request, validate_result


class PreparationContractTests(unittest.TestCase):
    def setUp(self):
        row = {"Sample": "A", "SiO2": 49, "TiO2": 1, "Al2O3": 15, "MnO": 0.2,
               "MgO": 8, "CaO": 10, "Na2O": 3, "K2O": 1, "P2O5": 0.3, "FeOT": 10}
        self.request = {"version": 1, "operation": "tas_anhydrous_normalization", "columns": list(row),
                        "rows": [row, {**row, "Sample": "B", "MgO": "<0.1"}], "source_indices": [4, 7], "options": {}}

    def prepare(self):
        request = self.request
        native = prepare_tas({"columns": request["columns"], "rows": request["rows"], "row_indices": request["source_indices"]})
        return tas_result(request, native)

    def test_tas_adapter_preserves_rows_provenance_and_source(self):
        original = copy.deepcopy(self.request)
        result = self.prepare()
        self.assertEqual(self.request, original)
        self.assertEqual([row["source_index"] for row in result["rows"]], [4, 7])
        self.assertEqual([row["status"] for row in result["rows"]], ["ok", "omitted"])
        self.assertIn("MgO", result["rows"][1]["reasons"][0])
        self.assertAlmostEqual(sum(result["rows"][0]["values"].values()), 100)
        self.assertEqual(result["audit"]["reference"], "Le Bas et al. (1986), p. 748")
        self.assertEqual(result["audit"]["column_mapping"]["SiO2"], "SiO2")
        validate_result(result, self.request)

    def test_requests_reject_bad_versions_and_source_identity(self):
        for change in ({"version": 2}, {"version": True}, {"source_indices": [4, 4]}, {"source_indices": [4, True]}, {"source_indices": [4]}, {"options": None}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                validate_request({**self.request, **change})

    def test_results_reject_nonfinite_values_and_wrong_row_identity(self):
        for alteration in ("nan", "source", "reason", "rows"):
            result = self.prepare()
            if alteration == "nan": result["rows"][0]["values"]["SiO2"] = float("nan")
            if alteration == "source": result["rows"][0]["source_index"] = 5
            if alteration == "reason": result["rows"][1]["reasons"] = []
            if alteration == "rows": result["rows"].pop()
            with self.subTest(alteration=alteration), self.assertRaises(ValueError):
                validate_result(result, self.request)

    def test_tas_adapter_rejects_mismatched_native_source_rows(self):
        native = prepare_tas({"columns": self.request["columns"], "rows": self.request["rows"], "row_indices": [0, 1]})
        with self.assertRaisesRegex(ValueError, "source row"):
            tas_result(self.request, native)


if __name__ == "__main__":
    unittest.main()
