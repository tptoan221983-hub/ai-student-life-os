// Khởi động, định tuyến, và nhịp nhắc nhở.
import { html, render, useStore, useState, useEffect, Toasts, Modals, toast, Btn, Icon, go } from "./ui.js";
import { S, connect, ready, list, onStore, unsaved, bump, inClaude } from "./store.js";
import { today } from "./util.js";
import { Side, TabBar, useRoute, setAssistantOpener } from "./shell.js";
import { tick, onNoti, systemNoti, settings } from "./data.js";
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
import Tasks from "./pages/tasks.js";
import Grades from "./pages/grades.js";
import Documents, { Doc } from "./pages/documents.js";
import Life from "./pages/life.js";
import Stats from "./pages/analytics.js";
import Notices from "./pages/notices.js";
import Sheet from "./pages/sheet.js";
import Group from "./share.js";
import Check from "./pages/check.js";
import * as TM from "./timer.js";

const PAGES = { home: Home, timetable: Timetable, exams: Exams, plan: Plan, session: Session, courses: Courses, course: Course, topic: Topic, cards: Cards, practice: Practice, exam: Exam, attempt: Attempt, tasks: Tasks, task: Tasks, grades: Grades, documents: Documents, doc: Doc, life: Life, stats: Stats, notices: Notices, prefs: Prefs, sheet: Sheet, group: Group, check: Check };

function Running({ r }) { const [, f] = useState(0); useEffect(() => TM.onTimer(() => f((v) => v + 1)), []); const t = TM.T; if (!t.on || (r.name === "session" && r.args[0] === t.ctx?.sessionId)) return null; const l = TM.leftMs(); return html`<div style="position:fixed;right:20px;bottom:88px;z-index:25" class="card row"><${Icon} n="timer" /><a class="link num b" href=${t.ctx?.sessionId ? `#session-${t.ctx.sessionId}` : "#plan"}>${t.phase === "rest" ? "Nghỉ" : "Đang học"} ${String(Math.floor(l / 60000)).padStart(2, "0")}:${String(Math.floor(l / 1000) % 60).padStart(2, "0")}</a><${Btn} sm onClick=${TM.pause}>Dừng<//></div>`; }

function App() {
  useStore(); const r = useRoute(), [ai, setAi] = useState(null);
  useEffect(() => { setAssistantOpener((text) => setAi({ text, k: Date.now() })); }, []);
  if (S.mode === "boot") return html`<div class="welcome"><h1>Hôm nay học gì, học ở trang nào, làm bài nào</h1><p class="ink2">${S.slow ? "Kết nối kho dữ liệu lâu hơn thường lệ. Vẫn đang thử, bạn chưa cần tải lại." : "Đang mở kho dữ liệu của bạn…"}</p><div class="sk" style="height:180px"></div><div class="sk" style="height:90px"></div></div>`;
  const fresh = ready("settings", "semesters", "courses", "profile"), empty = fresh && !settings().onboarded && !list("semesters").length && !list("courses").length;
  if (empty && S.mode !== "demo" && r.name !== "check") return html`<${Welcome} /><${Modals} /><${Toasts} />`;
  const P = PAGES[r.name] || Home;
  return html`<div class="app"><${Side} r=${r} /><div class="main"><${P} key=${r.name + (["course"].includes(r.name) ? r.args[0] : r.args.join("-"))} args=${r.args} name=${r.name} /></div></div><${TabBar} r=${r} />${ai && html`<${Drawer} key=${ai.k} first=${ai.text} close=${() => setAi(null)} />`}<${Running} r=${r} /><${Modals} /><${Toasts} />`;
}

const el = document.getElementById("app"); el.textContent = ""; render(html`<${App} />`, el);
if (mode() === "auto") { applyMode("auto"); new MutationObserver(() => mode() === "auto" && applyMode("auto")).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] }); matchMedia("(prefers-color-scheme:dark)").addEventListener("change", () => mode() === "auto" && applyMode("auto")); }

// Nhắc nhở: hiện trong app, và gửi thông báo hệ thống nếu đã cài app và cho phép.
onNoti.add(async (n) => { if (["class", "study", "deadline", "exam", "risk"].includes(n.type) && S.mode !== "demo") toast(n.title, { action: "Mở", run: () => go(n.to || "notices"), ms: 8000 }); if (S.mode !== "real") return; const s = await systemNoti(); if (s.state === "granted") s.d.notification.show({ body: [n.title, n.body].filter(Boolean).join(". ").slice(0, 290) }).catch(() => {}); });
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
