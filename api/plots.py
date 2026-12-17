"""Plot preparation, rendering and export routes."""
from typing import Any, Dict

from fastapi import APIRouter, Body, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, Response

from modules.Data_Reader import to_safe_json

router = APIRouter()


@router.post("/api/plots/classification/tas/prepare")
async def classification_tas_prepare(payload: Dict[str, Any] = Body(...)):
    try:
        from modules.Classification import prepare_tas
        return JSONResponse(content=await run_in_threadpool(prepare_tas, payload))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/api/plots/harker/fonts")
async def harker_fonts(refresh: bool = False):
    try:
        from modules.Harker import available_fonts
        return {"fonts": await run_in_threadpool(available_fonts, refresh)}
    except ImportError as exc:
        raise HTTPException(status_code=503, detail="Harker dependencies are missing. Install requirements.txt.") from exc


@router.post("/api/plots/harker")
async def harker_plot(payload: Dict[str, Any] = Body(...)):
    try:
        from modules.Harker import render_harker
        result = await run_in_threadpool(render_harker, payload)
        return JSONResponse(content=result)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ImportError as exc:
        raise HTTPException(status_code=503, detail="Harker dependencies are missing. Install requirements.txt.") from exc


@router.post("/api/plots/spider/export")
async def spider_export(payload: Dict[str, Any] = Body(...)):
    from modules.SpiderExport import ExportDependencyError, export_spider
    try:
        return JSONResponse(content=await run_in_threadpool(export_spider, payload))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ImportError as exc:
        missing = exc.name or "unknown dependency"
        raise HTTPException(status_code=503, detail=f"Spider export dependency '{missing}' is missing. Install requirements.txt in the active Python environment.") from exc
    except ExportDependencyError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.post("/api/plots/harker/index-preview")
async def harker_index_preview(payload: Dict[str, Any] = Body(...)):
    try:
        from modules.Harker import prepare_index_preview
        result = await run_in_threadpool(prepare_index_preview, payload)
        return Response(content=to_safe_json(result), media_type="application/json")
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ImportError as exc:
        raise HTTPException(status_code=503, detail="Harker dependencies are missing. Install requirements.txt.") from exc


