"""Windows profile smoke test. Only run against isolated fixture builds."""
import contextlib
import json, os, subprocess, tempfile, http.server, threading, queue, pathlib, time, statistics
P = pathlib.Path
results = queue.Queue()
profile_root = None
stage = "start"
def processes():
    cmd = """
    $all = Get-CimInstance Win32_Process
    $tree = @($all | Where-Object { $_.ExecutablePath -eq $env:FIXTURE_EXE })
    $root = $tree[0].ProcessId
    do {
      $more = @($all | Where-Object { $_.ParentProcessId -in $tree.ProcessId -and $_.ProcessId -notin $tree.ProcessId })
      $tree += $more
    } while ($more.Count)
    if ($root) {
      $p = Get-Process -Id $tree.ProcessId -ErrorAction SilentlyContinue
      @($root,$p.Count,($p|Measure-Object PrivateMemorySize64 -Sum).Sum,($p|Measure-Object WorkingSet64 -Sum).Sum) | ConvertTo-Json -Compress
    }
    """
    out = subprocess.check_output(['powershell.exe','-NoProfile','-Command',cmd], text=True)
    return json.loads(out) if out.strip() else None

def sample(label):
    time.sleep(3)
    samples = [processes() for _ in range(3)]
    print(label, samples[0][1], 'processes, median private / working set (MiB)',
          [round(statistics.median(row[i] for row in samples)/1048576,1) for i in [2,3]], flush=True)

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        if self.path in ('/','/index.html'):
            content=P('index.html').read_text().replace('<head>','<head><script defer src="/test.js"></script>').encode()
        elif self.path=='/site.html':
            content=b"""<script>document.title=document.cookie.includes('visited=yes')&&localStorage.seen?'returning':document.cookie||localStorage.seen?'mixed':'fresh';document.cookie='visited=yes;Max-Age=3600;Path=/';localStorage.seen='yes'</script>"""
            if stage=="migrated": content=content.replace(b"'fresh'",b"'migrated-fresh'")
        else: return super().do_GET()
        self.send_response(200)
        self.send_header("Content-Type","text/html")
        self.end_headers()
        self.wfile.write(content)
    def do_POST(self):
        global stage
        data=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        print(stage,data,flush=True)
        if data in ['initial','dormant']: sample(data)
        if data.startswith("legacy:"):
            from uuid import UUID
            profile_id=str(UUID(data.removeprefix("legacy:")))
            (profile_root/"webview/MicroProfiles"/profile_id/"webview").mkdir(parents=True)
        if data=="migrate":
            stage="migrated"
        if data=="switch":
            if stage=="migrated":
                registry=json.loads((profile_root/"profiles.json").read_text())
                name=registry["active"].replace("-","")
                assert (profile_root/"webview/EBWebView"/f"WV2Profile_{name}").is_dir()
                assert (profile_root/"webview/MicroProfiles"/registry["active"]/"webview/EBWebView").exists()
            stage="work" if stage=="start" else "return"
        self.send_response(200)
        self.end_headers()
        self.wfile.write(stage.encode())
        if data in ['pass'] or data.startswith('fail'): results.put(data)

def build(root, *, release_probe=None, instrument=None):
    import shutil
    source=P(__file__).resolve().parents[1]
    native=root/'src-tauri'
    native.mkdir()
    for path in ['src','dist','src-tauri/src','src-tauri/icons','src-tauri/capabilities']:
        shutil.copytree(source/path,root/path)
    for name in ['Cargo.toml','Cargo.lock','build.rs']:
        shutil.copy(source/'src-tauri'/name,native/name)
    config=json.loads((source/'src-tauri/tauri.conf.json').read_text())
    config['identifier']='org.microbrowser.fixture'+root.name.replace('_','')
    config['build']['devUrl']='http://127.0.0.1:17843'
    config['app']['windows'][0].update(width=1200,height=800)
    (native/'tauri.conf.json').write_text(json.dumps(config))
    lib=native/'src/lib.rs'
    code=lib.read_text(encoding='utf-8')
    isolated='std::path::PathBuf::from(std::env::var_os("UI_PROFILE").unwrap())'
    for old,new in [('engine::launch::directory(app.handle()).map_err(io_error)?',isolated),
                    ('app.path().app_local_data_dir()?',isolated+'.join("webview")')]:
        if code.count(old)!=1: raise RuntimeError('Check fixture isolation before running')
        code=code.replace(old,new)
    lib.write_text(code,encoding='utf-8')
    if instrument is not None:
        instrument(native)
    shutil.copy(native/'src/main.rs',native/'src/ui_check.rs')
    with (native/'Cargo.toml').open('a') as f:
        f.write('\n[[bin]]\nname="ui_check"\npath="src/ui_check.rs"\n')
    target=source/'src-tauri/target'
    command=['cargo','build','--locked','--bin','ui_check','--target-dir',target]
    if release_probe is not None:
        index=root/'dist/index.html'
        html=index.read_text(encoding='utf-8')
        if html.count('<head>') != 1:
            raise RuntimeError('Missing shell probe insertion point')
        index.write_text(html.replace('<head>', '<head>'+release_probe),encoding='utf-8')
        command.extend(['--release','--features','tauri/custom-protocol'])
    subprocess.run(command,cwd=native,check=True)
    if release_probe is not None:
        shutil.copy(target/'release/ui_check.exe',root)
        return
    shutil.copy(target/'debug/ui_check.exe',root)
    shutil.copy(P(__file__).with_suffix('.js'),root/'dist/test.js')


def run(root):
    global stage, profile_root
    stage='start'
    os.environ['FIXTURE_EXE']=str((root/'ui_check.exe').resolve())
    os.environ.pop('WEBVIEW2_USER_DATA_FOLDER',None)
    profile_root=root/'profile'
    tmp=str(profile_root)
    P(tmp).mkdir()
    env=dict(os.environ,APPDATA=tmp,LOCALAPPDATA=tmp,UI_PROFILE=tmp)
    with http.server.ThreadingHTTPServer(('127.0.0.1',17843),Handler) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        proc=subprocess.Popen([os.environ['FIXTURE_EXE']],env=env)
        try:
            data=results.get(timeout=100)
            if data!='pass': raise RuntimeError(data)
        finally:
            server.shutdown()
            p=processes()
            if p: subprocess.run(['taskkill','/pid',str(p[0]),'/t','/f'],capture_output=True)
            proc.wait(timeout=15)


if __name__=='__main__':
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        root=P(folder).resolve()
        build(root)
        with contextlib.chdir(root/'dist'):
            run(root)
