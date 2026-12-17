"""Versioned, transport-neutral data preparation contract and TAS adapter."""

from typing import Any, Literal, TypedDict
import math


CONTRACT_VERSION = 1


class PreparationRequest(TypedDict):
    version: Literal[1]
    operation: str
    columns: list[str]
    rows: list[dict[str, Any]]
    source_indices: list[int]
    options: dict[str, Any]


class PreparedRow(TypedDict):
    input_index: int
    source_index: int
    sample: str
    status: Literal["ok", "omitted"]
    values: dict[str, float | None]
    reasons: list[str]


class PreparationResult(TypedDict):
    version: Literal[1]
    operation: str
    components: list[str]
    rows: list[PreparedRow]
    notes: list[str]
    warnings: list[str]
    audit: dict[str, Any]


def validate_request(request: PreparationRequest) -> None:
    if type(request.get("version")) is not int or request["version"] != CONTRACT_VERSION:
        raise ValueError("Unsupported preparation contract version.")
    if not isinstance(request.get("operation"), str) or not request["operation"].strip():
        raise ValueError("Preparation operation is required.")
    columns, rows, indices = request.get("columns"), request.get("rows"), request.get("source_indices")
    if not isinstance(columns, list) or any(not isinstance(name, str) for name in columns) or len(set(columns)) != len(columns):
        raise ValueError("Columns must be unique strings.")
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise ValueError("Rows must be objects.")
    if not isinstance(indices, list) or len(indices) != len(rows) or any(type(index) is not int or index < 0 for index in indices):
        raise ValueError("Source indices must contain one nonnegative integer per row.")
    if len(set(indices)) != len(indices):
        raise ValueError("Source indices must be unique.")
    if not isinstance(request.get("options"), dict):
        raise ValueError("Preparation options must be an object.")


def validate_result(result: PreparationResult, request: PreparationRequest) -> None:
    validate_request(request)
    if type(result.get("version")) is not int or result["version"] != CONTRACT_VERSION or result.get("operation") != request["operation"]:
        raise ValueError("Result version or operation does not match the request.")
    components, rows = result.get("components"), result.get("rows")
    if not isinstance(components, list) or any(not isinstance(name, str) for name in components) or len(set(components)) != len(components):
        raise ValueError("Result components must be unique strings.")
    if not isinstance(rows, list) or len(rows) != len(request["rows"]):
        raise ValueError("A result row is required for every input row.")
    for index, row in enumerate(rows):
        if not isinstance(row, dict) or type(row.get("input_index")) is not int or type(row.get("source_index")) is not int or row["input_index"] != index or row["source_index"] != request["source_indices"][index]:
            raise ValueError("Result row identity does not match its input.")
        if not isinstance(row.get("sample"), str) or row.get("status") not in ("ok", "omitted"):
            raise ValueError("Invalid result row status or sample name.")
        values, reasons = row.get("values"), row.get("reasons")
        if not isinstance(values, dict) or set(values) != set(components):
            raise ValueError("Result values must match the declared components.")
        try:
            valid_values = all(value is None or (type(value) in (int, float) and math.isfinite(value)) for value in values.values())
        except OverflowError:
            valid_values = False
        if not valid_values:
            raise ValueError("Result values must be finite numbers or null.")
        if not isinstance(reasons, list) or any(not isinstance(reason, str) or not reason for reason in reasons):
            raise ValueError("Result reasons must be nonempty strings.")
        if (row["status"] == "omitted" and not reasons) or (row["status"] == "ok" and reasons):
            raise ValueError("Omitted rows require reasons; successful rows cannot have them.")
    for name in ("notes", "warnings"):
        if not isinstance(result.get(name), list) or any(not isinstance(message, str) for message in result[name]):
            raise ValueError(f"{name} must be a list of strings.")
    if not isinstance(result.get("audit"), dict):
        raise ValueError("A preparation audit is required.")


def tas_result(request: PreparationRequest, result: dict[str, Any]) -> PreparationResult:
    """Adapt the existing TAS result without changing its HTTP response."""
    validate_request(request)
    if request["operation"] != "tas_anhydrous_normalization":
        raise ValueError("The TAS adapter requires the TAS preparation operation.")
    components = result["audit"]["components"]
    if len(result["rows"]) != len(request["rows"]):
        raise ValueError("TAS row count does not match the request.")
    prepared = []
    for index, row in enumerate(result["rows"]):
        if row["Source row"] != request["source_indices"][index] + 1:
            raise ValueError("TAS source row does not match the request.")
        status = row["TAS status"]
        prepared.append({"input_index": index, "source_index": request["source_indices"][index],
                         "sample": row["Sample"], "status": "ok" if status == "OK" else "omitted",
                         "values": {component: row[component] for component in components},
                         "reasons": [] if status == "OK" else [status]})
    converted = {"version": CONTRACT_VERSION, "operation": request["operation"], "components": components,
                 "rows": prepared, "notes": result["notes"], "warnings": result["warnings"], "audit": result["audit"]}
    validate_result(converted, request)
    return converted
