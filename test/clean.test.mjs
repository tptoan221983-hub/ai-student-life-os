// Câu trả lời khó của AI: số kèm chữ, giờ ngày viết nhiều kiểu, khung bọc ngoài, phần tử trống, câu bị cắt.
import test from "node:test";
import assert from "node:assert/strict";
import { numIn, weights, clockIn, dateIn, listIn, textIn, textsIn, choiceIn, boolIn, pointsIn, courseAt } from "../app/js/logic/clean.js";
import { parseJson } from "../app/js/logic/json.js";
const eq = assert.deepEqual;

test("JSON của AI: câu bị cắt đúng ở dấu \\ không làm hỏng cả lần đọc", () => {
  eq(parseJson('{"items":[{"a":1},{"b":"\\'), { ok: true, cut: true, v: { items: [{ a: 1 }] } });
  eq(parseJson('{"a":"x \\'), { ok: false });
});
test("Số của AI: nhận số kèm chữ, không đoán khi không có số", () => {
  eq(["30%", "0,3", "60 phút", "trang 12–15", 7, "-2", "I", "", null, undefined, NaN, true, {}].map(numIn), [30, 0.3, 60, 12, 7, -2, null, null, null, null, null, null, null]);
});
test("Tỉ trọng cột điểm: 30, \"30%\", 0,3 đều ra 30%", () => {
  eq(weights([10, "20%", "70"]), [10, 20, 70]); eq(weights([0.1, 0.2, 0.7]), [10, 20, 70]); eq(weights(["0,1", "0,4", "0,5"]), [10, 40, 50]);
  eq(weights([null, "x", 50]), [null, null, 50]); eq(weights([]), []); eq(weights([1]), [1]); // một cột ghi 1 thì không chắc là 100%
});
test("Giờ và ngày của AI: đổi về một kiểu, sai thì bỏ trống", () => {
  eq(["07:00", "7:5", "07:00:00", "7h", "7h30", "7g30", "19.30", "24:00", "25:00", "12:75", "7", 700, null, ""].map(clockIn), ["07:00", "07:05", "07:00", "07:00", "07:30", "07:30", "19:30", "23:59", "", "", "", "", "", ""]);
  eq(["2026-12-24", "2026-1-5", "2026-12-24T07:00:00Z", "24/12/2026", "5-1-2027", "2026-02-30", "2026-13-01", "mai", null].map(dateIn), ["2026-12-24", "2026-01-05", "2026-12-24", "2026-12-24", "2027-01-05", "", "", "", ""]);
});
test("Danh sách của AI: mảng, mảng trong khung, một phần tử lẻ, phần tử trống", () => {
  eq(listIn([{ q: 1 }, null, { q: 2 }]), [{ q: 1 }, { q: 2 }]); eq(listIn({ cards: [{ q: 1 }] }, "q"), [{ q: 1 }]); eq(listIn({ q: "a", o: [{ x: 1 }] }, "q"), [{ q: "a", o: [{ x: 1 }] }]);
  eq([null, 5, "a", {}].map((v) => listIn(v)), [[], [], [], []]);
});
test("Chữ của AI: phần tử là khung thì lấy chữ bên trong, không hiện [object Object]", () => {
  eq(["a", 3, null, { t: "b" }, { title: "c" }, { x: 1 }, ["d", { t: "e" }]].map(textIn), ["a", "3", "", "b", "c", "", "d; e"]); eq(textsIn("một"), ["một"]); eq(textsIn(["a", null, { t: "b" }, ""]), ["a", "b"]); eq(textsIn(null), []);
});
test("Đáp án trắc nghiệm: số, chữ cái, chép lại phương án; không rõ thì loại câu", () => {
  const o = ["Tăng", "Giảm", "Không đổi", "Bằng 0"];
  eq([2, "1", "B", "c", "D.", "Đáp án A", "không đổi", [1]].map((k) => choiceIn(k, o)), [2, 1, 1, 2, 3, 0, 2, 1]);
  eq([4, -1, "E", null, "", "x", 1.5, {}].map((k) => choiceIn(k, o)), [null, null, null, null, null, null, null, null]);
  eq([choiceIn("A", ["AB", "B", "O", "A"]), choiceIn("B", ["AB", "B", "O", "A"]), choiceIn("$p(A)$", ["$P(A)$", "$p(A)$", "0", "1"]), choiceIn("1", ["0", "2", "1", "3"])], [null, 1, 1, null]); // chữ cái và nội dung chỉ hai chỗ khác nhau thì loại
  eq([true, "true", "Đúng", "sai", "False", "có thể", 1, null].map(boolIn), [true, true, true, false, false, null, null, null]);
});
test("Điểm AI chấm: đủ từng tiêu chí, chỉ có tổng, hoặc không đọc được thì báo chưa chấm chứ không cho 0", () => {
  eq(pointsIn([0.5, "1đ", { pts: 3 }], [0.5, 1, 2]), { pts: [0.5, 1, 2], got: 3.5 }); eq(pointsIn([-1, 9], [1, 1]), { pts: [0, 1], got: 1 });
  eq(pointsIn(1.5, [1, 1]), { pts: null, got: 1.5 }); eq(pointsIn("9 điểm", [1, 1]), { pts: null, got: 2 }); eq(pointsIn([0], [1]), { pts: [0], got: 0 });
  eq([undefined, "không chấm được", [], ["x"]].map((p) => pointsIn(p, [1, 1])), [null, null, null, null]);
});
test("Môn AI chỉ ra: theo số thứ tự, theo tên hoặc mã; tên có số không bị hiểu là số thứ tự", () => {
  const cs = [{ id: "a", name: "Giải tích 2", code: "MT1005" }, { id: "b", name: "Vật lý 1", code: "PH1003" }];
  eq([1, "2", "Vật lý 1", "Giải tích 2 (MT1005)", "ph1003", "Hóa 1", 3, 0, null].map((x) => courseAt(x, cs)?.id ?? null), ["a", "b", "b", "a", "b", null, null, null, null]);
});
test("Số tiền kiểu Việt Nam: dấu chấm, dấu phẩy, k, triệu; không hiểu thì null", async () => {
  const { parseMoney } = await import("../app/js/util.js");
  eq(["50000", "50.000", "50,000", "50 000", "50k", "50 K", "50 nghìn", "35,5k", "1tr5", "1,5 triệu", "2tr300", "1tr05", "1.250.000đ", "25.000 đồng", 50000, "0"].map(parseMoney), [50000, 50000, 50000, 50000, 50000, 50000, 50000, 35500, 1500000, 1500000, 2300000, 1050000, 1250000, 25000, 50000, 0]);
  eq(["", null, "abc", "-5000", "50.5", "1e6", "5 bát phở", "1.25.000"].map(parseMoney), [null, null, null, null, null, null, null, null]);
});
test("Quy chế tự cấu hình: bảng quy đổi phải đủ và đúng thứ tự, thiếu mức thấp nhất không thành điểm qua", async () => {
  const { checkBands, convert } = await import("../app/js/logic/gpa.js"), B = (...xs) => xs.map(([min, letter, gp]) => ({ min, letter, gp }));
  eq(checkBands(B([8.5, "A", 4], [5, "C", 2], [0, "F", 0])), ""); eq(checkBands(B([0, "F", 0], [5, "C", 2])), ""); // thứ tự nhập không quan trọng
  for (const b of [B(), B([5, "A", 4]), B([8, "A", 4], [8, "B", 3], [0, "F", 0]), B([11, "A", 4], [0, "F", 0]), B([5, "A", 40], [0, "F", 0]), B([8, "A", 2], [5, "B", 3], [0, "F", 0]), B([8, "", 4], [0, "F", 0]), B([8, "A", 4], [5, "a", 3], [0, "F", 0])]) assert.ok(checkBands(b).length > 5, JSON.stringify(b));
  eq(convert(3, { bands: B([8.5, "A", 4], [5.5, "C", 2]), passMin: 4 }), { letter: "F", gp: 0, pass: false });
});
test("Tên phòng: mã phòng thì thêm chữ phòng, nơi khác thì giữ nguyên", async () => {
  const { roomText } = await import("../app/js/logic/schedule.js");
  eq([["class", "C3-401"], ["exam", "301"], ["class", "B4 201"], ["class", "Phòng A1"], ["class", "Hội trường A"], ["personal", "Sân trường"], ["work", "C3-401"], ["class", ""], ["class", null]].map(([k, r]) => roomText(k, r)), ["phòng C3-401", "phòng 301", "phòng B4 201", "Phòng A1", "Hội trường A", "Sân trường", "C3-401", "", ""]);
});
