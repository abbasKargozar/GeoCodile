import json
import unittest
from pathlib import Path


class ReferenceDatabaseTests(unittest.TestCase):
    def test_metamorphic_catalogue_retains_sources_and_sparse_warning(self):
        root = Path(__file__).resolve().parents[1] / "DataBase"
        datasets = json.loads((root / "metamorphic.json").read_text(encoding="utf-8"))
        self.assertEqual({dataset["title"] for dataset in datasets}, {"Gneiss", "Amphibolite", "Hornfels"})
        for dataset in datasets:
            self.assertEqual(dataset["category"], "Metamorphic rocks")
            self.assertTrue(10 <= len(dataset["rows"]) <= 50)
            for row in dataset["rows"]:
                self.assertEqual(row["Material"], "WHOLE ROCK")
                self.assertTrue(row["Reference"])
                self.assertTrue(row["Reference URL"].startswith("https://www.earthchem.org/petdb/citation/"))
                self.assertTrue(row["Sample URL"].startswith("https://www.earthchem.org/petdb/sample/"))
        hornfels = next(dataset for dataset in datasets if dataset["title"] == "Hornfels")
        self.assertIn("only five", hornfels["note"])
        self.assertEqual(sum("SiO2" in row for row in hornfels["rows"]), 5)

    def test_georoc_catalogue_preserves_provenance(self):
        root = Path(__file__).resolve().parents[1] / "DataBase"
        files = sorted(root.glob("georoc-*.json"))
        self.assertEqual(len(files), 4)
        titles = set()
        for path in files:
            for dataset in json.loads(path.read_text(encoding="utf-8")):
                self.assertNotIn(dataset["title"], titles)
                titles.add(dataset["title"])
                self.assertEqual(dataset["source"], "GEOROC")
                self.assertEqual(dataset["license"], "CC BY-SA 4.0")
                self.assertTrue(10 <= len(dataset["rows"]) <= 50)
                for row in dataset["rows"]:
                    self.assertTrue(row["Reference"])
                    self.assertTrue(row["Reference URL"].startswith("https://doi.org/10."))
                    self.assertEqual(row["Compilation URL"], dataset["query"])
                    self.assertTrue(row["Source file"])
                    self.assertGreater(row["Source row"], 1)
        self.assertGreaterEqual(len(titles), 10)


if __name__ == "__main__":
    unittest.main()
