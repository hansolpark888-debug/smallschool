// 한글 학교·지역 이름을 로마자(국어의 로마자 표기법)와 키릴 문자(콘체비치 표기)로 바꾸기.
// 소리 나는 대로(본량 → Bollyang/Поллян, 신라 → Silla) 적되, 된소리되기·ㄴ 첨가는 반영하지 않음(표기법과 같음).
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
// 겹받침: [남는 받침, 뒤 모음으로 넘어가는 자음]
const SPLIT = { 'ㄳ': ['ㄱ', 'ㅅ'], 'ㄵ': ['ㄴ', 'ㅈ'], 'ㄶ': ['ㄴ', ''], 'ㄺ': ['ㄹ', 'ㄱ'], 'ㄻ': ['ㄹ', 'ㅁ'], 'ㄼ': ['ㄹ', 'ㅂ'], 'ㄽ': ['ㄹ', 'ㅅ'], 'ㄾ': ['ㄹ', 'ㅌ'], 'ㄿ': ['ㄹ', 'ㅍ'], 'ㅀ': ['ㄹ', ''], 'ㅄ': ['ㅂ', 'ㅅ'] };
// 받침 대표음: K T P N L M NG H
const REP = { 'ㄱ': 'K', 'ㄲ': 'K', 'ㅋ': 'K', 'ㄳ': 'K', 'ㄺ': 'K', 'ㄷ': 'T', 'ㅅ': 'T', 'ㅆ': 'T', 'ㅈ': 'T', 'ㅊ': 'T', 'ㅌ': 'T', 'ㅎ': 'H', 'ㅂ': 'P', 'ㅍ': 'P', 'ㅄ': 'P', 'ㄿ': 'P', 'ㄴ': 'N', 'ㄵ': 'N', 'ㄶ': 'N', 'ㄹ': 'L', 'ㄼ': 'L', 'ㄽ': 'L', 'ㄾ': 'L', 'ㅀ': 'L', 'ㅁ': 'M', 'ㄻ': 'M', 'ㅇ': 'NG' };

function syllables(word) {
  const out = [];
  for (const ch of word) {
    const c = ch.codePointAt(0) - 0xac00;
    if (c < 0 || c > 11171) { out.push({ raw: ch }); continue; }
    out.push({ i: CHO[Math.floor(c / 588)], v: JUNG[Math.floor((c % 588) / 28)], c: JONG[c % 28] });
  }
  return out;
}

/** 소리 바뀜(연음·비음화·유음화·ㅎ 거센소리)을 적용해 [{i, v, c(대표음)}] 로 */
function phon(word) {
  const s = syllables(word);
  for (let k = 0; k < s.length; k++) {
    const a = s[k], b = s[k + 1];
    if (a.raw) continue;
    if (!b || b.raw) { a.c = a.c ? REP[a.c] : ''; continue; }
    let c = a.c;
    if (c && b.i === 'ㅇ' && c !== 'ㅇ') { // 연음: 받침이 뒤 모음으로
      if (SPLIT[c]) { const [stay, move] = SPLIT[c]; c = stay; if (move) b.i = move; else { b.i = stay === 'ㄹ' ? 'ㄹ' : 'ㄴ'; c = ''; } }
      else { b.i = c === 'ㅎ' ? 'ㅇ' : c; c = ''; }
      if (b.v === 'ㅣ' && (b.i === 'ㄷ' || b.i === 'ㅌ')) b.i = b.i === 'ㄷ' ? 'ㅈ' : 'ㅊ'; // 구개음화: 같이 → gachi
    }
    let r = c ? REP[c] : '';
    if (r === 'H') {
      if (b.i === 'ㄱ') { b.i = 'ㅋ'; r = ''; } else if (b.i === 'ㄷ') { b.i = 'ㅌ'; r = ''; } else if (b.i === 'ㅈ') { b.i = 'ㅊ'; r = ''; }
      else if (b.i === 'ㅅ') { b.i = 'ㅆ'; r = ''; } else r = 'T';
    }
    if (b.i === 'ㄴ' || b.i === 'ㅁ') {
      if (r === 'K') r = 'NG'; else if (r === 'T') r = 'N'; else if (r === 'P') r = 'M';
      else if (r === 'L' && b.i === 'ㄴ') b.i = 'ㄹ';
    } else if (b.i === 'ㄹ') {
      if (r === 'N' || r === 'L') r = 'L';
      else if (r) { b.i = 'ㄴ'; if (r === 'K') r = 'NG'; else if (r === 'T') r = 'N'; else if (r === 'P') r = 'M'; }
    }
    a.c = r;
  }
  return s;
}

const RR_I = { 'ㄱ': 'g', 'ㄲ': 'kk', 'ㄴ': 'n', 'ㄷ': 'd', 'ㄸ': 'tt', 'ㄹ': 'r', 'ㅁ': 'm', 'ㅂ': 'b', 'ㅃ': 'pp', 'ㅅ': 's', 'ㅆ': 'ss', 'ㅇ': '', 'ㅈ': 'j', 'ㅉ': 'jj', 'ㅊ': 'ch', 'ㅋ': 'k', 'ㅌ': 't', 'ㅍ': 'p', 'ㅎ': 'h' };
const RR_V = { 'ㅏ': 'a', 'ㅐ': 'ae', 'ㅑ': 'ya', 'ㅒ': 'yae', 'ㅓ': 'eo', 'ㅔ': 'e', 'ㅕ': 'yeo', 'ㅖ': 'ye', 'ㅗ': 'o', 'ㅘ': 'wa', 'ㅙ': 'wae', 'ㅚ': 'oe', 'ㅛ': 'yo', 'ㅜ': 'u', 'ㅝ': 'wo', 'ㅞ': 'we', 'ㅟ': 'wi', 'ㅠ': 'yu', 'ㅡ': 'eu', 'ㅢ': 'ui', 'ㅣ': 'i' };
const RR_C = { K: 'k', T: 't', P: 'p', N: 'n', L: 'l', M: 'm', NG: 'ng', '': '' };

const CY_I = { 'ㄱ': ['к', 'г'], 'ㄲ': ['кк', 'кк'], 'ㄴ': ['н', 'н'], 'ㄷ': ['т', 'д'], 'ㄸ': ['тт', 'тт'], 'ㄹ': ['р', 'р'], 'ㅁ': ['м', 'м'], 'ㅂ': ['п', 'б'], 'ㅃ': ['пп', 'пп'], 'ㅅ': ['с', 'с'], 'ㅆ': ['сс', 'сс'], 'ㅇ': ['', ''], 'ㅈ': ['ч', 'дж'], 'ㅉ': ['чч', 'чч'], 'ㅊ': ['чх', 'чх'], 'ㅋ': ['кх', 'кх'], 'ㅌ': ['тх', 'тх'], 'ㅍ': ['пх', 'пх'], 'ㅎ': ['х', 'х'] };
const CY_V = { 'ㅏ': 'а', 'ㅐ': 'э', 'ㅑ': 'я', 'ㅒ': 'йя', 'ㅓ': 'о', 'ㅔ': 'е', 'ㅕ': 'ё', 'ㅖ': 'йе', 'ㅗ': 'о', 'ㅘ': 'ва', 'ㅙ': 'вэ', 'ㅚ': 'ве', 'ㅛ': 'ё', 'ㅜ': 'у', 'ㅝ': 'во', 'ㅞ': 've', 'ㅟ': 'ви', 'ㅠ': 'ю', 'ㅡ': 'ы', 'ㅢ': 'ый', 'ㅣ': 'и' };
CY_V['ㅞ'] = 'ве';
const CY_C = { K: 'к', T: 'т', P: 'п', N: 'н', L: 'ль', M: 'м', NG: 'н', '': '' };
const VOICED = new Set(['', 'N', 'L', 'M', 'NG']);

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function rr(word) {
  const s = phon(word);
  let out = '';
  s.forEach((x, k) => {
    if (x.raw) { out += x.raw; return; }
    const prev = s[k - 1];
    let i = RR_I[x.i];
    if (x.i === 'ㄹ' && prev && prev.c === 'L') i = 'l';
    out += i + RR_V[x.v] + RR_C[x.c];
  });
  return cap(out);
}

export function cyr(word) {
  const s = phon(word);
  let out = '';
  s.forEach((x, k) => {
    if (x.raw) { out += x.raw; return; }
    const prev = s[k - 1];
    const voiced = prev && !prev.raw && VOICED.has(prev.c);
    let i = CY_I[x.i][voiced ? 1 : 0];
    if (x.i === 'ㄹ' && prev && prev.c === 'L') i = 'л';
    let v = CY_V[x.v];
    if (x.i === 'ㅇ' && x.v === 'ㅔ' && !k) v = 'э';
    if (x.i !== 'ㅇ' && (x.v === 'ㅖ' || x.v === 'ㅒ')) v = 'е'; // 계 → ке
    const next = s[k + 1];
    let c = CY_C[x.c];
    if (x.c === 'L' && next && !next.raw && next.i === 'ㄹ') c = 'л';
    out += i + v + c;
  });
  return cap(out);
}

// ── 학교 이름 ──
const SCHOOL = {
  en: (n) => `${n} Elementary School`,
  ru: (n) => `Начальная школа ${n}`,
  vi: (n) => `Trường Tiểu học ${n}`,
  zh: (n) => `${n}小学`,
};
const BRANCH = {
  en: (main, br) => `${main}, ${br} Branch`,
  ru: (main, br) => `${main}, филиал ${br}`,
  vi: (main, br) => `${main} – phân hiệu ${br}`,
  zh: (main, br) => `${main} ${br}分校`,
};
const CAMPUS = {
  en: (main, br) => `${main}, ${br} Campus`,
  ru: (main, br) => `${main}, кампус ${br}`,
  vi: (main, br) => `${main} – cơ sở ${br}`,
  zh: (main, br) => `${main} ${br}校区`,
};
const conv = (lang, w) => (lang === 'ru' ? cyr(w) : rr(w));

/** '본량초등학교' → {en, ru, vi, zh}; 모양이 다르면 null */
export function schoolName(name) {
  const m = name.match(/^(.+?)초등학교(?:(.+?)(분교장|캠퍼스))?$/);
  if (!m) return null;
  const out = {};
  for (const lang of ['en', 'ru', 'vi', 'zh']) {
    const main = SCHOOL[lang](conv(lang, m[1]));
    out[lang] = m[2] ? (m[3] === '분교장' ? BRANCH : CAMPUS)[lang](main, conv(lang, m[2])) : main;
  }
  return out;
}

// ── 시·군·구 ──
const SGG = {
  en: { 시: (n) => `${n}-si`, 군: (n) => `${n}-gun`, 구: (n) => `${n}-gu` },
  ru: { 시: (n) => `г. ${n}`, 군: (n) => `уезд ${n}`, 구: (n) => `район ${n}` },
  vi: { 시: (n) => `TP. ${n}`, 군: (n) => `huyện ${n}`, 구: (n) => `quận ${n}` },
  zh: { 시: (n) => `${n}市`, 군: (n) => `${n}郡`, 구: (n) => `${n}区` },
};
export function sigunguName(name) {
  const m = name.match(/^(.+)([시군구])$/);
  if (!m) return null;
  const out = {};
  for (const lang of ['en', 'ru', 'vi', 'zh']) out[lang] = SGG[lang][m[2]](conv(lang, m[1]));
  return out;
}
