// Study Planner Agent – so kế hoạch đang dùng với tình trạng thật. Chỉ phát hiện, không tự sửa gì. Có test.
// x: { t, m, course(id), task(id), topic(id), prog(courseId), exam(id), term }; exam là kỳ thi trong học kỳ mà buổi ôn phục vụ, term là học kỳ đang học.
import { toMin, dm } from "../util.js";
import { forWork } from "./planner.js";

export const over = (c, t) => (!c ? "môn đã xóa" : c.status === "withdrawn" ? "môn đã rút" : c.status === "done" ? "môn đã học xong" : c.examDate && c.examDate < t ? "môn đã thi" : null);

// Nội dung của buổi đã xong từ trước hoặc đã bị xóa: không học buổi đó cũng không phải là bỏ lỡ.
function settled(s, x) {
  if (s.kind === "task") { const k = x.task(s.taskId); return !k ? "việc đã xóa" : k.status === "done" ? "việc đã xong" : null; }
  if (s.kind !== "learn" || !s.topicIds?.length) return null;
  const live = s.topicIds.filter((id) => x.topic(id)), p = x.prog(s.courseId);
  return !live.length ? "chủ đề đã xóa" : !s.again && live.every((id) => p[id]?.st === 2) ? "chủ đề đã học xong" : null;
}
// Vì sao một buổi đã xếp không còn cần. Trả về null khi vẫn cần.
export function needless(s, x) {
  if (!["planned", "waiting"].includes(s.status)) return null;
  const c = x.course(s.courseId);
  if (s.kind === "task") return settled(s, x) || (c?.status === "withdrawn" ? "môn đã rút" : null);
  const o = over(c, x.t) || (x.term && c.semesterId && c.semesterId !== x.term ? "môn của học kỳ khác" : null); if (o) return o;
  if (c.examDate === x.t && (s.status === "waiting" || s.date !== x.t)) return "thi hôm nay";
  if (s.examId) { const e = x.exam?.(s.examId); if (!e) return "kỳ thi đã xong hoặc đã xóa"; if (e.date < x.t) return "đã thi xong"; if (e.date === x.t && (s.status === "waiting" || s.date !== x.t)) return "thi hôm nay"; }
  return settled(s, x);
}
// Buổi được tính vào số liệu kế hoạch. Buổi đã bỏ lỡ trước ngày thi hay trước khi rút môn thì vẫn tính.
export const counts = (s, x) => !["planned", "waiting"].includes(s.status) || !(s.date < x.t ? settled(s, x) : needless(s, x));
// Buổi sắp tới nằm sau giờ nộp hoặc từ ngày thi trở đi, vì hạn vừa đổi. Buổi làm bù (late) thì biết trước là sau hạn.
export function tooLate(s, x) {
  if (s.status !== "planned" || s.late || s.date < x.t) return null;
  if (s.kind === "task") { const k = x.task(s.taskId); return k?.due && k.status !== "done" && (s.date > k.due || (s.date === k.due && s.end > toMin(k.dueTime || "23:59"))) ? `hạn nộp ${dm(k.due)}` : null; }
  const c = x.course(s.courseId), after = (d, time) => !!d && d >= x.t && s.date >= d && !(s.date === d && (time ? s.end <= toMin(time) : s.own)); // ôn trong ngày thi, trước giờ thi thì được
  const e = s.examId && x.exam?.(s.examId); if (e && after(e.date, e.time)) return `ngày thi ${dm(e.date)}`;
  return after(c?.examDate, c?.examTime) ? `ngày thi ${dm(c.examDate)}` : null;
}

// Tất cả chỗ lệch: buổi thừa, buổi muộn, việc và chủ đề thêm sau khi lập kế hoạch nên chưa có giờ.
export function drift(x) {
  const none = { extra: [], late: [], tasks: [], topics: [], exams: [], n: 0 }; if (!x.plan) return none;
  const live = x.sessions.filter((s) => ["planned", "waiting"].includes(s.status)), extra = live.filter((s) => (s.status === "waiting" || s.date >= x.t) && needless(s, x)), late = live.filter((s) => !needless(s, x) && tooLate(s, x));
  const busy = new Set(live.filter((s) => s.kind === "task").map((s) => s.taskId)), told = new Set((x.plan.short || []).filter((q) => q.type === "task").map((q) => q.taskId));
  const tasks = x.tasks.filter((k) => k.status !== "done" && k.due && forWork(k, x.exams) && (k.due > x.t || (k.due === x.t && toMin(k.dueTime || "23:59") - x.m >= 45)) && (k.est ?? 60) - (k.spent || 0) >= 15 && !busy.has(k.id) && !told.has(k.id));
  const has = new Set(live.filter((s) => s.kind === "learn").flatMap((s) => s.topicIds || []));
  // Môn không nằm trong kế hoạch và có từ trước đó là môn sinh viên đã chủ động bỏ chọn.
  const inPlan = x.courses.filter((c) => !over(c, x.t) && c.examDate !== x.t && (x.plan.per?.[c.id] || (c.createdAt || 0) > x.plan.at)), known = new Set([...(x.plan.exams || []), ...x.sessions.map((s) => s.examId)]);
  const exams = (x.exams || []).filter((e) => e.date > x.t && !known.has(e.id) && inPlan.some((c) => c.id === e.courseId && !(c.examDate && e.date >= c.examDate)));
  const topics = inPlan.map((c) => {
    const short = new Set((x.plan.short || []).filter((q) => q.type === "learn" && q.courseId === c.id).flatMap((q) => q.topics || [])), p = x.prog(c.id);
    return { c, n: x.topicsOf(c.id).filter((k) => p[k.id]?.st !== 2 && !has.has(k.id) && !short.has(k.title)).length };
  }).filter((q) => q.n);
  return { extra, late, tasks, topics, exams, n: extra.length + late.length + tasks.length + topics.length + exams.length };
}

// So kế hoạch mới với các buổi đang có: buổi nào giữ nguyên, đổi giờ, thêm, bỏ.
const at = (s) => s.date + String(s.start).padStart(4, "0");
const sig = (s) => (s.kind === "task" ? "t:" + s.taskId : s.kind === "learn" ? "l:" + [...(s.topicIds || [])].sort().join() : `${s.kind}:${s.courseId}:${s.examId || ""}:${s.mock || (s.chapterIds || []).join()}`);
export function compare(old, next) {
  const left = [...old].sort((a, b) => (at(a) < at(b) ? -1 : 1)), take = (f) => { const i = left.findIndex(f); return i < 0 ? null : left.splice(i, 1)[0]; };
  const rows = next.map((s) => ({ s, was: null }));
  for (const f of [(a, b) => sig(a) === sig(b) && at(a) === at(b), (a, b) => sig(a) === sig(b), (a, b) => a.kind === "learn" && b.kind === "learn" && a.topicIds?.some((k) => b.topicIds?.includes(k))]) for (const r of rows) if (!r.was) r.was = take((o) => f(o, r.s));
  const same = rows.filter((r) => r.was && at(r.was) === at(r.s)).length, added = rows.filter((r) => !r.was).length;
  return { rows, same, added, moved: rows.length - same - added, gone: left };
}
