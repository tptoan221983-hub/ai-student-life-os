import base64, uuid, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from server import serve
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); MAU = os.path.join(HERE, "mau") + os.sep; SHOTS = os.path.join(HERE, "anh-chup"); os.makedirs(SHOTS, exist_ok=True)
URL = "http://127.0.0.1:8765/"
MOCK = open(os.path.join(os.path.dirname(__file__), "mock.js")).read() + "\n" + open(os.path.join(os.path.dirname(__file__), "ai.js")).read()
class Kit:
    def __init__(self, w=1366, h=860, claude=True, mobile=False, clock=None):
        self.w = w
        self.srv = serve(); self.pw = sync_playwright().start(); self.b = self.pw.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-sandbox"])
        self.ctx = self.b.new_context(viewport={"width": w, "height": h}, locale="vi-VN", timezone_id="Asia/Ho_Chi_Minh", has_touch=mobile, is_mobile=mobile, device_scale_factor=1)
        self.p = self.ctx.new_page(); self.err = []; self.blobs = {}; self.dl = {}
        self.p.on("console", lambda m: m.type == "error" and self.err.append(m.text + " @" + (m.location.get("url") or "").split("/")[-1]))
        self.p.on("pageerror", lambda e: self.err.append("PAGEERROR " + (e.stack or str(e))[:600]))
        self.p.set_default_timeout(8000)
        if claude:
            def up(b, t): i = uuid.uuid4().hex; self.blobs[i] = (base64.b64decode(b), t); return i
            self.ctx.expose_function("__up", up); self.ctx.expose_function("__rm", lambda i: bool(self.blobs.pop(i, None)))
            self.ctx.expose_function("__usage", lambda: {"files": len(self.blobs), "bytes": sum(len(x[0]) for x in self.blobs.values()), "maxFiles": 1000, "maxBytes": 1 << 30})
            self.ctx.expose_function("__dl", lambda n, b: self.dl.__setitem__(n, base64.b64decode(b)))
            self.ctx.route("**/_blob/*", lambda r: r.fulfill(body=self.blobs[r.request.url.split("/")[-1]][0], content_type=self.blobs[r.request.url.split("/")[-1]][1]) if r.request.url.split("/")[-1] in self.blobs else r.fulfill(status=404))
            self.ctx.add_init_script(MOCK)
        if clock: self.p.clock.install(time=clock)
    def go(self, h=""): self.p.goto(URL + ("#" + h if h else "")); self.p.wait_for_timeout(500)
    def nav(self, h): self.p.evaluate(f"location.hash='{h}'"); self.p.wait_for_timeout(350)
    def shot(self, n, full=False): self.p.screenshot(path=os.path.join(SHOTS, n + ".png"), full_page=full)
    def wide(self): return self.p.evaluate("(w)=>Math.max(document.documentElement.scrollWidth, innerWidth) - w", self.w)
    def db(self): return json.loads(self.p.evaluate("localStorage.getItem('mockdb')||'{}'"))
    def close(self): self.b.close(); self.pw.stop(); self.srv.shutdown(); self.srv.server_close()
