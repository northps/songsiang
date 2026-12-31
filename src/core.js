// ตรรกะล้วน ไม่แตะ DOM เพื่อให้ทดสอบด้วย node ได้
import { pinyin, customPinyin } from 'pinyin-pro';

// คำที่ไลบรารีอ่านผิดหรือไม่ลดเป็นเสียงเบา
customPinyin({
  说得: 'shuō de', 大城市: 'dà chéng shì', 受不了了: 'shòu bù liǎo le', 一步一步: 'yí bù yí bù', 坦率地: 'tǎn shuài de', 委婉地: 'wěi wǎn de',
  名字: 'míng zi', 谢谢: 'xiè xie', 早上: 'zǎo shang', 晚上: 'wǎn shang', 朋友: 'péng you', 多少: 'duō shao', 有意思: 'yǒu yì si', 商量: 'shāng liang',
  客气: 'kè qi', 怪不得: 'guài bu de', 忍不住: 'rěn bu zhù', 掉链子: 'diào liàn zi', 凑合: 'còu he', 舒服: 'shū fu', 一下子: 'yí xià zi', 不见得: 'bú jiàn de',
  东西: 'dōng xi', 打算: 'dǎ suan', 没关系: 'méi guān xi', 来不及: 'lái bu jí', 时候: 'shí hou', 地铁上: 'dì tiě shang', 对不起: 'duì bu qǐ', 马马虎虎: 'mǎ ma hū hū',
  心里: 'xīn li', 这儿: 'zhè r', 哪儿: 'nǎ r', 一点儿: 'yì diǎn r', 有点儿: 'yǒu diǎn r', 留点儿: 'liú diǎn r', 差点儿: 'chà diǎn r', 一会儿: 'yí huì r',
});
export const pinyinOf = (t) => pinyin(t, { nonZh: 'removed' });
/** แยกข้อความญี่ปุ่นเป็นชิ้น คันจิกำกับคำอ่านแบบ 学生[がくせい] ส่วนคานะแยกทีละตัว */
export const jaParts = (t) => [...t.matchAll(/([\p{Script=Han}々]+)\[([^\]]+)\]|([\s\S])/gu)].map((m) => (m[1] ? { c: m[1], p: m[2] } : { c: m[3], p: '' }));
export const rubyOf = (t, lang = 'zh') => (lang === 'ja' ? jaParts(t.replace(/\s+/g, '')) : zhRuby(t));
const zhRuby = (t) => pinyin(t, { type: 'all' }).map((x) => ({ c: x.origin, p: x.isZh ? x.pinyin : '' }));

export const ACTS = ['words', 'read', 'speak', 'type', 'write', 'quiz', 'talk'];
const HAN = /\p{Script=Han}/u;

export function parseCourse(text, lang) {
  const units = [];
  let u;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const kind = line[0];
    const f = line.slice(2).split('|').map((x) => x.trim());
    if (kind === '#') {
      u = { id: `${lang}:${f[2]}`, lang, level: f[0], title: f[1], head: f[2], words: [], sents: [], dlg: [], grammar: '', accent: '', prompt: '' };
      units.push(u);
    } else if (kind === 'w') u.words.push(lang === 'en' || lang === 'de' ? { t: f[0], ipa: f[1], th: f[2] } : { t: f[0], th: f[1] });
    else if (kind === 's') u.sents.push({ t: f[0], th: f[1] });
    else if (kind === 'd') u.dlg.push({ t: f[0], th: f[1] });
    else if (kind === 'g') u.grammar = line.slice(2);
    else if (kind === 'a') u.accent = line.slice(2);
    else if (kind === 'p') u.prompt = line.slice(2);
    else throw new Error(`บรรทัดไม่รู้จัก: ${line}`);
  }
  return units;
}

export const isHan = (c) => HAN.test(c);
/** ข้อความสำหรับแสดงและอ่านออกเสียง: ตัดช่องว่างระหว่างคำและคำอ่านในวงเล็บ */
export const clean = (t, lang) => (lang === 'zh' ? t.replace(/\s+/g, '') : lang === 'ja' ? t.replace(/([\p{Script=Han}々])\[[^\]]*\]/gu, '$1').replace(/\s+/g, '') : t);
/** คำแกน ไม่รวมคำนำหน้านามเยอรมัน ใช้หาประโยคตัวอย่างและคัดลายมือ */
export const stem = (t, lang) => (lang === 'de' ? t.replace(/^(der|die|das|sich|eine) /, '') : clean(t, lang));

// ---------- ตัวเลขที่ระบบฟังเสียงมักคืนมาเป็นเลขอารบิก ----------
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = '. . twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const enNum = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''));
const Z = '零一二三四五六七八九';
const zhNum = (n) => (n < 10 ? Z[n] : (n >= 20 ? Z[Math.floor(n / 10)] : '') + '十' + (n % 10 ? Z[n % 10] : ''));

const DE = 'null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn'.split(' ');
const DE10 = '. . zwanzig dreißig vierzig fünfzig sechzig siebzig achtzig neunzig'.split(' ');
const deNum = (n) => (n < 20 ? DE[n] : (n % 10 ? (n % 10 === 1 ? 'ein' : DE[n % 10]) + 'und' : '') + DE10[Math.floor(n / 10)]);

export function tokens(text, lang) {
  if (lang === 'de') return text.toLowerCase().normalize('NFC')
    .replace(/(\d{1,2}):(\d{2})(\s*uhr)?/g, (_, a, b) => `${deNum(+a)} uhr${+b ? ' ' + deNum(+b) : ''}`)
    .replace(/%/g, ' prozent').replace(/\d{1,2}(?!\d)/g, (n) => deNum(+n))
    .replace(/-/g, ' ').replace(/ß/g, 'ss').replace(/[^a-z0-9äöü ]+/g, ' ').split(/\s+/).filter(Boolean);
  if (lang === 'zh') {
    const t = text.replace(/(\d{1,2}):(\d{2})/g, (_, a, b) => zhNum(+a) + '点' + (b === '30' ? '半' : +b ? zhNum(+b) + '分' : ''))
      .replace(/\d{1,2}(?!\d)/g, (n) => zhNum(+n));
    return [...t].filter(isHan);
  }
  return text.toLowerCase().replace(/[’‘]/g, "'")
    .replace(/(\d{1,2}):(\d{2})/g, (_, a, b) => enNum(+a) + (+b ? ' ' + enNum(+b) : ''))
    .replace(/%/g, ' percent')
    .replace(/\b\d{1,2}\b/g, (n) => enNum(+n))
    .replace(/-/g, ' ').replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
}

const zhKeys = (toks) => (toks.length ? pinyin(toks.join(''), { type: 'array', toneSandhi: false }) : []);

/** เทียบสิ่งที่ระบบได้ยินกับประโยคเป้าหมาย: บอกทีละคำว่าตรงไหม */
export function compareSpeech(target, said, lang) {
  if (lang === 'ja') return compareJa(target, said);
  const T = tokens(target, lang), S = tokens(said, lang);
  const same2 = (x) => (x === '两' ? '二' : x);
  const a = lang === 'zh' ? zhKeys(T.map(same2)) : T;
  const b = lang === 'zh' ? zhKeys(S.map(same2)) : S;
  const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const words = T.map((t) => ({ t, ok: false }));
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { words[i].ok = true; i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) i++;
    else j++;
  }
  const hit = words.filter((w) => w.ok).length;
  const size = Math.max(a.length, b.length);
  return { words, score: size ? Math.round((100 * hit) / size) : 0 };
}

export const bestMatch = (target, alts, lang) =>
  alts.map((said) => ({ said, ...compareSpeech(target, said, lang) })).sort((x, y) => y.score - x.score)[0];

// ---------- ตรวจคำตอบพิมพ์ ----------
const squash = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const stripTone = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0304\u0301\u030c\u0300]/g, '').normalize('NFC').replace(/ü|u:/g, 'v');

// ---------- ญี่ปุ่น ----------
const hira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
// คำที่ระบบฟังเสียงมักเขียนเป็นคันจิ แต่บทเรียนเขียนเป็นคานะ
const KANA = { 下さい: 'ください', 美味しい: 'おいしい', 有難う: 'ありがとう', 有り難う: 'ありがとう', 宜しく: 'よろしく', 初めまして: 'はじめまして', 頂: 'いただ', 致し: 'いたし', 御座: 'ござ', 出来: 'でき', 何処: 'どこ', 此処: 'ここ', 良かった: 'よかった', 良い: 'いい', 凄い: 'すごい', 綺麗: 'きれい', 諦め: 'あきらめ', 皆: 'みんな', 囁: 'ささや', 所: 'ところ', 事: 'こと', 物: 'もの', 為: 'ため', 等: 'など' };
const jaFlat = (s, words = true) => {
  let t = s.normalize('NFKC').replace(/(\d{1,2}):(\d{2})/g, (_, a, b) => zhNum(+a) + '時' + (b === '30' ? '半' : +b ? zhNum(+b) + '分' : '')).replace(/\d{1,2}(?!\d)/g, (n) => zhNum(+n));
  if (words) for (const [k, v] of Object.entries(KANA)) t = t.replaceAll(k, v);
  return hira(t).replace(/[^\p{Script=Han}\p{Script=Hiragana}々ーa-zA-Z]/gu, '').toLowerCase();
};
/** เทียบทีละชิ้น คันจิแต่ละคำนับว่าตรงถ้าได้ยินเป็นตัวคันจิหรือเป็นคำอ่านก็ได้ */
function compareJa(target, said) {
  const segs = jaParts(target).map((x) => ({ t: x.c, forms: [jaFlat(x.c, false), jaFlat(x.p)].filter(Boolean) })).filter((x) => x.forms.length);
  const run = (S) => {
    const L = Array.from({ length: segs.length + 1 }, () => new Array(S.length + 1).fill(0));
    const fit = (i, j) => segs[i].forms.find((f) => S.startsWith(f, j));
    for (let i = segs.length - 1; i >= 0; i--) for (let j = S.length - 1; j >= 0; j--) {
      const f = fit(i, j);
      L[i][j] = Math.max(L[i + 1][j], L[i][j + 1], f ? segs[i].t.length + L[i + 1][j + f.length] : 0);
    }
    const words = segs.map((x) => ({ t: x.t, ok: false }));
    let i = 0, j = 0, hit = 0, used = 0;
    while (i < segs.length && j < S.length) {
      const f = fit(i, j);
      if (f && L[i][j] === segs[i].t.length + L[i + 1][j + f.length]) { words[i].ok = true; hit += segs[i].t.length; used += f.length; i++; j += f.length; }
      else if (L[i][j] === L[i + 1][j]) i++;
      else j++;
    }
    const size = Math.max(segs.reduce((a, x) => a + x.t.length, 0), hit + S.length - used);
    return { words, score: size ? Math.round((100 * hit) / size) : 0 };
  };
  const a = run(jaFlat(said, false)), b = run(jaFlat(said));
  return a.score >= b.score ? a : b;
}
const KANA_ROW = { あ: 'a i u e o', か: 'ka ki ku ke ko', さ: 'sa shi su se so', た: 'ta chi tsu te to', な: 'na ni nu ne no', は: 'ha hi fu he ho', ま: 'ma mi mu me mo', ら: 'ra ri ru re ro', が: 'ga gi gu ge go', ざ: 'za ji zu ze zo', だ: 'da ji zu de do', ば: 'ba bi bu be bo', ぱ: 'pa pi pu pe po' };
const KANA_CHARS = { あ: 'あいうえお', か: 'かきくけこ', さ: 'さしすせそ', た: 'たちつてと', な: 'なにぬねの', は: 'はひふへほ', ま: 'まみむめも', ら: 'らりるれろ', が: 'がぎぐげご', ざ: 'ざじずぜぞ', だ: 'だぢづでど', ば: 'ばびぶべぼ', ぱ: 'ぱぴぷぺぽ' };
const RO = { や: 'ya', ゆ: 'yu', よ: 'yo', わ: 'wa', を: 'o', ん: 'n', ゔ: 'vu' };
for (const [k, v] of Object.entries(KANA_ROW)) v.split(' ').forEach((r, i) => { RO[KANA_CHARS[k][i]] = r; });
const SMALL = { ゃ: 'ya', ゅ: 'yu', ょ: 'yo', ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o' };
function romaji(kana) {
  let out = '', double = false;
  for (const c of hira(kana)) {
    if (c === 'っ') { double = true; continue; }
    if (c === 'ー') { out += out.at(-1) ?? ''; continue; }
    if (SMALL[c]) { const s = SMALL[c]; out = 'ゃゅょ'.includes(c) ? out.slice(0, -1) + (/(sh|ch|j)i$/.test(out) ? s.slice(1) : s) : out.slice(0, -1) + s; continue; }
    const r = RO[c] ?? (/[a-z]/i.test(c) ? c.toLowerCase() : '');
    out += (double && r ? (r.startsWith('ch') ? 't' : r[0]) : '') + r;
    if (r) double = false;
  }
  return out;
}
const reading = (s) => jaParts(s).map((x) => x.p || x.c).join('');
const PARTICLE = /^(は|では|には|とは|それでは|こんにちは|こんばんは|ては|じゃあは)$/;
/** โรมาจิของข้อความที่เว้นวรรคคำไว้ คำช่วย は へ を เขียนตามเสียงจริง (wa e o) */
export const romajiOf = (t, spoken = true) => t.split(/\s+/).map((w) => {
  if (spoken && w === 'へ') return 'e';
  const r = romaji(reading(w));
  return spoken && PARTICLE.test(w) ? r.replace(/ha$/, 'wa') : w === 'を' && !spoken ? 'wo' : r;
}).filter(Boolean).join(' ');
// ยุบวิธีสะกดโรมาจิหลายแบบ (shi/si, tsu/tu, m/n) ให้เทียบกันได้
const roKey = (s) => s.toLowerCase().normalize('NFD').replace(/[ōô]|o[\u0304\u0302]/g, 'ou').replace(/u[\u0304\u0302]/g, 'uu').replace(/([aei])[\u0304\u0302]/g, '$1$1').replace(/[^a-z]/g, '')
  .replace(/cch/g, 'tch').replace(/m(?=[bmp])/g, 'n').replace(/shi/g, 'si').replace(/sh/g, 'sy').replace(/chi/g, 'ti').replace(/ch/g, 'ty').replace(/tsu/g, 'tu').replace(/ji/g, 'zi').replace(/jy?/g, 'zy').replace(/fu/g, 'hu');
const short = (s) => s.replace(/o[ou]+/g, 'o').replace(/([aiue])\1+/g, '$1');
function checkJa(target, typed) {
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(typed)) {
    const r = compareJa(target, typed);
    return { ok: r.score === 100, note: r.score < 100 && r.score >= 70 ? 'ใกล้มากแล้ว ลองเทียบทีละตัวดูนะ' : '' };
  }
  const got = roKey(typed);
  if (!got) return { ok: false };
  const want = [romajiOf(target), romajiOf(target, false)].map(roKey);
  if (want.includes(got)) return { ok: true };
  if (want.map(short).includes(short(got))) return { ok: true, note: `ถูกแล้ว แต่สระเสียงยาวต้องลากให้ครบนะ: ${romajiOf(target)}` };
  return { ok: false };
}
function checkDe(target, typed) {
  const key = (s) => tokens(s, 'de').join(' '), wide = (s) => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue');
  const a = key(target), b = key(typed);
  if (a === b || wide(a) === wide(b)) {
    const cased = (s) => s.normalize('NFC').replace(/ß/g, 'ss').replace(/[^\p{L} ]/gu, ' ').split(/\s+/).filter(Boolean).slice(1).join(' ');
    return { ok: true, note: a === b && cased(target) !== cased(typed) ? 'ถูกแล้ว แต่คำนามเยอรมันขึ้นต้นด้วยตัวใหญ่เสมอนะ' : '' };
  }
  const bare = (s) => s.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u');
  return { ok: false, note: bare(a) === bare(b) ? 'เกือบแล้ว ลืมจุดสองจุดบน ä ö ü (พิมพ์ ae oe ue แทนได้)' : '' };
}

export function checkTyped(target, typed, lang) {
  if (lang === 'ja') return checkJa(target, typed);
  if (lang === 'de') return checkDe(target, typed);
  if (lang === 'en') return { ok: tokens(target, 'en').join(' ') === tokens(typed, 'en').join(' ') };
  const want = tokens(target, 'zh').join('');
  if ([...typed].some(isHan)) {
    const got = tokens(typed, 'zh').join('');
    if (got === want) return { ok: true };
    const near = got.length === want.length && zhKeys([...got]).join() === zhKeys([...want]).join();
    return { ok: false, note: near ? 'เสียงถูกแล้ว แต่เป็นอักษรคนละตัวกันนะ' : '' };
  }
  if (!typed.trim()) return { ok: false };
  const forms = [true, false].map((toneSandhi) => ({
    num: pinyin(want, { type: 'array', toneType: 'num', toneSandhi }).join('').replace(/ü/g, 'v').replace(/0/g, ''),
    full: pinyin(want, { type: 'array', toneSandhi }).join(''),
  }));
  const num = forms[0].num;
  const got = squash(stripTone(typed)).replace(/[05]/g, '');
  const noTone = (s) => s.replace(/\d/g, '');
  if (/\d/.test(got)) return forms.some((f) => f.num === got) ? { ok: true } : { ok: false, note: noTone(got) === noTone(num) ? 'ตัวสะกดถูก แต่วรรณยุกต์ยังไม่ตรง' : '' };
  const marked = typed.normalize('NFD').match(/[\u0304\u0301\u030c\u0300]/);
  if (got !== noTone(num)) return { ok: false };
  if (!marked) return { ok: true, note: 'รอบหน้าลองใส่วรรณยุกต์ด้วยก็ดีนะ เช่น ni3hao3' };
  const flat = (s) => s.toLowerCase().normalize('NFC').replace(/[^\p{L}]/gu, '');
  return forms.some((f) => flat(f.full) === flat(typed)) ? { ok: true } : { ok: false, note: 'ตัวสะกดถูก แต่วรรณยุกต์ยังไม่ตรง' };
}

// ---------- ทบทวนแบบเว้นช่วง ----------
export const GAPS = [0, 1, 3, 7, 16, 35, 90];
const DAY = 864e5;
export function review(card, ok, now) {
  const box = ok ? Math.min((card?.box ?? 0) + 1, GAPS.length - 1) : 0;
  return { box, due: ok ? now + GAPS[box] * DAY : now + 6e5, at: now };
}
export const dueCards = (cards, now) => Object.entries(cards).filter(([, c]) => c.due <= now).sort((a, b) => a[1].due - b[1].due).map(([id]) => id);

// ---------- ความคืบหน้า ----------
export const emptyProgress = () => ({ v: 1, done: {}, cards: {}, days: {}, custom: {} });

export function mergeProgress(a, b) {
  const out = emptyProgress();
  for (const p of [a, b]) {
    if (!p || p.v !== 1) continue;
    for (const [u, acts] of Object.entries(p.done ?? {})) {
      out.done[u] ??= {};
      for (const [k, s] of Object.entries(acts)) out.done[u][k] = Math.max(out.done[u][k] ?? 0, s);
    }
    for (const [k, c] of Object.entries(p.cards ?? {})) if (!out.cards[k] || c.at > out.cards[k].at) out.cards[k] = c;
    for (const [d, x] of Object.entries(p.days ?? {})) out.days[d] = Math.max(out.days[d] ?? 0, x);
    Object.assign(out.custom, p.custom ?? {});
  }
  return out;
}

export const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function streak(days, today) {
  const d = new Date(today);
  if (!days[dayKey(d)]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// ---------- ควิซ ----------
export function shuffle(list, rnd = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const PUNCT = /^[，。！？、；：,.!?…「」]+$/;
export const tiles = (s) => s.t.split(' ').filter((x) => x && !PUNCT.test(x));

export function makeQuiz(unit, rnd = Math.random) {
  const { words, sents, lang } = unit;
  const choices = (w, key) => shuffle([w[key], ...shuffle([...new Set(words.map((x) => x[key]))].filter((x) => x !== w[key]), rnd).slice(0, 3)], rnd);
  const ws = shuffle(words, rnd);
  const q = [];
  ws.slice(0, 3).forEach((w) => q.push({ type: 'mean', w, answer: w.th, choices: choices(w, 'th') }));
  ws.slice(3, 6).forEach((w) => q.push({ type: 'pick', w, answer: w.t, choices: choices(w, 't') }));
  ws.slice(6, 9).forEach((w) => q.push({ type: 'listen', w, answer: w.t, choices: choices(w, 't') }));
  const order = shuffle(sents.filter((s) => tiles(s).length >= 3 && tiles(s).length <= 11), rnd).slice(0, 2);
  order.forEach((s) => q.push({ type: 'order', s, answer: tiles(s).join(' '), tiles: shuffle(tiles(s), rnd) }));
  const cloze = [];
  for (const w of ws) {
    for (const s of sents) {
      const parts = s.t.split(' ');
      const at = parts.findIndex((p) => (lang === 'zh' || lang === 'ja' ? p === w.t : p.replace(/[.,!?]/g, '').toLowerCase() === w.t.toLowerCase()));
      if (at < 0) continue;
      const tail = lang === 'en' || lang === 'de' ? parts[at].match(/[.,!?]*$/)[0] : '';
      cloze.push({ type: 'cloze', s, w, before: parts.slice(0, at).join(' '), after: tail + ' ' + parts.slice(at + 1).join(' '), answer: w.t, choices: choices(w, 't') });
      break;
    }
  }
  q.push(...cloze.slice(0, 2));
  return shuffle(q, rnd);
}

// ---------- คำตอบจากคู่สนทนา AI ----------
export function splitReply(text) {
  const [head, fix = ''] = text.split(/\[FIX\]/);
  const [say, th = ''] = head.split(/\[TH\]/);
  return { say: say.replace(/\[[A-Z]*$/, '').trim(), th: th.replace(/\[[A-Z]*$/, '').trim(), fix: fix.trim() };
}

// ---------- คุยฟรี ----------
/** บทคุยฟรี: หัวข้อ "*" เก็บคำรับทั่วไป ที่เหลือเป็นคำถามพร้อมคำตอบตามสิ่งที่ผู้เรียนพูด */
export function parseChat(text) {
  const say = (s) => { const [t, th] = s.split('|'); return { t, th }; };
  const c = { any: { r: [] }, topics: {} };
  let topic, q;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const k = raw.slice(0, raw.indexOf(' ')), v = raw.slice(raw.indexOf(' ') + 1).trim();
    if (k === '#') { topic = v; if (v !== '*') c.topics[v] = []; }
    else if (topic === '*') { if (k === 'r') c.any.r.push(say(v)); else c.any[k] = k.length > 1 ? new RegExp(v, 'i') : say(v); }
    else if (k === 'q') c.topics[topic].push(q = { q: say(v), b: [], h: [] });
    else if (k === 'm') q.m = say(v);
    else if (k === 'h') q.h.push(say(v));
    else if (k === 'b') { const at = v.indexOf(' => '); q.b.push({ re: new RegExp(v.slice(0, at), 'i'), ...say(v.slice(at + 4)) }); }
  }
  return c;
}
export const chatStart = (chat, topic) => ({ chat, qs: chat.topics[topic], i: 0, stuck: false, used: [] });
const joinSay = (list, lang) => { const gap = lang === 'en' || lang === 'de' ? ' ' : ''; return { t: list.map((x) => x.t).join(gap), th: list.map((x) => x.th).join(' ') }; };
/** ตอบหนึ่งตา แก้ state ในตัว คืนคำพูด และบอกว่าควรช่วยใบ้คำตอบ (help) หรือคุยจบแล้ว (end) */
export function chatTurn(st, said, lang, rnd = Math.random) {
  const { any } = st.chat, cur = st.qs[st.i], cj = lang === 'zh' || lang === 'ja';
  let s = said.normalize('NFC').replace(/[’‘]/g, "'").trim();
  if (cj) s = clean(s, lang);
  s = s.replace(/[。.!！\s]+$/, '');
  const out = (list, more = {}) => ({ ...joinSay(list, lang), ...more });
  if (any.bye.test(s)) return out([any.E], { end: true });
  if (any.again.test(s)) return out([any.A, cur.q], { help: true });
  const go = (list) => {
    st.i++; st.stuck = false;
    return st.i < st.qs.length ? out([...list, st.qs[st.i].q]) : out([...list, any.E], { end: true });
  };
  if (any.dunno.test(s)) { if (st.stuck) return go([cur.m]); st.stuck = true; return out([any.D], { help: true }); }
  // แยกส่วนที่ถามกลับออก เหลือเฉพาะส่วนที่ตอบ
  let mine = s, asked = false;
  const y = any.you.exec(s), a = y ? null : any.ask.exec(s);
  if (y) { asked = true; mine = s.slice(0, y.index); }
  else if (a) { asked = true; const cut = s.slice(0, a.index).search(/[.,!?，。！？、](?!.*[.,!?，。！？、])/); mine = cut < 0 ? (a.index && !cj && a[0] !== '?' ? s.slice(0, a.index) : '') : s.slice(0, cut); }
  mine = mine.replace(/^[\s.,!?，。！？、]+|[\s.,!?，。！？、]+$/g, '');
  const hit = cur.b.find((b) => b.re.test(mine));
  const short = cj ? [...mine].length <= 3 : mine.split(/\s+/).filter(Boolean).length <= 1;
  if (!hit && short) {
    if (asked) return out([cur.m, any.Y]);
    if (!st.stuck) { st.stuck = true; return out([any.M], { help: true }); }
  }
  let r;
  if (hit) { let n = hit.re.exec(mine)[1]?.trim() ?? ''; n = n.charAt(0).toUpperCase() + n.slice(1); r = { t: hit.t.replace('$1', () => n), th: hit.th.replace('$1', () => n) }; }
  else { const left = any.r.filter((x) => !st.used.includes(x)); r = (left.length ? left : any.r)[Math.floor(rnd() * (left.length || any.r.length))]; st.used.push(r); }
  return go(asked ? [r, cur.m] : [r]);
}

// ---------- ระดับเสียง ----------
/** หาความถี่มูลฐานด้วย autocorrelation; คืน 0 ถ้าไม่ใช่เสียงก้อง */
export function pitchOf(buf, rate) {
  let rms = 0;
  for (const x of buf) rms += x * x;
  if (Math.sqrt(rms / buf.length) < 0.012) return 0;
  const lo = Math.floor(rate / 500), hi = Math.min(Math.floor(rate / 65), buf.length >> 1);
  const n = buf.length - hi;
  const c = new Float32Array(hi + 2);
  let best = 0;
  for (let lag = lo; lag <= hi; lag++) {
    let s = 0, e0 = 0, e1 = 0;
    for (let i = 0; i < n; i++) { s += buf[i] * buf[i + lag]; e0 += buf[i] ** 2; e1 += buf[i + lag] ** 2; }
    c[lag] = s / Math.sqrt(e0 * e1 || 1);
    if (c[lag] > best) best = c[lag];
  }
  if (best < 0.75) return 0;
  // ยอดแรกที่สูงใกล้ยอดสูงสุด กันการจับผิดเป็นอ็อกเทฟต่ำ
  for (let lag = lo + 1; lag < hi; lag++) {
    if (c[lag] > best * 0.92 && c[lag] >= c[lag - 1] && c[lag] >= c[lag + 1]) {
      const d = c[lag - 1] - 2 * c[lag] + c[lag + 1];
      return rate / (lag + (d ? (0.5 * (c[lag - 1] - c[lag + 1])) / d : 0));
    }
  }
  return 0;
}

export const TONES = { 1: [5, 5, 5, 5, 5], 2: [3, 3.3, 3.8, 4.4, 5], 3: [2.2, 1.4, 1, 1.6, 3.4], 4: [5, 4.4, 3.4, 2.2, 1] };

/** Hz ตลอดพยางค์ -> เส้น semitone 20 จุดที่ลบค่ากลางแล้ว หรือ null ถ้าเสียงสั้นเกินไป */
export function contour(hz) {
  let v = hz.filter((x) => x > 0);
  if (v.length < 6) return null;
  const mid = [...v].sort((a, b) => a - b)[v.length >> 1];
  v = v.map((x) => 12 * Math.log2(x / mid)).filter((x) => Math.abs(x) < 14);
  v = v.map((_, i) => { const w = v.slice(Math.max(0, i - 2), i + 3).sort((a, b) => a - b); return w[w.length >> 1]; });
  if (v.length < 6) return null;
  return Array.from({ length: 20 }, (_, i) => {
    const p = (i / 19) * (v.length - 1), k = Math.floor(p);
    return v[k] + ((v[k + 1] ?? v[k]) - v[k]) * (p - k);
  });
}

export function guessTone(c) {
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const start = avg(c.slice(1, 4)), end = avg(c.slice(-4, -1));
  const low = Math.min(...c), at = c.indexOf(low);
  const dipIn = start - low, dipOut = end - low;
  if (at > 3 && at < 17 && dipIn > 1.2 && dipOut > 1.2) return 3;
  if (end - start > 1.8) return 2;
  if (start - end > 2.5) return 4;
  return 1;
}
