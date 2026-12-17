"""Source-defined differentiation indices for oxide analyses in weight percent."""
import math


FE2O3_TO_FEO = 2 * 71.844 / 159.687

DEFINITIONS = {
    "mg_number": ("100 (MgO/40.304) / (MgO/40.304 + FeO/71.844)", ("MgO", "FeO")),
    "feo_mgo": ("FeO(total) / MgO", ("MgO",)),
    "fe_star": ("FeO(total) / (FeO(total) + MgO)", ("MgO",)),
    "solidification": ("100 MgO / (MgO + FeO + Fe2O3 + Na2O + K2O)", ("MgO", "FeO", "Fe2O3", "Na2O", "K2O")),
    "simpson_felsic": ("100 (Na2O + K2O) / (CaO + Na2O + K2O)", ("CaO", "Na2O", "K2O")),
    "simpson_mafic": ("100 (FeO + Fe2O3) / (MgO + FeO + Fe2O3)", ("MgO", "FeO", "Fe2O3")),
    "cia": ("100 Al2O3(mol) / (Al2O3(mol) + CaO*(mol) + Na2O(mol) + K2O(mol))", ("Al2O3", "Na2O", "K2O")),
    "larsen": ("100 (SiO2/3 + K2O - MgO - CaO* - FeO*) / sum(Larsen components)", ("SiO2", "Al2O3", "FeO", "Fe2O3", "MnO", "MgO", "CaO", "BaO", "SrO", "Na2O", "K2O")),
    "di": ("Qz + Or + Ab + Ne + Lc + Kp (provided normative mineral wt.%)", ("Qz", "Or", "Ab", "Ne", "Lc", "Kp")),
}


def calculate_index(name, sample):
    """Return a value and its calculation trace; missing values never imply zero."""
    if name not in DEFINITIONS:
        raise ValueError(f"Unknown differentiation index: {name}")
    if not isinstance(sample, dict):
        raise ValueError("Sample must be an object of oxide values in wt.%.")

    formula, required = DEFINITIONS[name]
    used = {}
    details = {}

    def oxide(key):
        value = sample.get(key)
        if value is None or isinstance(value, bool) or (isinstance(value, str) and not value.strip()):
            raise ValueError(f"Missing {key}.")
        try:
            value = float(value)
        except (TypeError, ValueError):
            raise ValueError(f"Invalid {key}.") from None
        if not math.isfinite(value) or value < 0:
            raise ValueError(f"Invalid {key}.")
        used[key] = value
        return value

    def ratio(numerator, denominator, scale=1):
        if denominator <= 0:
            raise ValueError("Index denominator must be positive.")
        return scale * numerator / denominator

    try:
        for key in required:
            oxide(key)
        if name == "di":
            value = sum(used.values())
            details = {"method": "Sum of user-provided normative mineral weight percentages; CIPW norm is not calculated by GeoCodile."}
            iron_method = None
        elif name in ("feo_mgo", "fe_star"):
            representations = [key for key in ("FeOT", "Fe2O3T") if sample.get(key) is not None]
            has_split = any(sample.get(key) is not None for key in ("FeO", "Fe2O3"))
            if len(representations) > 1 or (representations and has_split):
                raise ValueError("Ambiguous iron representation; choose one total or both FeO and Fe2O3.")
            if representations:
                key = representations[0]
                total = oxide(key) * (FE2O3_TO_FEO if key == "Fe2O3T" else 1)
                iron_method = f"{key} converted to FeO(total)" if key == "Fe2O3T" else "FeOT as reported"
            else:
                total = oxide("FeO") + oxide("Fe2O3") * FE2O3_TO_FEO
                iron_method = "FeO + Fe2O3 converted to FeO equivalent"
            value = ratio(total, used["MgO"] + (total if name == "fe_star" else 0))
        elif name == "cia":
            aluminum = used["Al2O3"] / 101.9613
            sodium = used["Na2O"] / 61.97894
            potassium = used["K2O"] / 94.196
            if "CaO_silicate" in sample:
                silicate_calcium = oxide("CaO_silicate") / 56.0774
                details = {"silicate_cao_moles": silicate_calcium, "method": "User-provided silicate CaO; its determination and suitability must be independently verified."}
            else:
                calcium = oxide("CaO") / 56.0774
                phosphorus = oxide("P2O5") / 141.9445
                corrected_calcium = calcium - (10 / 3) * phosphorus
                if corrected_calcium < 0:
                    raise ValueError("Phosphate correction exceeds total CaO; review P2O5 and CaO.")
                silicate_calcium = min(corrected_calcium, sodium)
                details = {"phosphate_corrected_cao_moles": corrected_calcium, "estimated_silicate_cao_moles": silicate_calcium,
                           "method": "McLennan (1993): phosphate correction and min(CaO, Na2O); CaO* is estimated"}
            value = ratio(aluminum, aluminum + silicate_calcium + sodium + potassium, 100)
            iron_method = None
        elif name == "larsen":
            iron = used["FeO"] + 0.9 * used["Fe2O3"] + used["MnO"]
            calcium = used["CaO"] + used["BaO"] + used["SrO"]
            total = used["SiO2"] + used["Al2O3"] + iron + used["MgO"] + calcium + used["Na2O"] + used["K2O"]
            value = ratio(used["SiO2"] / 3 + used["K2O"] - used["MgO"] - calcium - iron, total, 100)
            iron_method = "FeO + 0.9 Fe2O3 + MnO, as in Larsen (1938)"
            details = {"combined_iron_wt_percent": iron, "combined_calcium_wt_percent": calcium, "normalization_sum": total}
        elif name == "mg_number":
            magnesium = used["MgO"] / 40.304
            ferrous = used["FeO"] / 71.844
            value = ratio(magnesium, magnesium + ferrous, 100)
            iron_method = "Provided FeO used as ferrous iron; measurement or estimation is not inferred"
        elif name == "solidification":
            value = ratio(used["MgO"], sum(used.values()), 100)
            iron_method = "FeO and Fe2O3 used separately as reported"
        elif name == "simpson_felsic":
            value = ratio(used["Na2O"] + used["K2O"], sum(used.values()), 100)
            iron_method = None
        else:
            value = ratio(used["FeO"] + used["Fe2O3"], sum(used.values()), 100)
            iron_method = "FeO and Fe2O3 used separately as reported"
        return {"value": value, "formula": formula, "inputs_wt_percent": used, "iron_method": iron_method, "details": details, "reason": None}
    except ValueError as error:
        return {"value": None, "formula": formula, "inputs_wt_percent": used, "iron_method": None, "reason": str(error)}
