// Study Planner Agent – phần xếp lịch. Quy tắc cố định, chạy tại chỗ, có test:
// không trùng lịch, không vượt trần giờ mỗi ngày, chừa ngày nghỉ, chừa ngày ôn trước thi.
// Nội dung từng buổi lấy từ cấu trúc môn học mà Academic Agent đọc ra từ tài liệu.
import { uid, addDays, diffDays, dow, range, maxDate, minDate, clamp, sum, cut, dm } from "../util.js";
import { freeSlots } from "./schedule.js";

export const LEVELS = ["", "Mất gốc", "Yếu", "Trung bình", "Khá", "Giỏi"];
export const DEFAULT_CFG = {
  avail: { 1: [[1140, 1320]], 2: [[1140, 1320]], 3: [[1140, 1320]], 4: [[1140, 1320]], 5: [[1140, 1320]], 6: [[510, 690], [840, 1020]], 7: [] },
  maxDaily: { 1: 150, 2: 150, 3: 150, 4: 150, 5: 150, 6: 240, 7: 0 },
  sessionLen: 90, breakLen: 15, buffer: 7, useFlex: false,
  pace: "even", // even: rải bài mới đều tới trước kỳ thi; early: học xong sớm nhất có thể
};
export const TASK_EST = { hw: 90, group: 180, big: 360, report: 240, talk: 150, quiz: 120, midterm: 0, final: 0, personal: 45 };

const LV = [1, 1.4, 1.2, 1, 0.85, 0.7], DF = [1, 0.85, 0.92, 1, 1.12, 1.25];
const goal = (c) => 1 + 0.06 * clamp((c.targetScore ?? 7) - 7, -2, 2.5); // mục tiêu cao thì cần đào sâu hơn
const r5 = (x) => Math.max(5, Math.round(x / 5) * 5);
const MIN = 30, LATE_DAYS = 3; // việc đã quá hạn thì làm bù trong ba ngày tới

export function estimate(topic, course, prog) {
  const base = clamp(topic.min || 60, 20, 240) * LV[course.level || 3] * DF[course.difficulty || 3] * goal(course);
  return Math.max(MIN, r5(base * (prog?.st === 1 ? 0.6 : 1)));
}

// Chia khối lượng còn lại của một việc thành các buổi, không để lại mẩu dưới 30 phút.
const cutLen = (m, lim, room = lim) => (m <= lim ? m : m - lim < 20 && m <= room ? m : m - lim < MIN ? Math.max(MIN, r5(m / 2)) : lim);
export function splitWork(m, len) { const o = []; while (m >= 15) { const k = cutLen(m, len, len + 20); o.push(k); m -= k; } return o; }
// Việc cần xếp giờ làm. Kỳ thi ghi như một việc: môn đã có chương thì ôn theo phạm vi, chưa có thì theo số phút sinh viên ghi.
export const forWork = (t, exams = []) => ["hw", "group", "big", "report", "talk", "quiz", "personal"].includes(t.type) || (["midterm", "final"].includes(t.type) && t.est > 0 && !exams.some((e) => e.id === t.id));
export const workLeft = (t) => Math.max(0, r5((t.est ?? TASK_EST[t.type] ?? 60) - (t.spent || 0)));

// Phần của một chủ đề nằm trong buổi này: [phần thứ, tổng số phần], null khi buổi học trọn chủ đề.
export const cutOf = (s, id) => s.cuts?.[id] || (s.parts > 1 ? [s.part, s.parts] : null);

const blockersOf = (occs, cfg, pad = 10) => {
  const m = new Map();
  for (const o of occs) {
    if (o.kind === "busyflex" && cfg.useFlex) continue;
    const p = o.kind === "class" || o.kind === "exam" || o.kind === "work" ? pad : 0;
    (m.get(o.date) || m.set(o.date, []).get(o.date)).push({ start: o.start - p, end: o.end + p });
  }
  return m;
};

// Rải bài mới theo thời gian còn lại, để không học hết trong tháng đầu rồi quên trước ngày thi.
// Nhịp thưa nào làm thiếu giờ thì thử nhịp dày hơn; cùng lắm là học sớm nhất có thể.
export function buildPlan(ctx) {
  const lack = (p) => sum(p.short, (x) => x.minutes * { task: 3, learn: 2, review: 1 }[x.type]), a = layout(ctx, 0, true), b = lack(a) ? layout(ctx, 0, false) : a, first = lack(b) < lack(a) ? b : a;
  if ((ctx.cfg?.pace || DEFAULT_CFG.pace) === "early") return first;
  for (const k of [0.85, 0.65, 0.4]) { const p = layout(ctx, k, true); if (!p.paced) break; if (lack(p) <= lack(first)) return p; }
  return first;
}
// Các phần ôn trước một kỳ thi: từng nhóm chương, và một hoặc hai đề mô phỏng. mid: kỳ thi trong học kỳ, ôn gọn hơn.
function reviewOf(chs, n, mid = false) {
  const top = mid ? 4 : 6, two = !mid && n >= 14, parts = chs.length > top ? chunk(chs, Math.ceil(chs.length / top)) : chs.map((h) => [h]), rv = parts.map((hs) => ({ kind: "review", hs, m: 45, all: 45 }));
  const mocks = Array.from({ length: two ? 2 : 1 }, (_, i) => ({ kind: "mock", i: i + 1, hs: chs, m: 90, all: 90 }));
  return two ? [mocks[0], ...rv, mocks[1]] : [...rv, ...mocks];
}
// Phạm vi của một kỳ thi trong học kỳ. Chưa khai (guess) thì tạm tính nửa đầu các chương, hoặc tới chương đã học.
export function scopeOf(e, chs, prog = {}) {
  const own = chs.filter((h) => (e.ch || []).includes(h.id)); if (own.length) return { chs: own, guess: false };
  const last = chs.reduce((n, h, i) => ((h.topics || []).some((t) => prog[t.id]?.st) ? i + 1 : n), 0);
  return { chs: chs.slice(0, Math.max(Math.ceil(chs.length / 2), last)), guess: true };
}
// pace: nhịp rải bài mới (0 là không rải). wide: nhiều môn thi sát nhau thì bắt đầu ôn sớm hơn số ngày đã chọn.
function layout(ctx, pace, wide) {
  const { from, nowMin = 0, courses, chapters, progress = {}, tasks = [], occs = [], keep = [] } = ctx;
  const cfg = { ...DEFAULT_CFG, ...ctx.cfg };
  const byNo = (cid) => chapters.filter((h) => h.courseId === cid).sort((a, b) => a.no - b.no);
  // Mọi kỳ thi sắp tới của các môn đã có chương: thi cuối kỳ, và kỳ thi trong học kỳ (u.e) diễn ra trước đó.
  const units = courses.flatMap((c) => { const chs = byNo(c.id), fin = c.examDate > from ? c.examDate : null; if (!chs.length || c.examDate === from) return []; return [...(ctx.exams || []).filter((e) => e.courseId === c.id && e.date > from && !(fin && e.date >= fin)).map((e) => ({ key: "e:" + e.id, c, e, date: e.date, chs: scopeOf(e, chs, progress[c.id]?.t).chs })), ...(fin ? [{ key: c.id, c, date: fin, chs }] : [])]; });
  const exams = [...courses.map((c) => c.examDate).filter((d) => d && d > from), ...units.map((u) => u.date)];
  const soft = ctx.semesterEnd && ctx.semesterEnd > from ? ctx.semesterEnd : addDays(from, 55);
  const noExam = courses.some((c) => !c.examDate || c.examDate < from);
  const late = new Set(ctx.late || []), held = new Map(); // chủ đề đã nằm trong buổi sinh viên tự xếp: số phút và các phần đã giữ
  for (const s of keep) if (s.status === "planned" && s.kind === "learn" && !s.again) for (const id of s.topicIds || []) { const h = held.get(id) || held.set(id, { min: 0, n: 1, parts: [] }).get(id); h.min += (s.end - s.start) / s.topicIds.length; const k = cutOf(s, id); if (k) { h.n = k[1]; h.parts.push(k[0]); } else h.whole = true; }
  const dues = tasks.map((t) => (late.has(t.id) ? addDays(from, LATE_DAYS) : t.due)).filter((d) => d && d >= from);
  let horizon = [...exams.map((d) => addDays(d, -1)), ...dues, ...(noExam ? [soft] : [])].reduce(maxDate, from);
  horizon = minDate(horizon, addDays(from, 160));
  const dates = range(from, horizon);

  // Sức chứa từng ngày
  const block = blockersOf(occs, cfg), day = new Map();
  for (const s of keep) if (s.date >= from) (block.get(s.date) || block.set(s.date, []).get(s.date)).push({ start: s.start - cfg.breakLen, end: s.end + cfg.breakLen });
  let acc = 0;
  for (const d of dates) {
    const w = dow(d), used = sum(keep.filter((s) => s.date === d), (s) => s.end - s.start);
    const slots = freeSlots(cfg.avail[w] || [], block.get(d) || [], { after: d === from ? Math.ceil((nowMin + 5) / 5) * 5 : 0, min: MIN });
    const cap = Math.max(0, Math.min(sum(slots, ([a, b]) => b - a), (cfg.maxDaily[w] ?? 180) - used));
    acc += cap; day.set(d, { slots, cap, acc });
  }
  const capBetween = (a, b) => { if (b < a) return 0; const e = day.get(minDate(b, horizon)); const s = a > from ? day.get(addDays(a, -1)) : null; return (e ? e.acc : 0) - (s ? s.acc : 0); };

  // Ngày bắt đầu ôn của từng kỳ thi. Đi lùi từ kỳ thi muộn nhất, mỗi kỳ lấy các ngày gần ngày thi của mình còn trống giờ.
  const start = new Map(), room = new Map([...day].map(([d, x]) => [d, x.cap]));
  for (const u of [...units].sort((x, y) => (x.date < y.date ? 1 : -1))) {
    const hard = addDays(u.date, -1), n = diffDays(from, hard) + 1; let d = hard, need = sum(reviewOf(u.chs, n, !!u.e), (i) => i.m) * 1.2;
    while (need > 0 && d > from) { const x = Math.min(room.get(d) || 0, need); room.set(d, (room.get(d) || 0) - x); need -= x; if (need > 0) d = addDays(d, -1); }
    start.set(u.key, maxDate(d, addDays(hard, -Math.min(u.e ? 14 : 35, Math.round(n * 0.4)))));
  }

  // Hàng đợi việc cần học
  const Q = []; let paced = false;
  for (const c of courses) {
    if (c.examDate === from) continue; // thi hôm nay: không còn buổi nào để xếp
    const prog = progress[c.id]?.t || {}, exam = c.examDate && c.examDate > from ? c.examDate : null;
    const chs = byNo(c.id);
    const items = chs.flatMap((h) => (h.topics || []).filter((t) => prog[t.id]?.st !== 2).map((t) => { const e = estimate(t, c, prog[t.id]), k = held.get(t.id), m = k ? (k.whole ? 0 : r5(e - k.min)) : e; return { t, h, m, all: e }; }).filter((i) => i.m >= 20));
    const w = 1 + 0.08 * ((c.credits || 3) - 3) + 0.06 * ((c.difficulty || 3) - 3) + 0.08 * clamp((c.targetScore || 7) - 7, -1, 2.5);
    // Mỗi kỳ thi trong học kỳ là một chặng: học xong phạm vi của nó, ôn, rồi mới sang phần sau.
    let rest = items, t0 = from, prev = null;
    const stage = (mine, u, hard) => {
      const n = diffDays(from, hard) + 1, own = u ? clamp(Math.round(n * 0.25), n > 2 ? 1 : 0, u.e ? Math.min(5, cfg.buffer) : cfg.buffer) : 0, buf = u && wide && start.has(u.key) ? Math.max(own, diffDays(start.get(u.key), hard) + 1) : own;
      const by = maxDate(from, addDays(hard, -buf)), span = diffDays(t0, by), all = sum(mine, (i) => i.m), far = span >= 28 && mine.length > 0;
      if (pace && far) { paced = true; let run = 0; for (const i of mine) { i.open = addDays(t0, Math.max(0, Math.floor((run / all) * span * pace) - 3)); run += i.m; } } // chủ đề thứ mấy thì mở vào khoảng ngày nào
      if (mine.length || prev) { const q = { type: "learn", c, e: u?.e, items: mine, by, hard, w, left: all, prev }; if (prev) prev.next = q; prev = q; Q.push(q); }
      if (u) { const list = reviewOf(u.chs, n, !!u.e); Q.push({ type: "review", c, e: u.e, items: list, from: buf ? addDays(by, 1) : by, by: hard, hard, w, left: sum(list, (i) => i.m) }); }
      if (far && u) t0 = addDays(u.date, 1);
    };
    const own = units.filter((u) => u.c === c), fin = own.find((u) => !u.e);
    for (const u of own.filter((x) => x.e).sort((a, b) => (a.date < b.date ? -1 : 1))) { const ids = new Set(u.chs.map((h) => h.id)); stage(rest.filter((i) => ids.has(i.h.id)), u, addDays(u.date, -1)); rest = rest.filter((i) => !ids.has(i.h.id)); }
    stage(rest, fin || null, exam ? addDays(exam, -1) : soft);
  }
  const waits = (q) => !!q.prev && (q.prev.left > 0 || waits(q.prev)), late_ = []; // late_: phần không kịp học trước kỳ thi trong học kỳ
  for (const t of tasks) {
    const od = late.has(t.id); if (t.status === "done" || !t.due || (t.due < from && !od) || !forWork(t, ctx.exams)) continue;
    const m = workLeft(t);
    if (m < 15) continue;
    const hard = od ? addDays(from, LATE_DAYS) : t.due;
    Q.push({ type: "task", t, c: courses.find((c) => c.id === t.courseId) || null, items: [{ m, all: m }], by: hard > from ? addDays(hard, -1) : hard, hard, late: od, w: (od ? 1.4 : 1.1) + 0.12 * ((t.pri || 2) - 2), left: m });
  }

  // Quá tải thì học phần trọng tâm trước
  const load = Q.filter((q) => q.type !== "review" && q.left > 0).sort((a, b) => (a.by < b.by ? -1 : 1));
  let cum = 0; const tight = new Set();
  load.forEach((q, i) => { cum += q.left; if (cum > capBetween(from, q.hard)) load.slice(0, i + 1).forEach((x) => tight.add(x)); });
  for (const q of tight) if (q.type === "learn") q.items = [3, 2, 1].flatMap((p) => q.items.filter((i) => (i.t.pri || 2) === p));

  const out = [], hist = {};
  for (const c of courses) {
    const pr = progress[c.id]?.t || {};
    hist[c.id] = Object.entries(pr).filter(([, v]) => v.st === 2).map(([id, v]) => ({ id, at: v.last || from, n: v.m >= 80 ? 2 : 0 }));
  }

  for (const d of dates) {
    // Qua ngày thi giữa kỳ mà còn chủ đề chưa học: ghi lại là thiếu giờ, rồi học tiếp ở chặng sau.
    for (const q of Q) if (q.next && d > q.hard && q.left > 0) { late_.push({ type: "learn", courseId: q.c.id, taskId: null, examId: q.e.id, minutes: Math.round(q.left), topics: q.items.map((i) => i.t.title) }); for (const i of q.items) delete i.open; q.next.items.unshift(...q.items); q.next.left += q.left; q.items = []; q.left = 0; }
    const D = day.get(d);
    let left = D.cap; const seen = new Map(); let last = null;
    for (const [s0, s1] of D.slots) {
      let a = s0;
      while (s1 - a >= MIN && left >= MIN) {
        const room = Math.min(s1 - a, left);
        const cand = Q.filter((q) => q.left > 0 && !waits(q) && d >= (q.from || from) && d <= q.hard && !(q.items[0].open > d) && !(q.type === "task" && !q.late && d === q.t.due && a + MIN > minOf(q.t.dueTime) - 15))
          .map((q) => {
            const cap = d > q.by ? 30 : Math.max(30, capBetween(d, q.by) - (D.cap - left));
            const k = q.c?.id || q.t?.id, n = seen.get(k) || 0;
            const variety = q.type === "task" ? 1 : (n === 0 ? 1 : n === 1 ? 0.5 : 0.25) * (last === k ? 0.8 : 1);
            const rush = q.type === "task" && diffDays(d, q.hard) <= 2 ? 1.6 : 1;
            return { q, s: (q.left / cap) * q.w * variety * rush };
          }).sort((x, y) => y.s - x.s);
        if (!cand.length) break;
        const { q } = cand[0], it = q.items[0], top = q.type === "task" && !q.late && d === q.t.due ? Math.min(room, minOf(q.t.dueTime) - a) : room, lim = Math.min(top, cfg.sessionLen); // ngày nộp thì dừng trước giờ nộp
        let len = cutLen(it.m, lim, top);
        const ses = { id: uid(), date: d, start: a, courseId: q.c?.id || null, status: "planned" };
        const use = (x, m) => { x.m -= m; q.left -= m; if (x.m < 15) { q.left -= x.m; x.m = 0; q.items.shift(); } };
        if (q.type === "learn") {
          Object.assign(ses, { kind: "learn", chapterId: it.h.id, topicIds: [it.t.id] });
          use(it, len);
          while (q.items.length && len < lim - 20 && q.items[0].h.id === it.h.id && q.items[0].m <= lim - len && q.items[0].m === q.items[0].all && !(q.items[0].open > addDays(d, 7))) { const x = q.items[0]; len += x.m; ses.topicIds.push(x.t.id); use(x, x.m); }
          ses.rev = pickReview(hist[q.c.id], d, ses.topicIds);
          for (const id of ses.topicIds) if (!hist[q.c.id].some((h) => h.id === id)) hist[q.c.id].push({ id, at: d, n: 0 });
        } else if (q.type === "review") {
          Object.assign(ses, { kind: it.kind, chapterIds: it.hs.map((h) => h.id), topicIds: [], ...(it.kind === "mock" ? { mock: it.i } : {}), ...(q.e ? { examId: q.e.id } : {}) });
          use(it, len);
        } else { Object.assign(ses, { kind: "task", taskId: q.t.id, topicIds: [], ...(q.late ? { late: true } : {}) }); use(it, len); }
        ses.end = a + len;
        out.push(ses);
        const k = q.c?.id || q.t?.id;
        seen.set(k, (seen.get(k) || 0) + 1); last = k;
        a += len + cfg.breakLen; left -= len;
      }
    }
  }

  // Đánh số phần cho chủ đề hoặc bài tập phải chia nhiều buổi
  const groups = {}, mark = (s, k, i, n) => { if (s.kind === "learn" && s.topicIds.length > 1) (s.cuts ||= {})[k] = [i, n]; else { s.part = i; s.parts = n; } };
  for (const s of out) for (const k of s.kind === "task" ? [s.taskId] : s.kind === "learn" ? s.topicIds : []) (groups[k] ||= []).push(s);
  for (const [k, g] of Object.entries(groups)) {
    const h = held.get(k), free = h?.parts.length ? Array.from({ length: h.n }, (_, i) => i + 1).filter((i) => !h.parts.includes(i)) : null; // nửa kia đang được giữ nguyên
    if (free) g.forEach((s, i) => mark(s, k, free[Math.min(i, free.length - 1)] || h.n, h.n)); else if (g.length > 1) g.forEach((s, i) => mark(s, k, i + 1, g.length));
  }

  const short = [...late_, ...Q.filter((q) => q.left >= 15).map((q) => ({ type: q.type, courseId: q.c?.id || null, taskId: q.t?.id || null, ...(q.e ? { examId: q.e.id } : {}), minutes: Math.round(q.left), topics: q.type === "learn" ? q.items.map((i) => i.t.title) : [] }))];
  const per = {};
  for (const c of courses) {
    const mine = out.filter((s) => s.courseId === c.id && s.kind !== "task"), learn = mine.filter((s) => s.kind === "learn");
    const chapterEnd = {};
    for (const s of learn) chapterEnd[s.chapterId] = s.date;
    per[c.id] = { minutes: sum(mine, (s) => s.end - s.start), sessions: mine.length, learnEnd: learn.at(-1)?.date || null, chapterEnd, tight: [...tight].some((q) => q.c?.id === c.id && q.type === "learn") };
  }
  return { from, horizon, paced, exams: units.filter((u) => u.e).map((u) => u.e.id), sessions: out, short, per, capacity: acc, minutes: sum(out, (s) => s.end - s.start) };
}

const minOf = (t) => { if (!t) return 1439; const [h, m] = t.split(":").map(Number); return h * 60 + m; };
function chunk(a, n) { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; }

// Chọn tối đa 2 chủ đề cũ đến hạn ôn (mốc 1, 3, 7, 14, 30 ngày).
const GAP = [1, 3, 7, 14, 30];
function pickReview(h, d, now) {
  const xs = h.filter((x) => !now.includes(x.id) && x.at < d).map((x) => ({ x, r: diffDays(x.at, d) / GAP[Math.min(x.n, 4)] })).sort((a, b) => b.r - a.r);
  const pick = xs.filter((y) => y.r >= 1).slice(0, 2);
  if (!pick.length && xs.length) pick.push(xs[0]);
  pick.forEach(({ x }) => { x.at = d; x.n += 1; });
  return pick.map(({ x }) => x.id);
}

// ---------- Dời lịch khi bận ----------
const slotKey = (s) => s.date + String(s.start).padStart(4, "0");
const inOrder = (s) => s.kind === "learn" && !s.again && s.status === "planned";
// Các buổi học kiến thức mới bị đảo thứ tự sau khi dời: trả về mã những buổi cần dời theo để giữ đúng trình tự bài.
function disorder(sessions, moves, from) {
  const to = new Map(moves.map((m) => [m.id, m.to])), out = new Set(), by = {};
  for (const s of sessions) if (inOrder(s) && (s.date >= from || to.has(s.id))) (by[s.courseId] ||= []).push(s);
  for (const L of Object.values(by)) {
    L.sort((x, y) => (slotKey(x) < slotKey(y) ? -1 : 1));
    L.forEach((x, i) => { const k = slotKey(to.get(x.id) || x); for (const y of L.slice(i + 1)) if (slotKey(to.get(y.id) || y) < k) { out.add(y.id); out.add(x.id); } });
  }
  return out;
}
// Giữ nguyên các khung giờ đã tìm được, chỉ xếp lại bài nào vào khung nào để học đúng thứ tự.
function reseat(ctx, base) {
  const old = new Map(base.moves.map((m) => [m.id, m])), off = new Set(base.unplaced.map((u) => u.s.id)), out = new Map(old), by = {};
  for (const s of ctx.sessions) if (inOrder(s) && !off.has(s.id) && (s.date >= ctx.from || old.has(s.id))) (by[s.courseId] ||= []).push(s);
  for (const L of Object.values(by)) {
    L.sort((x, y) => (slotKey(x) < slotKey(y) ? -1 : 1));
    const slots = L.map((s) => { const m = old.get(s.id), z = m?.to || s; return { date: z.date, start: z.start, end: z.end, over: m?.over, slack: m?.slack }; }).sort((x, y) => (slotKey(x) < slotKey(y) ? -1 : 1));
    L.forEach((s, i) => {
      const { over = false, slack, ...z } = slots[i];
      if (slotKey(z) === slotKey(s)) { out.delete(s.id); return; }
      out.set(s.id, { id: s.id, s, to: { ...s, ...z, status: "planned", moved: (s.moved || 0) + 1 }, shrink: s.end - s.start - (z.end - z.start) >= 10, over, slack: slack ?? 9 });
    });
  }
  return { ...base, moves: [...out.values()].sort((x, y) => (slotKey(x.s) < slotKey(y.s) ? -1 : 1)) };
}
const NO_ROOM = "không còn khung trống trước hạn";
// Việc gấp mà mấy ngày tới đã kín: đổi chỗ với buổi của môn còn lâu mới thi, buổi đó được xếp lại vào ngày sau.
export function reschedule(ctx) {
  let r = { ...settle(ctx), gave: new Set() }; const { from, nowMin = 0 } = ctx, tried = new Set(), end = deadlineOf(ctx);
  for (let i = 0; i < 24; i++) {
    const u = r.unplaced.find((x) => x.why === NO_ROOM && ctx.affected.includes(x.s.id)); if (!u) break;
    const need = u.s.end - u.s.start, c = ctx.sessions.filter((s) => s.status === "planned" && !s.own && !s.late && !ctx.affected.includes(s.id) && !r.gave.has(s.id) && !tried.has(s.id) && s.date <= u.dl && (s.date > from || (s.date === from && s.start > nowMin)) && s.end - s.start >= Math.min(need, 30) && end(s) > addDays(u.dl, 2))
      .sort((a, b) => (end(a) > end(b) ? -1 : end(a) < end(b) ? 1 : 0) || Math.abs(a.end - a.start - need) - Math.abs(b.end - b.start - need) || (slotKey(a) < slotKey(b) ? -1 : 1))[0]; if (!c) break;
    const gave = new Set([...r.gave, c.id]), n = settle({ ...ctx, affected: [...ctx.affected, ...gave], own: ctx.affected });
    if (n.unplaced.length < r.unplaced.length) r = { ...n, moves: n.moves.filter((m) => !gave.has(m.id) || slotKey(m.s) !== slotKey(m.to) || m.shrink), gave }; else tried.add(c.id);
  }
  return r;
}
function settle(ctx) {
  const base = place(ctx, false), extra = (r) => ({ ...r, extra: r.moves.filter((m) => !ctx.affected.includes(m.id)).length });
  if (!disorder(ctx.sessions, base.moves, ctx.from).size) return base;
  if (ctx.keepOrder === false) return { ...base, swapped: true };
  const cutMost = (r) => Math.max(0, ...r.moves.map((m) => m.s.end - m.s.start - (m.to.end - m.to.start)));
  const a = extra(reseat(ctx, base)); if (a.extra <= 6 && cutMost(a) <= 30) return a;
  // Khung quá lệch độ dài so với bài: thử dời cả buổi cùng môn, giữ nguyên độ dài.
  const set = new Set(ctx.affected); let more = disorder(ctx.sessions, base.moves, ctx.from);
  for (let i = 0; i < 4 && more.size; i++) {
    more.forEach((id) => set.add(id)); const r = place({ ...ctx, affected: [...set], own: ctx.own || ctx.affected }, true);
    r.moves = r.moves.filter((m) => ctx.affected.includes(m.id) || slotKey(m.s) !== slotKey(m.to) || m.shrink);
    if (r.unplaced.length > base.unplaced.length || r.moves.length > base.moves.length + 4) break;
    more = disorder(ctx.sessions, r.moves, ctx.from); if (!more.size) return extra(r);
  }
  return a.extra <= 10 ? a : { ...base, swapped: true };
}
const pastDue = (t, { from, nowMin = 0 }) => !!t?.due && t.status !== "done" && (t.due < from || (t.due === from && minOf(t.dueTime) - nowMin < 45));
const deadlineOf = (ctx) => (s) => {
  const { from, courses, tasks = [] } = ctx, t = s.taskId && tasks.find((x) => x.id === s.taskId);
  if (t?.due) return pastDue(t, ctx) ? addDays(from, LATE_DAYS) : t.due;
  const e = s.examId && (ctx.exams || []).find((x) => x.id === s.examId); if (e) return addDays(e.date, -1);
  const c = courses.find((x) => x.id === s.courseId);
  return c?.examDate ? addDays(c.examDate, -1) : addDays(from, 21);
};
function place(ctx, ordered) {
  const { from, nowMin = 0, sessions, occs = [], courses, tasks = [] } = ctx;
  const cfg = { ...DEFAULT_CFG, ...ctx.cfg }, hit = new Set(ctx.affected);
  const block = blockersOf(occs, cfg), load = new Map();
  const put = (s) => {
    (block.get(s.date) || block.set(s.date, []).get(s.date)).push({ start: s.start - cfg.breakLen, end: s.end + cfg.breakLen });
    load.set(s.date, (load.get(s.date) || 0) + s.end - s.start);
  };
  const fixed = sessions.filter((s) => !hit.has(s.id) && s.date >= from && (s.status === "planned" || s.status === "done"));
  fixed.forEach(put);
  // Buổi được yêu cầu dời thì không xếp lại đúng giờ cũ.
  for (const s of sessions) if ((ctx.own || ctx.affected).includes(s.id) && s.date >= from) (block.get(s.date) || block.set(s.date, []).get(s.date)).push({ start: s.start, end: s.end });
  const gone = (t) => pastDue(t, ctx), deadline = deadlineOf(ctx);
  const todo = sessions.filter((s) => hit.has(s.id)).map((s) => ({ s, dl: deadline(s) })).sort((a, b) => (a.dl < b.dl ? -1 : a.dl > b.dl ? 1 : a.s.date < b.s.date ? -1 : a.s.date > b.s.date ? 1 : a.s.start - b.s.start));
  const moves = [], unplaced = [], placed = [...fixed], floor = new Map();
  for (const { s, dl } of todo) {
    const L = s.end - s.start, base = maxDate(s.date, from);
    const next = placed.filter((x) => x.courseId === s.courseId && x.kind === "learn" && s.kind === "learn" && x.date > s.date).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
    const seq = ordered && inOrder(s), low = seq ? floor.get(s.courseId) : null;
    const tryLen = (len) => {
      let best = null;
      if (dl < from) return null;
      for (const d of range(from, minDate(dl, addDays(from, 35)))) {
        if (low && d < low.date) continue;
        const w = dow(d), cap = cfg.maxDaily[w] ?? 180;
        if (!cap) continue;
        const now = load.get(d) || 0, over = now + len - cap;
        if (over > cap * 0.25) continue;
        const t = s.taskId && tasks.find((x) => x.id === s.taskId);
        const after = Math.max(d === from ? Math.ceil((nowMin + 5) / 5) * 5 : 0, low && low.date === d ? low.end + cfg.breakLen : 0);
        for (const [a, b] of freeSlots(cfg.avail[w] || [], block.get(d) || [], { after, min: len })) {
          if (t && !gone(t) && t.due === d && a + len > minOf(t.dueTime)) continue;
          const same = placed.some((x) => x.date === d && x.courseId === s.courseId && x.kind !== "task");
          const cost = Math.abs(diffDays(base, d)) + (over > 0 ? 4 + over / 15 : (now / cap) * 1.5) + (same ? 1.2 : 0) + (next && d > next.date ? 3 : 0) + (b - a - len) / 600;
          if (!best || cost < best.cost - 1e-9) best = { cost, date: d, start: a, end: a + len, over: over > 0 };
        }
      }
      return best;
    };
    let hitSlot = tryLen(L), shrink = false;
    if (!hitSlot && L > 45) { hitSlot = tryLen(Math.max(30, r5(L * 0.65))); shrink = !!hitSlot; }
    if (!hitSlot) { unplaced.push({ s, dl, why: dl >= from ? NO_ROOM : s.taskId ? "đã qua hạn" : "đã tới ngày thi" }); continue; }
    const ns = { ...s, date: hitSlot.date, start: hitSlot.start, end: hitSlot.end, status: "planned", moved: (s.moved || 0) + 1, ...(s.taskId && gone(tasks.find((x) => x.id === s.taskId)) ? { late: true } : {}) };
    put(ns); placed.push(ns); if (seq) floor.set(s.courseId, ns);
    moves.push({ id: s.id, s, to: ns, shrink, over: hitSlot.over, slack: diffDays(hitSlot.date, dl) });
  }
  // Hạn có nguy cơ: việc không xếp được, hoặc dời sát ngày hạn
  const risks = [];
  for (const u of unplaced) risks.push({ level: "high", taskId: u.s.taskId || null, courseId: u.s.courseId, date: u.dl, minutes: u.s.end - u.s.start });
  for (const m of moves) if (m.to.late) risks.push({ level: "late", taskId: m.s.taskId, courseId: m.s.courseId, date: m.to.date, minutes: 0 }); else if (m.slack <= 0 && (m.s.taskId || courses.find((c) => c.id === m.s.courseId)?.examDate)) risks.push({ level: "warn", taskId: m.s.taskId || null, courseId: m.s.courseId, date: m.to.date, minutes: 0 });
  return { moves, unplaced, risks, load: Object.fromEntries(load) };
}

export const hitBy = (sessions, wins) => sessions.filter((s) => s.status === "planned" && wins.some((w) => w.date === s.date && s.start < w.end && w.start < s.end)).map((s) => s.id);

// ---------- Kịch bản một buổi học ----------
export function pagesOf(list) { // gộp nguồn thành [{d, p, to}]
  const m = new Map();
  for (const x of list) if (x && x.d && x.p) for (let p = x.p; p <= Math.min(x.to || x.p, x.p + 60); p++) (m.get(x.d) || m.set(x.d, new Set()).get(x.d)).add(p);
  const out = [];
  for (const [d, set] of m) {
    const ps = [...set].sort((a, b) => a - b); let a = ps[0], b = ps[0];
    for (const p of ps.slice(1).concat(Infinity)) { if (p <= b + 1) { b = p; continue; } out.push({ d, p: a, to: b }); a = b = p; }
  }
  return out;
}
const names = (xs, n = 3) => xs.slice(0, n).join("; ") + (xs.length > n ? ` và ${xs.length - n} ý nữa` : "");
const slice = (a, [k, n] = [1, 1]) => (n < 2 || !a.length ? a : a.length < n ? [a[Math.min(k, a.length) - 1]] : a.slice(Math.floor(((k - 1) * a.length) / n), Math.floor((k * a.length) / n))); // ít mục hơn số phần thì buổi nào cũng có một mục
const cutText = (s, id) => { const c = cutOf(s, id); return c ? ` (${c[0]}/${c[1]})` : ""; };

export function sessionScript(s, D) { // D: {topics:Map(id->{t,h}), chapters:Map, course, task}
  const L = s.end - s.start, blocks = [], gaps = [];
  let at = s.start;
  const add = (min, k, t, d, extra = {}) => { if (min >= 5) { blocks.push({ a: at, b: at + min, k, t, d, ...extra }); at += min; } };
  const course = D.course?.name || "";
  if (s.kind === "task") {
    const t = D.task, part = s.parts ? ` (buổi ${s.part}/${s.parts})` : "";
    const warm = L >= 60 ? 10 : 5;
    if (["quiz", "midterm", "final"].includes(t?.type)) {
      add(warm, "review", "Viết ra giấy những ý chính còn nhớ", "Chỗ nào không nhớ thì đánh dấu, ôn chỗ đó trước.");
      add(L - warm - 10, "practice", `Ôn cho: ${t.title}${part}`, t.desc ? cut(t.desc, 160) : "Làm lại bài tập và ví dụ trên lớp, không nhìn lời giải.", { src: (t.docs || []).map((d) => ({ d, p: 1, whole: true })) });
      add(10, "quiz", "Tự kiểm tra: giải lại hai câu vừa sai", "Còn sai thì ghi lại để hỏi giảng viên hoặc Tutor.");
      return { goal: `Sẵn sàng cho “${t.title}”${part}`, blocks, formulas: [], exercises: [], docs: [], outcome: "Biết rõ phần nào đã chắc, phần nào còn phải ôn.", gaps };
    }
    add(warm, "review", "Đọc lại đề và phần đã làm", "Ghi ra 1 câu: hết buổi này phải xong cái gì.");
    add(L - warm - 10, "practice", `Làm: ${t?.title || "bài tập"}${part}`, t?.desc ? cut(t.desc, 160) : "", { src: (t?.docs || []).map((d) => ({ d, p: 1, whole: true })) });
    add(10, "quiz", "Soát lại và cập nhật tiến độ", "Đánh dấu trạng thái ở mục Việc và deadline.");
    return { goal: `Xong phần việc của “${t?.title || "bài tập"}”${part}`, blocks, formulas: [], exercises: [], docs: [], outcome: "Có phần bài làm lưu lại, biết rõ còn gì phải làm.", gaps };
  }
  const chaps = (s.chapterIds || (s.chapterId ? [s.chapterId] : [])).map((id) => D.chapters.get(id)).filter(Boolean), forExam = D.exam ? `, trước kỳ thi ${dm(D.exam.date)}` : "";
  if (s.kind === "mock") {
    const work = r5(L * 0.65);
    add(work, "practice", `Làm đề mô phỏng số ${s.mock || 1}, ${work} phút, không mở tài liệu`, `Phủ ${chaps.length} chương của ${course}.`, { gen: "mock" });
    add(L - work, "review", "Chữa từng câu sai", "Mở nguồn của câu sai, ghi lý do sai vào ghi chú.");
    return { goal: `Làm trọn một đề ${course} đúng giờ${forExam}`, blocks, formulas: [], exercises: [], docs: [], outcome: "Biết điểm hiện tại và danh sách phần còn yếu.", gaps };
  }
  if (s.kind === "review") {
    const lv = (t) => (D.prog?.[t.id]?.bad ? D.prog[t.id].m ?? 50 : 100), tp = chaps.flatMap((h) => h.topics || []).sort((a, b) => lv(a) - lv(b)), weak = tp.filter((t) => lv(t) < 75), fm = tp.flatMap((t) => t.fml || []), ex = tp.flatMap((t) => t.ex || []);
    const a = r5(L * 0.3), c = 10, b = L - a - c;
    add(a, "review", `Nhớ lại ${names(chaps.map((h) => `Chương ${h.no}: ${h.title}`), 2)}`, `Che tài liệu, tự viết ra ý chính trước rồi mới mở ra so.${weak.length ? ` Bắt đầu từ phần hay sai: ${names(weak.map((t) => t.title), 3)}.` : ""}`, { ids: tp.map((t) => t.id), src: pagesOf(tp.flatMap((t) => t.src || [])).slice(0, 4) });
    add(b, "practice", ex.length ? `Giải lại ${Math.min(3, ex.length)} dạng bài chính` : "Luyện 8 câu trộn các chủ đề", names(ex.map((e) => e.t), 3), ex.length ? { src: pagesOf(ex.slice(0, 3)) } : { gen: "review" });
    add(c, "quiz", "Lật flashcard đến hạn và 5 câu kiểm tra", "", { gen: "quiz" });
    return { goal: `Ôn chắc ${names(chaps.map((h) => h.title), 2)}${forExam}`, blocks, formulas: fm.slice(0, 8), exercises: ex.slice(0, 3), docs: pagesOf(tp.flatMap((t) => t.src || [])), outcome: "Đúng ít nhất 4/5 câu cuối buổi.", gaps };
  }
  // Buổi học kiến thức mới
  const tps = (s.topicIds || []).map((id) => D.topics.get(id)).filter(Boolean).map((x) => x.t);
  const cons = tps.flatMap((t) => slice(t.con?.length ? t.con : [{ t: t.title, ...(t.src?.[0] || {}) }], cutOf(s, t.id) || undefined));
  const exs = tps.flatMap((t) => slice(t.ex || [], cutOf(s, t.id) || undefined)), fms = tps.flatMap((t) => t.fml || []);
  const src = pagesOf([...tps.flatMap((t) => t.src || []), ...cons]);
  if (!src.length) gaps.push(`“${names(tps.map((t) => t.title), 2)}” chưa có tài liệu nguồn. Tải giáo trình hoặc slide để có số trang và bài tập cụ thể.`);
  const revs = (s.rev || []).map((id) => D.topics.get(id)?.t).filter(Boolean), pre = [...new Set(tps.flatMap((t) => t.pre || []))];
  const tiny = L < 30, rv = tiny ? 0 : revs.length ? clamp(r5(L * 0.13), 10, 15) : pre.length ? 10 : 5, qz = tiny ? 5 : clamp(r5(L * 0.13), 5, 15);
  let pr = tiny ? 0 : r5((L - rv - qz) * (exs.length ? 0.38 : 0.28)), ln = L - rv - qz - pr;
  const rest = L >= 100 ? 10 : 0; ln -= rest;
  if (revs.length) add(rv, "review", `Ôn lại: ${names(revs.map((t) => t.title), 2)}`, "Tự nhớ trong 2 phút rồi mới mở tài liệu.", { src: pagesOf(revs.flatMap((t) => t.src || [])).slice(0, 2), ids: s.rev });
  else if (pre.length) add(rv, "review", `Kiến thức nền cần có: ${names(pre, 3)}`, "Chưa chắc phần nào thì hỏi Tutor ngay ở bước này.");
  else add(rv, "review", "Xem nhanh toàn cảnh chủ đề", "Lướt tiêu đề và hình trước khi đọc kỹ.");
  const n = Math.min(cons.length, ln >= 75 ? 3 : ln >= 40 ? 2 : 1) || 1;
  for (let i = 0; i < n; i++) {
    const g = cons.slice(Math.floor((i * cons.length) / n), Math.floor(((i + 1) * cons.length) / n));
    const m = i === n - 1 ? ln - r5(ln / n) * (n - 1) : r5(ln / n);
    add(m, "learn", `Học: ${names(g.map((c) => c.t), 3)}`, "", { src: pagesOf(g.some((c) => c.p) ? g : tps.flatMap((t) => t.src || [])).slice(0, 3) });
    if (rest && i === Math.floor((n - 1) / 2)) add(rest, "break", "Nghỉ, rời màn hình", "");
  }
  if (exs.length) add(pr, "practice", `Làm ${exs.length > 4 ? 4 : exs.length} bài tập trong tài liệu`, names(exs.map((e) => e.t), 4), { src: pagesOf(exs.slice(0, 4)) });
  else add(pr, "practice", `Luyện tập: ${names(tps.map((t) => t.title), 1)}`, "Tài liệu chưa có bài tập cho phần này. AI tạo câu hỏi từ đúng các trang vừa học.", { gen: "practice" });
  add(s.end - at, "quiz", "Kiểm tra cuối buổi: 5 câu", "Đúng từ 4 câu là đạt. Dưới 4 câu, app đề xuất thêm một buổi ôn phần này.", { gen: "quiz" });
  const key = names(cons.map((c) => c.t), 2);
  return {
    goal: `Hiểu và dùng được: ${key}${s.parts > 1 ? ` (phần ${s.part}/${s.parts})` : ""}`, blocks, formulas: fms.slice(0, 8), exercises: exs.slice(0, 6), docs: src,
    outcome: `Tự giải thích lại được ${key.toLowerCase()}, đúng ít nhất 4/5 câu cuối buổi.`, gaps,
  };
}

export const sessionTitle = (s, D) => {
  if (s.kind === "task") return (D.task?.title || "Làm bài tập") + (s.late ? " (làm bù)" : "");
  if (s.kind === "mock") return D.exam ? `Đề mô phỏng cho kỳ thi ${dm(D.exam.date)}` : `Đề mô phỏng số ${s.mock || 1}`;
  if (s.kind === "review") return `${D.exam ? `Ôn thi ${dm(D.exam.date)}: ` : "Ôn "}${names((s.chapterIds || []).map((id) => D.chapters.get(id)).filter(Boolean).map((h) => `chương ${h.no}`), 3)}`;
  const t = (s.topicIds || []).map((id) => { const x = D.topics.get(id)?.t.title; return x && x + cutText(s, id); }).filter(Boolean);
  return (s.again ? "Ôn lại: " : "") + (t.length ? names(t, 2) : "Buổi tự học");
};
