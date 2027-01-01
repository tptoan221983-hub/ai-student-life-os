// Buổi tập có hướng dẫn: nhớ trạng thái khi tải lại trang, đồng hồ, tiếng báo, giữ sáng màn hình.
import { html, Card, Btn, IB, Icon, Chip, Prog, Menu, Empty, Input, Area, useState, useEffect, useMemo, openModal, toast, ask, go, fail, cx, useOnce, TOUCH, hush } from "./ui.js";
import { S } from "./store.js";
import { Page, IOS } from "./shell.js";
import * as P from "./logic/play.js";
import { EX } from "./logic/moves.js";
import { nextOf, target } from "./logic/fit.js";
import { fitCfg, fitNow, fitWith, fitLive, putIn } from "./data.js";
import { Figure, Still } from "./figure.js";
import { Rate, kgText, unitOf } from "./fitform.js";
import { Swap, Pain, How } from "./fitex.js";
import { today, nowMin, uid, vn, num, parseNum, pct } from "./util.js";

// Mở ra rồi bỏ đó quá 12 giờ mà chưa làm hiệp nào thì thôi không nhắc nữa.
const K = "slos:fit", SND = "slos:fitsound", DIM = "slos:fitdim", subs = new Set(), tell = () => subs.forEach((f) => f());
const kept = () => { try { const w = JSON.parse(localStorage.getItem(K) || "null"); return w?.v === 1 && w.steps?.every((s) => s.k === "run" || EX[s.id]) && (Object.keys(w.got).length || Date.now() - w.last < 432e5) ? w : null; } catch { return null; } };
let W = kept(), loop = 0, last = 0, seg = 0;
// Buổi đang tập trong dữ liệu mẫu không lẫn sang dữ liệu thật.
export const current = () => (W && !!W.demo === (S.mode === "demo") ? W : null);
export const onWork = (f) => { subs.add(f); return () => subs.delete(f); };

// ---- Tiếng báo và giữ sáng màn hình: máy không cho thì bỏ qua, đồng hồ vẫn đúng ----
let ac = null, wl = null, want = false, idle = 0, dim = !navigator.wakeLock;
const quiet = () => { try { return localStorage.getItem(SND) === "0"; } catch { return false; } };
const unlock = () => { try { ac ||= new (globalThis.AudioContext || globalThis.webkitAudioContext)(); ac.resume?.(); } catch { ac = null; } };
const beep = (hz, ms = 140, at = 0) => { if (!ac || quiet()) return; try { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.frequency.value = hz; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + ms / 1000 + 0.02); } catch { /* máy không phát được */ } };
const cue = (two) => { beep(880, 200); if (two) beep(1175, 260, 0.22); try { navigator.vibrate?.(two ? [140, 80, 140] : 160); } catch { /* máy không rung */ } };
// dim: máy hoặc trang chứa app không cho giữ sáng màn hình (trang claude.ai chặn quyền này). Biết rồi thì không hỏi lại, chỉ nhắc người tập.
async function awake(on) { want = on; if (dim) return; try { if (on && !wl && document.visibilityState === "visible") { const x = (await navigator.wakeLock?.request("screen")) || null; if (!want || wl) return void x?.release(); wl = x; x?.addEventListener?.("release", () => { if (wl === x) wl = null; }); } else if (!on && wl) { const x = wl; wl = null; await x.release(); } } catch (e) { wl = null; if (e?.name === "NotAllowedError" && document.visibilityState === "visible") { dim = true; tell(); } } }
const told = () => { try { return !!localStorage.getItem(DIM); } catch { return true; } };
const Dim = ({ hide }) => html`<div class="banner blue" role="status"><${Icon} n="info" /><span class="grow"><b>Ở đây app không giữ sáng màn hình được.</b> Muốn nghe tiếng báo khi hết giờ nghỉ, tăng thời gian tự khóa màn hình lên 5 phút: ${IOS ? "Cài đặt, Màn hình & Độ sáng, Tự động khóa" : "Cài đặt, mục Màn hình"}.</span><${Btn} sm onClick=${hide}>Đã hiểu<//></div>`;

function set(w) {
  const was = W; W = w; try { w ? localStorage.setItem(K, JSON.stringify(w)) : localStorage.removeItem(K); } catch { /* trình duyệt chặn */ }
  if (w && was && (w.mode !== was.mode || w.i !== was.i)) { last = 0; seg = 0; if (["ready", "run", "rest"].includes(was.mode) && Date.now() >= was.end && was.end) cue(w.mode === "run" || w.mode === "wait"); }
  pulse(); tell();
}
const live = () => W && ["ready", "run", "rest"].includes(W.mode);
function pulse() { fitLive.key = W?.key || ""; if (live() && !loop) loop = setInterval(beat, 250); if (!live() && loop) { clearInterval(loop); loop = 0; }
  // Tạm dừng, hoặc đứng chờ 10 phút không ai bấm, thì để màn hình tắt như thường.
  const on = !!W && !["rate", "pause"].includes(W.mode); clearTimeout(idle); awake(on); if (on && !live()) idle = setTimeout(() => awake(false), 6e5); }
function beat() {
  const now = Date.now(), n = P.tick(W, now); if (n !== W) return set(n);
  const st = W.steps[W.i], x = st?.k === "run" && W.mode === "run" ? P.segAt(W, now) : null, s = Math.ceil(x ? x.left : P.leftOf(W, now) / 1000); if (x && x.i !== seg) { if (x.i) cue(!x.seg.rest); seg = x.i; }
  if (s !== last) { last = s; if (s <= 3 && s > 0) beep(620, 90); tell(); }
}
pulse();
addEventListener("storage", (e) => { if (e.key === K) { W = kept(); pulse(); tell(); } });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && W) { if (live()) beat(); pulse(); } });

// Bắt đầu một buổi, trả về true khi đã vào buổi đó. Đang dở buổi khác thì hỏi trước khi thay.
export async function startWork(s) {
  unlock(); const w = current(); if (w?.key === s.date && w.mode !== "rate") return go("fit-go");
  if (w && !(await ask({ title: `Đang tập dở “${w.name}”`, body: "Bắt đầu buổi mới thì phần đang dở không được ghi lại.", ok: "Bắt đầu buổi mới", no: "Tập tiếp buổi cũ", danger: true }))) return go("fit-go");
  hush(); set(P.begin(s, Date.now(), { date: today(), at: nowMin(), demo: S.mode === "demo" })); go("fit-go"); return true;
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`, now = () => Date.now();
// Tròn 60 giây vẫn viết 60, để số không nhảy từ 1:00 sang 60 rồi 59.
const Tick = ({ s, go: g, label }) => { const n = Math.ceil(s); return html`<div class=${cx("tick", g && "go")} role="timer" aria-label=${`${label}: còn ${n} giây`}>${n > 60 ? mmss(n) : n}</div>`; };

// Danh sách bài của buổi, bấm vào để tới bài đó.
function Todo({ w }) {
  const rows = []; w.steps.forEach((s, i) => { const r = rows.at(-1); if (r && r.b === s.b && r.id === s.id && s.k !== "run") r.at.push(i); else rows.push({ b: s.b, bn: s.bn, id: s.id, k: s.k, sec: s.sec, at: [i] }); });
  return html`<ul class="todo">${rows.map((r, k) => { const n = r.at.filter((i) => w.got[i] != null).length, on = r.at.includes(w.i), all = n === r.at.length; return html`${r.b !== rows[k - 1]?.b && html`<li class="h">${r.bn}</li>`}<li class=${cx(on && "on", all && "done")}><button class="link grow" style="font-weight:inherit;color:inherit" aria-current=${on ? "step" : undefined} onClick=${() => set(P.jump(w, now(), r.at.find((i) => w.got[i] == null) ?? r.at[0]))}>${r.k === "run" ? `${Math.round(r.sec / 60)} phút tim mạch` : EX[r.id].n}</button><span class="num">${all ? html`<${Icon} n="check" c="s" />` : r.k === "set" ? `${n}/${r.at.length}` : ""}</span></li>`; })}</ul>`;
}

export function Player() {
  const [, f] = useState(0), [v, setV] = useState({}); useEffect(() => onWork(() => f((x) => x + 1)), []);
  const w = current(); if (!w) return html`<${Page} title="Buổi tập" back="fit"><${Card}><${Empty} title="Không có buổi tập nào đang diễn ra" action=${html`<${Btn} kind="pri" onClick=${() => go("fit")}>Về trang Thể dục<//>`}>Chọn một buổi rồi bấm Bắt đầu tập.<//><//><//>`;
  if (w.mode === "rate") return html`<${Page} title=${w.name} back="fit"><${Finish} w=${w} /><//>`;
  const st = w.steps[w.i], x = EX[st.id], t = now(), run = st.k === "run", hold = st.k === "hold" || P.timed(st), sg = run ? P.segAt(w, t) : null, secs = P.leftOf(w, t) / 1000, goal = v[w.i] ?? st.goal, kg = x?.w ? w.kg[st.id] ?? st.kg : null, c = fitNow(), act = (n) => { unlock(); set(n); };
  const end = async () => { const r = P.result(w); if (r.sets < r.all && !(await ask({ title: "Kết thúc buổi ở đây?", body: `Đã xong ${r.sets}/${r.all} hiệp. Các hiệp đã làm vẫn được ghi.`, ok: "Kết thúc", no: "Tập tiếp" }))) return; set(P.jump(current(), now(), w.steps.length)); };
  const drop = async () => { if (await ask({ title: "Bỏ buổi này?", body: "Những gì vừa tập sẽ không được ghi lại.", ok: "Bỏ buổi", danger: true })) { set(null); go("fit"); } };
  const change = async () => { const id = await openModal(Swap, { slot: st.slot, id: st.id, now: true }); if (id) act(P.swap(current(), id, target(st.slot, id, c))); };
  const hurt = async () => { if (await openModal(Pain, { id: st.id })) act(P.skip(current(), now())); };
  const mute = () => { try { localStorage.setItem(SND, quiet() ? "1" : "0"); } catch { /* trình duyệt chặn */ } unlock(); beep(880); f((n) => n + 1); };
  const pos = w.steps.filter((s) => s.k !== "hold").length, doneN = Object.keys(w.got).filter((i) => w.steps[i].k !== "hold").length, side = x?.side && (hold ? (st.k === "hold" ? st.side : w.side) === 1 ? "bên trái" : "bên phải" : "mỗi bên");
  const hide = () => { try { localStorage.setItem(DIM, "1"); } catch { /* trình duyệt chặn */ } f((n) => n + 1); };
  return html`<${Page} title=${w.name} back="fit">${dim && TOUCH && !told() && html`<${Dim} hide=${hide} />`}<div class="play"><section class="card"><div class="big">
      <div class="row sp" style="width:100%"><${Chip} tone="peach">${st.bn}<//><span class="sm mut num">${doneN}/${pos} phần đã xong</span><${IB} sm icon=${quiet() ? "volume-x" : "volume-2"} label=${quiet() ? "Bật tiếng báo" : "Tắt tiếng báo"} onClick=${mute} /></div><div style="width:100%"><${Prog} v=${pct(doneN, pos)} label="Tiến độ buổi tập" /></div>
      ${w.mode === "rest" ? html`<h2>Nghỉ</h2><${Tick} s=${secs} label="Nghỉ" /><div class="row wrap" style="justify-content:center"><${Btn} onClick=${() => act(P.more(w))}>Thêm 15 giây<//><${Btn} kind="pri" icon="skip-forward" onClick=${() => act({ ...w, mode: "wait", end: 0 })}>Tập luôn<//></div><div class="exr" style="max-width:380px"><${Still} id=${st.id} /><span><span class="sm mut">Tiếp theo</span><span class="nm">${x.n}</span><span class="sm ink2">Hiệp ${st.n}/${st.of}, ${st.goal} ${unitOf(x)}</span></span><span></span></div>`
      : html`<${Figure} id=${run ? sg.seg.id : st.id} key=${run ? sg.seg.id : st.id} />
        <div class="stack g4"><h2 aria-live="polite">${run ? sg.seg.t : x.n}</h2><p class="ink2">${run ? (sg.next ? `Tiếp theo: ${sg.next.t.toLowerCase()} ${sg.next.s % 60 ? `${sg.next.s} giây` : `${sg.next.s / 60} phút`}` : "Đoạn cuối") : [st.k === "set" && `Hiệp ${st.n}/${st.of}`, side, st.k === "set" && (P.timed(st) ? `giữ ${st.goal} giây` : `mục tiêu ${st.goal} lần`), st.k === "set" && x.w && (st.kg != null ? kgText(x, st.kg) : "chọn mức tạ còn dư 2 đến 3 lần")].filter(Boolean).join(", ").replace(/^./, (a) => a.toUpperCase())}</p></div>
        ${w.mode === "wait" && !hold && !run && html`<div class="cntr"><${IB} icon="minus" label="Bớt một lần" onClick=${() => setV({ ...v, [w.i]: Math.max(0, goal - 1) })} /><b class="num" aria-live="polite" aria-label=${`${goal} lần`}>${goal}</b><${IB} icon="plus" label="Thêm một lần" onClick=${() => setV({ ...v, [w.i]: Math.min(200, goal + 1) })} /></div>`}
        ${w.mode === "wait" && x?.w && html`<label class="row sm">Mức tạ <input class="in sm" style="width:84px" inputmode="decimal" value=${vn(kg)} onChange=${(e) => { const n = parseNum(e.target.value); set({ ...w, kg: { ...w.kg, [st.id]: n > 0 && n <= 400 ? n : null } }); }} /> kg</label>`}
        ${w.mode !== "wait" && html`<div class="stack g4" style="justify-items:center">${w.mode === "ready" && html`<span class="b warn">Chuẩn bị</span>`}${w.mode === "pause" && html`<span class="b mut">Đang tạm dừng</span>`}<${Tick} s=${run ? sg.left : secs} go=${w.mode === "run" && !sg?.seg.rest} label=${run ? sg.seg.t : x.n} />${run && html`<span class="sm mut num">Còn ${mmss(Math.ceil(secs))} của phần tim mạch</span>`}</div>`}
        <div class="row wrap" style="justify-content:center">${w.mode === "wait" ? (run || hold ? html`<button type="button" class="btn pri xl" onClick=${() => act(P.go(w, now()))}><${Icon} n="play" />${run ? `Bắt đầu ${Math.round(st.sec / 60)} phút` : "Bắt đầu giữ"}</button>` : html`<button type="button" class="btn pri xl" onClick=${() => act(P.done(w, now(), goal))}><${Icon} n="check" />Xong hiệp</button>`) : html`${w.mode === "pause" ? html`<button type="button" class="btn pri xl" onClick=${() => act(P.go(w, now()))}><${Icon} n="play" />Tiếp tục</button>` : html`<button type="button" class="btn xl" onClick=${() => act(P.pause(w, now()))}><${Icon} n="pause" />Tạm dừng</button>`}${(run || P.timed(st)) && w.mode !== "ready" && html`<button type="button" class="btn xl" onClick=${() => act(P.stop(w, now()))}>${run ? "Xong phần này" : "Dừng sớm"}</button>`}`}</div>`}
      <div class="row wrap" style="justify-content:center"><${Btn} sm icon="arrow-left" disabled=${!w.i} aria-label="Lùi một bước" onClick=${() => act(P.jump(w, now(), w.i - 1))}>Lùi<//><${Btn} sm icon="skip-forward" onClick=${() => act(P.skip(w, now()))}>${run ? "Bỏ qua phần này" : "Bỏ qua bài"}<//>${st.k === "set" && html`<${Menu} sm text="Khác" items=${[["refresh-cw", "Đổi bài khác", change], ["triangle-alert", "Bài này làm tôi đau", hurt]]} />`}</div>
      </div>${!run && html`<details style="margin-top:14px"><summary class="b" style="cursor:pointer">Cách làm</summary><div style="padding-top:10px"><${How} id=${st.id} /></div></details>`}
    </section><div class="stack"><${Card} title="Các phần của buổi"><${Todo} w=${w} /><//><div class="row wrap"><${Btn} onClick=${end}>Kết thúc buổi<//><${Btn} kind="dan" onClick=${drop}>Bỏ buổi này<//></div><p class="sm mut">Đau ngực, khó thở bất thường, chóng mặt hoặc đau nhói ở khớp thì dừng ngay. Khóa màn hình thì đồng hồ vẫn đúng nhưng không có tiếng báo.</p></div></div><//>`;
}

function Finish({ w }) {
  const r = useMemo(() => P.result(w), []), [rpe, setRpe] = useState(0), [min, setMin] = useState(vn(r.min)), [note, setNote] = useState(""), [busy, run] = useOnce(), m = parseNum(min), none = !r.sets && !r.cardio;
  const log = { id: w.key + "-" + w.t0.toString(36), date: w.date, at: w.at, key: w.key, name: w.name, kind: w.kind, code: w.code, src: "plan", ex: r.ex, cardio: r.cardio };
  const next = useMemo(() => { const c = fitCfg(); return rpe && c && r.ex.length ? nextOf(r.ex, fitWith(c, undefined, undefined, [{ ...log, rpe }])) : []; }, [rpe]), ch = next.filter((n) => n.id !== n.from || n.goal !== n.was || (n.kg ?? null) !== n.wasKg);
  const save = run(async () => { try { await putIn("workouts", { ...log, id: log.id || uid(), rpe, min: Math.round(m), note: note.trim() }); set(null); toast("Đã ghi buổi tập"); go("fit"); } catch (e) { fail(e, "Chưa lưu được, buổi tập vẫn còn ở đây"); } });
  if (none) return html`<${Card}><${Empty} title="Chưa có hiệp nào được ghi" action=${html`<div class="row wrap"><${Btn} kind="pri" onClick=${() => set(P.jump(w, now(), 0))}>Tập lại từ đầu<//><${Btn} onClick=${() => { set(null); go("fit"); }}>Bỏ buổi này<//></div>`}>Buổi tập chỉ được lưu khi có ít nhất một hiệp hoặc một phút tim mạch.<//><//>`;
  return html`<div class="stack" style="max-width:720px"><${Card} title="Xong buổi tập"><div class="stack"><p class="ink2">${[r.sets > 0 && `${r.sets}/${r.all} hiệp`, r.cardio > 0 && `${r.cardio} phút tim mạch quy về mức vừa`].filter(Boolean).join(", ")}.</p>
      <div class="field"><span class="lab">Cả buổi thấy thế nào</span><${Rate} value=${rpe} onChange=${setRpe} /></div>
      ${rpe > 0 && next.length > 0 && html`<div class="stack g8"><h3>Lần tới</h3>${ch.length ? html`<ul class="stack g8">${ch.map((n) => html`<li class="sm row top"><${Icon} n=${n.goal < n.was && n.id === n.from ? "trending-down" : "trending-up"} c="s" /><span><b>${EX[n.from].n}</b>${n.id !== n.from ? ` đổi sang ${EX[n.id].n}, ${n.goal} ${unitOf(EX[n.id])}` : `: ${n.was} thành ${n.goal} ${unitOf(EX[n.id])}${(n.kg ?? null) !== n.wasKg && n.kg != null ? `, ${kgText(EX[n.id], n.kg)}` : ""}`}. <span class="mut">${n.why}.</span></span></li>`)}</ul>` : html`<p class="sm ink2">Giữ nguyên mức hôm nay.</p>`}${ch.length > 0 && ch.length < next.length && html`<p class="sm mut">${next.length - ch.length} bài còn lại giữ nguyên.</p>`}</div>`}
      <div class="grid2"><${Input} label="Số phút đã tập" inputmode="numeric" value=${min} onInput=${setMin} err=${m >= 1 && m <= 600 ? "" : "Từ 1 đến 600."} /></div><${Area} label="Ghi chú, không bắt buộc" rows="2" value=${note} onInput=${setNote} />
      <div class="row wrap"><${Btn} kind="pri" disabled=${!rpe || !(m >= 1 && m <= 600)} busy=${busy} onClick=${save}>Lưu buổi tập<//><${Btn} onClick=${() => set(P.jump(w, now(), w.steps.findIndex((s, i) => w.got[i] == null && s.k !== "hold") >= 0 ? w.steps.findIndex((s, i) => w.got[i] == null && s.k !== "hold") : w.steps.length - 1))}>Quay lại tập<//></div>${!rpe && html`<p class="sm mut">Chọn mức gắng sức để app biết lần sau tăng hay giảm.</p>`}</div><//></div>`;
}

// Nhãn nổi khi đang tập mà mở trang khác.
export function FitBadge({ r, up }) {
  const [, f] = useState(0); useEffect(() => onWork(() => f((x) => x + 1)), []); const w = current(); if (!w || (r.name === "fit" && r.args[0] === "go")) return null;
  return html`<aside aria-label="Buổi tập đang diễn ra" style=${`position:fixed;right:20px;bottom:${up ? 156 : 88}px;z-index:25`} class="card row"><${Icon} n="dumbbell" /><span class="num">${w.mode === "rate" ? "Chưa lưu buổi tập" : w.mode === "rest" ? `Nghỉ ${num(Math.ceil(P.leftOf(w, now()) / 1000), 0)} giây` : w.name}</span><${Btn} sm kind="pri" onClick=${() => go("fit-go")}>${w.mode === "rate" ? "Lưu" : "Tập tiếp"}<//></aside>`;
}
