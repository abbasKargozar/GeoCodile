"""Compare the major-oxide Hutchison mode with separately generated GCDkit results."""
import argparse
import csv
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.CIPW import OXIDE_MASS
from modules.CIPW_Hutchison import calculate_hutchison


MINERALS = {"Qz": "Q", "C": "C", "Or": "Or", "Ab": "Ab", "An": "An", "Lc": "Lc",
            "Ne": "Ne", "Kp": "Kp", "Ac": "Ac", "Ns": "Ns", "Ks": "Ks", "Di-Mg": "MgDi",
            "Di-Fe": "FeDi", "Wo": "Wo", "Hy-Mg": "En", "Hy-Fe": "Fs", "Ol-Mg": "Fo",
            "Ol-Fe": "Fa", "Cs": "Dcs", "Mt": "Mt", "Il": "Il", "Hm": "Hm", "Tn": "Tn",
            "Pf": "Pf", "Ru": "Ru", "Ap": "Ap"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("adjusted", type=Path)
    parser.add_argument("reference", type=Path)
    args = parser.parse_args()
    with args.adjusted.open(encoding="utf-8-sig", newline="") as stream:
        adjusted = {row["CONSECUT"]: row for row in csv.DictReader(stream)}
    with args.reference.open(encoding="utf-8-sig", newline="") as stream:
        reference = list(csv.DictReader(stream))
    differences = []
    comparisons = 0
    maximum = 0.0
    for row in reference:
        source = adjusted[row[""]]
        result = calculate_hutchison({name: float(source[name.upper() + "ADJ"]) for name in OXIDE_MASS})
        for mineral, column in MINERALS.items():
            target = float(row[column])
            actual = result["minerals_wt_percent"][mineral]
            difference = abs(actual - target)
            comparisons += 1
            maximum = max(maximum, difference)
            if difference > 1e-6:
                differences.append((row[""], mineral, target, actual, result["silica_deficit_wt_percent"]))
    print(f"Samples: {len(reference)}; mineral comparisons: {comparisons}; maximum difference: {maximum:.9g} wt.%")
    print(f"Differences over 0.000001 wt.%: {len(differences)}")
    for sample, mineral, target, actual, deficit in differences:
        print(f"{sample} {mineral}: GCDkit={target:.9g}, GeoCodile={actual:.9g}, silica deficit={deficit:.9g}")
    return 1 if differences else 0


if __name__ == "__main__":
    sys.exit(main())
