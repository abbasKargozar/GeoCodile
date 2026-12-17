"""Data preparation for the Le Bas et al. (1986) TAS diagram."""

import math
import re

from modules.ChemicalIdentity import parse_chemical_header
from modules.DataTreatment import CompositionNormalizer


REQUIRED = ("SiO2", "TiO2", "Al2O3", "MnO", "MgO", "CaO", "Na2O", "K2O", "P2O5")
OPTIONAL = ("Cr2O3", "NiO", "BaO", "SrO", "ZrO2", "SO3")
IRON = ("FeO", "Fe2O3", "FeOT", "Fe2O3T")
NUMERIC = re.compile(r"^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$", re.I)


def _number(raw):
    if isinstance(raw, bool) or raw is None:
        return None
    if isinstance(raw, str):
        raw = raw.strip()
        if not NUMERIC.fullmatch(raw):
            return None
    try:
        number = float(raw)
    except (TypeError, ValueError, OverflowError):
        return None
    return number if math.isfinite(number) and number >= 0 else None


def prepare_tas(payload):
    columns, rows = payload.get("columns"), payload.get("rows")
    if not isinstance(columns, list) or not isinstance(rows, list) or not rows:
        raise ValueError("A nonempty table is required.")
    if any(not isinstance(column, str) for column in columns) or len(set(columns)) != len(columns):
        raise ValueError("Column names must be unique strings.")
    if any(not isinstance(row, dict) for row in rows):
        raise ValueError("Every sample must be an object.")
    by_name = {}
    sample_column = None
    for column in columns:
        parsed = parse_chemical_header(column)
        if parsed["category"] == "sample_id" and sample_column is None:
            sample_column = column
        if parsed["normalized"] in (*REQUIRED, *OPTIONAL, *IRON, "H2O+", "CO2"):
            by_name.setdefault(parsed["normalized"], []).append((column, parsed["unit"]))
    duplicates = [name for name, matches in by_name.items() if len(matches) > 1]
    if duplicates:
        raise ValueError("Multiple columns match: " + ", ".join(duplicates) + ". Keep one column per oxide.")
    missing = [name for name in REQUIRED if name not in by_name]
    if missing:
        raise ValueError("Cannot normalize an incomplete oxide set. Missing columns: " + ", ".join(missing) + ". Check the active Sheet and oxide column names; TAS requires measured SiO2, Na2O and K2O.")
    available_iron = [name for name in IRON if name in by_name]
    if not available_iron:
        raise ValueError("Cannot normalize without an iron oxide column.")
    warnings, notes = [], []
    if "FeO" in by_name and "Fe2O3" in by_name:
        iron = ["FeO", "Fe2O3"]
        if "FeOT" in by_name or "Fe2O3T" in by_name:
            notes.append("FeO and Fe2O3 are used; total-iron columns are excluded to avoid double counting.")
    elif len(available_iron) == 1:
        iron = available_iron
        notes.append("A single iron-oxide representation is used as supplied; iron speciation was not estimated.")
    elif len([name for name in ("FeOT", "Fe2O3T") if name in by_name]) == 1:
        iron = [name for name in ("FeOT", "Fe2O3T") if name in by_name]
        notes.append("The total-iron column is used; incomplete speciated iron columns are excluded.")
    else:
        raise ValueError("Ambiguous iron columns. Supply one total iron representation or both FeO and Fe2O3.")
    components = [*REQUIRED, *iron, *(name for name in OPTIONAL if name in by_name)]
    for name in components:
        column, unit = by_name[name][0]
        if unit not in (None, "%"):
            raise ValueError(f"Column '{column}' must be in wt.%; found '{unit}'.")
    indices = payload.get("row_indices")
    if not isinstance(indices, list) or len(indices) != len(rows):
        indices = list(range(len(rows)))
    output_columns = ["Sample", "Source row", *components, "Na2O + K2O", "Anhydrous total before normalization", "TAS status"]
    output_rows, samples, audit_rows = [], [], []
    for index, row in enumerate(rows):
        values = {name: _number(row.get(by_name[name][0][0])) for name in components}
        invalid = [name for name, number in values.items() if number is None]
        sample = str(row.get(sample_column) or f"Sample {index + 1}") if sample_column else f"Sample {index + 1}"
        source_index = indices[index] if isinstance(indices[index], int) and not isinstance(indices[index], bool) and indices[index] >= 0 else index
        result = {"Sample": sample, "Source row": source_index + 1, **{name: None for name in components}, "Na2O + K2O": None, "Anhydrous total before normalization": None}
        total, normalized = None, None
        if not invalid:
            normalized, total = CompositionNormalizer.to_percent(values)
        if invalid:
            status = "Missing or invalid: " + ", ".join(invalid)
        elif normalized is None:
            status = "Invalid or zero oxide total"
        else:
            result.update(normalized)
            result["Na2O + K2O"] = normalized["Na2O"] + normalized["K2O"]
            result["Anhydrous total before normalization"] = total
            status = "OK"
            samples.append({"name": sample, "silica": normalized["SiO2"], "alkalis": result["Na2O + K2O"], "index": index})
        result["TAS status"] = status
        output_rows.append(result)
        audit_rows.append({"source_row": source_index + 1, "sample": sample, "input": values, "total": total, "status": status})
    for volatile, limit in (("H2O+", 2), ("CO2", 0.5)):
        if volatile in by_name:
            column, unit = by_name[volatile][0]
            if unit not in (None, "%"):
                warnings.append(f"{volatile} is not in wt.%; freshness threshold was not checked.")
            elif any((number := _number(row.get(column))) is not None and number > limit for row in rows):
                warnings.append(f"At least one sample exceeds the {volatile} freshness threshold of {limit} wt.%; interpret with caution.")
        else:
            notes.append(f"{volatile} was not supplied; its freshness threshold could not be checked.")
    notes.append("H2O, CO2 and LOI are excluded; other unlisted components are not included in the normalization total.")
    return {"columns": output_columns, "rows": output_rows, "samples": samples, "warnings": warnings, "notes": notes,
            "audit": {"operation": "tas_anhydrous_normalization", "reference": "Le Bas et al. (1986), p. 748",
                      "formula": "oxide / sum of selected anhydrous oxides * 100", "unit": "wt.%", "components": components,
                      "column_mapping": {name: by_name[name][0][0] for name in components}, "notes": notes, "warnings": warnings, "samples": audit_rows}}
