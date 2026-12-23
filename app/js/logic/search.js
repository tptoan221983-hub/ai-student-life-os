// Truy xuất đoạn tài liệu theo BM25, bỏ dấu tiếng Việt, có cặp âm tiết để khớp cụm từ.
import { norm } from "../util.js";

const STOP = new Set("la va cua cac cho co mot nhung duoc trong khi thi ma voi nay do the nao gi ve tu den hay toi em anh chi ban hoi giai thich tai sao nhu bai chuong phan trang".split(" "));
export const tokens = (s) => {
  const w = norm(s).split(/[^a-z0-9]+/).filter((x) => x.length > 1 || /\d/.test(x));
  const out = w.filter((x) => !STOP.has(x));
  for (let i = 0; i + 1 < w.length; i++) out.push(w[i] + "_" + w[i + 1]);
  return out;
};

export function buildIndex(pages) { // pages: [{docId, p, text}]
  const df = new Map(), rows = [];
  let len = 0;
  for (const pg of pages) {
    const tf = new Map();
    const tk = tokens(pg.text);
    for (const t of tk) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
    rows.push({ pg, tf, n: tk.length }); len += tk.length;
  }
  return { rows, df, avg: rows.length ? len / rows.length : 1, N: rows.length };
}

export function search(ix, query, k = 6, boost = () => 1) {
  const q = [...new Set(tokens(query))];
  const out = [];
  for (const r of ix.rows) {
    let s = 0;
    for (const t of q) {
      const f = r.tf.get(t);
      if (!f) continue;
      const d = ix.df.get(t), idf = Math.log(1 + (ix.N - d + 0.5) / (d + 0.5));
      s += (t.includes("_") ? 1.4 : 1) * idf * ((f * 2.2) / (f + 1.2 * (0.25 + (0.75 * r.n) / ix.avg)));
    }
    if (s > 0) out.push({ ...r.pg, score: s * boost(r.pg) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, k);
}

// Đối chiếu: cụm từ có thật sự nằm trong trang được dẫn không (0..1).
export function matchRate(phrase, text) {
  const q = [...new Set(norm(phrase).split(/[^a-z0-9]+/).filter((x) => x.length > 1 && !STOP.has(x)))];
  if (!q.length) return 1;
  const hay = " " + norm(text).replace(/[^a-z0-9]+/g, " ") + " ";
  return q.filter((w) => hay.includes(" " + w + " ")).length / q.length;
}

// Đoạn trích quanh cụm khớp nhất, để người dùng nhìn thấy ngay.
export function snippet(text, phrase, size = 260) {
  const words = norm(phrase).split(/[^a-z0-9]+/).filter((x) => x.length > 2 && !STOP.has(x));
  const flat = text.replace(/\s+/g, " ").trim(), low = norm(flat);
  if (low.length !== flat.length || !words.length) return flat.slice(0, size);
  let best = 0, at = 0;
  for (let i = 0; i < low.length; i += 40) { const w = low.slice(i, i + size); const c = words.filter((x) => w.includes(x)).length; if (c > best) { best = c; at = i; } }
  return (at ? "…" : "") + flat.slice(at, at + size) + (at + size < flat.length ? "…" : "");
}
