// Bảng điểm gõ thẳng vào ô. Bố cục và màu theo mẫu bảng tính của sinh viên: ô tổng màu hồng, kỳ lẻ xanh lá, trung bình kỳ xanh dương.
import { html, Btn, Empty, Menu, useState, useRef, useEffect, openModal, cx, toast, fail, go } from "../ui.js";
import { list, get, put, add, patch, del } from "../store.js";
import { semesters, semester, settings, profile, saveProfile, sortSems, snapGpa } from "../data.js";
import { num, vn, uid, dmy, diffDays } from "../util.js";
import { classify, courseResult } from "../logic/gpa.js";
import { gradebook, readCell, readPaste, edgeTerms, freeName, slots, KEYS } from "../logic/gradebook.js";
import { semName, semOf, semKey, noGpaName } from "../logic/transcript.js";
import { CourseForm, SemesterForm, dropCourse, courseEmpty } from "../parts.js";

const MIN = 5; // kỳ mới có sẵn năm dòng để gõ
// Sống đến khi tải lại trang, nên đổi trang rồi quay lại vẫn còn chữ gõ dở.
const SLOT = new Map(); // học kỳ -> các dòng gõ thêm trong phiên này, giữ đúng chỗ đang gõ
const TXT = new Map(); // "mã dòng|cột" -> chữ chưa lưu: dòng mới gõ dở, hoặc ô gõ sai
const at = (id, k) => `${id}|${k}`, typed = (id, k) => (TXT.get(at(id, k)) || "").trim(), begun = (id) => KEYS.some((k) => typed(id, k)), wipe = (id) => KEYS.forEach((k) => TXT.delete(at(id, k)));

const shown = (x, k) => (!x.c ? "" : k === "name" ? x.c.name : k === "cr" ? vn(x.c.credits) : x.r.total != null ? vn(x.r.total) : x.r.byLetter ? x.r.letter : "");
const BLANK = { code: "", teacher: "", level: 3, difficulty: 3, examDate: "", examTime: "", examRoom: "", examMinutes: 90, targetScore: null, passMin: null, comps: [] };
const edit = (c, v) => { const old = Object.fromEntries(Object.keys(v).map((f) => [f, c[f] ?? null])); patch("courses", c.id, v); return () => { patch("courses", c.id, old); snapGpa(c.semesterId); }; };

export function Gradebook({ sc, onComps, onTab }) {
  const [, tick] = useState(0), [hot, setHot] = useState(null), box = useRef(), run = useRef({}), back = useRef([]), flush = useRef();
  const draw = () => tick((n) => n + 1), sems = semesters(), cur = semester(), g = gradebook(sems, list("courses"), sc, settings().base), { before, after } = edgeTerms(sems), here = sems.findIndex((s) => s.id === cur?.id);

  // Mỗi kỳ: các môn đã có, rồi tới các dòng gõ thêm. Dòng vừa thành môn vẫn đứng nguyên chỗ.
  const blocks = g.blocks.map((b, i) => {
    if (!b.sem) return { ...b, n: 0, rows: b.rows.map((x) => ({ ...x, id: x.c.id })) };
    const mine = new Map(b.rows.map((x) => [x.c.id, x])), ids = (SLOT.get(b.sem.id) || []).filter((id) => mine.has(id) || !get("courses", id)), fixed = b.rows.filter((x) => !ids.includes(x.c.id));
    const all = slots(ids, (id) => !mine.has(id) && !begun(id), fixed.length, MIN, uid, hot?.split("|")[0]); SLOT.set(b.sem.id, all);
    return { ...b, n: i + 1, rows: [...fixed, ...all.map((id) => mine.get(id) || {})].map((x, j) => ({ ...x, id: x.c?.id || all[j - fixed.length] })) };
  });

  const step = (fs) => { back.current = [...back.current, fs].slice(-60); draw(); return fs; };
  const undo = (fs = back.current.at(-1)) => { if (!fs || !back.current.includes(fs)) return; back.current = back.current.filter((x) => x !== fs); [...fs].reverse().forEach((f) => f()); draw(); };

  // Rời ô của môn đã có: chữ hợp lệ thì lưu. Điểm hay tín chỉ gõ sai thì giữ nguyên trong ô kèm lời báo, không lưu.
  const keep = (x, k) => {
    const t = TXT.get(at(x.id, k)); if (t === undefined || !get("courses", x.id)) return; if (t.trim() === shown(x, k) && !(k === "cr" && x.c.crGuess)) return TXT.delete(at(x.id, k)); // gõ lại đúng số tín chỉ tạm là đã xác nhận số đó
    const { v, err } = readCell(k, t, sc);
    if (err && !t.trim()) { TXT.delete(at(x.id, k)); return toast(k === "name" ? "Môn cần có tên nên app giữ tên cũ. Muốn bỏ môn này thì chọn Xóa môn ở nút ba chấm của dòng." : "Thiếu số tín chỉ thì không tính được trung bình, nên app giữ số cũ.", { ms: 6000 }); }
    if (err) return;
    TXT.delete(at(x.id, k)); step([edit(x.c, v)]); if (k !== "name") snapGpa(x.c.semesterId);
  };
  // Rời dòng mới: có số tín chỉ thì thành môn. Trả hàm hoàn tác, hoặc null khi chưa đủ để lưu.
  const make = (x, sem) => {
    if (!begun(x.id)) { wipe(x.id); return null; } if (!get("semesters", sem.id)) return null; // vừa đổi giữa dữ liệu mẫu và dữ liệu thật
    const cr = readCell("cr", typed(x.id, "cr"), sc), s = readCell("s", typed(x.id, "s"), sc); if (cr.err || s.err) return null;
    const cs = list("courses"), name = readCell("name", typed(x.id, "name") || freeName(cs.map((c) => c.name)), sc).v.name, now = Math.max(Date.now(), ...cs.map((c) => (c.createdAt || 0) + 1)); // dán nhiều dòng một lúc vẫn giữ đúng thứ tự
    add("courses", { ...BLANK, id: x.id, name, ...cr.v, ...s.v, semesterId: sem.id, status: sems.findIndex((y) => y.id === sem.id) < here ? "done" : "active", noGpa: noGpaName(name), color: cs.length % 8, createdAt: now });
    wipe(x.id); snapGpa(sem.id); return () => { del("courses", x.id); snapGpa(sem.id); };
  };
  const born = (x, sem) => { const u = make(x, sem); if (u) step([u]); };
  const leave = (e, b, x, k) => { setHot(null); if (x.c) keep(x, k); else if (!e.currentTarget.closest("tr").contains(e.relatedTarget)) born(x, b.sem); };
  // Rời trang giữa chừng cũng không mất: lưu những gì đã đủ, phần còn lại nằm chờ trong ô.
  flush.current = () => blocks.forEach((b) => b.rows.forEach((x) => (x.c ? KEYS.forEach((k) => TXT.has(at(x.id, k)) && TXT.get(at(x.id, k)).trim() && keep(x, k)) : begun(x.id) && make(x, b.sem))));
  useEffect(() => { const hide = () => document.visibilityState === "hidden" && box.current?.contains(document.activeElement) && document.activeElement.blur(); document.addEventListener("visibilitychange", hide); return () => { document.removeEventListener("visibilitychange", hide); flush.current(); }; }, []);

  const paste = (e, b, i, k) => {
    const m = readPaste(e.clipboardData?.getData("text/plain"), k); if (!m) return; e.preventDefault();
    const fs = [], rows = [...b.rows]; let bad = 0;
    m.forEach((r, j) => {
      let x = rows[i + j]; if (!x) { if (!b.sem) return; x = { id: uid() }; SLOT.get(b.sem.id).push(x.id); }
      if (x.c) { const v = {}; for (const [f, t] of Object.entries(r)) { const z = readCell(f, t, sc); if (z.err) bad++; else Object.assign(v, z.v); TXT.delete(at(x.id, f)); } if (Object.keys(v).length) fs.push(edit(x.c, v)); return; }
      for (const [f, t] of Object.entries(r)) TXT.set(at(x.id, f), t); if (!begun(x.id)) return; const u = make(x, b.sem); if (u) fs.push(u); else bad++;
    });
    if (fs.length) { step(fs); if (b.sem) snapGpa(b.sem.id); } else draw();
    toast(`Đã dán ${fs.length} dòng${bad ? `, còn ${bad} chỗ chưa đọc được` : ""}`, fs.length ? { action: "Hoàn tác", run: () => undo(fs) } : { err: true });
  };

  // Phím như bảng tính: Tab sang ô, Enter xuống dòng và về cột đã bắt đầu gõ, mũi tên lên xuống đổi dòng, Ctrl+Z hoàn tác.
  // Nút ba chấm không nằm trên đường Tab để gõ nhanh; phím menu hoặc Shift+F10 mở nó, như bấm chuột phải.
  const move = (el, d, k) => { const tr = [...box.current.querySelectorAll("tr[data-id]")], to = tr[tr.indexOf(el.closest("tr")) + d]?.querySelector(`[data-k="${k}"]`); if (to) to.focus(); else el.blur(); };
  const keys = (e) => {
    const k = e.target.dataset?.k; if (!k || e.isComposing) return; const id = e.target.closest("tr").dataset.id, key = e.key;
    if (key === "Tab") { if (!e.shiftKey && run.current.id !== id) run.current = { id, k }; }
    else if (key === "Enter" && !e.shiftKey && matchMedia("(hover:none)").matches) { e.preventDefault(); const nx = KEYS[KEYS.indexOf(k) + 1]; move(e.target, nx ? 0 : 1, nx || KEYS[0]); } // bàn phím điện thoại không có Tab: phím Tiếp đi hết dòng rồi mới xuống
    else if (key === "Enter") { e.preventDefault(); move(e.target, e.shiftKey ? -1 : 1, !e.shiftKey && run.current.id === id ? run.current.k : k); }
    else if (key === "ArrowDown" || key === "ArrowUp") { e.preventDefault(); move(e.target, key === "ArrowDown" ? 1 : -1, k); }
    else if (key === "Escape" && TXT.has(at(id, k))) { const el = e.target; e.preventDefault(); e.stopPropagation(); TXT.delete(at(id, k)); draw(); setTimeout(() => k !== "name" && el === document.activeElement && el.select(), 0); }
    else if (key === "ContextMenu" || (key === "F10" && e.shiftKey)) { const b = e.target.closest("tr").querySelector(".menu>button"); if (b) { e.preventDefault(); e.stopPropagation(); b.focus(); b.click(); } } // dừng tại đây, nếu không chính phím này đóng menu vừa mở
    else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && key.toLowerCase() === "z" && !TXT.has(at(id, k)) && back.current.length) { e.preventDefault(); undo(); }
  };

  const addTerm = async (w) => {
    const id = uid(); if (semesters().some((s) => semKey(semOf(s.name)) === semKey(w))) return; // bấm đúp không tạo hai kỳ trùng nhau
    try { if (!profile().semesterId && cur) await saveProfile({ semesterId: cur.id }); if (semesters().some((s) => semKey(semOf(s.name)) === semKey(w))) return; await put("semesters", { id, name: semName(w), start: "", end: "", order: sems.length + 1 }); await sortSems(); } catch (e) { return fail(e, "Chưa thêm được kỳ"); }
    step([() => { if (list("courses").some((c) => c.semesterId === id)) return toast("Kỳ này đã có môn nên không gỡ được. Xóa các môn trước.", { err: true }); del("semesters", id).then(sortSems); }]);
    setTimeout(() => box.current?.querySelector(`[data-sem="${id}"] [data-k="name"]`)?.focus(), 80);
  };
  const cut = (c) => { SLOT.set(c.semesterId, (SLOT.get(c.semesterId) || []).filter((x) => x !== c.id)); wipe(c.id); };
  const remove = async (c) => {
    const free = await courseEmpty(c.id); if (free === null) return toast("Chưa đọc được dữ liệu của môn này nên chưa xóa. Thử lại khi có mạng.", { err: true });
    if (!free) { await dropCourse(c); if (!get("courses", c.id)) cut(c); return draw(); } // môn đã có chương, tài liệu, buổi học: hỏi lại như ở trang của môn
    const sid = c.semesterId, old = { ...c }; cut(c); del("courses", c.id); snapGpa(sid);
    const fs = step([() => { put("courses", old); snapGpa(sid); }]); toast(`Đã xóa ${c.name}`, { action: "Hoàn tác", run: () => undo(fs) });
  };
  const more = (c) => [["list-tree", "Nhập điểm thành phần", () => onComps(c)], ["pencil", "Sửa môn", () => openModal(CourseForm, { c })], ["sigma", c.noGpa ? "Tính vào GPA" : "Không tính vào GPA", () => { step([edit(c, { noGpa: !c.noGpa })]); snapGpa(c.semesterId); }], ["book-open", "Mở trang của môn", () => go(`course-${c.id}`)], ["trash-2", "Xóa môn", () => remove(c), true]];

  if (!sems.length && !g.blocks.length) return html`<${Empty} title="Chưa có học kỳ nào" action=${html`<${Btn} kind="pri" icon="plus" onClick=${() => openModal(SemesterForm)}>Thêm học kỳ<//>`}>Thêm học kỳ đầu tiên, rồi gõ tên môn, tín chỉ và điểm vào bảng.<//>`;

  // Kết quả của dòng, tính luôn chữ đang gõ để điểm hệ 4 hiện ngay.
  const live = (x) => { const t = TXT.get(at(x.id, "s")); if (t === undefined) return x.r; const z = readCell("s", t, sc); return z.err || (!t.trim() && !x.c) ? null : courseResult({ ...x.c, ...z.v }, sc); };
  const wrong = (x, k) => (TXT.has(at(x.id, k)) && (x.c ? hot !== at(x.id, k) : begun(x.id) && !hot?.startsWith(x.id)) ? readCell(k, TXT.get(at(x.id, k)), sc).err : "");
  const say = (x) => {
    const lack = !x.c && begun(x.id) && !hot?.startsWith(x.id) && !typed(x.id, "cr"), er = lack ? "Thiếu số tín chỉ." : wrong(x, "cr") || wrong(x, "s"); if (er) return html`<span class="ms er" role="alert">Chưa lưu. ${er}</span>`; if (!x.c) return "";
    const t = x.off === "nogpa" ? "Không tính vào GPA" : x.off === "again" ? `Trùng tên hoặc học lại: toàn khóa tính ${sc.retake === "last" ? "lần học sau" : "lần điểm cao hơn"}` : x.c.crGuess ? "Số tín chỉ đang tạm, sửa theo đề cương" : x.r.byLetter ? "Chỉ có điểm chữ nên không vào trung bình hệ 10" : !x.r.complete && x.r.wDone ? `Mới có ${num(x.r.wDone, 0)}% điểm thành phần` : ""; return t && html`<span class="ms">${t}</span>`;
  };
  const cell = (b, x, i, k, label, hint) => {
    const v = TXT.get(at(x.id, k)) ?? shown(x, k), p = { "data-k": k, value: v, autocomplete: "off", "aria-label": x.c ? `${label} của ${x.c.name}` : `${label}, dòng ${i + 1} kỳ ${b.n}`, "aria-invalid": wrong(x, k) ? "true" : undefined, onInput: (e) => { TXT.set(at(x.id, k), e.target.value.replace(/\s*\n\s*/g, " ")); draw(); }, onFocus: (e) => { setHot(at(x.id, k)); if (k !== "name") e.target.select(); }, onBlur: (e) => leave(e, b, x, k), onPointerDown: () => (run.current = {}), onPaste: (e) => paste(e, b, i, k) };
    return k === "name" ? html`<span class="ta" data-v=${v || hint}><textarea rows="1" maxlength="120" enterkeyhint="next" placeholder=${hint} ...${p}></textarea></span>` : html`<input inputmode="decimal" enterkeyhint="next" ...${p} />`; // tên dài thì xuống dòng trong ô
  };
  const term = (b) => (b.sem ? html`<button type="button" class="link" title="Sửa học kỳ" onClick=${() => openModal(SemesterForm, { s: b.sem })}><b class="num">${b.n}</b><span>${b.sem.name.split(/,\s+/).map((t, i, a) => html`<i>${t}${i < a.length - 1 ? "," : ""}</i> `)}</span></button>${b.sem.id === cur?.id && html`<span class="now">đang học</span>`}${b.sem.start && b.sem.end && diffDays(b.sem.start, b.sem.end) > 366 && html`<span class="now off">xem lại ngày: kết thúc ${dmy(b.sem.end)}</span>`}` : html`<span>Chưa xếp học kỳ</span>`);
  const few = (b) => (b.missing.length ? (b.scored ? `Tạm tính trên ${vn(b.scored)}/${vn(b.credits)} tín chỉ. ` : "") + `Chưa có điểm: ${b.missing.slice(0, 3).map((c) => c.name).join(", ")}${b.missing.length > 3 ? ` và ${b.missing.length - 3} môn nữa` : ""}.` : b.scored ? `${classify(b.g4, sc)}, ${vn(b.scored)} tín chỉ` : "");
  const T = g.total, left = T.credits - T.scored, rank = T.scored ? classify(T.g4, sc) : "", sum = [
    T.missing.length && T.scored ? `Tạm tính trên ${vn(T.scored)} tín chỉ đã có điểm, còn ${T.missing.length} môn${left ? ` (${vn(left)} tín chỉ)` : ""} chưa có điểm.` : "",
    T.base && "Hệ 10 chưa gồm phần học trước khi dùng app, vì phần đó chỉ có GPA hệ 4.", T.byLetter > 0 && `Hệ 10 không gồm ${T.byLetter} môn chỉ có điểm chữ.`].filter(Boolean).join(" ");
  const tip = T.scored > 0 && html`<button type="button" class="link" style="color:var(--pri);text-decoration:underline" onClick=${() => onTab("up")}>Có nên học cải thiện?</button>`;
  const other = (w, t) => w && html`<${Btn} icon="plus" sm onClick=${() => addTerm(w)}>${t}: HK${w.k}, ${w.y}–${w.y + 1}<//>`;

  return html`<div class="gbw stack g12" ref=${box} onKeyDown=${keys}>
    <div class="row wrap sp"><p class="sm ink2">Gõ thẳng vào ô, app tự lưu và tự quy ra hệ 4 theo quy chế ở trên.<span class="kbd"> Enter xuống dòng, Tab sang ô, dán được khối chép từ Excel.</span></p><div class="row">${other(before, "Kỳ trước")}<${Btn} icon="undo-2" sm disabled=${!back.current.length} onClick=${() => undo()}>Hoàn tác<//></div></div>
    ${T.scored > 0 && html`<p class="sm slim">${sum} ${tip}</p>`}
    <table class="gb" aria-label="Bảng điểm các kỳ">
      <thead>
        <tr class="w"><th class="pk c1">Tổng</th><td class="no c2"></td><td class="pk c3 b num">${vn(T.credits)}</td><td class="no c4"></td><td class="no c5"></td><th class="pk c6">Điểm toàn khóa hệ 10</th><th class="pk c7 r">Điểm toàn khóa hệ 4</th></tr>
        <tr class="w"><td class="no sm" colspan="5">${[rank && `Xếp loại ${rank}.`, sum].filter(Boolean).join(" ")} ${tip}</td><td class="pk big num" data-t="g10">${num(T.g10, 2)}</td><td class="pk big num r" data-t="g4">${num(T.g4, 2)}</td></tr>
        <tr class="w hd"><th scope="col">Kỳ</th><th scope="col">Môn học</th><th scope="col">Tín chỉ</th><th scope="col">Điểm hệ 10</th><th scope="col">Điểm hệ 4</th><th scope="col">Điểm trung bình kỳ hệ 10</th><th scope="col">Điểm trung bình kỳ hệ 4</th></tr>
        <tr class="n hd"><th scope="col" class="c2">Môn học</th><th scope="col" class="c3">Tín chỉ</th><th scope="col" class="c4">Hệ 10</th><th scope="col" class="c5">Hệ 4</th></tr>
        <tr class="n"><th class="pk l">Toàn khóa${rank && html`<span>${rank}</span>`}</th><td class="pk big num">${vn(T.credits)}</td><td class="pk big num">${num(T.g10, 2)}</td><td class="pk big num">${num(T.g4, 2)}</td></tr>
      </thead>
      ${T.base && html`<tbody class="base"><tr><th class="w ky"><span>Trước đó</span></th><td class="f nm"><span class="tx">Kết quả trước khi dùng app <button type="button" class="link sm" style="color:var(--pri);text-decoration:underline" onClick=${() => onTab("goal")}>Sửa</button></span></td><td class="f num">${vn(T.base.credits)}</td><td class="f num">–</td><td class="f num">${num(T.base.gpa4, 2)}</td><td class="w bl num">–</td><td class="w bl num">${num(T.base.gpa4, 2)}</td></tr></tbody>`}
      ${blocks.map((b, i) => { const h = b.rows.length, note = few(b), first = b.rows.findIndex((x) => !x.c); return html`<tbody key=${b.sem?.id || "x"} data-sem=${b.sem?.id || ""} class=${i % 2 ? "" : "gn"}>
        <tr class="n band"><th colspan="2" scope="rowgroup"><div class="term">${term(b)}</div>${note && html`<span class="ms">${note}</span>`}</th><td class="bl num">${num(b.g10, 2)}</td><td class="bl num">${num(b.g4, 2)}</td></tr>
        ${b.rows.map((x, j) => { const r = live(x); return html`<tr key=${x.id} data-id=${x.id}>${j === 0 && html`<th class="w ky" scope="rowgroup" rowspan=${h}><div class="term">${term(b)}</div></th>`}
          <td class="f nm"><div class="nx">${cell(b, x, j, "name", "Tên môn", j === first ? "Tên môn" : "")}${x.c ? html`<${Menu} sm tabindex="-1" label=${`Thao tác với ${x.c.name}`} items=${more(x.c)} />` : html`<span class="gap"></span>`}</div>${say(x)}</td>
          <td class=${cx("f", wrong(x, "cr") && "no-ok", x.c?.crGuess && "gs")}>${cell(b, x, j, "cr", "Số tín chỉ")}</td><td class=${cx("f", wrong(x, "s") && "no-ok")}>${cell(b, x, j, "s", "Điểm hệ 10")}</td><td class=${cx("f num", r?.pass === false && "fl")} title=${r?.gp != null ? `Điểm ${r.letter}${r.pass === false ? ", không đạt" : ""}` : undefined}>${r?.gp != null ? vn(r.gp) : ""}</td>
          ${j === 0 && html`<td class="w bl num" data-t="g10">${num(b.g10, 2)}</td><td class="w bl num" data-t="g4">${num(b.g4, 2)}</td>`}${j === 1 && html`<td class="w no nt" colspan="2" rowspan=${h - 1}>${note}</td>`}</tr>`; })}</tbody>`; })}
    </table>
    <div class="row wrap">${other(after, "Kỳ sau")}<${Btn} sm onClick=${() => openModal(SemesterForm)}>Kỳ khác<//></div>
  </div>`;
}
