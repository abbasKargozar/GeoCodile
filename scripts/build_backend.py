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
    "--hidden-import", "uvicorn.logging", "--hidden-import", "uvicorn.loops.auto",
    "--hidden-import", "uvicorn.protocols.http.auto", "--hidden-import", "uvicorn.lifespan.on",
]
for item in ("index.html", "Script", "Style"):
    command.extend(["--add-data", f"{root / item}{os.pathsep}{item if item != 'index.html' else '.'}"])
command.append(str(root / "desktop_backend.py"))
subprocess.run(command, cwd=root, check=True)
suffix = ".exe" if os.name == "nt" else ""
destination = root / "src-tauri" / "binaries" / f"geocodile-backend-{target}{suffix}"
destination.parent.mkdir(parents=True, exist_ok=True)
shutil.copy2(root / "dist" / f"geocodile-backend{suffix}", destination)
print(f"Backend ready: {destination}")
