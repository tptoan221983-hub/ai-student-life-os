// Schedule Agent – phần tính toán: lịch lặp, trùng lịch, khoảng rảnh.
import { range, dow, diffDays, weekStart, addDays, maxDate, minDate, toMin } from "../util.js";

export const KINDS = {
  class: { label: "Học trên trường", tone: "blue", official: true },
  exam: { label: "Lịch thi", tone: "rose", official: true },
  study: { label: "Tự học", tone: "mint" },
  work: { label: "Làm thêm", tone: "lemon" },
  personal: { label: "Cá nhân", tone: "lilac" },
  fit: { label: "Thể dục", tone: "peach" },
  busy: { label: "Bận cố định", tone: "gray" },
  busyflex: { label: "Bận linh hoạt", tone: "gray" },
};

// "C3-401" của lớp học hoặc phòng thi thành "phòng C3-401"; sân bóng, thư viện, "phòng A1" thì giữ đúng chữ đã nhập.
export const roomText = (kind, room) => { const r = String(room || "").trim(); return ["class", "exam"].includes(kind) && /^([A-Za-z]{1,3}\d?[-. ]?)?\d/.test(r) ? `phòng ${r}` : r; };

// Trải sự kiện (một lần hoặc lặp tuần) thành từng buổi trong [from, to]. Ca qua đêm tách thành hai ngày.
export function occurrences(events, from, to) {
  const out = [];
  const push = (ev, date, s, e, orig) => {
    const add = (d, a, b, tail) => { if (d >= from && d <= to && b > a) out.push({ key: `${ev.id}:${orig}${tail ? ":2" : ""}`, eid: ev.id, date: d, start: a, end: b, orig, kind: ev.kind, title: ev.title, courseId: ev.courseId || null, ev }); };
    if (e > s) add(date, s, e);
    else { add(date, s, 1440); add(addDays(date, 1), 0, e, true); }
  };
  for (const ev of events) {
    const s = toMin(ev.start), e = toMin(ev.end);
    if (ev.rule) {
      const a = maxDate(addDays(from, -1), ev.rule.from), b = ev.rule.to ? minDate(to, ev.rule.to) : to;
      if (a <= b) for (const d of range(a, b)) {
        if (!ev.rule.days.includes(dow(d)) || (ev.skip || []).includes(d) || ev.moves?.[d]) continue;
        const every = ev.rule.every || 1;
        if (every > 1 && Math.floor(diffDays(weekStart(ev.rule.from), d) / 7) % every) continue;
        push(ev, d, s, e, d);
      }
      for (const [orig, mv] of Object.entries(ev.moves || {})) push(ev, mv.date, toMin(mv.start), toMin(mv.end), orig);
    } else if (ev.date) push(ev, ev.date, s, e, ev.date);
  }
  return out.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.start - y.start));
}

export const overlap = (a, b) => a.date === b.date && a.start < b.end && b.start < a.end;

// Các cặp trùng giờ. Bận linh hoạt không tính là trùng.
export function conflicts(items) {
  const xs = items.filter((x) => x.kind !== "busyflex").sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.start - b.start));
  const out = [];
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length && xs[j].date === xs[i].date && xs[j].start < xs[i].end; j++) out.push([xs[i], xs[j]]);
  return out;
}

// Khoảng rảnh trong các khung giờ học được, trừ các khối chiếm chỗ.
export function freeSlots(windows, blockers, { after = 0, min = 25, pad = 0 } = {}) {
  let slots = (windows || []).map(([a, b]) => [Math.max(a, after), b]).filter(([a, b]) => b - a >= min);
  for (const bl of blockers) {
    const s = bl.start - pad, e = bl.end + pad;
    slots = slots.flatMap(([a, b]) => (e <= a || s >= b ? [[a, b]] : [[a, s], [e, b]]));
  }
  return slots.filter(([a, b]) => b - a >= min).sort((x, y) => x[0] - y[0]);
}
