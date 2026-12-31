// Màn hình đầu tiên và khởi tạo hồ sơ.
import { html, Btn, Icon, Form, Input, Select, useForm, useState, openModal, toast, go, ask, fail } from "./ui.js";
import { S, put, enterDemo, exitDemo, importAll, readBackup, inClaude } from "./store.js";
import { saveProfile, saveSettings, longTerm } from "./data.js";
import { PRESETS } from "./logic/gpa.js";
import { uid, today, parseNum } from "./util.js";
import { Logo, StoreNotes } from "./shell.js";

export async function enterDemoMode() { const { demoData } = await import("./demo.js"); enterDemo(demoData()); go("home"); toast("Đang xem dữ liệu mẫu"); }

// Khôi phục từ tệp sao lưu. Trả về số bản ghi, 0 khi người dùng đổi ý hoặc tệp hỏng.
export async function restore(file, busy = () => {}) {
  try {
    const b = readBackup(JSON.parse((await file.text()).replace(/^\uFEFF/, ""))), demo = S.mode === "demo";
    if (!(await ask({ title: "Khôi phục dữ liệu?", body: `${b.at ? `Bản sao lưu lúc ${b.at.toLocaleString("vi-VN")}` : "Bản sao lưu không ghi ngày"}, ${b.rows.length} bản ghi${b.bad ? `, bỏ qua ${b.bad} dòng hỏng` : ""}. Mục trùng sẽ bị thay bằng bản trong tệp.${demo ? " Dữ liệu mẫu sẽ đóng lại để ghi vào kho của bạn." : ""}`, ok: "Khôi phục" }))) return 0;
    busy(true); if (demo) exitDemo(); const n = await importAll(b); toast(`Đã khôi phục ${n} bản ghi`); return n;
  } catch (x) { fail(x instanceof SyntaxError ? { message: "Tệp không đọc được." } : x, "Chưa khôi phục được"); return 0; } finally { busy(false); }
}
export const RestoreBtn = ({ busy, on }) => html`<label class="btn" aria-disabled=${String(!!on)}><${Icon} n="upload" c="s" />${on ? "Đang khôi phục" : "Khôi phục từ tệp"}<input class="sr" type="file" accept=".json,application/json" disabled=${!!on} onChange=${(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) restore(f, busy); }} /></label>`;

function Setup({ close }) {
  const y = +today().slice(0, 4), m = +today().slice(5, 7), [f, , b] = useForm({ name: "", school: "", major: "", sem: m >= 8 ? `Học kỳ 1, ${y}–${y + 1}` : `Học kỳ ${m <= 1 ? 1 : 2}, ${y - 1}–${y}`, start: "", end: "", scheme: "", gpa: "" }), [err, setErr] = useState({});
  const save = async () => { const e = {}, g = parseNum(f.gpa); if (!f.sem.trim()) e.sem = "Nhập tên học kỳ."; if (f.gpa !== "" && !(g >= 0 && g <= 4)) e.gpa = "Từ 0 đến 4."; if (f.start && f.end && f.end < f.start) e.end = "Phải sau ngày bắt đầu."; if (longTerm(f)) e.end = "Học kỳ dài hơn một năm. Kiểm tra lại năm của hai ngày."; setErr(e); if (Object.keys(e).length) return; const id = uid(); try { await put("semesters", { id, name: f.sem.trim(), start: f.start, end: f.end, order: 1 }); await saveProfile({ name: f.name.trim(), school: f.school.trim(), major: f.major.trim(), semesterId: id, createdAt: Date.now() }); await saveSettings({ onboarded: true, ...(f.scheme ? { schemeId: f.scheme } : {}), targetGpa: g }); close(true); go("home"); } catch { setErr({ top: "Chưa lưu được vào tài khoản này. Nếu trang được chia sẻ cho bạn với quyền chỉ xem thì thay đổi không lưu được. Bấm Hủy rồi chọn Xem dữ liệu mẫu." }); } };
  return html`<${Form} title="Khai báo ban đầu" close=${close} ok="Bắt đầu" onOk=${save} err=${err.top}><${Input} label="Bạn muốn được gọi là gì?" ...${b("name")} autofocus /><div class="grid2"><${Input} label="Trường" ...${b("school")} /><${Input} label="Ngành" ...${b("major")} /></div><${Input} label="Học kỳ hiện tại" ...${b("sem")} err=${err.sem} /><div class="grid2"><${Input} label="Ngày bắt đầu" type="date" ...${b("start")} /><${Input} label="Ngày kết thúc" type="date" ...${b("end")} err=${err.end} hint="Lịch học lặp sẽ dừng ở ngày này." /></div><${Select} label="Quy chế điểm" ...${b("scheme")} options=${[["", "Chọn sau"], ...Object.values(PRESETS).map((p) => [p.id, p.name])]} hint="Sửa được từng mức ở trang Điểm và GPA." /><${Input} label="Mục tiêu GPA học kỳ (hệ 4)" inputmode="decimal" ...${b("gpa")} err=${err.gpa} /><//>`;
}
const EX = [["19:00", "Ôn lại: Khái niệm ma trận", "t-lilac", "history"], ["19:10", "Học: Điều kiện nhân hai ma trận", "t-blue", "book-open"], ["19:40", "Làm bài tập 1.1 và 1.2", "t-peach", "pencil"], ["20:20", "Kiểm tra cuối buổi: 5 câu", "t-mint", "circle-check"]];
export function Welcome() {
  const [on, setOn] = useState(false);
  return html`<div class="welcome"><div class="brand" style="padding:0"><${Logo} />AI Student Life OS</div>${(S.left > 0 || (S.mode === "local" && inClaude())) && html`<${StoreNotes} />`}
    <div class="home" style="align-items:center"><div class="stack"><h1>Hôm nay học gì, học ở trang nào, làm bài nào</h1><p class="ink2" style="font-size:17px;max-width:46ch">Tải đề cương và giáo trình lên. App đọc ra từng chương, xếp thành buổi học theo giờ rảnh của bạn, và dời lại khi bạn bận.</p><div class="row wrap"><${Btn} kind="pri" onClick=${() => openModal(Setup)}>Bắt đầu với dữ liệu của tôi<//><${Btn} onClick=${enterDemoMode}>Xem thử dữ liệu mẫu<//><${RestoreBtn} on=${on} busy=${setOn} /></div>${(S.mode !== "local" || !inClaude()) && html`<p class="sm mut">${S.mode === "real" ? "Dữ liệu lưu trong kho riêng của tài khoản Claude, chỉ bạn đọc được." : S.mode === "own" ? "Dữ liệu lưu ngay trong trình duyệt này, không gửi đi đâu và không đồng bộ sang máy khác." : S.reason}</p>`}</div>
      <section class="card" aria-label="Ví dụ một buổi học"><p class="sm mut" style="margin-bottom:12px">Ví dụ một buổi học</p><ol class="script">${EX.map(([t, x, k, i]) => html`<li><time>${t}</time><span class="rail"><b class=${k}><${Icon} n=${i} /></b></span><div class="bd"><p>${x}</p>${i !== "circle-check" && html`<div class="srcs"><span class="src"><${Icon} n="file-text" c="s" />Giáo trình, tr. ${i === "history" ? 1 : i === "pencil" ? 3 : 2}</span></div>`}</div></li>`)}</ol></section></div></div>`;
}
