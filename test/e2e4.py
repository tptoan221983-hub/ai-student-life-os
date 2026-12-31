# Kiểm thử các lỗi tìm được khi rà soát: hai máy, điện thoại, hộp thoại, hoàn tác, đồng hồ, tệp quét.
import sys, json, os, datetime as dt; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, URL
MAU = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mau")
only = set(sys.argv[1:]); ok = 0; bad = []; errs = []
def t(name, cond, info=""):
    global ok
    if cond: ok += 1
    else: bad.append(name); print("  SAI:", name, str(info)[:500])
def part(n): return not only or n in only
SEED = """async () => { const { demoData } = await import('./js/demo.js'); const d = demoData(), o = {}; for (const [n, r] of Object.entries(d)) for (const [id, v] of Object.entries(r)) { const y = JSON.parse(JSON.stringify(v)); delete y.id; o[`data/users/u_test1/os/${n}/${id}`] = y; } localStorage.setItem('mockdb', JSON.stringify(o)); }"""
class App:
    def __init__(s, seed=True, **a):
        s.k = Kit(**a); s.p = s.k.p; s.k.go(); s.p.wait_for_timeout(400)
        if seed: s.p.evaluate(SEED); s.p.reload(); s.w(900)
    def w(s, ms=300): s.p.wait_for_timeout(ms)
    def click(s, x, **a): s.p.click(x, **a); s.w()
    def rows(s, n): return {x.split("/")[-1]: v for x, v in s.k.db().items() if x.split("/")[-2] == n}
    def main(s): return s.p.inner_text("main")
    def nav(s, h): s.k.nav(h); s.w(250)
    def end(s): errs.extend(e for e in s.k.err if "readFail" not in e); s.k.close()
T = dt.date.today()

if part("two"):
    a = App(); p, k, w = a.p, a.k, a.w; q = k.ctx.new_page(); q.set_default_timeout(8000); q.goto(URL + "#tasks"); q.wait_for_timeout(900); tid = next(i for i, x in a.rows("tasks").items() if x["status"] == "todo"); q.evaluate("__mock.frozen = true")
    p.evaluate("""async (id) => { const s = await import('./js/store.js'); await s.patch('tasks', id, { due: '2027-01-15', title: 'Tên sửa ở máy tính' }); await s.mutate('pomodoro_sessions', '2026-12', (d) => ({ items: [...(d?.items || []), { id: 'pc', date: '2026-12-01', at: 1, min: 33 }] })); }""", tid)
    q.evaluate("""async (id) => { const s = await import('./js/store.js'); await s.patch('tasks', id, { status: 'doing' }); await s.mutate('pomodoro_sessions', '2026-12', (d) => ({ items: [...(d?.items || []), { id: 'dt', date: '2026-12-02', at: 1, min: 44 }] })); await s.settled(); }""", tid)
    x = a.rows("tasks")[tid]; t("điện thoại cũ không đè hạn sửa ở máy tính", x["due"] == "2027-01-15" and x["title"] == "Tên sửa ở máy tính" and x["status"] == "doing", x); L = [i["id"] for i in a.rows("pomodoro_sessions")["2026-12"]["items"]]; t("giờ học của hai máy đều còn", "pc" in L and "dt" in L, L[-4:])
    q.evaluate("__mock.wake()"); q.wait_for_timeout(300); t("điện thoại hiện bản đã gộp", "Tên sửa ở máy tính" in q.inner_text("main")); cid = "dstt"
    p.evaluate("location.hash='course-dstt-tutor'"); w(500); q.evaluate("location.hash='course-dstt-tutor'"); q.wait_for_timeout(500)
    for pg, m in ((p, "Câu hỏi từ máy tính"), (q, "Câu hỏi từ điện thoại"), (p, "Câu thứ ba")): pg.get_by_label("Hỏi Tutor").fill(m); pg.keyboard.press("Enter"); pg.wait_for_timeout(900)
    ts = [x["content"] for x in a.rows("chats").get(cid, {}).get("turns", []) if x["role"] == "user"]; t("hội thoại hai máy không xóa lượt của nhau", ts[-3:] == ["Câu hỏi từ máy tính", "Câu hỏi từ điện thoại", "Câu thứ ba"], ts); q.close(); a.end()

if part("net"):
    a = App(); p, k, w = a.p, a.k, a.w; k.ctx.add_init_script("window.__mock && (__mock.readFail = sessionStorage.getItem('rf'))"); p.evaluate("sessionStorage.setItem('rf','unavailable')"); p.reload(); p.wait_for_selector("text=Chưa đọc được dữ liệu của bạn", timeout=20000)
    t("đọc lỗi thì báo, không hiện màn hình chào", "Chưa đọc được dữ liệu của bạn" in p.inner_text("body") and "Bắt đầu với dữ liệu của tôi" not in p.inner_text("body"), p.inner_text("body")[:300]); p.evaluate("sessionStorage.removeItem('rf'); __mock.readFail = null"); a.click("text=Thử lại"); w(500); t("thử lại thì có dữ liệu", "Chưa đọc được" not in p.inner_text("body") and len(a.main()) > 300, a.main()[:200])
    a.nav("tasks"); p.evaluate("__mock.fail = 'unavailable'"); p.locator("main .lst .st").first.click(); p.wait_for_selector("text=thay đổi chưa lưu", timeout=20000); a.click("text=thay đổi chưa lưu"); p.wait_for_selector("text=/Vẫn còn \\d+ thay đổi chưa lưu/", timeout=20000); t("bấm thử lại mà chưa được thì nói lý do", "Không kết nối được" in p.inner_text(".toasts"), p.inner_text(".toasts")); p.evaluate("__mock.fail = null; dispatchEvent(new Event('online'))"); w(900); t("có mạng lại thì tự lưu", p.locator("text=thay đổi chưa lưu, thử lại").count() == 0)
    p.evaluate("localStorage.setItem('slos:v1', JSON.stringify({ tasks: { tam1: { title: 'Việc nhập lúc mất kết nối', status: 'todo', due: '2027-02-01', type: 'hw', pri: 2, docs: [], members: [] } } }))"); p.reload(); w(900); t("nhắc dữ liệu tạm còn trong trình duyệt", "1 mục nhập lúc chưa kết nối" in p.inner_text("body").replace("\n", " "), p.inner_text("body")[:400]); a.click("text=Chuyển vào tài khoản"); w(500); t("chuyển vào tài khoản", "tam1" in a.rows("tasks") and p.evaluate("localStorage.getItem('slos:v1')") is None and "nhập lúc chưa kết nối" not in p.inner_text("body")); a.end()

if part("form"):
    a = App(); p, k, w = a.p, a.k, a.w; a.nav("courses"); n = len(a.rows("semesters")); a.click("text=Thêm học kỳ"); p.get_by_label("Tên học kỳ").fill("Học kỳ thử"); p.evaluate("() => { const b = document.querySelector('dialog button[type=submit]'); b.click(); b.click(); b.click(); }"); w(700); t("bấm Lưu ba lần chỉ tạo một học kỳ", len(a.rows("semesters")) == n + 1, len(a.rows("semesters")) - n)
    a.nav("tasks"); p.get_by_role("button", name="Thêm việc").last.click(); w(); p.mouse.click(20, 20); w(); t("chạm ra ngoài khi chưa gõ: đóng luôn", p.locator("dialog").count() == 0)
    p.get_by_role("button", name="Thêm việc").last.click(); w(); p.get_by_label("Tên việc").fill("Bài đang gõ dở"); p.mouse.click(20, 20); w(); t("chạm ra ngoài khi đang gõ: hỏi trước", p.locator("text=Bỏ nội dung đang nhập?").count() == 1); p.locator("dialog").last.get_by_text("Hủy").click(); w(); t("chữ đang gõ còn nguyên", p.get_by_label("Tên việc").input_value() == "Bài đang gõ dở"); p.keyboard.press("Escape"); w(); t("Esc cũng hỏi", p.locator("text=Bỏ nội dung đang nhập?").count() == 1); p.locator("dialog").last.locator("button[type=submit]").click(); w(); t("đồng ý bỏ thì đóng", p.locator("dialog").count() == 0)
    p.get_by_role("button", name="Thêm việc").last.click(); w(); p.get_by_label("Tên việc").fill("Ước lượng âm"); p.get_by_label("Ước lượng (phút)").fill("-90"); a.click("dialog button[type=submit]"); w(300); t("ước lượng âm về 0", next(x for x in a.rows("tasks").values() if x["title"] == "Ước lượng âm")["est"] == 0)
    a.nav("timetable"); a.click("text=Nhập từ ảnh, PDF"); p.evaluate("document.querySelector('dialog input[type=file]').dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true }))"); w(); t("hủy chọn tệp không làm đóng hộp thoại", p.locator("dialog").count() == 1); p.keyboard.press("Escape"); w()
    a.click("text=Tôi bận"); p.get_by_label("Nói với app bạn bận lúc nào").fill("Ngày mai tôi bận từ 18h đến 20h"); a.click("dialog >> text=Xem lịch mới"); w(300); p.locator("dialog").get_by_label("Đến", exact=True).first.fill("17:00"); w(); t("khung bận ngược giờ được báo", "Giờ kết thúc phải sau giờ bắt đầu" in p.inner_text("dialog")); p.keyboard.press("Escape"); w(); p.locator("dialog").last.locator("button[type=submit]").click() if p.locator("text=Bỏ nội dung đang nhập?").count() else None; a.end()

if part("undo"):
    a = App(); p, k, w = a.p, a.k, a.w; S = [s for x in a.rows("study_sessions").values() for s in x["items"].values()]; s = next(s for s in S if s["kind"] == "learn" and s["status"] == "planned" and s.get("topicIds")); tid = s["topicIds"][0]; pr = lambda: a.rows("learning_progress").get(s["courseId"], {}).get("t", {}).get(tid); lg = lambda: [i for m in a.rows("pomodoro_sessions").values() for i in m["items"]]; b0, l0 = pr(), len(lg())
    p.evaluate("""async (id) => { const m = await import('./js/parts.js'), d = await import('./js/data.js'); const s = d.session(id); await Promise.all([m.finishSession(s), m.finishSession(s), m.finishSession(s)]); await d.setSession; }""", s["id"]); w(500); t("bấm hai lần chỉ ghi giờ học một lần", len(lg()) == l0 + 1, len(lg()) - l0); t("chủ đề được đánh dấu", pr() and pr().get("st") in (1, 2)); a.click(".toast button >> text=Hoàn tác"); w(600)
    st = next(x for m in a.rows("study_sessions").values() for x in m["items"].values() if x["id"] == s["id"]); t("hoàn tác: buổi về lại kế hoạch", st["status"] == "planned"); t("hoàn tác: bỏ giờ học đã ghi", len(lg()) == l0, len(lg()) - l0); t("hoàn tác: mức chủ đề về như cũ", (pr() or {}).get("st") == (b0 or {}).get("st") and (pr() or {}).get("m") == (b0 or {}).get("m"), (b0, pr())); a.end()

if part("timer"):
    a = App(clock=dt.datetime(2026, 12, 23, 20, 0)); p, k, w = a.p, a.k, a.w; f = lambda: [i for m in a.rows("pomodoro_sessions").values() for i in m["items"] if i["kind"] == "focus" and i.get("sessionId") == "zz"]; go = lambda e: p.evaluate("async (e) => { const T = await import('./js/timer.js'); e === 'start' ? T.start({ sessionId: 'zz' }) : T[e](); }", e)
    n0 = len(f()); go("start"); p.clock.run_for(10 * 60000); go("pause"); p.clock.run_for(1000); p.reload(); p.clock.run_for(3000); go("start"); p.clock.run_for(5 * 60000); go("pause"); p.clock.run_for(2000); m = [i["min"] for i in f()]; t("tạm dừng rồi tải lại không cộng đôi", sum(m) == 15, m)
    go("stop"); go("start"); p.clock.run_for(60000); p.goto("about:blank"); p.clock.fast_forward(13 * 3600000); p.goto(URL); p.clock.run_for(6000); x = f()[-1]; t("hôm sau mở lại: ghi đúng ngày đã học", x["date"] == "2026-12-23" and x["min"] == 25, x); a.end()
    a = App(); p, k, w = a.p, a.k, a.w; q = k.ctx.new_page(); q.goto(URL + "#plan"); q.wait_for_timeout(700); p.evaluate("async () => { const T = await import('./js/timer.js'); T.start({ sessionId: 'hai' }); const x = JSON.parse(localStorage.getItem('slos:timer')); x.from = Date.now() - 24 * 60000; x.end = Date.now() + 2500; localStorage.setItem('slos:timer', JSON.stringify(x)); }"); p.reload(); q.reload(); w(5500); n = [i for m in a.rows("pomodoro_sessions").values() for i in m["items"] if i.get("sessionId") == "hai"]; t("mở hai thẻ chỉ ghi một lần", len(n) == 1, n); a.end()

if part("path"):
    a = App(); p, k, w = a.p, a.k, a.w; a.nav("course-gt"); h = sorted([x | {"id": i} for i, x in a.rows("course_topics").items() if x["courseId"] == "gt"], key=lambda x: x["no"])[0]; p.locator("details").first.evaluate("(e) => (e.open = true)"); p.get_by_text("Sửa chương").first.click(); w(); p.get_by_label("Tên chương").fill("Tên chương mới"); a.click("dialog button[type=submit]"); w(300); t("đổi tên chương", a.rows("course_topics")[h["id"]]["title"] == "Tên chương mới" and len(a.rows("course_topics")[h["id"]]["topics"]) == len(h["topics"]))
    p.get_by_text("Sửa chương").first.click(); w(); a.click("dialog >> text=Xóa"); p.locator("dialog").last.locator("button[type=submit]").click(); w(500); t("xóa chương", h["id"] not in a.rows("course_topics")); a.click(".toast button >> text=Hoàn tác"); w(400); t("hoàn tác xóa chương", a.rows("course_topics").get(h["id"], {}).get("title") == "Tên chương mới")
    a.nav("prefs"); p.get_by_role("button", name="Học kỳ 1, 2026–2027").first.click() if p.get_by_role("button", name="Học kỳ 1, 2026–2027").count() else p.locator("section.card", has_text="Học kỳ").locator("button.link").first.click(); w(); a.click("dialog >> text=Xóa"); t("học kỳ còn môn thì không cho xóa", "còn" in p.inner_text("dialog .ferr") and "môn" in p.inner_text("dialog .ferr"), p.inner_text("dialog")[:300]); a.end()

if part("phone"):
    a = App(w=390, h=760, mobile=True); p, k, w = a.p, a.k, a.w; p.evaluate("() => { window.__small = () => [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]),select,textarea')].filter((e) => e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.getAttribute('aria-label') || e.id || e.className); }")
    small = {}
    for h in ("home", "tasks", "documents", "grades", "timetable", "course-dstt-tutor", "course-dstt-notes", "life", "prefs", "practice"): a.nav(h); x = p.evaluate("__small()"); small.update({h: x}) if x else None
    t("mọi ô nhập từ 16px, iPhone không tự phóng to", not small, small); a.nav("course-dstt-tutor"); w(400); b = p.locator(".ask").bounding_box(); bar = p.locator(".tabbar").bounding_box(); t("ô hỏi Tutor nằm trên thanh dưới", b["y"] + b["height"] <= bar["y"] + 1, (b, bar))
    sg = p.evaluate("[...document.querySelectorAll('.chat .seg button')].map((b) => [b.textContent, b.scrollWidth - b.clientWidth])"); t("nút chế độ Tutor không bị cắt chữ", all(x[1] <= 0 for x in sg), sg); k.shot("r-tutor")
    for h in ("documents", "course-dstt-docs"):
        a.nav(h); m = p.get_by_label("Thêm thao tác"); res = []
        for i in range(m.count()):
            m.nth(i).scroll_into_view_if_needed(); m.nth(i).click(); w(120); r = p.evaluate("() => { const e = document.querySelector('.menu > div'), r = e.getBoundingClientRect(), bar = document.querySelector('.tabbar').getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth, r.top >= 0, r.bottom <= bar.top, getComputedStyle(e).visibility]; }"); res.append(all(r[:4]) and r[4] == "visible"); p.keyboard.press("Escape"); w(60)
        t(f"trình đơn không tràn màn hình ở {h}", res and all(res), res)
    k.shot("r-menu"); t("không tràn ngang", k.wide() <= 0, k.wide()); a.end()

if part("answers"):
    a = App(); p, k, w = a.p, a.k, a.w; a.nav("attempt-at2"); n = p.locator("main button.opt").count(); t("đáp án đã chấm không còn bấm được", n > 0 and p.locator("main button.opt:enabled").count() == 0, n); k.shot("r-attempt"); a.end()

if part("ics"):
    a = App(); p, k, w = a.p, a.k, a.w; r = p.evaluate("async () => { const d = await import('./js/data.js'), s = await import('./js/store.js'); await s.put('timetables', { id: 'gk', kind: 'exam', title: 'Kiểm tra giữa kỳ', courseId: 'dstt', date: d.agenda ? new Date(Date.now() + 5 * 864e5).toLocaleDateString('sv') : '', start: '08:00', end: '09:00', note: 'dòng 1\\r\\ndòng 2' }); return { ics: d.toIcs().text, cal: d.calendarItems(14).map((x) => x.body?.summary), noti: (await import('./js/logic/notify.js')).dueNotis({ occs: [], sessions: [], tasks: [], exams: [{ id: 'x', name: 'Kiểm tra giữa kỳ', date: '2026-12-24', time: '08:00' }], conflicts: [] }, d.settings().noti, '2026-12-23', 600)[0].title }; }")
    L = r["ics"].split("\r\n"); t("DTSTAMP theo giờ UTC", all(x.endswith("Z") for x in L if x.startswith("DTSTAMP"))); t("mỗi dòng tối đa 75 byte", max(len(x.encode()) for x in L) <= 75, max(len(x.encode()) for x in L)); t("không còn ký tự xuống dòng lẻ", all("\n" not in x and "\r" not in x for x in L)); t("gửi lịch không viết “Thi Kiểm tra”", "Kiểm tra giữa kỳ" in r["cal"] and not any(x and x.startswith("Thi Kiểm tra") for x in r["cal"]), r["cal"]); t("thông báo thi viết đúng", r["noti"].startswith("Kiểm tra giữa kỳ ngày"), r["noti"]); a.end()

if part("files"):
    a = App(); p, k, w = a.p, a.k, a.w; a.nav("documents"); D = MAU; p.set_input_files("input[type=file]", [f"{D}/khoa.pdf", f"{D}/hong.docx", f"{D}/trong.pdf"]); w(2500); x = a.main(); t("tệp khóa, hỏng, rỗng có câu giải thích tiếng Việt", "khóa bằng mật khẩu" in x and "Không mở được tệp" in x and "Tệp rỗng" in x, x[:600])
    p.set_input_files("input[type=file]", files=[{"name": "IMG_1.HEIC", "mimeType": "image/heic", "buffer": b"x"}]); w(500); t("ảnh HEIC: nói cách đổi sang JPG", "của iPhone chưa đọc được" in a.main(), a.main()[:300])
    for f in ("jbig2.pdf", "jpx.pdf"):
        a.nav("documents"); p.set_input_files("input[type=file]", f"{D}/{f}"); p.wait_for_selector("dialog >> text=AI đọc tài liệu", timeout=15000); p.keyboard.press("Escape"); w(); i = next(i for i, x in a.rows("documents").items() if x["name"] == f); a.nav(f"doc-{i}-1"); w(1800); n = p.evaluate("() => { const c = document.querySelector('.dv canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128) k++; return k; }"); t(f"bản quét {f} hiện chữ, không trắng trang", n > 1000, n)
    a.end()

if part("scroll"):
    a = App(h=700); p, k, w = a.p, a.k, a.w; p.evaluate("() => { const g = window.__ai; window.__ai = (t, o) => t.includes('Tutor') || true ? Array.from({ length: 60 }, (_, i) => 'Dòng ' + i).join('\\n\\n') : g(t, o); }"); a.nav("course-dstt-tutor"); p.get_by_label("Hỏi Tutor").fill("dài"); p.keyboard.press("Enter"); w(1500); L = p.locator(".chat .log"); t("trả lời xong cuộn xuống cuối", L.evaluate("(e) => e.scrollHeight - e.scrollTop - e.clientHeight") < 60)
    p.evaluate("() => { const o = claude.use; }"); L.evaluate("(e) => { e.scrollTop = 0; }"); w(200); p.evaluate("async () => { const s = await import('./js/store.js'); await s.put('tasks', { id: 'k1', title: 'x', status: 'todo' }); }"); w(500); t("đang đọc lại phía trên thì không bị kéo xuống", L.evaluate("(e) => e.scrollTop") < 5); a.end()

if part("day"):
    a = App(clock=dt.datetime(2026, 12, 23, 23, 58)); p, k = a.p, a.k; p.clock.run_for(1500); p.evaluate("location.hash='timetable'"); p.clock.run_for(800); g = lambda: p.evaluate("[...document.querySelectorAll('.wk .hd.on b')].map((e) => e.textContent).join()"); t("đánh dấu hôm nay là 23", g() == "23", g()); p.clock.run_for(4 * 60000); t("qua nửa đêm tự chuyển sang ngày 24", g() == "24", g()); a.end()

if part("wipe"):
    a = App(); p, k, w = a.p, a.k, a.w; p.evaluate("localStorage.setItem('slos:v1', JSON.stringify({ tasks: { a: { title: 'tạm' } } })); localStorage.setItem('slos:timer', '{}')"); a.nav("prefs"); a.click("text=Xóa toàn bộ dữ liệu"); p.get_by_label("Gõ XÓA HẾT để xác nhận").fill("XÓA HẾT"); a.click("dialog button[type=submit]"); w(2500); t("xóa hết kể cả bản tạm trong trình duyệt", not k.db() and p.evaluate("localStorage.getItem('slos:v1')") is None and p.evaluate("localStorage.getItem('slos:timer')") is None, list(k.db())[:5]); t("về màn hình chào", "Bắt đầu với dữ liệu của tôi" in p.inner_text("body")); a.end()

if part("ver"):
    a = App(); p, k, w = a.p, a.k, a.w; a.nav("documents"); p.set_input_files("input[type=file]", MAU + "/De cuong Co hoc ket cau.pdf"); p.wait_for_selector("dialog >> text=AI đọc tài liệu", timeout=15000); p.keyboard.press("Escape"); w(); i = next(i for i, x in a.rows("documents").items() if "ket cau" in x["name"]); a.nav(f"doc-{i}-1"); w(600); a.click("text=Phiên bản"); a.click("dialog >> text=Tải xuống"); w(800); t("tải xuống từ hộp Phiên bản", "De cuong Co hoc ket cau.pdf" in k.dl and k.dl["De cuong Co hoc ket cau.pdf"] == open(MAU + "/De cuong Co hoc ket cau.pdf", "rb").read(), list(k.dl)); a.end()

print(f"ĐẠT {ok}, SAI {len(bad)}", bad); print("Lỗi console:", [e for e in errs if "404" not in e][:8])
