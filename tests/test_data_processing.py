import json
import math
import unittest

import pandas as pd

from modules.Data_Reader import parse_single_cell_value, structure_geochemical_dataframe, to_safe_json


class DataProcessingTests(unittest.TestCase):
    def test_values_preserve_identifiers_censoring_and_strict_numbers(self):
        cases = [
            ("001", False, ("001", False)), ("12", True, ("12", False)),
            ("-1.25e2", False, (-125.0, False)), ("12,5", False, (12.5, False)),
            ("001,5", False, ("001,5", False)), ("<0.01", False, ("<0.01", True)),
            ("BDL", False, ("BDL", True)), ("12x", False, ("12x", False)),
            ("  NA  ", False, (None, False)), ("", False, (None, False)),
            (float("inf"), False, (None, False)), (pd.NA, False, (None, False)),
            ("1e9999", False, (None, False)), ("a\nb", False, ("a b", False)),
        ]
        for value, sample_id, expected in cases:
            with self.subTest(value=value, sample_id=sample_id):
                self.assertEqual(parse_single_cell_value(value, sample_id), expected)

    def test_empty_rows_columns_and_censored_values(self):
        frame = pd.DataFrame([
            ["Sample", "Fe", "Empty"], ["001", "<0.5", "NA"],
            ["002", "12,5", ""], ["", "NA", "-"],
        ])
        columns, rows, metadata, warnings = structure_geochemical_dataframe(frame, 0)
        self.assertEqual(columns, ["Sample", "Fe"])
        self.assertEqual(rows, [{"Sample": "001", "Fe": "<0.5"}, {"Sample": "002", "Fe": 12.5}])
        self.assertEqual(metadata["censored_values_count"], 1)
        self.assertTrue(warnings)

    def test_fast_json_stays_strict_and_falls_back_for_nonfinite_values(self):
        payload = {"data": [{"Sample": "نمونه", "Fe": 1.5}, {"Fe": math.inf}, {"Fe": math.nan}]}
        encoded = to_safe_json(payload, known_string_keys=True)
        self.assertEqual(json.loads(encoded), {"data": [{"Sample": "نمونه", "Fe": 1.5}, {"Fe": None}, {"Fe": None}]})
        self.assertNotIn("NaN", encoded)
        self.assertNotIn("Infinity", encoded)

    def test_repeated_values_keep_sample_ids_and_censor_counts(self):
        frame = pd.DataFrame([["Sample", "Fe", "Cu"]] + [["001", "<0.5", "12"] for _ in range(200)])
        columns, rows, metadata, _ = structure_geochemical_dataframe(frame, 0)
        self.assertEqual(columns, ["Sample", "Fe", "Cu"])
        self.assertEqual(len(rows), 200)
        self.assertEqual(rows[-1], {"Sample": "001", "Fe": "<0.5", "Cu": 12})
        self.assertEqual(metadata["censored_values_count"], 200)


if __name__ == "__main__":
    unittest.main()
