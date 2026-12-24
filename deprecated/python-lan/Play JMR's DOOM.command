#!/bin/zsh
set -eu
cd "${0:A:h}"
url=http://127.0.0.1:8000/
if /usr/bin/curl --silent --max-time 1 "$url" | /usr/bin/grep -q "JMR's DOOM"; then
    /usr/bin/open "$url"
    exit 0
fi
python=.venv/bin/python
if [[ ! -x "$python" ]]; then
    python=python3
fi
(
    for attempt in {1..50}; do
        if /usr/bin/curl --silent --max-time 1 "$url" | /usr/bin/grep -q "JMR's DOOM"; then
            /usr/bin/open "$url"
            exit 0
        fi
        sleep 0.1
    done
) &
exec "$python" server.py
