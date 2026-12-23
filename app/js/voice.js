// Giọng nói: nghe bài giảng và nói thay gõ. Trình duyệt không hỗ trợ thì các nút tự ẩn.
import { html, Btn, IB, Icon, useState, useEffect, useRef, toast } from "./ui.js";
import { use } from "./store.js";
import { lines } from "./logic/speak.js";

// ---- Nghe ----
let T = null, vi = null, cur = null; const subs = new Set(), tell = () => subs.forEach((f) => f());
let boot = null;
const tts = () => (boot ||= use("tts").then(async (t) => { if (!t) return null; T = t; const l = await t.languages?.().catch(() => null); vi = Array.isArray(l) ? l.some((x) => /^vi\b/i.test(x)) : null; t.onState(({ state, reason }) => { if (cur) { cur.state = state; if (state === "idle") { const why = reason; cur = null; if (["rate_limited", "upstream_error"].includes(why)) toast(why === "rate_limited" ? "Đã đọc quá nhiều, thử lại sau ít phút." : "Giọng đọc bị gián đoạn. Bấm nghe lại.", { err: true }); if (["not_granted", "unavailable"].includes(why)) { T = null; toast("Trang này đang tắt đọc thành tiếng. Bật lại trong mục quyền của trang.", { err: true }); } } } tell(); }); tell(); return t; }));
const SPEED = "slos:rate", rate = () => { try { return +localStorage.getItem(SPEED) || 1; } catch { return 1; } };
export const setRate = (r) => { try { localStorage.setItem(SPEED, r); } catch { /* bỏ qua */ } T?.setRate?.(r); tell(); };
export async function speak(id, md) {
  if (!T) return; const L = lines(md); if (!L.length) return toast("Không có chữ để đọc.");
  cur = { id, state: "starting" }; tell();
  try { await T.speak(L.map((text) => ({ text, ...(vi === false ? {} : { language: "vi" }) })), { rate: rate() }); } catch (e) { if (["busy", "no_gesture"].includes(e?.code)) toast(e.code === "busy" ? "Micro đang bật. Tắt micro rồi nghe." : "Bấm lại để nghe.", { err: true }); if (cur?.id === id) { cur = null; tell(); } }
}
export const hush = (id) => { if (cur && (!id || cur.id === id)) T?.stop().catch(() => {}); };
const useTts = () => { const [, f] = useState(0); useEffect(() => { const g = () => f((v) => v + 1); subs.add(g); tts().catch(() => {}); return () => subs.delete(g); }, []); return T; };
export function Listen({ id, text, sm, bare }) {
  const t = useTts(); useEffect(() => () => hush(id), [id]); if (!t || !text) return null;
  const on = cur?.id === id, st = on ? cur.state : "idle";
  if (bare) return html`<${IB} sm icon=${on ? "square" : "volume-2"} label=${on ? "Dừng đọc" : "Nghe"} onClick=${(e) => { e.stopPropagation(); on ? hush(id) : speak(id, text); }} />`;
  return html`<span class="row wrap g8">${on ? html`<${Btn} sm=${sm} icon=${st === "paused" ? "play" : "pause"} disabled=${st === "starting"} onClick=${() => (st === "paused" ? T.resume() : T.pause()).catch(() => {})}>${st === "starting" ? "Đang chuẩn bị" : st === "paused" ? "Nghe tiếp" : "Tạm dừng"}<//><${Btn} sm=${sm} icon="square" onClick=${() => hush(id)}>Dừng<//>` : html`<${Btn} sm=${sm} icon="headphones" onClick=${() => speak(id, text)}>Nghe<//>`}<select class="in sm" style="width:auto" aria-label="Tốc độ đọc" onChange=${(e) => setRate(+e.target.value)}>${[0.8, 1, 1.2, 1.4].map((r) => html`<option value=${r} selected=${r === rate()}>${String(r).replace(".", ",")}x</option>`)}</select>${on && vi === false && html`<span class="xs mut">Giọng này chưa hỗ trợ riêng tiếng Việt, có thể đọc sai dấu.</span>`}</span>`;
}

// ---- Nói thay gõ ----
let dead = false; // tài khoản này không nhận giọng nói tiếng Việt
const join = (a, b) => { const x = String(a || ""), y = x ? b : b.replace(/^\s+/, ""); return x && y && !/\s$/.test(x) && !/^\s/.test(y) ? `${x} ${y}` : x + y; };
export function Mic({ value, onText, sm }) {
  const [d, setD] = useState(null), [st, setSt] = useState("idle"), mine = useRef(false), val = useRef(value), put = useRef(onText); val.current = value; put.current = onText;
  useEffect(() => { let off = [], live = true; use("dictation").then((x) => { if (!live || !x) return; setD(x); off = [x.onFinal(({ text }) => { if (mine.current && text) { val.current = join(val.current, text); put.current(val.current); } }), x.onState(({ state, reason }) => { if (!mine.current) return; setSt(state); if (state === "idle") { mine.current = false; if (reason === "rate_limited" || reason === "upstream_error") toast("Nhận giọng nói bị gián đoạn. Bấm micro để thử lại.", { err: true }); } })]; }); return () => { live = false; off.forEach((f) => f?.()); if (mine.current) use("dictation").then((x) => x?.stop().catch(() => {})); }; }, []);
  if (!d || dead) return null;
  const on = st !== "idle";
  const click = () => {
    if (on) return d.stop().catch(() => {});
    mine.current = true; setSt("starting"); // start() phải chạy ngay trong cú bấm, không chờ gì trước đó
    d.start({ language: "vi" }).catch((e) => { mine.current = false; setSt("idle"); if (e?.code === "unavailable") { dead = true; toast("Tài khoản này chưa nhận giọng nói tiếng Việt. Bạn gõ như bình thường.", { err: true }); } else if (e?.code === "not_granted") toast("Bạn chưa cho phép dùng micro. Bật lại trong mục quyền của trang.", { err: true }); else if (!["dismissed", "stopped"].includes(e?.code)) toast("Chưa bật được micro. Thử lại sau.", { err: true }); });
  };
  return html`<button type="button" class=${`ib${sm ? " sm" : ""}${on ? " rec" : ""}`} aria-pressed=${String(on)} aria-label=${on ? "Dừng nói" : "Nói thay gõ"} title=${on ? "Dừng nói" : "Nói thay gõ"} onClick=${click}><${Icon} n=${on ? "square" : "mic"} /></button>`;
}
export const voiceState = async () => ({ tts: !!(await use("tts")), vi: (await tts().catch(() => null)) ? vi : null, mic: !!(await use("dictation")) && !dead });
