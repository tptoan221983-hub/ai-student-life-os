// Kế hoạch phải khớp với tình trạng thật: việc xong, chủ đề đã học, môn đã thi, hạn bị đổi, việc và chủ đề thêm sau.
import test from "node:test";
import assert from "node:assert/strict";
import * as P from "../app/js/logic/planner.js";
import * as T from "../app/js/logic/stats.js";
import * as F from "../app/js/logic/drift.js";
import * as U from "../app/js/util.js";

const t = "2026-12-23";
const course = { A: { id: "A", name: "A", status: "active", examDate: "2027-01-11" }, B: { id: "B", name: "B", status: "active", examDate: "2026-12-20" }, W: { id: "W", name: "W", status: "withdrawn" } };
const task = { k1: { id: "k1", title: "BT 1", type: "hw", due: "2026-12-25", dueTime: "20:00", est: 90, status: "todo" }, k2: { id: "k2", title: "BT 2", type: "hw", due: "2026-12-26", dueTime: "23:59", est: 90, status: "done" } };
const topic = { a: { id: "a", title: "Ma trận" }, b: { id: "b", title: "Định thức" }, c: { id: "c", title: "Hạng" } };
const prog = { A: { a: { st: 2, m: 80 }, b: { st: 1, m: 40 } } };
const X = { t, m: 900, course: (id) => course[id] || null, task: (id) => task[id] || null, topic: (id) => topic[id] || null, prog: (c) => prog[c] || {} };
const S = (x) => ({ id: U.uid(), kind: "learn", courseId: "A", topicIds: ["b"], date: "2026-12-24", start: 1140, end: 1200, status: "planned", ...x });

test("Buổi không còn cần: nêu đúng lý do, buổi còn cần thì giữ", () => {
  assert.equal(F.needless(S({}), X), null);
  assert.match(F.needless(S({ topicIds: ["a"] }), X), /đã học xong/);
  assert.equal(F.needless(S({ topicIds: ["a"], again: true }), X), null, "buổi ôn phần yếu vẫn cần dù chủ đề đã học");
  assert.equal(F.needless(S({ topicIds: ["a", "b"] }), X), null, "còn một chủ đề chưa học");
  assert.match(F.needless(S({ topicIds: ["zz"] }), X), /xóa/);
  assert.match(F.needless(S({ kind: "task", taskId: "k2", topicIds: [] }), X), /đã xong/);
  assert.match(F.needless(S({ kind: "task", taskId: "mất", topicIds: [] }), X), /xóa/);
  assert.equal(F.needless(S({ kind: "task", taskId: "k1", topicIds: [] }), X), null);
  assert.match(F.needless(S({ courseId: "B" }), X), /đã thi/); assert.match(F.needless(S({ courseId: "W" }), X), /rút/);
  assert.equal(F.needless(S({ courseId: "B", status: "done" }), X), null, "buổi đã học là lịch sử, không đụng");
});
test("Buổi nằm sau hạn: đổi hạn hoặc đổi ngày thi sớm hơn thì phát hiện", () => {
  const k = { kind: "task", taskId: "k1", topicIds: [] };
  assert.ok(!F.tooLate(S({ ...k, date: "2026-12-25", start: 1080, end: 1200 }), X)); assert.ok(F.tooLate(S({ ...k, date: "2026-12-25", start: 1140, end: 1230 }), X), "kết thúc sau giờ nộp"); assert.ok(F.tooLate(S({ ...k, date: "2026-12-26" }), X));
  assert.ok(!F.tooLate(S({ ...k, date: "2026-12-26", late: true }), X), "việc quá hạn xếp làm bù thì không báo");
  assert.ok(F.tooLate(S({ date: "2027-01-11" }), X)); assert.ok(!F.tooLate(S({ date: "2027-01-10" }), X));
});
test("Độ lệch kế hoạch: gộp buổi thừa, buổi muộn, việc và chủ đề chưa có giờ", () => {
  const plan = { at: 100, per: { A: {} }, short: [] }, ss = [S({}), S({ topicIds: ["a"] }), S({ kind: "task", taskId: "k2", topicIds: [] })];
  const r = F.drift({ ...X, sessions: ss, courses: [course.A, course.B], tasks: Object.values(task), topicsOf: () => Object.values(topic), plan });
  assert.equal(r.extra.length, 2); assert.equal(r.late.length, 0); assert.deepEqual(r.tasks.map((x) => x.id), ["k1"]); assert.deepEqual(r.topics.map((x) => [x.c.id, x.n]), [["A", 1]], "chủ đề c chưa có buổi, môn B đã thi nên bỏ qua");
  const full = F.drift({ ...X, sessions: [...ss, S({ topicIds: ["c"] }), S({ kind: "task", taskId: "k1", topicIds: [] })], courses: [course.A], tasks: Object.values(task), topicsOf: () => Object.values(topic), plan });
  assert.equal(full.tasks.length + full.topics.length, 0);
  const told = F.drift({ ...X, sessions: ss, courses: [course.A], tasks: Object.values(task), topicsOf: () => Object.values(topic), plan: { ...plan, short: [{ type: "task", taskId: "k1" }, { type: "learn", courseId: "A", topics: ["Hạng"] }] } });
  assert.equal(told.tasks.length + told.topics.length, 0, "phần đã báo thiếu giờ thì không nhắc hai lần");
  assert.equal(F.drift({ ...X, sessions: [], courses: [course.A], tasks: Object.values(task), topicsOf: () => Object.values(topic), plan: null }).n, 0, "chưa lập kế hoạch thì không nhắc");
  const off = F.drift({ ...X, sessions: ss, courses: [{ ...course.A, createdAt: 5 }], tasks: [], topicsOf: () => Object.values(topic), plan: { at: 100, per: {}, short: [] } });
  assert.equal(off.topics.length, 0, "môn sinh viên đã bỏ chọn khi lập kế hoạch thì không nhắc");
});
test("So kế hoạch mới với lịch đang dùng", () => {
  const old = [S({ id: "1", topicIds: ["b"] }), S({ id: "2", topicIds: ["c"], date: "2026-12-25" }), S({ id: "3", kind: "task", taskId: "k2", topicIds: [] })], next = [S({ topicIds: ["b"] }), S({ topicIds: ["c"], date: "2026-12-28" }), S({ kind: "task", taskId: "k1", topicIds: [] })], r = F.compare(old, next);
  assert.deepEqual([r.same, r.moved, r.added, r.gone.length], [1, 1, 1, 1]); assert.equal(r.gone[0].id, "3"); assert.equal(r.rows[1].was.id, "2");
  const merged = F.compare([S({ id: "9", topicIds: ["b", "c"] })], [S({ topicIds: ["c"], date: "2026-12-29" })]); assert.equal(merged.moved, 1, "gộp chủ đề khác đi vẫn nhận ra");
});
test("Chậm tiến độ: buổi đã đưa vào kế hoạch mới không tính chậm lần nữa, tỷ lệ hoàn thành vẫn trung thực", () => {
  const ss = [S({ date: "2026-12-20", status: "missed" }), S({ date: "2026-12-21" }), S({ date: "2026-12-22", status: "done" }), S({ date: "2026-12-22", status: "waiting" })];
  const l = T.lag("A", ss, t); assert.equal(l.miss, 2); assert.equal(T.planRate(ss, t).pct, 25); assert.equal(T.weekStats(ss, [], t).missed, 1);
});

const mk = (cid, n) => [{ id: cid + "h", courseId: cid, no: 1, title: "Chương 1", topics: Array.from({ length: n }, (_, i) => ({ id: `${cid}${i}`, title: `Chủ đề ${i}`, min: 60, pri: 2, src: [], con: [], ex: [] })) }];
const ctx = (x) => ({ from: t, nowMin: 0, cfg: P.DEFAULT_CFG, courses: [{ id: "A", name: "A", credits: 3, difficulty: 3, level: 3, examDate: "2027-01-11" }], chapters: mk("A", 4), progress: {}, tasks: [], occs: [], ...x });
test("Kế hoạch: buổi làm bài trong ngày nộp không lấn qua giờ nộp", () => {
  const p = P.buildPlan(ctx({ chapters: [], tasks: [{ id: "k", title: "x", type: "hw", due: t, dueTime: "20:00", est: 90, status: "todo" }] }));
  assert.ok(p.sessions.length >= 1); for (const s of p.sessions) assert.ok(s.end <= 1200, `kết thúc ${U.hm(s.end)}`); assert.equal(p.short[0]?.minutes, 30);
});
test("Kế hoạch: việc quá hạn chỉ xếp khi sinh viên đồng ý, xếp sớm và có nhãn làm bù", () => {
  const k = { id: "k", title: "x", type: "hw", due: "2026-12-22", dueTime: "23:59", est: 90, status: "todo" };
  assert.ok(!P.buildPlan(ctx({ tasks: [k] })).sessions.some((s) => s.taskId === "k"));
  const p = P.buildPlan(ctx({ tasks: [k], late: ["k"] })), s = p.sessions.filter((x) => x.taskId === "k"); assert.ok(s.length); assert.ok(s.every((x) => x.late && x.date <= "2026-12-25")); assert.equal(U.sum(s, (x) => x.end - x.start), 90);
});
test("Kế hoạch: giữ buổi sinh viên tự thêm, không xếp lại chủ đề của buổi đó", () => {
  const own = { id: "own", date: "2026-12-24", start: 1140, end: 1200, kind: "learn", own: true, courseId: "A", topicIds: ["A0"], status: "planned" }, p = P.buildPlan(ctx({ keep: [own] }));
  assert.ok(!p.sessions.some((s) => s.topicIds.includes("A0"))); for (const s of p.sessions) assert.ok(!(s.date === own.date && s.start < own.end && own.start < s.end));
});
test("Kế hoạch: mục tiêu điểm cao thì dành nhiều giờ hơn", () => {
  const h = (g) => P.buildPlan(ctx({ courses: [{ ...ctx({}).courses[0], targetScore: g }] })).minutes; assert.ok(h(9) > h(7)); assert.ok(h(7) > h(5)); assert.equal(h(7), h(undefined));
});
test("Dời lịch: việc đã quá hạn vẫn được xếp làm bù thay vì kẹt ở Chờ xếp", () => {
  const k = { id: "k", title: "x", type: "hw", due: "2026-12-22", dueTime: "23:59", est: 90, status: "todo" }, s = [{ id: "s", date: "2026-12-22", start: 1140, end: 1230, kind: "task", taskId: "k", topicIds: [], courseId: "A", status: "planned" }];
  const r = P.reschedule({ ...ctx({ tasks: [k] }), sessions: s, affected: ["s"] }); assert.equal(r.unplaced.length, 0); assert.equal(r.moves[0].to.late, true); assert.ok(r.moves[0].to.date <= "2026-12-26"); assert.equal(r.risks[0]?.level, "late");
});
test("Chia một việc thành các buổi, không có mẩu dưới 30 phút", () => {
  for (const m of [30, 45, 90, 100, 110, 150, 240, 360]) { const x = P.splitWork(m, 90); assert.equal(U.sum(x), m); assert.ok(x.every((k) => k >= 30 && k <= 110), `${m}: ${x}`); }
});
test("Điểm trung bình cần cho mục tiêu GPA theo từng quy chế", async () => {
  const G = await import("../app/js/logic/gpa.js"); assert.equal(G.scoreFor(3, G.PRESETS.bgd08), 7); assert.equal(G.scoreFor(3.2, G.PRESETS.bgd08), 7.3); assert.equal(G.scoreFor(4, G.PRESETS.hcmut), 8.5); assert.equal(G.scoreFor(null, G.PRESETS.hcmut), null);
});
test("Kế hoạch: buổi tự xếp chỉ là một phần của chủ đề thì phần còn lại vẫn được xếp, đánh số tiếp", () => {
  const long = [{ id: "Ah", courseId: "A", no: 1, title: "C1", topics: [{ id: "A0", title: "Dài", min: 180, pri: 2, src: [], con: [], ex: [] }] }], all = P.buildPlan(ctx({ chapters: long })).sessions.filter((s) => s.kind === "learn"); assert.ok(all.length >= 2);
  const own = { ...all[0], own: true, date: "2026-12-24", start: 1140, end: 1230 }, p = P.buildPlan(ctx({ chapters: long, keep: [own] })).sessions.filter((s) => s.kind === "learn");
  assert.equal(U.sum(p, (s) => s.end - s.start), 90, "chỉ còn nửa sau"); assert.ok(p.length < all.length); for (const s of p) { assert.equal(s.parts, own.parts); assert.notEqual(s.part, own.part); }
});
test("Dời lịch: việc gấp được nhường chỗ của buổi chưa gấp, không trùng, không dồn, buổi nhường vẫn trước ngày thi", () => {
  const c = ctx({ courses: [{ id: "A", name: "A", credits: 3, difficulty: 3, level: 3, examDate: "2027-01-20" }], chapters: mk("A", 14) }), p = P.buildPlan(c), k = { id: "k", title: "gấp", type: "hw", due: "2026-12-25", dueTime: "23:59", est: 90, status: "todo" };
  const load = (xs) => xs.reduce((m, s) => ((m[s.date] = (m[s.date] || 0) + s.end - s.start), m), {}); assert.ok(["2026-12-23", "2026-12-24", "2026-12-25"].every((d) => load(p.sessions)[d] >= 130), "ba ngày đầu phải đang kín để thử đúng tình huống");
  const f = { id: "f", kind: "task", taskId: "k", courseId: null, topicIds: [], date: t, start: 0, end: 90, status: "planned" }, r = P.reschedule({ ...c, tasks: [k], sessions: [...p.sessions, f], affected: ["f"] });
  assert.equal(r.unplaced.length, 0); const m = r.moves.find((x) => x.id === "f"); assert.ok(m.to.date <= "2026-12-25"); assert.ok(r.gave.size >= 1); assert.ok(r.moves.filter((x) => r.gave.has(x.id)).every((x) => x.to.date > x.s.date || x.to.start !== x.s.start));
  const at = new Map(r.moves.map((x) => [x.id, x.to])), all = [...p.sessions, f].map((s) => at.get(s.id) || s); for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(!(all[i].date === all[j].date && all[i].start < all[j].end && all[j].start < all[i].end), "trùng giờ");
  for (const [d, n] of Object.entries(load(all))) assert.ok(n <= P.DEFAULT_CFG.maxDaily[U.dow(d)] * 1.25 + 1, `dồn ${d}: ${n}`); assert.ok(all.filter((s) => s.courseId === "A").every((s) => s.date < "2027-01-20"));
});
test("Dời lịch: không còn buổi nào nhường được thì vẫn báo nguy cơ", () => {
  const c = ctx({ courses: [{ id: "A", name: "A", examDate: "2026-12-26" }] }), S0 = (id, d) => ({ id, kind: "review", courseId: "A", chapterIds: ["Ah"], topicIds: [], date: d, start: 1140, end: 1290, status: "planned" }), k = { id: "k", title: "gấp", type: "hw", due: "2026-12-24", dueTime: "23:59", est: 90, status: "todo" };
  const r = P.reschedule({ ...c, tasks: [k], sessions: [S0("1", t), S0("2", "2026-12-24"), S0("3", "2026-12-25"), { id: "f", kind: "task", taskId: "k", topicIds: [], date: t, start: 0, end: 90, status: "planned" }], affected: ["f"] }); assert.equal(r.unplaced.length, 1); assert.equal(r.risks[0].level, "high");
});

// ---- Mô phỏng cả học kỳ tìm ra: chủ đề chia nhiều buổi, và nhịp học từ đầu kỳ ----
const chap = (cid, n, k, x = {}) => Array.from({ length: n }, (_, i) => ({ id: `${cid}h${i}`, courseId: cid, no: i + 1, title: `Chương ${i + 1}`, topics: Array.from({ length: k }, (_, j) => ({ id: `${cid}${i}-${j}`, title: `Chủ đề ${i + 1}.${j + 1}`, min: 60 + ((i + j) % 3) * 15, pri: 2, src: [], con: [], ex: [], fml: [], ...x })) }));
const byTopic = (p) => { const m = new Map(); for (const s of p.sessions) if (s.kind === "learn") for (const id of s.topicIds) (m.get(id) || m.set(id, []).get(id)).push(s); return m; };
const cutOf = (s, id) => s.cuts?.[id] || (s.parts > 1 ? [s.part, s.parts] : [1, 1]);
const five = (from) => ({ from, nowMin: 0, cfg: P.DEFAULT_CFG, progress: {}, tasks: [], occs: [], semesterEnd: "2027-01-17", courses: ["a", "b", "c", "d", "e"].map((id, i) => ({ id, name: id, credits: 3 + (i % 2), difficulty: 3 + (i % 2), level: 3, examDate: i < 4 ? `2027-01-0${4 + i}` : "" })), chapters: ["a", "b", "c", "d", "e"].flatMap((id) => chap(id, 6, 3)) });
test("Chủ đề chia nhiều buổi: buổi nào cũng ghi đúng phần mấy, kể cả khi ghép với chủ đề sau", () => {
  for (const pace of ["even", "early"]) {
    const ctx = five("2026-12-01"); ctx.cfg = { ...P.DEFAULT_CFG, pace }; const p = P.buildPlan(ctx); let split = 0;
    for (const [id, ss] of byTopic(p)) { const n = ss.length; if (n > 1) split++; assert.deepEqual(ss.map((s) => cutOf(s, id)), ss.map((_, i) => [i + 1, n]), `${id} ${pace}`); }
    assert.ok(split > 3, "phép thử phải có chủ đề bị chia");
    const T = new Map(), H = new Map(); ctx.chapters.forEach((h) => { H.set(h.id, h); h.topics.forEach((x) => T.set(x.id, { t: x, h })); });
    const mix = p.sessions.find((s) => s.cuts); assert.ok(mix, "phải có buổi vừa học nốt chủ đề trước vừa sang chủ đề sau"); assert.match(P.sessionTitle(mix, { topics: T, chapters: H }), /\(\d\/\d\)/);
  }
});
test("Chủ đề chia đôi mà chưa có danh sách khái niệm: buổi nào cũng nói được học gì", () => {
  const T = new Map([["x", { t: { id: "x", title: "Ứng suất", src: [], con: [], ex: [], fml: [], pre: [] }, h: { id: "h", no: 1, title: "C1" } }]]), H = new Map([["h", { id: "h", no: 1, title: "C1", topics: [] }]]);
  for (const part of [1, 2, 3]) { const k = P.sessionScript({ kind: "learn", topicIds: ["x"], chapterId: "h", start: 1140, end: 1200, part, parts: 3 }, { topics: T, chapters: H, course: { name: "SBVL" } }); assert.ok(k.blocks.filter((b) => b.k === "learn").every((b) => /Ứng suất/.test(b.t)), JSON.stringify(k.blocks.map((b) => b.t))); assert.match(k.goal, /Ứng suất/); }
});
test("Kế hoạch từ đầu học kỳ: rải theo thời gian còn lại, không dồn hết vào mấy tuần đầu", () => {
  const ctx = five("2026-09-07"), p = P.buildPlan(ctx), L = p.sessions.filter((s) => s.kind === "learn"), min = (a, b) => U.sum(L.filter((s) => s.date >= a && s.date < b), (s) => s.end - s.start), all = min("0", "9");
  assert.equal(p.short.length, 0); assert.equal(new Set(L.flatMap((s) => s.topicIds)).size, 90);
  assert.ok(min("0", "2026-10-12") < all * 0.45, `năm tuần đầu chiếm ${Math.round((100 * min("0", "2026-10-12")) / all)}%`); assert.ok(min("2026-11-09", "9") > all * 0.25, "nửa sau học kỳ phải còn bài mới");
  for (const c of ctx.courses) { const e = p.per[c.id].learnEnd; assert.ok(e >= "2026-11-20" && e <= "2027-01-03", `${c.id} học xong ${e}`); }
  const wk = new Map(); L.forEach((s) => wk.set(U.weekStart(s.date), (wk.get(U.weekStart(s.date)) || 0) + s.end - s.start)); const v = [...wk.values()].slice(1, -2); assert.ok(Math.max(...v) < 2.2 * (U.sum(v) / v.length), "không tuần nào nặng gấp hơn hai lần trung bình: " + v);
  const e = P.buildPlan({ ...ctx, cfg: { ...ctx.cfg, pace: "early" } }); assert.ok(e.per.a.learnEnd < p.per.a.learnEnd, "chọn học sớm thì xong sớm hơn");
});
test("Kế hoạch: sát kỳ thi hoặc thiếu giờ thì học sớm nhất có thể, không rải làm thiếu thêm", () => {
  const near = five("2026-12-14"), a = P.buildPlan(near), b = P.buildPlan({ ...near, cfg: { ...near.cfg, pace: "early" } }), lack = (p) => U.sum(p.short, (x) => x.minutes); assert.ok(lack(a) <= lack(b)); assert.equal(a.per.a.learnEnd, b.per.a.learnEnd);
  const full = five("2026-09-07"); full.chapters = ["a", "b", "c", "d", "e"].flatMap((id) => chap(id, 14, 4)); const x = P.buildPlan(full), y = P.buildPlan({ ...full, cfg: { ...full.cfg, pace: "early" } }); assert.ok(lack(x) <= lack(y), `${lack(x)} > ${lack(y)}`);
});
test("Đúng ngày thi: không xếp thêm buổi nào cho môn đó, môn khác vẫn xếp, không báo thiếu giờ", () => {
  const A = { id: "A", name: "A", credits: 3, difficulty: 3, level: 3, examDate: t }, B = { id: "B", name: "B", credits: 3, difficulty: 3, level: 3, examDate: "2027-01-11" };
  const p = P.buildPlan(ctx({ courses: [A, B], chapters: [...mk("A", 4), ...mk("B", 4)], semesterEnd: "2027-01-17" }));
  assert.equal(p.sessions.filter((s) => s.courseId === "A").length, 0, "thi hôm nay thì không còn buổi nào"); assert.ok(p.sessions.some((s) => s.courseId === "B"));
  assert.equal(p.short.filter((x) => x.courseId === "A").length, 0); assert.ok(p.per.A, "vẫn thuộc kế hoạch, để dời ngày thi thì app nhận ra");
  const one = P.buildPlan(ctx({ courses: [A], chapters: mk("A", 4), semesterEnd: "2027-01-17" })); assert.equal(one.sessions.length, 0);
});
test("Đúng ngày thi: buổi còn lại của môn là thừa, buổi tự xếp trước giờ thi thì không bị nhắc", () => {
  const today = { ...X, course: () => ({ id: "A", name: "A", status: "active", examDate: t, examTime: "13:00" }) };
  assert.match(F.needless(S({ date: "2026-12-28" }), today), /thi hôm nay/); assert.match(F.needless(S({ status: "waiting", date: "2026-12-20" }), today), /thi hôm nay/); assert.match(F.needless(S({ date: "2026-12-20" }), today), /thi hôm nay/, "buổi bỏ lỡ hôm trước không kịp học bù nữa");
  const am = S({ date: t, start: 480, end: 540, own: true }), pm = S({ date: t, start: 760, end: 800, own: true }); assert.equal(F.needless(am, today), null); assert.equal(F.tooLate(am, today), null); assert.ok(F.tooLate(pm, today), "đè lên giờ thi 13:00");
  const free = { ...X, course: () => ({ id: "A", name: "A", status: "active", examDate: t }) }; assert.equal(F.tooLate(am, free), null, "chưa có giờ thi thì tin sinh viên"); assert.ok(F.tooLate({ ...am, own: false }, free));
  const c = { ...course.A, examDate: t }, r = F.drift({ ...X, course: () => c, sessions: [], courses: [c], tasks: [], topicsOf: () => Object.values(topic), plan: { at: 100, per: { A: {} }, short: [] } }); assert.equal(r.n, 0, "không đòi lập lại kế hoạch cho môn thi hôm nay");
});
test("Dời lịch: buổi của môn thi hôm nay hoặc đã thi không bị dời ra sau ngày thi", () => {
  for (const examDate of [t, "2026-12-20"]) {
    const r = P.reschedule({ from: t, nowMin: 420, cfg: P.DEFAULT_CFG, courses: [{ id: "A", name: "A", examDate }], tasks: [], occs: [], sessions: [S({ id: "x", date: t, start: 1140, end: 1200 })], affected: ["x"] });
    assert.equal(r.moves.length, 0, examDate); assert.equal(r.unplaced.length, 1); assert.match(r.unplaced[0].why, /ngày thi/);
  }
});
test("Sang học kỳ mới: buổi còn lại của môn học kỳ cũ không bị nhắc nữa, buổi đã bỏ lỡ vẫn nằm trong số liệu", () => {
  const c = { id: "A", name: "A", status: "active", semesterId: "s1" }, x = (term) => ({ ...X, course: () => c, term }), next = S({}), past = S({ date: "2026-12-20" });
  assert.equal(F.needless(next, x("s1")), null); assert.match(F.needless(next, x("s2")), /học kỳ khác/); assert.equal(F.counts(next, x("s2")), false); assert.equal(F.counts(past, x("s2")), true);
  assert.equal(F.needless(S({ kind: "task", taskId: "k1", topicIds: [] }), x("s2")), null, "việc có hạn thì vẫn cần làm");
});
