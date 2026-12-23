// Kho trên thiết bị, dùng khi trang chạy ngoài Claude (GitHub Pages hoặc máy chủ riêng).
// Bản ghi và tệp gốc nằm trong IndexedDB của trình duyệt này, không gửi đi đâu, không đồng bộ sang máy khác.
const NAME = "slos", ROWS = "rows", FILES = "files", OLD = "slos:v1";
let conn = null, kept = false;

const open = () => (conn ||= new Promise((ok, no) => {
  const r = indexedDB.open(NAME, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore(ROWS); r.result.createObjectStore(FILES); };
  r.onsuccess = () => { const d = r.result, lose = () => { conn = null; }; d.onversionchange = () => { d.close(); lose(); }; d.onclose = lose; ok(d); };
  r.onerror = () => { conn = null; no(r.error); };
}));
const code = (e) => ({ code: e?.name === "QuotaExceededError" ? "quota_exceeded" : e?.name === "DataCloneError" ? "invalid_argument" : "unavailable", message: e?.message || "" });
// Một giao dịch cho một việc. Điện thoại có thể cắt kết nối kho khi app nằm nền: mở lại rồi thử thêm một lần.
async function run(where, write, job, again = true) {
  let d; try { d = await open(); } catch (e) { throw code(e); }
  try {
    return await new Promise((ok, no) => {
      const t = d.transaction(where, write ? "readwrite" : "readonly", write ? { durability: "strict" } : undefined), q = job(t.objectStore(where));
      t.oncomplete = () => ok(q?.result); t.onabort = () => no(t.error || q?.error); t.onerror = () => {};
    });
  } catch (e) {
    if (again && ["InvalidStateError", "UnknownError", "TransactionInactiveError"].includes(e?.name)) { conn = null; return run(where, write, job, false); }
    throw code(e);
  }
}
const span = (n) => IDBKeyRange.bound([n], [n, []]);
async function all(n) { // khóa và giá trị phải lấy trong cùng một giao dịch
  let keys; const vals = await run(ROWS, false, (o) => { const k = o.getAllKeys(span(n)); k.onsuccess = () => { keys = k.result; }; return o.getAll(span(n)); });
  return keys.map((k, i) => [k[1], vals[i]]);
}

export async function openDevice() {
  await open();
  const subs = new Map(), wire = "BroadcastChannel" in globalThis ? new BroadcastChannel("slos") : null;
  const tell = async (n) => { const s = subs.get(n); if (!s?.size) return; const r = await all(n).catch(() => null); if (r) s.forEach((f) => f(r, true)); };
  if (wire) wire.onmessage = (e) => tell(e.data);
  const done = (n) => { wire?.postMessage(n); tell(n); if (!kept) { kept = true; navigator.storage?.persist?.().catch(() => {}); } };
  const be = {
    kind: "own",
    watch: (n, next, err) => { const s = subs.get(n) || subs.set(n, new Set()).get(n); s.add(next); all(n).then((r) => s.has(next) && next(r, true), (e) => s.has(next) && err?.(e)); return () => s.delete(next); },
    get: async (n, k) => (await run(ROWS, false, (o) => o.get([n, k]))) ?? null,
    set: async (n, k, v) => { await run(ROWS, true, (o) => o.put(v, [n, k])); done(n); },
    del: async (n, k) => { await run(ROWS, true, (o) => o.delete([n, k])); done(n); },
    all,
    // Tệp lưu dạng ArrayBuffer: Safari cũ làm hỏng Blob nằm trong IndexedDB.
    putFile: async (id, f) => { const buf = await f.arrayBuffer(); await run(FILES, true, (o) => o.put({ buf, type: f.type }, id)); },
    getFile: async (id) => { const x = await run(FILES, false, (o) => o.get(id)); return x ? new Blob([x.buf], { type: x.type }) : null; },
    dropFile: (id) => run(FILES, true, (o) => o.delete(id)),
    clearFiles: () => run(FILES, true, (o) => o.clear()),
    countFiles: () => run(FILES, false, (o) => o.count()),
  };
  // Bản đầu lưu trong localStorage: chuyển sang kho mới rồi mới xóa bản cũ.
  let old = null; try { old = JSON.parse(localStorage.getItem(OLD) || "null"); } catch { /* bản cũ hỏng thì bỏ qua */ }
  if (old && typeof old === "object") { for (const [n, rows] of Object.entries(old)) for (const [k, v] of Object.entries(rows || {})) if (!(await be.get(n, k))) await be.set(n, k, v); try { localStorage.removeItem(OLD); } catch { /* trình duyệt chặn */ } }
  return be;
}
