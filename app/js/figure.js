// Hình minh họa động tác: người que vẽ bằng SVG, cử động bằng chính SVG nên không tốn tải trang hay pin.
// Máy đặt giảm chuyển động thì hiện hai tư thế đứng yên cạnh nhau.
import { html, useRef, useState, IB, cx } from "./ui.js";
import { EX } from "./logic/moves.js";
import { frames, shapes, poses, view, pt, W, FLOOR } from "./logic/pose.js";

const calm = () => !!globalThis.matchMedia?.("(prefers-reduced-motion:reduce)").matches, P = (pts) => pts.map((p) => pt(p).join(",")).join(" ");
const memo = new Map(), once = (k, f) => memo.get(k) || memo.set(k, f()).get(k), box = (id) => once(`v:${id}`, () => view(once(`f:${id}`, () => frames(EX[id]))));
// Mỗi nét: fr là cùng một nét ở mọi khung, chỉ một khung thì đứng yên.
function Stroke({ s, fr, dur }) {
  const an = (k, v) => fr && html`<animate attributeName=${k} values=${v.join(";")} dur=${`${dur}s`} repeatCount="indefinite" />`;
  if (s.k === "l") return html`<polyline class=${`f-${s.cls}`} points=${P(s.pts)} stroke-width=${s.w}>${an("points", fr?.map((x) => P(x.pts)))}</polyline>`;
  const [x, y] = pt(s.pts[0]), q = fr?.map((v) => pt(v.pts[0])); return html`<circle class=${cx(`f-${s.cls}`, !s.w && "fill")} cx=${x} cy=${y} r=${s.r} stroke-width=${s.w || undefined}>${an("cx", q?.map((v) => v[0]))}${an("cy", q?.map((v) => v[1]))}</circle>`;
}
const Floor = () => html`<line class="f-soft" x1="3" x2=${W - 3} y1=${FLOOR + 3.5} y2=${FLOOR + 3.5} stroke-width="2" />`;
// Một tư thế đứng yên, dùng trong danh sách. i: 0 tư thế đầu, 1 tư thế cuối.
export const Still = ({ id, i = 1, label }) => { const x = EX[id], p = poses(x), ss = once(`s:${id}:${i}`, () => shapes(p[Math.min(i, p.length - 1)], x.P)); return html`<svg class="fg" viewBox=${box(id)} ...${label ? { role: "img", "aria-label": label } : { "aria-hidden": "true" }}><${Floor} />${ss.map((s) => html`<${Stroke} s=${s} />`)}</svg>`; };
// Hình cử động, có nút dừng.
export function Figure({ id }) {
  const x = EX[id], fr = once(`f:${id}`, () => frames(x)), r = useRef(), [off, setOff] = useState(false), name = `Hình minh họa: ${x.n}`;
  if (fr.length < 2 || calm()) return html`<div class="figs">${poses(x).map((_, i) => html`<${Still} id=${id} i=${i} label=${i ? `${name}, tư thế cuối` : name} />`)}</div>`;
  const tap = () => { const s = r.current; off ? s.unpauseAnimations?.() : s.pauseAnimations?.(); setOff(!off); };
  return html`<div class="figs one"><svg key=${id} ref=${r} class="fg" viewBox=${box(id)} role="img" aria-label=${name}><${Floor} />${fr[0].map((s, i) => html`<${Stroke} s=${s} fr=${fr.map((f) => f[i])} dur=${x.d || x.tp} />`)}</svg><${IB} sm icon=${off ? "play" : "pause"} label=${off ? "Chạy hình" : "Dừng hình"} onClick=${tap} /></div>`;
}
