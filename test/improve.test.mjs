// Nhận xét học cải thiện: có cần không, môn nào trước, GPA lên bao nhiêu.
import test from "node:test";
import assert from "node:assert/strict";
import * as I from "../app/js/logic/improve.js";
import * as G from "../app/js/logic/gpa.js";

const BK = G.PRESETS.hcmut, BO = G.PRESETS.bgd08;
let n = 0;
const C = (name, credits, final, x) => ({ id: "c" + ++n, name, credits, final, comps: [], semesterId: "a", createdAt: n, ...x });
const cum = (cs, base, sc = BK) => G.cumulative(cs, sc, base, { a: 0, b: 1, c: 2 });
const run = (cs, o, base, sc = BK) => I.improve(cum(cs, base, sc), sc, o);
const names = (xs) => xs.map((x) => x.c.name);

test("Các mức điểm đáng nhắm tới, theo từng quy chế", () => {
  assert.deepEqual(I.levels(BK).map((b) => [b.letter, b.gp, b.min]), [["B", 3, 7], ["B+", 3.5, 8], ["A", 4, 8.5]]); assert.deepEqual(I.levels(BO).map((b) => b.letter), ["B", "A"]);
  assert.equal(I.usual(BK).letter, "B+"); assert.equal(I.usual(BO).letter, "B"); assert.equal(I.levels({ bands: [{ min: 5, letter: "Đạt", gp: 2 }, { min: 0, letter: "F", gp: 0 }] }).at(-1).letter, "Đạt");
});

test("Môn rớt sẽ được thay bằng lần học lại, nên không nằm trong phần đã xong", () => {
  const s = I.settled(cum([C("Rớt", 4, 2)], { credits: 46, gpa4: 3 })); assert.equal(s.credits, 46); assert.equal(s.gpa, 3);
  // Còn 86 tín chỉ của ngành 132 tín chỉ: cần (3,2 × 132 − 138) / 86, không phải tính trên 136 tín chỉ.
  assert.equal(G.roundTo(run([C("Rớt", 4, 2)], { target: 3.2, total: 132 }, { credits: 46, gpa4: 3 }).need.gpa, 3), 3.307);
});

test("Giữ mức hiện tại là đủ thì chưa cần cải thiện", () => {
  const r = run([C("Giải tích 1", 4, 5.1)], { target: 3.2, total: 130 }, { credits: 56, gpa4: 3.5 }); assert.equal(r.state, "keep"); assert.equal(r.picks.length, 0); assert.match(I.verdict(r).head, /^Chưa cần học cải thiện/);
  assert.equal(run([C("X", 3, 9)], { target: 3.2, total: 130 }, { credits: 117, gpa4: 3.9 }).state, "safe");
});

test("Phần còn lại nhỉnh hơn mức hiện tại không quá 0,3 thì chưa cần ngay", () => {
  const r = run([], { target: 3.2, total: 130 }, { credits: 60, gpa4: 3.05 }); assert.equal(r.state, "none"); // chưa có môn nào để xét
  const q = run([C("X", 3, 7)], { target: 3.2, total: 130 }, { credits: 57, gpa4: 3.05 }); assert.equal(q.state, "reach"); assert.ok(q.need.gpa > q.done.gpa && q.need.gpa <= q.done.gpa + I.REACH); assert.match(I.verdict(q).body, /nhỉnh hơn/);
});

test("Cần cao hơn hẳn mức hiện tại: chọn ít môn nhất, môn điểm thấp trước", () => {
  const cs = [C("Vật lý 1", 3, 6.6), C("Giải tích 1", 4, 5.1), C("Triết học", 3, 5.6), C("Anh văn", 2, 9)], r = run(cs, { target: 3.2, total: 130 }, { credits: 50, gpa4: 3.12 });
  assert.equal(r.state, "should"); assert.deepEqual(names(r.rows), ["Giải tích 1", "Triết học", "Vật lý 1"]); assert.deepEqual(names(r.picks), ["Giải tích 1", "Triết học"]); assert.ok(r.then.ok); assert.ok(!r.short);
  const v = I.verdict(r); assert.equal(v.head, "Nên học cải thiện 2 môn."); assert.match(v.body, /Giải tích 1 và Triết học/); assert.match(v.body, /lên B\+/);
});

test("Môn chọn sau đủ sức thay cho môn nhỏ chọn trước thì bỏ môn nhỏ", () => {
  const cs = [C("Nhỏ", 1, 4.2), C("Lớn", 4, 5.1)], o = { target: 3.2, total: 130 }, base = { credits: 55, gpa4: 3.15 }, r = run(cs, o, base); assert.equal(r.state, "should"); assert.deepEqual(names(r.picks), ["Lớn"]);
});

test("Không cải thiện thì không thể đạt mục tiêu", () => {
  const r = run([C("A", 4, 5.1), C("B", 4, 5.2), C("D", 4, 5.6)], { target: 3.2, total: 130 }, { credits: 105, gpa4: 3.1 }); assert.equal(r.state, "must"); assert.match(I.verdict(r).head, /không đạt được 3,20/); assert.ok(r.need.best < 3.2);
  const s = run([C("A", 2, 5.1)], { target: 3.8, total: 130 }, { credits: 120, gpa4: 2.6 }); assert.equal(s.state, "must"); assert.ok(s.short); 
  // 120 tín chỉ cũ chỉ có GPA chung: phải nói là chưa xét, không được bảo hết cách.
  assert.match(I.verdict(s).body, /App chưa xét 120 tín chỉ học trước khi dùng app/); assert.doesNotMatch(I.verdict(s).body, /hạ mục tiêu/);
  const u = run([C("A", 6, 7), C("B", 6, 7), C("D", 6, 8.6)], { target: 3.8, total: 18 }); assert.equal(u.state, "end"); assert.ok(u.short); assert.match(I.verdict(u).body, /Nhắm mức A hoặc hạ mục tiêu/); assert.ok(!run([C("A", 6, 7), C("B", 6, 7), C("D", 6, 8.6)], { target: 3.8, total: 18, level: I.levels(BK).at(-1) }).short);
});

test("Môn rớt đứng đầu và là học lại, không phải cải thiện; môn đang học lại thì không gợi ý nữa", () => {
  const cs = [C("Rớt", 3, 2), C("Yếu", 3, 4.5), C("Đang học lại", 3, 4.5), C("Đang học lại", 3, null, { semesterId: "b" })], r = run(cs, { target: 3.6, total: 60 }, { credits: 40, gpa4: 3 });
  assert.equal(names(r.rows)[0], "Rớt"); assert.deepEqual(names(r.fail), ["Rớt"]); assert.ok(!names(r.picks).includes("Rớt")); assert.ok(!names(r.picks).includes("Đang học lại")); assert.equal(r.rows.find((x) => x.c.name === "Đang học lại").again, true);
});

test("Đang học lại một môn thì tính luôn môn đó trước khi gợi ý thêm", () => {
  const cs = (n) => [C("Toán", 4, 5.2), C("Lý", 4, 5.8), C("Hóa", 4, 7), C("Toán", 4, null, { semesterId: "b" })].slice(0, n), old = { credits: 40, gpa4: 3.3 };
  // Không học lại: 30 tín chỉ còn lại cần (3,2 × 82 − 158) / 30 = 3,48. Riêng môn Toán lên B+ là còn 3,21.
  const a = run(cs(4), { target: 3.2, total: 82 }, old); assert.equal(a.state, "going"); assert.deepEqual(names(a.go), ["Toán"]); assert.equal(a.picks.length, 0); assert.ok(!a.short); assert.match(I.verdict(a).head, /Chưa cần học cải thiện thêm môn nào/); assert.match(I.verdict(a).body, /Bạn đang học lại Toán\. Đạt B\+ thì phần còn lại chỉ cần trung bình/);
  const b = run(cs(4), { target: 3.6, total: 130 }, { credits: 40, gpa4: 3.5 }); assert.equal(b.state, "should"); assert.ok(!names(b.picks).includes("Toán")); assert.match(I.verdict(b).body, /Bạn đang học lại Toán, app tính là sẽ đạt B\+\./);
  // Không đang học lại thì vẫn gợi ý chính môn đó.
  assert.deepEqual(names(run(cs(3), { target: 3.2, total: 82 }, old).picks), ["Toán"]); assert.equal(run(cs(4), { target: 3, total: 82 }, old).state, "keep");
  // Chỉ còn môn đang học lại là dưới mức đã chọn, mà vẫn chưa đủ.
  const d = run([C("Toán", 4, 5.2), C("Sử", 4, 9), C("Toán", 4, null, { semesterId: "b" })], { target: 3.9, total: 8 }); assert.ok(d.short); assert.match(I.verdict(d).body, /Bạn đang học lại Toán\. Đạt B\+ thì GPA này mới tới 3,75\. Các môn khác đã từ B\+ trở lên\./);
});

test("Chưa biết tổng tín chỉ của ngành thì nói rõ, và chỉ xét các môn đã có điểm", () => {
  const r = run([C("A", 4, 5.1), C("B", 4, 9)], { target: 3.2 }); assert.equal(r.left, null); assert.equal(r.state, "now"); assert.deepEqual(names(r.picks), ["A"]); assert.match(I.verdict(r).body, /chưa biết tổng số tín chỉ/);
  assert.equal(run([C("A", 4, 9)], { target: 3.2 }).state, "met"); const z = run([C("A", 4, 5.1), C("B", 4, 9)], { target: 3.2, total: 8 }); assert.equal(z.left, 0); assert.equal(z.state, "end"); assert.match(I.verdict(z).body, /Đã đủ tín chỉ/);
});

test("Còn nhiều tín chỉ mà cải thiện chưa đủ: vẫn khuyên cải thiện, không bảo hạ mục tiêu", () => {
  const r = run([C("A", 4, 5.2), C("B", 4, 5.8), C("D", 3, 6.6), C("E", 3, 7.2), C("F", 3, 9)], { target: 3.2, total: 132 }), v = I.verdict(r); assert.equal(r.state, "should"); assert.ok(r.short); assert.equal(v.head, "Nên học cải thiện, và các môn sắp học cũng phải cao hơn."); assert.match(v.body, /vẫn cần trung bình 3,1\d\.$/); assert.doesNotMatch(v.body, /hạ mục tiêu/);
});

test("Phải học lại quá nhiều thì nói rõ là bao nhiêu và có nên không", () => {
  const cs = Array.from({ length: 14 }, (_, i) => C("Môn " + i, 3, 5.6)), v = I.verdict(run(cs, { target: 3, total: 42 })); assert.match(v.head, /phải học cải thiện 10 môn/); assert.match(v.body, /Tổng cộng 30 tín chỉ học lại, bằng khoảng 2 học kỳ\. Cân nhắc hạ mục tiêu\.$/);
  assert.match(I.verdict(run(cs.slice(0, 4), { target: 3, total: 12 })).body, /Tổng cộng 9 tín chỉ học lại, nên chia ra vài học kỳ\.$/); assert.doesNotMatch(I.verdict(run(cs, { total: 42 })).body, /hạ mục tiêu/);
});

test("Rớt quá ngưỡng thì hạng Giỏi bị hạ dù GPA đủ, và nói rõ học cải thiện không gỡ được", () => {
  const A = C("A", 4, 2), A2 = C("A", 4, 8, { semesterId: "b" }), B = C("B", 3, 3), X = C("Khá", 4, 6);
  assert.deepEqual(I.failLoad([A, A2, X], BK, 132), { credits: 4, pct: 400 / 132, over: 5, hit: false }); assert.equal(I.failLoad([A, A2, B, X], BK, 132).hit, true); // 7 tín chỉ là 5,3%
  assert.equal(I.failLoad([A, C("A", 4, 3, { semesterId: "b" })], BK, 132).credits, 4, "một môn rớt hai lần tính một lần"); assert.equal(I.failLoad([A, B], G.PRESETS.bgd56, 132).hit, false, "Thông tư 56/2026 là 10%"); assert.equal(I.failLoad([C("C", 6.6, 2)], BK, 132).hit, false, "đúng 5% chưa phải là vượt");
  assert.equal(I.failLoad([C("Rút", 4, 2, { status: "withdrawn" }), C("Thể dục", 4, 2, { noGpa: true }), X], BK, 132), null); assert.equal(I.failLoad([A], BK, null), null); assert.equal(I.failLoad([A], { ...BK, drop: undefined }, 132), null);
  const go = (cs, target) => { const r = run(cs, { target, total: 132, courses: cs }); return I.lowered(r); };
  assert.equal(go([A, A2, B, X], 3.2), "Bạn đã rớt 7 tín chỉ, bằng 5,3% tín chỉ của ngành. Môn bắt buộc phải học lại quá 5% thì hạng Giỏi bị hạ một mức dù GPA đủ. Học cải thiện không gỡ được điều này."); assert.equal(go([A, A2, B, X], 2.5), ""); assert.equal(go([A, A2, X], 3.2), "");
});

test("Mọi môn đã từ B+: tự chuyển sang mức A; chọn lại B+ thì nói là không giúp thêm", () => {
  const cs = [C("A", 4, 8.1), C("B", 4, 8.2)], r = run(cs, { target: 3.9, total: 8 }); assert.equal(r.lv.letter, "A"); assert.ok(!r.short); assert.match(I.verdict(r).head, /phải học cải thiện 2 môn/);
  const x = run(cs, { target: 3.9, total: 8, level: I.usual(BK) }); assert.equal(I.verdict(x).head, "Các môn trong app đều đã từ B+ trở lên."); assert.match(I.verdict(x).body, /Lên A thì học cải thiện mới giúp thêm/);
});

test("Chưa đặt mục tiêu thì tính theo mốc xếp loại kế tiếp; đã ở mốc cao nhất thì thôi", () => {
  const r = run([C("A", 4, 5.1), C("B", 4, 9)], { total: 130 }); assert.equal(r.goal.own, false); assert.equal(r.goal.label, "Giỏi"); assert.match(I.verdict(r).body, /chưa đặt mục tiêu/); assert.equal(run([C("A", 4, 9)], { total: 130 }).state, "top");
});

test("GPA mới khi chọn môn và mức điểm", () => {
  const cs = [C("A", 4, 5.1), C("B", 4, 7)], c = cum(cs), r = I.improve(c, BK, { target: 3.6, total: 8, level: I.levels(BK).at(-1) }); assert.equal(c.gpa4, 2.25); assert.equal(I.after(c, BK, r.rows, r.lv), 4); assert.equal(I.after(c, BK, [r.rows[0]], r.lv), 3.5); assert.equal(I.after(c, BK, [], r.lv), 2.25);
  // Môn đã cao hơn mức chọn thì không bị kéo xuống.
  assert.equal(I.after(cum([C("A", 4, 9), C("B", 4, 5.1)]), BK, cum([C("A", 4, 9), C("B", 4, 5.1)]).items, I.levels(BK)[0]), 3.5);
});

test("Mọi tình huống ngẫu nhiên: câu chữ đủ số, chọn vừa đủ môn, GPA không giảm", () => {
  let s = 7; const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, R = (a, b) => a + Math.floor(rnd() * (b - a + 1)), seen = {};
  for (let i = 0; i < 6000; i++) {
    const sc = [BK, BO, G.PRESETS.bgd56, { ...BK, retake: "last" }][i % 4], cs = Array.from({ length: R(0, 14) }, (_, j) => C("Môn " + R(1, 12), R(1, 5), R(0, 9) ? R(10, 100) / 10 : null, { noGpa: !R(0, 12), semesterId: R(0, 1) ? "a" : "b", status: R(0, 15) ? "done" : "withdrawn" }));
    const base = R(0, 2) ? null : { credits: R(10, 100), gpa4: R(15, 40) / 10 }, c = cum(cs, base, sc), lv = [null, ...I.levels(sc)][R(0, I.levels(sc).length)], o = { target: R(0, 3) ? R(20, 40) / 10 : null, total: R(0, 3) ? R(30, 150) : null, level: lv }, r = I.improve(c, sc, o), v = I.verdict(r); seen[r.state] = (seen[r.state] || 0) + 1;
    const at = `lượt ${i}: ${r.state}`; for (const t of [v.head, v.body]) { assert.ok(t, at); assert.ok(!/NaN|undefined|null|Infinity|\[object|  | ,|\.\./.test(t), `${at}: ${t}`); }
    assert.ok(I.after(c, sc, r.picks, r.lv) >= (c.gpa4 ?? 0) - 1e-9, at); assert.ok(r.picks.every((x) => x.pass && !x.again && x.gp < r.lv.gp), at);
    if (r.picks.length && !r.short) { assert.ok(r.then.ok, at); const g = (xs) => [...r.go, ...xs].reduce((q, x) => q + (r.lv.gp - x.gp) * x.c.credits, 0); for (const x of r.picks) assert.ok(!r.ask(g(r.picks.filter((y) => y !== x))).ok, `${at}: thừa ${x.c.name}`); }
    if (["keep", "reach", "safe", "met", "top", "none", "going"].includes(r.state)) assert.equal(r.picks.length, 0, at);
    // Đối chiếu bằng cách khác: thêm hẳn lần học lại vào bảng điểm rồi tính lại từ đầu.
    const xs = r.rows.filter((x) => !x.again && x.gp < r.lv.gp && R(0, 1)), n = I.choose(r, c, sc, xs), c2 = cum([...cs, ...xs.map((x) => C(x.c.name, x.c.credits, r.lv.min, { semesterId: "c" }))], base, sc);
    if (xs.length) { assert.equal(n.gpa, c2.gpa4, `${at}: GPA mới`); if (n.rest) { const d = I.settled(c2), l = Math.max(0, r.left - (d.credits - r.done.credits)); assert.equal(n.rest.rest, l, `${at}: tín chỉ còn lại`); if (l) { const q = G.neededGpa(r.goal.min, d.credits, d.gpa, l); assert.equal(n.rest.state, q.state, at); if (q.state === "need") assert.ok(Math.abs(n.rest.gpa - q.gpa) < 1e-9, at); } } }
  }
  assert.ok(["none", "top", "met", "now", "end", "safe", "keep", "reach", "should", "must", "going"].every((k) => seen[k] > 5), JSON.stringify(seen));
});
