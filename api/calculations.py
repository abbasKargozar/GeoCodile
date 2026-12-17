"""Geochemical calculation routes."""
from typing import Any, Dict

from fastapi import APIRouter, Body, HTTPException
from fastapi.concurrency import run_in_threadpool

router = APIRouter()


@router.post("/api/calculations/cipw")
async def calculate_cipw_batch(payload: Dict[str, Any] = Body(...)):
    from modules.CIPW import OXIDE_MASS, calculate_cipw
    from modules.CIPW_Hutchison import calculate_hutchison
    from modules.Hutchison_1975 import calculate_hutchison_1975

    samples = payload.get("samples")
    if payload.get("unit") != "wt.%":
        raise HTTPException(status_code=422, detail="Confirm major oxide units using unit='wt.%'.")
    if not isinstance(samples, list) or not samples or len(samples) > 10000:
        raise HTTPException(status_code=422, detail="Provide between 1 and 10000 samples.")
    mode = payload.get("iron_mode", "measured")
    fraction = payload.get("ferric_fraction")
    fractions = payload.get("ferric_fractions")
    if fractions is not None and (not isinstance(fractions, list) or len(fractions) != len(samples)):
        raise HTTPException(status_code=422, detail="Provide one ferric fraction per sample.")
    carbon_mode = payload.get("carbon_mode", "free")
    if carbon_mode != "free":
        raise HTTPException(status_code=422, detail="This version supports major oxides only; CO2 allocation is unavailable.")
    method = payload.get("method", "verma")
    if method not in ("verma", "hutchison", "hutchison_1975"):
        raise HTTPException(status_code=422, detail="Unknown CIPW method.")
    calculator = {"verma": calculate_cipw, "hutchison": calculate_hutchison,
                  "hutchison_1975": calculate_hutchison_1975}[method]

    def calculate_rows():
        results = []
        for index, sample in enumerate(samples):
            try:
                if isinstance(sample, dict):
                    unsupported = set(sample) - set(OXIDE_MASS) - {"FeOT", "Fe2O3T"}
                    if unsupported:
                        raise ValueError("This version supports major oxides only; unsupported components: " + ", ".join(sorted(map(str, unsupported))) + ".")
                row_fraction = fractions[index] if fractions is not None else fraction
                results.append({"result": calculator(sample, mode, row_fraction, carbon_mode), "error": None})
            except ValueError as exc:
                results.append({"result": None, "error": str(exc)})
        return results

    return {"results": await run_in_threadpool(calculate_rows)}



