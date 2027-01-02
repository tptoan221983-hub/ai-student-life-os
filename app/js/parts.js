// Mảnh giao diện gắn với nghiệp vụ, dùng lại ở nhiều trang.
import { html, Icon, Chip, cx, go, openModal, Btn, Input, Select, Form, useForm, useState, toast, fail, Check, Area } from "./ui.js";
import { course, tone, titleOf, scriptOf, session, setSession, docInfo, courses, courseOpts, courseOver, lateFor, midOf, TASK, STATUS, put, del, list, setTopic, logStudy, logs, dropLog, progress, profile, maps, sessions, semester, semesters, saveProfile, examList, proposeReview, moveSessions, dropSessions, scheme, settings, chapters, agenda, spare, detailOf, workSessions, sortSems, longTerm, midInfo, saveMid } from "./data.js";
import { BusyDialog } from "./flex.js";
import { logDecision } from "./agents.js";
import { get, mutate, patch, fresh, store } from "./store.js";
import { hm, dayName, relDay, leftText, toMin, today, nowMin, uid, parseNum, vn, num, diffDays, cut, dm, dmy, clamp, dur } from "./util.js";
import { ask } from "./ui.js";
import { LEVELS, TASK_EST, workLeft, scopeOf } from "./logic/planner.js";

export const CourseChip = ({ id }) => { const c = course(id); return c ? html`<${Chip} tone=${tone(c)}><span class="cut">${c.name}</span><//>` : null; };
export const Src = ({ s, long }) => { const d = docInfo(s.d); if (!d) return html`<span class="src soft">Tài liệu đã xóa</span>`; return html`<button type="button" class=${cx("src", s.soft && "soft")} title=${s.whole ? "Mở tài liệu" : s.soft ? "Chưa khớp nguyên văn với trang này, hãy kiểm tra lại" : "Mở đúng trang"} onClick=${(e) => { e.preventDefault(); e.stopPropagation(); go(`doc-${s.d}-${s.p}`); }}><${Icon} n="file-text" c="s" /><span class="cut">${s.whole ? d.name : html`${long === false ? "" : d.name + ", "}${d.unit} ${s.p}${s.to && s.to !== s.p ? "–" + s.to : ""}`}</span></button>`; };
// Bấm vào nguồn trong nội dung do AI viết.
export const srcClick = (e) => { const b = e.target.closest?.("button.src[data-d]"); if (b) go(`doc-${b.dataset.d}-${b.dataset.p}`); };

const BK = { review: ["history", "t-lilac"], learn: ["book-open", "t-blue"], practice: ["pencil", "t-peach"], quiz: ["circle-check", "t-mint"], break: ["coffee", "t-gray"] };
export function Script({ s, live }) {
  const k = scriptOf(s), m = nowMin(), on = live && s.date === today();
  return html`<ol class="script">${k.blocks.map((b) => html`<li class=${cx(on && m >= b.a && m < b.b && "now", on && m >= b.b && "past")}><time>${hm(b.a)}</time><span class="rail"><b class=${BK[b.k][1]}><${Icon} n=${BK[b.k][0]} /></b></span><div class="bd"><p>${b.t}</p>${b.d && html`<p class="sm ink2">${b.d}</p>`}${b.src?.length > 0 && html`<div class="srcs">${b.src.map((x) => html`<${Src} s=${x} />`)}</div>`}</div></li>`)}</ol>${k.gaps.map((g) => html`<p class="sm warn row top" style="margin-top:12px"><${Icon} n="triangle-alert" c="s" />${g}</p>`)}`;
}
// full: kèm chương, bài tập và phần ôn lại, dùng ở kế hoạch tuần.
export const SesCard = ({ s, showDate, full }) => { const c = course(s.courseId), no = spare(s), st = no ? `Không cần nữa: ${no}` : s.status === "missed" || (s.status === "planned" && (s.date < today() || (s.date === today() && s.end < nowMin()))) ? "Bỏ lỡ" : "", d = full && detailOf(s); return html`<a class=${cx("sc", `t-${c ? tone(c) : "gray"}`, (s.status === "done" || no) && "done")} href=${`#session-${s.id}`}><span class="row sp g4"><span class="num" style="white-space:nowrap">${showDate ? relDay(s.date) + " " : ""}${hm(s.start)}–${hm(s.end)}</span>${s.status === "done" && html`<${Icon} n="check" c="s" /><span class="sr">Đã xong</span>`}</span><b>${titleOf(s)}</b><span>${c?.name || "Việc riêng"}</span>${d && html`<span class="xs">${d}</span>`}${st && html`<span class="b">${st}</span>`}</a>`; };

const doing = new Set();
// hold: nơi gọi tự báo và tự hỏi tiếp, không hiện gì ở đây. Trả về { undo, last }, last là việc vừa hết buổi đã xếp.
export async function finishSession(s, opt) { if (doing.has(s.id) || session(s.id)?.status === "done") return null; doing.add(s.id); try { return await finish(s, opt); } finally { doing.delete(s.id); } }
async function finish(s, { minutes, quiet, hold } = {}) {
  await setSession(s.id, { status: "done", doneAt: Date.now(), actual: minutes ?? s.end - s.start }); const back = [];
  const mt = maps().topics, last = (id) => !sessions().some((x) => x.id !== s.id && x.status === "planned" && x.kind === "learn" && x.topicIds?.includes(id));
  if (s.kind === "learn") for (const id of s.topicIds) { const h = mt.get(id)?.h; if (!h) continue; const o = progress(h.courseId).t?.[id] || {}; await setTopic(h.courseId, id, (p) => ({ ...p, st: last(id) ? 2 : Math.max(1, p.st || 0), m: p.m ?? 60, last: today() })); back.push(() => setTopic(h.courseId, id, ({ st: _s, m: _m, last: _l, ...p }) => ({ ...p, ...(o.st != null ? { st: o.st } : {}), ...(o.m != null ? { m: o.m } : {}), ...(o.last ? { last: o.last } : {}) }))); }
  // Buổi làm bài: trừ vào giờ còn lại của việc, để lần lập lại kế hoạch sau không xếp lại từ đầu.
  const k = s.kind === "task" && get("tasks", s.taskId), min = minutes ?? s.end - s.start;
  if (k) { await mutate("tasks", k.id, (d) => (d ? { ...d, spent: (d.spent || 0) + min, status: d.status === "todo" ? "doing" : d.status } : undefined)); back.push(() => mutate("tasks", k.id, (d) => (d ? { ...d, spent: Math.max(0, (d.spent || 0) - min), status: d.status === "doing" ? k.status : d.status } : undefined))); }
  // Phần đồng hồ đã ghi cho chính buổi này thì không cộng lần nữa.
  const more = min - logs().filter((l) => l.sessionId === s.id).reduce((a, l) => a + l.min, 0); if ((minutes == null || hold) && more > 0) { const lid = uid(), w = logStudy({ id: lid, min: more, courseId: s.courseId, sessionId: s.id, topicId: s.topicIds?.[0] || null, kind: "manual" }); back.push(() => dropLog(lid)); if (hold) await w; }
  const undo = () => Promise.all([setSession(s.id, { status: s.status === "done" ? "planned" : s.status, doneAt: null, actual: null }), ...back.map((f) => f())]), ended = k && k.status !== "done" && !sessions().some((x) => x.id !== s.id && x.taskId === k.id && ["planned", "waiting"].includes(x.status)) ? k.id : null;
  if (!quiet && !hold) toast("Đã ghi nhận buổi học", { action: "Hoàn tác", run: undo }); if (ended && !hold) askDone(ended);
  return { undo, last: ended };
}
// Buổi cuối cùng đã xếp cho một việc: hỏi việc xong hẳn chưa, chưa thì đề nghị xếp thêm giờ.
async function askDone(id) {
  const k = get("tasks", id); if (!k) return;
  if (await ask({ title: "Việc này xong hẳn chưa?", body: `Đây là buổi cuối đã xếp cho “${cut(k.title, 80)}”.`, ok: "Đã xong", no: "Chưa xong" })) { await patch("tasks", id, { status: "done", doneAt: Date.now() }); toast("Đã đánh dấu hoàn thành", { action: "Hoàn tác", run: () => patch("tasks", id, { status: k.status, doneAt: null }) }); return; }
  const more = async () => { const x = get("tasks", id); if (!x) return; if (workLeft(x) < 30) await patch("tasks", id, { est: (x.spent || 0) + 60 }); openModal(BusyDialog, { fresh: workSessions(get("tasks", id)) }); };
  if (k.due && (k.due > today() || (k.due === today() && toMin(k.dueTime || "23:59") - nowMin() >= 45))) toast("Việc này chưa còn buổi nào trong lịch.", { action: "Xếp thêm giờ", run: more, ms: 10000 });
}

// Đề xuất một buổi ôn vào khung trống gần nhất; chỉ thêm khi sinh viên đồng ý.
export async function offerReview(courseId, topicIds) {
  const T = maps().topics, ids = topicIds.filter((t) => T.has(t)), s = ids.length && proposeReview(courseId, ids, ids.length > 1 ? 45 : 30);
  if (!s) { const c = course(courseId), done = c && (courseOver(c) || (c.examDate === today() && "môn thi hôm nay")); return done ? toast(`${done[0].toUpperCase() + done.slice(1)}, nên không xếp thêm buổi ôn.`) : toast("Không còn khung trống trước ngày thi. Thêm khung giờ rảnh ở Lập lại kế hoạch.", { err: true }); }
  if (!(await ask({ title: "Thêm buổi ôn?", body: `${dayName(s.date)}, ${hm(s.start)}–${hm(s.end)}: ôn lại ${ids.map((t) => T.get(t).t.title).join("; ")}.`, ok: "Thêm vào kế hoạch" }))) return;
  try { await moveSessions([s]); logDecision("planner", "Thêm buổi ôn phần yếu", `${dayName(s.date)} ${hm(s.start)}`); toast("Đã thêm buổi ôn", { action: "Xem", run: () => go("plan") }); } catch (e) { fail(e, "Chưa thêm được buổi ôn"); }
}

// Thêm một buổi tự học bằng tay, đổi giờ hoặc bỏ một buổi. Buổi tự xếp được giữ nguyên khi lập lại kế hoạch.
export function SessionForm({ close, s = null, date, start, end, courseId, topicId }) {
  const cs = courses().filter((c) => !courseOver(c)), [f, up, b] = useForm({ courseId: courseId || cs[0]?.id || "", what: topicId ? "t:" + topicId : "", date: s ? (s.date < today() ? today() : s.date) : date || today(), start: hm(s?.start ?? start ?? 1140), end: hm(s?.end ?? end ?? 1200) }), [err, setErr] = useState(""), hs = chapters(f.courseId).filter((h) => h.topics.length);
  const save = async () => {
    const a = toMin(f.start), z = toMin(f.end); if (!f.date) return setErr("Chọn ngày."); if (z - a < 15) return setErr("Giờ kết thúc phải sau giờ bắt đầu ít nhất 15 phút."); if (f.date < today()) return setErr("Ngày này đã qua. Chọn hôm nay hoặc một ngày sắp tới.");
    let x = s; if (!s) { const [k, id] = f.what.split(":"); if (!id) return setErr("Chọn nội dung sẽ học."); const pr = progress(f.courseId).t || {}; x = { id: uid(), courseId: f.courseId, rev: [], ...(k === "c" ? { kind: "review", chapterIds: [id], topicIds: [] } : { kind: "learn", chapterId: maps().topics.get(id)?.h.id || null, topicIds: [id], ...(pr[id]?.st === 2 ? { again: true } : {}) }) }; }
    const lt = lateFor({ ...x, own: true, status: "planned", date: f.date, start: a, end: z }); if (lt && !(await ask({ title: "Buổi này nằm sau hạn", body: `Buổi học kết thúc sau ${lt}. Vẫn lưu?`, ok: "Vẫn lưu" }))) return;
    const hit = agenda(f.date, f.date).find((o) => o.sid !== x.id && o.kind !== "busyflex" && o.start < z && a < o.end && !(o.s && (o.s.status !== "planned" || spare(o.s))));
    if (hit && !(await ask({ title: "Trùng giờ", body: `Giờ này trùng với “${hit.title}” (${hm(hit.start)}–${hm(hit.end)}). Vẫn lưu?`, ok: "Vẫn lưu" }))) return;
    close(true); try { await moveSessions([{ ...x, date: f.date, start: a, end: z, status: "planned", own: true, ...(s ? { moved: (s.moved || 0) + 1 } : {}) }]); toast(s ? "Đã đổi giờ buổi học" : "Đã thêm buổi tự học", s ? { action: "Hoàn tác", run: () => moveSessions([s]) } : { action: "Mở", run: () => go(`session-${x.id}`) }); } catch (e) { fail(e, "Chưa lưu được buổi học"); }
  };
  const drop = async () => { if (!(await ask({ title: "Bỏ buổi học này?", body: `“${titleOf(s)}” sẽ ra khỏi lịch. Nội dung chưa học vẫn còn trong môn, lần lập lại kế hoạch sau sẽ xếp lại.`, ok: "Bỏ buổi này", danger: true }))) return; close("gone"); try { await dropSessions([s.id]); toast("Đã bỏ buổi học", { action: "Hoàn tác", run: () => moveSessions([s]) }); } catch (e) { fail(e, "Chưa bỏ được buổi học"); } };
  return html`<${Form} size="slim" title=${s ? "Đổi giờ buổi học" : "Thêm buổi tự học"} close=${close} err=${err} onOk=${save} disabled=${!s && !hs.length} left=${s && html`<${Btn} kind="dan" icon="trash-2" onClick=${drop}>Bỏ buổi này<//>`}>
    ${s ? html`<p class="b">${titleOf(s)}</p>` : html`<${Select} label="Môn học" value=${f.courseId} onChange=${(v) => { up("courseId", v); up("what", ""); }} options=${cs.map((c) => [c.id, c.name])} />${hs.length ? html`<div class="field"><label for="ses-what">Nội dung</label><select id="ses-what" class="in" onChange=${(e) => up("what", e.target.value)}><option value="">Chọn chủ đề hoặc chương</option>${hs.map((h) => html`<optgroup label=${`Chương ${h.no}: ${h.title}`}><option value=${"c:" + h.id} selected=${f.what === "c:" + h.id}>Ôn cả chương ${h.no}</option>${h.topics.map((t) => html`<option value=${"t:" + t.id} selected=${f.what === "t:" + t.id}>${t.title}</option>`)}</optgroup>`)}</select></div>` : html`<p class="sm warn">Môn này chưa có chủ đề. Tải tài liệu để AI đọc, hoặc gõ tay chủ đề trong trang môn học.</p>`}`}
    <${Input} label="Ngày" type="date" min=${today()} ...${b("date")} /><div class="grid2"><${Input} label="Bắt đầu" type="time" ...${b("start")} /><${Input} label="Kết thúc" type="time" ...${b("end")} /></div><p class="sm mut">Buổi bạn tự xếp được giữ nguyên khi lập lại kế hoạch.</p><//>`;
}

// ---- Việc ----
// Việc mới có hạn mà đang có kế hoạch: đề nghị tìm giờ làm ngay.
export const offerWork = (k) => { if (settings().planId && midOf(k.id)?.date > today() && k.status !== "done") return { action: "Xem kế hoạch", run: () => go("plan") }; const go_ = settings().planId && k.status !== "done" && k.due && (k.due > today() || (k.due === today() && toMin(k.dueTime || "23:59") - nowMin() >= 45)) && !midOf(k.id) && !sessions().some((s) => s.taskId === k.id && ["planned", "waiting"].includes(s.status)); return go_ && workSessions(k).length ? { action: "Xếp giờ làm", run: () => openModal(BusyDialog, { fresh: workSessions(k) }) } : null; };
// Ghi kỳ thi cuối kỳ như một việc thì kế hoạch không thấy: hỏi có đặt làm ngày thi của môn không.
async function askFinal(d) {
  const c = d.type === "final" && d.due && d.status !== "done" ? course(d.courseId) : null; if (!c || c.examDate === d.due) return;
  if (await ask({ title: "Đặt làm ngày thi cuối kỳ của môn?", body: `${c.name} ${c.examDate ? `đang ghi ngày thi ${dm(c.examDate)}` : "chưa có ngày thi"}. Kế hoạch ôn thi tính lùi từ ngày thi của môn, không tính từ danh sách việc.`, ok: `Đặt ngày thi ${dm(d.due)}`, no: "Để nguyên" })) { await patch("courses", c.id, { examDate: d.due, ...(d.dueTime && d.dueTime !== "23:59" ? { examTime: d.dueTime } : {}) }); toast("Đã lưu ngày thi của môn", { action: "Hoàn tác", run: () => patch("courses", c.id, { examDate: c.examDate || "", examTime: c.examTime || "" }) }); }
}
export const ringText = (m) => (m ? `Trước ${m % 1440 ? dur(m) : `${m / 1440} ngày`}` : "Đúng giờ hạn");
export function TaskForm({ close, task = {}, draft }) {
  const [f, up, b] = useForm({ title: "", desc: "", type: "hw", courseId: "", due: "", dueTime: "23:59", pri: 2, status: "todo", est: TASK_EST[draft?.type] ?? 90, docs: [], members: [], projectId: "", ...task, ...(draft || {}) });
  const [err, setErr] = useState({}), docs = list("documents").filter((d) => !f.courseId || d.courseId === f.courseId), group = ["group", "big", "report", "talk"].includes(f.type), pr = list("projects"), test = ["quiz", "midterm", "final"].includes(f.type), ofMid = f.type === "midterm" && chapters(f.courseId).some((h) => h.topics.length);
  const save = async () => { const e = {}; if (!f.title.trim()) e.title = "Nhập tên việc."; if (f.due && !/^\d{4}-/.test(f.due)) e.due = "Ngày chưa đúng."; setErr(e); if (Object.keys(e).length) return; const d = { ...f, title: f.title.trim(), pri: +f.pri, est: Math.min(6000, Math.max(0, parseNum(f.est) ?? 60)), createdAt: f.createdAt || Date.now(), doneAt: f.status === "done" ? f.doneAt || Date.now() : null }; if (d.type === "midterm") d.chapterIds = (f.chapterIds || []).filter((id) => maps().chapters.get(id)?.courseId === d.courseId); close(true); try { const id = await put("tasks", d); toast(task.id ? "Đã lưu việc" : "Đã thêm việc", offerWork({ ...d, id }) || {}); await askFinal(d); } catch (x) { fail(x, "Chưa lưu được việc"); } };
  return html`<${Form} title=${task.id ? "Sửa việc" : "Thêm việc"} close=${close} onOk=${save} left=${task.id && html`<${Btn} kind="dan" icon="trash-2" onClick=${async () => { if (await ask({ title: "Xóa việc này?", body: `“${task.title}” sẽ bị xóa hẳn, kể cả deadline.`, ok: "Xóa", danger: true })) { close(); del("tasks", task.id); toast("Đã xóa việc", { action: "Hoàn tác", run: () => put("tasks", task) }); } }}>Xóa<//>`}>
    <${Input} label="Tên việc" ...${b("title")} err=${err.title} autofocus=${!task.id} />
    <div class="grid2"><${Select} label="Loại" value=${f.type} onChange=${(v) => { if (+f.est === TASK_EST[f.type]) up("est", TASK_EST[v]); up("type", v); }} options=${Object.entries(TASK)} /><${Select} label="Môn học" ...${b("courseId")} options=${courseOpts("Không thuộc môn nào", f.courseId)} />
    <${Input} label="Hạn nộp" type="date" ...${b("due")} err=${err.due} hint=${f.due ? "" : "Để trống nếu chưa có hạn chính thức."} /><${Input} label="Giờ" type="time" ...${b("dueTime")} />
    <${Select} label="Ưu tiên" ...${b("pri")} options=${[[3, "Cao"], [2, "Vừa"], [1, "Thấp"]]} /><${Select} label="Trạng thái" ...${b("status")} options=${Object.entries(STATUS)} />
    ${ofMid ? "" : html`<${Input} label=${test ? "Thời gian ôn (phút)" : "Ước lượng (phút)"} type="number" min="0" step="15" ...${b("est")} hint=${test ? "Kế hoạch xếp đủ số phút này trước ngày thi." : "Dùng để xếp giờ làm vào kế hoạch."} />`}${pr.length > 0 && html`<${Select} label="Dự án nhóm" ...${b("projectId")} options=${[["", "Không"], ...pr.map((p) => [p.id, p.name])]} />`}</div>
    ${f.due && html`<${Select} label="Nhắc riêng" value=${f.ring ?? ""} onChange=${(v) => up("ring", v === "" ? null : +v)} options=${[["", "Theo cài đặt thông báo chung"], ...[...new Set([0, 10, 30, 60, 120, 1440, ...(f.ring != null ? [+f.ring] : [])])].sort((x, y) => x - y).map((m) => [m, ringText(m)])]} />`}
    ${ofMid && html`<${ExamScope} cid=${f.courseId} value=${f.chapterIds || []} onChange=${(v) => up("chapterIds", v)} />`}<${Area} label="Mô tả" ...${b("desc")} />
    ${group && html`<${Input} label="Thành viên phụ trách" value=${(f.members || []).join(", ")} onInput=${(v) => up("members", v.split(",").map((x) => x.trimStart()))} hint="Ngăn cách bằng dấu phẩy, ví dụ: Lan làm slide, Minh làm số liệu." />`}
    ${docs.length > 0 && html`<div class="field"><span class="lab">Tài liệu đính kèm</span><div class="stack g4" style="max-height:150px;overflow:auto">${docs.slice(0, 40).map((d) => html`<${Check} checked=${f.docs.includes(d.id)} onChange=${(v) => up("docs", v ? [...f.docs, d.id] : f.docs.filter((x) => x !== d.id))}>${d.name}<//>`)}</div></div>`}
  <//>`;
}
export const TaskRow = ({ t }) => { const over = t.due && diffDays(t.due, today()) >= 0 && (t.due < today() || toMin(t.dueTime || "23:59") < nowMin()); return html`<li><button class=${cx("st", t.status === "done" && "s2", t.status === "doing" && "s1")} aria-label=${t.status === "done" ? "Đánh dấu chưa xong" : "Đánh dấu hoàn thành"} onClick=${() => { const was = t.status; put("tasks", { ...t, status: was === "done" ? "todo" : "done", doneAt: was === "done" ? null : Date.now() }); toast(was === "done" ? "Đã mở lại việc" : "Đã hoàn thành", { action: "Hoàn tác", run: () => put("tasks", t) }); }}>${t.status === "done" && html`<${Icon} n="check" c="s" />`}</button><div class="tt"><button class="link cut" onClick=${() => openModal(TaskForm, { task: t })}>${t.title}</button><span class="sm mut cut">${[TASK[t.type], course(t.courseId)?.name].filter(Boolean).join(", ")}</span></div>${t.due ? html`<span class=${cx("sm num", over && t.status !== "done" ? "bad b" : "ink2")} style="text-align:right">${relDay(t.due)}<br /><span class="xs">${t.status === "done" ? "đã xong" : leftText(t.due, toMin(t.dueTime || "23:59"))}</span></span>` : html`<span class="sm mut">Chưa có hạn</span>`}</li>`; };

// ---- Môn học ----
// Giờ thi trước 6 giờ sáng gần như chắc là gõ thiếu "chiều": nhắc, không tự sửa.
const early = (t) => (t && t < "06:00" ? `Đang ghi ${t} sáng. Buổi chiều thì gõ ${hm(toMin(t) + 720)}.` : "");
function ExamBox({ title, k, f, b, err, children }) {
  return html`<fieldset class="fs"><legend>${title}</legend><div class="exam4"><${Input} label="Ngày thi" type="date" ...${b(k + "Date")} err=${err[k + "Date"]} /><${Input} label="Giờ thi" type="time" ...${b(k + "Time")} /><${Input} label="Phòng thi" ...${b(k + "Room")} /><${Input} label="Số phút" type="number" min="15" step="5" ...${b(k + "Minutes")} /></div>${early(f[k + "Time"]) ? html`<p class="sm warn">${early(f[k + "Time"])}</p>` : f[k + "Date"] && !f[k + "Time"] ? html`<p class="sm mut">Chưa có giờ thi thì để trống, lịch sẽ ghi là chưa có giờ.</p>` : ""}${children}</fieldset>`;
}
export function CourseForm({ close, c = {}, sem }) {
  const [mid] = useState(() => midInfo(c.id));
  const [f, up, b] = useForm({ midDate: mid.date, midTime: mid.time, midRoom: mid.room, midMinutes: mid.minutes, midCh: mid.ch, name: "", code: "", credits: 3, teacher: "", semesterId: sem || semester()?.id || "", difficulty: 3, level: 3, examDate: "", examTime: "", examRoom: "", examMinutes: 90, status: "active", noGpa: false, color: list("courses").length % 8, ...c, targetScore: vn(c.targetScore), passMin: vn(c.passMin) });
  const [err, setErr] = useState({});
  const save = async () => { const e = {}; if (!f.name.trim()) e.name = "Nhập tên môn."; if (!(parseNum(f.credits) >= 0 && parseNum(f.credits) <= 30)) e.credits = "Từ 0 đến 30."; const ts = parseNum(f.targetScore); if (f.targetScore !== "" && f.targetScore != null && !(ts >= 0 && ts <= 10)) e.targetScore = "Từ 0 đến 10."; const pm = parseNum(f.passMin); if (f.passMin !== "" && f.passMin != null && !(pm > 0 && pm <= 10)) e.passMin = "Lớn hơn 0, tối đa 10."; if (f.midDate && f.examDate && f.midDate >= f.examDate) e.midDate = "Phải trước ngày thi cuối kỳ."; setErr(e); if (Object.keys(e).length) return; const id = c.id || uid(), { midDate, midTime, midRoom, midMinutes, midCh, ...own } = f, long = (x, d) => clamp(Math.round(parseNum(x) || d), 15, 600); close(id); try { await put("courses", { createdAt: Date.now(), comps: [], ...own, id, name: f.name.trim(), credits: parseNum(f.credits), crGuess: false, difficulty: +f.difficulty, level: +f.level, targetScore: ts, passMin: pm, examMinutes: long(f.examMinutes, 90), color: +f.color }); const back = await saveMid({ id, name: f.name.trim() }, { date: midDate, time: midTime, room: midRoom.trim(), minutes: long(midMinutes, 60), ch: midCh.filter((h) => maps().chapters.get(h)?.courseId === id) }, mid, c.name); toast(back ? "Đã lưu môn học, đã gỡ lịch thi giữa kỳ" : "Đã lưu môn học", back ? { action: "Hoàn tác", run: back } : {}); } catch (x) { fail(x, "Chưa lưu được môn"); } };
  return html`<${Form} title=${c.id ? "Sửa môn học" : "Thêm môn học"} close=${close} onOk=${save}>
    <${Input} label="Tên môn" ...${b("name")} err=${err.name} placeholder="Đại số tuyến tính" />
    <div class="grid3"><${Input} label="Mã môn" ...${b("code")} /><${Input} label="Số tín chỉ" type="number" min="0" max="20" step="0.5" ...${b("credits")} err=${err.credits} hint=${f.crGuess ? "Số tạm, sửa theo đề cương." : ""} /><${Select} label="Học kỳ" ...${b("semesterId")} options=${semesters().map((s) => [s.id, s.name])} /></div>
    <div class="grid2"><${Select} label="Nền tảng hiện tại của bạn" ...${b("level")} options=${LEVELS.slice(1).map((x, i) => [i + 1, x])} hint="Càng yếu, kế hoạch càng dành nhiều giờ và bài giảng càng từ gốc." /><${Select} label="Độ khó của môn" ...${b("difficulty")} options=${[[1, "Rất dễ"], [2, "Dễ"], [3, "Vừa"], [4, "Khó"], [5, "Rất khó"]]} /></div>
    <${ExamBox} title="Thi giữa kỳ" k="mid" f=${f} b=${b} err=${err}>${f.midDate && chapters(c.id).some((h) => h.topics.length) && html`<${ExamScope} cid=${c.id} label="Phạm vi thi giữa kỳ" value=${f.midCh} onChange=${(v) => up("midCh", v)} />`}<//>
    <${ExamBox} title="Thi cuối kỳ" k="exam" f=${f} b=${b} err=${err} />
    <div class="grid2"><${Input} label="Điểm mục tiêu (hệ 10)" inputmode="decimal" ...${b("targetScore")} err=${err.targetScore} /><${Input} label="Điểm qua môn (hệ 10)" inputmode="decimal" placeholder=${scheme() ? num(scheme().passMin) : ""} ...${b("passMin")} err=${err.passMin} hint="Để trống thì theo quy chế. Học phần tốt nghiệp thường cao hơn." /><${Input} label="Giảng viên" ...${b("teacher")} /><${Select} label="Trạng thái" ...${b("status")} options=${[["active", "Đang học"], ["done", "Đã học xong"], ["withdrawn", "Đã rút môn"]]} hint=${f.status === "withdrawn" ? "Lịch lớp, việc và buổi học của môn sẽ ẩn và không nhắc nữa. Không xóa gì, đổi lại trạng thái là hiện lại." : ""} /></div>
    <${Check} checked=${f.noGpa} onChange=${(v) => up("noGpa", v)}>Không tính vào GPA (thể chất, quốc phòng…)<//>
  <//>`;
}
// ---- Xóa môn: thứ gì do môn sinh ra thì xóa theo; tài liệu gốc và việc có hạn thì giữ lại, chỉ gỡ khỏi môn ----
const OF_COURSE = ["course_topics", "flashcards", "notes", "timetables", "exams", "exam_attempts"], ofCourse = (n, id) => list(n).filter((x) => x.courseId === id);
const readAll = () => Promise.all([...OF_COURSE, "documents", "tasks", "study_sessions"].map(fresh));
// Môn đã có gì gắn vào chưa: true là chưa có gì, xóa nhầm vẫn lấy lại được trọn vẹn; null là chưa đọc được kho nên chưa biết.
export async function courseEmpty(id) { const ok = await Promise.race([readAll().then(() => true), new Promise((r) => setTimeout(r, 5000))]); return ok ? ![...OF_COURSE, "documents", "tasks"].some((n) => ofCourse(n, id).length) && !sessions().some((s) => s.courseId === id) : null; }
export async function dropCourse(c, leave) {
  if (!(await ask({ title: `Xóa môn ${c.name}?`, body: "Cấu trúc kiến thức, tiến độ, flashcard, ghi chú, đề luyện, buổi học và điểm của môn này sẽ mất. Tài liệu gốc và các việc có hạn vẫn giữ.", ok: "Xóa môn", danger: true, typed: "XÓA" }))) return;
  await readAll(); const ex = ofCourse("exams", c.id), ss = sessions().filter((x) => x.courseId === c.id), tp = chapters(c.id).flatMap((h) => h.topics.map((t) => t.id)); leave?.();
  const all = await Promise.allSettled([
    ...["courses", "course_syllabi", "learning_progress", "ai_memory", "attendance"].map((n) => del(n, c.id)), ...OF_COURSE.flatMap((n) => ofCourse(n, c.id).map((x) => del(n, x.id))),
    ...ex.flatMap((x) => [store("questions", x.id, null), del("group_results", x.id)]), store("chats", c.id, null), store("lessons", `${c.id}-_sheet`, null), ...tp.flatMap((t) => [store("lessons", `${c.id}-${t}`, null), store("chats", `${c.id}-${t}`, null)]),
    ...ofCourse("tasks", c.id).map((x) => patch("tasks", x.id, { courseId: "" })), ...ofCourse("documents", c.id).map((d) => patch("documents", d.id, { courseId: null, analyzed: null })),
  ]);
  await dropSessions(ss.map((x) => x.id)); if (all.some((x) => x.status === "rejected")) toast("Đã xóa môn, nhưng còn vài mục chưa xóa được. App sẽ thử lại khi có mạng.", { err: true }); else toast("Đã xóa môn học");
}
// Học kỳ xếp theo ngày bắt đầu hoặc theo tên, nên thêm học kỳ cũ sau cũng đúng thứ tự khi tính GPA.
// Học kỳ đã lưu với ngày nhập nhầm: chỉ ra để sinh viên sửa, app không tự đổi.
export const TermCheck = ({ s }) => longTerm(s) && html`<div class="banner" role="status"><${Icon} n="triangle-alert" /><span class="grow"><b>${s.name} đang ghi từ ${dmy(s.start)} đến ${dmy(s.end)}.</b> Dài hơn một năm, có thể ngày đã nhập nhầm. Lịch học lặp sẽ kéo tới ngày kết thúc này.</span><${Btn} sm kind="pri" onClick=${() => openModal(SemesterForm, { s })}>Sửa ngày<//></div>`;
export function SemesterForm({ close, s = {} }) {
  const [f, , b] = useForm({ name: "", start: "", end: "", ...s }), [err, setErr] = useState(""), [pick, setPick] = useState(null), cur = semester(), t = today(), live = (x) => !!x?.start && x.start <= t && (!x.end || x.end >= t);
  const now = pick ?? (!s.id && (!cur || (live(f) && !live(cur)))); // chỉ chọn sẵn khi đây là học kỳ đầu tiên, hoặc học kỳ duy nhất đang diễn ra
  const remove = async () => {
    const n = list("courses").filter((c) => c.semesterId === s.id).length, d = list("documents").filter((x) => x.semesterId === s.id).length; if (n) return setErr(`Học kỳ này còn ${n} môn. Chuyển các môn sang học kỳ khác hoặc xóa môn trước.`);
    if (!(await ask({ title: "Xóa học kỳ?", body: `“${s.name}” sẽ bị xóa.${d ? ` ${d} tài liệu thuộc học kỳ này vẫn giữ, chuyển sang mục Chưa xếp học kỳ.` : ""}`, ok: "Xóa", danger: true }))) return;
    close(); try { await del("semesters", s.id); if (profile().semesterId === s.id) await saveProfile({ semesterId: semesters().filter((x) => x.id !== s.id).at(-1)?.id || "" }); toast("Đã xóa học kỳ", { action: "Hoàn tác", run: () => put("semesters", s) }); } catch (e) { fail(e, "Chưa xóa được học kỳ"); }
  };
  return html`<${Form} size="slim" title=${s.id ? "Sửa học kỳ" : "Thêm học kỳ"} close=${close} err=${err} left=${s.id && html`<${Btn} kind="dan" onClick=${remove}>Xóa<//>`} onOk=${async () => { if (!f.name.trim()) return setErr("Nhập tên học kỳ, ví dụ Học kỳ 1, 2026–2027."); if (f.start && f.end && f.end < f.start) return setErr("Ngày kết thúc phải sau ngày bắt đầu."); if (longTerm(f)) return setErr("Học kỳ này dài hơn một năm. Kiểm tra lại năm của ngày bắt đầu và ngày kết thúc."); const id = s.id || uid(); try { await put("semesters", { ...f, name: f.name.trim(), id, order: s.order ?? semesters().length + 1 }); if (now) await saveProfile({ semesterId: id }); await sortSems(); close(id); } catch (e) { setErr(e?.message || "Chưa lưu được học kỳ. Thử lại."); } }}>
    <${Input} label="Tên học kỳ" ...${b("name")} placeholder="Học kỳ 1, 2026–2027" hint="Ghi cả năm học, để app xếp đúng thứ tự thời gian." /><div class="grid2"><${Input} label="Bắt đầu" type="date" ...${b("start")} /><${Input} label="Kết thúc" type="date" ...${b("end")} /></div>${(!s.id || s.id !== cur?.id) && html`<${Check} checked=${now} onChange=${setPick}>Đây là học kỳ đang học<//>`}<//>`;
}
// "chương 1–3" khi liền nhau, "chương 1, 3" khi rời.
export const chapText = (hs) => { const n = hs.map((h) => h.no).sort((a, b) => a - b); return `chương ${n.length > 2 && n.at(-1) - n[0] === n.length - 1 ? `${n[0]}–${n.at(-1)}` : n.join(", ")}`; };
// Phạm vi của kỳ thi trong học kỳ, chọn theo chương.
export function ExamScope({ cid, value = [], onChange, label = "Phạm vi thi" }) {
  const hs = chapters(cid).filter((h) => h.topics.length); if (!hs.length) return html`<p class="sm mut">Môn này chưa có chương nào, nên kế hoạch chưa xếp được buổi ôn theo nội dung.</p>`;
  const z = scopeOf({ ch: value }, hs, progress(cid).t || {}), tog = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return html`<div class="field"><span class="lab">${label}</span><div class="row wrap g4" role="group" aria-label=${label}>${hs.map((h) => html`<button type="button" class="chip t-blue" style="min-height:36px" title=${h.title} aria-pressed=${String(value.includes(h.id))} onClick=${() => tog(h.id)}>Chương ${h.no}</button>`)}</div><span class="hint">${z.guess ? `Chưa chọn thì tạm tính ${chapText(z.chs)}. Chọn theo thông báo của giảng viên.` : `Kế hoạch học xong và ôn ${chapText(z.chs)} trước ngày thi.`}</span></div>`;
}
export const examSoon = () => examList().filter((e) => e.date >= today());
