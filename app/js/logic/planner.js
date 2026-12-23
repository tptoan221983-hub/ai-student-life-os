// Study Planner Agent – phần xếp lịch. Quy tắc cố định, chạy tại chỗ, có test:
// không trùng lịch, không vượt trần giờ mỗi ngày, chừa ngày nghỉ, chừa ngày ôn trước thi.
// Nội dung từng buổi lấy từ cấu trúc môn học mà Academic Agent đọc ra từ tài liệu.
import { uid, addDays, diffDays, dow, range, maxDate, minDate, clamp, sum, cut } from "../util.js";
import { freeSlots } from "./schedule.js";

export const LEVELS = ["", "Mất gốc", "Yếu", "Trung bình", "Khá", "Giỏi"];
export const DEFAULT_CFG = {
  avail: { 1: [[1140, 1320]], 2: [[1140, 1320]], 3: [[1140, 1320]], 4: [[1140, 1320]], 5: [[1140, 1320]], 6: [[510, 690], [840, 1020]], 7: [] },
  maxDaily: { 1: 150, 2: 150, 3: 150, 4: 150, 5: 150, 6: 240, 7: 0 },
  sessionLen: 90, breakLen: 15, buffer: 7, useFlex: false,
};
export const TASK_EST = { hw: 90, group: 180, big: 360, report: 240, talk: 150, quiz: 120, midterm: 0, final: 0, personal: 45 };

const LV = [1, 1.4, 1.2, 1, 0.85, 0.7], DF = [1, 0.85, 0.92, 1, 1.12, 1.25];
const r5 = (x) => Math.max(5, Math.round(x / 5) * 5);
const MIN = 30;

export function estimate(topic, course, prog) {
  const base = clamp(topic.min || 60, 20, 240) * LV[course.level || 3] * DF[course.difficulty || 3];
  return Math.max(MIN, r5(base * (prog?.st === 1 ? 0.6 : 1)));
}

const blockersOf = (occs, cfg, pad = 10) => {
  const m = new Map();
  for (const o of occs) {
    if (o.kind === "busyflex" && cfg.useFlex) continue;
    const p = o.kind === "class" || o.kind === "exam" || o.kind === "work" ? pad : 0;
    (m.get(o.date) || m.set(o.date, []).get(o.date)).push({ start: o.start - p, end: o.end + p });
  }
  return m;
};

export function buildPlan(ctx) {
  const { from, nowMin = 0, courses, chapters, progress = {}, tasks = [], occs = [], keep = [] } = ctx;
  const cfg = { ...DEFAULT_CFG, ...ctx.cfg };
  const exams = courses.map((c) => c.examDate).filter((d) => d && d > from);
  const soft = ctx.semesterEnd && ctx.semesterEnd > from ? ctx.semesterEnd : addDays(from, 55);
  const noExam = courses.some((c) => !c.examDate || c.examDate <= from);
  const dues = tasks.map((t) => t.due).filter((d) => d && d >= from);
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

  // Hàng đợi việc cần học
  const Q = [];
  for (const c of courses) {
    const prog = progress[c.id]?.t || {}, exam = c.examDate && c.examDate > from ? c.examDate : null;
    const chs = chapters.filter((h) => h.courseId === c.id).sort((a, b) => a.no - b.no);
    const items = chs.flatMap((h) => (h.topics || []).filter((t) => prog[t.id]?.st !== 2).map((t) => { const m = estimate(t, c, prog[t.id]); return { t, h, m, all: m }; }));
    const hard = exam ? addDays(exam, -1) : soft;
    const n = diffDays(from, hard) + 1;
    const buf = exam ? clamp(Math.round(n * 0.25), n > 2 ? 1 : 0, cfg.buffer) : 0;
    const by = maxDate(from, addDays(hard, -buf));
    const w = 1 + 0.08 * ((c.credits || 3) - 3) + 0.06 * ((c.difficulty || 3) - 3) + 0.08 * clamp((c.targetScore || 7) - 7, -1, 2.5);
    if (items.length) Q.push({ type: "learn", c, items, by, hard, w, left: sum(items, (i) => i.m) });
    if (exam && chs.length) {
      const parts = chs.length > 6 ? chunk(chs, Math.ceil(chs.length / 6)) : chs.map((h) => [h]);
      const rv = parts.map((hs) => ({ kind: "review", hs, m: 45, all: 45 }));
      const mocks = Array.from({ length: n >= 14 ? 2 : 1 }, (_, i) => ({ kind: "mock", i: i + 1, hs: chs, m: 90, all: 90 }));
      const list = n >= 14 ? [mocks[0], ...rv, mocks[1]] : [...rv, ...mocks];
      Q.push({ type: "review", c, items: list, from: buf ? addDays(by, 1) : by, by: hard, hard, w, left: sum(list, (i) => i.m) });
    }
  }
  for (const t of tasks) {
    if (t.status === "done" || !t.due || t.due < from || !["hw", "group", "big", "report", "talk", "quiz", "personal"].includes(t.type)) continue;
    const m = Math.max(0, r5((t.est ?? TASK_EST[t.type] ?? 60) - (t.spent || 0)));
    if (m < 15) continue;
    const hard = t.due;
    Q.push({ type: "task", t, c: courses.find((c) => c.id === t.courseId) || null, items: [{ m, all: m }], by: t.due > from ? addDays(t.due, -1) : t.due, hard, w: 1.1 + 0.12 * ((t.pri || 2) - 2), left: m });
  }

  // Quá tải thì học phần trọng tâm trước
  const load = Q.filter((q) => q.type !== "review").sort((a, b) => (a.by < b.by ? -1 : 1));
  let cum = 0; const tight = new Set();
  load.forEach((q, i) => { cum += q.left; if (cum > capBetween(from, q.hard)) load.slice(0, i + 1).forEach((x) => tight.add(x)); });
  for (const q of tight) if (q.type === "learn") q.items = [3, 2, 1].flatMap((p) => q.items.filter((i) => (i.t.pri || 2) === p));

  const out = [], hist = {};
  for (const c of courses) {
    const pr = progress[c.id]?.t || {};
    hist[c.id] = Object.entries(pr).filter(([, v]) => v.st === 2).map(([id, v]) => ({ id, at: v.last || from, n: v.m >= 80 ? 2 : 0 }));
  }

  for (const d of dates) {
    const D = day.get(d);
    let left = D.cap; const seen = new Map(); let last = null;
    for (const [s0, s1] of D.slots) {
      let a = s0;
      while (s1 - a >= MIN && left >= MIN) {
        const room = Math.min(s1 - a, left);
        const cand = Q.filter((q) => q.left > 0 && d >= (q.from || from) && d <= q.hard && !(q.type === "task" && d === q.t.due && a + MIN > minOf(q.t.dueTime) - 15))
          .map((q) => {
            const cap = d > q.by ? 30 : Math.max(30, capBetween(d, q.by) - (D.cap - left));
            const k = q.c?.id || q.t?.id, n = seen.get(k) || 0;
            const variety = q.type === "task" ? 1 : (n === 0 ? 1 : n === 1 ? 0.5 : 0.25) * (last === k ? 0.8 : 1);
            const rush = q.type === "task" && diffDays(d, q.hard) <= 2 ? 1.6 : 1;
            return { q, s: (q.left / cap) * q.w * variety * rush };
          }).sort((x, y) => y.s - x.s);
        if (!cand.length) break;
        const { q } = cand[0], it = q.items[0], lim = Math.min(room, cfg.sessionLen);
        let len = it.m <= lim ? it.m : it.m - lim < 20 && it.m <= room ? it.m : it.m - lim < MIN ? Math.max(MIN, r5(it.m / 2)) : lim; // không để lại mẩu quá ngắn
        const ses = { id: uid(), date: d, start: a, courseId: q.c?.id || null, status: "planned" };
        const use = (x, m) => { x.m -= m; q.left -= m; if (x.m < 15) { q.left -= x.m; x.m = 0; q.items.shift(); } };
        if (q.type === "learn") {
          Object.assign(ses, { kind: "learn", chapterId: it.h.id, topicIds: [it.t.id] });
          use(it, len);
          while (q.items.length && len < lim - 20 && q.items[0].h.id === it.h.id && q.items[0].m <= lim - len && q.items[0].m === q.items[0].all) { const x = q.items[0]; len += x.m; ses.topicIds.push(x.t.id); use(x, x.m); }
          ses.rev = pickReview(hist[q.c.id], d, ses.topicIds);
          for (const id of ses.topicIds) if (!hist[q.c.id].some((h) => h.id === id)) hist[q.c.id].push({ id, at: d, n: 0 });
        } else if (q.type === "review") {
          Object.assign(ses, { kind: it.kind, chapterIds: it.hs.map((h) => h.id), topicIds: [], ...(it.kind === "mock" ? { mock: it.i } : {}) });
          use(it, len);
        } else { Object.assign(ses, { kind: "task", taskId: q.t.id, topicIds: [] }); use(it, len); }
        ses.end = a + len;
        out.push(ses);
        const k = q.c?.id || q.t?.id;
        seen.set(k, (seen.get(k) || 0) + 1); last = k;
        a += len + cfg.breakLen; left -= len;
      }
    }
  }

  // Đánh số phần cho chủ đề hoặc bài tập phải chia nhiều buổi
  const groups = {};
  for (const s of out) { const k = s.kind === "task" ? s.taskId : s.kind === "learn" && s.topicIds.length === 1 ? s.topicIds[0] : null; if (k) (groups[k] ||= []).push(s); }
  for (const g of Object.values(groups)) if (g.length > 1) g.forEach((s, i) => { s.part = i + 1; s.parts = g.length; });

  const short = Q.filter((q) => q.left >= 15).map((q) => ({ type: q.type, courseId: q.c?.id || null, taskId: q.t?.id || null, minutes: Math.round(q.left), topics: q.type === "learn" ? q.items.map((i) => i.t.title) : [] }));
  const per = {};
  for (const c of courses) {
    const mine = out.filter((s) => s.courseId === c.id && s.kind !== "task"), learn = mine.filter((s) => s.kind === "learn");
    const chapterEnd = {};
    for (const s of learn) chapterEnd[s.chapterId] = s.date;
    per[c.id] = { minutes: sum(mine, (s) => s.end - s.start), sessions: mine.length, learnEnd: learn.at(-1)?.date || null, chapterEnd, tight: [...tight].some((q) => q.c?.id === c.id && q.type === "learn") };
  }
  return { from, horizon, sessions: out, short, per, capacity: acc, minutes: sum(out, (s) => s.end - s.start) };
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
export function reschedule(ctx) {
  const base = place(ctx, false), extra = (r) => ({ ...r, extra: r.moves.filter((m) => !ctx.affected.includes(m.id)).length });
  if (!disorder(ctx.sessions, base.moves, ctx.from).size) return base;
  if (ctx.keepOrder === false) return { ...base, swapped: true };
  const cutMost = (r) => Math.max(0, ...r.moves.map((m) => m.s.end - m.s.start - (m.to.end - m.to.start)));
  const a = extra(reseat(ctx, base)); if (a.extra <= 6 && cutMost(a) <= 30) return a;
  // Khung quá lệch độ dài so với bài: thử dời cả buổi cùng môn, giữ nguyên độ dài.
  const set = new Set(ctx.affected); let more = disorder(ctx.sessions, base.moves, ctx.from);
  for (let i = 0; i < 4 && more.size; i++) {
    more.forEach((id) => set.add(id)); const r = place({ ...ctx, affected: [...set], own: ctx.affected }, true);
    r.moves = r.moves.filter((m) => ctx.affected.includes(m.id) || slotKey(m.s) !== slotKey(m.to) || m.shrink);
    if (r.unplaced.length > base.unplaced.length || r.moves.length > base.moves.length + 4) break;
    more = disorder(ctx.sessions, r.moves, ctx.from); if (!more.size) return extra(r);
  }
  return a.extra <= 10 ? a : { ...base, swapped: true };
}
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
  const deadline = (s) => {
    const t = s.taskId && tasks.find((x) => x.id === s.taskId);
    if (t?.due) return t.due;
    const c = courses.find((x) => x.id === s.courseId);
    return c?.examDate && c.examDate > from ? addDays(c.examDate, -1) : addDays(from, 21);
  };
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
          if (t && t.due === d && a + len > minOf(t.dueTime)) continue;
          const same = placed.some((x) => x.date === d && x.courseId === s.courseId && x.kind !== "task");
          const cost = Math.abs(diffDays(base, d)) + (over > 0 ? 4 + over / 15 : (now / cap) * 1.5) + (same ? 1.2 : 0) + (next && d > next.date ? 3 : 0) + (b - a - len) / 600;
          if (!best || cost < best.cost - 1e-9) best = { cost, date: d, start: a, end: a + len, over: over > 0 };
        }
      }
      return best;
    };
    let hitSlot = tryLen(L), shrink = false;
    if (!hitSlot && L > 45) { hitSlot = tryLen(Math.max(30, r5(L * 0.65))); shrink = !!hitSlot; }
    if (!hitSlot) { unplaced.push({ s, dl, why: dl < from ? "đã qua hạn" : "không còn khung trống trước hạn" }); continue; }
    const ns = { ...s, date: hitSlot.date, start: hitSlot.start, end: hitSlot.end, status: "planned", moved: (s.moved || 0) + 1 };
    put(ns); placed.push(ns); if (seq) floor.set(s.courseId, ns);
    moves.push({ id: s.id, s, to: ns, shrink, over: hitSlot.over, slack: diffDays(hitSlot.date, dl) });
  }
  // Hạn có nguy cơ: việc không xếp được, hoặc dời sát ngày hạn
  const risks = [];
  for (const u of unplaced) risks.push({ level: "high", taskId: u.s.taskId || null, courseId: u.s.courseId, date: u.dl, minutes: u.s.end - u.s.start });
  for (const m of moves) if (m.slack <= 0 && (m.s.taskId || courses.find((c) => c.id === m.s.courseId)?.examDate)) risks.push({ level: "warn", taskId: m.s.taskId || null, courseId: m.s.courseId, date: m.to.date, minutes: 0 });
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
const slice = (a, k, n) => (!n || n < 2 ? a : a.slice(Math.floor(((k - 1) * a.length) / n), Math.floor((k * a.length) / n)));

export function sessionScript(s, D) { // D: {topics:Map(id->{t,h}), chapters:Map, course, task}
  const L = s.end - s.start, blocks = [], gaps = [];
  let at = s.start;
  const add = (min, k, t, d, extra = {}) => { if (min >= 5) { blocks.push({ a: at, b: at + min, k, t, d, ...extra }); at += min; } };
  const course = D.course?.name || "";
  if (s.kind === "task") {
    const t = D.task, part = s.parts ? ` (buổi ${s.part}/${s.parts})` : "";
    const warm = L >= 60 ? 10 : 5;
    add(warm, "review", "Đọc lại đề và phần đã làm", "Ghi ra 1 câu: hết buổi này phải xong cái gì.");
    add(L - warm - 10, "practice", `Làm: ${t?.title || "bài tập"}${part}`, t?.desc ? cut(t.desc, 160) : "", { src: (t?.docs || []).map((d) => ({ d, p: 1 })) });
    add(10, "quiz", "Soát lại và cập nhật tiến độ", "Đánh dấu trạng thái ở mục Việc và deadline.");
    return { goal: `Xong phần việc của “${t?.title || "bài tập"}”${part}`, blocks, formulas: [], exercises: [], docs: [], outcome: "Có phần bài làm lưu lại, biết rõ còn gì phải làm.", gaps };
  }
  const chaps = (s.chapterIds || (s.chapterId ? [s.chapterId] : [])).map((id) => D.chapters.get(id)).filter(Boolean);
  if (s.kind === "mock") {
    const work = r5(L * 0.65);
    add(work, "practice", `Làm đề mô phỏng số ${s.mock || 1}, ${work} phút, không mở tài liệu`, `Phủ ${chaps.length} chương của ${course}.`, { gen: "mock" });
    add(L - work, "review", "Chữa từng câu sai", "Mở nguồn của câu sai, ghi lý do sai vào ghi chú.");
    return { goal: `Làm trọn một đề ${course} đúng giờ`, blocks, formulas: [], exercises: [], docs: [], outcome: "Biết điểm hiện tại và danh sách phần còn yếu.", gaps };
  }
  if (s.kind === "review") {
    const lv = (t) => (D.prog?.[t.id]?.bad ? D.prog[t.id].m ?? 50 : 100), tp = chaps.flatMap((h) => h.topics || []).sort((a, b) => lv(a) - lv(b)), weak = tp.filter((t) => lv(t) < 75), fm = tp.flatMap((t) => t.fml || []), ex = tp.flatMap((t) => t.ex || []);
    const a = r5(L * 0.3), c = 10, b = L - a - c;
    add(a, "review", `Nhớ lại ${names(chaps.map((h) => `Chương ${h.no}: ${h.title}`), 2)}`, `Che tài liệu, tự viết ra ý chính trước rồi mới mở ra so.${weak.length ? ` Bắt đầu từ phần hay sai: ${names(weak.map((t) => t.title), 3)}.` : ""}`, { ids: tp.map((t) => t.id), src: pagesOf(tp.flatMap((t) => t.src || [])).slice(0, 4) });
    add(b, "practice", ex.length ? `Giải lại ${Math.min(3, ex.length)} dạng bài chính` : "Luyện 8 câu trộn các chủ đề", names(ex.map((e) => e.t), 3), ex.length ? { src: pagesOf(ex.slice(0, 3)) } : { gen: "review" });
    add(c, "quiz", "Lật flashcard đến hạn và 5 câu kiểm tra", "", { gen: "quiz" });
    return { goal: `Ôn chắc ${names(chaps.map((h) => h.title), 2)}`, blocks, formulas: fm.slice(0, 8), exercises: ex.slice(0, 3), docs: pagesOf(tp.flatMap((t) => t.src || [])), outcome: "Đúng ít nhất 4/5 câu cuối buổi.", gaps };
  }
  // Buổi học kiến thức mới
  const tps = (s.topicIds || []).map((id) => D.topics.get(id)).filter(Boolean).map((x) => x.t);
  const cons = slice(tps.flatMap((t) => (t.con?.length ? t.con : [{ t: t.title, ...(t.src?.[0] || {}) }])), s.part, s.parts);
  const exs = slice(tps.flatMap((t) => t.ex || []), s.part, s.parts), fms = tps.flatMap((t) => t.fml || []);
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
  if (s.kind === "task") return D.task?.title || "Làm bài tập";
  if (s.kind === "mock") return `Đề mô phỏng số ${s.mock || 1}`;
  if (s.kind === "review") return `Ôn ${names((s.chapterIds || []).map((id) => D.chapters.get(id)).filter(Boolean).map((h) => `chương ${h.no}`), 3)}`;
  const t = (s.topicIds || []).map((id) => D.topics.get(id)?.t.title).filter(Boolean);
  return (s.again ? "Ôn lại: " : "") + (t.length ? names(t, 2) : "Buổi tự học") + (s.parts > 1 ? ` (${s.part}/${s.parts})` : "");
};
