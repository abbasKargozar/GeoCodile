"""Compare the relative order of shared elements against GCDkit's stored references."""
import csv
from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[1]
REPORTS = ROOT / 'reports/spider-comparison'
mapping_text = (ROOT / 'scripts/audit_spider_gcdkit.cjs').read_text(encoding='utf-8').split('const lines =', 1)[0]
mapping = dict(re.findall(r'"(spider:[^"]+)": "([^"]+)"', mapping_text))


def read_order(path, group):
    result = {}
    with path.open(encoding='utf-8', newline='') as stream:
        for row in csv.DictReader(stream, delimiter='\t'):
            result.setdefault(row[group], []).append(row['element'])
    return result


geocodile = read_order(REPORTS / 'geocodile-current.tsv', 'id')
gcdkit = read_order(REPORTS / 'gcdkit.tsv', 'model')
with (REPORTS / 'order-comparison.tsv').open('w', encoding='utf-8', newline='') as stream:
    writer = csv.writer(stream, delimiter='\t')
    writer.writerow(['standard', 'gcdkit_model', 'shared_elements', 'same_order', 'geocodile_order', 'gcdkit_order'])
    for model, reference in mapping.items():
        app = geocodile[model]
        gcd = gcdkit[reference]
        shared = set(app) & set(gcd)
        app_order = [element for element in app if element in shared]
        gcd_order = [element for element in gcd if element in shared]
        writer.writerow([model, reference, len(shared), app_order == gcd_order, ', '.join(app_order), ', '.join(gcd_order)])
print(f'Compared element order for {len(mapping)} paired references.')
