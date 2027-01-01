// Lõi thể dục: chỉ số cơ thể, sàng lọc, xếp buổi, tăng giảm theo kết quả tập, và hình minh họa.
import test from "node:test";
import assert from "node:assert/strict";
import { blank, body, trend, gate, context, layout, weekPlan, session, activeWeeks, reasons, options, range, nextOf, weekCardio, worth, timeOf, fits, runText, valid, LIMIT } from "../app/js/logic/fit.js";
import { EX, LADDER, GROUPS, MUSCLES, GEAR, JOINTS } from "../app/js/logic/moves.js";
import { solve, frames, shapes, poses, joint } from "../app/js/logic/pose.js";
import { addDays, dow, sum, weekStart, diffDays } from "../app/js/util.js";

const T = "2027-01-04"; // thứ Hai
const ctx = (cfg, m = {}) => context({ ...blank(T), sex: "m", born: 2006, cm: 170, ...cfg }, { year: 2027, t: T, logs: [], weeks: 0, kg: 65, ...m });
const items = (s) => s.blocks.filter((b) => ["main", "core"].includes(b.id)).flatMap((b) => b.items);
const everyEx = (s) => [...new Set(s.blocks.flatMap((b) => [...(b.items || []).map((i) => i.id), ...(b.segs || []).map((x) => x.id)]))];

test("BMI và vòng bụng theo bảng của Bộ Y tế", () => {
  const b = (kg, o = {}) => body({ sex: "m", cm: 170, age: 20, kg, ...o });
  assert.deepEqual([53, 53.5, 66.3, 66.5, 72.1, 72.3, 86.5, 86.8].map((k) => b(k).id), ["thin", "ok", "ok", "over", "over", "ob1", "ob1", "ob2"]);
  assert.equal(b(65).bmi, 22.5); assert.deepEqual([b(65).low, b(65).high], [54, 66]);
  for (let kg = 30; kg <= 200; kg += 0.1) { const x = b(Math.round(kg * 10) / 10); assert.equal(x.id, x.bmi < 18.5 ? "thin" : x.bmi < 23 ? "ok" : x.bmi < 25 ? "over" : x.bmi < 30 ? "ob1" : "ob2"); }
  assert.equal(b(65, { waist: 89.9 }).wide, false); assert.equal(b(65, { waist: 90 }).wide, true); assert.equal(b(65, { waist: 80, sex: "f" }).wide, true);
  assert.deepEqual([67, 84, 85, 101, 102].map((w) => b(65, { waist: w }).ratioTone), ["sky", "mint", "lemon", "lemon", "rose"]);
  const y = body({ sex: "m", cm: 170, age: 17, kg: 65 }); assert.equal(y.bmi, 22.5); assert.equal(y.label, undefined); // dưới 18 tuổi không dùng bảng người lớn
  assert.deepEqual(body({ sex: "m", cm: 170 }), {}); // chưa có cân nặng thì không bịa ra chỉ số nào
});

test("Xu hướng cân nặng chỉ có khi đủ số liệu", () => {
  const xs = [[0, 72], [7, 71.5], [14, 71], [21, 70.5]].map(([d, kg]) => ({ date: addDays(T, d - 21), kg }));
  assert.deepEqual(trend(xs, "kg", T), { week: -0.5, n: 4, span: 21 });
  assert.equal(trend(xs.slice(0, 2), "kg", T), null); assert.equal(trend([0, 1, 2].map((d) => ({ date: addDays(T, -d), kg: 70 - d })), "kg", T), null);
  assert.equal(trend(xs.map((x) => ({ date: x.date })), "waist", T), null);
});

test("Sàng lọc: đau ngực, ngất thì chưa xếp bài; bệnh khác chỉ đi bộ nhẹ và giãn cơ", () => {
  assert.equal(gate({ risk: [] }), "ok"); assert.equal(gate({ risk: ["heart"] }), "light"); assert.equal(gate({ risk: ["heart", "chest"] }), "stop"); assert.equal(gate({ risk: ["chest"], cleared: true }), "ok");
  assert.equal(weekPlan(ctx({ risk: ["faint"] }), T).length, 0);
  const w = weekPlan(ctx({ risk: ["heart"], level: 3, goal: "muscle", gear: ["gym"], minutes: 90 }), T); assert.equal(w.length, 3);
  for (const s of w) { assert.equal(s.kind, "light"); assert.ok(s.min <= 30); assert.ok(everyEx(s).every((id) => ["warm", "cool"].includes(EX[id].g) || ["walk", "march"].includes(id))); }
  assert.match(reasons(ctx({ risk: ["heart"] }))[0], /bác sĩ/);
});

const some = (xs) => xs.flatMap((x, i) => [[x], ...xs.slice(i + 1).map((y) => [x, y])]);
const DAYS = [[1], [2, 3], [1, 4], [1, 3, 5], [5, 6, 7], [1, 2, 4, 5], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6], [2, 3, 4, 6, 7]];
const GEARS = [[], ["chair"], ["band"], ["db"], ["bar"], ["bar", "chair", "step"], ["db", "band", "chair"], ["gym"]];
function* combos() {
  for (const goal of ["fat", "muscle", "fit"]) for (const level of [1, 2, 3]) for (const gear of GEARS) for (const days of DAYS) for (const minutes of [20, 30, 45, 60, 90, 120]) yield { goal, level, gear, days, minutes, dbMax: gear.includes("db") ? 8 : null, cardio: ["walk", "jog", "bike", "rope", "home"].slice((minutes / 15) % 3, 3 + ((minutes / 15) % 3)) };
}
function check(c, s) {
  const M = Math.max(20, c.cfg.minutes), id = JSON.stringify([c.cfg.goal, c.cfg.level, c.cfg.gear, c.cfg.days, c.cfg.minutes, c.cfg.avoid, s.date]);
  assert.ok(s.min <= M, `quá giờ ${s.min}/${M} ${id}`); assert.equal(s.min, sum(s.blocks, (b) => b.min), id);
  for (const e of everyEx(s)) { const x = EX[e]; assert.ok(x.need.every((g) => c.gear.has(g)), `thiếu dụng cụ ${e} ${id}`); assert.ok(!x.j.some((j) => c.avoid.has(j)), `đụng khớp đau ${e} ${id}`); assert.ok(!(x.im && c.soft), `bật nhảy ${e} ${id}`); assert.ok(x.lv <= c.level, `quá trình độ ${e} ${id}`); }
  for (const i of items(s)) { const [lo, hi] = range(EX[i.id], c); assert.ok(i.goal >= lo && i.goal <= hi && Number.isInteger(i.goal), `${i.id} ${i.goal} ngoài ${lo}-${hi} ${id}`); assert.ok(i.sets >= 2 && i.sets <= 4, `${i.sets} hiệp`); if (i.kg != null && c.dbMax && EX[i.id].w === 1) assert.ok(i.kg <= c.dbMax && i.kg > 0, `tạ ${i.kg}`); }
  const ids = items(s).map((i) => i.id); assert.equal(new Set(ids).size, ids.length, `lặp bài ${id}`);
  const warm = s.blocks[0], cool = s.blocks.at(-1), t = (b) => sum(b.items, (i) => i.sec * (EX[i.id].side ? 2 : 1));
  assert.equal(warm.id, "warm"); assert.equal(cool.id, "cool"); assert.equal(t(warm), warm.min * 60, id); assert.ok(Math.abs(t(cool) - cool.min * 60) <= 30 && cool.items.length >= 2, `giãn cơ ${t(cool)}/${cool.min * 60} ${id}`); assert.ok(warm.items.every((i) => i.sec >= 15));
  const run = s.blocks.find((b) => b.id === "cardio"); if (run) { assert.equal(sum(run.segs, (x) => x.s), run.min * 60, `tim mạch ${id}`); assert.ok(run.segs.every((x) => x.s > 0), id); }
}
test("Mọi tổ hợp đều ra buổi tập hợp lệ: đúng giờ, đủ dụng cụ, không đụng khớp đau", () => {
  let n = 0; for (const o of combos()) { const c = ctx(o), w = weekPlan(c, T); assert.equal(w.length, o.days.length); assert.ok(w.length <= 6); w.forEach((s) => check(c, s)); n += w.length; }
  for (const avoid of some(Object.keys(JOINTS))) for (const gear of GEARS) for (const goal of ["fat", "muscle"]) for (const level of [1, 3]) { const c = ctx({ avoid, gear, goal, level, days: [1, 2, 4, 5], minutes: 60, dbMax: 10, cardio: ["rope", "jog", "home"] }); weekPlan(c, T).forEach((s) => check(c, s)); n++; }
  assert.ok(n > 14000, String(n));
});
test("Buổi tập sức mạnh có ít nhất 3 bài, buổi nào cũng có bài bụng hoặc tim mạch khi mục tiêu là giảm mỡ", () => {
  for (const o of combos()) for (const s of weekPlan(ctx(o), T)) { const main = s.blocks.find((b) => b.id === "main"), run = s.blocks.find((b) => b.id === "cardio"); if (["full", "upper", "lower"].includes(s.kind)) assert.ok(main.items.length >= (o.minutes > 20 ? 3 : 2), JSON.stringify([o, main.items.map((i) => i.id)])); if (o.goal === "fat") assert.ok(run?.min >= 5, JSON.stringify(o)); }
});
test("Mỗi tuần ba kiểu chính (chân, đẩy, kéo) được tập từ hai buổi trở lên khi có từ hai ngày", () => {
  const big = { leg: ["squat", "lunge", "hinge"], push: ["push", "pushv"], pull: ["pull", "pullv"] };
  for (const o of combos()) { if (o.days.length < 2 || o.minutes < 30) continue; const w = weekPlan(ctx(o), T); for (const [k, slots] of Object.entries(big)) assert.ok(w.filter((s) => items(s).some((i) => slots.includes(i.slot))).length >= 2, `${k} ${JSON.stringify(o)}`); }
});
test("Khối lượng mỗi nhóm cơ trong tuần có chặn trên", () => {
  let most = 0; for (const o of combos()) { const v = {}; for (const s of weekPlan(ctx(o), T)) for (const i of items(s)) v[EX[i.id].mu[0]] = (v[EX[i.id].mu[0]] || 0) + i.sets; const { core = 0, ...rest } = v; most = Math.max(most, ...Object.values(rest)); assert.ok(core <= 28, `bụng ${core} ${JSON.stringify(o)}`); } assert.ok(most <= 20, `nhiều nhất ${most} hiệp`);
});
test("Cùng số liệu thì cùng một lịch, và tính hai lần không đổi", () => { for (const o of [...combos()].filter((_, i) => i % 17 === 0)) assert.deepEqual(weekPlan(ctx(o), T), weekPlan(ctx(o), T)); });

test("Ngày tập cơ cách nhau, luôn có ngày nghỉ", () => {
  const k = (days, o = {}) => Object.entries(layout(ctx({ days, ...o }))).filter(([, v]) => v.kind === "full").map(([d]) => +d);
  assert.deepEqual(k([1, 3, 5]), [1, 3, 5]); assert.deepEqual(k([1, 2, 3, 4, 5]), [1, 3, 5]); assert.deepEqual(k([1, 2, 3]), [1, 3]); assert.deepEqual(k([1, 2, 4, 5]), [1, 4]); assert.deepEqual(k([6, 7]), [6, 7]);
  assert.equal(Object.keys(layout(ctx({ days: [1, 2, 3, 4, 5, 6, 7] }))).length, 6);
  const m = layout(ctx({ goal: "muscle", level: 2, days: [1, 2, 4, 5] })); assert.deepEqual(Object.values(m).map((x) => x.kind), ["upper", "lower", "upper", "lower"]);
});

test("Thiếu cân mà chọn giảm mỡ thì đổi hướng và nói rõ", () => {
  const c = ctx({ goal: "fat" }, { kg: 50 }); assert.equal(c.b.id, "thin"); assert.equal(c.goal, "fit"); assert.match(reasons(c)[0], /thiếu cân/); assert.equal(ctx({ goal: "fat" }, { kg: 70 }).goal, "fat");
});
test("Bài bật nhảy chỉ có khi đủ điều kiện", () => {
  assert.equal(ctx({ level: 2 }).soft, false); assert.equal(ctx({ level: 1 }, { weeks: 3 }).soft, true); assert.equal(ctx({ level: 1 }, { weeks: 4 }).soft, false); assert.equal(ctx({ level: 3 }, { kg: 80 }).soft, true); assert.equal(ctx({ level: 3, avoid: ["knee"] }).soft, true); assert.equal(ctx({ level: 3, born: 1975 }).soft, true);
  const c = ctx({ level: 2, goal: "fat", cardio: ["jog"], minutes: 60, days: [1, 2, 4, 5] }); assert.ok(weekPlan(c, T).some((s) => everyEx(s).includes("jog")));
});
test("Số đo sức lúc đầu quyết định bậc khởi điểm", () => {
  const push = (p, o = {}) => items(session(ctx({ gear: ["chair"], minutes: 60, test: { push: p }, ...o }), T)).find((i) => i.slot === "push");
  assert.equal(push(0).id, "push_inc"); assert.equal(push(5).id, "push_knee"); assert.deepEqual([push(10).id, push(10).goal], ["push_up", 6]); assert.equal(push(30).id, "push_dec"); assert.equal(push(30, { gear: [] }).id, "push_up");
  const c = (s) => items(session(ctx({ minutes: 60, test: { plank: s } }), T)).find((i) => i.slot === "plank"); assert.equal(c(10).id, "plank_knee"); assert.deepEqual([c(40).id, c(40).goal], ["plank", 25]); assert.equal(c(90).id, "plank_tap");
});

// ---- Tập thật qua nhiều tuần ----
function live(o, weeks, act, m = {}) {
  const logs = [], seen = []; let cfg = { ...blank(T), sex: "m", born: 2006, cm: 170, ...o };
  for (let d = T; d < addDays(T, weeks * 7); d = addDays(d, 1)) {
    const c = context(cfg, { year: 2027, t: d, logs, kg: 65, weeks: activeWeeks(cfg, logs, d), ...m }), s = session(c, d); if (!s) continue; check(c, s); seen.push({ c, s });
    const r = act(s, seen.length); if (r) logs.push({ id: d, date: d, at: 1100, key: d, name: s.name, rpe: r.rpe, min: s.min, ex: items(s).map((i) => ({ id: i.id, slot: i.slot, goal: i.goal, plan: i.sets, kg: i.kg, sets: Array.from({ length: i.sets }, () => r.reps(i)) })) });
  }
  return { logs, seen };
}
test("Tập đủ và vừa sức: mức tăng dần, không vượt trần", () => {
  for (const o of [{ goal: "fat", gear: ["chair"], days: [1, 3, 5], minutes: 60 }, { goal: "muscle", level: 2, gear: ["db", "chair"], dbMax: 12.5, days: [1, 2, 4, 5], minutes: 75 }, { goal: "fit", level: 1, gear: ["bar", "chair", "step"], days: [2, 4, 6], minutes: 45, cardio: ["jog"] }, { goal: "muscle", level: 3, gear: ["gym"], days: [1, 2, 3, 4, 5, 6], minutes: 120, cardio: ["bike"] }]) {
    const { seen } = live(o, 26, () => ({ rpe: 2, reps: (i) => i.goal })), w = (k) => sum(seen.filter((x) => x.c.weeks === k), (x) => x.s.blocks.find((b) => b.id === "cardio")?.min || 0);
    if (o.minutes === 120) assert.ok(w(8) > w(0), "phút tim mạch phải tăng"); const first = items(seen[0].s), last = items(seen.at(-o.days.length).s); assert.notDeepEqual(first.map((i) => [i.id, i.goal, i.kg]), last.map((i) => [i.id, i.goal, i.kg]));
    for (let k = 1; k < 26; k++) { const a = w(k - 1), b = w(k); if (a && b) assert.ok(b <= a * 1.25 + 6, `tuần ${k}: ${a} lên ${b} phút, tăng quá nhanh`); }
  }
  const { seen } = live({ goal: "fat", gear: ["chair"], days: [1, 3, 5], minutes: 60 }, 20, () => ({ rpe: 2, reps: (i) => i.goal })), ids = [...new Set(seen.flatMap((x) => items(x.s)).filter((i) => i.slot === "push").map((i) => i.id))]; assert.deepEqual(ids, ["push_inc", "push_knee", "push_up", "push_dec"]);
  for (const x of seen) { const n = items(x.s).filter((i) => !i.core).map((i) => i.sets); assert.ok(Math.max(...n) - Math.min(...n) <= 2); } assert.match(reasons(seen.at(-1).c).join(" "), /nâng trình độ/);
});
test("Hụt số lần hoặc quá sức: mức giảm, về bài dễ hơn, không kẹt", () => {
  const { seen } = live({ goal: "fit", level: 2, gear: ["chair"], days: [1, 3, 5], minutes: 60, test: { push: 10 } }, 6, () => ({ rpe: 4, reps: (i) => Math.floor(i.goal / 2) })), ids = seen.flatMap((x) => items(x.s)).filter((i) => i.slot === "push" || i.slot === "pushv").map((i) => i.id);
  assert.equal(ids[0], "push_up"); assert.ok(ids.includes("push_knee")); assert.ok(seen.at(-1).s.notes.some((n) => /quá sức/.test(n)));
});
test("Người tập thất thường: mọi buổi vẫn hợp lệ", () => {
  let k = 7; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
  for (const o of [...combos()].filter((_, i) => i % 97 === 0)) live(o, 10, () => (rnd() < 0.3 ? null : { rpe: 1 + Math.floor(rnd() * 4), reps: (i) => Math.max(0, Math.round(i.goal * (0.3 + rnd()))) }));
});
test("Nghỉ từ 14 ngày: buổi sau nhẹ hơn và nói rõ", () => {
  const o = { ...blank(T), sex: "m", born: 2006, cm: 170, level: 2, gear: ["chair"], minutes: 60 }, log = (d) => ({ id: d, date: d, at: 0, rpe: 2, ex: [{ id: "push_up", goal: 12, plan: 3, sets: [12, 12, 12] }] }), at = (t) => session(context(o, { year: 2027, kg: 65, t, logs: [log(T)], weeks: 1 }), t);
  const a = items(at(addDays(T, 7))).find((i) => i.id === "push_up"), b = items(at(addDays(T, 21))).find((i) => i.id === "push_up"); assert.deepEqual([a.sets, a.goal], [3, 13]); assert.deepEqual([b.sets, b.goal], [2, 10]); assert.match(at(addDays(T, 21)).notes[0], /nghỉ từ 14 ngày/);
});
test("Tuần không tập thì mức không tự tăng", () => {
  const c = { days: [1, 3, 5] }, L = (ds) => ds.map((d) => ({ date: addDays(T, d) })); assert.equal(activeWeeks(c, L([0, 2, 4]), addDays(T, 7)), 1); assert.equal(activeWeeks(c, L([0]), addDays(T, 7)), 0); assert.equal(activeWeeks(c, L([0, 2, 7, 9]), addDays(T, 9)), 1); assert.equal(weekCardio(ctx({}, { weeks: 0 })), 120); assert.equal(weekCardio(ctx({}, { weeks: 50 })), 300);
});
test("Bài tự đổi được giữ, bài đã bỏ không quay lại", () => {
  const c = ctx({ gear: ["chair", "db"], minutes: 60, swap: { push: "push_wall" }, ban: ["goblet"] }), w = weekPlan(c, T).flatMap(items); assert.ok(w.some((i) => i.id === "push_wall")); assert.ok(!w.some((i) => i.id === "goblet"));
  assert.ok(options("push", c).length > 3); assert.ok(options("push", c).every((id) => fits(EX[id], c))); assert.ok(!options("squat", c).includes("goblet"));
  const bad = ctx({ gear: [], swap: { push: "db_floor" } }); assert.ok(!weekPlan(bad, T).flatMap(items).some((i) => i.id === "db_floor")); // cất tạ rồi thì bài đổi cũ không còn hợp
});
test("Đau mọi khớp, hoặc bỏ gần hết bài: vẫn ra buổi tập, không hỏng", () => {
  for (const gear of GEARS) for (const goal of ["fat", "muscle"]) { const c = ctx({ avoid: Object.keys(JOINTS), gear, goal, days: [1, 2, 4, 5], minutes: 60, cardio: ["rope", "jog"] }), w = weekPlan(c, T); assert.equal(w.length, 4); w.forEach((s) => check(c, s)); }
  const c = ctx({ ban: Object.keys(EX), days: [1, 2, 4, 5] }), w = weekPlan(c, T); assert.equal(w.length, 4); for (const s of w) { assert.ok(s.blocks.length >= 2 && s.min > 0); assert.ok(s.blocks.every((b) => b.segs || b.items.length)); assert.equal(items(s).length, 0); } assert.ok(reasons(c).length);
});
test("Thông số hỏng thì coi như chưa nhập, thiếu chỗ phụ thì tự bù", () => {
  const good = { ...blank(T), sex: "m", born: 2006, cm: 170 }; assert.ok(valid(good)); for (const x of [null, 5, "x", [], {}, { ...good, days: "1" }, { ...good, days: [] }, { ...good, days: [0, 9] }, { ...good, goal: "bay" }, { ...good, level: "2" }, { ...good, cm: null }, { ...good, minutes: 9999 }, { ...good, start: "7h" }, { ...good, from: undefined }]) assert.equal(valid(x), null, JSON.stringify(x));
  const odd = valid({ ...good, gear: null, cardio: ["bay", 3], avoid: "x", ban: undefined, risk: {}, swap: [], test: null, at: { 2: "khuya", 3: "06:00" }, moves: { "2027-01-04": null, "2027-01-06": { date: "2027-01-07", start: "18:00" }, x: { date: "2027-01-07", start: "18:00" } } }); assert.deepEqual([odd.gear, odd.cardio, odd.avoid, odd.ban, odd.risk, odd.swap, odd.test, odd.at, Object.keys(odd.moves)], [[], [], [], [], [], {}, {}, { 3: "06:00" }, ["2027-01-06"]]);
  assert.equal(weekPlan(context(odd, { year: 2027, t: T, logs: [{ date: T, ex: [null, { id: "khong_co", sets: [1] }, { id: "squat", sets: [10], goal: 10 }] }], weeks: 0, kg: 65 }), T).length, 3);
});
test("Đo lại sức thì lấy theo số đo mới, không kẹt ở mức cũ", () => {
  const o = { ...blank(T), sex: "m", born: 2006, cm: 170, gear: ["chair"], minutes: 60 }, logs = [{ id: "a", date: T, at: 0, rpe: 3, ex: [{ id: "push_knee", goal: 8, plan: 2, sets: [8, 8] }] }], d = addDays(T, 2), at = (x) => items(session(context({ ...o, ...x }, { year: 2027, kg: 65, t: d, logs, weeks: 0 }), d)).find((i) => i.id.startsWith("push_")).id;
  assert.equal(at({}), "push_knee"); assert.equal(at({ test: { push: 20 }, testAt: T }), "push_knee"); assert.equal(at({ test: { push: 20 }, testAt: d }), "push_up");
});
test("Bài tại chỗ dài hơn 30 phút thì phần dư nâng gối đều, tổng phút vẫn đúng", () => { const c = ctx({ cardio: ["home"], days: [2, 5], minutes: 120, goal: "fat" }, { weeks: 8 }), b = session(c, "2027-01-05").blocks.find((x) => x.id === "cardio"); assert.ok(b.min > 30); assert.equal(sum(b.segs, (x) => x.s), b.min * 60); assert.match(runText(b), /^30 lượt.*rồi nâng gối đều nhịp \d+ phút\.$/); });
test("Câu tả phần tim mạch luôn trọn vẹn", () => { for (const o of [...combos()].filter((_, i) => i % 13 === 0)) for (const s of weekPlan(ctx(o), T)) { const b = s.blocks.find((x) => x.id === "cardio"); if (b) { const x = runText(b); assert.match(x, /^[A-ZĐ0-9].*[.]$/); assert.doesNotMatch(x, /undefined|NaN|  /); } } });
test("Mức lần tới khớp với buổi được xếp sau đó", () => {
  const o = { ...blank(T), sex: "m", born: 2006, cm: 170, gear: ["db"], dbMax: 10, minutes: 60 }, m = { year: 2027, kg: 65, weeks: 0 }, s = session(context(o, { ...m, t: T, logs: [] }), T), ex = items(s).map((i) => ({ ...i, plan: i.sets, sets: Array(i.sets).fill(i.goal) })), logs = [{ id: "a", date: T, at: 1, rpe: 1, ex }];
  const c = context(o, { ...m, t: addDays(T, 1), logs }), n = nextOf(ex, c); assert.ok(n.length >= 4); for (const x of n) assert.ok(x.goal >= x.was || x.id !== x.from, JSON.stringify(x));
});
test("Phút vận động: mức mạnh tính gấp đôi, nghỉ không tính", () => { const g = [{ s: 60 }, { s: 120, hard: 1 }, { s: 60, rest: 1 }, { s: 60 }]; assert.equal(worth(g), 6); assert.equal(worth(g, 120), 3); assert.equal(worth(g, 0), 0); });
test("Đi bộ ngoài đường theo luật Việt Nam: vỉa hè, không có thì sát mép đường bên phải (Điều 30 Luật 36/2024/QH15)", () => { const s = EX.walk.how.join(" "); assert.match(s, /vỉa hè/); assert.match(s, /bên phải/); assert.doesNotMatch(s, /bên trái|ngược chiều/); });
test("Giảm mỡ: chỉ nói tới ăn uống với người lớn đang thừa cân, và không đưa số calo nào", () => {
  const say = (o, m) => reasons(ctx({ goal: "fat", ...o }, m)).join(" "), eat = /cân giảm chậm/;
  assert.match(say({}, { kg: 80 }), eat); assert.doesNotMatch(say({}, { kg: 62 }), eat); assert.doesNotMatch(say({}, { kg: 50 }), eat); assert.doesNotMatch(say({ born: 2010 }, { kg: 80 }), eat); assert.doesNotMatch(say({ goal: "muscle" }, { kg: 80 }), eat); assert.doesNotMatch(say({}, { kg: 80 }), /\d+ (kcal|calo)/);
  assert.ok(ctx({ born: 1976 }).why.every((x) => !/trên 50/.test(x))); assert.ok(ctx({ born: 1977 }).why.includes("từ 50 tuổi"));
});
test("Lý do luôn viết trọn câu, không có chỗ trống", () => { for (const o of [...combos()].filter((_, i) => i % 11 === 0)) for (const r of reasons(ctx(o, { kg: o.minutes }))) { assert.match(r, /[.]$/); assert.doesNotMatch(r, /undefined|NaN|null|Infinity/); } });

// ---- Kho bài ----
test("Kho bài đủ thông tin và các bậc trỏ tới bài có thật", () => {
  const names = new Set(); for (const [id, x] of Object.entries(EX)) { assert.equal(x.how.length, 3, id); assert.ok(x.err && x.en && GROUPS[x.g], id); assert.ok(x.mu.every((m) => MUSCLES[m]), id); assert.ok(x.need.every((g) => GEAR[g]), id); assert.ok(x.j.every((j) => JOINTS[j]), id); assert.ok(!names.has(x.n), x.n); names.add(x.n); for (const t of [x.n, x.err, ...x.how]) { assert.doesNotMatch(t, /—|–|\.\.|  /, id); assert.equal(t, t.normalize("NFC")); } for (const t of [x.err, ...x.how]) assert.match(t, /[.]$/, id); if (x.w === 1) assert.ok(x.kg.length === 2 && x.kg.every((k) => k.length === 3 && k[0] < k[2]), id); }
  const used = new Set(); for (const [slot, tr] of Object.entries(LADDER)) for (const ids of Object.values(tr)) for (const id of ids) { assert.ok(EX[id]?.s?.length === 3 && EX[id].r || EX[id]?.w, `${slot} ${id}`); used.add(id); }
  for (const [id, x] of Object.entries(EX)) if (["push", "pull", "leg", "hip", "arm", "core"].includes(x.g)) assert.ok(used.has(id), `${id} không nằm trong bậc nào`);
});
test("Hình minh họa: tay chân chạm đúng chỗ, không lún dưới sàn, không ra khỏi khung", () => {
  for (const [id, x] of Object.entries(EX)) {
    for (const p of x.F ? Array.from({ length: 12 }, (_, i) => x.F(i / 12)) : [x.A, x.B].filter(Boolean)) { const s = solve(p); for (const k of ["a", "A", "f", "F"]) { assert.ok(s[k].miss < 1.7, `${id} ${k} hụt ${s[k].miss.toFixed(1)}`); for (const q of [s[k].mid, s[k].end]) assert.ok(q[1] > -1.6 && q[1] < 118 && q[0] > 2 && q[0] < 158, `${id} ${k} ${q}`); } assert.ok(s.hd[1] > 5 && s.hd[1] < 112, `${id} đầu ${s.hd}`); assert.ok(s.hip[1] > 4, id); }
    const fr = frames(x); assert.ok(fr.length === 1 || fr.length === 19 || fr.length === 13, `${id} ${fr.length}`); for (const f of fr) { assert.equal(f.length, fr[0].length, id); f.forEach((s, i) => { assert.equal(s.pts.length, fr[0][i].pts.length, id); assert.ok(s.pts.flat().every(Number.isFinite), id); }); }
    assert.deepEqual(fr[0].map((s) => s.pts), fr.at(-1).map((s) => s.pts.map((p) => p)), `${id} vòng lặp phải khép kín`);
  }
  assert.ok(Math.abs(Math.hypot(...joint([0, 0], [10, 10], 22, 22, 1).mid) - 22) < 1e-9); assert.ok(shapes(EX.squat.A).length > 5); assert.equal(poses(EX.plank).length, 1);
});
