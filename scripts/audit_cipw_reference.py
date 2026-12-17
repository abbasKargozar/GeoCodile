"""Compare the CIPW engine with the supplied pyrolite reference tables."""
import argparse
import csv
from collections import Counter
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.CIPW import ELEMENT_MASS, MINOR_MASS, OXIDE_MASS, TRACE_OXIDES, calculate_cipw


MINOR = ("BAO", "CO2", "COO", "CR2O3", "CS2O", "LI2O", "NIO", "RB2O",
         "SO3", "SRO", "V2O3", "ZRO2", "S", "F", "CL")
MINERALS = {"Qz": "Q", "Or": "OR", "Ab": "AB", "An": "AN", "Ne": "NE",
            "Lc": "LC", "Kp": "KP", "Ks": "KS", "Ns": "NS", "Ac": "AC",
            "C": "C", "Tn": "SPH", "Ru": "RU", "Pf": "PER", "Mt": "MT",
            "Hm": "HE", "Il": "IL", "Ap": "AP", "Wo": "WO", "Cs": "CS",
            "Di-Fe": "DIF", "Di-Mg": "DIM", "Hy-Fe": "HYF", "Hy-Mg": "HYM",
            "Ol-Fe": "FA", "Ol-Mg": "FO"}
MINOR_MINERALS = {"Zrn": "ZIR", "Fl": "FR", "Hl": "HL", "Th": "TH",
                  "Py": "PYR", "Cal": "CC", "Nc": "CAN", "Chr": "CHR"}


def load_table(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream))
    keyed = {row["CONSECUT"]: row for row in rows}
    if len(keyed) != len(rows) or "" in keyed:
        raise ValueError(f"Duplicate or missing CONSECUT in {path}")
    return keyed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Directory containing adjusted.csv and expected.csv")
    parser.add_argument("--tolerance", type=float, default=1e-6, help="Absolute mineral tolerance in wt.%%")
    parser.add_argument("--minor-only", action="store_true", help="Compare records with adjusted minor components")
    args = parser.parse_args()
    if not 0 <= args.tolerance < float("inf"):
        parser.error("tolerance must be finite and nonnegative")
    adjusted = load_table(args.directory / "adjusted.csv")
    expected = load_table(args.directory / "expected.csv")
    if adjusted.keys() != expected.keys():
        raise ValueError("Adjusted and expected sample identifiers do not match")
    skipped = Counter()
    differences = []
    eligible = comparisons = missing = 0
    maximum = 0.0
    largest_adjusted_difference = 0.0
    for sample_id, row in adjusted.items():
        active = [component for component in MINOR if float(row[component + "ADJ"]) != 0]
        if bool(active) != args.minor_only:
            skipped.update(active)
            continue
        if args.minor_only and float(row["CO2ADJ"]) != 0:
            skipped["CO2_MODE_UNKNOWN"] += 1
            continue
        eligible += 1
        sample = {oxide: float(row[oxide.upper() + "ADJ"]) for oxide in OXIDE_MASS}
        if args.minor_only:
            major_sum = sum(sample.values())
            if major_sum <= 0:
                raise ValueError(f"Nonpositive major-oxide total for {sample_id}")
            inverse_factor = 100 / major_sum
            for element, (oxide, mass, atomic_mass, atoms) in TRACE_OXIDES.items():
                sample[element] = float(row[oxide.upper() + "ADJ"]) * inverse_factor * 10000 * atoms * atomic_mass / mass
            for element in ELEMENT_MASS:
                sample[element] = float(row[element.upper() + "ADJ"]) * inverse_factor * 10000
            for oxide in MINOR_MASS:
                sample[oxide] = float(row[oxide.upper() + "ADJ"]) * inverse_factor
        result = calculate_cipw(sample)
        largest_adjusted_difference = max(largest_adjusted_difference, *(abs(value - float(row[oxide.upper() + "ADJ"]))
                                          for oxide, value in result["adjusted_wt_percent"].items()))
        sample_differences = []
        for mineral, column in {**MINERALS, **(MINOR_MINERALS if args.minor_only else {})}.items():
            reference = expected[sample_id][column + "_NORM"].strip()
            if reference.lower() in ("", "none"):
                missing += 1
                continue
            difference = abs(result["minerals_wt_percent"][mineral] - float(reference))
            comparisons += 1
            maximum = max(maximum, difference)
            if difference > args.tolerance:
                sample_differences.append((mineral, difference))
        if sample_differences:
            differences.append((sample_id, row["INT_NAME"], result["free_p2o5_wt_percent"], sample_differences))
    scope = "minor-component" if args.minor_only else "major-only"
    print(f"Reference samples: {len(adjusted)}; {scope} eligible: {eligible}; excluded: {len(adjusted) - eligible}")
    print(f"Maximum adjusted-input difference: {largest_adjusted_difference:.9g} wt.%")
    print(f"Mineral comparisons: {comparisons}; missing reference values: {missing}; tolerance: {args.tolerance:g} wt.%")
    print(f"Matching eligible samples: {eligible - len(differences)}; differing samples: {len(differences)}; maximum difference: {maximum:.9g} wt.%")
    if skipped:
        print("Excluded component counts: " + ", ".join(f"{name}={count}" for name, count in sorted(skipped.items())))
    for sample_id, name, free_phosphate, sample_differences in differences:
        detail = ", ".join(f"{mineral}={difference:.9g}" for mineral, difference in sample_differences)
        print(f"{sample_id} {name}: free P2O5={free_phosphate:.9g}; absolute differences: {detail}")
    return 1 if differences else 0


if __name__ == "__main__":
    sys.exit(main())
