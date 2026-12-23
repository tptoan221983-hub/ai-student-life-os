// Flashcard ra và vào: tệp cho Anki, và nhập thẻ từ Anki, CSV hoặc chữ dán.
import { html, Form, Area, Input, Select, Icon, Math_, useState, toast, fail } from "./ui.js";
import { put, saveAs } from "./store.js";
import { course, courses } from "./data.js";
import { toAnki, fromAnki } from "./logic/anki.js";
import { uid, norm, groupBy, today, utf8 } from "./util.js";

const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "mon";
export async function ankiFile(ds, c) {
  try { await saveAs(`anki-${c ? slug(c.name) : "tat-ca"}-${today()}.txt`, toAnki(ds.map((d) => ({ course: course(d.courseId)?.name || "Khác", title: d.title, cards: d.cards })))); toast(`Đã xuất ${ds.reduce((n, d) => n + d.cards.length, 0)} thẻ. Trong Anki trên máy tính: Tệp, Nhập, chọn tệp này.`, { ms: 9000 }); } catch (e) { if (e?.code !== "declined") fail(e, "Chưa xuất được thẻ"); }
}
// Chia bộ lớn: tối đa 300 thẻ và khoảng 170 KB mỗi bộ, vì kho nhận tối đa 256 KB một tài liệu và lịch ôn sẽ chiếm thêm.
export function batches(cards, max = 300, size = 170000) { const out = [[]]; let n = 0; for (const c of cards) { const b = utf8(JSON.stringify(c)); if (out.at(-1).length && (out.at(-1).length >= max || n + b > size)) { out.push([]); n = 0; } out.at(-1).push(c); n += b; } return out.filter((x) => x.length); }
export function ImportCards({ close, c }) {
  const cs = courses(), [cid, setCid] = useState(c?.id || cs[0]?.id || ""), [text, setText] = useState(""), [name, setName] = useState(""), [file, setFile] = useState(""), [err, setErr] = useState(""), k = fromAnki(text);
  const read = async (f) => { if (!f) return; setErr(""); const s = await f.text(); if (/\u0000/.test(s.slice(0, 400)) || /\.(apkg|colpkg)$/i.test(f.name)) return setErr("Tệp .apkg chưa đọc được. Trong Anki chọn Tệp, Xuất, kiểu “Ghi chú dạng văn bản (.txt)”."); setText(s); setFile(f.name); if (!name) setName(f.name.replace(/\.[a-z]+$/i, "").slice(0, 60)); };
  const save = async () => { try { const g = [...groupBy(k, (x) => x.deck || name.trim() || "Thẻ nhập từ tệp")]; for (const [t, x] of g) { const ps = batches(x.map((y) => ({ id: uid(), q: y.q, a: y.a, src: null, s: null }))); for (let i = 0; i < ps.length; i++) await put("flashcards", { courseId: cid, topicId: null, title: ps.length > 1 ? `${t} (${i + 1})` : t, at: Date.now(), cards: ps[i] }); } close(true); toast(`Đã thêm ${k.length} thẻ`); } catch (e) { fail(e, "Chưa lưu được thẻ"); } };
  return html`<${Form} title="Nhập thẻ" close=${close} ok=${k.length ? `Thêm ${k.length} thẻ` : "Thêm"} disabled=${!k.length || !cid} err=${err} onOk=${save}>
    <label class="drop" style="padding:16px"><${Icon} n="upload" /><b>${file || "Chọn tệp .txt từ Anki, hoặc .csv"}</b><input class="sr" type="file" accept=".txt,.csv,.tsv,.apkg" onChange=${(e) => read(e.target.files[0])} /></label>
    <${Area} label="Hoặc dán, mỗi dòng một thẻ" rows="5" value=${text} onInput=${setText} placeholder=${"Định thức cấp 2; ad - bc\nMa trận vuông; số hàng bằng số cột"} hint="Câu hỏi và đáp án cách nhau bằng dấu tab, dấu chấm phẩy hoặc dấu |." />
    <div class="grid2"><${Select} label="Môn" value=${cid} onChange=${setCid} options=${cs.map((x) => [x.id, x.name])} /><${Input} label="Tên bộ thẻ" value=${name} onInput=${setName} placeholder="Thẻ nhập từ tệp" /></div>
    ${k.length > 0 && html`<div class="stack g4"><span class="lab">Xem thử</span><ul class="stack g4 sm">${k.slice(0, 3).map((x) => html`<li><b><${Math_} t=${x.q} /></b>: <${Math_} t=${x.a} /></li>`)}</ul></div>`}${text.trim() && !k.length && html`<p class="sm warn">Chưa thấy thẻ nào. Mỗi dòng cần có cả câu hỏi và đáp án.</p>`}<//>`;
}
