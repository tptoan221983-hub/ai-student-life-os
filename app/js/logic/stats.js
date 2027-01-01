// Analytics Agent – phần thống kê từ dữ liệu thật đã lưu.
import { sum, pct, addDays, weekStart, range } from "../util.js";

export const masteryOf = (p) => (p?.st === 2 ? p.m ?? 60 : p?.st === 1 ? Math.min(p.m ?? 30, 60) : 0);

export function courseProgress(chapters, prog) {
  const tp = chapters.flatMap((h) => h.topics || []), t = prog?.t || {};
  const done = tp.filter((x) => t[x.id]?.st === 2).length;
  const chDone = chapters.filter((h) => h.topics?.length && h.topics.every((x) => t[x.id]?.st === 2)).length;
  return { topics: tp.length, done, chapters: chapters.length, chDone, pct: pct(done, tp.length), mastery: tp.length ? Math.round(sum(tp, (x) => masteryOf(t[x.id])) / tp.length) : 0 };
}

export function weekStats(sessions, logs, day) {
  const a = weekStart(day), b = addDays(a, 6), ss = sessions.filter((s) => s.date >= a && s.date <= b);
  const lg = logs.filter((l) => l.date >= a && l.date <= b);
  return {
    from: a, to: b, total: ss.length, done: ss.filter((s) => s.status === "done").length,
    missed: ss.filter((s) => s.status === "missed" || (s.status === "planned" && s.date < day)).length,
    planMin: sum(ss, (s) => s.end - s.start), realMin: sum(lg, (l) => l.min),
    days: range(a, b).map((d) => ({ date: d, plan: sum(ss.filter((s) => s.date === d), (s) => s.end - s.start), real: sum(lg.filter((l) => l.date === d), (l) => l.min) })),
  };
}

export function planRate(sessions, day) { // tỷ lệ hoàn thành các buổi đã đến ngày
  const past = sessions.filter((s) => s.date < day || s.status === "done");
  return { done: past.filter((s) => s.status === "done").length, total: past.length, pct: pct(past.filter((s) => s.status === "done").length, past.length) };
}

// So tiến độ thực với tiến độ phải có theo kế hoạch tới hôm nay. Buổi "missed" đã được đưa vào kế hoạch mới nên không tính chậm nữa.
export function lag(courseId, sessions, day) {
  const mine = sessions.filter((s) => s.courseId === courseId && s.kind !== "task");
  const due = mine.filter((s) => s.date < day), miss = due.filter((s) => ["planned", "waiting"].includes(s.status));
  return { due: due.length, miss: miss.length, min: sum(miss, (s) => s.end - s.start), left: sum(mine.filter((s) => s.date >= day && s.status === "planned"), (s) => s.end - s.start) };
}

export function weakTopics(chapters, prog, k = 6) {
  const t = prog?.t || {};
  return chapters.flatMap((h) => (h.topics || []).map((x) => ({ h, t: x, p: t[x.id] }))).filter((x) => x.p && (x.p.bad || 0) > 0 && (x.p.m ?? 0) < 75)
    .map((x) => ({ ...x, rate: pct(x.p.ok || 0, (x.p.ok || 0) + x.p.bad) })).sort((a, b) => a.rate - b.rate).slice(0, k);
}

// Cập nhật mức hiểu sau khi làm bài: trung bình động, bài mới nặng hơn.
// Chủ đề chưa học mà sai hết thì vẫn là chưa học, để kế hoạch không bớt giờ học của nó.
export function applyResult(p, ok, total, day) {
  const r = pct(ok, total), old = p?.m ?? null, m = old == null ? r : Math.round(old * 0.45 + r * 0.55);
  return { ...(p || {}), m, ok: (p?.ok || 0) + ok, bad: (p?.bad || 0) + total - ok, n: (p?.n || 0) + 1, last: day, st: Math.max(p?.st || 0, ok ? 1 : 0) };
}

// Chuỗi ngày học. Ngày kế hoạch cho nghỉ không làm đứt chuỗi, nhưng nghỉ quá 3 ngày liền thì tính lại.
export const DAY_MIN = 15;
export function streak(logs, sessions, day) {
  const m = new Map(); for (const l of logs) m.set(l.date, (m.get(l.date) || 0) + l.min);
  const plan = new Set(), wk = new Set(); for (const s of sessions) if (!["skipped", "waiting"].includes(s.status)) { plan.add(s.date); wk.add(weekStart(s.date)); }
  const did = (d) => (m.get(d) || 0) >= DAY_MIN, rest = (d) => !plan.has(d) && wk.has(weekStart(d)), dates = [...m.keys()].filter((d) => did(d) && d <= day).sort();
  if (!dates.length) return { now: 0, best: 0, today: false };
  let n = 0, gap = 0, best = 0;
  for (let d = dates[0]; d <= day; d = addDays(d, 1)) { if (did(d)) { n++; gap = 0; best = Math.max(best, n); } else if (d === day) break; else if (rest(d) && gap < 3) gap++; else { n = 0; gap = 0; } }
  return { now: n, best, today: did(day) };
}
// Lưới số phút học theo ngày, mỗi cột một tuần. Mức 0 đến 4.
export function heat(logs, day, weeks = 12) {
  const m = new Map(); for (const l of logs) m.set(l.date, (m.get(l.date) || 0) + l.min); const a = addDays(weekStart(day), -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, i) => { const f = addDays(a, 7 * i); return { from: f, days: range(f, addDays(f, 6)).map((d) => { const v = m.get(d) || 0; return { date: d, min: v, lv: d > day ? null : v === 0 ? 0 : v < 30 ? 1 : v < 75 ? 2 : v < 150 ? 3 : 4 }; }) }; });
}
