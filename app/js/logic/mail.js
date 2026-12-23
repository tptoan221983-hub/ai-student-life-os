// Quét thư của trường: dựng bộ lọc Gmail, đối chiếu mục AI rút ra với thư gốc và dữ liệu đang có. Không gọi AI, có test.
import { norm, cut } from "../util.js";

export const WORDS = ["lịch thi", "hạn nộp", "deadline", "nộp bài", "dời lịch", "đổi lịch", "đổi phòng", "nghỉ học", "học bù", "bài tập", "kiểm tra", "đăng ký"];
export function gmailQuery({ from, days, kw }) {
  const f = String(from || "").split(/[,;\s]+/).map((x) => x.trim().replace(/^@/, "").replace(/[^\w.@+-]/g, "")).filter((x) => x.length > 2);
  return [`newer_than:${Math.max(1, Math.min(60, +days || 7))}d`, "-in:sent", f.length ? (f.length > 1 ? `{${f.map((x) => `from:${x}`).join(" ")}}` : `from:${f[0]}`) : "", kw ? `{${WORDS.map((w) => (w.includes(" ") ? `"${w}"` : w)).join(" ")}}` : ""].filter(Boolean).join(" ");
}
// Danh sách thư từ kết quả của Gmail; chấp nhận vài tên trường khác nhau.
export function threadsOf(p) {
  const a = Array.isArray(p) ? p : p?.threads || p?.results || p?.items || []; if (!Array.isArray(a)) return [];
  return a.map((t) => { const m = t.messages?.at?.(-1) || t; return { id: String(t.id || t.threadId || m.threadId || ""), subject: cut(m.subject || t.subject || "(không tiêu đề)", 160), from: cut(m.sender || m.from || t.sender || "", 90), date: m.date || t.date || null, snippet: cut(String(m.snippet || t.snippet || "").replace(/\s+/g, " "), 180), url: /^https:\/\/mail\.google\.com\//.test(t.viewUrl || m.viewUrl || "") ? t.viewUrl || m.viewUrl : null }; }).filter((t) => t.id);
}
// Bỏ phần trích thư cũ và chữ ký để chỉ gửi AI phần mới.
export function bodyOf(p, limit = 5000) {
  const ms = p?.messages || p?.thread?.messages || (p?.plaintextBody ? [p] : []); let t = ms.slice(-3).map((m) => { const b = String(m.plaintextBody || m.body || m.snippet || "").replace(/\r/g, ""); return b.split(/\n(?=(?:Vào|On) .{5,120}(?:đã viết|wrote):|-{2,} ?(?:Forwarded|Original) message|_{10,}|>{1})/)[0]; }).join("\n---\n");
  return cut(t.replace(/https?:\/\/\S{60,}/g, "[liên kết]").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim(), limit);
}
const flat = (s) => norm(s).replace(/[^a-z0-9]+/g, " ").trim();
export const quoted = (q, body) => { const a = flat(q), b = flat(body); return a.length >= 8 && (b.includes(a) || a.split(" ").filter((w) => b.includes(w)).length / a.split(" ").length > 0.9); };

// Gắn trạng thái cho từng mục: mới, đổi hạn, đã có, không khớp thư, đã qua.
export function mailItems(items, { tasks = [], today, bodies = {}, occOf = () => [] }) {
  return items.map((x, i) => {
    const r = { ...x, id: "m" + i, on: true, why: "", ok: quoted(x.quote, bodies[x.m] || "") };
    if (!x.date || x.kind === "info") return { ...r, kind: "info", on: false };
    if (x.kind === "task") { const k = flat(x.title), old = tasks.find((t) => t.status !== "done" && (flat(t.title) === k || (k.length > 10 && (flat(t.title).includes(k) || k.includes(flat(t.title))) && t.courseId === (x.courseId || "")))); if (old) { if (old.due === x.date && (!x.time || (old.dueTime || "23:59") === x.time)) return { ...r, on: false, why: "Đã có trong app" }; r.old = { id: old.id, due: old.due, time: old.dueTime || "23:59" }; } }
    if (["off", "change"].includes(x.kind)) { const o = occOf(x.courseId, x.kind === "off" ? x.date : x.old || x.date); r.occ = o[0] || null; if (!r.occ && x.kind === "off") return { ...r, on: false, why: "Không thấy buổi này trong thời khóa biểu" }; }
    if (x.date < today) return { ...r, on: false, why: "Đã qua" };
    if (!r.ok) return { ...r, on: false, why: "Câu trích không khớp thư, mở thư kiểm tra" };
    if (x.unsure) return { ...r, on: false, why: "AI đọc chưa chắc" };
    return r;
  });
}
