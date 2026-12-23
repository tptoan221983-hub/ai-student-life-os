// Dọn câu trả lời của AI: số viết kèm chữ, giờ ngày viết nhiều kiểu, danh sách bọc trong khung, phần tử trống.
// Nguyên tắc: không đọc ra được thì trả null hoặc chuỗi trống, không đoán. Không gọi AI, có test.
import { ymd, norm, sum, clamp } from "../util.js";

// Số đầu tiên trong chữ: 30, "30%", "0,3", "60 phút", "trang 12–15".
export const numIn = (x) => { if (typeof x === "number") return Number.isFinite(x) ? x : null; if (typeof x !== "string") return null; const m = x.replace(/(\d),(?=\d)/g, "$1.").match(/-?\d+(\.\d+)?/); return m ? +m[0] : null; };

// Tỉ trọng các cột điểm. Cả bảng viết dạng phần của 1 (0,3 và 0,7) thì đổi ra phần trăm.
export function weights(xs) { const v = xs.map(numIn), s = sum(v); return v.length > 1 && s > 0 && s <= 1.0001 ? v.map((x) => (x == null ? null : +(x * 100).toFixed(2))) : v; }

const two = (n) => String(n).padStart(2, "0");
export const clockIn = (x) => { const m = String(x ?? "").trim().match(/^(\d{1,2})\s*[:hg.]\s*(\d{1,2})?(?::\d{1,2})?$/i); if (!m) return ""; const h = +m[1], k = +(m[2] || 0); return h === 24 && !k ? "23:59" : h < 24 && k < 60 ? `${two(h)}:${two(k)}` : ""; };
export const dateIn = (x) => { const s = String(x ?? "").trim(), a = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?=$|[T ])/), b = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/), [y, m, d] = (a ? a.slice(1, 4) : b ? [b[3], b[2], b[1]] : []).map(Number); if (!y) return ""; const t = new Date(y, m - 1, d); return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d ? ymd(t) : ""; };

// Danh sách: mảng, mảng bọc trong khung ({"items": […]}), hoặc một phần tử lẻ có trường need.
export const listIn = (v, need) => { const ok = (a) => a.filter((x) => x != null); if (Array.isArray(v)) return ok(v); if (!v || typeof v !== "object") return []; if (need && v[need] != null) return [v]; return ok(Object.values(v).find((x) => Array.isArray(x) && x.some((y) => y && typeof y === "object")) || []); };

// Chữ: phần tử là khung thì lấy trường chữ bên trong.
export const textIn = (x) => (x == null ? "" : Array.isArray(x) ? x.map(textIn).filter(Boolean).join("; ") : typeof x === "object" ? String(["t", "text", "title", "name", "n", "c", "q"].map((k) => x[k]).find((v) => ["string", "number"].includes(typeof v)) ?? "") : String(x));
export const textsIn = (x) => (Array.isArray(x) ? x : [x]).map(textIn).filter((s) => s.trim());

// Đáp án trắc nghiệm: 0–3, "B", "B.", "Đáp án B", hoặc chép lại nguyên phương án. Không rõ thì null để loại câu.
export function choiceIn(k, options) {
  if (Array.isArray(k)) return k.length === 1 ? choiceIn(k[0], options) : null;
  if (typeof k === "number") return Number.isInteger(k) && k >= 0 && k < options.length ? k : null;
  if (typeof k !== "string" || !k.trim()) return null;
  const s = norm(k).trim(), exact = options.findIndex((o) => o.trim() === k.trim()), near = options.map((o, i) => (norm(o).trim() === s ? i : -1)).filter((i) => i >= 0), same = exact >= 0 ? exact : near.length === 1 ? near[0] : null;
  const m = s.match(/^(?:dap an|phuong an|cau)?\s*(?:([a-z])(?:[.):\s]|$)|(\d)$)/), i = m ? (m[1] ? m[1].charCodeAt(0) - 97 : +m[2]) : -1, at = i >= 0 && i < options.length ? i : null;
  return same != null && at != null && same !== at ? null : same ?? at; // "A" vừa là chữ cái vừa là nội dung một phương án khác: không chắc
}
export const boolIn = (k) => (typeof k === "boolean" ? k : typeof k !== "string" ? null : /^(true|dung|d)$/.test(norm(k).trim()) ? true : /^(false|sai|s)$/.test(norm(k).trim()) ? false : null);

// Điểm AI chấm, max là điểm tối đa từng tiêu chí. Chỉ có tổng thì không bịa ra điểm từng tiêu chí; không đọc được thì null.
export function pointsIn(p, max) {
  if (Array.isArray(p)) { const v = p.map((x) => numIn(x && typeof x === "object" ? x.pts ?? x.p ?? x.diem : x)); if (!v.some((x) => x != null)) return null; const pts = max.map((m, i) => clamp(v[i] ?? 0, 0, m)); return { pts, got: +sum(pts).toFixed(2) }; }
  const t = numIn(p); return t == null ? null : { pts: null, got: +clamp(t, 0, sum(max)).toFixed(2) };
}

// Môn AI chỉ ra: số thứ tự trong danh sách đã gửi, hoặc tên, hoặc mã môn.
export function courseAt(x, courses) {
  if (x == null || x === "") return null; if (Number.isInteger(+x)) return courses[+x - 1] || null;
  const s = norm(x).trim(), code = (c) => norm(c.code).trim(); return courses.find((c) => norm(c.name).trim() === s || (code(c) && code(c) === s)) || courses.find((c) => code(c).length > 3 && s.includes(code(c))) || null;
}
