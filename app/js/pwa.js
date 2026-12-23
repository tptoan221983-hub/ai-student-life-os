// Bản chạy ngoài Claude: cài như một app, mở được khi mất mạng, và báo khi có bản mới.
import { toast } from "./ui.js";
import { unsaved, settled } from "./store.js";

const head = (tag, x) => document.head.append(Object.assign(document.createElement(tag), x));
// Trang chỉ được nói chuyện với chính nó và Claude API, để khóa API không bị gửi đi nơi khác.
head("meta", { httpEquiv: "Content-Security-Policy", content: "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' blob: data: https://api.anthropic.com; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'" });
head("link", { rel: "manifest", href: "manifest.webmanifest" }); head("link", { rel: "apple-touch-icon", href: "icons/180.png" }); head("link", { rel: "icon", href: "icons/192.png", type: "image/png" }); head("meta", { name: "theme-color", content: "#f3f5f8" });

const sw = navigator.serviceWorker;
if (sw) {
  const had = !!sw.controller; let gone = false;
  // Đổi sang bản mới chỉ khi người dùng bấm, để không mất chữ đang gõ.
  const tell = (w) => toast("App có bản mới", { action: "Cập nhật", ms: 60000, run: async () => { await settled(); if (!unsaved()) w.postMessage("skip"); } });
  sw.addEventListener("message", (e) => { if (e.data?.go) location.hash = e.data.go; }); // bấm vào thông báo thì mở đúng trang
  sw.addEventListener("controllerchange", () => { if (had && !gone) { gone = true; location.reload(); } });
  sw.register("sw.js").then((r) => {
    if (!r) return; // trình duyệt tắt chế độ ngoại tuyến
    if (r.waiting && sw.controller) tell(r.waiting);
    r.addEventListener("updatefound", () => { const w = r.installing; w?.addEventListener("statechange", () => w.state === "installed" && sw.controller && tell(w)); });
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && r.update().catch(() => {}));
  }, () => {});
}
