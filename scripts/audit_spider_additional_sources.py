"""Compare additional Spider references with tables extracted from local papers."""
import csv
from pathlib import Path
import re

import pypdfium2


ROOT = Path(__file__).resolve().parents[1]
PAPERS = Path('/home/charlie/Documents/Investigation/GeoAI/SpiderDiagram')
REPORT = ROOT / 'reports/spider-comparison/source-check-additional.tsv'
NUMBER = r'[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?'
OXIDES = {
    'K2O': ('K', 2 * 39.0983 / (2 * 39.0983 + 15.999)),
    'P2O5': ('P', 2 * 30.973762 / (2 * 30.973762 + 5 * 15.999)),
    'TiO2': ('Ti', 47.867 / (47.867 + 2 * 15.999)),
}


def page_text(path, page):
    document = pypdfium2.PdfDocument(PAPERS / path)
    return document[page - 1].get_textpage().get_text_bounded()


with (ROOT / 'reports/spider-comparison/geocodile-custom.tsv').open(encoding='utf-8', newline='') as stream:
    actual = {(row['id'], row['element']): float(row['reference']) for row in csv.DictReader(stream, delimiter='\t')}

models = {}
sources = {}
crust = '04_Continental_Crust/10.1016_B0-08-043751-6_03016-4.pdf'
table = page_text(crust, 53) + '\n' + page_text(crust, 54).split('Table 11 (continued).', 1)[1]
rows = {}
for line in table.splitlines():
    match = re.fullmatch(rf'([A-Za-z][A-Za-z0-9]*)\s+({NUMBER})\s+({NUMBER})\s+({NUMBER})\s+({NUMBER})', line.strip())
    if match:
        rows[match.group(1)] = [float(value) for value in match.groups()[1:]]
for name, column in [('mcc', 1), ('bcc', 3)]:
    model = f'spider:crust-rudnick-gao-2003-{name}'
    values = {}
    for key, row in rows.items():
        element, factor = OXIDES.get(key, (key, None))
        if (model, element) in actual:
            values[element] = row[column] * (10000 * factor if factor is not None else 1)
    if len(values) != 36:
        raise ValueError(f'{model}: expected 36 values, found {len(values)}')
    models[model] = values
    sources[model] = 'Rudnick & Gao 2003, Table 11, PDF pages 53–54; oxide wt% converted to elemental ppm'

workman = '03_Mantle_MORB_OIB/10.1016_j.epsl.2004.12.005.pdf'
table = page_text(workman, 9).split('Table 2', 1)[1].split('a Normalized', 1)[0]
model = 'spider:dm-workman-hart-2005'
values = {}
for line in table.splitlines():
    match = re.match(rf'^([A-Za-z]{{1,2}})\s+({NUMBER})\s+', line.strip())
    if match and (model, match.group(1)) in actual:
        values[match.group(1)] = float(match.group(2))
if len(values) != 25:
    raise ValueError(f'{model}: expected 25 trace values, found {len(values)}')
models[model] = values
sources[model] = 'Workman & Hart 2005, Table 2, PDF page 9, average DMM'

pourmand = '02_REE_Chondrites/10.1016_j.chemgeo.2011.08.011.pdf'
table = page_text(pourmand, 10).split('Table 6', 1)[1].split('Eu/Eu*', 1)[1]
model = 'spider:sed-paas-pourmand-2012'
values = {}
for line in table.splitlines():
    match = re.fullmatch(rf'([A-Za-z]{{1,2}})\s+((?:{NUMBER}\s+){{9}})({NUMBER})', line.strip())
    if match and (model, match.group(1)) in actual:
        values[match.group(1)] = float(match.group(3))
if len(values) != 15:
    raise ValueError(f'{model}: expected 15 values, found {len(values)}')
models[model] = values
sources[model] = 'Pourmand et al. 2012, Table 6, PDF page 10, mean of nine PAAS samples'

palme = '02_REE_Chondrites/10.1016_B978-0-08-095975-7.00201-1.pdf'
table = page_text(palme, 14) + '\n' + page_text(palme, 15).split('Table 4 (Continued)', 1)[1]
rows = {}
for line in table.splitlines():
    match = re.match(rf'^\d+\s+([A-Za-z]{{1,2}})\s+\(ppm\)\s+({NUMBER})\s+{NUMBER}\s+({NUMBER})\s+', line.strip())
    if match:
        rows[match.group(1)] = [float(match.group(2)), float(match.group(3))]
for model, column, expected_count in [('spider:ree-palme-oneill-2014', 0, 14), ('spider:pm-palme-oneill-2014', 1, 36)]:
    values = {element: row[column] for element, row in rows.items() if (model, element) in actual}
    if len(values) != expected_count:
        raise ValueError(f'{model}: expected {expected_count} values, found {len(values)}')
    models[model] = values
    sources[model] = 'Palme & O’Neill 2014, Table 4, PDF pages 14–15, CI and mantle columns'

taylor = '04_Continental_Crust/10.1029_95RG00262.pdf'
table = page_text(taylor, 8).split('TABLE 3.', 1)[1].split('Adapted from Taylor', 1)[0]
rows = {}
for line in table.splitlines():
    match = re.match(rf'^([A-Za-z0-9]{{1,2}}),\s*(ppm|ppb|wt\.\s*%)\s+({NUMBER})(?:\s+({NUMBER})\s+({NUMBER}))?', line.strip())
    if not match:
        continue
    element, unit, *numbers = match.groups()
    element = 'Tl' if element == 'T1' else element
    factor = 0.001 if unit == 'ppb' else 10000 if unit.startswith('wt') else 1
    rows[element] = [float(value) * factor if value is not None else None for value in numbers]
for layer, column, expected_count in [('ucc', 0, 35), ('bcc', 1, 34), ('lcc', 2, 34)]:
    model = f'spider:crust-taylor-mclennan-1995-{layer}'
    values = {element: row[column] for element, row in rows.items() if row[column] is not None and (model, element) in actual}
    if len(values) != expected_count:
        raise ValueError(f'{model}: expected {expected_count} values, found {len(values)}')
    models[model] = values
    sources[model] = 'Taylor & McLennan 1995, Table 3, PDF page 8; elemental wt% and ppb converted to ppm'

model = 'spider:crust-wedepohl-1995'
models[model] = {
    'K': 21400, 'Ti': 4010, 'P': 757, 'Ba': 584, 'F': 525, 'Sr': 333,
    'Zr': 203, 'Rb': 78, 'Ce': 60, 'La': 30, 'Nd': 27, 'Mo': 1.1,
    'W': 1, 'Y': 24, 'Nb': 19, 'Ho': .8, 'Li': 18, 'Tb': .65,
    'Tl': .52, 'Lu': .35, 'Pb': 14.8, 'Tm': .3, 'Sb': .3, 'Th': 8.5,
    'Pr': 6.7, 'Sm': 5.3, 'Hf': 4.9, 'Gd': 4, 'Dy': 3.8, 'Cs': 3.4,
    'Sn': 2.3, 'Er': 2.1, 'Yb': 2, 'U': 1.7, 'Eu': 1.3, 'Ta': 1.1,
}
sources[model] = 'Wedepohl 1995, Table 2, PDF page 4, manually transcribed; elemental wt% and ppb converted to ppm'

model = 'spider:sed-nasc-gromet-1984'
models[model] = {
    'K': 3.8 * 10000 * OXIDES['K2O'][1], 'Sc': 14.9, 'Cr': 124.5, 'Co': 25.7,
    'Ni': 58, 'As': 28.4, 'Br': .69, 'Rb': 125, 'Sr': 142, 'Zr': 200,
    'Sb': 2.09, 'Cs': 5.16, 'Ba': 636, 'La': 31.1, 'Ce': 66.7,
    'Nd': 27.4, 'Sm': 5.59, 'Eu': 1.18, 'Tb': .85, 'Yb': 3.06,
    'Lu': .456, 'Hf': 6.30, 'Ta': 1.12, 'W': 2.1, 'Th': 12.3, 'U': 2.66,
}
sources[model] = 'Gromet et al. 1984, Table 3, PDF page 6, column 12, manually transcribed; K2O wt% converted to elemental ppm'

boynton = '02_REE_Chondrites/10.1016_B978-0-444-42148-7.50008-3.pdf'
table = page_text(boynton, 29).split('TABLE 3.3', 1)[1].split('Evensen et al.', 1)[0]
model = 'spider:ree-boynton-1984'
values = {}
for line in table.splitlines():
    match = re.fullmatch(rf'([A-Za-z]{{1,2}})\s+{NUMBER}\s+{NUMBER}\s+(?:{NUMBER}|—)\s+({NUMBER})', line.strip())
    if match and (model, match.group(1)) in actual:
        values[match.group(1)] = float(match.group(2))
if len(values) != 14:
    raise ValueError(f'{model}: expected 14 values, found {len(values)}')
models[model] = values
sources[model] = 'Boynton 1984, Table 3.3, PDF page 29, recommended chondrite column'

model = 'spider:ree-evensen-1978'
models[model] = {'La': .2446, 'Ce': .6379, 'Pr': .09637, 'Nd': .4738, 'Sm': .1540, 'Eu': .05802, 'Gd': .2043, 'Tb': .03745, 'Dy': .2541, 'Ho': .05670, 'Er': .1660, 'Tm': .02561, 'Yb': .1651, 'Lu': .02539}
sources[model] = 'Evensen et al. 1978, Table 3, PDF page 5, CI average, manually transcribed; Tb printed 0.3745, corrected using combined abundance 0.1531 × 0.2446'

model = 'spider:ree-anders-grevesse-1989'
models[model] = {'La': .2347, 'Ce': .6032, 'Pr': .0891, 'Nd': .4524, 'Sm': .1471, 'Eu': .0560, 'Gd': .1966, 'Tb': .0363, 'Dy': .2427, 'Ho': .0556, 'Er': .1589, 'Tm': .0242, 'Yb': .1625, 'Lu': .0243}
sources[model] = 'Anders & Grevesse 1989, Table 1, PDF page 2, mean CI column, manually transcribed from rendered table and converted from ppb'

with REPORT.open('w', encoding='utf-8', newline='') as stream:
    writer = csv.writer(stream, delimiter='\t')
    writer.writerow(['standard', 'element', 'primary_ppm', 'geocodile_ppm', 'relative_difference', 'source'])
    for model, values in models.items():
        for element, expected in values.items():
            measured = actual[(model, element)]
            writer.writerow([model, element, expected, measured, abs(measured / expected - 1), sources[model]])
print(f'Checked {sum(map(len, models.values()))} entries across {len(models)} diagram standards: {REPORT}')
