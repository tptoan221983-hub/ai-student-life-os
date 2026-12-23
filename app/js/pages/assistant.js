// Trợ lý AI: trả lời từ dữ liệu thật; mọi thay đổi đều qua nút xác nhận.
import { html, IB, Btn, useState, useEffect, useRef, Md, openModal, toast, go, useStore } from "../ui.js";
import { useChat, useTail } from "../chat.js";
import { stateText, sessions, titleOf, openTasks, course, courses, progOf, scriptOf, dueCards } from "../data.js";
import { assistant, aiError } from "../agents.js";
import { today, hm, relDay, leftText, toMin, dur, diffDays, norm } from "../util.js";
import { lag } from "../logic/stats.js";
import { TaskForm, srcClick } from "../parts.js";
import { BusyDialog } from "../flex.js";
import { Mic, Listen } from "../voice.js";

export const SUGGEST = ["Hôm nay tôi cần học gì?", "Tôi còn bao nhiêu deadline?", "Môn nào đang bị chậm tiến độ?", "Hãy sắp xếp lại lịch học tuần này", "Tôi nên ôn môn nào trước?"];

// Trả lời bằng phép tính tại chỗ khi không gọi được AI.
export function localAnswer(q) {
  const t = today(), n = norm(q);
  if (/hom nay|can hoc gi/.test(n)) { const ss = sessions().filter((s) => s.date === t && s.status === "planned"); return ss.length ? `Hôm nay còn ${ss.length} buổi:\n${ss.map((s) => `- **${hm(s.start)}–${hm(s.end)}** ${course(s.courseId)?.name || ""}: ${titleOf(s)}. ${scriptOf(s).goal}`).join("\n")}` : "Hôm nay không còn buổi tự học nào trong kế hoạch."; }
  if (/deadline|han nop|bai tap/.test(n)) { const o = openTasks(); return o.length ? `Còn ${o.length} việc chưa xong:\n${o.slice(0, 10).map((k) => `- ${k.title}: ${k.due ? `${relDay(k.due)} ${k.dueTime || ""} (${leftText(k.due, toMin(k.dueTime || "23:59"))})` : "chưa có hạn"}`).join("\n")}` : "Không còn deadline nào chưa xong."; }
  if (/cham|tut/.test(n)) { const l = courses().map((c) => ({ c, l: lag(c.id, sessions(), t) })).filter((x) => x.l.miss).sort((a, b) => b.l.miss - a.l.miss); return l.length ? l.map((x) => `- **${x.c.name}** chậm ${x.l.miss} buổi, khoảng ${dur(x.l.min)}`).join("\n") : "Chưa môn nào chậm so với kế hoạch."; }
  if (/on mon nao|uu tien|truoc/.test(n)) { const r = courses().filter((c) => c.examDate && c.examDate >= t).map((c) => ({ c, d: diffDays(t, c.examDate), p: progOf(c.id) })).sort((a, b) => a.d - b.d + (a.p.pct - b.p.pct) / 10); return r.length ? `Nên ưu tiên **${r[0].c.name}**: còn ${r[0].d} ngày tới kỳ thi, mới xong ${r[0].p.pct}% chủ đề.\n\n${r.slice(1, 4).map((x) => `- ${x.c.name}: còn ${x.d} ngày, xong ${x.p.pct}%`).join("\n")}` : `Chưa môn nào có ngày thi. ${dueCards().length ? `Trước mắt ôn ${dueCards().length} flashcard đến hạn.` : "Nhập ngày thi ở mục Môn học để được xếp ưu tiên."}`; }
  return null;
}

export function Composer({ onSend, busy, stop, placeholder, extra, value, setValue }) {
  const r = useRef(); useEffect(() => { const e = r.current; e.style.height = "auto"; e.style.height = Math.min(160, e.scrollHeight) + "px"; }, [value]);
  const send = () => { const t = value.trim(); if (t && !busy) { setValue(""); onSend(t); } };
  return html`<div class="ask">${extra}<textarea ref=${r} rows="1" aria-label=${placeholder} placeholder=${placeholder} value=${value} onInput=${(e) => setValue(e.target.value)} onKeyDown=${(e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } }}></textarea><${Mic} value=${value} onText=${setValue} />${busy ? html`<${IB} icon="square" label="Dừng" onClick=${stop} />` : html`<${IB} icon="send" label="Gửi" onClick=${send} disabled=${!value.trim()} />`}</div>`;
}

export function Drawer({ first, close }) {
  useStore(); const chat = useChat("assistant"), turns = chat.turns, [v, setV] = useState(""), [live, setLive] = useState(null), ctl = useRef(), [log, tail] = useTail([turns, live]), started = useRef(false);
  useEffect(() => { chat.box.current?.first.then((t) => { if (first && !started.current) { started.current = true; send(first, t || []); } }); const k = (e) => { if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("dialog[open]")) { e.preventDefault(); close(); } }; addEventListener("keydown", k); return () => { removeEventListener("keydown", k); ctl.current?.abort(); }; }, []);
  async function send(text, base = turns) {
    const b = chat.box.current, t = [...base, chat.add(b, { role: "user", content: text })]; tail(); setLive(""); ctl.current = new AbortController();
    try { const r = await assistant({ state: stateText(), turns: t, onText: setLive, signal: ctl.current.signal }); chat.add(b, { role: "assistant", content: r.text || "Mình đã chuẩn bị đề xuất bên dưới.", action: r.action }); }
    catch (e) { const l = e.code !== "cancelled" && localAnswer(text); if (l || e.text || e.code !== "cancelled") chat.add(b, { role: "assistant", content: l || e.text || aiError(e), local: !!l, err: !l }); }
    setLive(null); chat.keep(b);
  }
  const Act = ({ a }) => a.type === "busy" ? html`<${Btn} sm kind="soft" icon="calendar-x" onClick=${() => openModal(BusyDialog, { text: a.text })}>Xem lịch mới rồi xác nhận<//>` : a.type === "task" ? html`<${Btn} sm kind="soft" icon="plus" onClick=${() => openModal(TaskForm, { draft: { title: a.title || "", due: /^\d{4}-\d\d-\d\d$/.test(a.due || "") ? a.due : "", courseId: courses().find((c) => norm(c.name) === norm(a.course))?.id || "" } })}>Thêm việc: ${a.title}<//>` : html`<${Btn} sm kind="soft" icon="arrow-right" onClick=${() => { close(); go(a.to || "home"); }}>Mở trang<//>`;
  return html`<aside class="drawer" role="dialog" aria-label="Trợ lý AI"><div class="row"><h2 class="grow">Trợ lý AI</h2>${turns.length > 0 && html`<${IB} icon="trash-2" label="Xóa hội thoại" onClick=${() => { const undo = chat.clear(); toast("Đã xóa hội thoại", { action: "Hoàn tác", run: undo }); }} />`}<${IB} icon="x" label="Đóng" onClick=${close} /></div>
    <div class="chat"><div class="log" ref=${log} onClick=${srcClick}>${!turns.length && live == null && html`<p class="ink2">Hỏi về lịch, deadline, tiến độ hoặc điểm. Trợ lý chỉ đọc dữ liệu bạn đã lưu và không tự sửa gì khi bạn chưa xác nhận.</p>`}
      ${turns.map((m, i) => m.role === "user" ? html`<p class="msg me" key=${i}>${m.content}</p>` : html`<div class="msg stack g8" key=${i}><${Md} t=${m.content} />${m.local && html`<span class="xs mut">Tính trực tiếp từ dữ liệu, không dùng AI.</span>`}${m.action && html`<div><${Act} a=${m.action} /></div>`}<div><${Listen} bare id=${`as-${i}`} text=${m.content} /></div></div>`)}
      ${live != null && html`<div class="msg">${live ? html`<${Md} t=${live} />` : html`<span class="mut">Đang đọc dữ liệu của bạn…</span>`}</div>`}</div>
      <div class="stack g8">${turns.length < 2 && live == null && html`<div class="row wrap">${SUGGEST.map((s) => html`<button class="chip" onClick=${() => send(s)}>${s}</button>`)}</div>`}<${Composer} value=${v} setValue=${setV} onSend=${send} busy=${live != null} stop=${() => ctl.current?.abort()} placeholder="Hỏi trợ lý" /></div></div></aside>`;
}
