# Kiểm thử mục Cải thiện: nhận xét có nên học cải thiện, môn nào trước, GPA mới khi chọn môn và mức điểm, mục tiêu, môn đang học lại, điểm chữ, quy chế khác, điện thoại, dữ liệu gửi AI.
import sys, os, re, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import App
only = set(sys.argv[1:]); ok = 0; bad = []; errs = App.errs
def t(name, cond, info=""):
    global ok
    if cond: ok += 1
    else: bad.append(name); print("  SAI:", name, str(info)[:600])
def part(n): return not only or n in only

U = "data/users/u_test1/os/"
# Sinh viên Bách khoa đã học bốn kỳ: 16 môn, một môn rớt. (tên, tín chỉ, điểm hệ 10, kỳ, thêm)
SV = [("Giải tích 1", 4, 5.2, 1), ("Vật lý 1", 4, 5.8, 1), ("Triết học Mác – Lênin", 3, 6.7, 1), ("Vẽ kỹ thuật", 3, 7.4, 1), ("Giải tích 2", 4, 3.6, 2), ("Cơ lý thuyết", 3, 6.1, 2), ("Trắc địa công trình", 3, 8.7, 2), ("Địa chất công trình", 3, 7.9, 2), ("Sức bền vật liệu", 3, 6.6, 3), ("Cơ học đất", 3, 8.2, 3), ("Xác suất và thống kê", 4, 7.1, 3), ("Vật liệu xây dựng", 3, 9.1, 3), ("Thủy lực", 3, 7.6, 4), ("Kết cấu bê tông cốt thép", 3, 8.4, 4), ("Anh văn 3", 2, 9.6, 4), ("Kinh tế chính trị", 2, 8.8, 4)]
def kho(cs, scheme="hcmut", **st):
    o = {U + "profile/main": dict(name="An", createdAt=1, semesterId="k5"), U + "settings/main": dict(onboarded=True, schemeId=scheme, **st)}
    for i in range(5): o[U + f"semesters/k{i+1}"] = dict(name=f"Học kỳ {i % 2 + 1}, {2024 + i // 2}–{2025 + i // 2}", order=i + 1, start="", end="")
    for i, (n, cr, f, s, *x) in enumerate(cs): o[U + f"courses/m{i}"] = {**dict(name=n, code="", credits=cr, final=f, comps=[], semesterId=f"k{s}", status="done", color=i % 8, createdAt=i + 1, level=3, difficulty=3), **(x[0] if x else {})}
    return o
def mo(o, tab="Cải thiện", dark=False, **a):
    x = App(seed=False, **a); x.p.evaluate("(o) => localStorage.setItem('mockdb', JSON.stringify(o))", o)
    if dark: x.p.evaluate("localStorage.setItem('slos:mode', 'dark')")
    x.p.reload(); x.w(900); x.nav("grades"); x.click(f"role=tab[name='{tab}']"); return x
def nx(a): return a.p.locator("section, .card").filter(has=a.p.locator("h2, h3", has_text=re.compile("^Nhận xét$"))).last.inner_text()
def kq(a): return re.sub(r"\s+", " ", a.p.locator("[role=status]").filter(has_text=re.compile("GPA")).first.inner_text()) # dòng kết quả khi chọn môn
def dong(a): return [re.sub(r"\s+", " ", x) for x in a.p.locator("table.rt tbody tr").all_inner_texts()]
def o(a, ten): return a.p.locator("table.rt tbody tr", has_text=ten).first.locator("input[type=checkbox]")
def tich(a): return [re.sub(r"\s+", " ", x.inner_text()).split(" Học kỳ")[0] for x in a.p.locator("table.rt tbody tr").all() if x.locator("input:checked").count()]
def muc(a, n): a.p.locator(f"[aria-label='Mức điểm khi học lại'] >> text='{n}'").first.click(); a.w(200)

if part("nx"): # nhận xét và số liệu, có mục tiêu và tổng tín chỉ
    a = mo(kho(SV, targetGrad=3.2, gradCredits=132)); p = a.p; x = nx(a)
    tabs = p.locator("[role=tab]").all_inner_texts(); t("mục Cải thiện đứng ngay sau Bảng điểm", tabs[:2] == ["Bảng điểm", "Cải thiện"], tabs)
    t("môn rớt được nhắc trước, nói rõ là học lại", x.index("Học lại trước: Giải tích 2.") < x.index("Nên học cải thiện 2 môn.") and "không phải học cải thiện" in x, x)
    # Tay: đã đạt 46 tín chỉ, 135 điểm. Cần (3,2 × 132 − 135) / 86 = 3,34. Hai môn 4 tín chỉ từ 1,5 và 2 lên 3,5 thêm 14 điểm: còn 3,18.
    t("nhận xét đúng số", all(k in x for k in ["3,20 (Giỏi)", "86 tín chỉ còn lại phải đạt trung bình 3,34", "2,93 hiện tại", "Giải tích 1 và Vật lý 1 lên B+", "chỉ cần trung bình 3,18"]), x)
    t("tín chỉ rớt còn dưới ngưỡng: chỉ ghi ở phần quy định", "5% thì hạng" not in x and "Bạn đã rớt 4 tín chỉ, bằng 3,0% tín chỉ của ngành." in a.main(), a.main()[-900:]); d = dong(a); t("môn rớt đứng đầu, rồi tới điểm thấp nhất", [re.split(r" Học kỳ", r)[0] for r in d] == ["Giải tích 2", "Giải tích 1", "Vật lý 1", "Cơ lý thuyết", "Sức bền vật liệu", "Triết học Mác – Lênin"], d)
    t("từng dòng: tín chỉ, điểm, mức tăng, nhận xét", d[1].endswith("4 5,2 (D+) 0,16 Nên cải thiện") and d[0].endswith("4 3,6 (F) 0,28 Phải học lại") and d[3].endswith("Chưa cần"), d)
    t("chọn sẵn môn rớt và môn nên cải thiện", tich(a) == ["Giải tích 2", "Giải tích 1", "Vật lý 1"], tich(a)); t("kết quả của các môn đang chọn", kq(a) == "3 môn, 12 tín chỉ: GPA toàn khóa từ 2,70 lên 3,26 (Giỏi). 82 tín chỉ còn lại cần trung bình 3,16 để đạt 3,20.", kq(a))
    # Đối chiếu: ghi thật ba lần học lại vào kỳ 5 rồi đọc GPA app tính ở đầu trang.
    a.js("for (const [n, c] of arg) await st.add('courses', { name: n, code: '', credits: c, final: 8, comps: [], semesterId: 'k5', status: 'done' });", [["Giải tích 2", 4], ["Giải tích 1", 4], ["Vật lý 1", 4]]); a.w(500); s = re.sub(r"\s+", " ", p.locator("dl.stats").inner_text()); t("học lại thật đạt 8 thì GPA tích lũy đúng bằng số đã báo", "GPA tích lũy 3,26" in s, s)
    x = nx(a); t("học xong thì nhận xét đổi theo", "Học lại trước" not in x and "82 tín chỉ còn lại, bạn cần trung bình 3,16" in x, x); a.end()

if part("chon"): # tự chọn môn và mức điểm
    a = mo(kho(SV, targetGrad=3.2, gradCredits=132)); p = a.p
    o(a, "Giải tích 2").uncheck(); a.w(150); t("bỏ một môn", kq(a).startswith("2 môn, 8 tín chỉ: GPA toàn khóa từ 2,70 lên 2,98 (Khá). 86 tín chỉ còn lại cần trung bình 3,18"), kq(a)); o(a, "Cơ lý thuyết").check(); a.w(150); t("thêm một môn", kq(a).startswith("3 môn, 11 tín chỉ") and tich(a) == ["Giải tích 1", "Vật lý 1", "Cơ lý thuyết"], (kq(a), tich(a)))
    muc(a, "A (8,5)"); t("đổi mức điểm vẫn giữ các môn đã chọn", tich(a) == ["Giải tích 1", "Vật lý 1", "Cơ lý thuyết"] and "3 môn, 11 tín chỉ" in kq(a), (tich(a), kq(a))); t("tên cột theo mức đang chọn", "Lên A, GPA tăng" in p.locator("table.rt thead").inner_text(), p.locator("table.rt thead").inner_text()); t("mức A: từng môn tăng nhiều hơn", dong(a)[1].endswith("5,2 (D+) 0,20 Nên cải thiện"), dong(a)[:2])
    muc(a, "B (7)"); x = nx(a); t("nhận xét tính lại theo mức B", "lên B thì" in x, x); [o(a, n).uncheck() for n in tich(a)]; a.w(200); t("không chọn môn nào thì nói cách dùng", "Đánh dấu môn trong bảng để xem GPA mới." in a.main())
    muc(a, "B+ (8)"); n0 = len(dong(a)); a.click("text=Hiện thêm 6 môn từ B trở lên"); d = dong(a); t("hiện cả môn từ B trở lên, trừ môn đã 4,0", len(d) == n0 + 6 and not any("Trắc địa" in r or "Vật liệu" in r for r in d), d); r = next(r for r in d if r.startswith("Cơ học đất")); t("môn đã ở mức đang chọn: không có ô chọn, nói rõ", r.endswith("8,2 (B+) – Đã từ B+") and p.locator("table.rt tbody tr", has_text="Cơ học đất").locator("input").count() == 0, r); a.click("text=Ẩn môn từ B trở lên"); t("ẩn lại", len(dong(a)) == n0)
    b = o(a, "Vật lý 1"); b.focus(); p.keyboard.press("Space"); a.w(150); t("chọn bằng bàn phím", tich(a) == ["Vật lý 1"], tich(a)); t("đổi mục rồi quay lại không mất dữ liệu điểm", len(a.rows("courses")) == 16); a.end()

if part("mt"): # chưa đặt mục tiêu, chưa có tổng tín chỉ; đặt xong thì nhận xét theo
    a = mo(kho(SV)); p = a.p; x = nx(a); t("chưa đặt mục tiêu: lấy mốc kế tiếp và nói rõ", "Bạn chưa đặt mục tiêu tốt nghiệp, nên app tính theo mốc kế tiếp: Giỏi, từ 3,20." in x and "App chưa biết tổng số tín chỉ của ngành" in x, x); t("chưa có tổng tín chỉ thì không bịa phần còn lại", "tín chỉ còn lại" not in kq(a) and "tín chỉ còn lại" not in x, (kq(a), x))
    a.click("main button:has-text('Đặt mục tiêu tốt nghiệp')"); t("nút dẫn sang mục Mục tiêu", p.locator("role=tab[name='Mục tiêu']").get_attribute("aria-selected") == "true"); c = p.locator(".card, section").filter(has=p.locator("h2, h3", has_text="Mục tiêu tốt nghiệp")).last; c.get_by_label("GPA (hệ 4)").fill("3,2"); c.get_by_label("Tổng tín chỉ").fill("132"); a.w(200); m = c.inner_text()
    t("mục Mục tiêu và mục Cải thiện ra cùng một số, môn rớt không bị tính hai lần", "3,34" in m and "86 tín chỉ" in m, m); a.click("text=Lưu mục tiêu"); a.click("role=tab[name='Cải thiện']"); x = nx(a); t("nhận xét theo mục tiêu vừa đặt", "Mục tiêu tốt nghiệp của bạn là 3,20 (Giỏi)." in x and "trung bình 3,34" in x and "Đổi mục tiêu" in x, x); a.end()
    a = mo(kho(SV, targetGrad=2.5, gradCredits=132)); x = nx(a); t("mục tiêu thấp: nói chưa cần, không xúi học lại", "Chưa cần học cải thiện." in x and "Nên học cải thiện" not in x and "Nên cải thiện" not in "".join(dong(a)), x); a.end()
    a = mo(kho([(n, c, 9.2, k) for n, c, _, k in SV], targetGrad=3.6, gradCredits=132)); m = a.main(); t("toàn 4,0: không có bảng môn, không báo lỗi", "cần học cải thiện" in m and a.p.locator("table.rt").count() == 0 and "NaN" not in m, m[-900:]); a.end()
    a = mo(kho(SV, targetGrad=3.2, gradCredits=132, base=dict(credits=40, gpa4=2.4))); x = nx(a); t("có phần học trước khi dùng app: nói phần chưa xét", "Học lại trước" in x and re.search(r"App chưa xét 40 tín chỉ|Nên học cải thiện \d+ môn", x), x); a.end()

if part("ha"): # rớt quá ngưỡng thì hạng Giỏi bị hạ dù GPA đủ
    X = [*SV, ("Cơ học đất", 3, 3.1, 2), ("Thủy lực", 3, 2.5, 2)] # hai môn từng rớt, sau đó học lại đạt: 4 + 3 + 3 = 10 tín chỉ, 7,6%
    a = mo(kho(X, targetGrad=3.2, gradCredits=132)); x = nx(a); t("quá 5%: cảnh báo ngay trong nhận xét", "Bạn đã rớt 10 tín chỉ, bằng 7,6% tín chỉ của ngành." in x and "hạng Giỏi bị hạ một mức dù GPA đủ" in x and "Học cải thiện không gỡ được" in x, x); s = a.js("return d.stateText();"); t("AI cũng nhận cảnh báo này", "hạng Giỏi bị hạ một mức" in s); a.end()
    a = mo(kho(X, targetGrad=2.5, gradCredits=132)); x = nx(a); t("nhắm hạng Khá thì không cảnh báo", "bị hạ một mức" not in x, x); a.end()
    a = mo(kho(X, scheme="bgd56", targetGrad=3.2, gradCredits=132)); x = nx(a); m = a.main(); t("Thông tư 56/2026: ngưỡng 10%", "bị hạ một mức dù" not in x and "Theo Bộ GD&ĐT, Thông tư 56/2026, số tín chỉ phải học lại vượt 10% của ngành thì hạng Giỏi, Xuất sắc bị hạ một mức." in m, m[-700:]); a.end()

if part("trong"): # chưa có điểm, chỉ có môn rớt
    a = mo(kho([])); p = a.p; t("chưa có điểm: chỉ chỗ nhập", "Chưa có môn nào đủ điểm" in a.main(), a.main()); a.click("main >> text=Mở Bảng điểm"); t("nút mở Bảng điểm", p.locator("table.gb").count() == 1); t("bảng điểm trống thì không hiện lối sang Cải thiện", "Có nên học cải thiện?" not in a.main()); a.end()
    a = mo(kho([("Giải tích 1", 4, 3.2, 1)])); x = nx(a); t("chỉ có môn rớt: chỉ nói học lại", "Học lại trước: Giải tích 1." in x and "Chưa có môn nào đạt" not in x and "mục tiêu" not in x, x); t("một môn rớt lên B+", kq(a).startswith("1 môn, 4 tín chỉ: GPA toàn khóa từ 0,00 lên 3,50"), kq(a)); a.end()
    a = mo(kho(SV), "Bảng điểm"); a.click("main >> text=Có nên học cải thiện? >> visible=true"); t("lối vào từ bảng điểm", a.p.locator("role=tab[name='Cải thiện']").get_attribute("aria-selected") == "true" and "Nhận xét" in a.main()); a.end()

if part("rong"): # học kỳ hiện tại chưa có môn: mở mọi mục hai lượt, không mục nào hỏng
    for ten, x in (("chưa có môn nào", kho([])), ("kỳ này chưa có môn", kho(SV)), ("có đủ", kho([*SV, ("Nền móng", 3, 8, 5)]))):
        a = mo(x, "Bảng điểm"); hong = []
        for n in ["Từng môn", "Cải thiện", "Từng môn", "Mô phỏng", "Từng môn", "Mục tiêu", "Tốt nghiệp", "Lịch sử", "Bảng điểm", "Từng môn", "Bảng điểm"]:
            a.click(f"role=tab[name='{n}']"); hong += [n] if "Trang này gặp lỗi" in a.p.inner_text("body") else []
            if hong: break
        t(f"{ten}: đổi qua lại mọi mục không hỏng trang", not hong and not a.k.err, (hong, a.k.err[:2])); a.end()
    a = mo(kho([]), "Từng môn"); a.click("main .empty >> text=Thêm môn"); t("kỳ chưa có môn: nút Thêm môn mở form", "Thêm môn" in a.p.inner_text("dialog")); a.end()

if part("lai"): # đang học lại một môn: tính môn đó trước, không gợi ý trùng
    a = mo(kho([*SV, ("Giải tích 1", 4, None, 5, dict(status="active"))], targetGrad=3.2, gradCredits=132)); x = nx(a); d = dong(a); t("nhận xét tính cả môn đang học lại", "Nên học cải thiện thêm 1 môn." in x and "Bạn đang học lại Giải tích 1, app tính là sẽ đạt B+. Đưa thêm Vật lý 1 lên B+" in x and "3,18" in x, x); t("đánh dấu môn đang học lại", d[1].endswith("Đang học lại") and "Giải tích 1" in tich(a), d); a.end()
    a = mo(kho([*SV, ("Giải tích 2", 4, None, 5, dict(status="active"))], targetGrad=3.2, gradCredits=132)); x = nx(a); t("môn rớt đang học lại thì không nhắc học lại nữa", "Học lại trước" not in x and dong(a)[0].endswith("Đang học lại"), (x, dong(a)[:1])); a.end()

if part("qc"): # điểm chữ, quy chế khác, quy chế lấy lần cuối, tên môn có mã
    B = [dict(name="", **{})]; a = mo(kho([("Toán cao cấp", 3, None, 1, dict(letter="D", status="done")), ("<img src=x onerror=alert(1)>", 3, 6, 1), ("Tin học đại cương", 2, 8.6, 1)], scheme="bgd08", targetGrad=3.2, gradCredits=120)); p = a.p; m = a.main(); d = dong(a); t("môn chỉ có điểm chữ", d[0].startswith("Toán cao cấp") and " D " in d[0] and "NaN" not in m and "undefined" not in m, d); t("tên môn có thẻ HTML chỉ là chữ", "<img src=x onerror=alert(1)>" in m and p.locator("main img").count() == 0); t("quy chế khác: nói tùy từng trường, không dùng quy định của Bách khoa", "do từng trường quy định" in m and "Bách khoa" not in m, m[-700:]); t("mức điểm theo quy chế đang chọn", p.locator("[aria-label='Mức điểm khi học lại']").inner_text().split("\n") == ["B (7)", "A (8,5)"], p.locator("[aria-label='Mức điểm khi học lại']").inner_text()); a.end()
    LAST = dict(id="custom", name="Trường khác", bands=[dict(min=8.5, letter="A", gp=4), dict(min=7, letter="B", gp=3), dict(min=5.5, letter="C", gp=2), dict(min=4, letter="D", gp=1), dict(min=0, letter="F", gp=0)], passMin=4, compStep=0, totalDigits=1, gpaDigits=2, retake="last", classes=[dict(min=3.2, label="Giỏi"), dict(min=2.5, label="Khá"), dict(min=0, label="Trung bình")]); a = mo(kho(SV, scheme="custom", targetGrad=3.2, gradCredits=132, **{"scheme_": 1}) | {U + "settings/main": dict(onboarded=True, schemeId="custom", scheme=LAST, targetGrad=3.2, gradCredits=132)}); m = a.main(); t("quy chế lấy điểm lần cuối: cảnh báo GPA có thể giảm", "lấy điểm lần học cuối: học lại mà thấp hơn thì GPA giảm" in m, m[-900:]); a.end()
    a = mo(kho(SV)); L = a.p.locator("main a[href^='https://']").all(); t("Bách khoa: hai nguồn, mở thẻ mới an toàn", len(L) == 2 and all(x.get_attribute("target") == "_blank" and "noopener" in x.get_attribute("rel") for x in L) and "lấy lần điểm cao nhất" in a.main(), len(L)); a.end()

if part("dt"): # điện thoại, khung cạnh cuộc trò chuyện, nền tối
    X = [*SV, ("Phân tích kết cấu công trình ngầm bằng phương pháp phần tử hữu hạn trong môi trường đất yếu", 3, 5.6, 4)]
    a = mo(kho(X, targetGrad=3.2, gradCredits=132), w=390, h=844, mobile=True, dark=True); p = a.p; t("điện thoại: không tràn ngang", a.k.wide() <= 0, a.k.wide()); b = p.locator("table.rt tbody tr", has_text="Vật lý 1").first; t("điện thoại: mỗi môn là một thẻ, có tên cột", b.locator("td").nth(1).evaluate("(e) => getComputedStyle(e, '::before').content") not in ("none", '""'), b.inner_text()); c = b.locator("label").bounding_box(); t("điện thoại: vùng chạm của ô chọn đủ lớn", c["height"] >= 40 and c["width"] >= 100, c); b.locator("label").tap(); a.w(200); t("điện thoại: chạm để bỏ chọn", "Vật lý 1" not in tich(a), tich(a)); a.end()
    for w in (320, 447, 760, 1024): a = mo(kho(X, targetGrad=3.2, gradCredits=132), w=w, h=900); a.click("text=môn từ B trở lên"); t(f"khung {w}: không tràn ngang", a.k.wide() <= 0, a.k.wide()); a.end()

if part("ai"): # AI nhận đúng câu nhận xét app đã tính
    a = mo(kho(SV, targetGrad=3.2, gradCredits=132)); x = nx(a); s = a.js("return d.stateText();"); L = next((l for l in s.split("\n") if l.startswith("HỌC CẢI THIỆN")), ""); t("AI nhận cùng câu nhận xét với màn hình", "Nên học cải thiện 2 môn." in L and "chỉ cần trung bình 3,18" in L and "Môn rớt phải học lại: Giải tích 2." in L and "Giải tích 1 (4 tín chỉ, D+)" in L, L); a.end()
    a = mo(kho([])); s = a.js("return d.stateText();"); t("chưa có điểm thì không gửi mục này", "HỌC CẢI THIỆN" not in s); a.end()

t("không lỗi trong console", not errs, errs[:4])
print(f"ĐẠT {ok}, SAI {len(bad)}", bad)
