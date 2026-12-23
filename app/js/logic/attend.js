// Chuyên cần: đếm buổi vắng và báo trước khi chạm mức cấm thi. Không gọi AI, có test.
import { sum, norm } from "../util.js";

export const ATT = { absent: "Vắng", late: "Đi trễ", excused: "Vắng có phép" };
const len = (x) => (x.end > x.start ? x.end - x.start : 0);

// occ: các buổi học của môn trong học kỳ. items: các buổi đã ghi vắng. rule: { type: "pct" | "count", v, late, excused, total }.
// Mức phần trăm tính theo thời lượng, vì buổi lý thuyết và buổi thí nghiệm dài ngắn khác nhau.
export function attendance(occ, items, rule) {
  const w = { absent: 1, late: rule?.late ?? 0, excused: rule?.excused ?? 1 }, avg = occ.length ? sum(occ, len) / occ.length : sum(items, len) / (items.length || 1) || 1;
  const total = rule?.total || occ.length, all = total * avg, lost = +sum(items, (i) => w[i.kind]).toFixed(2), lostMin = sum(items, (i) => w[i.kind] * (len(i) || avg)), out = { total, lost, pct: all ? Math.round((lostMin / all) * 1000) / 10 : null, count: items.length };
  if (!rule?.v) return { ...out, state: "none", left: null, limit: null };
  if (rule.type === "pct" && !all) return { ...out, state: "nototal", left: null, limit: null };
  const limit = rule.type === "pct" ? (all * rule.v) / 100 : rule.v, used = rule.type === "pct" ? lostMin : lost, unit = rule.type === "pct" ? avg : 1, left = Math.floor((limit - used) / unit + 1e-9);
  return { ...out, limit: Math.floor(limit / unit + 1e-9), left: Math.max(0, left), state: used > limit + 1e-9 ? "over" : left <= 0 ? "last" : left === 1 ? "near" : "ok" };
}

// Đọc mức cấm thi từ một câu trong đề cương. Không chắc thì trả về null, không đoán.
export function ruleFrom(text) {
  const n = norm(text).replace(/\s+/g, " "); let m;
  if (!/vang|nghi hoc|cam thi|khong duoc (du )?thi|tham (du|gia)|co mat|du (hoc|lop)/.test(n)) return null; // "Chuyên cần 10%" là trọng số điểm
  if ((m = n.match(/(\d{1,3})(?:[.,]\d+)?\s*%/))) {
    const v = +m[1]; if (/(toi thieu|it nhat|tham (du|gia)|du hoc|co mat|du)[^.;]{0,40}\d{1,3}\s*%/.test(n) && v > 50 && v < 100) return { type: "pct", v: 100 - v };
    return v > 0 && v <= 50 ? { type: "pct", v } : null;
  }
  if ((m = n.match(/(\d{1,2})\s*buoi/))) { const v = +m[1], from = /\d{1,2}\s*buoi (hoc )?(tro len|tro di)/.test(n) || new RegExp(`tu ${m[1]} buoi`).test(n); return v > 0 && v <= 15 ? { type: "count", v: from ? v - 1 : v } : null; }
  return null;
}
