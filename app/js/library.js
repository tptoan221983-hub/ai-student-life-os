// Kho tài liệu: tải lên, lưu phiên bản, đọc chữ, và quy trình AI phân tích có bước duyệt.
import { html, Btn, Icon, Chip, Dialog, Select, Input, Check, useState, useRef, useEffect, openModal, toast, fail, cx, Prog, Form, useForm, useOnce, go, say } from "./ui.js";
import { put, patch, del, get, store, saveFile, fileBlob, dropFile, MAX_FILE, saveAs, fresh } from "./store.js";
import { courses, course, chapters, notify, semester, settings, saveSettings, editTopics } from "./data.js";
import { readFile, typed, CATS, guessCat, ACCEPT, UNIT } from "./ingest.js";
import { outline, detail, classify, savePages, pagesOfDoc, transcribe, aiError, aiReady, logDecision } from "./agents.js";
import { uid, bytes, cut, sum, norm } from "./util.js";
import { DriveBtn } from "./connect.js";

export async function addFiles(files, { courseId = null, cat = null, replace = null } = {}, step = () => {}) {
  const out = [];
  for (const f0 of files) {
    const f = typed(f0);
    try {
      if (f.size > MAX_FILE) throw { message: `Tệp nặng ${bytes(f.size)}, giới hạn mỗi tệp là ${bytes(MAX_FILE)}. Nén hoặc tách nhỏ rồi thử lại.` };
      step(f.name, "Đọc nội dung", 0); const r = await readFile(f, (t, p) => step(f.name, t, p));
      step(f.name, "Lưu tệp gốc", 0.9); const v = { ...(await saveFile(f)), name: f.name, size: f.size, type: f.type, at: Date.now() };
      const first = r.pages[0]?.text || "", old = replace && get("documents", replace), id = old?.id || uid();
      let c = cat || old?.cat || guessCat(f.name, first), co = courseId || old?.courseId || courses().find((x) => norm(f.name + " " + first.slice(0, 400)).includes(norm(x.name)))?.id || null, by = c ? "rule" : null;
      // Chỉ gửi trang đầu cho AI khi quy tắc tên tệp chưa đủ, và sinh viên không tắt mục này.
      if ((!c || (!co && courses().length > 0)) && !old && first.length > 60 && settings().autoClass !== false && (await aiReady())) try { step(f.name, "AI phân loại", 0.95); const g = await classify(f.name, first, courses()); if (!c && CATS[g.cat]) { c = g.cat; by = "ai"; } co ||= g.courseId; } catch { /* để người dùng tự chọn */ }
      const d = { id, name: f.name, courseId: co, semesterId: course(co)?.semesterId || semester()?.id || null, cat: c || "reference", catBy: by, tags: old?.tags || [], fav: old?.fav || false, flag: old?.flag || false, unit: r.unit, legacy: r.legacy || null, pages: r.pages.length, scan: r.scan || [], versions: [...(old?.versions || []), v], rev: (old?.rev || 0) + 1, createdAt: old?.createdAt || Date.now(), updatedAt: Date.now(), analyzed: null };
      d.parts = await savePages(d, r.pages); await put("documents", d);
      if (old) await dropChunks(old); if (v.temp) toast("Tài khoản này không lưu được tệp gốc vào kho của trang. App giữ phần chữ; tệp gốc chỉ mở được trong phiên này.", { ms: 9000 });
      notify({ key: `doc:${id}:${d.rev}`, type: "doc", title: old ? `Phiên bản mới: ${cut(f.name, 60)}` : `Tài liệu mới: ${cut(f.name, 60)}`, body: `${CATS[d.cat]}${co ? ", " + course(co).name : ""}`, to: `doc-${id}-1` });
      out.push(d); step(f.name, "Xong", 1);
    } catch (e) { step(f.name, say(e, "Không đọc được tệp"), -1); }
  }
  return out;
}
const dropChunks = (d) => Promise.allSettled(Array.from({ length: d.parts || 0 }, (_, i) => store("document_chunks", `${d.id}-${d.rev || 1}-${i}`, null)));
export async function removeDoc(d) { await del("documents", d.id); await dropChunks(d); for (const v of d.versions) await dropFile(v.asset).catch(() => {}); }
export async function download(d, v = d.versions.at(-1)) { try { await saveAs(v.name, await fileBlob(v)); toast(`Đã tải ${cut(v.name, 60)}`); } catch (e) { if (e?.code !== "declined") fail(e, "Chưa tải được"); } }

export function Uploader({ courseId, cat, onDone, compact, replace }) {
  const [rows, setRows] = useState([]), [on, setOn] = useState(false), busy = rows.some((r) => r.p >= 0 && r.p < 1);
  const run = async (fs) => { const files = [...fs]; if (!files.length) return; setRows(files.map((f) => ({ n: f.name, t: "Đang chờ", p: 0 }))); const d = await addFiles(replace ? files.slice(0, 1) : files, { courseId, cat, replace }, (n, t, p) => setRows((x) => x.map((r) => (r.n === n ? { ...r, t, p } : r)))); setRows((x) => x.filter((r) => r.p < 0)); if (d.length) { toast(`Đã thêm ${d.length} tài liệu`); onDone?.(d); } };
  return html`<div class="stack g8"><label class=${cx("drop", on && "on")} style=${compact ? "padding:16px" : ""} onDragOver=${(e) => { e.preventDefault(); setOn(true); }} onDragLeave=${() => setOn(false)} onDrop=${(e) => { e.preventDefault(); setOn(false); run(e.dataTransfer.files); }}><${Icon} n="upload" c="l" /><b>${busy ? "Đang xử lý tài liệu" : replace ? "Chọn phiên bản mới" : "Thả tài liệu vào đây hoặc bấm để chọn"}</b><span class="sm">PDF, Word, PowerPoint, Excel, văn bản, ảnh. Tối đa ${bytes(MAX_FILE)} mỗi tệp.</span><input class="sr" type="file" multiple=${!replace} accept=${ACCEPT} disabled=${busy} onChange=${(e) => { run(e.target.files); e.target.value = ""; }} /></label>${!replace && html`<${DriveBtn} courseId=${courseId} onDone=${onDone} />`}${!replace && html`<${Check} checked=${settings().autoClass !== false} onChange=${(v) => saveSettings({ autoClass: v })}><span class="sm ink2">AI tự xếp loại và xếp môn khi tên tệp chưa rõ (gửi trang đầu tới Claude)</span><//>`}${rows.map((r) => html`<div class="row sm" key=${r.n}><span class="grow cut">${r.n}</span><span class=${r.p < 0 ? "bad" : "mut"}>${r.t}</span>${r.p >= 0 && r.p < 1 && html`<div style="width:90px"><${Prog} v=${Math.round(r.p * 100)} /></div>`}</div>`)}</div>`;
}

export function DocForm({ close, d }) {
  const [f, , b] = useForm({ ...d, tagText: d.tags.join(", ") });
  return html`<${Form} title="Thông tin tài liệu" close=${close} onOk=${() => { const { tagText, ...x } = f; patch("documents", d.id, { ...x, courseId: f.courseId || null, semesterId: course(f.courseId)?.semesterId || d.semesterId, name: f.name.trim() || d.name, tags: tagText.split(",").map((t) => t.trim()).filter(Boolean), catBy: f.cat !== d.cat ? "user" : d.catBy }); close(true); toast("Đã lưu"); }}><${Input} label="Tên" ...${b("name")} /><div class="grid2"><${Select} label="Môn học" ...${b("courseId")} options=${[["", "Chưa xếp vào môn"], ...courses(true).map((c) => [c.id, c.name])]} /><${Select} label="Loại" ...${b("cat")} options=${Object.entries(CATS)} /></div><${Input} label="Thẻ" ...${b("tagText")} hint="Ngăn cách bằng dấu phẩy." /><//>`;
}

// ---- Phân tích: đọc khung -> sinh viên duyệt -> đọc kỹ từng chương ----
export function Analyze({ close, id }) {
  const d = get("documents", id), [st, setSt] = useState("idle"), [msg, setMsg] = useState(""), [err, setErr] = useState(""), [o, setO] = useState(null), [cid, setCid] = useState(d.courseId || ""), [name, setName] = useState(""), [ap, setAp] = useState({}), [offs, setOffs] = useState(new Set()), [prog, setProg] = useState([]), [sum_, setSum] = useState(null), [deep, setDeep] = useState(true), ctl = useRef(), pages = useRef(), [saving, once] = useOnce();
  useEffect(() => () => ctl.current?.abort(), []);
  const c = course(cid), have = cid ? chapters(cid) : [];
  const start = async () => {
    setErr(""); setSt("read"); ctl.current = new AbortController();
    try {
      let ps = pages.current || (await pagesOfDoc(d)); const thin = (d.scan || []).filter((p) => !(ps.find((x) => x.p === p)?.text.length > 60));
      if (thin.length) { setMsg(`Có ${thin.length} trang là ảnh quét`); const m = await transcribe(d, await fileBlob(d.versions.at(-1)), thin.slice(0, 40), { onStep: setMsg, signal: ctl.current.signal }); ps = ps.map((x) => (m.has(x.p) ? { ...x, text: m.get(x.p) } : x)); const nd = { ...d, rev: d.rev + 1, scan: thin.slice(40) }; nd.parts = await savePages(nd, ps); await patch("documents", d.id, { rev: nd.rev, parts: nd.parts, scan: nd.scan, updatedAt: Date.now() }); await dropChunks(d); }
      pages.current = ps; if (!ps.some((p) => p.text.length > 40)) throw { message: "Tài liệu không có chữ để đọc." };
      setMsg("Đọc toàn tài liệu, tìm chương, chủ đề và trọng tâm. Thường mất 20 giây đến 2 phút.");
      const r = await outline(c || { id: "", name: "", level: 3 }, d, ps, { signal: ctl.current.signal }); setO(r); setName(r.info.name || ""); const w = sum(r.info.assess, (a) => a.w || 0);
      setAp({ credits: r.info.credits != null && (!c?.code || c.crGuess) && (!c || c.crGuess || c.credits !== r.info.credits), code: !!r.info.code && !c?.code, assess: r.info.assess.length > 0 && Math.abs(w - 100) < 0.5 && !c?.comps?.length }); setSt("review");
    } catch (e) { setErr(aiError(e)); setSt("idle"); }
  };
  const save = once(async () => { setErr(""); try { await keep(); } catch (e) { setErr(`Chưa lưu được: ${say(e)}.`); } });
  const keep = async () => {
    let k = cid; const i = o.info; await fresh("course_syllabi");
    if (!k) { if (!name.trim()) return setErr("Nhập tên môn để lưu."); k = uid(); setCid(k); await put("courses", { id: k, name: name.trim(), code: i.code || "", credits: i.credits ?? 3, crGuess: i.credits == null, semesterId: semester()?.id || "", level: 3, difficulty: 3, comps: i.assess.map((a) => ({ id: uid(), name: a.name, w: a.w || 0, score: null })), status: "active", color: courses(true).length % 8, createdAt: Date.now() }); }
    else await patch("courses", k, { ...(ap.credits && i.credits != null ? { credits: i.credits, crGuess: false } : {}), ...(ap.code && i.code ? { code: i.code } : {}), ...(ap.assess ? { comps: i.assess.map((a) => ({ id: uid(), name: a.name, w: a.w || 0, score: null })) } : {}) });
    if (d.cat === "syllabus" || o.kind === "syllabus" || !get("course_syllabi", k)) await put("course_syllabi", { id: k, docId: d.id, ...i, at: Date.now() });
    const cur = chapters(k), touched = new Map(); const T = (h) => touched.get(h.id) || touched.set(h.id, { ...h, topics: h.topics.map((t) => ({ ...t, src: [...t.src] })) }).get(h.id);
    o.match.forEach((m) => { const h = T(m.hit.h), t = h.topics.find((x) => x.id === m.hit.t.id); if (t && !t.src.some((s) => s.d === d.id && s.p === m.src.p)) t.src.push(m.src); });
    o.chapters.forEach((h, n) => { const tp = h.topics.filter((t) => !offs.has(t.id)); if (!tp.length) return; const ex = cur.find((x) => x.no === h.no); if (ex) { const y = T(ex); tp.forEach((t) => { const same = y.topics.find((x) => norm(x.title) === norm(t.title)); same ? same.src.push(...t.src) : y.topics.push({ ...t, extra: cur.length > 0 }); }); } else { const hid = uid(); touched.set(hid, { id: hid, courseId: k, no: h.no ?? n + 1, title: h.title, topics: tp, rel: o.rel.filter((r) => r.a === h.no).map((r) => ({ to: r.b, why: r.why })) }); } });
    await Promise.all([...touched.values()].map((h) => put("course_topics", h)));
    await patch("documents", d.id, { courseId: k, semesterId: course(k)?.semesterId || semester()?.id || null, ...(d.catBy !== "user" && o.kind && CATS[o.kind] ? { cat: o.kind, catBy: "ai" } : {}), analyzed: { at: Date.now(), topics: [...touched.values()].reduce((n, h) => n + h.topics.length, 0) } });
    logDecision("academic", "Sinh viên duyệt cấu trúc môn học", `${course(k)?.name}: ${touched.size} chương từ ${d.name}`); setCid(k);
    deep ? read(k, [...touched.values()]) : (setSt("done"), setSum({ ch: touched.size }));
  };
  const read = async (k, hs) => {
    setSt("deep"); setErr(""); const todo = hs.filter((h) => h.topics.some((t) => t.src.some((s) => s.d === d.id))).sort((a, b) => a.no - b.no); setProg(todo.map((h) => ({ id: h.id, no: h.no, title: h.title, s: "wait" }))); ctl.current = new AbortController(); const tot = { ch: 0, con: 0, fml: 0, ex: 0, soft: 0, fail: 0 }; let stop = false;
    const one = async (h) => { const mark = (s) => setProg((p) => p.map((x) => (x.id === h.id ? { ...x, s } : x))); mark("run"); try { const r = await detail(course(k), h, { ...d, ...get("documents", d.id) }, pages.current, { signal: ctl.current.signal }); if (r && get("course_topics", h.id)) { const mg = (a, b) => [...(a || []).filter((q) => q.d !== d.id), ...b]; await editTopics(h.id, (ts) => ts.map((t) => { const x = r.find((y) => y.id === t.id); return x ? { ...t, con: mg(t.con, x.con), fml: mg(t.fml, x.fml), ex: mg(t.ex, x.ex), pri: x.pri, why: x.why, min: x.min } : t; })); tot.ch++; r.forEach((x) => { tot.con += x.con.length; tot.fml += x.fml.length; tot.ex += x.ex.length; tot.soft += [...x.con, ...x.fml, ...x.ex].filter((q) => q.soft).length; }); } mark("ok"); } catch (e) { mark("err"); tot.fail++; if (["cancelled", "rate_limited", "not_granted"].includes(e?.code)) { stop = true; setErr(aiError(e)); } } };
    const q = [...todo]; await Promise.all([0, 1].map(async () => { while (q.length && !stop) await one(q.shift()); })); setSum(tot); setSt("done");
    if (tot.ch) notify({ key: `doc:deep:${d.id}:${Date.now()}`, type: "doc", title: `Đã đọc xong ${cut(d.name, 50)}`, body: `${tot.con} khái niệm, ${tot.fml} công thức, ${tot.ex} bài tập`, to: `course-${k}` });
  };
  const i = o?.info, tog = (t) => { const n = new Set(offs); n.has(t) ? n.delete(t) : n.add(t); setOffs(n); };
  const Diff = ({ k, l, a, b }) => b != null && b !== "" && String(a ?? "") !== String(b) && html`<${Check} checked=${ap[k]} onChange=${(v) => setAp({ ...ap, [k]: v })}>${l}: ${a ? html`<s>${a}</s> thành ` : ""}<b>${b}</b><//>`;
  return html`<${Dialog} title="AI đọc tài liệu" close=${close} size="wide"><div class="body"><div class="mid stack">
    <p class="row"><${Icon} n="file-text" /><b class="cut">${d.name}</b><span class="mut sm">${d.pages} ${UNIT[d.unit]}</span></p>
    ${st === "idle" && html`<${Select} label="Thuộc môn" value=${cid} onChange=${setCid} options=${[["", "Để AI nhận diện môn"], ...courses().map((x) => [x.id, x.name])]} /><p class="ink2">${have.length ? `Môn này đã có ${have.length} chương. AI sẽ gắn trang của tài liệu mới vào đúng chủ đề, không tạo lại từ đầu.` : "AI tìm tên môn, tín chỉ, chuẩn đầu ra, cách tính điểm, chương, chủ đề và trọng tâm. Mục nào tài liệu không ghi sẽ để trống."}</p>${d.scan?.length > 0 && html`<p class="warn sm">${d.scan.length} trang là ảnh quét, AI sẽ đọc bằng hình (tối đa 40 trang mỗi lần, tốn nhiều hạn mức hơn).</p>`}<p class="sm mut">Dùng hạn mức Claude của bạn. Tài liệu chỉ gửi tới Claude để trả lời yêu cầu này.</p>`}
    ${st === "read" && html`<div class="stack g8" role="status"><div class="sk" style="height:10px"></div><p>${msg}</p></div>`}
    ${st === "review" && html`<div class="stack g8"><h3>Thông tin môn học</h3>${!cid && html`<${Input} label="Tên môn (tạo môn mới)" value=${name} onInput=${setName} />`}${cid && html`<${Diff} k="credits" l="Số tín chỉ" a=${c?.credits} b=${i.credits} /><${Diff} k="code" l="Mã môn" a=${c?.code} b=${i.code} />`}${i.assess.length > 0 && html`<${Check} checked=${cid ? ap.assess : true} disabled=${!cid} onChange=${(v) => setAp({ ...ap, assess: v })}>Cột điểm: ${i.assess.map((a) => `${a.name} ${a.w ?? "?"}%`).join(", ")}${Math.abs(sum(i.assess, (a) => a.w || 0) - 100) > 0.5 ? html` <span class="warn">(tổng ${sum(i.assess, (a) => a.w || 0)}%, cần soát lại)</span>` : ""}<//>`}${i.exam && html`<p class="sm"><b>Hình thức thi:</b> ${i.exam}</p>`}${i.missing.length > 0 && html`<p class="sm mut">Không thấy trong tài liệu: ${i.missing.join(", ")}.</p>`}${o.cut && html`<p class="sm warn">Câu trả lời bị cắt giữa chừng, phần cuối có thể thiếu.</p>`}${!o.whole && html`<p class="sm mut">Tài liệu dài: bước này đọc kỹ phần đầu và tiêu đề các trang sau. Bước tiếp theo đọc đủ từng chương.</p>`}</div>
      ${o.match.length > 0 && html`<p>Gắn nguồn vào <b>${o.match.length}</b> chủ đề đã có.</p>`}
      ${o.chapters.length > 0 && html`<div class="stack g8"><h3>${have.length ? "Chủ đề mới" : `${o.chapters.length} chương, ${sum(o.chapters, (h) => h.topics.length)} chủ đề`}</h3>${o.chapters.map((h) => html`<div class="stack g4"><b>Chương ${h.no}: ${h.title}</b>${h.topics.map((t) => html`<${Check} checked=${!offs.has(t.id)} onChange=${() => tog(t.id)}>${t.title}${t.pri === 3 ? html` <${Chip} tone="lemon">Trọng tâm<//>` : ""}<span class="mut sm">${t.src[0] ? ` ${UNIT[d.unit]} ${t.src[0].p}–${t.src[0].to}` : ""}</span><//>`)}</div>`)}</div>`}
      <${Check} checked=${deep} onChange=${setDeep}>Đọc kỹ luôn từng chương để lấy khái niệm, công thức, bài tập kèm số trang<//>`}
    ${(st === "deep" || (st === "done" && prog.length > 0)) && html`<ul class="lst">${prog.map((p) => html`<li><span class=${cx("st", p.s === "ok" && "s2", p.s === "run" && "s1")}><${Icon} n=${p.s === "ok" ? "check" : p.s === "err" ? "x" : p.s === "run" ? "refresh-cw" : "clock"} c="s" /></span><span class="tt">Chương ${p.no}: ${p.title}</span><span class="sm mut">${{ wait: "chờ", run: "đang đọc", ok: "xong", err: "lỗi" }[p.s]}</span></li>`)}</ul>`}
    ${st === "done" && sum_ && html`<div class="banner blue" style="margin:0"><${Icon} n="circle-check" /><span class="grow">${sum_.con != null ? `Rút ra ${sum_.con} khái niệm, ${sum_.fml} công thức, ${sum_.ex} bài tập.${sum_.soft ? ` ${sum_.soft} mục chưa khớp nguyên văn với trang, có viền đứt để bạn soát lại.` : " Mọi mục đều khớp với trang nguồn."}${sum_.fail ? ` ${sum_.fail} chương chưa đọc được, có thể chạy lại.` : ""}` : `Đã lưu cấu trúc ${sum_.ch} chương.`}</span></div>`}
    ${err && html`<p class="bad" role="alert">${err}</p>`}
  </div><footer>${st === "idle" && html`<${Btn} kind="pri" icon="sparkles" onClick=${start}>${err ? "Thử lại" : "Bắt đầu đọc"}<//>`}${["read", "deep"].includes(st) && html`<${Btn} icon="square" onClick=${() => ctl.current?.abort()}>Dừng<//>`}${st === "review" && html`<${Btn} disabled=${saving} onClick=${() => { setSt("idle"); setO(null); }}>Đọc lại<//><${Btn} kind="pri" busy=${saving} onClick=${save}>Duyệt và lưu<//>`}${st === "done" && html`<${Btn} onClick=${() => { close(); go(`course-${cid}`); }}>Mở môn học<//><${Btn} kind="pri" icon="route" onClick=${() => { close(); go("plan"); }}>Lập kế hoạch<//>`}</footer></div><//>`;
}
export const deepRead = (id) => openModal(Analyze, { id });
