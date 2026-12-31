// Giao diện chuyên cần: ghi vắng từng buổi, khai mức cấm thi, báo còn được vắng bao nhiêu.
import { html, Card, Btn, IB, Chip, Seg, Menu, Form, Input, Select, useForm, useState, openModal, toast, Prog, useStore } from "./ui.js";
import { get, ready } from "./store.js";
import { attOf, attAt, markAtt, setAttRule, classesOf } from "./data.js";
import { ATT, ruleFrom } from "./logic/attend.js";
import { today, nowMin, dayName, hm, toMin, num, parseNum, vn } from "./util.js";

const n1 = (x) => num(x, x % 1 ? 1 : 0), TONE = { near: "lemon", last: "rose", over: "rose" };
const SAY = { near: "Còn được vắng 1 buổi", last: "Hết lượt vắng", over: "Vượt mức vắng" };
export const AttChip = ({ id }) => { const a = attOf(id); return SAY[a.state] ? html`<${Chip} tone=${TONE[a.state]}>${SAY[a.state]}<//>` : null; };
export async function setAtt(x, kind) {
  const old = attAt(x); await markAtt(x.courseId, x, kind); const a = attOf(x.courseId);
  toast(kind ? `Đã ghi: ${ATT[kind].toLowerCase()}${a.left != null ? `. ${a.state === "over" ? "Đã vượt mức cho phép" : `Còn được vắng ${a.left} buổi`}` : ""}` : "Đã ghi: có mặt", { action: "Hoàn tác", run: () => markAtt(x.courseId, x, old?.kind || null) });
}
const OPT = [["", "Có mặt"], ["late", "Đi trễ"], ["absent", "Vắng"], ["excused", "Có phép"]];
export const AttSeg = ({ x }) => { useStore(); const a = attOf(x.courseId); return html`<div class="field"><span class="lab">Chuyên cần buổi ${dayName(x.date)}</span><${Seg} label="Chuyên cần" value=${attAt(x)?.kind || ""} onChange=${(v) => setAtt(x, v || null)} options=${OPT} />${a.left != null && html`<span class="hint">Đã vắng ${n1(a.lost)} buổi, còn được vắng ${a.left}.</span>`}</div>`; };
// Nút nhỏ cạnh buổi học trong lịch hôm nay.
export const AttMenu = ({ x }) => { if (x.kind !== "class" || !x.courseId || x.date > today() || (x.date === today() && x.start > nowMin())) return null; const k = attAt(x)?.kind; return html`${k && html`<${Chip} tone=${k === "absent" ? "rose" : "lemon"}>${ATT[k]}<//>`}<${Menu} sm label="Ghi chuyên cần" items=${OPT.filter(([v]) => (v || null) !== (k || null)).map(([v, t]) => [v ? (v === "absent" ? "user-x" : "clock") : "check", `Ghi: ${t.toLowerCase()}`, () => setAtt(x, v || null)])} />`; };

function RuleForm({ close, c, rule }) {
  const sy = get("course_syllabi", c.id)?.absent, hint = ruleFrom(sy), r = rule || hint || {}, [f, , b] = useForm({ type: r.type || "pct", v: vn(r.v), late: String(r.late ?? 0), excused: String(r.excused ?? 1), total: r.total ?? "" }), [err, setErr] = useState(""), n = classesOf(c.id).length;
  return html`<${Form} size="slim" title="Mức vắng của môn" close=${close} err=${err} left=${rule && html`<${Btn} kind="dan" onClick=${() => { setAttRule(c.id, null); close(); }}>Bỏ mức<//>`} onOk=${() => { const v = parseNum(f.v), t = f.total === "" ? null : parseNum(f.total); if (!(v > 0 && (f.type === "pct" ? v < 100 : v <= 60))) return setErr("Nhập mức vắng tối đa lớn hơn 0."); if (t != null && !(t > 0)) return setErr("Tổng số buổi chưa đúng."); setAttRule(c.id, { type: f.type, v, late: +f.late, excused: +f.excused, total: t }); close(true); toast("Đã lưu mức vắng"); }}>
    ${sy ? html`<p class="sm ink2">Đề cương ghi: “${sy}”</p>` : html`<p class="sm ink2">Lấy số này từ đề cương hoặc giảng viên. App không tự đặt.</p>`}
    <div class="grid2"><${Input} label="Được vắng tối đa" inputmode="decimal" ...${b("v")} /><${Select} label="Tính theo" ...${b("type")} options=${[["pct", "% thời lượng môn"], ["count", "số buổi"]]} /></div>
    <div class="grid2"><${Select} label="Đi trễ tính" ...${b("late")} options=${[["0", "không tính"], ["0.5", "nửa buổi vắng"], ["1", "một buổi vắng"]]} /><${Select} label="Vắng có phép" ...${b("excused")} options=${[["1", "vẫn tính"], ["0", "không tính"]]} /></div>
    <${Input} label="Tổng số buổi cả môn" type="number" min="1" ...${b("total")} placeholder=${n || ""} hint=${n ? `Để trống thì lấy ${n} buổi trong thời khóa biểu.` : "Thời khóa biểu chưa có buổi nào của môn này."} /><//>`;
}
function AddAtt({ close, c }) {
  const past = classesOf(c.id).filter((x) => x.date <= today() && !attAt(x)).reverse(), [f, , b] = useForm({ pick: past[0]?.key || "", date: today(), start: "07:00", end: "09:00", kind: "absent" });
  return html`<${Form} size="slim" title="Ghi buổi vắng" close=${close} onOk=${() => { const o = past.find((x) => x.key === f.pick); setAtt(o || { courseId: c.id, date: f.date, start: toMin(f.start), end: toMin(f.end) }, f.kind); close(true); }}><${Select} label="Buổi học" ...${b("pick")} options=${[...past.slice(0, 40).map((x) => [x.key, `${dayName(x.date)}, ${hm(x.start)}`]), ["", "Buổi khác"]]} />${!f.pick && html`<${Input} label="Ngày" type="date" must max=${today()} ...${b("date")} /><div class="grid2"><${Input} label="Từ" type="time" must ...${b("start")} /><${Input} label="Đến" type="time" must ...${b("end")} /></div>`}<${Select} label="Ghi là" ...${b("kind")} options=${Object.entries(ATT)} /><//>`;
}
export function AttCard({ c }) {
  useStore(); const a = attOf(c.id), sy = get("course_syllabi", c.id)?.absent, k = !a.rule && ruleFrom(sy);
  if (!ready("attendance", "course_syllabi")) return html`<${Card} title="Chuyên cần"><div class="sk" style="height:60px"></div><//>`;
  return html`<${Card} title="Chuyên cần" actions=${html`<${Btn} sm icon="user-x" onClick=${() => openModal(AddAtt, { c })}>Ghi vắng<//>`}><div class="stack g12">
    ${a.rule ? html`<div class="stack g8"><div class="row sp"><span>${a.state === "over" ? html`<b class="bad">Đã vượt mức cho phép</b>` : a.state === "nototal" ? html`<span class="warn">Chưa biết tổng số buổi</span>` : a.left === 0 ? html`<b class="bad">Vắng thêm một buổi là vượt mức</b>` : html`Còn được vắng <b class=${a.left === 1 ? "warn" : ""}>${a.left} buổi</b>`}</span><${Btn} sm onClick=${() => openModal(RuleForm, { c, rule: a.rule })}>Sửa mức<//></div>${a.limit > 0 && html`<${Prog} label="Đã dùng lượt vắng" v=${Math.min(100, Math.round((a.lost / a.limit) * 100))} />`}<p class="sm mut">Đã vắng ${n1(a.lost)}${a.total ? `/${a.total}` : ""} buổi${a.pct != null ? `, ${n1(a.pct)}% thời lượng` : ""}. Tối đa ${a.rule.type === "pct" ? `${n1(a.rule.v)}%` : `${a.rule.v} buổi`}.</p></div>`
    : html`<div class="stack g8"><p class="ink2">${k ? html`Đề cương ghi: “${sy}”` : "Khai mức vắng tối đa để app báo trước khi bạn sắp chạm mức cấm thi."}</p><div class="row wrap">${k && html`<${Btn} sm kind="pri" onClick=${() => { setAttRule(c.id, k); toast("Đã lưu mức vắng"); }}>Dùng mức ${k.type === "pct" ? `${k.v}%` : `${k.v} buổi`}<//>`}<${Btn} sm onClick=${() => openModal(RuleForm, { c })}>${k ? "Tự khai" : "Khai mức vắng"}<//></div></div>`}
    ${a.items.length > 0 && html`<ul class="lst">${[...a.items].reverse().map((i) => html`<li key=${i.id}><span class="tt">${dayName(i.date)}<span class="sm mut">${hm(i.start)}–${hm(i.end)}</span></span><${Chip} tone=${i.kind === "absent" ? "rose" : "lemon"}>${ATT[i.kind]}<//><${IB} sm icon="x" label="Bỏ dòng này" onClick=${() => { markAtt(c.id, i, null); toast("Đã bỏ", { action: "Hoàn tác", run: () => markAtt(c.id, i, i.kind) }); }} /></li>`)}</ul>`}</div><//>`;
}
