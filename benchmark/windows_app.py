"""Exercise the Windows shell and native menus against a disposable Micro profile."""
import base64
import ctypes as c
import ctypes.wintypes as w
import functools
import http.server
import json
import os
import pathlib
import queue
import subprocess
import tempfile
import threading
import time

import profiles

HERE = pathlib.Path(__file__).resolve().parent
TAB_COUNT = 240
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X67sAAAAASUVORK5CYII=")


class Desktop:
    def __init__(self):
        self.api = c.windll.user32
        self.api.GetWindowLongW.argtypes = (w.HWND, c.c_int)
        self.api.GetWindowLongW.restype = w.LONG
        self.api.SendMessageW.argtypes = (w.HWND, w.UINT, w.WPARAM, w.LPARAM)
        self.api.SendMessageW.restype = w.LPARAM
        self.api.PostMessageW.argtypes = self.api.SendMessageW.argtypes
        self.api.GetMenuItemCount.argtypes = (w.HMENU,)
        self.api.GetMenuState.argtypes = (w.HMENU, w.UINT, w.UINT)
        self.api.GetMenuStringW.argtypes = (w.HMENU, w.UINT, w.LPWSTR, c.c_int, w.UINT)
        self.callback = c.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)

    def windows(self, pid, popup):
        found = []

        @self.callback
        def visit(hwnd, _):
            actual = w.DWORD()
            self.api.GetWindowThreadProcessId(hwnd, c.byref(actual))
            if actual.value != pid or not self.api.IsWindowVisible(hwnd):
                return True
            name = c.create_unicode_buffer(128)
            self.api.GetClassNameW(hwnd, name, len(name))
            if popup and name.value == "#32768":
                found.append(hwnd)
            if not popup and name.value != "#32768":
                title = c.create_unicode_buffer(128)
                self.api.GetWindowTextW(hwnd, title, len(title))
                if title.value == "Micro":
                    found.append(hwnd)
            return True

        self.api.EnumWindows(visit, 0)
        return found

    def choose(self, pid, event):
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            for hwnd in self.windows(pid, popup=True):
                menu = self.api.SendMessageW(hwnd, 0x01E1, 0, 0)  # MN_GETHMENU
                labels = []
                for index in range(self.api.GetMenuItemCount(menu)):
                    text = c.create_unicode_buffer(256)
                    self.api.GetMenuStringW(menu, index, text, len(text), 0x400)
                    labels.append(text.value.split(chr(9))[0])
                if not labels:
                    continue
                for label in event.get("include", []):
                    if label not in labels:
                        raise AssertionError(f"Missing {label!r} from {labels!r}")
                for label in event.get("exclude", []):
                    if label in labels:
                        raise AssertionError(f"Unexpected {label!r} in {labels!r}")
                index = labels.index(event["label"])
                if self.api.GetMenuState(menu, index, 0x400) & 3:
                    raise AssertionError(f"Disabled menu item: {event['label']}")
                # Select and activate within the fixture's popup, without moving the desktop cursor.
                self.api.SendMessageW(hwnd, 0x01E5, index, 0)  # MN_SELECTITEM
                if not self.api.PostMessageW(hwnd, 0x0100, 0x0D, 0x001C0001):
                    raise OSError("Could not activate native menu item")
                self.api.PostMessageW(hwnd, 0x0101, 0x0D, 0xC01C0001)
                return labels
            time.sleep(0.05)
        raise RuntimeError("Micro did not show a native Windows popup")


def exercise(root):
    profile = root / "profile"
    profile.mkdir(exist_ok=False)
    session = profile / "browser-session.json"
    (profile / "hidden-elements.json").write_text(json.dumps({
        "https://changes.test/story": ["header", {"selector": "header", "x": 12, "y": -7, "inline": False}],
        "https://changes.test/other": ["div#banner"],
    }), encoding="utf-8")
    (profile / "site-styles.json").write_text(json.dumps({
        "https://changes.test": "p { color: teal }",
        "https://changes.test:8443": "a { color: green }",
    }), encoding="utf-8")
    # Never navigate this background tab. Its icon must come from this profile alone.
    (profile / "icons.json").write_text(json.dumps([
        ["https://sleeping.invalid", "data:image/png;base64," + base64.b64encode(PNG).decode()],
        ["https://unrelated.invalid", "data:image/png;base64," + base64.b64encode(PNG).decode()]
    ]), encoding="utf-8")
    session.write_text(json.dumps({
        "tabs": [
            {"id": i, "space": 0, "title": "New Tab",
             "url": "https://sleeping.invalid/" if i == 1 else "", "pinned": i <= 8}
            for i in range(1, TAB_COUNT + 1)
        ],
        "active_id": TAB_COUNT,
        "next_id": TAB_COUNT + 1,
    }), encoding="utf-8")
    dist = root / "dist"
    desktop = Desktop()
    result = queue.Queue()
    step = 0
    frame = None
    icon_requests = 0

    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def reply(self, body, content_type="application/json", status=200):
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            if content_type != "image/png":
                self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body if isinstance(body, bytes) else body.encode("utf-8"))

        def do_GET(self):
            nonlocal icon_requests
            if self.path in ("/", "/index.html"):
                html = (dist / "index.html").read_text(encoding="utf-8")
                self.reply(html.replace("<head>", '<head><script defer src="/smoke.js"></script>'), "text/html")
            elif self.path == "/smoke.js":
                self.reply((HERE / "windows_app.js").read_bytes(), "application/javascript")
            elif self.path.startswith("/site/"):
                name = self.path.rsplit("/", 1)[-1]
                if name not in ("left", "right", "verify"):
                    self.send_error(404)
                    return
                self.reply(f"""<link rel="icon" href="/favicon.png"><script>
                  window.addEventListener("unhandledrejection", event => {{
                    navigator.sendBeacon("/smoke", JSON.stringify({{kind:"fail", message:String(event.reason)}}));
                  }});
                  localStorage.setItem("smoke", "active");
                  document.title = '{name}-' + (document.cookie.includes('fixture=personal') ? 'returning' : 'fresh');
                  {("document.cookie = 'fixture=personal; Max-Age=3600; Path=/'" if name == "left" else "")}
                </script><p>Local smoke page</p>""", "text/html")
            elif self.path == "/favicon.png":
                icon_requests += 1
                self.reply(PNG, "image/png")
            else:
                super().do_GET()

        def do_POST(self):
            nonlocal step, frame
            try:
                event = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                kind = event["kind"]
                payload = {}
                if kind == "menu":
                    payload["labels"] = desktop.choose(process.pid, event)
                elif kind == "step":
                    windows = desktop.windows(process.pid, popup=False)
                    if len(windows) != 1 or (frame is not None and windows[0] != frame):
                        raise AssertionError(f"Profile switch changed the main window: {windows}")
                    frame = windows[0]
                    # Check the real frame after startup and each profile switch.
                    style = desktop.api.GetWindowLongW(frame, -16)  # GWL_STYLE
                    if not style or style & 0x00C00000:  # WS_CAPTION
                        raise AssertionError(f"Expected a frameless main window, got {style:#x}")
                    payload = {"step": step, "tabs": TAB_COUNT}
                elif kind == "advance":
                    step += 1
                elif kind == "session":
                    payload["write"] = str(session.stat().st_mtime_ns)
                elif kind == "metrics":
                    print(json.dumps({**event["values"], "favicon_http_requests": icon_requests}), flush=True)
                elif kind in ("pass", "fail"):
                    result.put(event)
                else:
                    raise ValueError(f"Unknown smoke event: {kind}")
                self.reply(json.dumps(payload))
            except Exception as error:
                self.reply(str(error), "text/plain", status=500)

    with http.server.ThreadingHTTPServer(("127.0.0.1", 17843), functools.partial(Handler, directory=dist)) as server:
        profile_path = str(profile)
        env = dict(os.environ, APPDATA=profile_path, LOCALAPPDATA=profile_path, UI_PROFILE=profile_path)
        env.pop("WEBVIEW2_USER_DATA_FOLDER", None)
        stderr_path = root / "browser-stderr.log"
        with stderr_path.open("wb") as stderr:
            process = subprocess.Popen([root / "ui_check.exe"], cwd=root, env=env, stderr=stderr)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            report = result.get(timeout=140)
            if report["kind"] != "pass":
                raise RuntimeError(report["message"])
        except queue.Empty as error:
            raise RuntimeError(f"Windows app smoke timed out at profile step {step}") from error
        finally:
            subprocess.run(["taskkill", "/pid", str(process.pid), "/t", "/f"], capture_output=True)
            process.wait(timeout=15)
            server.shutdown()
            stderr = stderr_path.read_text(encoding="utf-8", errors="replace")
            if stderr.strip():
                print(stderr, end="", flush=True)
        if "0x80070578" in stderr:
            raise AssertionError("Windows tried to send a message to a closed webview")
        print("Windows app smoke passed", flush=True)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as directory:
        path = pathlib.Path(directory).resolve()
        profiles.build(path)
        exercise(path)
