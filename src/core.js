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
export const rubyOf = (t) => pinyin(t, { type: 'all' }).map((x) => ({ c: x.origin, p: x.isZh ? x.pinyin : '' }));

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
    } else if (kind === 'w') u.words.push(lang === 'en' ? { t: f[0], ipa: f[1], th: f[2] } : { t: f[0], th: f[1] });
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
export const clean = (t, lang) => (lang === 'zh' ? t.replace(/\s+/g, '') : t);

// ---------- ตัวเลขที่ระบบฟังเสียงมักคืนมาเป็นเลขอารบิก ----------
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = '. . twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const enNum = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''));
const Z = '零一二三四五六七八九';
const zhNum = (n) => (n < 10 ? Z[n] : (n >= 20 ? Z[Math.floor(n / 10)] : '') + '十' + (n % 10 ? Z[n % 10] : ''));

export function tokens(text, lang) {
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

export function checkTyped(target, typed, lang) {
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
const PUNCT = /^[，。！？、；：,.!?]+$/;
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
      const at = parts.findIndex((p) => (lang === 'zh' ? p === w.t : p.replace(/[.,!?]/g, '').toLowerCase() === w.t.toLowerCase()));
      if (at < 0) continue;
      const tail = lang === 'en' ? parts[at].match(/[.,!?]*$/)[0] : '';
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
