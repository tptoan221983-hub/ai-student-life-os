// Truy vấn và thao tác nghiệp vụ trên kho dữ liệu. Mọi trang và agent đi qua đây để không lệch nhau.
import { S, list, get, put, patch, del, mutate, add, use, ready } from "./store.js";
import { uid, today, nowMin, addDays, diffDays, weekStart, monthKey, toMin, hm, by, dm, dmy, dayName, range, cut, dur, num, clone, utf8, thi } from "./util.js";
import { occurrences, conflicts, KINDS } from "./logic/schedule.js";
import { DEFAULT_CFG, sessionTitle, sessionScript, reschedule, hitBy, LEVELS } from "./logic/planner.js";
import { PRESETS, courseResult, gpaOf, cumulative, totalText } from "./logic/gpa.js";
import { defaultNoti, dueNotis } from "./logic/notify.js";
import { isDue } from "./logic/srs.js";
import { courseProgress, weekStats, planRate, lag, weakTopics, streak } from "./logic/stats.js";
import { attendance } from "./logic/attend.js";
import { degree } from "./logic/degree.js";
import { logDecision } from "./agents.js";
import { UNIT } from "./ingest.js";

export const TONES = ["blue", "mint", "peach", "lilac", "sky", "lemon", "rose", "sand"];
const memo = {}; // nhớ theo phiên bản kho
const once = (k, f) => { const m = memo[k]; if (m && m.v === S.ver && m.mode === S.mode) return m.r; const r = f(); memo[k] = { v: S.ver, mode: S.mode, r }; return r; };

export const CORE = ["profile", "settings", "semesters", "courses", "course_topics", "learning_progress", "timetables", "tasks", "study_sessions", "documents", "notifications", "flashcards", "pomodoro_sessions"];
export const profile = () => get("profile", "main") || {};
export const settings = () => { const s = get("settings", "main") || {}; const n = defaultNoti(); return { pomo: { work: 25, rest: 5 }, periods: { first: "07:00", len: 50, gap: 10 }, ...s, plan: { ...clone(DEFAULT_CFG), ...(s.plan || {}) }, noti: { on: { ...n.on, ...(s.noti?.on || {}) }, lead: { ...n.lead, ...(s.noti?.lead || {}) } } }; };
export const saveSettings = (x) => mutate("settings", "main", (d) => ({ ...(d || {}), ...x }));
export const saveProfile = (x) => mutate("profile", "main", (d) => ({ ...(d || {}), ...x }));
export const scheme = () => { const s = settings(); return s.schemeId === "custom" ? s.scheme || PRESETS.bgd08 : s.schemeId ? { ...PRESETS[s.schemeId], ...(s.schemeOver || {}) } : null; };

export const semesters = () => [...list("semesters")].sort(by((x) => x.order ?? 0));
export const semester = () => get("semesters", profile().semesterId || "") || semesters().at(-1) || null;
export const courses = (all) => list("courses").filter((c) => all || (c.semesterId === semester()?.id && c.status !== "withdrawn")).sort(by((c) => c.createdAt || 0));
export const course = (id) => (id ? get("courses", id) : null);
export const tone = (c) => TONES[(c?.color ?? 0) % TONES.length];
export const chapters = (cid) => once("ch", () => { const m = new Map(); for (const h of [...list("course_topics")].sort(by((x) => x.no))) (m.get(h.courseId) || m.set(h.courseId, []).get(h.courseId)).push(h); return m; }).get(cid) || [];
export const maps = () => once("maps", () => { const topics = new Map(), chs = new Map(); for (const h of list("course_topics")) { chs.set(h.id, h); for (const t of h.topics || []) topics.set(t.id, { t, h }); } return { topics, chapters: chs }; });
export const progress = (cid) => get("learning_progress", cid) || { t: {} };
export const progOf = (cid) => courseProgress(chapters(cid), progress(cid));
export const docInfo = (id) => { const d = get("documents", id); return d ? { name: cut(d.name.replace(/\.[a-z0-9]+$/i, ""), 34), unit: UNIT[d.unit] || "tr.", d } : null; };

// ---- Buổi tự học ----
export const sessions = () => once("ses", () => list("study_sessions").flatMap((w) => Object.values(w.items || {})).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.start - b.start)));
export const session = (id) => sessions().find((s) => s.id === id) || null;
export const D = (s) => ({ ...maps(), course: course(s.courseId), task: s.taskId ? get("tasks", s.taskId) : null, prog: progress(s.courseId).t || {} });
export const titleOf = (s) => sessionTitle(s, D(s));
export const scriptOf = (s) => sessionScript(s, D(s));
export const setSession = (id, x) => { const s = session(id); return s && mutate("study_sessions", weekStart(s.date), (d) => { if (!d?.items?.[id]) return undefined; d.items[id] = { ...d.items[id], ...x }; return d; }); };
export async function moveSessions(next) { // [{...buổi mới}], chuyển đúng tuần
  const old = new Map(next.map((n) => [n.id, session(n.id)])), wk = new Map();
  const w = (d) => wk.get(weekStart(d)) || wk.set(weekStart(d), { out: [], in: [] }).get(weekStart(d));
  for (const n of next) { const o = old.get(n.id); if (o) w(o.date).out.push(n.id); w(n.date).in.push(n); }
  await Promise.all([...wk].map(([k, v]) => mutate("study_sessions", k, (d) => { const items = { ...(d?.items || {}) }; v.out.forEach((id) => delete items[id]); v.in.forEach((s) => (items[s.id] = s)); return { items }; })));
}
export const dropSessions = (ids) => { const g = new Map(); for (const id of ids) { const s = session(id); if (s) (g.get(weekStart(s.date)) || g.set(weekStart(s.date), []).get(weekStart(s.date))).push(id); } return Promise.all([...g].map(([k, v]) => mutate("study_sessions", k, (d) => { const items = { ...(d?.items || {}) }; v.forEach((id) => delete items[id]); return { items }; }))); };
export async function applyPlan(p, cfg) { // thay các buổi sắp tới, giữ nguyên buổi đã học và buổi quá khứ
  const t = p.from, wk = new Map();
  for (const s of sessions()) if (s.date >= t && s.status === "planned") (wk.get(weekStart(s.date)) || wk.set(weekStart(s.date), []).get(weekStart(s.date)));
  for (const s of p.sessions) (wk.get(weekStart(s.date)) || wk.set(weekStart(s.date), []).get(weekStart(s.date))).push(s);
  await Promise.all([...wk].map(([k, v]) => mutate("study_sessions", k, (d) => { const items = Object.fromEntries(Object.entries(d?.items || {}).filter(([, s]) => s.date < t || s.status !== "planned")); v.forEach((s) => (items[s.id] = s)); return { items }; })));
  const id = uid();
  await put("study_plans", { id, at: Date.now(), from: p.from, to: p.horizon, count: p.sessions.length, minutes: p.minutes, short: p.short, per: p.per });
  await saveSettings({ plan: cfg, planId: id });
  logDecision("planner", "Sinh viên duyệt kế hoạch học", `${p.sessions.length} buổi, ${dur(p.minutes)}, từ ${dm(p.from)} đến ${dm(p.horizon)}`);
  notify({ key: `plan:${id}`, type: "plan", title: "Kế hoạch học mới đã sẵn sàng", body: `${p.sessions.length} buổi đến ${dm(p.horizon)}`, to: "plan" });
}
export const plan = () => { const id = settings().planId; return id ? get("study_plans", id) : null; };

// ---- Lịch ----
export const events = () => list("timetables");
const examEvents = () => courses().filter((c) => c.examDate).map((c) => ({ id: "c-" + c.id, kind: "exam", title: `Thi ${c.name}${c.examTime ? "" : " (chưa có giờ)"}`, noTime: !c.examTime, courseId: c.id, date: c.examDate, start: c.examTime || "07:00", end: hm(Math.min(1439, toMin(c.examTime || "07:00") + (c.examMinutes || 90))), room: c.examRoom, virtual: true }));
export const occs = (a, b) => once(`oc:${a}:${b}`, () => occurrences([...events(), ...examEvents()], a, b));
export const sesItem = (s) => ({ key: s.id, id: s.id, sid: s.id, date: s.date, start: s.start, end: s.end, kind: "study", title: titleOf(s), courseId: s.courseId, s });
export const agenda = (a, b) => [...occs(a, b), ...sessions().filter((s) => s.date >= a && s.date <= b && !["skipped", "waiting"].includes(s.status)).map(sesItem)].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.start - y.start));
export const clashes = (a, b) => conflicts(agenda(a, b).filter((x) => !(x.s && x.s.status === "done")));
export const examList = () => [
  ...courses().filter((c) => c.examDate).map((c) => ({ id: "c-" + c.id, courseId: c.id, name: c.name, date: c.examDate, time: c.examTime, room: c.examRoom, kind: "Cuối kỳ" })),
  ...events().filter((e) => e.kind === "exam" && e.date).map((e) => ({ id: e.id, courseId: e.courseId, name: e.title, date: e.date, time: e.start, room: e.room, kind: "Kiểm tra", ev: e })),
  ...list("tasks").filter((t) => ["midterm", "final", "quiz"].includes(t.type) && t.due && t.status !== "done").map((t) => ({ id: t.id, courseId: t.courseId, name: t.title, date: t.due, time: t.dueTime, kind: "Từ danh sách việc", task: t })),
].sort(by((x) => x.date + (x.time || "")));

// ---- Việc ----
export const TASK = { hw: "Bài tập cá nhân", group: "Bài tập nhóm", big: "Bài tập lớn", report: "Báo cáo", talk: "Thuyết trình", quiz: "Kiểm tra", midterm: "Thi giữa kỳ", final: "Thi cuối kỳ", personal: "Việc cá nhân" };
export const STATUS = { todo: "Chưa bắt đầu", doing: "Đang thực hiện", review: "Chờ kiểm tra", done: "Hoàn thành" };
export const PRI = { 3: ["Cao", "rose"], 2: ["Vừa", "lemon"], 1: ["Thấp", "gray"] };
export const tasks = () => list("tasks");
export const openTasks = () => tasks().filter((t) => t.status !== "done").sort(by((t) => (t.due || "9999") + (t.dueTime || "")));

// ---- Thời gian học thật ----
export const logs = () => once("logs", () => list("pomodoro_sessions").flatMap((m) => m.items || []));
// Mã tạo sẵn ở ngoài, nên phép sửa chạy lại cũng không ghi trùng.
export const logStudy = (x) => { const l = { id: uid(), date: today(), at: nowMin(), ...x }; return mutate("pomodoro_sessions", monthKey(l.date), (d) => ({ items: [...(d?.items || []).filter((i) => i.id !== l.id), l] })); };
export const dropLog = (id) => { const m = list("pomodoro_sessions").find((x) => x.items?.some((i) => i.id === id)); return m && mutate("pomodoro_sessions", m.id, (d) => (d ? { items: (d.items || []).filter((i) => i.id !== id) } : undefined)); };
export const week = (d = today()) => weekStats(sessions(), logs(), d);
// Tổng tín chỉ để tốt nghiệp: chương trình đào tạo ghi thì lấy, không thì lấy số sinh viên tự khai.
export const gradTotal = () => get("curriculum", "main")?.total || settings().gradCredits || null;
export const degreeNow = () => once("degree", () => { const c = get("curriculum", "main"), sc = scheme(); return c?.items?.length && sc ? degree({ ...c, total: gradTotal() }, list("courses"), (x) => courseResult(x, sc), semester()?.id) : null; });
export const streakNow = () => once("streak", () => streak(logs(), sessions(), today()));

// ---- Chuyên cần ----
// Mọi buổi học trên trường của một môn, trải từ thời khóa biểu.
export const classesOf = (cid) => once("cls:" + cid, () => { const ev = events().filter((e) => e.kind === "class" && e.courseId === cid); if (!ev.length) return []; const sem = get("semesters", course(cid)?.semesterId || ""), from = ev.map((e) => e.rule?.from || e.date).sort()[0], to = ev.map((e) => e.rule?.to || e.date || sem?.end || addDays(from, 119)).sort().at(-1); return occurrences(ev, from, to); });
export const attOf = (cid) => { const d = get("attendance", cid) || {}; return { items: d.items || [], rule: d.rule || null, ...attendance(classesOf(cid), d.items || [], d.rule) }; };
export const attAt = (x) => (get("attendance", x.courseId || "")?.items || []).find((i) => i.date === x.date && i.start === x.start) || null;
export const markAtt = (cid, x, kind) => mutate("attendance", cid, (d) => { const items = (d?.items || []).filter((i) => !(i.date === x.date && i.start === x.start)); if (kind) items.push({ id: uid(), date: x.date, start: x.start, end: x.end, kind, at: Date.now() }); return { ...(d || {}), items: items.sort(by((i) => i.date + String(i.start).padStart(4, "0"))) }; });
export const setAttRule = (cid, rule) => mutate("attendance", cid, (d) => ({ items: [], ...(d || {}), rule }));

// Sửa danh sách chủ đề ngay trên bản mới nhất của chương.
export const editTopics = (hid, fn) => mutate("course_topics", hid, (h) => (h ? { ...h, topics: fn(h.topics || []) } : undefined));
export const setTopic = (cid, tid, fn) => mutate("learning_progress", cid, (d) => ({ ...(d || {}), t: { ...(d?.t || {}), [tid]: fn(d?.t?.[tid] || {}) } }));
export const dueCards = (cid) => list("flashcards").filter((k) => !cid || k.courseId === cid).flatMap((k) => k.cards.filter((c) => isDue(c)).map((c) => ({ ...c, deck: k })));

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
export const notis = () => once("notis", () => list("notifications").flatMap((m) => Object.values(m.items || {})).sort((a, b) => b.at - a.at));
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
export const readNoti = (keys) => { const g = new Map(); for (const m of list("notifications")) for (const k of keys) if (m.items?.[k] && !m.items[k].read) (g.get(m.id) || g.set(m.id, []).get(m.id)).push(k); return Promise.all([...g].map(([id, ks]) => mutate("notifications", id, (d) => { if (!d?.items) return undefined; ks.forEach((k) => d.items[k] && (d.items[k].read = true)); return d; }))); };
export function risks() {
  const t = today(), out = [];
  for (const x of plan()?.short || []) { const c = course(x.courseId), k = x.taskId && get("tasks", x.taskId); if (k?.status === "done") continue; if (k || c) out.push({ key: `short:${settings().planId}:${x.type}:${x.taskId || x.courseId}`, courseId: x.courseId, title: k ? `Thiếu ${dur(x.minutes)} cho “${cut(k.title, 40)}”` : `${c.name}: thiếu ${dur(x.minutes)} ${x.type === "review" ? "ôn thi" : "học"} trước kỳ thi`, body: "Tăng khung giờ học, giảm phần ít trọng tâm hoặc bắt đầu sớm hơn." }); }
  for (const c of courses()) { const l = lag(c.id, sessions(), t); if (l.miss >= 3) out.push({ key: `lag:${c.id}:${weekStart(t)}`, courseId: c.id, title: `${c.name} đang chậm ${l.miss} buổi`, body: `Khoảng ${dur(l.min)} cần học bù.` }); }
  for (const c of courses()) { const a = attOf(c.id); if (["near", "last", "over"].includes(a.state)) out.push({ key: `att:${c.id}:${a.count}`, courseId: c.id, to: `course-${c.id}-info`, title: a.state === "over" ? `${c.name}: đã vượt mức vắng` : a.state === "last" ? `${c.name}: vắng thêm là vượt mức` : `${c.name}: chỉ còn được vắng 1 buổi`, body: `Đã vắng ${num(a.lost, a.lost % 1 ? 1 : 0)} buổi${a.pct != null ? ` (${num(a.pct, a.pct % 1 ? 1 : 0)}%)` : ""}. ${a.state === "over" ? "Hỏi giảng viên về điều kiện dự thi." : "Mức này do bạn khai."}` }); }
  return out;
}
export function tick() {
  if (!ready(...CORE) || S.mode === "boot") return;
  const t = today(), x = { occs: occs(t, addDays(t, 1)), sessions: sessions(), tasks: tasks(), exams: examList(), dueCards: dueCards().filter((c) => c.s?.due).length, conflicts: clashes(t, addDays(t, 14)), risks: risks(), titleOf };
  dueNotis(x, settings().noti, t, nowMin()).forEach(notify);
}

// ---- Dời lịch ----
export function proposeMoves({ busy = [], ids = null, keepOrder = true }) {
  const t = today(), ss = sessions(), upcoming = ss.filter((s) => s.date >= t || (ids || []).includes(s.id)), hit = ids || hitBy(ss.filter((s) => s.date > t || (s.date === t && s.end > nowMin())), busy);
  const until = addDays(t, 60), oc = [...occs(t, until), ...busy.map((b, i) => ({ ...b, key: "new" + i, kind: "busy", title: "Bận" }))];
  const r = reschedule({ from: t, nowMin: nowMin(), cfg: settings().plan, sessions: upcoming, affected: hit, occs: oc, courses: courses(), tasks: tasks(), keepOrder });
  const official = occs(t, until).filter((o) => KINDS[o.kind]?.official && busy.some((b) => b.date === o.date && b.start < o.end && o.start < b.end));
  return { ...r, hit, official };
}

// Tìm khung trống gần nhất cho một buổi ôn phần yếu. Chỉ đề xuất, chưa ghi.
export function proposeReview(courseId, topicIds, minutes = 30) {
  const t = today(), h = maps().topics.get(topicIds[0])?.h, s = { id: uid(), kind: "learn", again: true, courseId, chapterId: h?.id || null, topicIds, rev: [], date: addDays(t, 1), start: 0, end: minutes, status: "planned" };
  const r = reschedule({ from: t, nowMin: nowMin() + 60, cfg: settings().plan, sessions: [...sessions().filter((x) => x.date >= t), s], affected: [s.id], occs: occs(t, addDays(t, 60)), courses: courses(), tasks: tasks() });
  if (!r.moves[0]) return null;
  const { moved, ...x } = r.moves[0].to; return x;
}

const attLine = (cid) => { const a = attOf(cid); return a.count || a.rule ? `, vắng ${num(a.lost, a.lost % 1 ? 1 : 0)} buổi${a.left != null ? `, còn được vắng ${a.left}` : ""}` : ""; };

// ---- Bản tóm tắt cho AI ----
export function stateText() {
  const t = today(), sc = scheme(), g = gpaNow(), w = week(), p = profile();
  const L = [`Sinh viên: ${p.name || "chưa đặt tên"}. Học kỳ: ${semester()?.name || "chưa khai báo"}. Mục tiêu GPA học kỳ: ${settings().targetGpa || "chưa đặt"}.`];
  L.push("LỊCH 7 NGÀY TỚI:"); for (const d of range(t, addDays(t, 6))) { const a = agenda(d, d); L.push(`- ${dayName(d)}: ${a.length ? a.map((x) => `${hm(x.start)}–${hm(x.end)} ${KINDS[x.kind].label}: ${x.title}${x.courseId && x.kind === "study" ? ` (${course(x.courseId)?.name})` : ""}${x.s?.status === "done" ? " [đã xong]" : ""}`).join("; ") : "trống"}`); }
  const miss = sessions().filter((s) => s.status === "planned" && s.date < t); L.push(`BUỔI BỎ LỠ: ${miss.length ? miss.slice(-8).map((s) => `${dm(s.date)} ${course(s.courseId)?.name || ""}: ${titleOf(s)}`).join("; ") : "không có"}`);
  const o = openTasks(); L.push(`DEADLINE CHƯA XONG (${o.length}): ${o.slice(0, 20).map((k) => `${k.title}${k.due ? `, hạn ${dmy(k.due)} ${k.dueTime || ""}` : ", chưa có hạn"}, ${STATUS[k.status]}${k.courseId ? ", " + course(k.courseId)?.name : ""}`).join("; ") || "không có"}`);
  L.push("MÔN HỌC:"); for (const c of courses()) { const q = progOf(c.id), l = lag(c.id, sessions(), t), r = sc ? courseResult(c, sc) : null, wk = weakTopics(chapters(c.id), progress(c.id), 4); L.push(`- ${c.name} (${c.credits} tín chỉ, nền ${LEVELS[c.level || 3]}, độ khó ${c.difficulty || 3}/5): học xong ${q.done}/${q.topics} chủ đề, mức hiểu ${q.mastery}%, chậm ${l.miss} buổi, còn ${dur(l.left)} theo kế hoạch${attLine(c.id)}${c.examDate ? `, thi ${dmy(c.examDate)} (còn ${diffDays(t, c.examDate)} ngày)` : ", chưa có ngày thi"}${r ? (r.complete ? `, tổng kết ${totalText(r)} (chính thức)` : `, đã có ${r.wDone}% trọng số điểm`) : ""}${wk.length ? `, yếu: ${wk.map((x) => x.t.title).join(", ")}` : ""}`); }
  L.push(`TUẦN NÀY: xong ${w.done}/${w.total} buổi, học thật ${dur(w.realMin)} trên kế hoạch ${dur(w.planMin)}${settings().weekGoal ? `, mục tiêu tuần ${dur(settings().weekGoal)}` : ""}. Chuỗi ngày học: ${streakNow().now}.`);
  if (g) L.push(`GPA: học kỳ ${g.sem.gpa4 ?? "chưa đủ dữ liệu"} (tính trên ${g.sem.credits} tín chỉ đã đủ điểm, thiếu điểm ${g.sem.missing.length} môn); tích lũy ${g.cum.gpa4 ?? "chưa có"}.`); else L.push("GPA: chưa chọn quy chế điểm.");
  const dg = degreeNow(), nm = (k) => dg.items.filter(k).map((i) => i.name).slice(0, 12).join(", "); if (dg) L.push(`CHƯƠNG TRÌNH ĐÀO TẠO: đạt ${dg.have}${dg.total ? `/${dg.total}` : ""} tín chỉ, còn ${dg.items.filter((i) => i.status !== "pass").length} môn chưa đạt.${nm((i) => i.status === "fail") ? ` Phải học lại: ${nm((i) => i.status === "fail")}.` : ""}${nm((i) => i.status === "open" && !i.locked) ? ` Đăng ký được: ${nm((i) => i.status === "open" && !i.locked)}.` : ""}`);
  const at = list("exam_attempts").filter((a) => a.done).sort(by((a) => a.at)).slice(-6); if (at.length) L.push(`KẾT QUẢ LÀM ĐỀ: ${at.map((a) => `${course(a.courseId)?.name}: ${num(a.score10)}/10`).join("; ")}`);
  L.push(`Flashcard đến hạn: ${dueCards().length}.`);
  return L.join("\n");
}

// ---- Thông báo hệ thống và lịch ngoài ----
export async function systemNoti() { const d = await use("desktop"); if (!d) return { state: "none" }; if (d.notification) return { state: await d.permissions.state("notifications").catch(() => "unavailable"), d }; return { state: "install", can: await d.install?.state().catch(() => "unavailable"), d }; }
const icsT = (d, m) => d.replace(/-/g, "") + "T" + hm(Math.min(m, 1439)).replace(":", "") + "00";
const icsE = (s) => String(s || "").replace(/[\\;,]/g, (c) => "\\" + c).replace(/\r\n?|\n/g, "\\n");
// Chuẩn lịch yêu cầu mỗi dòng tối đa 75 byte, phần dài xuống dòng và lùi một dấu cách.
const icsFold = (l) => { let o = "", n = 0; for (const c of l) { const k = utf8(c); if (n + k > 74) { o += "\r\n "; n = 1; } o += c; n += k; } return o; };
export function toIcs(days = 60) { // tệp .ics có chuông nhắc, mở được bằng Google, Apple, Outlook Calendar
  const t = today(), to = addDays(t, days), n = settings().noti.lead, ev = [], stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const one = (id, a, b, title, desc, loc, al, day) => ev.push(["BEGIN:VEVENT", `UID:${id}@student-life-os`, `DTSTAMP:${stamp}`, ...(day ? [`DTSTART;VALUE=DATE:${day.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${addDays(day, 1).replace(/-/g, "")}`] : [`DTSTART:${a}`, `DTEND:${b}`]), `SUMMARY:${icsE(title)}`, desc && `DESCRIPTION:${icsE(desc)}`, loc && `LOCATION:${icsE(loc)}`, ...al.map((m) => `BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:${icsE(title)}\r\nTRIGGER:-PT${m}M\r\nEND:VALARM`), "END:VEVENT"].filter(Boolean).join("\r\n"));
  for (const x of agenda(t, to)) if (!["busy", "busyflex"].includes(x.kind) && x.s?.status !== "done") one(x.key.replace(/[^\w-]/g, "-"), icsT(x.date, x.start), icsT(x.date, x.end), x.kind === "study" ? `Tự học: ${x.title}` : x.title, x.s ? scriptOf(x.s).blocks.map((b) => `${hm(b.a)} ${b.t}`).join("\n") : "", x.ev?.room, x.kind === "exam" ? n.exam : x.kind === "study" ? n.study : n.class, x.ev?.noTime ? x.date : null);
  for (const k of openTasks()) if (k.due && k.due >= t && k.due <= to) { const m = toMin(k.dueTime || "23:59"); one("task-" + k.id, icsT(k.due, Math.max(0, m - 30)), icsT(k.due, m), `Hạn nộp: ${k.title}`, k.desc, "", n.deadline); }
  return { count: ev.length, text: ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AI Student Life OS//VI", "CALSCALE:GREGORIAN", ...ev, "END:VCALENDAR"].join("\r\n").split("\r\n").map(icsFold).join("\r\n") + "\r\n" };
}
const CAL = "Google Calendar";
export function calendarItems(days = 7) { const t = today(), to = addDays(t, days), n = settings().noti.lead, sent = settings().gcal || {}; const out = [], live = new Set(); const push = (k, sig, body) => { live.add(k); if (sent[k]?.sig !== sig) out.push({ k, sig, old: sent[k]?.id || null, body }); };
  for (const s of sessions()) if (s.status === "planned" && s.date >= t && (s.date <= to || sent["s:" + s.id]) && (s.date > t || s.start > nowMin())) push("s:" + s.id, `${s.date}:${s.start}:${s.end}`, { summary: `Tự học: ${titleOf(s)}`, startTime: `${s.date}T${hm(s.start)}:00`, endTime: `${s.date}T${hm(s.end)}:00`, description: scriptOf(s).blocks.map((b) => `${hm(b.a)} ${b.t}`).join("<br>"), overrideReminders: n.study.slice(0, 3).map((m) => ({ method: "popup", minutes: m })) });
  for (const k of openTasks()) if (k.due && k.due >= t && (k.due <= addDays(t, 30) || sent["t:" + k.id])) { const m = toMin(k.dueTime || "23:59"); push("t:" + k.id, `${k.due}:${m}`, { summary: `Hạn nộp: ${k.title}`, startTime: `${k.due}T${hm(Math.max(0, m - 30))}:00`, endTime: `${k.due}T${hm(m)}:00`, availability: "AVAILABILITY_FREE", overrideReminders: n.deadline.slice(0, 5).map((x) => ({ method: "popup", minutes: x })) }); }
  for (const e of examList()) if (!e.task && e.date >= t && (e.date <= addDays(t, 60) || sent["e:" + e.id])) { const m = toMin(e.time || "07:00"), len = (e.id.startsWith("c-") && course(e.courseId)?.examMinutes) || 90; push("e:" + e.id, `${e.date}:${e.time ? m : "day"}`, { summary: e.time ? thi(e.name) : `${thi(e.name)} (chưa có giờ)`, ...(e.time ? { startTime: `${e.date}T${hm(m)}:00`, endTime: `${e.date}T${hm(Math.min(1439, m + len))}:00` } : { allDay: true, startTime: `${e.date}T00:00:00`, endTime: `${addDays(e.date, 1)}T00:00:00` }), ...(e.room ? { location: e.room } : {}), overrideReminders: n.exam.slice(0, 5).map((x) => ({ method: "popup", minutes: x })) }); }
  // Mục app đã tạo trước đây mà nay không còn (buổi bị thay, việc đã xong): xóa khỏi Google Calendar.
  const keep = new Set([...sessions().filter((s) => ["planned", "done"].includes(s.status)).map((s) => `s:${s.id}`), ...openTasks().filter((k) => k.due).map((k) => "t:" + k.id), ...examList().map((e) => "e:" + e.id)]);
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
