// Vấn đáp: dọn câu hỏi và kết quả chấm của AI, rồi dẫn một buổi hỏi miệng từ câu đầu tới tổng kết.
// Thuần hàm: giờ, câu hỏi và kết quả chấm truyền từ ngoài vào để thử được. Không gọi AI, không đọc kho.
// mode: ask chờ trả lời; mark đang chờ AI chấm; self đã hiện đáp án, chờ sinh viên tự chấm; done xong.
import { norm, cut } from "../util.js";
import { numIn, listIn, textIn, textsIn } from "./clean.js";

export const LEVEL = { 1: "Dễ", 2: "Vừa", 3: "Khó" };
export const MARK = { ok: ["Đúng", "mint"], near: ["Đúng một phần", "lemon"], no: ["Chưa đúng", "rose"], skip: ["Bỏ qua", ""] };
export const MAX = { q: 10, tries: 2, key: 4, idle: 300000 };

// ---- Dọn dữ liệu của AI ----
// Câu để nghe phải có ý chấm. Số thứ tự AI tự thêm thì bỏ, vì app đọc "Câu 1" trước mỗi câu.
export function itemsIn(v, n) {
  const out = [], seen = new Set();
  for (const x of listIn(v, "q")) {
    const q = cut(textIn(x?.q).replace(/^\s*(?:(?:câu(?: hỏi)?|question)\s*)?\d+\s*[.:)]\s*/i, ""), 400), key = textsIn(x?.key ?? []).map((k) => cut(k, 200)).slice(0, MAX.key), k = norm(q).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (!k || !key.length || seen.has(k)) continue; seen.add(k); out.push({ q, key, ans: cut(textIn(x.ans), 700) || key.join("; "), hint: cut(textIn(x.hint), 300), t: numIn(x.t), s: textIn(x.s) });
  }
  return out.slice(0, n);
}
const none = (s) => (/^(khong( co)?( gi)?|none|null|n\/?a|-+)$/.test(norm(s).replace(/[.!]/g, "").trim()) ? "" : s);
// Kết quả chấm: hit là số thứ tự các ý đã nói đúng. Thiếu hit thì coi như chưa chấm được, không tự cho là sai.
export function markIn(v, item) {
  const x = Array.isArray(v) ? v[0] : v; if (!x || typeof x !== "object") return null;
  // AI có lúc viết hit thành "1, 2", ["(1)"] hoặc [true, false]: đều là danh sách ý đúng.
  const h = x.hit, raw = Array.isArray(h) ? (h.length && h.every((k) => typeof k === "boolean") ? h.flatMap((k, i) => (k ? [i + 1] : [])) : h) : typeof h === "number" ? [h] : typeof h === "string" && /\d/.test(h) ? h.split(/[^\d]+/).filter(Boolean) : null, act = ["mark", "hint", "ask", "skip"].includes(x.act) ? x.act : "mark", say = cut(textIn(x.say), 700);
  if (act === "mark" ? !raw : act !== "skip" && !say) return null;
  return { act, hit: [...new Set((raw || []).map(numIn))].filter((k) => Number.isInteger(k) && k >= 1 && k <= item.key.length).sort((a, b) => a - b), say, follow: cut(none(textIn(x.follow)), 300), wrong: cut(none(textIn(x.wrong)), 400), fix: cut(none(textIn(x.fix)), 400) };
}
// Chủ đề để hỏi: phần đã học trước, phần hay sai lên đầu; còn thiếu thì lấy từ đầu môn.
export function pickTopics(chapters, prog, n, rnd = Math.random) {
  const all = chapters.flatMap((h) => h.topics || []), P = prog?.t || {}, done = all.filter((t) => (P[t.id]?.st || 0) >= 1).map((t) => [t, (P[t.id].m ?? 50) + rnd() * 15]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  return [...done, ...all.filter((t) => !done.includes(t))].slice(0, n);
}

// ---- Lệnh nói ----
const HEAD = /^(?:(?:em|minh|toi|da|a|thoi|thay|co|ban|cho|xin|oi|ok|please|can you|could you|i need|sorry)\s+)+/, TAIL = /(?:\s+(?:di|nhe|nha|a|oi|voi|giup|em|minh|toi|cai|thoi|duoc khong|please|now))+$/;
const CMD = {
  repeat: ["doc lai", "nhac lai", "noi lai", "hoi lai", "lap lai", "doc lai cau hoi", "nhac lai cau hoi", "noi lai cau hoi", "nghe khong ro", "khong nghe ro", "repeat", "repeat the question", "repeat that", "repeat it", "say that again", "say it again", "again", "pardon"],
  skip: ["bo qua", "bo qua cau nay", "cau khac", "qua cau khac", "chuyen cau", "chuyen cau khac", "sang cau khac", "doi cau khac", "doi cau", "cau tiep", "cau tiep theo", "sang cau tiep", "sang cau tiep theo", "qua cau tiep theo", "skip", "skip it", "skip this", "skip this question", "next", "next question"],
  hint: ["goi y", "mot goi y", "goi y mot chut", "hint", "a hint", "give me a hint", "give me hint"],
  giveup: ["khong biet", "chiu", "chiu roi", "quen roi", "quen", "khong nho", "khong nho nua", "khong ro", "chua hoc", "chua hoc phan nay", "i don't know", "i dont know", "don't know", "no idea", "i have no idea", "i forgot"],
  stop: ["dung", "dung lai", "ket thuc", "nghi", "ket thuc buoi nay", "stop", "stop it", "finish", "quit"],
};
const WORD = new Map(Object.entries(CMD).flatMap(([k, xs]) => xs.map((x) => [x, k])));
export function command(text) { const s = norm(text).replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}']+/gu, " ").trim(), a = s.replace(TAIL, ""); return [s, a, s.replace(HEAD, ""), a.replace(HEAD, "")].map((x) => WORD.get(x)).find(Boolean) || null; }

// ---- Diễn biến ----
const tick = (w, now) => ({ ...w, used: w.used + Math.min(MAX.idle, Math.max(0, now - w.last)), last: now });
const add = (w, ...xs) => ({ ...w, log: [...w.log, ...xs.filter((x) => x.t)] });
const of = (w, i = w.i) => w.got[i] || { hit: [], n: 0, a: [] };
const put = (w, g) => ({ ...w, got: { ...w.got, [w.i]: g } });
const grade = (w, g) => { const p = g.hit.length / w.items[w.i].key.length; return { pt: +p.toFixed(2), v: p >= 0.75 && !g.wrong ? "ok" : p > 0 ? "near" : "no" }; };
const ask = (w) => add(w, { k: "q", t: w.items[w.i].q, i: w.i });
const next = (w0) => { const w = { ...w0, i: w0.i + 1, follow: "", mode: "ask" }; return w.i < w.items.length ? ask(w) : over(w); };
const over = (w) => { const d = { ...w, mode: "done", follow: "", i: w.items.length }; return add(d, { k: "end", t: endLine(d), i: d.i }); };

export const begin = (cfg, items, now) => ask({ v: 1, lang: "vi", ...cfg, items, got: {}, i: 0, mode: "ask", follow: "", log: [], said: 0, used: 0, last: now, t0: now, back: null });
const SAY = { ok: "Đúng rồi.", near: "Đúng một phần.", no: "Chưa đúng." };
// Sinh viên vừa trả lời. Giữ lại chỗ cũ để quay về khi máy nghe nhầm.
export function heard(w0, text, by, now) {
  const t = cut(text, 4000); if (w0.mode !== "ask" || !t) return w0; const w = tick(w0, now);
  return { ...add(w, { k: "me", t, i: w.i, by }), mode: "mark", back: { log: w.log.length, i: w.i, g: w.got[w.i] || null, follow: w.follow } };
}
export function marked(w0, r, now) {
  if (w0.mode !== "mark") return w0; const w = tick(w0, now), g = of(w), me = w.log.at(-1)?.t || "";
  if (r.act === "skip") return pass({ ...w, mode: "ask" });
  if (r.act !== "mark") return { ...add(put(w, { ...g, ...(r.act === "hint" ? { hint: true } : {}) }), { k: r.act === "hint" ? "hint" : "say", t: r.say, i: w.i }), mode: "ask" };
  const x = { ...g, hit: [...new Set([...g.hit, ...r.hit])].sort((a, b) => a - b), n: g.n + 1, a: [...g.a, cut(me, 900)], wrong: r.wrong, ...(r.fix ? { fix: r.fix } : {}), say: r.say }, m = grade(w, x);
  const told = add(put(w, x), { k: "say", t: r.say || SAY[m.v], i: w.i }, { k: "fix", t: r.fix, i: w.i });
  if (m.v !== "ok" && x.n < MAX.tries && r.follow) return { ...add(told, { k: "follow", t: r.follow, i: w.i }), mode: "ask", follow: r.follow };
  const end = put(told, { ...x, ...m }); return next(m.v === "ok" ? end : add(end, { k: "ans", t: w.items[w.i].ans, i: w.i, mute: true }));
}
export function hint(w0, now) { if (w0.mode !== "ask") return w0; const w = tick(w0, now), it = w.items[w.i]; return add(put(w, { ...of(w), hint: true }), { k: "hint", t: it.hint || `Câu trả lời có ${it.key.length} ý. Ý đầu bắt đầu bằng: ${it.key[0].split(/\s+/).slice(0, 3).join(" ")}…`, i: w.i }); }
const pass = (w) => next(add(put(w, { ...of(w), v: "skip", pt: 0 }), { k: "say", t: "Bỏ qua câu này.", i: w.i }));
export const skip = (w, now) => (w.mode === "ask" ? pass(tick(w, now)) : w);
export function giveUp(w0, now) { if (w0.mode !== "ask") return w0; const w = tick(w0, now), g = of(w); return next(add(put(w, { ...g, ...grade(w, g) }), { k: "ans", t: w.items[w.i].ans, i: w.i })); }
// Không có AI chấm: hiện và đọc đáp án, rồi sinh viên tự chấm.
export function reveal(w0, now) { if (!["ask", "mark"].includes(w0.mode)) return w0; const w = tick(w0, now), me = w0.mode === "mark" ? w.log.at(-1)?.t : ""; return { ...add(put(w, { ...of(w), a: me ? [...of(w).a, cut(me, 900)] : of(w).a }), { k: "ans", t: w.items[w.i].ans, i: w.i }), mode: "self" }; }
export const selfMark = (w, v, now) => (w.mode === "self" && MARK[v] ? next(put(tick(w, now), { ...of(w), v, pt: { ok: 1, near: 0.5 }[v] || 0, self: true })) : w);
export function undo(w, now) {
  const b = w.back; if (!b) return w; const got = { ...w.got }; for (const k of Object.keys(got)) if (+k >= b.i) delete got[k]; if (b.g) got[b.i] = b.g;
  return { ...tick(w, now), log: w.log.slice(0, b.log), said: b.log, got, i: b.i, follow: b.follow, mode: "ask", back: null };
}
// Dừng sớm: câu đang hỏi xoáy thì chốt theo ý đã nói, câu chưa trả lời thì bỏ ra ngoài.
export function finish(w0, now) {
  if (w0.mode === "done") return w0; let w = tick(w0, now); const g = of(w); if (!g.v && g.n > 0) w = put(w, { ...g, ...grade(w, g) });
  const n = w.items.filter((_, i) => w.got[i]?.v).length; return over({ ...w, items: w.items.slice(0, n), got: Object.fromEntries(Object.entries(w.got).filter(([k]) => +k < n)), back: null });
}

// ---- Phần đọc thành tiếng ----
export const ansName = (w) => (w.src === "free" ? "Trả lời mẫu" : "Đáp án"); // câu hỏi mở không có một đáp án duy nhất
export const unsaid = (w) => w.log.slice(w.said).filter((x) => x.k !== "me" && !x.mute);
export const said = (w) => (w.said === w.log.length ? w : { ...w, said: w.log.length });
export const linesOf = (xs, w) => xs.flatMap((x) => {
  const en = w.lang === "en"; if (x.k === "q") return [{ text: `${en ? "Question" : "Câu"} ${x.i + 1}. ${x.t}`, lang: w.lang }];
  if (x.k === "ans") return en ? [{ text: `${ansName(w)}:`, lang: "vi" }, { text: x.t, lang: "en" }] : [{ text: `${ansName(w)}: ${x.t}`, lang: "vi" }];
  return [{ text: x.t, lang: ["follow", "fix"].includes(x.k) ? w.lang : "vi" }];
});

// ---- Tổng kết ----
export function summary(w) { const s = { n: 0, ok: 0, near: 0, no: 0, skip: 0 }; for (let i = 0; i < w.items.length; i++) { const v = w.got[i]?.v; if (v) { s.n++; s[v]++; } } return { ...s, min: Math.max(1, Math.round(w.used / 60000)) }; }
const endLine = (w) => { const s = summary(w); return s.n ? `Xong ${s.n} câu: đúng ${s.ok}${s.near ? `, đúng một phần ${s.near}` : ""}${s.no ? `, chưa đúng ${s.no}` : ""}${s.skip ? `, bỏ qua ${s.skip}` : ""}.` : "Chưa có câu nào được trả lời."; };
// Kết quả theo chủ đề để cập nhật mức hiểu. Câu bỏ qua không nói lên điều gì nên không tính.
export function byTopic(w) { const m = new Map(); w.items.forEach((it, i) => { const g = w.got[i]; if (!it.topicId || !g?.v || g.v === "skip") return; const r = m.get(it.topicId) || { ok: 0, total: 0 }; r.total++; if (g.v === "ok") r.ok++; m.set(it.topicId, r); }); return m; }
export const compact = (w) => ({ ...Object.fromEntries(["id", "title", "courseId", "lang", "level", "src", "t0"].filter((k) => w[k] !== undefined).map((k) => [k, w[k]])), ...summary(w), topicIds: [...new Set(w.items.map((x) => x.topicId).filter(Boolean))], items: w.items.map((x, i) => { const { n: _n, hint: hinted, ...g } = of(w, i); return { ...x, ...g, ...(hinted ? { hinted } : {}) }; }) });
// Các câu chưa đúng, để hỏi lại mà không cần AI soạn mới.
export const again = (w) => w.items.filter((_, i) => w.got[i]?.v && w.got[i].v !== "ok");
