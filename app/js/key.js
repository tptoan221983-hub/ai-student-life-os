// AI cho bản chạy ngoài Claude: gọi thẳng Claude API bằng khóa của người dùng.
// Khóa nằm trong trình duyệt này, không vào bản sao lưu, và chỉ gửi tới api.anthropic.com.
const K = "slos:key", API = "https://api.anthropic.com/v1/messages";
const MODEL = { quick: "claude-haiku-5-5", default: "claude-sonnet-5-6", complex: "claude-opus-5-6" };
export const key = () => { try { return localStorage.getItem(K) || ""; } catch { return ""; } };
export const setKey = (v) => { if (v) localStorage.setItem(K, v); else localStorage.removeItem(K); };
export const looksOk = (v) => /^sk-ant-[\w-]{20,}$/.test(v);

const b64 = async (blob) => { const u = new Uint8Array(await blob.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
// Ảnh chụp từ điện thoại nặng nhiều MB: thu cạnh dài về 1568 điểm ảnh, đủ để đọc chữ.
async function picture(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const k = Math.min(1, 1568 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    const j = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.88));
    return { type: "image", source: { type: "base64", media_type: "image/jpeg", data: await b64(j) } };
  } catch { throw { code: "image_rejected" }; } finally { URL.revokeObjectURL(url); }
}
function why(status, e) {
  const m = String(e?.message || "");
  if (/credit balance|billing/i.test(m)) return "no_credit";
  if (status === 401 || status === 403) return "bad_key";
  if (status === 429) return "rate_limited";
  if (status === 413 || /too long|too large|maximum context/i.test(m)) return "prompt_too_large";
  if (status === 400 && /image/i.test(m)) return "image_rejected";
  return "unavailable";
}

export async function sample(input, { modelTier = "default", onText, signal, images } = {}) {
  const msgs = typeof input === "string" ? [{ role: "user", content: input }] : input.map((m) => ({ role: m.role, content: m.content }));
  if (images?.length) { const last = msgs.at(-1); last.content = [...(await Promise.all(images.map(picture))), { type: "text", text: last.content }]; }
  let r;
  try {
    r = await fetch(API, { method: "POST", signal, headers: { "content-type": "application/json", "x-api-key": key(), "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }, body: JSON.stringify({ model: MODEL[modelTier] || MODEL.default, max_tokens: 16000, stream: true, messages: msgs }) });
  } catch (e) { throw { code: e?.name === "AbortError" ? "cancelled" : "offline" }; }
  if (!r.ok) { const j = await r.json().catch(() => null); throw { code: why(r.status, j?.error), message: j?.error?.message }; }
  let text = "", stop = null, buf = ""; const rd = r.body.getReader(), dec = new TextDecoder();
  try {
    for (;;) {
      const { done, value } = await rd.read(); if (done) break;
      buf += dec.decode(value, { stream: true }); const parts = buf.split(/\r?\n\r?\n/); buf = parts.pop();
      for (const p of parts) {
        const d = p.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join(""); if (!d) continue;
        const j = JSON.parse(d);
        if (j.type === "content_block_delta" && j.delta?.type === "text_delta") { text += j.delta.text; onText?.({ text, delta: j.delta.text }); }
        else if (j.type === "message_delta") stop = j.delta?.stop_reason || stop;
        else if (j.type === "error") throw { code: j.error?.type === "overloaded_error" ? "unavailable" : why(0, j.error), message: j.error?.message, text };
      }
    }
  } catch (e) { throw e?.code && typeof e.code === "string" ? e : { code: e?.name === "AbortError" ? "cancelled" : "offline", text }; }
  if (stop === "refusal") throw { code: "refused", text };
  if (!text) throw { code: "empty_completion" };
  return { text, truncated: stop === "max_tokens" };
}
sample.limits = async () => ({ images: { maxCount: 5, maxInputBytes: 2e7, mediaTypes: ["image/png", "image/jpeg", "image/webp", "image/gif"] } });
