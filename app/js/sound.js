// Giọng đọc và tai nghe có sẵn trong trình duyệt, cùng cách gọi với tts và dictation của Claude.
// Dùng ở chỗ Claude không có giọng đọc: điện thoại, Safari, Firefox và bản chạy ngoài Claude.
const syn = globalThis.speechSynthesis, U = globalThis.SpeechSynthesisUtterance, two = (l) => String(l || "").toLowerCase().slice(0, 2);
const voices = () => { try { return syn?.getVoices?.() || []; } catch { return []; } };
// Giọng tự nhiên trước, giọng cài sẵn trong máy sau.
const best = (l) => { const xs = voices().filter((v) => two(v.lang) === two(l)); return xs.find((v) => /natural|neural|online|enhanced|premium/i.test(v.name)) || xs.find((v) => v.localService) || xs[0] || null; };
// Trình duyệt nạp danh sách giọng sau khi mở trang, có máy không báo lúc nạp xong. got nhận giọng của máy khi có; lời hứa trả về chờ tối đa 2 giây.
export function findVoices(got) {
  if (!syn || !U) return Promise.resolve(); let done = false; const look = () => { if (!done && voices().length) { done = true; got(deviceVoice()); } return done; };
  if (look()) return Promise.resolve(); syn.addEventListener?.("voiceschanged", look);
  return new Promise((ok) => { let n = 0; const t = setInterval(() => { if (look() || ++n > 7) { clearInterval(t); ok(); } }, 250); });
}

// Chrome tự ngắt câu đọc dài quá 15 giây, nên cắt thành đoạn ngắn theo dấu câu.
export const chop = (t, max = 180) => (t.match(/[^.!?;:,\n]+[.!?;:,\n]*\s*/g) || [t]).reduce((o, s) => { if (o.length && (o[o.length - 1] + s).length <= max) o[o.length - 1] += s; else o.push(s); return o; }, []);
function deviceVoice() {
  const on = new Set(); let st = "idle", cur = null, rate = 1;
  const set = (state, reason) => { st = state; on.forEach((f) => f({ state, ...(reason ? { reason } : {}) })); };
  return {
    has: (l) => !!best(l), name: (l) => best(l)?.name || "", onState: (f) => { on.add(f); return () => on.delete(f); }, setRate: async (r) => { rate = r; },
    // iPhone chỉ cho đọc nếu lần đầu gọi ngay trong cú bấm: đọc một câu rỗng để mở tiếng cho các câu sau.
    prime() { if (!cur) try { const u = new U(" "); u.volume = 0; syn.speak(u); } catch { /* máy không cho */ } },
    speak(xs, o = {}) {
      cur?.end("replaced"); rate = o.rate || rate; const q = xs.flatMap((x) => { const v = best(x.language || "vi"); return v ? chop(x.text).filter((t) => t.trim()).map((text) => ({ text, v })) : []; }); // không có giọng của thứ tiếng nào thì bỏ câu đó, đọc sai giọng chỉ gây rối
      return new Promise((ok, no) => {
        let i = 0, guard = 0, u = null; const me = (cur = {
          end(reason, code = "stopped") { if (cur !== me) return; cur = null; clearTimeout(guard); try { syn.cancel(); } catch { /* đã dừng */ } set("idle", reason); no({ code, reason }); },
          go() {
            clearTimeout(guard); if (cur !== me) return; if (i >= q.length) { cur = null; set("idle", "completed"); return ok({ playedMs: 0 }); }
            const x = q[i++]; u = new U(x.text); u.voice = x.v; u.lang = x.v.lang.replace("_", "-"); u.rate = Math.min(2, Math.max(0.5, rate)); const mine = u;
            u.onstart = () => cur === me && st === "starting" && set("speaking"); u.onend = () => cur === me && u === mine && me.go();
            u.onerror = (e) => { if (cur === me && u === mine && !["canceled", "interrupted"].includes(e.error)) me.end(e.error === "not-allowed" ? "stopped" : "upstream_error", e.error === "not-allowed" ? "no_gesture" : "upstream_error"); };
            // Có máy không báo lúc đọc xong: quá giờ dự tính thì tự sang đoạn kế; không phát ra tiếng nào thì báo lỗi.
            const wait = () => (guard = setTimeout(() => { if (cur !== me) return; if (st === "paused") return wait(); st === "starting" ? me.end("upstream_error", "upstream_error") : me.go(); }, 6000 + (x.text.length * 160) / u.rate)); wait(); syn.speak(u);
          },
          again() { if (cur === me && !syn.speaking && !syn.pending) { i = Math.max(0, i - 1); me.go(); } },
        });
        set("starting"); try { syn.cancel(); } catch { /* chưa đọc gì */ } me.go();
      });
    },
    stop: async () => cur?.end("stopped"), pause: async () => { if (cur) { syn.pause(); set("paused"); } },
    resume: async () => { if (!cur) return; const me = cur; syn.resume(); set("speaking"); setTimeout(() => me.again(), 400); }, // Android hủy hẳn khi tạm dừng: đọc lại đoạn đang dở
  };
}

// ---- Nghe người dùng nói (bản ngoài Claude). Trình duyệt gửi tiếng nói tới máy chủ của hãng để đổi ra chữ. ----
const CODE = { "not-allowed": "not_granted", "service-not-allowed": "not_granted", "audio-capture": "no_mic", network: "upstream_error", "language-not-supported": "unavailable", aborted: "stopped" };
export function browserEar() {
  const SR = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition; if (!SR) return null;
  // Chrome trên Android nghe liền mạch thì trả chữ lặp, nên nghe từng câu rồi tự mở lại tới khi người dùng bấm Xong.
  const P = new Set(), F = new Set(), T = new Set(), on = (s) => (f) => { s.add(f); return () => s.delete(f); }, one = /Android/i.test(navigator.userAgent); let st = "idle", r = null, want = false, rest = "", fast = 0, done = [];
  const set = (state, reason) => { st = state; T.forEach((f) => f({ state, ...(reason ? { reason } : {}) })); }, say = (s, text) => s.forEach((f) => f({ text }));
  return {
    onPartial: on(P), onFinal: on(F), onState: on(T), active: () => st !== "idle",
    start: ({ language = "vi" } = {}) => new Promise((ok, no) => {
      if (st !== "idle") return ok(); let why = "", at = 0; r = new SR(); want = true; rest = ""; fast = 0; r.lang = { vi: "vi-VN", en: "en-US" }[language] || language; r.continuous = !one; r.interimResults = true;
      r.onstart = () => { at = Date.now(); if (st === "starting") { set("listening"); ok(); } };
      r.onresult = (e) => { rest = ""; for (let i = e.resultIndex; i < e.results.length; i++) { const t = (e.results[i][0]?.transcript || "").trim(); if (!t) continue; if (e.results[i].isFinal) say(F, " " + t); else rest = `${rest} ${t}`.trim(); } say(P, rest); };
      r.onerror = (e) => { if (e.error !== "no-speech") why = CODE[e.error] || "upstream_error"; };
      r.onend = () => {
        if (rest) { say(F, " " + rest); rest = ""; say(P, ""); }
        // Người dùng còn nói thì mở lại. Vừa mở đã tắt 3 lần liền thì máy đang không nghe được, không lặp mãi.
        fast = Date.now() - at < 700 ? fast + 1 : 0; if (want && !why && fast < 3) try { return r.start(); } catch { why = "upstream_error"; }
        const was = st; if (want && !why) why = "upstream_error"; want = false; r = null; set("idle", why || "stopped"); if (was === "starting") no({ code: why || "stopped" }); done.splice(0).forEach((f) => f());
      };
      set("starting"); try { r.start(); } catch { want = false; r = null; set("idle", "upstream_error"); no({ code: "upstream_error" }); }
    }),
    stop: () => new Promise((ok) => { want = false; if (st === "idle" || !r) return ok(); done.push(ok); set("finishing"); try { r.stop(); } catch { r = null; set("idle", "stopped"); done.splice(0).forEach((f) => f()); } }),
  };
}
