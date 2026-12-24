// Mọi khối html`…` phải đóng đủ thẻ. Thiếu một <//> thì lần vẽ đầu vẫn hiện, lần vẽ sau hỏng cả trang.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../app/js/", import.meta.url));
const files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(d + f.name + "/") : f.name.endsWith(".js") ? [d + f.name] : []));

// Lấy các khối html`…` trong mã nguồn: mỗi khối là danh sách đoạn chữ nằm giữa các ${…}.
export function templates(src) {
  const out = [];
  function code(i, end) { // đọc mã cho tới dấu } đóng (end = "}") hoặc hết tệp
    let depth = 0, last = ""; // last: ký tự có nghĩa gần nhất, để biết dấu / là phép chia hay biểu thức chính quy
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      if (src.startsWith("//", i)) { i = src.indexOf("\n", i); if (i < 0) return src.length; continue; }
      if (src.startsWith("/*", i)) { i = src.indexOf("*/", i) + 2; continue; }
      if (c === '"' || c === "'") { for (i++; src[i] !== c; i++) if (src[i] === "\\") i++; i++; last = "x"; continue; }
      if (c === "`") { i = tpl(i, /(^|[^\w$])html$/.test(src.slice(Math.max(0, i - 6), i))); last = "x"; continue; }
      if (c === "/" && (/[(,=:[!&|?{};~+\-*%<>^]/.test(last) || !last || /(^|[^\w$.])(return|typeof|case|in|of)\s*$/.test(src.slice(Math.max(0, i - 12), i)))) { let cls = false; for (i++; src[i] !== "/" || cls; i++) { if (src[i] === "\\") i++; else if (src[i] === "[") cls = true; else if (src[i] === "]") cls = false; } i++; while (/[a-z]/.test(src[i])) i++; last = "x"; continue; }
      if (c === "{") depth++; else if (c === "}") { if (!depth && end) return i + 1; depth--; }
      last = c; i++;
    }
    return i;
  }
  function tpl(i, isHtml) { // đọc một khối `…`, i đang ở dấu ` mở
    const at = i, parts = [""]; i++;
    while (src[i] !== "`") { if (src[i] === "\\") { parts[parts.length - 1] += src.slice(i, i + 2); i += 2; } else if (src.startsWith("${", i)) { i = code(i + 2, "}"); parts.push(""); } else parts[parts.length - 1] += src[i++]; }
    if (isHtml) out.push({ line: src.slice(0, at).split("\n").length, parts }); return i + 1;
  }
  code(0); return out;
}

// Đếm thẻ mở và đóng theo đúng cách htm đọc. ${…} trong thẻ được thay bằng \0.
export function unclosed(parts) {
  const s = parts.join("\0"), stack = []; let i = 0;
  while (i < s.length) {
    if (s.startsWith("<!--", i)) { i = s.indexOf("-->", i) + 3; continue; }
    if (s[i] !== "<") { i++; continue; }
    const close = s[i + 1] === "/"; let j = i + 1, q = "", self = false;
    for (; j < s.length && (q || s[j] !== ">"); j++) { if (q) { if (s[j] === q) q = ""; } else if (s[j] === '"' || s[j] === "'") q = s[j]; }
    if (j >= s.length) return `thẻ mở dở: ${s.slice(i, i + 40)}`;
    const body = s.slice(i + 1, j); self = !close && /\/$/.test(body);
    if (close) { if (!stack.length) return `thừa thẻ đóng <${body}>`; const o = stack.pop(), n = body.slice(1).trim(); if (n && n !== "/" && n !== o) return `mở <${o}> nhưng đóng </${n}>`; }
    else if (!self) stack.push(body.match(/^[^\s/]*/)[0].replaceAll("\0", "${…}"));
    i = j + 1;
  }
  return stack.length ? `chưa đóng <${stack.join(">, <")}>` : "";
}

test("Bộ soát thẻ bắt đúng lỗi", () => {
  const one = (s) => templates(s).map((t) => unclosed(t.parts)); const T = "`";
  assert.deepEqual(one(`x = html${T}<div>a</div>${T}`), [""]); assert.match(one(`x = html${T}<\${Card}><\${Empty} title="a" />${T}`)[0], /chưa đóng/); assert.deepEqual(one(`x = html${T}<\${Card}><\${Empty} title="a" /><//>${T}`), [""]);
  assert.match(one(`x = html${T}<div>a<//><//>${T}`)[0], /thừa/); assert.match(one(`x = html${T}<div><b>a</div></b>${T}`)[0], /nhưng đóng/); assert.deepEqual(one(`x = html${T}<a onClick=\${() => { if (a > 1) { b(/[}${T}]/g); } }}>\${y && html${T}<br />${T}}</a>${T}`), ["", ""]); assert.deepEqual(one(`// html${T}<div>${T}\ny = a / b / html${T}<br />${T}`), [""]);
});

test("Mọi khối html trong app đóng đủ thẻ", () => {
  const bad = []; let n = 0;
  for (const f of files(ROOT)) for (const t of templates(readFileSync(f, "utf8"))) { n++; const e = unclosed(t.parts); if (e) bad.push(`${f.slice(ROOT.length)}:${t.line} ${e}`); }
  assert.ok(n > 800, `chỉ đọc được ${n} khối`); assert.deepEqual(bad, []);
});
