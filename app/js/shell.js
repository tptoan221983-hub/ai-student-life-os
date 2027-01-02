// Khung trang: thanh bên, thanh trên, thanh dưới trên điện thoại.
import { html, useStore, Icon, IB, Btn, useState, useEffect, go, openModal, Dialog, toast, ask, fail } from "./ui.js";
import { S, retryFailed, dropFailed, exitDemo, stuck, cutOff, reconnect, reach, takeLeft, dropLeft } from "./store.js";
import { notis, openTasks, profile } from "./data.js";
import { today } from "./util.js";

export const NAV = [["home", "layout-dashboard", "Hôm nay"], ["timetable", "calendar-days", "Thời khóa biểu"], ["plan", "route", "Kế hoạch học"], ["courses", "book-open", "Môn học"], ["practice", "clipboard-pen-line", "Luyện đề"], ["oral", "mic", "Vấn đáp"], ["tasks", "list-checks", "Việc và deadline"], ["grades", "graduation-cap", "Điểm và GPA"], ["documents", "folder", "Tài liệu"], ["life", "compass", "Đời sống"], ["fit", "dumbbell", "Thể dục"], ["stats", "chart-no-axes-column", "Thống kê"]];
const GROUP = { course: "courses", topic: "courses", cards: "courses", sheet: "courses", session: "plan", exam: "practice", attempt: "practice", group: "practice", task: "tasks", doc: "documents", exams: "timetable", check: "prefs" };
export const route = () => { const [name, ...args] = (location.hash.slice(1) || "home").split("-"); return { name, args }; };
export const useRoute = () => { const [r, set] = useState(route()); useEffect(() => { const f = () => { set(route()); scrollTo(0, 0); }; addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []); return r; };

// Mở khung trợ lý để gõ, hoặc bật micro để nói. Trợ lý tự đăng ký hai việc này khi app chạy.
let openAI = () => {}, talk = () => {};
export const setAssistantOpener = (f) => (openAI = f), setTalker = (f) => (talk = f);
export const askAI = (text) => openAI(text || ""), talkAI = () => talk();

export const Logo = () => html`<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="var(--pri)"/><path d="M8 9.5h5.2c1.6 0 2.8 1.2 2.8 2.7v11c0-1.2-1.1-2-2.5-2H8z" fill="var(--pri-ink)"/><path d="M24 9.5h-5.2c-1.6 0-2.8 1.2-2.8 2.7v11c0-1.2 1.1-2 2.5-2H24z" fill="var(--pri-ink)" opacity=".62"/><circle cx="23" cy="8.5" r="3.6" fill="var(--lemon-l)" stroke="var(--pri)" stroke-width="1.6"/></svg>`;

const WHY = { quota_exceeded: "Kho dữ liệu đã đầy, hãy xóa bớt tài liệu cũ.", invalid_argument: "Có mục quá lớn hoặc sai định dạng.", permission_denied: "Tài khoản này không có quyền lưu vào trang.", revoked: "Quyền lưu vào trang đã bị thu lại." };
async function again() {
  await retryFailed(); if (!S.failed.length) return toast("Đã lưu các thay đổi còn lại");
  const n = S.failed.length, why = WHY[S.failed[0].e?.code] || "Không kết nối được kho dữ liệu. App tự thử lại khi có mạng.";
  toast(`Vẫn còn ${n} thay đổi chưa lưu. ${why}`, { err: true, ms: 12000, action: "Bỏ các thay đổi này", run: async () => { if (await ask({ title: `Bỏ ${n} thay đổi chưa lưu?`, body: "Màn hình sẽ trở về bản đang có trong kho. Những gì vừa sửa mà chưa lưu sẽ mất.", ok: "Bỏ thay đổi", danger: true })) dropFailed(); } });
}
function Sync() {
  if (S.failed.length) return html`<button class="chip t-rose" onClick=${again}><${Icon} n="cloud-off" c="s" />${S.failed.length} thay đổi chưa lưu, thử lại</button>`;
  if (S.mode === "demo") return null;
  return html`<span class="sync" title=${S.mode === "real" ? "Lưu trong kho riêng của tài khoản Claude" : S.mode === "own" ? "Lưu trong trình duyệt này, không đồng bộ sang máy khác" : "Lưu tạm trong trình duyệt này"}><${Icon} n=${cutOff() ? "cloud-off" : S.saving ? "refresh-cw" : "cloud"} c="s" /><span>${S.saving ? "Đang lưu" : cutOff() ? "Đang nối lại" : S.mode === "local" ? "Lưu tạm" : "Đã lưu"}</span></span>`;
}
// Nhắc một lần ở bản chạy ngoài Claude: dữ liệu nằm ở đâu và làm gì để không mất.
const SEEN = "slos:note"; export const WIN = /Windows/.test(navigator.userAgent); export const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
function Device() {
  const [off, setOff] = useState(() => { try { return !!localStorage.getItem(SEEN); } catch { return true; } }), home = navigator.standalone || matchMedia("(display-mode: standalone)").matches; if (off) return null;
  const hide = () => { try { localStorage.setItem(SEEN, "1"); } catch { /* trình duyệt chặn */ } setOff(true); };
  return html`<div class="banner blue" role="status"><${Icon} n="info" /><span class="grow"><b>Dữ liệu nằm trong trình duyệt này,</b> không đồng bộ sang máy khác. Thỉnh thoảng vào Tùy chỉnh, bấm Xuất toàn bộ để giữ một bản.${IOS && !home && " Trên iPhone, bấm nút Chia sẻ của Safari rồi chọn Thêm vào MH chính: Safari có thể tự xóa dữ liệu của trang web 7 ngày không mở, app trên màn hình chính thì không."}</span><${Btn} sm onClick=${hide}>Đã hiểu<//></div>`;
}
// Các tình trạng của kho mà người dùng cần biết và xử lý được ngay.
export function StoreNotes() {
  const [busy, setBusy] = useState("");
  const move = async () => { setBusy("move"); try { const n = await takeLeft(); toast(`Đã chuyển ${n} mục vào tài khoản`); } catch (e) { fail(e, "Chưa chuyển hết, bản tạm vẫn còn"); } setBusy(""); };
  const drop = async () => { if (await ask({ title: "Xóa bản tạm?", body: `${S.left} mục nhập lúc chưa kết nối sẽ mất hẳn. Dữ liệu trong tài khoản không đổi.`, ok: "Xóa bản tạm", danger: true })) dropLeft(); };
  const retry = async () => { setBusy("reach"); const ok = await reach(); setBusy(""); toast(ok ? "Đã kết nối kho dữ liệu của tài khoản" : "Vẫn chưa kết nối được", { err: !ok }); };
  return html`${stuck() && html`<div class="banner rose" role="alert"><${Icon} n="cloud-off" /><span class="grow"><b>Chưa đọc được dữ liệu của bạn.</b> Có thể mạng đang yếu. Dữ liệu trong tài khoản vẫn còn nguyên.</span><${Btn} sm onClick=${reconnect}>Thử lại<//></div>`}
    ${S.left > 0 && html`<div class="banner" role="status"><${Icon} n="info" /><span class="grow">Trình duyệt này còn <b>${S.left} mục</b> nhập lúc chưa kết nối được tài khoản.</span><${Btn} sm onClick=${drop} disabled=${!!busy}>Xóa bản tạm<//><${Btn} sm kind="pri" busy=${busy === "move"} onClick=${move}>Chuyển vào tài khoản<//></div>`}
    ${S.mode === "own" && html`<${Device} />`}
    ${S.mode === "local" && html`<div class="banner"><${Icon} n="cloud-off" /><span class="grow">${S.reason}</span>${globalThis.claude?.use && html`<${Btn} sm busy=${busy === "reach"} onClick=${retry}>Kết nối lại<//>`}</div>`}`;
}

export function Side({ r }) {
  useStore(); const on = GROUP[r.name] || r.name, late = openTasks().filter((t) => t.due && t.due < today()).length;
  return html`<aside class="side"><a class="brand" href="#home"><${Logo} /><span>AI Student<br />Life OS</span></a>
    <nav class="nav" aria-label="Chính">${NAV.map(([k, i, t]) => html`<a key=${k} href=${"#" + k} aria-current=${on === k ? "page" : undefined}><${Icon} n=${i} />${t}${k === "tasks" && late > 0 && html`<span class="cnt" title="Quá hạn">${late}</span>`}</a>`)}</nav>
    <div class="foot nav"><a href="#prefs" aria-current=${on === "prefs" ? "page" : undefined}><${Icon} n="settings" />Tùy chỉnh</a></div></aside>`;
}
function More({ close }) { return html`<${Dialog} title="Tất cả mục" close=${close}><div class="body"><div class="mid nav">${[...NAV.slice(4), ["exams", "calendar-x", "Lịch thi"], ["cards", "layers", "Flashcard"], ["notices", "bell", "Thông báo"], ["prefs", "settings", "Tùy chỉnh"]].map(([k, i, t]) => html`<a href=${"#" + k} onClick=${() => close()}><${Icon} n=${i} />${t}</a>`)}</div></div><//>`; }
export function TabBar({ r }) {
  const on = GROUP[r.name] || r.name, tab = ([k, i, t]) => html`<a key=${k} href=${"#" + k} aria-current=${on === k ? "page" : undefined}><${Icon} n=${i} />${{ timetable: "Lịch", plan: "Kế hoạch", courses: "Môn học" }[k] || t}</a>`;
  return html`<nav class="tabbar" aria-label="Chính">${NAV.slice(0, 3).map(tab)}<button type="button" class="mic" aria-label="Nói với trợ lý" onClick=${talkAI}><span><${Icon} n="mic" /></span>Trợ lý</button>${tab(NAV[3])}<button onClick=${() => openModal(More)} aria-current=${NAV.slice(4).some((x) => x[0] === on) ? "page" : undefined}><${Icon} n="menu" />Thêm</button></nav>`;
}
export function Page({ title, back, actions, children }) {
  useStore(); const un = notis().filter((n) => !n.read).length;
  useEffect(() => { document.title = `${title} | AI Student Life OS`; }, [title]);
  return html`<header class="bar">${back && html`<a class="ib" href=${"#" + back} aria-label="Quay lại"><${Icon} n="arrow-left" /></a>`}<div class="t"><h1 class="cut">${title}</h1></div><${Sync} />
    <${IB} icon="message-square-text" label="Hỏi AI" onClick=${() => askAI()} />
    <a class="ib" href="#notices" aria-label=${`Thông báo, ${un} chưa đọc`}><${Icon} n="bell" />${un > 0 && html`<span class="dot">${un > 99 ? "99+" : un}</span>`}</a>
    <claude-share hidden><button type="button" class="ib" aria-label="Chia sẻ trang" title="Chia sẻ trang"><${Icon} n="share-2" /></button></claude-share></header>
    ${S.mode === "demo" && html`<div class="banner" role="status"><${Icon} n="info" /><span class="grow"><b>Đang xem dữ liệu mẫu.</b><span class="nos"> Mọi thứ ở đây là ví dụ, không lưu và không trộn với dữ liệu thật của bạn.</span></span><${Btn} sm onClick=${() => { exitDemo(); go("home"); }}>Thoát dữ liệu mẫu<//></div>`}
    ${S.deny && html`<div class="banner rose" role="status"><${Icon} n="cloud-off" /><span class="grow"><b>Thay đổi chưa lưu được vào tài khoản này.</b> Nếu trang được chia sẻ cho bạn với quyền chỉ xem, hãy xin quyền sử dụng hoặc tạo bản của riêng bạn.</span><${Btn} sm onClick=${() => import("./start.js").then((m) => m.enterDemoMode())}>Xem dữ liệu mẫu<//></div>`}
    <${StoreNotes} />
    ${actions && html`<section class="row wrap" style="margin-bottom:16px" aria-label="Thao tác">${actions}</section>`}
    <main>${children}</main>`;
}
export const hello = () => { const h = new Date().getHours(), n = profile().name; return `${h < 11 ? "Chào buổi sáng" : h < 14 ? "Chào buổi trưa" : h < 18 ? "Chào buổi chiều" : "Chào buổi tối"}${n ? ", " + n : ""}`; };
