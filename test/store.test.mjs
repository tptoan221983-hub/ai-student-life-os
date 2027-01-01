// Lớp kho với nhiều máy cùng mở: mỗi "máy" là một bản store.js riêng, chung một máy chủ giả.
import test from "node:test"; import assert from "node:assert/strict";
globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms)), copy = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
function server(seed = {}) {
  const docs = new Map(Object.entries(seed).map(([k, v]) => [`data/users/u/os/${k}`, copy(v)])), cl = []; const S = { docs, sets: 0, gets: 0, fail: null, lag: 2, at: (k) => copy(docs.get(`data/users/u/os/${k}`)) };
  const rows = (c) => [...docs].filter(([k]) => k.startsWith(c + "/") && !k.slice(c.length + 1).includes("/")).map(([k, v]) => ({ id: k.split("/").pop(), exists: true, data: () => Object.freeze(copy(v)) }));
  const tell = (path) => cl.forEach((c) => !c.paused && c.subs.forEach((s) => path.startsWith(s.c + "/") && s.f({ docs: rows(s.c), metadata: { fromCache: false } })));
  S.client = () => {
    const me = { paused: false, subs: new Set() }; cl.push(me); me.resume = () => { me.paused = false; me.subs.forEach((s) => s.f({ docs: rows(s.c), metadata: { fromCache: false } })); };
    const doc = (p) => ({ get: async () => { await wait(S.lag); S.gets++; const v = docs.get(p); return { exists: v != null, data: () => copy(v) }; }, set: async (v) => { await wait(S.lag); if (S.fail) throw { code: S.fail, message: "" }; S.sets++; docs.set(p, copy(v)); tell(p); }, delete: async () => { await wait(S.lag); if (S.fail) throw { code: S.fail, message: "" }; docs.delete(p); tell(p); } });
    const db = { collection: (c) => ({ doc: (id) => doc(`${c}/${id}`), get: async () => ({ docs: rows(c) }), onSnapshot: (f) => { const s = { c, f }; me.subs.add(s); setTimeout(() => !me.paused && f({ docs: rows(c), metadata: { fromCache: false } }), me.slow || 0); return () => me.subs.delete(s); } }) };
    me.claude = { use: async (n) => (n === "db" ? db : n === "user" ? { id: async () => "u" } : null) }; return me;
  };
  return S;
}
let k = 0;
async function machine(srv, ...open) { const c = srv.client(); globalThis.claude = c.claude; const m = await import(`../app/js/store.js?may=${++k}`); await m.connect(); open.forEach((n) => m.open(n)); await wait(); return Object.assign(c, { m }); }

test("máy có bản cũ sửa một trường: không đè trường máy kia vừa sửa", async () => {
  const s = server({ "tasks/t1": { title: "Bài 1", due: "2026-12-25", status: "todo" } }), a = await machine(s, "tasks"), b = await machine(s, "tasks"); b.paused = true;
  await a.m.patch("tasks", "t1", { due: "2026-12-30", title: "Bài 1 mới" }); assert.equal(b.m.get("tasks", "t1").due, "2026-12-25");
  await b.m.patch("tasks", "t1", { status: "done" }); assert.deepEqual(s.at("tasks/t1"), { title: "Bài 1 mới", due: "2026-12-30", status: "done" }); assert.equal(b.m.get("tasks", "t1").due, "2026-12-30", "máy cũ cũng thấy bản đã gộp");
});
test("tài liệu gộp theo tuần: hai máy đánh dấu hai buổi, không mất buổi nào", async () => {
  const s = server({ "study_sessions/w": { items: { a: { st: 0 }, b: { st: 0 }, c: { st: 0 } } } }), x = await machine(s, "study_sessions"), y = await machine(s, "study_sessions"); y.paused = true;
  await x.m.mutate("study_sessions", "w", (d) => { d.items.a.st = 1; return d; }); await y.m.mutate("study_sessions", "w", (d) => { d.items.b.st = 1; return d; });
  assert.deepEqual(s.at("study_sessions/w").items, { a: { st: 1 }, b: { st: 1 }, c: { st: 0 } });
});
test("put cả tài liệu từ bản cũ: chỉ trường đổi được ghi, trường bỏ đi thì mất", async () => {
  const s = server({ "timetables/e": { title: "Toán", room: "A1", rule: { days: [1] }, skip: ["x"] } }), a = await machine(s, "timetables"), b = await machine(s, "timetables"); b.paused = true;
  await a.m.patch("timetables", "e", { room: "B2" }); const old = b.m.get("timetables", "e"), { rule, skip, ...rest } = old; await b.m.put("timetables", { ...rest, date: "2026-12-24" });
  assert.deepEqual(s.at("timetables/e"), { title: "Toán", room: "B2", date: "2026-12-24" });
});
test("máy kia đã xóa thì sửa một trường không làm sống lại", async () => {
  const s = server({ "tasks/t": { title: "x" } }), a = await machine(s, "tasks"), b = await machine(s, "tasks"); b.paused = true; await a.m.del("tasks", "t"); await b.m.patch("tasks", "t", { title: "y" }); assert.equal(s.at("tasks/t"), undefined); assert.equal(b.m.get("tasks", "t"), null);
});
test("hoàn tác sau khi xóa: tạo lại đủ tài liệu", async () => {
  const s = server({ "tasks/t": { title: "x", due: "1" } }), a = await machine(s, "tasks"), t = a.m.get("tasks", "t"); await a.m.del("tasks", "t"); await a.m.put("tasks", t); assert.deepEqual(s.at("tasks/t"), { title: "x", due: "1" });
});
test("sửa dồn dập: đủ mọi thay đổi, gộp lượt ghi, hiện ngay trên màn hình", async () => {
  const s = server({ "pomodoro_sessions/m": { items: [0] } }), a = await machine(s, "pomodoro_sessions"); const w = []; for (let i = 1; i <= 12; i++) w.push(a.m.mutate("pomodoro_sessions", "m", (d) => ({ items: [...(d?.items || []), i] })));
  assert.equal(a.m.get("pomodoro_sessions", "m").items.length, 13, "thấy ngay"); await Promise.all(w); assert.deepEqual(s.at("pomodoro_sessions/m").items, Array.from({ length: 13 }, (_, i) => i)); assert.ok(s.sets <= 4, `ghi ${s.sets} lượt`); assert.equal(a.m.S.saving, 0);
});
test("sửa khi dữ liệu chưa tải xong: không ghi đè bằng tài liệu rỗng", async () => {
  const s = server({ "notifications/m": { items: { a: 1 } } }), c = s.client(); c.slow = 400; globalThis.claude = c.claude; const m = await import(`../app/js/store.js?may=${++k}`); await m.connect(); m.open("notifications");
  await m.mutate("notifications", "m", (d) => ({ items: { ...(d?.items || {}), b: 2 } })); assert.deepEqual(s.at("notifications/m").items, { a: 1, b: 2 });
});
test("ghi hỏng: báo chưa lưu, bấm thử lại thì gộp vào bản mới nhất", async () => {
  const s = server({ "tasks/t": { title: "x", n: 1 } }), a = await machine(s, "tasks"), b = await machine(s, "tasks"); s.fail = "invalid_argument"; await a.m.patch("tasks", "t", { title: "y" }).catch(() => {}); assert.equal(a.m.S.failed.length, 1); assert.equal(s.at("tasks/t").title, "x");
  s.fail = null; await b.m.patch("tasks", "t", { n: 2 }); a.m.retryFailed(); await a.m.settled(); assert.deepEqual(s.at("tasks/t"), { title: "y", n: 2 }); assert.equal(a.m.S.failed.length, 0);
});
test("chuyển sang dữ liệu mẫu khi đang lưu: thay đổi thật vẫn vào kho thật, không lẫn hai bên", async () => {
  const s = server({ "tasks/t": { title: "x" } }), a = await machine(s, "tasks"); s.lag = 25; const n = []; for (let i = 0; i < 6; i++) n.push(a.m.put("tasks", { id: "n" + i, title: "việc " + i }));
  a.m.enterDemo({ tasks: { mau: { title: "mẫu" } } }); a.m.open("tasks"); await wait(5); await a.m.put("tasks", { id: "mau2", title: "mẫu 2" }); await wait(250);
  for (let i = 0; i < 6; i++) assert.equal(s.at("tasks/n" + i)?.title, "việc " + i); assert.equal(s.at("tasks/mau2"), undefined); assert.equal(a.m.get("tasks", "n0"), null, "dữ liệu thật không lẫn vào bản mẫu"); a.m.exitDemo(); a.m.open("tasks"); await wait(); assert.equal(a.m.get("tasks", "n5").title, "việc 5"); assert.equal(a.m.get("tasks", "mau2"), null);
});
test("đọc lại hội thoại từ máy chủ, không dùng bản nhớ cũ", async () => {
  const s = server({ "chats/c": { turns: [1] } }), a = await machine(s), b = await machine(s); assert.deepEqual((await a.m.load("chats", "c")).turns, [1]); await b.m.store("chats", "c", { turns: [1, 2, 3] }); assert.deepEqual((await a.m.load("chats", "c", true)).turns, [1, 2, 3]);
});
test("kho báo về giữa lúc ghi: mục vừa thêm không hiện hai lần", async () => {
  const s = server({ "transactions/m": { items: [{ id: "a" }] } }), a = await machine(s, "transactions"); s.lag = 15; let most = 0; const id = setInterval(() => (most = Math.max(most, a.m.get("transactions", "m").items.length)), 1);
  await a.m.mutate("transactions", "m", (d) => ({ items: [...(d?.items || []), { id: "b" }] })); await a.m.put("tasks", { id: "x", title: "x" }); await wait(30); clearInterval(id); assert.equal(most, 2); assert.equal(s.at("transactions/m").items.length, 2);
});
test("máy kia ghi đè sau mình: màn hình theo bản mới hơn", async () => {
  const s = server({ "tasks/t": { title: "x", n: 0 } }), a = await machine(s, "tasks"), b = await machine(s, "tasks"); const p = a.m.patch("tasks", "t", { n: 1 }); await p; await b.m.patch("tasks", "t", { n: 2 }); await wait(); assert.equal(a.m.get("tasks", "t").n, 2); assert.equal(b.m.get("tasks", "t").n, 2);
});
test("luồng đọc bị ngắt: không coi là kho trống, tự nối lại", async () => {
  const s = server({ "tasks/t": { title: "x" } }), c = s.client(); let hit = 0; const db0 = await c.claude.use("db"), col = db0.collection; db0.collection = (n) => { const o = col(n), on = o.onSnapshot; return { ...o, onSnapshot: (f, err) => { if (n.endsWith("/tasks") && !hit++) { setTimeout(() => err({ code: "unavailable" }), 0); return () => {}; } return on(f, err); } }; };
  globalThis.claude = c.claude; const m = await import(`../app/js/store.js?may=${++k}`); await m.connect(); m.open("tasks"); await wait(); assert.equal(m.ready("tasks"), false); assert.equal(m.stuck(), true); m.reconnect(); await wait(); assert.equal(m.ready("tasks"), true); assert.equal(m.stuck(), false); assert.equal(m.get("tasks", "t").title, "x");
});
test("bỏ thay đổi chưa lưu: màn hình về đúng bản trong kho", async () => {
  const s = server({ "tasks/t": { title: "x" } }), a = await machine(s, "tasks"); s.fail = "quota_exceeded"; await a.m.patch("tasks", "t", { title: "y" }).catch(() => {}); a.m.add("tasks", { id: "z", title: "z" }); await wait(); assert.equal(a.m.get("tasks", "t").title, "y"); assert.equal(a.m.S.failed.length, 2); a.m.dropFailed(); assert.equal(a.m.get("tasks", "t").title, "x"); assert.equal(a.m.get("tasks", "z"), null); assert.equal(a.m.S.failed.length, 0);
});
test("hai máy thay phiên sửa ngẫu nhiên 300 lần, một máy hay bị cũ: không mất và không nhân đôi", async () => {
  let seed = 7; const rnd = (n) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n; const s = server({ "study_sessions/w": { items: {} }, "tasks/t": { title: "0" }, "transactions/m": { items: [] } }), A = await machine(s, "study_sessions", "tasks", "transactions"), B = await machine(s, "study_sessions", "tasks", "transactions"); s.lag = 0;
  const want = { items: {}, list: new Set(), t: { title: "0" } };
  for (let i = 0; i < 300; i++) {
    const x = rnd(2) ? A : B, y = rnd(4); if (rnd(5) === 0) x.paused = true; else if (x.paused && rnd(3) === 0) x.resume();
    const ops = []; for (let j = 0; j <= rnd(3); j++) {
      if (y === 0) { const id = "s" + rnd(12); want.items[id] = i; ops.push(x.m.mutate("study_sessions", "w", (d) => ({ items: { ...(d?.items || {}), [id]: i } }))); }
      else if (y === 1) { const id = `${i}-${j}`; want.list.add(id); ops.push(x.m.mutate("transactions", "m", (d) => ({ items: [...(d?.items || []), { id }] }))); }
      else if (y === 2) { const f = "f" + rnd(6); want.t[f] = i; ops.push(x.m.patch("tasks", "t", { [f]: i })); }
      else { const f = "f" + rnd(6); want.t[f] = i + 0.5; ops.push(x.m.put("tasks", { ...x.m.get("tasks", "t"), id: "t", [f]: i + 0.5 })); }
    }
    await Promise.all(ops);
  }
  assert.deepEqual(s.at("study_sessions/w").items, want.items); assert.deepEqual(s.at("transactions/m").items.map((x) => x.id).sort(), [...want.list].sort()); assert.deepEqual(s.at("tasks/t"), want.t);
  A.resume(); B.resume(); await wait(); for (const m of [A.m, B.m]) { assert.deepEqual(m.get("tasks", "t"), { ...want.t, id: "t" }); assert.equal(m.get("transactions", "m").items.length, want.list.size); assert.equal(m.S.saving, 0); assert.equal(m.S.failed.length, 0); }
});
test("bản tạm trong trình duyệt gộp vào tài khoản: kho thắng khi trùng, mục mới được thêm", async () => {
  const mem = { "slos:v1": JSON.stringify({ settings: { main: { theme: "dark", onboarded: true } }, tasks: { t: { title: "tạm" }, n: { title: "mới" } }, transactions: { m: { items: [{ id: "a", amount: 9 }, { id: "b", amount: 2 }] } }, la: { x: {} } }) };
  globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v), removeItem: (k) => delete mem[k] };
  const s = server({ "settings/main": { theme: "light" }, "tasks/t": { title: "kho" }, "transactions/m": { items: [{ id: "a", amount: 1 }] } }), a = await machine(s, "tasks"); assert.equal(a.m.S.left, 4);
  s.fail = "quota_exceeded"; await assert.rejects(a.m.takeLeft()); assert.ok(mem["slos:v1"], "hỏng thì bản tạm còn"); s.fail = null; await a.m.takeLeft();
  assert.deepEqual(s.at("settings/main"), { theme: "light", onboarded: true }); assert.equal(s.at("tasks/t").title, "kho"); assert.equal(s.at("tasks/n").title, "mới"); assert.deepEqual(s.at("transactions/m").items, [{ id: "a", amount: 1 }, { id: "b", amount: 2 }]); assert.equal(s.at("la/x"), undefined); assert.equal(mem["slos:v1"], undefined); assert.equal(a.m.S.left, 0); assert.equal(a.m.get("tasks", "n").title, "mới"); delete globalThis.localStorage;
});
test("tài liệu lớn ghi hỏng: loại cần giữ thì ghi lại được, bỏ thì đọc đúng bản trong kho; loại thường không vướng hàng chờ", async () => {
  const s = server({ "oral_answers/a": { n: 1 } }), a = await machine(s, "tasks"); s.fail = "permission_denied";
  await assert.rejects(a.m.store("questions", "q", { n: 1 })); assert.equal(a.m.S.failed.length, 0); await assert.rejects(a.m.store("oral_answers", "b", { n: 2 }, true)); assert.equal(a.m.S.failed.length, 1); assert.equal(a.m.unsaved(), true);
  s.fail = null; await a.m.retryFailed(); assert.deepEqual(s.at("oral_answers/b"), { n: 2 }); assert.equal(a.m.S.failed.length, 0);
  s.fail = "permission_denied"; await assert.rejects(a.m.store("oral_answers", "a", { n: 9 }, true)); assert.equal((await a.m.load("oral_answers", "a")).n, 9); s.fail = null; a.m.dropFailed(); assert.equal((await a.m.load("oral_answers", "a")).n, 1);
});
