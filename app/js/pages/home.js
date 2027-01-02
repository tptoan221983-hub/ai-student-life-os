import { html, Card, Btn, Icon, Chip, Empty, useState, useEffect, openModal, cx, Columns, go, Loading, IB } from "../ui.js";
import { ready } from "../store.js";
import { Page, hello, askAI, talkAI } from "../shell.js";
import { CORE, titleOf, scriptOf, course, courses, tone, agenda, clock, fitLog, openTasks, week, gpaNow, semester, semesters, saveProfile, settings, saveSettings, notis, readNoti, chapters, events, list, dueCards, active, missed, spare } from "../data.js";
import { today, nowMin, hm, dayName, dur, sum, num, relDay, cut, diffDays, dm } from "../util.js";
import { KINDS, roomText } from "../logic/schedule.js";
import { Script, CourseChip, finishSession, TaskRow, TaskForm, CourseForm, SemesterForm, TermCheck, examSoon } from "../parts.js";
import { BusyDialog, Waiting } from "../flex.js";
import { AttMenu } from "../attendance.js";
import { GoalTiles } from "../rhythm.js";
import { SUGGEST } from "./assistant.js";
import { Drift, WeekCard } from "./plan.js";

const useClock = () => { const [, f] = useState(0); useEffect(() => { const i = setInterval(() => f((v) => v + 1), 20000); return () => clearInterval(i); }, []); };

// Học kỳ đã hết mà không còn kỳ thi nào: mời chuyển sang học kỳ sau. App không tự chuyển.
function NextTerm() {
  const t = today(), s = semester(); if (!s?.end || s.end >= t || settings().termSkip === s.id || courses().some((c) => c.examDate >= t)) return null;
  const sm = semesters(), rest = sm.slice(sm.findIndex((x) => x.id === s.id) + 1), nx = rest.find((x) => x.start && x.start <= t && (!x.end || x.end >= t)) || rest[0];
  return html`<div class="banner blue"><${Icon} n="calendar-days" /><span class="grow"><b>${s.name} đã kết thúc ngày ${dm(s.end)}.</b> ${nx ? `Chuyển sang ${nx.name} để lập kế hoạch và nhắc lịch cho các môn mới.` : "Thêm học kỳ mới để bắt đầu lại với các môn mới. Môn và điểm cũ vẫn giữ nguyên."}</span><div class="row wrap"><${Btn} sm onClick=${() => saveSettings({ termSkip: s.id })}>Để sau<//><${Btn} sm kind="pri" onClick=${() => (nx ? saveProfile({ semesterId: nx.id }).then(() => go("courses")) : openModal(SemesterForm).then((id) => id && go("courses")))}>${nx ? "Chuyển sang học kỳ mới" : "Thêm học kỳ mới"}<//></div></div>`;
}

function Setup() {
  const n = courses().length, ev = events().some((e) => e.kind === "class"), dc = list("documents").length, tp = courses().some((c) => chapters(c.id).length), pl = !!settings().planId;
  const steps = [["Khai báo học kỳ", !!semester(), "Đã xong", () => go("prefs")], ["Thêm các môn đang học", n > 0, "Thêm môn", () => openModal(CourseForm)], ["Nhập thời khóa biểu", ev, "Nhập lịch", () => go("timetable")], ["Tải đề cương và tài liệu, để AI đọc", dc > 0 && tp, "Tải tài liệu", () => go("documents")], ["Lập kế hoạch rồi xác nhận", pl, "Lập kế hoạch", () => go("plan")]];
  if (pl || settings().hideSetup) return null;
  const next = steps.findIndex((s) => !s[1]);
  return html`<${Card} title="Chuẩn bị để có kế hoạch học đầu tiên" actions=${html`<${IB} sm icon="x" label="Ẩn" onClick=${() => saveSettings({ hideSetup: true })} />`}><ul class="lst">${steps.map(([t, ok, b, run], i) => html`<li><span class=${cx("st", ok && "s2")}>${ok ? html`<${Icon} n="check" c="s" />` : html`<span class="xs b">${i + 1}</span>`}</span><span class=${cx("tt", ok && "mut")}>${t}</span>${!ok && html`<${Btn} sm kind=${i === next ? "pri" : ""} onClick=${run}>${b}<//>`}</li>`)}</ul><//>`;
}

function Next() {
  const t = today(), m = nowMin(), up = active().filter((s) => s.status === "planned" && (s.date > t || (s.date === t && s.end > m)));
  const s = up[0]; if (!s) return settings().planId ? html`<${Card}><${Empty} title="Không còn buổi học nào trong kế hoạch" action=${html`<${Btn} kind="pri" onClick=${() => go("plan")}>Lập kế hoạch mới<//>`}>Kế hoạch hiện tại đã học hết hoặc đã qua ngày.<//><//>` : null;
  const now = s.date === t && s.start <= m, k = scriptOf(s);
  return html`<section class="card next stack"><div class="row wrap sp"><span class="ink2">${now ? "Đang trong giờ học" : `${relDay(s.date)}, ${hm(s.start)}–${hm(s.end)}`}</span><${CourseChip} id=${s.courseId} /></div>
    <div class="stack g4"><h2>${titleOf(s)}</h2><p class="ink2">${k.goal}</p></div>
    <${Script} s=${s} live />
    <div class="row wrap"><a class="btn pri" href=${`#session-${s.id}`}><${Icon} n="play" c="s" />${now ? "Vào học tiếp" : "Bắt đầu học"}</a><${Btn} onClick=${() => openModal(BusyDialog, { ids: [s.id] })}>Dời buổi này<//><${Btn} onClick=${() => finishSession(s)}>Đã học xong<//></div></section>`;
}

function Today() {
  const t = today(), m = nowMin(), a = agenda(t, t).filter((x) => x.s?.status !== "waiting"), at = a.findIndex((x) => !x.ev?.noTime && x.end > m);
  const line = html`<li class="nowline" aria-hidden="true">${hm(m)}</li>`;
  return html`<${Card} title="Lịch hôm nay" actions=${html`<a class="btn sm" href="#timetable">Cả tuần</a>`}>${a.length ? html`<ul class="day-l">${a.map((x, i) => html`${i === at && line}<li class=${cx(((x.end <= m && !x.ev?.noTime) || (x.s && (x.s.status === "done" || spare(x.s))) || (x.ev?.fit && fitLog(x.ev.fit))) && "off")}><time>${clock(x)}</time><span class="stack g4">${x.s ? html`<a class="link" href=${`#session-${x.s.id}`}>${x.title}</a>` : x.ev?.fit ? html`<a class="link" href=${`#fit-day-${x.ev.fit}`}>${x.title}</a>` : html`<span style="font-weight:500">${x.title}</span>`}<span class="sm mut">${[x.s && course(x.courseId)?.name, roomText(x.kind, x.ev?.room), x.ev?.teacher].filter(Boolean).join(", ")}</span></span>${x.s ? (x.s.status === "done" ? html`<${Chip} tone="mint">Đã xong<//>` : spare(x.s) ? html`<${Chip}>Không cần nữa<//>` : html`<${Chip} tone=${tone(course(x.courseId))}>Tự học<//>`) : x.ev?.fit && fitLog(x.ev.fit) ? html`<${Chip} tone="mint">Đã tập<//>` : html`<span class="row g4"><${Chip} tone=${KINDS[x.kind].tone}>${KINDS[x.kind].label}<//><${AttMenu} x=${x} /></span>`}</li>`)}${at < 0 && line}</ul>` : html`<p class="ink2">Hôm nay chưa có lịch nào.</p>`}<//>`;
}

function Left() {
  const t = today(), miss = missed(), late = openTasks().filter((k) => k.due && k.due < t);
  if (!miss.length && !late.length) return null;
  return html`<${Card} title="Việc chưa hoàn thành" actions=${miss.length > 0 && html`<${Btn} sm onClick=${() => openModal(BusyDialog, { ids: miss.map((s) => s.id) })}>Xếp lại ${miss.length} buổi<//>`}><ul class="lst">${miss.slice(-4).map((s) => html`<li><${Icon} n="history" /><div class="tt"><a class="link" href=${`#session-${s.id}`}>${titleOf(s)}</a><span class="sm mut">${course(s.courseId)?.name || ""}, ${relDay(s.date)} ${hm(s.start)}</span></div><${Btn} sm onClick=${() => finishSession(s)}>Đã học<//></li>`)}${late.slice(0, 4).map((k) => html`<${TaskRow} t=${k} key=${k.id} />`)}</ul><//>`;
}

export default function Home() {
  useClock();
  if (!ready(...CORE)) return html`<${Page} title="Hôm nay"><${Loading} /><//>`;
  const t = today(), ss = active().filter((s) => s.date === t && s.status !== "waiting"), left = ss.filter((s) => s.status === "planned" && s.end > nowMin()), w = week(), g = gpaNow(), o = openTasks(), soon = o.filter((k) => k.due && k.due >= t).slice(0, 5), un = notis().filter((n) => !n.read).slice(0, 3), ex = examSoon()[0], dc = dueCards().length;
  const dueToday = o.filter((k) => k.due === t).length;
  return html`<${Page} title=${dayName(t) + ", " + hm(nowMin())}>
    <div class="row wrap sp" style="margin:0 0 18px"><div><p style="font-size:18px;font-weight:600">${hello()}</p><p class="ink2">${left.length ? `Còn ${left.length} buổi tự học` : ss.length ? "Đã xong các buổi tự học hôm nay" : "Hôm nay không có buổi tự học"}${dueToday ? `, ${dueToday} deadline trong ngày` : ""}${ex ? `. Kỳ thi gần nhất: ${cut(ex.name, 40)}, ${ex.date === t ? "hôm nay" : `còn ${diffDays(t, ex.date)} ngày`}` : ""}.</p></div><div class="row"><${Btn} icon="calendar-x" onClick=${() => openModal(BusyDialog)}>Tôi bận<//><${Btn} icon="plus" onClick=${() => openModal(TaskForm)}>Thêm việc<//></div></div>
    <${TermCheck} s=${semester()} /><${NextTerm} /><${Drift} /><${Waiting} open=${(ids) => openModal(BusyDialog, { ids })} />
    <div class="home"><div class="stack g24"><${WeekCard} /><${Setup} /><${Next} /><${Today} /><${Left} /></div>
    <div class="stack g24">
      <dl class="stats" style="margin:0"><div><dt>Dự kiến học hôm nay</dt><dd>${dur(sum(ss, (s) => s.end - s.start))}</dd></div><div><dt>Buổi đã xong tuần này</dt><dd>${w.done}/${w.total}</dd></div>${g?.sem.gpa4 == null && g?.cum.gpa4 != null ? html`<div><dt>GPA tích lũy</dt><dd>${num(g.cum.gpa4, 2)} <small><a href="#grades">học kỳ này chưa đủ điểm</a></small></dd></div>` : html`<div><dt>GPA học kỳ</dt><dd>${g?.sem.gpa4 != null ? html`${num(g.sem.gpa4, 2)} ${g.sem.missing.length > 0 && html`<small>thiếu điểm ${g.sem.missing.length} môn</small>`}` : html`<small><a href="#grades">${g ? "Chưa đủ điểm để tính" : "Chưa chọn quy chế"}</a></small>`}</dd></div>`}<div><dt>Môn đang học</dt><dd>${courses().length} ${dc > 0 && html`<small><a href="#cards">${dc} thẻ đến hạn</a></small>`}</dd></div><${GoalTiles} /></dl>
      <${Card} title="Trợ lý"><div class="stack g8"><${Btn} kind="pri" icon="mic" style="justify-self:start" onClick=${talkAI}>Nói điều cần làm<//><p class="sm ink2">Ví dụ: “Nhắc tôi nộp bài lúc 8h tối mai”, “Mai tôi bận từ 14h đến 17h”. App làm ngay, có nút Hoàn tác.</p>${SUGGEST.map((q) => html`<button class="btn" style="justify-content:flex-start;white-space:normal;text-align:left;padding-block:8px" onClick=${() => askAI(q)}>${q}</button>`)}</div><//>
      <${Card} title="Deadline sắp đến" actions=${html`<a class="btn sm" href="#tasks">Tất cả ${o.length}</a>`}>${soon.length ? html`<ul class="lst">${soon.map((k) => html`<${TaskRow} t=${k} key=${k.id} />`)}</ul>` : html`<p class="ink2">Không có deadline nào sắp tới.</p>`}<//>
      ${(w.total > 0 || w.realMin > 0) && html`<${Card} title="Giờ học trong tuần"><${Columns} legend=${["Kế hoạch", "Đã học"]} fmt=${dur} rows=${w.days.map((d) => ({ x: relDay(d.date, "0000-01-01").split(" ")[0], on: d.date === t, plan: d.plan, real: d.real }))} /><//>`}
      ${un.length > 0 && html`<${Card} title="Thông báo mới" actions=${html`<${Btn} sm onClick=${() => readNoti(notis().map((n) => n.key))}>Đánh dấu đã đọc<//>`}><ul class="lst">${un.map((n) => html`<li><div class="tt"><a class="link" href=${"#" + (n.to || "notices")} onClick=${() => readNoti([n.key])}>${n.title}</a>${n.body && html`<span class="sm mut">${n.body}</span>`}</div></li>`)}</ul><//>`}
    </div></div><//>`;
}
