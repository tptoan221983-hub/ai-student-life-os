// Hàm dùng chung: ngày giờ, chuỗi, số. Không phụ thuộc trình duyệt để chạy test bằng node.

export const uid = () => {
  const abc = "abcdefghijklmnopqrstuvwxyz0123456789";
  const b = new Uint8Array(10);
  (globalThis.crypto || {}).getRandomValues ? crypto.getRandomValues(b) : b.forEach((_, i) => (b[i] = Math.random() * 256));
  return "x" + [...b].map((v) => abc[v % 36]).join("");
};

const two = (n) => String(n).padStart(2, "0");

// ---- Ngày: chuỗi 'YYYY-MM-DD' theo giờ máy ----
export const ymd = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const toDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const today = () => ymd(new Date());
export const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return ymd(d); };
export const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5); // b - a
export const dow = (s) => { const d = toDate(s).getDay(); return d === 0 ? 7 : d; }; // 1 = Thứ Hai … 7 = Chủ Nhật
export const weekStart = (s) => addDays(s, 1 - dow(s));
export const range = (from, to) => { const out = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out; };
export const monthKey = (s) => s.slice(0, 7);
export const maxDate = (a, b) => (a > b ? a : b);
export const minDate = (a, b) => (a < b ? a : b);

export const DOW = ["", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"];
export const DOW_S = ["", "T2", "T3", "T4", "T5", "T6", "T7", "CN"];
export const dm = (s) => { const [, m, d] = s.split("-"); return `${+d}/${+m}`; };
export const dmy = (s) => { const [y, m, d] = s.split("-"); return `${d}/${m}/${y}`; };
export const dayName = (s) => `${DOW[dow(s)]}, ${dm(s)}`;
export const relDay = (s, t = today()) => {
  const n = diffDays(t, s);
  if (n === 0) return "Hôm nay";
  if (n === 1) return "Ngày mai";
  if (n === -1) return "Hôm qua";
  if (n > 1 && n < 7) return DOW[dow(s)];
  return `${DOW_S[dow(s)]} ${dm(s)}`;
};
export const leftText = (date, time, t = today(), m = nowMin()) => {
  const n = diffDays(t, date);
  const mins = n * 1440 + (time == null ? 1439 : time) - m;
  if (mins < 0) return n === 0 ? "đã quá giờ" : `quá hạn ${Math.max(1, -n)} ngày`;
  if (mins < 60) return `còn ${mins} phút`;
  if (mins < 1440) return `còn ${Math.floor(mins / 60)} giờ`;
  return `còn ${n} ngày`;
};

// ---- Giờ: số phút từ 0h ----
export const hm = (m) => { const x = Math.min(m, 1440); return x === 1440 ? "24:00" : `${two(Math.floor(x / 60))}:${two(x % 60)}`; };
export const toMin = (s) => { if (typeof s === "number") return s; const [h, m] = String(s || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
export const dur = (m) => {
  m = Math.round(m);
  if (m < 60) return `${m} phút`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h}h${two(r)}` : `${h} giờ`;
};

// ---- Chuỗi ----
export const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
export const cut = (s, n) => { s = String(s ?? "").trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; };
export const bytes = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1).replace(/\.0$/, "").replace(".", ",")} MB`);
export const num = (x, d = 1) => (x == null || Number.isNaN(x) ? "–" : Number(x).toFixed(d).replace(".", ","));
export const money = (n) => `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")} đ`;
export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const sum = (arr, f = (x) => x) => arr.reduce((t, x) => t + (+f(x) || 0), 0);
export const by = (f) => (a, b) => { const x = f(a), y = f(b); return x < y ? -1 : x > y ? 1 : 0; };
export const groupBy = (arr, f) => { const m = new Map(); for (const x of arr) { const k = f(x); m.has(k) ? m.get(k).push(x) : m.set(k, [x]); } return m; };
export const vnInt = (x) => (x == null || x === "" ? "" : Number(x).toLocaleString("vi-VN"));
export const vn = (x) => (x == null || x === "" ? "" : String(x).replace(".", ","));
export const parseNum = (s) => { if (s === "" || s == null) return null; const x = Number(String(s).trim().replace(",", ".")); return Number.isFinite(x) ? x : null; };
// Số tiền kiểu Việt Nam: 50000, 50.000, 50,000, 50k, 1tr5, 1,5 triệu. Không hiểu thì null.
export const MONEY_HINT = "Viết 50000, 50.000, 50k hoặc 1tr5.";
export const parseMoney = (x) => {
  const s = norm(x).replace(/\s+/g, "").replace(/(vnd|dong|d)$/, ""), m = s.match(/^(\d+)(?:[.,](\d+))?(k|nghin|ngan|tr|trieu)(\d{1,3})?$/);
  if (m) { const u = /^t/.test(m[3]) ? 1e6 : 1e3; return Math.round(+`${m[1]}.${m[2] || 0}` * u + (m[4] ? (+m[4].padEnd(3, "0") * u) / 1000 : 0)); }
  return /^\d+$/.test(s) ? +s : /^\d{1,3}([.,]\d{3})+$/.test(s) ? +s.replace(/[.,]/g, "") : null;
};
export const utf8 = (s) => new TextEncoder().encode(s).length;
export const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
export const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
// Tên kỳ thi để hiện: "Đại số" thành "Thi Đại số", còn "Kiểm tra giữa kỳ" và "Thi thử" giữ nguyên.
export const thi = (n) => (/^(thi|kiểm tra|bảo vệ|vấn đáp)(\s|$)/i.test(String(n || "").normalize("NFC").trim()) ? String(n).trim() : `Thi ${n}`);
