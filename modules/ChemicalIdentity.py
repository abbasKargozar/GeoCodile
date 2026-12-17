"""Chemical column identity and unit recognition, independent of file readers and plots."""

import re
import unicodedata
from typing import Dict, Optional

# Canonical Major Oxides in Geochemistry
CANONICAL_OXIDES: Dict[str, str] = {
    "sio2": "SiO2",
    "tio2": "TiO2",
    "al2o3": "Al2O3",
    "fe2o3": "Fe2O3",
    "fe2o3t": "Fe2O3T",
    "feot": "FeOT",
    "feo": "FeO",
    "mno": "MnO",
    "mgo": "MgO",
    "cao": "CaO",
    "na2o": "Na2O",
    "k2o": "K2O",
    "p2o5": "P2O5",
    "cr2o3": "Cr2O3",
    "nio": "NiO",
    "bao": "BaO",
    "sro": "SrO",
    "zro2": "ZrO2",
    "so3": "SO3",
    "h2o": "H2O",
    "h2o+": "H2O+",
    "h2o-": "H2O-",
    "co2": "CO2",
    "loi": "LOI",
    "total": "Total",
    "sum": "Total",
}

# Canonical Chemical Elements (Periodic Table)
CANONICAL_ELEMENTS: Dict[str, str] = {
    el.lower(): el for el in [
        "H", "He", "Li", "Be", "B", "C", "N", "O", "F", "Ne",
        "Na", "Mg", "Al", "Si", "P", "S", "Cl", "Ar", "K", "Ca",
        "Sc", "Ti", "V", "Cr", "Mn", "Fe", "Co", "Ni", "Cu", "Zn",
        "Ga", "Ge", "As", "Se", "Br", "Kr", "Rb", "Sr", "Y", "Zr",
        "Nb", "Mo", "Tc", "Ru", "Rh", "Pd", "Ag", "Cd", "In", "Sn",
        "Sb", "Te", "I", "Xe", "Cs", "Ba", "La", "Ce", "Pr", "Nd",
        "Pm", "Sm", "Eu", "Gd", "Tb", "Dy", "Ho", "Er", "Tm", "Yb",
        "Lu", "Hf", "Ta", "W", "Re", "Os", "Ir", "Pt", "Au", "Hg",
        "Tl", "Pb", "Bi", "Po", "At", "Rn", "Fr", "Ra", "Ac", "Th",
        "Pa", "U"
    ]
}

# Common Sample Identifier column keywords
SAMPLE_ID_KEYWORDS = {
    "sample", "sampleid", "sample_id", "sample no", "sample_no", "samplename",
    "sample_name", "id", "name", "code", "specimen", "label", "station",
    "hole_id", "holeid", "dhh", "نمونه", "نام نمونه", "کد نمونه", "شماره نمونه"
}


def parse_chemical_header(raw_header: str) -> Dict[str, Optional[str]]:
    """
    Analyze a column name to detect if it represents an oxide, trace element, or sample ID.
    Normalizes variations like 'Si_O2', 'SIO2 (%)', 'sio2_wt%', 'La_ppm', 'Ba (ug/g)'.
    """
    original = str(raw_header).strip()
    if not original:
        return {"original": original, "normalized": "col", "category": "unknown", "unit": None}

    # Check if it is a Sample ID column
    clean_lower = re.sub(r"[\s_\-]+", " ", original.lower()).strip()
    if clean_lower in SAMPLE_ID_KEYWORDS or any( clean_lower.startswith(k + " ") for k in ("sample", "id", "کد", "نام") ):
        return {"original": original, "normalized": original, "category": "sample_id", "unit": None}

    # Extract explicit unit if present: ppm, ppb, wt%, %, ug/g, mg/kg
    unit_match = re.search(r"(?:\b|_|\(|\s)(wt\.?\s*%|%|ppm|ppb|ug/g|µg/g|mg/kg|g/t)(?:\b|\)|\s|$)", original, re.IGNORECASE)
    detected_unit = unit_match.group(1).lower().replace(" ", "") if unit_match else None
    if detected_unit in ("wt%", "wt.%"):
        detected_unit = "%"

    # Strip units, brackets, and separators to isolate chemical token
    token = unicodedata.normalize("NFKC", original)
    if unit_match:
        token = unicodedata.normalize("NFKC", original[:unit_match.start()] + original[unit_match.end():])
    token = re.sub(r"[\(\)\[\]\{\}_\-\s\.]+", "", token)

    # Check against canonical oxides (e.g., Si_O2 -> sio2 -> SiO2)
    token_lower = token.lower()
    if token_lower in CANONICAL_OXIDES:
        norm_name = CANONICAL_OXIDES[token_lower]
        unit = detected_unit or ("%" if norm_name != "Total" else "%")
        return {"original": original, "normalized": norm_name, "category": "oxide", "unit": unit}

    # Check against canonical chemical elements (e.g., La_ppm -> La)
    if token_lower in CANONICAL_ELEMENTS:
        norm_name = CANONICAL_ELEMENTS[token_lower]
        unit = detected_unit or "ppm"
        return {"original": original, "normalized": norm_name, "category": "element", "unit": unit}

    # Handle element + atomic mass isotopes or suffixes like 'Pb206', 'Fe_tot'
    el_prefix_match = re.match(r"^([A-Za-z]{1,2})(?:\d+|\b)", token)
    if el_prefix_match and el_prefix_match.group(1).lower() in CANONICAL_ELEMENTS and detected_unit:
        norm_name = CANONICAL_ELEMENTS[el_prefix_match.group(1).lower()]
        return {"original": original, "normalized": norm_name, "category": "element", "unit": detected_unit}

    return {"original": original, "normalized": original, "category": "other", "unit": detected_unit}


