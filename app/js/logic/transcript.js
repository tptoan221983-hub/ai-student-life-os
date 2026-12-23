// Nhập bảng điểm: nhận diện học kỳ, đọc bảng dán, CSV, Excel ngay tại máy. Không gọi AI, có test.
import { norm, cut, by } from "../util.js";

const flat = (s) => norm(s).replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
// "Học kỳ 1 Năm học 2024-2025", "HK241", "20241", "HK1 24-25", "2024.2", "Học kỳ hè 2024-2025" thành { y: 2024, k: 1 }.
const yearIn = (t) => {
  let m = t.match(/(20\d\d)\s*[-/]\s*(?:20)?(\d\d)(?!\d)/); if (m && +m[2] === (+m[1] + 1) % 100) return { y: +m[1], at: m.index, end: m.index + m[0].length };
  m = t.match(/(?:^|[^0-9])(\d\d)\s*[-/]\s*(\d\d)(?!\d)/); return m && +m[2] === +m[1] + 1 ? { y: 2000 + +m[1], at: m.index, end: m.index + m[0].length } : null;
};
const termIn = (t) => { const k = t.match(/(?:hoc ky|hk|\bky|semester|sem)\s*[.:]?\s*(?:thu\s*)?(iii|ii|i|[123])(?![0-9a-z])/); return k ? { i: 1, ii: 2, iii: 3 }[k[1]] || +k[1] : /(hoc ky|hk|\bky)\s*[.:]?\s*(he|phu)\b|summer/.test(t) ? 3 : null; };
export function semOf(s) {
  const t = flat(s); if (!t) return null;
  const r = yearIn(t);
  if (r) { // "2024-2025/1", "1/2024-2025": số học kỳ viết sát năm học
    const k = termIn(t) || +(t.slice(r.end).match(/^\s*[-./_,(]\s*([123])(?!\d)/)?.[1] || t.slice(0, r.at).match(/(?:^|[^0-9])([123])\s*[-./_,]\s*$/)?.[1] || 0);
    return k ? { y: r.y, k } : null;
  }
  const m = t.match(/(?:^|[^a-z0-9]|hk)\s*(20\d\d)\s*[-./]?\s*([123])(?![0-9])/) || t.match(/(?:^|[^a-z0-9]|hk)\s*([12]\d)([123])(?![0-9])/);
  return m ? { y: +m[1] < 100 ? 2000 + +m[1] : +m[1], k: +m[2] } : null;
}
// { ord: 3 } là kỳ thứ ba của khóa học, khi bảng chỉ đánh số 1, 2, 3 mà không ghi năm.
export const semKey = (x) => (x ? x.ord ?? x.y * 10 + x.k : null);
export const semName = ({ y, k, ord }) => (ord ? `Kỳ ${ord}` : `Học kỳ ${k === 3 ? "hè" : k}, ${y}–${y + 1}`);
// Sinh viên cho biết Kỳ 1 thuộc năm học nào thì suy ra các kỳ sau, mỗi năm hai học kỳ chính.
export const placeOrd = (items, y0) => items.map(({ ord, ...x }) => (ord ? { ...x, y: y0 + ((ord - 1) >> 1), k: ((ord - 1) % 2) + 1 } : x));
// Tên tạm cho dòng không ghi tên môn. Phải riêng, vì hai môn trùng tên bị coi là học lại.
export const freeName = (names) => { const has = new Set(names.map(norm)); let n = 1; while (has.has(`mon ${n}`)) n++; return `Môn ${n}`; };

// Xếp lại thứ tự học kỳ theo thời gian. Học kỳ không đoán được thời gian giữ vị trí ở cuối, đúng thứ tự cũ.
export function semOrder(sems) {
  const when = (s) => { const k = semKey(semOf(s.name)); if (k) return k; if (!s.start) return Infinity; const [y, m] = s.start.split("-").map(Number); return m >= 8 ? y * 10 + 1 : m >= 6 ? (y - 1) * 10 + 3 : (y - 1) * 10 + 2; };
  return sems.map((s, i) => ({ s, w: when(s), i })).sort((a, b) => a.w - b.w || (a.s.order ?? a.i) - (b.s.order ?? b.i)).map((x, i) => ({ id: x.s.id, order: i + 1 }));
}

const COL = [
  ["sem", /^(hoc ky|ky|ky hoc|(hoc )?ky thu|hk|hocky|semester|nam hoc ?[-,/]? ?hoc ky|hoc ky ?[-,/]? ?nam hoc)$/],
  ["year", /^(nam hoc|nam|academic year|year)$/],
  ["code", /^(ma (mon( hoc)?|hp|hoc phan|mh|so)|ma|mamh|mahp|course code|code|subject code)$/],
  ["name", /^(ten (mon( hoc)?|hp|hoc phan|mh)|mon hoc|mon|hoc phan|course( name| title)?|subject( name)?|ten)$/],
  ["credits", /^(so (tin chi|tc|dvht|tin)|tin chi|tc|stc|sotc|credits?|dvht)$/],
  ["g4", /^((diem )?((quy doi )?(he|thang)( diem)?) ?\(?4\)?|gpa 4|diem 4|diem so 4)$/],
  ["letter", /^(diem chu|chu|letter( grade)?|xep loai chu|diem \(chu\)|grade letter)$/],
  ["s10", /^(diem (so|tong ket|tk|hp|hoc phan|he 10|thang 10|thang diem 10|10|tb|cuoi cung|tong|mon|\(so\))|tong ket|tk|diem|he 10|thang 10|grade|score|(diem )?(tk|tong ket) ?\(?(he |thang )?10\)?)$/],
  ["note", /^(ghi chu|ket qua|dat|trang thai|status|note|remark)$/],
];
const head = (c) => { const t = flat(c).replace(/[.:*]/g, "").trim(); return t && COL.find(([, r]) => r.test(t))?.[0]; };
function csv(l) { const out = []; let cur = "", q = false; for (let i = 0; i < l.length; i++) { const c = l[i]; if (q) { if (c === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === ",") { out.push(cur); cur = ""; } else cur += c; } return [...out, cur]; }
export const cells = (l) => (l.includes("\t") ? l.split("\t") : l.includes("|") ? l.replace(/^\s*\||\|\s*$/g, "").split("|") : (l.match(/;/g) || []).length > 1 ? l.split(";") : (l.match(/,/g) || []).length > 1 ? csv(l) : l.split(/ {2,}/)).map((x) => x.trim());
// Ô học kỳ: "HK1 2023-2024", "20231", hoặc chỉ một số. Excel hay ghi số nguyên thành "1.0".
const ownSem = (s, y, yr) => { const n = Number(s.replace(",", ".")), t = Number.isInteger(n) ? String(n) : s; return semOf(t) || semOf(`Học kỳ ${t}, ${y}`) || (n >= 1 && n <= 20 && Number.isInteger(n) ? (yr && n <= 3 ? { y: yr, k: n } : { ord: n }) : null); };
export const numOf = (s) => { const m = String(s ?? "").trim().replace(",", "."); return /^\d{1,3}(\.\d+)?$/.test(m) ? +m : null; };

// Trả về null khi không thấy dòng tiêu đề đủ rõ; khi đó mới nhờ AI đọc.
export function parseTable(text) {
  const lines = String(text || "").split(/\r?\n/), items = []; let col = null, sem = null, yr = null, own = null;
  for (const raw of lines) {
    if (!raw.trim()) continue;
    const c = cells(raw), h = c.map(head), has = (k) => h.includes(k);
    if ((has("name") || has("code")) && (has("s10") || has("letter") || has("g4"))) { col = {}; own = null; h.forEach((k, i) => { if (k && col[k] == null) col[k] = i; }); continue; }
    const full = c.filter(Boolean);
    if (full.length <= 3 && /hoc ky|\bhk ?\d|semester|nam hoc/.test(flat(raw))) {
      const f = flat(raw), s = semOf(raw), y = yearIn(f), k = termIn(f);
      if (s) { sem = s; yr = s.y; own = null; continue; }
      if (y) { yr = y.y; sem = own = null; continue; }
      if (k && yr) { sem = { y: yr, k }; own = null; continue; } // năm học và học kỳ nằm ở hai dòng
    }
    if (!col || full.length < 2) continue;
    const g = (k) => (col[k] == null ? "" : c[col[k]] ?? ""), code = g("code"), name = g("name");
    // Cột học kỳ có ô gộp: chỉ dòng đầu ghi, các dòng dưới để trống nên theo ô ở trên.
    const at = g("sem") ? ownSem(g("sem"), g("year"), yr) : own, bare = !code && !name;
    if (bare && !(at?.ord && numOf(g("credits")) != null && (numOf(g("s10")) != null || g("letter")))) { own = at || own; continue; } own = at;
    if ([code, name].some((x) => /^(diem )?(trung binh|tb)\b|^tong (so|cong|ket)\b|tich luy|^cong:?$|^xep loai/.test(flat(x)))) continue; // dòng tổng kết của bảng
    if (!bare && /^\d*$/.test(name) && !/[a-z]/i.test(code)) continue;
    const s10 = numOf(g("s10")), letter = g("letter") || (s10 == null && /^[a-z]{1,3}[+-]?$/i.test(g("s10")) ? g("s10") : "");
    items.push({ ...(own || sem || { y: null, k: null }), code, name: name || code, credits: numOf(g("credits")), s10, g4: numOf(g("g4")), letter, note: g("note"), ...(bare && { auto: true }) });
  }
  return items.length ? { items, cum: { ...totals(text), ...onTop(lines) } } : null;
}
// Mẫu bảng tính ghi tổng ở hai dòng đầu: "Tổng" cùng dòng với số tín chỉ, "Điểm toàn khóa hệ 4" nằm trên ô kết quả.
function onTop(lines) {
  const out = {};
  lines.slice(0, 12).forEach((l, i) => {
    const c = cells(l).map(flat), j = c.findIndex((x) => /^(diem|gpa|trung binh)\b.*toan khoa.*\b4$/.test(x)), g = j < 0 ? null : numOf(cells(lines[i + 1] || "")[j]), n = /^tong( (so )?tin chi)?$/.test(c.find(Boolean) || "") ? c.map(numOf).find((x) => x != null) : null;
    if (g != null && g <= 4) out.g4 = Math.round(g * 100) / 100; if (n > 0 && n <= 300) out.cr = n;
  });
  return out;
}
// Dòng tổng kết cuối bảng: dùng để đối chiếu với kết quả app tính.
export function totals(text) {
  const t = norm(text).replace(/[ \t]+/g, " "), last = (r, ok) => { let v = null; for (const m of t.matchAll(r)) { const x = +m[1].replace(",", "."); if (ok(x)) v = x; } return v; };
  return { g4: last(/(?:trung binh|\btb)(?: chung)?(?: hoc tap)? tich luy[^0-9\n]{0,24}(?:(?:he|thang)(?: diem)? ?4[^0-9\n]{0,6})?([0-4][.,]\d{1,2})(?!\d)/g, (x) => x <= 4), cr: last(/(?:tin chi|\btc)(?: da)? tich luy[^0-9\n]{0,24}(\d{1,3})(?![\d.,]\d)/g, (x) => x <= 300) };
}

const NOGPA = /giao duc the chat|the duc|the chat|quoc phong|\bgdtc\b|\bgdqp/, PASS = /^(p|m|mt|mi|r|dat|pass|passed|mien|cc)$/, OUT = /^(rt|rut|w|wd|rut mon)$/;
export const noGpaName = (s) => NOGPA.test(flat(s)); // thể chất, quốc phòng: các trường không tính vào GPA
// Chuẩn hóa từng dòng và nói rõ vì sao một dòng không được chọn sẵn.
export function tidyRows(items) {
  const seen = new Set(), names = items.map((x) => x.name || "");
  return items.map((x, i) => {
    if (x.auto) names.push(freeName(names));
    const name = x.auto ? names.at(-1) : cut(String(x.name || x.code || "").replace(/\s+/g, " "), 120), code = String(x.code || "").trim().toUpperCase().slice(0, 20), lt = String(x.letter || "").trim().toUpperCase(), tag = [lt, x.note].map((s) => flat(s || ""));
    const s10 = x.s10 != null && x.s10 >= 0 && x.s10 <= 10 ? x.s10 : null, grade = /^[A-F][+-]?$/.test(lt) ? lt : "", sem = x.y && x.k ? { y: x.y, k: x.k } : x.ord ? { ord: x.ord } : null;
    const r = { id: "r" + i, sem, key: semKey(sem), code, name, credits: x.credits != null && x.credits >= 0 && x.credits <= 30 ? x.credits : null, s10, g4: x.g4 ?? null, letter: grade, ...(x.auto && { auto: true }), noGpa: noGpaName(name), unsure: !!x.unsure, on: true, why: "" };
    if (tag.some((t) => OUT.test(t))) Object.assign(r, { on: false, why: "Đã rút môn" });
    else if (s10 == null && !grade) tag.some((t) => PASS.test(t)) ? Object.assign(r, { noGpa: true, why: "Đạt hoặc miễn, không có điểm số" }) : Object.assign(r, { on: false, why: "Chưa có điểm" });
    const k = `${code || flat(name)}|${r.key}`; if (seen.has(k)) Object.assign(r, { on: false, why: "Trùng dòng trước" }); seen.add(k);
    return r;
  });
}
// Ghép với môn đã có trong app: cùng mã hoặc cùng tên, và cùng học kỳ.
export function matchRows(rows, courses, sems, resultOf) {
  const at = new Map(sems.map((s) => [s.id, semKey(semOf(s.name))])), same = (c, r) => (r.code && flat(c.code).replace(/\s/g, "") === flat(r.code).replace(/\s/g, "")) || flat(c.name) === flat(r.name), names = [...courses, ...rows].map((x) => x.name);
  return rows.map((r) => {
    const c = courses.find((x) => same(x, r) && at.get(x.semesterId) === r.key);
    if (!c && r.auto && courses.some((x) => same(x, r))) { names.push(freeName(names)); return { ...r, name: names.at(-1) }; } // tên tạm trùng môn của kỳ khác thì đổi, không thành học lại
    if (!c) return r;
    const now = resultOf(c), eq = now?.complete && (r.s10 != null ? Math.abs((now.total ?? -1) - r.s10) < 0.051 : now.letter === r.letter);
    if (eq) return { ...r, ex: c.id, on: false, why: "Đã có, điểm khớp" };
    if (now?.complete) return { ...r, ex: c.id, on: false, why: `App đang ghi ${now.total != null ? String(now.total).replace(".", ",") : now.letter}` };
    return { ...r, ex: c.id, why: r.on ? "Điền điểm vào môn đã có" : r.why };
  });
}
export const bySem = (rows) => { const m = new Map(); for (const r of [...rows].sort(by((x) => x.key ?? 99999))) (m.get(r.key) || m.set(r.key, []).get(r.key)).push(r); return [...m]; };
