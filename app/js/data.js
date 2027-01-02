// Truy vấn và thao tác nghiệp vụ trên kho dữ liệu. Mọi trang và agent đi qua đây để không lệch nhau.
import { S, list, get, put, patch, del, mutate, add, use, ready, inClaude } from "./store.js";
import { uid, today, nowMin, addDays, diffDays, weekStart, monthKey, toMin, hm, by, dm, dmy, dow, dayName, range, cut, dur, num, clone, utf8, thi, norm, parseNum } from "./util.js";
import { occurrences, conflicts, KINDS } from "./logic/schedule.js";
import { DEFAULT_CFG, sessionTitle, sessionScript, reschedule, hitBy, LEVELS, splitWork, workLeft, scopeOf, buildPlan } from "./logic/planner.js";
import { needless, tooLate, counts, drift as driftOf, over, compare } from "./logic/drift.js";
import { PRESETS, courseResult, gpaOf, cumulative, totalText, scoreFor } from "./logic/gpa.js";
import { defaultNoti, dueNotis } from "./logic/notify.js";
import { isDue } from "./logic/srs.js";
import { courseProgress, weekStats, planRate, lag, weakTopics, streak } from "./logic/stats.js";
import { attendance } from "./logic/attend.js";
import { degree } from "./logic/degree.js";
import { semOrder } from "./logic/transcript.js";
import { improve, verdict, lowered } from "./logic/improve.js";
import { context, session as fitSession, activeWeeks, runText, valid } from "./logic/fit.js";
import { EX } from "./logic/moves.js";
import { logDecision } from "./agents.js";
import { UNIT } from "./ingest.js";

export const TONES = ["blue", "mint", "peach", "lilac", "sky", "lemon", "rose", "sand"];
const memo = {}; // nhớ theo phiên bản kho
const once = (k, f) => { const m = memo[k]; if (m && m.v === S.ver && m.mode === S.mode) return m.r; const r = f(); memo[k] = { v: S.ver, mode: S.mode, r }; return r; };

export const CORE = ["profile", "settings", "semesters", "courses", "course_topics", "learning_progress", "timetables", "tasks", "study_sessions", "documents", "notifications", "flashcards", "pomodoro_sessions", "fitness", "workouts", "body_metrics"];
export const profile = () => get("profile", "main") || {};
export const settings = () => { const s = get("settings", "main") || {}; const n = defaultNoti(); return { pomo: { work: 25, rest: 5 }, periods: { first: "07:00", len: 50, gap: 10 }, ...s, plan: { ...clone(DEFAULT_CFG), ...(s.plan || {}) }, noti: { on: { ...n.on, ...(s.noti?.on || {}) }, lead: { ...n.lead, ...(s.noti?.lead || {}) } } }; };
export const saveSettings = (x) => mutate("settings", "main", (d) => ({ ...(d || {}), ...x }));
export const saveProfile = (x) => mutate("profile", "main", (d) => ({ ...(d || {}), ...x }));
export const scheme = () => { const s = settings(); return s.schemeId === "custom" ? s.scheme || PRESETS.bgd08 : s.schemeId ? { ...PRESETS[s.schemeId], ...(s.schemeOver || {}) } : null; };

export const semesters = () => [...list("semesters")].sort(by((x) => x.order ?? 0));
export const semester = () => get("semesters", profile().semesterId || "") || semesters().at(-1) || null;
// Học kỳ ghi dài hơn một năm là nhập nhầm ngày: lịch lớp lặp tới tận ngày kết thúc và kế hoạch chia sai số tuần.
export const longTerm = (s) => !!(s?.start && s.end && diffDays(s.start, s.end) > 366);
export const sortSems = async () => { for (const x of semOrder(semesters())) if (get("semesters", x.id)?.order !== x.order) await patch("semesters", x.id, { order: x.order }); };
export const courses = (all) => list("courses").filter((c) => all || (c.semesterId === semester()?.id && c.status !== "withdrawn")).sort(by((c) => c.createdAt || 0));
export const course = (id) => (id ? get("courses", id) : null);
// Môn đã rút: lịch lớp, việc và thẻ nhớ vẫn được giữ, nhưng không hiện trong lịch, không nhắc và không chiếm giờ học.
export const quit = (id) => course(id)?.status === "withdrawn";
// Danh sách để chọn môn. Môn đang gắn mà đã rút hoặc thuộc học kỳ khác vẫn có mặt, để lưu lại không bị mất.
export const courseOpts = (none, cur) => { const cs = courses(), c = cs.some((x) => x.id === cur) ? null : course(cur); return [["", none], ...cs.map((x) => [x.id, x.name]), ...(c ? [[c.id, `${c.name} (${c.status === "withdrawn" ? "đã rút" : "học kỳ khác"})`]] : [])]; };
export const tone = (c) => TONES[(c?.color ?? 0) % TONES.length];
export const chapters = (cid) => once("ch", () => { const m = new Map(); for (const h of [...list("course_topics")].sort(by((x) => x.no))) (m.get(h.courseId) || m.set(h.courseId, []).get(h.courseId)).push(h); return m; }).get(cid) || [];
export const maps = () => once("maps", () => { const topics = new Map(), chs = new Map(); for (const h of list("course_topics")) { chs.set(h.id, h); for (const t of h.topics || []) topics.set(t.id, { t, h }); } return { topics, chapters: chs }; });
export const progress = (cid) => get("learning_progress", cid) || { t: {} };
export const progOf = (cid) => courseProgress(chapters(cid), progress(cid));
export const docInfo = (id) => { const d = get("documents", id); return d ? { name: cut(d.name.replace(/\.[a-z0-9]+$/i, ""), 34), unit: UNIT[d.unit] || "tr.", d } : null; };

// ---- Buổi tự học ----
export const sessions = () => once("ses", () => list("study_sessions").flatMap((w) => Object.values(w.items || {})).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.start - b.start)));
export const session = (id) => sessions().find((s) => s.id === id) || null;
export const D = (s) => ({ ...maps(), course: course(s.courseId), task: s.taskId ? get("tasks", s.taskId) : null, exam: midOf(s.examId), prog: progress(s.courseId).t || {} });
export const titleOf = (s) => sessionTitle(s, D(s));
export const scriptOf = (s) => sessionScript(s, D(s));
// Buổi còn cần học. Việc đã xong, chủ đề đã học, môn đã rút hoặc đã thi thì buổi của chúng không được nhắc hay tính chậm.
const look = () => ({ t: today(), m: nowMin(), course, task: (id) => get("tasks", id), topic: (id) => maps().topics.get(id)?.t, prog: (c) => progress(c).t || {}, exam: midOf, term: semester()?.id });
export const spare = (s) => needless(s, look());
export const lateFor = (s) => tooLate(s, look());
// Buổi tính vào số liệu tuần, tỷ lệ hoàn thành và chuỗi ngày: không gồm buổi thừa vì việc đã xong sớm.
export const counted = () => once(`cnt:${today()}`, () => { const x = look(); return sessions().filter((s) => counts(s, x)); });
export const active = () => once(`act:${today()}`, () => { const x = look(); return sessions().filter((s) => !needless(s, x)); });
export const missed = (days = 14) => { const t = today(), a = addDays(t, -days); return active().filter((s) => s.status === "planned" && s.date < t && s.date >= a); };
export const lagOf = (cid) => lag(cid, active(), today());
export const courseOver = (c) => over(c, today());
// Chỗ lệch giữa kế hoạch và tình trạng thật, để đề nghị cập nhật.
export const drift = () => once(`drift:${today()}:${Math.floor(nowMin() / 15)}`, () => driftOf({ ...look(), sessions: sessions(), courses: courses(), tasks: liveTasks(), exams: mids(), topicsOf: (id) => chapters(id).flatMap((h) => h.topics || []), plan: plan() }));
// Mức điểm trung bình cần cho mục tiêu GPA học kỳ, dùng khi môn chưa có mục tiêu riêng.
export const goalScore = () => scoreFor(settings().targetGpa, scheme());

// Một dòng tóm tắt cho kế hoạch tuần: chương nào, bao nhiêu bài tập, ôn lại phần nào.
export function detailOf(s) {
  if (s.kind === "task") { const k = get("tasks", s.taskId); return k?.due ? `Hạn ${dm(k.due)}` : ""; }
  if (s.kind === "mock") return "Làm đề đúng giờ, rồi chữa câu sai";
  const M = maps(), x = scriptOf(s), n = x.exercises.length, no = s.kind === "learn" && M.topics.get(s.topicIds?.[0])?.h.no, rev = (s.rev || []).map((id) => M.topics.get(id)?.t.title).filter(Boolean);
  const l = [no != null && no !== false && `chương ${no}`, n && `${n} bài tập`, rev.length && `ôn lại ${rev.join(", ")}`].filter(Boolean).join(", "); return l && l[0].toUpperCase() + l.slice(1);
}

export const setSession = (id, x) => { const s = session(id); return s && mutate("study_sessions", weekStart(s.date), (d) => { if (!d?.items?.[id]) return undefined; d.items[id] = { ...d.items[id], ...x }; return d; }); };
export async function moveSessions(next) { // [{...buổi mới}], chuyển đúng tuần
  const old = new Map(next.map((n) => [n.id, session(n.id)])), wk = new Map();
  const w = (d) => wk.get(weekStart(d)) || wk.set(weekStart(d), { out: [], in: [] }).get(weekStart(d));
  for (const n of next) { const o = old.get(n.id); if (o) w(o.date).out.push(n.id); w(n.date).in.push(n); }
  await Promise.all([...wk].map(([k, v]) => mutate("study_sessions", k, (d) => { const items = { ...(d?.items || {}) }; v.out.forEach((id) => delete items[id]); v.in.forEach((s) => (items[s.id] = s)); return { items }; })));
}
export const dropSessions = (ids) => { const g = new Map(); for (const id of ids) { const s = session(id); if (s) (g.get(weekStart(s.date)) || g.set(weekStart(s.date), []).get(weekStart(s.date))).push(id); } return Promise.all([...g].map(([k, v]) => mutate("study_sessions", k, (d) => { const items = { ...(d?.items || {}) }; v.forEach((id) => delete items[id]); return { items }; }))); };
// Buổi giữ nguyên khi lập lại kế hoạch: buổi đã học hôm nay, buổi ôn phần yếu và buổi sinh viên tự thêm.
export const fixedSessions = () => { const t = today(); return active().filter((s) => (s.date === t && s.status === "done") || (s.date >= t && s.status === "planned" && (s.again || s.own))); };
// Việc đã quá hạn trong hai tuần mà chưa xong, để hỏi có xếp giờ làm bù không.
export const lateWork = () => openTasks().filter((k) => k.due && k.due >= addDays(today(), -14) && (k.due < today() || (k.due === today() && toMin(k.dueTime || "23:59") - nowMin() < 45)) && !["midterm", "final"].includes(k.type) && workSessions(k).length);
export const lateIds = () => new Set(lateWork().filter((k) => k.due >= addDays(today(), -7)).map((k) => k.id));
export const courseSet = () => Object.fromEntries(courses().map((c) => [c.id, { on: !courseOver(c), level: c.level || 3, difficulty: c.difficulty || 3, examDate: c.examDate || "", targetScore: c.targetScore ?? "" }]));
// Bản nháp của lịch học mới và phần khác với lịch đang dùng. Chưa ghi gì vào kho.
// cs: điều sinh viên vừa chỉnh cho từng môn; late: việc quá hạn được làm bù; scope: phạm vi thi vừa sửa.
export function draftPlan({ cfg = settings().plan, cs = courseSet(), late = lateIds(), scope = {} } = {}) {
  const t = today(), goal = goalScore(), sem = semester()?.end, gone = (c) => courseOver({ ...c, examDate: cs[c.id]?.examDate });
  const xs = courses().filter((c) => cs[c.id]?.on && !gone(c)).map((c) => ({ ...c, ...cs[c.id], level: +cs[c.id].level, difficulty: +cs[c.id].difficulty, targetScore: parseNum(cs[c.id].targetScore) ?? goal ?? undefined }));
  const p = buildPlan({ from: t, nowMin: nowMin(), cfg, courses: xs, chapters: xs.flatMap((c) => chapters(c.id)), progress: Object.fromEntries(xs.map((c) => [c.id, progress(c.id)])), tasks: liveTasks().filter((k) => cs[k.courseId]?.on !== false || gone(course(k.courseId))), exams: mids().filter((e) => e.date > t).map((e) => ({ ...e, ch: scope[e.id] || e.ch })), occs: occs(t, addDays(t, 170)), semesterEnd: sem && diffDays(t, sem) > 3 ? sem : null, keep: fixedSessions(), late: lateWork().filter((k) => late.has(k.id)).map((k) => k.id) });
  const fx = new Set(fixedSessions().map((s) => s.id)); return { p, cfg, cmp: settings().planId ? compare([...active().filter((s) => !fx.has(s.id) && (s.status === "waiting" || (s.status === "planned" && s.date >= t))), ...missed(60)], p.sessions) : null };
}
export async function applyPlan(p, cfg) { // thay các buổi sắp tới; buổi đã học, buổi ôn và buổi tự thêm giữ nguyên. Trả về hàm hoàn tác.
  const was = clone(list("study_sessions")), set0 = { plan: settings().plan, planId: settings().planId || null };
  const t = p.from, id = uid(), stay = new Set(fixedSessions().map((s) => s.id)), wk = new Map(), at = (d) => wk.get(weekStart(d)) || wk.set(weekStart(d), []).get(weekStart(d));
  // Nội dung của buổi bỏ lỡ và buổi chờ xếp đã nằm trong kế hoạch mới: buổi cũ ở lại lịch sử, không bị nhắc học lần nữa.
  const next = (s) => (s.status === "waiting" || s.status === "planned" ? (stay.has(s.id) ? s : s.date < t ? { ...s, status: "missed", plan: id } : null) : s);
  for (const s of sessions()) if (next(s) !== s) at(s.date);
  for (const s of p.sessions) at(s.date).push(s);
  await Promise.all([...wk].map(([k, v]) => mutate("study_sessions", k, (d) => { const items = {}; for (const [i, s] of Object.entries(d?.items || {})) { const n = next(s); if (n) items[i] = n; } v.forEach((s) => (items[s.id] = s)); return { items }; })));
  await put("study_plans", { id, at: Date.now(), from: p.from, to: p.horizon, count: p.sessions.length, minutes: p.minutes, short: p.short, per: p.per, exams: p.exams });
  await saveSettings({ plan: cfg, planId: id });
  logDecision("planner", "Sinh viên duyệt kế hoạch học", `${p.sessions.length} buổi, ${dur(p.minutes)}, từ ${dm(p.from)} đến ${dm(p.horizon)}`);
  notify({ key: `plan:${id}`, type: "plan", title: "Kế hoạch học mới đã sẵn sàng", body: `${p.sessions.length} buổi đến ${dm(p.horizon)}`, to: "plan" });
  // Buổi đã học xong sau lúc áp dụng thì vẫn giữ.
  return async () => { const old = new Map(was.map((w) => [w.id, w.items || {}])); await Promise.all([...new Set([...old.keys(), ...list("study_sessions").map((w) => w.id)])].map((k) => mutate("study_sessions", k, (d) => { const done = Object.fromEntries(Object.entries(d?.items || {}).filter(([, s]) => s.status === "done")), items = { ...(old.get(k) || {}), ...done }; return Object.keys(items).length || old.has(k) ? { items } : null; }))); await saveSettings(set0); await del("study_plans", id); };
}
export const plan = () => { const id = settings().planId; return id ? get("study_plans", id) : null; };

// ---- Lịch ----
export const events = () => list("timetables");
const liveEvents = () => events().filter((e) => !quit(e.courseId));
// Lịch thi lấy ở mọi học kỳ, nên đổi học kỳ đang học không làm mất ngày thi nào.
const examined = () => list("courses").filter((c) => c.examDate && c.status !== "withdrawn");
const examEvents = () => examined().map((c) => ({ id: "c-" + c.id, kind: "exam", title: `Thi ${c.name}${c.examTime ? "" : " (chưa có giờ)"}`, noTime: !c.examTime, courseId: c.id, date: c.examDate, start: c.examTime || "07:00", end: hm(Math.min(1439, toMin(c.examTime || "07:00") + (c.examMinutes || 90))), room: c.examRoom, virtual: true }));
// Lịch thi đã có ngày mà chưa có giờ: vẫn hiện trên lịch, ghi rõ là chưa có giờ.
// Kỳ thi chưa có giờ tạm đứng ở 7:00 để có chỗ trên lịch. Chỗ nào hiện chữ thì không được ghi 07:00 như giờ thật.
export const clock = (x) => (x.ev?.noTime ? "Cả ngày" : `${hm(x.start)}–${hm(x.end)}`);
const shown = (e) => (e.noTime ? { ...e, title: `${e.title} (chưa có giờ)` } : e);
export const occs = (a, b) => once(`oc:${a}:${b}`, () => occurrences([...liveEvents().map(shown), ...examEvents(), ...(fitNow() ? fitEvents(fitNow(), a, b) : [])], a, b));
export const sesItem = (s) => ({ key: s.id, id: s.id, sid: s.id, date: s.date, start: s.start, end: s.end, kind: "study", title: titleOf(s), courseId: s.courseId, s });
export const agenda = (a, b) => [...occs(a, b), ...sessions().filter((s) => s.date >= a && s.date <= b && !["skipped", "waiting"].includes(s.status)).map(sesItem)].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.start - y.start));
export const clashes = (a, b) => { const live = new Set(active().map((s) => s.id)); return conflicts(agenda(a, b).filter((x) => !x.ev?.noTime && (!x.s || (x.s.status === "planned" && live.has(x.s.id))))); };
export const examList = () => [
  ...examined().map((c) => ({ id: "c-" + c.id, courseId: c.id, name: c.name, date: c.examDate, time: c.examTime, room: c.examRoom, kind: "Cuối kỳ" })),
  ...liveEvents().filter((e) => e.kind === "exam" && e.date).map((e) => ({ id: e.id, courseId: e.courseId, name: e.title, date: e.date, time: e.noTime ? "" : e.start, room: e.room, kind: isMid(e) ? "Giữa kỳ" : "Kiểm tra", ev: e })),
  ...liveTasks().filter((t) => ["midterm", "final", "quiz"].includes(t.type) && t.due && t.status !== "done" && !(t.type === "final" && course(t.courseId)?.examDate === t.due) && !(t.type === "midterm" && midEvent(t.courseId)?.date === t.due)).map((t) => ({ id: t.id, courseId: t.courseId, name: t.title, date: t.due, time: t.dueTime, kind: "Từ danh sách việc", task: t })),
].sort(by((x) => x.date + (x.time || "")));

// ---- Thi giữa kỳ ----
// Lịch thi giữa kỳ là một lịch thi trong thời khóa biểu, nên form môn học, lịch thi, kế hoạch học và lời nhắc cùng đọc một chỗ.
// mid ghi rõ có phải thi giữa kỳ không; lịch cũ hoặc lấy từ thư chưa có mid thì nhìn tên.
export const isMid = (e) => e.kind === "exam" && !!e.date && (e.mid ?? /giua k[iy]\b/.test(norm(e.title)));
const soonest = (xs) => { const t = today(), s = [...xs].sort(by((x) => x[0])); return (s.find(([d]) => d >= t) || s.at(-1))?.[1] || null; };
export const midEvent = (cid) => (cid ? soonest(events().filter((e) => e.courseId === cid && isMid(e)).map((e) => [e.date, e])) : null);
const midTask = (cid) => (cid ? soonest(tasks().filter((k) => k.courseId === cid && k.type === "midterm" && k.due && k.status !== "done").map((k) => [k.due, k])) : null);
// Những gì đang ghi về kỳ thi giữa kỳ của môn, để đổ vào form. Chưa có lịch thi mà có việc loại Thi giữa kỳ thì lấy ngày của việc đó.
export function midInfo(cid) {
  const ev = midEvent(cid), task = ev ? null : midTask(cid);
  return { ev, task, date: ev?.date || task?.due || "", time: ev ? (ev.noTime ? "" : ev.start) : task?.dueTime && task.dueTime !== "23:59" ? task.dueTime : "", room: ev?.room || "", minutes: ev && !ev.noTime ? Math.max(15, toMin(ev.end) - toMin(ev.start)) : 60, ch: ev?.chapterIds || task?.chapterIds || [] };
}
const midName = (n) => `Thi giữa kỳ ${n}`;
// x: { date, time, room, minutes, ch }; was: midInfo lúc mở form; old: tên môn trước khi sửa. Để trống ngày là gỡ lịch thi. Trả về hàm hoàn tác khi có gỡ.
export async function saveMid(c, x, was, old) {
  const { ev, task } = was;
  if (!x.date) {
    if (ev) { await del("timetables", ev.id); return () => put("timetables", ev); }
    if (task) { await patch("tasks", task.id, { due: "" }); return () => patch("tasks", task.id, { due: task.due }); } return null;
  }
  const s = x.time || "07:00", next = { ...(ev || { id: uid(), kind: "exam", teacher: "", note: "", wage: null, source: "manual" }), title: !ev || [midName(old), midName(c.name)].includes(ev.title) ? midName(c.name) : ev.title, mid: true, courseId: c.id, date: x.date, start: s, end: hm(Math.min(1439, toMin(s) + x.minutes)), noTime: !x.time, room: x.room, chapterIds: x.ch };
  if (!ev || JSON.stringify({ ...ev, noTime: !!ev.noTime }) !== JSON.stringify({ ...ev, ...next })) await put("timetables", next);
  if (task && (task.due !== x.date || (x.time && task.dueTime !== x.time))) await patch("tasks", task.id, { due: x.date, ...(x.time ? { dueTime: x.time } : {}) });
  return null;
}

// Kỳ thi trong học kỳ của môn đã có chương. Kế hoạch học xong phạm vi và xếp buổi ôn trước các kỳ thi này.
// Cùng môn, cùng ngày mà ghi ở hai nơi thì tính một, ưu tiên nơi đã khai phạm vi.
export const mids = () => once("mids", () => { const seen = new Set(), xs = examList().filter((e) => (e.ev || e.task?.type === "midterm") && course(e.courseId) && chapters(e.courseId).some((h) => h.topics?.length)).map((e) => ({ id: e.id, src: e.ev ? "timetables" : "tasks", courseId: e.courseId, name: e.name, date: e.date, time: e.time, ch: (e.ev || e.task).chapterIds || [] })); return xs.sort((a, b) => b.ch.length - a.ch.length).filter((e) => { const k = e.courseId + e.date; return !seen.has(k) && seen.add(k); }).sort(by((e) => e.date)); });
export const midOf = (id) => (id && mids().find((e) => e.id === id)) || null;
export const midScope = (e) => scopeOf(e, chapters(e.courseId), progress(e.courseId).t || {});

// ---- Việc ----
export const TASK = { hw: "Bài tập cá nhân", group: "Bài tập nhóm", big: "Bài tập lớn", report: "Báo cáo", talk: "Thuyết trình", quiz: "Kiểm tra", midterm: "Thi giữa kỳ", final: "Thi cuối kỳ", personal: "Việc cá nhân" };
export const STATUS = { todo: "Chưa bắt đầu", doing: "Đang thực hiện", review: "Chờ kiểm tra", done: "Hoàn thành" };
export const PRI = { 3: ["Cao", "rose"], 2: ["Vừa", "lemon"], 1: ["Thấp", "gray"] };
export const tasks = () => list("tasks");
export const liveTasks = () => tasks().filter((t) => !quit(t.courseId));
export const openTasks = () => liveTasks().filter((t) => t.status !== "done").sort(by((t) => (t.due || "9999") + (t.dueTime || "")));

// ---- Thời gian học thật ----
export const logs = () => once("logs", () => list("pomodoro_sessions").flatMap((m) => m.items || []));
// Mã tạo sẵn ở ngoài, nên phép sửa chạy lại cũng không ghi trùng.
export const logStudy = (x) => { const l = { id: uid(), date: today(), at: nowMin(), ...x }; return mutate("pomodoro_sessions", monthKey(l.date), (d) => ({ items: [...(d?.items || []).filter((i) => i.id !== l.id), l] })); };
export const dropLog = (id) => { const m = list("pomodoro_sessions").find((x) => x.items?.some((i) => i.id === id)); return m && mutate("pomodoro_sessions", m.id, (d) => (d ? { items: (d.items || []).filter((i) => i.id !== id) } : undefined)); };
export const week = (d = today()) => weekStats(counted(), logs(), d);
// Tổng tín chỉ để tốt nghiệp: chương trình đào tạo ghi thì lấy, không thì lấy số sinh viên tự khai.
export const gradTotal = () => get("curriculum", "main")?.total || settings().gradCredits || null;
export const degreeNow = () => once("degree", () => { const c = get("curriculum", "main"), sc = scheme(); return c?.items?.length && sc ? degree({ ...c, total: gradTotal() }, list("courses"), (x) => courseResult(x, sc), semester()?.id) : null; });
export const streakNow = () => once("streak", () => streak(logs(), counted(), today()));

// ---- Thể dục ----
// Thông số tập ở fitness/main; số đo và buổi đã tập gộp theo tháng. Lịch tập tính lại từ các số liệu này, không lưu sẵn buổi nào.
const monthly = (n) => list(n).flatMap((m) => (Array.isArray(m.items) ? m.items : [])).filter((i) => i && typeof i.date === "string");
export const fitCfg = () => once("fitcfg", () => valid(get("fitness", "main")));
export const saveFit = (x) => mutate("fitness", "main", (d) => ({ ...(d || {}), ...(typeof x === "function" ? x(d || {}) : x) }));
export const metrics = () => once("metrics", () => monthly("body_metrics").sort(by((i) => i.date)));
export const lastOf = (k) => metrics().filter((i) => i[k]).at(-1)?.[k] ?? null;
export const workouts = () => once("workouts", () => monthly("workouts").sort(by((l) => l.date + String(l.at || 0).padStart(4, "0"))));
export const dropIn = (n, x) => mutate(n, monthKey(x.date), (d) => (d ? { items: (d.items || []).filter((i) => i.id !== x.id) } : undefined));
// Thêm hoặc sửa một mục của tháng. Đổi ngày sang tháng khác thì ghi bản mới xong mới gỡ khỏi tháng cũ, để lỗi giữa chừng không làm mất mục.
export async function putIn(n, x, was) { const r = await mutate(n, monthKey(x.date), (d) => ({ items: [...(d?.items || []).filter((i) => i.id !== x.id), x] })); if (was && monthKey(was.date) !== monthKey(x.date)) await dropIn(n, was); return r; }
// Hoàn cảnh xếp bài với thông số đã lưu, hoặc với thông số đang nhập (kg, waist chưa lưu).
export const fitWith = (cfg, kg = lastOf("kg"), waist = lastOf("waist"), plus = []) => { const t = today(), logs = [...workouts(), ...plus]; return context(cfg, { kg, waist, year: +t.slice(0, 4), weeks: activeWeeks(cfg, logs, t), logs, t }); };
export const fitNow = () => once(`fit:${today()}`, () => { const c = fitCfg(); return c && !c.off ? fitWith(c) : null; });
export const fitOn = (d) => once(`fit:${today()}:${d}`, () => { const c = fitNow(); return c && fitSession(c, d); });
export const fitLog = (key) => workouts().find((w) => w.key === key) || null;
export const fitLive = { key: "" }; // buổi đang tập dở, để không nhắc giờ của chính buổi đó
export const fitStart = (cfg, d) => cfg.at?.[dow(d)] || cfg.start;
// Hôm nay tập gì, bằng chữ: dùng cho trợ lý. Chỉ có tên bài và mức, không có số đo cơ thể.
export function fitToday() {
  const t = today(), c = fitNow(); if (!c) return "Chưa có lịch tập. Mở trang Thể dục, nhập cân nặng, chiều cao và ngày rảnh để app xếp bài."; if (c.gate === "stop") return "App chưa xếp bài tập: cần bác sĩ đồng ý trước. Mở trang Thể dục để xem.";
  const xs = occs(t, addDays(t, 13)).filter((x) => x.kind === "fit"), x = xs.find((o) => o.date === t), nx = xs.find((o) => o.date > t); if (!x) return `Hôm nay là ngày nghỉ.${nx ? ` Buổi kế: ${dayName(nx.date)} ${hm(nx.start)}, ${fitOn(nx.ev.fit).name}.` : ""}`;
  const s = fitOn(x.ev.fit), lv = (i) => `${EX[i.id].n} ${i.sets} hiệp × ${i.goal} ${EX[i.id].u === "s" ? "giây" : "lần"}`; return `${fitLog(x.ev.fit) ? "Hôm nay đã tập xong" : `Hôm nay tập lúc ${hm(x.start)}`}: **${s.name}**, khoảng ${s.min} phút.\n${s.blocks.map((b) => `- ${b.name}: ${b.segs ? runText(b) : b.items[0].sets ? b.items.map(lv).join("; ") : `${b.min} phút`}`).join("\n")}`;
}
// Các buổi tập trong [a, b] thành lịch. Khóa của buổi là ngày gốc, buổi dời đi vẫn giữ khóa đó.
export function fitEvents(c, a, b) {
  const { skip = [], moves = {} } = c.cfg, one = (orig, date, at) => { const s = fitSession(c, orig), m = toMin(at); return s ? [{ id: "fit-" + orig, kind: "fit", title: s.kind === "light" ? s.name : `Tập ${s.name[0].toLowerCase()}${s.name.slice(1)}`, date, start: at, end: hm(Math.min(1439, m + Math.ceil(s.min / 5) * 5)), virtual: true, fit: orig }] : []; };
  return [...range(a, b).filter((d) => !skip.includes(d) && !moves[d]).flatMap((d) => one(d, d, fitStart(c.cfg, d))), ...Object.entries(moves).filter(([o, m]) => m.date >= a && m.date <= b && !skip.includes(o)).flatMap(([o, m]) => one(o, m.date, m.start))];
}

// ---- Chuyên cần ----
// Mọi buổi học trên trường của một môn, trải từ thời khóa biểu.
export const classesOf = (cid) => once("cls:" + cid, () => { const ev = events().filter((e) => e.kind === "class" && e.courseId === cid); if (!ev.length) return []; const sem = get("semesters", course(cid)?.semesterId || ""), from = ev.map((e) => e.rule?.from || e.date).sort()[0], to = ev.map((e) => e.rule?.to || e.date || sem?.end || addDays(from, 119)).sort().at(-1); return occurrences(ev, from, to); });
export const attOf = (cid) => { const d = get("attendance", cid) || {}; return { items: d.items || [], rule: d.rule || null, ...attendance(classesOf(cid), d.items || [], d.rule) }; };
export const attAt = (x) => (get("attendance", x.courseId || "")?.items || []).find((i) => i.date === x.date && i.start === x.start) || null;
export const markAtt = (cid, x, kind) => mutate("attendance", cid, (d) => { const items = (d?.items || []).filter((i) => !(i.date === x.date && i.start === x.start)); if (kind) items.push({ id: uid(), date: x.date, start: x.start, end: x.end, kind, at: Date.now() }); return { ...(d || {}), items: items.sort(by((i) => i.date + String(i.start).padStart(4, "0"))) }; });
export const setAttRule = (cid, rule) => mutate("attendance", cid, (d) => ({ items: [], ...(d || {}), rule }));

// Sửa danh sách chủ đề ngay trên bản mới nhất của chương.
export const editTopics = (hid, fn) => mutate("course_topics", hid, (h) => (h ? { ...h, topics: fn(h.topics || []) } : undefined));
export const setTopic = (cid, tid, fn) => mutate("learning_progress", cid, (d) => { const t = { ...(d?.t || {}) }, n = fn(t[tid] || {}); if (n && Object.keys(n).length) t[tid] = n; else delete t[tid]; return { ...(d || {}), t }; });
// Không nêu môn thì chỉ đếm thẻ của môn đang học: môn đã thi, đã rút hay của học kỳ cũ không nhắc mỗi sáng nữa.
const studying = (cid) => { const c = course(cid); return !c || (c.semesterId === semester()?.id && !courseOver(c)); };
export const dueCards = (cid) => list("flashcards").filter((k) => (cid ? k.courseId === cid : studying(k.courseId))).flatMap((k) => k.cards.filter((c) => isDue(c)).map((c) => ({ ...c, deck: k })));

// ---- Điểm ----
export function gpaNow() {
  const sc = scheme(); if (!sc) return null;
  const order = Object.fromEntries(semesters().map((s, i) => [s.id, s.order ?? i]));
  return { sem: gpaOf(courses(), sc), cum: cumulative(list("courses"), sc, settings().base, order), sc };
}

// Lưu một mốc GPA mỗi khi điểm đổi, để xem được đường đi của GPA trong học kỳ.
export function snapGpa(semId) {
  const sc = scheme(), s = get("semesters", semId); if (!sc || !s) return;
  const g = gpaOf(list("courses").filter((c) => c.semesterId === semId), sc); if (g.gpa4 == null) return;
  return mutate("gpa_history", semId, (d) => { const xs = d?.items || [], l = xs.at(-1), x = { at: Date.now(), gpa4: g.gpa4, gpa10: g.gpa10, credits: g.credits, missing: g.missing.length }; return l && l.gpa4 === x.gpa4 && l.credits === x.credits && l.gpa10 === x.gpa10 ? undefined : { items: [...xs, x].slice(-80) }; });
}

// ---- Thông báo ----
export const notis = () => once("notis", () => list("notifications").flatMap((m) => Object.values(m.items || {})).filter((x) => x?.key).sort((a, b) => b.at - a.at));
const heard = new Set();
// Mỗi tháng giữ 400 thông báo mới nhất để tài liệu không vượt cỡ tối đa của kho.
const newest = (m) => { const e = Object.entries(m || {}); return e.length < 400 ? { ...m } : Object.fromEntries(e.sort((a, b) => b[1].at - a[1].at).slice(0, 399)); };
export async function notify(n) {
  if (settings().noti.on[n.type] === false || heard.has(n.key) || notis().some((x) => x.key === n.key)) return false;
  heard.add(n.key);
  await mutate("notifications", monthKey(today()), (d) => (d?.items?.[n.key] ? undefined : { items: { ...newest(d?.items), [n.key]: { ...n, at: Date.now(), read: false } } })).catch(() => {}); // chưa lưu được vẫn nhắc, thanh trên sẽ báo
  onNoti.forEach((f) => f(n));
  return true;
}
export const onNoti = new Set();
export const readNoti = (keys, on = true) => { const g = new Map(); for (const m of list("notifications")) for (const k of keys) if (m.items?.[k] && !!m.items[k].read !== on) (g.get(m.id) || g.set(m.id, []).get(m.id)).push(k); return Promise.all([...g].map(([id, ks]) => mutate("notifications", id, (d) => { if (!d?.items) return undefined; ks.forEach((k) => d.items[k] && (d.items[k].read = on)); return d; }))); };
export function risks() {
  const t = today(), out = [];
  for (const x of plan()?.short || []) { const c = course(x.courseId), k = x.taskId && get("tasks", x.taskId), e = midOf(x.examId); if (x.examId && !(e?.date > t)) continue; if (x.taskId ? !k || k.status === "done" || k.due < t : courseOver(c) || c.examDate === t || c.semesterId !== semester()?.id || (x.type === "learn" && progOf(c.id).pct === 100)) continue; if (k || c) out.push({ key: `short:${settings().planId}:${x.type}:${x.taskId || x.examId || x.courseId}`, courseId: x.courseId, title: k ? `Thiếu ${dur(x.minutes)} cho “${cut(k.title, 40)}”` : `${c.name}: thiếu ${dur(x.minutes)} ${x.type === "review" ? "ôn thi" : "học"} trước kỳ thi${e ? ` ${dm(e.date)}` : ""}`, body: "Tăng khung giờ học, giảm phần ít trọng tâm hoặc bắt đầu sớm hơn." }); }
  for (const c of courses()) { const l = lagOf(c.id); if (l.miss >= 3) out.push({ key: `lag:${c.id}:${weekStart(t)}`, courseId: c.id, title: `${c.name} đang chậm ${l.miss} buổi`, body: `Khoảng ${dur(l.min)} cần học bù.` }); }
  for (const c of courses()) { const a = attOf(c.id); if (["near", "last", "over"].includes(a.state)) out.push({ key: `att:${c.id}:${a.count}`, courseId: c.id, to: `course-${c.id}-info`, title: a.state === "over" ? `${c.name}: đã vượt mức vắng` : a.state === "last" ? `${c.name}: vắng thêm là vượt mức` : `${c.name}: chỉ còn được vắng 1 buổi`, body: `Đã vắng ${num(a.lost, a.lost % 1 ? 1 : 0)} buổi${a.pct != null ? ` (${num(a.pct, a.pct % 1 ? 1 : 0)}%)` : ""}. ${a.state === "over" ? "Hỏi giảng viên về điều kiện dự thi." : "Mức này do bạn khai."}` }); }
  return out;
}
export function tick() {
  if (!ready(...CORE) || S.mode === "boot") return;
  const t = today(), x = { occs: occs(t, addDays(t, 1)), sessions: active(), tasks: liveTasks(), exams: examList(), dueCards: dueCards().filter((c) => c.s?.due).length, conflicts: clashes(t, addDays(t, 14)), risks: risks(), titleOf, fitDone: (k) => fitLive.key === k || !!fitLog(k) };
  dueNotis(x, settings().noti, t, nowMin()).forEach(notify);
}

// ---- Dời lịch ----
// Các buổi làm một việc chưa có trong lịch, chờ tìm chỗ.
export const workSessions = (k) => { const xs = splitWork(workLeft(k), settings().plan.sessionLen); return xs.map((m, i) => ({ id: uid(), kind: "task", taskId: k.id, courseId: k.courseId || null, topicIds: [], date: today(), start: 0, end: m, status: "planned", ...(xs.length > 1 ? { part: i + 1, parts: xs.length } : {}) })); };
// fresh: buổi mới chưa có trong lịch, cần tìm chỗ mà không đụng các buổi khác.
export function proposeMoves({ busy = [], ids = null, fresh = [], keepOrder = true }) {
  const t = today(), ss = active(), upcoming = [...ss.filter((s) => s.date >= t || (ids || []).includes(s.id)), ...fresh], hit = ids || fresh.length ? [...(ids || []), ...fresh.map((s) => s.id)] : hitBy(ss.filter((s) => s.date > t || (s.date === t && s.end > nowMin())), busy);
  const until = addDays(t, 60), oc = [...occs(t, until), ...busy.map((b, i) => ({ ...b, key: "new" + i, kind: "busy", title: "Bận" }))];
  const r = reschedule({ from: t, nowMin: nowMin(), cfg: settings().plan, sessions: upcoming, affected: hit, occs: oc, courses: courses(true), tasks: tasks(), exams: mids(), keepOrder });
  const official = occs(t, until).filter((o) => KINDS[o.kind]?.official && busy.some((b) => b.date === o.date && b.start < o.end && o.start < b.end));
  return { ...r, hit, official, fresh: new Set(fresh.map((s) => s.id)) };
}

// Tìm khung trống gần nhất cho một buổi mới. Chỉ đề xuất, chưa ghi.
export const proposeReview = (courseId, topicIds, minutes = 30) => findSlot({ id: uid(), kind: "learn", again: true, courseId, chapterId: maps().topics.get(topicIds[0])?.h.id || null, topicIds, rev: [], start: 0, end: minutes, status: "planned" });
export function findSlot(x) {
  const t = today(), s = { ...x, date: addDays(t, 1) };
  const r = reschedule({ from: t, nowMin: nowMin() + 60, cfg: settings().plan, sessions: [...active().filter((x) => x.date >= t), s], affected: [s.id], occs: occs(t, addDays(t, 60)), courses: courses(true), tasks: tasks() });
  if (!r.moves[0]) return null;
  const { moved, ...y } = r.moves[0].to; return y;
}

const attLine = (cid) => { const a = attOf(cid); return a.count || a.rule ? `, vắng ${num(a.lost, a.lost % 1 ? 1 : 0)} buổi${a.left != null ? `, còn được vắng ${a.left}` : ""}` : ""; };

const midLine = (cid) => { const e = midInfo(cid), n = e.date && diffDays(today(), e.date); return e.date ? (n < 0 ? `, đã thi giữa kỳ ${dmy(e.date)}` : `, thi giữa kỳ ${dmy(e.date)}${e.time ? ` ${e.time}` : ""} (còn ${n} ngày)`) : ", chưa có ngày thi giữa kỳ"; };

// ---- Bản tóm tắt cho AI ----
// tag(loại, mã): chữ đứng trước tên mỗi mục, để trợ lý chỉ đúng mục khi ra lệnh. Không có thì chỉ ghi tên.
export function stateText(tag) {
  const G = tag || (() => ""), far = tag ? 13 : 6, K = (x) => (x.s ? G("B", x.s.id) : x.ev?.fit ? "" : x.ev?.virtual ? G("M", x.courseId) : G("L", x.eid));
  const t = today(), sc = scheme(), g = gpaNow(), w = week(), p = profile();
  const L = [`Sinh viên: ${p.name || "chưa đặt tên"}. Học kỳ: ${semester()?.name || "chưa khai báo"}. Mục tiêu GPA học kỳ: ${settings().targetGpa || "chưa đặt"}.`];
  L.push(`LỊCH ${far + 1} NGÀY TỚI:`); for (const d of range(t, addDays(t, far))) { const a = agenda(d, d); L.push(`- ${dayName(d)}${tag ? ` (${d})` : ""}: ${a.length ? a.map((x) => `${clock(x)} ${KINDS[x.kind].label}: ${K(x)}${x.title}${x.courseId && x.kind === "study" ? ` (${course(x.courseId)?.name})` : ""}${x.s?.status === "done" ? " [đã xong]" : ""}`).join("; ") : "trống"}`); }
  const miss = missed(60), dr = drift(); L.push(`BUỔI BỎ LỠ: ${miss.length ? miss.slice(tag ? -14 : -8).map((s) => `${dm(s.date)} ${course(s.courseId)?.name || ""}: ${G("B", s.id)}${titleOf(s)}`).join("; ") : "không có"}`);
  if (dr.n) L.push(`KẾ HOẠCH CẦN CẬP NHẬT: ${[dr.tasks.length && `chưa có giờ làm: ${dr.tasks.slice(0, 5).map((k) => k.title).join(", ")}`, ...dr.topics.map((x) => `${x.n} chủ đề ${x.c.name} chưa có buổi học`), dr.exams.length && `kỳ thi chưa có buổi ôn: ${dr.exams.map((e) => `${e.name} ${dm(e.date)}`).join(", ")}`, dr.late.length && `${dr.late.length} buổi nằm sau hạn`, dr.extra.length && `${dr.extra.length} buổi không còn cần`].filter(Boolean).join("; ")}.`);
  const o = openTasks(); L.push(`DEADLINE CHƯA XONG (${o.length}): ${o.slice(0, tag ? 40 : 20).map((k) => `${G("V", k.id)}${k.title}${k.due ? `, hạn ${dmy(k.due)} ${k.dueTime || ""}` : ", chưa có hạn"}, ${STATUS[k.status]}${k.courseId ? ", " + course(k.courseId)?.name : ""}`).join("; ") || "không có"}`);
  L.push("MÔN HỌC:"); for (const c of courses()) { const q = progOf(c.id), l = lagOf(c.id), r = sc ? courseResult(c, sc) : null, wk = weakTopics(chapters(c.id), progress(c.id), 4); L.push(`- ${G("M", c.id)}${c.name} (${c.credits} tín chỉ, nền ${LEVELS[c.level || 3]}, độ khó ${c.difficulty || 3}/5): học xong ${q.done}/${q.topics} chủ đề, mức hiểu ${q.mastery}%, chậm ${l.miss} buổi, còn ${dur(l.left)} theo kế hoạch${attLine(c.id)}${midLine(c.id)}${c.examDate ? `, thi ${dmy(c.examDate)} (còn ${diffDays(t, c.examDate)} ngày)` : ", chưa có ngày thi cuối kỳ"}${r ? (r.complete ? `, tổng kết ${totalText(r)} (chính thức)` : `, đã có ${r.wDone}% trọng số điểm`) : ""}${wk.length ? `, yếu: ${wk.map((x) => x.t.title).join(", ")}` : ""}`); }
  const md = mids().filter((e) => e.date >= t); if (md.length) L.push(`KỲ THI TRONG HỌC KỲ SẮP TỚI: ${md.map((e) => { const z = midScope(e); return `${e.name} (${course(e.courseId).name}) ngày ${dmy(e.date)}, chương ${z.chs.map((h) => h.no).join(", ")}${z.guess ? " (phạm vi tạm tính, sinh viên chưa khai)" : ""}`; }).join("; ")}.`);
  L.push(`TUẦN NÀY: xong ${w.done}/${w.total} buổi, học thật ${dur(w.realMin)} trên kế hoạch ${dur(w.planMin)}${settings().weekGoal ? `, mục tiêu tuần ${dur(settings().weekGoal)}` : ""}. Chuỗi ngày học: ${streakNow().now}.`);
  const fn = fitNow(); if (fn && fn.gate !== "stop") { const a = weekStart(t), fx = occs(a, addDays(a, 6)).filter((x) => x.kind === "fit"); L.push(`THỂ DỤC: tuần này đã tập ${fx.filter((x) => fitLog(x.ev.fit)).length}/${fx.length} buổi. ${fitToday().replace(/\*\*/g, "").replace(/\n- /g, "; ")} App tự xếp bài ở trang Thể dục; số đo cơ thể không gửi cho AI.`); }
  if (g) L.push(`GPA: học kỳ ${g.sem.gpa4 ?? "chưa đủ dữ liệu"} (tính trên ${g.sem.credits} tín chỉ đã đủ điểm, thiếu điểm ${g.sem.missing.length} môn); tích lũy ${g.cum.gpa4 ?? "chưa có"}.`); else L.push("GPA: chưa chọn quy chế điểm.");
  if (g?.cum.items.length) { const r = improve(g.cum, sc, { target: settings().targetGrad, total: gradTotal(), courses: list("courses") }), v = verdict(r); L.push(["HỌC CẢI THIỆN (app đã tính, giả định học lại đạt " + r.lv.letter + "):", v.head, v.body, lowered(r), r.fail.length && `Môn rớt phải học lại: ${r.fail.map((x) => x.c.name).join(", ")}.`, `Môn điểm thấp nhất: ${r.rows.filter((x) => x.pass).slice(0, 8).map((x) => `${x.c.name} (${x.c.credits} tín chỉ, ${x.letter}${x.again ? ", đang học lại" : ""})`).join("; ") || "không có"}.`].filter(Boolean).join(" ")); }
  const dg = degreeNow(), nm = (k) => dg.items.filter(k).map((i) => i.name).slice(0, 12).join(", "); if (dg) L.push(`CHƯƠNG TRÌNH ĐÀO TẠO: đạt ${dg.have}${dg.total ? `/${dg.total}` : ""} tín chỉ, còn ${dg.items.filter((i) => i.status !== "pass").length} môn chưa đạt.${nm((i) => i.status === "fail") ? ` Phải học lại: ${nm((i) => i.status === "fail")}.` : ""}${nm((i) => i.status === "open" && !i.locked) ? ` Đăng ký được: ${nm((i) => i.status === "open" && !i.locked)}.` : ""}`);
  const at = list("exam_attempts").filter((a) => a.done).sort(by((a) => a.at)).slice(-6); if (at.length) L.push(`KẾT QUẢ LÀM ĐỀ: ${at.map((a) => `${course(a.courseId)?.name}: ${num(a.score10)}/10`).join("; ")}`);
  L.push(`Flashcard đến hạn: ${dueCards().length}.`);
  return L.join("\n");
}

// ---- Thông báo hệ thống và lịch ngoài ----
// state: granted, prompt, denied, install, unavailable, none. Có thì kèm show({ title, body, key, to }) và request().
export async function systemNoti() {
  if (!inClaude()) return webNoti();
  const d = await use("desktop"); if (!d) return { state: "none" };
  if (d.notification) return { state: await d.permissions.state("notifications").catch(() => "unavailable"), request: () => d.permissions.request(["notifications"]), show: (n) => d.notification.show({ body: [n.title, n.body].filter(Boolean).join(". ").slice(0, 290) }) };
  return { state: "install", can: await d.install?.state().catch(() => "unavailable"), install: () => d.install.request() };
}
// Bản chạy riêng: hiện qua service worker (Android bắt buộc), không có thì hiện trực tiếp. Chỉ chạy khi trang còn mở.
function webNoti() {
  const N = globalThis.Notification; if (!N || !globalThis.isSecureContext) return { state: "none", web: true };
  return { state: N.permission === "default" ? "prompt" : N.permission, web: true, request: () => N.requestPermission(), show: async (n) => {
    const o = { body: n.body || "", tag: n.key || "slos", icon: "icons/192.png", lang: "vi", data: { to: n.to || "notices" } }, r = await navigator.serviceWorker?.getRegistration().catch(() => null);
    if (r?.active) return r.showNotification(n.title, o);
    const x = new N(n.title, o); x.onclick = () => { globalThis.focus(); location.hash = o.data.to; x.close(); };
  } };
}
// Nhắc ra ngoài app. Bản web đang nhìn thấy thì trong app đã hiện rồi, không báo hai lần.
export async function pushNoti(n) { if (!["real", "own"].includes(S.mode)) return false; const s = await systemNoti(); if (s.state !== "granted" || (s.web && document.visibilityState === "visible")) return false; return s.show(n).then(() => true, () => false); }
const icsT = (d, m) => d.replace(/-/g, "") + "T" + hm(Math.min(m, 1439)).replace(":", "") + "00";
const icsE = (s) => String(s || "").replace(/[\\;,]/g, (c) => "\\" + c).replace(/\r\n?|\n/g, "\\n");
// Chuẩn lịch yêu cầu mỗi dòng tối đa 75 byte, phần dài xuống dòng và lùi một dấu cách.
const icsFold = (l) => { let o = "", n = 0; for (const c of l) { const k = utf8(c); if (n + k > 74) { o += "\r\n "; n = 1; } o += c; n += k; } return o; };
export function toIcs(days = 60) { // tệp .ics có chuông nhắc, mở được bằng Google, Apple, Outlook Calendar
  const t = today(), to = addDays(t, days), n = settings().noti.lead, ev = [], stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const one = (id, a, b, title, desc, loc, al, day) => ev.push(["BEGIN:VEVENT", `UID:${id}@student-life-os`, `DTSTAMP:${stamp}`, ...(day ? [`DTSTART;VALUE=DATE:${day.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${addDays(day, 1).replace(/-/g, "")}`] : [`DTSTART:${a}`, `DTEND:${b}`]), `SUMMARY:${icsE(title)}`, desc && `DESCRIPTION:${icsE(desc)}`, loc && `LOCATION:${icsE(loc)}`, ...al.map((m) => `BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:${icsE(title)}\r\nTRIGGER:-PT${m}M\r\nEND:VALARM`), "END:VEVENT"].filter(Boolean).join("\r\n"));
  for (const x of agenda(t, to)) if (!["busy", "busyflex"].includes(x.kind) && x.s?.status !== "done" && !(x.s && spare(x.s)) && !(x.ev?.fit && fitLog(x.ev.fit))) one(x.key.replace(/[^\w-]/g, "-"), icsT(x.date, x.start), icsT(x.date, x.end), x.kind === "study" ? `Tự học: ${x.title}` : x.title, x.s ? scriptOf(x.s).blocks.map((b) => `${hm(b.a)} ${b.t}`).join("\n") : "", x.ev?.room, x.kind === "exam" ? n.exam : x.kind === "study" ? n.study : x.kind === "fit" ? n.fit : n.class, x.ev?.noTime ? x.date : null);
  for (const k of openTasks()) if (k.due && k.due >= t && k.due <= to) { const m = toMin(k.dueTime || "23:59"), own = k.ring != null; one("task-" + k.id, icsT(k.due, own ? m : Math.max(0, m - 30)), icsT(k.due, own ? m + 15 : m), own ? `Nhắc: ${k.title}` : `Hạn nộp: ${k.title}`, k.desc, "", own ? [k.ring] : n.deadline); }
  return { count: ev.length, text: ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AI Student Life OS//VI", "CALSCALE:GREGORIAN", ...ev, "END:VCALENDAR"].join("\r\n").split("\r\n").map(icsFold).join("\r\n") + "\r\n" };
}
const CAL = "Google Calendar";
export function calendarItems(days = 7) { const t = today(), to = addDays(t, days), n = settings().noti.lead, sent = settings().gcal || {}; const out = [], live = new Set(); const push = (k, sig, body) => { live.add(k); if (sent[k]?.sig !== sig) out.push({ k, sig, old: sent[k]?.id || null, body }); };
  for (const s of active()) if (s.status === "planned" && s.date >= t && (s.date <= to || sent["s:" + s.id]) && (s.date > t || s.start > nowMin())) push("s:" + s.id, `${s.date}:${s.start}:${s.end}`, { summary: `Tự học: ${titleOf(s)}`, startTime: `${s.date}T${hm(s.start)}:00`, endTime: `${s.date}T${hm(s.end)}:00`, description: scriptOf(s).blocks.map((b) => `${hm(b.a)} ${b.t}`).join("<br>"), overrideReminders: n.study.slice(0, 3).map((m) => ({ method: "popup", minutes: m })) });
  for (const k of openTasks()) if (k.due && k.due >= t && (k.due <= addDays(t, 30) || sent["t:" + k.id])) { const m = toMin(k.dueTime || "23:59"), own = k.ring != null; push("t:" + k.id, `${k.due}:${m}${own ? `:${k.ring}` : ""}`, { summary: own ? `Nhắc: ${k.title}` : `Hạn nộp: ${k.title}`, startTime: `${k.due}T${hm(own ? m : Math.max(0, m - 30))}:00`, endTime: `${k.due}T${hm(own ? Math.min(1439, m + 15) : m)}:00`, availability: "AVAILABILITY_FREE", overrideReminders: (own ? [k.ring] : n.deadline).slice(0, 5).map((x) => ({ method: "popup", minutes: x })) }); }
  for (const e of examList()) if (!e.task && e.date >= t && (e.date <= addDays(t, 60) || sent["e:" + e.id])) { const m = toMin(e.time || "07:00"), len = (e.ev ? toMin(e.ev.end) - toMin(e.ev.start) : course(e.courseId)?.examMinutes) || 90; push("e:" + e.id, `${e.date}:${e.time ? m : "day"}`, { summary: e.time ? thi(e.name) : `${thi(e.name)} (chưa có giờ)`, ...(e.time ? { startTime: `${e.date}T${hm(m)}:00`, endTime: `${e.date}T${hm(Math.min(1439, m + len))}:00` } : { allDay: true, startTime: `${e.date}T00:00:00`, endTime: `${addDays(e.date, 1)}T00:00:00` }), ...(e.room ? { location: e.room } : {}), overrideReminders: n.exam.slice(0, 5).map((x) => ({ method: "popup", minutes: x })) }); }
  const fx = occs(t, addDays(t, 60)).filter((x) => x.kind === "fit"); for (const x of fx) if ((x.date <= to || sent["f:" + x.ev.fit]) && (x.date > t || x.start > nowMin()) && !fitLog(x.ev.fit)) push("f:" + x.ev.fit, `${x.date}:${x.start}:${x.end}`, { summary: x.title, startTime: `${x.date}T${hm(x.start)}:00`, endTime: `${x.date}T${hm(x.end)}:00`, overrideReminders: n.fit.slice(0, 3).map((m) => ({ method: "popup", minutes: m })) });
  // Mục app đã tạo trước đây mà nay không còn (buổi bị thay, việc đã xong): xóa khỏi Google Calendar.
  const keep = new Set([...fx.map((x) => "f:" + x.ev.fit), ...workouts().map((w) => "f:" + w.key), ...active().filter((s) => ["planned", "done"].includes(s.status)).map((s) => `s:${s.id}`), ...openTasks().filter((k) => k.due).map((k) => "t:" + k.id), ...examList().map((e) => "e:" + e.id)]);
  for (const [k, v] of Object.entries(sent)) if (v.id && !live.has(k) && !keep.has(k) && v.sig.slice(0, 10) >= t) out.push({ k, old: v.id, body: null });
  return out;
}
export async function pushCalendar(items, step) {
  const mcp = await use("mcp"); if (!mcp) throw { code: "none", message: "Chế độ xem này không gọi được Google Calendar." };
  const old = addDays(today(), -14), sent = Object.fromEntries(Object.entries(settings().gcal || {}).filter(([, v]) => v.sig.slice(0, 10) >= old)); let ok = 0, stale = 0;
  try {
    for (const it of items) {
      if (it.old) try { await mcp.callTool(CAL, "delete_event", { eventId: it.old }); } catch { stale++; }
      if (!it.body) { delete sent[it.k]; ok++; step?.(ok); continue; }
      const r = await mcp.callTool(CAL, "create_event", { ...it.body, notificationLevel: "NONE" }), p = r.payload || {};
      sent[it.k] = { sig: it.sig, id: p.id || p.eventId || p.event?.id || null }; ok++; step?.(ok);
      if (ok % 5 === 0) saveSettings({ gcal: { ...sent } }); // đóng trang giữa chừng thì lần sau không tạo trùng
    }
  } catch (e) { const M = { server_not_connected: "Chưa kết nối Google Calendar trong Claude. Vào Cài đặt của Claude, mục Kết nối, thêm Google Calendar rồi thử lại.", needs_reauth: "Google Calendar cần đăng nhập lại trong Cài đặt của Claude.", approval_required: "Bạn chưa cho phép tạo lịch.", not_in_manifest: "Bạn chưa cho phép trang này dùng Google Calendar.", blocked_by_policy: "Tài khoản này không dùng được Google Calendar từ trang." }; throw { message: (M[e?.code] || e?.message || "Google Calendar không phản hồi.") + (ok ? ` Đã gửi được ${ok} mục.` : "") }; }
  finally { if (ok) await saveSettings({ gcal: sent }); }
  return { ok, stale };
}
export { planRate, add, put, patch, del, get, list };
