import json
import tempfile
import unittest
from pathlib import Path

from main import _process_clutch_file
from modules.Clutch_Storage import build_clutch_payload, parse_clutch_bytes


class ClutchTests(unittest.TestCase):
    def test_project_round_trip_preserves_sheets_plots_and_logs(self):
        state = {"dataset_name": "First", "columns": ["SiO2"], "rows": [{"SiO2": 50}],
                 "datasets": [{"datasetName": "First", "columns": ["SiO2"], "rows": [{"SiO2": 50}]},
                              {"datasetName": "Second", "columns": ["MgO"], "rows": [{"MgO": 8}]}],
                 "active_dataset": 1, "plots": {"active": 0, "items": [{"source": 1, "image": "data:image/png;base64,YQ=="}]},
                 "logs": [{"level": "INFO", "category": "TEST", "message": "Saved", "time": "earlier"}]}
        payload = build_clutch_payload(state)
        raw = json.dumps(payload).encode()
        self.assertEqual(parse_clutch_bytes(raw)["datasets"], state["datasets"])
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "project.clutch"
            path.write_bytes(raw)
            restored = json.loads(_process_clutch_file(str(path)))
        self.assertEqual(restored["project"]["plots"], state["plots"])
        self.assertEqual(restored["project"]["logs"], state["logs"])
        self.assertEqual(restored["project"]["active_dataset"], 1)

    def test_old_project_remains_readable(self):
        old = {"format": "GeoCodile.Clutch", "version": "1.0.0", "columns": ["SiO2"], "rows": [{"SiO2": 50}]}
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "old.clutch"
            path.write_text(json.dumps(old))
            restored = json.loads(_process_clutch_file(str(path)))
        self.assertEqual(restored["columns"], ["SiO2"])
        self.assertEqual(restored["data"], [{"SiO2": 50}])

    def test_versioned_plot_envelope_is_preserved_as_opaque_project_data(self):
        plots = {"version": 1, "active": "spider-1", "items": [
            {"id": "spider-1", "family": "spider", "action": "spider:ree-boynton-1984",
             "title": "REE", "source": {"dataset": 0, "name": "Rocks"},
             "state": {"version": 1, "data": {"unit": "ppm"}}, "view": {"zoom": 1}}
        ]}
        payload = build_clutch_payload({"plots": plots, "datasets": [{"datasetName": "Rocks", "columns": [], "rows": []}]})
        parsed = parse_clutch_bytes(json.dumps(payload).encode("utf-8"))
        self.assertEqual(parsed["plots"], plots)


if __name__ == "__main__":
    unittest.main()
