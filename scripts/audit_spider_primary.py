"""Compare selected reference tables with the corresponding implemented values."""
import csv
from pathlib import Path
import re

import pdfplumber


ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path('/home/charlie/Documents/Investigation/GeoAI/SpiderDiagram/02_REE_Chondrites')
DESTINATION = ROOT / 'reports/spider-comparison/source-check.tsv'
SUN = SOURCE / '10.1144_GSL.SP.1989.042.01.19.pdf'
NAKAMURA = SOURCE / '10.1016_0016-7037(74)90149-5.pdf'

with (ROOT / 'reports/spider-comparison/geocodile-custom.tsv').open(encoding='utf-8', newline='') as stream:
    actual = {(row['id'], row['element']): float(row['reference']) for row in csv.DictReader(stream, delimiter='\t')}

with pdfplumber.open(SUN) as pdf:
    lines = (pdf.pages[6].extract_text() or '').splitlines()
table = {}
for line in lines:
    tokens = line.split()
    if len(tokens) < 6 or not re.fullmatch(r'[A-Za-z]{1,2}', tokens[0]):
        continue
    element = {'TI': 'Tl'}.get(tokens[0], tokens[0])
    values = [token for token in tokens[1:] if token != 'b']
    try:
        table[element] = [float(token) for token in values[:5]]
    except ValueError:
        continue

if len(table) != 36:
    raise ValueError(f'Expected 36 elements in Sun & McDonough Table 1, got {len(table)}')

with pdfplumber.open(NAKAMURA) as pdf:
    lines = (pdf.pages[5].extract_text() or '').splitlines()
ordinary = {}
for line in lines:
    match = re.match(r'^(La|Ce|Nd|Sm|Eu|Gd|DY|Er|Yb|Lu)\s+.*\s(0[.\-]\d+)$', line)
    if match:
        ordinary[{'DY': 'Dy'}.get(match.group(1), match.group(1))] = float(match.group(2).replace('-', '.'))
if len(ordinary) != 10:
    raise ValueError(f'Expected 10 Nakamura Table 4 values, got {len(ordinary)}')

pyrolite = {'Cs': .021, 'Tl': .0035, 'Rb': .6, 'Ba': 6.6, 'W': .029, 'Th': .0795, 'U': .0203, 'Nb': .658, 'Ta': .037, 'K': 240, 'La': .648, 'Ce': 1.675, 'Pb': .15, 'Pr': .254, 'Mo': .05, 'Sr': 19.9, 'P': 90, 'Nd': 1.25, 'F': 25, 'Sm': .406, 'Zr': 10.5, 'Hf': .283, 'Eu': .154, 'Sn': .13, 'Sb': .0055, 'Ti': 1205, 'Gd': .544, 'Tb': .099, 'Dy': .674, 'Li': 1.6, 'Y': 4.3, 'Ho': .149, 'Er': .438, 'Tm': .068, 'Yb': .441, 'Lu': .0675}
salters = {'Cs': .00132, 'Tl': .00038, 'Rb': .088, 'Ba': 1.20, 'W': .0035, 'Th': .0137, 'U': .0047, 'Nb': .210, 'Ta': .0138, 'K': 60, 'La': .234, 'Ce': .772, 'Pb': .0232, 'Pr': .131, 'Mo': .025, 'Sr': 9.80, 'P': 40.7, 'Nd': .713, 'F': 11, 'Sm': .270, 'Zr': 7.94, 'Hf': .199, 'Eu': .107, 'Sn': .10, 'Sb': .0026, 'Ti': 798, 'Gd': .395, 'Tb': .075, 'Dy': .531, 'Li': .70, 'Y': 4.07, 'Ho': .122, 'Er': .371, 'Tm': .060, 'Yb': .401, 'Lu': .063}
ci_ree = {'La': .237, 'Ce': .613, 'Pr': .0928, 'Nd': .457, 'Sm': .148, 'Eu': .0563, 'Gd': .199, 'Tb': .0361, 'Dy': .246, 'Ho': .0546, 'Er': .160, 'Tm': .0247, 'Yb': .161, 'Lu': .0246}
ci_pge = {'Ni': 10500, 'Os': .490, 'Ir': .455, 'Ru': .710, 'Rh': .130, 'Pt': 1.010, 'Pd': .550, 'Au': .140, 'Cu': 120}
oxide_fractions = {'K': 2 * 39.0983 / (2 * 39.0983 + 15.999), 'P': 2 * 30.973762 / (2 * 30.973762 + 5 * 15.999), 'Ti': 47.867 / (47.867 + 2 * 15.999)}
upper = {'Cs': 4.9, 'Tl': .9, 'Rb': 84, 'Ba': 628, 'W': 1.9, 'Th': 10.5, 'U': 2.7, 'Nb': 12, 'Ta': .9, 'K': 2.80 * 10000 * oxide_fractions['K'], 'La': 31, 'Ce': 63, 'Pb': 17, 'Pr': 7.1, 'Mo': 1.1, 'Sr': 320, 'P': .15 * 10000 * oxide_fractions['P'], 'Nd': 27, 'F': 557, 'Sm': 4.7, 'Zr': 193, 'Hf': 5.3, 'Eu': 1, 'Sn': 2.1, 'Sb': .4, 'Ti': .64 * 10000 * oxide_fractions['Ti'], 'Gd': 4, 'Tb': .7, 'Dy': 3.9, 'Li': 24, 'Y': 21, 'Ho': .83, 'Er': 2.3, 'Tm': .30, 'Yb': 1.96, 'Lu': .31}
lower = {'Cs': .3, 'Tl': .32, 'Rb': 11, 'Ba': 259, 'W': .6, 'Th': 1.2, 'U': .2, 'Nb': 5, 'Ta': .6, 'K': .61 * 10000 * oxide_fractions['K'], 'La': 8, 'Ce': 20, 'Pb': 4, 'Pr': 2.4, 'Mo': .6, 'Sr': 348, 'P': .10 * 10000 * oxide_fractions['P'], 'Nd': 11, 'F': 570, 'Sm': 2.8, 'Zr': 68, 'Hf': 1.9, 'Eu': 1.1, 'Sn': 1.7, 'Sb': .1, 'Ti': .82 * 10000 * oxide_fractions['Ti'], 'Gd': 3.1, 'Tb': .48, 'Dy': 3.1, 'Li': 13, 'Y': 16, 'Ho': .68, 'Er': 1.9, 'Tm': .24, 'Yb': 1.5, 'Lu': .25}
seawater_pmol = {'La': 7.29, 'Ce': 5.55, 'Pr': 1.27, 'Nd': 6.64, 'Sm': 1.49, 'Eu': .42, 'Gd': 2.09, 'Tb': .39, 'Dy': 2.54, 'Y': 71.4, 'Ho': .69, 'Er': 2.07, 'Tm': .31, 'Yb': 1.75, 'Lu': .27}
atomic_mass = {'La': 138.90547, 'Ce': 140.116, 'Pr': 140.90766, 'Nd': 144.242, 'Sm': 150.36, 'Eu': 151.964, 'Gd': 157.25, 'Tb': 158.92535, 'Dy': 162.5, 'Y': 88.90584, 'Ho': 164.93033, 'Er': 167.259, 'Tm': 168.93422, 'Yb': 173.045, 'Lu': 174.9668}
models = {
    'spider:ree-sun-mcdonough-1989': {element: table[element][0] for element in 'La Ce Pr Nd Sm Eu Gd Tb Dy Ho Er Tm Yb Lu'.split()},
    'spider:pm-sun-mcdonough-1989': {element: values[1] for element, values in table.items()},
    'spider:nmorb-sun-mcdonough-1989': {element: values[2] for element, values in table.items()},
    'spider:emorb-sun-mcdonough-1989': {element: values[3] for element, values in table.items()},
    'spider:oib-sun-mcdonough-1989': {element: values[4] for element, values in table.items()},
    'spider:ree-nakamura-1974': ordinary,
    'spider:pyrolite-mcdonough-sun-1995': pyrolite,
    'spider:ree-mcdonough-sun-1995': ci_ree,
    'spider:pge-mcdonough-sun-1995': ci_pge,
    'spider:dm-salters-stracke-2004': salters,
    'spider:crust-rudnick-gao-2003-ucc': upper,
    'spider:crust-rudnick-gao-2014-ucc': upper,
    'spider:crust-rudnick-gao-2003-lcc': lower,
    'spider:sed-seawater-alibo-nozak-1999': {element: value * atomic_mass[element] * 1e-9 for element, value in seawater_pmol.items()},
}
sources = {
    'spider:ree-mcdonough-sun-1995': 'McDonough & Sun 1995, Table 2, PDF page 6, manually transcribed and converted from ppb',
    'spider:pge-mcdonough-sun-1995': 'McDonough & Sun 1995, Table 2, PDF page 6, manually transcribed and converted from ppb',
    'spider:dm-salters-stracke-2004': 'Salters & Stracke 2004, Table 6, PDF page 19, manually transcribed',
    'spider:crust-rudnick-gao-2003-ucc': 'Rudnick & Gao 2003, Table 3, PDF page 18, manually transcribed',
    'spider:crust-rudnick-gao-2014-ucc': 'Rudnick & Gao 2014, Table 3, PDF page 15, manually transcribed',
    'spider:crust-rudnick-gao-2003-lcc': 'Rudnick & Gao 2003, Table 8, PDF page 44, manually transcribed',
    'spider:sed-seawater-alibo-nozak-1999': 'Alibo & Nozaki 1999, Table 1, PDF page 2, 5 m row, manually transcribed and converted from pmol/kg',
}
models['spider:pm-sun-mcdonough-1989'].update(Cs=.0079, Pb=.071)
with DESTINATION.open('w', encoding='utf-8', newline='') as stream:
    writer = csv.writer(stream, delimiter='\t')
    writer.writerow(['standard', 'element', 'primary_ppm', 'geocodile_ppm', 'relative_difference', 'source'])
    for model, values in models.items():
        source = sources.get(model) or ('Sun & McDonough 1989, Table 1, PDF page 7, footnote b' if '1989' in model
                  else 'Nakamura 1974, Table 4, PDF page 6' if 'nakamura' in model
                  else 'McDonough & Sun 1995, Table 5, PDF page 16, manually transcribed')
        for element, expected in values.items():
            measured = actual[(model, element)]
            writer.writerow([model, element, expected, measured, abs(measured / expected - 1), source])
print(f'Checked {sum(map(len, models.values()))} entries across {len(models)} diagram standards: {DESTINATION}')
