import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../app/js/logic/gpa.js";
import * as S from "../app/js/logic/schedule.js";
import * as P from "../app/js/logic/planner.js";
import { parseBusy } from "../app/js/logic/nl.js";
import * as R from "../app/js/logic/srs.js";
import { buildIndex, search, matchRate } from "../app/js/logic/search.js";
import { dueNotis, defaultNoti } from "../app/js/logic/notify.js";
import * as U from "../app/js/util.js";
import * as T from "../app/js/logic/stats.js";

const h = G.PRESETS.hcmut, o8 = G.PRESETS.bgd08, n56 = G.PRESETS.bgd56;
const c = (id, credits, comps, x = {}) => ({ id, name: id, credits, comps: comps.map(([n, w, s]) => ({ name: n, w, score: s })), ...x });

test("GPA: làm tròn và quy đổi theo từng quy chế", () => {
  assert.equal(G.roundTo(8.45, 1), 8.5); assert.equal(G.roundTo(1.005, 2), 1.01); assert.equal(G.roundTo(6.949999, 1), 6.9);
  assert.equal(G.convert(8.4, o8).letter, "B"); assert.equal(G.convert(8.5, o8).letter, "A");
  assert.equal(G.convert(8.49, n56).letter, "B"); assert.equal(G.convert(5.49, n56).letter, "D");
  assert.deepEqual([9.5, 8.5, 8, 7, 6.5, 5.5, 5, 4, 3.9].map((x) => G.convert(x, h).letter), ["A+", "A", "B+", "B", "C+", "C", "D+", "D", "F"]);
  // cùng điểm 8,46: TT08 làm tròn 8,5 -> A; TT56 giữ 8,46 -> B
  const a = c("a", 3, [["QT", 40, 8.4], ["CK", 60, 8.5]]);
  assert.equal(G.courseResult(a, o8).letter, "A"); assert.equal(G.courseResult(a, n56).total, 8.46); assert.equal(G.courseResult(a, n56).letter, "B");
});
test("GPA: công thức có trọng số tín chỉ, bỏ môn thiếu điểm và báo rõ", () => {
  const L = [c("a", 3, [["x", 100, 8.5]]), c("b", 4, [["x", 100, 7]]), c("d", 2, [["GK", 40, 9], ["CK", 60, null]]), c("e", 3, [["x", 100, 3]], { status: "withdrawn" }), c("f", 1, [["x", 100, 9]], { noGpa: true })];
  const r = G.gpaOf(L, o8);
  assert.equal(r.gpa4, 3.43); assert.equal(r.credits, 7); assert.deepEqual(r.missing.map((x) => x.id), ["d"]);
  assert.equal(G.gpaOf([L[2]], o8).gpa4, null);
});
test("GPA: trọng số không đủ 100% thì không ra điểm tổng kết", () => {
  const r = G.courseResult(c("a", 3, [["GK", 40, 9], ["CK", 50, 9]]), o8);
  assert.equal(r.complete, false); assert.equal(r.total, null); assert.equal(r.wSum, 90);
});
test("GPA: điểm cuối kỳ cần đạt là nhỏ nhất và đủ", () => {
  for (const sc of [h, o8, n56]) for (const [q, t] of [[7, 5.5], [3, 4], [9.5, 8.5], [6.2, 7]]) {
    const x = c("a", 3, [["QT", 30, q], ["GK", 20, 6], ["CK", 50, null]]), r = G.needed(x, sc, t);
    if (r.state !== "need") continue;
    const at = (s) => G.courseResult({ ...x, comps: x.comps.map((k) => (k.score == null ? { ...k, score: s } : k)) }, sc).total;
    assert.ok(at(r.score) >= t, `${sc.id} ${q}->${t}: ${r.score}`);
    assert.ok(at(+(r.score - (sc.compStep || 0.1)).toFixed(2)) < t);
  }
  assert.equal(G.needed(c("a", 3, [["QT", 60, 1], ["CK", 40, null]]), o8, 7).state, "impossible");
  assert.equal(G.needed(c("a", 3, [["QT", 60, 9], ["CK", 40, null]]), o8, 5).state, "safe");
  assert.equal(G.needed(c("a", 3, [["QT", 50, 9], ["CK", 40, null]]), o8, 5).state, "badweight");
});
test("GPA: tích lũy, học lại, phần nền và GPA cần đạt", () => {
  const L = [c("a1", 3, [["x", 100, 5]], { code: "MT1003", semesterId: "s1" }), c("a2", 3, [["x", 100, 8.5]], { code: "MT1003", semesterId: "s2" }), c("b", 3, [["x", 100, 7]], { semesterId: "s2" })];
  assert.equal(G.cumulative(L, o8, null).credits, 6); assert.equal(G.cumulative(L, o8, null).gpa4, 3.5);
  assert.equal(G.cumulative(L, { ...o8, retake: "last" }, null, { s1: 1, s2: 2 }).gpa4, 3.5);
  assert.equal(G.cumulative(L, { ...o8, retake: "last" }, null, { s1: 3, s2: 2 }).gpa4, 2);
  assert.equal(G.cumulative(L, o8, { credits: 30, gpa4: 2.5 }).gpa4, G.roundTo((30 * 2.5 + 6 * 3.5) / 36, 2));
  const n = G.neededGpa(3.2, 60, 2.8, 70); assert.equal(n.state, "need"); assert.ok(Math.abs((60 * 2.8 + 70 * n.gpa) / 130 - 3.2) < 1e-9);
  assert.equal(G.neededGpa(3.6, 100, 2.5, 20).state, "impossible");
  assert.equal(G.classify(3.2, o8), "Giỏi"); assert.equal(G.classify(3.19, o8), "Khá"); assert.equal(G.classify(0.5, o8), "Kém");
});
test("GPA: mẫu Bách khoa khớp Quyết định 1259/QĐ-ĐHBK", () => {
  const T = [[9.5, 10, "A+", 4], [8.5, 9.4, "A", 4], [8, 8.4, "B+", 3.5], [7, 7.9, "B", 3], [6.5, 6.9, "C+", 2.5], [5.5, 6.4, "C", 2], [5, 5.4, "D+", 1.5], [4, 4.9, "D", 1], [0, 3.9, "F", 0]];
  for (const [a, b, l, g] of T) for (const x of [a, b]) { const r = G.convert(x, h); assert.equal(r.letter, l); assert.equal(r.gp, g); assert.equal(r.pass, l !== "F"); }
  assert.deepEqual([3.6, 3.59, 3.2, 2.5, 2, 1, 0.99].map((x) => G.classify(x, h)), ["Xuất sắc", "Giỏi", "Giỏi", "Khá", "Trung bình", "Yếu", "Kém"]);
  assert.equal(G.courseResult(c("a", 3, [["QT", 40, 7.3], ["CK", 60, 6.2]]), h).total, 6.6); // 7,5 và 6,0 sau khi làm tròn 0,5
});
test("GPA: cảnh báo cột điểm làm bị cấm thi", () => {
  const x = c("a", 3, [["Quá trình", 20, 0], ["Thí nghiệm", 20, 3.5], ["Giữa kỳ", 20, 3], ["Cuối kỳ", 40, null]]);
  assert.deepEqual(G.banRisks(x, h).map((b) => [b.name, b.why]), [["Quá trình", "zero"], ["Thí nghiệm", "lab"]]);
  assert.deepEqual(G.banRisks(x, o8), []); assert.deepEqual(G.banRisks({ ...x, final: 5 }, h), []);
  assert.deepEqual(G.banRisks(c("b", 3, [["Thí nghiệm", 30, 4], ["TN", 10, 3.9], ["Kiến thức nền", 10, 2]]), h).map((b) => b.name), ["TN"]);
});
test("GPA: điểm qua môn riêng của học phần tốt nghiệp", () => {
  const x = c("a", 4, [["x", 100, 5]], { passMin: 5.5 }), r = G.gpaOf([x], h);
  assert.equal(G.courseResult(x, h).pass, false); assert.equal(r.passed, 0); assert.equal(r.credits, 4);
  assert.equal(G.courseResult({ ...x, passMin: null }, h).pass, true);
});
test("GPA: môn kéo điểm xuống", () => {
  const r = G.gpaOf([c("a", 3, [["x", 100, 9]]), c("b", 4, [["x", 100, 4.5]]), c("d", 2, [["x", 100, 7.5]])], o8);
  assert.equal(G.draggers(r.items)[0].c.id, "b");
});

test("Lịch: lặp tuần, bỏ buổi, dời buổi, cách tuần, qua đêm", () => {
  const ev = [{ id: "e", kind: "class", title: "ĐSTT", start: "07:00", end: "09:30", rule: { days: [1, 3], from: "2026-12-07", to: "2026-12-31" }, skip: ["2026-12-09"], moves: { "2026-12-14": { date: "2026-12-15", start: "13:00", end: "15:30" } } }];
  const o = S.occurrences(ev, "2026-12-07", "2026-12-20");
  assert.deepEqual(o.map((x) => x.date + "@" + x.start), ["2026-12-07@420", "2026-12-15@780", "2026-12-16@420"]);
  const e2 = [{ id: "w", kind: "class", title: "x", start: "07:00", end: "08:00", rule: { days: [1], from: "2026-12-07", every: 2 } }];
  assert.deepEqual(S.occurrences(e2, "2026-12-01", "2027-01-05").map((x) => x.date), ["2026-12-07", "2026-12-21", "2027-01-04"]);
  const n = S.occurrences([{ id: "n", kind: "work", title: "ca đêm", start: "22:00", end: "02:00", date: "2026-12-10" }], "2026-12-10", "2026-12-11");
  assert.deepEqual(n.map((x) => [x.date, x.start, x.end]), [["2026-12-10", 1320, 1440], ["2026-12-11", 0, 120]]);
});
test("Lịch: trùng giờ và khoảng rảnh", () => {
  const a = { key: "a", date: "2026-12-07", start: 420, end: 540, kind: "class" }, b = { ...a, key: "b", start: 530, end: 600 }, f = { ...a, key: "f", kind: "busyflex" }, d = { ...a, key: "d", start: 540, end: 560, kind: "work" };
  assert.equal(S.conflicts([a, b, f]).length, 1); assert.equal(S.conflicts([a, d]).length, 0);
  assert.deepEqual(S.freeSlots([[1080, 1320]], [{ start: 1140, end: 1200 }]), [[1080, 1140], [1200, 1320]]);
});

const mk = (cid, n, m, x = {}) => Array.from({ length: n }, (_, i) => ({ id: `${cid}h${i}`, courseId: cid, no: i + 1, title: `Chương ${i + 1}`, topics: Array.from({ length: m }, (_, j) => ({ id: `${cid}${i}${j}`, title: `Chủ đề ${i + 1}.${j + 1}`, min: 60, pri: (j % 3) + 1, src: [{ d: "D", p: i * 10 + j + 1, to: i * 10 + j + 2 }], con: [{ t: `KN ${i}.${j}a`, d: "D", p: i * 10 + j + 1 }, { t: `KN ${i}.${j}b`, d: "D", p: i * 10 + j + 2 }], ex: j ? [{ t: "Bài 1", d: "D", p: 5 }] : [], ...x })) }));
const from = "2026-12-22";
const baseCtx = () => ({
  from, nowMin: 0, cfg: P.DEFAULT_CFG,
  courses: [{ id: "A", name: "A", credits: 4, difficulty: 4, level: 2, examDate: "2027-01-20" }, { id: "B", name: "B", credits: 3, difficulty: 3, level: 3, examDate: "2027-01-12" }, { id: "C", name: "C", credits: 2, difficulty: 2, level: 4, examDate: "2027-01-25" }],
  chapters: [...mk("A", 4, 3), ...mk("B", 3, 3), ...mk("C", 2, 2)], progress: {},
  tasks: [{ id: "T", title: "BTL", type: "big", due: "2026-12-30", dueTime: "23:59", est: 240, status: "todo", courseId: "A" }],
  occs: S.occurrences([{ id: "k", kind: "class", title: "lớp", start: "18:00", end: "20:00", rule: { days: [2], from: "2026-12-01", to: "2027-01-31" } }], from, "2027-01-31"),
});
const check = (ss, ctx) => {
  const cfg = ctx.cfg, per = {};
  for (const s of ss) {
    assert.ok(s.end - s.start >= 15 && s.end - s.start <= cfg.sessionLen + 20, "độ dài");
    assert.ok((cfg.avail[U.dow(s.date)] || []).some(([a, b]) => s.start >= a && s.end <= b), `ngoài khung rảnh ${s.date}`);
    for (const o of ctx.occs) assert.ok(!S.overlap(s, o), "đè lịch chính thức");
    per[s.date] = (per[s.date] || 0) + s.end - s.start;
  }
  for (let i = 0; i < ss.length; i++) for (let j = i + 1; j < ss.length; j++) assert.ok(!S.overlap(ss[i], ss[j]), "hai buổi trùng nhau");
  return per;
};
test("Kế hoạch: không trùng, không vượt trần ngày, đúng hạn thi, đủ chủ đề, có ôn trước thi", () => {
  const ctx = baseCtx(), p = P.buildPlan(ctx), per = check(p.sessions, ctx);
  for (const [d, m] of Object.entries(per)) assert.ok(m <= ctx.cfg.maxDaily[U.dow(d)], `vượt trần ${d}`);
  for (const s of p.sessions) { const k = ctx.courses.find((x) => x.id === s.courseId); if (s.kind !== "task") assert.ok(s.date < k.examDate); else assert.ok(s.date <= "2026-12-30"); }
  assert.equal(p.short.length, 0, JSON.stringify(p.short));
  for (const k of ctx.courses) {
    const need = ctx.chapters.filter((x) => x.courseId === k.id).flatMap((x) => x.topics.map((t) => t.id)), got = new Set(p.sessions.filter((s) => s.courseId === k.id).flatMap((s) => s.topicIds));
    assert.ok(need.every((t) => got.has(t)), "thiếu chủ đề " + k.id);
    const mock = p.sessions.filter((s) => s.courseId === k.id && s.kind === "mock"), learn = p.sessions.filter((s) => s.courseId === k.id && s.kind === "learn");
    assert.ok(mock.length >= 1 && mock.at(-1).date > learn.at(-1).date, "đề mô phỏng phải sau khi học xong");
  }
  assert.ok(p.sessions.some((s) => s.rev?.length));
});
test("Kế hoạch: quá tải thì ưu tiên trọng tâm và báo thiếu giờ", () => {
  const ctx = baseCtx(); ctx.courses = [{ id: "A", name: "A", credits: 4, level: 1, difficulty: 5, examDate: "2026-12-27" }]; ctx.tasks = [];
  const p = P.buildPlan(ctx); check(p.sessions, ctx);
  assert.ok(p.short.some((x) => x.type === "learn" && x.minutes > 0));
  const first = p.sessions.find((s) => s.kind === "learn"), t = ctx.chapters.flatMap((x) => x.topics).find((x) => x.id === first.topicIds[0]);
  assert.equal(t.pri, 3);
});
test("Kế hoạch: kịch bản buổi học khít giờ và nêu rõ nguồn", () => {
  const ctx = baseCtx(), p = P.buildPlan(ctx), topics = new Map(), chapters = new Map();
  ctx.chapters.forEach((x) => { chapters.set(x.id, x); x.topics.forEach((t) => topics.set(t.id, { t, h: x })); });
  for (const s of p.sessions) {
    const k = P.sessionScript(s, { topics, chapters, course: ctx.courses.find((x) => x.id === s.courseId), task: ctx.tasks.find((x) => x.id === s.taskId) });
    assert.equal(k.blocks[0].a, s.start); assert.equal(k.blocks.at(-1).b, s.end);
    k.blocks.forEach((b, i) => { assert.ok(b.b > b.a); if (i) assert.equal(b.a, k.blocks[i - 1].b); });
    if (s.kind === "learn") { assert.ok(k.blocks.some((b) => b.k === "learn" && b.src?.length)); assert.ok(k.docs.length); }
    assert.ok(k.goal && k.outcome);
  }
});
test("Dời lịch: tránh giờ bận, không trùng, không dồn một ngày, không đổi buổi khác", () => {
  const ctx = baseCtx(), p = P.buildPlan(ctx);
  const wins = [{ date: "2026-12-23", start: 0, end: 1439 }, { date: "2026-12-24", start: 1080, end: 1439 }];
  const hit = P.hitBy(p.sessions, wins); assert.ok(hit.length >= 2);
  const occs = [...ctx.occs, ...wins.map((w, i) => ({ ...w, key: "z" + i, kind: "busy" }))];
  const r = P.reschedule({ ...ctx, occs, sessions: p.sessions, affected: hit });
  assert.equal(r.moves.length + r.unplaced.length, hit.length);
  const after = p.sessions.filter((s) => !hit.includes(s.id)).concat(r.moves.map((m) => m.to));
  const per = check(after, { ...ctx, occs });
  for (const [d, m] of Object.entries(per)) assert.ok(m <= ctx.cfg.maxDaily[U.dow(d)] * 1.25 + 1, `dồn quá nhiều ${d}: ${m}`);
  for (const m of r.moves) assert.ok(m.to.date < (ctx.courses.find((x) => x.id === m.s.courseId)?.examDate || "9") || m.s.taskId);
});
test("Dời lịch: hết chỗ thì báo nguy cơ, không nhét bừa", () => {
  const ctx = baseCtx(); ctx.tasks[0].due = "2026-12-23";
  const s = [{ id: "s1", date: "2026-12-22", start: 1200, end: 1290, courseId: "A", kind: "task", taskId: "T", status: "planned" }];
  const occs = [{ key: "z", kind: "busy", date: "2026-12-22", start: 0, end: 1439 }, { key: "y", kind: "busy", date: "2026-12-23", start: 0, end: 1439 }];
  const r = P.reschedule({ ...ctx, occs, sessions: s, affected: ["s1"] });
  assert.equal(r.unplaced.length, 1); assert.equal(r.risks[0].level, "high");
});

test("Hiểu câu tiếng Việt", () => {
  const t = "2026-12-22"; // Thứ Ba
  const w = (s) => parseBusy(s, t)?.items?.map((x) => `${x.date.slice(5)} ${U.hm(x.start)}-${U.hm(x.end)}`);
  assert.deepEqual(w("Hôm nay tôi bận từ 14h đến 20h"), ["12-22 14:00-20:00"]);
  assert.deepEqual(w("mai em bận 8h30-11h"), ["12-23 08:30-11:00"]);
  assert.deepEqual(w("thứ sáu bận từ 18:00 đến 21:30"), ["12-25 18:00-21:30"]);
  assert.deepEqual(w("Bận tối thứ 5"), ["12-24 18:00-23:59"]);
  assert.deepEqual(w("ngày 28/12 tôi có việc sau 15h"), ["12-28 15:00-23:59"]);
  const k = parseBusy("Tuần này tôi không thể học vào buổi tối", t);
  assert.equal(k.items.length, 6); assert.ok(k.items.every((x) => x.start === 1080)); assert.equal(k.items.at(-1).date, "2026-12-27");
  const r = parseBusy("Tôi muốn nghỉ một ngày", t); assert.equal(r.intent, "rest"); assert.equal(r.items[0].date, t); assert.ok(r.whole);
  assert.ok(parseBusy("Ngày mai tôi có việc đột xuất.", t).unsure);
  const m = parseBusy("Tôi chưa hoàn thành bài tập hôm qua", t); assert.equal(m.intent, "missed"); assert.deepEqual(m.dates, ["2026-12-21"]);
  assert.equal(parseBusy("ma trận là gì", t), null); assert.equal(parseBusy("", t), null);
  assert.equal(parseBusy("chủ nhật tuần sau nghỉ", t).items[0].date, "2027-01-03");
});

test("Flashcard ngắt quãng", () => {
  let s = R.review(null, 2, "2026-12-22"); assert.equal(s.due, "2026-12-23");
  s = R.review(s, 2, "2026-12-23"); assert.equal(s.iv, 3); s = R.review(s, 2, "2026-12-26"); assert.ok(s.iv >= 7);
  const z = R.review(s, 0, "2027-01-02"); assert.equal(z.n, 0); assert.equal(z.due, "2027-01-02"); assert.ok(z.ef < s.ef);
});
test("Tìm trong tài liệu và đối chiếu nguồn", () => {
  const ix = buildIndex([{ docId: "d", p: 1, text: "Ma trận nghịch đảo và điều kiện khả nghịch" }, { docId: "d", p: 2, text: "Không gian vectơ, cơ sở và số chiều" }, { docId: "d", p: 3, text: "Định thức của ma trận vuông" }]);
  assert.equal(search(ix, "ma tran nghich dao")[0].p, 1); assert.equal(search(ix, "cơ sở không gian vecto")[0].p, 2);
  assert.ok(matchRate("điều kiện khả nghịch", "… điều kiện khả nghịch …") === 1); assert.ok(matchRate("trị riêng véc tơ riêng", "định thức") < 0.3);
});
test("Thông báo: đúng mốc, khóa ổn định, tắt được", () => {
  const x = { occs: [{ key: "e:1", kind: "class", date: "2026-12-22", start: 780, end: 900, title: "ĐSTT", ev: { room: "A1" } }], sessions: [], tasks: [{ id: "t", title: "BT", due: "2026-12-23", dueTime: "10:00", status: "todo" }, { id: "u", title: "Cũ", due: "2026-12-20", status: "todo" }], exams: [{ id: "x", name: "ĐSTT", date: "2026-12-25", time: "07:30" }], dueCards: 0, conflicts: [], titleOf: () => "" };
  const cfg = defaultNoti(), k = dueNotis(x, cfg, "2026-12-22", 755).map((n) => n.key);
  assert.ok(k.includes("class:e:1:30")); assert.ok(k.includes("deadline:t:2026-12-23:1440")); assert.ok(k.includes("overdue:u:2026-12-20")); assert.ok(k.includes("exam:x:2026-12-25:4320"));
  assert.ok(!dueNotis(x, cfg, "2026-12-22", 700).some((n) => n.type === "class"));
  cfg.on.deadline = false; assert.ok(!dueNotis(x, cfg, "2026-12-22", 755).some((n) => n.type === "deadline"));
});
test("Thống kê", () => {
  const p = T.applyResult({ st: 2, m: 80 }, 1, 5, "2026-12-22"); assert.equal(p.m, 47); assert.equal(p.bad, 4); assert.equal(p.st, 2); assert.deepEqual([T.applyResult({}, 0, 3, "2026-12-22").st, T.applyResult({}, 1, 3, "2026-12-22").st, T.applyResult({ st: 1 }, 0, 3, "2026-12-22").st], [0, 1, 1]);
  assert.equal(T.planRate([{ date: "2026-12-20", status: "done" }, { date: "2026-12-21", status: "planned" }, { date: "2026-12-23", status: "planned" }], "2026-12-22").pct, 50);
});
test("Kịch bản ôn tập đưa phần yếu lên trước; buổi ôn thêm có tên riêng", () => {
  const h = { id: "h", no: 1, title: "Nội lực", topics: [{ id: "a", title: "Dễ", src: [{ d: "D", p: 1 }], ex: [{ t: "Bài A", d: "D", p: 1 }] }, { id: "b", title: "Khó", src: [{ d: "D", p: 5 }], ex: [{ t: "Bài B", d: "D", p: 5 }] }] };
  const D = { topics: new Map(h.topics.map((t) => [t.id, { t, h }])), chapters: new Map([["h", h]]), course: { name: "X" }, prog: { b: { bad: 3, m: 30 }, a: { m: 90 } } };
  const k = P.sessionScript({ kind: "review", chapterIds: ["h"], start: 0, end: 45, topicIds: [] }, D);
  assert.equal(k.blocks[0].ids[0], "b"); assert.match(k.blocks[0].d, /phần hay sai: Khó/); assert.equal(k.exercises[0].t, "Bài B");
  assert.equal(P.sessionTitle({ kind: "learn", again: true, topicIds: ["b"] }, D), "Ôn lại: Khó");
});
test("Dời lịch: không đề xuất lại giờ cũ, giữ thứ tự bài, không đổi khung của buổi khác", () => {
  const day = (n) => U.addDays("2026-12-21", n), S0 = (id, d, a, b, x = {}) => ({ id, date: day(d), start: a, end: b, kind: "learn", courseId: "A", topicIds: [id], status: "planned", ...x });
  const ss = [S0("1", 1, 1140, 1200), S0("2", 2, 1140, 1200), S0("3", 3, 1140, 1200), S0("k", 2, 1215, 1275, { courseId: "B" })], ctx = { from: day(0), sessions: ss, courses: [{ id: "A", examDate: day(20) }, { id: "B" }], affected: ["1"] };
  const cfg = { ...P.DEFAULT_CFG, maxDaily: { 1: 0, 2: 120, 3: 120, 4: 120, 5: 120, 6: 0, 7: 0 } };
  const busy = [{ date: day(1), start: 1080, end: 1320, kind: "busy", key: "b" }], r = P.reschedule({ ...ctx, cfg, occs: busy }), at = new Map(r.moves.map((m) => [m.id, m.to]));
  const fin = ss.map((s) => at.get(s.id) || s), ord = fin.filter((s) => s.courseId === "A").sort((x, y) => (x.date + x.start < y.date + y.start ? -1 : 1)).map((s) => s.id);
  assert.deepEqual(ord, ["1", "2", "3"]); assert.ok(!at.has("k")); assert.equal(r.extra, r.moves.length - 1);
  const only = P.reschedule({ ...ctx, cfg, occs: busy, keepOrder: false }); assert.equal(only.moves.length, 1); assert.ok(only.swapped);
  const one = P.reschedule({ ...ctx, cfg, occs: [], affected: ["3"] }).moves[0]; assert.ok(!(one.to.date === day(3) && one.to.start < 1200 && one.to.end > 1140));
});
test("Chữ cũ TCVN3 và VNI chuyển đúng sang Unicode, chữ thường không bị đụng", async () => {
  const L = await import("../app/js/logic/legacy.js");
  assert.equal(L.modernize("§¹o hµm cña hµm sè hîp. Ph­¬ng tr×nh vi ph©n cÊp hai, nghiÖm tæng qu¸t. TÝch ph©n ®­êng lo¹i mét.").text, "Đạo hàm của hàm số hợp. Phương trình vi phân cấp hai, nghiệm tổng quát. Tích phân đường loại một.");
  assert.equal(L.modernize("Ch-¬ng 1. C¬ häc kÕt cÊu: biÓu ®å m«men, øng suÊt cho phÐp, -u tiªn «n tËp. a × b = c").text, "Chương 1. Cơ học kết cấu: biểu đồ mômen, ứng suất cho phép, ưu tiên ôn tập. a × b = c");
  assert.equal(L.modernize("Ñaïi soá tuyeán tính: ma traän, ñònh thöùc, heä phöông trình, khoâng gian vectô. Kyõ thuaät tính nhanh.").text, "Đại số tuyến tính: ma trận, định thức, hệ phương trình, không gian vectơ. Kỹ thuật tính nhanh.");
  for (const t of ["Đại số tuyến tính là môn học cơ bản cho sinh viên năm nhất, gồm ma trận và định thức.", "Linear algebra covers matrices, determinants and vector spaces for first year students.", "Où est le problème ? La théorie des équations différentielles est présentée à l'élève naïf."]) assert.equal(L.modernize(t).text, t);
});
