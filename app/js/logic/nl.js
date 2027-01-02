// Hiểu câu tiếng Việt về giờ bận: "Chiều mai từ 2h đến 5h tôi bận", "tối thứ 2, 4, 6 tuần sau"… Có test.
// Bỏ dấu thì "tôi", "tối", "tới" giống hệt nhau, nên phải tách các từ chỉ buổi trước khi bỏ dấu.
import { norm, addDays, weekStart, range, ymd } from "../util.js";

const PART = { sang: [360, 720], trua: [660, 810], chieu: [720, 1080], toi: [1080, 1439], dem: [1200, 1439] };
const PART_VI = { sang: "buổi sáng", trua: "buổi trưa", chieu: "buổi chiều", toi: "buổi tối", dem: "buổi đêm" };
const DAY = "(?:thu\\s*(?:hai|ba|tu|nam|sau|bay|[2-7])|t[2-7]|chu nhat|cn)";

// Chuyển câu về dạng không dấu, trong đó buổi trong ngày thành psang, ptrua, pchieu, ptoi, pdem và "tới" thành "den" hoặc "sau".
function plain(text) {
  const s0 = String(text || "").normalize("NFC").toLowerCase(), word = (w) => new RegExp(`(^|[^\\p{L}])${w}(?![\\p{L}])`, "gu");
  if (/[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/.test(s0)) {
    const s = s0.replace(word("tôi"), "$1minh").replace(word("bạn"), "$1nguoi").replace(/tối (đa|thiểu)/g, " ").replace(/tối ưu/g, " ")
      .replace(word("sáng"), "$1psang").replace(word("trưa"), "$1ptrua").replace(word("chiều"), "$1pchieu").replace(word("tối"), "$1ptoi").replace(word("đêm"), "$1pdem").replace(word("khuya"), "$1pdem");
    return tidy(norm(s));
  }
  let q = norm(s0);
  q = q.replace(/(\d\s*(?:h|g|gio|:)\s*\d*) toi (?=\d)/g, "$1 den ").replace(/\b(trua|chieu|khuya)\b/g, (_, k) => (k === "khuya" ? "pdem" : "p" + k));
  q = q.replace(/\b(sang|toi|dem)\b(?= (?:nay|mai|qua|kia|hom|thu|t[2-7]|cn|chu nhat|\d{1,2}\/))/g, "p$1").replace(/\b(buoi|vao|ban) (sang|toi|dem)\b/g, "$1 p$2").replace(/(\d\s*(?:h|g|gio)\s*\d*) (sang|toi|dem)\b/g, "$1 p$2");
  return tidy(q);
}
function tidy(q) {
  return q.replace(/[–—~]|->/g, "-").replace(/\s+/g, " ").trim()
    .replace(new RegExp(`\\b(tuan|thang|ngay|${DAY}) toi\\b(?! (?:${DAY}|\\d|ngay|het|p[a-z]+|mai))`, "g"), "$1 sau")
    .replace(/\btoi(?= (?:\d|ngay|het|thu|t[2-7]\b|cn|chu nhat|p[a-z]+))/g, "den");
}

const NUM = { hai: 1, ba: 2, tu: 3, nam: 4, sau: 5, bay: 6 };
const wd = (x) => { const k = x.replace(/^thu\s*|^t(?=\d)/, ""); return k === "cn" || k === "chu nhat" ? 7 : NUM[k] || +k - 1; };

// Tìm các mốc ngày cùng vị trí trong câu, rồi nối "A đến B" thành cả khoảng.
function days(q, t) {
  const at = [], put = (m, d) => { const i = m.index, j = i + m[0].length; if (d.length && !at.some((a) => i < a.j && a.i < j)) at.push({ i, j, d }); };
  const each = (re, f) => { let m; while ((m = re.exec(q))) f(m); };
  const real = (y, mo, d) => { const x = new Date(y, mo - 1, d); return x.getMonth() === mo - 1 && x.getDate() === d ? ymd(x) : null; }, Y = +t.slice(0, 4), M = +t.slice(5, 7);
  const near = (d, mo, y) => { if (y) return real(y < 100 ? 2000 + y : y, mo, d); const x = real(Y, mo, d); return x && x < addDays(t, -60) ? real(Y + 1, mo, d) : x; };
  const only = (d) => { const x = real(Y, M, d); return x && x >= t ? x : real(M === 12 ? Y + 1 : Y, (M % 12) + 1, d); }; // "ngày 25" không nói tháng: lần gần nhất sắp tới
  const span = (s, f) => { const o = []; let last = null, to = false; for (const p of s.match(/\d+|den|-/g) || []) { if (p === "den" || p === "-") { to = true; continue; } const d = f(+p); if (!d) return []; if (to && last && d > last) o.push(...range(addDays(last, 1), d)); else o.push(d); last = d; to = false; } return o; };
  const LIST = "\\d{1,2}(?:\\s*(?:,|va|den|-)\\s*(?:ngay )?\\d{1,2})*";
  each(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?!\d)/g, (m) => put(m, [near(+m[1], +m[2], +m[3] || 0)].filter(Boolean)));
  each(new RegExp(`\\b(?:ngay |mung |mong )?(${LIST}) thang (\\d{1,2})(?!\\d)`, "g"), (m) => put(m, span(m[1], (d) => near(d, +m[2]))));
  each(new RegExp(`\\bngay (${LIST})(?!\\d|\\s*(?:h|g|gio|thang|ngay)\\b|\\s*[:/])`, "g"), (m) => put(m, span(m[1], only)));
  const next = /tuan sau/.test(q) ? 7 : 0;
  each(new RegExp(`\\b${DAY}(?:\\s*(?:,|va|&)\\s*(?:${DAY}|[2-7](?!\\d|\\s*(?:h|g|gio)\\b|\\s*[:/]))|(?:\\s+[2-7](?!\\d|\\s*(?:h|g|gio)\\b|\\s*[:/])){2,})*`, "g"), (m) => {
    const xs = [...m[0].matchAll(new RegExp(`${DAY}|[2-7]`, "g"))].map((x) => wd(x[0])); put(m, xs.map((k) => { const d = addDays(weekStart(t), k - 1); return next ? addDays(d, 7) : d < t ? addDays(d, 7) : d; }));
  });
  each(/\b(?:hom|bua|ngay) nay\b|\b(?:p[a-z]+) nay\b|\btu nay\b/g, (m) => put(m, [t]));
  each(/\bngay mai\b|\bmai\b/g, (m) => put(m, [addDays(t, 1)])); each(/\bngay kia\b|\bngay mot\b|\bmot\b(?= (?:minh|em|ban))/g, (m) => put(m, [addDays(t, 2)])); each(/\bhom qua\b|\bp[a-z]+ qua\b/g, (m) => put(m, [addDays(t, -1)]));
  each(/\b(\d{1,2}) ngay nua\b/g, (m) => put(m, [addDays(t, +m[1])])); each(/\b(\d{1,2}) ngay (?:sau|tiep|lien)\b(?: theo)?/g, (m) => put(m, +m[1] <= 31 && +m[1] > 0 ? range(t, addDays(t, +m[1] - 1)) : []));
  at.sort((a, b) => a.i - b.i);
  let mixed = false; const out = [];
  at.forEach((a, k) => {
    const p = at[k - 1], gap = p ? q.slice(p.j, a.i).replace(/\b(?:tuan sau|tuan nay|p[a-z]+)\b/g, " ") : "";
    if (p && /^\s*(?:den|-)\s*(?:het )?(?:ngay )?\s*$/.test(gap)) { const from = p.d.at(-1); let to = a.d[0]; if (to < from) to = addDays(to, 7); if (to > from && to <= addDays(from, 60)) { out.push(...range(addDays(from, 1), to), ...a.d.slice(1)); return; } }
    if (p && /\bden\b.*\d\s*(?:h|g|gio|:)/.test(gap)) mixed = true; // "từ 8h thứ 2 đến 10h thứ 4": để AI đọc
    out.push(...a.d);
  });
  if (!at.length || at.every((a) => /^(?:p[a-z]+ )?$/.test(q.slice(a.i, a.j)))) {
    const w = weekStart(t), sat = addDays(w, 5), sun = addDays(w, 6);
    if (/cuoi tuan/.test(q)) out.push(...(next ? [addDays(sat, 7), addDays(sun, 7)] : [sat, sun].filter((d) => d >= t)));
    else if (/dau tuan|giua tuan/.test(q)) mixed = true;
    else if (next) out.push(...range(addDays(w, 7), addDays(w, 13)));
    else if (/tuan nay/.test(q)) out.push(...range(t, sun));
  }
  let rest = q; for (const a of at) rest = rest.slice(0, a.i) + rest.slice(a.i, a.j).replace(/p(?:sang|trua|chieu|toi|dem)|[^ ]/g, (x) => (x.length > 1 ? x : " ")) + rest.slice(a.j);
  return { list: [...new Set(out)], mixed, rest };
}

const P = "(?:\\s*(p(?:sang|trua|chieu|toi|dem)))?", CLOCK = `(\\d{1,2})\\s*(?:gio|h|g|:)\\s*(\\d{2}(?!\\d)|ruoi)?(?:\\s*phut)?${P}`;
const pm = (h, k) => (h >= 12 ? h : k === "pchieu" ? h + 12 : k === "ptoi" ? (h >= 4 ? h + 12 : h) : k === "pdem" ? (h >= 7 ? h + 12 : h) : k === "ptrua" ? (h <= 3 ? h + 12 : h) : h);
const min = (h, m) => Math.min(1439, h * 60 + (m === "ruoi" ? 30 : +(m || 0)));

function times(q) {
  const ps = [...new Set([...q.replace(new RegExp(CLOCK, "g"), " ").matchAll(/p(?:sang|trua|chieu|toi|dem)/g)].map((m) => m[0]))], ctx = ps.length === 1 ? ps[0] : null, wins = []; let m;
  const pair = (h1, m1, k1, h2, m2, k2) => {
    let a = +h1, b = +h2; if (a > 24 || b > 24) return;
    const A = k1 || (k2 && (k2 === "psang" || a <= b) ? k2 : null) || (k2 ? null : ctx), B = k2 || (k1 ? (b > a ? k1 : null) : ctx);
    a = pm(a, A); b = pm(b, B); if (!A && !B && a >= 1 && a <= 5 && b < 12) { a += 12; b += 12; } // "bận 2h đến 5h": không ai bận từ 2 giờ sáng
    const x = min(a, m1); let y = min(b, m2); if (y <= x && b < 12) y = min(b + 12, m2); if (y <= x) y = 1439; if (y > x) wins.push([x, y]);
  };
  let r = q.replace(new RegExp(`${CLOCK}\\s*(?:den|-)\\s*${CLOCK}`, "g"), (_, a, b, c, d, e, f) => { pair(a, b, c, d, e, f); return " "; });
  r = r.replace(new RegExp(`\\b(?:tu\\s*)?(\\d{1,2})\\s*(?:den|-)\\s*${CLOCK}`, "g"), (x, a, d, e, f) => { pair(a, 0, null, d, e, f); return " "; }); // "từ 7 đến 9h tối"
  if (wins.length) return { wins };
  const one = (h, mm, k) => { let a = pm(+h, k || ctx); if (!k && !ctx && a >= 1 && a <= 5) a += 12; return min(a, mm); };
  if ((m = r.match(new RegExp(`\\b(?:sau|tu)\\s*(?:luc\\s*)?${CLOCK}`))) && +m[1] <= 24) return { wins: [[one(m[1], m[2], m[3]), 1439]] };
  if ((m = r.match(new RegExp(`\\b(?:truoc|den)\\s*${CLOCK}`))) && +m[1] <= 24) return { wins: [[0, one(m[1], m[2], m[3])]] };
  if ((m = r.match(new RegExp(CLOCK))) && +m[1] <= 24) { const a = one(m[1], m[2], m[3]); return { wins: [[a, Math.min(1439, a + 120)]], open: true }; }
  if (ps.length) { const ks = Object.keys(PART).filter((k) => ps.includes("p" + k)); return { wins: ks.map((k) => PART[k]), part: ks.map((k) => PART_VI[k]).join(", ") }; }
  return { wins: [] };
}

// intent: 'missed' (chưa làm xong), 'rest' (nghỉ), 'busy', hoặc null nếu không chắc.
// unsure: 'day' là chưa nói giờ, 'end' là chưa nói giờ kết thúc.
export function parseBusy(text, t) {
  const q = plain(text); if (!q) return null;
  const { list: ds, mixed, rest: left } = days(q, t);
  if (/(chua|khong|ko|k) (hoan thanh|lam xong|hoc xong|lam het|hoc het|lam kip|hoc kip|xong)|con (?:do|dang do)|bo lo|lo mat/.test(q)) return { intent: "missed", dates: ds.length ? ds : [addDays(t, -1)] };
  if (mixed) return null;
  const tm = times(left), rest = /\bnghi\b|(?:khong|ko) hoc|khong the hoc|xa hoi|xa stress/.test(q);
  const busy = /\bban\b|dot xuat|co viec|di choi|di lam|lam them|kham benh|ve que|ve nha|du lich|cong tac|dam cuoi|sinh nhat|su kien|\bhop\b|\bom\b|\btruc\b|\bthi\b|hoc bu|hoc them|phong van|da bong|(?:khong|ko) ranh/.test(q);
  if (!rest && !busy && !(tm.wins.length && !tm.open)) return null;
  if (!ds.length && !tm.wins.length && !/mot ngay|ca ngay|1 ngay/.test(q)) return null;
  const whole = !tm.wins.length, items = [];
  for (const d of (ds.length ? ds : [t]).sort()) for (const [a, b] of whole ? [[0, 1439]] : tm.wins) items.push({ date: d, start: a, end: b });
  return { intent: rest && !busy && whole ? "rest" : "busy", items, whole, part: tm.part || null, unsure: tm.open ? "end" : whole && /dot xuat|co viec/.test(q) ? "day" : false };
}
export const parts = PART;

// Một thời điểm nói gọn: "thứ 6", "10/1 lúc 5h chiều", "8h tối mai". Trả { date, time }, chưa nói giờ thì time trống.
// Còn chữ nào chưa hiểu, có từ hai ngày trở lên, hoặc chỉ nói buổi mà không nói giờ thì trả null để nơi gọi hỏi cách khác.
// bare: nhận cả câu chỉ có giờ ("8h tối"), khi đó date trống.
const FILL = /\b(?:luc|vao|ngay|truoc|den|het|cuoi|toi|nay|la|han|nop|tuan sau|tuan nay)\b/g;
export function readWhen(text, t, bare) {
  const q = plain(text); if (!q) return null;
  const { list, mixed, rest } = days(q, t); if (mixed || list.length > 1 || (!list.length && !bare)) return null;
  const r = rest.replace(/\b(?:truoc|den)\b/g, " "), tm = times(r); if (tm.wins.length > 1 || (tm.wins.length && !tm.open)) return null;
  const left = r.replace(new RegExp(CLOCK, "g"), " ").replace(/p(?:sang|trua|chieu|toi|dem)/g, " ").replace(FILL, " ").replace(/[\s,.;:!-]+/g, "");
  return left || (!list.length && !tm.wins.length) ? null : { date: list[0] || "", time: /\b12\s*(?:gio|h|g)\s*pdem/.test(r) ? "23:59" : tm.wins.length ? `${String(Math.floor(tm.wins[0][0] / 60)).padStart(2, "0")}:${String(tm.wins[0][0] % 60).padStart(2, "0")}` : "" };
}

// ---- Số đọc bằng chữ ----
// Nhận giọng nói có nơi trả về "tám giờ", "năm mươi nghìn". Chỉ đổi ra chữ số khi đứng trước đơn vị, hoặc sau chữ như ngày, tháng, chương.
// "Thứ hai", "gọi cho ba", "năm nay" giữ nguyên. Chữ không dấu thì không đoán.
const ONE = { một: 1, mốt: 1, hai: 2, ba: 3, bốn: 4, tư: 4, năm: 5, lăm: 5, nhăm: 5, sáu: 6, bảy: 7, bẩy: 7, tám: 8, chín: 9 }, set = (s) => new Set(s.split(" "));
const UNIT = set("giờ tiếng phút nghìn ngàn triệu đồng câu thẻ ngày tuần buổi điểm phẩy"), MASS = set("kg ký kí cân ki"), LEAD = set("ngày mùng mồng tháng chương câu bài phẩy triệu"), NOT = set("mai kia mốt hôm nay này sau tới trước thứ"), AFTER = set("phút sáng trưa chiều tối đêm khuya");
// Cách đọc một số dưới 1000. Sai cách thì trả null.
const worth = (q) => { let i = 0, v = 0; const d = (k) => (Object.hasOwn(ONE, q[k] ?? "") ? ONE[q[k]] : null); if (q[1] === "trăm" && d(0)) { v = d(0) * 100; i = 2; } if (q[i] === "mười") { v += 10; i++; } else if (q[i + 1] === "mươi" && d(i) > 1) { v += d(i) * 10; i += 2; } else if (q.length - i === 2 && d(i) > 1 && ["mốt", "lăm", "nhăm"].includes(q[i + 1])) return v + d(i) * 10 + d(i + 1); if (d(i) != null) v += d(i++); return i === q.length && i ? v : null; };
export function digits(s) {
  const W = String(s || "").split(" "), low = W.map((w) => w.toLowerCase().replace(/[.,;:!?]+$/, "")), num = (k) => Object.hasOwn(ONE, low[k] ?? "") || ["mười", "mươi", "trăm"].includes(low[k]), end = (k) => /[.,;:!?]$/.test(W[k] || "");
  for (let j = W.length; j > 0; j--) {
    if (!num(j - 1) || (num(j) && !end(j - 1))) continue; let i = j - 1; while (i > 0 && num(i - 1) && !end(i - 1)) i--; const q = low.slice(i, j), nx = end(j - 1) ? "" : low[j] || "", pv = low[i - 1] || "", dad = q.length === 1 && q[0] === "ba";
    const unit = nx && ((UNIT.has(nx) && !(["ngày", "tuần"].includes(nx) && NOT.has(low[j + 1]))) || (MASS.has(nx) && q.length > 1) || (["đến", "tới"].includes(nx) && /^\d/.test(low[j + 1] || ""))), lead = (LEAD.has(pv) && !(dad && nx === "mẹ")) || (pv === "giờ" && (q.length > 1 || !nx || AFTER.has(nx)));
    if (unit || lead) for (let k = 0; k < q.length; k++) { const v = worth(q.slice(k)); if (v == null) continue; const tail = (W[j - 1].match(/[.,;:!?]+$/) || [""])[0]; W.splice(i + k, q.length - k, v + tail); low.splice(i + k, q.length - k, String(v)); break; }
    j = i + 1;
  }
  return W.join(" ").replace(/\b[Nn]ửa (?:tiếng|giờ)(?![\p{L}])/gu, "30 phút").replace(/(\d) phẩy (\d)/g, "$1,$2");
}
