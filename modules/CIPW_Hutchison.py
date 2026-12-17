"""Anhydrous, major-oxide Hutchison-style CIPW using GCDkit conventions."""
from modules.CIPW import OXIDE_MASS, calculate_cipw


INPUT_MASS = {"SiO2": 60.078, "TiO2": 79.865, "Al2O3": 101.961,
              "Fe2O3": 159.677, "FeO": 71.839, "MnO": 70.937,
              "MgO": 40.299, "CaO": 56.077, "Na2O": 61.979,
              "K2O": 94.195, "P2O5": 141.943}

MINERAL_MASS = {"Qz": 60.08480, "C": 101.96128, "Or": 556.66548,
                "Ab": 524.44902, "An": 278.21028, "Lc": 436.49588,
                "Ne": 284.10982, "Kp": 316.32628, "Ac": 462.01034,
                "Ns": 122.06374, "Ks": 154.28020, "Di-Mg": 216.5534,
                "Di-Fe": 248.09, "Wo": 116.16, "Hy-Mg": 100.39,
                "Hy-Fe": 131.93, "Ol-Mg": 140.70, "Ol-Fe": 203.78,
                "Cs": 172.24, "Mt": 231.54, "Il": 151.75,
                "Hm": 159.69, "Tn": 196.06, "Pf": 135.98,
                "Ru": 79.90, "Ap": 336.21}


def calculate_hutchison(sample, iron_mode="measured", ferric_fraction=None, carbon_mode="free"):
    """Calculate a major-oxide norm with GCDkit 6.3's Hutchison conventions.

    Results are normalized to the 100 wt.% major-oxide basis. The historical
    fluorapatite formula is retained even when fluorine was not measured.
    """
    if carbon_mode != "free":
        raise ValueError("The Hutchison major-oxide mode does not allocate CO2.")
    unsupported = set(sample) - set(OXIDE_MASS) - {"FeOT", "Fe2O3T"} if isinstance(sample, dict) else set()
    if unsupported:
        raise ValueError("Hutchison major-oxide mode does not support: " + ", ".join(sorted(unsupported)) + ".")
    major_result = calculate_cipw(sample, iron_mode, ferric_fraction)
    adjusted = {name: major_result["adjusted_wt_percent"][name] for name in OXIDE_MASS}
    equivalent = {name: adjusted[name] * OXIDE_MASS[name] / INPUT_MASS[name] for name in OXIDE_MASS}
    scale = sum(equivalent.values()) / 100
    common = calculate_cipw(equivalent)
    iron_moles = equivalent["FeO"] / OXIDE_MASS["FeO"] + equivalent["MnO"] / OXIDE_MASS["MnO"]
    iron_mass = ((equivalent["FeO"] + equivalent["MnO"]) / iron_moles if iron_moles else OXIDE_MASS["FeO"])
    silica, alumina, calcium, sodium, potassium = (OXIDE_MASS[name] for name in ("SiO2", "Al2O3", "CaO", "Na2O", "K2O"))
    shared_mass = {"Qz": silica, "C": alumina, "Or": potassium + alumina + 6 * silica,
                   "Ab": sodium + alumina + 6 * silica, "An": calcium + alumina + 2 * silica,
                   "Lc": potassium + alumina + 4 * silica, "Ne": sodium + alumina + 2 * silica,
                   "Kp": potassium + alumina + 2 * silica, "Ac": sodium + OXIDE_MASS["Fe2O3"] + 4 * silica,
                   "Ns": sodium + silica, "Ks": potassium + silica,
                   "Di-Mg": calcium + OXIDE_MASS["MgO"] + 2 * silica,
                   "Di-Fe": calcium + iron_mass + 2 * silica, "Wo": calcium + silica,
                   "Hy-Mg": OXIDE_MASS["MgO"] + silica, "Hy-Fe": iron_mass + silica,
                   "Ol-Mg": 2 * OXIDE_MASS["MgO"] + silica, "Ol-Fe": 2 * iron_mass + silica,
                   "Cs": 2 * calcium + silica, "Mt": iron_mass + OXIDE_MASS["Fe2O3"],
                   "Il": iron_mass + OXIDE_MASS["TiO2"], "Hm": OXIDE_MASS["Fe2O3"],
                   "Tn": calcium + OXIDE_MASS["TiO2"] + silica, "Pf": calcium + OXIDE_MASS["TiO2"],
                   "Ru": OXIDE_MASS["TiO2"], "Ap": 10 * calcium / 3 + OXIDE_MASS["P2O5"]}
    minerals = {name: common["minerals_wt_percent"][name] * scale * mass / shared_mass[name]
                for name, mass in MINERAL_MASS.items()}
    free_phosphate = common["free_p2o5_wt_percent"] * scale * INPUT_MASS["P2O5"] / OXIDE_MASS["P2O5"]
    deficit = common["silica_deficit_wt_percent"] * scale * INPUT_MASS["SiO2"] / OXIDE_MASS["SiO2"]
    warnings = ["Hutchison-style major-oxide norm uses a fixed fluorapatite weight; fluorine is not measured.",
                "Normative sum is not a mass-balance check; minor and volatile components are omitted."]
    if adjusted["SiO2"] < 45 and minerals["C"] > 1e-9:
        warnings.append("This method does not allocate normative spinel; consider Hutchison Appendix A for low-silica, corundum-bearing samples.")
    if free_phosphate > 1e-9:
        warnings.append("Unallocated P2O5 remains.")
    if deficit > 1e-9:
        warnings.append("Residual silica deficiency; interpret norm with caution.")
    return {**major_result, "method": "Hutchison-style anhydrous major oxides",
            "adjusted_wt_percent": adjusted, "minerals_wt_percent": minerals,
            "free_p2o5_wt_percent": free_phosphate, "silica_deficit_wt_percent": deficit,
            "free_components_wt_percent": {"P2O5": free_phosphate, "F": None, "Cl": None, "S": None,
                                           "SO3": None, "CO2": None, "Cr2O3_V2O3": None},
            "free_oxygen_wt_percent": None, "mass_balance_wt_percent": None, "mass_balance_error": None,
            "normative_sum_wt_percent": sum(minerals.values()),
            "di": sum(minerals[name] for name in ("Qz", "Or", "Ab", "Ne", "Lc", "Kp")), "warnings": warnings}
