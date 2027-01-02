// Đồng hồ Pomodoro chạy xuyên trang, nhớ trạng thái khi tải lại.
import { logStudy, settings, pushNoti } from "./data.js";
import { toast } from "./ui.js";
import { S } from "./store.js";
import { ymd } from "./util.js";

const K = "slos:timer", subs = new Set();
const blank = { on: false, phase: "work", end: 0, left: null, from: 0, acc: 0, ctx: null, n: 0, len: null }; // len: số phút của riêng hiệp này, khi khác cài đặt
const kept = () => { try { const x = localStorage.getItem(K); return x ? { ...blank, ...JSON.parse(x) } : null; } catch { return null; } };
export let T = kept() || { ...blank };
const save = () => { try { localStorage.setItem(K, JSON.stringify(T)); } catch { /* bỏ qua */ } subs.forEach((f) => f()); };
export const onTimer = (f) => { subs.add(f); return () => subs.delete(f); };
const full = (p) => (p === "work" ? settings().pomo.work : settings().pomo.rest) * 60000;
export const leftMs = () => (T.on ? Math.max(0, T.end - Date.now()) : T.left ?? full(T.phase));
export const worked = () => T.acc + (T.on && T.phase === "work" ? Math.min(Date.now(), T.end) - T.from : 0);

// min: số phút của riêng lần này, luôn bắt đầu hiệp mới.
export function start(ctx, min) { if (min || (ctx && JSON.stringify(ctx) !== JSON.stringify(T.ctx))) { if (T.on) T = { ...T, acc: worked(), on: false }; flush(); T = { ...blank, ctx: ctx || null, demo: S.mode === "demo", ...(min ? { len: min, left: min * 60000 } : {}) }; } if (!T.on) { const l = leftMs(); T = { ...T, on: true, end: Date.now() + l, from: Date.now(), left: null }; } save(); }
export function pause() { if (!T.on) return; T = { ...T, acc: worked(), left: leftMs(), on: false }; flush(); save(); }
// Ghi số phút tập trung thật vào lịch sử, đúng ngày giờ đã học kể cả khi hôm sau mới mở lại trang; bỏ qua mẩu dưới 1 phút.
function flush(at = Date.now()) { const m = Math.round(worked() / 60000), d = new Date(at); if (m >= 1 && !!T.demo === (S.mode === "demo")) logStudy({ min: m, kind: "focus", date: ymd(d), at: d.getHours() * 60 + d.getMinutes(), ...(T.ctx || {}) }); T.acc = 0; if (T.on) T.from = Date.now(); return m; }
export function stop() { const at = T.on ? Math.min(Date.now(), T.end) : Date.now(); if (T.on) T = { ...T, acc: worked(), on: false }; const m = flush(at); T = { ...blank }; save(); return m; }
export function skip() { if (T.phase === "work") { T.acc = worked(); T.on = false; flush(); } T = { ...T, phase: T.phase === "work" ? "rest" : "work", on: false, left: null, acc: 0, len: null }; save(); }
setInterval(() => {
  if (S.mode === "boot") return;
  if (T.on && Date.now() >= T.end) {
    // Mở hai thẻ cùng lúc: thẻ kia đã ghi rồi thì chỉ lấy trạng thái mới, không ghi thêm lần nữa.
    const c = kept(); if (c && (!c.on || c.end !== T.end)) { T = c; subs.forEach((f) => f()); return; }
    const was = T.phase, len = T.len || settings().pomo.work; if (was === "work") { const at = T.end; T.acc = worked(); T.on = false; flush(at); }
    T = { ...T, phase: was === "work" ? "rest" : "work", n: T.n + (was === "work" ? 1 : 0), on: false, left: null, acc: 0, len: null }; save();
    const t = was === "work" ? `Hết ${len} phút tập trung. Nghỉ ${settings().pomo.rest} phút.` : "Hết giờ nghỉ. Quay lại học thôi."; toast(t, { ms: 9000 });
    pushNoti({ title: was === "work" ? "Hết giờ tập trung" : "Hết giờ nghỉ", body: was === "work" ? `Nghỉ ${settings().pomo.rest} phút.` : "Quay lại học thôi.", key: "pomo", to: T.ctx?.sessionId ? `session-${T.ctx.sessionId}` : "home" });
  } else if (T.on) subs.forEach((f) => f());
}, 1000);
addEventListener("storage", (e) => { if (e.key === K) { T = kept() || { ...blank }; subs.forEach((f) => f()); } });
