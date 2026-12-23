import { html, Card, Btn, Icon, IB, Empty, Seg, useState, cx, Loading, go } from "../ui.js";
import { ready, mutate, list } from "../store.js";
import { Page } from "../shell.js";
import { CORE, notis, readNoti } from "../data.js";
import { NOTI } from "../logic/notify.js";
import { ymd, relDay, groupBy } from "../util.js";
const IC = { class: "calendar-days", study: "book-open", deadline: "timer", overdue: "triangle-alert", exam: "graduation-cap", doc: "file-text", plan: "route", review: "layers", conflict: "calendar-x", risk: "flag" };
export default function Notices() {
  const [f, setF] = useState("new"); if (!ready(...CORE)) return html`<${Page} title="Thông báo"><${Loading} /><//>`;
  const all = notis().filter((n) => !n.gone), x = all.filter((n) => f === "all" || !n.read), g = [...groupBy(x, (n) => ymd(new Date(n.at)))];
  const del1 = (n) => { const m = list("notifications").find((k) => k.items?.[n.key]); m && mutate("notifications", m.id, (d) => { if (!d?.items) return undefined; d.items[n.key] = { ...d.items[n.key], read: true, gone: true }; return d; }); };
  return html`<${Page} title="Thông báo" actions=${html`<${Seg} label="Lọc" value=${f} onChange=${setF} options=${[["new", `Chưa đọc (${all.filter((n) => !n.read).length})`], ["all", "Lịch sử"]]} /><${Btn} icon="check" disabled=${!all.some((n) => !n.read)} onClick=${() => readNoti(all.map((n) => n.key))}>Đánh dấu đã đọc hết<//><a class="btn" href="#prefs-noti"><${Icon} n="settings" c="s" />Cài đặt nhắc</a>`}><div class="stack" style="max-width:820px">${g.length ? g.map(([d, ns]) => html`<${Card} key=${d} title=${relDay(d)}><ul class="lst">${ns.map((n) => html`<li key=${n.key}><span class=${cx("st", !n.read && "s1")}><${Icon} n=${IC[n.type] || "bell"} c="s" /></span><div class="tt"><button class=${cx("link", !n.read && "b")} onClick=${() => { readNoti([n.key]); go(n.to || "home"); }}>${n.title}</button><span class="sm mut">${[new Date(n.at).toTimeString().slice(0, 5), n.body].filter(Boolean).join(", ")}</span></div><${IB} sm icon=${n.read ? "bell" : "check"} label=${n.read ? "Đánh dấu chưa đọc" : "Đánh dấu đã đọc"} onClick=${() => readNoti([n.key], !n.read)} /><${IB} sm icon="x" label="Bỏ khỏi danh sách" onClick=${() => del1(n)} /></li>`)}</ul><//>`) : html`<${Card}><${Empty} title=${f === "new" ? "Không có thông báo mới" : "Chưa có thông báo nào"}>App nhắc ${Object.values(NOTI).slice(0, 4).map((n) => n.label.toLowerCase()).join(", ")} và nhiều mục khác khi trang đang mở.<//><//>`}</div><//>`;
}
