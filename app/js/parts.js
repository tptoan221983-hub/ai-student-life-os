// Mảnh giao diện gắn với nghiệp vụ, dùng lại ở nhiều trang.
import { html, Icon, Chip, cx, go, openModal, Btn, Input, Select, Form, useForm, useState, toast, fail, Check, Area } from "./ui.js";
import { course, tone, titleOf, scriptOf, session, setSession, docInfo, courses, TASK, STATUS, put, del, list, setTopic, logStudy, dropLog, progress, profile, maps, sessions, semester, semesters, saveProfile, examList, proposeReview, moveSessions, scheme } from "./data.js";
import { logDecision } from "./agents.js";
import { hm, dayName, relDay, leftText, toMin, today, nowMin, uid, parseNum, vn, num, diffDays } from "./util.js";
import { ask } from "./ui.js";
import { LEVELS } from "./logic/planner.js";

export const CourseChip = ({ id }) => { const c = course(id); return c ? html`<${Chip} tone=${tone(c)}><span class="cut">${c.name}</span><//>` : null; };
export const Src = ({ s, long }) => { const d = docInfo(s.d); if (!d) return html`<span class="src soft">Tài liệu đã xóa</span>`; return html`<button type="button" class=${cx("src", s.soft && "soft")} title=${s.soft ? "Chưa khớp nguyên văn với trang này, hãy kiểm tra lại" : "Mở đúng trang"} onClick=${(e) => { e.preventDefault(); e.stopPropagation(); go(`doc-${s.d}-${s.p}`); }}><${Icon} n="file-text" c="s" /><span class="cut">${long === false ? "" : d.name + ", "}${d.unit} ${s.p}${s.to && s.to !== s.p ? "–" + s.to : ""}</span></button>`; };
// Bấm vào nguồn trong nội dung do AI viết.
export const srcClick = (e) => { const b = e.target.closest?.("button.src[data-d]"); if (b) go(`doc-${b.dataset.d}-${b.dataset.p}`); };

const BK = { review: ["history", "t-lilac"], learn: ["book-open", "t-blue"], practice: ["pencil", "t-peach"], quiz: ["circle-check", "t-mint"], break: ["coffee", "t-gray"] };
export function Script({ s, live }) {
  const k = scriptOf(s), m = nowMin(), on = live && s.date === today();
  return html`<ol class="script">${k.blocks.map((b) => html`<li class=${cx(on && m >= b.a && m < b.b && "now", on && m >= b.b && "past")}><time>${hm(b.a)}</time><span class="rail"><b class=${BK[b.k][1]}><${Icon} n=${BK[b.k][0]} /></b></span><div class="bd"><p>${b.t}</p>${b.d && html`<p class="sm ink2">${b.d}</p>`}${b.src?.length > 0 && html`<div class="srcs">${b.src.map((x) => html`<${Src} s=${x} />`)}</div>`}</div></li>`)}</ol>${k.gaps.map((g) => html`<p class="sm warn row top" style="margin-top:12px"><${Icon} n="triangle-alert" c="s" />${g}</p>`)}`;
}
export const SesCard = ({ s, showDate }) => { const c = course(s.courseId), st = s.status === "done" ? "Đã xong" : s.status === "planned" && (s.date < today() || (s.date === today() && s.end < nowMin())) ? "Bỏ lỡ" : ""; return html`<a class=${cx("sc", `t-${c ? tone(c) : "gray"}`, s.status === "done" && "done")} href=${`#session-${s.id}`}><span class="row sp g4"><span class="num" style="white-space:nowrap">${showDate ? relDay(s.date) + " " : ""}${hm(s.start)}–${hm(s.end)}</span>${s.status === "done" && html`<${Icon} n="check" c="s" /><span class="sr">Đã xong</span>`}</span><b>${titleOf(s)}</b><span>${c?.name || "Việc riêng"}</span>${st === "Bỏ lỡ" && html`<span class="b">Bỏ lỡ</span>`}</a>`; };

const doing = new Set();
export async function finishSession(s, opt) { if (doing.has(s.id) || session(s.id)?.status === "done") return; doing.add(s.id); try { await finish(s, opt); } finally { doing.delete(s.id); } }
async function finish(s, { minutes, quiet } = {}) {
  await setSession(s.id, { status: "done", doneAt: Date.now(), actual: minutes ?? s.end - s.start }); const back = [];
  const mt = maps().topics, last = (id) => !sessions().some((x) => x.id !== s.id && x.status === "planned" && x.kind === "learn" && x.topicIds?.includes(id));
  if (s.kind === "learn") for (const id of s.topicIds) { const h = mt.get(id)?.h; if (!h) continue; const o = progress(h.courseId).t?.[id] || {}; await setTopic(h.courseId, id, (p) => ({ ...p, st: last(id) ? 2 : Math.max(1, p.st || 0), m: p.m ?? 60, last: today() })); back.push(() => setTopic(h.courseId, id, ({ st: _s, m: _m, last: _l, ...p }) => ({ ...p, ...(o.st != null ? { st: o.st } : {}), ...(o.m != null ? { m: o.m } : {}), ...(o.last ? { last: o.last } : {}) }))); }
  if (minutes == null) { const lid = uid(); logStudy({ id: lid, min: s.end - s.start, courseId: s.courseId, sessionId: s.id, topicId: s.topicIds?.[0] || null, kind: "manual" }); back.push(() => dropLog(lid)); }
  if (!quiet) toast("Đã ghi nhận buổi học", { action: "Hoàn tác", run: () => { setSession(s.id, { status: "planned", doneAt: null, actual: null }); back.forEach((f) => f()); } });
}

// Đề xuất một buổi ôn vào khung trống gần nhất; chỉ thêm khi sinh viên đồng ý.
export async function offerReview(courseId, topicIds) {
  const T = maps().topics, ids = topicIds.filter((t) => T.has(t)), s = ids.length && proposeReview(courseId, ids, ids.length > 1 ? 45 : 30);
  if (!s) return toast("Không còn khung trống trước ngày thi. Thêm khung giờ rảnh ở Lập lại kế hoạch.", { err: true });
  if (!(await ask({ title: "Thêm buổi ôn?", body: `${dayName(s.date)}, ${hm(s.start)}–${hm(s.end)}: ôn lại ${ids.map((t) => T.get(t).t.title).join("; ")}.`, ok: "Thêm vào kế hoạch" }))) return;
  try { await moveSessions([s]); logDecision("planner", "Thêm buổi ôn phần yếu", `${dayName(s.date)} ${hm(s.start)}`); toast("Đã thêm buổi ôn", { action: "Xem", run: () => go("plan") }); } catch (e) { fail(e, "Chưa thêm được buổi ôn"); }
}

// ---- Việc ----
export function TaskForm({ close, task = {}, draft }) {
  const [f, up, b] = useForm({ title: "", desc: "", type: "hw", courseId: "", due: "", dueTime: "23:59", pri: 2, status: "todo", est: 90, docs: [], members: [], projectId: "", ...task, ...(draft || {}) });
  const [err, setErr] = useState({}), docs = list("documents").filter((d) => !f.courseId || d.courseId === f.courseId), group = ["group", "big", "report", "talk"].includes(f.type), pr = list("projects");
  const save = async () => { const e = {}; if (!f.title.trim()) e.title = "Nhập tên việc."; if (f.due && !/^\d{4}-/.test(f.due)) e.due = "Ngày chưa đúng."; setErr(e); if (Object.keys(e).length) return; const d = { ...f, title: f.title.trim(), pri: +f.pri, est: Math.min(6000, Math.max(0, parseNum(f.est) ?? 60)), createdAt: f.createdAt || Date.now(), doneAt: f.status === "done" ? f.doneAt || Date.now() : null }; close(true); try { await put("tasks", d); toast(task.id ? "Đã lưu việc" : "Đã thêm việc"); } catch (x) { fail(x, "Chưa lưu được việc"); } };
  return html`<${Form} title=${task.id ? "Sửa việc" : "Thêm việc"} close=${close} onOk=${save} left=${task.id && html`<${Btn} kind="dan" icon="trash-2" onClick=${async () => { if (await ask({ title: "Xóa việc này?", body: `“${task.title}” sẽ bị xóa hẳn, kể cả deadline.`, ok: "Xóa", danger: true })) { close(); del("tasks", task.id); toast("Đã xóa việc", { action: "Hoàn tác", run: () => put("tasks", task) }); } }}>Xóa<//>`}>
    <${Input} label="Tên việc" ...${b("title")} err=${err.title} autofocus=${!task.id} />
    <div class="grid2"><${Select} label="Loại" ...${b("type")} options=${Object.entries(TASK)} /><${Select} label="Môn học" ...${b("courseId")} options=${[["", "Không thuộc môn nào"], ...courses().map((c) => [c.id, c.name])]} />
    <${Input} label="Hạn nộp" type="date" ...${b("due")} err=${err.due} hint=${f.due ? "" : "Để trống nếu chưa có hạn chính thức."} /><${Input} label="Giờ" type="time" ...${b("dueTime")} />
    <${Select} label="Ưu tiên" ...${b("pri")} options=${[[3, "Cao"], [2, "Vừa"], [1, "Thấp"]]} /><${Select} label="Trạng thái" ...${b("status")} options=${Object.entries(STATUS)} />
    <${Input} label="Ước lượng (phút)" type="number" min="0" step="15" ...${b("est")} hint="Dùng để xếp giờ làm vào kế hoạch." />${pr.length > 0 && html`<${Select} label="Dự án nhóm" ...${b("projectId")} options=${[["", "Không"], ...pr.map((p) => [p.id, p.name])]} />`}</div>
    <${Area} label="Mô tả" ...${b("desc")} />
    ${group && html`<${Input} label="Thành viên phụ trách" value=${(f.members || []).join(", ")} onInput=${(v) => up("members", v.split(",").map((x) => x.trimStart()))} hint="Ngăn cách bằng dấu phẩy, ví dụ: Lan làm slide, Minh làm số liệu." />`}
    ${docs.length > 0 && html`<div class="field"><span class="lab">Tài liệu đính kèm</span><div class="stack g4" style="max-height:150px;overflow:auto">${docs.slice(0, 40).map((d) => html`<${Check} checked=${f.docs.includes(d.id)} onChange=${(v) => up("docs", v ? [...f.docs, d.id] : f.docs.filter((x) => x !== d.id))}>${d.name}<//>`)}</div></div>`}
  <//>`;
}
export const TaskRow = ({ t }) => { const over = t.due && diffDays(t.due, today()) >= 0 && (t.due < today() || toMin(t.dueTime || "23:59") < nowMin()); return html`<li><button class=${cx("st", t.status === "done" && "s2", t.status === "doing" && "s1")} aria-label=${t.status === "done" ? "Đánh dấu chưa xong" : "Đánh dấu hoàn thành"} onClick=${() => { const was = t.status; put("tasks", { ...t, status: was === "done" ? "todo" : "done", doneAt: was === "done" ? null : Date.now() }); toast(was === "done" ? "Đã mở lại việc" : "Đã hoàn thành", { action: "Hoàn tác", run: () => put("tasks", t) }); }}>${t.status === "done" && html`<${Icon} n="check" c="s" />`}</button><div class="tt"><button class="link cut" onClick=${() => openModal(TaskForm, { task: t })}>${t.title}</button><span class="sm mut cut">${[TASK[t.type], course(t.courseId)?.name].filter(Boolean).join(", ")}</span></div>${t.due ? html`<span class=${cx("sm num", over && t.status !== "done" ? "bad b" : "ink2")} style="text-align:right">${relDay(t.due)}<br /><span class="xs">${t.status === "done" ? "đã xong" : leftText(t.due, toMin(t.dueTime || "23:59"))}</span></span>` : html`<span class="sm mut">Chưa có hạn</span>`}</li>`; };

// ---- Môn học ----
export function CourseForm({ close, c = {}, sem }) {
  const [f, up, b] = useForm({ name: "", code: "", credits: 3, teacher: "", semesterId: sem || semester()?.id || "", difficulty: 3, level: 3, examDate: "", examTime: "", examRoom: "", examMinutes: 90, status: "active", noGpa: false, color: list("courses").length % 8, ...c, targetScore: vn(c.targetScore), passMin: vn(c.passMin) });
  const [err, setErr] = useState({});
  const save = async () => { const e = {}; if (!f.name.trim()) e.name = "Nhập tên môn."; if (!(parseNum(f.credits) >= 0 && parseNum(f.credits) <= 30)) e.credits = "Từ 0 đến 30."; const ts = parseNum(f.targetScore); if (f.targetScore !== "" && f.targetScore != null && !(ts >= 0 && ts <= 10)) e.targetScore = "Từ 0 đến 10."; const pm = parseNum(f.passMin); if (f.passMin !== "" && f.passMin != null && !(pm > 0 && pm <= 10)) e.passMin = "Lớn hơn 0, tối đa 10."; setErr(e); if (Object.keys(e).length) return; const id = c.id || uid(); close(id); try { await put("courses", { createdAt: Date.now(), comps: [], ...f, id, name: f.name.trim(), credits: parseNum(f.credits), crGuess: false, difficulty: +f.difficulty, level: +f.level, targetScore: ts, passMin: pm, examMinutes: Math.min(600, Math.max(15, parseNum(f.examMinutes) || 90)), color: +f.color }); toast("Đã lưu môn học"); } catch (x) { fail(x, "Chưa lưu được môn"); } };
  return html`<${Form} title=${c.id ? "Sửa môn học" : "Thêm môn học"} close=${close} onOk=${save}>
    <${Input} label="Tên môn" ...${b("name")} err=${err.name} placeholder="Đại số tuyến tính" />
    <div class="grid3"><${Input} label="Mã môn" ...${b("code")} /><${Input} label="Số tín chỉ" type="number" min="0" max="20" step="0.5" ...${b("credits")} err=${err.credits} hint=${f.crGuess ? "Số tạm, sửa theo đề cương." : ""} /><${Select} label="Học kỳ" ...${b("semesterId")} options=${semesters().map((s) => [s.id, s.name])} /></div>
    <div class="grid2"><${Select} label="Nền tảng hiện tại của bạn" ...${b("level")} options=${LEVELS.slice(1).map((x, i) => [i + 1, x])} hint="Càng yếu, kế hoạch càng dành nhiều giờ và bài giảng càng từ gốc." /><${Select} label="Độ khó của môn" ...${b("difficulty")} options=${[[1, "Rất dễ"], [2, "Dễ"], [3, "Vừa"], [4, "Khó"], [5, "Rất khó"]]} />
    <${Input} label="Ngày thi cuối kỳ" type="date" ...${b("examDate")} hint="Chỉ nhập lịch chính thức." /><${Input} label="Giờ thi" type="time" ...${b("examTime")} hint="Để trống nếu chưa có." /><${Input} label="Phòng thi" ...${b("examRoom")} /><${Input} label="Thời lượng thi (phút)" type="number" min="15" step="5" ...${b("examMinutes")} />
    <${Input} label="Điểm mục tiêu (hệ 10)" inputmode="decimal" ...${b("targetScore")} err=${err.targetScore} /><${Input} label="Điểm qua môn (hệ 10)" inputmode="decimal" placeholder=${scheme() ? num(scheme().passMin) : ""} ...${b("passMin")} err=${err.passMin} hint="Để trống thì theo quy chế. Học phần tốt nghiệp thường cao hơn." /><${Input} label="Giảng viên" ...${b("teacher")} /><${Select} label="Trạng thái" ...${b("status")} options=${[["active", "Đang học"], ["done", "Đã học xong"], ["withdrawn", "Đã rút môn"]]} /></div>
    <${Check} checked=${f.noGpa} onChange=${(v) => up("noGpa", v)}>Không tính vào GPA (thể chất, quốc phòng…)<//>
  <//>`;
}
export function SemesterForm({ close, s = {} }) {
  const [f, , b] = useForm({ name: "", start: "", end: "", order: semesters().length + 1, ...s }), [err, setErr] = useState("");
  const remove = async () => {
    const n = list("courses").filter((c) => c.semesterId === s.id).length, d = list("documents").filter((x) => x.semesterId === s.id).length; if (n) return setErr(`Học kỳ này còn ${n} môn. Chuyển các môn sang học kỳ khác hoặc xóa môn trước.`);
    if (!(await ask({ title: "Xóa học kỳ?", body: `“${s.name}” sẽ bị xóa.${d ? ` ${d} tài liệu thuộc học kỳ này vẫn giữ, chuyển sang mục Chưa xếp học kỳ.` : ""}`, ok: "Xóa", danger: true }))) return;
    close(); try { await del("semesters", s.id); if (profile().semesterId === s.id) await saveProfile({ semesterId: semesters().filter((x) => x.id !== s.id).at(-1)?.id || "" }); toast("Đã xóa học kỳ", { action: "Hoàn tác", run: () => put("semesters", s) }); } catch (e) { fail(e, "Chưa xóa được học kỳ"); }
  };
  return html`<${Form} size="slim" title=${s.id ? "Sửa học kỳ" : "Thêm học kỳ"} close=${close} err=${err} left=${s.id && html`<${Btn} kind="dan" onClick=${remove}>Xóa<//>`} onOk=${async () => { if (!f.name.trim()) return setErr("Nhập tên học kỳ, ví dụ Học kỳ 1, 2026–2027."); if (f.start && f.end && f.end < f.start) return setErr("Ngày kết thúc phải sau ngày bắt đầu."); const id = s.id || uid(); await put("semesters", { ...f, id, order: +f.order }); if (!s.id) await saveProfile({ semesterId: id }); close(id); }}>
    <${Input} label="Tên học kỳ" ...${b("name")} placeholder="Học kỳ 1, 2026–2027" /><div class="grid2"><${Input} label="Bắt đầu" type="date" ...${b("start")} /><${Input} label="Kết thúc" type="date" ...${b("end")} /></div><${Input} label="Thứ tự" type="number" min="1" ...${b("order")} hint="Dùng để xếp GPA theo thời gian." /><//>`;
}
export const examSoon = () => examList().filter((e) => e.date >= today());
