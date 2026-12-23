// Nhập dữ liệu có sẵn: bảng điểm và tệp lịch. Luôn hiện bảng để soát, chỉ ghi khi sinh viên bấm lưu.
import { html, Btn, Icon, Dialog, Area, Check, useState, useRef, useMemo, toast, fail, cx, ask, openModal } from "./ui.js";
import { list, add, put, patch, del, get } from "./store.js";
import { courses, semesters, semester, sortSems, scheme, settings, saveSettings, TASK, events, tasks, agenda, active, titleOf } from "./data.js";
import { readTranscript, aiError, canSeeImages, logDecision } from "./agents.js";
import { readFile, openPdf, pageCanvas, toJpeg, EXT, typed } from "./ingest.js";
import { parseTable, tidyRows, matchRows, placeOrd, semOf, semKey, semName, totals } from "./logic/transcript.js";
import { parseIcs, icsItems } from "./logic/ics.js";
import { courseResult, cumulative } from "./logic/gpa.js";
import { overlap } from "./logic/schedule.js";
import { TASK_EST } from "./logic/planner.js";
import { uid, today, addDays, dmy, dm, relDay, hm, num, vn, parseNum, cut, DOW_S } from "./util.js";
import { BusyDialog } from "./flex.js";

const PICS = ["png", "jpg", "jpeg", "webp"];
// Gom tệp thành chữ và ảnh. PDF quét hoặc lỗi chữ thì vẽ trang thành ảnh.
export async function gather(files, maxPages = 6) {
  const images = []; let text = "";
  for (const f0 of files) {
    const f = typed(f0); if (PICS.includes(EXT(f.name))) { images.push(f); continue; }
    const r = await readFile(f);
    if (r.scan?.length && r.scan.length === r.pages.length) { const d = await openPdf(f); for (let i = 1; i <= Math.min(maxPages, d.numPages); i++) images.push(await toJpeg(await pageCanvas(d, i, 1800))); await d.destroy(); }
    else text += "\n" + r.pages.map((x) => x.text).join("\n");
  }
  const lim = images.length ? await canSeeImages() : null;
  if (images.length && !lim) throw { code: "images_unavailable" };
  return { images: images.slice(0, lim?.maxCount || 0), dropped: Math.max(0, images.length - (lim?.maxCount || 0)), text: text.trim() };
}
const Drop = ({ files, set, title, sub, accept, icon = "scan-text" }) => html`<label class="drop"><${Icon} n=${icon} c="l" /><b>${files.length ? files.map((f) => f.name).join(", ") : title}</b><span class="sm">${sub}</span><input class="sr" type="file" multiple accept=${accept} onChange=${(e) => set([...e.target.files])} /></label>`;

// ---- Bảng điểm ----
export function ImportGrades({ close }) {
  const [files, setFiles] = useState([]), [text, setText] = useState(""), [busy, setBusy] = useState(""), [err, setErr] = useState(""), [rows, setRows] = useState(null), [info, setInfo] = useState({}), [to, setTo] = useState({}), [drop, setDrop] = useState(!!settings().base), [raw, setRaw] = useState([]), [y1, setY1] = useState(""), ctl = useRef(), hand = useRef({});
  const sc = scheme(), sems = semesters(), at = useMemo(() => new Map(sems.map((s) => [semKey(semOf(s.name)), s.id])), [sems]);
  const match = (items) => matchRows(tidyRows(items), list("courses"), sems, (c) => sc && courseResult(c, sc));
  // Bảng chỉ đánh số Kỳ 1, 2, 3: sinh viên cho biết Kỳ 1 là học kỳ nào, các kỳ sau suy ra. Những ô đã sửa tay thì giữ.
  const start = (y) => { setY1(y); setTo({}); setErr(""); setRows(match(y ? placeOrd(raw, +y) : raw).map((r) => ({ ...r, ...hand.current[r.id] }))); }, now = today(), year = +now.slice(0, 4) - (+now.slice(5, 7) < 8);
  const run = async () => {
    setErr(""); setBusy("Đang đọc tệp"); ctl.current = new AbortController();
    try {
      const g = await gather(files), tx = [text, g.text].filter((x) => x.trim()).join("\n");
      let r = g.images.length ? null : parseTable(tx), by = "local";
      if (!r) { setBusy("AI đang chép lại bảng"); by = "ai"; r = await readTranscript({ images: g.images, text: tx }, ctl.current.signal); if (tx) r.cum = { g4: r.cum.g4 ?? totals(tx).g4, cr: r.cum.cr ?? totals(tx).cr }; }
      const it = match(r.items);
      if (!it.length) throw { message: "Không thấy dòng điểm nào. Thử ảnh rõ hơn, hoặc dán bảng chép từ trang của trường." };
      hand.current = {}; setRaw(r.items); setY1(""); setTo({}); setInfo({ by, cum: r.cum, note: r.note, cut: r.cut, dropped: g.dropped }); setRows(it);
    } catch (e) { if (e?.code !== "cancelled") setErr(aiError(e)); }
    setBusy("");
  };
  const set = (id, x) => { hand.current[id] = { ...hand.current[id], ...x }; setRows(rows.map((r) => (r.id === id ? { ...r, ...x } : r))); };
  const vague = (k) => k == null || k < 100, place = (k) => to[k] ?? (vague(k) ? "" : at.get(k) || "new"), groups = rows ? [...new Set(rows.map((r) => r.key))].sort((a, b) => (a ?? 1e9) - (b ?? 1e9)) : [], on = rows?.filter((r) => r.on) || [];
  // Điểm chữ hoặc điểm hệ 4 ghi trong bảng khác với quy chế đang chọn: nói rõ, vì GPA sẽ lệch với bảng.
  const odd4 = (r) => sc && r.s10 != null && r.g4 != null && r.g4 <= 4 && Math.abs(courseResult({ final: r.s10 }, sc).gp - r.g4) > 0.001;
  const odd = (r) => { if (!sc || r.s10 == null) return ""; const c = courseResult({ final: r.s10 }, sc), L = r.letter && sc.bands.some((b) => b.letter.toUpperCase() === r.letter) && c.letter.toUpperCase() !== r.letter; return L ? `${vn(r.s10)} theo quy chế đang chọn là ${c.letter}, bảng ghi ${r.letter}` : odd4(r) ? `${vn(r.s10)} theo quy chế đang chọn quy ra ${vn(c.gp)}, bảng ghi ${vn(r.g4)}` : ""; }, off4 = rows?.filter((r) => r.on && odd4(r)) || [];
  const draft = (r, sem) => ({ name: r.name, code: r.code, credits: r.credits ?? 3, crGuess: r.credits == null, semesterId: sem, final: r.s10, letter: r.s10 == null ? r.letter || null : null, noGpa: r.noGpa });
  const cum = useMemo(() => { if (!rows || !sc) return null; const p = new Map(on.filter((r) => r.ex).map((r) => [r.ex, r])), order = Object.fromEntries(sems.map((s) => [s.id, semKey(semOf(s.name)) ?? 1e6])); const all = [...list("courses").map((c) => (p.has(c.id) ? { ...c, final: p.get(c.id).s10, letter: p.get(c.id).letter } : c)), ...on.filter((r) => !r.ex).map((r) => ({ id: r.id, comps: [], ...draft(r, "k" + r.key) }))]; on.forEach((r) => (order["k" + r.key] = r.key ?? 0)); return cumulative(all, sc, drop ? null : settings().base, order); }, [rows, drop]);
  const save = async () => {
    const blank = on.find((r) => !r.name.trim()); if (blank) return setErr("Có dòng chưa có tên môn. Điền tên hoặc bỏ chọn dòng đó.");
    const lost = groups.find((k) => !place(k) && on.some((r) => r.key === k)); if (lost !== undefined) return setErr(raw.some((x) => x.ord) && !y1 ? "Chọn Kỳ 1 là học kỳ nào ở đầu bảng, rồi lưu lại." : "Có nhóm môn chưa rõ học kỳ. Chọn học kỳ cho nhóm đó.");
    setBusy("Đang lưu"); const undo = [], n0 = list("courses").length;
    try {
      const made = {}; let k = 0;
      for (const key of groups) if (place(key) === "new" && on.some((r) => r.key === key)) { const id = uid(), r = rows.find((x) => x.key === key); await put("semesters", { id, name: semName(r.sem), start: "", end: "", order: sems.length + ++k }); made[key] = id; undo.push(() => del("semesters", id)); }
      for (const r of on) {
        const sem = made[r.key] || place(r.key);
        if (r.ex) { const old = get("courses", r.ex); patch("courses", r.ex, { final: r.s10, letter: r.s10 == null ? r.letter : null, ...(old.crGuess && r.credits != null ? { credits: r.credits, crGuess: false } : {}) }); undo.push(() => put("courses", old)); }
        else { const id = uid(); add("courses", { id, ...draft(r, sem), level: 3, difficulty: 3, teacher: "", comps: [], status: "done", color: (n0 + undo.length) % 8, createdAt: Date.now() + undo.length, source: "transcript" }); undo.push(() => del("courses", id)); }
      }
      await sortSems();
      if (drop && settings().base) { const old = settings().base; await saveSettings({ base: null }); undo.push(() => saveSettings({ base: old })); }
      logDecision("gpa", "Sinh viên lưu bảng điểm đã nhập", `${on.length} môn, ${Object.keys(made).length} học kỳ mới`);
      close(true); toast(`Đã lưu ${on.length} môn${Object.keys(made).length ? `, ${Object.keys(made).length} học kỳ` : ""}`, { action: "Hoàn tác", run: () => undo.forEach((f) => f()), ms: 12000 });
    } catch (e) { fail(e, "Chưa lưu hết bảng điểm"); setBusy(""); }
  };
  const diff = cum && info.cum?.g4 != null && cum.gpa4 != null && Math.abs(cum.gpa4 - info.cum.g4) > 0.011;
  return html`<${Dialog} title="Nhập bảng điểm" close=${() => { ctl.current?.abort(); close(); }} size=${rows ? "wide" : ""}><div class="body"><div class="mid stack">
    ${!rows ? html`<${Drop} files=${files} set=${setFiles} accept="image/png,image/jpeg,image/webp,.pdf,.docx,.xlsx,.csv,.txt" title="Chọn ảnh, PDF hoặc Excel bảng điểm" sub="App hiện từng dòng để bạn soát trước khi lưu." /><${Area} label="Hoặc dán bảng chép từ trang đào tạo" rows="5" value=${text} onInput=${setText} hint="Bảng dán có dòng tiêu đề (mã môn, tên môn, tín chỉ, điểm) được đọc ngay trên máy, không cần AI." />`
    : html`${!sc && html`<div class="banner" style="margin:0"><span class="grow">Bạn chưa chọn quy chế điểm. Điểm vẫn lưu được, GPA tính sau khi chọn.</span></div>`}
      ${info.by === "ai" && html`<div class="banner blue" style="margin:0"><${Icon} n="info" /><span class="grow">AI chép lại bảng này. So từng điểm với bảng gốc trước khi lưu.${info.dropped ? ` Còn ${info.dropped} ảnh chưa đọc, hãy nhập thêm lượt nữa.` : ""}${info.cut ? " Bảng dài nên phần cuối có thể thiếu." : ""}</span></div>`}${raw.some((x) => x.ord) && html`<div class="banner blue" style="margin:0"><${Icon} n="info" /><span class="grow">Bảng này chỉ đánh số kỳ. Kỳ 1 là học kỳ nào?</span><select class="in sm" style="width:auto" aria-label="Kỳ 1 là học kỳ nào" onChange=${(e) => start(e.target.value)}><option value="" selected=${!y1}>Chọn học kỳ</option>${Array.from({ length: 9 }, (_, i) => year - i).map((y) => html`<option value=${y} selected=${String(y) === y1}>Học kỳ 1, ${y}–${y + 1}</option>`)}</select></div>`}${info.note && html`<p class="sm ink2">${info.note}</p>`}
      ${cum && html`<dl class="stats w4" style="margin:0"><div><dt>GPA tích lũy app tính</dt><dd>${num(cum.gpa4, 2)}</dd></div><div><dt>Bảng điểm ghi</dt><dd>${info.cum?.g4 != null ? num(info.cum.g4, 2) : html`<small>không thấy</small>`}</dd></div><div><dt>Tín chỉ đạt</dt><dd>${cum.passed}${info.cum?.cr != null ? html` <small>bảng ghi ${info.cum.cr}</small>` : ""}</dd></div><div><dt>Đang chọn</dt><dd>${on.length}/${rows.length} <small>dòng</small></dd></div></dl>`}
      ${diff && html`<p class="sm warn row top"><${Icon} n="triangle-alert" c="s" /><span>Hai GPA lệch ${num(Math.abs(cum.gpa4 - info.cum.g4), 2)}. Thường do thiếu dòng, sai tín chỉ, môn không tính GPA, hoặc quy chế đang chọn khác quy chế trường.</span></p>`}
      ${off4.length > 0 && html`<p class="sm warn row top"><${Icon} n="triangle-alert" c="s" /><span>${off4.length} môn ghi điểm hệ 4 khác quy chế đang chọn, ví dụ ${odd(off4[0])}. App tính theo quy chế. Nếu bảng này mới đúng thì sửa lại quy chế ở trang Điểm và GPA.</span></p>`}
      ${settings().base && html`<${Check} checked=${drop} onChange=${setDrop}>Bỏ phần “Kết quả trước khi dùng app” (${settings().base.credits} tín chỉ, GPA ${num(settings().base.gpa4, 2)}), vì các môn đó đã nằm trong bảng này<//>`}
      ${groups.map((k) => { const rs = rows.filter((r) => r.key === k), all = rs.every((r) => r.on); return html`<section class="stack g8" key=${k ?? "x"}><div class="row wrap"><input type="checkbox" style="width:18px;height:18px" aria-label="Chọn cả nhóm" checked=${all} onChange=${(e) => setRows(rows.map((r) => (r.key === k ? { ...r, on: e.target.checked && r.why !== "Chưa có điểm" } : r)))} /><h3>${k != null ? semName(rs[0].sem) : "Chưa rõ học kỳ"}</h3><span class="sm mut">${rs.length} môn</span><span class="grow"></span><label class="row sm">Lưu vào <select class="in sm" style="width:auto;max-width:230px" onChange=${(e) => setTo({ ...to, [k]: e.target.value })}>${vague(k) && html`<option value="" selected=${!place(k)}>Chọn học kỳ</option>`}${!vague(k) && html`<option value="new" selected=${place(k) === "new"}>Học kỳ mới</option>`}${sems.map((s) => html`<option value=${s.id} selected=${place(k) === s.id}>${s.name}</option>`)}</select></label></div>
        <div class="scroll"><table class="rt"><thead><tr><th>Môn</th><th>Mã</th><th>TC</th><th>Hệ 10</th><th>Chữ</th><th>Không tính GPA</th></tr></thead><tbody>${rs.map((r) => html`<tr key=${r.id} style=${r.on ? "" : "opacity:.62"}><td class="full" style="min-width:230px"><span class="row"><input type="checkbox" style="width:18px;height:18px;flex:none" aria-label=${`Chọn ${r.name}`} checked=${r.on} onChange=${(e) => set(r.id, { on: e.target.checked })} /><input class="in sm" aria-label="Tên môn" value=${r.name} onInput=${(e) => set(r.id, { name: e.target.value })} /></span>${(r.why || r.unsure || odd(r)) && html`<span class=${cx("xs", r.unsure || odd(r) ? "warn" : "mut")} style="display:block;padding-left:26px">${[r.why, r.unsure && "AI đọc chưa chắc", odd(r)].filter(Boolean).join(". ")}</span>`}</td>
          <td data-l="Mã"><input class="in sm" style="width:96px" aria-label="Mã môn" value=${r.code} onInput=${(e) => set(r.id, { code: e.target.value })} /></td><td data-l="Tín chỉ"><input class=${cx("in sm")} style="width:58px" inputmode="decimal" placeholder="?" aria-label="Tín chỉ" value=${vn(r.credits)} onChange=${(e) => set(r.id, { credits: parseNum(e.target.value) })} /></td><td data-l="Hệ 10"><input class="in sm" style="width:64px" inputmode="decimal" placeholder="–" aria-label="Điểm hệ 10" value=${vn(r.s10)} onChange=${(e) => { const v = parseNum(e.target.value); set(r.id, { s10: v != null && v >= 0 && v <= 10 ? v : null }); }} /></td><td data-l="Điểm chữ" class="num">${r.letter || "–"}</td><td data-l="Không tính GPA"><input type="checkbox" style="width:18px;height:18px" aria-label="Không tính GPA" checked=${r.noGpa} onChange=${(e) => set(r.id, { noGpa: e.target.checked })} /></td></tr>`)}</tbody></table></div></section>`; })}`}
    ${err && html`<p class="bad sm" role="alert">${err}</p>`}</div>
    <footer>${rows ? html`<${Btn} onClick=${() => { setRows(null); setErr(""); }}>Đọc lại<//><${Btn} kind="pri" busy=${!!busy} disabled=${!on.length} onClick=${save}>${busy || `Lưu ${on.length} môn`}<//>` : html`${busy && html`<${Btn} onClick=${() => ctl.current.abort()}>Dừng<//>`}<${Btn} kind="pri" icon="scan-text" busy=${!!busy} disabled=${!files.length && !text.trim()} onClick=${run}>${busy || "Đọc bảng điểm"}<//>`}</footer></div><//>`;
}

// ---- Tệp lịch .ics ----
const KIND = [["class", "Học trên trường"], ["exam", "Lịch thi"], ["work", "Làm thêm"], ["personal", "Cá nhân"], ["busy", "Bận cố định"], ["busyflex", "Bận linh hoạt"]];
export function ImportIcs({ close }) {
  const [files, setFiles] = useState([]), [err, setErr] = useState(""), [rows, setRows] = useState(null), [busy, setBusy] = useState(false);
  const run = async (fs) => {
    setFiles(fs); setErr(""); if (!fs.length) return;
    try {
      const tx = (await Promise.all(fs.map((f) => f.text()))); if (!tx.some((t) => /BEGIN:VCALENDAR/i.test(t))) throw { message: "Tệp này không phải tệp lịch .ics." };
      const it = icsItems(tx.flatMap(parseIcs), { courses: courses(), tasks: tasks(), events: events(), today: today() }).map((x, i) => ({ ...x, id: "i" + i, ...(x.rule && !x.rule.to ? { rule: { ...x.rule, to: semester()?.end || addDays(today(), 180) } } : {}) }));
      if (!it.length) throw { message: "Tệp lịch không có mục nào. Khi xuất lịch, chọn khoảng thời gian dài hơn." };
      setRows(it);
    } catch (e) { setErr(e?.message || "Không đọc được tệp này."); }
  };
  const set = (id, x) => setRows(rows.map((r) => (r.id === id ? { ...r, ...x } : r))), on = rows?.filter((r) => r.on) || [], G = rows ? [["Hạn nộp mới", rows.filter((r) => r.group === "task" && !r.old)], ["Hạn đã đổi so với app", rows.filter((r) => r.group === "task" && r.old)], ["Lịch", rows.filter((r) => r.group === "event")]] : [], skip = rows?.filter((r) => r.group === "skip") || [];
  const save = async () => {
    setBusy(true); const undo = [], evs = [];
    try {
      for (const r of on) {
        if (r.old) { const old = get("tasks", r.old.id); if (!old) continue; patch("tasks", old.id, { due: r.date, dueTime: r.time, ics: r.uid || null }); undo.push(() => put("tasks", old)); }
        else if (r.group === "task") { const id = uid(); add("tasks", { id, title: r.title.trim() || "Việc không tên", desc: r.desc, type: r.type, courseId: r.courseId || "", due: r.date, dueTime: r.time, pri: 2, status: "todo", est: TASK_EST[r.type] ?? 90, docs: [], members: [], projectId: "", createdAt: Date.now(), doneAt: null, ics: r.uid || null, source: "ics" }); undo.push(() => del("tasks", id)); }
        else { const e = { id: uid(), kind: r.kind, title: r.title.trim() || "Lịch không tên", courseId: r.courseId || null, room: r.room, teacher: "", note: cut(r.desc, 300), start: r.start, end: r.end, wage: null, source: "ics", ics: r.uid || null, ...(r.rule && r.kind !== "exam" ? { rule: r.rule, skip: r.skipDates, moves: {} } : { date: r.date }) }; add("timetables", e); evs.push(e); undo.push(() => del("timetables", e.id)); }
      }
      const nt = on.filter((r) => r.group === "task" && !r.old).length, ch = on.filter((r) => r.old).length; logDecision("schedule", "Sinh viên nhập tệp lịch", `${nt} hạn mới, ${ch} hạn đổi, ${evs.length} lịch`);
      close(true); toast(["Đã lưu", [nt && `${nt} hạn nộp`, ch && `${ch} hạn đổi ngày`, evs.length && `${evs.length} lịch`].filter(Boolean).join(", ")].join(" "), { action: "Hoàn tác", run: () => undo.forEach((f) => f()), ms: 12000 });
      if (evs.length) { const ids = new Set(evs.map((e) => e.id)), its = agenda(today(), addDays(today(), 45)).filter((x) => ids.has(x.eid)), hit = active().filter((s) => s.status === "planned" && s.date >= today() && its.some((x) => overlap(x, s))); if (hit.length && (await ask({ title: `${hit.length} buổi tự học bị trùng giờ`, body: `Lịch vừa nhập đè lên ${hit.slice(0, 3).map((s) => `${titleOf(s)} (${relDay(s.date)} ${hm(s.start)})`).join("; ")}${hit.length > 3 ? "…" : ""}. Xem lịch mới cho các buổi này?`, ok: "Xem lịch mới" }))) openModal(BusyDialog, { ids: hit.map((s) => s.id) }); }
    } catch (e) { fail(e, "Chưa lưu hết"); setBusy(false); }
  };
  const cs = courses(), Sel = ({ r }) => html`<select class="in sm" style="width:auto;max-width:190px" aria-label="Môn" onChange=${(e) => set(r.id, { courseId: e.target.value })}><option value="">Không gắn môn</option>${cs.map((c) => html`<option value=${c.id} selected=${c.id === r.courseId}>${c.name}</option>`)}</select>`;
  const when = (r) => (r.rule ? `${r.rule.days.map((d) => DOW_S[d]).join(", ")} ${r.start}–${r.end}, từ ${dm(r.rule.from)}${r.rule.to ? ` đến ${dm(r.rule.to)}` : ""}${r.rule.every > 1 ? `, ${r.rule.every} tuần một lần` : ""}` : r.group === "task" ? `${dmy(r.date)} ${r.time}` : `${dmy(r.date)}, ${r.start}–${r.end}`);
  return html`<${Dialog} title="Nhập từ tệp lịch .ics" close=${() => close()} size=${rows ? "wide" : ""}><div class="body"><div class="mid stack">
    ${!rows ? html`<${Drop} files=${files} set=${run} accept=".ics,text/calendar" icon="calendar-plus" title="Chọn tệp .ics" sub="Đọc ngay trên máy, không dùng AI." /><div class="stack g4 sm ink2"><b class="ink">Lấy tệp từ BKeL hoặc trang Moodle khác</b><ol style="list-style:decimal;padding-left:20px" class="stack g4"><li>Mở mục Lịch, tìm nút xuất lịch (Export calendar), thường ở cuối trang.</li><li>Chọn tất cả sự kiện, khoảng thời gian dài nhất.</li><li>Bấm Xuất (Export), rồi chọn tệp vừa tải ở đây.</li></ol><p>Trường có thể tắt chức năng này. Tệp .ics từ Google, Apple hoặc Outlook Calendar cũng đọc được.</p></div>`
    : html`${!on.length && !G.some((g) => g[1].length) && html`<p>Không có gì mới. Mọi mục trong tệp đã có trong app hoặc không phải hạn nộp.</p>`}${G.filter((g) => g[1].length).map(([t, x]) => html`<section class="stack g8" key=${t}><h3>${t} (${x.length})</h3><ul class="lst">${x.map((r) => html`<li key=${r.id} style=${cx("flex-wrap:wrap;gap:8px;", !r.on && "opacity:.62")}><input type="checkbox" style="width:18px;height:18px;flex:none" aria-label=${`Chọn ${r.title}`} checked=${r.on} onChange=${(e) => set(r.id, { on: e.target.checked })} /><div class="tt" style="flex-basis:230px"><input class="in sm" aria-label="Tên" value=${r.title} disabled=${!!r.old} onInput=${(e) => set(r.id, { title: e.target.value })} /><span class="sm ink2 num" style="padding-top:3px">${r.old ? html`<s class="mut">${dmy(r.old.due)} ${r.old.time}</s> đổi thành <b>${when(r)}</b>` : when(r)}${r.why && !r.old ? html` <span class="mut">(${r.why})</span>` : ""}</span></div>${!r.old && html`<${Sel} r=${r} /><select class="in sm" style="width:auto" aria-label="Loại" onChange=${(e) => set(r.id, r.group === "task" ? { type: e.target.value } : { kind: e.target.value })}>${(r.group === "task" ? Object.entries(TASK) : KIND).map(([k, l]) => html`<option value=${k} selected=${k === (r.group === "task" ? r.type : r.kind)}>${l}</option>`)}</select>`}</li>`)}</ul></section>`)}
      ${skip.length > 0 && html`<details><summary class="sm ink2" style="cursor:pointer">Bỏ qua ${skip.length} mục</summary><ul class="stack g4 sm" style="padding-top:8px">${skip.map((r) => html`<li><b>${r.title}</b> <span class="mut">${r.why}</span></li>`)}</ul></details>`}`}
    ${err && html`<p class="bad sm" role="alert">${err}</p>`}</div>
    <footer>${rows ? html`<${Btn} onClick=${() => { setRows(null); setFiles([]); }}>Chọn tệp khác<//><${Btn} kind="pri" busy=${busy} disabled=${!on.length} onClick=${save}>Lưu ${on.length} mục<//>` : html`<${Btn} onClick=${() => close()}>Hủy<//>`}</footer></div><//>`;
}
