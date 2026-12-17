"""Major-oxide Hutchison Appendix A and experimental norm conversions."""
from modules.CIPW import OXIDE_MASS, calculate_cipw
from modules.Hutchison_Appendix_A import standard


FACTORS = {
    "Q": (1.079, 1.031), "C": (.916, 1.564), "OR": (1., 1.),
    "AB": (.942, 1.019), "AN": (1., 1.074), "LC": (.980, .965),
    "NE": (.851, 1.012), "KP": (.947, 1.016), "AC": (1.037, 1.381),
    "NS": (.731, 1.019), "KS": (.924, 1.070), "WO": (1.043, 1.109),
    "EN": (.902, 1.249), "FS": (1.185, 1.541), "FO": (.843, 1.253),
    "FA": (1.220, 1.708), "CS": (1.031, 1.288), "MT": (1.387, 2.016),
    "HM": (1.435, 2.043), "IL": (1.363, 1.829), "TN": (1.174, 1.362),
    "PF": (1.221, 1.568), "RU": (1.435, 1.634), "AP": (1.108, 1.265),
    "Mg-SP": (.852, 1.381), "Fe-SP": (1.041, 1.712),
    "Mg-DI": (.973, 1.253), "Fe-DI": (1.114, 1.385),
}
NAMES = {"Q": "Qz", "OR": "Or", "AB": "Ab", "AN": "An", "LC": "Lc",
         "NE": "Ne", "KP": "Kp", "AC": "Ac", "NS": "Ns", "KS": "Ks",
         "WO": "Wo", "EN": "Hy-Mg", "FS": "Hy-Fe", "FO": "Ol-Mg",
         "FA": "Ol-Fe", "CS": "Cs", "MT": "Mt", "HM": "Hm", "IL": "Il",
         "TN": "Tn", "PF": "Pf", "RU": "Ru", "AP": "Ap",
         "Mg-SP": "Sp-Mg", "Fe-SP": "Sp-Fe", "Mg-DI": "Di-Mg", "Fe-DI": "Di-Fe", "C": "C"}


def convert_norm(members, factor_index):
    weighted = {name: float(value) / FACTORS[name][factor_index]
                for name, value in members.items() if value}
    total = sum(weighted.values())
    if not total:
        raise ValueError("Cannot convert an empty norm.")
    return {NAMES[name]: 100 * weighted.get(name, 0) / total for name in FACTORS}


def calculate_hutchison_1975(sample, iron_mode="measured", ferric_fraction=None, carbon_mode="free"):
    if carbon_mode != "free" or not isinstance(sample, dict):
        raise ValueError("This method accepts major oxides only.")
    unsupported = set(sample) - set(OXIDE_MASS) - {"FeOT", "Fe2O3T"}
    if unsupported:
        raise ValueError("Unsupported components: " + ", ".join(sorted(unsupported)))
    prepared = calculate_cipw(sample, iron_mode, ferric_fraction)
    result = standard({name: prepared["adjusted_wt_percent"][name] for name in OXIDE_MASS})
    if result["status"] != "silica_closed":
        raise ValueError(f"Hutchison norm is not reportable: {result['status']}; residual silica deficit {float(result['D_SiO2_wt']):.6g} wt.%.")
    dry = result["dry_wt"]
    weights = {NAMES[name]: float(dry[name]) for name in FACTORS}
    catanorm = convert_norm(dry, 0)
    volume = convert_norm(dry, 1)
    warnings = ["Experimental Hutchison Appendix A; fixed fluorapatite weight assumes fluorine even when not measured."]
    if dry["HM"]:
        warnings.append("Catanorm hematite uses the printed factor 1.435, which differs slightly from its reconstructed value.")
    if result["excess_wt"].get("P2O5"):
        warnings.append("Unallocated P2O5 remains on the input basis.")
    return {**prepared, "method": "Hutchison (1975) Appendix A, major oxides",
            "minerals_wt_percent": weights, "minerals_volume_percent": volume,
            "minerals_catanorm_percent": catanorm,
            "di": sum(weights[name] for name in ("Qz", "Or", "Ab", "Ne", "Lc", "Kp")),
            "hutchison_salic_minus_an": float(result["indices"]["differentiation_index"]),
            "crystallization_index": float(result["indices"]["crystallization_index"]),
            "free_p2o5_wt_percent": float(result["excess_wt"].get("P2O5", 0)),
            "free_components_wt_percent": {"P2O5": float(result["excess_wt"].get("P2O5", 0)),
                                           "F": None, "Cl": None, "S": None, "SO3": None,
                                           "CO2": None, "Cr2O3_V2O3": None},
            "free_oxygen_wt_percent": None,
            "silica_deficit_wt_percent": 0., "normative_sum_wt_percent": sum(weights.values()),
            "mass_balance_wt_percent": None, "mass_balance_error": None, "warnings": warnings}
