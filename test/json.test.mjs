import test from "node:test"; import assert from "node:assert/strict";
import { parseJson, fixEscapes } from "../app/js/logic/json.js";
test("JSON của AI: LaTeX thiếu dấu thoát, hàng rào mã, câu bị cắt", () => {
  const a = parseJson('Đây:\n```json\n[{"q":"Tính $\\frac{1}{2} \\times \\theta$","n":"dòng 1\\nBước 2"}]\n```');
  assert.equal(a.v[0].q, "Tính $\\frac{1}{2} \\times \\theta$"); assert.equal(a.v[0].n, "dòng 1\nBước 2");
  assert.equal(parseJson('{"a":"\\\\beta \\(x\\) \\{1\\}"}').v.a, "\\beta \\(x\\) \\{1\\}");
  assert.equal(parseJson('{"a":"x\ny",}').v.a, "x\ny");
  const c = parseJson('[{"q":"1","o":["a","b"]},{"q":"2","o":["a"'); assert.ok(c.cut); assert.equal(c.v.length, 1);
  assert.equal(parseJson("không có gì").ok, false); assert.equal(parseJson('{"u":"\\u0110"}').v.u, "Đ");
  assert.equal(fixEscapes('{"a":"\\nu"}'), '{"a":"\\\\nu"}');
});
test("JSON của AI: có lời dẫn chứa ngoặc", () => {
  assert.deepEqual(parseJson('[ghi chú] Kết quả:\n{"a":[1,2]}').v, { a: [1, 2] });
  assert.deepEqual(parseJson('[note]\n{"topics":[{"i":1,"t":"M=\\frac{a}{b}"}]}').v.topics[0].t, "M=\\frac{a}{b}");
  assert.deepEqual(parseJson("Danh sách: [] xong").v, []);
  assert.deepEqual(parseJson('Theo [1], kết quả: {"a":"x","b":[1,2,],}').v, { a: "x", b: [1, 2] });
  assert.equal(parseJson('{"a":"khoảng [0, ]"}').v.a, "khoảng [0, ]");
  const c = parseJson('Kết quả [2]:\n{"x":[{"a":1},{"a":2},{"a"'); assert.ok(c.cut); assert.equal(c.v.x.length, 2);
});
