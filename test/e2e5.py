# Kiểm thử đợt xem xét kỹ: kế hoạch khớp với thực tế sau mỗi thay đổi (việc xong, đổi hạn, thi xong, lập lại kế hoạch).
import sys, json, os, datetime as dt; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, URL, App, NOW, SEED
only = set(sys.argv[1:]); ok = 0; bad = []; errs = App.errs
def t(name, cond, info=""):
    global ok
    if cond: ok += 1
    else: bad.append(name); print("  SAI:", name, str(info)[:600])
def part(n): return not only or n in only
if part("thua"): # việc xong, chủ đề học xong, môn rút: buổi trong kế hoạch không còn cần
    a = App(); p, w = a.p, a.w; S = [s for s in a.ses() if s["status"] == "planned"]; k = next(s for s in S if s["kind"] == "task" and s["date"] == "2026-12-23"); tid = k["taskId"]
    a.nav("home"); t("trước khi xong: buổi làm bài là buổi tiếp theo", "Bài tập chương 2" in p.inner_text(".next"), p.inner_text(".next")[:200])
    a.nav("tasks"); p.locator("main .lst li", has_text="Bài tập chương 2").locator(".st").click(); w(500)
    a.nav("home"); t("xong việc rồi thì buổi làm bài không còn là buổi tiếp theo", "Bài tập chương 2" not in p.inner_text(".next"), p.inner_text(".next")[:200])
    b = p.inner_text("main"); t("trang chủ nói rõ có buổi không còn cần", "không còn cần" in b, b[:400])
    if "không còn cần" in b:
        a.click("main >> text=Gỡ khỏi lịch"); w(500); t("gỡ khỏi lịch", not [s for s in a.ses() if s.get("taskId") == tid and s["status"] == "planned"]); p.locator(".toasts button").last.click(); w(500); t("hoàn tác thì buổi về lại", any(s["id"] == k["id"] for s in a.ses()))
    a.end()

if part("lap"): # lập lại kế hoạch: buổi bỏ lỡ đã vào kế hoạch mới thì không còn tính chậm, không bị nhắc học lần nữa
    a = App(clock=dt.datetime(2026, 12, 26, 7, 30)); p, w = a.p, a.w
    # mọi buổi từ 21/12 tới nay đều bỏ lỡ
    a.js("""const ss = d.sessions().filter((s) => s.date >= '2026-12-21' && s.date < '2026-12-26' && s.status === 'planned'); await st.settled(); return ss.length;""")
    a.nav("home"); b = a.main(); t("có buổi bỏ lỡ để thử", "Việc chưa hoàn thành" in b and "Xếp lại" in b, b[:300]); n0 = len([s for s in a.ses() if s["status"] == "planned" and s["date"] < "2026-12-26"])
    own = a.js("""const c = d.courses().find((x) => x.id === 'gt'), s = { id: 'tuxep', kind: 'learn', own: true, courseId: 'gt', chapterId: d.chapters('gt')[1].id, topicIds: [d.chapters('gt')[1].topics.at(-1).id], rev: [], date: '2026-12-28', start: 1140, end: 1200, status: 'planned' }; const r = { id: 'onyeu', kind: 'learn', again: true, courseId: 'dstt', chapterId: d.chapters('dstt')[0].id, topicIds: [d.chapters('dstt')[0].topics[0].id], rev: [], date: '2026-12-29', start: 1140, end: 1170, status: 'planned' }; const w = { ...s, id: 'chocho', own: undefined, date: '2026-12-24', status: 'waiting' }; await d.moveSessions([s, r, w]); await st.settled(); return s.topicIds[0];""")
    a.nav("plan"); a.click("text=Lập lại kế hoạch"); a.click("dialog footer >> text=Tiếp tục"); a.click("dialog footer >> text=Xem kế hoạch"); w(500); x = p.inner_text("dialog"); t("xem trước có so sánh với lịch đang dùng", "So với lịch đang dùng" in x and "đổi giờ" in x, x[:600]); t("xem trước ghi giờ cũ của buổi", "trước là" in x)
    a.click("dialog footer >> text=Xác nhận kế hoạch"); w(900); S = a.ses(); t("buổi bỏ lỡ chuyển sang lịch sử", not [s for s in S if s["status"] == "planned" and s["date"] < "2026-12-26"] and len([s for s in S if s["status"] == "missed"]) >= n0, (n0, [s["status"] for s in S if s["date"] < "2026-12-26"]))
    t("buổi tự xếp và buổi ôn phần yếu còn nguyên", all(any(s["id"] == i and s["status"] == "planned" for s in S) for i in ("tuxep", "onyeu"))); t("không còn buổi chờ xếp", not [s for s in S if s["status"] == "waiting"]); t("chủ đề của buổi tự xếp không bị xếp thêm lần nữa", len([s for s in S if own in (s.get("topicIds") or []) and s["status"] == "planned"]) == 1)
    fut = [s for s in S if s["status"] == "planned"]; t("không buổi nào trùng giờ", not any(x["date"] == y["date"] and x["start"] < y["end"] and y["start"] < x["end"] for i, x in enumerate(fut) for y in fut[i + 1:]))
    a.nav("home"); b = a.main(); t("trang chủ không nhắc xếp lại buổi đã có trong kế hoạch mới", "Xếp lại" not in b, b[:900]); a.nav("courses"); t("môn học không còn báo chậm", "Chậm" not in a.main(), a.main()[:400]); a.nav("plan"); b = a.main(); t("kế hoạch không báo chậm hay bỏ lỡ", "đang chậm" not in b and "bị bỏ lỡ trong 7 ngày" not in b, b[:500]); t("tỷ lệ hoàn thành vẫn tính buổi bỏ lỡ", "Từ đầu đến nay hoàn thành" in b and "(100%)" not in b, b[-200:])
    a.end()

if part("doi"): # đổi hạn nộp, đổi ngày thi sớm hơn; môn đã thi xong
    a = App(); p, w = a.p, a.w; S = [s for s in a.ses() if s["status"] == "planned" and s.get("taskId") == "k3"]; last = S[-1]["date"]; early = (dt.date.fromisoformat(last) - dt.timedelta(days=1)).isoformat()
    a.nav("tasks"); a.click("main >> text=Đồ án quản lý chi tiêu bằng Python"); a.d("Hạn nộp").fill(early); a.click("dialog button[type=submit]"); w(500); a.nav("home"); b = a.main(); t("đổi hạn sớm hơn: báo buổi nằm sau hạn", "nằm sau hạn" in b, b[:500])
    a.click("main >> text=Xếp trước hạn"); w(400); a.click("dialog footer >> text=Áp dụng lịch mới"); w(700); S = [s for s in a.ses() if s.get("taskId") == "k3" and s["status"] in ("planned", "waiting")]; t("buổi được dời về trước hạn hoặc báo hết chỗ", all(s["date"] <= early or s["status"] == "waiting" for s in S), S)
    # môn đã thi: không xếp nữa, không tính chậm
    a.js("""await st.patch('courses', 'dstt', { examDate: '2026-12-22' }); await st.settled();"""); a.nav("home"); b = a.main(); t("môn vừa thi xong: các buổi còn lại được báo thừa", "không còn cần" in b and "môn đã thi" in b, b[:700]); a.nav("courses"); c = p.locator("main .cc", has_text="Đại số tuyến tính").inner_text(); t("môn đã thi không báo chậm", "Chậm" not in c and "Đã thi" in c, c)
    a.nav("plan"); a.click("text=Lập lại kế hoạch"); a.click("dialog footer >> text=Tiếp tục"); r = p.locator("dialog tr", has_text="Đại số tuyến tính"); t("môn đã thi bỏ chọn sẵn", not r.locator("input[type=checkbox]").is_checked() and "Đã thi 22/12" in r.inner_text(), r.inner_text()); a.click("dialog footer >> text=Xem kế hoạch"); a.click("dialog footer >> text=Xác nhận kế hoạch"); w(900)
    t("kế hoạch mới không còn buổi nào của môn đã thi", not [s for s in a.ses() if s["courseId"] == "dstt" and s["status"] == "planned" and s["kind"] != "task" and s["date"] >= "2026-12-23"]); a.end()

if part("them"): # việc thêm sau khi đã có kế hoạch
    a = App(); p, w = a.p, a.w; a.nav("tasks"); p.locator("main, .row").get_by_role("button", name="Thêm việc").first.click(); w(); a.d("Tên việc").fill("Bài tập lớn thêm sau"); a.d("Loại").select_option("big"); t("bài tập lớn: ước lượng đổi theo loại", a.d("Ước lượng (phút)").input_value() == "360", a.d("Ước lượng (phút)").input_value()); a.d("Ước lượng (phút)").fill("120"); a.d("Hạn nộp").fill("2027-01-05"); a.click("dialog button[type=submit]"); w(500)
    t("lưu việc có hạn thì đề nghị xếp giờ làm", p.locator(".toasts >> text=Xếp giờ làm").count() == 1); a.nav("home"); b = a.main(); t("trang chủ báo việc chưa có giờ làm", "việc chưa có giờ làm" in b and "Bài tập lớn thêm sau" in b, b[:500]); a.click("main >> text=Xếp giờ làm"); w(400); x = p.inner_text("dialog"); t("hộp xếp giờ làm nói rõ là buổi mới", "Buổi mới" in x and "cần thêm vào lịch" in x, x[:400]); a.click("dialog footer >> text=Áp dụng lịch mới"); w(700)
    tid = next(i for i, x in a.rows("tasks").items() if x["title"] == "Bài tập lớn thêm sau"); S = [s for s in a.ses() if s.get("taskId") == tid]; t("đã có buổi làm hoặc nằm ở Chờ xếp, đủ 120 phút", S and sum(s["end"] - s["start"] for s in S) >= 78, S); a.nav("home"); t("hết báo thiếu giờ", "Bài tập lớn thêm sau (hạn" not in a.main())
    # chủ đề mới thêm sau
    a.nav("course-gt"); a.js("""await d.editTopics(d.chapters('gt')[0].id, (ts) => [...ts, { id: 'tmoi', title: 'Chủ đề thêm sau', min: 60, pri: 2, src: [], con: [], fml: [], ex: [], pre: [] }]); await st.settled();"""); a.nav("plan"); b = a.main(); t("chủ đề mới chưa có buổi thì được báo", "chủ đề chưa có buổi học" in b and "Giải tích 1 1" in b, b[:500]); p.get_by_label("Để sau").click(); w(500); t("bấm Để sau thì ẩn", "Kế hoạch cần cập nhật" not in a.main()); a.end()

if part("gio"): # học xong buổi làm bài thì trừ vào giờ còn lại của việc
    a = App(); p, w = a.p, a.w; s = next(s for s in a.ses() if s["status"] == "planned" and s.get("taskId") == "k3" and s["date"] == "2026-12-23"); k0 = a.rows("tasks")["k3"]; m = s["end"] - s["start"]; a.nav("plan"); a.click(".seg >> text=Ngày"); sec = p.locator("main section.card", has_text="Đồ án quản lý chi tiêu"); sec.first.get_by_text("Đã học xong").click(); w(700)
    k1 = a.rows("tasks")["k3"]; t("cộng giờ đã làm vào việc", k1["spent"] == k0.get("spent", 0) + m, (k0.get("spent"), k1["spent"], m)); t("việc chuyển sang Đang thực hiện", k1["status"] == "doing"); left = a.js("return pl.workLeft(st.get('tasks', 'k3'));"); plan = a.js("""const p = pl.buildPlan({ from: '2026-12-23', nowMin: 1300, cfg: d.settings().plan, courses: [], chapters: [], progress: {}, tasks: [st.get('tasks', 'k3')], occs: [], keep: [] }); return p.sessions.reduce((n, s) => n + s.end - s.start, 0);"""); t("lập lại kế hoạch chỉ xếp phần còn lại", plan == left and left == max(0, k0["est"] - k1["spent"]), (plan, left))
    p.locator(".toasts button").last.click(); w(600); k2 = a.rows("tasks")["k3"]; t("hoàn tác thì trả lại giờ", k2["spent"] == k0.get("spent", 0) and k2["status"] == k0["status"], k2)
    s = [s for s in a.ses() if s["status"] == "planned" and s.get("taskId") == "k1"]; t("việc k1 còn đúng một buổi", len(s) == 1); a.nav(f"session-{s[0]['id']}"); a.click("text=Kết thúc buổi học"); w(700); t("buổi cuối: hỏi việc xong hẳn chưa", "Việc này xong hẳn chưa?" in p.inner_text("body")); a.click("dialog >> text=Đã xong"); w(500); t("trả lời Đã xong thì việc hoàn thành", a.rows("tasks")["k1"]["status"] == "done"); a.end()

if part("tay"): # tự thêm, đổi giờ, bỏ buổi tự học, cả trên điện thoại
    for mob in (False, True):
        a = App(**({"w": 390, "h": 800, "mobile": True} if mob else {})); p, w = a.p, a.w; n = "điện thoại" if mob else "máy tính"; a.nav("timetable"); p.get_by_role("button", name="Thêm lịch").click(); w(); a.d("Loại lịch").select_option("study"); w(400); t(f"{n}: chọn Tự học thì mở khung thêm buổi", "Thêm buổi tự học" in p.inner_text("dialog")); a.d("Môn học").select_option("vl"); w(); a.click("dialog button[type=submit]"); t(f"{n}: chưa chọn nội dung thì báo", "Chọn nội dung" in p.inner_text("dialog"))
        v = p.locator("#ses-what option").nth(2).get_attribute("value"); p.locator("#ses-what").select_option(v); a.d("Ngày").fill("2026-12-27"); a.d("Bắt đầu").fill("15:00"); a.d("Kết thúc").fill("16:00"); a.click("dialog button[type=submit]"); w(600); S = [s for s in a.ses() if s.get("own")]; t(f"{n}: buổi tự thêm được lưu", len(S) == 1 and S[0]["date"] == "2026-12-27" and S[0]["start"] == 900, S)
        a.nav(f"session-{S[0]['id']}"); t(f"{n}: mở được buổi học vừa thêm", "Buổi này không còn" not in p.inner_text("body")); a.click("main >> text=Đổi giờ"); a.d("Bắt đầu").fill("09:00"); a.d("Kết thúc").fill("10:00"); a.click("dialog button[type=submit]"); w(500); t(f"{n}: trùng giờ thì hỏi", "Trùng giờ" in p.inner_text("body")); p.locator("dialog").last.get_by_text("Hủy").click(); w(); a.d("Bắt đầu").fill("13:00"); a.d("Kết thúc").fill("14:00"); a.click("dialog button[type=submit]"); w(600); t(f"{n}: đổi giờ", next(s for s in a.ses() if s.get("own"))["start"] == 780)
        a.click("main >> text=Đổi giờ"); a.click("dialog >> text=Bỏ buổi này"); p.locator("dialog").last.locator("button[type=submit]").click(); w(600); t(f"{n}: bỏ buổi", not [s for s in a.ses() if s.get("own")]); p.locator(".toasts button").last.click(); w(500); t(f"{n}: hoàn tác bỏ buổi", len([s for s in a.ses() if s.get("own")]) == 1); a.end()

if part("quahan"): # câu mẫu trong yêu cầu: "Tôi chưa hoàn thành bài tập hôm qua"
    a = App(); p, w = a.p, a.w; a.js("""await st.put('tasks', { id: 'hq', title: 'Bài tập đến hạn hôm qua', type: 'hw', courseId: 'gt', due: '2026-12-22', dueTime: '23:59', est: 60, spent: 0, pri: 3, status: 'todo', docs: [], members: [] }); await st.settled();"""); a.nav("home"); p.get_by_role("button", name="Tôi bận").click(); a.click("dialog >> text=Tôi chưa hoàn thành bài tập hôm qua"); w(500); x = p.inner_text("dialog"); t("tìm ra bài tập quá hạn", "Bài tập đến hạn hôm qua" in x and "Buổi mới" in x, x[:700]); t("nói rõ là đã quá hạn, không đổi hạn", "đã quá hạn 22/12" in x and "không đổi hạn nộp" in x, x[-600:])
    a.click("dialog footer >> text=Áp dụng lịch mới"); w(700); S = [s for s in a.ses() if s.get("taskId") == "hq"]; t("có buổi làm bù trong ba ngày tới", len(S) == 1 and S[0]["status"] == "planned" and S[0].get("late") and S[0]["date"] <= "2026-12-26", S); t("hạn nộp giữ nguyên", a.rows("tasks")["hq"]["due"] == "2026-12-22"); a.nav("home"); t("buổi làm bù không bị báo nằm sau hạn", "nằm sau hạn" not in a.main()); a.nav("plan"); t("tên buổi ghi là làm bù", "(làm bù)" in a.main(), a.main()[:600]); a.end()

if part("hoi"): # trợ lý: "Hãy sắp xếp lại lịch học tuần này" khi không gọi được AI
    a = App(clock=dt.datetime(2026, 12, 24, 9, 0)); p, w = a.p, a.w; p.evaluate("window.__noai = true"); r = a.js("const c = await import('./js/logic/command.js'); return c.quickLoose('Hãy sắp xếp lại lịch học tuần này', { t: '2026-12-24', m: 540, courses: [], tasks: [] });"); t("câu sắp xếp lại lịch hiểu ngay", r and r["acts"] == [{"act": "replan"}], r)
    for q in ("Hôm nay tôi cần học gì?", "Tôi còn bao nhiêu deadline?", "Môn nào đang bị chậm tiến độ?", "Tôi nên ôn môn nào trước?"): t(f"trả lời tại chỗ: {q}", bool(a.js("const c = await import('./js/logic/command.js'), x = await import('./js/act.js'); const r = x.tell(c.quickLoose(arg, { t: '2026-12-24', m: 540, courses: [], tasks: [] })); return typeof r === 'string' && r.length > 10;", q)))
    a.end()

if part("tuan"): # Chủ Nhật và Thứ Hai: mời xem tổng kết tuần, xem rồi thì thôi
    a = App(clock=dt.datetime(2026, 12, 27, 20, 0)); p, w = a.p, a.w; a.nav("home"); b = a.main(); t("Chủ Nhật mời tổng kết", "Tổng kết tuần 21/12 – 27/12" in b, b[:400]); a.click("main >> text=Xem và chỉnh tuần tới"); w(500); x = p.inner_text("dialog"); t("mở đúng tuần", "Tổng kết tuần 21/12 – 27/12" in x, x[:200]); p.keyboard.press("Escape"); w(400); a.nav("tasks"); a.nav("home"); t("xem rồi thì không mời nữa", "Tổng kết tuần 21/12" not in a.main()); a.end()
    a = App(); a.nav("home"); t("giữa tuần không mời", "Tổng kết tuần" not in a.main()); a.end()
print(f"ĐẠT {ok}, SAI {len(bad)}", bad); print("Lỗi trong console:", errs[:5])
