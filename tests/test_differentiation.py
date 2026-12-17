import unittest

from modules.Differentiation import FE2O3_TO_FEO, calculate_index


class DifferentiationTests(unittest.TestCase):
    def test_di_uses_provided_normative_minerals(self):
        sample = {"Qz": 20, "Or": 25, "Ab": 30, "Ne": 0, "Lc": 0, "Kp": 0}
        self.assertEqual(calculate_index("di", sample)["value"], 75)
        self.assertIsNone(calculate_index("di", {**sample, "Ne": None})["value"])

    def test_larsen_1938_published_example(self):
        sample = {"SiO2": 49.26, "Al2O3": 13.64, "Fe2O3": 1.72, "FeO": 7.76, "MnO": 0.12,
                  "MgO": 8.31, "CaO": 8.42, "Na2O": 1.90, "K2O": 5.02, "BaO": 0.22, "SrO": 0.07}
        self.assertAlmostEqual(calculate_index("larsen", sample)["value"], -5.1, delta=0.15)
        self.assertIsNone(calculate_index("larsen", {**sample, "SrO": None})["value"])

    def test_cia_mclennan_published_amazon_sediment(self):
        sample = {"Al2O3": 22.9, "CaO": 2.36, "Na2O": 1.11, "K2O": 2.28, "P2O5": 0.40}
        self.assertAlmostEqual(calculate_index("cia", sample)["value"], 79, delta=0.6)
        self.assertIsNone(calculate_index("cia", {**sample, "P2O5": None})["value"])
        self.assertIn("exceeds", calculate_index("cia", {**sample, "P2O5": 20})["reason"])

    def test_cia_uses_supplied_silicate_calcium_without_phosphate(self):
        sample = {"Al2O3": 22.9, "Na2O": 1.11, "K2O": 2.28, "CaO_silicate": 0.8}
        result = calculate_index("cia", sample)
        aluminum = 22.9 / 101.9613
        expected = 100 * aluminum / (aluminum + 0.8 / 56.0774 + 1.11 / 61.97894 + 2.28 / 94.196)
        self.assertAlmostEqual(result["value"], expected)
        self.assertIn("User-provided", result["details"]["method"])
        self.assertIsNone(calculate_index("cia", {**sample, "CaO_silicate": None, "CaO": 2.36, "P2O5": 0.4})["value"])

    def test_simpson_1954_published_analysis(self):
        sample = {"MgO": 6.7, "FeO": 8.5, "Fe2O3": 2.7, "CaO": 12.0, "Na2O": 2.5, "K2O": 0.8}
        self.assertAlmostEqual(calculate_index("simpson_mafic", sample)["value"], 62.7, delta=0.2)
        self.assertAlmostEqual(calculate_index("simpson_felsic", sample)["value"], 21.6, delta=0.1)

    def test_kuno_1959_uses_both_iron_oxides(self):
        sample = {"MgO": 7.7, "FeO": 9.4, "Fe2O3": 2.8, "Na2O": 1.3, "K2O": 0.3}
        self.assertAlmostEqual(calculate_index("solidification", sample)["value"], 100 * 7.7 / 21.5)
        self.assertIsNone(calculate_index("solidification", {**sample, "Fe2O3": None})["value"])

    def test_frost_total_iron_representation_and_ambiguity(self):
        sample = {"MgO": 5, "FeO": 8, "Fe2O3": 2}
        total = 8 + 2 * FE2O3_TO_FEO
        self.assertAlmostEqual(calculate_index("fe_star", sample)["value"], total / (total + 5))
        self.assertAlmostEqual(calculate_index("fe_star", {"MgO": 5, "FeOT": total})["value"], total / (total + 5))
        self.assertIsNone(calculate_index("fe_star", {**sample, "FeOT": total})["value"])
        self.assertIsNone(calculate_index("fe_star", {"MgO": 5, "FeO": 8})["value"])

    def test_missing_censored_negative_and_zero_denominator(self):
        for sample in ({"MgO": "<1", "FeO": 2}, {"MgO": -1, "FeO": 2}, {"MgO": 0, "FeO": 0}, {"MgO": 2}):
            with self.subTest(sample=sample):
                result = calculate_index("mg_number", sample)
                self.assertIsNone(result["value"])
                self.assertTrue(result["reason"])

    def test_mg_number_is_molar_and_uses_ferrous_iron(self):
        result = calculate_index("mg_number", {"MgO": 40.304, "FeO": 71.844, "Fe2O3": 10})
        self.assertAlmostEqual(result["value"], 50)
        self.assertEqual(result["iron_method"], "Provided FeO used as ferrous iron; measurement or estimation is not inferred")


if __name__ == "__main__":
    unittest.main()
