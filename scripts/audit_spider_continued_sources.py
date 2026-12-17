"""Compare transcribed reference tables against the exported spider standards."""
import csv
from pathlib import Path


REPORTS = Path(__file__).resolve().parents[1] / 'reports/spider-comparison'
with (REPORTS / 'geocodile-current.tsv').open(encoding='utf-8', newline='') as stream:
    actual = {(row['id'], row['element']): float(row['reference']) for row in csv.DictReader(stream, delimiter='\t')}

tables = {
    'spider:pge-barnes-1985-mantle': (
        {'Os': .0042, 'Ir': .0044, 'Ru': .0056, 'Rh': .0016, 'Pt': .0083, 'Pd': .0044, 'Au': .0012},
        'primary: Barnes et al. (1988), Table 1, PDF page 6, estimate of mantle; ppb converted to ppm'),
    'spider:sed-ucc-mclennan-2001': (
        {'Li': 20, 'P': 700, 'K': 28000, 'Sc': 13.6, 'Ti': 4100, 'V': 107, 'Cr': 83, 'Co': 17, 'Ni': 44, 'Cu': 25, 'Zn': 71, 'Rb': 112, 'Sr': 350, 'Y': 22, 'Zr': 190, 'Nb': 12, 'Mo': 1.5, 'Sn': 5.5, 'Sb': .2, 'Cs': 4.6, 'Ba': 550, 'La': 30, 'Ce': 64, 'Pr': 7.1, 'Nd': 26, 'Sm': 4.5, 'Eu': .88, 'Gd': 3.8, 'Tb': .64, 'Dy': 3.5, 'Ho': .8, 'Er': 2.3, 'Tm': .33, 'Yb': 2.2, 'Lu': .32, 'Hf': 5.8, 'Ta': 1, 'W': 2, 'Tl': .75, 'Pb': 17, 'Th': 10.7, 'U': 2.8},
        'primary: McLennan (2001), Table 5, PDF pages 20–21; K and Ti wt% and Tl ppb converted to ppm'),
    'spider:sed-es-haskin-1966': (
        {'Y': 31.8, 'La': 41.1, 'Ce': 81.3, 'Pr': 10.4, 'Nd': 40.1, 'Sm': 7.30, 'Eu': 1.52, 'Gd': 6.03, 'Tb': 1.05, 'Ho': 1.20, 'Er': 3.55, 'Tm': .56, 'Yb': 3.29, 'Lu': .58},
        'primary: Haskin & Haskin (1966), Table 1, European shale This work column; Dy not reported'),
}

with (REPORTS / 'source-check-continued.tsv').open('w', encoding='utf-8', newline='') as stream:
    writer = csv.writer(stream, delimiter='\t')
    writer.writerow(['standard', 'element', 'source_ppm', 'geocodile_ppm', 'relative_difference', 'source'])
    for standard, (values, source) in tables.items():
        for element, expected in values.items():
            measured = actual[(standard, element)]
            writer.writerow([standard, element, expected, measured, abs(measured / expected - 1), source])
print(f'Compared {sum(len(values) for values, _ in tables.values())} entries across {len(tables)} source tables.')
