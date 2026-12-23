// Tạo app/sw.js: danh sách tệp để app mở được khi mất mạng, kèm mã phiên bản tính từ nội dung.
// Chạy lại sau mỗi lần sửa app/: npm run sw
import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
const APP = fileURLToPath(new URL("../app/", import.meta.url));
// Hai bộ giải mã dự phòng chỉ dùng khi trình duyệt chặn WebAssembly: tải khi cần.
const SKIP = (f) => f === "sw.js" || f.endsWith("_nowasm_fallback.js") || f.endsWith("LICENSES.txt") || f === "icons/512m.png";
const walk = (d) => readdirSync(APP + d).flatMap((n) => (statSync(APP + d + n).isDirectory() ? walk(d + n + "/") : [d + n]));
export function build() {
  const files = walk("").filter((f) => !SKIP(f)).sort(), h = createHash("sha256");
  for (const f of files) h.update(f + "\0").update(readFileSync(APP + f));
  return `// Tạo bằng npm run sw, đừng sửa tay. Phục vụ mọi tệp từ cùng một phiên bản, nên app mở được khi mất mạng.
const V = "slos-${h.digest("hex").slice(0, 12)}", FILES = ${JSON.stringify(["./", ...files.filter((f) => f !== "index.html")])};
const ROOT = new URL("./", self.location);
self.addEventListener("install", (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("slos-") && k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("message", (e) => { if (e.data === "skip") self.skipWaiting(); });
self.addEventListener("notificationclick", (e) => {
  const to = String(e.notification.data?.to || "notices"); e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => { const w = ws.find((x) => x.url.startsWith(ROOT.href)); if (!w) return self.clients.openWindow(ROOT.href + "#" + to); w.postMessage({ go: to }); return w.focus(); }));
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== ROOT.origin || !u.pathname.startsWith(ROOT.pathname)) return;
  e.respondWith(caches.open(V).then(async (c) => {
    const page = e.request.mode === "navigate", hit = await c.match(page ? "./" : e.request, { ignoreSearch: true }); if (hit) return hit;
    const r = await fetch(e.request); if (r.ok && !page) c.put(e.request, r.clone()); return r;
  }));
});
`;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const s = build(); writeFileSync(APP + "sw.js", s); console.log("Đã tạo app/sw.js,", s.match(/"slos-(\w+)"/)[1]); }
