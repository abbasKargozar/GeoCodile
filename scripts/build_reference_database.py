#!/usr/bin/env python3
"""Build the compact reference catalogue from the supplied PetDB exports."""
import csv
import io
import json
import re
import sys
import zipfile
from pathlib import Path

root = Path(sys.argv[1])
specs = [
    ('Alkali basalt', 'Volcanic rocks', 'T/earthchem_Alkali_Basalt.zip', 'WHOLE ROCK'),
    ('Carbonatite', 'Other igneous rocks', 'T/earthchem_Carbonatite.zip', 'WHOLE ROCK'),
    ('Dolomite and limestone', 'Sedimentary rocks', 'T/earthchem_Dolomite_LimeStone.zip', 'WHOLE ROCK'),
    ('Rodingite', 'Metamorphic rocks', 'T/earthchem_Rodingite.zip', 'WHOLE ROCK'),
    ('Ophiolite whole rocks', 'Ophiolite and oceanic rocks', 'raw/earthchem_export_nov14_26_184423', 'WHOLE ROCK'),
    ('Oceanic and volcanic whole rocks', 'Ophiolite and oceanic rocks', 'raw/earthchem_export_nov15_26_193818', 'WHOLE ROCK'),
    ('Plagioclase analyses', 'Mineral chemistry', 'raw/earthchem_export_nov15_26_19119', 'MINERAL'),
    ('Olivine analyses', 'Mineral chemistry', 'raw/earthchem_export_nov15_26_19237', 'MINERAL'),
    ('Orthopyroxene analyses', 'Mineral chemistry', 'raw/earthchem_export_nov15_26_19445', 'MINERAL'),
    ('Amphibole analyses', 'Mineral chemistry', 'raw/earthchem_export_nov15_26_19948', 'MINERAL'),
    ('Spinel analyses', 'Mineral chemistry', 'raw/earthchem_export_nov15_26_185534', 'MINERAL'),
    ('Clinopyroxene analyses', 'Mineral chemistry', 'raw/earthchem_export_nov15_26_185852', 'MINERAL'),
]
oxides = ['SiO2', 'TiO2', 'Al2O3', 'FeO', 'Fe2O3', 'FeOT', 'MnO', 'MgO', 'CaO', 'Na2O', 'K2O', 'P2O5', 'Cr2O3']

def read_export(path):
    if path.suffix == '.zip':
        archive = zipfile.ZipFile(path)
        names = archive.namelist()
        csvname = next(n for n in names if n.endswith('.csv') and 'metadata' not in n)
        txtname = next(n for n in names if n.endswith('.txt'))
        return archive, io.TextIOWrapper(archive.open(csvname), encoding='utf-8-sig', newline=''), archive.read(txtname).decode('utf-8')
    csvfile = next(p for p in path.glob('*.csv') if 'metadata' not in p.name)
    return None, csvfile.open(encoding='utf-8-sig', newline=''), next(path.glob('*.txt')).read_text(encoding='utf-8')

catalog = []
for title, category, relative, material in specs:
    archive, source, metadata = read_export(root / relative)
    query = re.search(r'^searchURL:\s*(\S+)', metadata, re.M).group(1)
    date = re.search(r'^dateTime:\s*(\S+)', metadata, re.M).group(1)
    rows = []
    for original in csv.DictReader(source):
        if original.get('Analyzed Material') != material or not all(original.get(field) for field in ('Citation', 'Citation URL', 'Sample URL')):
            continue
        values = {oxide: original.get(oxide + ' (wt%)', '').strip() for oxide in oxides}
        if sum(bool(value) for value in values.values()) < 3:
            continue
        name = original.get('Sample Name', '')
        if name.startswith('="') and name.endswith('"'):
            name = name[2:-1].replace('""', '"')
        row = {'Sample': name, 'Material': material, 'Rock type': original.get('Sample SubType', ''), 'Mineral': original.get('Mineral', '')}
        for oxide, value in values.items():
            if value:
                try:
                    row[oxide] = float(value)
                except ValueError:
                    row[oxide] = value
        row.update({'Reference': original['Citation'], 'Reference URL': original['Citation URL'], 'Sample URL': original['Sample URL']})
        rows.append(row)
        if len(rows) == 30:
            break
    source.close()
    if archive:
        archive.close()
    if len(rows) < 10:
        raise ValueError(f'{title}: only {len(rows)} suitable rows')
    catalog.append({'title': title, 'category': category, 'source': 'PetDB / EarthChem', 'query': query, 'exported': date, 'units': 'Major oxides: wt%', 'rows': rows})
print(json.dumps(catalog, ensure_ascii=False, separators=(',', ':')))
