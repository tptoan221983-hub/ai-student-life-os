// Markdown + công thức + dẫn nguồn, đã lọc an toàn. Nội dung từ AI không bao giờ được chèn thẳng thành HTML.
import { marked } from "../vendor/marked.js";
import DOMPurify from "../vendor/purify.js";
import katex from "../vendor/katex/katex.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// Không dùng lookbehind trong toàn bộ mã: Safari trước 16.4 gặp là không mở được trang.
const TWICE = /(^|[^\\])\\\\(?=(?:d?frac|tfrac|sqrt|sum|int|oint|prod|lim|cdot|times|div|pm|le|ge|leq|geq|neq|approx|equiv|infty|partial|nabla|Delta|Sigma|Omega|Phi|Psi|alpha|beta|gamma|delta|epsilon|varepsilon|theta|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|varphi|chi|psi|omega|eta|left|right|text|mathrm|mathbf|vec|overline|underline|hat|bar|dot|sin|cos|tan|log|ln|max|min|to|rightarrow|Rightarrow|begin|end)(?![A-Za-z]))/g;
let OUT = "htmlAndMathml";
// Tệp tải về không mang theo phông KaTeX: vẽ công thức bằng MathML, trình duyệt nào cũng in được.
export const withMathml = (f) => { OUT = "mathml"; try { return f(); } finally { OUT = "htmlAndMathml"; } };
export const tex = (t, block = false) => { try { return katex.renderToString(String(t).replace(TWICE, "$1\\").replace(/^\s*\$+|\$+\s*$/g, ""), { displayMode: block, output: OUT, throwOnError: false, trust: false, strict: "ignore", maxExpand: 200, maxSize: 20 }); } catch { return `<code>${esc(t)}</code>`; } };

const KEEP = { ALLOWED_TAGS: "p br hr h1 h2 h3 h4 h5 h6 strong em b i u s del sub sup blockquote ul ol li code pre table thead tbody tr th td a span mark".split(" "), ALLOWED_ATTR: ["href", "title", "colspan", "rowspan", "start", "align"], ALLOWED_URI_REGEXP: /^https:\/\//i };
const CITE = /\[\[\s*([^\[\]]{2,160}?)\s*\]\]/g;
const ONE = /([A-Za-z0-9]+)\s*:\s*(\d{1,4})(?:\s*[-–]\s*(\d{1,4}))?/g;

export function render(src, docName = () => null) {
  const slot = [], hold = (h) => `\u0002${slot.push(h) - 1}\u0003`;
  let s = String(src ?? "").replace(/[\u0002\u0003]/g, "");
  s = s.replace(/```svg\s*([\s\S]*?)(```|$)/g, (_, body, end) => {
    if (!end) return hold('<p class="dgm-wait">Đang vẽ sơ đồ…</p>');
    let v = body.trim(); if (!/^<svg[\s>]/.test(v)) return "";
    if (!/xmlns=/.test(v)) v = v.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
    return "\n\n" + hold(`<img class="dgm" alt="Sơ đồ minh họa" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(v)}">`) + "\n\n";
  });
  s = s.replace(/```[\s\S]*?(```|$)|`[^`\n]+`/g, (m) => hold(m.startsWith("```") ? `<pre><code>${esc(m.replace(/^```[^\n]*\n?|```$/g, ""))}</code></pre>` : `<code>${esc(m.slice(1, -1))}</code>`));
  s = s.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g, (_, a, b) => hold(`<div class="tex">${tex(a ?? b, true)}</div>`))
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, a) => hold(tex(a)))
    .replace(/(^|[^\\$\w])\$(?!\s)([^$\n]{0,399}?[^$\s])\$(?!\d)/g, (_, a, b) => a + hold(tex(b)));
  s = s.replace(CITE, (m, body) => {
    const out = []; let x; ONE.lastIndex = 0;
    while ((x = ONE.exec(body))) { const n = docName(x[1]); if (n) out.push(`<button type="button" class="src" data-d="${esc(x[1])}" data-p="${x[2]}">${esc(n.name)}, ${esc(n.unit)} ${x[2]}${x[3] ? "–" + x[3] : ""}</button>`); }
    return out.length ? hold(out.join(" ")) : "";
  });
  s = s.replace(/\*\*\s*Bổ sung(?: ngoài tài liệu)?\s*:?\s*\*\*\s*:?/gi, () => hold('<span class="extra">Bổ sung, không có trong tài liệu</span>') + " ");
  let h = DOMPurify.sanitize(marked.parse(s, { async: false, gfm: true, breaks: false }), KEEP);
  h = h.replace(/<table/g, '<div class="scroll"><table').replace(/<\/table>/g, "</table></div>").replace(/<a /g, '<a target="_blank" rel="noopener noreferrer" ');
  for (let i = 0; i < 3 && /\u0002\d+\u0003/.test(h); i++) h = h.replace(/<p>\s*\u0002(\d+)\u0003\s*<\/p>/g, (m, k) => (/^<(div|img|pre|p)/.test(slot[k]) ? slot[k] : `<p>${slot[k]}</p>`)).replace(/\u0002(\d+)\u0003/g, (_, k) => slot[k]);
  return h;
}
// Văn bản ngắn có thể chứa công thức: tên khái niệm, đáp án.
export const inline = (s) => { const slot = []; const t = String(s ?? "").replace(/\\\((.+?)\\\)|\$\$?([^$\n]+?)\$\$?/g, (_, a, b) => `\u0002${slot.push(tex(a ?? b)) - 1}\u0003`); return esc(t).replace(/\n/g, "<br>").replace(/\u0002(\d+)\u0003/g, (_, k) => slot[k]); };
