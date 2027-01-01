// Khởi động, định tuyến, và nhịp nhắc nhở.
import { html, render, useStore, useState, useEffect, useErrorBoundary, Whole, Toasts, Modals, toast, fail, Btn, Card, Icon, go } from "./ui.js";
import { S, connect, ready, list, onStore, unsaved, bump, inClaude, exportAll, saveAs } from "./store.js";
import { today, cut } from "./util.js";
import { Side, TabBar, useRoute, setAssistantOpener } from "./shell.js";
import { tick, onNoti, pushNoti, settings, CORE } from "./data.js";
import { Drawer } from "./pages/assistant.js";
import { Welcome } from "./start.js";
import { applyMode, mode } from "./pages/prefs.js";
import Prefs from "./pages/prefs.js";
import Home from "./pages/home.js";
import Timetable, { Exams } from "./pages/timetable.js";
import Plan from "./pages/plan.js";
import Courses, { Course, Topic, Cards } from "./pages/courses.js";
import Session from "./pages/session.js";
import Practice, { Exam, Attempt } from "./pages/practice.js";
import Oral from "./pages/oral.js";
import Tasks from "./pages/tasks.js";
import Grades from "./pages/grades.js";
import Documents, { Doc } from "./pages/documents.js";
import Life from "./pages/life.js";
import Fit from "./pages/fit.js";
import { FitBadge } from "./workout.js";
import Stats from "./pages/analytics.js";
import Notices from "./pages/notices.js";
import Sheet from "./pages/sheet.js";
import Group from "./share.js";
import Check from "./pages/check.js";
import * as TM from "./timer.js";

const PAGES = { home: Home, timetable: Timetable, exams: Exams, plan: Plan, session: Session, courses: Courses, course: Course, topic: Topic, cards: Cards, practice: Practice, exam: Exam, attempt: Attempt, oral: Oral, tasks: Tasks, task: Tasks, grades: Grades, documents: Documents, doc: Doc, life: Life, fit: Fit, stats: Stats, notices: Notices, prefs: Prefs, sheet: Sheet, group: Group, check: Check };

function Running({ r }) { const [, f] = useState(0); useEffect(() => TM.onTimer(() => f((v) => v + 1)), []); const t = TM.T; if (!t.on || (r.name === "session" && r.args[0] === t.ctx?.sessionId)) return null; const l = TM.leftMs(); return html`<div style="position:fixed;right:20px;bottom:88px;z-index:25" class="card row"><${Icon} n="timer" /><a class="link num b" href=${t.ctx?.sessionId ? `#session-${t.ctx.sessionId}` : "#plan"}>${t.phase === "rest" ? "Nghỉ" : "Đang học"} ${String(Math.floor(l / 60000)).padStart(2, "0")}:${String(Math.floor(l / 1000) % 60).padStart(2, "0")}</a><${Btn} sm onClick=${TM.pause}>Dừng<//></div>`; }

// Một trang hỏng không được kéo cả app theo: báo tại chỗ, trang khác và nút xuất dữ liệu vẫn dùng được.
function Guard({ children, name }) {
  const [e, again] = useErrorBoundary((x) => console.error("Trang hỏng:", name, x?.message)); if (!e) return html`<${Whole} key="ok">${children}<//>`;
  const out = async () => { try { await saveAs(`sao-luu-student-life-os-${today()}.json`, JSON.stringify(await exportAll())); toast("Đã xuất bản sao lưu"); } catch (x) { if (x.code !== "declined") fail(x, "Chưa xuất được"); } };
  return html`<${Whole} key="hong"><header class="bar"><div class="t"><h1 class="cut">Trang này gặp lỗi</h1></div></header><main><${Card}><div class="stack g12"><p>Dữ liệu của bạn vẫn còn. Thử lại, hoặc mở trang khác. Nếu vẫn lỗi, xuất bản sao lưu rồi vào Tùy chỉnh để kiểm tra.</p><p class="sm mut" role="alert">${String(e?.message || e).slice(0, 200)}</p><div class="row wrap"><${Btn} kind="pri" onClick=${again}>Thử lại<//>${name !== "home" && html`<${Btn} onClick=${() => go("home")}>Về Hôm nay<//>`}${name !== "prefs" && html`<${Btn} onClick=${() => go("prefs")}>Tùy chỉnh<//>`}<${Btn} icon="download" onClick=${out}>Xuất toàn bộ<//></div></div><//></main><//>`;
}

function App() {
  useStore(); const r = useRoute(), [ai, setAi] = useState(null);
  useEffect(() => { setAssistantOpener((text) => setAi({ text, k: Date.now() })); }, []);
  if (S.mode === "boot") return html`<div class="welcome"><h1>Hôm nay học gì, học ở trang nào, làm bài nào</h1><p class="ink2">${S.slow ? "Kết nối kho dữ liệu lâu hơn thường lệ. Vẫn đang thử, bạn chưa cần tải lại." : "Đang mở kho dữ liệu của bạn…"}</p><div class="sk" style="height:180px"></div><div class="sk" style="height:90px"></div></div>`;
  ready(...CORE); const fresh = ready("settings", "semesters", "courses", "profile"), empty = fresh && !settings().onboarded && !list("semesters").length && !list("courses").length;
  if (empty && S.mode !== "demo" && r.name !== "check") return html`<${Welcome} /><${Modals} /><${Toasts} />`;
  const P = PAGES[r.name] || Home;
  return html`<div class="app"><${Side} r=${r} /><div class="main"><${Guard} key=${r.name + (["course"].includes(r.name) ? r.args[0] : r.args.join("-"))} name=${r.name}><${P} args=${r.args} name=${r.name} /><//></div></div><${TabBar} r=${r} />${ai && html`<${Drawer} key=${ai.k} first=${ai.text} close=${() => setAi(null)} />`}<${Running} r=${r} /><${FitBadge} r=${r} up=${TM.T.on} /><${Modals} /><${Toasts} />`;
}

const el = document.getElementById("app"); el.textContent = ""; render(html`<${Guard} name="app"><${App} /><//>`, el);
if (mode() === "auto") { applyMode("auto"); new MutationObserver(() => mode() === "auto" && applyMode("auto")).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] }); matchMedia("(prefers-color-scheme:dark)").addEventListener("change", () => mode() === "auto" && applyMode("auto")); }

// Nhắc nhở: hiện trong app, và gửi thông báo hệ thống nếu đã cài app và cho phép.
// Nhiều lời nhắc tới cùng lúc thì gộp thành một, để không che mất lỗi hay nút Hoàn tác đang hiện.
const LOUD = ["class", "deadline", "exam", "study", "fit", "risk"]; let bag = [], ring = 0;
const group = (xs) => (xs.length < 2 ? xs[0] : { title: `${xs.length} nhắc nhở mới`, body: xs.slice(0, 3).map((x) => x.title).join("; ") + (xs.length > 3 ? "…" : ""), to: "notices", key: "gop" });
onNoti.add((n) => { bag.push(n); ring ||= setTimeout(() => {
  const all = bag.sort((a, b) => LOUD.indexOf(a.type) - LOUD.indexOf(b.type)), xs = all.filter((x) => LOUD.includes(x.type)), x = group(xs); bag = []; ring = 0;
  if (x && S.mode !== "demo") toast(xs.length < 2 ? x.title : `${x.title}: ${cut(xs[0].title, 60)}`, { action: xs.length < 2 ? "Mở" : "Xem", run: () => go(x.to || "notices"), ms: 8000, soft: true });
  pushNoti(group(all));
}, 300); });
let due = 0; const soon = () => { clearTimeout(due); due = setTimeout(tick, 1500); };
onStore(soon);
// Trang mở qua nửa đêm, hoặc điện thoại vừa mở lại: vẽ lại theo ngày giờ hiện tại rồi mới nhắc.
let day = today(); const turn = (force) => { if (force || today() !== day) { day = today(); bump(); } tick(); };
setInterval(turn, 30000); document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && S.mode !== "boot" && turn(true));
addEventListener("beforeunload", (e) => { if (unsaved()) e.preventDefault(); });
addEventListener("error", (e) => console.error("Lỗi giao diện:", e.message, e.filename?.split("/").pop(), e.lineno));

// Ngoài Claude: cài lên màn hình chính, mở được khi mất mạng, tự báo bản mới.
if (!inClaude()) import("./pwa.js").catch((e) => console.warn("Chưa bật được chế độ ngoại tuyến:", e?.message));

// Bản mới của trang thì nạp lại: nhớ đường dẫn đang mở.
const hot = globalThis.claude?.hot; hot?.snapshot?.(() => ({ hash: location.hash }));
const start = (d) => { if (d?.hash && !location.hash) location.hash = d.hash; connect(); };
hot?.ready ? hot.ready(start) : start(hot?.data);
