"""Exercise embedded account links in a disposable Windows WebView2 profile."""
import ctypes as c
import ctypes.wintypes as w
import functools
import http.server
import os
import pathlib
import subprocess
import tempfile
import threading
import time
import profiles
from windows_app import Desktop


def click_page(pid):
    desktop = Desktop()
    api = desktop.api
    targets = []

    @desktop.callback
    def child(hwnd, _):
        name = c.create_unicode_buffer(128)
        api.GetClassNameW(hwnd, name, len(name))
        if name.value == "Chrome_RenderWidgetHostHWND" and api.IsWindowVisible(hwnd):
            rect = w.RECT()
            api.GetClientRect(hwnd, c.byref(rect))
            if rect.right > 300 and rect.bottom > 200:
                targets.append((rect.right * rect.bottom, hwnd))
        return True

    for window in desktop.windows(pid, False):
        api.EnumChildWindows(window, child, 0)
    if not targets:
        raise AssertionError("No visible page renderer")
    _, hwnd = min(targets)
    point = (120 << 16) | 160
    for message, buttons in [(0x200, 0), (0x201, 1), (0x202, 0)]:
        api.PostMessageW(hwnd, message, buttons, point)
        time.sleep(.1)


def exercise(root):
    ready, clicked, opened = (threading.Event() for _ in range(3))
    automatic, selected = threading.Event(), threading.Event()
    pixels = []

    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def do_GET(self):
            if self.path in ("/", "/index.html"):
                html = (root / "dist/index.html").read_text(encoding="utf-8")
                html = html.replace("<head>", """<head><script>
                  localStorage.setItem('micro-settings','{"tabLayout":"horizontal","theme":"dark"}');
                  setTimeout(()=>window.__TAURI_INTERNALS__.invoke("open_url",{
                    url:"http://127.0.0.1:17844/main",dark:true,newTab:true
                  }),1500);
                  const poll=setInterval(async()=>{
                    const state=await window.__TAURI_INTERNALS__.invoke("get_browser_state");
                    if(state.tabs.some(t=>t.id===state.activeId && t.url==="http://127.0.0.1:17845/account")){
                      clearInterval(poll);
                      await new Promise(resolve=>setTimeout(resolve,700));
                      const data=await window.__TAURI_INTERNALS__.invoke("page_tool",{id:state.activeId,action:"capture"});
                      const img=new Image();
                      img.src="data:image/jpeg;base64,"+data;
                      await img.decode();
                      const canvas=document.createElement("canvas");
                      canvas.width=img.width;
                      canvas.height=img.height;
                      const ctx=canvas.getContext("2d");
                      ctx.drawImage(img,0,0);
                      const red=x=>ctx.getImageData(img.width*x,img.height/2,1,1).data[0];
                      fetch("/pixels/"+[document.documentElement.classList.contains("dark"),red(.25),red(.75)].join("/"));
                    }
                  },200);
                </script>""")
            elif self.path == "/main":
                html = '<iframe style="position:fixed;inset:0;width:100%;height:100%" src="http://127.0.0.1:17845/menu"></iframe>'
            elif self.path == "/menu":
                html = """<a target="_blank" href="/account" style="position:fixed;inset:0"
                  onclick="if(event.isTrusted)fetch('/clicked')">Add another account</a>
                  <script>window.open('/automatic','_blank');fetch('/ready')</script>"""
            elif self.path == "/account":
                opened.set()
                html = '<body style="color:#202124">Account<div style="position:fixed;inset:0 0 0 50%;background:#202124"></div>'
            elif self.path.startswith("/pixels/"):
                pixels.extend(self.path.split("/")[2:])
                selected.set()
                html = "OK"
            elif self.path in ("/ready", "/clicked", "/automatic"):
                {"/ready":ready, "/clicked":clicked, "/automatic":automatic}[self.path].set()
                html = "OK"
            else:
                return super().do_GET()
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(html.encode())

    profile = pathlib.Path(tempfile.mkdtemp(dir=root))
    env = dict(os.environ, APPDATA=str(profile), LOCALAPPDATA=str(profile), UI_PROFILE=str(profile))
    env.pop("WEBVIEW2_USER_DATA_FOLDER", None)
    handler = functools.partial(Handler, directory=root / "dist")
    servers = []
    try:
        for port in (17843,17844,17845):
            server = http.server.ThreadingHTTPServer(("127.0.0.1",port),handler)
            servers.append(server)
            threading.Thread(target=server.serve_forever,daemon=True).start()
        process = subprocess.Popen([root / "ui_check.exe"],cwd=root,env=env)
        try:
            if not ready.wait(20):
                raise AssertionError("Account menu did not load")
            time.sleep(1)
            click_page(process.pid)
            if not clicked.wait(4):
                raise AssertionError("Menu did not receive a trusted click")
            if not opened.wait(6):
                raise AssertionError("Clicked account link did not open")
            if not selected.wait(4):
                raise AssertionError("Account link did not become the active Micro tab")
            if automatic.is_set():
                raise AssertionError("Automatic popup bypassed the default blocker")
            dark, canvas, authored = pixels
            print("Dark shell, transparent canvas, authored panel:", pixels)
            if dark != "true" or int(canvas) < 250 or abs(int(authored)-32)>4:
                raise AssertionError("Incorrect page colors in dark browser chrome")
        finally:
            process.terminate()
            process.wait(timeout=10)
    finally:
        for server in servers:
            server.shutdown()
            server.server_close()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as temp:
        root = pathlib.Path(temp).resolve()
        profiles.build(root)
        exercise(root)
