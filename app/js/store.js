// Kho dữ liệu thống nhất cho mọi trang và mọi agent.
// Dữ liệu thật: DB của Claude, nhánh riêng data/users/<id>/os/<bảng>/<id>, chỉ chủ tài khoản đọc được.
// Chạy ngoài Claude: IndexedDB của trình duyệt này (device.js).
// Dữ liệu mẫu: chỉ nằm trong bộ nhớ, không bao giờ ghi vào kho.
import { uid, clone } from "./util.js";
import { openDevice } from "./device.js";

const nsCache = {};
export const inClaude = () => !!globalThis.claude?.use;
// Ngoài Claude chỉ còn AI, và chỉ khi người dùng đã nhập khóa API của mình.
const alone = async (n) => { if (n !== "sample") return null; const k = await import("./key.js"); return k.key() ? k.sample : null; };
export const use = (n) => (inClaude() ? (nsCache[n] ||= Promise.resolve().then(() => claude.use(n)).catch(() => null)) : alone(n));

export const S = { mode: "boot", uid: null, ver: 0, saving: 0, failed: [], slow: false, reason: "", deny: false, left: 0 };
const listeners = new Set();
let frame = 0;
export const bump = () => { S.ver++; if (!frame) frame = requestAnimationFrame(() => { frame = 0; listeners.forEach((f) => f()); }); };
export const onStore = (f) => { listeners.add(f); return () => listeners.delete(f); };

let be = null, wrote = false, seq = 0;
const cols = new Map(), pend = new Map(), docs = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// ---- Hai loại kho ----
function realBackend(db, id) {
  const col = (n) => db.collection(`data/users/${id}/os/${n}`);
  return {
    kind: "real",
    watch: (n, next, err) => col(n).onSnapshot((s) => next(s.docs.map((d) => [d.id, d.data()]), !s.metadata.fromCache), err),
    get: async (n, k) => { const s = await col(n).doc(k).get(); return s.exists ? s.data() : null; },
    set: (n, k, v) => col(n).doc(k).set(v),
    del: (n, k) => col(n).doc(k).delete(),
    all: async (n) => (await col(n).get()).docs.map((d) => [d.id, d.data()]),
  };
}
export function memBackend(seed = {}, persistKey = null) {
  const m = new Map(Object.entries(seed).map(([n, v]) => [n, new Map(Object.entries(v))])), w = new Map();
  const t = (n) => m.get(n) || m.set(n, new Map()).get(n);
  const save = () => { if (persistKey) try { localStorage.setItem(persistKey, JSON.stringify(Object.fromEntries([...m].map(([n, x]) => [n, Object.fromEntries(x)])))); } catch { S.reason = "Trình duyệt không cho lưu thêm."; } };
  const tell = (n) => { save(); (w.get(n) || []).forEach((f) => f([...t(n)], true)); };
  return {
    kind: persistKey ? "local" : "demo",
    watch: (n, next) => { (w.get(n) || w.set(n, new Set()).get(n)).add(next); queueMicrotask(() => next([...t(n)], true)); return () => w.get(n).delete(next); },
    get: async (n, k) => clone(t(n).get(k)) ?? null,
    set: async (n, k, v) => { t(n).set(k, clone(v)); tell(n); },
    del: async (n, k) => { t(n).delete(k); tell(n); },
    all: async (n) => clone([...t(n)]),
  };
}

function setBackend(b, mode, id = null) {
  for (const c of cols.values()) { c.off?.(); c.wait.splice(0).forEach((f) => f()); }
  cols.clear(); docs.clear();
  b.no ||= ++seq; b.failed ||= [];
  be = b; S.mode = mode; S.uid = id; S.failed = b.failed; S.deny = false; wrote = false;
  bump();
}

export async function connect() {
  if (!inClaude()) {
    try { setBackend(await openDevice(), "own"); S.left = 0; } catch (e) { console.warn("Không mở được kho trên thiết bị:", e?.message || e?.code); localMode("Trình duyệt này không cho lưu lâu dài, có thể do đang mở cửa sổ ẩn danh. Những gì nhập ở đây có thể mất khi đóng trang."); }
    return;
  }
  const slow = setTimeout(() => { S.slow = true; bump(); }, 8000);
  const [db, user] = await Promise.all([use("db"), use("user")]);
  const id = user ? await user.id().catch(() => null) : null;
  clearTimeout(slow); S.slow = false;
  if (db && id) { setBackend(realBackend(db, id), "real", id); S.left = count(kept()); }
  else localMode(db ? "Chưa xác định được tài khoản. Đăng nhập Claude rồi mở lại trang." : "Chưa kết nối được kho dữ liệu của Claude. Thay đổi chỉ lưu tạm trong trình duyệt này.");
}
function localMode(reason) { setBackend(memBackend(kept(), "slos:v1"), "local"); S.reason = reason; bump(); }
// Nối lại từ chế độ lưu tạm. Trả về true khi đã vào được kho thật.
export async function reach() { for (const k of ["db", "user"]) delete nsCache[k]; await connect(); return S.mode === "real"; }

// ---- Dữ liệu nhập lúc chưa kết nối được, còn nằm trong trình duyệt này ----
function kept() { try { return JSON.parse(localStorage.getItem("slos:v1") || "{}") || {}; } catch { return {}; } }
const count = (j) => Object.entries(j).reduce((n, [k, r]) => n + (TABLES.includes(k) ? Object.keys(r).length : 0), 0);
const plain = (x) => !!x && typeof x === "object" && !Array.isArray(x);
// Gộp mà không mất gì của kho: mục trùng thì giữ bản trong kho, mục chưa có thì thêm vào.
export function union(a, b) {
  if (a == null) return b;
  if (Array.isArray(a) && Array.isArray(b)) { if (!b.every((x) => x?.id)) return a.length ? a : b; const ids = new Set(a.map((x) => x?.id)); return [...a, ...b.filter((x) => !ids.has(x.id))]; }
  if (plain(a) && plain(b)) { const o = { ...a }; for (const k of Object.keys(b)) o[k] = union(a[k], b[k]); return o; }
  return a;
}
export async function takeLeft() {
  const j = kept(), w = []; for (const [n, rows] of Object.entries(j)) if (TABLES.includes(n)) for (const [id, v] of Object.entries(rows)) w.push(change(n, id, (d) => union(d, v), { big: true }));
  const r = await Promise.allSettled(w), bad = r.find((x) => x.status === "rejected"); docs.clear(); if (bad) throw bad.reason; dropLeft(); return r.length;
}
export function dropLeft() { try { localStorage.removeItem("slos:v1"); } catch { /* trình duyệt chặn */ } S.left = 0; bump(); }
let back = null;
export function enterDemo(seed) { back = { be, mode: S.mode, id: S.uid, reason: S.reason }; setBackend(memBackend(seed), "demo"); }
export function exitDemo() { if (back) { const r = back.reason; setBackend(back.be, back.mode, back.id); S.reason = r; back = null; bump(); } }

// ---- Đọc ----
export function open(n) {
  let c = cols.get(n);
  if (c) return c;
  c = { m: new Map(), raw: new Map(), arr: null, ready: false, fresh: false, err: null, tries: 0, at: Date.now(), wait: [] };
  cols.set(n, c);
  if (be) listen(n, c, be);
  return c;
}
function listen(n, c, b) {
  c.off?.(); c.at = Date.now(); if (globalThis.document) setTimeout(() => cols.get(n) === c && !c.ready && bump(), LATE + 50);
  c.off = b.watch(n, (rows, fresh) => {
    if (cols.get(n) !== c) return;
    c.raw = new Map(rows); const next = new Map(rows);
    for (const p of [...b.failed, ...pend.values()]) if (p.be === b && p.n === n && !p.big) { const v = seen(p, c.raw.get(p.id)); if (v) next.set(p.id, v); else next.delete(p.id); }
    c.m = next; c.arr = null; c.err = null; c.tries = 0; c.ready = c.ready || fresh || rows.length > 0;
    if (fresh) { c.fresh = true; c.wait.splice(0).forEach((f) => f()); }
    bump();
  }, (e) => {
    // Luồng đọc bị ngắt: giữ những gì đang có, tự nối lại, không coi là kho trống.
    if (cols.get(n) !== c) return;
    c.err = e || { code: "unavailable" }; bump(); setTimeout(() => cols.get(n) === c && c.err && listen(n, c, b), Math.min(60000, 3000 * 2 ** c.tries++));
  });
}
const LATE = 10000;
export const list = (n) => { const c = open(n); return (c.arr ||= [...c.m].map(([id, d]) => ({ ...d, id }))); };
export const get = (n, id) => { const d = open(n).m.get(id); return d ? { ...d, id } : null; };
// Mở mọi bảng cùng lúc rồi mới xét. Xét tới đâu mở tới đó thì mỗi bảng phải chờ bảng trước trả lời, mở app chậm gấp chục lần.
export const ready = (...ns) => ns.map(open).every((c) => c.ready);
export const fresh = (n) => { const c = open(n); return c.fresh ? Promise.resolve() : new Promise((r) => c.wait.push(r)); };
// Có bảng chưa đọc được (lỗi, hoặc quá 10 giây chưa trả lời) thì trang phải nói rõ thay vì để trống.
export const stuck = () => S.mode === "real" && [...cols.values()].some((c) => !c.ready && (c.err || Date.now() - c.at > LATE));
export function reconnect() { for (const [n, c] of cols) if (c.err || !c.ready) { c.err = null; c.tries = 0; listen(n, c, be); } bump(); }

// ---- Ghi ----
// Mỗi tài liệu một hàng chờ, gộp các lần sửa liên tiếp. Sửa một phần thì đọc bản mới nhất trong kho rồi mới sửa,
// nên máy đang giữ bản cũ (điện thoại vừa mở lại) không đè mất thay đổi của máy kia.
// p.full: ghi cả tài liệu p.v. Ngược lại p.fns là các phép sửa chạy lần lượt trên bản lấy từ kho.
let running = 0; const queue = [];
const LATER = ["unavailable", "resource_exhausted", "rate_limited"], NEVER = ["invalid_argument", "permission_denied", "quota_exceeded", "revoked", "not_granted"];
async function tries(f) {
  for (let i = 0; ; i++) {
    try { return await f(); }
    catch (e) { if (i >= 3 || !LATER.includes(e?.code)) throw e; await sleep((e.code === "unavailable" ? 500 : 2200) * (i + 1) + Math.random() * 400); }
  }
}
// Phép sửa trả về undefined nghĩa là không đổi gì, trả về null nghĩa là xóa.
function run(fns, base) {
  let v = base ?? null;
  for (const f of fns) try { const r = f(v ? clone(v) : null); if (r !== undefined) { v = r ? clone(r) : null; if (v) delete v.id; } } catch (e) { console.error("Bỏ qua một phép sửa:", e?.message); }
  return v;
}
// Bản hiện trên màn hình khi hàng chờ chưa ghi xong.
const seen = (p, row) => (p.full ? p.v : p.busy ? run(p.fns.slice(p.used), p.out) : run(p.fns, row));
const keyOf = (b, n, id) => `${b.no}/${n}/${id}`;
function line(n, id, b, big) {
  const key = keyOf(b, n, id); let p = pend.get(key); if (p) return p;
  const i = b.failed.findIndex((x) => x.key === key); p = i >= 0 ? b.failed.splice(i, 1)[0] : { key, n, id, be: b, big, full: false, v: null, fns: [], rev: 0 };
  p.busy = false; p.done = new Promise((a, c) => { p.ok = a; p.no = c; }); p.done.catch(() => {});
  pend.set(key, p); queue.push(p); return p;
}
function change(n, id, how, { b = be, big = false, keep = false } = {}) {
  const p = line(n, id, b, big), fn = typeof how === "function"; p.rev++; p.keep ||= keep;
  if (!fn) { p.full = true; p.v = how; p.fns = []; } else if (p.full) p.v = run([how], p.v); else p.fns.push(how);
  if (!big && b === be) { const c = open(n), v = fn ? run([how], c.m.get(id)) : how; if (v) c.m.set(id, v); else c.m.delete(id); c.arr = null; }
  S.saving = pend.size; bump(); pump(); return p.done;
}
async function push(p) {
  const col = () => (p.be === be && !p.big ? cols.get(p.n) : null);
  try {
    let v, raw;
    for (;;) {
      let base = null; if (!p.full) { base = await tries(() => p.be.get(p.n, p.id)); if (p.full) continue; }
      const rev = p.rev, all = p.full; v = all ? p.v : run(p.fns, base); p.used = p.fns.length; p.out = v; p.busy = true; raw = col()?.raw.get(p.id);
      if (all || !same(v, base)) await tries(() => (v === null ? p.be.del(p.n, p.id) : p.be.set(p.n, p.id, v)));
      p.busy = false; if (!p.full) p.fns.splice(0, p.used);
      if (p.rev === rev) break;
    }
    pend.delete(p.key); if (p.be === be) { wrote = true; S.deny = false; }
    // Trong lúc ghi mà kho báo về bản khác thì bản đó mới hơn.
    const c = col(); if (c) { const now = c.raw.get(p.id), x = same(now, raw) ? v : now; if (x) c.m.set(p.id, x); else c.m.delete(p.id); c.arr = null; }
    p.ok(v);
  } catch (e) {
    pend.delete(p.key); p.busy = false; p.e = e; if (!p.big || p.keep) p.be.failed.push(p);
    // Chưa ghi được lần nào mà bị từ chối thẳng: nhiều khả năng tài khoản chỉ có quyền xem trang này.
    if (p.be === be && !wrote && S.mode === "real" && !LATER.includes(e?.code) && e?.code !== "quota_exceeded") S.deny = true;
    p.no(e);
  }
}
function pump() { while (running < 3 && queue.length) { const p = queue.shift(); running++; push(p).finally(() => { running--; S.saving = pend.size; bump(); pump(); }); } }

const quietly = (p) => { p.catch(() => {}); return p; }; // lỗi ghi đã hiện ở thanh trên, nơi gọi không cần bắt lại
export function put(n, d) {
  const id = d.id || uid(), v = clone(d), cur = open(n).m.get(id); delete v.id;
  if (!cur) return quietly(change(n, id, v).then(() => id));
  const set = Object.keys(v).filter((k) => !same(v[k], cur[k])), drop = Object.keys(cur).filter((k) => !(k in v)); if (!set.length && !drop.length) return Promise.resolve(id);
  return quietly(change(n, id, (x) => { if (!x) return v; for (const k of set) x[k] = v[k]; for (const k of drop) delete x[k]; return x; }).then(() => id));
}
export const add = (n, d) => { const id = d.id || uid(), v = clone(d); delete v.id; change(n, id, v); return id; };
export const del = (n, id) => change(n, id, null);
export function mutate(n, id, fn) {
  const c = open(n), k = keyOf(be, n, id), idle = () => { try { return fn(c.m.has(id) ? clone(c.m.get(id)) : null) === undefined; } catch { return false; } };
  if (c.ready && !pend.has(k) && !be.failed.some((p) => p.key === k) && idle()) return Promise.resolve();
  return change(n, id, fn);
}
export const patch = (n, id, x) => mutate(n, id, (d) => (d ? { ...d, ...x } : undefined));
// Còn thay đổi thật chưa vào kho (kể cả khi đang xem dữ liệu mẫu) thì phải hỏi trước khi đóng trang.
const solid = (b) => b?.kind === "real" || b?.kind === "own";
export const unsaved = () => [...pend.values()].some((p) => solid(p.be)) || [be, back?.be].some((b) => solid(b) && b.failed.length > 0);
export const cutOff = () => S.mode === "real" && [...cols.values()].some((c) => c.err);
export const settled = () => Promise.allSettled([...pend.values()].map((p) => p.done));
export function retryFailed(auto) { const f = be.failed.filter((p) => !auto || !NEVER.includes(p.e?.code)); f.forEach((p) => line(p.n, p.id, p.be, p.big)); S.saving = pend.size; bump(); pump(); return Promise.allSettled(f.map((p) => p.done)); }
export function dropFailed() { const ns = new Set(be.failed.splice(0).map((p) => { if (p.big) docs.delete(`${p.n}/${p.id}`); return p.n; })); ns.forEach((n) => { const c = cols.get(n); if (!c) return; c.m = new Map(c.raw); for (const p of pend.values()) if (p.be === be && p.n === n && !p.big) { const v = seen(p, c.raw.get(p.id)); if (v) c.m.set(p.id, v); else c.m.delete(p.id); } c.arr = null; }); bump(); }
if (globalThis.document) { const again = () => be?.failed.length && document.visibilityState !== "hidden" && retryFailed(true); addEventListener("online", again); document.addEventListener("visibilitychange", again); setInterval(again, 20000); }

// ---- Tài liệu lớn: chỉ đọc khi cần, có nhớ tạm. again: hỏi lại kho, bỏ bản nhớ tạm ----
// Ghi hỏng thì nơi gọi tự xử lý. keep: giữ lại để ghi lại cùng các thay đổi khác, cho thứ không làm lại được.
export function load(n, id, again) { const k = `${n}/${id}`, b = be; if (again || !docs.has(k)) { const r = tries(() => b.get(n, id)); docs.set(k, r); r.catch(() => docs.get(k) === r && docs.delete(k)); } return docs.get(k); }
export async function store(n, id, how, keep) { const k = `${n}/${id}`, b = be; if (typeof how !== "function") docs.set(k, Promise.resolve(how)); const v = await change(n, id, typeof how === "function" || how === null ? how : clone(how), { b, big: true, keep }); if (b === be) docs.set(k, Promise.resolve(v)); bump(); return v; }

// ---- Xuất, nhập, xóa toàn bộ ----
export const TABLES = ["profile", "settings", "semesters", "courses", "course_syllabi", "course_topics", "learning_progress", "timetables", "tasks", "study_plans", "study_sessions", "documents", "document_chunks", "notes", "flashcards", "exams", "questions", "exam_attempts", "notifications", "pomodoro_sessions", "transactions", "sleep", "journal", "activities", "projects", "lessons", "chats", "ai_memory", "ai_decisions", "gpa_history", "attendance", "curriculum", "group_results", "fitness", "body_metrics", "workouts", "oral_sessions", "oral_answers"];
export async function exportAll(onStep) { const out = {}; for (const n of TABLES) { onStep?.(n); out[n] = Object.fromEntries(await be.all(n)); } return { app: "ai-student-life-os", version: 1, at: new Date().toISOString(), data: out }; }
// Kiểm tệp sao lưu trước khi hỏi và trước khi ghi: đúng app, đúng phiên bản, bỏ bảng lạ và dòng hỏng.
export function readBackup(j) {
  const obj = (x) => !!x && typeof x === "object" && !Array.isArray(x), rows = []; let bad = 0;
  if (j?.app !== "ai-student-life-os" || !obj(j.data)) throw new Error("Tệp này không phải bản sao lưu của AI Student Life OS.");
  if (j.version > 1) throw new Error("Bản sao lưu này do bản app mới hơn tạo ra. Tải lại trang để dùng bản mới rồi thử lại.");
  for (const n of TABLES) for (const [id, v] of Object.entries(obj(j.data[n]) ? j.data[n] : {})) if (obj(v) && /^(?!\.{1,2}$|__)[^/]{1,200}$/.test(id)) rows.push([n, id, v]); else bad++;
  if (!rows.length) throw new Error("Bản sao lưu này không có dữ liệu nào đọc được.");
  const at = new Date(j.at ?? NaN); return { rows, bad, at: Number.isNaN(+at) ? null : at };
}
export async function importAll({ rows }, onStep) { let k = 0; for (const [n, id, v] of rows) { await tries(() => be.set(n, id, v)); onStep?.(++k); } docs.clear(); return k; }
export async function wipe(onStep) { await settled(); be.failed.length = 0; let k = 0; for (const n of TABLES) for (const [id] of await be.all(n)) { await tries(() => be.del(n, id)); onStep?.(++k); } if (S.mode === "own") await be.clearFiles(); docs.clear(); cols.forEach((c) => c.off?.()); cols.clear(); if (S.mode !== "demo") { S.left = 0; tidyBrowser(); } bump(); return k; }
// Xóa cả phần để trong trình duyệt này (bản tạm, đồng hồ, bộ lọc), chỉ giữ lựa chọn sáng tối.
function tidyBrowser() { try { for (const k of Object.keys(localStorage)) if (k.startsWith("slos:") && k !== "slos:mode") localStorage.removeItem(k); } catch { /* trình duyệt chặn */ } }

// ---- Tệp gốc ----
const OK_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp", "application/pdf", "text/csv", "text/markdown", "text/plain", "application/json"];
const mem = new Map();
export const seedFile = (id, blob) => mem.set(id, blob);
export const MAX_FILE = 23 * 1048576; // tệp Office được bọc base64, phình 4/3, trần của kho là 32 MB
const b64 = async (blob) => { const u = new Uint8Array(await blob.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function saveFile(file) {
  if (S.mode === "own") { const id = "own" + uid(); await be.putFile(id, file); return { asset: id, wrap: false }; }
  if (S.mode !== "real") { const id = "mem" + uid(); mem.set(id, file); return { asset: id, wrap: false }; }
  const A = await use("assets");
  if (!A) { const id = "mem" + uid(); mem.set(id, file); return { asset: id, wrap: false, temp: true }; } // người được chia sẻ không có kho tệp: chỉ giữ chữ, tệp gốc mở được trong phiên này
  if (OK_TYPES.includes(file.type) && !/^text|json/.test(file.type)) { const r = await A.upload(file, { type: file.type }); return { asset: r.id, wrap: false }; }
  // Kho không nhận trực tiếp Word, PowerPoint, Excel: lưu trong một gói JSON, tải xuống sẽ mở lại đúng tệp gốc.
  const r = await A.upload(new Blob([JSON.stringify({ name: file.name, type: file.type, b64: await b64(file) })], { type: "application/json" }), { type: "application/json" });
  return { asset: r.id, wrap: true };
}
export async function fileBlob(v) {
  if (mem.has(v.asset)) return mem.get(v.asset);
  if (!v.asset || v.asset.startsWith("mem")) throw { code: "gone", message: "Tệp gốc không còn trong phiên này." };
  if (S.mode === "own" || v.asset.startsWith("own")) {
    const b = S.mode === "own" && v.asset.startsWith("own") ? await be.getFile(v.asset) : null; if (b) return b;
    throw { code: "gone", message: "Tệp gốc không nằm trong bản sao lưu. Bấm tải phiên bản mới và chọn lại tệp này để mở được trang gốc." };
  }
  const r = await fetch("/_blob/" + v.asset);
  if (!r.ok) throw { code: "gone", message: "Không tải được tệp gốc từ kho." };
  if (!v.wrap) return new Blob([await r.arrayBuffer()], { type: v.type });
  const j = await r.json(); return new Blob([unb64(j.b64)], { type: j.type || v.type });
}
export async function dropFile(id) { if (mem.delete(id)) return; if (S.mode === "own") return void (id?.startsWith("own") && (await be.dropFile(id))); if (S.mode !== "real") return; const A = await use("assets"); if (A) await A.delete(id); }
export async function usage() {
  if (S.mode === "own") { const e = await navigator.storage?.estimate?.().catch(() => null), files = await be.countFiles().catch(() => 0); return e?.quota ? { files, bytes: e.usage || 0, maxBytes: e.quota } : null; }
  if (S.mode !== "real") return null; const A = await use("assets"); if (!A) return null; try { return (await A.list()).usage; } catch { return null; } }
export async function saveAs(filename, data) {
  const D = await use("downloads");
  if (D) { await D.save({ filename, data }); return true; }
  if (inClaude()) throw { code: "unavailable", message: "Chế độ xem này không cho tải tệp." };
  const a = document.createElement("a"); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true;
}
