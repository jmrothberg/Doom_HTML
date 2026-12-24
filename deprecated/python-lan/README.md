# JMR's DOOM — archived Python LAN version

[Play the current browser game](https://jmrothberg.github.io/Doom_HTML/) without running a server.

This folder preserves the 3D game and its optional Python WebSocket relay. Use the relay only on a trusted private network. It trusts connecting players and serves files from this directory.

From the repository root on macOS or Linux, run the following commands.

```sh
cd deprecated/python-lan
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python server.py
```

Open [localhost](http://localhost:8000/) or the host’s LAN address on port 8000. Select **Engage** directly on each device. The relay uses port 8765. Pausing leaves the LAN session. If the host leaves, the next active browser takes over.

After setup, Mac users can start this version with `Play JMR's DOOM.command` in this folder. Stop the server with Ctrl+C in its terminal.
