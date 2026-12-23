import { html, Card, Btn, Icon, IB, Chip, Seg, Empty, useState, useEffect, useRef, openModal, cx, Loading, Form, Input, Select, Area, Check, useForm, toast, fail, ask, Dialog, Prog, go, useOnce } from "../ui.js";
import { ready, add, put, del } from "../store.js";
import { Page } from "../shell.js";
import { CORE, agenda, courses, course, tone, moveSessions, titleOf, clashes, settings, saveSettings, events, sessions, semester, progOf, get, patch } from "../data.js";
import { today, addDays, weekStart, range, dow, DOW_S, dm, hm, toMin, nowMin, dayName, monthKey, toDate, ymd, diffDays, uid, clamp, norm, relDay, leftText, parseNum } from "../util.js";
import { KINDS, overlap } from "../logic/schedule.js";
import { CourseForm, examSoon, TaskForm } from "../parts.js";
import { BusyDialog } from "../flex.js";
import { readTimetable, aiError, canSeeImages } from "../agents.js";
import { readFile, openPdf, pageCanvas, toJpeg, EXT, typed } from "../ingest.js";
import { ImportIcs } from "../imports.js";
import { MailDialog, canConnect } from "../connect.js";
import { AttSeg } from "../attendance.js";

const keep = (k, v) => { try { return v === undefined ? localStorage.getItem("slos:" + k) : localStorage.setItem("slos:" + k, v); } catch { return null; } };
const toneOf = (x) => (x.kind === "study" || x.kind === "class" ? (x.courseId ? tone(course(x.courseId)) : KINDS[x.kind].tone) : KINDS[x.kind].tone);

// Sau khi thêm lịch chính thức hoặc giờ bận: buổi tự học bị đè thì hỏi có xếp lại không.
export async function offerFix(ev) {
  const t = today(), items = agenda(t, addDays(t, 45)).filter((x) => x.eid === ev.id), hit = sessions().filter((s) => s.status === "planned" && s.date >= t && items.some((x) => overlap(x, s)));
  if (hit.length && (await ask({ title: `${hit.length} buổi tự học bị trùng giờ`, body: `“${ev.title}” đè lên ${hit.slice(0, 3).map((s) => `${titleOf(s)} (${relDay(s.date)} ${hm(s.start)})`).join("; ")}${hit.length > 3 ? "…" : ""}. Xem lịch mới cho các buổi này?`, ok: "Xem lịch mới" }))) openModal(BusyDialog, { ids: hit.map((s) => s.id) });
}

export function EventForm({ close, ev = {}, occ }) {
  const [f, up, b] = useForm({ kind: "class", title: "", courseId: "", room: "", teacher: "", note: "", start: "07:00", end: "09:00", rep: !!ev.rule || !ev.id, date: today(), days: [dow(ev.date || today())], from: semester()?.start || today(), to: semester()?.end || addDays(today(), 105), every: 1, wage: "", final: false, ...ev, ...(ev.rule ? { days: ev.rule.days, from: ev.rule.from, to: ev.rule.to || "", every: ev.rule.every || 1 } : {}) });
  const [err, setErr] = useState(""), rep = f.rep && f.kind !== "exam", c = course(f.courseId);
  const save = async () => {
    const title = f.title.trim() || c?.name || (f.kind.startsWith("busy") ? "Bận" : ""); if (!title) return setErr("Nhập tên hoặc chọn môn học.");
    if (f.start === f.end) return setErr("Giờ kết thúc phải khác giờ bắt đầu."); if (rep && !f.days.length) return setErr("Chọn ít nhất một thứ trong tuần."); if (rep && f.to && f.to < f.from) return setErr("Ngày kết thúc phải sau ngày bắt đầu."); if (!rep && !f.date) return setErr("Chọn ngày.");
    if (f.kind === "exam" && f.final && c) { await patch("courses", c.id, { examDate: f.date, examTime: f.start, examRoom: f.room, examMinutes: Math.max(15, toMin(f.end) - toMin(f.start)) }); if (ev.id) del("timetables", ev.id); close(true); return toast("Đã lưu lịch thi cuối kỳ"); }
    const d = { id: ev.id || uid(), kind: f.kind, title, courseId: f.courseId || null, room: f.room, teacher: f.teacher || c?.teacher || "", note: f.note, start: f.start, end: f.end, wage: parseNum(f.wage), source: ev.source || "manual", ...(rep ? { rule: { days: [...f.days].sort(), from: f.from, to: f.to || null, every: +f.every }, skip: ev.skip || [], moves: ev.moves || {} } : { date: f.date }) };
    close(true); try { await put("timetables", d); toast("Đã lưu lịch"); offerFix(d); } catch (e) { fail(e, "Chưa lưu được lịch"); }
  };
  const one = occ && ev.rule;
  return html`<${Form} title=${ev.id ? "Sửa lịch" : "Thêm lịch"} close=${close} onOk=${save} err=${err} ok=${one ? "Lưu cả chuỗi" : "Lưu"} left=${ev.id && html`<${Btn} kind="dan" icon="trash-2" onClick=${async () => { if (await ask({ title: ev.rule ? "Xóa cả chuỗi lịch?" : "Xóa lịch này?", body: `“${ev.title}” sẽ bị xóa khỏi thời khóa biểu.`, ok: "Xóa", danger: true })) { close(); del("timetables", ev.id); toast("Đã xóa lịch", { action: "Hoàn tác", run: () => put("timetables", ev) }); } }}>Xóa<//>`}>
    ${occ && ev.kind === "class" && ev.courseId && occ.date <= today() && html`<${AttSeg} x=${occ} />`}
    ${one && html`<div class="banner blue" style="margin:0"><span class="grow">Buổi ${dayName(occ.date)} thuộc một chuỗi lặp hằng tuần.</span><${Btn} sm onClick=${() => { close(); put("timetables", { ...ev, skip: [...(ev.skip || []), occ.orig], moves: Object.fromEntries(Object.entries(ev.moves || {}).filter(([k]) => k !== occ.orig)) }); toast("Đã bỏ riêng buổi này", { action: "Hoàn tác", run: () => put("timetables", ev) }); }}>Bỏ riêng buổi này<//></div>`}
    <${Select} label="Loại lịch" ...${b("kind")} options=${Object.entries(KINDS).filter(([k]) => k !== "study").map(([k, v]) => [k, v.label])} hint=${f.kind === "busyflex" ? "Kế hoạch sẽ tránh khung này, nhưng có thể dùng khi thiếu giờ và bạn cho phép." : f.kind === "busy" ? "Kế hoạch không bao giờ xếp vào khung này." : ""} />
    <div class="grid2">${["class", "exam"].includes(f.kind) && html`<${Select} label="Môn học" ...${b("courseId")} options=${[["", "Chọn môn"], ...courses().map((x) => [x.id, x.name])]} />`}<${Input} label=${c ? "Tên hiển thị (không bắt buộc)" : "Tên"} ...${b("title")} placeholder=${c?.name || ""} /></div>
    ${f.kind === "exam" ? c && html`<${Check} checked=${f.final} onChange=${(v) => up("final", v)}>Đây là kỳ thi cuối kỳ của môn (kế hoạch ôn thi sẽ tính theo ngày này)<//>` : html`<${Seg} label="Lặp lại" value=${f.rep} onChange=${(v) => up("rep", v)} options=${[[true, "Lặp hằng tuần"], [false, "Một lần"]]} />`}
    ${rep ? html`<div class="field"><span class="lab">Các thứ trong tuần</span><div class="row wrap">${DOW_S.slice(1).map((t, i) => html`<button type="button" class="chip t-blue" style="min-height:36px;min-width:44px;justify-content:center" aria-pressed=${String(f.days.includes(i + 1))} onClick=${() => up("days", f.days.includes(i + 1) ? f.days.filter((d) => d !== i + 1) : [...f.days, i + 1])}>${t}</button>`)}</div></div><div class="grid3"><${Input} label="Từ ngày" type="date" ...${b("from")} /><${Input} label="Đến ngày" type="date" ...${b("to")} /><${Select} label="Chu kỳ" ...${b("every")} options=${[[1, "Mỗi tuần"], [2, "Cách tuần"]]} /></div>` : html`<${Input} label="Ngày" type="date" ...${b("date")} />`}
    <div class="grid2"><${Input} label="Bắt đầu" type="time" ...${b("start")} /><${Input} label="Kết thúc" type="time" ...${b("end")} hint=${f.end < f.start ? "Kết thúc sang ngày hôm sau." : ""} /></div>
    ${!f.kind.startsWith("busy") && html`<div class="grid2"><${Input} label=${f.kind === "work" ? "Địa điểm" : "Phòng"} ...${b("room")} />${f.kind === "work" ? html`<${Input} label="Lương mỗi giờ (đồng)" inputmode="numeric" ...${b("wage")} />` : html`<${Input} label="Giảng viên" ...${b("teacher")} />`}</div>`}
    <${Area} label="Ghi chú" rows="2" ...${b("note")} /><//>`;
}

function Grid({ days, show, h = 50 }) {
  const items = agenda(days[0], days.at(-1)).filter((x) => show(x.kind)), bad = new Set(clashes(days[0], days.at(-1)).flatMap(([a, b]) => [a.key, b.key]));
  const lo = Math.min(6, ...items.map((x) => Math.floor(x.start / 60))), hi = Math.max(23, ...items.map((x) => Math.ceil(x.end / 60))), H = (hi - lo) * h, root = useRef(), [dg, setDg] = useState(null), t = today();
  const lay = (d) => { const a = items.filter((x) => x.date === d), cols = []; const out = a.map((x) => { let i = cols.findIndex((e) => e <= x.start); if (i < 0) { i = cols.length; cols.push(0); } cols[i] = x.end; return { x, i }; }); return out.map((o) => { const n = Math.max(...out.filter((p) => p.x.start < o.x.end && o.x.start < p.x.end).map((p) => p.i)) + 1; return { ...o, n }; }); };
  const down = (e, x) => {
    if (e.button || e.pointerType === "touch" || x.ev?.virtual || x.s?.status === "done") return;
    const el = e.currentTarget, r = el.getBoundingClientRect(), gx = e.clientX, gy = e.clientY, off = e.clientY - r.top; let mv = null;
    const at = (q) => { const c = [...root.current.querySelectorAll(".col")].findIndex((k) => { const b = k.getBoundingClientRect(); return q.clientX >= b.left && q.clientX < b.right; }); if (c < 0) return null; const b = root.current.querySelectorAll(".col")[c].getBoundingClientRect(), len = x.end - x.start; const s = clamp(Math.round((((q.clientY - off - b.top) / h) * 60) / 15) * 15 + lo * 60, 0, 1440 - len); return { x, date: days[c], start: s, end: s + len }; };
    const move = (q) => { if (!mv && Math.hypot(q.clientX - gx, q.clientY - gy) < 6) return; mv = at(q) || mv; setDg(mv); };
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); setDg(null); if (mv) { const stop = (k) => { k.stopPropagation(); k.preventDefault(); }; addEventListener("click", stop, { capture: true, once: true }); setTimeout(() => { removeEventListener("click", stop, true); drop(mv); }, 0); } };
    addEventListener("pointermove", move); addEventListener("pointerup", up);
  };
  return html`<div class="wk" style=${`--n:${days.length};--h:${h}px`} ref=${root}><div></div>${days.map((d) => html`<div class=${cx("hd", d === t && "on")}>${DOW_S[dow(d)]}<b>${+d.slice(8)}</b></div>`)}
    <div class="hrs" style=${`height:${H}px`}>${range2(lo + 1, hi - 1).map((k) => html`<span style=${`top:${(k - lo) * h}px`}>${k}:00</span>`)}</div>
    ${days.map((d) => html`<div class=${cx("col", dg?.date === d && "over")} key=${d} style=${`height:${H}px`} onDblClick=${(e) => { if (e.target !== e.currentTarget) return; const m = Math.floor((e.offsetY / h) * 2) * 30 + lo * 60; openModal(EventForm, { ev: { rep: false, date: d, kind: "personal", start: hm(m), end: hm(Math.min(1439, m + 60)) } }); }}>${d === t && html`<i class="nowb" style=${`top:${((nowMin() - lo * 60) / 60) * h}px`}></i>`}
      ${lay(d).map(({ x, i, n }) => html`<button type="button" key=${x.key} class=${cx("evb", `t-${toneOf(x)}`, x.kind.startsWith("busy") && "busyk", bad.has(x.key) && "clash", x.s?.status === "done" && "dim", ((x.end - x.start) / 60) * h < 56 && "one", dg?.x.key === x.key && "dim")} style=${`top:${((x.start - lo * 60) / 60) * h + 1}px;height:${Math.max(20, ((x.end - x.start) / 60) * h - 2)}px;left:calc(${(i / n) * 100}% + 2px);width:calc(${100 / n}% - 4px)`} title=${`${x.title}, ${hm(x.start)}–${hm(x.end)}${x.ev?.room ? ", phòng " + x.ev.room : ""}`} onPointerDown=${(e) => down(e, x)} onClick=${() => openItem(x)}><b>${x.title}</b><span>${hm(x.start)}–${hm(x.end)}${x.ev?.room ? html`<br />${x.ev.room}` : ""}</span></button>`)}
      ${dg?.date === d && html`<div class=${cx("evb drag", `t-${toneOf(dg.x)}`)} style=${`top:${((dg.start - lo * 60) / 60) * h}px;height:${((dg.end - dg.start) / 60) * h}px;left:2px;right:2px`}><b>${dg.x.title}</b><span>${hm(dg.start)}–${hm(dg.end)}</span></div>`}</div>`)}</div>`;
}
const range2 = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
function openItem(x) { if (x.s) return go(`session-${x.s.id}`); if (x.ev?.virtual) return openModal(CourseForm, { c: course(x.courseId) }); openModal(EventForm, { ev: get("timetables", x.eid), occ: x }); }

function Scope({ close, x }) { return html`<${Dialog} title="Dời lịch lặp" close=${close} size="slim"><div class="body"><div class="mid"><p class="ink2">“${x.title}” lặp hằng tuần. Dời riêng buổi này hay dời mọi buổi?</p></div><footer><${Btn} onClick=${() => close()}>Hủy<//><${Btn} onClick=${() => close("all")}>Mọi buổi<//><${Btn} kind="pri" onClick=${() => close("one")}>Chỉ buổi này<//></footer></div><//>`; }
async function drop({ x, date, start, end }) {
  if (date === x.date && start === x.start) return;
  const hit = agenda(date, date).find((o) => o.key !== x.key && o.kind !== "busyflex" && o.start < end && start < o.end);
  if (hit && !(await ask({ title: "Trùng giờ", body: `Giờ mới trùng với “${hit.title}” (${hm(hit.start)}–${hm(hit.end)}). Vẫn dời?`, ok: "Vẫn dời" }))) return;
  if (x.s) { const old = { ...x.s }; await moveSessions([{ ...x.s, date, start, end, moved: (x.s.moved || 0) + 1 }]); return toast("Đã dời buổi học", { action: "Hoàn tác", run: () => moveSessions([old]) }); }
  const ev = get("timetables", x.eid), T = { start: hm(start), end: hm(end) }; let next;
  if (!ev.rule) next = { ...ev, date, ...T };
  else { const s = await openModal(Scope, { x }); if (!s) return; next = s === "one" ? { ...ev, moves: { ...(ev.moves || {}), [x.orig]: { date, ...T } } } : { ...ev, ...T, rule: { ...ev.rule, days: [...new Set(ev.rule.days.map((d) => (d === dow(x.date) ? dow(date) : d)))].sort() } }; }
  await put("timetables", next); toast("Đã dời lịch", { action: "Hoàn tác", run: () => put("timetables", ev) }); offerFix(next);
}

function Month({ cur, show, pick }) {
  const a = weekStart(cur.slice(0, 7) + "-01"), days = range(a, addDays(a, 41)), items = agenda(a, days.at(-1)).filter((x) => show(x.kind));
  return html`<div class="mo">${DOW_S.slice(1).map((d) => html`<div class="h">${d}</div>`)}${days.map((d) => { const x = items.filter((k) => k.date === d); return html`<div class=${cx(monthKey(d) !== monthKey(cur) && "out", d === today() && "on")}><button class="d" onClick=${() => pick(d)} aria-label=${dayName(d)}>${+d.slice(8)}</button>${x.slice(0, 3).map((k) => html`<button class=${`e cut t-${toneOf(k)}`} onClick=${() => openItem(k)}>${hm(k.start)} ${k.title}</button>`)}${x.length > 3 && html`<button class="link xs mut" onClick=${() => pick(d)}>thêm ${x.length - 3}</button>`}</div>`; })}</div>`;
}
const Agenda = ({ days, show }) => html`<div class="stack">${days.map((d) => { const x = agenda(d, d).filter((k) => show(k.kind)); return x.length ? html`<${Card} key=${d} title=${dayName(d)}><ul class="day-l">${x.map((k) => html`<li><time>${hm(k.start)}–${hm(k.end)}</time><button class="link" onClick=${() => openItem(k)}>${k.title}<br /><span class="sm mut">${[k.kind === "study" ? course(k.courseId)?.name : KINDS[k.kind].label, k.ev?.room && `phòng ${k.ev.room}`].filter(Boolean).join(", ")}</span></button><${Chip} tone=${toneOf(k)}>${KINDS[k.kind].label}<//></li>`)}</ul><//>` : null; })}</div>`;

function Import({ close }) {
  const [files, setFiles] = useState([]), [text, setText] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [rows, setRows] = useState(null), [note, setNote] = useState(""), [mk, setMk] = useState(true), [gm, setGm] = useState(false), ctl = useRef(), [saving, once] = useOnce();
  useEffect(() => { canConnect().then(setGm); }, []);
  const p = settings().periods, [per, setPer] = useState(p), sem = semester(), need = rows?.some((r) => !r.start && r.p1);
  const run = async () => {
    setErr(""); setBusy(true); ctl.current = new AbortController();
    try {
      let images = [], tx = text; const lim = await canSeeImages();
      for (const f0 of files) { const f = typed(f0), e = EXT(f.name); if (["png", "jpg", "jpeg", "webp"].includes(e)) images.push(f); else { const r = await readFile(f); if (r.scan?.length === r.pages.length) { const d = await openPdf(f); for (let i = 1; i <= Math.min(3, d.numPages); i++) images.push(await toJpeg(await pageCanvas(d, i, 1600))); } else tx += "\n" + r.pages.map((x) => x.text).join("\n"); } }
      if (images.length && !lim) throw { code: "images_unavailable" };
      const r = await readTimetable({ images: images.slice(0, lim?.maxCount || 4), text: tx.trim() }, ctl.current.signal);
      if (!r.items.length) throw { message: "Không tìm thấy buổi học nào. Thử ảnh rõ hơn hoặc dán phần chữ." };
      setNote(r.note); setRows(r.items.map((x) => ({ ...x, on: true })));
    } catch (e) { setErr(aiError(e)); }
    setBusy(false);
  };
  const time = (r) => { if (r.start) return [r.start, r.end]; if (!r.p1) return ["", ""]; const s = toMin(per.first) + (r.p1 - 1) * (+per.len + +per.gap); return [hm(s), hm(s + ((r.p2 || r.p1) - r.p1) * (+per.len + +per.gap) + +per.len)]; };
  const set = (i, x) => setRows(rows.map((r, k) => (k === i ? { ...r, ...x } : r)));
  const find = (r) => courses().find((c) => (r.code && norm(c.code) === norm(r.code)) || norm(c.name) === norm(r.title));
  const save = once(async () => {
    const ok = rows.filter((r) => r.on), bad = ok.find((r) => { const [a, b] = time(r); return !a || !b || !r.days.length; }); if (bad) return setErr(`“${bad.title}” thiếu thứ hoặc giờ. Điền đủ hoặc bỏ chọn dòng này.`);
    if (need) await saveSettings({ periods: per }); const made = {};
    for (const r of ok) { const k = norm(r.code || r.title); let c = find(r)?.id || made[k]; if (!c && mk) { c = made[k] = uid(); add("courses", { id: c, name: r.title, code: r.code, credits: 3, crGuess: true, semesterId: sem?.id || "", level: 3, difficulty: 3, teacher: r.teacher, comps: [], status: "active", color: (courses(true).length + Object.keys(made).length - 1) % 8, createdAt: Date.now() }); } const [a, b] = time(r); add("timetables", { kind: "class", title: r.title, courseId: c || null, room: r.room, teacher: r.teacher, start: a, end: b, rule: { days: r.days, from: r.from || sem?.start || today(), to: r.to || sem?.end || addDays(today(), 105), every: 1 }, skip: [], moves: {}, source: "ai" }); }
    close(true); toast(`Đã thêm ${ok.length} lịch học${Object.keys(made).length ? ` và ${Object.keys(made).length} môn, nhớ sửa số tín chỉ` : ""}`);
  });
  return html`<${Dialog} title="Nhập thời khóa biểu" close=${() => { ctl.current?.abort(); close(); }} size=${rows ? "wide" : ""}><div class="body"><div class="mid stack">
    ${!rows ? html`<label class="drop"><${Icon} n="scan-text" c="l" /><b>${files.length ? files.map((f) => f.name).join(", ") : "Chọn ảnh chụp hoặc PDF thời khóa biểu"}</b><span class="sm">AI đọc rồi hiện bảng để bạn soát trước khi lưu.</span><input class="sr" type="file" multiple accept="image/png,image/jpeg,image/webp,.pdf,.docx,.xlsx" onChange=${(e) => setFiles([...e.target.files])} /></label><${Area} label="Hoặc dán chữ từ trang đào tạo của trường" rows="4" value=${text} onInput=${setText} /><p class="sm ink2">Có tệp lịch .ics? <button type="button" class="link" style="color:var(--pri);text-decoration:underline" onClick=${() => { close(); openModal(ImportIcs); }}>Nhập tệp .ics</button>, không cần AI.${gm && html` Trường báo đổi lịch qua thư? <button type="button" class="link" style="color:var(--pri);text-decoration:underline" onClick=${() => { close(); openModal(MailDialog); }}>Quét Gmail</button>.`}</p>`
    : html`${note && html`<p class="sm ink2">${note}</p>`}${need && html`<div class="banner blue" style="margin:0"><span class="grow">Lịch ghi theo tiết. Cho app biết giờ của trường bạn:</span><label class="row sm">Tiết 1 lúc <input class="in sm" style="width:110px" type="time" value=${per.first} onInput=${(e) => setPer({ ...per, first: e.target.value })} /></label><label class="row sm">mỗi tiết <input class="in sm" style="width:70px" type="number" value=${per.len} onInput=${(e) => setPer({ ...per, len: e.target.value })} /> phút</label><label class="row sm">nghỉ <input class="in sm" style="width:64px" type="number" value=${per.gap} onInput=${(e) => setPer({ ...per, gap: e.target.value })} /> phút</label></div>`}
      <div class="scroll"><table class="rt"><thead><tr><th>Môn</th><th>Thứ</th><th>Giờ</th><th>Phòng</th></tr></thead><tbody>${rows.map((r, i) => { const [a, b] = time(r); return html`<tr key=${r.id}><td class="full" style="min-width:230px"><span class="row"><input type="checkbox" style="width:18px;height:18px;flex:none" aria-label="Chọn dòng" checked=${r.on} onChange=${(e) => set(i, { on: e.target.checked })} /><input class="in sm" aria-label="Tên môn" value=${r.title} onInput=${(e) => set(i, { title: e.target.value })} /></span>${r.unsure && html`<span class="xs warn">AI đọc chưa chắc, hãy soát lại</span>`}</td><td data-l="Thứ"><select class="in sm" style="width:76px" aria-label="Thứ" value=${r.days[0] || ""} onChange=${(e) => set(i, { days: [+e.target.value] })}><option value="">?</option>${DOW_S.slice(1).map((d, k) => html`<option value=${k + 1} selected=${r.days[0] === k + 1}>${d}</option>`)}</select></td><td data-l="Giờ" class="tmc"><span class="row g4"><input class="in sm" style="width:104px" type="time" aria-label="Từ" value=${a} onInput=${(e) => set(i, { start: e.target.value, end: b })} /><input class="in sm" style="width:104px" type="time" aria-label="Đến" value=${b} onInput=${(e) => set(i, { end: e.target.value, start: a })} /></span></td><td data-l="Phòng"><input class="in sm" style="width:90px" aria-label="Phòng" value=${r.room} onInput=${(e) => set(i, { room: e.target.value })} /></td></tr>`; })}</tbody></table></div><${Check} checked=${mk} onChange=${setMk}>Tạo luôn các môn chưa có trong danh sách<//>`}
    ${err && html`<p class="bad sm" role="alert">${err}</p>`}</div><footer>${rows ? html`<${Btn} onClick=${() => setRows(null)}>Đọc lại<//><${Btn} kind="pri" busy=${saving} onClick=${save}>Lưu ${rows.filter((r) => r.on).length} lịch<//>` : html`${busy && html`<${Btn} onClick=${() => ctl.current.abort()}>Dừng<//>`}<${Btn} kind="pri" icon="scan-text" busy=${busy} disabled=${!files.length && !text.trim()} onClick=${run}>${busy ? "AI đang đọc" : "Đọc lịch"}<//>`}</footer></div><//>`;
}

export default function Timetable() {
  const small = innerWidth < 760, [view, setV] = useState(keep("tt") || (small ? "day" : "week")), [cur, setCur] = useState(today()), [off, setOff] = useState([]);
  if (!ready(...CORE)) return html`<${Page} title="Thời khóa biểu"><${Loading} /><//>`;
  const show = (k) => !off.includes(k), a = weekStart(cur), wk = range(a, addDays(a, 6)), step = (n) => { if (view === "month") { const d = toDate(cur.slice(0, 7) + "-01"); d.setMonth(d.getMonth() + n); setCur(ymd(d)); } else setCur(addDays(cur, view === "week" ? 7 * n : n)); };
  const label = view === "month" ? `Tháng ${+cur.slice(5, 7)}, ${cur.slice(0, 4)}` : view === "week" ? `${dm(a)} – ${dm(wk[6])}` : dayName(cur), used = [...new Set(agenda(wk[0], wk[6]).map((x) => x.kind))], bad = clashes(today(), addDays(today(), 30));
  return html`<${Page} title="Thời khóa biểu" actions=${html`<${Seg} label="Chế độ xem" value=${view} onChange=${(v) => { setV(v); keep("tt", v); }} options=${[["day", "Ngày"], ["week", "Tuần"], ["month", "Tháng"]]} /><div class="row g4"><${IB} icon="chevron-left" label="Trước" onClick=${() => step(-1)} /><b class="num" style="min-width:128px;text-align:center">${label}</b><${IB} icon="chevron-right" label="Sau" onClick=${() => step(1)} />${cur !== today() && html`<${Btn} sm onClick=${() => setCur(today())}>Hôm nay<//>`}</div><span class="grow"></span><${Btn} icon="scan-text" onClick=${() => openModal(Import)}>Nhập từ ảnh, PDF<//><${Btn} icon="calendar-x" onClick=${() => openModal(BusyDialog)}>Tôi bận<//><${Btn} kind="pri" icon="plus" onClick=${() => openModal(EventForm)}>Thêm lịch<//>`}>
    ${bad.length > 0 && html`<div class="banner rose"><${Icon} n="triangle-alert" /><span class="grow"><b>${bad.length} chỗ trùng giờ trong 30 ngày tới.</b> Gần nhất: ${relDay(bad[0][0].date)}, “${bad[0][0].title}” và “${bad[0][1].title}”.</span><${Btn} sm onClick=${() => { setCur(bad[0][0].date); setV("day"); }}>Xem ngày đó<//></div>`}
    ${!events().length && !sessions().length ? html`<${Card}><${Empty} title="Chưa có lịch nào" action=${html`<div class="row wrap"><${Btn} kind="pri" icon="scan-text" onClick=${() => openModal(Import)}>Nhập từ ảnh hoặc PDF<//><${Btn} onClick=${() => openModal(EventForm)}>Thêm bằng tay<//></div>`}>Chụp màn hình thời khóa biểu trên trang đào tạo rồi tải lên, hoặc thêm từng lịch. Khai cả giờ làm thêm và giờ bận để kế hoạch học tránh ra.<//><//>` : html`<div class="stack">
      ${used.length > 1 && html`<div class="row wrap">${used.map((k) => html`<button class=${`chip t-${KINDS[k].tone}`} aria-pressed=${String(show(k))} onClick=${() => setOff(show(k) ? [...off, k] : off.filter((x) => x !== k))}>${KINDS[k].label}</button>`)}<a class="btn sm" href="#exams" style="margin-left:auto">Lịch thi</a></div>`}
      ${view === "day" && html`<div class="strip">${wk.map((d) => html`<button aria-pressed=${String(d === cur)} class=${agenda(d, d).length ? "has" : ""} aria-label=${dayName(d)} onClick=${() => setCur(d)}>${DOW_S[dow(d)]}<b>${+d.slice(8)}</b></button>`)}</div><${Grid} days=${[cur]} show=${show} />`}
      ${view === "week" && (small ? html`<${Agenda} days=${wk} show=${show} />` : html`<${Grid} days=${wk} show=${show} />`)}
      ${view === "month" && html`<${Month} cur=${cur} show=${show} pick=${(d) => { setCur(d); setV("day"); }} />`}
      ${view !== "month" && !small && html`<p class="xs mut">Kéo khối lịch để dời giờ. Nhấp đúp vào ô trống để thêm. Lịch thi chỉ sửa trong biểu mẫu.</p>`}</div>`}<//>`;
}

export function Exams() {
  if (!ready(...CORE)) return html`<${Page} title="Lịch thi" back="timetable"><${Loading} /><//>`;
  const up = examSoon(), none = courses().filter((c) => !c.examDate);
  return html`<${Page} title="Lịch thi" back="timetable" actions=${html`<${Btn} kind="pri" icon="plus" onClick=${() => openModal(EventForm, { ev: { kind: "exam", rep: false } })}>Thêm lịch thi<//>`}><div class="stack">
    ${up.length ? html`<div class="cg">${up.map((e) => { const c = course(e.courseId), p = c && progOf(c.id), n = diffDays(today(), e.date); return html`<${Card} key=${e.id}><div class="stack g12"><div class="row sp top"><div><h2>${e.name}</h2><p class="sm mut">${e.kind}</p></div><${Chip} tone=${n <= 3 ? "rose" : n <= 10 ? "lemon" : "gray"}>${n === 0 ? "Hôm nay" : leftText(e.date, toMin(e.time || "07:00"))}<//></div><p class="num">${dayName(e.date)}${e.time ? `, ${e.time}` : ""}${e.room ? `, phòng ${e.room}` : ""}</p>${p?.topics > 0 && html`<div class="stack g4"><span class="sm ink2">Đã học ${p.done}/${p.topics} chủ đề</span><${Prog} v=${p.pct} /></div>`}<div class="row wrap">${c && html`<a class="btn sm" href=${`#sheet-${c.id}`}>Phiếu ôn thi</a><a class="btn sm" href=${`#course-${c.id}`}>Mở môn học</a>`}<${Btn} sm onClick=${() => (e.task ? openModal(TaskForm, { task: e.task }) : e.ev ? openModal(EventForm, { ev: e.ev }) : openModal(CourseForm, { c }))}>Sửa<//></div></div><//>`; })}</div>` : html`<${Card}><${Empty} title="Chưa có lịch thi nào sắp tới">Nhập ngày thi khi trường công bố. Kế hoạch ôn thi sẽ tự lùi từ ngày này.<//><//>`}
    ${none.length > 0 && html`<${Card} title="Môn chưa có ngày thi"><ul class="lst">${none.map((c) => html`<li><span class="tt">${c.name}</span><${Btn} sm onClick=${() => openModal(CourseForm, { c })}>Nhập ngày thi<//></li>`)}</ul><//>`}</div><//>`;
}
