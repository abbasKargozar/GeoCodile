"""Smoke-test a packaged backend using its real HTTP interface."""

import base64
import json
import os
import queue
import subprocess
import sys
import tempfile
import threading
import urllib.error
import urllib.request
from pathlib import Path


SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect width="200" height="100" fill="white"/><text x="10" y="50">GeoCodile</text></svg>'
SIGNATURES = {"png": b"\x89PNG\r\n\x1a\n", "jpeg": b"\xff\xd8\xff", "tiff": (b"II*\x00", b"MM\x00*"), "pdf": b"%PDF-", "svg": b"<?xml"}


def main():
    binary = Path(sys.argv[1]).resolve()
    with tempfile.TemporaryDirectory(prefix="geocodile-desktop-check-") as directory:
        environment = os.environ.copy()
        environment["GEOCODILE_NEST_DIR"] = directory
        environment["GEOCODILE_WATCH_STDIN"] = "1"
        if os.name == "nt":
            environment["PATH"] = os.path.join(environment["SystemRoot"], "System32")
        process = subprocess.Popen([str(binary)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env=environment)
        lines = queue.Queue()
        def read_output():
            for line in process.stdout:
                lines.put(line)
            lines.put(None)
        threading.Thread(target=read_output, daemon=True).start()
        try:
            while True:
                try:
                    line = lines.get(timeout=120)
                except queue.Empty as exc:
                    raise RuntimeError("Packaged backend did not report its port within 120 seconds") from exc
                if line is None:
                    raise RuntimeError(f"Packaged backend exited before reporting its port: {process.stderr.read()}")
                if line.startswith("GEOCODILE_PORT="):
                    port = int(line.partition("=")[2])
                    break
            base = f"http://127.0.0.1:{port}"
            with urllib.request.urlopen(base + "/", timeout=30) as response:
                if b"GeoCodile" not in response.read():
                    raise RuntimeError("Packaged frontend did not load")
            with urllib.request.urlopen(urllib.request.Request(base + "/", headers={"Origin": base}), timeout=30) as response:
                if response.status != 200:
                    raise RuntimeError("Desktop rejected its own origin")
            for headers in ({"Origin": "https://example.invalid"}, {"Host": f"localhost:{port}"}):
                try:
                    with urllib.request.urlopen(urllib.request.Request(base + "/", headers=headers), timeout=30):
                        raise RuntimeError("Desktop accepted a request from an untrusted origin or host")
                except urllib.error.HTTPError as exc:
                    if exc.code != 403:
                        raise RuntimeError(f"Desktop returned {exc.code} instead of 403") from exc
            print("desktop host and origin checks: OK", flush=True)
            for family in ("spider", "harker"):
                for output_format, signature in SIGNATURES.items():
                    settings = {"format": output_format, "dpi": 100}
                    if family == "spider":
                        route = "/api/plots/spider/export"
                        data = {"svg": SVG, "settings": settings}
                    else:
                        route = "/api/plots/harker"
                        data = {"columns": ["SiO2", "MgO"], "rows": [{"SiO2": 50, "MgO": 8}], "x": "SiO2", "ys": ["MgO"], "settings": settings}
                    payload = json.dumps(data).encode()
                    request = urllib.request.Request(base + route, data=payload, headers={"Content-Type": "application/json"})
                    try:
                        with urllib.request.urlopen(request, timeout=60) as response:
                            content = base64.b64decode(json.load(response)["image"], validate=True)
                    except urllib.error.HTTPError as exc:
                        raise RuntimeError(f"{family} {output_format} export failed: {exc.read().decode('utf-8', errors='replace')}") from exc
                    if not content.startswith(signature):
                        raise RuntimeError(f"Invalid {family} {output_format} export")
                    print(f"{family} {output_format}: OK", flush=True)
        finally:
            process.stdin.close()
            shutdown_error = None
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                shutdown_error = "Packaged backend did not exit when its parent closed stdin"
                process.terminate()
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()
            if shutdown_error is None and process.returncode != 0:
                shutdown_error = f"Packaged backend exited with status {process.returncode}"
            if sys.exc_info()[0] is None:
                if shutdown_error:
                    raise RuntimeError(shutdown_error)
                print("desktop parent shutdown: OK", flush=True)


if __name__ == "__main__":
    main()
