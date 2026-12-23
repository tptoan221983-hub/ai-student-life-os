// Hội thoại với Tutor và trợ lý. Lưu bằng cách nối lượt mới vào bản trong kho, nên hai máy cùng trò chuyện không xóa lượt của nhau.
import { useState, useRef, useEffect, fail } from "./ui.js";
import { load, store } from "./store.js";
import { uid } from "./util.js";

const TURNS = 40, CHARS = 60000;
// Giữ các lượt gần nhất. Mỗi tài liệu trong kho tối đa 256 KB, một chữ tiếng Việt có thể chiếm 3 byte.
export function trim(ts) {
  let n = 0, i = ts.length;
  while (i > 0 && ts.length - i < TURNS) { n += String(ts[i - 1].content || "").length; if (n > CHARS && i < ts.length) break; i--; }
  return ts.slice(i).map((t) => (String(t.content || "").length > CHARS ? { ...t, content: t.content.slice(0, CHARS), cut: true } : t));
}
export const joinTurns = (old, add) => { const ids = new Set(old.map((t) => t.id)); return trim([...old, ...add.filter((t) => !ids.has(t.id))]); };

export function useChat(key, meta = {}) {
  const [turns, set] = useState([]), box = useRef(null);
  const show = (b, d) => { if (b !== box.current) return; const old = (d?.turns || []).map((t, i) => (t.id ? t : { ...t, id: "cu" + i })), ids = new Set(old.map((t) => t.id)), all = [...old, ...[...b.wait.values()].filter((t) => !ids.has(t.id))]; set(all); return all; };
  useEffect(() => {
    const b = (box.current = { key, wait: new Map(), first: null }); set([]);
    const read = () => load("chats", key, true).then((d) => show(b, d), () => show(b, null));
    b.first = read(); const back = () => document.visibilityState === "visible" && !b.wait.size && read();
    document.addEventListener("visibilitychange", back); return () => { document.removeEventListener("visibilitychange", back); if (box.current === b) box.current = null; };
  }, [key]);
  return {
    turns, box,
    // Thêm lượt vào màn hình ngay, chưa lưu.
    add(b, t) { const x = { id: uid(), at: Date.now(), ...t }; b.wait.set(x.id, x); if (b === box.current) set((c) => [...c, x]); return x; },
    keep(b) { const n = [...b.wait.values()]; if (!n.length) return Promise.resolve(); return store("chats", b.key, (d) => ({ ...(d || {}), ...meta, turns: joinTurns(d?.turns || [], n) })).then(() => n.forEach((t) => b.wait.delete(t.id)), (e) => fail(e, "Chưa lưu được hội thoại")); },
    clear() { const old = turns; set([]); box.current?.wait.clear(); store("chats", key, (d) => ({ ...(d || {}), ...meta, turns: [] })).catch((e) => fail(e, "Chưa xóa được hội thoại")); return () => { set(old); store("chats", key, (d) => ({ ...(d || {}), ...meta, turns: joinTurns(old, d?.turns || []) })).catch(fail); }; },
  };
}

// Khung hội thoại tự cuộn xuống cuối, trừ khi người dùng đang cuộn lên đọc lại.
export function useTail(deps) {
  const r = useRef(), low = useRef(true), was = useRef(0);
  useEffect(() => { const e = r.current; if (!e) return undefined; 
    // Nội dung dài thêm cũng làm khoảng cách tới đáy tăng, nên chỉ coi là "đang đọc lại" khi vị trí cuộn đi lên.
    const f = () => { if (e.scrollHeight - e.scrollTop - e.clientHeight < 60) low.current = true; else if (e.scrollTop < was.current - 2) low.current = false; was.current = e.scrollTop; };
    e.addEventListener("scroll", f, { passive: true }); return () => e.removeEventListener("scroll", f); }, []);
  useEffect(() => { if (low.current) r.current?.scrollTo(0, 1e9); }, deps);
  return [r, () => (low.current = true)];
}
