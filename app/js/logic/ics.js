// Đọc tệp lịch .ics (BKeL/Moodle, Google, Apple, Outlook). Chạy tại máy, không gọi AI, có test.
import { ymd, norm, addDays, dow, cut } from "../util.js";

const unesc = (s) => s.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1").trim();
// Giờ treo tường ở một múi giờ khác thành thời điểm thật.
function zoned(y, mo, d, h, mi, tz) {
  const want = Date.UTC(y, mo, d, h, mi); let t = want;
  try {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
    for (let i = 0; i < 2; i++) { const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, +x.value])); t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); }
    return new Date(t);
  } catch { return new Date(y, mo, d, h, mi); } // tên múi giờ lạ: coi như giờ máy
}
function when(v, par = {}) {
  const m = String(v || "").trim().match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/); if (!m) return null;
  const [, y, mo, d, h, mi, , z] = m, date = `${y}-${mo}-${d}`; if (h == null) return { date, min: 0, allDay: true };
  const t = z ? new Date(Date.UTC(+y, mo - 1, +d, +h, +mi)) : par.TZID ? zoned(+y, mo - 1, +d, +h, +mi, par.TZID.replace(/^"|"$/g, "")) : new Date(+y, mo - 1, +d, +h, +mi);
  return { date: ymd(t), min: t.getHours() * 60 + t.getMinutes(), allDay: false, at: t.getTime() };
}
export function parseIcs(text) {
  const lines = String(text || "").replace(/\r?\n[ \t]/g, "").split(/\r?\n/), out = []; let cur = null, deep = 0;
  for (const l of lines) {
    const m = l.match(/^([A-Za-z0-9-]+)((?:;[^:;=]+=(?:"[^"]*"|[^:;]*))*):(.*)$/); if (!m) continue;
    const k = m[1].toUpperCase(), par = Object.fromEntries((m[2].match(/;[^:;=]+=(?:"[^"]*"|[^:;]*)/g) || []).map((x) => { const i = x.indexOf("="); return [x.slice(1, i).toUpperCase(), x.slice(i + 1)]; })), v = m[3];
    if (k === "BEGIN") { if (/^V(EVENT|TODO)$/i.test(v)) { cur = { kind: v.toUpperCase(), uid: "", title: "", desc: "", loc: "", cats: [], start: null, end: null, rule: null, ex: [] }; deep = 0; } else if (cur) deep++; continue; }
    if (k === "END") { if (!cur) continue; if (/^V(EVENT|TODO)$/i.test(v)) { if (cur.start || cur.due) out.push(cur); cur = null; } else deep--; continue; }
    if (!cur || deep) continue; // bỏ phần chuông nhắc lồng bên trong
    if (k === "UID") cur.uid = v.trim(); else if (k === "SUMMARY") cur.title = unesc(v); else if (k === "DESCRIPTION") cur.desc = unesc(v); else if (k === "LOCATION") cur.loc = unesc(v);
    else if (k === "CATEGORIES") cur.cats.push(...(v.match(/(?:\\.|[^,\\])+/g) || []).map(unesc).filter(Boolean)); else if (k === "DTSTART") cur.start = when(v, par); else if (k === "DTEND") cur.end = when(v, par); else if (k === "DUE") cur.due = when(v, par);
    else if (k === "DURATION") { const d = v.match(/^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/); if (d) cur.len = (+d[1] || 0) * 10080 + (+d[2] || 0) * 1440 + (+d[3] || 0) * 60 + (+d[4] || 0); }
    else if (k === "RRULE") cur.rule = Object.fromEntries(v.split(";").map((x) => x.split("="))); else if (k === "EXDATE") v.split(",").forEach((x) => { const w = when(x, par); if (w) cur.ex.push(w.date); });
    else if (k === "STATUS") cur.status = v.trim().toUpperCase(); else if (k === "RECURRENCE-ID") cur.part = when(v, par);
  }
  return out;
}

const DUE = /\bis due\b|\bdue\b|den han|het han|han nop|han chot|deadline|\bcloses$|should be completed|can duoc hoan thanh|nop bai/, OPEN = /\bopens$|bat dau mo|available from|co the bat dau/;
// So chữ có dấu: bỏ dấu thì "đóng" lẫn với "chuyển động", "mở" lẫn với "mờ".
const SHUT_VI = /(^|\s)đóng$/, OPEN_VI = /(^|\s)mở$/;
const TAIL = /\s*(?:[-–:(]\s*)?(?:is due(?: to be graded)?|đến hạn|hết hạn|closes|đóng|should be completed|cần được hoàn thành)\)?\s*\.?$/i;
const BYDAY = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 7 };
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

// Đổi luật lặp của lịch sang luật lặp của app. Chỉ nhận lặp hằng ngày và hằng tuần.
export function ruleOf(e) {
  const r = e.rule; if (!r) return null; const f = r.FREQ, n = Math.max(1, +(r.INTERVAL || 1));
  if (!["WEEKLY", "DAILY"].includes(f) || (f === "DAILY" && n > 1) || n > 4) return false;
  const days = f === "DAILY" ? [1, 2, 3, 4, 5, 6, 7] : r.BYDAY ? r.BYDAY.split(",").map((x) => BYDAY[x.slice(-2)]).filter(Boolean).sort() : [dow(e.start.date)];
  let to = r.UNTIL ? when(r.UNTIL)?.date || null : null;
  if (!to && r.COUNT) { let c = +r.COUNT, d = e.start.date; const w0 = addDays(d, 1 - dow(d)); for (let i = 0; i < 3000 && c > 0; i++, d = addDays(d, 1)) { const wk = Math.round((new Date(addDays(d, 1 - dow(d))) - new Date(w0)) / 6048e5); if (days.includes(dow(d)) && wk % n === 0) { c--; to = d; } } }
  return { days, from: e.start.date, to, every: n };
}

// Sắp từng mục thành hạn nộp hoặc lịch, và so với dữ liệu đang có. Không ghi gì.
export function icsItems(evs, { courses = [], tasks = [], events = [], today }) {
  const words = courses.map((c) => ({ c, code: norm(c.code).replace(/\s/g, ""), name: norm(c.name) }));
  const find = (e) => { const cat = norm(e.cats.join(" ")), t = norm(`${e.cats.join(" ")} ${e.title} ${e.desc.slice(0, 300)}`), k = t.replace(/\s/g, ""); return (words.find((w) => w.code.length >= 4 && k.includes(w.code)) || words.find((w) => w.name.length >= 6 && cat.includes(w.name)) || words.filter((w) => w.name.length >= 6 && t.includes(w.name)).sort((a, b) => b.name.length - a.name.length)[0])?.c.id || ""; };
  return evs.map((e, i) => {
    const n = norm(e.title).trim(), vi = e.title.normalize("NFC").toLowerCase().trim(), shut = SHUT_VI.test(vi) || /\bcloses$/.test(n), a = e.start || e.due, end = e.end || (e.len ? null : e.start), len = e.len ?? (end && a ? (end.allDay || a.allDay ? (end.allDay && end.date > a.date ? 1440 : 0) : Math.round((end.at - a.at) / 60000)) : 0);
    const open = (OPEN.test(n) || OPEN_VI.test(vi)) && !DUE.test(n), due = !open && (e.kind === "VTODO" || shut || DUE.test(n) || (len <= 0 && !a.allDay && !e.rule)), w = e.due || (due && end && end.date > a.date ? end : a);
    const x = { id: "i" + i, uid: e.uid, title: cut((due ? e.title.replace(TAIL, "") : e.title).replace(/\s+/g, " ") || "Mục không tên", 160), desc: cut(e.desc.replace(/<[^>]+>/g, " ").replace(/[ \t]+/g, " "), 600), courseId: find(e), on: true, why: "", part: !!e.part };
    if (/@student-life-os$/.test(e.uid)) return { ...x, group: "skip", on: false, why: "Do chính app này xuất ra" };
    if (e.status === "CANCELLED") return { ...x, group: "skip", on: false, why: "Đã hủy" };
    if (open) return { ...x, group: "skip", on: false, why: "Mốc mở bài, không phải hạn nộp", date: a.date, time: hhmm(a.min) };
    if (due) {
      const d = { ...x, group: "task", date: w.date, time: w.allDay ? "23:59" : hhmm(w.min), type: shut || /quiz|trac nghiem|kiem tra|\btest\b/.test(n) ? "quiz" : /bao cao|report/.test(n) ? "report" : /nhom|group|project/.test(n) ? "group" : "hw" };
      const old = tasks.find((t) => (e.uid && t.ics === e.uid) || (t.due === d.date && norm(t.title) === norm(d.title)));
      if (old) return old.due === d.date && (old.dueTime || "23:59") === d.time ? { ...d, group: "skip", on: false, why: "Đã có trong app" } : { ...d, old: { id: old.id, due: old.due, time: old.dueTime || "23:59" }, why: "Hạn đã đổi" };
      return d.date < today ? { ...d, on: false, why: "Đã qua hạn" } : d;
    }
    const rule = ruleOf(e), stop = a.allDay ? 1439 : Math.min(1439, a.min + Math.max(15, len)), c = x.courseId;
    const v = { ...x, group: "event", date: a.date, start: a.allDay ? "00:00" : hhmm(a.min), end: hhmm(stop), room: cut(e.loc, 60), skipDates: e.ex, rule: rule || null, kind: a.allDay ? "busyflex" : /\bthi\b|\bexam\b|giua ky|cuoi ky|midterm|final/.test(n) ? "exam" : rule && c ? "class" : c ? "class" : "personal" };
    if (rule === false) v.why = "Kiểu lặp này chưa hỗ trợ, chỉ lấy buổi đầu"; if (v.kind === "exam") v.rule = null; if (a.allDay) Object.assign(v, { on: false, why: "Sự kiện cả ngày" });
    if (events.some((k) => (e.uid && !e.part && k.ics === e.uid) || (norm(k.title) === norm(v.title) && k.start === v.start && (k.date === v.date || (k.rule && v.rule && k.rule.from === v.rule.from))))) return { ...v, group: "skip", on: false, why: "Đã có trong app" };
    if (v.rule ? v.rule.to && v.rule.to < today : v.date < today) return { ...v, on: false, why: "Đã qua" };
    return v;
  });
}
