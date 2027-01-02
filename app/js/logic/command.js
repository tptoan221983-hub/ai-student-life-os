// Lệnh của trợ lý: danh mục việc làm được, đọc khối lệnh AI viết ra, và hiểu thẳng các câu quen thuộc mà không cần AI.
// Chỉ đọc và kiểm, không chạm vào kho dữ liệu, có test. Phần làm thật nằm ở act.js.
import { norm, cut, parseMoney, addDays } from "../util.js";
import { parseJson } from "./json.js";
import { numIn, clockIn, dateIn, textIn, boolIn } from "./clean.js";
import { parseBusy, readWhen, digits } from "./nl.js";

// ---- Danh mục ----
// Kiểu tham số: chữ, ngày, giờ, số, số nguyên, chọn một, đúng sai, tiền, mã của một mục trong app, danh sách, khung nhiều trường.
const S = (n = 200) => ["s", n], D = ["d"], H = ["h"], N = (a, b) => ["n", a, b], I = (a, b) => ["i", a, b], E = (...o) => ["e", o], B = ["b"], M = ["m"], R = (k) => ["r", k], L = (x, n = 40) => ["l", x, n], O = (f) => ["o", f];
const WEEK = L(I(1, 7), 7), KIND = E("class", "work", "personal", "busy", "busyflex", "exam");
// Dấu * là bắt buộc phải có.
export const SPEC = {
  open: { "to*": S(40), course: R("M"), topic: R("T"), doc: R("D"), page: I(1, 5000) },
  show: { "what*": E("day", "money", "sleep", "body", "cards", "absent", "journal", "acts"), date: D, course: R("M") },
  task_add: { "title*": S(), due: D, time: H, course: R("M"), type: E("hw", "group", "big", "report", "talk", "quiz", "personal"), pri: I(1, 3), est: I(5, 6000), desc: S(2000), remind: I(0, 20160) },
  task_set: { "task*": R("V"), title: S(), due: D, time: H, course: R("M"), type: E("hw", "group", "big", "report", "talk", "quiz", "personal"), pri: I(1, 3), est: I(5, 6000), desc: S(2000), remind: I(0, 20160), status: E("todo", "doing", "review", "done") },
  task_done: { "tasks*": L(R("V")) },
  task_del: { "tasks*": L(R("V")) },
  event_add: { "kind*": KIND, title: S(), course: R("M"), date: D, days: WEEK, from: D, to: D, every: I(1, 2), "start*": H, "end*": H, room: S(80), teacher: S(80), wage: M, note: S(1000) },
  event_set: { "event*": R("L"), title: S(), date: D, days: WEEK, from: D, to: D, start: H, end: H, room: S(80), teacher: S(80), wage: M, note: S(1000) },
  event_skip: { "event*": R("L"), "date*": D },
  event_move: { "event*": R("L"), "date*": D, "to_date*": D, start: H, end: H },
  event_del: { "event*": R("L") },
  exam_set: { "course*": R("M"), "which*": E("mid", "final"), "date*": D, time: H, room: S(80), minutes: I(15, 600) },
  busy: { "items*": L(O({ "date*": D, "start*": H, "end*": H }), 62), title: S(60), note: S(160) },
  catch_up: { dates: L(D, 31) },
  ses_add: { "course*": R("M"), topics: L(R("T"), 12), chapter: R("C"), date: D, start: H, minutes: I(15, 300) },
  ses_move: { "session*": R("B"), date: D, start: H, end: H },
  ses_shift: { "sessions*": L(R("B")) },
  ses_done: { "sessions*": L(R("B")), minutes: I(1, 600) },
  ses_del: { "sessions*": L(R("B")) },
  replan: { free: L(O({ "days*": WEEK, "from*": H, "to*": H }), 21), off: WEEK, max: I(0, 900), len: I(25, 180), review: I(1, 30), pace: E("even", "early") },
  term_add: { "name*": S(80), start: D, end: D, now: B },
  term_use: { "term*": R("K") },
  course_add: { "name*": S(120), code: S(30), credits: N(0, 30), teacher: S(80), level: I(1, 5), difficulty: I(1, 5), target: N(0, 10) },
  course_set: { "course*": R("M"), name: S(120), code: S(30), credits: N(0, 30), teacher: S(80), level: I(1, 5), difficulty: I(1, 5), target: N(0, 10), status: E("active", "done", "withdrawn") },
  course_del: { "course*": R("M") },
  topic_add: { "course*": R("M"), chapter: S(160), "titles*": L(S(160), 60) },
  topic_set: { topics: L(R("T"), 80), chapters: L(R("C"), 20), "state*": E("new", "doing", "done") },
  note_add: { "body*": S(20000), title: S(120), course: R("M"), topic: R("T") },
  absent: { "course*": R("M"), "date*": D, start: H, kind: E("absent", "late", "excused", "present") },
  score: { "course*": R("M"), part: S(80), "score*": S(10) },
  weights: { "course*": R("M"), "items*": L(O({ "name*": S(80), "w*": N(0, 100) }), 12) },
  goal: { gpa: N(0, 4), grad: N(0, 4), credits: I(1, 400), week_hours: N(0, 100), sleep_hours: N(3, 14) },
  timer: { "do*": E("start", "pause", "stop"), minutes: I(1, 240), course: R("M"), session: R("B") },
  study_log: { "minutes*": I(1, 600), course: R("M"), date: D, note: S(200) },
  quiz_make: { "course*": R("M"), topics: L(R("T"), 60), chapters: L(R("C"), 20), n: I(1, 40), types: L(E("mcq", "tf", "fill", "calc", "essay", "apply", "case"), 7), level: I(1, 5), minutes: I(0, 300) },
  cards_make: { "topic*": R("T"), n: I(2, 30) },
  card_add: { "course*": R("M"), "q*": S(400), "a*": S(600) },
  lesson_make: { "topic*": R("T") },
  oral: { course: R("M"), topics: L(R("T"), 20), cards: B, title: S(160), n: I(1, 15), level: I(1, 3), lang: E("vi", "en") },
  teach: { "course*": R("M"), topic: R("T"), "q*": S(2000) },
  money: { "type*": E("out", "in"), "amount*": M, cat: S(40), date: D, note: S(200) },
  budget: { total: M, cats: L(O({ "cat*": S(40), "amount*": M }), 8) },
  sleep: { "bed*": H, "wake*": H, date: D },
  activity: { "name*": S(160), role: S(80), date: D, hours: N(0, 500), points: N(0, 500), done: B },
  journal: { learned: S(4000), stuck: S(4000), next: S(4000), date: D },
  body: { kg: N(30, 250), waist: N(40, 200), date: D },
  fit_start: {},
  fit_move: { "date*": D, "to_date*": D, start: H },
  fit_skip: { "date*": D },
  fit_done: { date: D, minutes: I(1, 600), rpe: I(1, 4) },
  sport: { "name*": S(60), "minutes*": I(1, 600), hard: B, date: D },
  fit_on: { "on*": B },
  settings: { theme: E("light", "dark", "auto"), focus: I(5, 120), rest: I(1, 60), name: S(60), school: S(120), major: S(120), ai: E("default", "complex") },
  remind: { "type*": E("class", "study", "fit", "deadline", "overdue", "exam", "doc", "plan", "review", "conflict", "risk", "remind"), "on*": B },
  notices_read: {},
  backup: {},
  undo: {},
};
const DO = { open: "Mở", show: "Xem", task_add: "Thêm việc", task_set: "Sửa việc", task_done: "Đánh dấu xong", task_del: "Xóa việc", event_add: "Thêm lịch", event_set: "Sửa lịch", event_skip: "Bỏ một buổi", event_move: "Dời một buổi", event_del: "Xóa lịch", exam_set: "Ghi lịch thi", busy: "Ghi giờ bận", catch_up: "Xếp học bù", ses_add: "Thêm buổi tự học", ses_move: "Đổi giờ buổi học", ses_shift: "Dời buổi học", ses_done: "Ghi đã học", ses_del: "Bỏ buổi học", replan: "Lập lại lịch", term_add: "Thêm học kỳ", term_use: "Đổi học kỳ", course_add: "Thêm môn", course_set: "Sửa môn", course_del: "Xóa môn", topic_add: "Thêm chủ đề", topic_set: "Ghi tiến độ", note_add: "Ghi chú", absent: "Ghi chuyên cần", score: "Ghi điểm", weights: "Khai cột điểm", goal: "Đặt mục tiêu", timer: "Đồng hồ", study_log: "Ghi giờ học", quiz_make: "Tạo đề", cards_make: "Tạo thẻ nhớ", card_add: "Thêm thẻ nhớ", lesson_make: "Soạn bài giảng", oral: "Hỏi miệng", teach: "Giảng bài", money: "Ghi thu chi", budget: "Đặt ngân sách", sleep: "Ghi giấc ngủ", activity: "Ghi hoạt động", journal: "Viết nhật ký", body: "Ghi số đo", fit_start: "Bắt đầu tập", fit_move: "Dời buổi tập", fit_skip: "Nghỉ buổi tập", fit_done: "Ghi buổi tập", sport: "Ghi vận động", fit_on: "Bật tắt lịch tập", settings: "Đổi cài đặt", remind: "Bật tắt lời nhắc", notices_read: "Đọc thông báo", backup: "Sao lưu", undo: "Hoàn tác" };
export const doing = (k) => DO[k] || k;
const LABEL = { to: "trang cần mở", what: "mục cần xem", title: "tên", name: "tên", due: "hạn nộp", date: "ngày", to_date: "ngày mới", time: "giờ", start: "giờ bắt đầu", end: "giờ kết thúc", from: "ngày bắt đầu", days: "thứ trong tuần", kind: "loại lịch", which: "kỳ thi nào", course: "môn học", topic: "chủ đề", topics: "chủ đề", chapter: "chương", chapters: "chương", task: "việc", tasks: "việc", event: "lịch", session: "buổi học", sessions: "buổi học", term: "học kỳ", doc: "tài liệu", items: "nội dung", titles: "tên chủ đề", body: "nội dung", state: "mức đã học", score: "điểm", w: "trọng số", minutes: "số phút", credits: "số tín chỉ", target: "điểm mục tiêu", amount: "số tiền", total: "tổng tiền", bed: "giờ đi ngủ", wake: "giờ thức dậy", kg: "cân nặng", waist: "vòng bụng", q: "câu hỏi", a: "đáp án", wage: "lương mỗi giờ", gpa: "GPA học kỳ", grad: "GPA tốt nghiệp", week_hours: "số giờ mỗi tuần", sleep_hours: "số giờ ngủ", hours: "số giờ", points: "số điểm", rpe: "mức gắng sức", focus: "số phút tập trung", rest: "số phút nghỉ", max: "số phút tối đa", len: "độ dài mỗi buổi", type: "loại", on: "bật hay tắt", do: "việc với đồng hồ", n: "số lượng", page: "số trang", est: "số phút ước lượng", free: "giờ rảnh", off: "ngày nghỉ", level: "mức", difficulty: "độ khó", pri: "mức ưu tiên", remind: "nhắc trước mấy phút" };
const WHOM = { M: "môn", T: "chủ đề", C: "chương", V: "việc", B: "buổi học", L: "lịch", K: "học kỳ", D: "tài liệu" };
const label = (k) => LABEL[k] || k, empty = (x) => x == null || x === "" || (Array.isArray(x) && !x.length);
// Sai ở chữ chọn sẵn mà không bắt buộc thì bỏ qua, app dùng mặc định. Ngày, giờ, số, tên mục đọc không ra thì báo, không âm thầm bỏ.
const SOFT = new Set(["e"]);

// Đọc một giá trị theo kiểu. find(loại, giá trị, các trường đã đọc) tìm mục trong app: { hit } hoặc { many: [tên…] } hoặc {}.
function read(x, [t, a, b], key, find, got) {
  const bad = (why) => ({ err: why || `chưa đọc được ${label(key)} “${cut(textIn(x) || JSON.stringify(x), 40)}”` });
  if (t === "s") { const s = textIn(x).replace(/\r\n?/g, "\n").trim(); return s ? { v: s.slice(0, a) } : bad(`thiếu ${label(key)}`); }
  if (t === "d") { const v = dateIn(x); return v ? { v } : bad(); }
  if (t === "h") { const v = clockIn(/^\d{1,2}$/.test(String(x).trim()) ? `${x}:00` : x); return v ? { v } : bad(); }
  if (t === "n" || t === "i") { const v = numIn(x); return v == null ? bad() : v < a || v > b ? bad(`${label(key)} phải từ ${a} đến ${b}`) : { v: t === "i" ? Math.round(v) : v }; }
  if (t === "m") { const v = typeof x === "number" ? Math.round(x) : parseMoney(String(x)); return v > 0 && v < 1e12 ? { v } : bad(); }
  if (t === "e") { const s = String(x).trim(); return a.includes(s) ? { v: s } : bad(); }
  if (t === "b") { const v = boolIn(x) ?? (x === 1 || x === "1" ? true : x === 0 || x === "0" ? false : null); return v == null ? bad() : { v }; }
  if (t === "r") { const r = find(a, textIn(x), got) || {}; return r.hit ? { v: r.hit } : r.many ? { err: `có ${r.many.length} ${WHOM[a]} gần giống “${cut(textIn(x), 40)}”: ${r.many.slice(0, 4).join("; ")}. Nói rõ ${WHOM[a]} nào` } : { err: `không thấy ${WHOM[a]} “${cut(textIn(x), 60)}”` }; }
  if (t === "l") { const xs = (Array.isArray(x) ? x : [x]).filter((y) => !empty(y)).slice(0, b), out = []; for (const y of xs) { const r = read(y, a, key, find, got); if (r.err) return r; if (!out.includes(r.v)) out.push(r.v); } return out.length ? { v: out } : bad(`thiếu ${label(key)}`); }
  if (!x || typeof x !== "object" || Array.isArray(x)) return bad(); return fields(x, a, find);
}
function fields(raw, spec, find) {
  const o = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.replace(/\*$/, ""), v])), v = {};
  for (const [k0, type] of Object.entries(spec)) {
    const must = k0.endsWith("*"), k = must ? k0.slice(0, -1) : k0, x = o[k]; if (empty(x)) { if (must) return { err: `thiếu ${label(k)}` }; continue; }
    const r = read(x, type, k, find, v); if (!r.err) v[k] = r.v; else if (must || !SOFT.has(type[0])) return r;
  }
  return { v };
}
// Kiểm một lệnh: { act, v } khi đủ và đúng, { act, err } khi thiếu hoặc đọc không ra.
export function check(raw, find) {
  const act = String(raw?.act || ""), spec = Object.hasOwn(SPEC, act) ? SPEC[act] : null; if (!spec) return { act, err: "app chưa có lệnh này" };
  const r = fields(raw, spec, find); return r.err ? { act, err: r.err } : { act, v: r.v };
}

// ---- Đọc câu trả lời của AI ----
const OPEN = "<lam>", MOST = 20;
// Phần chữ để hiện trong lúc AI đang viết: giấu khối lệnh, kể cả khi thẻ mở mới viết được một nửa.
export function visible(text) { const s = String(text || ""), i = s.indexOf(OPEN); if (i >= 0) return s.slice(0, i).trim(); for (let k = OPEN.length - 1; k > 0; k--) if (s.endsWith(OPEN.slice(0, k))) return s.slice(0, -k).trim(); return s.trim(); }
export function readReply(text) {
  const s = String(text || ""), m = s.match(/<lam>([\s\S]*?)(?:<\/lam>|$)/), loose = !m && s.match(/(?:```(?:json)?\s*)?\[\s*\{\s*"act"\s*:[\s\S]*$/); if (!m && !loose) return { text: s.trim(), acts: [] };
  const j = parseJson(m ? m[1] : loose[0]), v = j.ok ? j.v : null, xs = (Array.isArray(v) ? v : v ? [v] : []).filter((x) => x && typeof x === "object" && !Array.isArray(x) && typeof x.act === "string"), rest = m ? s.slice(0, m.index) + s.slice(m.index + m[0].length) : s.slice(0, loose.index);
  return { text: rest.trim(), acts: xs.slice(0, MOST), cut: xs.length > MOST || !!j.cut, bad: !xs.length && (m ? m[1] : loose[0]).replace(/[[\]\s]/g, "") !== "" };
}

// Lượt đã lưu thành hội thoại gửi cho AI: câu trả lời kèm khối lệnh nó từng viết, kết quả app báo lại nằm ở đầu lượt kế tiếp của sinh viên.
// Lượt ghi số liệu riêng (tiền, giấc ngủ, số đo, nhật ký) làm ngay trong app thì chỉ nói là đã ghi, không gửi con số.
export function history(turns, most = 13) {
  const out = []; let res = []; const told = (d) => (d.priv ? `${doing(d.act)}: ${d.ok ? "đã làm" : "chưa làm được"}.` : d.ok ? d.t : `Chưa làm được: ${d.t}`);
  for (const t of turns.slice(-most)) {
    if (t.role === "user") { out.push({ role: "user", content: `${res.length ? `(Kết quả từ app: ${cut(res.join(" "), 1500)})\n` : ""}${t.priv ? "(Sinh viên ghi số liệu riêng ngay trong app.)" : cut(t.content, 3000)}` }); res = []; continue; }
    const c = [t.priv || t.err ? "" : cut(t.content, 3000), t.lam && `<lam>${t.lam}</lam>`].filter(Boolean).join("\n"); if (c) out.push({ role: "assistant", content: c }); res.push(...(t.did || []).map(told), ...(t.wait ? [`App đã hỏi lại sinh viên: “${t.wait}”`] : []));
  }
  while (out[0]?.role !== "user") { if (!out.length) break; out.shift(); } return out;
}

// ---- Tìm mục theo tên ----
const words = (s) => norm(s).replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
function alike(a, r) {
  const k = a.join(" "), b = words(r.name), s = b.join(" "), c = words(r.code || "").join(""); if (s === k || (c && c === a.join(""))) return 1;
  if (a.length === 1 && k.length > 1 && b.length > 1 && b.map((w) => w[0]).join("") === k) return 0.95; // SBVL là Sức bền vật liệu
  if (` ${s} `.includes(` ${k} `)) return 0.7 + (0.25 * k.length) / s.length; if (` ${k} `.includes(` ${s} `)) return 0.7 + (0.25 * s.length) / k.length;
  const B = new Set(b), hit = new Set(a.filter((w) => B.has(w))).size; return (0.9 * hit) / Math.max(a.length, b.length);
}
// rows: [{ name, code?, … }]. Chỉ nhận khi có đúng một mục nổi hẳn lên; nhiều mục ngang nhau thì trả danh sách để hỏi lại.
export function match(q, rows, least = 0.55) {
  const a = words(q); if (!a.length) return {}; const xs = rows.map((r) => [alike(a, r), r]).filter((x) => x[0] >= least).sort((x, y) => y[0] - x[0]); if (!xs.length) return {};
  const near = xs.filter((x) => xs[0][0] - x[0] < 0.1); return near.length > 1 ? { many: near.map((x) => x[1].name), rows: near.map((x) => x[1]) } : { hit: xs[0][1], score: xs[0][0] };
}

// ---- Câu quen thuộc, làm ngay không cần AI ----
// Bỏ lời gọi ở đầu và lời nhờ ở cuối. Chữ gốc và chữ không dấu luôn dài bằng nhau, nên vị trí tìm được trên bản này dùng được cho bản kia.
const HEAD = /^(?:(?:này|hey|ok|oke|alo|trợ lý|tro ly|claude|trợ lý ảo)(?:\s+ơi|\s+oi)?[\s,.!:]+)+/iu, TAIL = /[\s,]+(?:(?:giúp|giup|giùm|gium|dùm|dum|hộ|cho)\s+(?:tôi|toi|mình|minh|em|tui)(?:\s+(?:với|voi|nhé|nhe|nha|đi|di))?|giúp|giup|giùm|gium|dùm|dum|nhé|nhe|nha|ạ)$/iu, MORE = /[\s,]+(?:đi|di|với|voi|luôn|luon|nào|ngay)$/iu;
export function tidy(text, soft = true) {
  let T = digits(String(text || "").normalize("NFC").replace(/\s+/g, " ").trim().replace(HEAD, "").replace(/[.!?…\s]+$/, ""));
  for (let k = 0; k < 4; k++) { const was = T; T = T.replace(TAIL, ""); if (soft) T = T.replace(MORE, ""); if (T === was) break; }
  const n = norm(T); return { T, n: n.length === T.length ? n : "" };
}
const low = (s) => String(s || "").normalize("NFC").toLowerCase().replace(/[.,!?…]+/g, " ").replace(/\s+/g, " ").trim(), END = "đi|di|luôn|luon|nhé|nhe|nha|ạ|a|em|bạn|ban|rồi|roi|giúp|giup|hết|het|cả|ca|như vậy|nhu vay|tôi|toi|mình|minh|cho", SAY = "có|co|ừ|ừm|uh|um|ok|oke|okay|okie|yes|vâng|dạ|đồng ý|dong y|được|duoc|đúng|chắc chắn|chac chan|xác nhận|xac nhan|áp dụng|ap dung|làm|lam|đổi|doi|dời|xóa|xoa|xếp|xep|thêm|them|lưu|luu|tiến hành|tien hanh";
const YES = new RegExp(`^(?:${SAY})(?: (?:${SAY}|lịch mới|lich moi|${END}))*$`, "u"), NO = new RegExp(`^(?:không|khong|ko|thôi|thoi|hủy|huy|đừng|dừng|bỏ qua|bo qua|khỏi|khoi|để sau|de sau|giữ nguyên|giu nguyen|giữ lịch cũ|giu lich cu|chưa|chua|no)(?: (?:cần|can|phải|phai|nữa|nua|lịch cũ|lich cu|để sau|de sau|giữ nguyên|giu nguyen|không|khong|khỏi|khoi|${SAY}|${END}))*$`, "u");
// Câu trả lời cho một đề xuất đang chờ: true là đồng ý, false là thôi, null là câu khác.
export const answer = (text) => { const s = low(text); return NO.test(s) ? false : YES.test(s) ? true : null; };
export const wantsUndo = (text) => /^(?:hoan tac|undo|quay lai nhu cu|tra lai nhu cu|lam lai nhu cu|(?:huy|bo|xoa) (?:(?:cai|viec|lenh|muc) )?(?:vua roi|vua lam|vua them|vua ghi))$/.test(tidy(text).n);

const PAGE = { home: "hom nay|trang chu|man hinh chinh|trang chinh", timetable: "thoi khoa bieu|tkb|lich|lich hoc|lich tuan nay|lich tuan", exams: "lich thi", plan: "ke hoach|ke hoach hoc|ke hoach hoc tap", courses: "mon hoc|cac mon|cac mon hoc|danh sach mon|danh sach mon hoc", practice: "luyen de|de luyen|lam de", oral: "van dap|hoi mieng", tasks: "viec|deadline|cac deadline|viec va deadline|danh sach viec|cong viec|bai tap", "tasks-kanban": "kanban|bang kanban", "tasks-project": "du an|du an nhom", grades: "diem|bang diem|diem va gpa|diem so|gpa", "grades-up": "cai thien|hoc cai thien|cai thien diem", "grades-sim": "mo phong|mo phong diem|mo phong gpa", "grades-goal": "muc tieu|muc tieu gpa|muc tieu diem", "grades-grad": "tot nghiep|lo trinh tot nghiep|chuong trinh dao tao", documents: "tai lieu|kho tai lieu", life: "doi song|chi tieu|thu chi|tien", "life-work": "lam them|ca lam", "life-sleep": "giac ngu", "life-acts": "ngoai khoa|hoat dong|hoat dong ngoai khoa", "life-journal": "nhat ky|nhat ky hoc|nhat ky hoc tap", fit: "the duc|tap luyen|lich tap|tap gym", "fit-body": "so do|can nang", "fit-lib": "kho bai tap|kho bai|bai tap the duc", stats: "thong ke|tien do", cards: "flashcard|flashcards|the nho|the", notices: "thong bao", prefs: "tuy chinh|cai dat|tuy chon", check: "tu kiem tra" };
const AT = new Map(Object.entries(PAGE).flatMap(([k, v]) => v.split("|").map((x) => [x, k])));
export const pageOf = (name) => { const k = norm(name).replace(/[-_]+/g, " ").replace(/^(?:trang|muc|phan|tab) /, "").trim(); return AT.get(k) || (Object.hasOwn(PAGE, name) ? name : null); };

const CATS = [["Đi lại", "xang|grab|xe|bus|taxi|gui xe|ve xe|tau|may bay"], ["Học phí, tài liệu", "hoc phi|sach|photo|in|in an|tai lieu|vo|but|giay a4|khoa hoc|lop hoc|le phi thi"], ["Nhà ở", "tien nha|tien tro|phong tro|tien phong|tien dien|tien nuoc|wifi|internet|mang"], ["Sức khỏe", "thuoc|kham|benh vien|rang|gym|bao hiem"], ["Giải trí", "phim|game|karaoke|du lich|netflix|spotify|nhac|da banh|da bong"], ["Ăn uống", "an|uong|com|pho|bun|mi|banh|tra sua|tra|ca phe|cafe|cf|nuoc|lau|nhau|cho|sieu thi|sang|trua|toi|an vat|do an|trai cay|sua"], ["Mua sắm", "mua|ao|quan|giay|dep|shopee|lazada|tiki|dien thoai|tai nghe|qua"]];
const FROM = [["Lương làm thêm", "luong|lam them|cong"], ["Học bổng", "hoc bong"], ["Gia đình", "me|ba|bo|gia dinh|nha|anh|chi|ong|ba ngoai|ba noi"]];
const has = (n, list) => new RegExp(`(?:^| )(?:${list})(?= |$)`).test(n);
export const catOf = (type, note) => { const n = words(note).join(" "); return (type === "in" ? FROM : CATS).find(([, l]) => has(n, l))?.[0] || "Khác"; };
// Loại việc đoán từ tên, để ước lượng giờ làm cho sát. Không rõ thì trống.
const SORT = [["big", "bai tap lon|btl|do an|tieu luan|khoa luan"], ["report", "bao cao"], ["talk", "thuyet trinh|slide"], ["quiz", "bai kiem tra|quiz|trac nghiem"], ["group", "nhom"], ["hw", "bai tap|btvn|lab"]];
export const sortOf = (title) => { const n = words(title).join(" "); return SORT.find(([, l]) => has(n, l))?.[0] || ""; };
const MONEY = /(\d+(?:[.,]\d+)*)\s*(k|nghin|ngan|tr|trieu|d|dong|vnd)?(?![a-z0-9])(?:\s?(\d{1,3})(?![\d.,:/a-z]))?|(\d+tr\d{1,3})(?![a-z0-9])/g;
function money(T, n) {
  const ms = [...n.matchAll(MONEY)].filter((m) => m[4] || m[2] || /^\d{1,3}(?:[.,]\d{3})+$/.test(m[1]) || /^\d{4,}$/.test(m[1])); if (ms.length !== 1) return null;
  const m = ms[0], tail = m[3] && /^(?:tr|trieu)$/.test(m[2] || "") ? m[3] : "", used = m[3] && !tail ? m[0].slice(0, m[0].length - m[3].length).trimEnd().length : m[0].length, v = parseMoney(m[4] || `${m[1]}${m[2] || ""}${tail}`); if (!(v >= 500)) return null;
  const a = T.slice(0, m.index), b = T.slice(m.index + used), A = norm(a), P = "^(?:(?:hom nay|hom qua|sang nay|trua nay|chieu nay|toi nay|toi qua|vua|moi|da|toi|minh|em|tui) )*", day = /\b(?:hom qua|toi qua)\b/.test(A) ? -1 : 0;
  const out = A.match(new RegExp(`${P}(chi|tieu|ton|mat|het|tra tien|tra|dong|nap|mua|an|uong|do xang|gui xe|photo|in)\\b`)), get = A.match(new RegExp(`${P}(nhan|thu|duoc cho|duoc tang|duoc thuong|luong|(?:me|ba|bo|ba me|bo me|gia dinh|nha) (?:cho|gui|chuyen))\\b`)); if (!out && !get) return null; if (/\b(?:bao nhieu|ngan sach|toi da|hay la|khong|gioi han|muc tieu|gi|nao)\b/.test(n)) return null;
  // "chi 50k ăn trưa" thì ghi chú là "ăn trưa"; "mua sách 120k" thì động từ cũng là nội dung.
  const keep = get ? !/^(?:nhan|thu)$/.test(get[1]) : !/^(?:chi|tieu|ton|mat|het|tra tien|tra)$/.test(out[1]), hit = get || out, head = keep ? a.slice(hit[0].length - hit[1].length) : a.slice(hit[0].length), note = `${head} ${b}`.replace(/\s+/g, " ").replace(/\s+(?:hết|het|mất|mat|tốn|ton|tiền|tien|là|la)(?=\s*$|\s+\d)/iu, "").replace(/^[\s,:-]*(?:cho|để|de|vào|vao|hết|mất|là)\s+/iu, "").replace(/^[\s,:;-]+|[\s,:;-]+$/g, "");
  const type = get ? "in" : "out"; return { act: "money", type, amount: v, cat: catOf(type, `${hit[1]} ${a} ${b}`), ...(day ? { day } : {}), ...(note ? { note } : {}) };
}
// Thời điểm nằm ở cuối hoặc đầu câu: lấy cụm dài nhất đọc trọn được. Trả { rest, w } hoặc null.
function edge(s, t, bare) {
  const at = [...s.matchAll(/[\s,]+/g)].map((m) => [m.index, m.index + m[0].length]), tidy_ = (x) => x.replace(/^[\s,;:-]+|[\s,;:-]+$/g, "").replace(/(?:^|\s)(?:vào|vao|lúc|luc|là|la|rằng|rang)$/iu, "").trim();
  for (const [i, j] of at) { const w = readWhen(s.slice(j), t, bare); if (w && tidy_(s.slice(0, i))) return { rest: tidy_(s.slice(0, i)), w }; }
  for (const [i, j] of [...at].reverse()) { const w = readWhen(s.slice(0, i), t, bare); if (w && tidy_(s.slice(j))) return { rest: tidy_(s.slice(j)).replace(/^(?:là|la|rằng|rang|thì|thi|phải|phai|nhớ|nho)\s+/iu, ""), w }; }
  return null;
}
const caps = (s) => s[0].toUpperCase() + s.slice(1), hhmm = (x) => `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
const due = /(?:^|[\s,]+)(?:(?:có |co )?(?:hạn nộp|han nop|hạn chót|han chot|hạn cuối|han cuoi|hạn|han|deadline|đến hạn|den han)(?:\s*(?:là|la|vào|vao|:))?|nộp trước|nop truoc|nộp vào|nop vao|trước|truoc)\s+/giu;
function task(T, n, ctx) {
  const m = n.match(/^(?:them|tao|ghi|nhap|note|ghi them)(?: (?:mot|1|cho toi|cho minh|cho em))* (viec can lam|viec|deadline|bai tap|cong viec|nhiem vu|task)\s*:?\s+(?=\S)/); if (!m) return null;
  let rest = T.slice(m[0].length).replace(/^["“”]|["“”]$/g, "").trim(), when = null; if (/\b(?:roi|sau do|dong thoi|va them|va tao|va mo|va nhac)\b/.test(norm(rest))) return null;
  for (const x of rest.matchAll(due)) { const w = readWhen(rest.slice(x.index + x[0].length), ctx.t); if (w) { when = w; rest = rest.slice(0, x.index).replace(/[\s,;:-]+$/, ""); break; } }
  if (!when) { const e = edge(rest, ctx.t); if (e) { when = e.w; rest = e.rest; } }
  // Còn chữ chỉ ngày giờ mà chưa tách được thì để AI đọc, không ghi thiếu hạn.
  if (!rest || (!when && /\b(?:han|deadline|mai|hom nay|tuan nay|tuan sau|cuoi tuan|thu (?:hai|ba|tu|nam|sau|bay|[2-7])|t[2-7]|cn|chu nhat|ngay \d+|thang \d+|\d{1,2}\/\d{1,2}|\d{1,2}\s*(?:h|gio|g)\b|nhac|moi ngay|hang tuan)\b/.test(norm(rest)))) return null;
  const name = m[1] === "bai tap" ? `Bài tập ${rest}` : caps(rest), c = courseIn(rest, ctx.courses);
  return { act: "task_add", title: name, ...(when ? { due: when.date, ...(when.time ? { time: when.time } : {}) } : {}), ...(c ? { course: "id:" + c.id, type: "hw" } : {}) };
}
// "Nhắc tôi gọi mẹ lúc 8h tối mai", "30 phút nữa nhắc tôi tắt bếp": một việc có giờ, app nhắc đúng giờ đó.
function remind(T, n, ctx) {
  const ago = /\b(\d{1,3}) (phut|tieng|gio) nua\b/, a = n.match(ago); let m = n.match(/^(?:hay |nho )?nhac (?:(?:toi|minh|em) )?(?:la |rang |nho )?/), rest = m ? T.slice(m[0].length) : "";
  if (!m && a && (m = n.match(/^(.+?) nhac (?:(?:toi|minh|em) )?(?:la |rang |nho )?/)) && m[1].replace(ago, "").replace(/\b(?:sau|khoang)\b|\s/g, "") === "") rest = `${T.slice(m[0].length)} ${m[1]}`;
  if (!rest.trim() || /\b(?:moi ngay|hang ngay|hang tuan|moi tuan|moi sang|moi toi|truoc \d+|roi|sau do)\b/.test(n)) return null;
  const r = norm(rest), b = r.match(ago); if (b) { const x = `${rest.slice(0, b.index)} ${rest.slice(b.index + b[0].length)}`.replace(/\s+/g, " ").replace(/^[\s,]+|[\s,]+$/g, "").replace(/\s+(?:sau|trong)$/iu, ""), at = ctx.m + +b[1] * (b[2] === "phut" ? 1 : 60); return x && at < 2880 ? { act: "task_add", title: caps(x), due: addDays(ctx.t, Math.floor(at / 1440)), time: hhmm(at % 1440), type: "personal", remind: 0 } : null; }
  const e = edge(rest, ctx.t, true); if (!e || !e.w.time) return null; const [h, k] = e.w.time.split(":").map(Number), c = courseIn(e.rest, ctx.courses);
  return { act: "task_add", title: caps(e.rest), due: e.w.date || (h * 60 + k > ctx.m ? ctx.t : addDays(ctx.t, 1)), time: e.w.time, type: "personal", remind: 0, ...(c ? { course: "id:" + c.id } : {}) };
}
// Tên môn nằm nguyên trong câu. Hai môn cùng khớp thì lấy tên dài hơn.
const courseIn = (s, cs) => { const n = ` ${words(s).join(" ")} `; return cs.filter((c) => { const w = words(c.name); return (w.length > 1 || /\bmon\b/.test(n)) && n.includes(` ${w.join(" ")} `); }).sort((a, b) => b.name.length - a.name.length)[0] || null; };
const clock = (h, m, late) => { let a = +h; if (a > 24) return null; if (late && a >= 7 && a <= 11) a += 12; if (a === 12 || a === 24) a = late ? 0 : 12; return `${String(a % 24).padStart(2, "0")}:${m === "ruoi" ? "30" : String(m || 0).padStart(2, "0")}`; };
const dayIn = (s, t) => { const w = s && readWhen(s.replace(/^(?:sáng|trưa|chiều|tối|đêm)\s+nay$/iu, "hôm nay").replace(/^(?:sáng|trưa|chiều|tối|đêm)\s+/iu, ""), t); return w && !w.time ? w.date : null; };

// ctx: { t: hôm nay, m: số phút từ 0 giờ, courses: [{ id, name, code }], tasks: việc chưa xong }. Trả { acts } hoặc { say, date } khi chắc chắn hiểu đúng; không chắc thì null để hỏi AI.
export function quick(text, ctx) {
  const { T, n } = tidy(text); if (!n || n.length > 160) return null; let m; const one = (act, x = {}) => ({ acts: [{ act, ...x }] });
  if ((m = n.match(/^(?:mo|vao|di toi|di den|chuyen (?:sang|toi|qua)|qua|xem|cho (?:toi|minh|em) xem) (?:(?:trang|muc|phan|tab) )?(.+)$/))) { const p = pageOf(m[1]); if (p) return one("open", { to: p }); const c = match(m[1].replace(/^mon (?:hoc )?/, ""), ctx.courses, 0.95); if (c.hit) return one("open", { to: "course", course: "id:" + c.hit.id }); }
  if ((m = n.match(/^(?:(?:bat dau|bat|mo|chay|dat|hen) (?:dong ho|pomodoro|hen gio|gio hoc|gio)(?: (?:hoc|tap trung))?|(?:bat dau )?(?:tap trung|hoc tap trung|hen gio|pomodoro))(?: (?:trong )?(\d{1,3}) ?(?:phut|p))?$/))) return one("timer", { do: "start", ...(m[1] ? { minutes: +m[1] } : {}) });
  if (/^tam dung(?: (?:dong ho|pomodoro|hen gio))?$/.test(n)) return one("timer", { do: "pause" }); if (/^(?:dung|tat|ket thuc) (?:dong ho|pomodoro|hen gio)$/.test(n)) return one("timer", { do: "stop" });
  if ((m = n.match(/^(bat|tat|chuyen sang|chuyen qua|doi sang|doi qua|de|dung) (?:che do|nen|giao dien|mau)(?: nen)? (toi|sang|ban dem)$/))) return one("settings", { theme: (m[2] === "sang") === (m[1] !== "tat") ? "light" : "dark" });
  if (/^(?:danh dau |doc )?(?:da )?(?:doc )?(?:het |tat ca |moi )?thong bao(?: da doc)?$/.test(n) && /doc/.test(n)) return one("notices_read");
  if (/^(?:hay |nho )?(?:sap xep|xep|lap|tinh) lai (?:toan bo |ca )?(?:lich|ke hoach)(?: (?:tu hoc|hoc tap|hoc|on thi|on))?(?: (?:tuan nay|tuan toi|tuan sau|cua (?:toi|minh|em)|cho (?:toi|minh|em)))*$/.test(n)) return one("replan");
  { // Số đo cơ thể: hiểu tại chỗ để không phải gửi cho AI.
    const kg = n.match(/\b(?:can nang|nang|can duoc|can)(?: cua (?:toi|minh|em))?(?: (?:la|hien tai|hom nay|bay gio|duoc))* (\d{2,3}(?:[.,]\d{1,2})?) ?(?:kg|ky|ki lo|ki|kilogam|can)?(?= |,|$)/), ws = n.match(/\bvong (?:bung|eo)(?: cua (?:toi|minh|em))?(?: (?:la|hien tai|hom nay|bay gio|duoc))* (\d{2,3}(?:[.,]\d)?) ?(?:cm|phan)?(?= |,|$)/);
    if ((kg || ws) && !/^(?:nang|can nang|can|vong (?:bung|eo)) *$/.test(n) && ![kg?.[0], ws?.[0]].filter(Boolean).reduce((s, x) => s.replace(x, " "), n).replace(/\b(?:hom nay|sang nay|toi nay|bay gio|toi|minh|em|tui|ghi|so do|va|con|hien tai|dang)\b/g, " ").replace(/[\s,.:;]+/g, "")) return one("body", { ...(kg ? { kg: kg[1].replace(",", ".") } : {}), ...(ws ? { waist: ws[1].replace(",", ".") } : {}) });
  }
  if ((m = n.match(/^(?:(?:toi qua|dem qua|hom qua) )?(?:(?:toi|minh|em) )?(?:di )?ngu (?:luc |tu )?(\d{1,2}) ?(?:gio|h|g|:) ?(\d{2}|ruoi)?(?: toi| dem| khuya)?[, ]+(?:va )?(?:(?:sang nay )?(?:thuc day|day|thuc)|den|toi) (?:luc )?(\d{1,2}) ?(?:gio|h|g|:) ?(\d{2}|ruoi)?(?: sang)?$/))) { const bed = clock(m[1], m[2], true), wake = clock(m[3], m[4]); if (bed && wake) return one("sleep", { bed, wake }); }
  { const x = money(T, n); if (x) { const { day, ...y } = x; return { acts: [{ ...y, ...(day ? { date: addDays(ctx.t, day) } : {}) }] }; } }
  { const r = tidy(text, false), x = r.n && (task(r.T, r.n, ctx) || remind(r.T, r.n, ctx)); if (x) return { acts: [x] }; }
  if (!/\b(?:chua|khong)\b/.test(n) && ((m = n.match(/^(?:(?:toi|minh|em) )?(?:(?:(?:da|vua|moi) )?(?:danh dau )?(?:(?:lam|nop) )?(?:xong|hoan thanh)|(?:da|vua|moi) (?:nop|lam)) (?:(?:viec|deadline) )?(.+?)(?: roi)?$/)) || (m = n.match(/^(?:danh dau )?(?:viec )?(.+?) (?:da )?(?:lam |nop )?(?:xong|hoan thanh)(?: roi)?$/)))) { const r = match(m[1], ctx.tasks, 0.8); if (r.hit) return one("task_done", { tasks: ["id:" + r.hit.id] }); }
  // Hỏi lịch của một ngày, deadline, tiến độ: tính được ngay từ dữ liệu.
  // Hỏi số liệu riêng: app tự tính, không gửi đi.
  if (/^(?:thang nay )?(?:(?:toi|minh|em) )?(?:da )?(?:chi tieu|chi|tieu|xai)(?: het)? (?:bao nhieu|may)(?: tien)?(?: (?:roi|(?:trong )?thang nay))?$|^(?:xem )?(?:chi tieu|thu chi)(?: cua (?:toi|minh|em))? thang nay$/.test(n)) return one("show", { what: "money" });
  if (/^(?:(?:toi|minh|em) )?(?:dang |hien tai )?nang (?:bao nhieu|may)(?: (?:kg|ky|ki|can))?$|^can nang (?:cua (?:toi|minh|em) )?(?:hien tai |bay gio )?(?:la )?(?:bao nhieu|may)$/.test(n)) return one("show", { what: "body" });
  if (/^(?:(?:tuan nay|dao nay|gan day) )?(?:(?:toi|minh|em) )?ngu (?:duoc )?(?:bao nhieu|may)(?: (?:tieng|gio))?(?: (?:moi|mot) (?:dem|ngay))?(?: tuan nay)?$/.test(n)) return one("show", { what: "sleep" }); if (/^(?:(?:toi|minh|em) )?(?:con|co) (?:bao nhieu|may) (?:the|flashcard)(?: nho)?(?: (?:den han|can on))?$/.test(n)) return one("show", { what: "cards" });
  if ((m = n.match(/^(?:xem )?(?:lich|lich hoc|thoi khoa bieu)(?: cua (?:toi|minh|em))? (.+)$/)) || (m = n.match(/^(.+?) (?:(?:toi|minh|em) )?(?:(?:can|phai|nen|se) )*(?:co|hoc|lam) ?(?:nhung |cac )?(?:lich gi|lich nao|lich|mon gi|mon nao|viec gi|tiet nao|tiet gi|gi)(?: khong| the| vay)?$/)) || (m = n.match(/^(?:(?:toi|minh|em) )(?:(?:can|phai|nen|se) )*(?:co|hoc|lam) ?(?:nhung |cac )?(?:lich gi|lich nao|mon gi|mon nao|viec gi|gi) (.+)$/))) { const i = n.indexOf(m[1]), d = dayIn(T.slice(i, i + m[1].length), ctx.t); if (d) return { say: "day", date: d }; }
  if (/^(?:(?:toi|minh|em) )?(?:con|co|dang con|dang co) (?:bao nhieu|may|nhung|cac) (?:deadline|bai tap|viec|han nop)(?: nao| gi)?(?: chua (?:xong|lam|nop))?$|^(?:deadline|han nop)(?: nao)? (?:sap toi|gan nhat|sap den han)$|^(?:sap toi )?co (?:deadline|han nop) (?:nao|gi)(?: khong| sap toi)?$/.test(n)) return { say: "due" };
  if (/^mon nao (?:dang |bi |dang bi )?cham(?: tien do)?(?: nhat)?$/.test(n)) return { say: "lag" }; if (/^(?:(?:toi|minh|em) )?(?:nen )?on mon nao truoc$/.test(n)) return { say: "first" }; if (/^(?:hom nay|toi nay) (?:(?:toi|minh|em) )?(?:phai |can )?tap (?:gi|bai gi)$/.test(n)) return { say: "fit" };
  return /\?|(?:^|\s)(?:à|hả|nhỉ|sao|chăng)\s*[.!]*$/iu.test(String(text).normalize("NFC")) ? null : busyOf(T, n, ctx);
}
// Báo bận: chỉ nhận khi cả câu nói về giờ bận. Câu có thêm việc khác, hoặc nêu rõ dời sang đâu, thì để AI đọc.
function busyOf(T, n, ctx) {
  if (/\?|\b(?:them|tao|xoa|sua|nhac|roi|sau do|dong thoi|mo|hay|neu|tai sao|vi sao|may gio|bao gio|khi nao|the nao|lam sao|co nen)\b|\b(?:doi|chuyen|xep|day)\b.*\b(?:sang|qua|vao|toi|len|xuong)\b/.test(n) || /(?:^| )(?:khong|gi)$|\bban (?:viec )?(?:gi )?(?:khong|gi)\b/.test(n)) return null;
  if (!/\bban\b|\bnghi\b|dot xuat|(?:khong|ko) (?:the )?(?:hoc|ranh)|chua (?:hoan thanh|lam xong|hoc xong|lam kip|hoc kip)|bo lo/.test(n)) return null;
  const r = parseBusy(T, ctx.t); if (!r) return null; if (r.intent === "missed") return { acts: [{ act: "catch_up", dates: r.dates }] };
  return { acts: [{ act: "busy", items: r.items.map((x) => ({ date: x.date, start: hhmm(x.start), end: hhmm(Math.min(1439, x.end)) })), title: r.intent === "rest" ? "Nghỉ" : "Bận", ...(r.unsure ? { note: r.unsure === "end" ? "Bạn chưa nói giờ kết thúc, tạm tính 2 tiếng." : "Bạn chưa nói giờ, tạm tính bận cả ngày." } : {}) }] };
}
// Không gọi được AI thì nới tay hơn: câu nào đọc ra giờ bận là nhận, câu hỏi gần giống thì trả lời bằng phép tính tại chỗ.
export function quickLoose(text, ctx) {
  const q = quick(text, ctx); if (q) return q; const { T, n } = tidy(text); if (!n) return null;
  if (!/\?|\b(?:khong|gi)$|\b(?:nao|may|bao nhieu|them|xoa|sua)\b/.test(`${n}${/\?/.test(text) ? "?" : ""}`) && parseBusy(T, ctx.t)) { const r = busyOf(T, `${n} ban`, ctx); if (r) return r; }
  if (/\b(?:them|xoa|sua|tao|ghi|doi|dat)\b/.test(n)) return null; if (/(?:sap xep|xep|lap) lai/.test(n)) return { acts: [{ act: "replan" }] };
  if (/van dap|hoi mieng|hoi bai|(?:hoi|kiem tra|do) (?:toi|em|minh|bai)\b.*(?:giong|mieng)|kiem tra mieng/.test(n) && !/\b(?:thi|lich)\b/.test(n)) return { acts: [{ act: "open", to: "oral" }] };
  if (/the duc|tap gym|tap gi|tap bai gi|bai tap bung|buoi tap/.test(n)) return { say: "fit" }; if (/\bhoc gi\b|(?:hom nay|toi nay)\b.*\b(?:hoc|lich|lam|co gi|thi)\b|\b(?:hoc|lich|viec)\b.*(?:hom nay|toi nay)/.test(n)) return { say: "day", date: ctx.t }; if (/deadline|han nop|bai tap/.test(n)) return { say: "due" }; if (/\b(?:cham|tut)\b/.test(n)) return { say: "lag" }; if (/on mon nao|uu tien/.test(n)) return { say: "first" };
  return null;
}

// ---- Hướng dẫn lệnh gửi cho AI. Test giữ cho phần này khớp với SPEC ở trên ----
export const GUIDE = `Ngày viết YYYY-MM-DD, giờ viết HH:MM kiểu 24 giờ. Mã của mục chép đúng trong ngoặc vuông ở DỮ LIỆU, ví dụ "V-1a2b"; mục vừa tạo trong cùng khối thì ghi tên. Trường có dấu * là bắt buộc, trường khác bỏ được.
MỞ VÀ XEM
open {to*, course, topic, doc, page}: mở trang. to là home, timetable, exams (lịch thi), plan (kế hoạch), courses, course | course-map | course-tutor | course-cards | course-notes | course-docs | course-tests | course-info (kèm course), topic (kèm topic), sheet (phiếu ôn thi, kèm course), practice (luyện đề), oral (vấn đáp), tasks, tasks-kanban, tasks-project (dự án nhóm), grades, grades-up (học cải thiện), grades-sim (mô phỏng điểm), grades-goal, grades-grad (tốt nghiệp), documents, doc (kèm doc, page), life (chi tiêu), life-work, life-sleep, life-acts, life-journal, fit, fit-body, fit-lib, stats, cards, notices, prefs. Khung cần sinh viên tự chọn tệp hoặc tự bấm: import-timetable (thời khóa biểu từ ảnh, PDF), import-grades (bảng điểm), import-ics, gmail (quét thư), calendar (gửi sang Google Calendar), upload (tải tài liệu), scheme (quy chế điểm), fit-form (thông số tập), week-review (tổng kết tuần).
show {what*, date, course}: app tự tính rồi hiện. Dùng cho dữ liệu riêng không gửi cho bạn: money (thu chi tháng này), sleep, body (cân nặng, vòng bụng), journal, acts (ngoại khóa), absent (chuyên cần), cards (thẻ đến hạn), day (mọi lịch của một ngày, kèm date).
VIỆC
task_add {title*, due, time, course, type, pri, est, desc, remind}: thêm việc. type: hw bài tập, group bài tập nhóm, big bài tập lớn, report báo cáo, talk thuyết trình, quiz kiểm tra, personal việc riêng. pri: 3 cao, 2 vừa, 1 thấp. est: số phút cần để làm. remind: nhắc trước hạn mấy phút, 0 là đúng giờ. "Nhắc tôi gọi mẹ 8h tối mai" là task_add có due, time, remind 0.
task_set {task*, title, due, time, course, type, pri, est, desc, remind, status}: sửa việc, chỉ ghi trường cần đổi. status: todo, doing, review, done.
task_done {tasks*}: đánh dấu xong. task_del {tasks*}: xóa. tasks là danh sách mã.
LỊCH
event_add {kind*, title, course, date, days, from, to, every, start*, end*, room, teacher, wage, note}: thêm lịch. kind: class học trên trường, work làm thêm, personal việc riêng có giờ như họp nhóm, busy bận cố định, busyflex bận nhưng nhường được, exam bài kiểm tra khác giữa kỳ và cuối kỳ. Một lần thì ghi date. Lặp hằng tuần thì ghi days (1 là thứ Hai, 7 là Chủ Nhật), from, to; không nói from, to thì bỏ, app lấy theo học kỳ. every 2 là cách tuần. wage là lương mỗi giờ.
event_set {event*, title, date, days, from, to, start, end, room, teacher, wage, note}: sửa lịch, lịch lặp thì sửa cả chuỗi. event_skip {event*, date*}: bỏ riêng buổi ngày đó, như lớp được nghỉ. event_move {event*, date*, to_date*, start, end}: dời riêng một buổi. event_del {event*}: xóa cả lịch.
exam_set {course*, which*, date*, time, room, minutes}: ghi hoặc đổi lịch thi. which: mid giữa kỳ, final cuối kỳ.
busy {items*, title, note}: báo bận hoặc nghỉ học, items là [{date*, start*, end*}]; app tự tìm chỗ mới cho buổi tự học bị trùng. Cả ngày là 00:00 đến 23:59. Sinh viên chỉ nói buổi mà không nói giờ thì lấy cả buổi, không hỏi lại: sáng 06:00 đến 12:00, trưa 11:00 đến 13:30, chiều 12:00 đến 18:00, tối 18:00 đến 23:59.
TỰ HỌC
ses_add {course*, topics, chapter, date, start, minutes}: thêm buổi tự học. Sinh viên không nói ngày giờ thì bỏ trống, app tìm chỗ rảnh.
ses_move {session*, date, start, end}: đổi buổi học sang đúng ngày giờ sinh viên nêu. ses_shift {sessions*}: dời mà chưa nói sang lúc nào, app tìm chỗ. catch_up {dates}: xếp học bù các buổi đã bỏ lỡ.
ses_done {sessions*, minutes}: ghi đã học xong. ses_del {sessions*}: bỏ buổi học.
replan {free, off, max, len, review, pace}: lập lại cả lịch tự học. free: [{days*, from*, to*}] là khung giờ rảnh mới của các thứ đó. off: các thứ nghỉ hẳn. max: số phút học tối đa mỗi ngày. len: số phút mỗi buổi. review: ôn trước ngày thi mấy ngày. pace: even rải đều, early học sớm nhất. Chỉ muốn sắp xếp lại thì để {}.
MÔN HỌC
term_add {name*, start, end, now}: thêm học kỳ, now true nếu là kỳ đang học. term_use {term*}: chuyển sang học kỳ khác.
course_add {name*, code, credits, teacher, level, difficulty, target}: thêm môn. level: nền tảng của sinh viên, 1 mất gốc đến 5 giỏi. difficulty: 1 rất dễ đến 5 rất khó. target: điểm mục tiêu hệ 10.
course_set {course*, name, code, credits, teacher, level, difficulty, target, status}: sửa môn. status: active đang học, done học xong, withdrawn rút môn. course_del {course*}: xóa môn.
topic_add {course*, chapter, titles*}: thêm chủ đề vào chương có số hoặc tên đó; chưa có chương thì app tạo. topic_set {topics, chapters, state*}: ghi mức đã học. state: new chưa học, doing đang học, done đã xong.
note_add {title, body*, course, topic}: ghi chú. absent {course*, date*, start, kind}: chuyên cần buổi học trên trường. kind: absent vắng, late đi trễ, excused có phép, present có mặt.
ĐIỂM
score {course*, part, score*}: ghi điểm. part là tên cột điểm như "Giữa kỳ", bỏ trống là điểm tổng kết. score từ 0 đến 10 hoặc điểm chữ.
weights {course*, items*}: khai các cột điểm, items là [{name*, w*}], w là phần trăm.
goal {gpa, grad, credits, week_hours, sleep_hours}: mục tiêu GPA học kỳ, GPA tốt nghiệp (hệ 4), tổng tín chỉ tốt nghiệp, số giờ học mỗi tuần, số giờ ngủ.
HỌC VÀ LUYỆN
timer {do*, minutes, course, session}: đồng hồ tập trung. do: start, pause, stop. study_log {minutes*, course, date, note}: ghi giờ đã học ngoài app.
teach {course*, topic, q*}: câu hỏi kiến thức của một môn; app tìm trong tài liệu của môn rồi giảng có dẫn trang. Ghi lại câu hỏi đầy đủ vào q.
quiz_make {course*, topics, chapters, n, types, level, minutes}: tạo đề. types: mcq trắc nghiệm, tf đúng sai, fill điền, calc tính toán, essay tự luận, apply vận dụng, case tình huống. level: 1 đến 4, 5 là đề thi tổng hợp.
oral {course, topics, cards, title, n, level, lang}: AI hỏi miệng, sinh viên trả lời bằng giọng nói. cards true là hỏi bằng thẻ nhớ đến hạn. title là chủ đề tự do khi không theo môn nào. lang en để luyện nói tiếng Anh.
cards_make {topic*, n}: AI tạo thẻ nhớ cho chủ đề. card_add {course*, q*, a*}: thêm một thẻ. lesson_make {topic*}: soạn bài giảng cho chủ đề.
ĐỜI SỐNG
money {type*, amount*, cat, date, note}: ghi thu chi. type: out chi, in thu. amount là số đồng. cat khi chi: Ăn uống, Nhà ở, Đi lại, Học phí, tài liệu, Giải trí, Mua sắm, Sức khỏe, Khác; khi thu: Gia đình, Lương làm thêm, Học bổng, Khác. budget {total, cats}: ngân sách mỗi tháng, cats là [{cat*, amount*}].
sleep {bed*, wake*, date}: giấc ngủ, date là ngày thức dậy. activity {name*, role, date, hours, points, done}: hoạt động ngoại khóa. journal {learned, stuck, next, date}: nhật ký học.
THỂ DỤC
body {kg, waist, date}: ghi cân nặng, vòng bụng. fit_start {}: bắt đầu buổi tập hôm nay. fit_move {date*, to_date*, start}: dời buổi tập. fit_skip {date*}: nghỉ buổi đó. fit_done {date, minutes, rpe}: ghi đã tập, rpe 1 dễ đến 4 quá sức. sport {name*, minutes*, hard, date}: ghi môn khác như chạy bộ, cầu lông. fit_on {on*}: bật, tắt lịch tập.
CÀI ĐẶT
settings {theme, focus, rest, name, school, major, ai}: theme light, dark, auto; focus và rest là số phút tập trung, nghỉ của đồng hồ; ai: default cân bằng, complex mạnh nhất. remind {type*, on*}: bật tắt cả một loại lời nhắc: class, study, fit, deadline, overdue, exam, doc, plan, review, conflict, risk, remind (lời nhắc đặt riêng). notices_read {}: đánh dấu đã đọc hết thông báo. backup {}: tải bản sao lưu. undo {}: hoàn tác việc trợ lý vừa làm.`;

// Ví dụ để sinh viên biết nói gì, theo từng nhóm.
export const CAN = [
  ["Việc và lời nhắc", ["Thêm việc nộp báo cáo hạn thứ 6", "Nhắc tôi gọi mẹ lúc 8h tối mai", "Xong bài tập chương 2 rồi", "Đổi hạn bài tập lớn sang 20/1"]],
  ["Lịch", ["Mai tôi bận từ 14h đến 17h", "Thứ 5 họp nhóm lúc 14h đến 16h", "Thứ 3 tuần này lớp được nghỉ", "Thi cuối kỳ môn này ngày 20/1 lúc 7h"]],
  ["Tự học", ["Dời buổi học tối nay sang mai", "Xếp cho tôi một buổi ôn chương 1", "Tôi chỉ rảnh 19h đến 21h các ngày trong tuần, lập lại lịch", "Tập trung 40 phút"]],
  ["Học và luyện", ["Hỏi miệng tôi 5 câu phần vừa học", "Tạo đề 10 câu trắc nghiệm chương 2", "Giải thích giúp tôi phần khó nhất của môn này", "Tạo 10 thẻ nhớ cho chủ đề đang học"]],
  ["Điểm", ["Giữa kỳ môn này được 8", "Tôi cần mấy điểm cuối kỳ để được 8?", "Đặt mục tiêu GPA 3,2"]],
  ["Đời sống", ["Chi 50k ăn trưa", "Tháng này tôi chi bao nhiêu?", "Tối qua ngủ 23h dậy 6h30", "Hôm nay tôi nặng 65 kg"]],
  ["Khác", ["Hôm nay học gì?", "Mở thời khóa biểu", "Bật chế độ tối", "Hoàn tác"]],
];
