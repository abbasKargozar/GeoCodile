"""Raw tabular and PDF readers, independent of geochemical interpretation."""

import csv
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd

try:
    import pdfplumber
except ImportError:
    pdfplumber = None

CSV_ENCODINGS: Tuple[str, ...] = ("utf-8-sig", "utf-8", "utf-16", "cp1252", "cp1256", "latin-1")
EMPTY_MARKERS = {"", "nan", "NaN", "NAN", "null", "NULL", "None", "NA", "N/A", "n/a", "-"}


def sniff_csv_delimiter(sample_text: str, ext: str) -> str:
    """Detect delimiter reliably for CSV/TSV/TXT files."""
    try:
        dialect = csv.Sniffer().sniff(sample_text, delimiters=[",", ";", "\t", "|"])
        return dialect.delimiter
    except csv.Error:
        return {".tsv": "\t", ".psv": "|"}.get(ext, ",")


def read_delimited_file_raw(path: Path, delimiter: Optional[str] = None, encoding: Optional[str] = None, nrows: Optional[int] = None) -> Tuple[pd.DataFrame, str, str]:
    """
    Read CSV/TSV/TXT as raw strings (header=None, dtype=str) using fallback encodings
    including cp1256 for Persian support.
    """
    last_decode_error: Optional[Exception] = None

    for selected_encoding in ([encoding] if encoding else CSV_ENCODINGS):
        try:
            with path.open("r", encoding=selected_encoding, errors="strict") as f:
                sample = f.read(4096)
                while f.read(65536):
                    pass
            selected_delimiter = delimiter or sniff_csv_delimiter(sample, path.suffix.lower())
            df = pd.read_csv(
                path,
                sep=selected_delimiter,
                header=None,
                dtype=str,
                keep_default_na=False,
                encoding=selected_encoding,
                engine="c",
                nrows=nrows,
            )
            return df, selected_encoding, selected_delimiter
        except UnicodeError as decode_err:
            last_decode_error = decode_err
            continue

    if encoding:
        raise ValueError(f"The file cannot be decoded using {encoding}. Choose another encoding in the text import preview.") from last_decode_error
    raise ValueError(f"Unable to decode text file with supported encodings: {last_decode_error}")


def read_spreadsheet_sheets_raw(path: Path) -> Dict[str, pd.DataFrame]:
    """
    Read all sheets from Excel (.xlsx, .xls) or OpenDocument (.ods) as raw string DataFrames.
    """
    # pandas detects BIFF, OOXML and ODS by content. An OOXML workbook with
    # a legacy .xls suffix must not be forced through the BIFF-only xlrd reader.
    return pd.read_excel(
        path,
        sheet_name=None,  # Read all sheets so none are silently ignored
        header=None,
        dtype=str,
        keep_default_na=False,
    )


PDF_TEXT_STRATEGY_SETTINGS = {
    "vertical_strategy": "text",
    "horizontal_strategy": "text",
    "snap_tolerance": 4,
    "intersection_tolerance": 4,
}


def clean_pdf_raw_table(table: List[List[Any]]) -> List[List[str]]:
    """Clean cell strings and discard blank rows from a raw pdfplumber table."""
    cleaned_rows: List[List[str]] = []
    for row in table:
        if not row:
            continue
        norm_row = [" ".join(str(cell).split()) if cell is not None else "" for cell in row]
        if any(cell not in EMPTY_MARKERS for cell in norm_row):
            cleaned_rows.append(norm_row)
    return cleaned_rows


# Each page keeps its tables in reading order, including pages with no tables.
PDFRows = List[List[str]]


def extract_raw_tables_from_pdf(path: Path) -> List[List[PDFRows]]:
    """Try ruled tables first and fall back to text alignment on each page."""
    if pdfplumber is None:
        raise ImportError("pdfplumber is required for PDF table extraction.")

    pages = []
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            for settings in (None, PDF_TEXT_STRATEGY_SETTINGS):
                tables = [clean_pdf_raw_table(table) for table in page.extract_tables(settings)]
                tables = [rows for rows in tables if rows]
                if tables:
                    break
            for rows in tables:
                header = rows[0]
                if len(header) >= 3 and [cell.casefold() for cell in header[:3]] == ["name color", "symbol", ""]:
                    header[:3] = ["name", "color", "symbol"]
            # A one-row table can be the last row of a previous page's table.
            pages.append(tables)
    return pages


