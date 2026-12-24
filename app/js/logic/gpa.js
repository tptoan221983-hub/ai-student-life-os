// GPA Agent – phần tính toán. Thuần số học, không gọi AI, có test.
import { sum, norm } from "../util.js";

const band = (min, letter, gp) => ({ min, letter, gp });
const CLASS4 = [[3.6, "Xuất sắc"], [3.2, "Giỏi"], [2.5, "Khá"], [2.0, "Trung bình"], [1.0, "Yếu"], [0, "Kém"]].map(([min, label]) => ({ min, label }));

export const PRESETS = {
  bgd56: {
    id: "bgd56", name: "Bộ GD&ĐT, Thông tư 56/2026",
    note: "Khóa tuyển sinh từ 2026. Điểm học phần làm tròn đến phần trăm. Học cải thiện lấy điểm nào do trường quy định, app đang lấy điểm cao nhất.",
    bands: [band(8.5, "A", 4), band(7, "B", 3), band(5.5, "C", 2), band(4, "D", 1), band(0, "F", 0)],
    passMin: 4, compStep: 0, totalDigits: 2, gpaDigits: 2, retake: "best", classes: CLASS4, drop: 10, // phải học lại quá 10% tín chỉ của ngành thì hạng Giỏi, Xuất sắc bị hạ một mức
  },
  bgd08: {
    id: "bgd08", name: "Bộ GD&ĐT, Thông tư 08/2021",
    note: "Các khóa tuyển sinh trước 2026. Điểm học phần làm tròn 1 chữ số thập phân. Học cải thiện lấy điểm nào do trường quy định, app đang lấy điểm cao nhất.",
    bands: [band(8.5, "A", 4), band(7, "B", 3), band(5.5, "C", 2), band(4, "D", 1), band(0, "F", 0)],
    passMin: 4, compStep: 0, totalDigits: 1, gpaDigits: 2, retake: "best", classes: CLASS4, drop: 5,
  },
  hcmut: {
    id: "hcmut", name: "ĐH Bách khoa, ĐHQG-HCM (khóa 2021 trở đi)",
    note: "9 mức A+ đến F; điểm thành phần làm tròn 0,5; tổng kết 0,1; GPA 0,01 từ học kỳ 1 năm 2026–2027. Theo Quyết định 1259/QĐ-ĐHBK ngày 16/3/2026 và hướng dẫn của Phòng Đào tạo. Học phần tốt nghiệp cần từ 5,5: đặt điểm qua môn trong từng môn.",
    bands: [band(9.5, "A+", 4), band(8.5, "A", 4), band(8, "B+", 3.5), band(7, "B", 3), band(6.5, "C+", 2.5), band(5.5, "C", 2), band(5, "D+", 1.5), band(4, "D", 1), band(0, "F", 0)],
    passMin: 4, compStep: 0.5, totalDigits: 1, gpaDigits: 2, retake: "best", classes: CLASS4, drop: 5,
    ban: { lab: 4 }, // mọi cột phải lớn hơn 0; cột thí nghiệm từ 4,0
  },
};

// Làm tròn nửa lên, tránh sai số nhị phân (8.45 -> 8.5).
export const roundTo = (x, d) => { const p = 10 ** d; return Math.round(+(x * p).toFixed(6)) / p; };
export const roundStep = (x, step) => (step ? +(Math.round(+(x / step).toFixed(6)) * step).toFixed(4) : x);

export function convert(score, scheme, passMin = scheme.passMin) {
  if (score == null) return null;
  const b = [...scheme.bands].sort((a, z) => z.min - a.min).find((x) => score >= x.min - 1e-9) || { letter: "F", gp: 0 }; // dưới mọi mức trong bảng thì không thể là điểm qua
  return { letter: b.letter, gp: b.gp, pass: score >= passMin - 1e-9 };
}

// Bảng quy đổi tự cấu hình: trả về câu nói chỗ chưa đúng, đúng hết thì chuỗi trống.
export function checkBands(bands) {
  const b = [...bands].sort((a, z) => z.min - a.min), L = b.map((x) => String(x.letter || "").trim().toUpperCase());
  if (b.length < 2) return "Cần ít nhất hai mức điểm."; if (L.some((x) => !x)) return "Có mức chưa ghi điểm chữ."; if (new Set(L).size < L.length) return "Có hai mức cùng điểm chữ.";
  if (b.some((x) => !(x.min >= 0 && x.min <= 10))) return "Mốc điểm hệ 10 phải từ 0 đến 10."; if (b.some((x) => !(x.gp >= 0 && x.gp <= 4))) return "Điểm hệ 4 phải từ 0 đến 4.";
  if (new Set(b.map((x) => x.min)).size < b.length) return "Có hai mức cùng mốc điểm."; if (b.at(-1).min > 0) return "Thiếu mức bắt đầu từ 0, ví dụ F.";
  return b.some((x, i) => i && x.gp > b[i - 1].gp) ? "Điểm hệ 4 phải tăng theo mốc điểm hệ 10." : "";
}

// Kết quả một môn. Thiếu điểm hoặc trọng số khác 100% thì total = null và nói rõ thiếu gì.
export function courseResult(course, scheme) {
  if (course.final != null) {
    const total = roundTo(course.final, scheme.totalDigits);
    return { total, complete: true, manual: true, wDone: 100, pts: total, running: total, missing: [], wSum: 100, ...convert(total, scheme, course.passMin ?? scheme.passMin) };
  }
  if (course.letter) {
    const b = scheme.bands.find((x) => x.letter.toUpperCase() === String(course.letter).toUpperCase());
    if (b) return { total: null, complete: true, manual: true, byLetter: true, wDone: 100, pts: null, running: null, missing: [], wSum: 100, letter: b.letter, gp: b.gp, pass: b.gp > 0 && b.min >= (course.passMin ?? scheme.passMin) - 1e-9 };
    if (!course.comps?.length) return { total: null, complete: false, wDone: 0, wSum: 0, pts: 0, running: null, missing: [`điểm chữ ${course.letter} không có trong quy chế`], letter: null, gp: null, pass: null };
  }
  const comps = course.comps || [];
  const wSum = +sum(comps, (c) => c.w).toFixed(4);
  const done = comps.filter((c) => c.score != null);
  const wDone = +sum(done, (c) => c.w).toFixed(4);
  const pts = sum(done, (c) => (roundStep(c.score, scheme.compStep) * c.w) / 100);
  const missing = comps.filter((c) => c.score == null).map((c) => c.name);
  const complete = comps.length > 0 && Math.abs(wSum - 100) < 0.01 && missing.length === 0;
  const total = complete ? roundTo(pts, scheme.totalDigits) : null;
  return { total, complete, wDone, wSum, pts, running: wDone ? pts / (wDone / 100) : null, missing, ...(complete ? convert(total, scheme, course.passMin ?? scheme.passMin) : { letter: null, gp: null, pass: null }) };
}

// Điểm tổng kết để hiện ra: môn chỉ có điểm chữ thì hiện chữ.
export const totalText = (r, d = 1) => (r.total == null ? r.letter || "–" : Number(r.total).toFixed(d).replace(".", ","));

// Cột điểm làm sinh viên có thể bị cấm thi. Chỉ xét khi quy chế có khai điều kiện này.
export function banRisks(course, scheme) {
  if (!scheme?.ban || course.final != null) return [];
  return (course.comps || []).filter((c) => c.score != null).flatMap((c) => {
    if (c.score === 0) return [{ name: c.name, why: "zero" }];
    return /thi nghiem|\btn\b|\blab\b/.test(norm(c.name)) && c.score < scheme.ban.lab ? [{ name: c.name, why: "lab", min: scheme.ban.lab }] : [];
  });
}

export const counts = (c) => c.status !== "withdrawn" && !c.noGpa;
export const courseKey = (c) => norm(c.code || c.name).replace(/\s+/g, ""); // hai lần học cùng một môn có cùng khóa này

export function gpaOf(courses, scheme, over = {}) {
  const inc = [], missing = [];
  for (const c of courses.filter(counts)) {
    const r = over[c.id] != null ? { complete: true, total: over[c.id], ...convert(over[c.id], scheme, c.passMin ?? scheme.passMin) } : courseResult(c, scheme);
    r.complete ? inc.push({ c, ...r }) : missing.push(c);
  }
  const cr = sum(inc, (x) => x.c.credits), by10 = inc.filter((x) => x.total != null), cr10 = sum(by10, (x) => x.c.credits);
  return {
    gpa4: cr ? roundTo(sum(inc, (x) => x.gp * x.c.credits) / cr, scheme.gpaDigits) : null,
    gpa10: cr10 ? roundTo(sum(by10, (x) => x.total * x.c.credits) / cr10, 2) : null,
    raw4: cr ? sum(inc, (x) => x.gp * x.c.credits) / cr : null,
    credits: cr, passed: sum(inc.filter((x) => x.pass), (x) => x.c.credits), items: inc, missing,
  };
}

// Tích lũy: gộp môn học lại theo quy tắc 'best' (điểm cao nhất) hoặc 'last' (lần cuối), cộng phần nền đã học trước đó.
export function cumulative(courses, scheme, base, semOrder = {}, over = {}) {
  const groups = new Map();
  const missing = [];
  for (const c of courses.filter(counts)) {
    const r = over[c.id] != null ? { complete: true, total: over[c.id], ...convert(over[c.id], scheme, c.passMin ?? scheme.passMin) } : courseResult(c, scheme);
    if (!r.complete) { missing.push(c); continue; }
    const k = courseKey(c), cur = groups.get(k), item = { c, ...r };
    if (!cur) groups.set(k, item);
    else if (scheme.retake === "last" ? (semOrder[c.semesterId] ?? 0) >= (semOrder[cur.c.semesterId] ?? 0) : r.gp !== cur.gp ? r.gp > cur.gp : (r.total ?? -1) > (cur.total ?? -1)) groups.set(k, item);
  }
  const inc = [...groups.values()], by10 = inc.filter((x) => x.total != null), cr10 = sum(by10, (x) => x.c.credits);
  const b = base && base.credits > 0 && base.gpa4 != null ? base : null;
  const cr = sum(inc, (x) => x.c.credits) + (b ? b.credits : 0);
  const p4 = sum(inc, (x) => x.gp * x.c.credits) + (b ? b.gpa4 * b.credits : 0);
  return {
    gpa4: cr ? roundTo(p4 / cr, scheme.gpaDigits) : null, raw4: cr ? p4 / cr : null, credits: cr,
    gpa10: cr10 ? roundTo(sum(by10, (x) => x.total * x.c.credits) / cr10, 2) : null, // phần học trước khi dùng app chỉ có GPA hệ 4, nên không vào đây
    passed: sum(inc.filter((x) => x.pass), (x) => x.c.credits) + (b ? b.credits : 0), items: inc, missing, base: b,
  };
}

export const classify = (gpa4, scheme) => (gpa4 == null ? null : (scheme.classes.find((k) => gpa4 >= k.min - 1e-9) || scheme.classes.at(-1)).label);

// Điểm trung bình tối thiểu cần đạt ở (các) phần còn lại để tổng kết >= target.
export function needed(course, scheme, target) {
  const r = courseResult(course, scheme);
  const left = (course.comps || []).filter((c) => c.score == null);
  const wLeft = +sum(left, (c) => c.w).toFixed(4);
  if (r.complete) return { state: r.total >= target - 1e-9 ? "done" : "missed", left: [] };
  if (Math.abs(r.wSum - 100) > 0.01) return { state: "badweight", wSum: r.wSum, left: left.map((c) => c.name) };
  const step = scheme.compStep || 0.1;
  const totalIf = (s) => roundTo(r.pts + (roundStep(s, scheme.compStep) * wLeft) / 100, scheme.totalDigits);
  const names = left.map((c) => c.name);
  if (totalIf(0) >= target - 1e-9) return { state: "safe", score: 0, left: names, wLeft };
  if (totalIf(10) < target - 1e-9) return { state: "impossible", best: totalIf(10), left: names, wLeft };
  let x = Math.max(0, Math.floor((((target - r.pts) / (wLeft / 100)) - 1.5) / step) * step);
  while (totalIf(x) < target - 1e-9) x = +(x + step).toFixed(4);
  return { state: "need", score: x, left: names, wLeft };
}

// Điểm hệ 10 trung bình ứng với một mức GPA: nội suy giữa hai mức gần nhất của quy chế.
export function scoreFor(gpa, scheme) {
  if (gpa == null || !scheme) return null;
  const low = new Map(); for (const b of scheme.bands) low.set(b.gp, Math.min(low.get(b.gp) ?? 99, b.min));
  const xs = [...low].sort((a, b) => a[0] - b[0]), hi = xs.find(([g]) => g >= gpa - 1e-9), lo = [...xs].reverse().find(([g]) => g <= gpa + 1e-9);
  if (!hi || !lo) return (hi || lo)[1];
  return roundTo(hi[0] === lo[0] ? hi[1] : lo[1] + ((gpa - lo[0]) / (hi[0] - lo[0])) * (hi[1] - lo[1]), 1);
}

// GPA trung bình cần đạt cho số tín chỉ còn lại.
export function neededGpa(target, doneCredits, doneGpa, leftCredits) {
  if (!(leftCredits > 0)) return { state: "none" };
  const x = (target * (doneCredits + leftCredits) - (doneGpa || 0) * doneCredits) / leftCredits;
  if (x > 4 + 1e-9) return { state: "impossible", gpa: x, best: ((doneGpa || 0) * doneCredits + 4 * leftCredits) / (doneCredits + leftCredits) };
  return { state: x <= 0 ? "safe" : "need", gpa: Math.max(0, x) };
}

// Môn đang kéo GPA xuống: GPA sẽ tăng bao nhiêu nếu bỏ môn đó khỏi phép tính.
export function draggers(items) {
  const cr = sum(items, (x) => x.c.credits), p = sum(items, (x) => x.gp * x.c.credits);
  if (items.length < 2) return [];
  return items
    .map((x) => ({ ...x, impact: (p - x.gp * x.c.credits) / (cr - x.c.credits) - p / cr }))
    .filter((x) => x.impact > 0.004).sort((a, b) => b.impact - a.impact);
}
