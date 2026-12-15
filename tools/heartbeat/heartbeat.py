"""Cliente de heartbeat sem dependências externas (Python 3.9+)."""
import hashlib
import hmac
import json
import os
import re
import threading
import time
import urllib.parse
import urllib.request

BOTS = {"behanc", "playbot", "pix", "downloader", "inluvianna"}
STARTED = time.monotonic()

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def memory_mb():
    try:
        with open("/proc/self/statm", encoding="ascii") as f:
            return round(int(f.read().split()[1]) * os.sysconf("SC_PAGE_SIZE") / 1048576)
    except (OSError, ValueError, IndexError):
        return 0

def start_heartbeat(bot=None, version="1.0", get_error=lambda: None):
    bot = bot or os.getenv("HB_BOT")
    secret = os.getenv("HB_SECRET")
    base = os.getenv("EDGE_URL", "https://812-edge.inluvianna812.workers.dev")
    parsed = urllib.parse.urlsplit(base)
    if bot not in BOTS or not secret or not re.fullmatch(r"(\d+\.){0,3}\d+", version):
        raise ValueError("Configuração de heartbeat incompleta")
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("EDGE_URL inválida")
    url = urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, "/hb/" + bot, "", ""))
    stop = threading.Event()
    opener = urllib.request.build_opener(NoRedirect())
    def run():
        while not stop.is_set():
            try:
                stamp = str(int(time.time()))
                body = json.dumps({"uptime": int(time.monotonic()-STARTED),
                    "memory": memory_mb(), "version": version, "error": get_error()},
                    separators=(",", ":"), ensure_ascii=False).encode("utf-8")
                sig = hmac.new(secret.encode(), (bot+"."+stamp+".").encode()+body, hashlib.sha256).hexdigest()
                req = urllib.request.Request(url, data=body, method="POST", headers={
                    "Content-Type": "application/json", "X-812-Time": stamp, "X-812-Signature": sig})
                with opener.open(req, timeout=8) as response:
                    response.read(1024)
            except Exception:
                pass  # a falha do monitor não deve interromper o bot
            stop.wait(60)
    threading.Thread(target=run, daemon=True, name="812-heartbeat").start()
    return stop.set
