// Thành phần giao diện dùng chung.
import { html, render, useState, useEffect, useLayoutEffect, useRef, useMemo, useErrorBoundary } from "../vendor/preact-htm.js";
import { ICONS } from "./icons.js";
import { S, onStore } from "./store.js";
import { inline, render as mdRender } from "./md.js";
import { readDate, readTime } from "./logic/when.js";
import { today, addDays, toDate, ymd, weekStart, range, dayName, dmy, toMin, hm, dow, DOW, DOW_S } from "./util.js";
export { html, render, useState, useEffect, useRef, useMemo, useErrorBoundary };

export const useStore = () => { const [, f] = useState(0); useEffect(() => onStore(() => f((v) => v + 1)), []); return S.ver; };
export const cx = (...a) => a.filter(Boolean).join(" ");
export const Icon = ({ n, c = "" }) => html`<svg class=${cx("ic", c)} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: ICONS[n] || "" }}></svg>`;
// Nút chính (lưu, áp dụng) không chạy khi trong cùng khung còn ô ngày giờ gõ sai.
export const Btn = ({ icon, children, kind = "", sm, busy, onClick, ...p }) => html`<button type="button" class=${cx("btn", kind, sm && "sm")} ...${p} onClick=${onClick && kind.includes("pri") ? (e) => badWhen(e.currentTarget.closest("dialog,.card")) || onClick(e) : onClick} disabled=${p.disabled || busy}>${icon && html`<${Icon} n=${busy ? "refresh-cw" : icon} c="s" />`}${children}</button>`;
export const IB = ({ icon, label, sm, on, ...p }) => html`<button type="button" class=${cx("ib", sm && "sm", on && "on")} aria-label=${label} title=${label} ...${p}><${Icon} n=${icon} c=${sm ? "s" : ""} /></button>`;
export const Chip = ({ tone = "gray", children, ...p }) => html`<span class=${`chip t-${tone}`} ...${p}>${children}</span>`;
export const Card = ({ title, actions, children, cls = "", ...p }) => html`<section class=${cx("card", cls)} ...${p}>${title && html`<header><h2>${title}</h2>${actions}</header>`}${children}</section>`;
export const Empty = ({ title, children, action }) => html`<div class="empty"><h2 class="hd3">${title}</h2>${children && html`<p>${children}</p>`}${action}</div>`;
export const Prog = ({ v, label }) => html`<div class="prog" role="progressbar" aria-valuenow=${v} aria-valuemin="0" aria-valuemax="100" aria-label=${label || "Tiến độ"}><i style=${`width:${v}%`}></i></div>`;
export const Sk = ({ h = 90 }) => html`<div class="sk" style=${`height:${h}px`} aria-hidden="true"></div>`;
export const Loading = ({ n = 3 }) => html`<div class="stack" role="status" aria-label="Đang tải">${Array.from({ length: n }, (_, i) => html`<${Sk} h=${i ? 84 : 150} />`)}</div>`;
export const Math_ = ({ t }) => html`<span dangerouslySetInnerHTML=${{ __html: inline(t) }}></span>`;
export const Seg = ({ value, options, onChange, label }) => html`<div class="seg" role="group" aria-label=${label}>${options.map(([v, t]) => html`<button type="button" key=${v} aria-pressed=${String(v === value)} onClick=${() => onChange(v)}>${t}</button>`)}</div>`;
// Hàng tab dài hơn màn hình: cuộn ngang tới tab đang chọn.
export const useTabView = (dep) => { const r = useRef(); useEffect(() => { const n = r.current, e = n?.querySelector("[aria-current=page],[aria-selected=true]"); if (e && n.scrollWidth > n.clientWidth) n.scrollLeft = e.offsetLeft - (n.clientWidth - e.offsetWidth) / 2; }, [dep]); return r; };
export const Tabs = ({ value, options, onChange, label }) => html`<div class="tabs" role="tablist" aria-label=${label} ref=${useTabView(value)}>${options.map(([v, t]) => html`<button type="button" role="tab" key=${v} aria-selected=${String(v === value)} onClick=${() => onChange(v)}>${t}</button>`)}</div>`;
export const Md = ({ t, names, cls = "" }) => { const h = useMemo(() => mdRender(t, names), [t, S.ver >> 4]); return html`<div class=${cx("md", cls)} dangerouslySetInnerHTML=${{ __html: h }}></div>`; };

let fid = 0;
export function Field({ label, hint, err, cls = "", id, children }) {
  const k = useRef(id || "f" + ++fid).current;
  return html`<div class=${cx("field", cls)}><label for=${k}>${label}</label>${typeof children === "function" ? children(k) : children}${err ? html`<span class="err" role="alert">${err}</span>` : hint && html`<span class="hint">${hint}</span>`}</div>`;
}
// useForm trả cả onInput lẫn onChange; mỗi thành phần chỉ nhận đúng một để sự kiện gốc không ghi đè giá trị.
// Ghi thêm thứ trong tuần dưới ô ngày, để nhìn là biết ngày vừa nhập có đúng không.
const WhenField = ({ label, hint, err, cls, onChange: _c, ...p }) => { const [bad, setBad] = useState(""), d = p.type === "date" && p.value ? DOW[dow(p.value)] : ""; return html`<${Field} ...${{ label, hint: [d && d + ".", hint].filter(Boolean).join(" "), err: err || bad, cls }}>${(id) => html`<${When} id=${id} onBad=${setBad} ...${p} />`}<//>`; };
export const Input = (p) => (p.type === "date" || p.type === "time" ? html`<${WhenField} ...${p} />` : html`<${TextInput} ...${p} />`);
const TextInput = ({ label, hint, err, cls, sm, value, onInput, onChange: _c, type = "text", ...p }) => html`<${Field} ...${{ label, hint, err, cls }}>${(id) => html`<input id=${id} name=${id} class=${cx("in", sm && "sm")} type=${type} value=${value ?? ""} onInput=${(e) => onInput(e.target.value)} autocomplete="off" ...${p} />`}<//>`;
export const Area = ({ label, hint, err, cls, value, onInput, onChange: _c, ...p }) => html`<${Field} ...${{ label, hint, err, cls }}>${(id) => html`<textarea id=${id} name=${id} class="in" value=${value ?? ""} onInput=${(e) => onInput(e.target.value)} ...${p}></textarea>`}<//>`;
export const Select = ({ label, hint, err, cls, value, onChange, onInput: _i, options, sm, ...p }) => html`<${Field} ...${{ label, hint, err, cls }}>${(id) => html`<select id=${id} name=${id} class=${cx("in", sm && "sm")} value=${value ?? ""} onChange=${(e) => onChange(e.target.value)} ...${p}>${options.map(([v, t]) => html`<option key=${v} value=${v} selected=${String(v) === String(value ?? "")}>${t}</option>`)}</select>`}<//>`;
export const Check = ({ checked, onChange, children, ...p }) => html`<label class="ck"><input type="checkbox" checked=${!!checked} onChange=${(e) => onChange(e.target.checked)} ...${p} /><span>${children}</span></label>`;

// ---- Ô ngày và ô giờ ----
// Ô có sẵn của trình duyệt theo ngôn ngữ trình duyệt: tháng trước ngày, giờ AM/PM. Gõ kiểu Việt Nam thì lưu sai hoặc mất mà không báo.
// Máy tính: ô chữ đọc được nhiều cách gõ, kèm bảng chọn. Điện thoại: bảng chọn của máy, chữ hiện theo kiểu Việt Nam.
// value và onInput vẫn là 'YYYY-MM-DD' hoặc 'HH:MM'. must: không được để trống. late: cho phép 24:00.
export const TOUCH = !!globalThis.matchMedia?.("(hover:none) and (pointer:coarse)").matches;
export const badWhen = (root) => { const x = [...(root?.querySelectorAll("input[data-when]") || [])].find((i) => i.validity.customError && !i.disabled); if (x) { x.dispatchEvent(new Event("change")); x.focus(); } return !!x; };
export function When({ type = "date", value: v0, onInput, onBad, min, max, must, late, sm, style, disabled, ...p }) {
  const day = type === "date", value = v0 || "", r = useRef(), sent = useRef(value), first = useRef(value), [txt, setTxt] = useState(null), [told, setTold] = useState(false), [tip, setTip] = useState(false), [open, setOpen] = useState(false);
  const show = (v) => (day && v ? dmy(v) : v), read = (s) => (!s.trim() ? (must ? { err: day ? "Điền ngày." : "Điền giờ." } : { v: "", sure: true }) : day ? readDate(s, { today: today(), min, max, was: first.current }) : readTime(s, late));
  const err = (txt ?? (value || !must ? null : "")) === null ? "" : read(txt ?? "").err || "";
  // Giá trị đổi từ bên ngoài (nút điền nhanh, chọn dòng khác) thì bỏ chữ đang gõ dở.
  useLayoutEffect(() => { if (value !== sent.current) { sent.current = value; setTxt(null); setTold(false); } }, [value]);
  useLayoutEffect(() => { r.current.setCustomValidity(err); onBad?.(told ? err : ""); });
  const emit = (v) => { if (v !== sent.current) { sent.current = v; onInput(v); } };
  const type_ = (s) => { setTxt(s); const q = read(s); if (!q.err && q.sure) emit(q.v); };
  const wrong = () => { setTold(true); setTip(true); };
  const done = (s = txt) => { if (s === null) return err && wrong(); const q = read(s); if (q.err) return wrong(); setTxt(null); setTold(false); emit(q.v); }; // rời ô, bấm Enter hoặc bấm nút lưu
  const [icon, open_, hint] = day ? ["calendar-days", "Mở lịch chọn ngày", "ngày/tháng/năm"] : ["clock", "Mở bảng chọn giờ", "giờ:phút"], bad = told && err, note = bad && tip && !onBad && html`<${Pick} at=${r} cls="wtip" close=${() => setTip(false)}><span role="alert">${bad}</span><//>`;
  if (TOUCH) return html`<span class=${cx("in when tap", sm && "sm", bad && "bad")} style=${style}><span class=${value ? "" : "mut"} aria-hidden="true">${show(value) || hint}</span><${Icon} n=${icon} c="s" /><input ref=${r} data-when type=${type} value=${value === "24:00" ? "" : value} min=${min} max=${max} disabled=${disabled} onInput=${(e) => { const v = e.target.value; if (v || !must) emit(v); else e.target.value = value; }} onChange=${() => done()} ...${p} />${note}</span>`;
  const put = (s) => { const e = r.current; e.value = s; e.dispatchEvent(new Event("input", { bubbles: true })); done(s); };
  const key = (e) => {
    if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); return setOpen(false); }
    if (!["ArrowUp", "ArrowDown"].includes(e.key) || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); if (e.altKey) return setOpen(e.key === "ArrowDown");
    const n = e.key === "ArrowUp" ? 1 : -1, q = txt === null ? value : read(txt).v || value, v = day ? (q ? addDays(q, n) : min || max || today()) : q ? hm(Math.min(1435, Math.max(0, (Math.floor(toMin(q) / 5) + n) * 5))) : "07:00"; if (!read(show(v)).err) put(show(v));
  };
  return html`<span class="when" style=${style}><input ref=${r} data-when type="text" class=${cx("in", sm && "sm", bad && "bad")} value=${txt ?? show(value)} placeholder=${hint} autocomplete="off" spellcheck="false" aria-invalid=${bad ? "true" : undefined} disabled=${disabled} onInput=${(e) => type_(e.target.value)} onChange=${(e) => done(e.target.value)} onKeyDown=${key} ...${p} />${!disabled && html`<button type="button" class="ib" tabindex="-1" aria-label=${open_} title=${open_} aria-expanded=${String(open)} onMouseDown=${(e) => e.preventDefault()} onClick=${() => { setTip(false); setOpen(!open); r.current.focus({ preventScroll: true }); }}><${Icon} n=${icon} c="s" /></button>`}${note}${open && html`<${Pick} at=${r} close=${() => setOpen(false)}>${day ? html`<${Calendar} v=${value} min=${min} max=${max} must=${must} pick=${(v) => { put(show(v)); setOpen(false); r.current.focus(); }} />` : html`<${Clock} v=${value} pick=${(v, end) => { put(v); if (end) setOpen(false); r.current.focus(); }} />`}<//>`}</span>`;
}
// Bảng chọn nổi trên khung: không bị khung cuộn cắt mất, không tràn mép màn hình. Cuộn trang hay bấm ra ngoài thì đóng.
function Pick({ at, close, cls = "pick", children }) {
  const r = useRef(), [pos, setPos] = useState("visibility:hidden");
  useLayoutEffect(() => { const b = at.current.getBoundingClientRect(), p = r.current.getBoundingClientRect(), up = b.bottom + 4 + p.height > innerHeight - 8 && b.top - 4 - p.height >= 8; setPos(`left:${Math.round(Math.max(8, Math.min(b.left, document.documentElement.clientWidth - p.width - 8)))}px;top:${Math.round(up ? b.top - 4 - p.height : Math.max(8, Math.min(b.bottom + 4, innerHeight - p.height - 8)))}px`); }, []);
  useEffect(() => { const out = (e) => { if (!r.current?.parentElement.contains(e.target)) close(); }, gone = () => close(); addEventListener("pointerdown", out, true); addEventListener("focusin", out); addEventListener("scroll", out, true); addEventListener("resize", gone); return () => { removeEventListener("pointerdown", out, true); removeEventListener("focusin", out); removeEventListener("scroll", out, true); removeEventListener("resize", gone); }; }, []);
  return html`<div ref=${r} class=${cls} style=${pos} onMouseDown=${(e) => e.preventDefault()}>${children}</div>`;
}
function Calendar({ v, min, max, must, pick }) {
  const t = today(), [m, setM] = useState((v || (min > t ? min : max < t ? max : t)).slice(0, 7)), a = weekStart(m + "-01"), step = (n) => { const d = toDate(m + "-01"); d.setMonth(d.getMonth() + n); setM(ymd(d).slice(0, 7)); }, no = (d) => !!((min && d < min) || (max && d > max)); useEffect(() => { if (v) setM(v.slice(0, 7)); }, [v]);
  return html`<div class="row sp"><${IB} sm tabindex="-1" icon="chevron-left" label="Tháng trước" onClick=${() => step(-1)} /><b aria-live="polite">Tháng ${+m.slice(5)}, ${m.slice(0, 4)}</b><${IB} sm tabindex="-1" icon="chevron-right" label="Tháng sau" onClick=${() => step(1)} /></div><div class="cal">${DOW_S.slice(1).map((d) => html`<span>${d}</span>`)}${range(a, addDays(a, 41)).map((d) => html`<button type="button" tabindex="-1" key=${d} aria-label=${`${dayName(d)}/${d.slice(0, 4)}`} aria-pressed=${String(d === v)} class=${cx(d.slice(0, 7) !== m && "out", d === t && "now")} disabled=${no(d)} onClick=${() => pick(d)}>${+d.slice(8)}</button>`)}</div><div class="row sp"><${Btn} sm tabindex="-1" disabled=${no(t)} onClick=${() => pick(t)}>Hôm nay<//>${v && !must && html`<${Btn} sm tabindex="-1" onClick=${() => pick("")}>Để trống<//>`}</div>`;
}
function Clock({ v, pick }) {
  const h = v ? v.slice(0, 2) : "", k = v ? v.slice(3) : "", two = (n) => String(n).padStart(2, "0"), cell = (x, on, f, l) => html`<button type="button" tabindex="-1" key=${l + x} aria-label=${`${x} ${l}`} aria-pressed=${String(on)} onClick=${f}>${x}</button>`;
  return html`<b>Giờ</b><div class="cal six">${Array.from({ length: 24 }, (_, i) => cell(two(i), two(i) === h, () => pick(`${two(i)}:${k || "00"}`), "giờ"))}</div><b>Phút</b><div class="cal six">${Array.from({ length: 12 }, (_, i) => cell(two(i * 5), two(i * 5) === k, () => pick(`${h && h !== "24" ? h : "07"}:${two(i * 5)}`, true), "phút"))}</div>`;
}

// Nút lưu ngoài biểu mẫu: bấm hai lần liền chỉ chạy một lần. Trả về [đang chạy, bọc(hàm)].
export function useOnce() {
  const run = useRef(false), live = useRef(true), [on, setOn] = useState(false); useEffect(() => () => (live.current = false), []);
  return [on, (f) => async (...a) => { if (run.current) return; run.current = true; setOn(true); try { await f(...a); } finally { run.current = false; if (live.current) setOn(false); } }];
}
export function useForm(init) {
  const [f, set] = useState(init);
  const up = (k, v) => set((o) => ({ ...o, [k]: v }));
  return [f, up, (k) => ({ value: f[k], onInput: (v) => up(k, v), onChange: (v) => up(k, v) }), set];
}

// ---- Thông báo nhỏ ----
let toasts = [], tell = () => {};
// Nhiều nhất ba dòng. Đầy thì bỏ lời nhắc (soft) trước, giữ lỗi và nút Hoàn tác.
export function toast(text, { action, run, err, ms, soft } = {}) { const t = { id: Math.random(), text, action, run, err, soft }, out = toasts.length < 3 ? null : toasts.find((x) => x.soft) || toasts[0]; toasts = [...toasts.filter((x) => x !== out), t]; tell(); setTimeout(() => { toasts = toasts.filter((x) => x !== t); tell(); }, ms || (action || err ? 7000 : 3200)); }
// Lỗi của nền tảng là mã tiếng Anh: đổi thành câu người dùng hiểu và làm theo được.
const SAY = { unavailable: "mất kết nối, thử lại khi có mạng", resource_exhausted: "đang lưu quá nhanh, đợi vài giây rồi thử lại", rate_limited: "đang lưu quá nhanh, đợi vài giây rồi thử lại", quota_exceeded: "kho dữ liệu đã đầy, hãy xóa bớt tài liệu cũ", invalid_argument: "mục này quá lớn hoặc sai định dạng nên kho không nhận", permission_denied: "tài khoản này không có quyền lưu vào trang", revoked: "quyền lưu vào trang đã bị thu lại", too_large: "tệp quá lớn", unsupported_type: "kho không nhận loại tệp này" };
export const say = (e, other = "có lỗi, thử lại") => SAY[e?.code] || e?.message || other;
// Gỡ các lời nhắc nổi đang hiện, giữ lại báo lỗi và câu có nút Hoàn tác.
export const hush = () => { toasts = toasts.filter((t) => !t.soft); tell(); };
export const fail = (e, what = "") => toast(`${what ? what + ": " : ""}${say(e)}`, { err: true });
export function Toasts() { const [, f] = useState(0); tell = () => f((v) => v + 1); return html`<div class="toasts" role="status" aria-live="polite">${toasts.map((t) => html`<div key=${t.id} class=${cx("toast", t.err && "err")}><span>${t.text}</span>${t.action && html`<button onClick=${() => { t.run(); toasts = toasts.filter((x) => x !== t); tell(); }}>${t.action}</button>`}</div>`)}</div>`; }

// ---- Hộp thoại ----
let modals = [], redraw = () => {};
export const openModal = (C, props = {}) => new Promise((res) => { const m = { id: Math.random(), C, props, close: (v) => { modals = modals.filter((x) => x !== m); redraw(); res(v); } }; modals = [...modals, m]; redraw(); });
export function Modals() { const [, f] = useState(0); redraw = () => f((v) => v + 1); return modals.map((m) => html`<${Safe} key=${m.id} close=${m.close}><${m.C} ...${m.props} close=${m.close} /><//>`); }
// Một khung hỏng thì đóng khung đó, không làm đứng cả app. Bọc trong một thẻ riêng: phần dở dang bị gỡ cùng thẻ, không sót lại trên trang.
export const Whole = ({ children }) => html`<div style="display:contents">${children}</div>`;
function Safe({ close, children }) { const [e] = useErrorBoundary((x) => { console.error("Khung hỏng:", x?.message); toast("Khung này gặp lỗi nên đã đóng lại.", { err: true }); setTimeout(close); }); return e ? null : html`<${Whole}>${children}<//>`; }
export function Dialog({ title, close, size = "", loose, children }) {
  const r = useRef(), typed = useRef(false), live = useRef(true), asking = useRef(false);
  useEffect(() => { const d = r.current; if (!d.open) d.showModal(); return () => { live.current = false; if (d.open) d.close(); }; }, []);
  // Chạm ra ngoài, phím Esc hay nút lùi của điện thoại: đang nhập dở thì hỏi trước, không vứt chữ đã gõ.
  const leave = async () => { if (loose || !typed.current) return close(); if (asking.current) return; asking.current = true; const ok = await ask({ title: "Bỏ nội dung đang nhập?", body: "Những gì vừa nhập trong khung này chưa được lưu.", ok: "Bỏ", danger: true }); asking.current = false; if (ok) close(); };
  return html`<dialog ref=${r} class=${size} aria-label=${title} onInput=${(e) => { if (!["file", "search"].includes(e.target.type)) typed.current = true; }} onCancel=${(e) => { if (e.target !== r.current) return; e.preventDefault(); leave(); }} onClose=${(e) => e.target === r.current && live.current && close()} onMouseDown=${(e) => e.target === r.current && leave()}><header><h2>${title}</h2><${IB} icon="x" label="Đóng" onClick=${() => close()} /></header>${children}</dialog>`;
}
// Khung biểu mẫu: thân cuộn được, hàng nút cố định, Enter để lưu.
export function Form({ title, close, size, ok = "Lưu", onOk, left, children, busy, err, disabled }) {
  const [on, setOn] = useState(false), run = useRef(false), live = useRef(true); useEffect(() => () => (live.current = false), []);
  // Bấm hai lần liền chỉ chạy một lần, và lỗi khi lưu luôn được báo.
  const send = async (e) => { e.preventDefault(); if (run.current || busy || disabled || badWhen(e.target)) return; run.current = true; setOn(true); try { await onOk(); } catch (x) { fail(x, "Chưa lưu được"); } run.current = false; if (live.current) setOn(false); };
  return html`<${Dialog} title=${title} close=${close} size=${size}><form onSubmit=${send} novalidate><div class="mid stack">${children}</div>${err && html`<p class="bad sm ferr" role="alert">${err}</p>`}<footer>${left && html`<span class="left">${left}</span>`}<${Btn} onClick=${() => close()}>Hủy<//><button type="submit" class="btn pri" disabled=${on || busy || disabled}>${ok}</button></footer></form><//>`;
}
function Confirm({ title, body, ok = "Đồng ý", no = "Hủy", danger, typed, close }) {
  const [t, set] = useState("");
  return html`<${Dialog} title=${title} close=${close} size="slim" loose><form onSubmit=${(e) => { e.preventDefault(); if (!typed || t === typed) close(true); }}><div class="mid stack g12"><p class="ink2">${body}</p>${typed && html`<${Input} label=${`Gõ ${typed} để xác nhận`} value=${t} onInput=${set} />`}</div><footer><${Btn} onClick=${() => close(false)}>${no}<//><button type="submit" class=${cx("btn pri", danger && "dan")} disabled=${typed && t !== typed}>${ok}</button></footer></form><//>`;
}
export const ask = (p) => openModal(Confirm, p);

export function Menu({ items, label = "Thêm thao tác", sm, text, icon = "ellipsis", ...p }) {
  const [on, set] = useState(false), [at, setAt] = useState(null), r = useRef();
  // Đo chỗ trống rồi mới hiện: không tràn mép màn hình, không nằm dưới thanh dưới của điện thoại.
  useLayoutEffect(() => {
    if (!on) return setAt(null);
    const p = r.current.lastElementChild.getBoundingClientRect(), b = r.current.getBoundingClientRect(), bar = document.querySelector(".tabbar")?.getBoundingClientRect(), low = (r.current.closest("dialog") || !bar?.height ? innerHeight : bar.top) - 8, wide = document.documentElement.clientWidth;
    const x = Math.max(8, Math.min(b.right - p.width, wide - p.width - 8)), up = b.bottom + 4 + p.height > low && b.top - 4 - p.height >= 8; setAt(`left:${Math.round(x - b.left)}px;right:auto;${up ? "top:auto;bottom:calc(100% + 4px)" : ""}`);
  }, [on]);
  useEffect(() => { if (!on) return; const f = (e) => { if (e.key === "Escape") e.preventDefault(); if (e.key === "Escape" || !r.current?.contains(e.target)) set(false); }; addEventListener("pointerdown", f); addEventListener("keydown", f); return () => { removeEventListener("pointerdown", f); removeEventListener("keydown", f); }; }, [on]);
  const tap = (e) => { e.preventDefault(); set(!on); };
  return html`<div class="menu" ref=${r}>${text ? html`<${Btn} icon=${icon} sm=${sm} aria-expanded=${String(on)} onClick=${tap}>${text}<${Icon} n="chevron-down" c="s" /><//>` : html`<${IB} icon=${icon} label=${label} sm=${sm} aria-expanded=${String(on)} onClick=${tap} ...${p} />`}${on && html`<div style=${at || "visibility:hidden"}>${items.filter(Boolean).map(([icon, t, run, dan]) => html`<button type="button" class=${dan ? "dan" : ""} onClick=${(e) => { e.preventDefault(); set(false); run(); }}><${Icon} n=${icon} c="s" />${t}</button>`)}</div>`}</div>`;
}

// ---- Biểu đồ: một màu cho độ lớn, xám cho phần "kế hoạch" làm nền so sánh ----
export const Columns = ({ rows, fmt, legend }) => { // rows: [{x, on, plan, real}]
  const top = Math.max(1, ...rows.flatMap((r) => [r.plan || 0, r.real || 0]));
  return html`<div class="stack g12">${legend && html`<div class="lg"><span><i style="background:var(--plan)"></i>${legend[0]}</span><span><i style="background:var(--pri)"></i>${legend[1]}</span></div>`}<div class="cols" role="list">${rows.map((r) => html`<div role="listitem" tabindex="0" aria-label=${`${r.x}: ${legend ? legend[0] + " " + fmt(r.plan) + ", " + legend[1] + " " : ""}${fmt(r.real)}`}><div class="p">${r.plan > 0 && html`<i style=${`height:${(r.plan / top) * 100}%;background:var(--plan)`}></i>`}${r.real > 0 && html`<i style=${`height:${(r.real / top) * 100}%;background:var(--pri)`}></i>`}</div><span class=${cx("x", r.on && "on")}>${r.x}</span><span class="tipbox">${r.plan != null && html`${legend[0]} ${fmt(r.plan)}, `}${legend ? legend[1] + " " : ""}${fmt(r.real)}</span></div>`)}</div></div>`;
};
export const HBars = ({ rows, fmt, max }) => { const top = max || Math.max(1, ...rows.map((r) => r.v)); return html`<div class="hb">${rows.map((r) => html`<div key=${r.id || r.x}><span class="cut" title=${r.x}>${r.href ? html`<a href=${r.href}>${r.x}</a>` : r.x}</span><span class="tr"><i style=${`width:${Math.min(100, (r.v / top) * 100)}%`}></i></span><span class="v">${fmt(r.v)}</span></div>`)}</div>`; };
export function Line({ pts, min, max, fmt, label }) { // pts: [{x, y}]
  const r = useRef(), [w, setW] = useState(480), [hv, setHv] = useState(null);
  useEffect(() => { const ro = new ResizeObserver(() => setW(r.current?.clientWidth || 480)); ro.observe(r.current); return () => ro.disconnect(); }, []);
  const H = 170, T = 22, B = 26, L = 34, R = 18, lo = min ?? Math.min(...pts.map((p) => p.y)), hi = max ?? Math.max(...pts.map((p) => p.y)), sp = hi - lo || 1;
  const X = (i) => (pts.length < 2 ? (L + w - R) / 2 : L + (i * (w - L - R)) / (pts.length - 1)), Y = (v) => T + (1 - (v - lo) / sp) * (H - T - B);
  const show = (i) => i === pts.length - 1 || i === hv || pts.length <= 6, step = Math.ceil(pts.length / Math.max(1, Math.floor(w / 80)));
  return html`<svg ref=${r} class="line" viewBox=${`0 0 ${w} ${H}`} role="img" aria-label=${label}>${[lo, (lo + hi) / 2, hi].map((v) => html`<g><line x1=${L} x2=${w - R} y1=${Y(v)} y2=${Y(v)} stroke="var(--line)" /><text x=${L - 6} y=${Y(v) + 4} text-anchor="end">${fmt(v)}</text></g>`)}<polyline fill="none" stroke="var(--pri)" stroke-width="2" stroke-linejoin="round" points=${pts.map((p, i) => `${X(i)},${Y(p.y)}`).join(" ")} />${pts.map((p, i) => html`<g onMouseEnter=${() => setHv(i)} onMouseLeave=${() => setHv(null)}><circle cx=${X(i)} cy=${Y(p.y)} r="14" fill="transparent" /><circle cx=${X(i)} cy=${Y(p.y)} r="4.5" fill="var(--pri)" stroke="var(--surface)" stroke-width="2" />${show(i) && html`<text class="val" x=${Math.min(X(i), w - R - 4)} y=${Y(p.y) - 11} text-anchor=${i === pts.length - 1 && pts.length > 1 ? "end" : "middle"}>${fmt(p.y)}</text>`}${i % step === 0 && html`<text x=${X(i)} y=${H - 6} text-anchor=${i === 0 && pts.length > 1 ? "start" : i === pts.length - 1 && pts.length > 1 ? "end" : "middle"}>${p.x}</text>`}</g>`)}</svg>`;
}
export const go = (h) => { if (location.hash === "#" + h) dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = h; };
