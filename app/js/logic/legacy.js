// Chuyển chữ của phông TCVN3 (.VnTime…) và VNI (VNI-Times…) sang Unicode, để giáo trình cũ đọc và tìm được.
const T3 = "µ¸¶·¹¨»¾¼½Æ©ÇÊÈÉË®ÌÐÎÏÑªÒÕÓÔÖ×ÝØÜÞßãáâä«åèæçé¬êíëìîïóñòô\u00adõøö÷ùúýûüþ¡¢£¤¥¦§";
const UN = "àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵĂÂÊÔƠƯĐ";
const T = new Map([...T3].map((c, i) => [c, UN[i]])); T.set("μ", "à");
// Dấu dùng trong toán (×, ÷, ·…) chỉ đổi khi dính liền một chữ cái.
const MATHY = /[×÷¬·«»¸µμ]/;

// VNI: chữ gốc đi trước, dấu đi sau.
const V = new Map();
for (const [m, row] of Object.entries({ ù: "áéóúýớứ", ø: "àèòùỳờừ", û: "ảẻỏủỷởử", õ: "ãẽõũỹỡữ", ï: "ạẹọụỵợự" })) [..."aeouyôö"].forEach((b, i) => V.set(b + m, row[i]));
for (const [m, row] of Object.entries({ â: "âêô", á: "ấếố", à: "ầềồ", å: "ẩểổ", ã: "ẫễỗ", ä: "ậệộ" })) [..."aeo"].forEach((b, i) => V.set(b + m, row[i]));
for (const [m, c] of Object.entries({ ê: "ă", é: "ắ", è: "ằ", ú: "ẳ", ü: "ẵ", ë: "ặ" })) V.set("a" + m, c);
for (const [a, c] of Object.entries({ ñ: "đ", æ: "ỉ", ó: "ĩ", ò: "ị", î: "ỵ", ö: "ư", ô: "ơ" })) V.set(a, c);

export function fromTcvn3(s) {
  const L = (c) => !!c && (/\p{L}/u.test(c) || T.has(c));
  // Nhiều tệp PDF ghi mã của "ư" thành dấu gạch nối.
  return s.replace(/([bcdghklmnpqrstvx®])-(?=[¬êíëìîaui\s.,;:)]|$)/gi, "$1\u00ad").replace(/(^|[\s(])-(?=[ua]\s|í[cpnu]|¬[mn])/g, "$1\u00ad").replace(/./gsu, (c, i) => { const u = T.get(c); if (!u) return c; if (MATHY.test(c) && !L(s[i - 1]) && !L(s[i + 1])) return c; return u; });
}
export const fromVni = (s) => s.replace(/[aeouyôö][ùøûõïâáàåãäêéèúüë]|[ñæóòîöô]/gi, (m) => {
  const u = V.get(m.toLowerCase()); if (u) return m[0] !== m[0].toLowerCase() ? u.toUpperCase() : u;
  return [...m].map((c) => { const k = V.get(c.toLowerCase()); return k ? (c !== c.toLowerCase() ? k.toUpperCase() : k) : c; }).join("");
});

// Trang nào thật sự là chữ cũ: nhiều ký tự đặc trưng và gần như không có chữ Việt Unicode.
export function legacyOf(t) {
  const s = t.slice(0, 8000), n = s.replace(/\s/g, "").length; if (n < 40) return null;
  const c = (re) => (s.match(re) || []).length;
  if (c(/[ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹđơư]/gi) / n > 0.01) return null;
  const a = c(/[®¸µμ¶·¹¨©ª«¬¾¼½]/g), b = c(/[aeouyôö][ùøûõïâáàåãä]|ñ/gi), sure = c(/öô|[aeo][âåäá]/gi); // tiếng Pháp, Tây Ban Nha không có các cặp này
  return a / n > 0.03 && a >= b ? "TCVN3" : b / n > 0.03 && sure / n > 0.008 ? "VNI" : null;
}
export function modernize(t) { const k = legacyOf(t); return k ? { text: k === "VNI" ? fromVni(t) : fromTcvn3(t), from: k } : { text: t, from: null }; }
