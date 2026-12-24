// Học cải thiện: học lại môn đã đạt để lấy điểm cao hơn. Trả lời hai câu: có cần không, và môn nào nâng GPA nhiều nhất trên mỗi tín chỉ phải học lại.
// Thuần tính toán, có test. Môn rớt là chuyện khác: bắt buộc học lại, nên tách riêng.
import { sum, num } from "../util.js";
import { classify, counts, courseKey, courseResult, neededGpa, roundTo } from "./gpa.js";

// Phần còn lại cần cao hơn mức hiện tại không quá chừng này thì coi là vừa sức, chưa phải học cải thiện.
export const REACH = 0.3;

// Các mức đáng nhắm tới khi học lại, từ thấp lên cao. A và A+ cùng 4,0 thì chỉ lấy A.
export function levels(scheme) {
  const low = new Map(); for (const b of scheme.bands) if (b.gp >= 3 && !(low.get(b.gp)?.min <= b.min)) low.set(b.gp, b);
  const out = [...low.values()].sort((a, b) => a.gp - b.gp); return out.length ? out : [[...scheme.bands].sort((a, b) => b.gp - a.gp || a.min - b.min)[0]];
}
export const usual = (scheme) => { const ls = levels(scheme); return ls.filter((b) => b.gp <= 3.5).at(-1) || ls[0]; };

// Phần đã xong, tính tới lúc ra trường. Môn rớt sẽ được thay bằng lần học lại nên không nằm ở đây, nó nằm trong số tín chỉ còn lại.
export function settled(cum) {
  const ok = cum.items.filter((x) => x.pass), b = cum.base, credits = sum(ok, (x) => x.c.credits) + (b?.credits || 0), pts = sum(ok, (x) => x.gp * x.c.credits) + (b ? b.gpa4 * b.credits : 0);
  return { credits, pts, gpa: credits ? pts / credits : null };
}

// GPA toàn khóa nếu các môn này được học lại và đạt mức lv. Môn đã cao hơn mức đó thì giữ nguyên.
export function after(cum, scheme, xs, lv) { return cum.credits ? roundTo((cum.raw4 * cum.credits + sum(xs, (x) => Math.max(0, lv.gp - x.gp) * x.c.credits)) / cum.credits, scheme.gpaDigits) : null; }

// Các môn từng rớt, kể cả đã học lại xong, chiếm bao nhiêu phần trăm tín chỉ của ngành. Một môn rớt nhiều lần tính một lần. App không biết môn nào bắt buộc nên câu chữ phải nói rõ điều đó.
export function failLoad(courses, scheme, total) {
  if (!scheme.drop || !total) return null; const m = new Map(); for (const c of courses) if (counts(c)) { const r = courseResult(c, scheme); if (r.complete && !r.pass) m.set(courseKey(c), c.credits); }
  const credits = sum([...m.values()], (x) => x), pct = (credits * 100) / total; return credits ? { credits, pct, over: scheme.drop, hit: pct > scheme.drop + 1e-9 } : null;
}

export function improve(cum, scheme, { target, total, level, courses = [] } = {}) {
  // Chưa chọn mức thì lấy mức thường dùng, trừ khi mọi môn đã đạt đều ở mức đó rồi.
  const lv = level || levels(scheme).slice(levels(scheme).indexOf(usual(scheme))).find((b) => cum.items.some((x) => x.pass && x.gp < b.gp - 1e-9)) || usual(scheme), done = settled(cum), busy = new Set(cum.missing.map(courseKey)), top = Math.max(...scheme.bands.map((b) => b.gp)), gain = (x) => (lv.gp - x.gp) * x.c.credits;
  // Điểm hệ 4 thấp đứng trước vì mỗi tín chỉ học lại được lợi nhiều nhất; bằng nhau thì môn nhiều tín chỉ trước, đỡ phải thi nhiều môn.
  const rows = cum.items.filter((x) => !x.pass || x.gp < top - 1e-9).map((x) => ({ ...x, again: busy.has(courseKey(x.c)) })).sort((a, b) => a.pass - b.pass || a.gp - b.gp || b.c.credits - a.c.credits || (a.total ?? 10) - (b.total ?? 10));
  const next = [...scheme.classes].sort((a, b) => a.min - b.min).find((k) => k.min > (cum.gpa4 ?? 0) + 1e-9), goal = target ? { min: target, label: classify(target, scheme), own: true } : next ? { min: next.min, label: next.label, own: false } : null, left = total ? Math.max(0, total - done.credits) : null;
  // Cần gì ở phần còn lại, nếu điểm tích lũy được cộng thêm extra nhờ học cải thiện. add là số tín chỉ môn rớt coi như đã học lại xong.
  const ask = (extra, add = 0) => {
    const cr = done.credits + add, gpa = cr ? (done.pts + extra) / cr : 0, rest = left === null ? null : Math.max(0, left - add); if (!rest) return { gpa, rest, ok: cr > 0 && roundTo(gpa, scheme.gpaDigits) >= goal.min - 1e-9 };
    const n = neededGpa(goal.min, cr, gpa, rest); return { rest, ...n, ok: n.state === "safe" || (n.state === "need" && n.gpa <= (done.gpa ?? 0) + REACH + 1e-9) };
  };
  const base = { rows, fail: rows.filter((x) => !x.pass && !x.again), lv, hi: levels(scheme).at(-1), hidden: cum.base?.credits || 0, done, goal, left, now: cum.gpa4, rank: classify(cum.gpa4, scheme), load: failLoad(courses, scheme, total), top2: scheme.classes.find((k) => k.label === "Giỏi")?.min ?? 9, picks: [], cand: [], go: [], short: false, ask };
  if (!cum.items.length) return { ...base, state: "none" }; if (!done.credits) return { ...base, state: "fail" }; if (!goal) return { ...base, state: "top" };
  // Môn đã đạt mà đang học lại: coi như sẽ lên mức lv, rồi mới xem có cần thêm môn nào không.
  const need = ask(0), low = rows.filter((x) => x.pass && x.gp < lv.gp - 1e-9), cand = low.filter((x) => !x.again), go = need.ok ? [] : low.filter((x) => x.again); let picks = [], extra = sum(go, gain), then = ask(extra);
  if (!then.ok) {
    for (const x of cand) { picks.push(x); extra += gain(x); then = ask(extra); if (then.ok) break; }
    // Môn lớn chọn sau có thể làm môn nhỏ chọn trước thành thừa.
    if (then.ok) for (const x of [...picks]) if (ask(extra - gain(x)).ok) { extra -= gain(x); picks = picks.filter((y) => y !== x); then = ask(extra); }
  }
  const state = !need.ok && then.ok && !picks.length ? "going" : !left ? (need.ok ? "met" : left === null ? "now" : "end") : need.state === "safe" ? "safe" : need.ok ? (need.gpa <= done.gpa + 1e-9 ? "keep" : "reach") : need.state === "impossible" ? "must" : "should";
  return { ...base, state, need, then, picks, cand, go, short: !then.ok };
}
// Sinh viên tự chọn môn xs và mức lv: GPA toàn khóa mới, và phần còn lại cần gì để tới mục tiêu.
export const choose = (r, cum, scheme, xs) => ({ gpa: after(cum, scheme, xs, r.lv), rest: r.goal && r.left && xs.length ? r.ask(sum(xs, (x) => (r.lv.gp - (x.pass ? x.gp : 0)) * x.c.credits), sum(xs.filter((x) => !x.pass), (x) => x.c.credits)) : null });

// Câu nhận xét, dùng chung cho màn hình và cho AI để hai bên không nói khác nhau.
const f2 = (x) => num(x, 2), cr = (x) => num(x, x % 1 ? 1 : 0);
export const loadText = (l) => `Bạn đã rớt ${cr(l.credits)} tín chỉ, bằng ${num(l.pct, 1)}% tín chỉ của ngành.`;
// Chỉ báo khi nhắm hạng Giỏi trở lên mà đã quá ngưỡng.
export const lowered = (r) => (r.load?.hit && r.goal?.min >= r.top2 - 1e-9 ? `${loadText(r.load)} Môn bắt buộc phải học lại quá ${r.load.over}% thì hạng ${r.goal.label} bị hạ một mức dù GPA đủ. Học cải thiện không gỡ được điều này.` : "");
const listed = (xs) => { const n = xs.map((x) => x.c.name); return n.length > 3 ? `${n.slice(0, 3).join(", ")} và ${n.length - 3} môn nữa` : n.length > 1 ? `${n.slice(0, -1).join(", ")} và ${n.at(-1)}` : n[0]; };
export function verdict(r) {
  const { goal, left, need, then, picks: p, lv, hi, short, go } = r, k = p.length, L = lv.letter, H = hi.letter;
  if (r.state === "none") return { head: "Chưa có môn nào đủ điểm.", body: "Nhập điểm các học kỳ đã học ở mục Bảng điểm, app sẽ nói có nên học cải thiện không và môn nào trước." };
  if (r.state === "fail") return { head: "Chưa có môn nào đạt để cải thiện.", body: r.fail.length ? "Học lại các môn rớt trước." : "Môn rớt đang được học lại, chờ có điểm." };
  if (r.state === "top") return { head: "Không cần học cải thiện.", body: `GPA toàn khóa ${f2(r.now)}, đã ở mức ${r.rank}.` };
  const min = f2(goal.min), real = f2(r.done.gpa), rest = left ? `${cr(left)} tín chỉ còn lại` : "", on = go.length > 0, none = !k && !on, extra = sum(p, (x) => x.c.credits), stuck = left === 0 || then.state === "impossible";
  const aim = goal.own ? `Mục tiêu tốt nghiệp của bạn là ${min} (${goal.label}).` : `Bạn chưa đặt mục tiêu tốt nghiệp, nên app tính theo mốc kế tiếp: ${goal.label}, từ ${min}.`;
  const blind = left === null ? " App chưa biết tổng số tín chỉ của ngành, nên chưa tính được các môn còn lại có kéo GPA lên kịp không." : "";
  // Kết quả sau khi cải thiện.
  const res = !left ? `GPA này ${short ? "mới tới" : "lên"} ${f2(then.gpa)}` : then.state === "impossible" ? `tối đa cũng chỉ ${f2(then.best)}` : then.state === "safe" ? "chắc chắn đạt" : `phần còn lại ${short ? "vẫn cần" : "chỉ cần"} trung bình ${f2(then.gpa)}`;
  // Chưa đủ thì nói bước tiếp. Phần học trước khi dùng app chỉ có GPA chung, trong đó có thể còn môn điểm thấp, nên không được kết luận là hết cách.
  const more = !short ? (extra > 24 ? ` Tổng cộng ${cr(extra)} tín chỉ học lại, bằng khoảng ${Math.max(2, Math.round(extra / 16))} học kỳ. Cân nhắc ${goal.own ? "hạ mục tiêu" : "có đáng không"}.` : extra > 8 ? ` Tổng cộng ${cr(extra)} tín chỉ học lại, nên chia ra vài học kỳ.` : "") : r.hidden ? ` App chưa xét ${cr(r.hidden)} tín chỉ học trước khi dùng app, vì không có điểm từng môn. Nhập bảng điểm để xét đủ.`
    : none ? (L === H ? "" : ` Lên ${H} thì học cải thiện mới giúp thêm.`) : stuck ? (goal.own ? (L === H ? " Nên hạ mục tiêu." : ` Nhắm mức ${H} hoặc hạ mục tiêu.`) : L === H ? "" : ` Thử nhắm mức ${H}.`) : r.state === "must" ? " Các môn sắp học cũng phải cao hơn hiện nay." : "";
  const plan = none ? `Các môn đã đạt đều từ ${L} trở lên, nên học cải thiện ở mức này không giúp thêm.${more}` : !k ? `Bạn đang học lại ${listed(go)}. Đạt ${L} thì ${res}.${short ? ` Các môn khác đã từ ${L} trở lên.` : ""}${more}`
    : `${on ? `Bạn đang học lại ${listed(go)}, app tính là sẽ đạt ${L}. ` : ""}${short ? `Cải thiện hết ${k} môn ${on ? "khác còn " : ""}dưới ${L} lên ${L}` : `Đưa ${on ? "thêm " : ""}${listed(p)} lên ${L}`} thì ${res}.${more}`;
  const want = `học cải thiện ${on ? "thêm " : ""}${k} môn`, few = none ? `Các môn trong app đều đã từ ${L} trở lên.` : `Ở mức ${L}, học cải thiện chưa đủ để lên ${min}.`;
  switch (r.state) {
    case "met": return { head: "Chưa cần học cải thiện.", body: `${aim} GPA của các môn đã đạt là ${real}, đã đủ. ${left === null ? "App chưa biết tổng số tín chỉ của ngành, nên chưa tính các môn còn lại." : "Bạn cũng đã đủ tín chỉ."}` };
    case "safe": return { head: "Không cần học cải thiện.", body: `${aim} Dù ${rest} ở mức thấp nhất vẫn đạt.` };
    case "keep": return { head: "Chưa cần học cải thiện.", body: `${aim} Ở ${rest}, bạn cần trung bình ${f2(need.gpa)}, không cao hơn mức ${real} hiện tại.` };
    case "reach": return { head: "Chưa cần học cải thiện ngay.", body: `${aim} Ở ${rest}, bạn cần trung bình ${f2(need.gpa)}, nhỉnh hơn mức ${real} hiện tại.${r.cand.length ? ` Kỳ tới không đạt mức đó thì cải thiện ${r.cand[0].c.name} trước.` : ""}` };
    case "going": return { head: "Chưa cần học cải thiện thêm môn nào.", body: `${aim} ${plan}${blind}` };
    case "now": return { head: short ? few : `Muốn lên ${min} ngay thì cần ${want}.`, body: `${aim} GPA của các môn đã đạt là ${real}. ${plan}${blind}` };
    case "end": return { head: short ? few : `Muốn lên ${min} thì phải ${want}.`, body: `${aim} Đã đủ tín chỉ nên không còn môn mới để kéo GPA lên. GPA của các môn đã đạt là ${real}. ${plan}` };
    case "must": return { head: none || (stuck && !r.hidden) ? few : `Không học cải thiện thì không đạt được ${min}.`, body: `${aim} Dù ${rest} đều 4,0 cũng chỉ lên ${f2(need.best)}. ${plan}` };
    default: return { head: none ? few : short ? "Nên học cải thiện, và các môn sắp học cũng phải cao hơn." : `Nên ${want}.`, body: `${aim} Không cải thiện thì ${rest} phải đạt trung bình ${f2(need.gpa)}, cao hơn hẳn mức ${real} hiện tại. ${plan}` };
  }
}
