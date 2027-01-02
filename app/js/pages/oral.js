// Vấn đáp: chọn phần cần hỏi, giọng đọc và micro; kết quả từng câu; các buổi trước.
import { html, Card, Btn, IB, Icon, Chip, Seg, Select, Input, Check, Loading, Math_, useState, useEffect, useRef, toast, ask, fail, TOUCH } from "../ui.js";
import { S, list, ready, load, store, mutate, put, inClaude } from "../store.js";
import { Page, WIN } from "../shell.js";
import { CORE, courses, course, chapters, progress, maps, dueCards } from "../data.js";
import { oralAsk, aiReady, aiError } from "../agents.js";
import { LEVEL, MARK, pickTopics, again, ansName } from "../logic/oral.js";
import Run, { startOral, current, clearWay, dropRun, onOral } from "../oral.js";
import { useVoice, useMic, voiceKinds, voiceKind, voiceFound, voiceOff, weakVi, setVoice, speaking, say, hush, prime, Speed } from "../voice.js";
import { CourseChip, Src, offerReview } from "../parts.js";
import { shuffle, uid, cut, by, groupBy, monthKey, relDay } from "../util.js";

const SET = "slos:oralset", kept = () => { try { return JSON.parse(localStorage.getItem(SET) || "{}") || {}; } catch { return {}; } }, keep = (x) => { try { localStorage.setItem(SET, JSON.stringify(x)); } catch { /* trình duyệt chặn */ } };
const past = () => list("oral_sessions").flatMap((m) => m.items || []).sort(by((x) => -x.at));
const IDEA = { vi: ["Quy luật lượng và chất", "Giới thiệu đồ án của em", "Phỏng vấn xin thực tập"], en: ["Introduce yourself", "Job interview", "Office meetings (TOEIC)"] };
const allCards = (f) => list("flashcards").filter(f).flatMap((d) => (d.cards || []).map((c) => ({ ...c, deck: d })));
const tone = (x) => { const n = x.n - x.skip, r = n ? x.ok / n : 0; return !n ? "gray" : r >= 0.8 ? "mint" : r >= 0.5 ? "lemon" : "rose"; };

// ---- Giọng đọc và micro ----
const CR = /Chrome\//.test(navigator.userAgent), EDGE = /Edg\//.test(navigator.userAgent);
const mute = (lang) => `${inClaude() ? "Ở đây chưa có giọng đọc" : `Máy này chưa có giọng đọc tiếng ${lang === "en" ? "Anh" : "Việt"}`}, câu hỏi chỉ hiện bằng chữ.${inClaude() ? (CR ? "" : " Muốn nghe AI hỏi, mở app bằng Chrome, Edge hoặc ứng dụng Claude trên máy tính.") : EDGE ? "" : " Microsoft Edge có sẵn giọng tiếng Việt."}${WIN ? " Windows cài thêm giọng ở Cài đặt, Thời gian và ngôn ngữ, Giọng nói." : ""}`;
const deaf = (lang) => `Ở đây trang không nhận được giọng nói${lang === "en" ? " tiếng Anh" : ""}. ${TOUCH ? "Bấm nút micro trên bàn phím điện thoại để nói vào ô trả lời." : WIN ? "Trong ô trả lời, nhấn phím Windows và H để nói, hoặc gõ." : CR ? "Gõ câu trả lời." : "Gõ câu trả lời, hoặc mở app bằng Chrome hay Edge."}`;
function VoiceBox({ lang }) {
  useVoice(); useEffect(() => () => hush("oral-thu"), []); const m = useMic(lang, {}), ks = voiceKinds(lang), on = speaking("oral-thu"), C = inClaude();
  const why = voiceOff() ? "Bạn đã tắt đọc thành tiếng cho trang này. Bật lại trong mục quyền của trang." : !voiceFound() ? "Đang tìm giọng đọc…" : mute(lang);
  return html`<${Card} title="Giọng và micro"><div class="stack g12">
    <div class="ovc"><${Icon} n=${ks.length ? "volume-2" : "volume-x"} /><div class="stack g8">${ks.length ? html`${ks.length > 1 ? html`<${Select} label="Giọng đọc" value=${voiceKind(lang)} onChange=${setVoice} options=${ks} />` : html`<span>${ks[0][1]}</span>`}<div class="row wrap g8"><${Btn} sm icon=${on ? "square" : "play"} onClick=${() => (on ? hush("oral-thu") : say("oral-thu", [lang === "en" ? { text: "Hello. I will ask the questions, and you answer out loud.", lang } : { text: "Chào bạn. Mình đọc câu hỏi, bạn trả lời bằng miệng nhé.", lang }], lang === "en" ? ["en", "vi"] : ["vi"]))}>${on ? "Dừng" : "Nghe thử"}<//><${Speed} /></div>${lang === "vi" && weakVi() && html`<span class="sm warn">Giọng này ở đây chưa hỗ trợ riêng tiếng Việt, có thể đọc sai dấu. Bấm Nghe thử trước.</span>`}` : html`<span class="ink2" role="status">${why}</span>`}</div></div>
    <div class="ovc"><${Icon} n="mic" /><span class="ink2">${!m.known ? "Đang tìm micro…" : m.can ? (C ? "Micro dùng được. Lần đầu bấm, Claude hỏi bạn có cho phép không." : "Micro dùng được. Trình duyệt gửi lời bạn nói tới máy chủ của hãng để đổi ra chữ.") : deaf(lang)}</span></div></div><//>`;
}

// ---- Vào buổi hỏi: dùng chung cho trang này và cho trợ lý ----
function runCards(cards, { n, lang, level, ai, title }) {
  const ids = new Set(cards.map((k) => k.deck.courseId)), c = ids.size === 1 ? course([...ids][0]) : null, name = title || (c ? `Thẻ nhớ ${c.name}` : "Thẻ nhớ đến hạn"), xs = shuffle(cards).slice(0, n);
  startOral({ id: uid(), src: "cards", lang, level, ai, courseId: ids.size === 1 ? [...ids][0] : null, title: name }, xs.map((k) => ({ id: uid(), q: k.q, key: [cut(k.a, 200)], ans: k.a, hint: "", topicId: k.deck.topicId || null, src: k.src || null, card: k.id, deck: k.deck.id }))); return { title: name, n: xs.length };
}
async function runAsk({ c, title, topics, n, lang, level, signal }) {
  const old = past().filter((x) => (c ? x.courseId === c.id && x.src !== "cards" : x.title === title)).slice(0, 4), avoid = (await Promise.all(old.map((x) => load("oral_answers", x.id).catch(() => null)))).flatMap((x) => x?.items?.map((i) => i.q) || []);
  const items = await oralAsk({ course: c, topics, title, n, level, lang, avoid, signal }); startOral({ id: uid(), src: c ? "course" : "free", lang, level, ai: true, courseId: c?.id || null, title }, items); return { title, n: items.length };
}
// Phần để hỏi khi không nói rõ: phần đã học, chỗ hay sai trước; chưa học gì thì từ đầu môn.
const autoTopics = (cid, n) => { const P = progress(cid), k = chapters(cid).flatMap((h) => h.topics || []).filter((t) => (P.t?.[t.id]?.st || 0) >= 1).length; return pickTopics(chapters(cid).filter((h) => h.topics?.length), P, k ? Math.min(n, k) : n); };
// Trợ lý gọi. Trả về { title, n }, { kept } khi sinh viên giữ buổi đang dở, hoặc { err } nói rõ thiếu gì.
export async function begin({ courseId, topicIds = [], cards, title = "", n = 5, level = 2, lang = "vi", signal }) {
  const c = course(courseId), due = cards ? dueCards(c?.id) : []; if (cards && !due.length) return { err: "không có thẻ nhớ nào đến hạn" }; if (!cards && !c && title.trim().length < 2) return { err: "cần biết hỏi môn nào hoặc chủ đề gì" };
  if (!cards && !(await aiReady().catch(() => false))) throw { code: "no_ai" }; if (!(await clearWay())) return { kept: true };
  if (cards) return runCards(due, { n, lang, level, ai: await aiReady().catch(() => false) }); const T = maps().topics, ts = topicIds.map((t) => T.get(t)?.t).filter(Boolean);
  return runAsk({ c, title: title || (ts.length === 1 ? ts[0].title : c.name), topics: c ? (ts.length ? ts : autoTopics(c.id, n)) : [], n, lang, level, signal });
}

// ---- Chọn phần để hỏi ----
function Setup({ cid: c0, tid }) {
  const S0 = useRef(kept()).current, cs = courses(), [src, setSrc] = useState(c0 ? "course" : S0.src === "free" || (S0.src === "cards" && list("flashcards").length) ? S0.src : cs.length ? "course" : "free"), [cid, setCid] = useState(c0 && course(c0) ? c0 : cs.some((c) => c.id === S0.cid) ? S0.cid : cs[0]?.id || ""), [sc, setSc] = useState(tid && maps().topics.has(tid) ? "t:" + tid : "auto"), [deck, setDeck] = useState("due"), [free, setFree] = useState(""), [langs, setLangs] = useState(S0.langs || {}), lang = langs[src] || "vi", [n, setN] = useState(S0.n || 5), [lv, setLv] = useState(S0.lv || 2), [aiMark, setAiMark] = useState(true), [ai, setAi] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [, f] = useState(0), ctl = useRef();
  useEffect(() => { let live = true; aiReady().then((x) => live && setAi(x), () => live && setAi(false)); const g = () => f((k) => k + 1); const un = onOral(g); return () => { live = false; un(); ctl.current?.abort(); }; }, []);
  const c = course(cid), hs = chapters(cid).filter((h) => h.topics?.length), all = hs.flatMap((h) => h.topics), P = progress(cid).t || {}, learned = all.filter((t) => (P[t.id]?.st || 0) >= 1), due = dueCards(), cds = groupBy(list("flashcards").filter((d) => d.cards?.length), (d) => d.courseId), w = current(), open = w && w.mode !== "done" ? w : null;
  const dk = deck === "due" && !due.length ? "c:" + [...cds.keys()][0] : deck, cards = dk === "due" ? due : dk.startsWith("d:") ? allCards((d) => d.id === dk.slice(2)) : allCards((d) => String(d.courseId) === dk.slice(2)), block = src !== "cards" && ai === false;
  const bad = src === "course" ? !c : src === "cards" ? !cards.length : free.trim().length < 2;
  const plan = () => {
    const k = sc.slice(2); if (src === "free") return { title: cut(free, 160), topics: [] }; if (!all.length) return { title: c.name, topics: [] };
    const t = sc.startsWith("t:") && all.find((x) => x.id === k), h = sc.startsWith("h:") && hs.find((x) => x.id === k); if (t) return { title: t.title, topics: [t] }; if (h) return { title: `${c.name}, chương ${h.no}`, topics: shuffle(h.topics).slice(0, n) };
    return { title: c.name, topics: sc === "all" ? shuffle(all).slice(0, n) : autoTopics(c.id, n) };
  };
  const run = async () => {
    prime(); hush(); setErr(""); if (!(await clearWay())) return; keep({ src, cid, langs, n, lv });
    if (src === "cards") return runCards(cards, { n, lang, level: lv, ai: aiMark && (await aiReady().catch(() => false)), title: dk.startsWith("d:") ? cut(cards[0].deck.title, 90) : "" });
    setBusy(true); const a = (ctl.current = new AbortController()), p = plan();
    try { const r = await runAsk({ c: src === "course" ? c : null, ...p, n, lang, level: lv, signal: a.signal }); if (r.n < n) toast(`AI soạn được ${r.n}/${n} câu.`); } catch (e) { if (ctl.current === a && e?.code !== "cancelled") setErr(aiError(e)); } setBusy(false);
  };
  return html`<div class="learn"><div class="stack">${open && html`<div class="banner blue" style="margin:0"><${Icon} n="mic" /><span class="grow">Đang hỏi dở <b>${open.title}</b>, câu ${open.i + 1}/${open.items.length}.</span><${Btn} sm onClick=${async () => { if (await ask({ title: "Bỏ buổi đang dở?", body: "Các câu đã trả lời của buổi này sẽ không được lưu.", ok: "Bỏ buổi này", danger: true })) dropRun(); }}>Bỏ<//><a class="btn sm pri" href="#oral-go">Hỏi tiếp</a></div>`}
    <${Card} title="Buổi hỏi mới"><div class="stack">
      <div class="field"><span class="lab">Hỏi về</span><${Seg} label="Hỏi về" value=${src} onChange=${setSrc} options=${[["course", "Môn học"], ["cards", "Thẻ nhớ"], ["free", "Chủ đề khác"]]} /></div>
      ${src === "course" ? (cs.length ? html`<${Select} label="Môn" value=${cid} onChange=${(v) => { setCid(v); setSc("auto"); }} options=${[...cs, ...(c && !cs.some((x) => x.id === c.id) ? [c] : [])].map((x) => [x.id, x.name])} />${all.length ? html`<${Select} label="Phần cần hỏi" value=${sc} onChange=${setSc} options=${[["auto", learned.length ? `Phần đã học (${learned.length} chủ đề), chỗ hay sai hỏi trước` : "Từ đầu môn"], ["all", `Cả môn (${all.length} chủ đề)`], ...hs.flatMap((h) => [["h:" + h.id, `Chương ${h.no}: ${h.title}`], ...h.topics.map((t) => ["t:" + t.id, `\u2003${t.title}`])])]} />` : html`<p class="sm ink2">Môn này chưa có đề cương, nên AI hỏi theo kiến thức chung của môn chứ không theo tài liệu của bạn.</p>`}` : html`<p class="ink2">Chưa có môn nào. Thêm môn ở mục Môn học, hoặc chọn Chủ đề khác.</p>`)
        : src === "cards" ? (cds.size ? html`<${Select} label="Bộ thẻ" value=${dk} onChange=${setDeck} options=${[...(due.length ? [["due", `Thẻ đến hạn ôn (${due.length})`]] : []), ...[...cds].flatMap(([k, ds]) => [["c:" + k, `${course(k)?.name || "Môn đã xóa"}: tất cả ${allCards((d) => d.courseId === k).length} thẻ`], ...(ds.length > 1 ? ds.map((d) => ["d:" + d.id, `\u2003${d.title} (${d.cards.length})`]) : [])])]} />${ai !== false ? html`<${Check} checked=${aiMark} onChange=${setAiMark}>Để AI chấm câu trả lời. Bỏ chọn thì bạn tự chấm theo đáp án.<//>` : html`<p class="sm ink2">Không gọi được AI ở đây, nên bạn nghe đáp án rồi tự chấm.</p>`}` : html`<p class="ink2">Chưa có thẻ nhớ nào. Tạo thẻ trong từng chủ đề, hoặc nhập từ Anki.</p>`)
        : html`<div class="stack g8"><${Input} label="Chủ đề" value=${free} maxlength="160" onInput=${setFree} placeholder=${lang === "en" ? "Ví dụ: Job interview" : "Ví dụ: Quy luật lượng và chất"} /><div class="row wrap g8">${IDEA[lang].map((x) => html`<button type="button" class="chip t-blue" onClick=${() => setFree(x)}>${x}</button>`)}</div></div>`}
      <div class="field"><span class="lab">Hỏi và trả lời bằng</span><${Seg} label="Hỏi và trả lời bằng" value=${lang} onChange=${(v) => { hush(); setLangs({ ...langs, [src]: v }); }} options=${[["vi", "Tiếng Việt"], ["en", "Tiếng Anh"]]} />${lang === "en" && html`<span class="hint">Nhận xét vẫn bằng tiếng Việt, kèm câu tiếng Anh đã sửa cho đúng.</span>`}</div>
      <div class="row wrap g24 top"><div class="field"><span class="lab">Số câu</span><${Seg} label="Số câu" value=${n} onChange=${setN} options=${[[3, "3"], [5, "5"], [10, "10"]]} /></div>${src !== "cards" && html`<div class="field"><span class="lab">Mức</span><${Seg} label="Mức" value=${lv} onChange=${setLv} options=${Object.entries(LEVEL).map(([k, t]) => [+k, t])} /></div>`}</div>
      ${block && html`<p class="warn sm" role="alert">${aiError({ code: "no_ai" })} ${cds.size > 0 ? "Chọn Thẻ nhớ thì vẫn hỏi được." : ""}</p>`}${err && html`<p class="bad" role="alert">${err}</p>`}
      ${busy ? html`<div class="row wrap"><span class="grow" role="status">Đang soạn ${n} câu hỏi${src === "course" && all.length ? " từ tài liệu của bạn" : ""}. Khoảng 10 đến 40 giây.</span><${Btn} icon="square" onClick=${() => ctl.current?.abort()}>Dừng<//></div>` : html`<div><${Btn} kind="pri xl" icon="mic" disabled=${bad || block} onClick=${run}>Bắt đầu hỏi<//></div>`}</div><//></div>
    <div class="stack"><${VoiceBox} lang=${lang} key=${lang} /><${Past} /></div></div>`;
}

function Past() {
  const [n, setN] = useState(6), xs = past(); if (!ready("oral_sessions")) return html`<${Loading} n=${1} />`;
  const drop = async (x) => { if (!(await ask({ title: "Xóa buổi vấn đáp?", body: `“${x.title}” và các câu trả lời của buổi này sẽ mất. Mức hiểu từng chủ đề không đổi.`, ok: "Xóa", danger: true }))) return; if (current()?.id === x.id) dropRun(); try { await Promise.all([mutate("oral_sessions", monthKey(x.date), (m) => (m ? { ...m, items: (m.items || []).filter((i) => i.id !== x.id) } : undefined)), store("oral_answers", x.id, null)]); toast("Đã xóa buổi vấn đáp"); } catch (e) { fail(e, "Chưa xóa được"); } };
  return html`<${Card} title="Các buổi trước">${xs.length ? html`<ul class="lst">${xs.slice(0, n).map((x) => html`<li key=${x.id}><div class="tt"><a class="link" href=${`#oral-r-${x.id}`}>${x.title}</a><span class="sm mut">${relDay(x.date)}, ${x.min} phút${x.lang === "en" ? ", tiếng Anh" : ""}</span></div><${Chip} tone=${tone(x)}>${x.ok}/${x.n} đúng<//><${IB} sm icon="trash-2" label=${`Xóa buổi ${x.title}`} onClick=${() => drop(x)} /></li>`)}</ul>${xs.length > n && html`<${Btn} sm onClick=${() => setN(n + 20)}>Xem thêm<//>`}` : html`<p class="ink2">Chưa có buổi nào. Kết quả từng câu được lưu ở đây.</p>`}<//>`;
}

// ---- Kết quả một buổi ----
function Result({ id }) {
  const [d, setD] = useState(undefined), [busy, setBusy] = useState(false); useEffect(() => { let live = true; load("oral_answers", id).then((x) => live && setD(x || null), () => live && setD(null)); return () => { live = false; }; }, [id]);
  if (d === undefined || !ready(...CORE)) return html`<${Page} title="Kết quả vấn đáp" back="oral"><${Loading} n=${2} /><//>`;
  if (!d) return html`<${Page} title="Không tìm thấy buổi này" back="oral"><p>Buổi vấn đáp này đã bị xóa hoặc chưa tải được.</p><//>`;
  const T = maps().topics, w = { items: d.items, got: d.items }, left = again(w), live = left.filter((x) => T.has(x.topicId)), co = course(d.courseId), en = d.lang === "en" ? "en" : undefined, n = d.n - d.skip;
  const redo = async () => { prime(); if (await clearWay()) startOral({ id: uid(), src: d.src, lang: d.lang, level: d.level, ai: await aiReady().catch(() => false), courseId: d.courseId || null, title: d.title }, left.map((x) => ({ id: uid(), q: x.q, key: x.key, ans: x.ans, hint: x.hint || "", topicId: x.topicId || null, src: x.src || null, ...(x.card ? { card: x.card, deck: x.deck } : {}) }))); };
  // Thẻ thêm vào bộ sẵn có của chủ đề, chưa có thì tạo bộ mới. Mỗi buổi chỉ tạo một lần.
  const cards = async () => {
    setBusy(true); try { const js = []; for (const [t, xs] of groupBy(live, (x) => x.topicId)) { const k = xs.map((x) => ({ id: uid(), q: x.q, a: x.ans, src: x.src || null, s: null })), { t: tp, h } = T.get(t), old = list("flashcards").find((x) => x.topicId === t && (x.cards?.length || 0) < 200); js.push(old ? mutate("flashcards", old.id, (x) => (x ? { ...x, cards: [...x.cards, ...k] } : undefined)) : put("flashcards", { courseId: h.courseId, topicId: t, title: tp.title, at: Date.now(), cards: k })); }
      const x = { ...d, made: true }; delete x.id; js.push(store("oral_answers", id, x, true)); await Promise.all(js); setD({ ...d, made: true }); toast(`Đã thêm ${live.length} thẻ nhớ`, { action: "Xem", run: () => (location.hash = co ? `course-${co.id}-cards` : "cards") }); } catch (e) { fail(e, "Chưa tạo được thẻ nhớ"); } setBusy(false);
  };
  return html`<${Page} title=${d.title} back="oral"><div class="study"><div class="lside"><${Card}><div class="stack g12"><div><div class="clock">${d.ok}/${d.n}</div><p class="ink2">câu đúng, ${d.min} phút${n ? "" : ", bỏ qua hết"}</p></div><div class="row wrap g8">${["near", "no", "skip"].filter((k) => d[k]).map((k) => html`<${Chip} tone=${MARK[k][1] || "gray"}>${MARK[k][0]}: ${d[k]}<//>`)}${co && html`<${CourseChip} id=${co.id} />`}</div><div class="stack g8">${left.length > 0 && html`<${Btn} kind="pri" icon="mic" onClick=${redo}>Hỏi lại ${left.length} câu chưa đúng<//>`}${live.length > 0 && d.src !== "cards" && html`<${Btn} icon="layers" busy=${busy} disabled=${!!d.made} onClick=${cards}>${d.made ? "Đã tạo thẻ nhớ" : `Tạo ${live.length} thẻ nhớ`}<//>`}${live.length > 0 && co && html`<${Btn} icon="calendar-plus" onClick=${() => offerReview(co.id, [...new Set(live.filter((x) => T.get(x.topicId).h.courseId === co.id).map((x) => x.topicId))].slice(0, 3))}>Xếp buổi ôn<//>`}<a class="btn" href="#oral">Buổi mới</a></div></div><//></div>
    <div class="stack">${d.items.map((x, i) => { const m = MARK[x.v] || MARK.skip, t = T.get(x.topicId); return html`<section class="card stack g12" key=${x.id}><div class="row wrap g8"><b class="sm ink2">Câu ${i + 1}</b><${Chip} tone=${m[1] || "gray"}>${m[0]}<//>${(x.self || x.hinted) && html`<span class="sm mut">${[x.hinted && "Có xem gợi ý", x.self && "Bạn tự chấm"].filter(Boolean).join(", ")}</span>`}</div><p class="oqt" lang=${en}><${Math_} t=${x.q} /></p>
      ${x.a?.length > 0 && html`<div><span class="sm ink2">Bạn trả lời</span>${x.a.map((a) => html`<p lang=${en}>${a}</p>`)}</div>`}
      ${x.v !== "skip" && !x.self && d.src !== "cards" && html`<ul class="stack g4">${x.key.map((k, j) => { const ok = x.hit?.includes(j + 1); return html`<li class="row top g8"><${Icon} n=${ok ? "check" : "x"} c=${ok ? "s ok" : "s bad"} /><span lang=${en}><span class="sr">${ok ? "Đã nói:" : "Còn thiếu:"} </span><${Math_} t=${k} /></span></li>`; })}</ul>`}
      ${x.wrong && html`<p><b>Nói sai: </b><${Math_} t=${x.wrong} /></p>`}${x.fix && html`<div class="oa"><span class="sm ink2">Nói đúng hơn</span><p lang="en">${x.fix}</p></div>`}<div class="oa"><span class="sm ink2">${ansName(d)}</span><p lang=${en}><${Math_} t=${x.ans} /></p></div>
      <div class="row wrap g8 sm">${t && html`<a class="link" href=${`#topic-${t.h.courseId}-${x.topicId}`}>${t.t.title}</a>`}${x.src ? html`<${Src} s=${x.src} />` : d.src === "cards" ? null : html`<span class="mut">AI tự soạn, không trích từ tài liệu của bạn.</span>`}</div></section>`; })}</div></div><//>`;
}

export default function Oral({ args: [a, b, c] }) {
  if (a === "go") return html`<${Run} />`; if (a === "r") return html`<${Result} id=${b} />`;
  return html`<${Page} title="Vấn đáp">${S.mode === "boot" || !ready(...CORE) ? html`<${Loading} />` : html`<${Setup} cid=${a === "t" ? b : ""} tid=${a === "t" ? c : ""} />`}<//>`;
}
