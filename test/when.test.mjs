// Ngày giờ gõ kiểu Việt Nam: ngày trước tháng sau, 24 giờ. Đọc không ra thì báo, không đoán bừa và không bao giờ trả ngày không có thật.
import test from "node:test";
import assert from "node:assert/strict";
import { readDate, readTime } from "../app/js/logic/when.js";
import { addDays, diffDays } from "../app/js/util.js";

const T = "2026-12-31", D = (s, o) => readDate(s, { today: T, ...o }), H = (s, full) => readTime(s, full);

test("Ngày: mọi cách gõ thường gặp ra cùng một ngày", () => {
  for (const s of ["15/01/2027", "15/1/2027", "15-1-2027", "15.01.2027", "15 1 2027", "15012027", "2027-01-15", "15/01/27", "150127", "15/1", "1501", "15 tháng 1 năm 2027", "15 thg 1, 2027", "ngày 15/1/2027", "Thứ Sáu, 15/01/2027", "T6 15/1", " 15 / 01 / 2027 "]) assert.equal(D(s).v, "2027-01-15", s);
});
test("Ngày: đúng các lần gõ từng bị lưu sai ở ô của trình duyệt tiếng Anh", () => {
  assert.equal(D("15012027").v, "2027-01-15"); // từng thành 2027-12-01
  assert.equal(D("25122026").v, "2026-12-25"); // từng thành năm 122026
  assert.equal(D("05012027").v, "2027-01-05"); // từng thành 2027-05-01
});
test("Ngày: thiếu năm thì lấy năm gần hôm nay nhất, trong khoảng cho phép", () => {
  assert.equal(D("31/12").v, "2026-12-31"); assert.equal(D("2/1").v, "2027-01-02"); assert.equal(D("20/11").v, "2026-11-20"); assert.equal(D("20/11", { min: T }).v, "2027-11-20"); assert.equal(D("2/1", { max: T }).v, "2026-01-02"); assert.equal(D("29/2", { today: "2028-01-10" }).v, "2028-02-29");
  assert.ok(D("15/01/2027").sure && D("15012027").sure && D("2027-01-15").sure); assert.ok(!D("15/1").sure && !D("15/01/20").sure); // gõ tới "15/01/20" chưa phải là năm 2020
});
test("Ngày sai thì nói rõ sai ở đâu", () => {
  assert.match(D("01/15/2027").err, /Tháng chỉ từ 1 đến 12\. Gõ ngày trước, tháng sau/); assert.match(D("31/04/2027").err, /Tháng 4\/2027 chỉ có 30 ngày/); assert.match(D("29/02/2027").err, /Tháng 2\/2027 chỉ có 28 ngày/); assert.match(D("15/01/1899").err, /Năm/);
  for (const s of ["abc", "15", "15/", "15/01/2", "15/01/202", "15/01/20277", "0/1/2027", "15/0/2027", "32/1/2027", "1/2/3/4", "15/01/2027 7:30", "--", "150", "15/1 mai"]) assert.ok(D(s).err && !D(s).v, s);
  assert.match(D("30/12/2026", { min: T }).err, /Chọn từ 31\/12\/2026 trở đi/); assert.match(D("01/01/2027", { max: T }).err, /Không sau ngày 31\/12\/2026/); assert.equal(D("30/12/2026", { min: T, was: "2026-12-30" }).v, "2026-12-30", "ngày đang có sẵn thì gõ lại vẫn được");
});
test("Giờ: mọi cách gõ thường gặp", () => {
  for (const s of ["13:30", "13h30", "13g30", "13.30", "1330", "13 30", "13 giờ 30", "13h30p", "13:30:00", "1:30 PM", "1:30 CH", "1h30 chiều", "01:30 pm"]) assert.equal(H(s).v, "13:30", s);
  for (const s of ["7:30", "7h30", "730", "0730", "07h30", "7g30", "7:30 SA", "7h30 sáng"]) assert.equal(H(s).v, "07:30", s);
  for (const s of ["7", "7h", "07", "7 giờ", "7g"]) assert.equal(H(s).v, "07:00", s);
  assert.equal(H("0:00").v, "00:00"); assert.equal(H("23:59").v, "23:59"); assert.equal(H("12:15 AM").v, "00:15"); assert.equal(H("12:15 PM").v, "12:15"); assert.equal(H("7h30 tối").v, "19:30"); assert.equal(H("24:00", true).v, "24:00");
  assert.ok(H("13:30").sure && H("1330").sure && H("7h30").sure); assert.ok(!H("13").sure && !H("7h").sure && !H("130").sure); // "130" có thể là đang gõ 1300
});
test("Giờ sai thì báo", () => {
  for (const s of ["25:00", "24:00", "24:30", "13:60", "1360", "abc", "99", "13:3", "7h5", "13:30 x", "-1", "13::30", "2460", "13:30 SA"]) assert.ok(H(s).err && !H(s).v, s); assert.ok(H("24:30", true).err);
  assert.match(H("7:5").err, /hai chữ số/); assert.match(H("25:00").err, /00:00 đến 23:59/); assert.match(H("abc").err, /13:30/);
});
test("Mọi ngày từ 2000 đến 2099 gõ kiểu nào cũng đọc đúng", () => {
  let n = 0; for (let d = "2000-01-01"; d <= "2099-12-31"; d = addDays(d, 1)) { const [y, m, k] = d.split("-"); for (const s of [`${k}/${m}/${y}`, `${+k}-${+m}-${y}`, k + m + y, d]) { const r = D(s); if (r.v !== d || !r.sure) assert.fail(`${s} -> ${JSON.stringify(r)}`); n++; } } assert.equal(n, 36525 * 4);
});
test("Mọi phút trong ngày gõ kiểu nào cũng đọc đúng", () => {
  for (let h = 0; h < 24; h++) for (let k = 0; k < 60; k++) { const m = String(k).padStart(2, "0"), v = `${String(h).padStart(2, "0")}:${m}`; for (const s of [v, `${h}:${m}`, `${h}h${m}`, v.replace(":", ""), `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`]) assert.equal(H(s).v, v, s); }
});
test("Chữ bất kỳ: không văng lỗi, không trả ngày giờ không có thật", () => {
  let s = 7; const R = (n) => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; }, A = "0123456789/-.: hgthángSACHPMđ,";
  for (let i = 0; i < 60000; i++) { const x = Array.from({ length: R(12) }, () => A[R(A.length)]).join(""), d = D(x), h = H(x); if (d.v) { assert.match(d.v, /^20\d\d-\d\d-\d\d$/, x); assert.equal(diffDays(d.v, addDays(d.v, 0)), 0, x); assert.equal(addDays(d.v, 0), d.v, x); } if (h.v) assert.match(h.v, /^([01]\d|2[0-3]):[0-5]\d$/, x); assert.ok(d.v ? !d.err : d.err || d.v === "", x); }
});
