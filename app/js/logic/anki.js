// Flashcard ra và vào Anki bằng tệp văn bản phân cách bằng tab. Có test.
const enc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// Công thức $…$ thành \(…\) để Anki vẽ bằng MathJax; phần chữ được thoát ký tự HTML.
export const toField = (s) => enc(String(s ?? "").replace(/\t/g, " ").trim()).replace(/\$\$([\s\S]+?)\$\$/g, (_, a) => `\\[${a.trim()}\\]`).replace(/(^|[^\\$])\$(?!\s)([^$\n]*?[^$\s])\$(?!\d)/g, (_, a, b) => `${a}\\(${b}\\)`).replace(/\r?\n/g, "<br>");
const q = (s) => `"${String(s).replace(/"/g, '""')}"`, tag = (s) => String(s || "").normalize("NFC").trim().replace(/[\s:]+/g, "_");
// decks: [{ course, title, cards: [{ id, q, a }] }]. Mã thẻ cố định nên nhập lại thì Anki cập nhật, không nhân đôi.
export function toAnki(decks, root = "AI Student Life OS") {
  const rows = decks.flatMap((d) => d.cards.map((c) => [c.id, toField(c.q), toField(c.a), [root, d.course, d.title].filter(Boolean).map((x) => String(x).replace(/::/g, ":")).join("::"), tag(d.course)].map(q).join("\t")));
  return ["#separator:tab", "#html:true", "#guid column:1", "#deck column:4", "#tags column:5", ...rows].join("\n") + "\n";
}

const dec = (s) => String(s).replace(/<br\s*\/?>|<\/(?:div|p|li)>/gi, "\n").replace(/<img[^>]*>/gi, "[hình]").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\n{3,}/g, "\n\n").trim();
const math = (s) => s.replace(/\\\[([\s\S]+?)\\\]/g, (_, a) => `$${a.trim().replace(/\s*\n\s*/g, " ")}$`).replace(/\\\(([\s\S]+?)\\\)/g, (_, a) => `$${a.trim()}$`);
// Tách bảng có ô bọc trong dấu ngoặc kép, ô có thể xuống dòng.
export function rowsOf(text, sep) {
  const out = []; let row = [], cur = "", inq = false, start = true;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (inq) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else inq = false; } else cur += c; continue; }
    if (c === '"' && start) { inq = true; start = false; } else if (c === sep) { row.push(cur); cur = ""; start = true; } else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); out.push(row); row = []; cur = ""; start = true; } else { cur += c; start = false; } }
  if (cur || row.length) { row.push(cur); out.push(row); }
  return out;
}
const SEP = { tab: "\t", comma: ",", semicolon: ";", pipe: "|", colon: ":", space: " " };
// Đọc tệp Anki, CSV hoặc chữ dán. Trả về [{ q, a, deck }].
export function fromAnki(text) {
  let t = String(text || "").replace(/^\uFEFF/, ""), sep = null, skip = new Set(), deck = null; const L = t.split("\n"), head = []; while (L.length && /^#[a-z ]+:/i.test(L[0])) head.push(L.shift().trim()); t = L.join("\n");
  for (const h of head) { const [k, v] = [h.slice(1, h.indexOf(":")).toLowerCase(), h.slice(h.indexOf(":") + 1).trim()]; if (k === "separator") sep = SEP[v.toLowerCase()] || v[0] || null; else if (/ column$/.test(k)) { skip.add(+v - 1); if (k === "deck column") deck = +v - 1; } }
  const first = L.find((x) => x.trim()) || ""; sep ||= first.includes("\t") ? "\t" : first.includes(";") ? ";" : first.includes("|") ? "|" : ",";
  return rowsOf(t, sep).map((r) => ({ f: r.filter((_, i) => !skip.has(i)), deck: deck != null ? (r[deck] || "").split("::").pop() : "" })).filter((r) => r.f[0]?.trim() && r.f[1]?.trim()).map((r) => ({ q: math(dec(r.f[0])).slice(0, 1500), a: math(dec(r.f.slice(1).filter((x) => x.trim()).slice(0, 1).join("\n"))).slice(0, 3000), deck: r.deck })).filter((c) => c.q && c.a);
}
