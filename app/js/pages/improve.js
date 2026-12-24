// Mục Cải thiện: có nên học cải thiện không, môn nào trước, và GPA mới khi chọn môn cùng mức điểm.
import { html, Card, Chip, Check, Btn, Icon, Seg, Empty, useState } from "../ui.js";
import { num, vn, sum } from "../util.js";
import { classify, totalText } from "../logic/gpa.js";
import { improve, verdict, levels, choose, lowered, loadText } from "../logic/improve.js";
import { settings, semesters, gradTotal, list } from "../data.js";

export function Improve({ sc, cum, onTab }) {
  const ls = levels(sc), [lt, setLt] = useState(null), [pick, setPick] = useState(null), [all, setAll] = useState(false);
  if (!cum.items.length) return html`<${Card}><${Empty} title="Chưa có môn nào đủ điểm" action=${html`<${Btn} kind="pri" onClick=${() => onTab("sheet")}>Mở Bảng điểm<//>`}>Nhập điểm các học kỳ đã học. App sẽ nói có nên học cải thiện không và môn nào trước.<//><//>`;
  const r = improve(cum, sc, { target: settings().targetGrad, total: gradTotal(), level: ls.find((b) => b.letter === lt), courses: list("courses") }), { lv } = r, v = verdict(r), down = lowered(r), sem = new Map(semesters().map((s) => [s.id, s.name]));
  // Chưa đụng vào ô chọn thì chọn sẵn môn app gợi ý, môn phải học lại và môn đang học lại; đã chọn tay thì theo sinh viên.
  const can = (x) => x.gp < lv.gp - 1e-9, sug = new Set(r.picks.map((x) => x.c.id)), on = (x) => can(x) && (pick ? pick.has(x.c.id) : sug.has(x.c.id) || !x.pass || x.again), sel = r.rows.filter(on);
  const flip = (x) => { const s = new Set(sel.map((y) => y.c.id)); if (!s.delete(x.c.id)) s.add(x.c.id); setPick(s); };
  const low = (x) => !x.pass || x.again || x.gp < ls[0].gp - 1e-9 || on(x), shown = r.rows.filter((x) => all || low(x)), more = r.rows.length - r.rows.filter(low).length, up = (x) => ((lv.gp - x.gp) * x.c.credits) / cum.credits, cr = sum(sel, (x) => x.c.credits), { gpa: g2, rest } = choose(r, cum, sc, sel);
  // Nói rõ còn bao nhiêu tín chỉ, vì môn rớt được chọn ở đây đã tính là học lại xong.
  const then = !rest?.rest ? "" : rest.state === "impossible" ? ` ${vn(rest.rest)} tín chỉ còn lại đều 4,0 cũng chỉ lên ${num(rest.best, 2)}, chưa tới ${num(r.goal.min, 2)}.` : rest.state === "safe" ? ` Khi đó chắc chắn đạt ${num(r.goal.min, 2)}.` : ` ${vn(rest.rest)} tín chỉ còn lại cần trung bình ${num(rest.gpa, 2)} để đạt ${num(r.goal.min, 2)}.`;
  const tag = (x) => (x.again ? ["blue", "Đang học lại"] : !x.pass ? ["rose", "Phải học lại"] : !can(x) ? ["gray", `Đã từ ${lv.letter}`] : sug.has(x.c.id) ? ["mint", "Nên cải thiện"] : ["gray", "Chưa cần"]);
  const link = (t, to) => html`<button type="button" class="link" style="color:var(--pri);text-decoration:underline" onClick=${() => onTab(to)}>${t}</button>`;

  return html`<div class="stack">
    <${Card} title="Nhận xét"><div class="stack g12">
      ${r.fail.length > 0 && html`<p><b class="bad">Học lại trước: ${r.fail.map((x) => x.c.name).join(", ")}.</b> Môn chưa đạt thì chưa được tính tín chỉ. Đây là học lại, không phải học cải thiện.</p>`}
      ${!(r.state === "fail" && r.fail.length) && html`<p style="font-size:17px" class="b">${v.head}</p><p>${v.body}</p>`}
      ${down && html`<p class="warn row top"><${Icon} n="triangle-alert" c="s" /><span>${down}</span></p>`}
      <p class="sm ink2">${r.state === "fail" ? "" : r.goal && !r.goal.own ? html`${link("Đặt mục tiêu tốt nghiệp", "goal")}` : r.goal ? html`${link("Đổi mục tiêu", "goal")}` : ""}${r.state !== "fail" && r.left === null && r.goal ? html`<span>${" "}và nhập tổng tín chỉ của ngành để app tính cả các môn còn lại.</span>` : ""}</p>
    </div><//>
    ${r.rows.length > 0 && html`<${Card} title="Môn có thể học lại"><div class="stack g12">
      <div class="row wrap"><span class="ink2">Nếu học lại đạt</span><${Seg} label="Mức điểm khi học lại" value=${lv.letter} onChange=${setLt} options=${ls.map((b) => [b.letter, `${b.letter} (${vn(b.min)})`])} /></div>
      <p role="status">${!sel.length ? "Đánh dấu môn trong bảng để xem GPA mới." : html`<b class="num">${sel.length}</b> môn, ${vn(cr)} tín chỉ: GPA toàn khóa từ <b class="num">${num(cum.gpa4, 2)}</b> lên <b class="num ok" style="font-size:19px">${num(g2, 2)}</b> (${classify(g2, sc)}).${then}`}</p>
      ${sc.retake === "last" && html`<p class="sm warn row top"><${Icon} n="triangle-alert" c="s" /><span>Quy chế đang chọn lấy điểm lần học cuối: học lại mà thấp hơn thì GPA giảm.</span></p>`}
      <table class="rt"><thead><tr><th>Môn</th><th class="r">Tín chỉ</th><th class="r">Điểm hiện tại</th><th class="r">Lên ${lv.letter}, GPA tăng</th><th>Nhận xét</th></tr></thead><tbody>${shown.map((x) => { const [tone, t] = tag(x); return html`<tr key=${x.c.id}>
        <td class="full">${can(x) ? html`<${Check} checked=${on(x)} onChange=${() => flip(x)}><span class="b">${x.c.name}</span>${sem.get(x.c.semesterId) && html`<br /><span class="sm mut">${sem.get(x.c.semesterId)}</span>`}<//>` : html`<div><span class="b">${x.c.name}</span>${sem.get(x.c.semesterId) && html`<br /><span class="sm mut">${sem.get(x.c.semesterId)}</span>`}</div>`}</td>
        <td class="r num" data-l="Tín chỉ">${vn(x.c.credits)}</td><td class="r num" data-l="Điểm hiện tại">${x.byLetter ? x.letter : `${totalText(x, sc.totalDigits)} (${x.letter})`}</td><td class="r num" data-l=${`Lên ${lv.letter}, GPA tăng`}>${!can(x) ? "–" : up(x) < 0.005 ? "dưới 0,01" : num(up(x), 2)}</td><td data-l="Nhận xét"><${Chip} tone=${tone}>${t}<//></td></tr>`; })}</tbody></table>
      ${more > 0 && html`<div><${Btn} sm onClick=${() => setAll(!all)}>${all ? `Ẩn môn từ ${ls[0].letter} trở lên` : `Hiện thêm ${more} môn từ ${ls[0].letter} trở lên`}<//></div>`}
    </div><//>`}
    <${Card} title="Trước khi đăng ký">${sc.id === "hcmut" ? html`<div class="stack g8"><p>Ở Bách khoa, học cải thiện là đăng ký lại đúng mã môn đã đạt. GPA tích lũy lấy lần điểm cao nhất, nên học lại mà thấp hơn cũng không mất điểm cũ.</p><p>Học cải thiện không tính vào ngưỡng 5% tín chỉ làm hạ hạng Giỏi, Xuất sắc. Ngưỡng đó chỉ tính môn bắt buộc bị rớt phải học lại.${r.load && !down ? ` ${loadText(r.load)}` : ""}</p><p class="sm mut">Nguồn: <a href="https://aao.hcmut.edu.vn/index.php?route=catalog%2Fchitiettb&thongbao_id=783" target="_blank" rel="noopener noreferrer">Phòng Đào tạo</a>, <a href="https://mybk.hcmut.edu.vn/bksi/public/vi/blog/cac-cau-hoi-lien-quan-den-tot-nghiep" target="_blank" rel="noopener noreferrer">BKSI</a>. Hạn đăng ký và học phí xem thông báo từng học kỳ.</p></div>` : html`<p>Môn nào được học cải thiện và lấy lần điểm nào là do từng trường quy định. Có trường chỉ cho cải thiện môn dưới một mức điểm. Xem quy chế của trường và học phí trước khi đăng ký.${sc.drop ? ` Theo ${sc.name}, số tín chỉ phải học lại vượt ${sc.drop}% của ngành thì hạng Giỏi, Xuất sắc bị hạ một mức.${r.load && !down ? ` ${loadText(r.load)}` : ""}` : ""}</p>`}<//>
  </div>`;
}
