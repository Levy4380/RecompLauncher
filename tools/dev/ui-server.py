#!/usr/bin/env python3
"""Fork dev loop: serves ui/ to the debug launcher (its devUrl, see tools/dev.sh) and reloads it on
a change. Each HTML page gets /__dev/reload.js, which asks /__dev/stamp a few times a second: a
change to a stylesheet swaps the stylesheets in place (the page keeps where it was), any other
change reloads the page. Standard library only; listens on 127.0.0.1 alone."""

import http.server
import json
import os
import sys
from pathlib import Path

UI = Path(sys.argv[1]).resolve()
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 1430

RELOAD_JS = b"""(() => {
  let last = null;
  const swapCss = () => {
    for (const l of document.querySelectorAll('link[rel="stylesheet"]')) {
      const u = new URL(l.href);
      u.searchParams.set('__dev', Date.now());
      l.href = u.href;
    }
  };
  const tick = async () => {
    try {
      const s = await (await fetch('/__dev/stamp', { cache: 'no-store' })).json();
      if (last && s.all !== last.all) {
        if (s.css !== last.css && s.rest === last.rest) swapCss();
        else return location.reload();
      }
      last = s;
    } catch {}
    setTimeout(tick, 400);
  };
  tick();
})();
"""
TAG = b'<script src="/__dev/reload.js"></script>'


def stamps():
    css = rest = 0
    for dirpath, _, files in os.walk(UI):
        for f in files:
            try:
                m = os.stat(os.path.join(dirpath, f)).st_mtime_ns
            except FileNotFoundError:
                continue
            if f.endswith(".css"):
                css = max(css, m)
            else:
                rest = max(rest, m)
    return {"css": css, "rest": rest, "all": max(css, rest)}


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(UI), **kw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *a):
        if os.environ.get("UI_SERVER_LOG"):
            super().log_message(fmt, *a)

    def reply(self, body, kind):
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/__dev/stamp":
            return self.reply(json.dumps(stamps()).encode(), "application/json")
        if path == "/__dev/reload.js":
            return self.reply(RELOAD_JS, "text/javascript")
        if path == "/":
            path = "/index.html"
        if path.endswith(".html"):
            file = (UI / path.lstrip("/")).resolve()
            if file.is_relative_to(UI) and file.is_file():
                html = file.read_bytes()
                at = html.rfind(b"</body>")
                html = html[:at] + TAG + html[at:] if at >= 0 else html + TAG
                return self.reply(html, "text/html; charset=utf-8")
        return super().do_GET()


http.server.ThreadingHTTPServer.allow_reuse_address = True
http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
