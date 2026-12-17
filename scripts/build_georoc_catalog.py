#!/usr/bin/env python3
"""Select traceable whole-rock analyses from the local GEOROC SQLite archive."""
import json
import re
import sqlite3
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import quote

database = Path(sys.argv[1]) / 'processed/geochemistry.sqlite'
connection = sqlite3.connect(f'file:{database}?mode=ro', uri=True)
specs = {
    'Volcanic rocks': ['BASALT', 'ANDESITE', 'BASALTIC-ANDESITE', 'DACITE', 'RHYOLITE', 'BONINITE', 'KOMATIITE', 'ADAKITE', 'TRACHYTE', 'PHONOLITE', 'BASANITE', 'THOLEIITIC_BASALT'],
    'Plutonic rocks': ['GRANITE', 'GRANODIORITE', 'TONALITE', 'TRONDHJEMITE', 'DIORITE', 'GABBRO', 'NORITE', 'SYENITE', 'MONZONITE', 'ANORTHOSITE'],
    'Ultramafic rocks': ['PERIDOTITE', 'DUNITE', 'HARZBURGITE', 'LHERZOLITE', 'PYROXENITE', 'WEBSTERITE'],
    'Other igneous rocks': ['CARBONATITE', 'KIMBERLITE', 'LAMPROITE', 'LAMPROPHYRE'],
}
elements = ['SiO2', 'TiO2', 'Al2O3', 'Fe2O3', 'FeO', 'FeOT', 'MgO', 'CaO', 'MnO', 'Na2O', 'K2O', 'P2O5', 'Cr2O3']
trace = ['Sc', 'V', 'Cr', 'Co', 'Ni', 'Cu', 'Zn', 'Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Ba', 'La', 'Ce', 'Pr', 'Nd', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb', 'Lu', 'Hf', 'Ta', 'Pb', 'Th', 'U']
compilation = 'https://doi.org/10.25625/2JETOA'
catalog = []
for category, rock_types in specs.items():
    for rock_type in rock_types:
        pattern = f'raw/2JETOA_Rock_Types/2026-09-2JETOA_{rock_type}'
        files = connection.execute(
            "SELECT id, relative_path, header_json FROM source_files WHERE source_database='GEOROC' AND (relative_path=? OR relative_path LIKE ?) ORDER BY relative_path",
            (pattern + '.csv', pattern + '_part%.csv'),
        ).fetchall()
        rows = []
        seen_samples = set()
        reference_counts = Counter()
        for file_id, path, header_json in files:
            headers = json.loads(header_json)
            citations = {}
            for (payload,) in connection.execute("SELECT payload_json FROM footnotes WHERE source_file_id=? AND section='references'", (file_id,)):
                text = ' '.join(json.loads(payload)).strip()
                match = re.match(r'^\[(\d+)\]\s*(.*)$', text)
                doi = re.search(r'\bdoi:\s*(10\.\S+)', text, re.I)
                if match and doi:
                    citations[match.group(1)] = (match.group(2), 'https://doi.org/' + quote(doi.group(1).rstrip('.,'), safe='/():;._-'))
            for line_number, payload in connection.execute('SELECT source_row, payload_json FROM records WHERE source_file_id=? ORDER BY source_row', (file_id,)):
                cells = json.loads(payload)
                if len(cells) != len(headers):
                    continue
                record = dict(zip(headers, cells))
                ids = re.findall(r'\[(\d+)\]', record.get('CITATIONS', ''))
                if len(ids) != 1 or ids[0] not in citations or reference_counts[ids[0]] >= 5:
                    continue
                if not re.match(r'^\s*WR(?:\s|\[|$)', record.get('MATERIAL', '')):
                    continue
                def clean(value):
                    return re.sub(r'\s*\[\d+\]', '', value).strip()
                sample = clean(record.get('SAMPLE NAME', ''))
                location = record.get('LOCATION', '').strip()
                if not sample or (sample, location) in seen_samples:
                    continue
                values = {}
                for element in elements + trace:
                    unit = 'WT%' if element in elements else 'PPM'
                    value = record.get(f'{element.upper()}({unit})', '').strip()
                    if not value:
                        continue
                    annotation = re.findall(r'\[(\d+)\]', value)
                    if annotation and any(item != ids[0] for item in annotation):
                        continue
                    value = clean(value)
                    try:
                        value = float(value)
                    except ValueError:
                        if not re.match(r'^[<>≤≥]', value):
                            continue
                    values[element if unit == 'WT%' else f'{element} (ppm)'] = value
                if sum(element in values for element in elements) < 5:
                    continue
                citation, reference_url = citations[ids[0]]
                row = {'Sample': sample, 'Material': 'WHOLE ROCK', 'Rock type': clean(record.get('ROCK NAME', '')), 'Location': location,
                       'Tectonic setting': record.get('TECTONIC SETTING', '').strip()}
                row.update(values)
                row.update({'Reference': citation, 'Reference URL': reference_url, 'Compilation URL': compilation,
                            'Source file': path.rsplit('/', 1)[-1], 'Source row': line_number})
                rows.append(row)
                seen_samples.add((sample, location))
                reference_counts[ids[0]] += 1
                if len(rows) >= 30:
                    break
            if len(rows) >= 30:
                break
        if len(rows) >= 10:
            catalog.append({'title': rock_type.replace('_', ' ').title() + ' (GEOROC)', 'category': category,
                            'source': 'GEOROC', 'query': compilation, 'exported': '2026-09-01; version 15.0',
                            'units': 'Major oxides: wt%; trace elements: ppm',
                            'license': 'CC BY-SA 4.0', 'license_url': 'https://creativecommons.org/licenses/by-sa/4.0/',
                            'compilation_citation': 'DIGIS Team, GEOROC Compilation: Rock Types, version 15.0, DOI: 10.25625/2JETOA.',
                            'rows': rows})
print(json.dumps(catalog, ensure_ascii=False, separators=(',', ':'), allow_nan=False))
