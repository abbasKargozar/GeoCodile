import os
import shutil
import subprocess
import sys
from pathlib import Path


root = Path(__file__).resolve().parent.parent
target = os.environ.get("TAURI_TARGET_TRIPLE")
if not target:
    result = subprocess.run(["rustc", "-vV"], check=True, text=True, capture_output=True)
    target = next(line.split(": ", 1)[1] for line in result.stdout.splitlines() if line.startswith("host: "))

command = [
    sys.executable, "-m", "PyInstaller", "--noconfirm", "--clean", "--onefile",
    "--name", "geocodile-backend", "--collect-all", "pyrolite",
    "--collect-all", "periodictable", "--collect-all", "mpltern",
    "--collect-all", "cairosvg", "--collect-all", "cairocffi",
    "--hidden-import", "uvicorn.logging", "--hidden-import", "uvicorn.loops.auto",
    "--hidden-import", "uvicorn.protocols.http.auto", "--hidden-import", "uvicorn.lifespan.on",
    "--hidden-import", "matplotlib.backends.backend_pdf", "--hidden-import", "matplotlib.backends.backend_svg",
]
for item in ("index.html", "Script", "Style", "DataBase"):
    command.extend(["--add-data", f"{root / item}{os.pathsep}{item if item != 'index.html' else '.'}"])
cairo_library = os.environ.get("GEOCODILE_CAIRO_LIBRARY")
if cairo_library:
    cairo_path = Path(cairo_library)
    if not cairo_path.is_file():
        raise SystemExit(f"Cairo library does not exist: {cairo_path}")
    command.extend(["--add-binary", f"{cairo_path}{os.pathsep}."])
elif os.name == "nt":
    raise SystemExit("Set GEOCODILE_CAIRO_LIBRARY to the path of libcairo-2.dll before building on Windows.")
command.append(str(root / "desktop_backend.py"))
subprocess.run(command, cwd=root, check=True)
suffix = ".exe" if os.name == "nt" else ""
destination = root / "src-tauri" / "binaries" / f"geocodile-backend-{target}{suffix}"
destination.parent.mkdir(parents=True, exist_ok=True)
shutil.copy2(root / "dist" / f"geocodile-backend{suffix}", destination)
print(f"Backend ready: {destination}")
