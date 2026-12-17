"""Dispatch an uploaded file to the appropriate backend reader."""

from pathlib import Path

from modules.Clutch_Storage import parse_clutch_bytes
from modules.Data_Reader import (
    handle_tabular_data,
    process_file_by_type,
    read_delimited_file_raw,
    to_safe_json,
)

DELIMITERS = {"comma": ",", "semicolon": ";", "tab": "\t", "pipe": "|"}
TEXT_EXTENSIONS = frozenset({".csv", ".tsv", ".txt", ".psv", ".dat"})


def process_clutch_file(file_path: str) -> str:
    clutch_data = parse_clutch_bytes(Path(file_path).read_bytes())
    columns = clutch_data.get("columns", [])
    rows = clutch_data.get("rows", [])
    return to_safe_json({
        "success": True,
        "file_kind": "clutch",
        "project": clutch_data,
        "error": None,
        "message": "Clutch project loaded successfully.",
        "info": f"Restored project '{clutch_data.get('dataset_name', 'Untitled')}'.",
        "warnings": [],
        "metadata": {
            "row_count": len(rows),
            "column_count": len(columns),
            "committed": bool(clutch_data.get("committed", False)),
            "column_meta": clutch_data.get("meta", {}),
            "dataset_name": clutch_data.get("dataset_name", "Untitled"),
        },
        "columns": columns,
        "data": rows,
    })


def read_import_file(path: Path, delimiter: str | None = None,
                     encoding: str | None = None, preview: bool = False) -> str:
    if preview:
        try:
            frame, detected_encoding, detected_delimiter = read_delimited_file_raw(
                path, DELIMITERS.get(delimiter), encoding, 8
            )
            return to_safe_json({
                "success": True,
                "encoding": detected_encoding,
                "delimiter": next(key for key, value in DELIMITERS.items() if value == detected_delimiter),
                "rows": frame.fillna("").values.tolist(),
            })
        except Exception as exc:
            return to_safe_json({"success": False, "error": str(exc).replace(str(path), "uploaded file")})
    if path.suffix.lower() in TEXT_EXTENSIONS and (delimiter or encoding):
        result = handle_tabular_data(str(path), "csv", DELIMITERS.get(delimiter), encoding)
        return to_safe_json(result, True)
    if path.suffix.lower() == ".clutch":
        return process_clutch_file(str(path))
    return process_file_by_type(str(path))
