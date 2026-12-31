// Đọc ngày và giờ gõ kiểu Việt Nam. Ô ngày giờ của trình duyệt theo ngôn ngữ trình duyệt: bản tiếng Anh đặt tháng trước ngày và dùng AM/PM,
// nên gõ 15/01/2027 lưu thành 01/12/2027 mà không báo. Ở đây đọc không chắc thì trả lỗi, không đoán.
// Trả về { v, sure } hoặc { err }. sure = false: đọc được nhưng có thể còn đang gõ dở (thiếu năm, thiếu phút), chỉ chốt khi rời ô.
import { norm, diffDays, dmy } from "../util.js";

const two = (n) => String(n).padStart(2, "0"), days = (y, m) => new Date(y, m, 0).getDate();
const DATE = "Chưa đọc được ngày. Gõ ngày/tháng/năm, ví dụ 25/12/2026.", TIME = "Chưa đọc được giờ. Gõ giờ:phút, ví dụ 13:30 hoặc 7h30.";

export function readDate(text, { today, min, max, was } = {}) {
  let s = norm(text).trim().replace(/^(?:(?:thu (?:hai|ba|tu|nam|sau|bay|[2-7])|chu nhat|t[2-7]|cn)\b[\s,]*)?(?:ngay\s+)?/, ""), m, d, mo, y = null, full = true;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else {
    s = s.replace(/\s*(?:thang|thg)\s*/, "/").replace(/\s*,?\s*nam\s*/, "/").replace(/\s*[/.,-]\s*|\s+/g, "/");
    if ((m = s.match(/^(\d{2})(\d{2})(\d{4}|\d{2})?$/)) || (m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?$/))) { [d, mo] = [+m[1], +m[2]]; if (m[3]) y = +m[3] + (m[3].length === 2 ? 2000 : 0); full = m[3]?.length === 4; }
    else return { err: DATE };
  }
  if (mo > 12) return { err: "Tháng chỉ từ 1 đến 12. Gõ ngày trước, tháng sau, ví dụ 25/12/2026." }; if (!mo || !d || d > 31) return { err: DATE };
  const iso = (k) => `${k}-${two(mo)}-${two(d)}`, out = (v) => (v === was ? "" : min && v < min ? `Chọn từ ${dmy(min)} trở đi.` : max && v > max ? `Không sau ngày ${dmy(max)}.` : "");
  if (y == null) { // thiếu năm: năm gần hôm nay nhất mà vẫn trong khoảng cho phép
    const now = +today.slice(0, 4), c = [now - 1, now, now + 1].filter((k) => d <= days(k, mo)).sort((a, b) => !!out(iso(a)) - !!out(iso(b)) || Math.abs(diffDays(today, iso(a))) - Math.abs(diffDays(today, iso(b)))); y = c[0] ?? now;
  }
  if (y < 2000 || y > 2099) return { err: "Năm phải từ 2000 đến 2099." }; if (d > days(y, mo)) return { err: `Tháng ${mo}/${y} chỉ có ${days(y, mo)} ngày.` };
  const e = out(iso(y)); return e ? { err: e } : { v: iso(y), sure: full };
}

// late: cho phép 24:00, dùng cho giờ kết thúc của một khung.
export function readTime(text, late) {
  const m = norm(text).trim().match(/^(?:(\d{1,2})(?:\s*(?:[:.]|h|g(?:io)?)\s*|\s+)(\d{1,2})(?::\d\d)?\s*(?:p|phut)?|(\d{1,2})(\d\d)|(\d{1,2})\s*(?:h|g(?:io)?)?)\s*(sa|am|sang|ch|pm|chieu|toi)?$/);
  if (!m) return { err: TIME }; let h = +(m[1] ?? m[3] ?? m[5]); const k = m[2] ?? m[4] ?? "", pm = /^(ch|pm|chieu|toi)$/.test(m[6] || ""), am = !!m[6] && !pm;
  if (k.length === 1) return { err: "Phút gồm hai chữ số, ví dụ 7:05." }; if (m[6] && h > 12 && am) return { err: TIME }; if (pm && h < 12) h += 12; if (am && h === 12) h = 0;
  if (h === 24 && +k === 0 && late) return { v: "24:00", sure: !!k }; if (h > 23 || +k > 59) return { err: "Giờ từ 00:00 đến 23:59." };
  return { v: `${two(h)}:${k || "00"}`, sure: !!k && (m[3] === undefined || m[3].length === 2) };
}
