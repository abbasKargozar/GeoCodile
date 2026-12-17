"""Locate tables in a supplied PDF for manual scientific review."""
import re
import sys

import pdfplumber


path, *patterns = sys.argv[1:]
queries = [re.compile(pattern, re.I) for pattern in patterns] or [re.compile(r'\btable\s+\d+', re.I)]
with pdfplumber.open(path) as document:
    print(f'{path}: {len(document.pages)} pages', flush=True)
    for index, page in enumerate(document.pages):
        text = page.extract_text() or ''
        matches = [line.strip() for line in text.splitlines() if any(query.search(line) for query in queries)]
        if matches:
            print(f'PDF page {index + 1}: {" | ".join(matches[:5])[:350]}', flush=True)
