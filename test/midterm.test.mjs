// Kỳ thi trong học kỳ (giữa kỳ): kế hoạch phải học xong đúng phạm vi và có buổi ôn trước ngày thi đó.
import test from "node:test";
import assert from "node:assert/strict";
import * as P from "../app/js/logic/planner.js";
import * as F from "../app/js/logic/drift.js";
import * as U from "../app/js/util.js";

const from = "2026-10-05"; // Thứ Hai
const mk = (cid, n, k = 3, min = 60) => Array.from({ length: n }, (_, h) => ({ id: `${cid}h${h + 1}`, courseId: cid, no: h + 1, title: `Chương ${h + 1}`, topics: Array.from({ length: k }, (_, i) => ({ id: `${cid}-${h + 1}-${i}`, title: `T${h + 1}.${i}`, min, pri: 2, src: [], con: [], ex: [], fml: [] })) }));
const C = (id, x) => ({ id, name: id, credits: 3, difficulty: 3, level: 3, ...x });
const ctx = (x) => ({ from, nowMin: 0, cfg: P.DEFAULT_CFG, courses: [C("A", { examDate: "2026-12-28" })], chapters: mk("A", 6), progress: {}, tasks: [], occs: [], semesterEnd: "2027-01-17", ...x });
const E = (id, cid, date, ch = []) => ({ id, courseId: cid, date, name: "Thi giữa kỳ", ch });
const ofExam = (p, id) => p.sessions.filter((s) => s.examId === id), learnOf = (p, chs) => p.sessions.filter((s) => s.kind === "learn" && chs.includes(s.chapterId));

test("Giữa kỳ: học xong phạm vi trước ngày thi, có buổi ôn và một đề mô phỏng đúng phạm vi", () => {
  const p = P.buildPlan(ctx({ exams: [E("m", "A", "2026-11-04", ["Ah1", "Ah2", "Ah3"])] })), r = ofExam(p, "m");
  assert.ok(r.length >= 3, `${r.length} buổi ôn`); assert.ok(r.every((s) => s.date < "2026-11-04")); assert.equal(r.filter((s) => s.kind === "mock").length, 1);
  assert.deepEqual([...new Set(r.flatMap((s) => s.chapterIds))].sort(), ["Ah1", "Ah2", "Ah3"]);
  const inScope = learnOf(p, ["Ah1", "Ah2", "Ah3"]), rest = learnOf(p, ["Ah4", "Ah5", "Ah6"]);
  assert.equal(new Set(inScope.flatMap((s) => s.topicIds)).size, 9); assert.ok(inScope.every((s) => s.date < "2026-11-04"), "mọi chủ đề trong phạm vi học trước ngày thi"); assert.equal(new Set(rest.flatMap((s) => s.topicIds)).size, 9);
  const last = inScope.at(-1), first = rest[0]; assert.ok(last.date < first.date || (last.date === first.date && last.end <= first.start), "chương ngoài phạm vi học sau");
  assert.ok(p.sessions.some((s) => s.kind === "review" && !s.examId && s.date > "2026-11-04" && s.date < "2026-12-28"), "vẫn ôn cuối kỳ"); assert.deepEqual(p.exams, ["m"]); assert.equal(p.short.length, 0, JSON.stringify(p.short));
});
test("Giữa kỳ: chưa khai phạm vi thì tạm tính nửa đầu, hoặc tới chương đã học", () => {
  const chs = mk("A", 6); assert.deepEqual(P.scopeOf(E("m", "A", "x"), chs, {}).chs.map((h) => h.no), [1, 2, 3]); assert.equal(P.scopeOf(E("m", "A", "x"), chs, {}).guess, true);
  assert.deepEqual(P.scopeOf(E("m", "A", "x"), chs, { "A-5-0": { st: 2 } }).chs.map((h) => h.no), [1, 2, 3, 4, 5]); const s = P.scopeOf(E("m", "A", "x", ["Ah2", "mất"]), chs, {}); assert.deepEqual([s.chs.map((h) => h.no), s.guess], [[2], false]);
  const p = P.buildPlan(ctx({ exams: [E("m", "A", "2026-11-04")] })); assert.deepEqual([...new Set(ofExam(p, "m").flatMap((s) => s.chapterIds))].sort(), ["Ah1", "Ah2", "Ah3"]);
});
test("Giữa kỳ sát ngày: phần không kịp được báo rõ và vẫn học tiếp sau kỳ thi", () => {
  const p = P.buildPlan(ctx({ exams: [E("m", "A", "2026-10-09", ["Ah1", "Ah2", "Ah3", "Ah4"])] })), lack = p.short.find((x) => x.examId === "m" && x.type === "learn");
  assert.ok(lack && lack.minutes > 0 && lack.topics.length > 0, JSON.stringify(p.short)); assert.equal(new Set(learnOf(p, mk("A", 6).map((h) => h.id)).flatMap((s) => s.topicIds)).size, 18, "không chủ đề nào bị bỏ"); assert.ok(ofExam(p, "m").every((s) => s.date < "2026-10-09"));
});
test("Tuần thi giữa kỳ bốn môn: môn nào cũng có ít nhất hai buổi ôn, không trùng, không vượt trần", () => {
  const ids = ["A", "B", "D", "G"], p = P.buildPlan(ctx({ courses: ids.map((i) => C(i, { examDate: "2026-12-28" })), chapters: ids.flatMap((i) => mk(i, 4, 2, 45)), exams: ids.map((i, k) => E("m" + i, i, U.addDays("2026-11-02", k), [`${i}h1`, `${i}h2`])) }));
  for (const i of ids) assert.ok(ofExam(p, "m" + i).length >= 2, i + ": " + ofExam(p, "m" + i).length);
  const by = {}; for (const s of p.sessions) (by[s.date] ||= []).push(s); for (const [d, xs] of Object.entries(by)) { xs.sort((a, b) => a.start - b.start); xs.forEach((s, i) => i && assert.ok(s.start >= xs[i - 1].end)); assert.ok(U.sum(xs, (s) => s.end - s.start) <= P.DEFAULT_CFG.maxDaily[U.dow(d)]); }
});
test("Giữa kỳ của môn chưa có ngày thi cuối kỳ, đã học hết phạm vi, hoặc môn chưa có chương", () => {
  const prog = { A: { t: Object.fromEntries(mk("A", 3).flatMap((h) => h.topics).map((x) => [x.id, { st: 2, last: from }])) } }, p = P.buildPlan(ctx({ courses: [C("A", { examDate: "" })], progress: prog, exams: [E("m", "A", "2026-10-20", ["Ah1", "Ah2", "Ah3"])] }));
  assert.ok(ofExam(p, "m").length >= 3); assert.equal(learnOf(p, ["Ah1", "Ah2", "Ah3"]).length, 0); assert.equal(new Set(learnOf(p, ["Ah4", "Ah5", "Ah6"]).flatMap((s) => s.topicIds)).size, 9); assert.ok(p.sessions.some((s) => s.kind === "learn" && s.date < "2026-10-14"), "không ngồi không chờ tới kỳ thi");
  const none = P.buildPlan(ctx({ chapters: [], exams: [E("m", "A", "2026-10-20")] })); assert.deepEqual([none.sessions.length, none.exams], [0, []]);
  const now = P.buildPlan(ctx({ exams: [E("m", "A", from)] })); assert.equal(ofExam(now, "m").length, 0, "thi hôm nay thì không xếp buổi ôn");
});
test("Độ lệch: kỳ thi thêm sau khi lập kế hoạch, dời ngày, bị xóa, đã thi xong", () => {
  const c = C("A", { status: "active", examDate: "2026-12-28" }), ex = E("m", "A", "2026-11-04"), S = (x) => ({ id: U.uid(), kind: "review", courseId: "A", chapterIds: ["Ah1"], topicIds: [], examId: "m", date: "2026-11-02", start: 1140, end: 1200, status: "planned", ...x });
  const X = (e, t = from) => ({ t, m: 600, course: () => c, task: () => null, topic: () => null, prog: () => ({}), exam: (id) => (e && e.id === id ? e : null) }), D = (e, ss, plan, t) => F.drift({ ...X(e, t), sessions: ss, courses: [c], tasks: [], topicsOf: () => [], exams: e ? [e] : [], plan: { at: 100, per: { A: {} }, short: [], ...plan } });
  assert.deepEqual(D(ex, [], {}).exams.map((e) => e.id), ["m"]); assert.equal(D(ex, [], {}).n, 1); assert.equal(D(ex, [S({})], {}).n, 0); assert.equal(D(ex, [], { exams: ["m"] }).n, 0, "đã tính trong kế hoạch, thiếu giờ thì không nhắc hai lần"); assert.equal(D(ex, [], { per: {} }).n, 0, "môn đã bỏ chọn thì không nhắc");
  assert.ok(F.tooLate(S({ date: "2026-11-04" }), X(ex))); assert.ok(F.tooLate(S({}), X({ ...ex, date: "2026-10-30" })), "kỳ thi dời lên sớm hơn"); assert.equal(F.tooLate(S({}), X(ex)), null);
  assert.match(F.needless(S({}), X(null)), /xóa/); assert.match(F.needless(S({ date: "2026-11-05" }), X(ex, "2026-11-05")), /đã thi/); assert.match(F.needless(S({ date: "2026-11-05" }), X(ex, "2026-11-04")), /thi hôm nay/); assert.equal(F.needless(S({}), X(ex)), null);
});
test("Dời lịch: buổi ôn giữa kỳ không bị dời qua ngày thi giữa kỳ; đổi kỳ thi thì so sánh kế hoạch nhận ra", () => {
  const s = { id: "x", kind: "review", courseId: "A", chapterIds: ["Ah1"], topicIds: [], examId: "m", date: "2026-10-05", start: 1140, end: 1200, status: "planned" }, busy = U.range("2026-10-05", "2026-10-08").map((d) => ({ date: d, start: 0, end: 1439, kind: "busy" }));
  const go = (d) => P.reschedule({ from, nowMin: 0, cfg: P.DEFAULT_CFG, courses: [C("A", { examDate: "2026-12-28" })], tasks: [], exams: [E("m", "A", d)], occs: busy, sessions: [s], affected: ["x"] });
  const a = go("2026-10-14"); assert.equal(a.moves.length, 1); assert.ok(a.moves[0].to.date < "2026-10-14"); const b = go("2026-10-09"); assert.equal(b.moves.length, 0); assert.match(b.unplaced[0].why, /trước hạn|ngày thi/);
  assert.equal(F.compare([s], [{ ...s, id: "y", examId: undefined, date: "2026-12-20" }]).added, 1);
});
test("Tên và nội dung buổi ôn giữa kỳ nói rõ ôn cho kỳ thi nào", () => {
  const chs = mk("A", 3), D = { course: C("A"), exam: E("m", "A", "2026-11-04"), chapters: new Map(chs.map((h) => [h.id, h])), topics: new Map(), prog: {} };
  assert.match(P.sessionTitle({ kind: "review", chapterIds: ["Ah1"], examId: "m" }, D), /4\/11.*chương 1/i); assert.match(P.sessionTitle({ kind: "mock", mock: 1, chapterIds: ["Ah1"], examId: "m" }, D), /mô phỏng.*4\/11/i); assert.match(P.sessionTitle({ kind: "mock", mock: 2, chapterIds: ["Ah1"] }, { ...D, exam: null }), /số 2/);
  assert.match(P.sessionScript({ kind: "review", start: 1140, end: 1185, chapterIds: ["Ah1"], examId: "m" }, D).goal, /4\/11/);
});
