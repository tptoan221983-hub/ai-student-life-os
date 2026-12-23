// Bảng điểm dạng bảng tính: mỗi kỳ một khối dòng, trung bình từng kỳ, tổng tín chỉ và trung bình toàn khóa.
// Thuần tính toán, không đụng vào kho hay giao diện, có test.
import { sum, by, parseNum } from "../util.js";
import { courseResult, gpaOf, cumulative, courseKey } from "./gpa.js";
import { semOf, semKey } from "./transcript.js";
export { freeName } from "./transcript.js";

// Ba cột gõ được, theo thứ tự trái sang phải. Điểm hệ 4 tự quy đổi nên không nằm ở đây.
export const KEYS = ["name", "cr", "s"];

export function gradebook(sems, courses, scheme, base) {
  const on = courses.filter((c) => c.status !== "withdrawn").sort(by((c) => c.createdAt || 0)), ids = new Set(sems.map((s) => s.id));
  const cum = cumulative(on, scheme, base, Object.fromEntries(sems.map((s, i) => [s.id, s.order ?? i]))), kept = new Set(cum.items.map((x) => x.c.id)), have = new Set(cum.items.map((x) => courseKey(x.c)));
  const block = (sem, cs) => {
    const g = gpaOf(cs, scheme);
    return { sem, g10: g.gpa10, g4: g.gpa4, scored: g.credits, credits: g.credits + sum(g.missing, (c) => c.credits), missing: g.missing, rows: cs.map((c) => { const r = courseResult(c, scheme); return { c, r, off: c.noGpa ? "nogpa" : r.complete && !kept.has(c.id) ? "again" : "" }; }) };
  };
  const blocks = sems.map((s) => block(s, on.filter((c) => c.semesterId === s.id))), loose = on.filter((c) => !ids.has(c.semesterId));
  if (loose.length) blocks.push(block(null, loose));
  // Môn chưa có điểm: mỗi môn cộng tín chỉ một lần, và không cộng nếu lần học trước đã nằm trong tổng.
  const wait = new Map(cum.missing.filter((c) => !have.has(courseKey(c))).map((c) => [courseKey(c), c.credits]));
  return { blocks, total: { credits: cum.credits + sum([...wait.values()]), scored: cum.credits, missing: cum.missing, g10: cum.gpa10, g4: cum.gpa4, base: cum.base, byLetter: cum.items.filter((x) => x.total == null).length } };
}

// Đọc chữ gõ trong một ô. Trả { v } là phần cần ghi vào môn, hoặc { err } là câu nói chỗ sai.
export function readCell(k, text, scheme) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  if (k === "name") return t ? { v: { name: t.slice(0, 120) } } : { err: "Môn cần có tên." };
  const x = parseNum(t);
  if (k === "cr") return x != null && x >= 0 && x <= 30 ? { v: { credits: x, crGuess: false } } : { err: t ? "Số tín chỉ từ 0 đến 30." : "Chưa ghi số tín chỉ." };
  if (!t) return { v: { final: null, letter: null } };
  if (x != null) return x >= 0 && x <= 10 ? { v: { final: x, letter: null } } : { err: "Điểm hệ 10 từ 0 đến 10." };
  const b = scheme?.bands.find((y) => y.letter.toUpperCase() === t.toUpperCase());
  return b ? { v: { final: null, letter: b.letter } } : { err: "Điểm là số từ 0 đến 10." };
}

// Khối chép từ Excel hoặc Google Sheets, tính từ cột đang đứng. Cột thừa bên phải (điểm hệ 4) bỏ qua. Chỉ một ô thì trả null để dán như thường.
export function readPaste(text, k) {
  const at = KEYS.indexOf(k), rows = String(text || "").replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n").map((l) => l.split("\t"));
  if (rows.length < 2 && rows[0].length < 2) return null;
  return rows.map((r) => Object.fromEntries(KEYS.slice(at).map((key, i) => [key, (r[i] ?? "").trim()]).filter(([, v]) => v)));
}

// Học kỳ liền trước và liền sau các học kỳ đang có. Học kỳ hè thì tự thêm tay, vì không phải ai cũng học.
const step = ({ y, k }, d) => (d > 0 ? (k === 1 ? { y, k: 2 } : { y: y + 1, k: 1 }) : k === 1 ? { y: y - 1, k: 2 } : { y, k: k - 1 });
export function edgeTerms(sems) {
  const ts = sems.map((s) => semOf(s.name)).filter(Boolean).sort(by(semKey));
  return ts.length ? { before: step(ts[0], -1), after: step(ts.at(-1), 1) } : {};
}

// Các dòng gõ thêm của một kỳ, sau `real` môn đã có: đủ số dòng tối thiểu, luôn còn một dòng trống ở cuối, không thừa dòng trống.
// hold: dòng đang có con trỏ thì không cắt.
export function slots(ids, blank, real, min, make, hold) {
  const used = ids.reduce((n, id, i) => (blank(id) ? n : i + 1), 0), need = used + Math.max(1, min - real - used), out = ids.slice(0, Math.max(need, ids.indexOf(hold) + 1));
  while (out.length < need) out.push(make());
  return out;
}
