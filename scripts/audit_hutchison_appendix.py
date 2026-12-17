"""Compare the independent Appendix A engine and the existing major-oxide mode."""
import argparse
import csv
from collections import Counter
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.CIPW import OXIDE_MASS
from modules.CIPW_Hutchison import calculate_hutchison
from modules.Hutchison_1975 import calculate_hutchison_1975


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("adjusted", type=Path)
    args = parser.parse_args()
    other = ('BAO', 'CO2', 'COO', 'CR2O3', 'CS2O', 'LI2O', 'NIO', 'RB2O',
             'SO3', 'SRO', 'V2O3', 'ZRO2', 'S', 'F', 'CL')
    counts = Counter()
    maximum = (0., None, None)
    with args.adjusted.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            if any(float(row[name + 'ADJ']) != 0 for name in other):
                continue
            sample = {name: float(row[name.upper() + 'ADJ']) for name in OXIDE_MASS}
            old = calculate_hutchison(sample)
            try:
                new = calculate_hutchison_1975(sample)
            except ValueError as error:
                counts[str(error).split(';')[0]] += 1
                continue
            counts['closed'] += 1
            if new['minerals_wt_percent']['Sp-Mg'] or new['minerals_wt_percent']['Sp-Fe']:
                counts['spinel'] += 1
            old_total = old['normative_sum_wt_percent']
            for name, value in new['minerals_wt_percent'].items():
                difference = abs(value - 100 * old['minerals_wt_percent'].get(name, 0) / old_total)
                if difference > maximum[0]:
                    maximum = (difference, row['CONSECUT'], name)
    print('Counts:', dict(counts))
    print('Maximum normalized mineral difference (wt.%, sample, mineral):', maximum)
    print('Different constants, spinel rules and normalization prevent interpreting these differences as errors.')


if __name__ == '__main__':
    main()
