// Diễn biến một buổi tập có hướng dẫn: danh sách bước và các phép chuyển trạng thái. Thuần hàm, giờ truyền từ ngoài vào để thử được.
// mode: wait chờ người tập bấm; ready đếm 5 giây chuẩn bị; run đang đếm; rest nghỉ giữa hiệp; pause tạm dừng; rate chấm mức gắng sức.
import { EX } from "./moves.js";
import { worth } from "./fit.js";

export const READY = 5000, LATE = 20000, GAP = 6e5;
export function stepsOf(s) {
  const out = [];
  for (const b of s.blocks) {
    if (b.segs) { out.push({ k: "run", b: b.id, bn: b.name, mode: b.mode, segs: b.segs, sec: b.min * 60 }); continue; }
    for (const it of b.items) {
      if (it.sets) for (let n = 1; n <= it.sets; n++) out.push({ k: "set", b: b.id, bn: b.name, id: it.id, slot: it.slot, n, of: it.sets, goal: it.goal, rest: it.rest, kg: it.kg ?? null, why: it.why || "" });
      else for (const side of EX[it.id].side ? [1, 2] : [0]) out.push({ k: "hold", b: b.id, bn: b.name, id: it.id, sec: it.sec, side });
    }
  }
  return out;
}
export const timed = (st) => st?.k === "set" && EX[st.id].u === "s";
const enter = (w, now, i, late) => { const st = w.steps[i], o = { ...w, i, side: 1, end: 0, left: null }; if (!st) return { ...o, i: w.steps.length, mode: "rate" }; if (st.k === "hold") return late ? { ...o, mode: "pause", sub: "run", left: st.sec * 1000 } : { ...o, mode: "ready", end: now + READY }; return { ...o, mode: "wait" }; };
// Cộng thời gian tập thật: quãng bỏ máy quá 10 phút thì không tính.
const mark = (w, now) => ({ ...w, used: (w.used || 0) + (now - w.last < GAP || w.steps[w.i]?.k === "run" ? Math.max(0, now - w.last) : 0), last: now });

export const begin = (s, now, o = {}) => enter({ v: 1, date: s.date, key: s.date, name: s.name, kind: s.kind, code: s.code, steps: stepsOf(s), got: {}, kg: {}, used: 0, last: now, t0: now, ...o }, now, 0);
const length = (w) => { const st = w.steps[w.i]; return (st.k === "set" ? st.goal : st.sec) * 1000; };
// Bấm bắt đầu: bài giữ có 5 giây chuẩn bị, tim mạch chạy ngay.
export function go(w, now) { if (w.mode === "pause") return { ...mark(w, now), mode: w.sub, end: now + w.left, left: null }; const st = w.steps[w.i]; return st.k === "run" ? { ...mark(w, now), mode: "run", end: now + length(w) } : { ...mark(w, now), mode: "ready", end: now + READY }; }
export const pause = (w, now) => (["ready", "run", "rest"].includes(w.mode) ? { ...mark(w, now), mode: "pause", sub: w.mode, left: Math.max(0, w.end - now), end: 0 } : w);
// Xong bước hiện tại. v: số lần hoặc số giây làm được. Giữa hai hiệp thì nghỉ, sang phần khác thì vào thẳng.
export function done(w0, now, v, late) {
  const w = mark(w0, now), st = w.steps[w.i], got = { ...w.got, [w.i]: v ?? (st.k === "set" ? st.goal : st.sec) }, nx = w.steps[w.i + 1], a = { ...w, got };
  return st.k === "set" && nx?.k === "set" && !late ? { ...a, i: w.i + 1, side: 1, mode: "rest", end: now + st.rest * 1000, left: null } : enter(a, now, w.i + 1, late);
}
export const more = (w, s = 15) => (w.mode === "rest" ? { ...w, end: w.end + s * 1000 } : w);
export const jump = (w, now, i) => enter(mark(w, now), now, Math.max(0, Math.min(w.steps.length, i)), true);
export const skip = (w, now) => { const st = w.steps[w.i]; let i = w.i + 1; while (st.id && w.steps[i]?.id === st.id && w.steps[i].b === st.b) i++; return enter(mark(w, now), now, i); };
// Dừng giữa chừng: bài giữ ghi số giây đã giữ, tim mạch ghi số giây đã đi.
export const stop = (w, now) => { const left = w.mode === "pause" ? (w.sub === "run" ? w.left : length(w)) : w.mode === "run" ? Math.max(0, w.end - now) : length(w); return done(w, now, Math.round((length(w) - left) / 1000)); };
// Gọi đều đặn: hết giờ thì chuyển bước. Mở lại máy sau khi ngủ lâu thì đứng chờ ở bước kế, không tự chạy hết bài.
export function tick(w, now) {
  if (!["ready", "run", "rest"].includes(w.mode) || now < w.end) return w;
  const late = now - w.end > LATE, st = w.steps[w.i];
  if (w.mode === "rest") return { ...mark(w, now), mode: "wait", end: 0 };
  if (w.mode === "ready") return late ? { ...mark(w, now), mode: "pause", sub: "run", left: length(w), end: 0 } : { ...mark(w, now), mode: "run", end: w.end + length(w) };
  if (timed(st) && EX[st.id].side && w.side === 1) return late ? { ...mark(w, now), side: 2, mode: "pause", sub: "run", left: length(w), end: 0 } : { ...mark(w, now), side: 2, mode: "ready", end: w.end + READY };
  return done(w, st.k === "run" ? w.end : now, undefined, late && st.k !== "run");
}
export const leftOf = (w, now) => (w.mode === "pause" ? w.left : w.end ? Math.max(0, w.end - now) : 0);
// Đang ở đoạn nào của phần tim mạch.
export function segAt(w, now) { const st = w.steps[w.i]; let at = st.sec - (w.mode === "wait" ? st.sec * 1000 : leftOf(w, now)) / 1000; for (let i = 0; i < st.segs.length; i++) { if (at < st.segs[i].s || i === st.segs.length - 1) return { i, seg: st.segs[i], left: Math.max(0, st.segs[i].s - at), next: st.segs[i + 1] || null }; at -= st.segs[i].s; } }
// Đổi bài giữa buổi: các hiệp chưa làm của bài cũ chuyển sang bài mới, mức mới.
export const swap = (w, id, lv) => { const cur = w.steps[w.i]; return { ...w, mode: w.mode === "rest" ? "rest" : "wait", steps: w.steps.map((s, i) => (i >= w.i && s.k === "set" && s.id === cur.id ? { ...s, id, goal: lv.goal, kg: lv.kg ?? null, why: lv.why || "" } : s)) }; };

// Kết quả buổi tập để lưu: chỉ ghi hiệp đã làm thật.
export function result(w) {
  const ex = []; let cardio = 0;
  w.steps.forEach((s, i) => { const v = w.got[i]; if (s.k === "run") { if (v) cardio += worth(s.segs, v); return; } if (s.k !== "set" || v == null) return; const e = ex.find((x) => x.id === s.id) || ex[ex.push({ id: s.id, slot: s.slot, goal: s.goal, plan: s.of, kg: EX[s.id].w ? w.kg[s.id] ?? s.kg : null, sets: [] }) - 1]; e.sets.push(v); });
  return { ex, cardio, min: Math.max(1, Math.round(w.used / 60000)), sets: ex.reduce((n, e) => n + e.sets.length, 0), all: w.steps.filter((s) => s.k === "set").length };
}
