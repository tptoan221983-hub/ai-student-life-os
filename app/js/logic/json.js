// Đọc JSON do AI trả về: sửa dấu \ của LaTeX, cứu phần đã viết xong khi câu trả lời bị cắt.
const TEX = new Set("beta bar binom begin bmatrix big bigg Big bullet boxed bmod because forall frac flat fbox nabla neq ne nu not notin neg ni nmid nolimits nonumber newline norm rho right rightarrow Rightarrow rangle rfloor rceil rm rVert rvert rtimes tan tanh tau text textbf textit textrm theta times to top triangle tilde tfrac therefore tag".split(" "));

export function fixEscapes(s) {
  let out = "", inStr = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"') { inStr = !inStr; out += c; continue; }
    if (!inStr) { out += c; continue; }
    if (c === "\n") { out += "\\n"; continue; }
    if (c === "\t") { out += "\\t"; continue; }
    if (c === "\r") continue;
    if (c !== "\\") { out += c; continue; }
    const n = s[i + 1] ?? "";
    if (n === '"' || n === "\\" || n === "/") { out += c + n; i++; continue; }
    if (n === "u" && /^[0-9a-fA-F]{4}/.test(s.slice(i + 2, i + 6))) { out += "\\u"; i++; continue; }
    if (n && "bfnrt".includes(n)) { const w = s.slice(i + 1, i + 16).match(/^[A-Za-z]+/)[0]; if (!TEX.has(w)) { out += c + n; i++; continue; } }
    out += "\\\\";
  }
  return out;
}

function salvage(s) { // đóng lại ở phần tử hoàn chỉnh cuối cùng
  const st = []; let inStr = false, good = -1, goodSt = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (c === "\\") i++; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "{" || c === "[") st.push(c === "{" ? "}" : "]");
    else if (c === "}" || c === "]") { st.pop(); good = i; goodSt = [...st]; if (!st.length) break; }
  }
  if (good < 0) return null;
  try { return JSON.parse(s.slice(0, good + 1) + goodSt.reverse().join("")); } catch { return null; }
}

function closing(s, i) { // vị trí ngoặc đóng tương ứng, -1 nếu văn bản bị cắt giữa chừng
  let n = 0, inStr = false;
  for (; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (c === "\\") i++; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === "{" || c === "[") n++; else if ((c === "}" || c === "]") && !--n) return i;
  }
  return -1;
}
const lenient = (s) => { const x = fixEscapes(s); try { return JSON.parse(x); } catch { return JSON.parse(x.replace(/,\s*([}\]])/g, "$1")); } };

// Lời dẫn có thể chứa ngoặc ("[ghi chú]", "[1]"): thử từng khối, lấy khối JSON lớn nhất.
export function parseJson(text) {
  let s = String(text || ""); const f = s.match(/```(?:json)?\s*([\s\S]*?)(?:```|$)/); if (f && /[[{]/.test(f[1])) s = f[1];
  let best = null, len = -1;
  for (let i = 0, tries = 0; i < s.length && tries < 20; i++) {
    if ((s[i] !== "[" && s[i] !== "{") || !/^\s*["{[\]}\-\dtfn]/.test(s.slice(i + 1, i + 60))) continue;
    tries++; const e = closing(s, i), cut = e < 0; let v = null;
    if (cut) v = salvage(fixEscapes(s.slice(i))); else try { v = lenient(s.slice(i, e + 1)); } catch { /* không phải JSON */ }
    if (v == null) continue;
    const n = JSON.stringify(v).length; if (n > len) { best = { ok: true, cut, v }; len = n; }
    if (cut) break; i = e;
  }
  return best || { ok: false };
}
