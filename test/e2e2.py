# Kiểm thử phần còn lại: đồng hồ, thẻ nhớ, ghi chú, kanban, đời sống, kéo thả, thông báo, AI tắt, dữ liệu mẫu.
import sys, json, datetime as dt; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, MAU
ok = 0; bad = []
def t(name, cond, info=""):
    global ok
    if cond: ok += 1
    else: bad.append(name); print("  SAI:", name, str(info)[:500])
bk = json.load(open(MAU + "bk.json"))["data"]; seed = {f"data/users/u_test1/os/{n}/{i}": v for n, x in bk.items() for i, v in x.items()}
T = dt.date.today() + dt.timedelta(1); NOW = dt.datetime.combine(T, dt.time(18, 30))
def boot(mobile=False, w=1366, h=860):
    k = Kit(w, h, mobile=mobile, clock=NOW); k.ctx.add_init_script("if(!localStorage.getItem('mockdb'))localStorage.setItem('mockdb'," + json.dumps(json.dumps(seed)) + ")"); k.go(); k.p.wait_for_timeout(900); return k
k = boot(); p = k.p
def rows(n): return {x.split("/")[-1]: v for x, v in k.db().items() if x.split("/")[-2] == n}
def w(ms=350): p.wait_for_timeout(ms)
def click(s, **a): p.click(s, **a); w()
def fill(label, v): p.get_by_label(label, exact=True).last.fill(str(v))
def txt(s="main"): return p.inner_text(s)
def section(name, f):
    try: f()
    except Exception as e: bad.append(name); print("  LỖI phần", name, str(e)[:700]); k.shot("x-" + name); p.keyboard.press("Escape"); w(200); p.keyboard.press("Escape"); w(200)
cid = next(i for i, c in rows("courses").items() if c["name"] == "Cơ học kết cấu"); hs = sorted([h for h in rows("course_topics").values() if h["courseId"] == cid], key=lambda h: h["no"]); t1 = hs[0]["topics"][0]; t2 = hs[0]["topics"][1]
def ses(): return [s for x in rows("study_sessions").values() for s in x["items"].values()]

def home():
    x = txt(); t("trang hôm nay có ngày giờ", "18:3" in p.inner_text("h1"), p.inner_text("h1")); t("chào đúng buổi", "Chào buổi tối, An" in x, x[:200]); t("có mục việc chưa xong hoặc lịch", "Lịch hôm nay" in x); k.nav("grades"); w(300); t("bảng điểm: nói rõ số tín chỉ đang tạm", "Số tín chỉ đang tạm, sửa theo đề cương" in txt(), txt()[:600]); click("role=tab[name='Từng môn']"); t("cảnh báo tín chỉ tạm", "đang tạm để 3 vì tài liệu không ghi" in txt(), txt()[:600])
section("home", home)

def timer():
    s = next(s for s in ses() if s["kind"] == "learn" and s["status"] == "planned"); k.nav("session-" + s["id"]); w(500); click("text=Bắt đầu 25 phút"); t("đồng hồ chạy", p.locator("text=Tạm dừng").count() == 1); p.clock.fast_forward(26 * 60 * 1000); w(1500); L = [l for m in rows("pomodoro_sessions").values() for l in m["items"]]; t("ghi 25 phút tập trung", any(l["min"] == 25 and l["kind"] == "focus" and l["sessionId"] == s["id"] for l in L), L[-3:]); t("chuyển sang nghỉ", "Nghỉ" in p.inner_text(".lside"), p.inner_text(".lside")[:200])
    n = len(L); p.evaluate("localStorage.setItem('slos:timer',JSON.stringify({on:true,phase:'work',end:Date.now()-1000,from:Date.now()-25*60000-1000,acc:0,ctx:{sessionId:'%s',courseId:'%s',topicId:null},n:0,left:null}))" % (s["id"], cid)); p.reload(); w(3500); L = [l for m in rows("pomodoro_sessions").values() for l in m["items"]]; t("đóng trang giữa giờ vẫn ghi đủ", len(L) == n + 1 and L[-1]["min"] == 25, L[-2:])
section("timer", timer)

def cards():
    k.nav(f"topic-{cid}-{t1['id']}"); w(500); click("text=Tạo flashcard"); p.wait_for_selector("text=Đã tạo 2 thẻ", timeout=8000); k.nav(f"course-{cid}-cards"); w(400); click("text=Ôn 2 thẻ đến hạn"); p.keyboard.press("Space"); w(200); t("lật thẻ ra đáp án", p.locator(".rate button").count() == 4); p.keyboard.press("3"); w(300); p.click(".flip"); w(200); p.click(".rate button >> nth=0"); w(300); t("thẻ quên quay lại", p.locator(".flip").count() == 1); p.click(".flip"); w(150); p.click(".rate button >> nth=2"); w(400); t("hết thẻ", "Xong các thẻ đến hạn" in txt()); cs = [c for d in rows("flashcards").values() for c in d["cards"]]; t("có lịch ôn lại", all(c["s"] and c["s"]["due"] > str(T) for c in cs), cs); t("thẻ có nguồn trang", any(c.get("src") for c in cs))
    click("text=Đóng"); click("text=Thêm thẻ"); fill("Mặt trước: câu hỏi", "Đơn vị mômen?"); fill("Mặt sau: đáp án", "kN.m"); click("dialog button.pri"); w(300); t("thêm thẻ tay", any(d["title"] == "Thẻ tự tạo" for d in rows("flashcards").values())); k.nav("cards"); w(300); t("trang ôn thẻ chung", "1 thẻ đến hạn ôn" in txt(), txt()[:200])
section("cards", cards)

def notes():
    k.nav(f"course-{cid}-notes"); w(400); click("text=Ghi chú mới"); fill("Tiêu đề", "Mômen"); fill("Nội dung", "Nhớ $M=\\frac{ql^2}{8}$ và **dấu dương** ở thớ dưới\n\n<img src=x onerror=alert(1)>"); p.get_by_label("Gắn vào chủ đề").select_option(t2["id"]); click("text=Xem trước"); t("xem trước công thức", p.locator("dialog .katex").count() >= 1); click("dialog button.pri"); w(400); n = list(rows("notes").values()); t("lưu ghi chú", len(n) == 1 and n[0]["topicId"] == t2["id"], n); t("ghi chú không chạy mã", p.locator("main img[onerror]").count() == 0); p.get_by_label("Tìm trong ghi chú").fill("tho duoi"); w(200); t("tìm không dấu", p.locator("main .cg section").count() == 1); p.get_by_label("Tìm trong ghi chú").fill("zzz"); w(200); t("không khớp thì trống", "Không có ghi chú nào khớp" in txt()); p.get_by_label("Tìm trong ghi chú").fill(""); w(150); p.click("[aria-label='Đánh dấu quan trọng']"); w(200); t("đánh dấu sao", list(rows("notes").values())[0]["star"] is True)
    k.nav(f"topic-{cid}-{t2['id']}"); w(400); t("ghi chú hiện ở chủ đề", "Mômen" in txt()); k.nav(f"course-{cid}-notes"); w(300); p.click("main .cg button.link"); w(300); click("dialog >> text=Xóa"); click("dialog >> nth=-1 >> button.pri"); w(400); t("xóa ghi chú", len(rows("notes")) == 0); click("text=Hoàn tác"); w(300); t("hoàn tác xóa", len(rows("notes")) == 1)
section("notes", notes)

def tasks():
    k.nav("tasks"); w(300)
    for a, d in [("Báo cáo nhóm", 3), ("Mua giáo trình", 0)]: click("text=Thêm việc >> nth=0"); fill("Tên việc", a); (fill("Hạn nộp", str(T + dt.timedelta(d))) if d else None); click("dialog button.pri"); w(250)
    t("nhóm theo hạn", "Bảy ngày tới" in txt() and "Chưa có hạn" in txt(), txt()[:500]); click("text=Kanban"); p.drag_and_drop(".kc:has-text('Báo cáo nhóm')", ".kb section:nth-child(2)"); w(400); t("kéo thả kanban", next(x for x in rows("tasks").values() if x["title"] == "Báo cáo nhóm")["status"] == "doing"); p.locator(".kc:has-text('Báo cáo nhóm') select").select_option("done"); w(300); x = next(x for x in rows("tasks").values() if x["title"] == "Báo cáo nhóm"); t("chuyển bằng danh sách", x["status"] == "done" and x["doneAt"]); k.shot("f-kanban"); click("text=Dự án nhóm"); click("text=Dự án mới"); fill("Tên dự án", "Đồ án dầm"); p.get_by_label("Môn", exact=True).last.select_option(cid); fill("Thành viên, mỗi người một dòng", "Lan: làm slide\nMinh: số liệu"); click("dialog button.pri"); w(300); pr = list(rows("projects").values())[0]; t("lưu dự án", pr["members"][1] == {"name": "Minh", "role": "số liệu"}, pr); click("text=Thêm việc nhóm"); fill("Tên việc", "Vẽ biểu đồ"); fill("Hạn nộp", str(T + dt.timedelta(1))); click("dialog button.pri"); w(300); t("việc thuộc dự án", next(x for x in rows("tasks").values() if x["title"] == "Vẽ biểu đồ")["projectId"] == list(rows("projects"))[0]); t("tiến độ dự án", "Xong 0/1 việc" in txt()); k.shot("f-proj")
section("tasks", tasks)

def life():
    k.nav("life"); w(300); click("text=Thêm khoản >> nth=0"); fill("Số tiền (đồng)", "1.250.000"); click("dialog button.pri"); w(250); click("text=Thêm khoản >> nth=0"); click("dialog >> text=Thu"); fill("Số tiền (đồng)", "3000000"); click("dialog button.pri"); w(250); xs = [i for m in rows("transactions").values() for i in m["items"]]; t("đọc số có dấu chấm", sorted(i["amount"] for i in xs) == [1250000, 3000000], xs); t("còn lại", "1.750.000" in txt(), txt()[:300]); click("text=Ngân sách >> nth=0"); fill("Ăn uống", "1000000"); fill("Tổng chi tối đa (đồng)", "2000000"); click("dialog button.pri"); w(250); t("cảnh báo vượt mục", "Ăn uống vượt ngân sách 250.000" in txt(), txt()[:500]); k.shot("f-money")
    click("text=Làm thêm"); click("text=Thêm ca làm"); fill("Tên", "Quán cà phê"); p.locator("dialog .chip[aria-pressed=true]").first.click(); click("dialog .chip >> text=T7"); fill("Lương mỗi giờ (đồng)", "25000"); click("dialog button.pri"); w(500); (p.locator("dialog >> text=Hủy").click() if p.locator("dialog").count() else None); w(200); t("ca làm và lương", "Lương ước tính" in txt() and "Quán cà phê" in txt() and "đ" in txt(), txt()[:400]); k.shot("f-work"); click("text=Giấc ngủ"); fill("Đi ngủ", "00:30"); fill("Thức dậy", "06:00"); click("main >> text=Lưu"); w(300); t("giấc ngủ qua nửa đêm", "5h30" in txt() and "thiếu" in txt(), txt()[:500]); k.shot("f-sleep"); click("text=Ngoại khóa"); click("text=Thêm hoạt động >> nth=0"); fill("Tên hoạt động", "Hiến máu"); fill("Số giờ", "4"); p.get_by_label("Trạng thái").select_option("done"); click("dialog button.pri"); w(250); t("ngoại khóa", "Đã tham gia 1 hoạt động, 4 giờ" in txt(), txt()[:300]); click("text=Nhật ký học"); click("text=Viết hôm nay"); fill("Hôm nay hiểu thêm được gì", "Hiểu phản lực"); click("dialog button.pri"); w(250); t("nhật ký", "Hiểu phản lực" in txt()); k.shot("f-journal")
section("life", life)

def table():
    k.nav("timetable"); w(500); n0 = {s["id"]: s for s in ses()}; click("[aria-label='Sau']"); click("[aria-label='Trước']")
    s = next(s for s in sorted(ses(), key=lambda s: (s["date"], s["start"])) if s["status"] == "planned" and s["date"] > str(T)); s["date"] > str(T + dt.timedelta(6 - T.weekday())) and click("[aria-label='Sau']"); el = p.locator(f".evb[title*='{s['start']//60:02d}:{s['start']%60:02d}']").first; el.scroll_into_view_if_needed(); b = el.bounding_box(); p.mouse.move(b["x"] + 20, b["y"] + 8); p.mouse.down(); p.mouse.move(b["x"] + 20, b["y"] - 60, steps=5); p.mouse.move(b["x"] + 20, b["y"] - 142, steps=5); k.shot("f-drag"); p.mouse.up(); w(500)
    if p.locator("dialog").count(): click("dialog button.pri")
    w(500); m = next(x for x in ses() if x["id"] == s["id"]); t("kéo thả buổi học", m["start"] < s["start"] and m["end"] - m["start"] == s["end"] - s["start"], (s, m)); t("không mở trang khi thả", "timetable" in p.evaluate("location.hash")); click("text=Hoàn tác"); w(400); t("hoàn tác kéo thả", next(x for x in ses() if x["id"] == s["id"])["start"] == s["start"])
    ev = p.locator(".evb:has-text('Tiếng Anh 2')").first; ev.scroll_into_view_if_needed(); b = ev.bounding_box(); p.mouse.move(b["x"] + 20, b["y"] + 10); p.mouse.down(); p.mouse.move(b["x"] + 20, b["y"] + 40, steps=4); p.mouse.move(b["x"] + 20, b["y"] + 60, steps=4); p.mouse.up(); w(500); t("hỏi phạm vi lịch lặp", p.locator("dialog >> text=Chỉ buổi này").count() == 1); click("dialog >> text=Chỉ buổi này"); w(400); e = next(x for x in rows("timetables").values() if x["title"] == "Tiếng Anh 2"); t("dời riêng một buổi", len(e.get("moves", {})) == 1 and e["start"] == "13:00", e); t("dữ liệu lịch gốc còn", e["rule"]["days"] == [4])
    p.evaluate("scrollTo(0,0)"); w(200); c = p.locator(".wk .col").nth(6); b = c.bounding_box(); p.mouse.dblclick(b["x"] + 40, b["y"] + 120); w(400); t("nhấp đúp để thêm", p.locator("dialog >> text=Thêm lịch").count() == 1); fill("Tên", "Đá bóng"); click("dialog button.pri"); w(400); t("lịch một lần", any(x["title"] == "Đá bóng" and x.get("date") for x in rows("timetables").values()))
    click("text=Thêm lịch >> nth=-1"); p.get_by_label("Loại lịch").select_option("busy"); fill("Tên", "Họp lớp"); click("dialog >> text=Một lần"); d1 = s["date"]; fill("Ngày", d1); fill("Bắt đầu", f"{s['start']//60:02d}:{s['start']%60:02d}"); fill("Kết thúc", f"{s['end']//60:02d}:{s['end']%60:02d}"); click("dialog button.pri"); w(700); t("hỏi xếp lại buổi bị đè", p.locator("dialog >> text=bị trùng giờ").count() == 1, txt("body")[-300:]); click("dialog >> text=Hủy"); w(300); t("báo trùng lịch", "chỗ trùng giờ trong 30 ngày tới" in txt(), txt()[:300]); k.shot("f-clash"); click(".seg >> text=Tháng"); k.shot("f-month"); t("xem tháng", p.locator(".mo > div").count() == 49); click(".seg >> text=Ngày"); k.shot("f-day"); t("xem ngày", p.locator(".wk .col").count() == 1); click(".seg >> text=Tuần")
    k.nav("exams"); w(300); k.shot("f-exams"); t("trang lịch thi", "Cơ học kết cấu" in txt() and "Môn chưa có ngày thi" in txt()); click("text=Nhập ngày thi"); p.locator("dialog").last.locator("fieldset", has_text="Thi cuối kỳ").get_by_label("Ngày thi").fill(str(T + dt.timedelta(25))); click("dialog button.pri"); w(300); t("nhập ngày thi", "Tiếng Anh 2" in txt() and "Môn chưa có ngày thi" not in txt(), txt()[:400]); k.nav("timetable"); w(200)
section("table", table)

def notices():
    w(2500); k.nav("notices"); w(400); k.shot("f-notices"); N = [n for m in rows("notifications").values() for n in m["items"].values()]; u = len([n for n in N if not n["read"]]); t("có thông báo chưa đọc", u > 0 and f"Chưa đọc ({u})" in txt("body"), (u, txt("body")[:300])); ty = {n["type"] for n in N}; t("đủ loại: tài liệu, kế hoạch, hạn nộp, trùng lịch", {"doc", "plan", "deadline", "conflict"} <= ty, ty); p.click("[aria-label='Đánh dấu đã đọc'] >> nth=0"); w(300); t("đọc một mục", f"Chưa đọc ({u-1})" in txt("body")); click("text=Đánh dấu đã đọc hết"); w(500); t("đọc hết", "Không có thông báo mới" in txt()); click("text=Lịch sử"); t("còn lịch sử", p.locator("main li").count() == len(N), (p.locator("main li").count(), len(N))); p.click("[aria-label='Bỏ khỏi danh sách'] >> nth=0"); w(300); t("bỏ khỏi danh sách", p.locator("main li").count() == len(N) - 1); w(2500); t("mục đã bỏ không quay lại", p.locator("main li").count() == len(N) - 1)
section("notices", notices)

def grades():
    k.nav("grades"); w(400); click("text=Mô phỏng"); k.shot("f-sim"); t("mô phỏng", "Kết quả dự đoán" in txt(), txt()[:500]); click("text=Mục tiêu >> nth=0"); k.shot("f-goal"); click("text=Lịch sử"); k.shot("f-hist"); t("lịch sử", "Từng học kỳ" in txt()); click("text=Từng môn"); p.locator("text=Nhập điểm").nth(1).click(); w(300); click("dialog >> text=Chỉ biết điểm tổng kết"); fill("Điểm tổng kết (hệ 10)", "8,5"); click("dialog button.pri"); w(400); t("GPA hai môn", "3,50" in txt(), txt()[:300]); g = list(rows("gpa_history").values()); t("lưu mốc GPA", g and g[0]["items"][-1]["gpa4"] == 3.5, g)
    click("text=Nhập điểm >> nth=0"); fill("Điểm Quá trình", "0"); click("dialog button.pri"); w(400); t("cảnh báo cấm thi khi cột bằng 0", "Cột “Quá trình” đang là 0" in txt(), txt()[:900]); k.shot("f-ban", True); click("text=Nhập điểm >> nth=0"); fill("Điểm Quá trình", "7,3"); click("dialog button.pri"); w(400); t("hết cảnh báo khi sửa điểm", "cấm thi" not in txt())
    cs = rows("courses"); cid = next(i for i, c in cs.items() if c.get("final") == 8.5); k.nav("course-" + cid + "-info"); w(300); click("main .card button:has-text('Sửa') >> nth=0"); t("ô điểm qua môn để trống, gợi ý theo quy chế", p.get_by_label("Điểm qua môn (hệ 10)").input_value() == "" and p.get_by_label("Điểm qua môn (hệ 10)").get_attribute("placeholder") == "4,0"); fill("Điểm qua môn (hệ 10)", "11"); click("dialog button.pri"); t("chặn điểm qua môn sai", "Lớn hơn 0, tối đa 10." in p.inner_text("dialog")); fill("Điểm qua môn (hệ 10)", "9"); k.shot("f-course", False); click("dialog button.pri"); w(400); t("lưu điểm qua môn riêng", rows("courses")[cid]["passMin"] == 9, rows("courses")[cid]); k.nav("grades"); w(300); click("role=tab[name='Từng môn']"); t("không đạt theo ngưỡng riêng", p.locator(".chip.t-rose", has_text="hệ 4: 4,0").count() == 1, txt()[:900]); k.nav("course-" + cid + "-info"); w(300); click("main .card button:has-text('Sửa') >> nth=0"); fill("Điểm qua môn (hệ 10)", ""); click("dialog button.pri"); w(400); t("bỏ ngưỡng riêng", rows("courses")[cid]["passMin"] is None)
section("grades", grades)

def again():
    a = next(iter(rows("exam_attempts"))); k.nav("attempt-" + a); w(600); n = len(ses()); x = txt(); t("phần yếu khớp %", ("Phần yếu" in x or "Còn mất điểm ở" in x), x[:500]); k.shot("f-attempt")
    if p.locator("text=Xếp buổi ôn").count(): click("text=Xếp buổi ôn"); t("hỏi trước khi thêm buổi", "Thêm buổi ôn?" in p.inner_text("dialog")); click("dialog button.pri"); w(500); t("đã thêm buổi ôn", len(ses()) == n + 1 and any(s.get("again") for s in ses())); s = next(s for s in ses() if s.get("again")); k.nav("session-" + s["id"]); w(300); t("tên buổi ôn", "Ôn lại:" in p.inner_text("h1"), p.inner_text("h1"))
section("again", again)

def cal():
    k.nav("prefs"); w(400); click("text=Gửi sang Google Calendar"); click("dialog button.pri"); w(2500); n = p.evaluate("__mock.cal.length"); ex = [c for c in p.evaluate("__mock.cal") if c[2].get("allDay")]; t("thi chưa có giờ thành sự kiện cả ngày", len(ex) >= 1 and "chưa có giờ" in ex[0][2]["summary"], ex[:1]); s = next(s for s in ses() if s["status"] == "planned" and s["date"] > str(T)); g = rows("settings")["main"]["gcal"]; t("nhớ mã sự kiện", "s:" + s["id"] in g, list(g)[:5]); d = k.db(); key = next(x for x in d if "/study_sessions/" in x and s["id"] in d[x]["items"]); del d[key]["items"][s["id"]]; p.evaluate("d=>localStorage.setItem('mockdb',JSON.stringify(d))", d); p.reload(); w(1500); k.nav("prefs"); w(400); click("text=Gửi sang Google Calendar"); w(200); t("nêu mục cũ sẽ xóa", "Xóa 1 mục app đã tạo" in p.inner_text("dialog"), p.inner_text("dialog")[:400]); click("dialog button.pri"); w(800); c = p.evaluate("__mock.cal"); t("xóa đúng sự kiện cũ", any(x[1] == "delete_event" and x[2]["eventId"] == g["s:" + s["id"]]["id"] for x in c), c); t("quên mục đã xóa", "s:" + s["id"] not in rows("settings")["main"]["gcal"])
section("cal", cal)

def prefs():
    click("text=Tối"); w(200); t("bật nền tối", p.evaluate("document.documentElement.dataset.mode") == "dark"); p.reload(); w(1200); t("nhớ nền tối", p.evaluate("document.documentElement.dataset.mode") == "dark"); k.nav("prefs"); w(300); click(".seg >> text=Sáng"); p.get_by_label("Tập trung (Pomodoro)").select_option("50"); w(300); t("đổi Pomodoro", rows("settings")["main"]["pomo"]["work"] == 50); click("text=Đổi hoặc sửa"); click("text=Tự cấu hình"); p.get_by_label("Điểm qua môn").fill("5"); click("dialog button.pri"); w(400); t("quy chế tự cấu hình", rows("settings")["main"]["scheme"]["passMin"] == 5 and rows("settings")["main"]["schemeId"] == "custom"); p.locator("#s-noti label.ck").first.click(); w(300); t("tắt một loại thông báo", False in rows("settings")["main"]["noti"]["on"].values()); x = txt(); t("bảng trạng thái trung thực", "Nhắc qua email" in x and "Chưa có dịch vụ gửi email" in x and "Tác vụ nền khi đóng app" in x); k.shot("f-prefs", True)
section("prefs", prefs)

def image():
    k.nav("timetable"); click("text=Nhập từ ảnh, PDF"); p.set_input_files("dialog input[type=file]", MAU + "anh.png"); click("text=Đọc lịch"); p.wait_for_selector("text=Lịch ghi theo tiết", timeout=8000); t("gửi ảnh cho AI", p.evaluate("__mock.prompts.at(-1).images") == 1); click("dialog [aria-label='Đóng']")
section("image", image)

def noai():
    p.evaluate("__mock.noAI=true"); k.nav(f"topic-{cid}-{t2['id']}"); w(500); click("text=Soạn bài giảng"); w(700); x = txt(); t("AI bị từ chối thì nói rõ", "Cho phép" in x or "cho phép" in x, x[:600]); t("không bịa bài giảng", p.locator(".read").count() == 0); p.click("[aria-label='Hỏi AI']"); w(400); p.get_by_label("Hỏi trợ lý").fill("Tôi còn bao nhiêu deadline?"); p.keyboard.press("Enter"); w(700); d = p.inner_text(".drawer"); t("trả lời bằng phép tính", "việc chưa xong" in d and "không dùng AI" in d, d[-400:]); p.click(".drawer [aria-label='Đóng']"); k.nav("documents"); w(300); p.evaluate("__mock.noAI=false")
section("noai", noai)

def demo():
    before = k.db(); k.nav("prefs"); w(300); click("text=Xem dữ liệu mẫu"); w(900); t("báo dữ liệu mẫu", "Đang xem dữ liệu mẫu" in txt("body")); k.nav("tasks"); w(400); click("text=Thêm việc >> nth=0"); fill("Tên việc", "Việc trong bản mẫu"); click("dialog button.pri"); w(500); t("sửa được trong bản mẫu", "Việc trong bản mẫu" in txt("main")); t("không ghi vào dữ liệu thật", k.db() == before); click("text=Thoát dữ liệu mẫu"); w(900); t("trở về dữ liệu thật", "An" in txt("main") and "Đang xem dữ liệu mẫu" not in txt("body")); k.nav("tasks"); w(300); t("việc mẫu không lẫn sang", "Việc trong bản mẫu" not in txt("main"))
section("demo", demo)

def rmcourse():
    k.nav(f"course-{cid}-info"); w(400); k.shot("f-info"); click("text=Xóa môn học này"); p.get_by_label("Gõ XÓA để xác nhận").fill("XÓA"); click("dialog button.pri"); w(1500); d = {a: b for a, b in k.db().items() if "/documents/" not in a and "/document_chunks/" not in a and "/ai_decisions/" not in a and "/notifications/" not in a and "/study_plans/" not in a and "/projects/" not in a and "/pomodoro_sessions/" not in a and "/settings/" not in a}; left = [a for a, b in d.items() if cid in a or cid in json.dumps(b)]; t("xóa sạch dữ liệu của môn", not left, left[:6]); t("giữ tài liệu gốc", len(rows("documents")) >= 1)
section("rmcourse", rmcourse)
t("không ghi chồng", p.evaluate("__mock.overlap") == 0); er = [x for x in k.err if "favicon" not in x and "_blob" not in x]; t("không lỗi console", not er, er[:5]); k.close()

k = boot(mobile=True, w=390, h=844); p = k.p
def phone():
    t("thanh dưới", p.locator(".tabbar a").count() == 4); click(".tabbar >> text=Thêm"); k.shot("m-more"); click("dialog >> text=Lịch thi"); t("mở mục từ bảng Thêm", p.evaluate("location.hash") == "#exams"); 
    for h in ["home", "timetable", "plan", "tasks", "grades", "life", "documents", "notices", "prefs", "practice", f"course-{cid}-map", f"course-{cid}-tutor"]: k.nav(h); w(350); t("không tràn ngang " + h, k.wide() <= 0, k.wide())
    k.nav("plan"); w(300); click("text=Lập lại kế hoạch"); k.shot("m-wiz1"); t("hộp thoại vừa màn", k.wide() <= 0); click("text=Tiếp tục"); k.shot("m-wiz2"); click("text=Xem kế hoạch"); k.shot("m-wiz3"); click("dialog [aria-label='Đóng']"); click("text=Tôi bận"); click("dialog >> text=Tuần này tôi không thể học vào buổi tối"); w(400); k.shot("m-busy"); click("dialog >> text=Giữ lịch cũ"); k.nav("grades"); w(300); click("role=tab[name='Từng môn']"); click("text=Nhập điểm >> nth=0"); k.shot("m-comp"); p.keyboard.press("Escape"); w(200); k.nav("courses"); w(300); k.shot("m-courses"); p.click("[aria-label='Hỏi AI']"); w(400); k.shot("m-ai")
section("phone", phone); er = [x for x in k.err if "favicon" not in x and "_blob" not in x]; t("điện thoại không lỗi console", not er, er[:5]); k.close()
print(f"ĐẠT {ok}, SAI {len(bad)}", bad)
