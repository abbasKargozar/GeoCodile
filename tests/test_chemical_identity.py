import unittest

from modules.ChemicalIdentity import parse_chemical_header
from modules.Data_Reader import parse_chemical_header as legacy_parser


class ChemicalIdentityTests(unittest.TestCase):
    def test_chemical_headers_are_independent_of_reader_and_preserve_units(self):
        cases = [("Na₂O (wt%)", "Na2O", "oxide", "%"),
                 ("Si_O2", "SiO2", "oxide", "%"),
                 ("La_ppm", "La", "element", "ppm"),
                 ("Zr (ppb)", "Zr", "element", "ppb"),
                 ("SiO2 (ppm)", "SiO2", "oxide", "ppm"),
                 ("Sample ID", "Sample ID", "sample_id", None)]
        self.assertIs(legacy_parser, parse_chemical_header)
        for source, name, category, unit in cases:
            with self.subTest(source=source):
                parsed = parse_chemical_header(source)
                self.assertEqual((parsed["normalized"], parsed["category"], parsed["unit"]), (name, category, unit))


if __name__ == "__main__":
    unittest.main()
