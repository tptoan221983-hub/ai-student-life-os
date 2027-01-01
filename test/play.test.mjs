// Buổi tập có hướng dẫn: chuyển bước, nghỉ, giữ giờ, tim mạch, đổi bài, tạm dừng, mở lại sau khi máy ngủ.
import test from "node:test";
import assert from "node:assert/strict";
import { begin, go, pause, done, more, jump, skip, stop, tick, leftOf, segAt, swap, result, stepsOf, timed, READY } from "../app/js/logic/play.js";
import { blank, context, session } from "../app/js/logic/fit.js";
import { EX } from "../app/js/logic/moves.js";

const T = "2027-01-04", S = (o = {}) => session(context({ ...blank(T), sex: "m", born: 2006, cm: 170, gear: ["chair"], minutes: 45, ...o }, { year: 2027, t: T, logs: [], weeks: 0, kg: 65 }), T);
// Chạy tới khi trạng thái thỏa điều kiện, mỗi nhịp 250 mili giây.
const until = (w, t, f) => { let n = 0; while (!f(w) && n++ < 40000) { t += 250; w = tick(w, t); } assert.ok(n < 40000, "kẹt"); return [w, t]; };

test("Danh sách bước đủ mọi phần, đúng thứ tự", () => {
  const s = S(), st = stepsOf(s); assert.deepEqual([...new Set(st.map((x) => x.b))], s.blocks.map((b) => b.id)); assert.equal(st.filter((x) => x.k === "set").length, s.blocks.flatMap((b) => b.items || []).reduce((n, i) => n + (i.sets || 0), 0)); assert.ok(st.every((x) => x.k === "run" || EX[x.id]));
});
test("Tập trọn buổi: mọi hiệp được ghi, thời gian gần với ước tính", () => {
  const s = S(); let t = 1e12, w = begin(s, t); assert.equal(w.mode, "ready"); let guard = 0;
  while (w.mode !== "rate" && guard++ < 500) { const st = w.steps[w.i]; if (w.mode === "wait") { if (st.k === "set" && !timed(st)) { t += st.goal * EX[st.id].tp * 1000 * (EX[st.id].side ? 2 : 1); w = done(w, t, st.goal); } else w = go(w, t); } [w, t] = until(w, t, (x) => x.mode === "wait" || x.mode === "rate"); }
  const r = result(w); assert.equal(r.sets, r.all); assert.ok(r.ex.every((e) => e.sets.length === e.plan && e.sets.every((v) => v === e.goal))); assert.equal(r.cardio, s.blocks.find((b) => b.id === "cardio").min); assert.ok(Math.abs(r.min - s.min) <= 7, `${r.min} phút so với ${s.min}`);
});
test("Giữa hai hiệp có nghỉ, thêm 15 giây, bỏ qua nghỉ", () => {
  let t = 1e12, w = begin(S(), t); const i = w.steps.findIndex((x) => x.k === "set"); w = jump(w, t, i); assert.equal(w.mode, "wait"); w = done(w, t, 9); assert.deepEqual([w.mode, w.i, w.got[i]], ["rest", i + 1, 9]); assert.equal(leftOf(w, t), 60000); w = more(w); assert.equal(leftOf(w, t), 75000);
  [w, t] = until(w, t, (x) => x.mode !== "rest"); assert.deepEqual([w.mode, w.i], ["wait", i + 1]);
});
test("Bài giữ có chuẩn bị 5 giây, mỗi bên một lượt, dừng sớm ghi đúng số giây", () => {
  let t = 1e12, w = begin(S({ minutes: 60 }), t); const i = w.steps.findIndex((x) => x.k === "set" && x.id === "side_knee"), g = w.steps[i].goal; w = go(jump(w, t, i), t); assert.equal(w.mode, "ready"); [w, t] = until(w, t, (x) => x.mode === "run"); assert.equal(w.side, 1); [w, t] = until(w, t, (x) => x.side === 2 && x.mode === "run"); [w, t] = until(w, t, (x) => x.i !== i); assert.equal(w.got[i], g);
  const j = w.steps.findIndex((x) => x.k === "set" && x.id === "plank_knee"); w = go(jump(w, t, j), t); [w, t] = until(w, t, (x) => x.mode === "run"); w = stop(w, t + 8000); assert.equal(w.got[j], 8);
});
test("Tạm dừng giữ nguyên số giây còn lại", () => { let t = 1e12, w = begin(S(), t); [w, t] = until(w, t, (x) => x.mode === "run"); const a = leftOf(w, t + 3000); w = pause(w, t + 3000); assert.equal(leftOf(w, t + 9e6), a); w = go(w, t + 9e6); assert.equal(leftOf(w, t + 9e6), a); assert.ok(w.used < 20000, "quãng bỏ máy lâu không tính vào giờ tập"); });
test("Tim mạch chạy theo giờ máy, báo đúng đoạn, kết thúc sớm tính đúng phút", () => {
  let t = 1e12, w = begin(S({ cardio: ["home"], minutes: 60 }), t); const i = w.steps.findIndex((x) => x.k === "run"), st = w.steps[i]; w = go(jump(w, t, i), t); assert.equal(segAt(w, t).i, 0); assert.equal(segAt(w, t + 41000).seg.rest, 1); assert.equal(segAt(w, t + 61000).i, 2); assert.equal(Math.round(segAt(w, t + 61000).left), 39);
  const half = stop(w, t + 300000); assert.equal(half.got[i], 300); assert.equal(result(half).cardio, Math.round((5 * 40) / 60)); // năm phút, mỗi phút 40 giây tập
  const slept = tick(w, t + st.sec * 1000 + 9e5); assert.equal(slept.got[i], st.sec); assert.equal(slept.i, i + 1); // khóa màn hình lúc đi bộ vẫn tính đủ
});
test("Máy ngủ lâu giữa phần khởi động: đứng chờ, không tự chạy hết", () => { let t = 1e12, w = begin(S(), t); [w, t] = until(w, t, (x) => x.mode === "run"); w = tick(w, t + 36e5); assert.deepEqual([w.mode, w.sub, w.i], ["pause", "run", 1]); w = go(w, t + 36e5); assert.equal(w.mode, "run"); });
test("Bỏ qua bài thì qua hết các hiệp của bài đó; đổi bài thì các hiệp còn lại theo bài mới", () => {
  const t = 1e12; let w = begin(S(), t); const i = w.steps.findIndex((x) => x.k === "set"), id = w.steps[i].id; w = skip(jump(w, t, i), t); assert.notEqual(w.steps[w.i].id, id); assert.equal(result(w).ex.length, 0);
  w = done(jump(w, t, i), t, 10); w = swap(w, "sit_stand", { goal: 12 }); assert.equal(w.mode, "rest"); assert.equal(w.steps[i].id, id); assert.equal(w.steps[i + 1].id, "sit_stand"); w = done({ ...w, mode: "wait" }, t, 12); const r = result(w); assert.deepEqual(r.ex.map((e) => [e.id, e.sets]), [[id, [10]], ["sit_stand", [12]]]);
});
test("Mức tạ người tập sửa được ghi lại", () => { const t = 1e12; let w = begin(S({ gear: ["db"], dbMax: 10 }), t); const i = w.steps.findIndex((x) => x.k === "set" && EX[x.id].w); w = { ...jump(w, t, i), kg: { [w.steps[i].id]: 7 } }; w = done(w, t); assert.equal(result(w).ex[0].kg, 7); });
test("Buổi vận động nhẹ và mọi kiểu buổi đều chạy tới phần chấm điểm", () => {
  for (const o of [{ risk: ["heart"] }, { goal: "muscle", level: 3, gear: ["gym"], days: [1, 2, 3, 4, 5, 6], cardio: ["jog"] }, { goal: "fit", level: 2, gear: ["bar"], minutes: 20, cardio: ["rope"] }]) { let t = 1e12, w = begin(S(o), t), n = 0; while (w.mode !== "rate" && n++ < 900) { if (w.mode === "wait") w = w.steps[w.i].k === "set" && !timed(w.steps[w.i]) ? done(w, t) : go(w, t); [w, t] = until(w, t, (x) => x.mode === "wait" || x.mode === "rate"); } assert.equal(w.mode, "rate"); }
});
