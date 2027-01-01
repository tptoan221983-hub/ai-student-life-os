// Hình người minh họa động tác, vẽ từ số đo khớp nên mọi bài cùng một dáng và cùng một tỉ lệ.
// Trục: x sang phải, y lên trên, mặt sàn ở y = 0. Góc tính bằng độ: 0 là sang phải, 90 là lên trên.
// Một tư thế: h [x, y] khớp hông; t góc từ hông lên vai; n góc đầu lệch so với thân; c độ cong lưng.
//   Tay gần a, tay xa A; chân gần f, chân xa F. Mỗi chi ghi theo một trong hai cách:
//   [x, y] là điểm bàn tay hoặc cổ chân phải chạm tới (khuỷu, gối tự tính), hoặc { u, l } là góc của đoạn trên và đoạn dưới.
//   e, E: chiều gập khuỷu; k, K: chiều gập gối; q, Q: góc mũi chân.
export const W = 160, H = 126, FLOOR = 118;
const TH = 22, SH = 22, TO = 32, UA = 15, FA = 15, NK = 12.5, TOE = 8;
const rad = (d) => (d * Math.PI) / 180, at = (p, d, l) => [p[0] + l * Math.cos(rad(d)), p[1] + l * Math.sin(rad(d))];

// Hai đoạn nối từ a tới b: tìm khớp giữa. Với không tới thì duỗi thẳng về phía b.
export function joint(a, b, l1, l2, s) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d0 = Math.hypot(dx, dy) || 0.001, d = Math.min(l1 + l2 - 0.01, Math.max(Math.abs(l1 - l2) + 0.01, d0)), f = Math.atan2(dy, dx), c = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  return { mid: [a[0] + l1 * Math.cos(f + s * c), a[1] + l1 * Math.sin(f + s * c)], end: [a[0] + (d * dx) / d0, a[1] + (d * dy) / d0], miss: Math.abs(d0 - d) };
}
const limb = (o, v, l1, l2, s) => { if (Array.isArray(v)) return joint(o, v, l1, l2, s); const mid = at(o, v.u, l1); return { mid, end: at(mid, v.l, l2), miss: 0 }; };

// Vị trí mọi khớp của một tư thế.
export function solve(p) {
  const sh = at(p.h, p.t, TO), hd = at(sh, p.t + (p.n || 0), NK);
  const a = limb(sh, p.a, UA, FA, p.e ?? -1), A = limb(sh, p.A ?? p.a, UA, FA, p.E ?? p.e ?? -1), f = limb(p.h, p.f, TH, SH, p.k ?? 1), F = limb(p.h, p.F ?? p.f, TH, SH, p.K ?? p.k ?? 1);
  return { hip: p.h, sh, hd, a, A, f, F, toe: at(f.end, p.q ?? 0, TOE), Toe: at(F.end, p.Q ?? p.q ?? 0, TOE), c: p.c || 0 };
}

const mix = (a, b, t) => (typeof a === "number" ? a + (b - a) * t : Array.isArray(a) ? a.map((x, i) => mix(x, b[i], t)) : Object.fromEntries(Object.keys(a).map((k) => [k, mix(a[k], b[k], t)])));
const DEF = { n: 0, c: 0, e: -1, k: 1, q: 0 };
// Tư thế ở giữa hai tư thế. Chiều gập khớp giữ theo tư thế đầu.
export function between(A, B, t) {
  const o = {}, full = (p) => ({ ...DEF, ...p, A: p.A ?? p.a, F: p.F ?? p.f, E: p.E ?? p.e ?? -1, K: p.K ?? p.k ?? 1, Q: p.Q ?? p.q ?? 0 }), x = full(A), y = full(B);
  for (const k of Object.keys(x)) o[k] = ["e", "E", "k", "K"].includes(k) ? x[k] : Array.isArray(x[k]) === Array.isArray(y[k]) ? mix(x[k], y[k], t) : t < 0.5 ? x[k] : y[k];
  return o;
}

// ---- Từ khớp ra nét vẽ. Mỗi nét: kiểu (l đường gấp khúc, o vòng tròn), loại (near, far, body, gear, soft), độ dày, các điểm ----
const arc = (a, b, c) => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, q = [m[0] - ((b[1] - a[1]) / d) * c * 2, m[1] + ((b[0] - a[0]) / d) * c * 2]; return [0, 0.25, 0.5, 0.75, 1].map((t) => [(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * q[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * q[1] + t * t * b[1]]); };
const L = (cls, w, ...pts) => ({ k: "l", cls, w, pts }), O = (cls, r, p, w = 0) => ({ k: "o", cls, r, pts: [p], w });
const box = ([x, w, h]) => [L("gear", 3, [x, 0.5], [x, h], [x + w, h], [x + w, 0.5])];
// Đồ vật đứng yên hoặc đi theo khớp. Khóa của P: tên đồ vật, giá trị: vị trí hoặc khớp mà nó gắn vào.
const PROPS = {
  wall: (x) => [L("gear", 3, [x, 0.5], [x, 112])],
  box: (b) => box(b),
  chair: ([x, w, h, back]) => [...box([x, w, h]), L("gear", 3, back > 0 ? [x + w, h] : [x, h], back > 0 ? [x + w + 2, h + 30] : [x - 2, h + 30])],
  seat: ([x, h, back]) => [L("gear", 4, [x - 12, h], [x + 12, h]), L("gear", 3, [x, h], [x, 0.5]), ...(back ? [L("gear", 4, [x - 13, h + 2], [x - 13 + back[0], h + back[1]])] : [])],
  bar: (p) => [O("gear", 2.6, p, 2.4), L("soft", 2, [p[0], p[1] + 3], [p[0], 117])],
  db: (w, s) => [...w].map((c) => O("load", 4.6, s[c].end)),
  one: (_, s) => [O("load", 5.6, [(s.a.end[0] + s.A.end[0]) / 2 + 1, (s.a.end[1] + s.A.end[1]) / 2])],
  bb: (w, s) => [O("plate", 10, w === "back" ? [s.sh[0] - 3, s.sh[1] + 2] : s.a.end, 3)],
  band: (p, s) => [L("band", 2, p === "toe" ? [s.f.end[0] + 1, s.f.end[1]] : p, s.a.end)],
  apart: (_, s) => [L("band", 2, s.A.end, s.a.end)],
  arm: (p, s) => [L("gear", 2.6, p, s.a.end)],
  cable: (p, s) => [L("gear", 1.6, p, s.a.end)],
  plate: (_, s) => [L("gear", 4, at(s.f.end, 128, 13), at(s.f.end, -52, 13))],
  pad: (_, s) => [O("gear", 3.6, [s.f.end[0], s.f.end[1] + 4], 2.4)],
  bike: (_, s) => [O("gear", 14, [38, 14.5], 2.4), O("gear", 14, [116, 14.5], 2.4), L("gear", 2.4, [38, 14.5], [58, 44], [98, 48], [76, 19], [38, 14.5]), L("gear", 2.4, [76, 19], [58, 44], [56, 50]), L("gear", 2.4, [116, 14.5], [98, 48], [100, 57]), L("gear", 2, s.f.end, s.F.end)],
  // Dây nhảy: người ở dưới thấp thì dây vòng qua đầu, người bật lên thì dây lướt dưới chân.
  rope: (_, s) => { const y = s.a.end[1], up = Math.max(0, Math.min(1, (s.hip[1] - 46) / 7)), top = 113 + (1.5 - 113) * up; return [L("band", 1.8, ...Array.from({ length: 15 }, (_, i) => { const u = (i / 14) * Math.PI; return [s.hip[0] + (s.a.end[0] - s.hip[0]) * Math.cos(u) * (1 + 0.25 * Math.sin(u)), y + (top - y) * Math.sin(u)]; }))]; },
};
export function shapes(p, props = {}) {
  const s = solve(p), out = [], under = ["wall", "box", "chair", "seat", "plate", "bike", "arm", "cable"];
  const put = (ks) => { for (const k of ks) if (k in props) out.push(...PROPS[k](props[k], s)); };
  put(under);
  if (props.front) {
    // Nhìn từ trước: hai tay hai chân như nhau, vai và hông có bề ngang.
    const side = (k, dx) => { const q = s[k]; q.mid = [q.mid[0] + dx, q.mid[1]]; q.end = [q.end[0] + dx, q.end[1]]; return q; }, leg = (q, dx) => L("near", 6.2, [p.h[0] + dx, p.h[1]], q.mid, q.end, [q.end[0] + dx * 1.6, q.end[1] - 1.5]), arm = (q, dx) => [L("halo", 8.4, [s.sh[0] + dx, s.sh[1] - 1], q.mid, q.end), L("near", 5.6, [s.sh[0] + dx, s.sh[1] - 1], q.mid, q.end)];
    out.push(leg(side("F", -2.6), -2.6), leg(side("f", 2.6), 2.6), L("body", 13, [p.h[0], p.h[1] + 2], [s.sh[0], s.sh[1] - 2]), O("body", 7, s.hd), ...arm(side("A", -6), -6), ...arm(side("a", 6), 6));
  } else {
    out.push(L("far", 6, p.h, s.F.mid, s.F.end, s.Toe), L("far", 5.4, s.sh, s.A.mid, s.A.end), L("body", 9, ...arc(p.h, s.sh, s.c)), O("body", 7, s.hd));
    out.push(L("near", 6.4, p.h, s.f.mid, s.f.end, s.toe), L("halo", 8.6, s.sh, s.a.mid, s.a.end), L("near", 5.6, s.sh, s.a.mid, s.a.end));
  }
  put(Object.keys(props).filter((k) => PROPS[k] && !under.includes(k)));
  return out;
}
// Khung nhìn vừa với mọi nét của mọi khung hình, cùng tỉ lệ cho mọi bài, sàn luôn ở mép dưới.
export function view(frs) {
  let a = 1e9, b = -1e9, top = 0; for (const f of frs) for (const s of f) for (const [x, y] of s.pts) { const r = (s.r || 0) + s.w / 2; a = Math.min(a, x - r); b = Math.max(b, x + r); top = Math.max(top, y + r); }
  const w = Math.min(W, Math.max(104, b - a + 14, ((top + 14) * W) / H)), h = (w * H) / W; return [r1(Math.max(0, Math.min(W - w, (a + b) / 2 - w / 2))), r1(FLOOR + 8 - h), r1(w), r1(h)].join(" ");
}
const r1 = (v) => Math.round(v * 10) / 10;
export const pt = ([x, y]) => [r1(x), r1(FLOOR - y)];
// Hai tư thế tiêu biểu của một bài. Bài giữ yên chỉ có một.
export const poses = (x) => (x.F ? [x.F(0), x.F(0.5)] : x.B ? [x.A, x.B] : [x.A]);
// Các khung của một vòng chuyển động A, B rồi về A, đã tính sẵn nhịp chậm ở hai đầu. Bài có F (đạp xe, xoay vai) quay đều theo vòng.
export function frames(x, n = 8) {
  if (x.F) return Array.from({ length: 13 }, (_, i) => shapes(x.F(i / 12), x.P));
  if (!x.B) return [shapes(x.A, x.P)];
  const go = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return t * t * (3 - 2 * t); }), seq = [0, ...go, 1, ...go.slice(0, -1).reverse()];
  return seq.map((t) => shapes(between(x.A, x.B, t), x.P));
}
