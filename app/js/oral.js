// Buổi vấn đáp đang chạy: giữ trạng thái khi tải lại trang, đọc câu hỏi, nghe trả lời, gọi AI chấm, lưu kết quả.
import { html, Card, Btn, IB, Icon, Chip, Empty, Loading, Math_, useState, useEffect, useRef, toast, ask, go, fail, cx, TOUCH, hush as clear } from "./ui.js";
import { S, store, mutate, ready, onStore } from "./store.js";
import { Page, WIN } from "./shell.js";
import * as Q from "./logic/oral.js";
import { review, isDue } from "./logic/srs.js";
import { applyResult } from "./logic/stats.js";
import { CORE, course, maps, setTopic, logStudy } from "./data.js";
import { oralMark, aiError, logDecision } from "./agents.js";
import { say, hush, prime, speaking, canSpeak, useVoice, useMic, joinText, soundSlot, Speed } from "./voice.js";
import { Src } from "./parts.js";
import { useTail } from "./chat.js";
import { T as timer } from "./timer.js";
import { ymd, monthKey, groupBy } from "./util.js";

const K = "slos:oral", MUTE = "slos:oralmute", ID = "oral", subs = new Set(), tell = () => subs.forEach((f) => f()), now = () => Date.now();
const kept = () => { try { const w = JSON.parse(localStorage.getItem(K) || "null"); return w?.v === 1 && w.log?.length && w.items?.length && w.items.every((x) => x.q && x.key?.length) ? w : null; } catch { return null; } };
let W = kept(), ctl = null, err = null, stage = 0, busy = "", drawn = false, still = false; const who = () => `${S.mode}:${S.uid || ""}`; // stage: trang hỏi đang mở, chỉ khi đó mới đọc thành tiếng. drawn: nền tảng giữ nút loa, nút tắt tiếng của app thôi dùng. still: máy chỉ cho đọc khi người dùng bấm
// Buổi của tài khoản khác, hoặc của dữ liệu mẫu, không hiện ở đây.
export const current = () => (W && W.who === who() ? W : null);
export const onOral = (f) => { subs.add(f); return () => subs.delete(f); };
const mute = (v) => { try { if (v === undefined) return !drawn && localStorage.getItem(MUTE) === "1"; localStorage.setItem(MUTE, v ? "1" : "0"); } catch { /* trình duyệt chặn */ } return !!v; };
function set(w) { W = w; try { w ? localStorage.setItem(K, JSON.stringify(w)) : localStorage.removeItem(K); } catch { /* trình duyệt chặn: buổi hỏi vẫn chạy, chỉ mất khi tải lại trang */ } tell(); }
addEventListener("storage", (e) => { if (e.key === K) { ctl?.abort(); W = kept(); tell(); } });

// Đang dở buổi khác thì hỏi trước khi thay. Trả về true khi được bắt đầu.
export async function clearWay() { const w = current(); return !w || w.mode === "done" || ask({ title: `Đang hỏi dở “${w.title}”`, body: `Mới tới câu ${w.i + 1}/${w.items.length}. Bắt đầu buổi mới thì phần đang dở không được lưu.`, ok: "Bắt đầu buổi mới", no: "Giữ buổi cũ", danger: true }); }
export function startOral(cfg, items) { flush(); prime(); clear(); ctl?.abort(); err = null; set(Q.begin({ ...cfg, who: who() }, items, now())); go("oral-go"); }
export const dropRun = () => { ctl?.abort(); hush(ID); err = null; set(null); };

// ---- Đọc thành tiếng ----
async function read(xs, w) { still = false; const r = await say(ID, Q.linesOf(xs, w), w.lang === "en" ? ["en", "vi"] : ["vi"]); if (r === "no_gesture") { still = true; tell(); } return r; }
// Đọc phần mới. Tắt tiếng hoặc máy không có giọng thì coi như đã đọc, chữ luôn có trên màn hình.
function voice() { const w = W, xs = w && stage ? Q.unsaid(w) : []; if (!xs.length) return; set(Q.said(w)); if (!mute() && canSpeak(w.lang)) read(xs, w); }
async function repeat() {
  const w = W, it = w.items[w.i]; if (!canSpeak(w.lang)) return toast("Ở đây chưa có giọng đọc. Câu hỏi đang hiện trên màn hình."); 
  const r = await read([w.mode === "self" ? { k: "ans", t: it.ans, i: w.i } : w.follow ? { k: "follow", t: w.follow, i: w.i } : { k: "q", t: it.q, i: w.i }], w); if (r === "busy") toast("Micro đang bật. Tắt micro rồi nghe.", { err: true });
}
const step = (w) => { set(w); voice(); };

// ---- Trả lời và chấm ----
async function mark() {
  const w = W, g = w.got[w.i], c = new AbortController(), same = () => W?.id === w.id && W.mode === "mark" && W.log.length === w.log.length; err = null; ctl = c; tell();
  try { const r = await oralMark({ course: course(w.courseId), title: w.title, item: w.items[w.i], answer: w.log[w.log.length - 1].t, before: g?.a || [], follow: w.follow, last: (g?.n || 0) + 1 >= Q.MAX.tries, lang: w.lang, signal: c.signal }); if (ctl === c) ctl = null; if (same()) return step(Q.marked(W, r, now())); } catch (e) { if (ctl === c) ctl = null; if (same()) err = e; }
  tell();
}
function answer(text, by) {
  const c = Q.command(text); hush(ID); if (c) return ({ repeat, stop: end }[c] || (() => step({ hint: Q.hint, skip: Q.skip, giveup: Q.giveUp }[c](W, now()))))();
  const w = Q.heard(W, text, by, now()); if (w === W) return; w.ai ? (set(w), mark()) : step(Q.reveal(w, now()));
}
// Lấy lại câu trả lời vừa rồi để sửa, trả về chữ đã gửi.
function takeBack() { const t = W.log[W.back.log]?.t || ""; ctl?.abort(); hush(ID); err = null; set(Q.undo(W, now())); return t; }
async function end() {
  const f = Q.finish(W, now()), n = Q.summary(f).n, left = W.items.length - n; hush(ID);
  if (left && !(await ask({ title: "Kết thúc buổi hỏi?", body: n ? `Còn ${left} câu chưa hỏi. Kết quả của ${n} câu đã trả lời vẫn được lưu.` : "Chưa trả lời câu nào nên buổi này không được lưu lại.", ok: "Kết thúc", no: "Hỏi tiếp" }))) return;
  ctl?.abort(); err = null; if (n) return step(Q.finish(W, now())); set(null); go("oral");
}

// ---- Lưu: kết quả buổi hỏi, mức hiểu từng chủ đề, lịch ôn của thẻ nhớ, số phút học ----
// Xong câu cuối vẫn sửa được câu máy nghe nhầm, nên chỉ lưu khi rời trang hỏi. Đóng app trước đó thì lần mở sau lưu tiếp.
// Mọi phép ghi đều làm lại được mà không cộng hai lần, nên chỉ đánh dấu đã lưu khi kho nhận hết.
function flush() { const w = current(); if (w?.mode !== "done" || w.saved || stage || !ready(...CORE)) return; if (busy !== w.id) save(w); else if (!S.saving && !S.failed.length) set({ ...w, saved: true }); }
onStore(flush);
async function save(w) {
  const s = Q.summary(w), day = ymd(new Date(w.last)), d = { ...Q.compact(w), date: day, at: w.last }, { items, ...row } = d, M = maps().topics, out = []; busy = w.id; set({ ...w, back: null }); if (!s.n) return;
  out.push(store("oral_answers", w.id, d, true), mutate("oral_sessions", monthKey(day), (m) => ({ items: [...(m?.items || []).filter((x) => x.id !== w.id), row] })));
  for (const [t, r] of Q.byTopic(w)) if (M.has(t)) out.push(setTopic(M.get(t).h.courseId, t, (p) => (p.oral === w.id ? p : { ...applyResult(p, r.ok, r.total, day), oral: w.id })));
  // Thẻ đến hạn được xếp lịch ôn tiếp theo kết quả. Thẻ chưa đến hạn giữ nguyên lịch cũ.
  const G = { ok: 2, near: 1, no: 0 }, cards = items.filter((x) => x.deck && x.v in G);
  for (const [k, xs] of groupBy(cards, (x) => x.deck)) { const v = new Map(xs.map((x) => [x.card, G[x.v]])); out.push(mutate("flashcards", k, (x) => (x ? { ...x, cards: x.cards.map((c) => (v.has(c.id) && isDue(c) ? { ...c, s: review(c.s, v.get(c.id), day) } : c)) } : undefined))); }
  if (!timer.on) out.push(logStudy({ id: w.id, date: day, at: new Date(w.last).getHours() * 60 + new Date(w.last).getMinutes(), min: s.min, courseId: w.courseId || null, topicId: d.topicIds[0] || null, kind: "oral" })); // đang chạy đồng hồ học thì đồng hồ tự ghi, không ghi hai lần
  if (w.ai) out.push(logDecision("exam", "Hỏi vấn đáp", `${w.title}: đúng ${s.ok}/${s.n} câu`));
  await Promise.all(out).catch((e) => fail(e, "Chưa lưu được kết quả vấn đáp"));
}

// ---- Màn hình ----
const Turn = ({ x, w }) => {
  const g = w.got[x.i], en = w.lang === "en" ? "en" : undefined, m = g?.v && Q.MARK[g.v];
  if (x.k === "q") return html`<div class="msg oq"><div class="row wrap g8"><b class="sm ink2">Câu ${x.i + 1}</b>${m && html`<${Chip} tone=${m[1] || "gray"}>${m[0]}<//>`}${m && w.items[x.i].src && html`<${Src} s=${w.items[x.i].src} />`}</div><p lang=${en}><${Math_} t=${x.t} /></p></div>`;
  if (x.k === "me") return html`<p class="msg me" lang=${en}>${x.t}</p>`;
  if (x.k === "ans" || x.k === "fix") return html`<div class="msg oa"><span class="sm ink2">${x.k === "ans" ? Q.ansName(w) : "Nói đúng hơn"}</span><p lang=${en}><${Math_} t=${x.t} /></p></div>`;
  return html`<div class=${cx("msg", x.k === "end" && "b")}>${x.k === "follow" ? html`<b>Hỏi thêm: </b>` : x.k === "hint" ? html`<b>Gợi ý: </b>` : null}<span lang=${x.k === "follow" ? en : undefined}><${Math_} t=${x.t} /></span></div>`;
};
// Chừa chỗ cho nút loa mà claude.ai tự vẽ trên Safari, Firefox và điện thoại.
function Slot({ on }) { const r = useRef(), [has, setHas] = useState(false); useEffect(() => { let un = null, live = true, got = false; soundSlot(r.current, (e) => { got = drawn = true; if (live) on(e.on); }).then((f) => { if (!live) return f?.(); un = f; setHas(!!f); if (f && !got) { drawn = true; on(false); } }); return () => { live = drawn = false; un?.(); }; }, []); return html`<span ref=${r} class="slot" style=${has ? "width:40px" : ""}></span>`; }

export default function Run() {
  const [, f] = useState(0), [snd, setSnd] = useState(null), w = current(), lang = w?.lang || "vi", [v, setV] = useState(""), [part, setPart] = useState(""), val = useRef(""), drop = useRef(false), redo = useRef(false), [log, tail] = useTail([w?.log.length, !!ctl, err, w?.mode]), box = useRef(); useVoice(); val.current = v;
  const can = canSpeak(lang), send = (t, by) => { redo.current = false; setV(""); tail(); answer(t, by); };
  const m = useMic(lang, { onText: (t) => { val.current = joinText(val.current, t); setV(val.current); }, onPart: setPart, onEnd: (why) => { const no = drop.current; drop.current = false; if (no) return setV(""); if (!["stopped", "viewer_stopped"].includes(why) || W?.mode !== "ask") return; const t = val.current.trim(); t ? send(t, "voice") : toast("Chưa nghe được gì. Bấm micro rồi nói lại."); } });
  // Vừa bấm Nghe nhầm mà nói lại luôn thì lời mới thay lời cũ; đã gõ sửa hoặc micro bị ngắt giữa chừng thì nối tiếp.
  const talk = () => { if (m.on) return m.stop(); hush(ID); if (redo.current) { redo.current = false; val.current = ""; setV(""); } m.open(); }, ready_ = ready(...CORE);
  useEffect(() => { const g = () => f((n) => n + 1); subs.add(g); stage++; return () => { subs.delete(g); stage--; hush(ID); flush(); }; }, []);
  // Vào trang, hoặc vừa tìm thấy giọng đọc: đọc phần chưa đọc, không có thì đọc lại câu đang hỏi.
  useEffect(() => { if (!w || !can) return; if (Q.unsaid(w).length) voice(); else if (w.mode === "ask" && !mute()) repeat(); }, [can, !!w]);
  useEffect(() => { if (!can && w && Q.unsaid(w).length) set(Q.said(w)); });
  useEffect(() => { const k = (e) => { if (e.code !== "Space" || e.repeat || e.ctrlKey || e.altKey || e.metaKey || !m.can || W?.mode !== "ask" || e.target.closest?.("input,textarea,select,button,a,dialog,summary,[role=dialog]")) return; e.preventDefault(); talk(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); });
  useEffect(() => { const e = box.current; if (e) { e.style.height = "auto"; e.style.height = Math.min(140, e.scrollHeight) + "px"; } }, [v, part, w?.mode]);
  if (S.mode === "boot" || !ready_) return html`<${Page} title="Vấn đáp" back="oral"><${Loading} n=${2} /><//>`;
  if (!w) return html`<${Page} title="Vấn đáp" back="oral"><${Card}><${Empty} title="Không có buổi hỏi nào đang dở" action=${html`<a class="btn pri" href="#oral">Bắt đầu buổi mới</a>`} /><//><//>`;
  const st = speaking(ID), n = w.items.length, done = w.mode === "done", shown = m.on ? joinText(v, part) : v, last = w.log[w.back?.log], fix = () => { const t = takeBack(); setV(t); redo.current = true; setTimeout(() => box.current?.focus(), 0); };
  const note = m.st === "starting" ? "Đang bật micro…" : m.st === "listening" ? "Đang nghe bạn nói. Nói xong thì bấm lần nữa." : m.st === "finishing" ? "Đang chép nốt lời bạn nói…" : st ? (m.can ? "Đang đọc. Bấm micro là trả lời được ngay." : "Đang đọc.") : snd === false && !mute() ? "Bấm nút loa phía trên để nghe AI hỏi." : still && can && !mute() ? "Bấm Đọc lại để nghe AI đọc tiếp." : m.can ? `Bấm micro rồi trả lời${TOUCH ? "" : ", hoặc nhấn phím cách"}.` : TOUCH ? "Bấm nút micro trên bàn phím điện thoại để nói, hoặc gõ." : WIN ? "Gõ câu trả lời, hoặc nhấn phím Windows và H để nói. Enter là gửi." : "Gõ câu trả lời rồi nhấn Enter.";
  return html`<${Page} title=${w.title} back="oral"><section class="card ora" aria-label="Buổi vấn đáp">
    <header class="row g8"><b class="num">${done ? `${n} câu` : `Câu ${w.i + 1}/${n}`}</b><span class="dots grow" role="img" aria-label=${`Đã xong ${Math.min(w.i, n)} trên ${n} câu`}>${w.items.map((x, i) => html`<i class=${cx(w.got[i]?.v, i === w.i && "cur")}></i>`)}</span><${Slot} on=${(on) => { setSnd(on); if (on && W?.mode === "ask") repeat(); }} />${can && snd === null && html`<${IB} icon=${mute() ? "volume-x" : "volume-2"} label=${mute() ? "Bật giọng đọc" : "Tắt giọng đọc"} onClick=${() => { const q = !mute(); mute(q); if (q) hush(ID); else if (w.mode === "ask") repeat(); f((k) => k + 1); }} />`}${can && html`<${Speed} />`}${!done && html`<${Btn} sm onClick=${end}>Kết thúc<//>`}</header>
    <div class="log" ref=${log} role="log" aria-live=${can && !mute() ? "off" : "polite"} tabindex="0" aria-label="Câu hỏi và trả lời">${w.log.map((x, i) => html`<${Turn} key=${i} x=${x} w=${w} />${last && i === w.back.log && html`<button type="button" class="link sm ofix" onClick=${fix}>${last.by === "voice" ? "Nghe nhầm? Sửa lại" : "Sửa câu trả lời"}</button>`}`)}</div>
    <footer>${done ? html`<div class="row wrap"><a class="btn pri xl" href=${`#oral-r-${w.id}`}>Xem kết quả</a><a class="btn xl" href="#oral">Buổi mới</a></div>`
      : w.mode === "mark" ? (ctl ? html`<div class="row"><span class="grow ink2" role="status">Đang chấm câu trả lời…</span><${Btn} sm icon="square" onClick=${() => ctl?.abort()}>Dừng<//></div>` : html`<p class="sm bad" role="alert">${err ? aiError(err) : "Câu trả lời này chưa chấm xong."}</p><div class="row wrap"><${Btn} kind="pri" icon="refresh-cw" onClick=${mark}>Chấm lại<//><${Btn} icon="eye" onClick=${() => { err = null; step(Q.reveal(W, now())); }}>Xem đáp án, tự chấm<//></div>`)
      : w.mode === "self" ? html`<p class="ink2">So với đáp án, bạn trả lời thế nào?</p><div class="rate c3">${["ok", "near", "no"].map((k) => html`<button type="button" class=${`t-${Q.MARK[k][1]}`} onClick=${() => { hush(ID); step(Q.selfMark(W, k, now())); }}>${Q.MARK[k][0]}</button>`)}</div>`
      : html`${m.can && html`<button type="button" class=${cx("omic", m.on && "on")} aria-pressed=${String(m.on)} aria-label=${m.on ? "Nói xong, gửi câu trả lời" : "Bấm để trả lời bằng giọng nói"} disabled=${m.st === "finishing"} onClick=${talk}><${Icon} n=${m.on ? "square" : "mic"} /></button>`}<p class="sm ink2 onote" role="status">${st && html`<i class="eq" aria-hidden="true"><b></b><b></b><b></b></i>`}${note}</p>
        <div class="ask"><textarea ref=${box} rows="1" lang=${lang} readonly=${m.on} aria-label="Câu trả lời" placeholder=${m.on ? "Lời bạn nói hiện ở đây" : "Hoặc gõ câu trả lời"} value=${shown} onInput=${(e) => { redo.current = false; setV(e.target.value); }} onKeyDown=${(e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !m.on) { e.preventDefault(); v.trim() && send(v.trim(), "text"); } }}></textarea>${m.on ? html`<${IB} icon="x" label="Bỏ, không gửi" onClick=${() => { drop.current = true; m.stop(); }} />` : html`<${IB} icon="send" label="Gửi câu trả lời" disabled=${!v.trim()} onClick=${() => send(v.trim(), "text")} />`}</div>
        <div class="row wrap g8 ocmd">${st ? html`<${Btn} sm icon="square" onClick=${() => hush(ID)}>Dừng đọc<//>` : can && html`<${Btn} sm icon="volume-2" disabled=${m.on} onClick=${repeat}>Đọc lại<//>`}<${Btn} sm icon="lightbulb" disabled=${m.on} onClick=${() => { hush(ID); step(Q.hint(W, now())); }}>Gợi ý<//><${Btn} sm icon="circle-help" disabled=${m.on} onClick=${() => { hush(ID); step(Q.giveUp(W, now())); }}>Không biết<//><${Btn} sm icon="skip-forward" disabled=${m.on} onClick=${() => { hush(ID); step(Q.skip(W, now())); }}>Bỏ qua<//></div>`}</footer></section><//>`;
}
