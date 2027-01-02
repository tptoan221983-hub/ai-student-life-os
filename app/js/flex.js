// Dời lịch khi bận: hiểu câu nói, hiện bản so sánh, chỉ áp dụng khi sinh viên xác nhận.
import { html, Btn, Check, Icon, IB, Dialog, Area, useState, useMemo, toast, fail, cx, When, openModal } from "./ui.js";
import { proposeMoves, moveSessions, dropSessions, setSession, session, titleOf, course, put, del, settings, tasks, notify, active, workSessions, openTasks, occs, fitLog } from "./data.js";
import { parseBusy } from "./logic/nl.js";
import { parseBusyAI, aiError, logDecision } from "./agents.js";
import { Mic } from "./voice.js";
import { today, hm, toMin, dayName, relDay, dur, dm, dow, nowMin, uid, addDays } from "./util.js";

const EX = ["Hôm nay tôi bận từ 14h đến 20h", "Ngày mai tôi có việc đột xuất", "Tuần này tôi không thể học vào buổi tối", "Tôi muốn nghỉ một ngày", "Tôi chưa hoàn thành bài tập hôm qua"];

// most: khung hẹp của trợ lý chỉ hiện vài buổi đầu, phần còn lại gập lại, và chỉ nhắc ngày nào vượt mức.
export function MovesView({ r, most = 0 }) {
  const cap = settings().plan.maxDaily, over = (d) => (cap[dow(d)] ? (r.load[d] || 0) - cap[dow(d)] : 0) > 0, days = [...new Set(r.moves.map((m) => m.to.date))].sort().filter((d) => !most || over(d)), n = most && r.moves.length > most + 1 ? most : r.moves.length;
  const row = (m) => html`<li key=${m.id}><span><b>${titleOf(m.s)}</b><br /><span class="mut">${course(m.s.courseId)?.name || "Việc riêng"}${r.hit.includes(m.id) ? "" : r.gave?.has(m.id) ? ", nhường chỗ cho việc gấp hơn" : ", dời theo để giữ thứ tự bài"}</span></span>${r.fresh?.has(m.id) ? html`<span class="sm mut">Buổi mới</span>` : html`<s class="num">${relDay(m.s.date)}<br />${hm(m.s.start)}–${hm(m.s.end)}</s>`}<${Icon} n="arrow-right" c="s" /><span class="num"><b>${relDay(m.to.date)}</b><br />${hm(m.to.start)}–${hm(m.to.end)}${m.shrink ? html` <span class="warn">rút còn ${dur(m.to.end - m.to.start)}</span>` : ""}</span></li>`;
  return html`<div class="stack">
    ${n > 0 && html`<ul class="diff">${r.moves.slice(0, n).map(row)}</ul>`}${r.moves.length > n && html`<details><summary class="sm" style="cursor:pointer">Xem ${r.moves.length - n} buổi còn lại</summary><ul class="diff" style="padding-top:10px">${r.moves.slice(n).map(row)}</ul></details>`}
    ${r.unplaced.length > 0 && html`<div class="banner rose" style="margin:0"><${Icon} n="triangle-alert" /><div class="grow"><b>${r.unplaced.length} buổi chưa có chỗ xếp</b>${r.unplaced.map((u) => html`<br />${titleOf(u.s)}: ${u.why}`)}<br />Các buổi này được giữ ở mục “Chờ xếp”, không bị xóa.</div></div>`}
    ${r.risks.length > 0 && html`<div class="stack g4">${r.risks.map((k) => { const t = k.taskId && tasks().find((x) => x.id === k.taskId); if (k.level === "late") return html`<p class="sm row top warn"><${Icon} n="flag" c="s" />“${t?.title}” đã quá hạn ${dm(t.due)}. App xếp giờ làm bù và không đổi hạn nộp, hãy hỏi giảng viên về việc nộp trễ.</p>`; return html`<p class=${cx("sm row top", k.level === "high" ? "bad" : "warn")}><${Icon} n="flag" c="s" />${t ? `“${t.title}” hạn ${dm(t.due)}` : `Kỳ thi ${course(k.courseId)?.name || ""}`}: ${k.level === "high" ? "có nguy cơ không kịp" : "chỉ còn sát hạn, không còn ngày dự phòng"}.</p>`; })}</div>`}
    ${days.length > 0 && html`<p class="sm mut">Giờ học sau khi dời: ${days.map((d, i) => { const h = r.load[d] || 0, k = cap[dow(d)], o = k ? h - k : 0; return html`${i ? "; " : ""}<span class=${o > 0 ? "warn" : undefined}>${relDay(d)} ${dur(h)}${k ? ` trên ${dur(k)}` : ""}${o > 0 ? `, vượt mức bạn đặt ${dur(o)}` : ""}</span>`; })}.</p>`}
    ${(r.official || []).length > 0 && html`<p class="sm warn row top"><${Icon} n="info" c="s" />Giờ bận đè lên lịch chính thức: ${r.official.map((o) => `${o.title} ${relDay(o.date)} ${hm(o.start)}`).join("; ")}. App không tự đổi các lịch này.</p>`}
  </div>`;
}
// "Đã thêm 1 buổi, dời 4 buổi": buổi mới và buổi phải nhường chỗ là hai chuyện khác nhau, không gộp làm một số.
export const movesDone = (r) => { const n = r.moves.filter((m) => r.fresh?.has(m.id)).length, k = r.moves.length - n; return n || k ? `Đã ${[n && `thêm ${n} buổi`, k && `dời ${k} buổi`].filter(Boolean).join(", ")}` : ""; };
// Trả về hàm hoàn tác: gỡ giờ bận và buổi mới, đưa các buổi bị dời về chỗ cũ.
export async function applyMoves(r, busy, label) {
  const ids = busy.map(() => uid()), old = [...new Set([...r.moves.map((m) => m.id), ...r.unplaced.map((u) => u.s.id)])].filter((id) => !r.fresh?.has(id)).map(session).filter(Boolean);
  await Promise.all(busy.map((b, i) => put("timetables", { id: ids[i], kind: "busy", title: label || "Bận", date: b.date, start: hm(b.start), end: hm(Math.min(1439, b.end)), source: "flex" })));
  await moveSessions([...r.moves.map((m) => m.to), ...r.unplaced.filter((u) => r.fresh?.has(u.s.id)).map((u) => ({ ...u.s, status: "waiting" }))]);
  for (const u of r.unplaced) if (!r.fresh?.has(u.s.id)) await setSession(u.s.id, { status: "waiting" });
  logDecision("schedule", "Sinh viên duyệt lịch đã dời", `${r.moves.length} buổi dời${r.unplaced.length ? `, ${r.unplaced.length} buổi chờ xếp` : ""}`);
  for (const k of r.risks.filter((x) => x.level === "high")) { const t = k.taskId && tasks().find((x) => x.id === k.taskId); notify({ key: `risk:move:${k.taskId || k.courseId}:${today()}`, type: "risk", title: t ? `“${t.title}” có nguy cơ trễ hạn` : `Kỳ thi ${course(k.courseId)?.name || ""} có nguy cơ không kịp ôn`, body: "Một buổi học không còn chỗ xếp trước hạn.", to: "plan" }); }
  return async () => { await Promise.all(ids.map((id) => del("timetables", id))); if (r.fresh?.size) await dropSessions([...r.fresh]); if (old.length) await moveSessions(old); };
}

// Việc đến hạn vào các ngày đó, hoặc quá hạn trong tuần, mà chưa xong và chưa có buổi làm nào sắp tới.
export function undone(ds) {
  const t = today(), m = nowMin(), late = openTasks().filter((k) => k.due && (k.due < t || (k.due === t && toMin(k.dueTime || "23:59") < m)) && k.due >= addDays(t, -14)), busy = new Set(active().filter((s) => s.kind === "task" && (s.status === "waiting" || s.date > t || (s.date === t && s.end > m) || ds.includes(s.date))).map((s) => s.taskId));
  const free = late.filter((k) => !busy.has(k.id)), hit = free.filter((k) => ds.includes(k.due)); return (hit.length ? hit : free.filter((k) => k.due >= addDays(t, -7))).filter((k) => workSessions(k).length);
}
export function BusyDialog({ close, text: t0 = "", ids = null, fresh: f0 = null, title }) {
  const [text, setText] = useState(t0), [wins, setWins] = useState(null), [mode, setMode] = useState(ids || f0 ? "ids" : null), [target, setTarget] = useState(ids || (f0 ? [] : null)), [fresh, setFresh] = useState(f0 || []), [note, setNote] = useState(""), [busy, setBusy] = useState(false), [label, setLabel] = useState("Bận"), [keep, setKeep] = useState(true);
  const read = async (tx = text) => {
    setNote(""); setBusy(true);
    let r = parseBusy(tx, today());
    if (!r) try { const a = await parseBusyAI(tx); r = a.intent ? a : null; if (a.ask) setNote(a.ask); } catch (e) { setNote(`Chưa hiểu câu này. Thêm ngày và giờ bên dưới. (${aiError(e)})`); }
    setBusy(false);
    if (!r || (r.intent !== "missed" && !r.items?.length)) { setMode("busy"); setWins([{ date: today(), start: 1080, end: 1200 }]); return setNote((n) => n || "Chưa rõ thời gian. Sửa lại ngày và giờ cho đúng."); }
    if (r.intent === "missed") { const ds = r.dates || r.items.map((x) => x.date), miss = active().filter((s) => s.status === "planned" && ds.includes(s.date) && (s.date < today() || s.end < nowMin())), un = undone(ds); if (!miss.length && !un.length) return setNote("Ngày đó không có buổi học nào bị bỏ lỡ, cũng không có bài tập quá hạn nào chưa xong."); setTarget(miss.map((s) => s.id)); setFresh(un.flatMap(workSessions)); setWins([]); setMode("ids"); return; }
    setLabel(r.intent === "rest" ? "Nghỉ" : "Bận"); setTarget(null); setFresh([]); setWins(r.items); setMode("busy");
    if (r.unsure) setNote(r.unsure === "end" ? "Bạn chưa nói giờ kết thúc, tạm tính 2 tiếng. Sửa lại nếu khác." : "Bạn chưa nói giờ, tạm tính bận cả ngày. Sửa lại nếu chỉ bận vài tiếng.");
  };
  useMemo(() => { if (t0 && !ids && !f0) queueMicrotask(() => read(t0)); }, []);
  const clean = (wins || []).filter((w) => w.date && w.end > w.start), r = useMemo(() => (mode === "ids" ? proposeMoves({ ids: target, fresh, keepOrder: keep }) : mode === "busy" && clean.length ? proposeMoves({ busy: clean, keepOrder: keep }) : null), [mode, JSON.stringify(wins), target, fresh, keep]);
  const set = (i, x) => setWins(wins.map((w, k) => (k === i ? { ...w, ...x } : w)));
  const many = wins && wins.length > 3;
  return html`<${Dialog} title=${title || (f0 ? "Xếp giờ làm việc này" : ids ? "Xếp lại buổi học" : "Tôi bận")} close=${close} size=${r ? "wide" : ""}><div class="body"><div class="mid stack">
    ${!ids && !f0 && html`<form class="stack g8" onSubmit=${(e) => { e.preventDefault(); read(); }}><${Area} label="Nói với app bạn bận lúc nào" value=${text} onInput=${setText} rows="2" placeholder=${EX[0]} /><div class="row wrap">${EX.map((x) => html`<button type="button" class="chip" onClick=${() => { setText(x); read(x); }}>${x}</button>`)}</div><div class="row"><${Mic} value=${text} onText=${setText} /><button class="btn pri" disabled=${busy || !text.trim()}>${busy ? "Đang đọc" : "Xem lịch mới"}</button></div></form>`}
    ${note && html`<p class="sm warn row top" role="status"><${Icon} n="info" c="s" />${note}</p>`}
    ${mode === "busy" && wins && html`<div class="stack g8"><h3>App hiểu là bạn ${label === "Nghỉ" ? "nghỉ" : "bận"}</h3>${(many ? wins.slice(0, 7) : wins).map((w, i) => html`<div class="row wrap win" key=${i}><${When} sm must style="width:150px" type="date" aria-label="Ngày" min=${today()} value=${w.date} onInput=${(v) => set(i, { date: v })} /><${When} sm must style="width:112px" type="time" aria-label="Từ" value=${hm(w.start)} onInput=${(v) => set(i, { start: toMin(v) })} /><span>đến</span><${When} sm must late style="width:112px" type="time" aria-label="Đến" value=${hm(w.end)} onInput=${(v) => set(i, { end: toMin(v) })} /><span class="sm mut">${w.date ? dayName(w.date) : ""}</span>${w.date && !(w.end > w.start) && html`<span class="sm bad" role="alert">Giờ kết thúc phải sau giờ bắt đầu. Bận qua đêm thì tách thành hai khung.</span>`}<${IB} sm icon="x" label="Bỏ khung này" onClick=${() => setWins(wins.filter((_, k) => k !== i))} /></div>`)}${many && wins.length > 7 && html`<p class="sm mut">Và ${wins.length - 7} khung nữa, đến ${dayName(wins.at(-1).date)}.</p>`}<div><${Btn} sm icon="plus" onClick=${() => setWins([...wins, { date: wins.at(-1)?.date || today(), start: 1080, end: 1200 }])}>Thêm khung bận<//></div></div>`}
    ${r && html`<div class="stack g12"><h3>${!r.hit.length ? "Không buổi học nào bị ảnh hưởng" : r.fresh.size === r.hit.length ? `${r.hit.length} buổi cần thêm vào lịch` : r.fresh.size ? `${r.hit.length - r.fresh.size} buổi học cần xếp lại, ${r.fresh.size} buổi làm bài cần thêm` : `${r.hit.length} buổi học ${mode === "ids" ? "cần xếp lại" : "bị ảnh hưởng"}`}</h3>${(r.extra > 0 || !keep) && html`<${Check} checked=${keep} onChange=${setKeep}>Dời theo vài buổi cùng môn để vẫn học đúng thứ tự bài<//>`}${r.swapped && html`<p class="sm warn row top"><${Icon} n="info" c="s" />Theo lịch này, có bài sau được học trước bài trước nó.</p>`}${r.hit.length > 0 ? html`<${MovesView} r=${r} />` : html`<p class="ink2">App chỉ ghi khung bận vào lịch để các kế hoạch sau tránh ra.</p>`}</div>`}
  </div>${r && html`<footer><${Btn} onClick=${() => close()}>Giữ lịch cũ<//><${Btn} kind="pri" onClick=${async () => { close(true); try { await applyMoves(r, mode === "busy" ? clean : [], label); toast(r.moves.length ? movesDone(r) : r.unplaced.length ? `${r.unplaced.length} buổi chuyển sang Chờ xếp` : "Đã ghi khung bận"); const gym = mode === "busy" && clean.flatMap((w) => occs(w.date, w.date).filter((x) => x.kind === "fit" && x.start < w.end && w.start < x.end && !fitLog(x.ev.fit)))[0]; if (gym) toast(`${gym.title} ${relDay(gym.date).toLowerCase()} rơi vào giờ bận`, { action: "Dời buổi tập", run: () => import("./fitform.js").then((m) => openModal(m.MoveFit, { orig: gym.ev.fit })) }); } catch (e) { fail(e, "Chưa lưu được lịch mới"); } }}>${r.hit.length ? "Áp dụng lịch mới" : "Ghi vào lịch"}<//></footer>`}</div><//>`;
}
export const Waiting = ({ open }) => { const w = active().filter((s) => s.status === "waiting"); if (!w.length) return null; return html`<div class="banner rose"><${Icon} n="clock" /><span class="grow"><b>${w.length} buổi chờ xếp:</b> ${w.slice(0, 3).map(titleOf).join("; ")}${w.length > 3 ? "…" : ""}</span><${Btn} sm onClick=${() => open(w.map((s) => s.id))}>Tìm chỗ lại<//></div>`; };
