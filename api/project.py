"""Project export and recovery routes."""
import json
from typing import Any, Dict

from fastapi import APIRouter, Body, HTTPException, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, Response

from modules.Clutch_Storage import build_clutch_payload, load_nest_snapshot, save_nest_snapshot

router = APIRouter()


@router.post("/api/nest/snapshot")
async def api_save_snapshot(payload: Dict[str, Any] = Body(...)):
    """Save current frontend sheet state into .nest/latest_recovery.clutch."""
    try:
        saved_path = await run_in_threadpool(save_nest_snapshot, payload)
        return JSONResponse({
            "status": "success",
            "message": "Workspace snapshot saved to .nest",
            "path": saved_path
        })
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Snapshot failure: {exc}"
        ) from exc



@router.get("/api/nest/recover")
async def api_recover_snapshot():
    """Recover the latest workspace state from .nest if present."""
    data = await run_in_threadpool(load_nest_snapshot)
    if not data:
        return JSONResponse({"status": "empty", "data": None})
    return JSONResponse({"status": "success", "data": data})



@router.post("/api/project/export-clutch")
async def api_export_clutch(payload: Dict[str, Any] = Body(...)):
    """Generate a downloadable .clutch file from current workspace state."""
    clutch_data = build_clutch_payload(payload)
    raw_json = json.dumps(clutch_data, ensure_ascii=False, indent=2)
    raw_name = str(payload.get("dataset_name", "project")).rsplit(".", 1)[0]
    safe_filename = f"{raw_name or 'project'}.clutch"

    return Response(
        content=raw_json.encode("utf-8"),
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_filename}"'
        }
    )



