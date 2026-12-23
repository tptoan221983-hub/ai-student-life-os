// Lộ trình tốt nghiệp: so môn đã học với chương trình đào tạo, xét môn tiên quyết, gợi ý học kỳ tới. Không gọi AI, có test.
import { norm, sum, cut } from "../util.js";
import { cells, numOf } from "./transcript.js";

const K = (s) => norm(s).replace(/[^a-z0-9]/g, "");
export const PRE = { tq: "tiên quyết", ht: "học trước", sh: "song hành" };

export function degree(cur, courses, resultOf, nowSem) {
  const at = new Map(); // mã hoặc tên -> các lần học
  const put = (k, c) => k && (at.get(k) || at.set(k, []).get(k)).push(c);
  for (const c of courses) if (c.status !== "withdrawn") { put(K(c.code), c); if (K(c.name) !== K(c.code)) put(K(c.name), c); }
  const tries = (i) => [...new Set([i.code, i.name, ...(i.eq || [])].flatMap((x) => at.get(K(x)) || []))], items = [], by1 = new Map(), used = new Set();
  for (const i of cur.items) {
    const cs = tries(i).map((c) => ({ c, r: resultOf(c) })); cs.forEach((x) => used.add(x.c.id));
    const ok = cs.filter((x) => x.r?.complete && x.r.pass).sort((a, b) => (b.r.gp ?? 0) - (a.r.gp ?? 0) || (b.r.total ?? 0) - (a.r.total ?? 0))[0], now = cs.find((x) => x.c.semesterId === nowSem && x.c.status === "active" && !x.r?.complete), bad = cs.find((x) => x.r?.complete && !x.r.pass);
    const o = { ...i, res: ok || bad || null, status: ok || i.waived ? "pass" : now ? "learning" : bad ? "fail" : "open", tried: cs.some((x) => x.r?.complete) }; items.push(o); if (i.code) by1.set(K(i.code), o); by1.set(K(i.name), by1.get(K(i.name)) || o);
  }
  const look = (code) => { const i = by1.get(K(code)); if (i) return i; const cs = at.get(K(code)); return cs ? { code, name: cs[0].name, status: cs.some((c) => { const r = resultOf(c); return r?.complete && r.pass; }) ? "pass" : cs.some((c) => c.semesterId === nowSem && !resultOf(c)?.complete) ? "learning" : "fail", tried: cs.some((c) => resultOf(c)?.complete) } : { code, name: "", status: "unknown" }; };
  for (const i of items) {
    i.need = (i.pre || []).filter((p) => p.k !== "sh").map((p) => ({ ...p, on: look(p.c) })).filter((p) => !(p.on.status === "pass" || (p.k === "ht" && p.on.tried)));
    if (["open", "fail"].includes(i.status) && i.need.length) { i.locked = true; i.soon = i.need.every((p) => p.on.status === "learning"); }
  }
  const pass = items.filter((i) => i.status === "pass"), have = sum(pass, (i) => i.credits), groups = [...new Set(items.map((i) => i.group || (i.req === false ? "Tự chọn" : "Bắt buộc")))].map((g) => { const x = items.filter((i) => (i.group || (i.req === false ? "Tự chọn" : "Bắt buộc")) === g), elective = x.every((i) => i.req === false), need = cur.needs?.[g] ?? (elective ? null : sum(x, (i) => i.credits)); return { g, elective, need, have: sum(x.filter((i) => i.status === "pass"), (i) => i.credits), n: x.length }; });
  const total = cur.total || sum(groups, (g) => g.need ?? 0) || null;
  const other = courses.filter((c) => c.status !== "withdrawn" && !c.noGpa && !used.has(c.id) && resultOf(c)?.complete && resultOf(c).pass);
  return { items, have, total, left: total == null ? null : Math.max(0, total - have), groups, other, learning: sum(items.filter((i) => i.status === "learning"), (i) => i.credits) };
}

// Chuỗi tiên quyết dài nhất trong các môn chưa đạt: số học kỳ ít nhất phải có.
export function chain(items) {
  const m = new Map(items.filter((i) => i.status !== "pass").map((i) => [K(i.code || i.name), i])), memo = new Map();
  const go = (k, seen) => { if (memo.has(k)) return memo.get(k); if (seen.has(k)) return []; const i = m.get(k); if (!i) return []; const s = new Set(seen).add(k), best = (i.pre || []).filter((p) => p.k !== "sh").map((p) => go(K(p.c), s)).sort((a, b) => b.length - a.length)[0] || []; const r = [...best, i]; memo.set(k, r); return r; };
  return [...m.keys()].map((k) => go(k, new Set())).sort((a, b) => b.length - a.length)[0] || [];
}

// Gợi ý môn cho học kỳ tới, giả định các môn đang học đều qua. Ưu tiên: học lại, bắt buộc, đúng học kỳ khuyến nghị, mở được nhiều môn sau.
export function suggest(d, max = 17) {
  const opens = (i) => d.items.filter((x) => x.status !== "pass" && (x.pre || []).some((p) => K(p.c) === K(i.code || i.name))).length;
  const c = d.items.filter((i) => ["open", "fail"].includes(i.status) && (!i.locked || i.soon)).map((i) => ({ ...i, opens: opens(i) })).filter((i) => i.req !== false || d.groups.some((g) => g.g === (i.group || "Tự chọn") && (g.need == null || g.have < g.need)));
  c.sort((a, b) => (b.status === "fail") - (a.status === "fail") || (a.req === false) - (b.req === false) || (a.term ?? 99) - (b.term ?? 99) || b.opens - a.opens || b.credits - a.credits);
  const pick = [], got = new Map(d.groups.map((g) => [g.g, g.have + sum(d.items.filter((i) => i.status === "learning" && (i.group || (i.req === false ? "Tự chọn" : "Bắt buộc")) === g.g), (i) => i.credits)])); let cr = 0;
  for (const i of c) { const g = i.group || "Tự chọn", need = i.req === false ? d.groups.find((x) => x.g === g)?.need : null; if (cr + i.credits > max + 1e-9 || (need != null && got.get(g) >= need)) continue; pick.push(i); cr += i.credits; got.set(g, (got.get(g) || 0) + i.credits); }
  return { pick, credits: cr, rest: c.filter((i) => !pick.includes(i)) };
}

// Số tín chỉ đạt trung bình mỗi học kỳ chính đã qua, để ước số học kỳ còn lại.
export function pace(courses, resultOf, nowSem) {
  const m = new Map(); for (const c of courses) if (c.semesterId !== nowSem && resultOf(c)?.complete && resultOf(c).pass && c.credits) m.set(c.semesterId, (m.get(c.semesterId) || 0) + c.credits);
  const v = [...m.values()].filter((x) => x >= 6).slice(-4); return v.length >= 2 ? Math.round(sum(v) / v.length) : null;
}

const COL = [
  ["code", /^(ma (mon( hoc)?|hp|hoc phan|mh|so)|ma|mamh|mahp|course code|code)$/], ["name", /^(ten (mon( hoc)?|hp|hoc phan|mh)|mon hoc|hoc phan|course( name| title)?|ten)$/],
  ["credits", /^(so (tin chi|tc|dvht|tin)|tin chi|tc|stc|sotc|credits?)$/], ["term", /^(hoc ky|hk|hoc ky (thu|chuan|du kien|khuyen nghi)|semester|ky)$/],
  ["pre", /(tien quyet|hoc truoc|song hanh|dieu kien|prerequisite)/], ["req", /^(bat buoc ?\/? ?tu chon|loai( mon| hoc phan)?|bb ?\/ ?tc|bat buoc|tu chon|type|tinh chat)$/], ["group", /^(nhom|khoi( kien thuc)?|nhom mon|group)$/],
];
export const preOf = (s, k = "tq") => [...String(s || "").matchAll(/([A-Z]{2,4}\s?\d{3,5}[A-Z]?)\s*(?:\(\s*(TQ|HT|SH|KN)\s*\))?/gi)].map((m) => ({ c: m[1].replace(/\s/g, "").toUpperCase(), k: { TQ: "tq", HT: "ht", SH: "sh", KN: "ht" }[(m[2] || "").toUpperCase()] || k }));
export function parseCurriculum(text) {
  let col = null, term = null, group = ""; const items = [], kinds = {};
  for (const raw of String(text || "").split(/\r?\n/)) {
    if (!raw.trim()) continue; const c = cells(raw), n = c.map((x) => norm(x).replace(/[.:*]/g, "").replace(/\s+/g, " ").trim()), h = n.map((x) => COL.find(([, r]) => r.test(x))?.[0]);
    if (h.includes("code") && h.includes("name") && h.includes("credits")) { col = {}; h.forEach((k, i) => { if (!k) return; if (k === "pre") { (col.pre ||= []).push(i); kinds[i] = /song hanh/.test(n[i]) ? "sh" : /hoc truoc/.test(n[i]) && !/tien quyet/.test(n[i]) ? "ht" : "tq"; } else if (col[k] == null) col[k] = i; }); continue; }
    const full = c.filter(Boolean);
    if (full.length <= 2) { const f = norm(raw).replace(/\s+/g, " "), m = f.match(/(?:hoc ky|\bhk)\s*(?:thu\s*)?(\d{1,2})\b/); if (m) { term = +m[1]; continue; } if (/tu chon|bat buoc|nhom|khoi kien thuc|co so nganh|chuyen nganh|dai cuong/.test(f)) { group = cut(raw.replace(/\s+/g, " ").replace(/^[\s\dIVX.)-]+/, "").replace(/\s*[-:(]\s*\d+\s*(tín chỉ|tc)\)?.*$/i, ""), 60); continue; } }
    if (!col || full.length < 3) continue;
    const g = (k) => (col[k] == null ? "" : c[col[k]] ?? ""), cr = numOf(g("credits")); if (!g("name") || cr == null || /^\d*$/.test(g("name"))) continue;
    const rq = norm(g("req")), own = numOf(g("term")); items.push({ code: g("code").replace(/\s/g, "").toUpperCase(), name: g("name"), credits: cr, term: own ?? term, req: !(/tu chon|^tc$|^x$/.test(rq) && !/bat buoc|^bb$/.test(rq)) && !/tu chon/.test(norm(group)), group: g("group") || group, pre: (col.pre || []).flatMap((i) => preOf(c[i], kinds[i])) });
  }
  return items.length >= 3 ? items : null;
}
