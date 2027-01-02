// Đổi bài giảng Markdown có công thức LaTeX thành lời đọc tiếng Việt. Không gọi AI, có test.
const GREEK = { alpha: "an pha", beta: "bê ta", gamma: "gam ma", Gamma: "gam ma", delta: "đen ta", Delta: "đen ta", epsilon: "ép xi lon", varepsilon: "ép xi lon", zeta: "dê ta", eta: "ê ta", theta: "tê ta", Theta: "tê ta", iota: "i ô ta", kappa: "ka pa", lambda: "lam đa", Lambda: "lam đa", mu: "muy", nu: "nuy", xi: "xi", pi: "pi", Pi: "pi", rho: "rô", sigma: "xích ma", Sigma: "xích ma", tau: "tau", phi: "phi", varphi: "phi", Phi: "phi", chi: "khi", psi: "xi", Psi: "xi", omega: "ô mê ga", Omega: "ô mê ga" };
const WORD = { cdot: "nhân", times: "nhân", ast: "nhân", div: "chia", pm: "cộng trừ", mp: "trừ cộng", le: "nhỏ hơn hoặc bằng", leq: "nhỏ hơn hoặc bằng", leqslant: "nhỏ hơn hoặc bằng", ge: "lớn hơn hoặc bằng", geq: "lớn hơn hoặc bằng", geqslant: "lớn hơn hoặc bằng", ne: "khác", neq: "khác", approx: "xấp xỉ", sim: "tương đương", equiv: "đồng nhất với", propto: "tỉ lệ với", infty: "vô cùng", partial: "đạo hàm riêng", nabla: "na bla", to: "tiến tới", rightarrow: "tiến tới", Rightarrow: "suy ra", implies: "suy ra", Leftrightarrow: "tương đương", iff: "khi và chỉ khi", in: "thuộc", notin: "không thuộc", subset: "là tập con của", subseteq: "là tập con của", cup: "hợp", cap: "giao", emptyset: "tập rỗng", forall: "với mọi", exists: "tồn tại", sum: "tổng", prod: "tích", int: "tích phân", iint: "tích phân kép", oint: "tích phân đường", lim: "giới hạn", max: "lớn nhất", min: "nhỏ nhất", det: "định thức", rank: "hạng", dim: "số chiều", ker: "hạt nhân", sin: "sin", cos: "cos", tan: "tan", cot: "cot", arcsin: "ác sin", arccos: "ác cos", arctan: "ác tan", ln: "lô ga tự nhiên", log: "lô ga", exp: "e mũ", ldots: "và tiếp tục", cdots: "và tiếp tục", dots: "và tiếp tục", vdots: "", ddots: "", mid: "sao cho", perp: "vuông góc với", parallel: "song song với", angle: "góc", circ: "độ", prime: "phẩy", quad: ", ", qquad: ", ", mathbb: "", mathrm: "", mathbf: "", mathcal: "", text: "", operatorname: "", left: "", right: "", displaystyle: "", limits: "", nolimits: "", big: "", Big: "", bigg: "", Bigg: "" };
const group = (s, i) => { // đọc một nhóm {...} hoặc một ký hiệu, trả về [nội dung, vị trí sau]
  while (s[i] === " ") i++;
  if (s[i] === "{") { let d = 0, j = i; for (; j < s.length; j++) { if (s[j] === "{" && s[j - 1] !== "\\") d++; else if (s[j] === "}" && s[j - 1] !== "\\" && --d === 0) break; } return [s.slice(i + 1, j), j + 1]; }
  if (s[i] === "\\") { const m = s.slice(i).match(/^\\([a-zA-Z]+|.)/); return [m[0], i + m[0].length]; }
  return [s[i] || "", i + 1];
};
const simple = (t) => /^[\p{L}\p{N}.,]*$/u.test(t.trim());
export function tex(s) {
  // Hai dấu \ liền nhau: đứng trước một lệnh có thật thì là lệnh bị thoát hai lần, còn lại là xuống hàng của ma trận.
  let o = "", i = 0; s = String(s).replace(/\\\\([a-zA-Z]+)?/g, (m, n) => (n && (n in WORD || n in GREEK || /^([dt]?frac|sqrt|vec|overline|bar|hat|begin|end)$/.test(n)) ? "\\" + n : "\u0001" + (n || ""))).replace(/\\[,;:! ]/g, " ");
  const add = (x) => { o += ` ${x} `; };
  while (i < s.length) {
    const c = s[i];
    if (c === "\\") {
      const m = s.slice(i).match(/^\\([a-zA-Z]+|.)/), n = m[1]; i += m[0].length;
      if (/^[dt]?frac$/.test(n)) { const [a, j] = group(s, i), [b, k] = group(s, j); i = k; const x = tex(a), y = tex(b); add(`${simple(x) ? x : `${x},`} trên ${simple(y) ? y : `${y},`}`); }
      else if (n === "sqrt") { let r = ""; if (s[i] === "[") { const e = s.indexOf("]", i); r = s.slice(i + 1, e); i = e + 1; } const [a, j] = group(s, i); i = j; add(`căn ${r ? `bậc ${r}` : "bậc hai"} của ${tex(a)}`); }
      else if (["vec", "overrightarrow"].includes(n)) { const [a, j] = group(s, i); i = j; add(`véc tơ ${tex(a)}`); }
      else if (["overline", "bar", "hat", "tilde", "dot", "ddot", "underline"].includes(n)) { const [a, j] = group(s, i); i = j; add(`${tex(a)}${{ bar: " ngang", overline: " ngang", hat: " mũ", dot: " chấm", ddot: " hai chấm" }[n] || ""}`); }
      else if (n === "begin") { const [e, j] = group(s, i), end = s.indexOf(`\\end{${e}}`, j), body = s.slice(j, end < 0 ? s.length : end); i = end < 0 ? s.length : end + e.length + 6; const rows = body.replace(/^\{[^}]*\}/, "").split("\u0001").filter((x) => x.trim()); add(/matrix|array/.test(e) ? `ma trận ${rows.map((r, k) => `hàng ${k + 1}: ${r.split("&").map(tex).join(", ")}`).join("; ")}` : rows.map((r) => tex(r.replace(/&/g, " "))).join("; ")); }
      else if (n === "end") { i = group(s, i)[1]; }
      else if (GREEK[n]) add(GREEK[n]); else if (n in WORD) { if (WORD[n]) add(WORD[n]); } else if (/^[a-zA-Z]+$/.test(n)) add(n); else if (n === "%") add("phần trăm"); else if ("{}".includes(n)) o += " ";
      continue;
    }
    if (c === "^") { const [a, j] = group(s, i + 1); i = j; const x = a.trim(); add(x === "2" ? "bình phương" : x === "3" ? "lập phương" : x === "T" ? "chuyển vị" : x === "-1" ? "nghịch đảo" : /^('|\\prime)+$/.test(x) ? "phẩy" : x === "\\circ" ? "độ" : /tổng|tích phân|tích|từ [^ ]* $/.test(o.slice(-24)) && /từ/.test(o.slice(-60)) ? `đến ${tex(a)} của` : `mũ ${tex(a)}`); continue; }
    if (c === "_") { const [a, j] = group(s, i + 1); i = j; const before = o.trim().split(" ").slice(-2).join(" "); add(/tổng$|tích$|tích phân$/.test(before) ? `từ ${tex(a)}` : /giới hạn$/.test(before) ? `khi ${tex(a)} của` : tex(a)); continue; }
    if (c === "'") { add("phẩy"); i++; continue; }
    const W = { "=": "bằng", "<": "nhỏ hơn", ">": "lớn hơn", "+": "cộng", "/": "trên", "*": "nhân", "|": "", "&": ",", "~": " ", "%": "phần trăm", "!": "giai thừa" };
    if (c === "-") { add(/(^|[(=,<>]|bằng|hơn|trên|nhân|cộng|trừ)\s*$/.test(o.trimEnd()) || !o.trim() ? "âm" : "trừ"); i++; continue; }
    if (c in W) { if (W[c]) add(W[c]); i++; continue; }
    if (/[a-zA-Z]/.test(c)) { o += /[a-zA-Z]$/.test(o) ? ` ${c}` : c; i++; continue; } // ab đọc là "a b"
    o += "{}[]()$\u0001".includes(c) ? " " : c; i++;
  }
  return o.replace(/\s+([,;.])/g, "$1").replace(/\s+/g, " ").trim();
}

// Câu trả lời ngắn của trợ lý có giờ, ngày, số tiền viết tắt. Viết ra thành lời để máy không đọc "8/1" thành "tám trên một".
const SPAN = { T2: "thứ Hai", T3: "thứ Ba", T4: "thứ Tư", T5: "thứ Năm", T6: "thứ Sáu", T7: "thứ Bảy", CN: "Chủ Nhật" }, gio = (h, m) => `${+h} giờ${+m ? ` ${m}` : ""}`;
const dong = (s) => { const n = +s.replace(/\./g, ""), t = Math.floor(n / 1e6), k = Math.floor((n % 1e6) / 1e3), r = n % 1e3; return `${[t && `${t} triệu`, k && `${k} nghìn`, r || (n ? 0 : "0")].filter(Boolean).join(" ")} đồng`; };
export const aloud = (s) => String(s || "")
  .replace(/(\d{1,3}(?:\.\d{3})+|\d+)\s?đ(?![\p{L}])/gu, (_, n) => dong(n)).replace(/(\d)\s?%/g, "$1 phần trăm").replace(/(\d)\s?kg(?!\p{L})/gu, "$1 ki lô gam").replace(/(\d)\s?cm(?!\p{L})/gu, "$1 xen ti mét")
  .replace(/\b(\d{1,2}):(\d\d)\b/g, (_, h, m) => gio(h, m)).replace(/\b(\d{1,3})h(\d\d)\b/g, (_, h, m) => gio(h, m)).replace(/(\d{1,2} giờ(?: \d\d)?)\s?[–-]\s?(?=\d{1,2} giờ)/g, "$1 đến ")
  .replace(/(^|[\s(])(T[2-7]|CN)(?= \d{1,2}\/\d)/g, (_, a, d) => a + SPAN[d])
  .replace(/(\d+[,.]\d+)\/(\d+)/g, "$1 trên $2").replace(/(\d+)\/(\d+)(?= (?:buổi|chủ đề|câu|tín chỉ|phút|việc|môn|thẻ|bài|giờ|điểm|đúng))/g, "$1 trên $2")
  .replace(/(ngày )?\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b(?![/\d])/gi, (m, _, d, t, y) => (+d >= 1 && +d <= 31 && +t >= 1 && +t <= 12 ? `ngày ${+d} tháng ${+t}${y ? ` năm ${y}` : ""}` : m.replace("/", " trên ")))
  .replace(/(\d)\s?–\s?(?=\d)/g, "$1 đến ").replace(/[“”"]/g, "").replace(/ – /g, ", ");

export function plain(md) {
  return String(md || "")
    .replace(/```[\s\S]*?(```|$)/g, " ").replace(/\[\[[^\]]*\]\]/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/<[^>]+>/g, " ")
    .replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g, (_, a, b) => ` ${tex(a ?? b)}. `).replace(/\\\(([\s\S]+?)\\\)/g, (_, a) => ` ${tex(a)} `).replace(/(^|[^\\$\w])\$(?!\s)([^$\n]{0,399}?[^$\s])\$(?!\d)/g, (_, a, b) => `${a} ${tex(b)} `)
    .replace(/^[ \t]*\|?[ \t:|-]+\|[ \t:|-]*$/gm, "").replace(/^[ \t]*\|(.*)\|[ \t]*$/gm, (_, r) => r.split("|").map((x) => x.trim()).filter(Boolean).join(", ") + ".").replace(/\|/g, ", ").replace(/^#{1,6}\s*(.+?)\s*#*$/gm, "$1.").replace(/^\s*[-*+]\s+/gm, "").replace(/^\s*>\s?/gm, "").replace(/(\*\*|__|\*|`)/g, "")
    .replace(/[ \t]+/g, " ").replace(/ +([,.;:!?])/g, "$1").replace(/([.!?:])\.(?=\s|$)/g, "$1").replace(/\n{3,}/g, "\n\n").trim();
}
// Cắt thành từng đoạn đọc: mỗi đoạn dưới giới hạn, ngắt ở cuối đoạn hoặc cuối câu.
export function lines(md, max = 1200, cap = 90) {
  const out = []; let cur = "";
  const push = () => { if (cur.trim()) out.push(cur.trim()); cur = ""; };
  for (const p of plain(md).split(/\n+/).map((x) => x.trim()).filter(Boolean)) {
    for (const s of p.length > max ? p.match(/[^.!?;]+[.!?;]*\s*/g) || [p] : [p + "\n"]) { if (cur.length + s.length > max) push(); if (s.length > max) { for (let i = 0; i < s.length; i += max) out.push(s.slice(i, i + max)); } else cur += s; }
    if (cur.length > max * 0.6) push();
  }
  push(); return out.slice(0, cap);
}
