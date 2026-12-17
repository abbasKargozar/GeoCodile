import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles

from api import calculations, data, plots, project
from api.calculations import calculate_cipw_batch
from api.data import confirm_data_payload, export_data_payload, import_data_file, validate_data_payload
from api.plots import classification_tas_prepare, harker_fonts, harker_index_preview, harker_plot, spider_export
from api.project import api_export_clutch, api_recover_snapshot, api_save_snapshot
from modules.ImportService import process_clutch_file as _process_clutch_file

BASE_DIR = Path(__file__).resolve().parent

app = FastAPI(
    title="GeoCodile API",
    version="1.0.0",
    docs_url=None,
    redoc_url=None
)



if not os.environ.get("GEOCODILE_DESKTOP"):
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )
else:
    @app.middleware("http")
    async def restrict_desktop_requests(request, call_next):
        host = f"127.0.0.1:{os.environ.get('GEOCODILE_DESKTOP_PORT', '')}"
        origin = request.headers.get("origin")
        if request.headers.get("host") != host or (origin and origin != f"http://{host}"):
            return Response(status_code=403)
        return await call_next(request)



for router in (data.router, plots.router, calculations.router, project.router):
    app.include_router(router)


app.mount("/Script", StaticFiles(directory=BASE_DIR / "Script"), name="scripts")
app.mount("/Style", StaticFiles(directory=BASE_DIR / "Style"), name="styles")
app.mount("/DataBase", StaticFiles(directory=BASE_DIR / "DataBase"), name="database")



@app.get("/")
async def serve_root_index():
    index_path = BASE_DIR / "index.html"
    if not index_path.is_file():
        raise HTTPException(status_code=404, detail="index.html not found.")
    return Response(
        content=index_path.read_text(encoding="utf-8"),
        media_type="text/html"
    )



if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
