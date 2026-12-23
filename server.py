"""Local HTTP server and LAN encounter relay. Start with python3 server.py."""

import asyncio
import json
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import websockets

clients = {}
state = None


def broadcast(event, exclude=None):
    peers = [socket for uid, socket in clients.items() if uid != exclude]
    websockets.broadcast(peers, json.dumps(event, separators=(",", ":")))


async def handler(socket):
    global state
    uid = None
    try:
        async for raw in socket:
            event = json.loads(raw)
            kind = event.get("type")
            if uid is None:
                key = event.get("id")
                if (
                    kind != "join"
                    or not isinstance(key, str)
                    or not key
                    or key in clients
                ):
                    return
                uid = key
                clients[uid] = socket
                await socket.send(
                    json.dumps(
                        {
                            "type": "welcome",
                            "host": next(iter(clients)),
                            "state": state,
                            "spot": len(clients) - 1,
                        }
                    )
                )
                continue
            host = uid == next(iter(clients))
            if kind == "player":
                event["player"]["id"] = uid
            elif kind == "shot":
                event["source"] = uid
            elif kind == "damage":
                if not host or event.get("source"):
                    event["source"] = uid
            elif kind == "state" and host:
                state = event
            elif (
                kind == "kill"
                and (host or event.get("pvp"))
                or kind in ("supply", "wave", "victory")
                and host
            ):
                pass
            else:
                continue
            broadcast(event, uid)
    except (
        websockets.ConnectionClosed,
        ValueError,
        KeyError,
        TypeError,
        AttributeError,
    ):
        pass
    finally:
        if uid is not None:
            clients.pop(uid, None)
            if clients:
                broadcast({"type": "left", "id": uid, "host": next(iter(clients))})
            else:
                state = None


async def main():
    directory = Path(__file__).resolve().parent
    handler_http = partial(SimpleHTTPRequestHandler, directory=str(directory))
    async with websockets.serve(handler, "0.0.0.0", 8765):
        with ThreadingHTTPServer(("0.0.0.0", 8000), handler_http) as httpd:
            threading.Thread(target=httpd.serve_forever, daemon=True).start()
            print("JMR's DOOM is running at http://localhost:8000", flush=True)
            try:
                await asyncio.Future()
            finally:
                httpd.shutdown()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
