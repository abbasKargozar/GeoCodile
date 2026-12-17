"""Dataset import, export and validation routes."""
import csv
import io
import tempfile
from pathlib import Path
from typing import Annotated, Any, Dict, Set

from fastapi import APIRouter, Body, File, Form, HTTPException, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, Response

from modules.Data_Reader import CSV_ENCODINGS, to_safe_json, validate_dataframe_payload
from modules.ImportService import DELIMITERS, TEXT_EXTENSIONS, read_import_file

MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB Stream Limit
MAX_PROJECT_BYTES = 512 * 1024 * 1024
CHUNK_SIZE_BYTES = 1024 * 64         # 64 KB Read Chunks

ALLOWED_EXTENSIONS: Set[str] = {
    ".csv",
    ".tsv",
    ".txt",
    ".psv",
    ".dat",
    ".xlsx",
    ".xls",
    ".xlsm",
    ".ods",
    ".pdf",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".tif",
    ".tiff",
    ".bmp",
    ".clutch",
}


router = APIRouter()


@router.post("/api/data/import")
async def import_data_file(file: UploadFile = File(...), delimiter: Annotated[str | None, Form()] = None,
                           encoding: Annotated[str | None, Form()] = None,
                           preview: Annotated[bool, Form()] = False):
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Filename is missing or invalid."
        )

    file_suffix = Path(file.filename).suffix.lower()
    if file_suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported file format: {file_suffix}"
        )

    text_file = file_suffix in TEXT_EXTENSIONS
    if (delimiter and delimiter not in DELIMITERS) or (encoding and encoding not in CSV_ENCODINGS):
        raise HTTPException(status_code=400, detail="Unsupported delimiter or encoding.")
    if (preview or delimiter or encoding) and not text_file:
        raise HTTPException(status_code=400, detail="Text import options require a text file.")

    temp_file = tempfile.NamedTemporaryFile(delete=False, suffix=file_suffix)
    temp_path = Path(temp_file.name)
    total_bytes_received = 0
    size_limit = MAX_PROJECT_BYTES if file_suffix == ".clutch" else MAX_UPLOAD_BYTES

    try:
        while True:
            chunk = await file.read(CHUNK_SIZE_BYTES)
            if not chunk:
                break

            total_bytes_received += len(chunk)
            if total_bytes_received > size_limit:
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail=f"File exceeds maximum allowed size of {size_limit // (1024 * 1024)} MB."
                )

            temp_file.write(chunk)

        temp_file.flush()
        temp_file.close()

        if total_bytes_received == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty (0 bytes)."
            )

        json_result_str = await run_in_threadpool(read_import_file, temp_path, delimiter, encoding, preview)

        return Response(
            content=json_result_str,
            media_type="application/json",
            status_code=status.HTTP_200_OK
        )

    except HTTPException:
        raise

    except Exception as exc:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "success": False,
                "error": "Internal processing error occurred.",
                "details": str(exc)
            }
        )

    finally:
        try:
            if not temp_file.closed:
                temp_file.close()
        except Exception:
            pass

        if temp_path.exists():
            try:
                temp_path.unlink()
            except OSError:
                pass

        await file.close()


@router.post("/api/data/export")
async def export_data_payload(payload: Dict[str, Any] = Body(...)):
    columns, rows, file_format = payload.get("columns"), payload.get("rows"), payload.get("format")
    formats = {"csv": (",", "text/csv"), "tsv": ("\t", "text/tab-separated-values"),
               "txt": ("\t", "text/plain"), "psv": ("|", "text/plain")}
    if file_format not in {*formats, "xlsx", "xls"}:
        raise HTTPException(status_code=400, detail="Unsupported export format.")
    if not isinstance(columns, list) or not columns or any(not isinstance(column, str) for column in columns):
        raise HTTPException(status_code=400, detail="A table with named columns is required.")
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise HTTPException(status_code=400, detail="Invalid table rows.")
    values = [[row.get(column) for column in columns] for row in rows]
    if any(not isinstance(value, (str, int, float, bool, type(None))) for row in values for value in row):
        raise HTTPException(status_code=400, detail="Table cells must contain simple values.")
    if file_format in formats:
        delimiter, media_type = formats[file_format]
        output = io.StringIO(newline="")
        writer = csv.writer(output, delimiter=delimiter, lineterminator="\r\n")
        writer.writerow(columns)
        writer.writerows(values)
        return Response(content=output.getvalue().encode("utf-8-sig"), media_type=media_type)
    if file_format == "xls":
        if len(columns) > 256 or len(rows) + 1 > 65536:
            raise HTTPException(status_code=400, detail="XLS supports at most 256 columns and 65,536 rows including the header. Use XLSX instead.")
        try:
            import xlwt
        except ImportError as exc:
            raise HTTPException(status_code=503, detail="XLS export requires xlwt. Install requirements.txt.") from exc
        workbook = xlwt.Workbook()
        sheet = workbook.add_sheet("Data")
        for row_index, row in enumerate([columns, *values]):
            for column_index, value in enumerate(row):
                if value is not None:
                    sheet.write(row_index, column_index, value)
        media_type = "application/vnd.ms-excel"
    else:
        if len(columns) > 16384 or len(rows) + 1 > 1048576:
            raise HTTPException(status_code=400, detail="Table exceeds the XLSX row or column limit.")
        from openpyxl import Workbook
        workbook = Workbook(write_only=True)
        sheet = workbook.create_sheet("Data")
        from openpyxl.cell import WriteOnlyCell
        for row in [columns, *values]:
            cells = []
            for value in row:
                cell = WriteOnlyCell(sheet, value=value)
                if isinstance(value, str):
                    cell.data_type = "s"
                cells.append(cell)
            sheet.append(cells)
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    output = io.BytesIO()
    workbook.save(output)
    return Response(content=output.getvalue(), media_type=media_type)


@router.post("/api/data/validate")
async def validate_data_payload(payload: Dict[str, Any] = Body(...)):
    """Validate editable dataframe values before confirmation."""
    result = await run_in_threadpool(validate_dataframe_payload, payload, False)
    return Response(content=await run_in_threadpool(to_safe_json, result, True), media_type="application/json")


@router.post("/api/data/confirm")
async def confirm_data_payload(payload: Dict[str, Any] = Body(...)):
    """Validate and register the dataframe payload for the next plotting stages."""
    result = await run_in_threadpool(validate_dataframe_payload, payload, True)
    if not result.get("success"):
        return JSONResponse(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, content=result)
    return Response(content=await run_in_threadpool(to_safe_json, result, True), media_type="application/json")


