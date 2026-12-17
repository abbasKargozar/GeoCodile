#!/usr/bin/env python3
"""Select referenced whole-rock analyses from the supplied PetDB archives."""
import csv
import io
import json
import math
import re
import sys
import zipfile
from pathlib import Path

root = Path(sys.argv[1])
specs = [('Gneiss', 'Geniss.zip'), ('Amphibolite', 'Amphibolite.zip'), ('Hornfels', 'Hornfelse.zip')]
oxides = {'SiO2', 'TiO2', 'Al2O3', 'Fe2O3', 'Fe2O3T', 'FeO', 'FeOT', 'MnO', 'MgO', 'CaO', 'Na2O', 'K2O', 'P2O5', 'Cr2O3'}
catalog = []
for title, filename in specs:
    with zipfile.ZipFile(root / filename) as archive:
        data_file = next(name for name in archive.namelist() if name.endswith('.csv') and 'metadata' not in name)
        metadata_file = next(name for name in archive.namelist() if name.endswith('.txt'))
        metadata = archive.read(metadata_file).decode('utf-8')
        query = re.search(r'^searchURL:\s*(\S+)', metadata, re.M).group(1)
        exported = re.search(r'^dateTime:\s*(\S+)', metadata, re.M).group(1)
        candidates = []
        with io.TextIOWrapper(archive.open(data_file), encoding='utf-8-sig', newline='') as source:
            for record in csv.DictReader(source):
                if record.get('Analyzed Material') != 'WHOLE ROCK' or not all(record.get(key) for key in ('Sample Name', 'Sample URL', 'Citation', 'Citation URL')):
                    continue
                values = {}
                for key, value in record.items():
                    match = re.fullmatch(r'(.+?) \((wt%|ppm)\)', key)
                    value = value.strip()
                    if not match or not value:
                        continue
                    try:
                        converted = float(value)
                        if not math.isfinite(converted):
                            continue
                    except ValueError:
                        if not re.match(r'^[<>≤≥]', value):
                            continue
                        converted = value
                    name, unit = match.groups()
                    values[name if unit == 'wt%' else f'{name} (ppm)'] = converted
                if len(values) < 3:
                    continue
                sample = record['Sample Name']
                if sample.startswith('="') and sample.endswith('"'):
                    sample = sample[2:-1].replace('""', '"')
                row = {'Sample': sample, 'Material': 'WHOLE ROCK', 'Rock type': record.get('Sample SubType', '')}
                for field in ('Latitude', 'Longitude'):
                    if record.get(field):
                        row[field] = record[field]
                row.update(values)
                row.update({'Reference': record['Citation'], 'Reference URL': record['Citation URL'], 'Sample URL': record['Sample URL']})
                candidates.append((sum(oxide in values for oxide in oxides), row))
    candidates.sort(key=lambda candidate: -candidate[0])
    rows = [row for _, row in candidates[:30]]
    if len(rows) < 10:
        raise ValueError(f'{title}: only {len(rows)} analyses with at least three measurements')
    dataset = {'title': title, 'category': 'Metamorphic rocks', 'source': 'PetDB / EarthChem', 'query': query,
               'exported': exported, 'units': 'Major oxides: wt%; trace elements: ppm', 'rows': rows}
    if title == 'Hornfels':
        dataset['note'] = 'Some analyses contain only trace elements or volatiles; only five have three or more major oxides. Repeated sample names may represent separate analyses.'
    catalog.append(dataset)
print(json.dumps(catalog, ensure_ascii=False, separators=(',', ':'), allow_nan=False))
