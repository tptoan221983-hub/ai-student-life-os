// Bảng điểm dạng bảng tính. Số liệu lấy đúng từ tệp mẫu của sinh viên: 7 kỳ, 40 dòng, tên môn để trống.
import test from "node:test";
import assert from "node:assert/strict";
import * as B from "../app/js/logic/gradebook.js";
import * as G from "../app/js/logic/gpa.js";
import * as T from "../app/js/logic/transcript.js";

// Mẫu quy 9 trở lên thành 4; 8 đến dưới 9 thành 3,5; 7 đến dưới 8 thành 3; 6,5 thành 2,5.
const MAU = { ...G.PRESETS.bgd08, id: "custom", bands: [[9, "A+", 4], [8, "A", 3.5], [7, "B+", 3], [6, "B", 2.5], [5, "C", 2], [4, "D+", 1.5], [3, "D", 1], [0, "F", 0]].map(([min, letter, gp]) => ({ min, letter, gp })) };
const KY = [
  [[4, 8.1, 3.5], [3, 8.3, 3.5], [3, 9.3, 4], [3, 6.5, 2.5], [3, 7.9, 3]],
  [[3, 9, 4], [3, 9.7, 4], [4, 9.3, 4], [3, 9.9, 4], [3, 9, 4]],
  [[3, 8, 3.5], [3, 8.8, 3.5], [4, 8, 3.5], [2, 9.3, 4], [3, 8.8, 3.5], [2, 8.8, 3.5], [2, 8.5, 3.5]],
  [[2, 9, 4], [4, 9, 4], [2, 9.3, 4], [3, 8, 3.5], [3, 9, 4], [3, 9, 4], [3, 7.3, 3]],
  [[2, 9.3, 4], [3, 9.3, 4], [3, 9.3, 4], [3, 8.3, 3.5], [3, 8.5, 3.5], [3, 7.7, 3], [3, 9.3, 4]],
  [[1, 8, 3.5], [3, 8.5, 3.5], [2, 9.3, 4], [3, 9.8, 4], [3, 8.8, 3.5], [3, 9.3, 4], [3, 9.2, 4], [3, 9.5, 4]],
  [[10, 8.7, 3.5]], [], [], [],
];
const sems = KY.map((_, i) => ({ id: "k" + (i + 1), name: `Học kỳ ${(i % 2) + 1}, ${2020 + (i >> 1)}–${2021 + (i >> 1)}`, order: i + 1 }));
const mau = () => { let n = 0; return KY.flatMap((r, i) => r.map(([credits, final]) => ({ id: "m" + ++n, name: `Môn ${n}`, credits, final, comps: [], semesterId: "k" + (i + 1), status: "done", createdAt: n }))); };

test("Số liệu trong mẫu ra đúng 122 tín chỉ, 8,75 và 3,68", () => {
  const g = B.gradebook(sems, mau(), MAU);
  assert.equal(g.total.credits, 122); assert.equal(g.total.g10, 8.75); assert.equal(g.total.g4, 3.68); assert.equal(g.total.missing.length, 0);
  assert.deepEqual(g.blocks.map((b) => b.g10), [8.03, 9.38, 8.53, 8.63, 8.79, 9.14, 8.7, null, null, null]);
  assert.deepEqual(g.blocks.map((b) => b.g4), [3.31, 4, 3.55, 3.78, 3.7, 3.83, 3.5, null, null, null]);
  assert.deepEqual(g.blocks[0].rows.map((x) => x.r.gp), [3.5, 3.5, 4, 2.5, 3]);
});

test("Môn chưa có điểm không bị tính là 0, và được nêu tên", () => {
  const cs = [{ id: "a", name: "A", credits: 3, final: 8, semesterId: "k1", createdAt: 1 }, { id: "b", name: "B", credits: 4, comps: [], semesterId: "k1", createdAt: 2 }], g = B.gradebook(sems.slice(0, 1), cs, MAU);
  assert.equal(g.blocks[0].g10, 8); assert.equal(g.blocks[0].credits, 7); assert.equal(g.blocks[0].scored, 3); assert.deepEqual(g.blocks[0].missing.map((c) => c.name), ["B"]);
  assert.equal(g.total.credits, 7); assert.equal(g.total.scored, 3); assert.equal(g.total.g10, 8);
});

test("Môn học lại chỉ tính một lần ở toàn khóa, nhưng vẫn tính ở kỳ của nó", () => {
  const cs = [{ id: "a", name: "Giải tích", credits: 4, final: 3, semesterId: "k1", createdAt: 1 }, { id: "b", name: "Giải Tích", credits: 4, final: 8, semesterId: "k2", createdAt: 2 }], g = B.gradebook(sems.slice(0, 2), cs, MAU);
  assert.equal(g.total.credits, 4); assert.equal(g.total.g10, 8); assert.equal(g.blocks[0].g10, 3); assert.deepEqual(g.blocks.map((b) => b.rows[0].off), ["again", ""]);
  // Đang học lại mà chưa có điểm: tín chỉ không cộng hai lần.
  const h = B.gradebook(sems.slice(0, 2), [cs[0], { ...cs[1], final: null, comps: [] }], MAU); assert.equal(h.total.credits, 4); assert.equal(h.total.g10, 3); assert.equal(h.total.missing.length, 1);
});

test("Không tính GPA, đã rút, chỉ có điểm chữ, và phần học trước khi dùng app", () => {
  const cs = [{ id: "a", name: "A", credits: 3, final: 8, semesterId: "k1" }, { id: "t", name: "Thể chất", credits: 2, final: 9, noGpa: true, semesterId: "k1" }, { id: "w", name: "W", credits: 3, final: 1, status: "withdrawn", semesterId: "k1" }, { id: "l", name: "L", credits: 3, letter: "A+", comps: [], semesterId: "k1" }], g = B.gradebook(sems.slice(0, 1), cs, MAU, { credits: 30, gpa4: 3 });
  assert.deepEqual(g.blocks[0].rows.map((x) => [x.c.id, x.off]), [["a", ""], ["t", "nogpa"], ["l", ""]]);
  assert.equal(g.blocks[0].g10, 8); assert.equal(g.blocks[0].g4, 3.75); assert.equal(g.total.credits, 36); assert.equal(g.total.g4, G.roundTo((90 + 3 * 3.5 + 3 * 4) / 36, 2)); assert.equal(g.total.g10, 8); assert.equal(g.total.byLetter, 1); assert.equal(g.total.base.credits, 30);
});

test("Môn không thuộc học kỳ nào vẫn hiện, để tổng khớp với các dòng nhìn thấy", () => {
  const g = B.gradebook(sems.slice(0, 1), [{ id: "a", name: "A", credits: 3, final: 8, semesterId: "" }], MAU);
  assert.equal(g.blocks.length, 2); assert.equal(g.blocks[1].sem, null); assert.equal(g.blocks[1].rows[0].c.id, "a"); assert.equal(B.gradebook(sems, mau(), MAU).blocks.length, 10);
});

test("Đọc chữ gõ trong ô", () => {
  assert.deepEqual(B.readCell("s", " 8,5 ", MAU), { v: { final: 8.5, letter: null } }); assert.deepEqual(B.readCell("s", "8.25", MAU).v.final, 8.25); assert.deepEqual(B.readCell("s", "b+", MAU), { v: { final: null, letter: "B+" } });
  assert.deepEqual(B.readCell("s", "", MAU), { v: { final: null, letter: null } }); assert.ok(B.readCell("s", "85", MAU).err); assert.ok(B.readCell("s", "-1", MAU).err); assert.ok(B.readCell("s", "tám", MAU).err);
  assert.deepEqual(B.readCell("cr", "3", MAU), { v: { credits: 3, crGuess: false } }); assert.ok(B.readCell("cr", "", MAU).err); assert.ok(B.readCell("cr", "45", MAU).err); assert.equal(B.readCell("cr", "2,5", MAU).v.credits, 2.5);
  assert.deepEqual(B.readCell("name", "  Sức bền   vật liệu ", MAU), { v: { name: "Sức bền vật liệu" } }); assert.ok(B.readCell("name", "  ", MAU).err);
});

test("Dán một khối chép từ Excel hoặc Google Sheets", () => {
  assert.deepEqual(B.readPaste("4\t8.1\t3.5\r\n3\t8.3\t3.5\r\n", "cr"), [{ cr: "4", s: "8.1" }, { cr: "3", s: "8.3" }]);
  assert.deepEqual(B.readPaste("Toán\t4\t8,1\t3,5\n\t3\t\t", "name"), [{ name: "Toán", cr: "4", s: "8,1" }, { cr: "3" }]);
  assert.deepEqual(B.readPaste("8\n9\n", "s"), [{ s: "8" }, { s: "9" }]); assert.equal(B.readPaste("8,5", "s"), null); assert.equal(B.readPaste("Toán\n", "name"), null);
});

test("Kỳ trước, kỳ sau và tên tự đặt cho dòng không ghi tên môn", () => {
  const s = [{ name: "Học kỳ 1, 2026–2027" }]; assert.deepEqual(B.edgeTerms(s), { before: { y: 2025, k: 2 }, after: { y: 2026, k: 2 } });
  assert.deepEqual(B.edgeTerms([...s, { name: "Học kỳ 2, 2024–2025" }, { name: "Học kỳ hè, 2026–2027" }]), { before: { y: 2024, k: 1 }, after: { y: 2027, k: 1 } }); assert.deepEqual(B.edgeTerms([{ name: "Kỳ này" }]), {});
  assert.equal(B.freeName([]), "Môn 1"); assert.equal(B.freeName(["Môn 1", "môn 2", "Toán"]), "Môn 3");
});

test("Luôn còn ít nhất một dòng trống ở cuối kỳ", () => {
  let n = 0; const mk = () => "n" + ++n, blank = (id) => id !== "x";
  assert.deepEqual(B.slots([], blank, 0, 5, mk).length, 5); assert.deepEqual(B.slots([], blank, 6, 5, mk).length, 1); assert.deepEqual(B.slots(["x"], blank, 6, 5, mk).length, 2); assert.deepEqual(B.slots(["a", "x", "b"], blank, 3, 5, mk), ["a", "x", "b"]);
  // Kỳ mới có sẵn năm dòng trống, rồi năm môn được nhập vào: chỉ giữ một dòng trống, trừ khi con trỏ đang ở dòng dưới.
  assert.deepEqual(B.slots(["a", "b", "c", "d", "e"], blank, 5, 5, mk), ["a"]); assert.deepEqual(B.slots(["a", "b", "c", "d", "e"], blank, 5, 5, mk, "d"), ["a", "b", "c", "d"]);
});

test("Tệp Excel theo mẫu: ô Kỳ gộp, kỳ đánh số thứ tự, tên môn để trống", () => {
  const x1 = (v) => (v == null ? "" : Number.isInteger(v) ? `${v}.0` : v); // Google Sheets xuất số nguyên thành "4.0"
  const rows = KY.flatMap((r, i) => (r.length ? r : [[]]).map(([c, s, g], j) => [j ? "" : x1(i + 1), "", x1(c), x1(s), x1(g), c ? c * s : 0, c ? c * g : 0, j ? "" : r.length ? 8 : "#DIV/0!"].join("\t").trimEnd()));
  const p = T.parseTable(["[Trang tính1]", "Tổng\t\t122\t\t\t\t\tĐiểm toàn khóa hệ 10\tĐiểm toàn khóa hệ 4", "\t\t\t\t\t\t\t8.754098\t3.67623", "Kỳ\tMôn học\tTín chỉ\tĐiểm hệ 10\tĐiểm hệ 4\t\t\tĐiểm trung bình kỳ hệ 10\tĐiểm trung bình kỳ hệ 4", ...rows].join("\n"));
  assert.deepEqual(p.cum, { g4: 3.68, cr: 122 }, "tổng ghi ở hai dòng đầu của mẫu");
  assert.equal(p.items.length, 40); assert.deepEqual([...new Set(p.items.map((x) => x.ord))], [1, 2, 3, 4, 5, 6, 7]); assert.deepEqual([p.items[5].ord, p.items[5].credits, p.items[5].s10, p.items[5].g4], [2, 3, 9, 4]);
  // Chưa biết Kỳ 1 là học kỳ nào thì vẫn tách riêng từng kỳ; chọn rồi thì ra tên đầy đủ.
  const t0 = T.tidyRows(p.items); assert.equal(new Set(t0.map((r) => r.key)).size, 7); assert.equal(T.semName(t0[5].sem), "Kỳ 2"); assert.ok(t0.every((r) => r.on && r.name), "dòng không tên được đặt tên tạm"); assert.equal(new Set(t0.map((r) => r.name)).size, 40);
  const t1 = T.tidyRows(T.placeOrd(p.items, 2024)); assert.equal(T.semName(t1[5].sem), "Học kỳ 2, 2024–2025"); assert.equal(T.semName(t1.at(-1).sem), "Học kỳ 1, 2027–2028"); assert.equal(t1[0].key, 20241);
});

test("Ô học kỳ gộp trong bảng của trường: dòng dưới theo học kỳ ở trên; số học kỳ trong năm không bị coi là kỳ thứ mấy", () => {
  const p = T.parseTable("Học kỳ\tMã MH\tTên môn học\tSố TC\tĐiểm\nHK1 2023-2024\tA1\tToán\t4\t8\n\tA2\tLý\t3\t7\nHK2 2023-2024\tA3\tHóa\t3\t6"); assert.deepEqual(p.items.map((x) => [x.y, x.k, x.ord]), [[2023, 1, undefined], [2023, 1, undefined], [2023, 2, undefined]]);
  const q = T.parseTable("Năm học 2023-2024\nHọc kỳ\tTên môn học\tSố TC\tĐiểm\n1\tToán\t4\t8\n2\tLý\t3\t7"); assert.deepEqual(q.items.map((x) => [x.y, x.k, x.ord]), [[2023, 1, undefined], [2023, 2, undefined]]);
  // Bảng không đánh số kỳ: dòng không tên là dòng cộng, vẫn bỏ qua như cũ.
  assert.equal(T.parseTable("Tên môn học\tSố TC\tĐiểm\nToán\t4\t8\n\t4\t8").items.length, 1);
});
