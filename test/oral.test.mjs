// Lõi mục Vấn đáp: dọn câu hỏi và kết quả chấm của AI, lệnh nói, diễn biến một buổi hỏi, tổng kết.
import test from "node:test"; import assert from "node:assert/strict";
import { itemsIn, markIn, pickTopics, command, begin, heard, marked, hint, skip, giveUp, reveal, selfMark, undo, unsaid, said, linesOf, summary, byTopic, compact, again, finish, MAX } from "../app/js/logic/oral.js";
const IT = (i, o = {}) => ({ id: "q" + i, q: `Câu hỏi ${i} là gì?`, key: [`ý ${i}a`, `ý ${i}b`], ans: `Đáp án ${i}`, hint: `Gợi ý ${i}`, topicId: "t" + (i % 2), src: null, ...o });
const W = (n = 2, o = {}) => begin({ id: "w1", title: "Ma trận", lang: "vi", level: 2, courseId: "c1", ...o }, Array.from({ length: n }, (_, i) => IT(i + 1)), 1000);
const kinds = (w) => w.log.map((x) => x.k).join(" "), R = (o) => ({ act: "mark", hit: [], say: "Nhận xét.", follow: "", wrong: "", fix: "", ...o });

test("Câu hỏi của AI: bỏ số thứ tự, bỏ câu thiếu ý chấm và câu trùng, không quá số câu cần", () => {
  const v = { items: [{ q: "Câu 1: Hạng của ma trận là gì?", key: ["số hàng độc lập tuyến tính tối đa"], ans: "Là số hàng độc lập tối đa", s: "D1:2", t: 2 }, { q: "1. Hạng của ma trận là gì?", key: ["x"] }, { q: "Thiếu ý chấm?", key: [] }, { q: "", key: ["y"] }, { q: "Khi nào định thức bằng 0?", key: "hàng tỉ lệ", hint: "Nhìn hai hàng" }, { q: "Question 3: Why?", key: ["a", "b", "c", "d", "e"] }] };
  const x = itemsIn(v, 5); assert.deepEqual(x.map((i) => i.q), ["Hạng của ma trận là gì?", "Khi nào định thức bằng 0?", "Why?"]); assert.deepEqual([x[0].t, x[0].s, x[1].key, x[2].key.length], [2, "D1:2", ["hàng tỉ lệ"], 4]); assert.equal(x[1].ans, "hàng tỉ lệ"); assert.equal(itemsIn(v, 1).length, 1); assert.deepEqual(itemsIn(null, 3), []); assert.deepEqual(itemsIn("x", 3), []);
  assert.ok(itemsIn([{ q: "a".repeat(900), key: ["b".repeat(900)], ans: "c".repeat(3000) }], 1).every((i) => i.q.length <= 400 && i.key[0].length <= 200 && i.ans.length <= 700));
});
test("Kết quả chấm của AI: chỉ nhận ý có thật, thiếu dữ liệu thì báo chưa chấm được", () => {
  const it = IT(1); assert.deepEqual(markIn({ hit: [1, "2", 2, 7, 0, null], say: "Tốt" }, it).hit, [1, 2]); assert.equal(markIn({ act: "lạ", hit: [1], say: "x" }, it).act, "mark"); assert.equal(markIn({ hit: [], say: "x", wrong: "Không có." }, it).wrong, ""); assert.equal(markIn({ hit: [], say: "x", wrong: "nhầm dấu" }, it).wrong, "nhầm dấu");
  for (const v of [null, "chữ", [], {}, { say: "chỉ có lời" }, { act: "mark", hit: "abc" }]) assert.equal(markIn(v, it), null); assert.equal(markIn({ act: "hint", say: "Nghĩ tới hàng." }, it).act, "hint"); assert.equal(markIn({ act: "ask", say: "" }, it), null); assert.equal(markIn({ act: "skip" }, it).act, "skip"); assert.deepEqual(markIn({ hit: "1, 2", say: "x" }, it).hit, [1, 2]); assert.deepEqual(markIn([{ hit: [1], say: "x" }], it).hit, [1]);
});
test("Lệnh nói: nhận câu ngắn, không nhầm câu trả lời thật", () => {
  const yes = { repeat: ["Đọc lại", "nhắc lại câu hỏi đi", "Hỏi lại giúp em.", "đọc lại câu hỏi", "Repeat the question, please", "say that again"], skip: ["Bỏ qua", "bỏ qua câu này", "Câu khác đi", "sang câu tiếp theo", "skip", "next question"], hint: ["Gợi ý", "cho em xin gợi ý", "gợi ý đi", "give me a hint"], giveup: ["Không biết", "em không biết", "Em chịu", "em quên rồi ạ", "I don't know"], stop: ["Dừng lại", "kết thúc", "nghỉ thôi", "stop"] };
  for (const [k, xs] of Object.entries(yes)) for (const x of xs) assert.equal(command(x), k, x);
  for (const x of ["Bỏ qua ma sát thì lực kéo bằng trọng lực", "Không biết trước phương sai thì dùng phân phối t", "Dừng lại khi gradient bằng không", "Gợi ý là hai hàng tỉ lệ nên định thức bằng 0", "Kết thúc quá trình đẳng nhiệt", "câu khác biệt là", "", "   ", "I don't know the exact date but it was in 1945"]) assert.equal(command(x), null, x);
});
test("Đúng đủ ý: khen rồi sang câu kế, giọng đọc cả nhận xét và câu mới", () => {
  let w = W(); assert.equal(kinds(w), "q"); assert.deepEqual(unsaid(w).map((x) => x.t), ["Câu hỏi 1 là gì?"]); w = said(w); assert.deepEqual(unsaid(w), []);
  w = heard(w, "  ý một và ý hai ", "voice", 3000); assert.equal(w.mode, "mark"); assert.equal(w.log.at(-1).t, "ý một và ý hai"); assert.equal(heard(w, "x", "text", 3000), w); // đang chấm thì không nhận thêm
  w = marked(w, R({ hit: [1, 2], say: "Đúng rồi." }), 5000); assert.equal(w.i, 1); assert.equal(w.mode, "ask"); assert.equal(w.got[0].v, "ok"); assert.equal(kinds(w), "q me say q"); assert.deepEqual(unsaid(w).map((x) => x.k), ["say", "q"]); assert.deepEqual(linesOf(unsaid(w), w), [{ text: "Đúng rồi.", lang: "vi" }, { text: "Câu 2. Câu hỏi 2 là gì?", lang: "vi" }]);
});
test("Thiếu ý: hỏi xoáy một lần, cộng ý của cả hai lần; hết lượt thì cho xem đáp án", () => {
  let w = marked(heard(W(), "ý một", "voice", 1), R({ hit: [1], follow: "Còn điều kiện nào nữa?" }), 2); assert.equal(w.i, 0); assert.equal(w.follow, "Còn điều kiện nào nữa?"); assert.equal(kinds(w), "q me say follow"); assert.equal(w.got[0].v, undefined);
  const a = marked(heard(w, "ý hai", "voice", 3), R({ hit: [2] }), 4); assert.equal(a.got[0].v, "ok"); assert.deepEqual(a.got[0].hit, [1, 2]); assert.equal(a.follow, ""); assert.equal(a.got[0].a.length, 2);
  const b = marked(heard(w, "không rõ", "text", 3), R({ hit: [], follow: "Hỏi nữa?" }), 4); assert.equal(b.got[0].v, "near"); assert.equal(kinds(b), "q me say follow me say ans q"); assert.ok(!unsaid(b).some((x) => x.k === "ans"), "đáp án hiện trên màn hình, lời nhận xét đã nói ý thiếu"); assert.equal(MAX.tries, 2);
  const c = marked(heard(W(), "sai", "text", 1), R({ hit: [] }), 2); assert.equal(c.got[0].v, "no"); assert.equal(c.i, 1); // không có câu hỏi xoáy thì chốt luôn
  const d = marked(heard(W(), "đủ nhưng lẫn ý sai", "text", 1), R({ hit: [1, 2], wrong: "Nói nhầm dấu" }), 2); assert.equal(d.got[0].v, "near"); assert.equal(d.got[0].wrong, "Nói nhầm dấu");
});
test("Xin gợi ý, hỏi lại, bỏ qua, không biết", () => {
  let w = hint(W(), 1); assert.equal(w.log.at(-1).t, "Gợi ý 1"); assert.equal(w.got[0].hint, true); assert.equal(w.mode, "ask"); w = hint(W(1, {}), 1); assert.ok(hint(begin({ id: "x", lang: "vi" }, [IT(1, { hint: "" })], 0), 1).log.at(-1).t.length > 5);
  w = marked(heard(W(), "gợi ý cho em với", "voice", 1), R({ act: "hint", say: "Nghĩ tới hàng." }), 2); assert.equal(w.got[0].n || 0, 0); assert.equal(w.i, 0); assert.equal(w.mode, "ask");
  w = marked(heard(W(), "độc lập là sao ạ", "voice", 1), R({ act: "ask", say: "Là không suy ra được từ nhau." }), 2); assert.equal(w.got[0].n || 0, 0); assert.equal(w.log.at(-1).k, "say");
  w = skip(W(), 1); assert.equal(w.got[0].v, "skip"); assert.equal(w.i, 1); assert.equal(kinds(w), "q say q"); w = marked(heard(W(), "cho qua đi", "voice", 1), R({ act: "skip" }), 2); assert.equal(w.got[0].v, "skip");
  w = giveUp(W(), 1); assert.equal(w.got[0].v, "no"); assert.equal(kinds(w), "q ans q"); assert.equal(unsaid(w).map((x) => x.k).join(" "), "q ans q"); assert.match(linesOf(unsaid(said(W())), w).concat(linesOf(w.log.slice(1, 2), w))[0].text, /^Đáp án: Đáp án 1/);
});
test("Máy nghe nhầm: lấy lại lượt vừa rồi", () => {
  const a = W(), b = marked(heard(a, "nghe nhầm", "voice", 1), R({ hit: [] }), 2); assert.equal(b.i, 1); const c = undo(b, 3); assert.equal(c.i, 0); assert.equal(c.got[0]?.v, undefined); assert.equal(kinds(c), "q"); assert.equal(c.mode, "ask"); assert.equal(undo(c, 4), c); assert.deepEqual(unsaid(c), []);
  const d = marked(heard(a, "một", "voice", 1), R({ hit: [1], follow: "Còn gì?" }), 2), e = undo(marked(heard(d, "x", "voice", 3), R({ hit: [] }), 4), 5); assert.equal(e.follow, "Còn gì?"); assert.deepEqual(e.got[0].hit, [1]); assert.equal(kinds(e), "q me say follow");
  const f = undo(marked(heard(W(1), "x", "voice", 1), R({ hit: [1, 2] }), 2), 3); assert.equal(f.mode, "ask"); assert.equal(f.i, 0);
});
test("Tự chấm khi không có AI: hiện đáp án trước, chấm sau", () => {
  let w = reveal(heard(W(2, { self: true }), "em nghĩ là", "voice", 1), 2); assert.equal(w.mode, "self"); assert.equal(w.log.at(-1).k, "ans"); assert.equal(w.i, 0); w = selfMark(w, "near", 3); assert.equal(w.got[0].v, "near"); assert.equal(w.got[0].self, true); assert.equal(w.i, 1); assert.equal(w.mode, "ask"); assert.equal(selfMark(w, "ok", 4), w);
  w = selfMark(reveal(w, 5), "ok", 6); assert.equal(w.mode, "done"); assert.equal(summary(w).ok, 1);
});
test("Hết câu: tổng kết đúng số, câu bỏ qua không tính vào mức hiểu", () => {
  let w = W(4); w = marked(heard(w, "a", "voice", 60000), R({ hit: [1, 2] }), 61000); w = marked(heard(w, "b", "voice", 90000), R({ hit: [1] }), 91000); w = giveUp(w, 95000); w = skip(w, 99000); assert.equal(w.mode, "done"); assert.equal(w.log.at(-1).k, "end"); assert.match(w.log.at(-1).t, /4 câu/);
  const s = summary(w); assert.deepEqual([s.n, s.ok, s.near, s.no, s.skip], [4, 1, 1, 1, 1]); assert.equal(s.min, 2); assert.deepEqual([...byTopic(w)], [["t1", { ok: 1, total: 2 }], ["t0", { ok: 0, total: 1 }]]); assert.equal(again(w).length, 3); assert.ok(again(w).every((x) => x.q && x.key.length && x.id));
  const c = compact(w); assert.equal(c.items.length, 4); assert.deepEqual(c.items[0].a, ["a"]); assert.ok(JSON.stringify(c).length < 4000); assert.ok(!("log" in c));
});
test("Dừng sớm: chỉ tính câu đã trả lời; chưa trả lời câu nào thì không có gì để lưu", () => {
  assert.equal(finish(W(5), 9).mode, "done"); assert.equal(summary(finish(W(5), 9)).n, 0); assert.equal(compact(finish(W(5), 9)).items.length, 0);
  const w = finish(marked(heard(W(5), "a", "voice", 1), R({ hit: [1], follow: "Còn?" }), 2), 3); assert.equal(summary(w).n, 1); assert.equal(w.got[0].v, "near"); // đang hỏi xoáy thì chốt theo ý đã nói
});
test("Giờ hỏi: quãng bỏ máy lâu không tính; ít nhất 1 phút", () => { let w = heard(W(1), "a", "voice", 1000 + 3600000); w = marked(w, R({ hit: [1, 2] }), 1000 + 3600000 + 30000); assert.ok(summary(w).min <= 6, summary(w).min); assert.equal(summary(marked(heard(W(1), "a", "voice", 1100), R({ hit: [1, 2] }), 1200)).min, 1); });
test("Hỏi bằng tiếng Anh: câu hỏi đọc giọng Anh, nhận xét tiếng Việt, câu sửa đọc giọng Anh", () => {
  let w = begin({ id: "e", title: "Job interview", lang: "en" }, [IT(1, { q: "Why do you want this job?" }), IT(2, { q: "What is your strength?" })], 0); assert.deepEqual(linesOf(unsaid(w), w), [{ text: "Question 1. Why do you want this job?", lang: "en" }]);
  w = marked(heard(said(w), "I want it because I like", "voice", 1), R({ hit: [1, 2], say: "Ý ổn, câu còn cụt.", fix: "I want this job because I enjoy solving problems." }), 2); assert.deepEqual(linesOf(unsaid(w), w).map((x) => x.lang), ["vi", "en", "en"]); assert.equal(w.got[0].fix, "I want this job because I enjoy solving problems.");
});
test("Chọn chủ đề để hỏi: phần đã học và hay sai trước, chưa học gì thì lấy từ đầu", () => {
  const H = [{ no: 1, topics: ["a", "b", "c"].map((id) => ({ id, title: id })) }, { no: 2, topics: ["d", "e"].map((id) => ({ id, title: id })) }], ids = (p, n) => pickTopics(H, { t: p }, n, () => 0).map((x) => x.id);
  assert.deepEqual(ids({}, 2), ["a", "b"]); assert.deepEqual(ids({ d: { st: 2, m: 90 }, e: { st: 1, m: 20, bad: 3 } }, 2), ["e", "d"]); assert.equal(ids({ d: { st: 2, m: 90 } }, 3).length, 3); assert.equal(ids({ d: { st: 2, m: 90 } }, 3)[0], "d"); assert.deepEqual(pickTopics([], null, 3), []); assert.equal(pickTopics(H, null, 9).length, 5);
});
test("Mọi chuỗi thao tác đều giữ buổi hỏi hợp lệ", () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, acts = [(w, t) => heard(w, "trả lời", "voice", t), (w, t) => marked(w, R({ hit: [1, 2].filter(() => rnd() < 0.5), follow: rnd() < 0.5 ? "Còn gì nữa?" : "", act: ["mark", "mark", "hint", "ask", "skip"][Math.floor(rnd() * 5)] }), t), (w, t) => hint(w, t), (w, t) => skip(w, t), (w, t) => giveUp(w, t), (w, t) => undo(w, t), (w, t) => reveal(w, t), (w, t) => selfMark(w, ["ok", "near", "no"][Math.floor(rnd() * 3)], t), (w) => said(w)];
  for (let r = 0; r < 300; r++) { let w = W(1 + Math.floor(rnd() * 5)), t = 1000; for (let k = 0; k < 40; k++) { t += Math.floor(rnd() * 20000); w = acts[Math.floor(rnd() * acts.length)](w, t); assert.ok(["ask", "mark", "self", "done"].includes(w.mode)); assert.ok(w.i >= 0 && w.i <= w.items.length); assert.equal(w.mode === "done", w.i === w.items.length); assert.ok(w.said <= w.log.length); for (let i = 0; i < w.i; i++) assert.ok(w.got[i]?.v, "câu đã qua phải có kết quả"); const s = summary(w); assert.equal(s.n, s.ok + s.near + s.no + s.skip); assert.deepEqual(JSON.parse(JSON.stringify(w)), w); } }
});
test("AI viết hit theo nhiều kiểu vẫn hiểu đúng; không có lời nhận xét thì tự nói kết quả", () => {
  const it = IT(1); assert.deepEqual(markIn({ hit: ["(1)", "ý 2"], say: "x" }, it).hit, [1, 2]); assert.deepEqual(markIn({ hit: [true, false], say: "x" }, it).hit, [1]); assert.deepEqual(markIn({ hit: [false, false], say: "x" }, it).hit, []); assert.deepEqual(markIn({ hit: "1 và 2", say: "x" }, it).hit, [1, 2]);
  const s = (hit) => marked(heard(W(), "a", "voice", 1), R({ hit, say: "" }), 2).log.find((x) => x.k === "say").t; assert.deepEqual([s([1, 2]), s([1]), s([])], ["Đúng rồi.", "Đúng một phần.", "Chưa đúng."]);
});
test("Bản lưu giữ lời gợi ý riêng với việc đã xem gợi ý, và không còn biến đếm tạm", () => {
  const c = compact(giveUp(hint(W(1), 1), 2)); assert.equal(c.items[0].hint, "Gợi ý 1"); assert.equal(c.items[0].hinted, true); assert.ok(!("n" in c.items[0])); assert.equal(compact(giveUp(W(1), 2)).items[0].hinted, undefined);
});
