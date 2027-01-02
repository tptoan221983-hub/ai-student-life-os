// Trợ lý: nói hoặc gõ điều cần làm, app làm ngay. Việc quan trọng thì hỏi lại trước, việc vừa làm thì hoàn tác được.
// Assistant luôn có mặt ở mọi trang và giữ micro, vì micro chỉ bật được ngay trong cú bấm. Brain giữ hội thoại và chạy lệnh. View chỉ vẽ khung khi đang mở.
import { html, IB, Btn, Icon, Dialog, useState, useEffect, useRef, Md, openModal, toast, go, useStore, cx, TOUCH } from "../ui.js";
import { useChat, useTail } from "../chat.js";
import { courses, openTasks, titleOf, docInfo } from "../data.js";
import { assistant, aiError, logDecision } from "../agents.js";
import { brief, briefReady, courseHere, finder, perform, attempt, tell, day, LONG, PRIV } from "../act.js";
import { check, quick, quickLoose, answer, wantsUndo, doing, visible, CAN } from "../logic/command.js";
import { aloud } from "../logic/speak.js";
import { today, nowMin, uid, cut, dur, dm, hm, norm } from "../util.js";
import { TaskForm, srcClick } from "../parts.js";
import { MovesView, BusyDialog } from "../flex.js";
import { Wizard } from "./plan.js";
import { route, setAssistantOpener, setTalker } from "../shell.js";
import { Mic, Listen, Slot, useVoice, useMic, canSpeak, say, hush, prime, speaking, joinText } from "../voice.js";

// Bấm là hỏi ngay, nên chỉ để câu hỏi và câu chỉ đưa ra đề xuất. Câu làm thay đổi dữ liệu nằm trong bảng ví dụ, bấm vào thì chép xuống ô chữ để sửa.
export const SUGGEST = ["Hôm nay tôi cần học gì?", "Tôi còn bao nhiêu deadline?", "Môn nào đang bị chậm tiến độ?", "Hãy sắp xếp lại lịch học tuần này", "Tôi nên ôn môn nào trước?"];

const ID = "as", PAUSE = 1800, WAIT = 10000, MUTE = "slos:asmute"; // ngừng nói 1,8 giây thì gửi; 10 giây không nghe thấy gì thì tắt micro
const mute = (v) => { try { if (v === undefined) return localStorage.getItem(MUTE) === "1"; localStorage.setItem(MUTE, v ? "1" : "0"); } catch { /* trình duyệt chặn */ } return !!v; };
const phone = () => matchMedia("(max-width:860px)").matches, cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : ""), dot = (s) => (/[.!?…]$/.test(s) ? s : s + ".");
// Đang vấn đáp hoặc đang tập theo hướng dẫn: micro và góc màn hình thuộc về trang đó.
const away = (r) => ["oral", "fit"].includes(r.name) && r.args[0] === "go";
let woke = false; const wake = () => { if (!woke) { woke = true; prime(); } }; // iPhone chỉ cho đọc thành tiếng nếu lần đầu gọi ngay trong cú bấm

export function Composer({ onSend, busy, stop, placeholder, extra, value, setValue, hot, drop, talk, box }) {
  // hot: lời đang nghe, hiện thay chữ đang gõ. talk: nút nói của trợ lý, không có thì dùng nút nói thay gõ.
  const own = useRef(), r = box || own, shown = hot ?? value; useEffect(() => { const e = r.current; e.style.height = "auto"; e.style.height = Math.min(160, e.scrollHeight) + "px"; }, [shown]);
  const send = () => { const t = value.trim(); if (t && !busy && hot == null) { setValue(""); onSend(t); } };
  return html`<div class="ask">${extra}<textarea ref=${r} rows="1" readonly=${hot != null} aria-label=${placeholder} placeholder=${hot != null ? "Lời bạn nói hiện ở đây" : placeholder} value=${shown} onInput=${(e) => setValue(e.target.value)} onKeyDown=${(e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } }}></textarea>${talk || html`<${Mic} value=${value} onText=${setValue} />`}${hot != null ? html`<${IB} icon="x" label="Bỏ, không gửi" onClick=${drop} />` : busy ? html`<${IB} icon="square" label="Dừng" onClick=${stop} />` : html`<${IB} icon="send" label="Gửi" onClick=${send} disabled=${!value.trim()} />`}</div>`;
}

// ---- Luôn có mặt: nút gọi, micro, mở và đóng khung ----
export function Assistant({ r }) {
  const [open, setOpen] = useState(false), [used, setUsed] = useState(false), [part, setPart] = useState(""), [said, setSaid] = useState(""), me = useRef({ text: "", wait: [], tm: 0, drop: false, busy: false }).current; useVoice();
  const later = (ms) => { clearTimeout(me.tm); me.tm = setTimeout(() => me.mic.stop(), ms); }, show = () => { setUsed(true); setOpen(true); me.open = true; };
  const m = useMic("vi", {
    onText: (t) => { me.text = joinText(me.text, t); setSaid(me.text); later(PAUSE); }, onPart: (t) => { setPart(t); if (t) later(PAUSE); },
    onEnd: (why) => { clearTimeout(me.tm); const t = me.text.trim(), no = me.drop; me.text = ""; me.drop = false; setSaid(""); if (no) return; if (!["stopped", "viewer_stopped"].includes(why)) return void (t && me.fill?.(t)); t ? give(t, true) : toast("Chưa nghe được gì. Bấm micro rồi nói lại."); },
  }); me.mic = m;
  useEffect(() => { if (m.st === "listening") later(WAIT); else clearTimeout(me.tm); }, [m.st]);
  const give = (t, voice) => { show(); me.send ? me.send(t, voice) : me.wait.push([t, voice]); };
  me.show = (t) => { wake(); show(); if (t) give(t, false); else me.focus = true; };
  me.talk = () => { if (m.on) return void m.stop(); wake(); show(); if (!m.can || me.busy || away(route())) { me.focus = true; return; } hush(); me.text = ""; me.drop = false; setSaid(""); setPart(""); m.open(); };
  me.hide = (talking) => { me.open = false; if (m.on) { me.drop = true; m.stop(); } if (!talking) hush(ID); setOpen(false); }; // talking: cất khung nhưng đọc nốt câu đang đọc
  useEffect(() => { setAssistantOpener((t) => me.show(t)); setTalker(() => me.talk()); return () => { clearTimeout(me.tm); hush(ID); }; }, []);
  return html`${!open && !away(r) && html`<button type="button" class="fab" aria-label=${m.can ? "Nói với trợ lý" : "Mở trợ lý"} title=${m.can ? "Nói với trợ lý" : "Mở trợ lý"} onClick=${() => me.talk()}><${Icon} n="mic" /></button>`}${used && html`<${Brain} me=${me} open=${open} m=${m} hot=${m.on ? joinText(said, part) : null} />`}`;
}

// ---- Hội thoại và chạy lệnh ----
function Brain({ me, open, m, hot }) {
  useStore(); const chat = useChat("assistant"), turns = chat.turns, [v, setV] = useState(""), [live, setLive] = useState(null), [, f] = useState(0), draw = () => f((n) => n + 1);
  // more: nút và cách hoàn tác của từng lượt, chỉ giữ trong lần mở app này. pend: điều đang chờ trả lời. queue: các điều hỏi sau đó. jobs: việc chạy nền.
  const R = useRef({ more: new Map(), undos: [], queue: [], jobs: new Map(), pend: null, ctl: null, codes: null, up: false }).current; R.turns = turns;
  useEffect(() => { chat.box.current?.first.then((t) => { R.up = true; const w = me.wait.splice(0); if (w.length) send(...w.at(-1), t || []); }); return () => { R.ctl?.abort(); R.jobs.forEach((j) => j.ctl.abort()); me.send = null; }; }, []);
  me.send = (t, voice) => (R.up ? send(t, voice) : void me.wait.push([t, voice])); me.fill = (t) => { setV(joinText(v, t)); me.focus = true; draw(); };

  const working = (on, s = "") => { me.busy = on; setLive(on ? { t: "", s } : null); };
  // Đọc thành tiếng khi sinh viên vừa nói. Chữ luôn có trên màn hình.
  const read = (xs, voice) => { const t = xs.filter(Boolean).map(dot).join(" "); if (voice && t && !mute() && canSpeak()) say(ID, [{ text: aloud(t) }]); };
  const spoken = (a) => a && [a.t, a.body, a.note, ...(a.rows || []).map(([k, x, y]) => `${k} từ ${x} thành ${y}`), a.sum];
  // Thêm một lượt của trợ lý, kèm những gì chỉ sống trong lần mở app này.
  function post(x, { undo = [], links = [], ask = null, voice, said } = {}) {
    const b = chat.box.current; if (!b) return null; const t = chat.add(b, { role: "assistant", content: "", ...x, ...(ask ? { wait: ask.t } : {}) });
    if (undo.length || links.length) R.more.set(t.id, { undo, links }); if (undo.length) R.undos.push({ id: t.id, list: undo, did: (x.did || []).filter((d) => d.ok) }); R.pend = ask ? { id: t.id, ask } : null;
    read(said || [x.content, ...(x.did || []).map((d) => d.t), ...(spoken(ask) || [])], voice); chat.keep(b); draw(); return t;
  }
  // Gom kết quả của nhiều lệnh thành một lượt trả lời.
  function bag() {
    const g = { did: [], undo: [], links: [], says: [], ask: null, later: [], priv: false, to: "", note: "", nav: false };
    g.take = (act, r) => {
      if (!r) return; if (r.links) g.links.push(...r.links); if (r.nav) g.nav = true;
      if (r.err) g.did.push({ ok: false, act, t: dot(cap(r.err)), ...(PRIV.has(act) ? { priv: true } : {}) });
      else if (r.info != null) { g.says.push(r.info); g.priv ||= !!r.priv; g.to ||= r.to || ""; g.note ||= r.note || ""; g.cut ||= !!r.cut; }
      else if (r.t) { g.did.push({ ok: true, act, t: r.t, ...(r.to && !r.nav ? { to: r.to } : {}), ...(r.priv ? { priv: true } : {}) }); if (r.undo) g.undo.push(r.undo); if (r.next) g.later.push(async () => { const n = r.next(); return { act, ...(n?.err ? n : { ask: n }) }; }); }
    };
    return g;
  }
  // Lấy điều kế tiếp cần hỏi. Tính lại đúng lúc hỏi, vì câu trả lời trước có thể đã làm lịch khác đi.
  async function nextAsk(g) { while (!g.ask && R.queue.length) { const r = await R.queue.shift()(); if (r?.ask) g.ask = { ...r.ask, act: r.act }; else if (r) { const n = g.later.length; g.take(r.act, r); R.queue.unshift(...g.later.splice(n)); } } }
  const here = () => courseHere(route());
  const X = ({ late, at, ctl, step } = {}) => ({
    signal: (ctl || R.ctl)?.signal, step: step || ((s) => setLive((l) => ({ t: l?.t || "", s }))), live: (t) => setLive({ t, s: "" }), leave: () => me.hide(),
    // Việc chạy nền xong mà sinh viên đã sang trang khác hay đang mở khung nào đó thì không tự nhảy trang.
    go: (to, name) => { if (late && (!me.open || location.hash !== at || document.querySelector("dialog[open]"))) return { t: "" }; go(to); return { t: name ? `Đã mở ${name}.` : "", nav: true }; },
  });
  // Chạy lần lượt các lệnh. Lệnh phải hỏi thì chỉ hỏi từng điều một.
  async function carry(acts, { text = "", lam, priv, voice, local, warn } = {}) {
    const g = bag(), find = finder(R.codes, here()); let bg = 0; R.queue = [];
    for (const raw of acts) {
      const c = check(raw, find); if (c.err) { g.take(c.act, { err: c.act && doing(c.act) !== c.act ? `${doing(c.act)}: ${c.err}` : c.err }); continue; } if (c.act === "undo") { g.take("undo", await takeBack()); continue; } if (LONG.has(c.act)) { job(c, voice); bg++; continue; }
      const r = await perform(c, X()); if (r?.ask) { if (g.ask) g.later.push(async () => ({ act: c.act, ...(await perform(c, X())) })); else g.ask = { ...r.ask, act: c.act }; } else g.take(c.act, r);
    }
    R.queue = g.later.splice(0); await nextAsk(g); const content = [text, ...g.says].filter(Boolean).join("\n\n"), empty = !content && !g.did.length && !g.ask;
    post({ content: empty ? (bg ? "Mình làm ở nền, xong sẽ báo ở đây. Bạn cứ dùng app bình thường." : warn || "Mình chưa rõ cần làm gì. Nói cụ thể hơn một chút nhé.") : content, did: g.did, ...(lam ? { lam } : {}), ...(g.priv || priv ? { priv: true } : {}), ...(local ? { local: true } : {}), ...(g.to ? { to: g.to } : {}), ...(g.note || (!empty && warn) ? { note: [g.note, warn].filter(Boolean).join(" ") } : {}), ...(g.cut ? { cut: true } : {}) }, { ...g, voice: voice && !g.did.some((d) => d.ok && ["oral", "fit_start"].includes(d.act)) }); // vào vấn đáp hay buổi tập thì nhường tiếng cho trang đó
    const ok = g.did.filter((d) => d.ok && !d.priv && d.act !== "open" && d.act !== "timer"); if (ok.length) logDecision("assistant", "Làm theo lời bạn", ok.map((d) => d.t).join(" "));
    if (g.nav && phone() && !g.ask && !g.says.length && text.length < 90 && !g.did.some((d) => !d.ok)) me.hide(true); // điện thoại: nhường chỗ cho trang vừa mở, trừ khi còn câu trả lời cần đọc
  }
  function job(c, voice) {
    const id = uid(), j = { id, ctl: new AbortController(), s: `${doing(c.act)}: đang bắt đầu…` }, over = () => { R.jobs.delete(id); draw(); }; R.jobs.set(id, j); draw();
    perform(c, X({ late: true, at: location.hash, ctl: j.ctl, step: (s) => { j.s = s; draw(); } })).then((r) => { over(); const g = bag(); g.take(c.act, r); if (g.did.some((d) => d.ok)) logDecision("assistant", "Làm theo lời bạn", g.did.map((d) => d.t).join(" ")); keepAsk(() => post({ did: g.did }, { ...g, voice })); if (!me.open) toast(cut(r.err ? dot(cap(r.err)) : r.t, 120), r.err ? { err: true } : { action: "Mở", run: () => go(r.to), ms: 9000 }); },
      () => { over(); keepAsk(() => post({ did: [{ ok: false, act: c.act, t: `${doing(c.act)}: đã dừng theo ý bạn, chưa lưu gì.` }] })); });
  }
  const keepAsk = (fn) => { const p = R.pend; fn(); if (p) { R.pend = p; draw(); } }; // việc nền báo xong không làm mất điều đang chờ trả lời

  async function think(hist, voice) {
    setLive({ t: "", s: "Đang đọc yêu cầu…" }); R.ctl = new AbortController(); await briefReady(); const b = brief(route()); R.codes = b.codes;
    const a = await assistant({ state: b.text, turns: hist, voice, onText: (t) => setLive({ t, s: "" }), signal: R.ctl.signal });
    // Câu chỉ ghi số liệu riêng mà phải nhờ Claude hiểu: các lượt sau không gửi lại câu đó, lệnh và kết quả.
    const lam = a.acts.filter((x) => !PRIV.has(x?.act)), priv = a.acts.length > 0 && !lam.length, u = hist.at(-1); if (priv && u?.at) u.priv = true;
    await carry(a.acts, { text: a.text, lam: lam.length ? cut(JSON.stringify(lam), 4000) : "", priv, voice, warn: a.bad ? "Claude viết lệnh sai định dạng nên app chưa làm gì. Nói lại giúp mình." : a.cut || a.short ? "Yêu cầu dài quá nên có thể còn sót lệnh. Xem lại danh sách trên rồi nói tiếp phần thiếu." : "" });
  }
  async function send(text, voice, base) {
    if (me.busy) return toast("Trợ lý đang làm việc trước. Đợi một chút hoặc bấm Dừng."); const b = chat.box.current; if (!b) return; const p = R.pend, yes = p ? answer(text) : null, U = (x) => chat.add(b, { role: "user", content: text, ...x }); hush(ID);
    if (yes !== null) { U(); return settle(yes, voice, true); } R.pend = null; R.queue = []; // đang chờ trả lời mà nói sang chuyện khác thì coi như bỏ
    if (wantsUndo(text)) { U(); working(true, "Đang hoàn tác…"); const g = bag(); g.take("undo", await takeBack()); working(false); return void post({ did: g.did }, { voice }); }
    const ctx = { t: today(), m: nowMin(), courses: courses(), tasks: openTasks().map((k) => ({ id: k.id, name: k.title })) }, q = quick(text, ctx), hist = [...(base || R.turns), U(q?.acts?.every((a) => PRIV.has(a.act)) ? { priv: true } : {})]; working(true);
    try { if (q) await local(q, voice, text); else await think(hist, voice); } catch (e) { await failed(e, text, ctx, voice); }
    working(false); R.ctl = null;
  }
  async function local(q, voice, text) { if (q.acts) return carry(q.acts, { voice, local: true }); await briefReady(); post({ content: tell(q), local: true, q: text }, { voice }); }
  // Không gọi được Claude: câu quen thuộc vẫn chạy, câu khác thì nói rõ vì sao.
  async function failed(e, text, ctx, voice) {
    if (e?.code === "cancelled") return void post({ content: visible(e.text) || "Đã dừng. Chưa làm gì." }); if (!e?.code) console.error("Trợ lý hỏng:", e?.message); const part_ = visible(e?.text), q = !part_ && quickLoose(text, ctx);
    if (q) return local(q, voice, text); post({ content: part_ ? `${part_}\n\nCâu trả lời bị ngắt giữa chừng nên app chưa làm lệnh nào.` : aiError(e), err: !part_, ...(part_ ? {} : { note: "Không có Claude thì các câu lệnh quen thuộc vẫn chạy. Bấm Ví dụ để xem." }) }, { voice });
  }
  // Trả lời điều đang chờ. typed: trả lời bằng lời, nên cần một câu đáp lại.
  async function settle(yes, voice, typed) {
    const p = R.pend; if (!p || me.busy) return; R.pend = null; const g = bag(); working(true, yes ? "Đang lưu…" : ""); hush(ID);
    if (yes) { g.take(p.ask.act, await attempt(p.ask.act, p.ask.run).catch((e) => ({ err: aiError(e) }))); R.queue.unshift(...g.later.splice(0)); } else if (typed || !p.ask.soft) g.did.push({ ok: true, act: "keep", t: p.ask.soft ? "Để sau." : "Giữ nguyên, chưa đổi gì." });
    await nextAsk(g); R.queue.push(...g.later.splice(0)); working(false); if (g.did.length || g.ask) post({ did: g.did }, { ...g, voice }); else draw();
  }
  // Hoàn tác lượt gần nhất còn hoàn tác được.
  async function takeBack() {
    const u = R.undos.at(-1); if (!u) return { err: "không có việc nào để hoàn tác. Chỉ hoàn tác được việc trợ lý vừa làm trong lần mở app này" };
    const r = await attempt("undo", async () => { for (const back of [...u.list].reverse()) await back(); return null; }); if (r?.err) return { err: `chưa hoàn tác được: ${r.err}` }; R.undos.pop(); const x = R.more.get(u.id); if (x) x.undone = true; const d = u.did[0];
    return { t: `Đã hoàn tác: ${u.did.length > 1 ? `${u.did.length} việc vừa làm` : d?.priv ? doing(d.act).toLowerCase() : cut(String(d?.t || "việc vừa làm").replace(/^Đã /, "").split(/\.\s/)[0].replace(/\.$/, ""), 140)}.` };
  }
  const back = async () => { if (me.busy) return; R.pend = null; R.queue = []; working(true, "Đang hoàn tác…"); const g = bag(); g.take("undo", await takeBack()); working(false); post({ did: g.did }); };
  // Nút đi kèm một kết quả: mở khung hay mở trang thì làm luôn, không thêm lượt mới.
  const press = async (x) => { if (typeof x === "function") return x(); const c = check(x, finder(R.codes, here())); if (c.err) return toast(c.err, { err: true }); const r = await perform(c, X()); if (r.ask || r.undo) { const g = bag(); if (r.ask) g.ask = { ...r.ask, act: c.act }; else g.take(c.act, r); post({ did: g.did }, g); } else if (r.err) toast(dot(cap(r.err)), { err: true }); else if (phone()) me.hide(); };
  const deeper = async (t) => { if (me.busy) return; const i = R.turns.findIndex((x) => x.id === t.id); R.pend = null; R.queue = []; working(true); try { await think([...R.turns.slice(0, i), ...(R.turns[i - 1]?.role === "user" ? [] : [{ role: "user", content: t.q }])], false); } catch (e) { if (e?.code !== "cancelled") post({ content: aiError(e), err: true }); } working(false); R.ctl = null; };
  const P = { me, m, hot, turns, live, v, setV, R, send: (t) => { wake(); send(t, false); }, settle: (y) => settle(y, false), back, press, deeper, stop: () => R.ctl?.abort(), clear: () => { R.pend = null; R.queue = []; const undo = chat.clear(); toast("Đã xóa hội thoại", { action: "Hoàn tác", run: undo }); } };
  return open ? html`<${View} ...${P} />` : null;
}

// ---- Khung hội thoại ----
const more = (xs, n) => xs.length > n && html`<li class="sm mut">và ${xs.length - n} buổi nữa</li>`;
function PlanBit({ d }) {
  const { p, cmp: c } = d; return html`<dl class="asd"><div><dt>Số buổi</dt><dd>${p.sessions.length}</dd></div><div><dt>Giờ tự học</dt><dd>${dur(p.minutes)}</dd></div><div><dt>Đến ngày</dt><dd>${dm(p.sessions.at(-1).date)}</dd></div></dl>${c && html`<p class="sm">So với lịch đang dùng: giữ nguyên ${c.same} buổi, đổi giờ ${c.moved}, thêm ${c.added}, bỏ ${c.gone.length}.</p>`}${p.short.length > 0 && html`<p class="sm bad">Không đủ giờ trước hạn ở ${p.short.length} chỗ. Bấm Xem chi tiết để biết là phần nào.</p>`}<ul class="sm stack g4">${p.sessions.slice(0, 4).map((s) => html`<li><span class="num ink2">${cap(day(s.date))}, ${hm(s.start)}</span> ${titleOf(s)}</li>`)}${more(p.sessions, 4)}</ul>`;
}
function Ask({ a, settle, busy, R }) {
  const wide = async () => { if (await openModal(Wizard, { at: 2, cfg0: a.plan.cfg })) { R.pend = null; } };
  return html`<section class="qa" aria-label="Chờ bạn quyết định"><b>${a.t}</b>${a.body && html`<p class="sm">${a.body}</p>`}${a.note && html`<p class="sm warn">${a.note}</p>`}${a.rows && html`<ul class="qch">${a.rows.map(([k, x, y]) => html`<li><span class="mut sm">${k}</span><s>${x}</s><${Icon} n="arrow-right" c="s" /><b>${y}</b></li>`)}</ul>`}${a.moves && html`<${MovesView} r=${a.moves} most=${3} />`}${a.plan && html`<${PlanBit} d=${a.plan} />`}
    <div class="row wrap"><${Btn} sm kind=${a.danger ? "dan pri" : "pri"} disabled=${busy} onClick=${() => settle(true)}>${a.ok || "Đồng ý"}<//><${Btn} sm disabled=${busy} onClick=${() => settle(false)}>${a.no || "Thôi"}<//>${a.plan && html`<${Btn} sm disabled=${busy} onClick=${wide}>Xem chi tiết<//>`}</div></section>`;
}
// Nút của các lượt lưu từ bản trước, khi trợ lý còn chỉ đề xuất.
const Old = ({ a }) => a.type === "replan" ? html`<${Btn} sm kind="soft" icon="route" onClick=${() => openModal(Wizard, { at: 2 })}>Xem lịch mới rồi xác nhận<//>` : a.type === "busy" ? html`<${Btn} sm kind="soft" icon="calendar-x" onClick=${() => openModal(BusyDialog, { text: a.text })}>Xem lịch mới rồi xác nhận<//>` : a.type === "task" ? html`<${Btn} sm kind="soft" icon="plus" onClick=${() => openModal(TaskForm, { draft: { title: a.title || "", due: /^\d{4}-\d\d-\d\d$/.test(a.due || "") ? a.due : "", courseId: courses().find((c) => norm(c.name) === norm(a.course))?.id || "" } })}>Thêm việc: ${a.title}<//>` : html`<${Btn} sm kind="soft" icon="arrow-right" onClick=${() => go(a.to || "home")}>Mở trang<//>`;
function Turn({ t, p, last }) {
  const { R, live, me, settle, back, press, deeper } = p, x = R.more.get(t.id), ask = R.pend?.id === t.id && R.pend.ask, undo = x?.undo?.length && !x.undone && R.undos.at(-1)?.id === t.id, said = [t.content, ...(t.did || []).map((d) => d.t)].filter(Boolean).join("\n"), away_ = () => phone() && me.hide(); if (!said && !t.wait && !t.action) return null;
  return html`<div class="msg stack g8">${t.content && html`<${Md} t=${t.content} names=${docInfo} />`}${t.did?.length > 0 && html`<ul class="asr">${t.did.map((d) => html`<li class=${d.ok ? "" : "no"}><${Icon} n=${d.ok ? "check" : "triangle-alert"} c="s" /><span>${d.t}${d.to && !x?.undone && html` <a class="link" href=${"#" + d.to} onClick=${away_}>Xem</a>`}</span></li>`)}</ul>`}${t.note && html`<p class="sm mut">${t.note}</p>`}${t.cut && html`<p class="sm warn">Câu trả lời bị cắt vì quá dài.</p>`}
    ${ask ? html`<${Ask} a=${ask} settle=${settle} busy=${!!live} R=${R} />` : t.wait && html`<p class="sm mut">Đã hỏi: ${t.wait}</p>`}${t.action && html`<div><${Old} a=${t.action} /></div>`}
    ${t.q && html`<span class="xs mut">Tính trực tiếp từ dữ liệu, không dùng AI.</span>`}
    <div class="row wrap g8">${undo && html`<${Btn} sm icon="undo-2" disabled=${!!live} onClick=${back}>${x.undo.length > 1 ? `Hoàn tác ${x.undo.length} việc` : "Hoàn tác"}<//>`}${x?.undone ? html`<span class="xs mut">Đã hoàn tác.</span>` : (x?.links || []).map(([l, c]) => html`<${Btn} sm onClick=${() => press(c)}>${l}<//>`)}${t.to && html`<a class="btn sm" href=${"#" + t.to} onClick=${away_}>Mở trang</a>`}${t.q && last && html`<${Btn} sm icon="sparkles" disabled=${!!live} onClick=${() => deeper(t)}>Hỏi Claude kỹ hơn<//>`}${said && html`<${Listen} bare id=${`as-${t.id}`} text=${aloud(said)} />`}</div></div>`;
}
// Bấm một ví dụ thì chép xuống ô chữ để sửa cho đúng ý rồi mới gửi.
function Help({ close }) {
  return html`<${Dialog} title="Nói với trợ lý được những gì" close=${close}><div class="body"><div class="mid stack"><p class="ink2">Bấm một câu để chép xuống ô chữ, sửa lại rồi gửi. Nói nhiều việc trong một câu cũng được.</p>${CAN.map(([g, xs]) => html`<section class="stack g8" key=${g}><h3>${g}</h3><div class="row wrap g8">${xs.map((x) => html`<button type="button" class="chip long" onClick=${() => close(x)}>${x}</button>`)}</div></section>`)}
    <p class="sm ink2">Trước khi xóa, đổi hạn nộp, đổi lịch thi, sửa lịch trên trường hoặc áp dụng lịch tự học mới, trợ lý luôn hỏi lại.</p><p class="sm ink2">Câu quen thuộc app tự hiểu ngay, không tốn lượt Claude. Câu khác gửi cho Claude kèm lịch, việc, tiến độ và điểm của bạn. Số đo cơ thể, thu chi, giấc ngủ và nhật ký đã lưu không gửi đi.</p></div></div><//>`;
}
function View(p) {
  const { me, m, hot, turns, live, v, setV, R, send, stop, clear } = p, [snd, setSnd] = useState(null), [own, setOwn] = useState(false), [, f] = useState(0), box = useRef(), [log, tail] = useTail([turns, live, R.jobs.size, R.pend]), st = speaking(ID), can = canSpeak(), ask = R.pend?.ask;
  useEffect(() => { const k = (e) => { if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) return; e.preventDefault(); if (m.on) { me.drop = true; m.stop(); } else me.hide(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [m.on]);
  useEffect(() => { if (me.focus) { me.focus = false; if (!TOUCH) box.current?.focus(); } });
  // Bản so sánh dài hơn khung thì đưa câu hỏi lên đầu; hàng nút luôn bám đáy khung nên vẫn thấy.
  useEffect(() => { const e = log.current, q = e?.querySelector(".qa"); if (q && q.offsetHeight > e.clientHeight - 24) e.scrollTop = q.offsetTop - 6; }, [R.pend, live]);
  const keep = (f) => (...x) => { tail(); return f(...x); }, q = { ...p, settle: keep(p.settle), back: keep(p.back), press: keep(p.press), deeper: keep(p.deeper) };
  const help = async () => { const x = await openModal(Help); if (x) { setV(x); me.focus = true; f((n) => n + 1); if (TOUCH) box.current?.focus(); } }, cancel = () => { me.drop = true; m.stop(); };
  const note = m.st === "starting" ? "Đang bật micro…" : m.st === "listening" ? "Đang nghe. Nói xong thì ngừng, app tự gửi." : m.st === "finishing" ? "Đang chép nốt lời bạn nói…" : st ? "Đang đọc." : snd === false && !mute() ? "Bấm nút loa phía trên để nghe trợ lý trả lời." : ask && m.can ? "Bấm nút ở trên, hoặc nói “đồng ý” hay “thôi”." : "";
  return html`<div class="drawer asst" role="dialog" aria-label="Trợ lý"><div class="row g4"><h2 class="grow">Trợ lý</h2><${Btn} sm onClick=${help}>Ví dụ<//><${Slot} own=${setOwn} on=${setSnd} />${can && !own && html`<${IB} icon=${mute() ? "volume-x" : "volume-2"} label=${mute() ? "Bật đọc câu trả lời" : "Tắt đọc câu trả lời"} onClick=${() => { const q = !mute(); mute(q); if (q) hush(ID); f((n) => n + 1); }} />`}${turns.length > 0 && html`<${IB} icon="trash-2" label="Xóa hội thoại" disabled=${!!live} onClick=${clear} />`}<${IB} icon="x" label="Đóng" onClick=${() => me.hide()} /></div>
    <div class="chat"><div class="log" ref=${log} role="log" aria-live=${st ? "off" : "polite"} onClick=${srcClick}>${!turns.length && !live && html`<p class="ink2">Nói hoặc gõ điều bạn cần, mình làm luôn trong app và có nút Hoàn tác. Trước khi xóa, đổi hạn nộp, đổi lịch thi hay áp dụng lịch mới, mình hỏi lại.</p>`}
      ${turns.map((t, i) => (t.role === "user" ? html`<p class="msg me" key=${t.id}>${t.content}</p>` : html`<${Turn} key=${t.id} t=${t} p=${q} last=${i === turns.length - 1} />`))}
      ${live && html`<div class="msg">${live.t && html`<${Md} t=${live.t} names=${docInfo} />`}<span class="mut row g8" role="status"><i class="eq" aria-hidden="true"><b></b><b></b><b></b></i>${live.s || (live.t ? "Đang viết…" : "Đang làm…")}</span></div>`}
      ${[...R.jobs.values()].map((j) => html`<div class="msg row g8 asj" role="status" key=${j.id}><i class="eq" aria-hidden="true"><b></b><b></b><b></b></i><span class="grow">${j.s}</span><${Btn} sm onClick=${() => j.ctl.abort()}>Dừng<//></div>`)}</div>
      <div class="stack g8">${turns.length < 2 && !live && !m.on && html`<div class="row wrap g8">${SUGGEST.map((s) => html`<button type="button" class="chip long" onClick=${() => { tail(); send(s); }}>${s}</button>`)}</div>`}${note && html`<div class="row g8 asn" role="status">${(m.st === "listening" || st) && html`<i class="eq" aria-hidden="true"><b></b><b></b><b></b></i>`}<span class="sm ink2 grow">${note}</span>${st && html`<${Btn} sm icon="square" onClick=${() => hush(ID)}>Dừng đọc<//>`}</div>`}
      <${Composer} box=${box} value=${v} setValue=${setV} onSend=${(t) => { tail(); send(t); }} busy=${!!live} stop=${stop} placeholder="Hỏi trợ lý" hot=${hot} drop=${cancel} talk=${m.can ? html`<button type="button" class=${cx("asm", m.on && "on")} aria-pressed=${String(m.on)} aria-label=${m.on ? "Nói xong, gửi luôn" : "Nói với trợ lý"} title=${m.on ? "Nói xong, gửi luôn" : "Nói với trợ lý"} disabled=${!!live || m.st === "finishing"} onClick=${() => { tail(); me.talk(); }}><${Icon} n=${m.on ? "square" : "mic"} /></button>` : html`<span></span>`} /></div></div></div>`;
}
