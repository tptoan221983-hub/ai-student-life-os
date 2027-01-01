# Kiểm thử bản chạy ngoài Claude (GitHub Pages): kho trên thiết bị, mất mạng, khóa API riêng, sao lưu.
# Dùng: python3 test/own.py [tên phần...]  (luu, offline, nhac, ai, noi, xoa, cu, kiem)
import sys, os, json, threading, functools, http.server, datetime as dt
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); MAU = os.path.join(HERE, "mau"); PRE = "/ai-student-life-os/"
only = set(sys.argv[1:]); ok = 0; bad = []; errs = []; NEW = {"sw": None}
def t(n, c, i=""):
    global ok
    if c: ok += 1
    else: bad.append(n); print("  SAI:", n, str(i)[:600])
def part(n): return not only or n in only
class H(http.server.SimpleHTTPRequestHandler):  # đường dẫn và kiểu tệp như GitHub Pages
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2"}
    def log_message(s, *a): pass
    def translate_path(s, p): return super().translate_path(p[len(PRE) - 1:]) if p.startswith(PRE) else "/khong-co"
    def do_GET(s):
        if NEW["sw"] and s.path.split("?")[0].endswith("/sw.js"):
            b = NEW["sw"].encode(); s.send_response(200); s.send_header("Content-Type", "text/javascript"); s.send_header("Content-Length", str(len(b))); s.end_headers(); return s.wfile.write(b)
        return super().do_GET()
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8771), functools.partial(H, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8771" + PRE
pw = sync_playwright().start(); br = pw.chromium.launch(executable_path=os.environ.get("CHROME") or ("/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else None), args=["--no-sandbox"])
def ctx(sw="block", w=1366, h=860, **a):
    c = br.new_context(viewport={"width": w, "height": h}, locale="vi-VN", timezone_id="Asia/Ho_Chi_Minh", service_workers=sw, accept_downloads=True, **a); return c
def page(c, h=""):
    p = c.new_page(); p.set_default_timeout(9000); p.on("console", lambda m: m.type == "error" and errs.append(m.text + " @" + (m.location.get("url") or "")[-60:])); p.on("pageerror", lambda e: errs.append("PAGEERROR " + (e.stack or str(e))[:400])); p.goto(URL + "app/" + h); p.wait_for_selector(".welcome button, .app", timeout=15000); p.wait_for_timeout(500); return p
def until(p, js, ms=15000):  # wait_for_function cần eval, chính sách của trang chặn
    for _ in range(ms // 150):
        if p.evaluate(js): return True
        p.wait_for_timeout(150)
    raise TimeoutError(js)
def nav(p, h): p.evaluate(f"location.hash='{h}'"); p.wait_for_timeout(450)
def rows(p, n): return dict(p.evaluate("""(n) => new Promise((ok, no) => { const r = indexedDB.open('slos', 1); r.onerror = () => no(r.error); r.onsuccess = () => { const o = r.result.transaction('rows').objectStore('rows'), q = IDBKeyRange.bound([n], [n, []]), k = o.getAllKeys(q), v = o.getAll(q); v.onsuccess = () => { r.result.close(); ok(k.result.map((x, i) => [x[1], v.result[i]])); }; }; })""", n))
def start(p, name="An"):
    p.click("text=Bắt đầu với dữ liệu của tôi"); p.get_by_label("Bạn muốn được gọi là gì?").fill(name); p.click("dialog button:has-text('Bắt đầu')"); p.wait_for_selector(".app"); p.wait_for_timeout(400)
def course(p, name):
    nav(p, "courses"); p.click("text=Thêm môn"); p.get_by_label("Tên môn").fill(name); p.click("dialog button:has-text('Lưu')"); p.wait_for_timeout(400)

if part("luu"):
    c = ctx(); p = c.new_page(); p.goto(URL); p.wait_for_selector(".welcome", timeout=15000); t("trang gốc của kho dẫn vào app", p.url.endswith("/app/"), p.url); p.close()
    p = page(c); x = p.inner_text("body"); t("màn đầu nói rõ dữ liệu nằm ở đâu", "lưu ngay trong trình duyệt này" in x and "Khôi phục từ tệp" in x and "Claude" not in p.inner_text(".welcome"), x[:400])
    start(p); t("nhắc một lần về sao lưu", "Dữ liệu nằm trong trình duyệt này," in p.inner_text(".banner")); p.click("text=Đã hiểu"); course(p, "Cơ học kết cấu")
    nav(p, "documents"); p.set_input_files("input[type=file]", MAU + "/De cuong Co hoc ket cau.pdf"); p.wait_for_selector("dialog >> text=AI đọc tài liệu", timeout=15000); p.keyboard.press("Escape"); did = next(iter(rows(p, "documents")))
    p.reload(); p.wait_for_selector(".app"); p.wait_for_timeout(600); t("tải lại trang vẫn còn dữ liệu", len(rows(p, "courses")) == 1 and len(rows(p, "documents")) == 1 and not p.locator("text=Đã hiểu").count())
    nav(p, f"doc-{did}-2"); p.wait_for_timeout(1500); n = p.evaluate("(()=>{const c=document.querySelector('.dv canvas');if(!c)return 0;const x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<x.length;i+=4)if(x[i]<128&&x[i+3])n++;return n})()"); t("mở lại được trang gốc của tệp", n > 500, n)
    q = page(c, "#courses"); course(q, "Sức bền vật liệu"); nav(p, "courses"); t("hai thẻ trình duyệt thấy cùng dữ liệu", "Sức bền vật liệu" in p.inner_text("main"), p.inner_text("main")[:200]); q.close()
    nav(p, "prefs"); x = p.inner_text("main"); t("tùy chỉnh đúng với bản ngoài Claude", "Khóa Claude API" in x and "Gửi sang Google Calendar" not in x and "Lưu trong trình duyệt này, không đồng bộ" in x and "Editor" not in x, x[-1500:])
    nav(p, "documents"); p.wait_for_timeout(400); t("báo dung lượng thật", "1 tệp" in p.inner_text("main"), p.inner_text("main")[-300:])
    nav(p, "prefs")
    with p.expect_download() as d: p.click("button:has-text('Xuất toàn bộ')")
    bk = open(d.value.path(), encoding="utf8").read(); j = json.loads(bk); t("bản sao lưu đủ", len(j["data"]["courses"]) == 2 and len(j["data"]["documents"]) == 1); c.close()
    c = ctx(w=390, h=844, has_touch=True, is_mobile=True); p = page(c); p.set_input_files("input[type=file]", files=[{"name": "bk.json", "mimeType": "application/json", "buffer": bk.encode()}]); p.click("dialog button:has-text('Khôi phục')"); p.wait_for_selector(".app"); p.wait_for_timeout(500); nav(p, "courses")
    t("khôi phục trên máy khác ngay từ màn đầu", "Cơ học kết cấu" in p.inner_text("main")); nav(p, f"doc-{did}-1"); p.wait_for_timeout(900); t("nói rõ tệp gốc không nằm trong bản sao lưu", "không nằm trong bản sao lưu" in p.inner_text("main"), p.inner_text("main")[:400])
    t("điện thoại không tràn ngang", p.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0); c.close()

if part("offline"):
    c = ctx("allow"); p = page(c); start(p); course(p, "Giải tích 1"); p.evaluate("navigator.serviceWorker.ready.then(()=>1)"); p.wait_for_timeout(1500); p.reload(); p.wait_for_selector(".app"); p.wait_for_timeout(500)
    t("có đủ thông tin để cài", p.evaluate("(async()=>{const m=await (await fetch(document.querySelector('link[rel=manifest]').href)).json();const i=await Promise.all(m.icons.map(x=>fetch(x.src).then(r=>r.ok)));return m.display==='standalone'&&i.every(Boolean)&&!!navigator.serviceWorker.controller})()"))
    srv_up = H.do_GET; H.do_GET = lambda s: s.send_error(503)  # máy chủ biến mất
    c.set_offline(True); p.reload(); p.wait_for_selector(".app"); p.wait_for_timeout(500); nav(p, "courses"); t("mất mạng vẫn mở được app", "Giải tích 1" in p.inner_text("main"))
    nav(p, "documents"); p.set_input_files("input[type=file]", [MAU + "/De cuong Co hoc ket cau.pdf", MAU + "/Bai giang.docx"]); until(p, "document.querySelectorAll('main .lst li').length>=2"); t("mất mạng vẫn đọc được PDF và Word", len(rows(p, "documents")) == 2)
    while p.locator("dialog[open]").count(): p.keyboard.press("Escape"); p.wait_for_timeout(200)
    c.set_offline(False); H.do_GET = srv_up; s = open(ROOT + "/app/sw.js", encoding="utf8").read(); NEW["sw"] = s.replace('const V = "slos-', 'const V = "slos-moi'); p.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())"); p.wait_for_selector("text=App có bản mới", timeout=20000); p.click("button:has-text('Cập nhật')"); p.wait_for_timeout(2500); p.wait_for_selector(".app")
    t("bấm cập nhật thì sang bản mới", p.evaluate("caches.keys()")[0].startswith("slos-moi") and len(p.evaluate("caches.keys()")) == 1, p.evaluate("caches.keys()")); nav(p, "courses"); t("cập nhật xong còn nguyên dữ liệu", "Giải tích 1" in p.inner_text("main")); NEW["sw"] = None; c.close()

if part("nhac"): # thông báo của trình duyệt: xin quyền khi bấm, chỉ báo khi trang bị che, bấm vào thì mở đúng trang
    c = ctx("allow"); p = page(c); start(p); p.evaluate("navigator.serviceWorker.ready.then(()=>1)"); p.wait_for_timeout(1200); p.reload(); p.wait_for_selector(".app"); p.wait_for_timeout(400); nav(p, "prefs"); b = p.inner_text("main"); t("chưa cho phép: có nút bật, chưa tự xin", "Bật thông báo trên máy này" in b or "đang chặn thông báo" in b, b[:200])
    c.grant_permissions(["notifications"], origin="http://127.0.0.1:8771"); p.reload(); p.wait_for_selector(".app"); p.wait_for_timeout(400); nav(p, "prefs"); t("đã cho phép: có nút gửi thử", "Gửi thử một thông báo" in p.inner_text("main")); L = "navigator.serviceWorker.getRegistration().then(r=>r.getNotifications()).then(x=>x.map(n=>[n.title,n.body,n.tag,n.data.to]))"
    p.click("button:has-text('Gửi thử một thông báo')"); p.wait_for_timeout(500); x = p.evaluate(L); t("gửi thử hiện ngoài trang", x and x[0][0] == "AI Student Life OS", x); p.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.getNotifications()).then(x=>x.forEach(n=>n.close()))")
    J = "async (h) => { Object.defineProperty(document, 'visibilityState', { value: h ? 'hidden' : 'visible', configurable: true }); const d = await import('./js/data.js'); return d.pushNoti({ title: 'Buổi học bắt đầu', body: 'Giải tích 1, 19:00', key: 'thu' + h, to: 'timetable' }); }"
    t("đang nhìn trang thì không báo hai lần", p.evaluate(J, False) is False and p.evaluate(L) == [], p.evaluate(L)); t("trang bị che thì báo", p.evaluate(J, True) is True and p.evaluate(L)[0][:2] == ["Buổi học bắt đầu", "Giải tích 1, 19:00"], p.evaluate(L))
    w = c.service_workers[0]; w.evaluate("self.registration.getNotifications().then(([n]) => self.dispatchEvent(new NotificationEvent('notificationclick', { notification: n })))"); p.wait_for_timeout(700); t("bấm thông báo mở đúng trang", p.evaluate("location.hash") == "#timetable" and "Thời khóa biểu" in p.inner_text(".bar"), p.evaluate("location.hash"))
    # nhiều lời nhắc cùng lúc chỉ thành một
    p.evaluate("""async () => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); const d = await import('./js/data.js'); for (const f of d.onNoti) for (let i = 0; i < 6; i++) f({ type: 'deadline', key: 'g' + i, title: 'Việc ' + i, body: '', to: 'tasks' }); }"""); p.wait_for_timeout(900); x = p.evaluate(L); t("sáu lời nhắc cùng lúc gộp thành một", len(x) == 1 and x[0][0] == "6 nhắc nhở mới", x); t("trong trang cũng chỉ một dòng", p.locator(".toast").count() == 1, p.locator(".toasts").inner_text()); c.close()

if part("ai"):
    c = ctx(); p = page(c); sent = []; how = {"status": 200, "err": None, "mid": None}
    def api(r):
        if r.request.method == "OPTIONS": return r.fulfill(status=200, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
        q = r.request.post_data_json; sent.append((dict(r.request.headers), q)); H_ = {"access-control-allow-origin": "*"}
        if how["status"] != 200: return r.fulfill(status=how["status"], headers=H_, content_type="application/json", body=json.dumps({"type": "error", "error": how["err"]}))
        ms = q["messages"]; tx = "\n".join(m["role"] + ": " + (m["content"] if isinstance(m["content"], str) else m["content"][-1]["text"]) for m in ms); a = "được" if "Trả lời đúng một chữ" in tx else ANS(tx)
        ev = [("message_start", {"type": "message_start", "message": {"id": "m"}}), ("content_block_start", {"type": "content_block_start", "index": 0, "content_block": {"type": "text", "text": ""}}), ("ping", {"type": "ping"})] + [("content_block_delta", {"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": a[i:i + 40]}}) for i in range(0, len(a), 40)]
        ev += [("error", {"type": "error", "error": how["mid"]})] if how["mid"] else [("message_delta", {"type": "message_delta", "delta": {"stop_reason": "end_turn"}}), ("message_stop", {"type": "message_stop"})]
        r.fulfill(status=200, headers=H_, content_type="text/event-stream", body="".join(f"event: {k}\ndata: {json.dumps(v, ensure_ascii=False)}\n\n" for k, v in ev))
    # Câu trả lời soạn sẵn dùng chung với các bộ khác, tính trước cho từng loại lời nhắc.
    import re as _re
    node = __import__("subprocess")
    def ANS(tx):
        r = node.run(["node", "-e", "const w=globalThis.window=globalThis;const fs=require('fs');eval(fs.readFileSync(process.argv[1],'utf8'));process.stdout.write(String(w.__ai(fs.readFileSync(0,'utf8'),{})))", HERE + "/ai.js"], input=tx, capture_output=True, text=True); return r.stdout
    c.route("https://api.anthropic.com/**", api); start(p); course(p, "Cơ học kết cấu"); cid = next(iter(rows(p, "courses")))
    ask = lambda q: (p.fill(".ask textarea", q), p.wait_for_timeout(100), p.locator(".ask button").last.click(), p.wait_for_timeout(900))
    nav(p, f"course-{cid}-tutor"); ask("Phản lực là gì?"); t("chưa có khóa thì chỉ chỗ thêm khóa", "cần khóa Claude API riêng" in p.inner_text(".toasts") and not sent, p.inner_text(".toasts"))
    nav(p, "prefs"); k = p.get_by_label("Khóa Claude API"); k.fill("abc"); p.click("text=Lưu và thử"); p.wait_for_timeout(200); t("chuỗi không phải khóa bị từ chối tại chỗ", "bắt đầu bằng sk-ant-" in p.inner_text(".toasts") and not sent)
    how.update(status=401, err={"type": "authentication_error", "message": "invalid x-api-key"}); KEY = "sk-ant-" + "thu" * 12; k.fill(KEY); p.click("text=Lưu và thử"); p.wait_for_timeout(700); t("khóa sai không được giữ lại", "không đúng" in p.inner_text(".toasts") and not p.evaluate("localStorage.getItem('slos:key')"), p.inner_text(".toasts"))
    how.update(status=200, err=None); k.fill(KEY); p.click("text=Lưu và thử"); p.wait_for_timeout(1200); h, q = sent[-1]; t("khóa đúng thì bật AI", "AI đã bật" in p.inner_text(".toasts") and h["x-api-key"] == KEY and h["anthropic-dangerous-direct-browser-access"] == "true" and q["model"] == "claude-haiku-5-5" and p.locator("text=Đổi khóa").count() == 1, (h, q))
    nav(p, f"course-{cid}-tutor"); ask("Phản lực là gì?"); until(p, "!!document.querySelector('.log')?.innerText.includes('cân bằng lực')", 9000); t("Tutor trả lời qua khóa riêng", sent[-1][1]["model"] == "claude-sonnet-5-6" and sent[-1][1]["stream"] is True)
    nav(p, "documents"); p.set_input_files("input[type=file]", MAU + "/De cuong Co hoc ket cau.pdf"); p.wait_for_selector("dialog >> text=AI đọc tài liệu", timeout=15000); p.click("dialog button:has-text('Bắt đầu đọc')"); p.wait_for_selector("text=Duyệt và lưu", timeout=20000); p.click("text=Duyệt và lưu"); p.wait_for_selector("dialog >> text=Lập kế hoạch", timeout=20000); t("AI đọc đề cương thành chương", len(rows(p, "course_topics")) > 0); p.keyboard.press("Escape"); p.wait_for_timeout(300)
    nav(p, "timetable"); p.click("text=Nhập từ ảnh, PDF"); p.set_input_files("dialog input[type=file]", MAU + "/anh.png"); p.click("dialog button:has-text('Đọc lịch')"); p.wait_for_selector("dialog .lst, dialog table, dialog input[data-when]", timeout=15000); im = sent[-1][1]["messages"][-1]["content"][0]; t("ảnh gửi đi đúng dạng", im["type"] == "image" and im["source"]["media_type"] == "image/jpeg" and len(im["source"]["data"]) > 1000, str(im)[:200]); p.keyboard.press("Escape"); p.wait_for_timeout(300)
    while p.locator("dialog[open]").count(): (p.locator("dialog button:has-text('Bỏ')").last.click() if p.locator("text=Bỏ nội dung đang nhập?").count() else p.keyboard.press("Escape")); p.wait_for_timeout(250)
    for st, er, want in ((400, {"type": "invalid_request_error", "message": "Your credit balance is too low to access the Anthropic API."}, "hết tiền"), (429, {"type": "rate_limit_error", "message": "x"}, "giới hạn"), (529, {"type": "overloaded_error", "message": "Overloaded"}, "gián đoạn")):
        how.update(status=st, err=er); nav(p, f"course-{cid}-tutor"); ask(f"Thử lỗi {st}"); t(f"lỗi {st} báo bằng tiếng Việt", want in p.inner_text(".toasts"), p.inner_text(".toasts")); p.wait_for_timeout(200)
    how.update(status=200, err=None, mid={"type": "overloaded_error", "message": "Overloaded"}); ask("Đứt giữa chừng"); t("đứt giữa chừng giữ phần đã viết", "cân bằng lực" in p.locator(".log .msg").last.inner_text() and "gián đoạn" in p.inner_text(".toasts"), p.locator(".log .msg").last.inner_text()[:200]); how["mid"] = None
    nav(p, "prefs")
    with p.expect_download() as d: p.click("button:has-text('Xuất toàn bộ')")
    t("bản sao lưu không chứa khóa", KEY not in open(d.value.path(), encoding="utf8").read())
    nav(p, "oral"); p.click("main .seg button:has-text('Chủ đề khác')"); p.get_by_label("Chủ đề", exact=True).fill("Quy luật lượng và chất"); p.click("main button:has-text('Bắt đầu hỏi')"); p.wait_for_selector(".ora", timeout=9000); p.wait_for_timeout(300); x = p.inner_text(".ora"); t("vấn đáp bằng khóa riêng: AI soạn câu hỏi", "Câu 1/5" in x and 'về "Quy luật lượng và chất"' in sent[-1][1]["messages"][0]["content"], x[:300]); p.get_by_label("Câu trả lời", exact=True).fill("ý nhất và ý hai"); p.get_by_label("Câu trả lời", exact=True).press("Enter"); p.wait_for_timeout(900); t("vấn đáp bằng khóa riêng: AI chấm", "Câu 2/5" in p.inner_text(".ora") and "Đúng rồi, đủ cả hai ý." in p.inner_text(".ora"), p.inner_text(".ora")[:400]); nav(p, "prefs"); p.wait_for_timeout(300)
    t("trang không gửi được dữ liệu ra nơi khác", p.evaluate("fetch('https://example.com/?x=1').then(()=>'lọt',(e)=>'chặn')") == "chặn"); errs[:] = [e for e in errs if "example.com" not in e and "status of 4" not in e and "status of 5" not in e]
    p.click("text=Xóa khóa"); p.wait_for_timeout(200); t("xóa được khóa", not p.evaluate("localStorage.getItem('slos:key')")); c.close()

# Giọng đọc và nhận giọng nói của trình duyệt, dùng ở bản chạy ngoài Claude. __tai.noi là các câu sẽ nói, __tai.loi là lỗi muốn thử.
MIENG = """(() => { window.__doc = []; window.__tai = { noi: [], loi: null, mo: 0 }; let q = [], on = null; const V = [{ name: "Linh", lang: "vi-VN", localService: true }, { name: "Samantha", lang: "en-US", localService: true }];
  const run = () => { if (on || !q.length) return; const u = (on = q.shift()); setTimeout(() => { if (on !== u) return; u.onstart?.({}); setTimeout(() => { if (on !== u) return; on = null; u.onend?.({}); run(); }, 25); }, 5); };
  Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { getVoices: () => V, addEventListener() {}, get speaking() { return !!on; }, get pending() { return q.length > 0; }, speak(u) { if (u.text.trim()) __doc.push([u.text, u.lang]); q.push(u); run(); }, cancel() { const x = [on, ...q].filter(Boolean); on = null; q = []; x.forEach((u) => u.onerror?.({ error: "canceled" })); }, pause() {}, resume() {} } });
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } }; const R = (x, f) => Object.assign([{ transcript: x }], { isFinal: f });
  window.SpeechRecognition = undefined; window.webkitSpeechRecognition = class { start() { if (this._on) throw new Error("đang nghe"); const T = __tai; T.mo++; T.lang = this.lang; T.lien = this.continuous; this._on = true; setTimeout(() => { if (!this._on) return; if (T.loi) { this._on = false; this.onerror?.({ error: T.loi }); this.onend?.({}); return; } this.onstart?.({}); this.noi(); }, 5); }
    noi() { const x = __tai.noi.shift(); if (!x) return; this.onresult?.({ resultIndex: 0, results: [R(x.split(" ")[0], false)] }); setTimeout(() => { if (!this._on) return; this.onresult?.({ resultIndex: 0, results: [R(x, true)] }); if (this.continuous) this.noi(); else { this._on = false; this.onend?.({}); } }, 20); }
    stop() { setTimeout(() => { if (!this._on) return; this._on = false; this.onend?.({}); }, 8); } abort() { this.stop(); } }; })();"""
if part("noi"): # vấn đáp bằng giọng và micro của trình duyệt, không cần khóa AI
    for ten, a in (("máy tính", dict()), ("Android", dict(w=412, h=915, is_mobile=True, has_touch=True, user_agent="Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36"))):
        c = ctx(**a); c.add_init_script(MIENG); p = page(c); start(p); course(p, "Vật lý"); cid = list(rows(p, "courses"))[0]
        p.evaluate("""async (cid) => { const s = await import('./js/store.js'); await s.put('flashcards', { courseId: cid, topicId: null, title: 'Động học', at: 1, cards: [{ id: 'k1', q: 'Quán tính là gì?', a: 'Tính chất giữ nguyên vận tốc', src: null, s: null }, { id: 'k2', q: 'Đơn vị của lực?', a: 'Niutơn', src: null, s: null }] }); }""", cid)
        nav(p, "oral"); p.wait_for_timeout(300); x = p.inner_text("main"); t(f"{ten}: thấy giọng của máy và micro, nói rõ tiếng nói đi đâu", "Giọng của máy (Linh)" in x and "gửi lời bạn nói tới máy chủ của hãng" in x, x[-500:]); t(f"{ten}: chưa có khóa AI thì nói rõ, vẫn dùng được thẻ nhớ", "cần khóa Claude API riêng" in x, x[:900]); p.click("main .seg button:has-text('Thẻ nhớ')"); p.click("main button:has-text('Bắt đầu hỏi')"); p.wait_for_timeout(500)
        t(f"{ten}: máy đọc câu hỏi tiếng Việt", p.evaluate("__doc.at(-1)[0].startsWith('Câu 1. ') && __doc.at(-1)[1] === 'vi-VN'"), p.evaluate("__doc")); p.evaluate("__tai.noi = ['em nghĩ là', 'giữ nguyên vận tốc']"); p.click(".omic"); p.wait_for_timeout(250); t(f"{ten}: nghe đủ hai câu, không lặp chữ", p.get_by_label("Câu trả lời", exact=True).input_value() == "em nghĩ là giữ nguyên vận tốc" and p.evaluate("__tai.lang") == "vi-VN" and p.evaluate("__tai.lien") == (ten == "máy tính"), (p.get_by_label("Câu trả lời", exact=True).input_value(), p.evaluate("__tai")))
        p.click(".omic"); p.wait_for_timeout(300); x = p.inner_text(".ora"); t(f"{ten}: nói xong thì hiện đáp án để tự chấm", "em nghĩ là giữ nguyên vận tốc" in x and "Đáp án" in x and "bạn trả lời thế nào?" in x, x); t(f"{ten}: đọc đáp án", p.evaluate("__doc.at(-1)[0].startsWith('Đáp án: ')"), p.evaluate("__doc.at(-1)")); p.click(".rate button >> nth=0"); p.wait_for_timeout(200)
        p.evaluate("__tai.loi = 'not-allowed'"); p.click(".omic"); p.wait_for_timeout(200); t(f"{ten}: bị chặn micro thì báo, vẫn ở câu 2", "Micro đang bị chặn" in p.inner_text(".toasts") and "Câu 2/2" in p.inner_text(".ora"), p.inner_text(".toasts")); p.evaluate("__tai.loi = 'language-not-supported'"); p.click(".omic"); p.wait_for_timeout(200); t(f"{ten}: máy không nhận tiếng Việt thì cất nút micro, vẫn gõ được", p.locator(".omic").count() == 0 and "chưa nhận giọng nói tiếng Việt" in p.inner_text(".toasts")); p.get_by_label("Câu trả lời", exact=True).fill("N"); p.get_by_label("Câu trả lời", exact=True).press("Enter"); p.wait_for_timeout(200); p.click(".rate button >> nth=2"); p.wait_for_timeout(200); p.click("a:has-text('Xem kết quả')"); p.wait_for_timeout(500)
        b = [i for m in rows(p, "oral_sessions").values() for i in m["items"]]; t(f"{ten}: lưu trong máy này", len(b) == 1 and (b[0]["n"], b[0]["ok"], b[0]["no"]) == (2, 1, 1) and len(rows(p, "oral_answers")) == 1, b); p.reload(); p.wait_for_timeout(900); t(f"{ten}: tải lại vẫn xem được kết quả", "1/2" in p.inner_text("main") and "em nghĩ là giữ nguyên vận tốc" in p.inner_text("main"), p.inner_text("main")[:300]); c.close()

if part("xoa"):
    c = ctx(); p = page(c); start(p); course(p, "Vật lý"); nav(p, "documents"); p.set_input_files("input[type=file]", MAU + "/De cuong Co hoc ket cau.pdf"); p.wait_for_selector("dialog >> text=AI đọc tài liệu", timeout=15000); p.keyboard.press("Escape"); p.evaluate("localStorage.setItem('slos:key','sk-ant-x')"); nav(p, "prefs"); p.click("text=Xóa toàn bộ dữ liệu"); p.get_by_label("Gõ XÓA HẾT để xác nhận").fill("XÓA HẾT"); p.click("dialog button:has-text('Xóa hết')"); p.wait_for_selector(".welcome", timeout=15000); p.wait_for_timeout(500)
    n = p.evaluate("new Promise(ok=>{const r=indexedDB.open('slos',1);r.onsuccess=()=>{const t=r.result.transaction(['rows','files']),a=t.objectStore('rows').getAllKeys(),b=t.objectStore('files').count();t.oncomplete=()=>ok([a.result,b.result])}})"); t("xóa hết cả bản ghi, tệp gốc và khóa", all(k[0] in ("notifications", "settings") for k in n[0]) and n[1] == 0 and not p.evaluate("localStorage.getItem('slos:key')"), n); c.close()

if part("cu"):
    c = ctx(); c.add_init_script("if(!sessionStorage.x){sessionStorage.x=1;localStorage.setItem('slos:v1',JSON.stringify({settings:{main:{onboarded:true}},semesters:{s1:{name:'HK cũ',order:1}},profile:{main:{name:'Cũ',semesterId:'s1'}},courses:{c1:{name:'Môn lưu kiểu cũ',semesterId:'s1',credits:3,comps:[],status:'active',color:0,createdAt:1}}}))}"); p = page(c, "#courses"); t("dữ liệu kiểu cũ được chuyển sang", "Môn lưu kiểu cũ" in p.inner_text("main") and p.evaluate("localStorage.getItem('slos:v1')") is None, p.inner_text("body")[:200]); c.close()
    c = ctx(); c.add_init_script("indexedDB.open=()=>{const r={};setTimeout(()=>{r.error=new DOMException('x','SecurityError');r.onerror?.()});return r}"); p = page(c); t("trình duyệt chặn kho thì cảnh báo, app vẫn chạy", "không cho lưu lâu dài" in p.inner_text("body"), p.inner_text("body")[:300]); start(p); t("vẫn dùng tạm được", p.locator(".app").count() == 1 and "không cho lưu lâu dài" in p.inner_text(".banner")); c.close()
if part("kiem"):
    for w, h, m in ((375, 812, True), (1366, 860, False)):
        c = ctx(w=w, h=h, is_mobile=m, has_touch=m); p = page(c); start(p); nav(p, "check"); p.click("text=Chỉ thử app, không gọi AI")
        for _ in range(60):
            p.wait_for_timeout(500)
            if p.locator("text=Xong.").count(): break
        x = p.inner_text("main"); t(f"trang tự kiểm tra đạt hết ở bề rộng {w}", "lỗi 0" in x and "21 hộp thoại hiện đủ" in x and len(rows(p, "courses")) == 0, x[-900:]); c.close()
br.close(); pw.stop(); srv.shutdown()
print(f"ĐẠT {ok}, SAI {len(bad)}", bad); print("Lỗi console:", [e for e in errs if "favicon" not in e][:8])
