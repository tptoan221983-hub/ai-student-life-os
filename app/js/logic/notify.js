// Notification Agent – luật tạo thông báo. Chỉ dựa trên dữ liệu đã lưu, không tự đặt deadline.
import { addDays, toMin, diffDays, dm, hm, cut, leftText, thi } from "../util.js";

export const NOTI = {
  class: { label: "Sắp đến giờ học", lead: [30], unit: "phút" },
  study: { label: "Sắp đến giờ tự học", lead: [10], unit: "phút" },
  fit: { label: "Sắp đến giờ tập thể dục", lead: [30], unit: "phút" },
  deadline: { label: "Deadline sắp hết hạn", lead: [4320, 1440, 180], unit: "phút" },
  remind: { label: "Lời nhắc bạn đặt riêng cho từng việc" },
  overdue: { label: "Bài tập chưa hoàn thành" },
  exam: { label: "Lịch thi sắp tới", lead: [10080, 4320, 1440], unit: "phút" },
  doc: { label: "Có tài liệu mới" },
  plan: { label: "Có kế hoạch học tập mới" },
  review: { label: "Nhắc ôn kiến thức cũ" },
  conflict: { label: "Lịch bị trùng" },
  risk: { label: "Nguy cơ không kịp kế hoạch" },
};
export const LEADS = { class: [[10, "10 phút"], [15, "15 phút"], [30, "30 phút"], [60, "1 giờ"], [120, "2 giờ"]], study: [[5, "5 phút"], [10, "10 phút"], [15, "15 phút"], [30, "30 phút"]], fit: [[10, "10 phút"], [30, "30 phút"], [60, "1 giờ"], [120, "2 giờ"]], deadline: [[60, "1 giờ"], [180, "3 giờ"], [1440, "1 ngày"], [4320, "3 ngày"], [10080, "7 ngày"]], exam: [[180, "3 giờ"], [1440, "1 ngày"], [4320, "3 ngày"], [10080, "7 ngày"], [20160, "14 ngày"]] };

export const defaultNoti = () => ({ on: Object.fromEntries(Object.keys(NOTI).map((k) => [k, true])), lead: { class: [30], study: [10], fit: [30], deadline: [4320, 1440, 180], exam: [10080, 4320, 1440] } });

// Trả về các thông báo ĐANG đến hạn hiển thị tại thời điểm (t, m). Khóa cố định để không lặp.
export function dueNotis(x, cfg, t, m) {
  const out = [], on = (k) => cfg.on[k] !== false;
  const abs = (date, min) => diffDays(t, date) * 1440 + min - m; // số phút còn lại
  if (on("class")) for (const o of x.occs) if (o.kind === "class" && o.date === t) for (const l of cfg.lead.class || []) {
    const left = o.start - m; if (left <= l && left > -5) out.push({ key: `class:${o.key}:${l}`, type: "class", title: `${o.title} lúc ${hm(o.start)}`, body: o.ev.room ? `Phòng ${o.ev.room}` : "", to: "timetable" });
  }
  if (on("study")) for (const s of x.sessions) if (s.status === "planned" && s.date === t) for (const l of cfg.lead.study || []) {
    const left = s.start - m; if (left <= l && left > -5) out.push({ key: `study:${s.id}:${s.date}:${s.start}:${l}`, type: "study", title: `Đến giờ tự học ${hm(s.start)}`, body: x.titleOf(s), to: `session-${s.id}` });
  }
  if (on("fit")) for (const o of x.occs) if (o.kind === "fit" && o.date === t && !x.fitDone?.(o.ev.fit)) for (const l of cfg.lead.fit || []) {
    const left = o.start - m; if (left <= l && left > -5) out.push({ key: `fit:${o.key}:${o.date}:${o.start}:${l}`, type: "fit", title: `${o.title} lúc ${hm(o.start)}`, body: `Khoảng ${o.end - o.start} phút`, to: "fit" });
  }
  if (on("deadline")) for (const k of x.tasks) if (k.status !== "done" && k.due) {
    const left = abs(k.due, toMin(k.dueTime || "23:59"));
    const l = (cfg.lead.deadline || []).filter((v) => left <= v && left > 0).sort((a, b) => a - b)[0];
    if (l) out.push({ key: `deadline:${k.id}:${k.due}:${l}`, type: "deadline", title: cut(k.title, 80), body: `Hạn ${k.dueTime || "23:59"} ngày ${dm(k.due)}, ${leftText(k.due, toMin(k.dueTime || "23:59"), t, m)}`, to: `task-${k.id}` });
  }
  // Lời nhắc riêng: mở app trễ trong vòng 12 giờ vẫn hiện.
  if (on("remind")) for (const k of x.tasks) if (k.ring != null && k.status !== "done" && k.due) { const left = abs(k.due, toMin(k.dueTime || "23:59")); if (left <= k.ring && left > -720) out.push({ key: `remind:${k.id}:${k.due}:${k.dueTime}:${k.ring}`, type: "remind", title: `Nhắc: ${cut(k.title, 80)}`, body: left > 0 ? `${k.dueTime || "23:59"}, ${leftText(k.due, toMin(k.dueTime || "23:59"), t, m)}` : `Đã tới giờ ${k.dueTime || "23:59"}`, to: `task-${k.id}` }); }
  if (on("overdue")) for (const k of x.tasks) if (k.status !== "done" && k.due && abs(k.due, toMin(k.dueTime || "23:59")) <= 0) out.push({ key: `overdue:${k.id}:${k.due}`, type: "overdue", title: `Quá hạn: ${cut(k.title, 70)}`, body: `Hạn cũ ${dm(k.due)}. Cập nhật trạng thái hoặc sửa hạn nếu được gia hạn.`, to: `task-${k.id}` });
  if (on("exam")) for (const e of x.exams) {
    const left = abs(e.date, toMin(e.time || "07:00"));
    const l = (cfg.lead.exam || []).filter((v) => left <= v && left > 0).sort((a, b) => a - b)[0];
    if (l) out.push({ key: `exam:${e.id}:${e.date}:${l}`, type: "exam", title: `${thi(e.name)} ngày ${dm(e.date)}`, body: [e.time && `Giờ thi ${e.time}`, e.room && `phòng ${e.room}`, leftText(e.date, toMin(e.time || "07:00"), t, m)].filter(Boolean).join(", "), to: "exams" });
  }
  if (on("review") && x.dueCards > 0 && m >= 420) out.push({ key: `review:${t}`, type: "review", title: `${x.dueCards} flashcard đến hạn ôn`, body: "Ôn đúng hạn thì nhớ lâu hơn.", to: "cards" });
  if (on("conflict")) for (const [a, b] of x.conflicts) out.push({ key: `conflict:${[a.key, b.key].sort().join("|")}:${a.start}:${b.start}`, type: "conflict", title: `Trùng lịch ngày ${dm(a.date)}`, body: `${cut(a.title, 40)} (${hm(a.start)}–${hm(a.end)}) và ${cut(b.title, 40)} (${hm(b.start)}–${hm(b.end)})`, to: "timetable" });
  if (on("risk")) {
    const miss = x.sessions.filter((s) => s.status === "planned" && s.date < t && s.date >= addDays(t, -7)).length;
    if (miss >= 2) out.push({ key: `risk:miss:${t}`, type: "risk", title: `${miss} buổi học bị bỏ lỡ trong 7 ngày qua`, body: "Mở Kế hoạch để xếp lại, tránh dồn sát ngày thi.", to: "plan" });
    for (const r of x.risks || []) out.push({ key: `risk:${r.key}`, type: "risk", title: r.title, body: r.body, to: r.to || "plan" });
  }
  return out;
}
