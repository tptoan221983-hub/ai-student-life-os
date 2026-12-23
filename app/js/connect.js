// Google Drive và Gmail qua kết nối của tài khoản Claude. Chỉ đọc: app không gửi, sửa hay xóa gì ở Google.
import { html, Btn, Icon, Dialog, Input, Seg, Check, Chip, Loading, useState, useEffect, useRef, openModal, toast, fail, cx } from "./ui.js";
import { use, get, add, put, patch, del, MAX_FILE } from "./store.js";
import { settings, saveSettings, courses, course, tasks, events, profile } from "./data.js";
import { TASK_EST } from "./logic/planner.js";
import { occurrences } from "./logic/schedule.js";
import { gmailQuery, threadsOf, bodyOf, mailItems } from "./logic/mail.js";
import { readMails, aiError, logDecision } from "./agents.js";
import { addFiles } from "./library.js";
import { uid, today, bytes, dmy, dayName, hm, cut } from "./util.js";

export const canConnect = async () => !!(await use("mcp"));
export async function call(server, tool, args, signal) {
  const mcp = await use("mcp"); if (!mcp) throw { code: "none", message: `Chế độ xem này không gọi được ${server}.` };
  try { const r = await mcp.callTool(server, tool, args, signal ? { signal } : undefined); return r; }
  catch (e) {
    const set = "Vào Cài đặt của Claude, mục Trình kết nối (Connectors)", M = { server_not_connected: `Tài khoản Claude của bạn chưa kết nối ${server}. ${set}, thêm ${server} rồi thử lại.`, needs_reauth: `${server} cần đăng nhập lại. ${set}, kết nối lại ${server}.`, selection_required: `Bạn có nhiều kết nối ${server}. Chọn một kết nối khi Claude hỏi.`, approval_required: `Bạn chưa cho phép đọc ${server}. Bấm lại và chọn Cho phép.`, not_in_manifest: `Bạn đã tắt ${server} cho trang này. Bật lại trong mục quyền của trang.`, blocked_by_policy: `Tài khoản này không dùng được ${server} từ trang.`, not_granted: `Trang chưa được cấp quyền dùng ${server}.`, server_unavailable: `${server} đang không phản hồi. Thử lại sau ít phút.`, response_too_large: "Tệp lớn hơn mức kết nối cho phép.", cancelled: "Đã dừng." };
    throw { code: e?.code, message: M[e?.code] || (e?.code === "tool_error" ? cut(String(e.message || ""), 200) : "") || `${server} không phản hồi.` };
  }
}
const payload = (r) => { if (r?.payload != null && typeof r.payload !== "string") return r.payload; const t = (r?.content || []).filter((x) => x.type === "text").map((x) => x.text); const js = t.map((x) => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean); return js.length > 1 ? js : js[0] ?? r?.payload ?? null; };

// ---- Google Drive ----
const G = "application/vnd.google-apps.", FOLDER = G + "folder";
const TYPE = { "application/pdf": "pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx", "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx", "text/plain": "txt", "text/markdown": "md", "text/csv": "csv", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const mimeOf = (e) => Object.keys(TYPE).find((k) => TYPE[k] === e);
const EXPORT = { [G + "document"]: "pdf", [G + "presentation"]: "pptx", [G + "spreadsheet"]: "xlsx" };
const filesOf = (r) => { const p = payload(r), a = Array.isArray(p) ? p : p?.files || p?.items || p?.results || Object.values(p || {}).find((x) => Array.isArray(x) && x[0]?.id) || []; return a.filter((f) => f?.id).map((f) => ({ id: String(f.id), name: cut(f.title || f.name || "Không tên", 160), mime: f.mimeType || f.mime_type || "", size: +(f.fileSize || f.size || f.file_size || 0) || 0, at: f.modifiedTime || f.modified_time || f.lastModifiedTime || null })); };
// Tìm đoạn base64 trong kết quả, dù trường tên gì.
function b64Of(r) { const best = { s: "" }, go = (x, k) => { if (typeof x === "string") { if (x.length > best.s.length && x.length % 4 !== 1 && /^[A-Za-z0-9+/_-]+={0,2}\s*$/.test(x.slice(0, 400)) && !/^(id|fileId|mimeType|title|name|url|viewUrl)$/.test(k)) best.s = x; } else if (x && typeof x === "object") for (const [n, v] of Object.entries(x)) go(v, n); }; go(payload(r), ""); if (!best.s) go(r?.content, ""); return best.s.replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/"); }
const nameFor = (f) => { const e = EXPORT[f.mime] || TYPE[f.mime]; return e && !new RegExp(`\\.${e === "jpg" ? "jpe?g" : e}$`, "i").test(f.name) ? `${f.name}.${e}` : f.name; };
const usable = (f) => f.mime in TYPE || f.mime in EXPORT || /\.(pdf|docx|pptx|xlsx|txt|md|csv|png|jpe?g|webp)$/i.test(f.name);

export function DriveDialog({ close, courseId, onDone }) {
  const [q, setQ] = useState(""), [rows, setRows] = useState(null), [err, setErr] = useState(""), [sel, setSel] = useState(new Map()), [path, setPath] = useState([]), [busy, setBusy] = useState(false), [st, setSt] = useState({}), seq = useRef(0);
  const look = async (mode, arg) => { const k = ++seq.current; setErr(""); setRows(null); try { const base = { pageSize: 40, excludeContentSnippets: true }, r = mode === "recent" ? await call("Google Drive", "list_recent_files", { ...base, orderBy: "lastModified" }) : await call("Google Drive", "search_files", { ...base, ...(mode === "folder" ? { query: `parentId = '${arg.replace(/['\\]/g, "")}'` } : { query: `title contains '${arg.replace(/\\/g, "").replace(/'/g, "\\'")}'`, orderBy: "modifiedTime desc" }) }); if (k === seq.current) setRows(filesOf(r).sort((a, b) => (b.mime === FOLDER) - (a.mime === FOLDER))); } catch (e) { if (k === seq.current) { setErr(e.message); setRows([]); } } };
  useEffect(() => { look("recent"); }, []);
  const tog = (f) => { const m = new Map(sel); m.has(f.id) ? m.delete(f.id) : m.set(f.id, f); setSel(m); };
  const run = async () => {
    setBusy(true); setErr(""); const out = [], left = new Map(sel), miss = [];
    for (const f of sel.values()) {
      const mark = (t, e) => setSt((x) => ({ ...x, [f.id]: { t, e } }));
      try {
        if (f.size > MAX_FILE) throw { message: `Nặng ${bytes(f.size)}, quá giới hạn ${bytes(MAX_FILE)}` };
        mark("Đang lấy"); const ex = EXPORT[f.mime], r = await call("Google Drive", "download_file_content", { fileId: f.id, ...(ex ? { exportMimeType: mimeOf(ex) } : {}) }), s = b64Of(r); if (!s) throw { message: "Drive không trả về nội dung tệp" };
        const file = new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], nameFor(f), { type: ex ? mimeOf(ex) : f.mime }); mark("Đang đọc"); let why = ""; const d = await addFiles([file], { courseId }, (_, t, p) => { if (p < 0) why = t; }); if (!d.length) throw { message: why || "Không đọc được tệp" }; out.push(...d); left.delete(f.id); mark("Xong");
      } catch (e) { mark(e.message || "Không lấy được", true); if (["server_not_connected", "needs_reauth", "approval_required", "not_in_manifest", "blocked_by_policy"].includes(e.code)) { miss.length = 0; miss.push(e.message); break; } miss.push(`${f.name}: ${e.message || "không lấy được"}`); }
    }
    setBusy(false); setSel(left); if (out.length) { toast(`Đã thêm ${out.length} tài liệu từ Google Drive`); onDone?.(out); }
    if (!left.size) close(out); else setErr(`Chưa lấy được ${left.size} tệp. ${miss.join("; ")}.`.replace(/\.\.$/, "."));
  };
  return html`<${Dialog} title="Lấy từ Google Drive" close=${close} size="wide"><div class="body"><div class="mid stack g12"><form class="row" onSubmit=${(e) => { e.preventDefault(); setPath([]); q.trim() ? look("search", q.trim()) : look("recent"); }}><input class="in" type="search" aria-label="Tìm trong Google Drive" placeholder="Tìm theo tên tệp hoặc thư mục" value=${q} onInput=${(e) => setQ(e.target.value)} /><button class="btn">Tìm</button></form>
    ${path.length > 0 && html`<div class="row wrap sm"><button class="link" onClick=${() => { setPath([]); look("recent"); }}>Gần đây</button>${path.map((p, i) => html`<span class="mut">/</span><button class="link" onClick=${() => { setPath(path.slice(0, i + 1)); look("folder", p.id); }}>${p.name}</button>`)}</div>`}
    ${err && html`<p class="bad" role="alert">${err}</p>`}${!rows ? html`<${Loading} n=${1} />` : rows.length ? html`<ul class="lst" style="max-height:50vh;overflow:auto">${rows.map((f) => { const dir = f.mime === FOLDER, ok = dir || usable(f), s = st[f.id]; return html`<li key=${f.id} style=${ok ? "" : "opacity:.6"}>${dir ? html`<${Icon} n="folder" />` : html`<input type="checkbox" style="width:18px;height:18px;flex:none" aria-label=${`Chọn ${f.name}`} disabled=${!ok || busy} checked=${sel.has(f.id)} onChange=${() => tog(f)} />`}<div class="tt">${dir ? html`<button class="link" onClick=${() => { setPath([...path, f]); look("folder", f.id); }}>${f.name}</button>` : html`<span class="cut">${f.name}</span>`}<span class="sm mut">${[dir ? "Thư mục" : !ok ? "Chưa hỗ trợ loại này" : EXPORT[f.mime] ? "Google Docs, lấy bản " + EXPORT[f.mime].toUpperCase() : f.size ? bytes(f.size) : "", f.at && !Number.isNaN(+new Date(f.at)) && new Date(f.at).toLocaleDateString("vi-VN")].filter(Boolean).join(", ")}</span></div>${s && html`<span class=${cx("sm", s.e ? "bad" : "mut")}>${s.t}</span>`}</li>`; })}</ul>` : !err && html`<p class="ink2">Không thấy tệp nào.</p>`}</div>
    <footer><span class="left sm mut" style="align-self:center">App chỉ đọc tệp bạn chọn.</span><${Btn} onClick=${() => close()}>Đóng<//><${Btn} kind="pri" icon="download" busy=${busy} disabled=${!sel.size} onClick=${run}>${busy ? "Đang lấy" : `Lấy ${sel.size || ""} tệp`}<//></footer></div><//>`;
}
export function DriveBtn({ courseId, onDone }) { const [on, setOn] = useState(false); useEffect(() => { canConnect().then(setOn); }, []); return on ? html`<div><${Btn} sm icon="hard-drive" onClick=${() => openModal(DriveDialog, { courseId, onDone })}>Lấy từ Google Drive<//></div>` : null; }

// ---- Gmail ----
const KIND = { task: "Hạn nộp", final: "Thi cuối kỳ", exam: "Kiểm tra, giữa kỳ", off: "Nghỉ buổi học", change: "Đổi buổi học", extra: "Học bù, buổi thêm", info: "Thông tin" };
const occOf = (cid, date) => (cid && date ? occurrences(events().filter((e) => e.kind === "class" && e.courseId === cid), date, date) : []);
export function MailDialog({ close }) {
  const m0 = settings().mail || {}, [from, setFrom] = useState(m0.from ?? (/bách khoa|bach khoa|hcmut/i.test(profile().school || "") && /hcm|hồ chí minh|hcmut/i.test(profile().school || "") ? "hcmut.edu.vn" : "edu.vn")), [days, setDays] = useState(String(m0.days || 7)), [kw, setKw] = useState(m0.kw ?? true), [st, setSt] = useState("ask"), [msg, setMsg] = useState(""), [err, setErr] = useState(""), [th, setTh] = useState([]), [rows, setRows] = useState([]), [cutN, setCut] = useState(0), ctl = useRef();
  useEffect(() => () => ctl.current?.abort(), []);
  const find = async () => {
    setErr(""); setSt("find"); ctl.current = new AbortController();
    try { const r = await call("Gmail", "search_threads", { query: gmailQuery({ from, days, kw }), pageSize: 30, view: "THREAD_VIEW_MINIMAL" }, ctl.current.signal), x = threadsOf(payload(r)), seen = new Set(m0.seen || []); await saveSettings({ mail: { ...m0, from, days: +days, kw } }); setTh(x.map((t) => ({ ...t, seen: seen.has(t.id), on: !seen.has(t.id) }))); setSt("pick"); } catch (e) { setErr(e.message); setSt("ask"); }
  };
  const read = async () => {
    setErr(""); setSt("read"); ctl.current = new AbortController(); const sel = th.filter((t) => t.on), mails = [], bodies = {}; let lost = 0;
    try {
      for (let i = 0; i < sel.length; i++) { setMsg(`Đọc thư ${i + 1}/${sel.length}`); try { const p = payload(await call("Gmail", "get_thread", { threadId: sel[i].id, messageFormat: "PLAIN_TEXT" }, ctl.current.signal)), b = bodyOf(p); if (b) { bodies[mails.length + 1] = `${sel[i].subject}\n${b}`; mails.push({ ...sel[i], body: b }); } else lost++; } catch (e) { if (e.code === "cancelled" || ["server_not_connected", "needs_reauth", "approval_required", "not_in_manifest", "blocked_by_policy"].includes(e.code)) throw e; lost++; } }
      if (!mails.length) throw { message: "Không đọc được nội dung thư nào." };
      const cs = courses(), its = []; for (let i = 0; i < mails.length; i += 8) { setMsg(`AI đọc thư ${i + 1}–${Math.min(i + 8, mails.length)}`); const r = await readMails({ mails: mails.slice(i, i + 8), courses: cs, from: i }, ctl.current.signal); its.push(...r); }
      setCut(lost); setRows(mailItems(its, { tasks: tasks(), today: today(), bodies, occOf }).map((r) => ({ ...r, mail: mails[r.m - 1] }))); setSt("review");
      const cur = settings().mail || {}; await saveSettings({ mail: { ...cur, seen: [...new Set([...(cur.seen || []), ...mails.map((x) => x.id)])].slice(-150) } });
    } catch (e) { if (e?.code !== "cancelled") setErr(e?.message || aiError(e)); setSt("pick"); }
  };
  const set = (id, x) => setRows(rows.map((r) => (r.id === id ? { ...r, ...x } : r))), on = rows.filter((r) => r.on), info = rows.filter((r) => r.kind === "info");
  const save = async () => {
    const need = on.find((r) => ["final", "off", "change", "extra"].includes(r.kind) && !r.courseId); if (need) return setErr(`“${need.title}” cần chọn môn.`);
    const late = on.find((r) => ["change", "extra"].includes(r.kind) && !r.time && !occOf(r.courseId, r.old || r.date)[0]); if (late) return setErr(`“${late.title}” chưa có giờ. Điền giờ rồi lưu.`);
    const undo = [];
    try {
      for (const r of on) {
        const c = course(r.courseId), title = r.title.trim();
        if (r.kind === "task") { if (r.old?.id) { const o = get("tasks", r.old.id); patch("tasks", o.id, { due: r.date, dueTime: r.time || o.dueTime || "23:59" }); undo.push(() => put("tasks", o)); } else { const id = uid(); add("tasks", { id, title, desc: cut(`${r.quote}\n(Thư: ${r.mail?.subject || ""})`, 500), type: r.type || "hw", courseId: r.courseId || "", due: r.date, dueTime: r.time || "23:59", pri: 2, status: "todo", est: TASK_EST[r.type || "hw"] ?? 90, docs: [], members: [], projectId: "", createdAt: Date.now(), doneAt: null, source: "gmail" }); undo.push(() => del("tasks", id)); } }
        else if (r.kind === "final") { const o = get("courses", c.id); patch("courses", c.id, { examDate: r.date, ...(r.time ? { examTime: r.time } : {}), ...(r.room ? { examRoom: r.room } : {}) }); undo.push(() => put("courses", o)); }
        else if (r.kind === "exam") { const id = uid(); add("timetables", { id, kind: "exam", title, courseId: r.courseId || null, room: r.room || "", teacher: "", note: r.quote, start: r.time || "07:00", end: r.end || hm(Math.min(1439, (r.time ? +r.time.slice(0, 2) * 60 + +r.time.slice(3) : 420) + 60)), wage: null, source: "gmail", date: r.date }); undo.push(() => del("timetables", id)); }
        else {
          const o = r.kind === "extra" ? null : occOf(r.courseId, r.kind === "off" ? r.date : r.old || r.date)[0];
          if (o) { const ev = get("timetables", o.eid); if (ev.rule) put("timetables", { ...ev, skip: [...(ev.skip || []), o.orig], moves: Object.fromEntries(Object.entries(ev.moves || {}).filter(([k]) => k !== o.orig)) }); else del("timetables", ev.id); undo.push(() => put("timetables", ev)); }
          if (r.kind !== "off") { const id = uid(), len = o ? o.end - o.start : 100, a = r.time ? +r.time.slice(0, 2) * 60 + +r.time.slice(3) : o.start; add("timetables", { id, kind: "class", title: c.name, courseId: c.id, room: r.room || o?.ev?.room || "", teacher: o?.ev?.teacher || c.teacher || "", note: r.quote, start: hm(a), end: r.end || hm(Math.min(1439, a + len)), wage: null, source: "gmail", date: r.date }); undo.push(() => del("timetables", id)); }
        }
      }
      logDecision("schedule", "Sinh viên duyệt mục rút từ Gmail", `${on.length} mục`); close(true); toast(`Đã lưu ${on.length} mục từ thư`, { action: "Hoàn tác", run: () => [...undo].reverse().forEach((f) => f()), ms: 12000 });
    } catch (e) { fail(e, "Chưa lưu hết"); }
  };
  const box = "width:18px;height:18px;flex:none";
  return html`<${Dialog} title="Quét Gmail" close=${() => { ctl.current?.abort(); close(); }} size=${["pick", "review"].includes(st) ? "wide" : ""}><div class="body"><div class="mid stack">
    ${st === "ask" && html`<p class="ink2">Tìm hạn nộp, lịch thi, buổi nghỉ và đổi phòng trong thư của trường. Bạn chọn thư nào được gửi tới Claude, và duyệt từng mục trước khi lưu.</p><${Input} label="Thư gửi từ" value=${from} onInput=${setFrom} hint="Tên miền hoặc địa chỉ, ngăn cách bằng dấu phẩy. Ví dụ hcmut.edu.vn." /><div class="field"><span class="lab">Trong</span><${Seg} label="Khoảng thời gian" value=${days} onChange=${setDays} options=${[["3", "3 ngày"], ["7", "7 ngày"], ["14", "14 ngày"], ["30", "30 ngày"]]} /></div><${Check} checked=${kw} onChange=${setKw}>Chỉ thư có từ như lịch thi, hạn nộp, nghỉ học, đổi phòng<//><p class="sm mut">App không gửi, sửa, xóa hay đánh dấu thư nào.</p>`}
    ${["find", "read"].includes(st) && html`<div class="stack g8" role="status"><div class="sk" style="height:10px"></div><p>${st === "find" ? "Đang tìm thư" : msg}</p></div>`}
    ${st === "pick" && (th.length ? html`<p>${th.length} thư khớp bộ lọc. Bỏ chọn thư riêng tư: chỉ thư được chọn mới gửi tới Claude.</p><ul class="lst" style="max-height:52vh;overflow:auto">${th.map((t) => html`<li key=${t.id}><input type="checkbox" style=${box} aria-label=${`Chọn thư ${t.subject}`} checked=${t.on} onChange=${(e) => setTh(th.map((x) => (x.id === t.id ? { ...x, on: e.target.checked } : x)))} /><div class="tt"><span class="cut" style="font-weight:500">${t.subject}</span><span class="sm mut cut">${[t.from, t.date && !Number.isNaN(+new Date(t.date)) && new Date(t.date).toLocaleDateString("vi-VN"), t.seen && "đã quét"].filter(Boolean).join(", ")}</span></div></li>`)}</ul>` : html`<p>Không có thư nào khớp. Thử khoảng thời gian dài hơn, bỏ lọc từ khóa, hoặc sửa địa chỉ gửi.</p>`)}
    ${st === "review" && html`${rows.some((r) => r.kind !== "info") ? html`<div class="banner blue" style="margin:0"><${Icon} n="info" /><span class="grow">AI rút ra từ thư. So với câu trích trước khi lưu.</span></div><ul class="lst">${rows.filter((r) => r.kind !== "info").map((r) => html`<li key=${r.id} style=${cx("align-items:flex-start;flex-wrap:wrap;gap:8px;", !r.on && "opacity:.7")}><input type="checkbox" style=${box + ";margin-top:9px"} aria-label=${`Chọn ${r.title}`} checked=${r.on} onChange=${(e) => set(r.id, { on: e.target.checked })} /><div class="tt stack g8" style="flex-basis:280px"><input class="in sm" aria-label="Tên" value=${r.title} onInput=${(e) => set(r.id, { title: e.target.value })} /><div class="row wrap" style="display:flex"><select class="in sm" style="width:auto" aria-label="Loại" onChange=${(e) => set(r.id, { kind: e.target.value })}>${Object.entries(KIND).filter(([k]) => k !== "info").map(([k, l]) => html`<option value=${k} selected=${k === r.kind}>${l}</option>`)}</select><select class="in sm" style="width:auto;max-width:180px" aria-label="Môn" onChange=${(e) => set(r.id, { courseId: e.target.value })}><option value="">Chưa rõ môn</option>${courses().map((c) => html`<option value=${c.id} selected=${c.id === r.courseId}>${c.name}</option>`)}</select><input class="in sm" style="width:150px" type="date" aria-label="Ngày" value=${r.date} onInput=${(e) => set(r.id, { date: e.target.value })} /><input class="in sm" style="width:104px" type="time" aria-label="Giờ" value=${r.time || ""} onInput=${(e) => set(r.id, { time: e.target.value })} />${r.room && html`<${Chip}>phòng ${r.room}<//>`}</div>
      ${r.old?.due && html`<span class="sm"><s class="mut">${dmy(r.old.due)} ${r.old.time}</s> đổi thành <b>${dmy(r.date)} ${r.time || r.old.time}</b></span>`}${["off", "change"].includes(r.kind) && r.occ && html`<span class="sm">Buổi trong thời khóa biểu: ${dayName(r.occ.date)} ${hm(r.occ.start)}–${hm(r.occ.end)}</span>`}
      <span class="sm ink2">“${r.quote}”</span><span class="sm mut">${r.why ? html`<span class="warn">${r.why}. </span>` : ""}Thư: ${r.mail?.subject} ${r.mail?.url && html`<a href=${r.mail.url} target="_blank" rel="noopener noreferrer">mở thư</a>`}</span></div></li>`)}</ul>` : html`<p>Không thấy hạn nộp hay lịch nào có ngày cụ thể trong các thư đã chọn.</p>`}
      ${info.length > 0 && html`<details><summary class="sm ink2" style="cursor:pointer">${info.length} thông tin không có ngày</summary><ul class="stack g4 sm" style="padding-top:8px">${info.map((r) => html`<li><b>${r.title}</b> <span class="mut">“${r.quote}”</span></li>`)}</ul></details>`}${cutN > 0 && html`<p class="sm warn">${cutN} thư không đọc được nội dung.</p>`}`}
    ${err && html`<p class="bad sm" role="alert">${err}</p>`}</div>
    <footer>${st === "ask" && html`<${Btn} kind="pri" icon="mail-search" onClick=${find}>Tìm thư<//>`}${["find", "read"].includes(st) && html`<${Btn} icon="square" onClick=${() => { ctl.current?.abort(); setSt(st === "find" ? "ask" : "pick"); }}>Dừng<//>`}${st === "pick" && html`<${Btn} onClick=${() => setSt("ask")}>Sửa bộ lọc<//><${Btn} kind="pri" icon="sparkles" disabled=${!th.some((t) => t.on)} onClick=${read}>AI đọc ${th.filter((t) => t.on).length} thư<//>`}${st === "review" && html`<${Btn} onClick=${() => setSt("pick")}>Quay lại<//><${Btn} kind="pri" disabled=${!on.length} onClick=${save}>Lưu ${on.length} mục<//>`}</footer></div><//>`;
}
