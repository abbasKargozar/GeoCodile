import asyncio
import os
import socket
import sys
import threading

import uvicorn

os.environ["GEOCODILE_DESKTOP"] = "1"

from main import app


async def run():
    server_socket = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    server_socket.bind(("127.0.0.1", 0))
    server_socket.listen(128)
    port = server_socket.getsockname()[1]
    os.environ["GEOCODILE_DESKTOP_PORT"] = str(port)
    print(f"GEOCODILE_PORT={port}", flush=True)
    config = uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning")
    await uvicorn.Server(config).serve(sockets=[server_socket])


if __name__ == "__main__":
    if os.environ.get("GEOCODILE_WATCH_STDIN"):
        def exit_when_parent_closes():
            sys.stdin.buffer.read()
            os._exit(0)

        threading.Thread(target=exit_when_parent_closes, daemon=True).start()
    if getattr(sys, "frozen", False):
        os.chdir(sys._MEIPASS)
    asyncio.run(run())
