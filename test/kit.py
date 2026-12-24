import base64, uuid, json, os, sys, datetime as dt
sys.path.insert(0, os.path.dirname(__file__))
from server import serve, PORT
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); MAU = os.path.join(HERE, "mau") + os.sep; SHOTS = os.path.join(HERE, "anh-chup"); os.makedirs(SHOTS, exist_ok=True)
URL = f"http://127.0.0.1:{PORT}/"
MOCK = open(os.path.join(os.path.dirname(__file__), "mock.js")).read() + "\n" + open(os.path.join(os.path.dirname(__file__), "ai.js")).read()
# Preact lặng lẽ bỏ qua thứ không phải phần tử giao diện ở lần vẽ đầu rồi hỏng ở lần sau, nên báo ngay từ lần đầu.
LIB = open(os.path.join(os.path.dirname(__file__), "..", "app", "vendor", "preact-htm.js"), encoding="utf-8").read(); K = "if(void 0!==_.constructor)return null"; assert LIB.count(K) == 1
LIB = LIB.replace(K, 'if(void 0!==_.constructor){console.error("Vẽ thứ không phải phần tử giao diện: "+(typeof _=="function"?_.name:JSON.stringify(Object.keys(_)))+" trong <"+(_.__&&_.__.type&&(_.__.type.name||_.__.type))+">");return null}')
class Kit:
    def __init__(self, w=1366, h=860, claude=True, mobile=False, clock=None):
        self.w = w
        self.srv = serve(); self.pw = sync_playwright().start(); self.b = self.pw.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-sandbox"])
        self.ctx = self.b.new_context(viewport={"width": w, "height": h}, locale="vi-VN", timezone_id="Asia/Ho_Chi_Minh", has_touch=mobile, is_mobile=mobile, device_scale_factor=1)
        self.p = self.ctx.new_page(); self.err = []; self.blobs = {}; self.dl = {}
        self.ctx.route("**/vendor/preact-htm.js", lambda r: r.fulfill(body=LIB, content_type="text/javascript"))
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
        self.clocked = bool(clock)
        if clock: self.p.clock.install(time=clock)
    def go(self, h=""): self.p.goto(URL + ("#" + h if h else "")); self.p.wait_for_timeout(500)
    def nav(self, h): self.p.evaluate(f"location.hash='{h}'"); self.p.wait_for_timeout(350)
    def shot(self, n, full=False): self.p.screenshot(path=os.path.join(SHOTS, n + ".png"), full_page=full)
    def wide(self): return self.p.evaluate("(w)=>Math.max(document.documentElement.scrollWidth, innerWidth) - w", self.w)
    def db(self): return json.loads(self.p.evaluate("localStorage.getItem('mockdb')||'{}'"))
    def close(self): self.b.close(); self.pw.stop(); self.srv.shutdown(); self.srv.server_close()

SEED = """async () => { const { demoData } = await import('./js/demo.js'); const d = demoData(), o = {}; for (const [n, r] of Object.entries(d)) for (const [id, v] of Object.entries(r)) { const y = JSON.parse(JSON.stringify(v)); delete y.id; o[`data/users/u_test1/os/${n}/${id}`] = y; } localStorage.setItem('mockdb', JSON.stringify(o)); }"""
NOW = dt.datetime(2026, 12, 23, 16, 0) # Thứ Tư, trước giờ tự học buổi tối
class App: # app đã có dữ liệu mẫu ghi vào kho như dữ liệu thật, đồng hồ đứng ở NOW
    errs = []
    def __init__(s, seed=True, clock=NOW, **a):
        s.k = Kit(clock=clock, **a); s.p = s.k.p; s.k.go(); s.w(400)
        if seed: s.p.evaluate(SEED); s.p.reload(); s.w(900)
    def w(s, ms=300): s.p.clock.run_for(ms) if s.k.clocked else None; s.p.wait_for_timeout(min(ms, 400))
    def click(s, x, **a): s.p.click(x, **a); s.w()
    def rows(s, n): return {x.split("/")[-1]: v for x, v in s.k.db().items() if x.split("/")[-2] == n}
    def d(s, n): return s.p.locator("dialog").last.get_by_label(n, exact=True)
    def main(s): return s.p.inner_text("main")
    def nav(s, h): s.p.evaluate(f"location.hash='{h}'"); s.w(500)
    def ses(s): return sorted([x for m in s.rows("study_sessions").values() for x in m["items"].values()], key=lambda x: (x["date"], x["start"]))
    def js(s, code, arg=None): r = s.p.evaluate("async (arg) => { const d = await import('./js/data.js'), st = await import('./js/store.js'), pl = await import('./js/logic/planner.js'), u = await import('./js/util.js'); " + code + " }", arg); s.w(400); return r
    def to(s, when): s.p.clock.set_system_time(when) if hasattr(s.p.clock, "set_system_time") else None; s.w(400)
    def end(s): App.errs.extend(e for e in s.k.err if "readFail" not in e); s.k.close()
