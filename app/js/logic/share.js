// Học nhóm không cần máy chủ: đóng gói đề, đọc bài bạn gửi lại, chấm và so sánh. Không gọi AI, có test.
import { norm, cut, sum, groupBy, pct } from "../util.js";

export const AUTO = ["mcq", "apply", "tf", "fill"];
const AB = "ABCDEFGH";
export const autoOf = (items) => items.filter((q) => AUTO.includes(q.type));
const same = (a, b) => norm(a).replace(/\s+/g, "").replace(",", ".") === norm(b).replace(/\s+/g, "").replace(",", ".");
export function right(q, a) {
  if (a == null || a === "") return false;
  if (q.type === "tf") return a === q.k;
  if (q.type === "fill") return (q.k || []).some((k) => same(k, a) || (Number.isFinite(+String(k).replace(",", ".")) && Number.isFinite(+String(a).trim().replace(",", ".")) && Math.abs(+String(k).replace(",", ".") - +String(a).trim().replace(",", ".")) <= Math.abs(+String(k).replace(",", ".")) * 0.005));
  return +a === q.k;
}
export function score(items, ans) { // chỉ tính câu chấm tự động
  const qs = autoOf(items), ok = qs.filter((q) => right(q, ans[q.id])), byT = {};
  for (const [t, x] of groupBy(qs, (q) => q.topicId || "")) byT[t] = { ok: x.filter((q) => right(q, ans[q.id])).length, total: x.length };
  return { ok: ok.length, total: qs.length, score10: qs.length ? +((ok.length / qs.length) * 10).toFixed(2) : 0, byT };
}

// Đề dạng chữ để dán vào nhóm chat. Mọi máy đọc được, kể cả iPhone.
export function textExam(title, items, minutes) {
  const qs = items.filter((q) => ["mcq", "apply", "tf"].includes(q.type)), clean = (s) => String(s || "").replace(/\$([^$]+)\$/g, "$1").replace(/\\(?:dfrac|tfrac|frac)\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)").replace(/\\sqrt\{([^{}]*)\}/g, "√($1)").replace(/\\times|\\cdot/g, "·").replace(/\\le(q)?\b/g, "≤").replace(/\\ge(q)?\b/g, "≥").replace(/\\ne(q)?\b/g, "≠").replace(/\\infty/g, "∞").replace(/\\pi\b/g, "π").replace(/\\(?:left|right|,|;)/g, "").replace(/\s+/g, " ").trim();
  return { n: qs.length, skipped: items.length - qs.length, text: [`${title}${minutes ? ` (${minutes} phút)` : ""}`, ...qs.map((q, i) => `\n${i + 1}. ${clean(q.q)}${q.type === "tf" ? "\nĐ. Đúng   S. Sai" : "\n" + q.o.map((o, k) => `${AB[k]}. ${clean(o)}`).join("\n")}`), `\nTrả lời theo mẫu: Tên: ${qs.slice(0, 3).map((q, i) => `${i + 1}${q.type === "tf" ? "Đ" : AB[i % 4]}`).join(" ")}${qs.length > 3 ? " …" : ""}`].join("\n") };
}

export const b64u = { enc: (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), dec: (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))) };
// Mã kết quả: KQ1.<nội dung>. Nội dung là dữ liệu do người khác gửi, chỉ nhận đúng các trường đã biết.
export const encodeResult = (r) => "KQ1." + b64u.enc(JSON.stringify(r));
function decode(code) { try { const j = JSON.parse(b64u.dec(code)); return j && typeof j === "object" ? j : null; } catch { return null; } }

// Đọc mọi bài trong đoạn chat: mã kết quả hoặc dòng "Tên: 1A 2B 3Đ".
export function readReplies(text, exam, items) {
  const out = [], bad = []; let rest = String(text || "");
  rest = rest.replace(/KQ1\.([A-Za-z0-9_-]{8,})/g, (m, c) => { const j = decode(c); if (!j) bad.push("Một mã kết quả bị cắt hoặc sai."); else if (j.e !== exam.id) bad.push(`Mã của ${cut(String(j.n || "một bạn"), 30)} thuộc đề khác.`); else { const ids = new Set(items.map((q) => q.id)), a = {}; for (const [k, v] of Object.entries(j.a || {})) if (ids.has(k) && ["string", "number", "boolean"].includes(typeof v)) a[k] = typeof v === "string" ? v.slice(0, 200) : v; out.push({ name: cut(String(j.n || "Không tên"), 40), ans: a, sec: Number.isFinite(+j.s) ? Math.max(0, Math.min(86400, Math.round(+j.s))) : null, at: Number.isFinite(+j.t) ? +j.t : Date.now() }); } return "\n"; });
  const qs = items.filter((q) => ["mcq", "apply", "tf"].includes(q.type));
  for (const line of rest.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:[-•*]\s*)?(.{1,60}?)\s*[:：]\s*(.+)$/); const body = m ? m[2] : "", pairs = [...body.matchAll(/(\d{1,2})\s*[.):-]?\s*([a-hA-HđĐsS])(?![\p{L}])/gu)];
    if (pairs.length < 1 || pairs.length < Math.min(3, qs.length)) continue;
    const a = {}; for (const [, i, l] of pairs) { const q = qs[+i - 1]; if (!q) continue; const L = l.toUpperCase(); if (q.type === "tf") { if (L === "Đ" || L === "D") a[q.id] = true; else if (L === "S") a[q.id] = false; } else { const k = AB.indexOf(L); if (k >= 0 && k < q.o.length) a[q.id] = k; } }
    out.push({ name: cut(m[1].replace(/^\[.*?\]\s*/, ""), 40), ans: a, sec: null, at: Date.now(), kind: "text" });
  }
  return { list: out, bad };
}

// Bảng so sánh: điểm từng người, chủ đề cả nhóm yếu, câu nhiều người sai.
export function compare(items, members) {
  const saw = (m, q) => m.kind !== "text" || q.type !== "fill"; // đề dạng chữ không có câu điền khuyết
  const ms = members.map((m) => ({ ...m, ...score(items.filter((q) => saw(m, q)), m.ans) })).sort((a, b) => b.score10 - a.score10 || (a.sec ?? 1e9) - (b.sec ?? 1e9)), qs = autoOf(items), n = ms.length;
  const topics = [...groupBy(qs, (q) => q.topicId || "")].filter(([t]) => t).map(([t, x]) => ({ t, rate: pct(sum(ms, (m) => x.filter((q) => right(q, m.ans[q.id])).length), sum(ms, (m) => x.filter((q) => saw(m, q)).length)), n: x.length })).sort((a, b) => a.rate - b.rate);
  const hard = qs.map((q) => ({ q, of: ms.filter((m) => saw(m, q)).length, miss: ms.filter((m) => saw(m, q) && !right(q, m.ans[q.id])).map((m) => m.name) })).filter((x) => x.miss.length > 0 && x.miss.length * 2 >= x.of).sort((a, b) => b.miss.length - a.miss.length);
  return { members: ms, topics, hard, avg: n ? +(sum(ms, (m) => m.score10) / n).toFixed(2) : null };
}

// Tệp chia sẻ mang theo dữ liệu gốc để người khác nhập vào app của họ.
export const APP = "ai-student-life-os";
export function readShared(text) {
  let t = String(text || ""); const m = t.match(/<script type="application\/json" id="slos-data">([\s\S]*?)<\/script>/); if (m) t = m[1];
  let j; try { j = JSON.parse(t); if (j?.z) j = JSON.parse(b64u.dec(j.z)); } catch { return null; }
  if (j?.app !== APP || !["exam", "cards"].includes(j.kind)) return null;
  const s = (x, n) => cut(String(x ?? ""), n);
  if (j.kind === "cards") { const cards = (Array.isArray(j.cards) ? j.cards : []).filter((c) => c?.q && c?.a).slice(0, 1000).map((c) => ({ q: s(c.q, 1500), a: s(c.a, 3000) })); return cards.length ? { kind: "cards", title: s(j.title, 90) || "Bộ thẻ bạn gửi", course: s(j.course, 90), cards } : null; }
  const items = (Array.isArray(j.items) ? j.items : []).slice(0, 60).map((q) => { const b = { id: s(q.id, 40), type: q.type, level: [1, 2, 3, 4].includes(q.level) ? q.level : 2, q: s(q.q, 3000), from: "ai", src: null, topicId: null, topic: s(q.topic, 160) }; if (!b.id || !b.q) return null;
    if (["mcq", "apply"].includes(q.type)) { if (!Array.isArray(q.o) || q.o.length < 2 || !(q.k >= 0 && q.k < q.o.length)) return null; return { ...b, o: q.o.slice(0, 8).map((x) => s(x, 1000)), k: q.k, w: q.o.map((_, i) => s(q.w?.[i], 800)) }; }
    if (q.type === "tf") return typeof q.k === "boolean" ? { ...b, k: q.k, e: s(q.e, 1200) } : null;
    if (q.type === "fill") return Array.isArray(q.k) && q.k.length ? { ...b, k: q.k.slice(0, 8).map((x) => s(x, 200)), e: s(q.e, 1200) } : null;
    if (["essay", "calc", "case"].includes(q.type)) return { ...b, ans: s(q.ans, 4000), steps: (Array.isArray(q.steps) ? q.steps : []).slice(0, 20).map((x) => s(x, 1000)), rubric: (Array.isArray(q.rubric) ? q.rubric : []).slice(0, 12).map((r) => ({ c: s(r?.c, 300), pts: Math.max(0.25, Math.min(10, +r?.pts || 1)) })), guide: "", k: (Array.isArray(q.k) ? q.k : []).slice(0, 8).map((x) => s(x, 300)) };
    return null; }).filter(Boolean);
  return items.length ? { kind: "exam", id: s(j.id, 40), title: s(j.title, 90) || "Đề bạn gửi", course: s(j.course, 90), minutes: Math.max(0, Math.min(600, Math.round(+j.minutes || 0))), items } : null;
}
