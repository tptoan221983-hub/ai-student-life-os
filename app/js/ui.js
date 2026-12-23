// Thành phần giao diện dùng chung.
import { html, render, useState, useEffect, useLayoutEffect, useRef, useMemo, useErrorBoundary } from "../vendor/preact-htm.js";
import { ICONS } from "./icons.js";
import { S, onStore } from "./store.js";
import { inline, render as mdRender } from "./md.js";
export { html, render, useState, useEffect, useRef, useMemo, useErrorBoundary };

export const useStore = () => { const [, f] = useState(0); useEffect(() => onStore(() => f((v) => v + 1)), []); return S.ver; };
export const cx = (...a) => a.filter(Boolean).join(" ");
export const Icon = ({ n, c = "" }) => html`<svg class=${cx("ic", c)} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: ICONS[n] || "" }}></svg>`;
export const Btn = ({ icon, children, kind = "", sm, busy, ...p }) => html`<button type="button" class=${cx("btn", kind, sm && "sm")} ...${p} disabled=${p.disabled || busy}>${icon && html`<${Icon} n=${busy ? "refresh-cw" : icon} c="s" />`}${children}</button>`;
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
export const Input = ({ label, hint, err, cls, sm, value, onInput, onChange: _c, type = "text", ...p }) => html`<${Field} ...${{ label, hint, err, cls }}>${(id) => html`<input id=${id} name=${id} class=${cx("in", sm && "sm")} type=${type} value=${value ?? ""} onInput=${(e) => onInput(e.target.value)} autocomplete="off" ...${p} />`}<//>`;
export const Area = ({ label, hint, err, cls, value, onInput, onChange: _c, ...p }) => html`<${Field} ...${{ label, hint, err, cls }}>${(id) => html`<textarea id=${id} name=${id} class="in" value=${value ?? ""} onInput=${(e) => onInput(e.target.value)} ...${p}></textarea>`}<//>`;
export const Select = ({ label, hint, err, cls, value, onChange, onInput: _i, options, sm, ...p }) => html`<${Field} ...${{ label, hint, err, cls }}>${(id) => html`<select id=${id} name=${id} class=${cx("in", sm && "sm")} value=${value ?? ""} onChange=${(e) => onChange(e.target.value)} ...${p}>${options.map(([v, t]) => html`<option key=${v} value=${v} selected=${String(v) === String(value ?? "")}>${t}</option>`)}</select>`}<//>`;
export const Check = ({ checked, onChange, children, ...p }) => html`<label class="ck"><input type="checkbox" checked=${!!checked} onChange=${(e) => onChange(e.target.checked)} ...${p} /><span>${children}</span></label>`;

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
  const send = async (e) => { e.preventDefault(); if (run.current || busy || disabled) return; run.current = true; setOn(true); try { await onOk(); } catch (x) { fail(x, "Chưa lưu được"); } run.current = false; if (live.current) setOn(false); };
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
