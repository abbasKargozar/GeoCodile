"""Compare separately identified values reproduced in secondary publications."""
import csv
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
REPORTS = ROOT / 'reports/spider-comparison'
with (REPORTS / 'geocodile-custom.tsv').open(encoding='utf-8', newline='') as stream:
    actual = {(row['id'], row['element']): float(row['reference']) for row in csv.DictReader(stream, delimiter='\t')}

models = {
    'spider:morb-pearce-1983': ({'Sr': 120, 'K2O': .15, 'Rb': 2, 'Ba': 20, 'Th': .2, 'Ta': .18, 'Nb': 3.5, 'Ce': 10, 'P2O5': .12, 'Zr': 90, 'Hf': 2.4, 'Sm': 3.3, 'TiO2': 1.5, 'Y': 30, 'Yb': 3.4}, 'USGS Open-File Report 88-9, PDF page 10, Pearce MORB column'),
    'spider:org-pearce-1984': ({'K2O': .4, 'Rb': 4, 'Ba': 50, 'Th': .8, 'Ta': .7, 'Nb': 10, 'Ce': 35, 'Hf': 9, 'Zr': 340, 'Sm': 9, 'Y': 70, 'Yb': 8}, 'USGS Open-File Report 88-9, PDF page 10, Pearce ORG column; original Pearce 1984 Table 3 prints Yb 80'),
    'spider:pge-naldrett-duke-1980': ({'Os': .514, 'Ir': .540, 'Ru': .690, 'Rh': .200, 'Pt': 1.020, 'Pd': .545, 'Au': .152}, 'Barnes et al. 1985, Table I, PDF page 4, chondrites, converted from ppb'),
}
with (REPORTS / 'source-check-secondary.tsv').open('w', encoding='utf-8', newline='') as stream:
    writer = csv.writer(stream, delimiter='\t')
    writer.writerow(['standard', 'element', 'secondary_value', 'geocodile_value', 'unit', 'relative_difference', 'source'])
    for model, (values, source) in models.items():
        for element, expected in values.items():
            measured = actual[(model, element)]
            unit = 'wt% oxide' if element in {'K2O', 'P2O5', 'TiO2'} else 'ppm'
            writer.writerow([model, element, expected, measured, unit, abs(measured / expected - 1), source])
print(f'Checked {sum(len(values) for values, _ in models.values())} entries across {len(models)} secondary references.')
