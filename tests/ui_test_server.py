"""Local-only server for browser smoke tests with isolated recovery and project capture."""
import os
from pathlib import Path

directory = Path(os.environ["GEOCODILE_UI_TEST_DIR"]).resolve()
directory.mkdir(parents=True, exist_ok=True)
if any(directory.iterdir()):
    raise RuntimeError("GEOCODILE_UI_TEST_DIR must be an empty, dedicated test directory")
os.environ["GEOCODILE_NEST_DIR"] = str(directory / "nest")

from main import app as application


async def app(scope, receive, send):
    if scope["type"] != "http" or scope["path"] != "/api/project/export-clutch":
        return await application(scope, receive, send)

    chunks = []
    status = None

    async def capture(message):
        nonlocal status
        if message["type"] == "http.response.start":
            status = message["status"]
        elif message["type"] == "http.response.body":
            chunks.append(message.get("body", b""))
            if not message.get("more_body", False) and status == 200:
                (directory / "saved-project.clutch").write_bytes(b"".join(chunks))
        await send(message)

    await application(scope, receive, capture)
