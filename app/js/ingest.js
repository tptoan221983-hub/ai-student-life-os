// Đọc tệp thành các trang văn bản: [{p, text}]. Chạy ngay trên máy người dùng.
import { norm } from "./util.js";
import { modernize } from "./logic/legacy.js";

const base = new URL("../vendor/", import.meta.url).href;
let pdfjs, zipLib;
export async function pdf() {
  if (!pdfjs) { pdfjs = await import("../vendor/pdf.js"); pdfjs.GlobalWorkerOptions.workerSrc = base + "pdf.worker.js"; }
  return pdfjs;
}
async function zip(blob) {
  if (!globalThis.JSZip) { zipLib ||= new Promise((ok, no) => { const s = document.createElement("script"); s.src = base + "jszip.min.js"; s.onload = ok; s.onerror = no; document.head.append(s); }); await zipLib; }
  return JSZip.loadAsync(await blob.arrayBuffer());
}
export const openPdf = async (blob) => (await pdf()).getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false, wasmUrl: base + "wasm/" }).promise;

export const EXT = (n) => (n.match(/\.([a-z0-9]+)$/i)?.[1] || "").toLowerCase();
export const ACCEPT = ".pdf,.docx,.pptx,.xlsx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp";
export const UNIT = { pdf: "tr.", docx: "tr.", part: "đoạn", pptx: "slide", xlsx: "sheet", img: "ảnh" };
const MIME = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", txt: "text/plain", md: "text/markdown", csv: "text/csv", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };
export const typed = (f) => { const t = MIME[EXT(f.name)]; return t && f.type !== t ? new File([f], f.name, { type: t }) : f; };

const xml = (s) => new DOMParser().parseFromString(s, "application/xml");
const tag = (el, n) => [...el.getElementsByTagName("*")].filter((x) => x.localName === n);
const kids = (el, n) => [...el.children].filter((x) => x.localName === n);
const clean = (s) => s.normalize("NFC").replace(/[ \t\u00a0]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();

// Trang vẫn ra chữ rác sau khi đã thử chuyển mã: đánh dấu để đọc bằng hình.
export const garbled = (t) => { const s = t.slice(0, 6000); if (s.length < 80) return false; const bad = (s.match(/[µ¸¶·¹¨»¾¼½Æ©ÊÇÈÉË®ÌÐÎÏÑªÕÒÓÔÖ×Ý×ØÜÞãßáâä«èåæçé¬íêëìîóïñòô­øõö÷ùýúûüþ�]/g) || []).length, vn = (s.match(/[ăâđêôơưĂÂĐÊÔƠƯạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/g) || []).length; return bad / s.length > 0.06 && vn / s.length < 0.01; };

async function readPdf(blob, step) {
  const doc = await openPdf(blob), pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    step?.(`Đọc trang ${i}/${doc.numPages}`, i / doc.numPages);
    const pg = await doc.getPage(i), c = await pg.getTextContent();
    pages.push({ p: i, text: clean(c.items.map((x) => (x.str || "") + (x.hasEOL ? "\n" : "")).join("")) });
    pg.cleanup();
  }
  const thin = pages.filter((x) => x.text.replace(/\s/g, "").length < 30 || garbled(x.text)).map((x) => x.p);
  await doc.destroy();
  return { unit: "pdf", pages, scan: thin };
}
async function readDocx(blob) {
  const z = await zip(blob), body = xml(await z.file("word/document.xml").async("string"));
  const st = {}; const sf = z.file("word/styles.xml");
  if (sf) for (const s of tag(xml(await sf.async("string")), "style")) { const n = kids(s, "name")[0]; if (n) st[s.getAttribute("w:styleId")] = n.getAttribute("w:val") || ""; }
  let p = 1, breaks = 0, cur = ""; const pages = [];
  const flush = () => { if (clean(cur)) pages.push({ p, text: clean(cur) }); cur = ""; };
  const text = (el) => { let o = ""; for (const x of el.getElementsByTagName("*")) { if (x.localName === "t") o += x.textContent; else if (x.localName === "tab") o += " "; else if (x.localName === "lastRenderedPageBreak" || (x.localName === "br" && x.getAttribute("w:type") === "page")) { cur += o; o = ""; flush(); p++; breaks++; } else if (x.localName === "br") o += "\n"; } return o; };
  const root = tag(body, "body")[0];
  for (const el of root.children) {
    if (el.localName === "p") { const s = tag(el, "pStyle")[0], nm = norm(st[s?.getAttribute("w:val")] || ""); const h = nm.match(/(?:heading|tieu de) ?(\d)/); const t = text(el); cur += (h && t.trim() ? "#".repeat(+h[1]) + " " : "") + t + "\n"; }
    else if (el.localName === "tbl") for (const tr of tag(el, "tr")) cur += kids(tr, "tc").map((c) => text(c).trim()).join(" | ") + "\n";
  }
  flush();
  if (breaks) return { unit: "docx", pages };
  return { unit: "part", pages: split(pages.map((x) => x.text).join("\n")) };
}
async function readPptx(blob) {
  const z = await zip(blob);
  const names = Object.keys(z.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
  let order = names.sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0]);
  try {
    const rel = Object.fromEntries(tag(xml(await z.file("ppt/_rels/presentation.xml.rels").async("string")), "Relationship").map((r) => [r.getAttribute("Id"), "ppt/" + r.getAttribute("Target").replace(/^\/?(ppt\/)?/, "")]));
    const ids = tag(xml(await z.file("ppt/presentation.xml").async("string")), "sldId").map((s) => rel[s.getAttribute("r:id")]).filter((x) => z.file(x));
    if (ids.length) order = ids;
  } catch { /* giữ thứ tự theo tên tệp */ }
  const para = (d) => tag(d, "p").filter((x) => x.namespaceURI?.includes("drawingml")).map((x) => tag(x, "t").map((t) => t.textContent).join("")).filter((x) => x.trim()).join("\n");
  const pages = [];
  for (let i = 0; i < order.length; i++) pages.push({ p: i + 1, text: clean(para(xml(await z.file(order[i]).async("string")))) });
  return { unit: "pptx", pages, thin: pages.filter((x) => x.text.length < 15).length };
}
async function readXlsx(blob) {
  const z = await zip(blob), sf = z.file("xl/sharedStrings.xml");
  const ss = sf ? tag(xml(await sf.async("string")), "si").map((s) => tag(s, "t").map((t) => t.textContent).join("")) : [];
  const rel = Object.fromEntries(tag(xml(await z.file("xl/_rels/workbook.xml.rels").async("string")), "Relationship").map((r) => [r.getAttribute("Id"), "xl/" + r.getAttribute("Target").replace(/^\/?(xl\/)?/, "")]));
  const pages = []; let i = 0;
  for (const s of tag(xml(await z.file("xl/workbook.xml").async("string")), "sheet")) {
    const f = z.file(rel[s.getAttribute("r:id")]); if (!f) continue;
    const rows = tag(xml(await f.async("string")), "row").slice(0, 2000).map((r) => { let last = 0; const o = []; for (const c of kids(r, "c")) { const n = [...(c.getAttribute("r") || "").replace(/\d/g, "")].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0); while (++last < n && last < 60) o.push(""); const v = kids(c, "v")[0]?.textContent ?? "", t = c.getAttribute("t"); o.push(t === "s" ? ss[+v] ?? "" : t === "inlineStr" ? tag(c, "t").map((x) => x.textContent).join("") : v); } return o.join("\t").trimEnd(); }).filter(Boolean);
    pages.push({ p: ++i, text: `[${s.getAttribute("name")}]\n${rows.join("\n")}` });
  }
  return { unit: "xlsx", pages };
}
export function split(t, size = 2800) {
  const out = []; let cur = "";
  for (const line of t.split("\n")) { if (cur.length + line.length > size && cur) { out.push(cur); cur = ""; } cur += line + "\n"; }
  if (cur.trim()) out.push(cur);
  return out.map((x, i) => ({ p: i + 1, text: clean(x) }));
}

export async function readFile(file, step) {
  if (!file.size) throw { code: "empty", message: "Tệp rỗng, không có nội dung." };
  let r, from = null;
  // Thư viện đọc tệp báo lỗi bằng tiếng Anh và thuật ngữ máy: đổi thành câu người dùng làm theo được.
  try { r = await readRaw(file, step); } catch (e) { if (typeof e?.code === "string") throw e; console.warn("Đọc tệp:", e?.message); throw e?.name === "PasswordException" ? { code: "locked", message: "Tệp PDF đang khóa bằng mật khẩu. Mở tệp, in hoặc lưu lại thành bản không khóa rồi tải lên." } : { code: "broken", message: `Không mở được tệp. Tệp có thể bị hỏng hoặc không đúng đuôi .${EXT(file.name)}. Mở lại trên máy, lưu bản mới rồi tải lên.` }; }
  if (!r.pages.length) throw { code: "empty", message: "Không đọc được trang nào trong tệp này." };
  r.pages = r.pages.map((p) => { const m = modernize(p.text); from ||= m.from; return m.from ? { ...p, text: m.text } : p; });
  if (from) { r.legacy = from; if (r.scan) r.scan = r.scan.filter((n) => { const t = r.pages.find((p) => p.p === n)?.text || ""; return t.replace(/\s/g, "").length < 30 || garbled(t); }); }
  return r;
}
async function readRaw(file, step) {
  const e = EXT(file.name);
  if (e === "pdf") return readPdf(file, step);
  if (e === "docx") return readDocx(file);
  if (e === "pptx") return readPptx(file);
  if (e === "xlsx") return readXlsx(file);
  if (["txt", "md", "csv"].includes(e)) return { unit: "part", pages: split(await file.text()) };
  if (["png", "jpg", "jpeg", "webp"].includes(e)) return { unit: "img", pages: [{ p: 1, text: "" }], scan: [1] };
  if (["heic", "heif"].includes(e)) throw { code: "old", message: `Ảnh .${e} của iPhone chưa đọc được. Lưu hoặc chia sẻ ảnh thành JPG rồi tải lên.` };
  if (["doc", "ppt", "xls"].includes(e)) throw { code: "old", message: `Định dạng .${e} cũ chưa đọc được. Mở tệp và lưu lại thành .${e}x rồi tải lên.` };
  throw { code: "type", message: `Chưa hỗ trợ tệp .${e || "không rõ"}. Dùng PDF, Word, PowerPoint, Excel, văn bản hoặc ảnh.` };
}

// Vẽ trang PDF thành ảnh JPEG để đọc bằng hình hoặc để xem.
export async function pageCanvas(doc, n, width, canvas = document.createElement("canvas")) {
  const pg = await doc.getPage(n), v0 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: width / v0.width });
  canvas.width = Math.round(v.width); canvas.height = Math.round(v.height);
  await pg.render({ canvasContext: canvas.getContext("2d"), viewport: v, canvas }).promise;
  return canvas;
}
export const toJpeg = (c, q = 0.82) => new Promise((r) => c.toBlob(r, "image/jpeg", q));

// Gói các trang thành phần nhỏ dưới giới hạn 256 KB mỗi bản ghi.
export function pack(pages, limit = 150000) {
  const parts = []; let cur = [], n = 0;
  for (const pg of pages) { const b = new TextEncoder().encode(pg.text).length + 40; if (n + b > limit && cur.length) { parts.push(cur); cur = []; n = 0; } cur.push(pg); n += b; }
  if (cur.length) parts.push(cur);
  return parts;
}

// Đoán loại tài liệu từ tên tệp và trang đầu. Trả về null khi không chắc.
export const CATS = { syllabus: "Đề cương", textbook: "Giáo trình", slide: "Slide", exercise: "Bài tập", exam: "Đề thi", report: "Báo cáo", note: "Ghi chú", reference: "Tài liệu tham khảo" };
export function guessCat(name, first = "") {
  const n = norm(name).replace(/[_-]+/g, " "), f = norm(first).slice(0, 1500);
  if (/de cuong|syllabus|course outline/.test(n) || /de cuong (chi tiet )?(mon hoc|hoc phan)/.test(f)) return "syllabus";
  if (/de thi|\bexam\b|midterm|final|cuoi ky|giua ky|\bgk\b|\bck\b|\bde \d/.test(n) || /de thi (ket thuc|cuoi|giua)|thoi gian lam bai/.test(f)) return "exam";
  if (/bai tap|exercise|\bbt\b|problem|homework|\bhw\b/.test(n)) return "exercise";
  if (/slide|bai giang|lecture|\bchuong \d|chapter/.test(n) || /\.pptx$/i.test(name)) return "slide";
  if (/bao cao|report|tieu luan|btl/.test(n)) return "report";
  if (/giao trinh|textbook|sach/.test(n) || /nha xuat ban|loi noi dau/.test(f)) return "textbook";
  if (/ghi chu|\bnote/.test(n)) return "note";
  return null;
}
