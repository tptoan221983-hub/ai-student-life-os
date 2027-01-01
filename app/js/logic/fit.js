// Lõi xếp bài thể dục: thuần hàm, không đọc kho, không gọi AI. Cùng số liệu thì luôn ra cùng một lịch.
// Căn cứ: WHO 2020 (phút vận động), ACSM 2026 (tập sức mạnh), Bộ Y tế 2892/QĐ-BYT (BMI, vòng bụng), NICE NG246 (bụng trên chiều cao).
import { EX, LADDER } from "./moves.js";
import { dow, diffDays, weekStart, addDays, clamp, num, sum } from "../util.js";

export const GOAL = { fat: "Giảm mỡ, gọn bụng", muscle: "Tăng cơ", fit: "Khỏe và dẻo dai" };
export const CARDIO = { walk: "Đi bộ nhanh", jog: "Chạy bộ", bike: "Đạp xe", rope: "Nhảy dây", home: "Tại chỗ trong nhà" };
export const RISK = { chest: "Đau ngực khi nghỉ hoặc khi gắng sức", faint: "Từng ngất hoặc chóng mặt tới mất thăng bằng trong 12 tháng qua", heart: "Bệnh tim hoặc tăng huyết áp", med: "Đang uống thuốc tim hoặc huyết áp", ill: "Bệnh mạn tính khác đang điều trị, như tiểu đường, hen, thận", bone: "Đau xương khớp nặng lên khi vận động mạnh", preg: "Đang mang thai hoặc mới sinh", doc: "Bác sĩ từng dặn phải hạn chế vận động" };
export const RPE = { 1: "Dễ", 2: "Vừa", 3: "Nặng", 4: "Quá sức" };
export const LIMIT = { kg: [30, 250], cm: [120, 220], waist: [40, 200], age: [16, 64], min: [20, 120] };
export const SOURCES = [
  ["WHO 2020: 150 đến 300 phút vận động vừa mỗi tuần, tập cơ ít nhất 2 ngày", "https://www.ncbi.nlm.nih.gov/books/NBK566048/"],
  ["ACSM 2026: mỗi nhóm cơ lớn tập ít nhất 2 lần mỗi tuần, không cần tập tới kiệt sức", "https://acsm.org/resistance-training-guidelines-update-2026/"],
  ["ACSM: muốn giảm cân thì tăng dần tới 250 đến 300 phút mỗi tuần", "https://acsm.org/wp-content/uploads/EIM_Obesity_Flyer_English.pdf"],
  ["Tổng hợp 13 nghiên cứu: tập một vùng không làm vùng đó mất mỡ nhanh hơn", "https://doi.org/10.5114/HM.2022.110373"],
  ["CDC: vận động mức vừa là nói được thành câu nhưng không hát được", "https://www.cdc.gov/physical-activity-basics/measuring/"],
  ["CDC: giảm cân phần lớn nhờ ăn bớt năng lượng, giữ được mức đã giảm là nhờ vận động đều", "https://www.cdc.gov/healthy-weight-growth/physical-activity/index.html"],
  ["Bộ Y tế, Quyết định 2892/QĐ-BYT: các mức BMI và vòng bụng dùng cho người Việt Nam", "https://hoatieu.vn/phap-luat/quyet-dinh-2892-qd-byt-2022-tai-lieu-chuyen-mon-huong-dan-chan-doan-dieu-tri-benh-beo-phi-217088"],
  ["NICE: vòng bụng nên dưới một nửa chiều cao", "https://www.nice.org.uk/guidance/ng246/chapter/Identifying-and-assessing-overweight-obesity-and-central-adiposity"],
];

export const blank = (from) => ({ sex: "", born: null, cm: null, goal: "fat", level: 1, gear: [], dbMax: null, cardio: ["walk"], days: [1, 3, 5], start: "18:00", minutes: 45, avoid: [], risk: [], cleared: false, test: {}, from, swap: {}, ban: [], skip: [], moves: {} });

// Thông số đọc từ kho hoặc từ tệp sao lưu có thể thiếu hay sai kiểu. Sai chỗ cốt yếu thì coi như chưa nhập, để trang khác không hỏng theo.
export function valid(c) {
  const set = (x, ok) => Array.isArray(x) && x.every(ok), day = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x), hour = (x) => /^\d{2}:\d{2}$/.test(x); if (!c || typeof c !== "object") return null;
  if (!set(c.days, (d) => Number.isInteger(d) && d >= 1 && d <= 7) || !c.days.length || !GOAL[c.goal] || ![1, 2, 3].includes(c.level) || !(c.cm >= LIMIT.cm[0] && c.cm <= LIMIT.cm[1]) || !(c.minutes >= LIMIT.min[0] && c.minutes <= LIMIT.min[1]) || !hour(c.start) || !day(c.from)) return null;
  const list = (x) => (Array.isArray(x) ? x.filter((v) => typeof v === "string") : []), map = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
  return { ...c, gear: list(c.gear), cardio: list(c.cardio).filter((m) => CARDIO[m]), avoid: list(c.avoid), ban: list(c.ban), risk: list(c.risk), skip: list(c.skip), swap: map(c.swap), test: map(c.test), at: Object.fromEntries(Object.entries(map(c.at)).filter(([, v]) => hour(v))), moves: Object.fromEntries(Object.entries(map(c.moves)).filter(([k, m]) => day(k) && day(m?.date) && hour(m?.start))) };
}

// ---- Chỉ số cơ thể ----
const CLASS = [[18.5, "thin", "Thiếu cân", "sky"], [23, "ok", "Bình thường", "mint"], [25, "over", "Thừa cân", "lemon"], [30, "ob1", "Béo phì độ I", "peach"], [999, "ob2", "Béo phì độ II", "rose"]];
// Chỉ tính những gì có số liệu. Dưới 18 tuổi thì không xếp loại bằng bảng của người lớn.
export function body({ sex, cm, kg, waist, age }) {
  const o = {}, h = cm / 100;
  if (kg && cm) {
    o.bmi = Math.round((kg / (h * h)) * 10) / 10;
    if (!(age < 18)) { const c = CLASS.find(([top]) => o.bmi < top); Object.assign(o, { id: c[1], label: c[2], tone: c[3], low: Math.ceil(18.5 * h * h), high: Math.floor(22.9 * h * h) }); }
  }
  if (waist && cm) { o.ratio = Math.round((waist / cm) * 100) / 100; o.ratioText = o.ratio < 0.4 ? "Thấp hơn khoảng thường gặp" : o.ratio < 0.5 ? "Trong mức khỏe mạnh" : o.ratio < 0.6 ? "Nguy cơ sức khỏe tăng" : "Nguy cơ sức khỏe cao"; o.ratioTone = o.ratio < 0.4 ? "sky" : o.ratio < 0.5 ? "mint" : o.ratio < 0.6 ? "lemon" : "rose"; }
  if (waist && sex) { o.belt = sex === "f" ? 80 : 90; o.wide = waist >= o.belt; }
  return o;
}
// Xu hướng trong 28 ngày gần nhất, bằng đường thẳng khớp nhất. Dưới 3 lần đo hoặc dưới 10 ngày thì chưa kết luận.
export function trend(items, key, t) {
  const xs = items.filter((i) => i[key] && i.date <= t && diffDays(i.date, t) <= 28).map((i) => [diffDays(t, i.date), i[key]]);
  if (xs.length < 3) return null;
  const span = Math.max(...xs.map((x) => x[0])) - Math.min(...xs.map((x) => x[0])); if (span < 10) return null;
  const mx = sum(xs, (x) => x[0]) / xs.length, my = sum(xs, (x) => x[1]) / xs.length, k = sum(xs, (x) => (x[0] - mx) * (x[1] - my)) / sum(xs, (x) => (x[0] - mx) ** 2);
  return { week: Math.round(k * 70) / 10, n: xs.length, span };
}

// ---- Hoàn cảnh xếp bài ----
// Trả lời có ở mục sàng lọc mà chưa được bác sĩ đồng ý: đau ngực, ngất, bị dặn hạn chế thì chưa xếp bài; còn lại chỉ đi bộ nhẹ và giãn cơ.
export const gate = (c) => (!c.risk?.length || c.cleared ? "ok" : c.risk.some((r) => ["chest", "faint", "doc"].includes(r)) ? "stop" : "light");
// m: { kg, waist, year, weeks, logs, t }
export function context(cfg, m) {
  const gear = new Set(cfg.gear || []), age = cfg.born ? m.year - cfg.born : null, b = body({ ...cfg, kg: m.kg, waist: m.waist, age }), h = (cfg.cm || 165) / 100, weeks = m.weeks || 0;
  const gym = gear.has("gym"); if (gym) ["chair", "step", "db", "bar", "band"].forEach((g) => gear.add(g));
  const avoid = new Set(cfg.avoid || []), why = [b.bmi >= 27.5 && `BMI ${num(b.bmi)}`, cfg.level === 1 && weeks < 4 && "4 tuần đầu mới tập", ["knee", "ankle", "back"].some((j) => avoid.has(j)) && "khớp đang đau", age >= 50 && "từ 50 tuổi"].filter(Boolean);
  return { cfg, goal: cfg.goal === "fat" && b.bmi < 18.5 ? "fit" : cfg.goal, thin: cfg.goal === "fat" && b.bmi < 18.5, level: cfg.level, gear, gym, dbMax: gym ? null : cfg.dbMax || null, avoid, ban: new Set(cfg.ban || []), soft: why.length > 0, why, gate: gate(cfg), age, b, ref: Math.min(m.kg || 24 * h * h, 24 * h * h), sex: cfg.sex === "f" ? 1 : 0, weeks, hist: history(m.logs || []), logs: m.logs || [], t: m.t };
}
export const fits = (x, c) => x.need.every((n) => c.gear.has(n)) && !x.j.some((j) => c.avoid.has(j)) && !(x.im && c.soft) && x.lv <= c.level && !c.ban.has(x.id);

// Tuần đã tập: số tuần trước tuần này có ít nhất một nửa số buổi. Bỏ tập thì mức tập không tự tăng.
export function activeWeeks(cfg, logs, t) {
  const w = {}, now = weekStart(t), need = Math.max(1, Math.ceil((cfg.days?.length || 1) / 2));
  for (const l of logs) { const k = weekStart(l.date); if (k < now) w[k] = (w[k] || 0) + 1; }
  return Object.values(w).filter((n) => n >= need).length;
}

// ---- Chia buổi trong tuần ----
const gaps = (ds) => ds.map((d, i) => (i + 1 < ds.length ? ds[i + 1] - d : ds[0] + 7 - d));
const pickSome = (xs, k) => (k === 0 ? [[]] : xs.flatMap((x, i) => pickSome(xs.slice(i + 1), k - 1).map((r) => [x, ...r])));
// Chọn k ngày cách nhau xa nhất để cơ kịp hồi.
function spread(days, k) {
  let best = null; for (const s of pickSome(days, k)) { const g = gaps(s).sort((a, b) => a - b); if (!best || g[0] > best.g[0] || (g[0] === best.g[0] && (g[1] ?? 0) > (best.g[1] ?? 0))) best = { s, g }; }
  return best;
}
const STRENGTH = ["full", "upper", "lower"];
// Mỗi ngày tập một kiểu: full, upper, lower, cardio, light. Tối đa 6 ngày, luôn chừa ngày nghỉ.
export function layout(c) {
  const days = [...new Set(c.cfg.days || [])].sort().slice(0, 6), n = days.length, out = {};
  if (c.gate === "light") { days.forEach((d) => (out[d] = { kind: "light", i: 0 })); return out; }
  if (c.goal === "muscle" && c.level >= 2 && n >= 4) { const p = { 4: "ULUL", 5: "ULCUL", 6: "ULCULC" }[n], k = { U: 0, L: 0, C: 0 }; days.forEach((d, i) => (out[d] = { kind: { U: "upper", L: "lower", C: "cardio" }[p[i]], i: k[p[i]]++ })); return out; }
  let s = days; if (n > 2) { const a = spread(days, 3); s = a.g[0] >= 2 ? a.s : spread(days, 2).s; }
  let a = 0, b = 0; days.forEach((d) => (out[d] = s.includes(d) ? { kind: "full", i: a++ } : { kind: "cardio", i: b++ })); return out;
}

// ---- Mức của từng bài ----
const DB = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 35, 40];
export const range = (x, c) => (x.w ? (c.goal === "muscle" ? [8, 12] : [10, 15]) : x.r || [20, 60]);
const inc = (x) => (x.u === "s" ? 5 : x.tot ? 2 : 1);
const put = (x, c, v) => { const [lo, hi] = range(x, c), k = inc(x); return clamp(Math.round(v / (k === 1 ? 1 : k)) * (k === 1 ? 1 : k), lo, hi); };
const begin = (x, c) => put(x, c, x.s ? x.s[c.level - 1] : 30);
// Tạ đơn gợi ý ban đầu: phần trăm của cân nặng, tính theo cân nặng ứng với BMI 24 nếu đang nặng hơn mức đó.
// Máy và tạ đòn thì để trống: người tập tự chọn mức còn dư 2 đến 3 lần rồi ghi lại, lần sau app tính tiếp từ đó.
export function load(x, c) {
  if (x.w !== 1) return null;
  const v = x.kg[c.sex][c.level - 1] * c.ref, top = c.dbMax || 40; return DB.filter((d) => d <= v && d <= top).at(-1) ?? Math.min(1, top);
}
const lift = (x, kg, c, up) => { if (x.w !== 1) return up ? kg + 2.5 : Math.max(x.w === 3 ? 10 : 2.5, kg - 2.5); const ds = DB.filter((d) => d <= (c.dbMax || 40)); return up ? ds.find((d) => d > kg) ?? kg : ds.filter((d) => d < kg).at(-1) ?? kg; };

// Bậc khởi điểm của các bài không dùng tạ, theo trình độ.
const START = {
  push: [["push_inc", "push_knee", "push_wall"], ["push_up", "push_knee", "push_inc", "push_wall"], ["push_up", "push_dec", "push_inc", "push_wall"]],
  pullv: [["hang"], ["pull_neg", "hang"], ["pull_up", "chin", "hang"]],
  pull: [["prone_pull"], ["prone_ytw", "prone_pull"], ["prone_ytw", "prone_pull"]],
  squat: [["squat", "sit_stand"], ["squat", "sit_stand"], ["squat_slow", "sit_stand"]],
  lunge: [["step_up", "split"], ["lunge_rev", "step_up"], ["bulgarian", "lunge_rev"]],
  hinge: [["hinge_bw"], ["hinge_sl"], ["hinge_sl"]],
  glute: [["bridge"], ["thrust", "bridge"], ["bridge_sl", "bridge"]],
  plank: [["plank_knee"], ["plank"], ["plank"]],
  flex: [["crunch", "rev_crunch"], ["rev_crunch", "crunch"], ["leg_raise", "rev_crunch", "crunch"]],
  side: [["side_knee", "twist"], ["side_plank", "twist"], ["side_plank", "twist"]],
};
// Số đo sức lúc đầu: số lần chống đẩy, số giây plank, số lần squat trong 1 phút, số lần hít xà.
function tested(slot, tr, c) {
  const T = c.cfg.test || {}, v = { push: T.push, plank: T.plank, squat: T.squat, pullv: T.pull }[slot]; if (v == null || (slot === "pullv") !== (tr === "bar") || (slot !== "pullv" && tr !== "bw")) return null;
  if (slot === "push") return v >= 25 ? [["push_dec", v * 0.5], ["push_up", v * 0.6]] : v >= 8 ? [["push_up", v * 0.6], ["push_inc", 12]] : v >= 3 ? [["push_knee", 8], ["push_inc", 10]] : [["push_inc", 6], ["push_wall", 10]];
  if (slot === "plank") return v >= 60 ? [["plank_tap", 16], ["plank", 40]] : v >= 15 ? [["plank", v * 0.6]] : [["plank_knee", 15]];
  if (slot === "squat") return v >= 35 ? [["squat_slow", 10], ["squat", 20]] : v >= 15 ? [["squat", v * 0.5]] : [["sit_stand", 10], ["squat", 8]];
  return v >= 5 ? [["pull_up", v * 0.6]] : v >= 1 ? [["chin", 2], ["pull_neg", 3], ["hang", 20]] : [["pull_neg", 3], ["hang", 15]];
}
function first(slot, tr, ids, c) {
  for (const [id, v] of tested(slot, tr, c) || []) if (ids.includes(id)) return { id, goal: put(EX[id], c, v) };
  if (slot === "push" && tr === "bw" && c.level === 1 && c.b.bmi >= 30 && ids.includes("push_wall")) return { id: "push_wall", goal: begin(EX.push_wall, c) };
  if (slot === "squat" && tr === "bw" && c.level === 1 && (c.b.bmi >= 30 || c.age >= 50) && ids.includes("sit_stand")) return { id: "sit_stand", goal: begin(EX.sit_stand, c) };
  const id = tr === "gym" ? (c.goal === "muscle" && c.level === 3 ? ids.at(-1) : ids[0]) : (START[slot]?.[c.level - 1] || []).find((i) => ids.includes(i)) || ids[0];
  return { id, goal: begin(EX[id], c) };
}

// Mỗi lần tập một bài thành một dòng, mới nhất đứng trước. Bài bỏ qua không tính.
export const history = (logs) => [...logs].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.at || 0) - (a.at || 0))).flatMap((l) => (Array.isArray(l.ex) ? l.ex : []).filter((e) => e && Array.isArray(e.sets) && e.sets.length && EX[e.id]).map((e) => ({ ...e, rpe: l.rpe || 2, date: l.date })));
const unit = (x) => (x.u === "s" ? "giây" : "lần");
// Từ lần tập gần nhất ra mức của lần này.
function judge(e, x, c) {
  const [lo, hi] = range(x, c), k = inc(x), n = e.sets.length, hit = n >= (e.plan || 1) && e.sets.every((v) => v >= e.goal), avg = sum(e.sets) / n;
  if (hit && e.rpe <= 2) { const g = e.goal + k * (e.rpe === 1 ? 2 : 1); return e.goal >= hi ? { up: 1 } : { goal: Math.min(hi, Math.max(lo, g)), why: `Lần trước đạt đủ ${e.goal} ${unit(x)}: tăng nhẹ` }; }
  if (hit && e.rpe === 3) return { goal: clamp(e.goal, lo, hi), why: "Lần trước đủ số nhưng nặng: giữ nguyên" };
  if (hit) return { goal: Math.max(lo, e.goal - k), why: "Lần trước quá sức: giảm một chút" };
  if (avg < lo * 0.7 || (avg < lo && e.rpe >= 4)) return { down: 1 };
  return { goal: put(x, c, Math.min(avg, e.goal)), why: "Lần trước chưa đủ số: tập lại mức vừa sức" };
}
// Bài và mức cho một ô của buổi tập, trong các bài ids đã lọc theo dụng cụ và khớp đau.
function step(slot, tr, ids, c) {
  const e = c.hist.find((h) => ids.includes(h.id)); if (!e || (c.cfg.testAt > e.date && tested(slot, tr, c)?.some(([id]) => ids.includes(id)))) { const f = first(slot, tr, ids, c), x = EX[f.id]; return { ...f, kg: load(x, c), why: "" }; }
  const x = EX[e.id], i = ids.indexOf(e.id), j = judge(e, x, c), [lo, hi] = range(x, c), kg = x.w ? e.kg ?? load(x, c) : null, to = (id, why) => ({ id, goal: begin(EX[id], c), kg: load(EX[id], c), why });
  if (j.up) {
    if (x.w && kg != null && lift(x, kg, c, 1) > kg) return { id: x.id, goal: lo, kg: lift(x, kg, c, 1), why: `Đã đủ ${hi} lần với ${num(kg, kg % 1 ? 1 : 0)} kg: tăng tạ, giảm số lần` };
    if (!x.w && ids[i + 1]) return to(ids[i + 1], `Đã vững ${x.n.toLowerCase()}: lên bài khó hơn`);
    return { id: x.id, goal: hi, kg, more: 1, why: x.w && kg == null ? "Đã đủ số lần: thêm một nấc tạ nếu còn dư sức" : "Đã tới mức cao nhất của bài này: thêm hiệp, hoặc đổi bài khó hơn" };
  }
  if (j.down) { if (!x.w && ids[i - 1]) { const p = EX[ids[i - 1]]; return { id: p.id, goal: put(p, c, (range(p, c)[0] + range(p, c)[1]) / 2), kg: null, why: `${x.n} còn quá sức: về bài dễ hơn` }; } return { id: x.id, goal: lo, kg: x.w && kg != null ? lift(x, kg, c, 0) : null, why: "Còn quá sức: giảm mức" }; }
  return { id: x.id, goal: j.goal, kg, why: j.why };
}

// Mức của đúng một bài được chọn, dùng khi đổi bài giữa buổi.
export const target = (slot, id, c) => step(slot, "swap", [id], c);

const TRACK = ["gym", "db", "bar", "band", "bw"];
// Khi không có bài nào hợp thì thay bằng kiểu động tác gần nhất.
const NEAR = { pushv: "push", pullv: "pull", lunge: "squat", squat: "glute", hinge: "glute" };
const SLOT = { pushv: "push", pullv: "pull" };
// Các bài đổi được cho một ô: cùng kiểu động tác, hợp dụng cụ và không đụng khớp đau.
export const options = (slot, c) => [...new Set([slot, SLOT[slot], ...Object.keys(SLOT).filter((k) => SLOT[k] === slot)].filter(Boolean).flatMap((s) => Object.values(LADDER[s] || {}).flat()))].filter((id) => fits(EX[id], c));
function choose(slot, c, used) {
  const swap = c.cfg.swap?.[slot]; if (swap && EX[swap] && fits(EX[swap], c) && !used.has(swap)) return { ...step(slot, "swap", [swap], c), slot };
  for (const tr of TRACK) {
    const ids = (LADDER[slot][tr] || []).filter((id) => fits(EX[id], c)); if (!ids.length) continue;
    const s = step(slot, tr, ids, c); if (!used.has(s.id)) return { ...s, slot };
    const i = ids.indexOf(s.id), o = [ids[i - 1], ids[i + 1]].find((id) => id && !used.has(id)); if (o) return { ...step(slot, tr, [o], c), slot };
  }
  return NEAR[slot] ? choose(NEAR[slot], c, used) : null;
}

// ---- Dựng buổi tập ----
const secs = (x, goal) => goal * (x.u === "s" ? 1 : x.tp) * (x.side ? 2 : 1);
export const timeOf = (it) => it.sets * secs(EX[it.id], it.goal) + (it.sets - 1) * it.rest + 30;
const PLAN = {
  full: [["squat", "push", "pull", "#plank", "glute", "#side", "calf", "bi", "delt", "tri"], ["hinge", "pushv", "pullv", "#flex", "lunge", "#bird", "calf", "tri", "bi", "delt"], ["lunge", "push", "pull", "#bug", "hinge", "#flex", "delt", "bi", "tri", "calf"]],
  upper: [["push", "pull", "pushv", "pullv", "#plank", "bi", "tri", "delt", "#flex"], ["pullv", "pushv", "pull", "push", "#side", "delt", "tri", "bi", "#bug"]],
  lower: [["squat", "hinge", "lunge", "#flex", "glute", "calf", "#side"], ["hinge", "squat", "glute", "#plank", "lunge", "calf", "#bird"]],
  cardio: [["#plank", "#flex", "#side", "#bug"], ["#flex", "#bird", "#plank", "#side"], ["#bug", "#side", "#flex", "#plank"]],
};
const SMALL = ["bi", "tri", "calf", "delt"];
const NAME = { full: "Toàn thân", upper: "Thân trên", lower: "Thân dưới", cardio: "Tim mạch và bụng", light: "Vận động nhẹ" };
const pick4 = (m, a) => a[m < 30 ? 0 : m < 45 ? 1 : m < 75 ? 2 : 3];
const START_MIN = { fat: [120, 150, 180], fit: [80, 120, 150], muscle: [40, 60, 60] }, TOP_MIN = { fat: 300, fit: 200, muscle: 90 };
// Số phút tim mạch nhắm tới trong tuần: bắt đầu vừa sức, mỗi tuần tập đều thì thêm khoảng 10%.
export const weekCardio = (c, w = c.weeks) => Math.min(TOP_MIN[c.goal], Math.round(Math.max(START_MIN[c.goal][c.level - 1], c.goal !== "muscle" && c.cfg.minutes > 60 ? 150 : 0) * 1.1 ** w));

const WARM = [["march", 60], ["arm_circle", 30], ["hip_circle", 30], ["leg_swing", 20], ["catcow", 30]];
function warmup(min, c) {
  const xs = WARM.filter(([id]) => fits(EX[id], c) && !(id === "arm_circle" && c.avoid.has("shoulder")) && !(min < 5 && id === "catcow")); if (!xs.length) xs.push(WARM[0]); const w = sum(xs, ([id, s]) => s * (EX[id].side ? 2 : 1)), k = (min * 60) / w;
  const out = xs.map(([id, s]) => ({ id, sec: Math.round((s * k) / 5) * 5 })), d = min * 60 - sum(out, (o) => o.sec * (EX[o.id].side ? 2 : 1)); out[0].sec += d; return out;
}
const STRETCH = { ham: "st_ham", quad: "st_quad", glute: "st_hip", chest: "st_chest", back: "st_child", calf: "st_calf" };
function cooldown(min, c, used) {
  const order = [...new Set([...used.flatMap((id) => EX[id].mu).map((m) => STRETCH[m]).filter(Boolean), ...Object.values(STRETCH)])].filter((id) => fits(EX[id], c)), out = []; let left = min * 60;
  for (const id of order) { const k = EX[id].side ? 2 : 1, s = Math.min(30, Math.floor(left / k / 5) * 5); if (s < 20) continue; out.push({ id, sec: s }); left -= s * k; }
  for (let i = 0; left >= 5 && i < out.length * 6; i++) { const o = out[i % out.length], k = EX[o.id].side ? 2 : 1; if (o.sec < 60 && left >= 5 * k) { o.sec += 5; left -= 5 * k; } }
  return { min: Math.max(1, Math.round((min * 60 - left) / 60)), items: out };
}

// Phần tim mạch: chuỗi đoạn có giờ, để đồng hồ báo lúc đổi nhịp. hard: mức mạnh, tính gấp đôi theo WHO. rest: nghỉ, không tính.
export function cardio(mode, min, c, w, wave) {
  const S = (t, s, id, o = {}) => ({ t, s, id, ...o }), out = [], total = min * 60, used = () => sum(out, (x) => x.s), left = () => total - used();
  if (mode === "home") {
    const mv = (c.soft ? ["march", "step_jack", "box"] : ["step_jack", "high_knee", "box", "jack"]).filter((id) => fits(EX[id], c)), on = w >= 4 || c.level > 1 ? 45 : 40, xs = mv.length ? mv : ["march"];
    for (let i = 0; left() >= 60 && i < 30; i++) out.push(S(EX[xs[i % xs.length]].n, on, xs[i % xs.length], { hard: !!EX[xs[i % xs.length]].im }), S("Nghỉ", 60 - on, "march", { rest: 1 }));
    if (left() > 0) out.push(S("Nâng gối tại chỗ đều nhịp", left(), "march"));
  } else if (mode === "rope") {
    const [on, off] = c.level === 1 ? (w < 6 ? [30, 30] : [40, 20]) : [60, 30], cap = (c.level === 1 ? 12 : 20) * 60; out.push(S("Nâng gối tại chỗ", Math.min(120, total), "march"));
    while (left() >= on + off + 60 && used() < cap) out.push(S("Nhảy dây", on, "rope", { hard: 1 }), S("Nghỉ", off, "march", { rest: 1 }));
    if (left() > 0) out.push(S("Đi bộ nhanh hoặc nâng gối", left(), "march"));
  } else if (mode === "jog") {
    let [run, walk] = c.level === 3 ? [600, 60] : c.level === 2 ? [[180, 60], [240, 60], [300, 60]][Math.min(2, Math.floor(w / 2))] : [[60, 120], [90, 90], [120, 90], [180, 90], [240, 60]][clamp(Math.floor((w - 4) / 2), 0, 4)];
    const lead = min < 10 ? 60 : 120; if (total < lead + run + walk) { walk = 60; run = Math.max(60, total - lead - walk); }
    out.push(S("Đi bộ cho nóng người", Math.min(lead, total), "walk")); while (left() >= run + walk) out.push(S("Chạy chậm", run, "jog", { hard: 1 }), S("Đi bộ", walk, "walk")); if (left() > 0) out.push(S("Đi bộ thả lỏng", left(), "walk"));
  } else {
    const [a, b, d, e] = mode === "bike" ? ["Đạp nhẹ", "Đạp đều, hơi thở gấp", "Đạp nhanh", "Đạp thả lỏng"] : ["Đi thong thả", "Đi nhanh", "Đi nhanh hết mức còn nói được", "Đi chậm lại"];
    if (min < 8) out.push(S(b, total, mode));
    else if (wave && min >= 14) { out.push(S(a, 120, mode)); while (left() >= 300) out.push(S(d, 180, mode), S(a, 120, mode)); out.pop(); out.push(S(e, left(), mode)); }
    else out.push(S(a, 120, mode), S(b, total - 240, mode), S(e, 120, mode));
  }
  return { mode, min, segs: out, wave: !!wave };
}
// Một câu tả phần tim mạch, để biết trước phải làm gì.
export function runText(b) {
  const g = b.segs, m = (s) => (s % 60 ? `${s} giây` : `${s / 60} phút`), low = (t) => t[0].toLowerCase() + t.slice(1), kinds = [...new Set(g.filter((x) => !x.rest).map((x) => low(EX[x.id].n)))];
  if (b.mode === "home") { const n = g.filter((x) => x.rest).length, z = g.at(-1).rest ? null : g.at(-1); return `${n} lượt, mỗi lượt ${g[0].s} giây tập và ${g[1].s} giây nghỉ: lần lượt ${kinds.join(", ")}${z ? `; rồi nâng gối đều nhịp ${m(z.s)}` : ""}.`; }
  const i = g.findIndex((x, k) => g[k + 2] && x.t === g[k + 2].t && g[k + 1].t === g[k + 3]?.t); if (i < 0) return g.map((x) => `${low(x.t)} ${m(x.s)}`).join(", ").replace(/^./, (x) => x.toUpperCase()) + ".";
  let n = 0; while (g[i + 2 * n]?.t === g[i].t && g[i + 2 * n + 1]?.t === g[i + 1].t) n++; const head = g.slice(0, i), tail = g.slice(i + 2 * n), part = (xs) => xs.map((x) => `${low(x.t)} ${m(x.s)}`).join(", ");
  return [part(head), `${n} lượt: ${low(g[i].t)} ${m(g[i].s)}, ${low(g[i + 1].t)} ${m(g[i + 1].s)}`, part(tail)].filter(Boolean).join("; ").replace(/^./, (x) => x.toUpperCase()) + ".";
}
// Phút vận động quy về mức vừa, không tính đoạn nghỉ. done: số giây đã đi được.
export const worth = (segs, done = Infinity) => { let m = 0, at = 0; for (const s of segs) { const t = Math.min(s.s, Math.max(0, done - at)); at += s.s; if (!s.rest) m += t * (s.hard ? 2 : 1); } return Math.round(m / 60); };

const weekOf = (c, date) => Math.max(0, Math.floor(diffDays(weekStart(c.cfg.from || date), weekStart(date)) / 7));
export const isDay = (c, date) => c.gate !== "stop" && date >= (c.cfg.from || date) && (c.cfg.days || []).includes(dow(date));
// Tập lại sau 14 ngày nghỉ, hoặc hai buổi liền quá sức thì giảm khối lượng.
const last2 = (c, date) => c.logs.filter((l) => l.date < date).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 2);
export function shape(c, date) { const l = last2(c, date), t = c.t || date; return { back: !!l[0] && diffDays(l[0].date, t) >= 14, tired: l.length === 2 && l.every((x) => x.rpe === 4) }; }

// Một buổi tập của ngày gốc date. Trả về null nếu hôm đó không tập.
export function session(c, date) {
  if (!isDay(c, date)) return null;
  const map = layout(c), d = map[dow(date)]; if (!d) return null;
  const { cfg } = c, M = clamp(cfg.minutes || 45, ...LIMIT.min), week = weekOf(c, date), ahead = c.t ? Math.max(0, Math.round(diffDays(weekStart(c.t), weekStart(date)) / 7)) : 0, w = c.weeks + ahead, { back, tired } = shape(c, date), notes = [];
  if (d.kind === "light") {
    const m = Math.min(M, 30), walk = m - 8, blocks = [{ id: "warm", name: "Khởi động", min: 3, items: warmup(3, c) }, { id: "cardio", name: "Đi bộ nhẹ", min: walk, ...cardio("walk", walk, c, 0, false) }, { id: "cool", name: "Giãn cơ", ...cooldown(5, c, []) }];
    blocks[1].segs = [{ t: "Đi thong thả, nói chuyện được thoải mái", s: walk * 60, id: "walk" }]; return { date, kind: "light", code: "", name: NAME.light, blocks, min: sum(blocks, (b) => b.min), notes: ["Bạn có tình trạng cần hỏi bác sĩ trước khi tập mạnh, nên app chỉ xếp đi bộ nhẹ và giãn cơ."] };
  }
  const nS = Object.values(map).filter((x) => STRENGTH.includes(x.kind)).length, str = STRENGTH.includes(d.kind), skipped = Object.entries(map).filter(([k, x]) => STRENGTH.includes(x.kind) && +k < dow(cfg.from || date)).length, code = d.kind === "full" ? "ABC"[Math.max(0, week * nS + d.i - skipped) % 3] : d.kind === "cardio" ? "" : String(d.i + 1);
  const warm = pick4(M, [3, 5, 6, 8]), cool = pick4(M, [2, 4, 6, 10]), room = M - warm - cool, lv = c.level;
  // Phần tim mạch của buổi: chia mục tiêu tuần cho các ngày, ngày tim mạch gánh nhiều hơn ngày tập sức mạnh.
  const W = sum(Object.values(map), (x) => (x.kind === "cardio" ? 2.5 : 1)), goal = weekCardio(c, w) * (tired ? 0.7 : 1) * (back ? 0.7 : 1);
  const can = (cfg.cardio?.length ? cfg.cardio : ["walk"]).filter((m) => ["home", "walk", "bike"].includes(m) || fits(EX[m], c)), list = can.length ? can : ["walk"], nth = str ? Object.keys(map).filter((k) => STRENGTH.includes(map[k].kind)).indexOf(String(dow(date))) : d.i, mode = list[(week + nth) % list.length];
  // Đi bộ và đạp xe nhẹ cho khớp nên được dài hơn chạy, nhảy dây và bài tại chỗ.
  const cap = Math.min(lv === 1 ? 60 : 75, (lv === 1 ? (["walk", "bike"].includes(mode) ? 40 : 30) : 45) + 5 * w);
  const share = Math.min((goal * (str ? 1 : 2.5)) / W, cap); let run = Math.round(Math.min(share, room * (str ? (c.goal === "muscle" ? 0.25 : 0.4) : 0.8))); if (str && c.goal === "muscle" && run < 5) run = 0; else run = Math.max(5, run);
  const top = (str ? [40, 50, 60][lv - 1] : clamp(room * 0.35, 6, 12)) * 60, have = Math.min(top, (room - run) * 60);
  const base = back ? 2 : Math.max(2, (lv === 1 ? (w < 2 ? 2 : 3) : 3) - (tired ? 1 : 0)), order = PLAN[d.kind][d.kind === "full" ? "ABC".indexOf(code) : d.kind === "cardio" ? (week + d.i) % 3 : d.i % 2], rest = c.goal === "muscle" ? 90 : 60;
  // Tuần có ngày tim mạch và bụng thì ngày tập cơ chỉ cần một bài bụng, để bụng không phải tập quá nhiều hiệp.
  const nC = Object.values(map).filter((x) => x.kind === "cardio").length, most4 = str ? (nC ? 1 : 2) : 3, coreSets = lv === 1 || (!str && nC > 2) ? 2 : 3;
  const fill = (most) => {
    const used = new Set(), xs = []; let left = have;
    for (const raw of order) {
      const core = raw[0] === "#"; if (core && xs.filter((i) => i.core).length >= most4) continue; const slot = raw.replace("#", ""), s = choose(slot, c, used); if (!s) continue;
      const x = EX[s.id], small = SMALL.includes(slot), n = clamp((core ? Math.min(base, coreSets) : small ? 2 : base) + (s.more && !back && !tired ? 1 : 0), 2, 4), it = { id: s.id, slot, core, goal: back ? Math.max(Math.min(range(x, c)[0], s.goal), put(x, c, s.goal * 0.8)) : s.goal, sets: Math.min(most, n), kg: s.kg ?? null, rest: core ? 45 : small ? 60 : rest, why: back ? "Nghỉ lâu ngày: bắt đầu lại nhẹ hơn" : s.why };
      const t = timeOf(it); if (t > left) continue; left -= t; used.add(s.id); xs.push(it);
    }
    return xs;
  };
  let xs = fill(4); for (const most of [3, 2]) if (xs.length < (str ? 4 : 2)) { const ys = fill(most); if (ys.length > xs.length) xs = ys; }
  const main = xs.filter((i) => !i.core), core = xs.filter((i) => i.core), T = (l) => Math.round(sum(l, timeOf) / 60), tM = T(main), blocks = [{ id: "warm", name: "Khởi động", min: warm, items: warmup(warm, c) }];
  if (main.length) blocks.push({ id: "main", name: "Sức mạnh", min: tM, items: main }); if (core.length) blocks.push({ id: "core", name: "Bụng và thân giữa", min: T(xs) - tM, items: core });
  // Còn dư giờ mà phần tim mạch chưa đủ mức của tuần thì thêm vào.
  if (run) { run += Math.max(0, Math.min(Math.floor(share) - run, room - run - sum(blocks.slice(1), (b) => b.min))); blocks.push({ id: "cardio", name: "Tim mạch", ...cardio(mode, run, c, w, !str && d.i === 0 && (lv > 1 || w >= 3)) }); }
  const end = cooldown(cool, c, xs.map((i) => i.id)); if (end.items.length) blocks.push({ id: "cool", name: "Giãn cơ", ...end });
  const min = sum(blocks, (b) => b.min);
  if (back) notes.push("Bạn nghỉ từ 14 ngày trở lên: buổi này còn 2 hiệp và số lần ít hơn."); if (tired) notes.push("Hai buổi gần nhất đều quá sức: buổi này giảm bớt hiệp và phút tim mạch.");
  return { date, kind: d.kind, code, name: [NAME[d.kind], code].filter(Boolean).join(" "), blocks, min, notes };
}

// Lý do chung của cả lịch, để sinh viên biết vì sao được xếp như vậy.
export function reasons(c) {
  const out = [], b = c.b, map = layout(c), n = Object.values(map), str = n.filter((x) => STRENGTH.includes(x.kind)).length, ds = Object.keys(map).map(Number);
  if (c.gate === "light") return ["Bạn có tình trạng cần hỏi bác sĩ trước khi tập mạnh. Khi bác sĩ đồng ý, vào Sửa thông số và tích ô xác nhận để app xếp đủ bài."];
  if (c.thin) out.push(`BMI ${num(b.bmi)} đang thiếu cân, nên app không xếp theo hướng giảm mỡ mà chuyển sang Khỏe và dẻo dai. Nếu sụt cân không rõ lý do thì nên đi khám.`);
  if (c.goal === "fat") out.push("Không bài tập nào làm mất mỡ riêng ở bụng. Bài bụng giúp cơ bụng chắc; mỡ bụng giảm khi mỡ toàn thân giảm, nên buổi nào cũng có thêm tim mạch.");
  if (c.goal === "fat" && b.id && b.bmi >= 23) out.push("Chỉ tập thì cân giảm chậm: phần lớn số cân giảm được đến từ ăn uống, còn tập đều giúp giữ cơ và giữ mức đã giảm. App không tính calo.");
  if (str) out.push(`${str} buổi tập cơ mỗi tuần${str > 1 ? (n.some((x) => x.kind === "full") ? ", cách nhau để cơ hồi, đổi bài luân phiên A, B, C" : ", tách thân trên và thân dưới để cơ kịp hồi") : ". Nên thêm một ngày nữa để mỗi nhóm cơ được tập 2 lần"}. Mỗi hiệp dừng khi còn làm thêm được 2 đến 3 lần.`);
  const a = c.t > c.cfg.from ? c.t : c.cfg.from, near = Array.from({ length: 7 }, (_, i) => session(c, addDays(a, i))).filter(Boolean), ms = near.map((s) => s.min), big = Math.max(...ms), low = Math.min(...ms), run = sum(near, (s) => s.blocks.find((b) => b.id === "cardio")?.min);
  if (c.cfg.minutes - big >= 15) out.push(`Bạn có ${c.cfg.minutes} phút mỗi buổi, 7 ngày tới app xếp ${low === big ? big : `${low} đến ${big}`} phút. Tập đều thì app tăng dần mỗi tuần, để gân và khớp kịp quen. Còn sức thì đi bộ nhẹ thêm.`);
  out.push(run >= 150 ? `Tim mạch 7 ngày tới là ${run} phút, trong mức WHO khuyên: 150 đến 300 phút mỗi tuần.` : `Tim mạch 7 ngày tới là ${run} phút. WHO khuyên 150 đến 300 phút mỗi tuần, nên đi bộ nhanh thêm vào ngày nghỉ.`);
  if (c.soft) out.push(`Chọn bài không bật nhảy, không chạy vì ${c.why.join(", ")}.${(c.cfg.cardio || []).some((m) => ["jog", "rope"].includes(m)) ? " Chạy bộ, nhảy dây bạn chọn sẽ được xếp khi hết các điều này." : ""}`);
  if (c.avoid.size) out.push("Đã bỏ các bài dồn lực vào khớp bạn báo đau. Đau kéo dài thì nên đi khám.");
  if (!["gym", "db", "band", "bar"].some((g) => c.gear.has(g))) out.push("Chưa có dụng cụ để kéo nên lưng chỉ được tập nhẹ. Khi có dây kháng lực, tạ hoặc xà, thêm vào Sửa thông số để app đổi bài.");
  if (ds.length === 2 && Math.min(...gaps(ds)) < 2) out.push("Hai ngày tập liền nhau. Cách nhau ít nhất một ngày thì cơ hồi tốt hơn.");
  if (b.id === "ok" && c.goal === "fat") out.push("Cân nặng của bạn đang ở mức bình thường. Giữ cơ và tập đều quan trọng hơn giảm số cân.");
  if ((c.level === 1 && c.weeks >= 12) || (c.level === 2 && c.weeks >= 40)) out.push(`Bạn đã tập đều ${c.weeks} tuần. Vào Sửa thông số, nâng trình độ để app mở thêm bài khó hơn.`);
  if (c.age < 18) out.push("Dưới 18 tuổi, WHO khuyên vận động trung bình 60 phút mỗi ngày.");
  return out;
}
// Mức lần tới của các bài vừa tập, để cho thấy sẽ đổi gì.
export function nextOf(items, c) {
  return items.filter((i) => i.sets?.length && i.slot && LADDER[i.slot]).map((i) => { const tr = TRACK.find((t) => LADDER[i.slot][t]?.includes(i.id)), ids = tr && !c.cfg.swap?.[i.slot] ? LADDER[i.slot][tr].filter((id) => fits(EX[id], c)) : [i.id], s = step(i.slot, tr, ids.includes(i.id) ? ids : [i.id], c); return { from: i.id, was: i.goal, wasKg: i.kg ?? null, ...s }; });
}
// Lịch tuần: các ngày tập của tuần chứa date.
export const weekPlan = (c, date) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(date), i)).map((d) => session(c, d)).filter(Boolean);
