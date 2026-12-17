"""Compare Appendix A with an independently generated GCDkit CIPW CSV."""
import argparse
import csv
from pathlib import Path
import statistics
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.CIPW import OXIDE_MASS
from modules.Hutchison_1975 import calculate_hutchison_1975
from scripts.audit_gcdkit_reference import MINERALS


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("adjusted", type=Path)
    parser.add_argument("reference", type=Path)
    args = parser.parse_args()
    with args.adjusted.open(encoding="utf-8-sig", newline="") as stream:
        inputs = {row['CONSECUT']: row for row in csv.DictReader(stream)}
    with args.reference.open(encoding="utf-8-sig", newline="") as stream:
        references = list(csv.DictReader(stream))
    mapping = {**MINERALS, 'Sp-Mg': 'MgSp', 'Sp-Fe': 'FeSp'}
    errors, skipped = [], []
    for reference in references:
        key = reference['']
        sample = {name: float(inputs[key][name.upper() + 'ADJ']) for name in OXIDE_MASS}
        try:
            result = calculate_hutchison_1975(sample)
        except ValueError as error:
            skipped.append((key, str(error)))
            continue
        target_sum = float(reference['Sum'])
        if target_sum <= 0:
            raise ValueError(f'Invalid reference sum: {key}')
        differences = {name: abs(result['minerals_wt_percent'][name] -
                                 100 * float(reference[column]) / target_sum)
                       for name, column in mapping.items()}
        worst = max(differences, key=differences.get)
        spinel = result['minerals_wt_percent']['Sp-Mg'] + result['minerals_wt_percent']['Sp-Fe']
        errors.append((key, differences[worst], worst, spinel))
    ordinary = [entry for entry in errors if entry[3] < 1e-9]
    print(f'Reference rows: {len(references)}; reportable: {len(errors)}; skipped: {len(skipped)}')
    for key, reason in skipped:
        print(f'Skipped {key}: {reason}')
    print(f'Samples with spinel: {[(key, value) for key, _, _, value in errors if value >= 1e-9]}')
    if ordinary:
        worst = max(ordinary, key=lambda item: item[1])
        print(f'Without spinel: {len(ordinary)}; median sample maximum: {statistics.median(item[1] for item in ordinary):.8f} wt.%')
        print(f'Maximum difference: {worst[1]:.8f} wt.% (sample {worst[0]}, {worst[2]})')
        for tolerance in (.001, .01, .05, .1):
            print(f'All minerals within {tolerance:.3f} wt.%: {sum(item[1] <= tolerance for item in ordinary)}/{len(ordinary)}')
    print('Comparative benchmark only: mineral masses, spinel rules and handling of residual silica differ.')


if __name__ == '__main__':
    main()
