// Các khung nhập của mục Thể dục: thông số tập, dời buổi, ghi buổi đã tập, ghi số đo.
import { html, Btn, Icon, Chip, Input, Select, Area, Seg, Check, Dialog, Form, When, useState, useMemo, useForm, useOnce, toast, fail, ask, openModal, badWhen } from "./ui.js";
import { put } from "./store.js";
import { active, occs, titleOf, fitCfg, fitWith, fitNow, fitStart, fitOn, saveFit, lastOf, metrics, putIn, dropIn } from "./data.js";
import { overlap } from "./logic/schedule.js";
import { GOAL, CARDIO, RISK, RPE, LIMIT, blank, body, session, reasons, worth } from "./logic/fit.js";
import { EX, GEAR, JOINTS } from "./logic/moves.js";
import { BusyDialog } from "./flex.js";
import { today, addDays, dow, DOW, DOW_S, hm, toMin, nowMin, relDay, num, vn, parseNum, uid } from "./util.js";

export const unitOf = (x) => (x.u === "s" ? "giây" : x.u === "m" ? "phút" : "lần");
export const kgText = (x, kg) => (kg == null ? "" : `${num(kg, kg % 1 ? 1 : 0)} kg${x.w === 1 && x.P.db ? " mỗi tay" : ""}`);
// Chọn nhiều: mỗi mục là một nút bật tắt.
export const Chips = ({ options, value, onChange, label, max = 99 }) => html`<div class="row wrap" role="group" aria-label=${label}>${options.map(([k, t]) => html`<button type="button" key=${k} class="chip t-blue" style="min-height:36px;min-width:44px;justify-content:center;white-space:normal" aria-pressed=${String(value.includes(k))} onClick=${() => onChange(value.includes(k) ? value.filter((x) => x !== k) : value.length < max ? [...value, k] : value)}>${t}</button>`)}</div>`;
const Cards = ({ options, value, onChange, label }) => html`<div class="pick1 c3" role="group" aria-label=${label}>${options.map(([k, t, d]) => html`<button type="button" key=${k} aria-pressed=${String(value === k)} onClick=${() => onChange(k)}><b>${t}</b><span class="sm ink2">${d}</span></button>`)}</div>`;
export const Rate = ({ value, onChange }) => html`<div class="rate" role="group" aria-label="Mức gắng sức">${[[1, "mint", "còn dư sức"], [2, "blue", "dư 2 đến 3 lần"], [3, "lemon", "dư 0 đến 1 lần"], [4, "rose", "không đủ sức"]].map(([k, t, d]) => html`<button type="button" key=${k} class=${`t-${t}`} style=${value === k ? "outline:3px solid var(--pri);outline-offset:1px" : ""} aria-pressed=${String(value === k)} onClick=${() => onChange(k)}>${RPE[k]}<small>${d}</small></button>`)}</div>`;

// Chỉ số tính ngay từ số vừa nhập.
export function Readout({ b, waist, cm }) {
  if (b.bmi == null && b.ratio == null) return null;
  return html`<dl class="read2" style="margin:0" aria-live="polite">${b.bmi != null && html`<div><dt>BMI</dt><dd>${num(b.bmi)}${b.label && html`<${Chip} tone=${b.tone}>${b.label}<//>`}</dd><dd class="n">${b.label ? `Mức bình thường với ${num(cm, cm % 1 ? 1 : 0)} cm là ${b.low} đến ${b.high} kg.` : "Dưới 18 tuổi phải tra theo tuổi, không dùng bảng của người lớn."}</dd></div>`}${b.ratio != null && html`<div><dt>Vòng bụng trên chiều cao</dt><dd>${num(b.ratio, 2)}<${Chip} tone=${b.ratioTone}>${b.ratioText}<//></dd><dd class="n">Nên dưới 0,5, tức dưới ${num(cm / 2, cm % 2 ? 1 : 0)} cm.${b.wide ? ` Bạn đang ${num(waist, waist % 1 ? 1 : 0)} cm, từ mức cảnh báo ${b.belt} cm.` : ""}</dd></div>`}</dl>`;
}

const bad = (v, [a, b], what, must) => { const x = parseNum(v); return (v ?? "") === "" ? (must ? `Nhập ${what}.` : "") : x == null ? `${what[0].toUpperCase() + what.slice(1)} phải là số.` : x < a || x > b ? `Từ ${a} đến ${b}.` : ""; };
// Ngày gần nhất của một thứ trong tuần, tính từ hôm nay.
const nextDay = (d, t = today()) => addDays(t, (d - dow(t) + 7) % 7);
export const inTheWay = (date, a, b, kinds) => occs(date, date).filter((o) => !["fit", "busyflex"].includes(o.kind) && !o.ev?.noTime && o.start < b && a < o.end).concat(kinds ? active().filter((s) => s.date === date && s.status === "planned" && s.start < b && a < s.end).map((s) => ({ ...s, title: titleOf(s) })) : []);
// Giờ trống gần giờ muốn tập nhất, từ 5:30 đến 22:30, cùng trống trong mọi ngày đã cho. Ưu tiên giờ không đụng cả buổi tự học.
export function freeNear(dates, want, len) {
  for (const soft of [true, false]) { let best = null; for (let a = 330; a + len <= 1350; a += 15) { if (best != null && Math.abs(a - want) >= Math.abs(best - want)) continue; if (dates.every((d) => !(d === today() && a < nowMin()) && !inTheWay(d, a, a + len, soft).length)) best = a; } if (best != null) return best; }
  return null;
}
// Lịch tập đè lên buổi tự học thì hỏi có xếp lại các buổi đó không.
export async function fixStudy() {
  const t = today(), its = occs(t, addDays(t, 45)).filter((x) => x.kind === "fit"), hit = active().filter((s) => s.status === "planned" && s.date >= t && (s.date > t || s.start > nowMin()) && its.some((x) => overlap(x, s)));
  if (hit.length && (await ask({ title: `${hit.length} buổi tự học bị trùng giờ tập`, body: `${hit.slice(0, 3).map((s) => `${titleOf(s)} (${relDay(s.date)} ${hm(s.start)})`).join("; ")}${hit.length > 3 ? "…" : ""}. Xem lịch học mới để nhường giờ tập?`, ok: "Xem lịch mới", no: "Để nguyên" }))) openModal(BusyDialog, { ids: hit.map((s) => s.id) });
}

const STEPS = ["Số đo", "Mục tiêu và lịch", "An toàn và sức hiện tại", "Xem lịch rồi lưu"];
export function FitForm({ close, at = 0 }) {
  const t = today(), old = useMemo(() => fitCfg(), []), [i, setI] = useState(at), [tried, setTried] = useState(false), [busy, run] = useOnce();
  const [f, up, b] = useForm(() => { const c = { ...blank(t), ...(old || {}) }; return { ...c, born: vn(c.born), cm: vn(c.cm), dbMax: vn(c.dbMax), kg: vn(lastOf("kg")), waist: vn(lastOf("waist")), gear: c.gear || [], sure: !old ? "" : c.risk.length ? "yes" : "no", test: Object.fromEntries(Object.entries(c.test || {}).map(([k, v]) => [k, vn(v)])), at: { ...(c.at || {}) } }; });
  const Y = +t.slice(0, 4), n = { kg: parseNum(f.kg), cm: parseNum(f.cm), waist: parseNum(f.waist), born: parseNum(f.born) }, age = n.born ? Y - n.born : null, home = f.gear.includes("db") && !f.gear.includes("gym"), bar = f.gear.includes("bar") || f.gear.includes("gym");
  const E = [
    { sex: f.sex ? "" : "Chọn một mục.", born: !String(f.born).trim() ? "Nhập năm sinh." : !/^\d{4}$/.test(String(f.born).trim()) ? "Nhập đủ 4 chữ số." : age < LIMIT.age[0] || age > LIMIT.age[1] ? "App chỉ xếp bài cho người từ 16 đến 64 tuổi." : "", cm: bad(f.cm, LIMIT.cm, "chiều cao", true), kg: bad(f.kg, LIMIT.kg, "cân nặng", true), waist: bad(f.waist, LIMIT.waist, "vòng bụng") },
    { days: f.days.length ? "" : "Chọn ít nhất một ngày.", start: toMin(f.start) + f.minutes > 1439 ? "Buổi tập sẽ qua nửa đêm. Chọn giờ sớm hơn hoặc ít phút hơn." : "", cardio: f.cardio.length ? "" : "Chọn ít nhất một kiểu.", dbMax: home ? bad(f.dbMax, [1, 60], "số kg") : "" },
    { sure: !f.sure ? "Chọn một mục để app biết xếp bài nặng tới đâu." : f.sure === "yes" && !f.risk.length ? "Tích vào điều đúng với bạn." : "", push: bad(f.test.push, [0, 200], "số lần"), plank: bad(f.test.plank, [0, 900], "số giây"), squat: bad(f.test.squat, [0, 120], "số lần"), pull: bar ? bad(f.test.pull, [0, 60], "số lần") : "" }, {},
  ][i], stop = Object.values(E).some(Boolean), er = (k) => (tried ? E[k] : "");
  // Bản thông số sạch để tính và lưu.
  const cfg = useMemo(() => {
    const T = (k) => { const v = parseNum(f.test[k]); return v == null ? undefined : Math.round(v); }, { kg: _kg, waist: _w, sure, ...x } = f, was = old && JSON.stringify([old.days, old.goal, old.level]) === JSON.stringify([[...f.days].sort(), f.goal, f.level]);
    return { ...x, id: undefined, born: n.born, cm: n.cm, days: [...f.days].sort(), dbMax: home ? parseNum(f.dbMax) : null, risk: sure === "yes" ? f.risk : [], cleared: sure === "yes" && f.cleared, test: Object.fromEntries(Object.entries({ push: T("push"), plank: T("plank"), squat: T("squat"), pull: bar ? T("pull") : undefined }).filter(([, v]) => v != null)), at: Object.fromEntries(Object.entries(f.at).filter(([d, v]) => f.days.includes(+d) && v && v !== f.start)), from: was ? old.from : t, off: false, ...(was ? {} : { skip: [], moves: {} }) };
  }, [f]);
  const c = useMemo(() => (i === 3 ? fitWith(cfg, n.kg, n.waist) : null), [i, cfg]);
  const late = i === 3 && c.gate !== "stop" && cfg.days.some((d) => toMin(fitStart(cfg, nextDay(d))) + session(c, nextDay(d)).min > 1439);
  const next = () => { if (stop) return setTried(true); setTried(false); setI(i + 1); };
  const save = run(async () => {
    try {
      const m = metrics().find((x) => x.date === t); if (n.kg !== lastOf("kg") || (n.waist && n.waist !== lastOf("waist"))) await putIn("body_metrics", { ...(m || {}), id: t, date: t, kg: n.kg, ...(n.waist ? { waist: n.waist } : {}) });
      await put("fitness", { ...cfg, testAt: JSON.stringify(cfg.test) === JSON.stringify(old?.test || {}) ? old?.testAt || "" : t, id: "main" }); close(true); toast(old ? "Đã lưu thông số, lịch tập đã xếp lại" : "Đã lên lịch tập"); fixStudy();
    } catch (e) { fail(e, "Chưa lưu được"); }
  });
  const num1 = (k, label, p = {}) => html`<${Input} label=${label} inputmode="decimal" ...${b(k)} err=${er(k)} ...${p} />`, T1 = (k, label, hint) => html`<${Input} label=${label} inputmode="numeric" value=${f.test[k] ?? ""} onInput=${(v) => up("test", { ...f.test, [k]: v })} err=${er(k)} hint=${hint} />`;
  return html`<${Dialog} title=${`${STEPS[i]}`} close=${close} size="w640"><div class="steps" role="img" aria-label=${`Bước ${i + 1} trên 4`}>${STEPS.map((_, k) => html`<i class=${k <= i ? "on" : ""}></i>`)}</div><form onSubmit=${(e) => { e.preventDefault(); if (!badWhen(e.target)) i < 3 ? next() : c.gate !== "stop" && !late ? save() : 0; }} novalidate><div class="mid stack" key=${i}>
    ${i === 0 && html`<div class="grid2"><div class="field"><span class="lab">Giới tính khi sinh</span><${Seg} label="Giới tính khi sinh" value=${f.sex} onChange=${(v) => up("sex", v)} options=${[["m", "Nam"], ["f", "Nữ"]]} />${er("sex") && html`<span class="err" role="alert">${er("sex")}</span>`}</div>${num1("born", "Năm sinh", { inputmode: "numeric", placeholder: String(Y - 20) })}${num1("cm", "Chiều cao (cm)")}${num1("kg", "Cân nặng (kg)")}${num1("waist", "Vòng bụng (cm), không bắt buộc", { hint: "Đo giữa xương sườn cuối và xương hông, sau khi thở ra nhẹ.", cls: "span2" })}</div>
      ${!E.cm && !E.born && f.sex && html`<${Readout} cm=${n.cm} waist=${E.waist ? null : n.waist} b=${body({ sex: f.sex, cm: n.cm, kg: E.kg ? null : n.kg, waist: E.waist ? null : n.waist, age })} />`}<p class="sm mut">Giới tính và tuổi dùng để tính mức tạ ban đầu và ngưỡng vòng bụng. Số đo chỉ nằm trong kho riêng của bạn, không gửi cho AI.</p>`}
    ${i === 1 && html`<div class="field"><span class="lab">Mục tiêu</span><${Cards} label="Mục tiêu" value=${f.goal} onChange=${(v) => up("goal", v)} options=${[["fat", GOAL.fat, "Tập cơ để giữ cơ, thêm nhiều phút tim mạch"], ["muscle", GOAL.muscle, "Ít lần hơn, nặng hơn, nghỉ lâu hơn"], ["fit", GOAL.fit, "Cân bằng sức mạnh và tim mạch"]]} /></div>
      <div class="field"><span class="lab">Trình độ</span><${Cards} label="Trình độ" value=${f.level} onChange=${(v) => up("level", v)} options=${[[1, "Mới tập", "Chưa tập, hoặc bỏ trên 3 tháng"], [2, "Đã quen", "Tập đều từ 3 tháng"], [3, "Lâu năm", "Tập đều trên 1 năm, biết kỹ thuật"]]} /></div>
      <div class="field"><span class="lab">Ngày tập trong tuần</span><${Chips} label="Ngày tập trong tuần" max=${6} value=${f.days} onChange=${(v) => up("days", v)} options=${DOW_S.slice(1).map((d, k) => [k + 1, d])} /><span class=${er("days") ? "err" : "hint"}>${er("days") || (f.days.length === 6 ? "Tối đa 6 ngày, để cơ có một ngày nghỉ." : "Từ 2 ngày trở lên, không liền nhau, thì cơ hồi tốt hơn.")}</span></div>
      <div class="grid2"><${Input} label="Giờ bắt đầu" type="time" must ...${b("start")} err=${er("start")} hint="Giờ riêng cho từng ngày chỉnh ở bước cuối." /><${Select} label="Thời gian mỗi buổi" value=${f.minutes} onChange=${(v) => up("minutes", +v)} options=${[20, 30, 45, 60, 75, 90, 120].map((m) => [m, `${m} phút`])} /></div>
      <div class="field"><span class="lab">Bạn có gì để tập</span><${Chips} label="Dụng cụ" value=${f.gear} onChange=${(v) => up("gear", v)} options=${Object.entries(GEAR)} /><span class="hint">Không có gì thì để trống, app xếp bài tay không.</span></div>
      ${home && num1("dbMax", "Tạ đơn nặng nhất bạn có (kg mỗi quả), không bắt buộc")}
      <div class="field"><span class="lab">Phần tim mạch bằng gì</span><${Chips} label="Kiểu tim mạch" value=${f.cardio} onChange=${(v) => up("cardio", v)} options=${Object.entries(CARDIO)} />${er("cardio") && html`<span class="err">${er("cardio")}</span>`}</div>`}
    ${i === 2 && html`<div class="field"><span class="lab">Bạn có điều nào dưới đây không?</span><${Seg} label="Có vấn đề sức khỏe" value=${f.sure} onChange=${(v) => up("sure", v)} options=${[["no", "Không có điều nào"], ["yes", "Có"]]} /></div>
      ${f.sure !== "no" && html`<div class="stack g4">${Object.entries(RISK).map(([k, v]) => html`<${Check} key=${k} checked=${f.risk.includes(k)} disabled=${!f.sure} onChange=${(on) => up("risk", on ? [...f.risk, k] : f.risk.filter((x) => x !== k))}>${v}<//>`)}</div>`}
      ${er("sure") && html`<p class="sm bad" role="alert">${er("sure")}</p>`}
      ${f.sure === "yes" && f.risk.length > 0 && html`<div class="banner" style="margin:0"><${Icon} n="info" /><div class="grow stack g4"><span>${f.risk.some((r) => ["chest", "faint", "doc"].includes(r)) ? "Hãy đi khám trước khi tập. App chưa xếp bài cho tới khi bác sĩ đồng ý." : "Hãy hỏi bác sĩ trước khi tập mạnh. Khi chưa hỏi, app chỉ xếp đi bộ nhẹ và giãn cơ."}</span><${Check} checked=${f.cleared} onChange=${(v) => up("cleared", v)}>Bác sĩ đã đồng ý cho tôi tập luyện<//></div></div>`}
      <div class="field"><span class="lab">Khớp đang đau</span><${Chips} label="Khớp đang đau" value=${f.avoid} onChange=${(v) => up("avoid", v)} options=${Object.entries(JOINTS)} /><span class="hint">App bỏ các bài dồn lực vào khớp đó.</span></div>
      ${f.sure === "no" && html`<div class="stack g8"><h3>Thử sức, không bắt buộc</h3><p class="sm ink2">Khởi động 3 phút rồi thử, dừng khi sai tư thế. Để trống thì app bắt đầu từ mức nhẹ.</p><div class="grid2">${T1("push", "Chống đẩy liền một mạch (lần)")}${T1("plank", "Giữ plank (giây)")}${T1("squat", "Squat trong 1 phút (lần)")}${bar && T1("pull", "Hít xà liền một mạch (lần)")}</div></div>`}`}
    ${i === 3 && html`<${Preview} c=${c} cfg=${cfg} setAt=${(d, v) => up("at", { ...f.at, [d]: v })} />`}
  </div><footer>${i > 0 && html`<span class="left"><${Btn} icon="chevron-left" onClick=${() => { setTried(false); setI(i - 1); }}>Quay lại<//></span>`}<${Btn} onClick=${() => close()}>Hủy<//>${i < 3 ? html`<button type="submit" class="btn pri">Tiếp</button>` : html`<button type="submit" class="btn pri" disabled=${busy || late || c.gate === "stop"}>${old ? "Lưu và xếp lại" : "Dùng lịch này"}</button>`}</footer></form><//>`;
}

// Các buổi của bảy ngày tới, giờ từng ngày, chỗ trùng lịch và lý do xếp.
function Preview({ c, cfg, setAt }) {
  if (c.gate === "stop") return html`<div class="banner rose" style="margin:0"><${Icon} n="triangle-alert" /><span class="grow"><b>App chưa xếp bài.</b> Đau ngực, ngất hoặc đã được dặn hạn chế vận động thì cần đi khám trước. Khi bác sĩ đồng ý, quay lại bước trước và tích ô xác nhận.</span></div>`;
  const rows = cfg.days.map((d) => nextDay(d)).sort().map((date) => { const d = dow(date), s = session(c, date), start = toMin(fitStart(cfg, date)), len = Math.ceil(s.min / 5) * 5, four = [0, 7, 14, 21].map((k) => addDays(date, k)), hit = four.map((x) => inTheWay(x, start, start + len)), first = hit.flat()[0], free = first && freeNear(four, start, len); return { date, d, s, start, len, n: hit.filter((h) => h.length).length, first, free, late: start + len > 1439 }; });
  return html`<ul class="lst">${rows.map((r) => html`<li key=${r.d} style="align-items:flex-start"><div style="width:112px;flex:none"><b>${DOW[r.d]}</b><${When} sm must type="time" aria-label=${`Giờ tập ${DOW[r.d]}`} value=${fitStart(cfg, r.date)} onInput=${(v) => setAt(r.d, v)} /></div><div class="tt"><b>${r.s.name}</b><span class="sm mut">${r.s.min} phút: ${r.s.blocks.filter((x) => ["main", "core", "cardio"].includes(x.id)).map((x) => (x.items ? x.items.slice(0, x.id === "main" ? 4 : 2).map((k) => EX[k.id].n).join(", ") + (x.items.length > (x.id === "main" ? 4 : 2) ? "…" : "") : `${x.min} phút ${CARDIO[x.mode].toLowerCase()}`)).join("; ")}</span>
      ${r.late && html`<span class="sm bad" role="alert">Buổi này sẽ qua nửa đêm, chọn giờ sớm hơn.</span>`}${r.first && html`<span class="sm warn">Trùng “${r.first.title}” ${hm(r.first.start)}–${hm(r.first.end)}${r.n < 4 ? `, ${r.n} trong 4 tuần tới` : ""}.</span>`}${r.first && r.free != null && html`<span style="padding-top:4px"><${Btn} sm onClick=${() => setAt(r.d, hm(r.free))}>Dời sang ${hm(r.free)}<//></span>`}</div></li>`)}</ul>
    <div class="stack g8"><h3>Vì sao xếp như vậy</h3><ul class="stack g8 sm ink2">${reasons(c).map((x) => html`<li>${x}</li>`)}</ul></div>
    <p class="sm mut">Đây là hướng dẫn chung cho người khỏe mạnh, không thay lời khuyên của bác sĩ. Đau ngực, khó thở bất thường, chóng mặt hoặc đau nhói ở khớp thì dừng ngay.</p>`;
}

// Buổi dời từ hơn 60 ngày trước thì không cần nhớ nữa.
export const fresh = (moves) => Object.fromEntries(Object.entries(moves).filter(([, m]) => m.date >= addDays(today(), -60)));
// Dời một buổi sang ngày giờ khác. orig: ngày gốc của buổi.
export function MoveFit({ close, orig }) {
  const t = today(), c = fitNow(), s = fitOn(orig), mv = c.cfg.moves?.[orig], usual = fitStart(c.cfg, orig), len = Math.ceil(s.min / 5) * 5;
  const spots = useMemo(() => [0, 1, 2, 3].map((k) => addDays(t, k)).map((d) => [d, freeNear([d], toMin(usual), len)]).filter(([d, a]) => a != null && !(d === (mv?.date || orig) && a === toMin(mv?.start || usual)) && !occs(d, d).some((o) => o.kind === "fit" && o.ev.fit !== orig)), []);
  const [f, , b, set] = useForm({ date: mv?.date || (orig > t ? orig : t), start: mv?.start || usual }), a = toMin(f.start), hit = f.date ? inTheWay(f.date, a, a + len, true) : [], twin = f.date && occs(f.date, f.date).find((o) => o.kind === "fit" && o.ev.fit !== orig);
  const save = async () => { const was = { skip: c.cfg.skip || [], moves: c.cfg.moves || {} }, back = f.date === orig && f.start === usual; await saveFit((d) => { const m = { ...(d.moves || {}) }; delete m[orig]; return { skip: (d.skip || []).filter((x) => x !== orig), moves: back ? m : fresh({ ...m, [orig]: { date: f.date, start: f.start } }) }; }); close(true); toast(`Đã dời sang ${relDay(f.date).toLowerCase()} ${f.start}`, { action: "Hoàn tác", run: () => saveFit(was) }); };
  return html`<${Form} size="slim" title=${`Dời buổi ${s.name}`} close=${close} ok="Dời buổi" onOk=${save} disabled=${!f.date || a + len > 1439}>
    ${spots.length > 0 && html`<div class="field"><span class="lab">Giờ còn trống</span><div class="row wrap">${spots.map(([d, m]) => html`<button type="button" class="chip t-mint" style="min-height:36px" onClick=${() => set({ date: d, start: hm(m) })}>${relDay(d)} ${hm(m)}</button>`)}</div></div>`}
    <div class="grid2"><${Input} label="Ngày" type="date" must min=${t} max=${addDays(t, 30)} ...${b("date")} /><${Input} label="Giờ" type="time" must ...${b("start")} /></div>
    ${a + len > 1439 && html`<p class="sm bad" role="alert">Buổi này dài ${len} phút, sẽ qua nửa đêm.</p>`}${hit[0] && html`<p class="sm warn">Trùng “${hit[0].title}” ${hm(hit[0].start)}–${hm(hit[0].end)}.</p>`}${twin && html`<p class="sm warn">Hôm đó đã có “${twin.title}”. Tập hai buổi một ngày thì nên giảm bớt hiệp.</p>`}<//>`;
}
// Bỏ một buổi, có hoàn tác.
export async function skipFit(orig) { const c = fitCfg(), was = { skip: c.skip || [], moves: c.moves || {} }; try { await saveFit((d) => { const m = { ...(d.moves || {}) }; delete m[orig]; return { skip: [...new Set([...(d.skip || []), orig])].filter((x) => x >= addDays(today(), -60)), moves: m }; }); toast("Đã cho nghỉ buổi này", { action: "Hoàn tác", run: () => saveFit(was) }); } catch (e) { fail(e, "Chưa cho nghỉ được"); } }
// Xóa một mục của nhật ký hoặc số đo: kho nhận rồi mới báo đã xóa.
async function wipe(n, x, t) { try { await dropIn(n, x); toast(t, { action: "Hoàn tác", run: () => putIn(n, x) }); } catch (e) { fail(e, "Chưa xóa được"); } }

const reps = (s) => String(s || "").split(/[^\d]+/).filter(Boolean).map(Number).filter((n) => n <= 999).slice(0, 10);
// Ghi một buổi trong lịch đã tập mà không dùng đồng hồ, hoặc sửa buổi đã ghi.
export function LogForm({ close, orig, log }) {
  const s = log ? null : fitOn(orig), rows = log ? log.ex || [] : s.blocks.filter((b) => ["main", "core"].includes(b.id)).flatMap((b) => b.items).map((i) => ({ id: i.id, slot: i.slot, goal: i.goal, plan: i.sets, kg: i.kg, sets: Array(i.sets).fill(i.goal) })), run = s?.blocks.find((b) => b.id === "cardio");
  const [f, up, b] = useForm({ date: log?.date || [today(), orig].sort()[0], min: vn(log?.min ?? s.min), rpe: log?.rpe || 0, note: log?.note || "", cardio: vn(log ? log.cardio || 0 : run ? worth(run.segs) : 0), ex: rows.map((r) => ({ sets: r.sets.join(", "), kg: vn(r.kg) })) }), set = (i, k, v) => up("ex", f.ex.map((e, j) => (j === i ? { ...e, [k]: v } : e))), min = parseNum(f.min);
  const save = async () => { const x = { ...(log || { id: uid(), at: nowMin(), key: orig, name: s.name, kind: s.kind, code: s.code, src: "plan" }), date: f.date, min: Math.round(min), rpe: f.rpe, note: f.note.trim(), cardio: Math.round(parseNum(f.cardio) || 0), ex: rows.map((r, i) => ({ ...r, sets: reps(f.ex[i].sets), kg: EX[r.id].w ? parseNum(f.ex[i].kg) : null })) }; await putIn("workouts", x, log); close(true); toast(log ? "Đã sửa buổi tập" : "Đã ghi buổi tập"); };
  return html`<${Form} title=${log ? `Sửa: ${log.name}` : `Ghi buổi ${s.name}`} close=${close} onOk=${save} disabled=${!f.rpe || !(min >= 1 && min <= 600) || !f.date} left=${log && html`<${Btn} kind="dan" icon="trash-2" onClick=${() => { close(); wipe("workouts", log, "Đã xóa buổi tập"); }}>Xóa<//>`}>
    <div class="grid3"><${Input} label="Ngày tập" type="date" must max=${today()} ...${b("date")} /><${Input} label="Số phút" inputmode="numeric" ...${b("min")} /><${Input} label="Phút tim mạch" inputmode="numeric" ...${b("cardio")} /></div>
    ${rows.length > 0 && html`<div class="stack g8"><span class="lab">Số lần từng hiệp, cách nhau bằng dấu phẩy. Bỏ bài nào thì xóa trống.</span>${rows.map((r, i) => html`<div class="row" key=${r.id}><span class="grow">${EX[r.id]?.n || r.id}${EX[r.id]?.u === "s" ? " (giây)" : ""}</span><input class="in sm" style="width:130px" inputmode="text" aria-label=${`Số lần từng hiệp, ${EX[r.id]?.n}`} value=${f.ex[i].sets} onInput=${(e) => set(i, "sets", e.target.value)} />${EX[r.id]?.w ? html`<input class="in sm" style="width:74px" inputmode="decimal" placeholder="kg" aria-label=${`Mức tạ, ${EX[r.id].n}`} value=${f.ex[i].kg} onInput=${(e) => set(i, "kg", e.target.value)} />` : html`<span style="width:74px"></span>`}</div>`)}</div>`}
    <div class="field"><span class="lab">Cả buổi thấy thế nào</span><${Rate} value=${f.rpe} onChange=${(v) => up("rpe", v)} /></div><${Area} label="Ghi chú" rows="2" ...${b("note")} /><//>`;
}
const SPORT = ["Đi bộ", "Chạy bộ", "Đạp xe", "Bơi", "Cầu lông", "Bóng đá", "Bóng chuyền", "Bóng rổ", "Yoga", "Khác"];
// Buổi vận động ngoài lịch: vẫn tính vào số phút của tuần.
export function OwnForm({ close, log }) {
  const [f, up, b] = useForm({ date: today(), sport: log ? (SPORT.includes(log.name) ? log.name : "Khác") : "Đi bộ", name: log && !SPORT.includes(log.name) ? log.name : "", min: vn(log?.min ?? 30), hard: !!log?.hard, rpe: log?.rpe || 2, note: log?.note || "", ...(log ? { date: log.date } : {}) }), min = parseNum(f.min), name = f.sport === "Khác" ? f.name.trim() : f.sport;
  const save = async () => { await putIn("workouts", { ...(log || { id: uid(), at: nowMin(), key: "", kind: "own", code: "", src: "own", ex: [] }), date: f.date, name, min: Math.round(min), hard: f.hard, rpe: f.rpe, note: f.note.trim(), cardio: Math.round(min * (f.hard ? 2 : 1)) }, log); close(true); toast("Đã ghi buổi vận động"); };
  return html`<${Form} title=${log ? "Sửa buổi vận động" : "Ghi buổi vận động khác"} size="slim" close=${close} onOk=${save} disabled=${!name || !(min >= 1 && min <= 600) || !f.date} left=${log && html`<${Btn} kind="dan" icon="trash-2" onClick=${() => { close(); wipe("workouts", log, "Đã xóa buổi vận động"); }}>Xóa<//>`}>
    <div class="grid2"><${Select} label="Môn" ...${b("sport")} options=${SPORT.map((x) => [x, x])} /><${Input} label="Số phút" inputmode="numeric" ...${b("min")} /></div>${f.sport === "Khác" && html`<${Input} label="Tên môn" ...${b("name")} />`}
    <${Input} label="Ngày" type="date" must max=${today()} ...${b("date")} /><div class="field"><span class="lab">Mức gắng sức</span><${Seg} label="Mức gắng sức" value=${f.hard} onChange=${(v) => up("hard", v)} options=${[[false, "Vừa: còn nói chuyện được"], [true, "Mạnh: nói vài chữ phải thở"]]} /><span class="hint">Một phút vận động mạnh tính bằng hai phút vận động vừa, theo WHO.</span></div><${Area} label="Ghi chú" rows="2" ...${b("note")} /><//>`;
}
export function MetricForm({ close, x }) {
  const [f, , b] = useForm({ date: x?.date || today(), kg: vn(x ? x.kg : ""), waist: vn(x ? x.waist : "") }), kg = parseNum(f.kg), waist = parseNum(f.waist), e1 = bad(f.kg, LIMIT.kg, "cân nặng"), e2 = bad(f.waist, LIMIT.waist, "vòng bụng"), dup = metrics().find((m) => m.date === f.date && m.id !== x?.id);
  const save = async () => { await putIn("body_metrics", { ...(dup || {}), id: f.date, date: f.date, ...(kg || !dup ? { kg } : {}), ...(waist || !dup ? { waist } : {}) }); if (x && x.date !== f.date) await dropIn("body_metrics", x); close(true); toast("Đã lưu số đo"); };
  return html`<${Form} size="slim" title=${x ? "Sửa số đo" : "Ghi số đo"} close=${close} onOk=${save} disabled=${(!kg && !waist) || !!e1 || !!e2 || !f.date} left=${x && html`<${Btn} kind="dan" icon="trash-2" onClick=${() => { close(); wipe("body_metrics", x, "Đã xóa số đo"); }}>Xóa<//>`}><${Input} label="Ngày đo" type="date" must max=${today()} ...${b("date")} hint=${dup ? "Ngày này đã có số đo, lưu sẽ ghi đè." : ""} /><div class="grid2"><${Input} label="Cân nặng (kg)" inputmode="decimal" ...${b("kg")} err=${e1} /><${Input} label="Vòng bụng (cm)" inputmode="decimal" ...${b("waist")} err=${e2} /></div><p class="sm mut">Mỗi tuần cân một lần, cùng một buổi sáng, là đủ để thấy xu hướng.</p><//>`;
}
