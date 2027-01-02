// Giọng nói: nghe bài giảng, nghe câu hỏi vấn đáp, và nói thay gõ. Chỗ không hỗ trợ thì nút tự ẩn, phần chữ luôn có trên màn hình.
import { html, Btn, IB, Icon, useState, useEffect, useRef, toast } from "./ui.js";
import { use, inClaude } from "./store.js";
import { lines } from "./logic/speak.js";
import { findVoices, browserEar } from "./sound.js";

// ---- Nghe ----
// C: giọng Claude. D: giọng có sẵn trong máy. off: người dùng đã tắt đọc thành tiếng cho trang này, khi đó không đọc bằng cách khác.
let C = null, D = null, vi = null, off = false, cur = null, boot = null, found = false; const subs = new Set(), tell = () => subs.forEach((f) => f());
const mem = (k, v) => { try { return v === undefined ? localStorage.getItem("slos:" + k) : localStorage.setItem("slos:" + k, v); } catch { return null; } };
const BAD = { rate_limited: "Đã đọc quá nhiều, thử lại sau ít phút.", upstream_error: "Giọng đọc bị gián đoạn. Bấm nghe lại.", not_granted: "Trang này đang tắt đọc thành tiếng. Bật lại trong mục quyền của trang.", unavailable: "Giọng Claude chưa dùng được lúc này." };
let tired = 0; // lần báo đọc quá nhiều gần nhất: mười phút mới nhắc lại một lần
function bad(r) { if (r === "rate_limited") { if (Date.now() - tired < 6e5) return; tired = Date.now(); } if (r === "not_granted") off = true; if (["not_granted", "unavailable"].includes(r)) C = null; if (BAD[r]) toast(BAD[r], { err: true }); }
const watch = (E) => E.onState(({ state, reason }) => { if (!cur || cur.E !== E || reason === "replaced") return; cur.state = state; if (state === "idle") { cur = null; bad(reason); } tell(); });
// Claude có thể mất cả phút mới trả lời là không có giọng đọc, nên giọng của máy sẵn lúc nào thì dùng lúc đó.
const start = () => (boot ||= Promise.all([
  use("tts").then(async (t) => { if (!t) return; const l = await t.languages?.().catch(() => null); vi = Array.isArray(l) ? l.some((x) => /^vi\b/i.test(x)) : null; C = t; watch(t); tell(); }).catch(() => {}),
  findVoices((d) => { D = d; watch(d); tell(); }),
]).then(() => { found = true; tell(); }));
// Giọng Claude trước. Claude chưa đọc được tiếng Việt mà máy có giọng Việt thì dùng giọng của máy. Người dùng chọn được ở mục Vấn đáp.
const pick = (l = "vi") => { const d = D?.has(l) ? D : null, w = mem("voice"); return off ? null : w === "device" && d ? d : C && (w === "claude" || l !== "vi" || vi !== false || !d) ? C : d; };
// Một lượt có cả tiếng Việt lẫn tiếng Anh thì chọn giọng đọc được cả hai, để không đổi giọng giữa chừng.
const engine = (ls) => { const E = ls.map(pick); return E.find((e) => e && ls.every((l) => (e === C ? l !== "vi" || vi !== false : e.has(l)))) || E.find(Boolean) || null; };
export const canSpeak = (l) => !!pick(l);
export const voiceFound = () => found || canSpeak(); // đã tìm xong trên máy này, kể cả khi không có giọng nào
const nice = (n) => { const x = n.replace(/\s+-\s.*$/, "").trim(); return !x || /^[a-z]{2}[-_]/i.test(x) ? "Giọng của máy" : `Giọng của máy (${x})`; };
export const voiceKinds = (l = "vi") => (off ? [] : [C && ["claude", "Giọng Claude"], D?.has(l) && ["device", nice(D.name(l))]].filter(Boolean));
export const voiceKind = (l = "vi") => { const E = pick(l); return !E ? "" : E === C ? "claude" : "device"; };
export const voiceOff = () => off;
export const weakVi = () => voiceKind() === "claude" && vi === false; // giọng đang dùng không hỗ trợ riêng tiếng Việt
export const setVoice = (v) => { hush(); mem("voice", v); tell(); };
export const getRate = () => +mem("rate") || 1;
export const setRate = (r) => { mem("rate", r); C?.setRate?.(r); D?.setRate(r); tell(); };
export const speaking = (id) => (cur && (!id || cur.id === id) ? cur.state : "");
export const prime = () => { if (pick() === D) D?.prime(); };

// xs: [{ text, lang }]. need: các thứ tiếng của cả buổi. Trả về true khi đọc hết; bị dừng hoặc chưa đọc được thì trả về mã lỗi.
export async function say(id, xs, need) {
  const E = engine(need || [...new Set(xs.map((x) => x.lang || "vi"))]); if (!E) return "none"; const L = xs.flatMap((x, i) => lines(x.text).map((text, k) => ({ text, ...(E === C && vi === false && x.lang !== "en" ? {} : { language: x.lang || "vi" }), ...(i && !k ? { gapBeforeMs: 400 } : {}) }))); if (!L.length) return "empty";
  const me = (cur = { id, state: "starting", E }); tell();
  try { await E.speak(L, { rate: getRate() }); return true; } catch (e) { if (cur === me) { cur = null; bad(e?.code); tell(); } return e?.code || "error"; }
}
export async function speak(id, md) { const r = await say(id, [{ text: md }]); if (r === "empty") toast("Không có chữ để đọc."); if (["busy", "no_gesture"].includes(r)) toast(r === "busy" ? "Micro đang bật. Tắt micro rồi nghe." : "Bấm lại để nghe.", { err: true }); }
export const hush = (id) => { if (cur && (!id || cur.id === id)) cur.E.stop().catch(() => {}); };
const useTell = () => { const [, f] = useState(0); useEffect(() => { const g = () => f((v) => v + 1); subs.add(g); return () => subs.delete(g); }, []); };
export const useVoice = () => { useTell(); useEffect(() => void start(), []); };
export const RATES = [0.8, 1, 1.2, 1.4];
export const Speed = ({ sm = true, ...p }) => html`<select class=${sm ? "in sm" : "in"} style="width:auto" aria-label="Tốc độ đọc" onChange=${(e) => setRate(+e.target.value)} ...${p}>${RATES.map((r) => html`<option value=${r} selected=${r === getRate()}>${String(r).replace(".", ",")}x</option>`)}</select>`;
export function Listen({ id, text, sm, bare }) {
  useVoice(); useEffect(() => () => hush(id), [id]); if (!canSpeak() || !text) return null;
  const on = cur?.id === id, st = on ? cur.state : "idle", E = cur?.E;
  if (bare) return html`<${IB} sm icon=${on ? "square" : "volume-2"} label=${on ? "Dừng đọc" : "Nghe"} onClick=${(e) => { e.stopPropagation(); on ? hush(id) : speak(id, text); }} />`;
  return html`<span class="row wrap g8">${on ? html`<${Btn} sm=${sm} icon=${st === "paused" ? "play" : "pause"} disabled=${st === "starting"} onClick=${() => (st === "paused" ? E.resume() : E.pause()).catch(() => {})}>${st === "starting" ? "Đang chuẩn bị" : st === "paused" ? "Nghe tiếp" : "Tạm dừng"}<//><${Btn} sm=${sm} icon="square" onClick=${() => hush(id)}>Dừng<//>` : html`<${Btn} sm=${sm} icon="headphones" onClick=${() => speak(id, text)}>Nghe<//>`}<${Speed} />${on && weakVi() && html`<span class="xs mut">Giọng này chưa hỗ trợ riêng tiếng Việt, có thể đọc sai dấu.</span>`}</span>`;
}
// Trên Safari, Firefox và điện thoại, trang claude.ai tự vẽ nút loa và chỉ phát tiếng khi người dùng bấm nút đó. el: chỗ chừa cho nút. Trả về hàm dọn, hoặc null khi ở đây không có nút riêng.
export async function soundSlot(el, onSound) { await start(); if (!C?.soundButton || !(await C.soundButton(el).catch(() => false))) return null; const un = C.onSound?.(onSound); return () => { un?.(); C?.soundButton?.(null).catch(() => {}); }; }

// Chừa chỗ cho nút loa đó. on(bật hay tắt tiếng), own(nền tảng đang giữ nút loa hay không).
export function Slot({ on, own = () => {} }) { const r = useRef(), [has, setHas] = useState(false); useEffect(() => { let un = null, live = true, got = false; soundSlot(r.current, (e) => { got = true; own(true); if (live) on(e.on); }).then((f) => { if (!live) return f?.(); un = f; setHas(!!f); if (f && !got) { own(true); on(false); } }); return () => { live = false; own(false); un?.(); }; }, []); return html`<span ref=${r} class="slot" style=${has ? "width:40px" : ""}></span>`; }

// ---- Nói thay gõ ----
const dead = new Set(); let ear = null, owner = null; const openEar = () => (ear ||= inClaude() ? use("dictation") : Promise.resolve(browserEar())); // dead: thứ tiếng mà ở đây không nhận giọng nói. owner: ô đang nghe
const NAME = { vi: "tiếng Việt", en: "tiếng Anh" }, WHY = { not_granted: "Micro đang bị chặn. Cho phép micro cho trang này rồi thử lại, hoặc gõ như bình thường.", no_mic: "Không thấy micro nào trên máy này.", rate_limited: "Nhận giọng nói đang quá tải. Thử lại sau ít phút.", upstream_error: "Nhận giọng nói bị gián đoạn. Bấm micro để nói lại.", no_gesture: "Bấm lại nút micro để nói.", time_limit: "Đã nghe quá lâu nên micro tự tắt. Bấm micro để nói tiếp." };
function micEnd(why, lang) { if (why === "unavailable") { dead.add(lang); toast(`Ở đây chưa nhận giọng nói ${NAME[lang]}. Bạn gõ như bình thường.`, { err: true }); tell(); } else if (WHY[why]) toast(WHY[why], { err: true }); }
// onText nhận từng đoạn chữ đã chốt; onPart nhận chữ đang đoán; onEnd nhận lý do khi micro tắt.
export function useMic(lang, { onText, onPart, onEnd }) {
  useTell(); const [d, setD] = useState(), [st, setSt] = useState("idle"), me = useRef({}).current; Object.assign(me, { lang, onText, onPart, onEnd });
  const over = (why) => { owner = null; setSt("idle"); micEnd(why, me.lang); me.onPart?.(""); me.onEnd?.(why); };
  useEffect(() => {
    let un = [], live = true; const my = (f) => (e) => owner === me && f(e);
    openEar().then((x) => { if (!live) return; setD(x || null); if (!x) return; un = [x.onFinal(my(({ text }) => text && me.onText?.(text))), x.onPartial?.(my(({ text }) => me.onPart?.(text || ""))), x.onState(my(({ state, reason }) => (state === "idle" ? over(reason) : setSt(state))))]; }).catch(() => live && setD(null));
    return () => { live = false; un.forEach((f) => f?.()); if (owner === me) { owner = null; openEar().then((x) => x?.stop().catch(() => {})); } };
  }, []);
  // start() phải chạy ngay trong cú bấm, không chờ gì trước đó.
  const open = () => { owner = me; setSt("starting"); tell(); d.start({ language: lang }).catch((e) => owner === me && over(e?.code || "upstream_error")); }, on = st !== "idle" && owner === me;
  return { can: !!d && !dead.has(lang), known: d !== undefined, st: on ? st : "idle", on, open, stop: () => (d ? d.stop().catch(() => {}) : Promise.resolve()) };
}
export const joinText = (a, b) => { const x = String(a || ""), y = x ? b : b.replace(/^\s+/, ""); return x && y && !/\s$/.test(x) && !/^\s/.test(y) ? `${x} ${y}` : x + y; };
export function Mic({ value, onText, sm }) {
  const val = useRef(value), put = useRef(onText); val.current = value; put.current = onText;
  const m = useMic("vi", { onText: (t) => { val.current = joinText(val.current, t); put.current(val.current); } }); if (!m.can) return null;
  return html`<button type="button" class=${`ib${sm ? " sm" : ""}${m.on ? " rec" : ""}`} aria-pressed=${String(m.on)} aria-label=${m.on ? "Dừng nói" : "Nói thay gõ"} title=${m.on ? "Dừng nói" : "Nói thay gõ"} onClick=${() => (m.on ? m.stop() : (hush(), m.open()))}><${Icon} n=${m.on ? "square" : "mic"} /></button>`;
}
// Tình trạng giọng đọc và micro để hiện cho người dùng. undefined: còn đang tìm.
export function useVoiceInfo() { useVoice(); const m = useMic("vi", {}), k = voiceKind(); return { tts: k ? true : voiceFound() ? false : undefined, dev: k === "device", weak: weakVi(), mic: m.can ? true : m.known ? false : undefined }; }
export const voiceState = async () => { await start(); const k = voiceKind(); return { tts: !!k, dev: k === "device", vi: k === "device" ? true : k ? vi : null, mic: !!(await openEar().catch(() => null)) && !dead.has("vi") }; };
