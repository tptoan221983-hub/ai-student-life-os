import test from "node:test"; import assert from "node:assert/strict";
import * as TR from "../app/js/logic/transcript.js"; import * as IC from "../app/js/logic/ics.js"; import * as AT from "../app/js/logic/attend.js"; import * as DG from "../app/js/logic/degree.js";
import * as AN from "../app/js/logic/anki.js"; import * as ST from "../app/js/logic/stats.js"; import * as SP from "../app/js/logic/speak.js"; import * as SH from "../app/js/logic/share.js"; import * as ML from "../app/js/logic/mail.js"; import * as G from "../app/js/logic/gpa.js";

test("Học kỳ: nhận nhiều cách viết, không đoán bừa", () => {
  const n = (s) => { const r = TR.semOf(s); return r && `${r.y}.${r.k}`; };
  for (const s of ["Học kỳ 1 Năm học 2024-2025", "HK241", "20241", "HK1 24-25", "2024.1", "2024-2025/1", "1/2024-2025", "HK 1 (2024-2025)", "Học kỳ I, 2024–2025"]) assert.equal(n(s), "2024.1", s);
  assert.equal(n("Học kỳ hè 2024-2025"), "2024.3"); for (const s of ["Học kỳ 2", "Khóa 2024-2028", "Năm học 2024-2025", "Lịch sử 2024", ""]) assert.equal(n(s), null, s);
  assert.deepEqual(TR.semOrder([{ id: "a", name: "Học kỳ 1, 2026–2027", order: 1 }, { id: "b", name: "Học kỳ 2, 2024–2025", order: 2 }, { id: "c", name: "HK1 24-25", order: 3 }]).map((x) => x.id), ["c", "b", "a"]);
});
test("Bảng điểm dán: tách học kỳ, bỏ dòng tổng kết, ô trống không thành 0", () => {
  const r = TR.parseTable("Năm học: 2023-2024\nHọc kỳ: 1\nMã MH\tTên môn học\tSố TC\tĐiểm tổng kết\tĐiểm chữ\nA1\tToán\t4\t8,5\tA\nA2\tLý\t3\t\t\nTrung bình học kỳ\t\t\t7.9\nHọc kỳ: 2\nA3\tThể dục, thể chất\t0\t7\tB\nA4\tTiếng Anh\t3\t\tB+\nA5\tHóa\t3\t\tRT\nĐiểm trung bình tích lũy hệ 4: 3.12\nSố tín chỉ tích lũy: 45");
  assert.equal(r.items.length, 5); assert.deepEqual(r.cum, { g4: 3.12, cr: 45 }); const t = TR.tidyRows(r.items);
  assert.deepEqual(t.map((x) => x.key), [20231, 20231, 20232, 20232, 20232]); assert.equal(t[0].s10, 8.5); assert.equal(t[1].s10, null); assert.equal(t[1].on, false); assert.equal(t[2].noGpa, true); assert.equal(t[3].letter, "B+"); assert.equal(t[3].on, true); assert.equal(t[4].why, "Đã rút môn");
  assert.equal(TR.parseTable("Tôi được 9 điểm môn Toán"), null); assert.deepEqual(TR.parseTable('Mã HP,Tên HP,Tín chỉ,Điểm hệ 10\nX1,"Giải tích, I",4,5.5').items.map((x) => [x.name, x.s10]), [["Giải tích, I", 5.5]]);
});
test("Bảng điểm: ghép môn đã có theo học kỳ, không ghi đè âm thầm", () => {
  const sems = [{ id: "s1", name: "HK241" }], cs = [{ id: "c1", code: "mt 1003", name: "GT1", semesterId: "s1", final: 8.5 }, { id: "c2", code: "PH1", name: "Lý", semesterId: "s1", final: 6 }], res = (c) => ({ complete: true, total: c.final });
  const r = TR.matchRows(TR.tidyRows([{ y: 2024, k: 1, code: "MT1003", name: "Giải tích 1", s10: 8.5 }, { y: 2024, k: 1, code: "PH1", name: "Lý", s10: 7 }, { y: 2023, k: 1, code: "PH1", name: "Lý", s10: 4 }]), cs, sems, res);
  assert.deepEqual(r.map((x) => [x.ex || null, x.on]), [["c1", false], ["c2", false], [null, true]]); assert.match(r[1].why, /App đang ghi 6/);
});
test("Môn chỉ có điểm chữ vẫn vào GPA, không bịa điểm hệ 10", () => {
  const sc = G.PRESETS.hcmut, c = { id: "a", credits: 3, name: "X", letter: "B+", comps: [] }, r = G.courseResult(c, sc); assert.equal(r.gp, 3.5); assert.equal(r.total, null); assert.equal(G.totalText(r), "B+");
  const g = G.gpaOf([c, { id: "b", credits: 3, name: "Y", final: 8, comps: [] }], sc); assert.equal(g.gpa4, 3.5); assert.equal(g.gpa10, 8); assert.equal(G.courseResult({ letter: "Z", comps: [] }, sc).complete, false); assert.equal(G.courseResult({ letter: "F", comps: [] }, sc).pass, false);
});
const ICS = (b) => `BEGIN:VCALENDAR\r\n${b.replace(/\n/g, "\r\n")}\r\nEND:VCALENDAR`;
test(".ics: hạn Moodle, mốc mở bài, lặp tuần, dòng gập, hạn đổi", () => {
  const D = { courses: [{ id: "c1", code: "MT1005", name: "Giải tích 2" }], today: "2026-12-22" }, one = (b, x = {}) => IC.icsItems(IC.parseIcs(ICS(b)), { ...D, ...x })[0];
  const due = "BEGIN:VEVENT\nUID:1@l\nSUMMARY:Bài tập\n  số 3 is due\nDTSTART:20270105T100000\nDTEND:20270105T100000\nCATEGORIES:MT1005_HK261\nBEGIN:VALARM\nDESCRIPTION:x\nEND:VALARM\nEND:VEVENT", a = one(due);
  assert.deepEqual([a.group, a.title, a.date, a.time, a.courseId], ["task", "Bài tập số 3", "2027-01-05", "10:00", "c1"]);
  assert.equal(one(due, { tasks: [{ id: "t", ics: "1@l", due: "2027-01-05", dueTime: "10:00", title: "x" }] }).group, "skip"); assert.deepEqual(one(due, { tasks: [{ id: "t", ics: "1@l", due: "2027-01-03", dueTime: "10:00", title: "x" }] }).old, { id: "t", due: "2027-01-03", time: "10:00" });
  assert.equal(one("BEGIN:VEVENT\nUID:2\nSUMMARY:Quiz mở\nDTSTART:20270105T100000\nEND:VEVENT").group, "skip"); assert.equal(one("BEGIN:VEVENT\nUID:2\nSUMMARY:Bài tập chuyển động\nDTSTART:20270105T100000\nEND:VEVENT").type, "hw");
  const w = one("BEGIN:VEVENT\nUID:3\nSUMMARY:Họp\nDTSTART:20270104T190000\nDTEND:20270104T203000\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=5\nEND:VEVENT"); assert.deepEqual(w.rule, { days: [1, 3], from: "2027-01-04", to: "2027-01-18", every: 1 }); assert.equal(w.end, "20:30");
  assert.equal(one("BEGIN:VEVENT\nUID:4\nSUMMARY:Lớp\nDTSTART:20270104T190000\nDTEND:20270104T200000\nRRULE:FREQ=MONTHLY\nEND:VEVENT").rule, null); assert.equal(one("BEGIN:VEVENT\nUID:t@student-life-os\nSUMMARY:Tự học\nDTSTART:20270104T190000\nDTEND:20270104T200000\nEND:VEVENT").group, "skip"); assert.deepEqual(IC.parseIcs("rác"), []);
});
test("Chuyên cần: phần trăm theo thời lượng, ngưỡng đúng biên", () => {
  const occ = Array.from({ length: 15 }, () => ({ start: 420, end: 550 })), it = (n, kind = "absent") => Array.from({ length: n }, () => ({ kind, start: 420, end: 550 })), s = (n, r) => { const a = AT.attendance(occ, it(n), r); return [a.state, a.left]; };
  assert.deepEqual([0, 2, 3, 4].map((n) => s(n, { type: "pct", v: 20 })), [["ok", 3], ["near", 1], ["last", 0], ["over", 0]]); assert.deepEqual(s(2, { type: "count", v: 2 }), ["last", 0]); assert.deepEqual(s(1, null), ["none", null]); assert.equal(AT.attendance([], [], { type: "pct", v: 20 }).state, "nototal");
  assert.equal(AT.attendance([{ start: 0, end: 300 }, { start: 0, end: 100 }, { start: 0, end: 100 }], [{ kind: "absent", start: 0, end: 300 }], { type: "pct", v: 50 }).state, "over"); assert.equal(AT.attendance(occ, it(4, "late"), { type: "count", v: 3, late: 0.5 }).lost, 2);
  const R = (t) => { const r = AT.ruleFrom(t); return r && `${r.type}${r.v}`; }; assert.equal(R("Vắng quá 20% số tiết sẽ bị cấm thi"), "pct20"); assert.equal(R("Phải tham dự tối thiểu 80% số buổi"), "pct20"); assert.equal(R("Vắng từ 3 buổi trở lên không được dự thi"), "count2"); assert.equal(R("Vắng quá 3 buổi thì cấm thi"), "count3"); assert.equal(R("Chuyên cần 10%"), null); assert.equal(R(null), null);
});
test("Lộ trình tốt nghiệp: tiên quyết, học lại, tự chọn đủ thì thôi", () => {
  const I = (code, credits, term, pre = [], x = {}) => ({ id: code, code, name: "Môn " + code, credits, term, req: true, pre: pre.map((p) => ({ c: p, k: "tq" })), ...x }), cur = { items: [I("A1", 4, 1), I("A2", 4, 2, ["A1"]), I("A3", 3, 3, ["A2"]), I("A4", 3, 4, ["A3"]), I("F1", 3, 1), I("E1", 2, 4, [], { req: false, group: "TC" }), I("E2", 2, 4, [], { req: false, group: "TC" })], needs: { TC: 2 } };
  const cs = [{ id: 1, code: "a 1", name: "x", semesterId: "s1", status: "done", r: { complete: true, pass: true, gp: 3 }, credits: 4 }, { id: 2, code: "A2", name: "y", semesterId: "s2", status: "active", r: { complete: false }, credits: 4 }, { id: 3, code: "F1", name: "z", semesterId: "s1", status: "done", r: { complete: true, pass: false, gp: 0 }, credits: 3 }], d = DG.degree(cur, cs, (c) => c.r, "s2"), S = Object.fromEntries(d.items.map((i) => [i.code, i]));
  assert.deepEqual(["A1", "A2", "F1", "A3"].map((k) => S[k].status), ["pass", "learning", "fail", "open"]); assert.ok(S.A3.locked && S.A3.soon); assert.ok(S.A4.locked && !S.A4.soon); assert.equal(d.have, 4); assert.equal(d.total, 19); assert.deepEqual(DG.chain(d.items).map((i) => i.code), ["A2", "A3", "A4"]);
  assert.deepEqual(DG.suggest(d, 20).pick.map((i) => i.code), ["F1", "A3", "E1"]); assert.deepEqual(DG.suggest(d, 5).pick.map((i) => i.code), ["F1", "E1"]);
  const loop = DG.degree({ items: [I("L1", 3, 1, ["L2"]), I("L2", 3, 1, ["L1"])] }, [], () => null, "s"); assert.ok(DG.chain(loop.items).length <= 2); assert.equal(DG.parseCurriculum("không có bảng"), null);
});
test("Anki: khứ hồi không mất chữ, công thức, dấu ngoặc kép", () => {
  const cards = [{ id: "x1", q: 'Khi nào "AB" tồn tại?', a: "$a<b$ & $\\frac{1}{2}$\nhai dòng" }, { id: "x2", q: "$$x^2$$", a: "5 $ và 6 $" }], t = AN.toAnki([{ course: "Đại số: A", title: "Ma::trận", cards }]); assert.ok(t.startsWith("#separator:tab\n#html:true\n#guid column:1\n")); const b = AN.fromAnki(t); assert.equal(b[0].q, cards[0].q); assert.equal(b[0].a, cards[0].a); assert.equal(b[1].q, "$x^2$"); assert.equal(b[1].a, cards[1].a); assert.equal(b[0].deck, "Ma:trận");
  assert.deepEqual(AN.fromAnki("a;b\nc;d").map((x) => x.q + x.a), ["ab", "cd"]); assert.deepEqual(AN.fromAnki("một dòng"), []); assert.equal(AN.fromAnki("q\t<b>đậm</b><script>x</script>")[0].a, "đậmx");
});
test("Chuỗi ngày: hôm nay chưa học chưa đứt, ngày nghỉ theo kế hoạch không đứt", () => {
  const L = (d, min = 30) => ({ date: d, min }), t = "2026-12-22"; assert.deepEqual(ST.streak([L("2026-12-20"), L("2026-12-21")], [], t), { now: 2, best: 2, today: false }); assert.equal(ST.streak([L("2026-12-19"), L("2026-12-21")], [], t).now, 1); assert.equal(ST.streak([L("2026-12-19"), L("2026-12-21")], [{ date: "2026-12-19" }, { date: "2026-12-21" }], t).now, 2); assert.equal(ST.streak([L("2026-12-22", 10)], [], t).now, 0);
  const h = ST.heat([L(t, 200)], t, 12); assert.equal(h.length, 12); assert.equal(h.at(-1).days[1].lv, 4); assert.equal(h.at(-1).days[2].lv, null);
});
test("Đọc thành lời: công thức thành tiếng Việt, không lọt ký hiệu LaTeX", () => {
  assert.equal(SP.tex("a^2+b^2=c^2"), "a bình phương cộng b bình phương bằng c bình phương"); assert.equal(SP.tex("\\int_0^1 x dx"), "tích phân từ 0 đến 1 của x d x"); assert.match(SP.tex("\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}"), /hàng 1: a, b; hàng 2: c, d/); assert.equal(SP.tex("\\\\frac{1}{2}"), "1 trên 2"); assert.equal(SP.tex("\\sqrt[3]{x}"), "căn bậc 3 của x");
  const p = SP.plain("## Tiêu đề\n**Đậm** $\\frac{a}{b}$ [[D1:2]]\n```svg\n<svg/>\n```\n| A | B |\n|---|---|\n| 1 | 2 |"); assert.ok(!/[\\$#*|\[\]]/.test(p), p); assert.match(p, /a trên b/); const l = SP.lines("Câu này dài vừa. ".repeat(900)); assert.ok(l.every((x) => x.length <= 1200) && l.length > 5); assert.ok(SP.lines("x".repeat(5000)).every((x) => x.length <= 1200)); assert.deepEqual(SP.lines(""), []);
});
const QS = [{ id: "q1", type: "mcq", q: "a", o: ["1", "2", "3", "4"], k: 1, topicId: "t1" }, { id: "q2", type: "tf", q: "b", k: true, topicId: "t1" }, { id: "q3", type: "fill", q: "c", k: ["12,5"], topicId: "t2" }, { id: "q4", type: "essay", q: "d", topicId: "t2" }];
test("Học nhóm: mã kết quả, dòng chat, mã lạ và dữ liệu bẩn", () => {
  const c = SH.encodeResult({ e: "x", n: "Lan".repeat(30), a: { q1: 1, q2: true, q3: "12.5", bad: 1 }, s: 9e9 }), r = SH.readReplies(`${c}\nMinh: 1B 2S\nHà: 1.a, 2-đ\nmai học lúc 7: ok\n${SH.encodeResult({ e: "khác", n: "K", a: {} })} KQ1.!!!`, { id: "x" }, QS);
  assert.equal(r.list.length, 3); assert.ok(r.list[0].name.length <= 40); assert.equal(r.list[0].ans.bad, undefined); assert.equal(r.list[0].sec, 86400); assert.deepEqual(r.list[2].ans, { q1: 0, q2: true }); assert.equal(r.bad.length, 1);
  const k = SH.compare(QS, r.list); assert.deepEqual(k.members.map((m) => [m.ok, m.total]), [[3, 3], [1, 2], [1, 2]]); assert.equal(k.topics.find((x) => x.t === "t2").rate, 100); assert.equal(SH.right(QS[2], "12,49"), true); assert.equal(SH.right(QS[2], "13"), false);
  assert.equal(SH.textExam("Đề", QS, 10).n, 2); assert.equal(SH.readShared('{"app":"khác"}'), null); assert.equal(SH.readShared("<html>"), null); const s = SH.readShared(JSON.stringify({ app: SH.APP, kind: "exam", items: [{ id: "a", type: "mcq", q: "x", o: ["1", "2"], k: 7 }, { id: "b", type: "mcq", q: "x", o: ["1", "2"], k: 1, src: { d: "lạ" } }] })); assert.equal(s.items.length, 1); assert.equal(s.items[0].src, null);
});
test("Gmail: bộ lọc sạch, câu trích phải khớp thư, không tự chọn mục không chắc", () => {
  const q = ML.gmailQuery({ from: "hcmut.edu.vn, @gv.edu.vn) OR in:trash", days: 900, kw: false }); assert.match(q, /^newer_than:60d -in:sent \{from:hcmut\.edu\.vn from:gv\.edu\.vn/); assert.ok(!/[()]/.test(q)); assert.equal(ML.threadsOf({}).length, 0); assert.equal(ML.threadsOf({ threads: [{ id: "1", viewUrl: "javascript:x", messages: [{ subject: "a" }] }] })[0].url, null);
  assert.equal(ML.bodyOf({ messages: [{ plaintextBody: "Mới\nVào T2, 1 thg 12, 2026 An <a@b.c> đã viết:\n> cũ" }] }), "Mới"); const B = { 1: "Hạn nộp là 17:00 ngày 28/12." }, I = (x) => ML.mailItems([{ m: 1, kind: "task", title: "Nộp bài tập lớn", date: "2026-12-28", time: "17:00", courseId: "", quote: "Hạn nộp là 17:00 ngày 28/12", ...x }], { today: "2026-12-22", bodies: B, tasks: [{ id: "t", title: "Nộp bài tập lớn", due: "2026-12-30", dueTime: "17:00", courseId: "" }] })[0];
  assert.deepEqual([I({}).on, I({}).old.due], [true, "2026-12-30"]); assert.equal(I({ quote: "bịa ra một câu khác hẳn" }).on, false); assert.equal(I({ unsure: true }).on, false); assert.equal(I({ date: null }).kind, "info"); assert.equal(I({ date: "2026-12-01" }).on, false); assert.equal(I({ kind: "off", title: "Nghỉ" }).on, false);
});

test("câu báo bận tiếng Việt: đúng ngày, đúng buổi, đúng khoảng", async () => {
  const { parseBusy } = await import("../app/js/logic/nl.js"), t = "2026-12-23", D = (n) => new Date(Date.UTC(2026, 11, 23 + n)).toISOString().slice(0, 10), W = [0, 1439];
  const CASES = [
   ["Hôm nay tôi bận từ 14h đến 20h", [[0, 840, 1200]]], ["Ngày mai tôi có việc đột xuất", [[1, ...W]]], ["Tuần này tôi không thể học vào buổi tối", [0, 1, 2, 3, 4].map((d) => [d, 1080, 1439])], ["Tôi muốn nghỉ một ngày", [[0, ...W]]],
   ["Chiều mai từ 2h đến 5h tôi đi khám bệnh", [[1, 840, 1020]]], ["2h đến 5h chiều thứ 5 tôi họp nhóm", [[1, 840, 1020]]], ["Tối 25/12 tôi đi chơi", [[2, 1080, 1439]]], ["Từ 25/12 đến 28/12 tôi về quê", [2, 3, 4, 5].map((d) => [d, ...W])],
   ["Thứ 2 đến thứ 4 tuần sau tôi đi du lịch", [5, 6, 7].map((d) => [d, ...W])], ["Sau 5h chiều nay tôi bận", [[0, 1020, 1439]]], ["Từ 7 đến 9h tối mai tôi bận", [[1, 1140, 1260]]], ["Cuối tuần này tôi bận", [[3, ...W], [4, ...W]]], ["Sáng mai tôi bận", [[1, 360, 720]]],
   ["mai bận 8h-10h", [[1, 480, 600]]], ["Hôm nay bận đến 3h chiều", [[0, 0, 900]]], ["Ngày 5 tháng 1 tôi bận", [[13, ...W]]], ["30/12 và 2/1 tôi nghỉ", [[7, ...W], [10, ...W]]], ["Trưa nay 11h30 đến 13h tôi bận", [[0, 690, 780]]], ["3 ngày tới tôi bận", [0, 1, 2].map((d) => [d, ...W])],
   ["Tối nay từ 7h30 đến 9h tôi có việc", [[0, 1170, 1260]]], ["Đêm nay tôi trực từ 22h đến 2h sáng", [[0, 1320, 1439]]], ["Hôm nay từ 14h tôi bận", [[0, 840, 1439]]], ["Chủ nhật này không học", [[4, ...W]]], ["Thứ sáu tuần sau bận buổi chiều", [[9, 720, 1080]]],
   ["Tôi bận cả ngày mai", [[1, ...W]]], ["Tối thứ 2, 4, 6 tuần sau tôi đi làm", [5, 7, 9].map((d) => [d, 1080, 1439])], ["Tôi ngày mai có việc bận", [[1, ...W]]], ["Chiều t7 tôi bận", [[3, 720, 1080]]], ["Từ nay đến ngày 27/12 tôi bận buổi tối", [0, 1, 2, 3, 4].map((d) => [d, 1080, 1439])],
   ["Mai tôi bận", [[1, ...W]]], ["Thứ 7 và chủ nhật tôi về quê", [[3, ...W], [4, ...W]]], ["hom nay toi ban tu 14h den 20h", [[0, 840, 1200]]], ["toi mai ban", [[1, 1080, 1439]]], ["Mai mình đi làm từ 17:00 đến 21:00", [[1, 1020, 1260]]], ["Thứ 3 tới tôi bận", [[6, ...W]]], ["Hôm nay từ 9h sáng đến 3h chiều tôi bận", [[0, 540, 900]]], ["Tối mai 7h đến 9h tôi họp", [[1, 1140, 1260]]], ["Mai tôi thi lúc 7h đến 9h", [[1, 420, 540]]], ["Ngày kia tôi bận buổi sáng và buổi tối", [[2, 360, 720], [2, 1080, 1439]]], ["Ngày 24, 25 tháng 12 tôi bận", [[1, ...W], [2, ...W]]], ["Tuần sau tôi bận từ thứ 2 đến thứ 4", [5, 6, 7].map((d) => [d, ...W])],
  ];
  for (const [s, want] of CASES) assert.deepEqual(parseBusy(s, t)?.items?.map((x) => [x.date, x.start, x.end]), want.map(([d, a, b]) => [D(d), a, b]), s);
  assert.deepEqual(parseBusy("Mai tôi họp nhóm lúc 9h", t).items, [{ date: D(1), start: 540, end: 660 }]); assert.equal(parseBusy("Mai tôi họp nhóm lúc 9h", t).unsure, "end"); assert.equal(parseBusy("Ngày mai tôi có việc đột xuất", t).unsure, "day");
  for (const s of ["", "Hôm nay tôi rảnh", "Đầu tuần sau tôi bận", "Từ 8h thứ 2 đến 10h thứ 4 tôi bận", "Tôi học tối đa mấy tiếng", "Hôm nay đi với bạn"]) assert.equal(parseBusy(s, t), null, s);
  assert.deepEqual(parseBusy("Tôi chưa hoàn thành bài tập hôm qua", t), { intent: "missed", dates: [D(-1)] }); assert.equal(parseBusy("Tôi muốn nghỉ một ngày", t).intent, "rest");
});

test("tên kỳ thi không bị lặp chữ Thi", async () => {
  const { thi } = await import("../app/js/util.js"); assert.equal(thi("Đại số"), "Thi Đại số"); assert.equal(thi("Kiểm tra giữa kỳ"), "Kiểm tra giữa kỳ"); assert.equal(thi("Thi thử"), "Thi thử"); assert.equal(thi("Thiết kế máy"), "Thi Thiết kế máy"); assert.equal(thi("kiểm tra 15 phút"), "kiểm tra 15 phút");
});
test("bộ thẻ lớn chia theo số thẻ và theo dung lượng", async () => {
  const { batches } = await import("../app/js/cards.js"), mk = (n, len) => Array.from({ length: n }, (_, i) => ({ id: "k" + i, q: "ă".repeat(len), a: "b" }));
  assert.deepEqual(batches(mk(650, 5)).map((x) => x.length), [300, 300, 50]); const big = batches(mk(300, 1500)); assert.ok(big.length > 1); for (const b of big) assert.ok(Buffer.byteLength(JSON.stringify(b)) < 200000); assert.equal(big.flat().length, 300); assert.deepEqual(batches([]), []);
});
test("hội thoại: nối không trùng lượt, giữ lượt mới nhất và không vượt cỡ", async () => {
  const { joinTurns, trim } = await import("../app/js/chat.js"), T = (i, n = 5) => ({ id: "t" + i, role: "user", content: "x".repeat(n) });
  assert.deepEqual(joinTurns([T(1), T(2)], [T(2), T(3)]).map((t) => t.id), ["t1", "t2", "t3"]); assert.equal(trim(Array.from({ length: 90 }, (_, i) => T(i))).length, 40); const big = trim(Array.from({ length: 10 }, (_, i) => T(i, 25000))); assert.ok(big.length >= 1 && big.length < 4); assert.equal(big.at(-1).id, "t9"); assert.equal(trim([T(1, 200000)])[0].content.length, 60000);
});
