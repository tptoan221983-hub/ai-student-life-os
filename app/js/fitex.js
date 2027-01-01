// Khung chi tiết một bài tập: hình động, cách làm, đổi bài, báo đau.
import { html, Btn, Icon, Chip, Dialog, useState, openModal, toast, fail } from "./ui.js";
import { EX, MUSCLES, GEAR, JOINTS } from "./logic/moves.js";
import { options } from "./logic/fit.js";
import { fitCfg, fitNow, saveFit } from "./data.js";
import { Figure, Still } from "./figure.js";
import { kgText, unitOf } from "./fitform.js";

const video = (x) => `https://www.youtube.com/results?search_query=${encodeURIComponent(x.en + " proper form")}`;
export const How = ({ id }) => { const x = EX[id]; return html`<div class="stack g12"><ol class="how">${x.how.map((t) => html`<li>${t}</li>`)}</ol><p class="sm warn row top"><${Icon} n="triangle-alert" c="s" /><span><b>Lỗi hay gặp:</b> ${x.err}</span></p></div>`; };
export const levelText = (it) => { const x = EX[it.id]; return it.sets ? `${it.sets} hiệp × ${it.goal} ${unitOf(x)}${x.side ? " mỗi bên" : ""}${x.w ? `, ${it.kg != null ? kgText(x, it.kg) : "tạ còn dư 2 đến 3 lần"}` : ""}` : it.sec ? `${it.sec} giây${x.side ? " mỗi bên" : ""}` : ""; };

// it: bài trong buổi tập (có mức và ô), không có khi mở từ kho bài.
export function ExDialog({ close, id, it }) {
  const x = EX[id], c = fitNow(), swapped = it?.slot && fitCfg()?.swap?.[it.slot] === id;
  return html`<${Dialog} title=${x.n} close=${close} loose><div class="body"><div class="mid stack"><${Figure} id=${id} />
      ${it && levelText(it) && html`<p><b>${levelText(it)}</b>${it.rest ? html`<span class="ink2">, nghỉ ${it.rest} giây giữa hiệp</span>` : ""}${it.why ? html`<br /><span class="sm ink2">${it.why}.</span>` : ""}</p>`}
      <div class="row wrap">${x.mu.map((m) => html`<${Chip} tone="blue">${MUSCLES[m]}<//>`)}${x.need.map((g) => html`<${Chip}>${GEAR[g]}<//>`)}</div><${How} id=${id} />
      <p class="sm"><a href=${video(x)} target="_blank" rel="noopener noreferrer">Tìm video hướng dẫn trên YouTube</a> <span class="mut">(tên tiếng Anh: ${x.en})</span></p></div>
    ${c && it && html`<footer><${Btn} kind="dan" onClick=${async () => { if (await openModal(Pain, { id })) close(); }}>Làm tôi đau<//>${it.slot && html`<${Btn} icon="refresh-cw" onClick=${async () => { if (await openModal(Swap, { slot: it.slot, id })) close(); }}>${swapped ? "Đổi lại bài" : "Đổi bài khác"}<//>`}</footer>`}</div><//>`;
}
// Chọn bài thay. now: chỉ đổi cho buổi đang tập, không đụng tới lịch.
export function Swap({ close, slot, id, now }) {
  const c = fitNow(), ids = options(slot, c).filter((x) => x !== id), cfg = fitCfg(), mine = cfg.swap?.[slot];
  const keep = async (v) => { const was = cfg.swap || {}; try { await saveFit((d) => { const s = { ...(d.swap || {}) }; if (v) s[slot] = v; else delete s[slot]; return { swap: s }; }); } catch (e) { return fail(e, "Chưa đổi được bài"); } toast(v ? `Từ nay dùng ${EX[v].n}` : "App tự chọn bài cho ô này", { action: "Hoàn tác", run: () => saveFit({ swap: was }) }); close(v || true); };
  return html`<${Dialog} title=${`Thay ${EX[id].n.toLowerCase()}`} close=${close} loose><div class="body"><div class="mid stack g12"><p class="sm ink2">${ids.length ? "Các bài cùng nhóm, hợp với dụng cụ và khớp của bạn." : "Chưa có bài nào khác hợp với dụng cụ và khớp của bạn. Thêm dụng cụ trong Sửa thông số để có thêm lựa chọn."}</p>${!now && mine && html`<div><${Btn} sm icon="sparkles" onClick=${() => keep(null)}>Để app tự chọn<//></div>`}<ul class="exl">${ids.map((k) => html`<li key=${k}><button type="button" class="exr" onClick=${() => (now ? close(k) : keep(k))}><${Still} id=${k} /><span><span class="nm">${EX[k].n}</span><span class="sm mut">${EX[k].mu.map((m) => MUSCLES[m].toLowerCase()).join(", ")}${EX[k].need.length ? `; cần ${EX[k].need.map((g) => GEAR[g].toLowerCase()).join(", ")}` : ""}</span></span><${Icon} n="chevron-right" c="s" /></button></li>`)}</ul></div></div><//>`;
}
// Bài gây đau: bỏ riêng bài này, hoặc tránh cả nhóm bài dồn lực vào khớp đang đau.
export function Pain({ close, id }) {
  const x = EX[id], [busy, setBusy] = useState(false), was = { ban: fitCfg()?.ban || [], avoid: fitCfg()?.avoid || [] };
  const put = async (p, t) => { setBusy(true); try { await saveFit(p); } catch (e) { setBusy(false); return fail(e, "Chưa lưu được"); } toast(t, { action: "Hoàn tác", run: () => saveFit(was) }); close(true); };
  return html`<${Dialog} title="Đau ở đâu?" close=${close} size="slim" loose><div class="body"><div class="mid stack g12"><p class="ink2">App sẽ bỏ bài này và các bài dồn lực vào khớp bạn chọn, rồi xếp bài khác thay.</p><div class="row wrap">${Object.entries(JOINTS).map(([k, t]) => html`<${Btn} sm disabled=${busy} onClick=${() => put((d) => ({ avoid: [...new Set([...(d.avoid || []), k])], ban: [...new Set([...(d.ban || []), id])] }), `Đã bỏ các bài dồn lực vào ${t.toLowerCase()}`)}>${t}<//>`)}</div><div><${Btn} disabled=${busy} onClick=${() => put((d) => ({ ban: [...new Set([...(d.ban || []), id])] }), `Đã bỏ ${x.n.toLowerCase()} khỏi lịch`)}>Chỗ khác, chỉ bỏ bài này<//></div><p class="sm mut">Đau nhói, sưng hoặc đau quá vài ngày thì nên đi khám.</p></div></div><//>`;
}
