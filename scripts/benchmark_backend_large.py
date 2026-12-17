"""Run one isolated large-data backend benchmark; timings exclude module imports."""
import json
import asyncio
import resource
import sys
from time import perf_counter

from modules.Classification import prepare_tas
from modules.Harker import prepare_harker, render_harker
from api.calculations import calculate_cipw_batch
from modules.Clutch_Storage import build_clutch_payload, parse_clutch_bytes

operation, count_text = sys.argv[1:]
count = int(count_text)
if count < 1:
    raise ValueError("Sample count must be positive")
sample = {"SiO2": 49, "TiO2": 1, "Al2O3": 15, "MnO": 0.2, "MgO": 8,
          "CaO": 10, "Na2O": 3, "K2O": 1, "P2O5": 0.3, "FeOT": 10}
rows = [{**sample, "Sample": f"S{index}"} for index in range(count)]
payload = {"columns": list(rows[0]), "rows": rows}
start = perf_counter()
if operation == "tas":
    result = prepare_tas(payload)
    assert len(result["samples"]) == len(result["rows"]) == count
    assert all(row["TAS status"] == "OK" for row in result["rows"])
    output_bytes = len(json.dumps(result, separators=(",", ":")))
elif operation in ("harker-prepare", "harker-render", "harker-full"):
    axes = ["TiO2", "Al2O3", "FeOT", "MnO", "MgO", "CaO", "Na2O", "K2O", "P2O5"] if operation == "harker-full" else ["MgO"]
    payload.update(x="SiO2", ys=axes, basis="raw", settings={"format": "svg", "legend": False})
    if operation == "harker-prepare":
        frame, _ = prepare_harker(payload)
        assert len(frame) == count
        output_bytes = None
    else:
        result = render_harker(payload)
        assert len(result["diagnostics"]) == len(axes)
        assert all(panel["plotted"] == count for panel in result["diagnostics"])
        output_bytes = len(result["image"]) * 3 // 4
elif operation == "cipw":
    samples = [{**{key: value for key, value in row.items() if key not in ("Sample", "FeOT")}, "FeO": 8, "Fe2O3": 2} for row in rows]
    result = asyncio.run(calculate_cipw_batch({"samples": samples, "unit": "wt.%"}))
    assert len(result["results"]) == count
    assert all(item["result"] is not None and item["error"] is None for item in result["results"])
    output_bytes = len(json.dumps(result, separators=(",", ":")))
elif operation == "project":
    project = {"dataset_name": "benchmark.tsv", "columns": payload["columns"], "rows": rows, "meta": {},
               "datasets": [{"datasetName": "benchmark.tsv", "columns": payload["columns"], "rows": rows, "meta": {}, "committed": True}],
               "active_dataset": 0, "plots": {"version": 1, "active": None, "items": []}, "logs": []}
    encoded = json.dumps(build_clutch_payload(project)).encode()
    restored = parse_clutch_bytes(encoded)
    assert len(restored["rows"]) == count and restored["rows"][0] == rows[0] and restored["rows"][-1] == rows[-1]
    output_bytes = len(encoded)
else:
    raise ValueError("Unknown operation")
elapsed_ms = (perf_counter() - start) * 1000
print(json.dumps({"operation": operation, "samples": count, "columns": len(payload["columns"]),
                  "elapsed_ms": round(elapsed_ms, 1), "output_bytes_approx": output_bytes,
                  "peak_rss_mib": round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024, 1)}))
