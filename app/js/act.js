// Trợ lý làm thật: mỗi lệnh đã kiểm được chạy bằng đúng các hàm mà nút bấm trong app đang dùng.
// Kết quả là một trong bốn thứ: việc đã làm kèm cách hoàn tác (t, undo), điều phải hỏi trước (ask), câu trả lời tính tại chỗ (info), lý do chưa làm được (err).
// next: hàm trả về câu hỏi tiếp theo nên hỏi sau khi làm xong, chỉ tính khi tới lượt hỏi.
// Kho nhận xong mới báo đã làm. Xóa, đổi hạn nộp đã có, đổi lịch thi, sửa lịch trên trường và áp dụng lịch tự học mới luôn hỏi trước.
import { list, get, put, patch, del, mutate, store, load, ready, fresh, exportAll, saveAs, settled } from "./store.js";
import { stateText, courses, course, courseOver, chapters, progress, progOf, maps, semesters, semester, saveProfile, profile, sortSems, longTerm, settings, saveSettings, scheme, snapGpa, tasks, openTasks, TASK, events, occs, agenda, clock, examList, sessions, session, active, titleOf, scriptOf, lagOf, lateFor, moveSessions, dropSessions, workSessions, proposeMoves, findSlot, draftPlan, applyPlan, midInfo, midEvent, midOf, saveMid, setTopic, editTopics, classesOf, attOf, attAt, markAtt, logs, logStudy, dropLog, dueCards, notis, readNoti, fitCfg, fitNow, fitOn, fitToday, fitStart, saveFit, lastOf, metrics, workouts, putIn, dropIn, week } from "./data.js";
import { aiError, tutor, lesson, logDecision } from "./agents.js";
import { applyMoves, movesDone, undone, BusyDialog } from "./flex.js";
import { finishSession, dropCourse, ringText } from "./parts.js";
import { openModal, go } from "./ui.js";
import { match, pageOf, catOf, sortOf } from "./logic/command.js";
import { occurrences, overlap, KINDS } from "./logic/schedule.js";
import { TASK_EST } from "./logic/planner.js";
import { courseResult, needed, totalText } from "./logic/gpa.js";
import { readCell } from "./logic/gradebook.js";
import { numIn } from "./logic/clean.js";
import { ATT } from "./logic/attend.js";
import { NOTI } from "./logic/notify.js";
import { EX } from "./logic/moves.js";
import { RPE, worth, trend } from "./logic/fit.js";
import { uid, today, nowMin, addDays, diffDays, range, dow, DOW, DOW_S, dm, dmy, relDay, leftText, hm, toMin, dur, cut, norm, num, vn, sum, by, groupBy, money, monthKey, weekStart, clone, pct } from "./util.js";
import * as TM from "./timer.js";

// ---- Chữ dùng chung ----
const Q = (s, n = 70) => `“${cut(s, n)}”`, few = (xs, n = 3) => xs.slice(0, n).join("; ") + (xs.length > n ? ` và ${xs.length - n} mục nữa` : "");
export const day = (d) => { const n = diffDays(today(), d), x = `${DOW[dow(d)]} ${dm(d)}${d.slice(0, 4) === today().slice(0, 4) ? "" : "/" + d.slice(0, 4)}`; return n === 0 ? `hôm nay, ${x}` : n === 1 ? `ngày mai, ${x}` : n === -1 ? `hôm qua, ${x}` : x; };
const Day = (d) => { const s = day(d); return s[0].toUpperCase() + s.slice(1); }, span = (a, b) => `${hm(toMin(a))}–${hm(toMin(b))}`, n1 = (x) => num(x, x % 1 ? 1 : 0);
const dueOf = (k) => (k.due ? `hạn ${day(k.due)}, ${k.dueTime || "23:59"}` : "chưa có hạn");
const done = (t, x = {}) => ({ t, ...x }), no = (err) => ({ err }), info = (md, x = {}) => ({ info: md, ...x });
const all = (xs) => Promise.all(xs), pick = (o, ks) => Object.fromEntries(ks.map((k) => [k, o[k] ?? null]));

// Bảng chỉ mở khi cần. Chưa đọc xong mà đã tính thì app báo nhầm là chưa có dữ liệu, nên phải chờ kho trả lời.
const need = async (...ns) => { if (!ready(...ns)) await Promise.race([all(ns.map(fresh)), new Promise((_, stop) => setTimeout(stop, 10000, { code: "slow" }))]); };
const NEED = { show: ["transactions", "sleep", "journal", "activities", "attendance"], money: ["transactions"], sleep: ["sleep"], journal: ["journal"], absent: ["attendance"], score: ["gpa_history"], weights: ["gpa_history"], course_set: ["gpa_history"], quiz_make: ["exams"], oral: ["oral_sessions"], teach: ["ai_memory"] };
// Hoàn tác điểm thì trả luôn lịch sử GPA, để điểm ghi nhầm không để lại một mốc GPA sai.
const gpaBack = (sem) => { const h = get("gpa_history", sem); return () => mutate("gpa_history", sem, () => (h ? { items: h.items } : null)); };

// ---- Dữ liệu gửi cho AI, kèm mã của từng mục ----
// Các bảng bản tóm tắt cần thêm. Kho trả lời chậm thì vẫn hỏi AI với phần đã có.
export const briefReady = () => need("attendance", "exam_attempts", "curriculum").catch(() => {});
const LV = ["chưa học", "đang học", "đã xong"];
// at: trang đang mở, để hiểu "môn này", "buổi này". Trả { text, codes }, codes: mã -> id thật.
export function brief(at) {
  const codes = new Map(), ids = new Map(), t = today(), tails = new Map();
  // Mã lấy từ đuôi của id nên lượt sau vẫn giữ nguyên, AI đọc lại hội thoại cũ không bị lẫn mục. Hai mục trùng đuôi thì cả hai dùng mã dài hơn.
  const twin = (k, n, z) => { const key = k + n; if (!tails.has(key)) { const m = new Map(); for (const r of POOL[k]().flat()) { const e = String(r.id).slice(-n); m.set(e, (m.get(e) || 0) + 1); } tails.set(key, m); } return tails.get(key).get(z) > 1; };
  const code = (k, id) => { const s = String(id), had = ids.get(k + s); if (had) return had; let r; for (const n of [4, 6, 8, 99]) { const z = s.slice(-n); r = `${k}-${z}`; if (!codes.has(r) && !twin(k, n, z)) break; } ids.set(k + s, r); codes.set(r, s); return r; }, tag = (k, id) => `[${code(k, id)}] `;
  const body = stateText(tag), L = [], cfg = settings().plan, sc = scheme();
  const sun = addDays(weekStart(t), 6); L.push(`NGÀY: hôm nay ${DOW[dow(t)]} ${t}, ${hm(nowMin())}. Tuần này hết Chủ Nhật ${sun}. Tuần sau từ Thứ Hai ${addDays(sun, 1)} đến Chủ Nhật ${addDays(sun, 7)}.`);
  const here = pageText(at, tag); if (here) L.push(`SINH VIÊN ĐANG MỞ: ${here}.`);
  L.push(body);
  L.push(`GIỜ RẢNH ĐỂ TỰ HỌC ĐÃ KHAI: ${[1, 2, 3, 4, 5, 6, 7].map((d) => `${DOW_S[d]} ${(cfg.avail[d] || []).map(([a, b]) => `${hm(a)}–${hm(b)}`).join(", ") || "nghỉ"}${cfg.avail[d]?.length ? ` (tối đa ${cfg.maxDaily[d] || 0} phút)` : ""}`).join("; ")}. Mỗi buổi tối đa ${cfg.sessionLen} phút.`);
  const rep = events().filter((e) => e.rule && (!e.rule.to || e.rule.to >= t)), far = events().filter((e) => !e.rule && e.date > addDays(t, 13)).sort(by((e) => e.date)).slice(0, 15);
  if (rep.length) L.push(`LỊCH LẶP HẰNG TUẦN: ${rep.slice(0, 40).map((e) => `${tag("L", e.id)}${e.title}, ${KINDS[e.kind]?.label || e.kind}, ${e.rule.days.map((d) => DOW_S[d]).join(" ")} ${span(e.start, e.end)}${e.room ? `, ${e.room}` : ""}${e.rule.every > 1 ? ", cách tuần" : ""}${e.rule.to ? `, đến ${e.rule.to}` : ""}`).join("; ")}.`);
  if (far.length) L.push(`LỊCH MỘT LẦN VỀ SAU: ${far.map((e) => `${tag("L", e.id)}${e.title} ${e.date} ${e.noTime ? "chưa có giờ" : span(e.start, e.end)}`).join("; ")}.`);
  const dn = tasks().filter((k) => k.status === "done").sort(by((k) => -(k.doneAt || 0))).slice(0, 8); if (dn.length) L.push(`VIỆC VỪA XONG: ${dn.map((k) => `${tag("V", k.id)}${cut(k.title, 80)}`).join("; ")}.`);
  let left = 260; for (const c of courses()) { const hs = chapters(c.id), pr = progress(c.id).t || {}; if (!hs.length) { L.push(`CHỦ ĐỀ MÔN ${c.name}: chưa có.`); continue; } L.push(`CHỦ ĐỀ MÔN ${c.name}:\n${hs.map((h) => { const ts = h.topics.slice(0, Math.max(0, left)); left -= ts.length; return `Chương ${h.no} ${tag("C", h.id)}${cut(h.title, 70)}: ${ts.map((x) => `${tag("T", x.id)}${cut(x.title, 70)} (${LV[pr[x.id]?.st || 0]})`).join("; ") || "chưa có chủ đề"}${ts.length < h.topics.length ? `; còn ${h.topics.length - ts.length} chủ đề không liệt kê, cứ ghi tên` : ""}`; }).join("\n")}`); }
  const cp = courses().filter((c) => c.comps?.length || c.final != null || c.letter); if (cp.length) L.push(`CỘT ĐIỂM: ${cp.map((c) => `${c.name}: ${c.comps?.length ? c.comps.map((k) => `${k.name} ${num(k.w, 0)}% (${k.score == null ? "chưa có" : num(k.score)})`).join(", ") : `tổng kết ${c.final ?? c.letter}`}${sc && c.targetScore ? `, mục tiêu ${num(c.targetScore)}` : ""}`).join("; ")}.`);
  const sm = semesters(); if (sm.length) L.push(`HỌC KỲ: ${sm.map((s) => `${tag("K", s.id)}${s.name}${s.start ? ` (${s.start} đến ${s.end || "?"})` : ""}${s.id === semester()?.id ? ", đang học" : ""}`).join("; ")}.`);
  const ds = [...list("documents")].sort(by((d) => -(d.updatedAt || 0))).slice(0, 30); if (ds.length) L.push(`TÀI LIỆU: ${ds.map((d) => `${tag("D", d.id)}${cut(d.name, 70)}${d.courseId ? ` (${course(d.courseId)?.name || ""})` : ""}`).join("; ")}.`);
  const T = TM.T; if (T.on) L.push(`ĐỒNG HỒ: đang chạy, còn ${Math.ceil(TM.leftMs() / 60000)} phút.`);
  return { text: L.join("\n"), codes };
}
// Môn mà trang đang mở nói tới, để hiểu "chương 2", "môn này" mà không phải hỏi lại.
export const courseHere = ({ name, args: [a, b] }) => (name === "session" ? session(a)?.courseId : name === "doc" ? get("documents", a)?.courseId : ["course", "sheet", "topic"].includes(name) ? a : name === "oral" && a === "t" ? b : null) || null;
const pageText = (at, tag) => {
  if (!at) return ""; const { name, args: [a, b] } = at, c = ["course", "sheet"].includes(name) || (name === "oral" && a === "t") ? course(name === "oral" ? b : a) : null;
  if (name === "session") { const s = session(a); return s ? `buổi tự học ${tag("B", s.id)}${titleOf(s)}` : ""; } if (name === "topic") { const x = maps().topics.get(b); return x ? `chủ đề ${tag("T", b)}${x.t.title}, môn ${tag("M", a)}${course(a)?.name}` : ""; }
  if (name === "doc") { const d = get("documents", a); return d ? `tài liệu ${tag("D", a)}${d.name}${b ? `, trang ${b}` : ""}` : ""; } if (name === "task") { const k = get("tasks", a); return k ? `việc ${tag("V", a)}${k.title}` : ""; }
  if (c) return `môn ${tag("M", c.id)}${c.name}`; return PAGES[name] ? `trang ${PAGES[name]}` : "";
};

// ---- Tìm mục theo mã hoặc theo tên ----
const topic = (x) => ({ id: x.t.id, name: x.t.title, cid: x.h.courseId, hid: x.h.id });
const POOL = {
  M: () => { const now = courses(), ids = new Set(now.map((c) => c.id)); return [now, courses(true).filter((c) => !ids.has(c.id))].map((xs) => xs.map((c) => ({ id: c.id, name: c.name, code: c.code }))); },
  T: () => [[...maps().topics.values()].filter((x) => course(x.h.courseId)).map(topic)],
  C: () => [list("course_topics").map((h) => ({ id: h.id, name: h.title, cid: h.courseId, no: h.no }))],
  V: () => [openTasks(), tasks().filter((k) => k.status === "done")].map((xs) => xs.map((k) => ({ id: k.id, name: k.title }))),
  B: () => { const t = addDays(today(), -60), now = (s) => ["planned", "waiting"].includes(s.status), xs = sessions().filter((s) => s.date >= t || now(s)); return [xs.filter(now), xs.filter((s) => !now(s))].map((ys) => ys.map((s) => ({ id: s.id, name: titleOf(s) }))); },
  L: () => [events().map((e) => ({ id: e.id, name: e.title }))],
  K: () => [semesters().map((s) => ({ id: s.id, name: s.name }))],
  D: () => [list("documents").map((d) => ({ id: d.id, name: d.name.replace(/\.[a-z0-9]+$/i, "") }))],
};
// codes: bảng mã của lượt hỏi AI vừa rồi. Câu hiểu tại chỗ thì ghi thẳng "id:…". here: môn của trang đang mở.
// Chủ đề và chương tìm trong môn vừa nêu, hoặc môn đang mở, trước rồi mới tới mọi môn.
export const finder = (codes, here) => (k, x, got = {}) => {
  const s = String(x || "").trim().replace(/^\[|\]$/g, ""), near = got.course?.id || here, all_ = POOL[k](), own = near && "TC".includes(k) ? all_.flat().filter((r) => r.cid === near) : [], pools = own.length ? [own, ...all_] : all_, by_ = (id) => pools.flat().find((r) => r.id === id); if (s.startsWith("id:")) return { hit: by_(s.slice(3)) };
  const id = codes?.get(s) || codes?.get(`${k}-${s}`), hit = id && by_(id); if (hit) return { hit };
  if (/^[MTCVBLKD]-\S+$/.test(s)) { const z = pools.flat().filter((r) => r.id.endsWith(s.slice(2))); return s[0] === k && z.length === 1 ? { hit: z[0] } : {}; } // mã trong lượt trước của hội thoại
  const q = k === "M" ? s.replace(/^môn\s+/iu, "") : s; if (k === "C") { const m = norm(q).match(/^(?:chuong|chapter)?\s*(\d+)$/); if (m) { const z = (own.some((r) => r.no === +m[1]) ? own : pools.at(-1)).filter((r) => r.no === +m[1]); return z.length === 1 ? { hit: z[0] } : z.length ? { many: z.map((r) => `Chương ${r.no} ${course(r.cid)?.name || ""}`) } : {}; } }
  let many = null; for (const rows of pools) { const r = match(q, rows); if (r.hit) return r; many ||= r.many ? r : null; } return many || {};
};

// ---- Trang và khung mở được ----
const PAGES = { home: "Hôm nay", timetable: "Thời khóa biểu", exams: "Lịch thi", plan: "Kế hoạch học", courses: "Môn học", practice: "Luyện đề", oral: "Vấn đáp", tasks: "Việc và deadline", grades: "Điểm và GPA", documents: "Tài liệu", life: "Đời sống", fit: "Thể dục", stats: "Thống kê", cards: "Flashcard", notices: "Thông báo", prefs: "Tùy chỉnh", check: "Tự kiểm tra" };
const TAB = { "tasks-kanban": "bảng Kanban", "tasks-project": "Dự án nhóm", "grades-up": "Cải thiện điểm", "grades-now": "Điểm từng môn", "grades-sim": "Mô phỏng điểm", "grades-goal": "Mục tiêu điểm", "grades-grad": "Tốt nghiệp", "grades-hist": "Lịch sử điểm", "life-work": "Làm thêm", "life-sleep": "Giấc ngủ", "life-acts": "Ngoại khóa", "life-journal": "Nhật ký học", "fit-body": "Số đo", "fit-lib": "Kho bài tập" };
const CTAB = { map: "Bản đồ kiến thức", tutor: "Tutor", cards: "Flashcard", notes: "Ghi chú", docs: "Tài liệu", tests: "Đề luyện", info: "Thông tin" };
const dlg = (f, k) => async () => { const m = await f(); openModal(m[k]); }; // mở rồi đi tiếp, không chờ sinh viên đóng khung
const DIALOG = {
  "import-timetable": ["nhập thời khóa biểu", dlg(() => import("./pages/timetable.js"), "Import")], "import-grades": ["nhập bảng điểm", dlg(() => import("./imports.js"), "ImportGrades")], "import-ics": ["nhập tệp lịch .ics", dlg(() => import("./imports.js"), "ImportIcs")], gmail: ["quét Gmail", dlg(() => import("./connect.js"), "MailDialog")],
  calendar: ["gửi lịch sang Google Calendar", dlg(() => import("./pages/prefs.js"), "CalDialog")], scheme: ["quy chế điểm", dlg(() => import("./pages/grades.js"), "SchemeForm")], "fit-form": ["thông số tập", dlg(() => import("./fitform.js"), "FitForm")], "week-review": ["tổng kết tuần", dlg(() => import("./pages/plan.js"), "WeekReview")],
};

// ---- Đề xuất dời lịch ----
const movedText = (r) => `${r.moves.length ? `${movesDone(r)}: ${few(r.moves.map((m) => `${titleOf(m.s)}, ${day(m.to.date)} ${hm(m.to.start)}`))}.` : ""}${r.unplaced.length ? ` ${r.unplaced.length} buổi chưa có chỗ, chuyển sang Chờ xếp.` : ""}`.trim();
const busyName = (s) => (["Bận", "Nghỉ"].includes(s) ? s.toLowerCase() : Q(s));
const movesAsk = (t, r, { busy = [], label, links, ...x } = {}) => ({ t, moves: r, sum: r.moves.length ? `${few(r.moves.map((m) => `${titleOf(m.s)} sang ${day(m.to.date)}, ${hm(m.to.start)}`), 2)}.` : "Chưa tìm được chỗ trống nào.", ok: r.fresh?.size === r.hit.length ? "Xếp vào lịch" : "Áp dụng lịch mới", no: "Giữ lịch cũ", ...x, run: async () => { const undo = await applyMoves(r, busy, label); return done([busy.length ? `Đã ghi ${busyName(label)} vào lịch.` : "", movedText(r)].filter(Boolean).join(" "), { to: "plan", undo, links }); } });
// Việc mới có hạn mà đang có kế hoạch thì hỏi có xếp giờ làm không.
function workAsk(k) {
  if (!settings().planId || k.ring != null || !k.due || (k.type === "personal" && !(k.est > 45)) || midOf(k.id) || !(k.due > today() || (k.due === today() && toMin(k.dueTime || "23:59") - nowMin() >= 45)) || sessions().some((s) => s.taskId === k.id && ["planned", "waiting"].includes(s.status))) return null;
  const xs = workSessions(k); if (!xs.length) return null; const r = proposeMoves({ fresh: xs }); if (r.unplaced.length || !r.moves.length) return { ...no(`trước hạn không đủ chỗ trống để xếp ${dur(sum(xs, (s) => s.end - s.start))} làm ${Q(k.title, 50)}. Việc đã lưu, giờ làm chưa có trong lịch`), links: [["Xem cách xếp", () => openModal(BusyDialog, { fresh: workSessions(get("tasks", k.id) || k) })]] };
  return movesAsk(`Xếp ${xs.length} buổi làm ${Q(k.title, 50)} vào lịch tự học?`, r, { soft: true, ok: "Xếp vào lịch", no: "Để sau", ...(r.moves.length > xs.length ? { body: `Để kịp hạn, ${r.moves.length - xs.length} buổi khác phải dời đi.` } : {}) });
}
// Lịch vừa thêm hoặc vừa đổi đè lên buổi tự học thì hỏi có dời các buổi đó không.
function clashAsk(ev) {
  if (ev.noTime || ev.kind === "busyflex") return null; const t = today(), its = agenda(t, addDays(t, 45)).filter((x) => x.eid === ev.id), hit = active().filter((s) => s.status === "planned" && (s.date > t || (s.date === t && s.start > nowMin())) && its.some((x) => overlap(x, s)));
  return hit.length ? movesAsk(`${hit.length} buổi tự học bị trùng giờ với ${Q(ev.title, 50)}. Dời ${hit.length > 1 ? "các buổi này" : "buổi này"}?`, proposeMoves({ ids: hit.map((s) => s.id) }), { soft: true, no: "Để nguyên" }) : null;
}
const overOther = (ev) => { const t = today(), xs = occs(t, addDays(t, 30)), x = xs.filter((o) => o.eid === ev.id).map((o) => xs.find((y) => y.eid !== ev.id && y.kind !== "busyflex" && !y.ev?.noTime && overlap(o, y))).find(Boolean); return x && ev.kind !== "busyflex" ? ` Trùng giờ với ${Q(x.title, 50)} ${day(x.date)} ${hm(x.start)}.` : ""; };
const clashAt = (date, a, b, but) => agenda(date, date).find((o) => o.sid !== but && o.kind !== "busyflex" && !o.ev?.noTime && o.start < b && a < o.end && !(o.s && o.s.status !== "planned"));
// Hỏi trước, hoặc làm luôn.
const guard = (must, ask, run) => (must ? { ask: { ...ask, run } } : run());

const ruleText = (e) => (e.rule ? `${e.rule.days.map((d) => DOW[d]).join(", ")} ${span(e.start, e.end)} ${e.rule.every > 1 ? "cách tuần" : "hằng tuần"}${e.rule.to ? `, đến ${dmy(e.rule.to)}` : ""}` : `${day(e.date)}, ${e.noTime ? "chưa có giờ" : span(e.start, e.end)}`);
const noTopic = (c) => no(`môn ${c.name} chưa có chủ đề nào. Tải đề cương để AI đọc, hoặc nói tên các chủ đề để mình thêm`);
const cardsDue = () => [...groupBy(dueCards(), (k) => k.deck.courseId)].map(([c, xs]) => `- ${course(c)?.name || "Khác"}: ${xs.length} thẻ`);
const noFit = () => (fitNow() ? null : no(fitCfg()?.off ? "lịch tập đang tắt. Nói “bật lịch tập” để bật lại" : "chưa có lịch tập. Mở trang Thể dục để nhập thông số trước"));
const fitAt = (d) => occs(d, d).find((x) => x.kind === "fit") || null;
const keepFit = (c) => ({ skip: c.skip || [], moves: c.moves || {} });
const monthOut = (k = monthKey(today())) => get("transactions", k)?.items || [];

// ---- Các lệnh ----
const RUN = {
  async open({ to, course: c, topic: tp, doc, page }, x) {
    const k = to.trim(), m = k.match(/^course(?:-(\w+))?$/); if (Object.hasOwn(DIALOG, k)) { const [t, f] = DIALOG[k]; await f(); return done(`Đã mở khung ${t}.`, { nav: true }); }
    if (k === "upload") return x.go(c ? `course-${c.id}-docs` : "documents", "nơi tải tài liệu"); if (doc) return x.go(`doc-${doc.id}-${page || 1}`, `tài liệu ${Q(doc.name)}${page ? ` trang ${page}` : ""}`);
    if (tp) return x.go(`topic-${tp.cid}-${tp.id}`, `chủ đề ${Q(tp.name)}`); if (k === "sheet") return c ? x.go(`sheet-${c.id}`, `phiếu ôn thi môn ${c.name}`) : no("cần biết phiếu ôn thi của môn nào");
    if (c) return x.go(`course-${c.id}${m?.[1] && CTAB[m[1]] ? `-${m[1]}` : ""}`, `môn ${c.name}${m?.[1] && CTAB[m[1]] ? `, mục ${CTAB[m[1]]}` : ""}`); if (m || ["topic", "doc"].includes(k)) return no(m ? "cần biết mở môn nào" : `cần biết mở ${k === "doc" ? "tài liệu" : "chủ đề"} nào`);
    const p = TAB[k] || PAGES[k] ? k : pageOf(k); return p ? x.go(p, TAB[p] || `trang ${PAGES[p]}`) : no(`app không có trang “${cut(k, 30)}”`);
  },
  async show({ what, date, course: c }) {
    const t = today(), mk = monthKey(t);
    if (what === "day") return info(dayText(date || t), { to: "timetable" });
    if (what === "money") { const xs = monthOut(), o = xs.filter((i) => i.type === "out"), a = sum(o, (i) => i.amount), b = sum(xs.filter((i) => i.type === "in"), (i) => i.amount), bg = settings().budget?.total; return info(xs.length ? `Tháng ${+mk.slice(5)} đã chi **${money(a)}**, thu ${money(b)}.${bg ? ` Đã dùng ${pct(a, bg)}% ngân sách ${money(bg)}.` : ""}\n${[...groupBy(o, (i) => i.cat)].map(([k, v]) => [k, sum(v, (i) => i.amount)]).sort((p, q) => q[1] - p[1]).map(([k, v]) => `- ${k}: ${money(v)}`).join("\n")}` : `Tháng ${+mk.slice(5)} chưa ghi khoản nào.`, { to: "life", priv: true }); }
    if (what === "sleep") { const d = Object.assign({}, ...list("sleep").map((m) => m.days || {})), ds = range(addDays(t, -6), t).filter((k) => d[k]), L = (k) => { const v = toMin(d[k].wake) - toMin(d[k].bed); return v <= 0 ? v + 1440 : v; }; return info(ds.length ? `Bảy ngày qua ngủ trung bình **${dur(sum(ds, L) / ds.length)}**, mục tiêu ${dur(settings().sleepGoal || 420)}.\n${ds.map((k) => `- ${Day(k)}: ${d[k].bed} đến ${d[k].wake}, ${dur(L(k))}`).join("\n")}` : "Bảy ngày qua chưa ghi giấc ngủ nào.", { to: "life-sleep", priv: true }); }
    if (what === "body") { const kg = lastOf("kg"), w = lastOf("waist"), tr = trend(metrics(), "kg", t), last = metrics().at(-1); return info(last ? `Số đo gần nhất${last.date ? `, ${day(last.date)}` : ""}: ${[kg && `**${vn(kg)} kg**`, w && `vòng bụng ${vn(w)} cm`].filter(Boolean).join(", ")}.${tr ? ` ${Math.abs(tr.week) < 0.05 ? "Cân nặng không đổi." : `Cân nặng ${tr.week > 0 ? "tăng" : "giảm"} ${num(Math.abs(tr.week))} kg mỗi tuần.`}` : ""}` : "Chưa có số đo nào.", { to: "fit-body", priv: true }); }
    if (what === "cards") return info(dueCards().length ? `Có **${dueCards().length} thẻ** đến hạn ôn.\n${cardsDue().join("\n")}` : "Không có thẻ nhớ nào đến hạn.", { to: "cards" });
    if (what === "absent") { const rows = (c ? [course(c.id)] : courses()).map((y) => [y, attOf(y.id)]).filter(([, a]) => c || a.count || a.rule); return info(rows.length ? rows.map(([y, a]) => `- ${y.name}: vắng ${n1(a.lost)} buổi${a.left != null ? `, còn được vắng ${a.left}` : ", chưa khai mức vắng"}`).join("\n") : "Chưa ghi buổi vắng nào.", { to: c ? `course-${c.id}-info` : "courses" }); }
    if (what === "journal") { const xs = [...list("journal")].sort(by((y) => y.date)).reverse().slice(0, 3); return info(xs.length ? xs.map((y) => `**${Day(y.date)}**\n${[["Hiểu thêm", y.learned], ["Còn vướng", y.stuck], ["Việc kế tiếp", y.next]].filter((r) => r[1]).map(([k, v]) => `- ${k}: ${cut(v, 300)}`).join("\n")}`).join("\n\n") : "Chưa có trang nhật ký nào.", { to: "life-journal", priv: true }); }
    const xs = [...list("activities")].sort(by((y) => y.date)).reverse(), d = xs.filter((y) => y.status === "done"); return info(xs.length ? `Đã tham gia ${d.length} hoạt động, ${num(sum(d, (y) => y.hours), 0)} giờ, ${num(sum(d, (y) => y.points))} điểm.\n${xs.slice(0, 8).map((y) => `- ${y.name}${y.date ? `, ${dmy(y.date)}` : ""}${y.status === "done" ? "" : " (sắp tham gia)"}`).join("\n")}` : "Chưa có hoạt động ngoại khóa nào.", { to: "life-acts" });
  },

  // ---- Việc ----
  async task_add(v) {
    const same = openTasks().find((k) => norm(k.title) === norm(v.title) && (k.due || "") === (v.due || "") && (!v.time || k.dueTime === v.time)); if (same) return done(`Việc ${Q(same.title)} đã có sẵn, ${dueOf(same)}.`, { to: `task-${same.id}` });
    const ring = v.remind != null && v.due && v.time ? v.remind : null, type = v.type || sortOf(v.title) || (v.course ? "hw" : "personal"); if (ring != null && diffDays(today(), v.due) * 1440 + toMin(v.time) <= nowMin()) return no("giờ cần nhắc đã qua");
    const k = { id: uid(), title: v.title, desc: v.desc || "", type, courseId: v.course?.id || "", due: v.due || "", dueTime: v.time || "23:59", pri: v.pri || 2, status: "todo", est: v.est ?? TASK_EST[type] ?? 60, docs: [], members: [], projectId: "", createdAt: Date.now(), doneAt: null, ...(ring != null ? { ring } : {}) }; await put("tasks", k);
    return done(`Đã thêm việc ${Q(k.title)}${v.course ? `, môn ${v.course.name}` : ""}, ${dueOf(k)}.${v.est == null && type !== "personal" && k.est ? ` Ước lượng ${dur(k.est)} làm, sai thì bảo mình sửa.` : ""}${ring != null ? ` App nhắc ${ring ? `trước ${dur(ring)}` : "đúng giờ"} khi đang mở.` : v.remind != null ? " Chưa có giờ cụ thể nên app nhắc theo cài đặt thông báo chung." : ""}`, { to: `task-${k.id}`, undo: () => del("tasks", k.id), next: () => workAsk(k), links: ring != null ? [["Gửi sang Google Calendar để điện thoại nhắc", { act: "open", to: "calendar" }]] : [] });
  },
  async task_set({ task: { id }, course: c, time, remind, status, ...v }) {
    const k = get("tasks", id), x = { ...v, ...(c ? { courseId: c.id } : {}), ...(time ? { dueTime: time } : {}), ...(remind != null ? { ring: remind } : {}), ...(status ? { status, doneAt: status === "done" ? k.doneAt || Date.now() : null } : {}) };
    for (const f of Object.keys(x)) if (f !== "doneAt" && (x[f] ?? "") === (k[f] ?? "")) delete x[f]; const ks = Object.keys(x).filter((f) => f !== "doneAt"); if (!ks.length) return done(`Việc ${Q(k.title)} đã đúng như vậy, không có gì để đổi.`, { to: `task-${id}` });
    const S_ = { todo: "chưa bắt đầu", doing: "đang thực hiện", review: "chờ kiểm tra", done: "hoàn thành" }, W = { title: (y) => `tên ${Q(y)}`, courseId: (y) => `môn ${course(y)?.name}`, type: (y) => `loại ${TASK[y].toLowerCase()}`, pri: (y) => `ưu tiên ${["", "thấp", "vừa", "cao"][y]}`, est: (y) => `ước lượng ${dur(y)}`, desc: () => "mô tả", status: (y) => `trạng thái ${S_[y]}`, ring: (y) => `nhắc ${ringText(y).toLowerCase()}` }, nk = { ...k, ...x }, when = ["due", "dueTime"].some((f) => f in x);
    const run = async () => { await patch("tasks", id, x); const late = active().filter((s) => s.taskId === id && s.status === "planned" && lateFor(s)); return done(`Đã sửa việc ${Q(nk.title)}: ${[when && dueOf(nk), ...ks.filter((f) => W[f]).map((f) => W[f](x[f]))].filter(Boolean).join(", ")}.`, { to: `task-${id}`, undo: () => patch("tasks", id, pick(k, Object.keys(x))), next: () => (late.length ? movesAsk(`${late.length} buổi làm việc này nằm sau hạn mới. Dời lên trước hạn?`, proposeMoves({ ids: late.map((s) => s.id) }), { soft: true }) : when ? workAsk(nk) : null) }); };
    return guard(when && k.due, { t: `Đổi hạn của ${Q(k.title)}?`, rows: [["Hạn", dueOf(k).replace("hạn ", ""), dueOf(nk).replace("hạn ", "")]], ok: "Đổi hạn", no: "Giữ hạn cũ" }, run);
  },
  async task_done({ tasks: ts }) {
    const xs = ts.map((t) => get("tasks", t.id)).filter((k) => k && k.status !== "done"); if (!xs.length) return done(`${Q(ts[0].name)} đã xong từ trước.`, { to: "tasks" });
    await all(xs.map((k) => patch("tasks", k.id, { status: "done", doneAt: Date.now() }))); return done(xs.length > 1 ? `Đã đánh dấu xong ${xs.length} việc: ${few(xs.map((k) => k.title))}.` : `Đã đánh dấu xong ${Q(xs[0].title)}.`, { to: "tasks", undo: () => all(xs.map((k) => patch("tasks", k.id, { status: k.status, doneAt: null }))) });
  },
  async task_del({ tasks: ts }) {
    const xs = ts.map((t) => get("tasks", t.id)).filter(Boolean); if (!xs.length) return no("việc này không còn nữa"); return { ask: { t: xs.length > 1 ? `Xóa ${xs.length} việc này?` : `Xóa việc ${Q(xs[0].title)}?`, body: xs.length > 1 ? few(xs.map((k) => `${k.title}, ${dueOf(k)}`), 6) : `Việc này ${dueOf(xs[0])}. Xóa là mất cả hạn nộp.`, ok: "Xóa", no: "Giữ lại", danger: true, run: async () => { await all(xs.map((k) => del("tasks", k.id))); return done(xs.length > 1 ? `Đã xóa ${xs.length} việc.` : `Đã xóa việc ${Q(xs[0].title)}.`, { to: "tasks", undo: () => all(xs.map((k) => put("tasks", k))) }); } } };
  },

  // ---- Lịch ----
  async event_add(v) {
    const c = v.course && course(v.course.id), t = today(), sem = semester(), long = !sem || longTerm(sem), title = v.title || (v.kind === "exam" && c ? `Kiểm tra ${c.name}` : c?.name) || (v.kind.startsWith("busy") ? "Bận" : ""); if (!title) return no("thiếu tên của lịch này"); if (!v.date && !v.days) return no("thiếu ngày, hoặc các thứ lặp lại trong tuần"); if (v.start === v.end) return no("giờ kết thúc phải khác giờ bắt đầu"); if (v.kind === "exam" && !v.date) return no("thiếu ngày kiểm tra");
    const d = { id: uid(), kind: v.kind, title, courseId: c?.id || null, room: v.room || "", teacher: v.teacher || c?.teacher || "", note: v.note || "", start: v.start, end: v.end, wage: v.kind === "work" ? v.wage ?? null : null, source: "manual", ...(v.kind === "exam" ? { mid: false, noTime: false, chapterIds: [] } : {}), ...(v.date ? { date: v.date } : { rule: { days: [...v.days].sort(), from: v.from || (v.kind === "class" && !long && sem.start ? sem.start : t), to: v.to || (!long && sem.end > t ? sem.end : addDays(t, 105)), every: v.every || 1 }, skip: [], moves: {} }) }; if (d.rule && d.rule.to < d.rule.from) return no("ngày kết thúc phải sau ngày bắt đầu");
    if (events().some((e) => e.kind === d.kind && norm(e.title) === norm(title) && e.start === d.start && e.end === d.end && (d.date ? e.date === d.date : JSON.stringify(e.rule?.days) === JSON.stringify(d.rule.days) && !(e.rule.to < t)))) return done(`Lịch ${Q(title)} ${ruleText(d)} đã có sẵn.`, { to: "timetable" });
    await put("timetables", d); return done(`Đã thêm lịch ${Q(title)}, ${KINDS[d.kind].label.toLowerCase()}, ${ruleText(d)}${d.room ? `, ${d.room}` : ""}.${overOther(d)}`, { to: "timetable", undo: () => del("timetables", d.id), next: () => clashAsk(d) });
  },
  async event_set({ event: { id }, ...v }) {
    const e = get("timetables", id), x = { ...pickIn(v, ["title", "room", "teacher", "note", "wage"]) }; if (e.rule ? v.date : v.days || v.from || v.to) return no(e.rule ? "lịch này lặp hằng tuần. Nói rõ dời buổi ngày nào sang ngày nào, hoặc đổi sang thứ mấy" : "lịch này chỉ có một lần, không có thứ lặp lại");
    if (v.start || v.end) { const len = (toMin(e.end) - toMin(e.start) + 1440) % 1440 || 60; x.start = v.start || e.start; x.end = v.end || hm((toMin(x.start) + len) % 1440); if (x.start === x.end) return no("giờ kết thúc phải khác giờ bắt đầu"); if (e.noTime) x.noTime = false; } if (v.date) x.date = v.date; if (v.days || v.from || v.to) x.rule = { ...e.rule, ...(v.days ? { days: [...v.days].sort() } : {}), ...(v.from ? { from: v.from } : {}), ...(v.to ? { to: v.to } : {}) };
    const n = { ...e, ...x }; if (JSON.stringify(n) === JSON.stringify(e)) return done(`Lịch ${Q(e.title)} đã đúng như vậy, không có gì để đổi.`, { to: "timetable" }); const rows = [x.title && ["Tên", e.title, n.title], ruleText(e) !== ruleText(n) && ["Thời gian", ruleText(e), ruleText(n)], ...[["room", "Phòng"], ["teacher", "Giảng viên"]].filter(([f]) => f in x).map(([f, l]) => [l, e[f] || "trống", n[f]])].filter(Boolean);
    return guard(KINDS[e.kind]?.official, { t: `Sửa ${e.rule ? "cả chuỗi lịch" : "lịch"} ${Q(e.title)}?`, rows, ok: "Sửa lịch", no: "Giữ nguyên" }, async () => { await put("timetables", n); return done(`Đã sửa lịch ${Q(n.title)}: ${ruleText(n)}${n.room ? `, ${n.room}` : ""}.${overOther(n)}`, { to: "timetable", undo: () => put("timetables", e), next: () => clashAsk(n) }); });
  },
  async event_skip({ event: { id }, date }) {
    const e = get("timetables", id), o = occurrences([e], date, date)[0]; if (!o) return no(`${Q(e.title)} không có buổi nào ${day(date)}`); if (!e.rule) return RUN.event_del({ event: { id } });
    await put("timetables", { ...e, skip: [...(e.skip || []), o.orig], moves: Object.fromEntries(Object.entries(e.moves || {}).filter(([k]) => k !== o.orig)) }); return done(`Đã bỏ riêng buổi ${Q(e.title)} ${day(date)}. Các tuần khác giữ nguyên.`, { to: "timetable", undo: () => put("timetables", e) });
  },
  async event_move({ event: { id }, date, to_date, start, end }) {
    const e = get("timetables", id), o = occurrences([e], date, date)[0]; if (!o) return no(`${Q(e.title)} không có buổi nào ${day(date)}`); const s = start || hm(o.start), z = end || hm(Math.min(1439, toMin(s) + o.end - o.start)), n = e.rule ? { ...e, moves: { ...(e.moves || {}), [o.orig]: { date: to_date, start: s, end: z } } } : { ...e, date: to_date, start: s, end: z, ...(e.noTime ? { noTime: !start } : {}) };
    return guard(e.kind === "exam", { t: `Dời lịch thi ${Q(e.title)}?`, rows: [["Thời gian", `${day(date)}, ${hm(o.start)}`, `${day(to_date)}, ${s}`]], ok: "Dời lịch thi", no: "Giữ nguyên" }, async () => { await put("timetables", n); return done(`Đã dời ${e.rule ? "riêng buổi" : "lịch"} ${Q(e.title)} từ ${day(date)} sang ${day(to_date)}, ${span(s, z)}.${overOther(n)}`, { to: "timetable", undo: () => put("timetables", e), next: () => clashAsk(n) }); });
  },
  async event_del({ event: { id } }) { const e = get("timetables", id); return { ask: { t: e.rule ? `Xóa cả chuỗi lịch ${Q(e.title)}?` : `Xóa lịch ${Q(e.title)}?`, body: `${ruleText(e)}.`, ok: "Xóa", no: "Giữ lại", danger: true, run: async () => { await del("timetables", id); return done(`Đã xóa lịch ${Q(e.title)}.`, { to: "timetable", undo: () => put("timetables", e) }); } } }; },
  async exam_set({ course: { id }, which, date, time, room, minutes }) {
    const c = course(id), m = midInfo(id), fin = which === "final", was = fin ? { date: c.examDate || "", time: c.examTime || "", room: c.examRoom || "", minutes: c.examMinutes || 90 } : pick(m, ["date", "time", "room", "minutes"]), n = { date, time: time ?? was.time, room: room ?? was.room, minutes: minutes ?? was.minutes }, name = fin ? "thi cuối kỳ" : "thi giữa kỳ", at = (x) => (x.date ? `${day(x.date)}, ${x.time || "chưa có giờ"}${x.room ? `, phòng ${x.room}` : ""}` : "chưa có");
    if (fin ? m.date && m.date >= date : c.examDate && date >= c.examDate) return no(fin ? `ngày thi cuối kỳ phải sau ngày thi giữa kỳ ${dmy(m.date)}` : `ngày thi giữa kỳ phải trước ngày thi cuối kỳ ${dmy(c.examDate)}`); if (JSON.stringify(n) === JSON.stringify(was)) return done(`Lịch ${name} môn ${c.name} đã là ${at(n)}.`, { to: "exams" });
    const links = settings().planId ? [["Lập lại lịch ôn theo ngày thi này", { act: "replan" }]] : [], run = async () => {
      if (fin) { const old = pick(c, ["examDate", "examTime", "examRoom", "examMinutes"]); await patch("courses", id, { examDate: date, examTime: n.time, examRoom: n.room, examMinutes: n.minutes }); return done(`Đã ghi ${name} môn ${c.name}: ${at(n)}.`, { to: "exams", links, undo: () => patch("courses", id, { ...old, examDate: old.examDate || "", examTime: old.examTime || "", examRoom: old.examRoom || "", examMinutes: old.examMinutes || 90 }) }); }
      await saveMid(c, { ...n, ch: m.ch }, m, c.name); const ev = midEvent(id); return done(`Đã ghi ${name} môn ${c.name}: ${at(n)}.`, { to: "exams", links, undo: () => all([m.ev ? put("timetables", m.ev) : ev && del("timetables", ev.id), m.task && patch("tasks", m.task.id, { due: m.task.due, dueTime: m.task.dueTime })]) });
    };
    return guard(was.date, { t: `Đổi lịch ${name} môn ${c.name}?`, rows: [["Lịch thi", at(was), at(n)]], ok: "Đổi lịch thi", no: "Giữ nguyên" }, run);
  },
  async busy({ items, title, note }) {
    const xs = items.map((i) => ({ date: i.date, start: toMin(i.start), end: toMin(i.end) || 1439 })), t = today(); if (xs.some((w) => w.end <= w.start)) return no("giờ kết thúc phải sau giờ bắt đầu. Bận qua đêm thì nói thành hai khoảng"); const ws = xs.filter((w) => w.date > t || (w.date === t && w.end > nowMin())); if (!ws.length) return no("khoảng thời gian này đã qua");
    const label = title || "Bận", r = proposeMoves({ busy: ws }), whole = (w) => w.start === 0 && w.end >= 1438, same = ws.every((w) => w.start === ws[0].start && w.end === ws[0].end), ds = ws.map((w) => w.date), when = `${ds.length > 3 ? `${ds.length} ngày, từ ${day(ds[0])} đến ${day(ds.at(-1))}` : ds.map(day).join("; ")}${same ? (whole(ws[0]) ? ", cả ngày" : `, ${hm(ws[0].start)}–${hm(ws[0].end)}`) : ""}`, tail = note ? ` ${note}` : "";
    const gym = ws.flatMap((w) => occs(w.date, w.date).filter((o) => o.kind === "fit" && o.start < w.end && w.start < o.end && !workouts().some((k) => k.key === o.ev.fit)))[0], links = gym ? [["Dời buổi tập rơi vào giờ này", () => import("./fitform.js").then((m) => openModal(m.MoveFit, { orig: gym.ev.fit }))]] : [];
    if (!r.hit.length) { const undo = await applyMoves(r, ws, label); return done(`Đã ghi ${busyName(label)} ${when}. Không buổi tự học nào bị ảnh hưởng.${tail}`, { to: "timetable", undo, links }); }
    return { ask: movesAsk(`${label} ${when}. Dời ${r.hit.length} buổi tự học bị trùng?`, r, { busy: ws, label, note, links }) };
  },
  async catch_up({ dates }) {
    const t = today(), ds = dates || range(addDays(t, -14), t), miss = active().filter((s) => s.status === "planned" && ds.includes(s.date) && (s.date < t || s.end < nowMin())), fresh = undone(ds).flatMap(workSessions);
    if (!miss.length && !fresh.length) return done(dates ? `${Day(ds[0])} không có buổi học nào bị bỏ lỡ, cũng không có bài tập quá hạn nào chưa xong.` : "Không có buổi học nào bị bỏ lỡ.", { to: "plan" });
    return { ask: movesAsk(`Xếp học bù ${miss.length + fresh.length} buổi?`, proposeMoves({ ids: miss.map((s) => s.id), fresh }), { ok: "Xếp vào lịch" }) };
  },

  // ---- Tự học ----
  async ses_add({ course: { id }, topics = [], chapter, date, start, minutes }) {
    const c = course(id), over = courseOver(c), t = today(), pr = progress(id).t || {}, hs = chapters(id).filter((h) => h.topics.length); if (over) return no(`${over}, nên không xếp thêm buổi học`); if (!hs.length) return noTopic(c);
    let ids = topics.filter((x) => x.cid === id).map((x) => x.id); if (topics.length && !ids.length) return no(`chủ đề này không thuộc môn ${c.name}`); if (!ids.length && !chapter) { const nx = hs.flatMap((h) => h.topics).find((x) => pr[x.id]?.st !== 2) || hs.at(-1).topics.at(-1); ids = [nx.id]; }
    const len = minutes || (chapter && !ids.length ? 45 : Math.min(settings().plan.sessionLen, 60)), s = { id: uid(), courseId: id, rev: [], status: "planned", own: true, ...(ids.length ? { kind: "learn", chapterId: maps().topics.get(ids[0]).h.id, topicIds: ids, ...(ids.every((x) => pr[x]?.st === 2) ? { again: true } : {}) } : { kind: "review", chapterIds: [chapter.id], topicIds: [] }) };
    if (start && !date) date = toMin(start) > nowMin() ? t : addDays(t, 1); if (date < t || (date === t && start && toMin(start) < nowMin())) return no("giờ này đã qua");
    let x; if (date) { const { freeNear } = await import("./fitform.js"), a = start ? toMin(start) : freeNear([date], settings().plan.avail[dow(date)]?.[0]?.[0] ?? 1140, len); if (a == null) return no(`${day(date)} không còn khoảng trống ${dur(len)}`); if (a + len > 1439) return no("buổi này sẽ qua nửa đêm"); x = { ...s, date, start: a, end: a + len }; } else { const f = findSlot({ ...s, start: 0, end: len }); if (!f) return no("không còn khung trống trước ngày thi. Thêm giờ rảnh rồi lập lại lịch"); x = { ...f, own: true }; }
    return placeSes(x, null);
  },
  async ses_move({ session: { id }, date, start, end }) {
    const s = session(id), t = today(); if (!date && !start) return RUN.ses_shift({ sessions: [{ id }] }); if (s.status === "done") return no("buổi này đã học xong"); const len = end && start ? toMin(end) - toMin(start) : s.end - s.start, d = date || (s.date < t ? t : s.date); if (len < 15) return no("giờ kết thúc phải sau giờ bắt đầu ít nhất 15 phút");
    let a = start ? toMin(start) : s.start; if (!start && (clashAt(d, a, a + len, id) || (d === t && a < nowMin()))) { const { freeNear } = await import("./fitform.js"); a = freeNear([d], a, len) ?? a; } if (d < t || (d === t && a < nowMin())) return no("giờ này đã qua"); if (a + len > 1439) return no("buổi này sẽ qua nửa đêm");
    return placeSes({ ...s, date: d, start: a, end: a + len, status: "planned", own: true, moved: (s.moved || 0) + 1 }, s);
  },
  async ses_shift({ sessions: xs }) { const ids = xs.map((x) => x.id).filter((i) => session(i)?.status !== "done"); if (!ids.length) return no("buổi này đã học xong"); return { ask: movesAsk(ids.length > 1 ? `Dời ${ids.length} buổi học?` : `Dời buổi ${Q(titleOf(session(ids[0])))}?`, proposeMoves({ ids })) }; },
  async ses_done({ sessions: xs, minutes }) {
    const ss = xs.map((x) => session(x.id)).filter((s) => s && s.status !== "done"); if (!ss.length) return done("Buổi này đã ghi học xong từ trước.", { to: "plan" }); const out = []; for (const s of ss) out.push(await finishSession(s, { minutes, hold: true }));
    const k = get("tasks", out.find((o) => o?.last)?.last || ""); return done(`Đã ghi học xong ${ss.length > 1 ? `${ss.length} buổi: ${few(ss.map(titleOf))}` : `buổi ${Q(titleOf(ss[0]))}`}.`, { to: "plan", undo: () => all(out.map((o) => o?.undo())), next: k ? () => ({ t: `Việc ${Q(k.title)} xong hẳn chưa?`, ok: "Đã xong", no: "Chưa xong", soft: true, run: () => RUN.task_done({ tasks: [{ id: k.id, name: k.title }] }) }) : null });
  },
  async ses_del({ sessions: xs }) { const ss = xs.map((x) => session(x.id)).filter((s) => s && s.status !== "done"); if (!ss.length) return no("buổi đã học xong thì giữ lại trong lịch sử, không bỏ"); return { ask: { t: ss.length > 1 ? `Bỏ ${ss.length} buổi học?` : `Bỏ buổi ${Q(titleOf(ss[0]))}, ${day(ss[0].date)} ${hm(ss[0].start)}?`, body: `${ss.length > 1 ? `${few(ss.map((s) => `${titleOf(s)}, ${day(s.date)}`), 5)}. ` : ""}Nội dung chưa học vẫn còn trong môn, lần lập lại lịch sau sẽ xếp lại.`, ok: "Bỏ buổi", no: "Giữ lại", danger: true, run: async () => { await dropSessions(ss.map((s) => s.id)); return done(`Đã bỏ ${ss.length} buổi học.`, { to: "plan", undo: () => moveSessions(ss) }); } } }; },
  async replan(v) {
    const p = clone(settings().plan), W = [1, 2, 3, 4, 5, 6, 7], len = (d) => sum(p.avail[d] || [], ([a, b]) => b - a), day_ = {}; for (const f of v.free || []) { const a = toMin(f.from), b = toMin(f.to) || 1440; if (b - a < 30) return no("khung giờ rảnh phải dài ít nhất 30 phút, giờ kết thúc sau giờ bắt đầu"); for (const d of f.days) (day_[d] ||= []).push([a, b]); }
    for (const [d, w] of Object.entries(day_)) { p.avail[d] = w.sort((a, b) => a[0] - b[0]).slice(0, 3); p.maxDaily[d] = len(d); } for (const d of v.off || []) { p.avail[d] = []; p.maxDaily[d] = 0; } if (v.max != null) for (const d of W) p.maxDaily[d] = Math.min(v.max, len(d)); if (v.len) p.sessionLen = v.len; if (v.review) p.buffer = v.review; if (v.pace) p.pace = v.pace;
    const d = draftPlan({ cfg: p }), c = d.cmp, changed = JSON.stringify(p) !== JSON.stringify(settings().plan), keep = async () => { const was = settings().plan; await saveSettings({ plan: p }); return () => saveSettings({ plan: was }); };
    if (!d.p.sessions.length) { if (changed) return { ask: { t: "Lưu giờ rảnh mới?", body: "Với giờ rảnh này app chưa xếp được buổi học nào. Lịch đang dùng giữ nguyên.", ok: "Lưu giờ rảnh", no: "Giữ nguyên", run: async () => { const undo = await keep(); return done("Đã lưu giờ rảnh mới. Lịch đang dùng giữ nguyên.", { to: "plan", undo }); } } }; return no("chưa xếp được buổi nào. Cần ít nhất một môn có chủ đề hoặc một việc có hạn, và một khung giờ rảnh"); }
    if (c && !c.moved && !c.added && !c.gone.length) { const undo = changed ? await keep() : null; return done(`${changed ? "Đã lưu thiết lập. " : ""}Lịch đang dùng đã khớp với tiến độ, không cần đổi buổi nào.`, { to: "plan", ...(undo ? { undo } : {}) }); }
    return { ask: { t: c ? "Áp dụng lịch tự học mới?" : "Dùng lịch tự học này?", plan: d, sum: `${d.p.sessions.length} buổi, ${dur(d.p.minutes)}, đến ${dm(d.p.horizon)}.${c ? ` Giữ nguyên ${c.same} buổi, đổi giờ ${c.moved}, thêm ${c.added}, bỏ ${c.gone.length}.` : ""}${d.p.short.length ? ` Không đủ giờ trước hạn ở ${d.p.short.length} chỗ.` : ""}`, ok: "Áp dụng lịch mới", no: "Giữ lịch cũ", run: async () => { const undo = await applyPlan(d.p, p); return done(`Đã áp dụng lịch mới: ${d.p.sessions.length} buổi, ${dur(d.p.minutes)}, đến ${dm(d.p.horizon)}.`, { to: "plan", undo }); } } };
  },

  // ---- Học kỳ, môn, chủ đề ----
  async term_add({ name, start, end, now }) { if (start && end && end < start) return no("ngày kết thúc phải sau ngày bắt đầu"); if (longTerm({ start, end })) return no("học kỳ này dài hơn một năm, kiểm tra lại ngày"); const had = semesters().find((s) => norm(s.name) === norm(name)); if (had) return done(`Học kỳ ${Q(had.name)} đã có sẵn.`, { to: "courses" }); const id = uid(), was = profile().semesterId || "", cur = semester(); await put("semesters", { id, name, start: start || "", end: end || "", order: semesters().length + 1 }); if (now || !cur) await saveProfile({ semesterId: id }); await sortSems(); return done(`Đã thêm học kỳ ${Q(name)}${now || !cur ? ", đặt làm kỳ đang học" : ""}.`, { to: "courses", undo: async () => { await del("semesters", id); await saveProfile({ semesterId: was }); } }); },
  async term_use({ term: { id, name } }) { const was = profile().semesterId || ""; if (semester()?.id === id) return done(`Đang ở học kỳ ${Q(name)} rồi.`, { to: "courses" }); await saveProfile({ semesterId: id }); return done(`Đã chuyển sang học kỳ ${Q(name)}. Kế hoạch và lời nhắc theo kỳ này.`, { to: "courses", undo: () => saveProfile({ semesterId: was }) }); },
  async course_add(v) {
    const sem = semester(); if (!sem) return no("chưa có học kỳ nào. Cho mình biết tên học kỳ, ngày bắt đầu và kết thúc"); const had = courses().find((c) => norm(c.name) === norm(v.name)); if (had) return done(`Môn ${had.name} đã có trong học kỳ này.`, { to: `course-${had.id}` });
    const id = uid(); await put("courses", { id, name: v.name, code: v.code || "", credits: v.credits ?? 3, crGuess: v.credits == null, teacher: v.teacher || "", semesterId: sem.id, level: v.level || 3, difficulty: v.difficulty || 3, examDate: "", examTime: "", examRoom: "", examMinutes: 90, status: "active", noGpa: false, targetScore: v.target ?? null, passMin: null, comps: [], color: list("courses").length % 8, createdAt: Date.now() });
    return done(`Đã thêm môn ${v.name}, ${v.credits != null ? `${vn(v.credits)} tín chỉ` : "số tín chỉ tạm để 3, sửa lại nếu khác"}.`, { to: `course-${id}`, undo: () => del("courses", id) });
  },
  async course_set({ course: { id }, target, status, credits, ...v }) {
    const c = course(id), x = { ...v, ...(target != null ? { targetScore: target } : {}), ...(credits != null ? { credits, crGuess: false } : {}), ...(status ? { status } : {}) }; for (const f of Object.keys(x)) if ((x[f] ?? "") === (c[f] ?? "")) delete x[f]; const ks = Object.keys(x).filter((f) => f !== "crGuess"); if (!Object.keys(x).length) return done(`Môn ${c.name} đã đúng như vậy, không có gì để đổi.`, { to: `course-${id}` });
    const LV_ = ["", "mất gốc", "yếu", "trung bình", "khá", "giỏi"], DF = ["", "rất dễ", "dễ", "vừa", "khó", "rất khó"], W = { name: (y) => `tên ${Q(y)}`, code: (y) => `mã ${y}`, credits: (y) => `${vn(y)} tín chỉ`, teacher: (y) => `giảng viên ${y}`, level: (y) => `nền tảng ${LV_[y]}`, difficulty: (y) => `độ khó ${DF[y]}`, targetScore: (y) => `mục tiêu ${vn(y)}`, status: (y) => ({ active: "đang học", done: "đã học xong", withdrawn: "đã rút" })[y] };
    return guard(status === "withdrawn" && c.status !== "withdrawn", { t: `Rút môn ${c.name}?`, body: "Lịch lớp, việc và buổi học của môn sẽ ẩn và không nhắc nữa. Không xóa gì, đổi lại trạng thái là hiện lại.", ok: "Rút môn", no: "Giữ nguyên", danger: true }, async () => { const back = gpaBack(c.semesterId); await patch("courses", id, x); if (credits != null || status) await snapGpa(c.semesterId); return done(`Đã sửa môn ${x.name || c.name}: ${(ks.length ? ks : ["credits"]).map((f) => W[f](x[f] ?? c[f])).join(", ")}.`, { to: `course-${id}`, undo: () => all([patch("courses", id, pick(c, Object.keys(x))), back()]) }); });
  },
  async course_del({ course: { id } }) { const c = course(id); dropCourse(c, () => go("courses")); return info(`Xóa môn ${c.name} là mất hẳn chủ đề, tiến độ, thẻ nhớ và điểm, nên app cần bạn gõ XÓA ở khung vừa mở.`); },
  async topic_add({ course: { id }, chapter, titles }) {
    const c = course(id), hs = chapters(id), m = chapter?.match(/^(?:chương|chuong|chapter)?\s*(\d+)\s*[:.\-–]?\s*(.*)$/iu), h = chapter ? (m && hs.find((y) => y.no === +m[1])) || match(chapter, hs.map((y) => ({ name: y.title, h: y })), 0.8).hit?.h : hs.at(-1), had = new Set((h?.topics || []).map((y) => norm(y.title))), ts = titles.filter((y) => !had.has(norm(y))).map((title) => ({ id: "t" + uid().slice(1, 8), title, min: 60, pri: 2, src: [], con: [], fml: [], ex: [], pre: [] })), ids = new Set(ts.map((y) => y.id));
    if (!ts.length) return done(`Các chủ đề này đã có trong chương ${h.no}.`, { to: `course-${id}` }); if (h) { await editTopics(h.id, (xs) => [...xs.filter((y) => !ids.has(y.id)), ...ts]); return done(`Đã thêm ${ts.length} chủ đề vào chương ${h.no} môn ${c.name}: ${few(ts.map((y) => y.title))}.`, { to: `course-${id}`, undo: () => editTopics(h.id, (xs) => xs.filter((y) => !ids.has(y.id))) }); }
    const n = { id: uid(), courseId: id, no: m ? +m[1] : (hs.at(-1)?.no || 0) + 1, title: (m ? m[2] : chapter) || "Nội dung chính", topics: ts }; await put("course_topics", n); return done(`Đã tạo chương ${n.no} ${Q(n.title)} môn ${c.name} với ${ts.length} chủ đề.`, { to: `course-${id}`, undo: () => del("course_topics", n.id) });
  },
  async topic_set({ topics = [], chapters: hs = [], state }) {
    const M = maps(), ids = [...new Set([...topics.map((x) => x.id), ...hs.flatMap((h) => M.chapters.get(h.id)?.topics.map((x) => x.id) || [])])]; if (!ids.length) return no("thiếu chủ đề"); const st = { new: 0, doing: 1, done: 2 }[state], old = ids.map((i) => [M.topics.get(i).h.courseId, i, clone(progress(M.topics.get(i).h.courseId).t?.[i] || {})]);
    await all(old.map(([c, i]) => setTopic(c, i, (x) => ({ ...x, st, last: today(), ...(st === 2 ? { m: x.m ?? 60 } : {}) })))); return done(`Đã ghi ${LV[st]}: ${few(ids.map((i) => M.topics.get(i).t.title))}.`, { to: `course-${old[0][0]}`, undo: () => all(old.map(([c, i, o]) => setTopic(c, i, () => o))) });
  },
  async note_add({ title, body, course: c, topic: tp }) { const cid = tp?.cid || c?.id; if (!cid) return no("ghi chú phải gắn với một môn. Nói thêm là môn nào, hoặc bảo mình ghi thành việc cần làm"); const n = { id: uid(), title: title || cut(body.split("\n")[0].replace(/[#*$]/g, ""), 60), body, star: false, courseId: cid, topicId: tp?.id || "", docId: "", at: Date.now() }; await put("notes", n); return done(`Đã lưu ghi chú ${Q(n.title)} vào môn ${course(cid).name}.`, { to: `course-${cid}-notes`, undo: () => del("notes", n.id) }); },
  async absent({ course: { id }, date, start, kind = "absent" }) {
    const c = course(id), o = classesOf(id).filter((x) => x.date === date).find((x) => !start || x.start === toMin(start)); if (date > today()) return no("buổi này chưa diễn ra, hôm đó báo lại thì ghi được"); if (!o) return no(`môn ${c.name} không có buổi học nào trong thời khóa biểu ${day(date)}`);
    const was = attAt(o)?.kind || null; await markAtt(id, o, kind === "present" ? null : kind); const a = attOf(id); return done(`Đã ghi ${kind === "present" ? "có mặt" : ATT[kind].toLowerCase()} buổi ${c.name} ${day(date)}.${a.left != null ? (a.state === "over" ? " Đã vượt mức vắng cho phép, hỏi giảng viên về điều kiện dự thi." : ` Còn được vắng ${a.left} buổi.`) : ""}`, { to: `course-${id}-info`, undo: () => markAtt(id, o, was) });
  },

  // ---- Điểm ----
  async score({ course: { id }, part, score }) {
    const sc = scheme(), c = course(id); if (!sc) return { ...no("chưa chọn quy chế điểm của trường"), links: [["Chọn quy chế điểm", { act: "open", to: "scheme" }]] }; const old = pick(c, ["comps", "final", "letter"]), back = gpaBack(c.semesterId), save = async (x, t) => { await patch("courses", id, x); await snapGpa(c.semesterId); return done(t, { to: "grades", undo: () => all([patch("courses", id, { ...old, comps: old.comps || [] }), back()]) }); };
    if (!part || /^(?:tong ket|tong|ca mon|diem tong ket|trung binh mon|hoc phan)$/.test(norm(part).trim())) { const r = readCell("s", vn(score), sc); if (r.err) return no(r.err.toLowerCase().replace(/\.$/, "")); return save(r.v, `Đã ghi điểm tổng kết môn ${c.name}: ${r.v.letter || vn(r.v.final)}.`); }
    const cs = c.comps || [], k = match(part, cs.map((y) => ({ name: y.name, k: y })), 0.5).hit?.k || cs.find((y) => compKind(y.name) && compKind(y.name) === compKind(part)), v = numIn(score); if (!cs.length) return no(`môn ${c.name} chưa khai cột điểm. Cho mình biết tỉ lệ từng cột, ví dụ: quá trình 20, giữa kỳ 30, cuối kỳ 50`); if (!k) return no(`môn ${c.name} không có cột “${part}”. Đang có: ${cs.map((y) => y.name).join(", ")}`); if (!(v >= 0 && v <= 10)) return no("điểm phải từ 0 đến 10");
    const next = cs.map((y) => (y.id === k.id ? { ...y, score: v } : y)), n = { ...c, comps: next }, r = courseResult(n, sc), g = c.targetScore, q = !r.complete && g ? needed(n, sc, g) : null;
    return save({ comps: next }, `Đã ghi ${k.name} môn ${c.name}: ${vn(v)}${k.score != null && k.score !== v ? `, trước là ${vn(k.score)}` : ""}.${r.complete ? ` Tổng kết ${totalText(r)}${r.letter && r.total != null ? `, điểm ${r.letter}` : ""}.` : q?.state === "need" ? ` Cần từ ${num(q.score)} ở phần còn lại để đạt mục tiêu ${vn(g)}.` : q?.state === "impossible" ? ` Không còn đạt được mục tiêu ${vn(g)}, cao nhất là ${num(q.best)}.` : q?.state === "safe" ? ` Đã chắc đạt mục tiêu ${vn(g)}.` : ""}`);
  },
  async weights({ course: { id }, items }) {
    const c = course(id), old = c.comps || [], w = sum(items, (i) => i.w), next = items.map((i) => { const k = old.find((y) => norm(y.name) === norm(i.name)); return { id: k?.id || uid(), name: i.name, w: i.w, score: k?.score ?? null }; }), lost = old.filter((y) => y.score != null && !next.some((n) => n.id === y.id)); if (items.some((i) => !(i.w > 0))) return no("trọng số phải lớn hơn 0");
    return guard(lost.length, { t: `Thay các cột điểm môn ${c.name}?`, body: `Điểm của cột ${lost.map((y) => `${y.name} (${vn(y.score)})`).join(", ")} sẽ mất vì cột này không còn.`, ok: "Thay cột điểm", no: "Giữ nguyên", danger: true }, async () => { const back = gpaBack(c.semesterId); await patch("courses", id, { comps: next }); await snapGpa(c.semesterId); return done(`Đã khai cột điểm môn ${c.name}: ${next.map((k) => `${k.name} ${n1(k.w)}%`).join(", ")}.${Math.abs(w - 100) > 0.01 ? ` Tổng mới ${n1(w)}%, cần đủ 100% mới tính được điểm tổng kết.` : ""}`, { to: "grades", undo: () => all([patch("courses", id, { comps: old }), back()]) }); });
  },
  async goal(v) { const x = { ...(v.gpa != null ? { targetGpa: v.gpa } : {}), ...(v.grad != null ? { targetGrad: v.grad } : {}), ...(v.credits ? { gradCredits: v.credits } : {}), ...(v.week_hours != null ? { weekGoal: Math.round(v.week_hours * 60) || null } : {}), ...(v.sleep_hours ? { sleepGoal: Math.round(v.sleep_hours * 60) } : {}) }; if (!Object.keys(x).length) return no("thiếu mục tiêu cần đặt"); const old = pick(settings(), Object.keys(x)); await saveSettings(x); return done(`Đã đặt mục tiêu: ${[v.gpa != null && `GPA học kỳ ${num(v.gpa, 2)}`, v.grad != null && `GPA tốt nghiệp ${num(v.grad, 2)}`, v.credits && `${v.credits} tín chỉ tốt nghiệp`, v.week_hours != null && `học ${vn(v.week_hours)} giờ mỗi tuần`, v.sleep_hours && `ngủ ${vn(v.sleep_hours)} giờ mỗi đêm`].filter(Boolean).join(", ")}.`, { to: v.week_hours != null ? "stats" : v.sleep_hours ? "life-sleep" : "grades-goal", undo: () => saveSettings(old) }); },

  // ---- Học và luyện ----
  async timer({ do: d, minutes, course: c, session: s0 }) {
    const T = TM.T; if (d === "stop") { if (!T.on && T.left == null && !T.acc) return done("Đồng hồ đang không chạy."); const m = TM.stop(); return done(`Đã dừng đồng hồ${m ? `, ghi ${dur(m)} tập trung` : ""}.`); } if (d === "pause") { if (!T.on) return done("Đồng hồ đang không chạy."); TM.pause(); return done("Đã tạm dừng đồng hồ."); }
    const t = today(), m = nowMin(), s = s0 ? session(s0.id) : active().find((y) => y.status === "planned" && y.date === t && y.start - 15 <= m && m < y.end && (!c || y.courseId === c.id)), cid = s?.courseId || c?.id || null, ctx = s ? { sessionId: s.id, courseId: s.courseId, topicId: s.topicIds?.[0] || null } : cid ? { courseId: cid } : null, len = minutes || settings().pomo.work;
    if (T.on && !minutes && JSON.stringify(ctx || T.ctx) === JSON.stringify(T.ctx)) return done(`Đồng hồ đang chạy, còn ${Math.ceil(TM.leftMs() / 60000)} phút.`); TM.start(ctx, minutes || (ctx ? 0 : len)); return done(`Bắt đầu tập trung ${dur(len)}${s ? `, buổi ${Q(titleOf(s), 50)}` : cid ? `, môn ${course(cid).name}` : ""}.`, { to: s ? `session-${s.id}` : undefined });
  },
  async study_log({ minutes, course: c, date, note }) { const d = date || today(), had = sum(logs().filter((l) => l.date === d), (l) => l.min); if (d > today()) return no("chỉ ghi được giờ đã học"); if (had + minutes > 1440) return no(`ngày này đã ghi ${dur(had)}, cộng thêm thì quá 24 giờ`); const id = uid(); await logStudy({ id, courseId: c?.id || null, date: d, min: minutes, note: note || "", kind: "self", at: null }); return done(`Đã ghi học ${dur(minutes)}${c ? ` môn ${c.name}` : ""}, ${day(d)}. Tuần này học ${dur(week().realMin)}.`, { to: "stats", undo: () => dropLog(id) }); },
  async teach({ course: { id }, topic: tp, q }, x) { const c = course(id), t = tp && maps().topics.get(tp.id)?.t; x.step("Đang tìm trong tài liệu và soạn câu trả lời…"); const r = await tutor({ course: c, topic: t, mode: "explain", turns: [{ role: "user", content: q }], onText: x.live, signal: x.signal }); return info(r.text, { cut: r.cut, to: `course-${id}-tutor`, note: r.sources ? "" : "Môn này chưa có đoạn tài liệu nào khớp, nên đây là kiến thức chung, không phải từ giáo trình của bạn." }); },
  async quiz_make({ course: { id }, topics, chapters: hs, n = 10, types = ["mcq"], level = 2, minutes }, x) {
    const c = course(id), pool = chapters(id).flatMap((h) => h.topics.map((t) => t.id)); if (!pool.length) return noTopic(c); const want = new Set([...(topics || []).map((t) => t.id), ...(hs || []).flatMap((h) => maps().chapters.get(h.id)?.topics.map((t) => t.id) || [])]), ids = want.size ? pool.filter((t) => want.has(t)) : pool; if (!ids.length) return no(`các chủ đề này không thuộc môn ${c.name}`);
    const P = await import("./pages/practice.js"), title = P.examTitle(c, ids), r = await P.buildExam({ c, topicIds: ids, n, types, level, minutes: minutes ?? Math.max(5, Math.round(n * 1.5)), title, avoid: await P.asked(id), onStep: (t, p) => x.step(`Đang soạn đề, ${Math.round(p * 100)}%. ${t}`), signal: x.signal });
    return { ...(await x.go(`exam-${r.id}`, "")), t: `Đã tạo đề ${Q(title)}, ${n - r.short} câu${r.short ? ` trên ${n} câu yêu cầu` : ""}.`, to: `exam-${r.id}`, undo: () => all([del("exams", r.id), store("questions", r.id, null)]) };
  },
  async cards_make({ topic: tp, n = 10 }, x) { const c = course(tp.cid), t = maps().topics.get(tp.id).t; x.step(`Đang tạo ${n} thẻ nhớ…`); const { genCards } = await import("./learn.js"), r = await genCards(c, t, n, x.signal); return done(`Đã tạo ${r.n} thẻ nhớ cho ${Q(t.title)}.`, { to: `course-${c.id}-cards`, undo: () => del("flashcards", r.id) }); },
  async card_add({ course: { id }, q, a }) { const c = course(id), card = { id: uid(), q, a, src: null, s: null }, d = list("flashcards").find((y) => y.courseId === id && y.title === "Thẻ tự tạo"), did = d?.id || uid(); if (d) await mutate("flashcards", did, (y) => (y ? { ...y, cards: [...y.cards, card] } : undefined)); else await put("flashcards", { id: did, courseId: id, topicId: null, title: "Thẻ tự tạo", at: Date.now(), cards: [card] }); return done(`Đã thêm thẻ nhớ ${Q(q)} môn ${c.name}.`, { to: `course-${id}-cards`, undo: () => (d ? mutate("flashcards", did, (y) => (y ? { ...y, cards: y.cards.filter((k) => k.id !== card.id) } : undefined)) : del("flashcards", did)) }); },
  async lesson_make({ topic: tp }, x) {
    const c = course(tp.cid), { t, h } = maps().topics.get(tp.id), key = `${c.id}-${t.id}`, had = await load("lessons", key).catch(() => null); if (had?.md) return { ...(await x.go(`topic-${c.id}-${t.id}`, "")), t: `Chủ đề ${Q(t.title)} đã có bài giảng, mình mở ra rồi.`, to: `topic-${c.id}-${t.id}` };
    x.step("Đang soạn bài giảng…"); const r = await lesson({ course: c, topic: t, chapter: h, signal: x.signal }); await store("lessons", key, { ...r, at: Date.now(), courseId: c.id }); if (!progress(c.id).t?.[t.id]?.st) await setTopic(c.id, t.id, (p) => ({ ...p, st: 1, last: today() }));
    return { ...(await x.go(`topic-${c.id}-${t.id}`, "")), t: `Đã soạn bài giảng ${Q(t.title)}.`, to: `topic-${c.id}-${t.id}` };
  },
  async oral({ course: c, topics = [], cards, title, n = 5, level = 2, lang = "vi" }, x) { x.step(cards ? "Đang lấy thẻ nhớ…" : `Đang soạn ${n} câu hỏi…`); const { begin } = await import("./pages/oral.js"), r = await begin({ courseId: topics[0]?.cid || c?.id || null, topicIds: topics.map((t) => t.id), cards: !!cards, title: title || "", n, level, lang, signal: x.signal }); if (r.err) return no(r.err); if (r.kept) return done("Giữ buổi hỏi đang dở, chưa bắt đầu buổi mới.", { to: "oral-go" }); x.leave(); return done(`Bắt đầu hỏi miệng: ${r.title}, ${r.n} câu.`, { to: "oral-go", nav: true }); },

  // ---- Đời sống ----
  async money({ type, amount, cat, date, note }) {
    const { OUT, IN } = await import("./pages/life.js"), ks = type === "out" ? OUT : IN, d = date || today(), x = { id: uid(), type, amount, cat: ks.find((k) => norm(k) === norm(cat || "")) || ks.find((k) => k === catOf(type, note || "")) || "Khác", date: d, note: note || "" }, k = monthKey(d); await mutate("transactions", k, (m) => ({ items: [...(m?.items || []).filter((i) => i.id !== x.id), x] }));
    const o = sum(monthOut(k).filter((i) => i.type === "out"), (i) => i.amount), bg = settings().budget, cap = bg?.cats?.[x.cat], used = sum(monthOut(k).filter((i) => i.type === "out" && i.cat === x.cat), (i) => i.amount);
    return done(`Đã ghi ${type === "out" ? "chi" : "thu"} ${money(amount)}, mục ${x.cat}${x.note ? `, ${Q(x.note)}` : ""}${d === today() ? "" : `, ${day(d)}`}.${type === "out" ? ` Tháng ${+k.slice(5)} đã chi ${money(o)}${bg?.total ? `, ${pct(o, bg.total)}% ngân sách` : ""}.${cap && used > cap ? ` ${x.cat} vượt ngân sách ${money(used - cap)}.` : ""}` : ""}`, { to: "life", priv: true, undo: () => mutate("transactions", k, (m) => ({ items: (m?.items || []).filter((i) => i.id !== x.id) })) });
  },
  async budget({ total, cats }) { if (!total && !cats) return no("thiếu số tiền"); const { OUT } = await import("./pages/life.js"), was = settings().budget || null, cs = {}; for (const c of cats || []) { const k = OUT.find((y) => norm(y) === norm(c.cat)) || match(c.cat, OUT.map((name) => ({ name })), 0.5).hit?.name; if (!k) return no(`không có mục chi “${c.cat}”. Các mục: ${OUT.join("; ")}`); cs[k] = c.amount; } const b = { total: total || was?.total || null, cats: { ...(was?.cats || {}), ...cs } }; await saveSettings({ budget: b }); return done(`Đã đặt ngân sách mỗi tháng: ${[total && `tổng ${money(total)}`, ...Object.entries(cs).map(([k, v]) => `${k} ${money(v)}`)].filter(Boolean).join(", ")}.`, { to: "life", priv: true, undo: () => saveSettings({ budget: was }) }); },
  async sleep({ bed, wake, date }) { const d = date || today(), k = monthKey(d), was = get("sleep", k)?.days?.[d] || null, v = (toMin(wake) - toMin(bed) + 1440) % 1440 || 1440; await mutate("sleep", k, (m) => ({ days: { ...(m?.days || {}), [d]: { bed, wake } } })); return done(`Đã ghi giấc ngủ: ${bed} đến ${wake}, ngủ ${dur(v)}.`, { to: "life-sleep", priv: true, undo: () => mutate("sleep", k, (m) => { const days = { ...(m?.days || {}) }; if (was) days[d] = was; else delete days[d]; return { days }; }) }); },
  async activity(v) { const x = { id: uid(), name: v.name, role: v.role || "", date: v.date || "", hours: v.hours ?? null, points: v.points ?? null, status: v.done ?? (v.date && v.date <= today()) ? "done" : "plan", note: "" }; await put("activities", x); return done(`Đã thêm hoạt động ${Q(x.name)}${x.date ? `, ${day(x.date)}` : ""}, ${x.status === "done" ? "đã tham gia" : "sắp tham gia"}.`, { to: "life-acts", undo: () => del("activities", x.id) }); },
  async journal({ date, ...v }) { if (!Object.keys(v).length) return no("thiếu nội dung nhật ký"); const d = date || today(), old = [...list("journal")].filter((y) => y.date === d).at(-1), x = { learned: "", stuck: "", next: "", ...(old || { id: uid(), date: d }) }; for (const [k, s] of Object.entries(v)) x[k] = x[k] ? `${x[k]}\n${s}` : s; await put("journal", x); return done(`Đã viết nhật ký ${day(d)}.`, { to: "life-journal", priv: true, undo: () => (old ? put("journal", old) : del("journal", x.id)) }); },

  // ---- Thể dục ----
  async body({ kg, waist, date }) { if (!kg && !waist) return no("thiếu số đo"); const d = date || today(), old = metrics().find((m) => m.date === d) || null, prev = metrics().filter((m) => m.date < d && m.kg).at(-1), x = { ...(old || {}), id: d, date: d, ...(kg ? { kg } : {}), ...(waist ? { waist } : {}) }; if (d > today()) return no("chỉ ghi được số đo của ngày đã qua"); await putIn("body_metrics", x); const g = kg && prev ? +(kg - prev.kg).toFixed(2) : 0; return done(`Đã ghi ${[kg && `cân nặng ${vn(kg)} kg`, waist && `vòng bụng ${vn(waist)} cm`].filter(Boolean).join(", ")}, ${day(d)}.${g ? ` ${g > 0 ? "Tăng" : "Giảm"} ${vn(Math.abs(g))} kg so với ${dm(prev.date)}.` : ""}`, { to: "fit-body", priv: true, undo: () => (old ? putIn("body_metrics", old) : dropIn("body_metrics", x)) }); },
  async fit_start(_, x) { const e = noFit(); if (e) return fitCfg() ? e : { ...e, links: [["Nhập thông số tập", { act: "open", to: "fit-form" }]] }; if (fitNow().gate === "stop") return no("app chưa xếp bài tập vì bạn có dấu hiệu cần đi khám trước"); const t = today(), o = fitAt(t), nx = occs(t, addDays(t, 13)).find((y) => y.kind === "fit" && y.date > t); if (!o) return no(`hôm nay là ngày nghỉ${nx ? `, buổi kế ${day(nx.date)}. Muốn tập hôm nay thì bảo mình dời buổi đó sang hôm nay` : ""}`); if (workouts().some((w) => w.key === o.ev.fit)) return done("Hôm nay đã tập xong rồi.", { to: "fit" }); const { startWork } = await import("./workout.js"); await startWork(fitOn(o.ev.fit)); x.leave(); return done(`Vào buổi tập ${fitOn(o.ev.fit).name}.`, { to: "fit-go", nav: true }); },
  async fit_move({ date, to_date, start }) { const e = noFit(); if (e) return e; const t = today(), o = fitAt(date); if (!o) return no(`không có buổi tập nào ${day(date)}`); if (to_date < t) return no("ngày mới đã qua"); const key = o.ev.fit, c = fitCfg(), was = keepFit(c), s = start || hm(o.start), back = to_date === key && s === fitStart(c, key), { fresh } = await import("./fitform.js"); await saveFit((d) => { const m = { ...(d.moves || {}) }; delete m[key]; return { skip: (d.skip || []).filter((y) => y !== key), moves: back ? m : fresh({ ...m, [key]: { date: to_date, start: s } }) }; }); return done(`Đã dời buổi tập ${fitOn(key).name} sang ${day(to_date)}, ${s}.`, { to: "fit", undo: () => saveFit(was) }); },
  async fit_skip({ date }) { const e = noFit(); if (e) return e; const o = fitAt(date); if (!o) return no(`không có buổi tập nào ${day(date)}`); const key = o.ev.fit, was = keepFit(fitCfg()); await saveFit((d) => { const m = { ...(d.moves || {}) }; delete m[key]; return { skip: [...new Set([...(d.skip || []), key])].filter((y) => y >= addDays(today(), -60)), moves: m }; }); return done(`Đã cho nghỉ buổi tập ${day(date)}.`, { to: "fit", undo: () => saveFit(was) }); },
  async fit_done({ date, minutes, rpe }) {
    const e = noFit(); if (e) return e; const d = date || today(), o = fitAt(d); if (!o) return no(`không có buổi tập nào ${day(d)}. Môn khác thì nói tên môn và số phút`); if (d > today()) return no("buổi này chưa diễn ra"); if (workouts().some((w) => w.key === o.ev.fit)) return done("Buổi này đã ghi rồi.", { to: "fit" }); if (!rpe) return no("cho mình biết buổi tập thấy thế nào: dễ, vừa, nặng hay quá sức");
    const s = fitOn(o.ev.fit), run = s.blocks.find((b) => b.id === "cardio"), x = { id: uid(), at: nowMin(), key: o.ev.fit, name: s.name, kind: s.kind, code: s.code, src: "plan", date: d, min: minutes || s.min, rpe, note: "", cardio: run ? worth(run.segs) : 0, ex: s.blocks.filter((b) => ["main", "core"].includes(b.id)).flatMap((b) => b.items).map((i) => ({ id: i.id, slot: i.slot, goal: i.goal, plan: i.sets, kg: EX[i.id].w ? i.kg ?? null : null, sets: Array(i.sets).fill(i.goal) })) }; await putIn("workouts", x); return done(`Đã ghi buổi tập ${s.name}, ${dur(x.min)}, mức ${RPE[rpe].toLowerCase()}.`, { to: "fit", undo: () => dropIn("workouts", x) });
  },
  async sport({ name, minutes, hard = false, date }) { const d = date || today(); if (d > today()) return no("chỉ ghi được buổi đã tập"); const x = { id: uid(), at: nowMin(), key: "", kind: "own", code: "", src: "own", ex: [], date: d, name: name[0].toUpperCase() + name.slice(1), min: minutes, hard, rpe: hard ? 3 : 2, note: "", cardio: minutes * (hard ? 2 : 1) }; await putIn("workouts", x); return done(`Đã ghi ${x.name}, ${dur(minutes)}, ${day(d)}.`, { to: "fit", undo: () => dropIn("workouts", x) }); },
  async fit_on({ on }) { if (!fitCfg()) return { ...no("chưa có lịch tập"), links: [["Nhập thông số tập", { act: "open", to: "fit-form" }]] }; const was = fitCfg().off ? true : null; await saveFit({ off: !on }); return done(on ? "Đã bật lịch tập." : "Đã tắt lịch tập. Nhật ký và số đo vẫn còn.", { to: "fit", undo: () => saveFit({ off: was }) }); },

  // ---- Cài đặt ----
  async settings({ theme, focus, rest, ai, ...who }) {
    const P = await import("./pages/prefs.js"), s = settings(), out = [], back = []; if (theme) { const was = P.mode(); P.setMode(theme); out.push({ light: "giao diện sáng", dark: "giao diện tối", auto: "giao diện theo hệ thống" }[theme]); back.push(() => P.setMode(was)); }
    if (focus || rest) { await saveSettings({ pomo: { ...s.pomo, ...(focus ? { work: focus } : {}), ...(rest ? { rest } : {}) } }); out.push(`đồng hồ ${focus || s.pomo.work} phút tập trung, ${rest || s.pomo.rest} phút nghỉ`); back.push(() => saveSettings({ pomo: s.pomo })); } if (ai) { await saveSettings({ aiTier: ai }); out.push(`mức AI ${ai === "complex" ? "mạnh nhất" : "cân bằng"}`); back.push(() => saveSettings({ aiTier: s.aiTier || "default" })); }
    const ks = Object.keys(who); if (ks.length) { const old = pick(profile(), ks); await saveProfile(who); out.push(ks.map((k) => `${{ name: "tên", school: "trường", major: "ngành" }[k]} ${who[k]}`).join(", ")); back.push(() => saveProfile(old)); } return out.length ? done(`Đã đổi: ${out.join("; ")}.`, { undo: () => all(back.map((f) => f())) }) : no("thiếu cài đặt cần đổi");
  },
  async remind({ type, on }) { const n = settings().noti, was = n.on[type] !== false; await saveSettings({ noti: { on: { ...n.on, [type]: on }, lead: n.lead } }); return done(`Đã ${on ? "bật" : "tắt"} lời nhắc: ${NOTI[type].label.toLowerCase()}.`, { to: "prefs-noti", undo: () => saveSettings({ noti: { on: { ...settings().noti.on, [type]: was }, lead: settings().noti.lead } }) }); },
  async notices_read() { const ks = notis().filter((n) => !n.read).map((n) => n.key); if (!ks.length) return done("Không còn thông báo nào chưa đọc."); await readNoti(ks); return done(`Đã đánh dấu đọc ${ks.length} thông báo.`, { undo: () => readNoti(ks, false) }); },
  async backup() { await settled(); await saveAs(`sao-luu-student-life-os-${today()}.json`, JSON.stringify(await exportAll())); await saveSettings({ backupAt: Date.now() }); return done("Đã tải bản sao lưu xuống máy."); },
};
const pickIn = (o, ks) => Object.fromEntries(ks.filter((k) => o[k] != null).map((k) => [k, o[k]]));
// "giữa kỳ", "GK", "thi giữa học kỳ" là một cột.
const compKind = (s) => { const n = norm(s); return /giua|\bgk\b|midterm/.test(n) ? "mid" : /cuoi|\bck\b|final/.test(n) ? "fin" : /qua trinh|\bqt\b|chuyen can|bai tap|\bbt\b/.test(n) ? "qt" : /thi nghiem|thuc hanh|\btn\b|\bth\b|lab/.test(n) ? "lab" : ""; };
// Ghi một buổi vào đúng ngày giờ. Trùng lịch hoặc nằm sau hạn thì hỏi trước. was: buổi cũ khi đang đổi giờ.
async function placeSes(x, was) {
  const late = lateFor(x), hit = clashAt(x.date, x.start, x.end, x.id), at = `${day(x.date)}, ${hm(x.start)}–${hm(x.end)}`, name = Q(titleOf(x)), run = async () => { await moveSessions([x]); if (!was) logDecision("assistant", "Thêm buổi tự học", `${day(x.date)} ${hm(x.start)}`); return done(was ? `Đã dời buổi ${name} sang ${at}.` : `Đã thêm buổi tự học ${name}, ${at}.`, { to: `session-${x.id}`, undo: () => (was ? moveSessions([was]) : dropSessions([x.id])) }); };
  return guard(late || hit, { t: was ? `Vẫn dời buổi ${name} sang ${at}?` : `Vẫn thêm buổi ${name}, ${at}?`, body: [hit && `Giờ này trùng với ${Q(hit.title)} ${hm(hit.start)}–${hm(hit.end)}.`, late && `Buổi học kết thúc sau ${late}.`].filter(Boolean).join(" "), ok: was ? "Vẫn dời" : "Vẫn thêm", no: "Thôi" }, run);
}

// Lịch một ngày, tính từ dữ liệu.
export function dayText(d) {
  const a = agenda(d, d).filter((x) => x.s?.status !== "waiting"), dl = openTasks().filter((k) => k.due === d), L = (x) => `- **${clock(x)}** ${x.s ? `Tự học${x.courseId ? ` ${course(x.courseId)?.name}` : ""}: ${x.title}` : x.title}${x.ev?.room ? `, ${x.ev.room}` : ""}${x.s?.status === "done" ? " (đã xong)" : x.s && d === today() ? `. ${scriptOf(x.s).goal}` : ""}`;
  return [a.length ? `${Day(d)} có ${a.length} lịch:\n${a.map(L).join("\n")}` : `${Day(d)} chưa có lịch nào.`, dl.length && `Hạn nộp trong ngày:\n${dl.map((k) => `- ${k.title}, ${k.dueTime || "23:59"}`).join("\n")}`].filter(Boolean).join("\n\n");
}

// Câu hỏi tính được ngay từ dữ liệu, không cần AI.
export function tell({ say, date }) {
  const t = today(); if (say === "day") return dayText(date || t); if (say === "fit") return fitToday();
  if (say === "due") { const o = openTasks(); return o.length ? `Còn ${o.length} việc chưa xong:\n${o.slice(0, 10).map((k) => `- ${k.title}: ${k.due ? `${relDay(k.due)} ${k.dueTime || ""} (${leftText(k.due, toMin(k.dueTime || "23:59"))})` : "chưa có hạn"}`).join("\n")}` : "Không còn deadline nào chưa xong."; }
  if (say === "lag") { const l = courses().map((c) => ({ c, l: lagOf(c.id) })).filter((x) => x.l.miss).sort((a, b) => b.l.miss - a.l.miss); return l.length ? l.map((x) => `- **${x.c.name}** chậm ${x.l.miss} buổi, khoảng ${dur(x.l.min)}`).join("\n") : "Chưa môn nào chậm so với kế hoạch."; }
  const near = new Map(); for (const e of examList()) if (e.date >= t && !near.has(e.courseId)) near.set(e.courseId, e.date); const r = courses().filter((c) => near.has(c.id)).map((c) => ({ c, d: diffDays(t, near.get(c.id)), p: progOf(c.id) })).sort((a, b) => a.d - b.d + (a.p.pct - b.p.pct) / 10);
  return r.length ? `Nên ưu tiên **${r[0].c.name}**: còn ${r[0].d} ngày tới kỳ thi, mới xong ${r[0].p.pct}% chủ đề.\n\n${r.slice(1, 4).map((x) => `- ${x.c.name}: còn ${x.d} ngày, xong ${x.p.pct}%`).join("\n")}` : `Chưa môn nào có ngày thi. ${dueCards().length ? `Trước mắt ôn ${dueCards().length} flashcard đến hạn.` : "Nhập ngày thi ở mục Môn học để được xếp ưu tiên."}`;
}

// Lỗi khi ghi hoặc khi gọi AI thành câu nói rõ chưa làm được, không bao giờ thành "đã làm".
export async function attempt(act, f) {
  try { return await f(); } catch (e) { if (e?.code === "cancelled") throw e; if (e?.code === "declined") return no("bạn chưa cho phép"); console.warn("Lệnh hỏng:", act, e?.code || e?.message); return no(act in AI_ && e?.code ? aiError(e).replace(/\.$/, "") : SAVE[e?.code] || (e?.code ? "kho dữ liệu chưa nhận" : "app gặp lỗi ở lệnh này nên chưa làm")); }
}
// x: { go(trang, tên), leave(), step(chữ), live(chữ), signal }.
export const perform = ({ act, v }, x) => attempt(act, async () => { await need(...(NEED[act] || [])); return RUN[act](v, x); });
// Việc chạy lâu: trợ lý làm ở nền và báo khi xong, sinh viên vẫn dùng app bình thường.
export const LONG = new Set(["quiz_make", "cards_make", "lesson_make"]);
// Lệnh mang số liệu riêng: câu chỉ gồm các lệnh này, và kết quả của chúng, không gửi cho AI ở các lượt sau.
export const PRIV = new Set(["money", "budget", "sleep", "body", "journal"]);
const AI_ = { teach: 1, quiz_make: 1, cards_make: 1, lesson_make: 1, oral: 1 }, SAVE = { slow: "kho dữ liệu chưa trả lời. Thử lại sau ít giây", unavailable: "mất kết nối nên chưa lưu được. App giữ lại và tự lưu khi có mạng", permission_denied: "tài khoản này không có quyền lưu vào trang", quota_exceeded: "kho dữ liệu đã đầy", invalid_argument: "nội dung quá lớn hoặc sai định dạng", resource_exhausted: "đang lưu quá nhanh, đợi vài giây rồi thử lại", rate_limited: "đang lưu quá nhanh, đợi vài giây rồi thử lại" };
