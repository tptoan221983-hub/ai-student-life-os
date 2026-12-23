// Lặp lại ngắt quãng (biến thể SM-2). Điểm: 0 quên, 1 khó, 2 nhớ, 3 dễ.
import { addDays, today } from "../util.js";

export const newState = () => ({ ef: 2.5, iv: 0, n: 0, due: null, lapses: 0 });

export function review(st, g, day = today()) {
  const s = { ...newState(), ...(st || {}) };
  if (g === 0) { s.n = 0; s.iv = 0; s.lapses += 1; s.ef = Math.max(1.3, s.ef - 0.2); s.due = day; s.last = day; return s; }
  s.ef = Math.max(1.3, s.ef + [0, -0.15, 0, 0.1][g]);
  if (s.n === 0) s.iv = [0, 1, 1, 3][g];
  else if (s.n === 1) s.iv = [0, 2, 3, 6][g];
  else s.iv = Math.max(s.iv + 1, Math.round(s.iv * (g === 1 ? 1.2 : g === 3 ? s.ef * 1.25 : s.ef)));
  s.iv = Math.min(s.iv, 180);
  s.n += 1; s.due = addDays(day, s.iv); s.last = day;
  return s;
}
export const isDue = (card, day = today()) => !card.s?.due || card.s.due <= day;
export const known = (card) => (card.s?.n || 0) >= 2;
export const nextLabel = (card, g, day) => { const iv = review(card.s, g, day).iv; return iv === 0 ? "lại ngay" : iv === 1 ? "1 ngày" : `${iv} ngày`; };
