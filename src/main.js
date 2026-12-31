import HanziWriter from 'hanzi-writer';
import enText from './content/en.txt';
import zhText from './content/zh.txt';
import jaText from './content/ja.txt';
import deText from './content/de.txt';
import enChat from './content/chat-en.txt';
import zhChat from './content/chat-zh.txt';
import jaChat from './content/chat-ja.txt';
import deChat from './content/chat-de.txt';
import { CAN_DO } from './content/cando.js';
import * as C from './core.js';
import * as S from './speech.js';
import * as X from './sounds.js';
import * as Sync from './sync.js';
import * as AI from './ai.js';

// ---------- ที่เก็บข้อมูลในเครื่อง ----------
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast('บันทึกลงเครื่องไม่ได้เลย เช็กหน่อยว่าพื้นที่เต็ม หรือเปิดโหมดส่วนตัวอยู่ไหม'); } };
const P_KEY = 'songsiang.progress', S_KEY = 'songsiang.settings';
let prog = C.mergeProgress(C.emptyProgress(), read(P_KEY, null));
const set = { lang: 'en', accent: { en: 'en-US', zh: 'zh-CN' }, voice: {}, rate: 0.9, pinyin: true, theme: 'auto', apiKey: '', model: AI.MODELS[0][0], clientId: '', ...read(S_KEY, {}) };
set.accent = { en: 'en-US', zh: 'zh-CN', ja: 'ja-JP', de: 'de-DE', ...set.accent };
const saveSet = () => write(S_KEY, set);
let config = {};
let syncTimer;
const saveProg = () => {
  write(P_KEY, prog);
  if (Sync.connected()) { clearTimeout(syncTimer); syncTimer = setTimeout(() => doSync().catch((e) => toast(e.message)), 4000); }
};
const doSync = () => Sync.syncNow(() => prog, C.mergeProgress, (m) => { prog = C.mergeProgress(prog, m); write(P_KEY, prog); });
const addXp = (n) => { const k = C.dayKey(new Date()); prog.days[k] = (prog.days[k] ?? 0) + n; saveProg(); };
const finish = (unit, act, score) => { (prog.done[unit.id] ??= {})[act] = Math.max(prog.done[unit.id][act] ?? 0, score); addXp(10); };
const grade = (id, ok) => { prog.cards[id] = C.review(prog.cards[id], ok, Date.now()); };

const COURSE = { en: C.parseCourse(enText, 'en'), zh: C.parseCourse(zhText, 'zh'), ja: C.parseCourse(jaText, 'ja'), de: C.parseCourse(deText, 'de') };
const unitsOf = (lang) => [...COURSE[lang], ...Object.values(prog.custom).filter((u) => u.lang === lang)];
const findUnit = (id) => Object.values(COURSE).flat().find((u) => u.id === id) ?? prog.custom[id];
const LEVELS = { en: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], zh: ['HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6'], ja: ['N5', 'N4', 'N3', 'N2', 'N1', 'N1+'], de: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] };
const CHAT = { en: C.parseChat(enChat), zh: C.parseChat(zhChat), ja: C.parseChat(jaChat), de: C.parseChat(deChat) };
/** ข้อความและข้อมูลเฉพาะของแต่ละภาษา */
const LANG = {
  en: { name: 'อังกฤษ', base: 'รู้จักตัวอักษร A ถึง Z', hello: 'Nice to meet you. How was your day?', voice: 'This is how I sound.', speed: 'Is this speed okay?', write: 'Write here…', chat: 'Say something…', begin: '(Start the scene. You speak first.)', type: 'ได้ยินอะไรก็พิมพ์แบบนั้นเลย ตัวใหญ่ตัวเล็กไม่ต้องห่วง', accents: X.EN_ACCENTS, pairs: X.EN_PAIRS, rhythm: X.RHYTHM_EN, compare: X.EN_COMPARE },
  zh: { name: 'จีน', base: 'รู้จักพินอินและเส้นพื้นฐาน', hello: '你好，很高兴认识你。', voice: '我的声音是这样的。', speed: '这个速度可以吗？', write: '用中文写…', chat: '说点什么…', begin: '（开始吧，你先说。）', type: 'พิมพ์เป็นอักษรจีน หรือพินอินก็ได้ เช่น ni3hao3', accents: X.ZH_ACCENTS, pairs: X.ZH_PAIRS, rhythm: X.RHYTHM_ZH, compare: X.ZH_COMPARE },
  ja: { name: 'ญี่ปุ่น', base: 'รู้จักฮิรางานะและคาตาคานะ', hello: 'はじめまして。よろしくお願いします。', voice: '私の声はこんな感じです。', speed: 'この速さでいいですか。', write: '日本語で書いてみましょう…', chat: '何か話してみましょう…', begin: '（始めましょう。先に話してください。）', type: 'พิมพ์เป็นคันจิ คานะ หรือโรมาจิก็ได้ เช่น watashi', accents: X.JA_ACCENTS, pairs: X.JA_PAIRS, rhythm: X.RHYTHM_JA },
  de: { name: 'เยอรมัน', base: 'รู้จักตัวอักษรและเสียงเยอรมัน', hello: 'Freut mich! Wie war dein Tag?', voice: 'So klingt meine Stimme.', speed: 'Ist das Tempo so in Ordnung?', write: 'Schreib hier…', chat: 'Sag etwas…', begin: '(Fang bitte an. Du sprichst zuerst.)', type: 'ได้ยินอะไรก็พิมพ์แบบนั้นเลย ไม่มีแป้นเยอรมันก็พิมพ์ ae oe ue ss แทนได้', accents: X.DE_ACCENTS, pairs: X.DE_PAIRS, rhythm: X.RHYTHM_DE, compare: X.DE_COMPARE },
};
const cjk = (lang) => lang === 'zh' || lang === 'ja';
const LEVEL_NOTE = ['เริ่มจากศูนย์', 'คุยเรื่องใกล้ตัว', 'เอาตัวรอดได้', 'คุยและทำงานได้คล่อง', 'ใช้ได้อย่างมีชั้นเชิง', 'ใกล้เจ้าของภาษา'];
const ACT_NAME = { words: 'รู้จักคำใหม่', read: 'ฟังและอ่าน', speak: 'ลองพูดตาม', type: 'ฟังแล้วพิมพ์', write: 'เขียนด้วยมือ', quiz: 'เล่นควิซ', talk: 'คุยโต้ตอบ' };
const ACT_NOTE = { words: 'คำที่จะได้ใช้ในบทนี้ ดูทีละคำ', read: 'ดูว่าเขาคุยกันยังไง พร้อมเกร็ดภาษา', speak: 'ฟัง แล้วพูดตามทีละประโยค', type: 'ฝึกหูกับฝึกสะกดไปพร้อมกัน', write: 'คัดคำ แล้วลองแต่งเรื่องสั้นๆ', quiz: 'ดูซิว่าจำอะไรได้บ้าง', talk: 'เอาทั้งบทมาคุยกันจริงๆ' };
const no = (u) => COURSE[u.lang].indexOf(u) + 1;
const chapter = (u) => (no(u) ? `บทที่ ${no(u)}` : 'บทพิเศษ');
const unitUrl = (u, act) => `unit/${encodeURIComponent(u.id)}${act ? `/${act}` : ''}`;
const doneCount = (u) => C.ACTS.filter((a) => prog.done[u.id]?.[a] != null).length;
const nextAct = (u) => C.ACTS.find((a) => prog.done[u.id]?.[a] == null);
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

// ---------- ตัวช่วยสร้างหน้า ----------
const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter((x) => x != null && x !== false));
  return el;
};
const btn = (label, onclick, cls = '', props = {}) => h('button', { type: 'button', class: `btn ${cls}`, onclick, ...props }, label);
const toast = (msg) => { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 5000); };
const langTag = (lang) => (lang === 'zh' ? (set.accent.zh === 'zh-TW' ? 'zh-Hant' : 'zh-Hans') : lang);
const say = (text, lang, rate = set.rate, accent = set.accent[lang]) => {
  if (!S.hasLanguage(accent) && !say.warned) { say.warned = true; toast(`เครื่องนี้ยังไม่มีเสียงภาษา${LANG[lang].name} แวะดูวิธีเพิ่มที่หน้าสำเนียงได้นะ`); }
  return S.speak(C.clean(text, lang), accent, { rate, voiceName: accent === set.accent[lang] ? set.voice[accent] : undefined });
};
const hearBtn = (text, lang) => btn('ฟังเสียง', () => say(text, lang), 'small');
const slowBtn = (text, lang) => btn('ฟังช้าๆ', () => say(text, lang, 0.55), 'small quiet');

/** ข้อความภาษาเป้าหมาย: จีนมีพินอินกำกับ แตะเพื่อฟัง */
const glyphs = (text, lang) => (cjk(lang) && set.pinyin
  ? C.rubyOf(lang === 'ja' ? text : C.clean(text, lang), lang).map(({ c, p }) => (p ? h('ruby', {}, c, h('rt', {}, p)) : c))
  : [C.clean(text, lang)]);
function target(text, lang, cls = '', tap = true) {
  const t = C.clean(text, lang), inner = glyphs(text, lang);
  return tap
    ? h('button', { type: 'button', class: `target tap ${cls}`, lang: langTag(lang), onclick: () => say(t, lang) }, inner)
    : h('span', { class: `target ${cls}`, lang: langTag(lang) }, inner);
}

// ---------- โหลกับห่าว: ตัวละครสองเสียง ----------
const FACE = {
  hi: '<circle cx="44" cy="44" r="5"/><circle cx="76" cy="44" r="5"/><path d="M46 60q14 13 28 0"/>',
  happy: '<path d="M37 46q7-10 14 0M69 46q7-10 14 0"/><path class="fill" d="M44 57h32q-2 19-16 19T44 57z"/>',
  think: '<circle cx="48" cy="40" r="5"/><circle cx="80" cy="40" r="5"/><path d="M54 63h14"/>',
  oops: '<circle cx="44" cy="44" r="5"/><circle cx="76" cy="44" r="5"/><path d="M46 65q7-8 14 0t14 0"/>',
};
/** อังกฤษตัวกลม จีนตัวเหลี่ยมเหมือนช่องคัดจีน ญี่ปุ่นทรงข้าวปั้น เยอรมันทรงหกเหลี่ยม */
const BODY = {
  en: 'M60 6c31 0 54 19 54 45S91 96 60 96c-8 0-15-1-22-4-8 8-17 12-28 13 6-7 9-14 9-22C11 75 6 64 6 51 6 25 29 6 60 6z',
  zh: 'M26 6h68c12 0 20 8 20 20v50c0 6-2 11-6 14 1 6 3 10 7 15-12 0-21-3-28-9H26C14 96 6 88 6 76V26C6 14 14 6 26 6z',
  ja: 'M60 3c10 0 17 5 23 14l28 47c8 14 1 32-17 32H48c-7 6-16 9-27 9 4-4 7-8 8-10C10 95 1 78 9 64l28-47C43 8 50 3 60 3z',
  de: 'M36 6h48c6 0 10 2 13 7l15 30c2 5 2 10 0 15L99 87c-1 2-2 4-4 5 2 5 5 9 9 13-11 0-20-3-27-9H36c-6 0-10-2-13-7L8 59c-2-5-2-10 0-15l15-31c3-5 7-7 13-7z',
};
function buddy(lang, mood = 'hi') {
  const el = h('span', { class: `buddy ${lang} ${mood}`, 'aria-hidden': 'true' });
  el.innerHTML = `<svg viewBox="0 0 120 110"><path class="body" d="${BODY[lang]}"/><g class="cheek"><circle cx="30" cy="57" r="6"/><circle cx="90" cy="57" r="6"/></g><g class="face">${FACE[mood]}</g></svg>`;
  return el;
}
/** ตัวละครพูดกับผู้เรียน */
const guide = (mood, ...kids) => h('div', { class: 'guide' }, buddy(set.lang, mood), h('div', { class: 'says' }, kids.map((k) => (typeof k === 'string' ? h('p', {}, k) : k))));

// ---------- ธีม ----------
const darkMq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const dark = set.theme === 'dark' || (set.theme !== 'light' && darkMq.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.lang = set.lang;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--desk').trim();
}
darkMq.addEventListener('change', applyTheme);

// ---------- โครงหน้าและเส้นทาง ----------
const ICON = {
  learn: '<path d="M12 6c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2zM12 6v14"/>',
  review: '<path d="M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5"/>',
  talk: '<path d="M4 5h16v11h-9l-5 4v-4H4zM8 10h.01M12 10h.01M16 10h.01"/>',
  accent: '<path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4"/>',
  me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>',
};
const icon = (n) => { const s = h('span', { class: 'ico', 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24">${ICON[n]}</svg>`; return s; };
const NAV = [['learn', 'บทเรียน'], ['review', 'ทวนคำ'], ['talk', 'คุยกัน'], ['accent', 'สำเนียง'], ['me', 'ของฉัน']];
const go = (hash) => { location.hash = hash; };
const link = (hash, cls, ...kids) => h('a', { href: `#/${hash}`, class: cls }, kids);
let cleanup = [];

function render() {
  cleanup.forEach((f) => f()); cleanup = [];
  S.stopSpeaking(); S.abortListening();
  const [page = 'learn', ...rest] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const unit = page === 'unit' && findUnit(rest[0]);
  if (unit && unit.lang !== set.lang) { set.lang = unit.lang; saveSet(); }
  applyTheme();
  const view = { learn, base, unit: unitPage, review: reviewPage, talk: talkPage, accent: accentPage, me: mePage }[page] ?? learn;
  const main = h('main', { id: 'main', tabIndex: -1 }, view(...rest));
  // ระหว่างทำบทเรียนซ่อนเมนู จะได้มีเรื่องเดียวให้สนใจ
  if (unit && C.ACTS.includes(rest[1])) { document.getElementById('app').replaceChildren(stepBar(unit, rest[1]), main); return; }
  const due = C.dueCards(prog.cards, Date.now()).filter((id) => id.startsWith(set.lang)).length;
  document.getElementById('app').replaceChildren(
    h('header', { class: 'top' },
      link('learn', 'brand', 'สองเสียง'),
      h('div', { class: 'langs', role: 'group', 'aria-label': 'ภาษาที่เรียน' }, Object.entries(LANG).map(([l, { name: n }]) =>
        h('button', { type: 'button', 'aria-pressed': String(set.lang === l), onclick: () => { set.lang = l; saveSet(); if (page === 'unit') go('/learn'); else render(); } }, n)))),
    h('nav', { class: 'nav', 'aria-label': 'เมนูหลัก' }, NAV.map(([p, n]) => {
      const a = link(p, '', icon(p), n, p === 'review' && due ? h('b', { class: 'count', 'aria-label': `รอทวน ${due} คำ` }, String(due)) : null);
      if (p === page || (p === 'learn' && ['unit', 'base'].includes(page))) a.setAttribute('aria-current', 'page');
      return a;
    })),
    main,
  );
}
window.addEventListener('hashchange', () => { render(); scrollTo(0, 0); document.getElementById('main').focus({ preventScroll: true }); });

// ---------- แผ่นคัดลายมือ: ภาพจำของแอป ----------
function sheet(text, lang, sub) {
  const zh = cjk(lang), cells = [...C.clean(text, lang)].slice(0, 6);
  return h('button', { type: 'button', class: `sheet ${lang}`, 'aria-label': `ฟัง ${text}`, onclick: () => say(text, lang) },
    zh ? h('span', { class: 'cells', style: `--n:${Math.max(cells.length, 2)}`, lang: langTag(lang) }, cells.map((c) => h('span', { class: 'cell' }, c)))
      : h('span', { class: 'line', lang }, h('span', {}, text)),
    h('span', { class: 'sheet-sub' }, sub));
}

// ---------- หน้าบทเรียนทั้งหมด ----------
const greeting = () => { const t = new Date().getHours(); return t < 4 ? 'ยังไม่นอนอีกเหรอ' : t < 12 ? 'สวัสดีตอนเช้า' : t < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น'; };
function learn() {
  const lang = set.lang, units = COURSE[lang];
  const next = units.find(nextAct);
  const today = prog.days[C.dayKey(new Date())] ?? 0, streak = C.streak(prog.days, new Date());
  const mine = Object.values(prog.custom).filter((u) => u.lang === lang);
  const fresh = !units.some(doneCount);
  const line = !next ? 'คุณเรียนครบทุกบทแล้ว สุดยอดมาก! จะทวน หรือสร้างบทใหม่เองก็ได้นะ'
    : fresh ? 'เรามาเริ่มจากบทแรกกันนะ ไม่ต้องรู้อะไรมาก่อนเลย'
    : doneCount(next) ? `${chapter(next)} เหลืออีก ${7 - doneCount(next)} ขั้น ไปต่อกันเลยไหม` : `พร้อมขึ้น${chapter(next)} แล้ว ไปกันเลย!`;
  return [
    h('h1', { class: 'sr' }, 'บทเรียน'),
    guide(today ? 'happy' : 'hi', h('p', { class: 'hello' }, `${greeting()}!`), line,
      btn(!next ? 'ไปทวนคำ' : doneCount(next) ? `เรียน${chapter(next)} ต่อ` : `เริ่ม${chapter(next)}`, () => go(next ? `/${unitUrl(next)}` : '/review'), 'main'),
      h('p', { class: 'muted' }, today ? `วันนี้ได้ ${today} แต้มแล้ว${streak > 1 ? ` เรียนมา ${streak} วันติดเลย` : ''}` : streak ? `เรียนมา ${streak} วันติดแล้ว วันนี้แวะมาสักขั้นก็พอ` : 'ค่อยๆ ไปวันละขั้นก็ได้ ไม่ต้องรีบ')),
    LEVELS[lang].map((lv, i) => h('section', { class: 'part' },
      h('h2', {}, `ภาค ${i + 1} ${LEVEL_NOTE[i]}`, h('small', {}, `ระดับ ${lv}`)),
      h('ol', { class: 'path' }, i === 0 && h('li', {}, baseBubble(lang)), units.filter((u) => u.level === lv).map((u) => h('li', {}, bubble(u, u === next)))))),
    h('section', { class: 'part' }, h('h2', {}, 'บทพิเศษของคุณ', h('small', {}, 'สร้างเองได้ตามเรื่องที่ชอบ')), mine.length ? h('ol', { class: 'path' }, mine.map((u) => h('li', {}, bubble(u)))) : null, lessonMaker(lang)),
  ];
}
const baseBubble = (lang) => link('base', 'bubble', h('span', { class: 'b-no' }, 'บทนำ'), h('b', {}, LANG[lang].base), h('span', { class: 'b-head' }, 'อ่านไม่ออกเลย เริ่มตรงนี้นะ'));
function bubble(u, now) {
  const n = doneCount(u);
  return link(unitUrl(u), `bubble ${n === 7 ? 'full' : ''} ${now ? 'now' : ''}`,
    h('span', { class: 'b-no' }, chapter(u)), h('b', {}, u.title), h('span', { class: 'b-head', lang: langTag(u.lang) }, u.head),
    n > 0 || now ? h('span', { class: 'b-state' }, h('span', { class: 'dots', 'aria-hidden': 'true' }, C.ACTS.map((a) => h('i', { class: prog.done[u.id]?.[a] != null ? 'on' : '' }))), n === 7 ? 'จบแล้ว' : n ? `${n} จาก 7 ขั้น` : 'บทต่อไปของคุณ') : null);
}
function lessonMaker(lang) {
  if (!set.apiKey) return h('p', { class: 'muted' }, 'อยากเรียนเรื่องที่คุณสนใจโดยเฉพาะไหม ใส่คีย์ Claude ที่หน้า', link('me/ai', '', 'ของฉัน'), 'แล้วกลับมาสั่งบทใหม่ได้เลย');
  const topic = h('input', { type: 'text', required: true, maxlength: '200', placeholder: 'เช่น สัมภาษณ์งานโรงแรม หรือคุยเรื่องฟุตบอล', 'aria-label': 'อยากเรียนเรื่องอะไร' });
  const level = h('select', { 'aria-label': 'ระดับ' }, LEVELS[lang].map((l) => h('option', {}, l)));
  const b = h('button', { class: 'btn main' }, 'สร้างบทให้หน่อย');
  return h('form', { class: 'row', onsubmit: async (e) => {
    e.preventDefault(); b.disabled = true; b.textContent = 'กำลังเขียนบทให้ รอแป๊บนะ…';
    try {
      const l = await AI.makeLesson({ key: set.apiKey, model: set.model, lang, level: level.value, topic: topic.value, accent: set.accent[lang] });
      const id = `${lang}:my-${Date.now()}`;
      prog.custom[id] = { ...l, id, lang, level: level.value };
      saveProg(); go(`/unit/${encodeURIComponent(id)}`);
    } catch (err) { toast(AI.explain(err)); b.disabled = false; b.textContent = 'สร้างบทให้หน่อย'; }
  } }, topic, level, b);
}

// ---------- ปูพื้น ----------
function base() {
  const pad = h('div', {});
  const lang = set.lang, head = [link('learn', 'back', 'ดูทุกบท'), h('h1', {}, LANG[lang].base)];
  if (lang === 'ja') {
    const key = (c) => h('button', { type: 'button', class: 'key', lang: 'ja', onclick: () => { say(c, 'ja'); pad.replaceChildren(hanziPad(c, () => addXp(2), 'ja')); pad.scrollIntoView({ block: 'nearest' }); } }, h('b', {}, c), h('small', {}, C.romajiOf(c, false)));
    return [head, guide('hi', 'ภาษาญี่ปุ่นมีตัวเขียนบอกเสียงสองชุด อ่านออกเสียงเหมือนกันทุกตัว แค่หน้าตาต่างกัน', 'ฮิรางานะใช้กับคำญี่ปุ่น คาตาคานะใช้กับคำต่างประเทศ แตะตัวไหนก็ได้เพื่อฟังและคัดตามนะ'),
      h('h2', {}, 'ฮิรางานะ'), h('div', { class: 'grid five' }, X.HIRAGANA.map(key)), h('h2', {}, 'คาตาคานะ'), h('div', { class: 'grid five' }, X.KATAKANA.map(key)),
      h('div', { class: 'note' }, h('h3', {}, 'จำไว้สามข้อก็อ่านได้เกือบหมด'), 'เติม ゛ แล้วเสียงก้องขึ้น เช่น か (ka) เป็น が (ga) ส่วน ゜ ใช้กับแถว は เป็น ぱ (pa)\nตัวเล็ก ゃ ゅ ょ รวบกับตัวหน้า เช่น き + ゃ เป็น きゃ (kya)\nตัวเล็ก っ คือหยุดหนึ่งจังหวะ เช่น きって (kitte)'), pad];
  }
  if (lang === 'de') {
    const show = (l, w) => { say(`${l}. ${w}`, 'de'); pad.replaceChildren(tracePad(l === 'ß' ? l : `${l}${l.toLowerCase()}`, () => addXp(2))); pad.scrollIntoView({ block: 'nearest' }); };
    return [head, guide('hi', 'ข่าวดีคือ ภาษาเยอรมันเขียนยังไงก็อ่านแบบนั้นเกือบหมด', 'แตะตัวไหนก็ได้เพื่อฟังเสียง แล้วลองคัดตามด้านล่างดูนะ'),
      h('div', { class: 'grid' }, X.DE_LETTERS.map(([l, w]) => h('button', { type: 'button', class: 'key', lang: 'de', onclick: () => show(l, w) }, h('b', {}, l === 'ß' ? l : `${l}${l.toLowerCase()}`), h('small', {}, w)))), pad,
      h('h2', {}, 'ตัวที่อ่านไม่เหมือนอังกฤษ'), h('div', { class: 'grid' }, X.DE_COMBOS.map(([p, w, th]) => h('button', { type: 'button', class: 'key', lang: 'de', onclick: () => say(w, 'de') }, h('b', {}, p), h('small', {}, w), h('small', { lang: 'th' }, th))))];
  }
  if (lang === 'en') {
    const show = (l, w) => { say(`${l}. ${w}`, 'en'); pad.replaceChildren(tracePad(`${l}${l.toLowerCase()}`, () => addXp(2))); };
    return [head, guide('hi', 'แตะตัวไหนก็ได้เพื่อฟังเสียง แล้วลองคัดตามในช่องด้านล่างดูนะ'),
      h('div', { class: 'grid' }, X.LETTERS.map(([l, w]) => h('button', { type: 'button', class: 'key', lang: 'en', onclick: () => show(l, w) }, h('b', {}, `${l}${l.toLowerCase()}`), h('small', {}, w)))), pad];
  }
  const cell = ([p, c, th]) => h('button', { type: 'button', class: 'key', onclick: () => say(c, 'zh') }, h('b', { lang: 'zh-Latn' }, p), h('small', {}, th));
  return [head,
    guide('hi', 'พินอินคือตัวช่วยบอกว่าอักษรจีนอ่านยังไง แตะฟังทีละเสียงได้เลย', 'เสียงไทยที่เขียนไว้แค่พอให้นึกออก เชื่อหูตัวเองดีกว่านะ'),
    h('h2', {}, 'พยัญชนะต้น'), h('div', { class: 'grid' }, X.INITIALS.map(cell)),
    h('h2', {}, 'สระและตัวสะกด'), h('div', { class: 'grid' }, X.FINALS.map(cell)),
    h('p', {}, link('accent/tones', '', 'ไปฝึกวรรณยุกต์สี่เสียงกัน')),
    h('h2', {}, 'เส้นพื้นฐาน'), h('p', {}, 'จำง่ายๆ บนก่อนล่าง ซ้ายก่อนขวา นอนก่อนตั้ง กรอบก่อนไส้ แล้วค่อยปิดท้าย'),
    h('div', { class: 'grid' }, X.RADICALS.map((c) => h('button', { type: 'button', class: 'key han', lang: 'zh-Hans', onclick: () => { say(c, 'zh'); pad.replaceChildren(hanziPad(c, () => addXp(2))); } }, h('b', {}, c)))), pad];
}

// ---------- หน้าเปิดบท ----------
function unitPage(id, act) {
  const u = findUnit(id);
  if (!u) return [guide('oops', 'หาบทนี้ไม่เจอเลย ลองเลือกใหม่จากหน้าบทเรียนนะ', btn('ไปหน้าบทเรียน', () => go('/learn'), 'main'))];
  const view = { words: wordsAct, read: readAct, speak: speakAct, type: typeAct, write: writeAct, quiz: quizAct, talk: roleAct }[act];
  if (view) return [h('h1', {}, ACT_NAME[act]), h('div', { class: 'act' }, view(u))];
  const d = prog.done[u.id] ?? {}, next = nextAct(u), n = doneCount(u);
  return [
    link('learn', 'back', 'ดูทุกบท'),
    h('div', { class: 'cover' }, h('p', {}, `${chapter(u)} ระดับ ${u.level}`), h('h1', {}, u.title), sheet(u.head, u.lang, 'แตะเพื่อฟังเสียง')),
    guide(n === 7 ? 'happy' : 'hi', n === 7 ? 'คุณจบบทนี้แล้ว เก่งมาก! กลับมาเล่นซ้ำขั้นไหนก็ได้นะ' : `จบบทนี้แล้ว คุณจะ${CAN_DO[u.id] ?? `คุยเรื่อง "${u.title}" ได้`}`,
      btn(!next ? 'เล่นควิซอีกรอบ' : n ? `ไปต่อ: ${ACT_NAME[next]}` : 'เริ่มขั้นแรกเลย', () => go(`/${unitUrl(u, next ?? 'quiz')}`), 'main')),
    h('h2', {}, 'ในบทนี้มี 7 ขั้น'),
    h('ol', { class: 'steps' }, C.ACTS.map((a, i) => h('li', {}, link(unitUrl(u, a), `${d[a] != null ? 'did' : ''} ${a === next ? 'now' : ''}`,
      h('span', { class: 'num', 'aria-hidden': 'true' }, d[a] != null ? '✓' : String(i + 1)),
      h('span', {}, h('b', {}, ACT_NAME[a]), h('small', {}, ACT_NOTE[a])),
      d[a] != null ? h('span', { class: 'got' }, ['words', 'read', 'write'].includes(a) ? 'ทำแล้ว' : `${d[a]}%`) : null)))),
  ];
}
function stepBar(u, act) {
  const i = C.ACTS.indexOf(act);
  return h('header', { class: 'stepbar' }, link(unitUrl(u), 'exit', 'พักก่อน'),
    h('div', { class: 'segs', role: 'img', 'aria-label': `ขั้นที่ ${i + 1} จาก 7` }, C.ACTS.map((a, k) => h('i', { class: k === i ? 'here' : prog.done[u.id]?.[a] != null ? 'on' : '' }))),
    h('span', { class: 'muted' }, `${chapter(u)} ขั้น ${i + 1}/7`));
}
/** จบหนึ่งขั้น: ให้กำลังใจและพาไปขั้นที่ยังไม่ได้ทำ */
function stepEnd(u, act, score) {
  const full = !nextAct(u), i = C.ACTS.indexOf(act);
  const next = C.ACTS.slice(i + 1).find((a) => prog.done[u.id]?.[a] == null) ?? nextAct(u);
  const after = no(u) ? COURSE[u.lang][no(u)] : null;
  const again = btn('เล่นขั้นนี้อีกรอบ', render, 'quiet');
  if (full) return h('div', { class: 'finish party' }, h('div', { class: 'duo' }, buddy(u.lang, 'happy'), buddy(u.lang === 'en' ? 'zh' : 'en', 'happy')),
    h('h2', {}, `จบ${chapter(u)} แล้ว!`), h('p', {}, `ตอนนี้คุณพร้อมจะ${CAN_DO[u.id] ?? `คุยเรื่อง "${u.title}" ได้`}แล้วนะ`),
    after ? btn(`ไป${chapter(after)}: ${after.title}`, () => go(`/${unitUrl(after)}`), 'main') : btn('กลับหน้าบทเรียน', () => go('/learn'), 'main'), again);
  const msg = score == null ? pickOne(['ผ่านไปอีกขั้นแล้ว!', 'เยี่ยม ไปต่อกัน!']) : score >= 80 ? pickOne(['เก่งมากเลย!', 'สุดยอดไปเลย!']) : score >= 50 ? 'ทำได้ดีแล้ว อีกนิดเดียว!' : 'ไม่เป็นไรนะ ครั้งแรกก็ยากแบบนี้แหละ';
  return h('div', { class: 'finish' }, buddy(u.lang, score != null && score < 50 ? 'hi' : 'happy'), h('h2', {}, msg),
    score != null && h('p', {}, `ได้ ${score}%`, score < 80 ? ' ลองอีกรอบ หรือจะไปต่อก่อนแล้วค่อยกลับมาก็ได้' : ''),
    btn(`ขั้นต่อไป: ${ACT_NAME[next]}`, () => go(`/${unitUrl(u, next)}`), 'main'), again);
}
const done = (u, act, score) => { finish(u, act, score); return stepEnd(u, act, score); };
/** ขั้นที่ไม่มีคะแนน: ทำเสร็จแล้วเปลี่ยนทั้งหน้าเป็นหน้าจบขั้น */
const complete = (u, act) => { finish(u, act, 100); cleanup.forEach((f) => f()); cleanup = []; S.stopSpeaking(); document.getElementById('main').replaceChildren(stepEnd(u, act)); scrollTo(0, 0); };

const meter = (i, n) => h('div', { class: 'meter', role: 'progressbar', 'aria-valuenow': String(i), 'aria-valuemin': '0', 'aria-valuemax': String(n), 'aria-label': 'ทำไปแล้ว' }, h('i', { style: `width:${(100 * i) / n}%` }));
/** พลิกทีละหน้า เนื้อหาแต่ละหน้าวาดใหม่เมื่อเปิด */
function pager(pages, endLabel, onEnd) {
  const box = h('div', { class: 'pager' });
  let i = 0;
  const show = (to) => {
    const moved = to !== i; i = to; S.stopSpeaking();
    box.replaceChildren(meter(i + 1, pages.length), h('div', { class: 'page' }, pages[i]()),
      h('div', { class: 'row pager-nav' }, i > 0 && btn('ย้อนกลับ', () => show(i - 1), 'quiet'), btn(i + 1 < pages.length ? 'ต่อไป' : endLabel, () => (i + 1 < pages.length ? show(i + 1) : onEnd()), 'main')));
    if (moved) { scrollTo(0, 0); box.querySelector('.pager-nav .main').focus({ preventScroll: true }); }
  };
  show(0);
  return box;
}
/** เดินทีละข้อ; item วาดเนื้อหาแล้วเรียก answer(ok, รายละเอียด) เมื่อตอบ */
function runner(items, draw, end) {
  const box = h('div', { class: 'runner' });
  let i = 0, right = 0;
  const step = () => {
    S.stopSpeaking();
    if (i >= items.length) { box.replaceChildren(end(Math.round((100 * right) / items.length))); return; }
    const after = h('div', { 'aria-live': 'polite' });
    let answered = false;
    const answer = (ok, ...info) => {
      if (answered) return; answered = true;
      if (ok) right++;
      const n = btn(i + 1 < items.length ? 'ข้อต่อไป' : 'ดูผลกัน', () => { i++; step(); }, 'main');
      after.className = `after ${ok ? 'good' : 'bad'}`;
      after.replaceChildren(buddy(set.lang, ok ? 'happy' : 'oops'), h('div', {}, h('p', { class: ok ? 'ok' : 'no' }, ok ? pickOne(['ถูกเป๊ะ!', 'ใช่เลย!', 'เก่งมาก!', 'เยี่ยมเลย!']) : pickOne(['เกือบแล้ว!', 'ไม่เป็นไรนะ ดูตรงนี้', 'ข้อนี้ยากอยู่ ลองจำไว้นะ'])), ...info.filter(Boolean)), n);
      n.focus({ preventScroll: true }); after.scrollIntoView({ block: 'nearest' });
    };
    box.replaceChildren(meter(i, items.length), h('div', { class: 'question' }, draw(items[i], answer)), after);
  };
  step();
  return box;
}

// คำศัพท์: ทีละคำ
function wordsAct(u) {
  const startCards = () => { u.words.forEach((w) => { const k = `${u.id}|${w.t}`; if (!prog.cards[k]) prog.cards[k] = { box: 0, due: Date.now(), at: Date.now() }; }); };
  const card = (w) => () => {
    const ex = u.sents.find((s) => C.clean(s.t, u.lang).toLowerCase().includes(C.stem(w.t, u.lang).toLowerCase()));
    const el = h('div', { class: 'card' }, target(w.t, u.lang, 'giant'), w.ipa ? h('span', { class: 'ipa' }, `/${w.ipa}/`) : u.lang === 'ja' ? h('span', { class: 'ipa' }, C.romajiOf(w.t)) : null, h('p', { class: 'mean' }, w.th),
      h('div', { class: 'row' }, hearBtn(w.t, u.lang), slowBtn(w.t, u.lang)), ex && h('div', { class: 'ex' }, h('p', { class: 'muted' }, 'ใช้แบบนี้'), target(ex.t, u.lang), h('p', { class: 'muted' }, ex.th)));
    setTimeout(() => el.isConnected && say(w.t, u.lang), 250);
    return el;
  };
  return [h('p', { class: 'muted' }, 'ฟังแล้วพูดตามดังๆ สัก 3 ครั้งนะ ไม่ต้องอาย'), pager(u.words.map(card), 'จำได้แล้ว!', () => { startCards(); complete(u, 'words'); })];
}

// ฟังและอ่าน: บทสนทนา ประโยค เกร็ด
function readAct(u) {
  const line = (s) => [target(s.t, u.lang), h('p', { class: 'th' }, s.th)];
  const dialogue = () => {
    const box = h('div', { class: 'hide-th' }, h('ol', { class: 'dlg' }, u.dlg.map((s, i) => h('li', { 'data-i': String(i), class: i % 2 ? 'b' : 'a' }, line(s)))));
    const t = btn('ดูคำแปล', () => { const off = box.classList.toggle('hide-th'); t.textContent = off ? 'ดูคำแปล' : 'ซ่อนคำแปล'; }, 'small');
    let playing = false;
    const play = btn('ฟังเขาคุยกัน', async () => {
      if (playing) { playing = false; S.stopSpeaking(); return; }
      playing = true; play.textContent = 'หยุดก่อน';
      for (const l of box.querySelectorAll('.dlg li')) { if (!playing || !l.isConnected) break; l.classList.add('now'); await say(u.dlg[+l.dataset.i].t, u.lang); l.classList.remove('now'); }
      playing = false; play.textContent = 'ฟังอีกรอบ';
    }, 'small');
    cleanup.push(() => { playing = false; });
    return [h('h2', {}, 'เขาคุยอะไรกันนะ'), h('p', { class: 'muted' }, 'ฟังก่อนหนึ่งรอบ เดาความหมายดู แล้วค่อยเปิดคำแปล'), h('div', { class: 'row' }, play, t), box];
  };
  return pager([
    dialogue,
    () => [h('h2', {}, 'ประโยคหยิบไปใช้ได้เลย'), h('p', { class: 'muted' }, 'แตะประโยคเพื่อฟังเสียง'), h('ul', { class: 'sents' }, u.sents.map((s) => h('li', {}, line(s))))],
    () => [h('h2', {}, 'เกร็ดเล็กๆ ก่อนไปพูด'), h('div', { class: 'note' }, h('h3', {}, 'ไวยากรณ์'), u.grammar), h('div', { class: 'note' }, h('h3', {}, 'ออกเสียงให้เหมือน'), u.accent)],
  ], 'เข้าใจแล้ว!', () => complete(u, 'read'));
}

// พูด
const marked = (words, lang) => h('p', { class: 'marked', lang: langTag(lang) }, words.map((w, i) => [h('span', { class: w.ok ? 'ok' : 'no' }, w.t), !cjk(lang) && i < words.length - 1 ? ' ' : null]));
/** ปุ่มพูดให้ตรวจ ถ้าเบราว์เซอร์ฟังไม่ได้จะให้ฟังเสียงตัวเองแล้วประเมินเอง */
function micCheck(text, lang, onScore, label = '') {
  const out = h('div', { class: 'heard', 'aria-live': 'polite' });
  if (!S.canListen()) return [h('p', { class: 'muted' }, 'เบราว์เซอร์นี้ยังฟังเสียงคุณไม่ได้ (Chrome กับ Edge ทำได้นะ) ลองอัดเสียง แล้วฟังเทียบเองไปก่อน'), recordCompare(text, lang), h('div', { class: 'row' }, btn('เหมือนแล้ว!', () => onScore(100)), btn('ยังไม่ค่อยเหมือน', () => onScore(40)))];
  const b = btn('แตะแล้วพูดเลย', async () => {
    if (b.dataset.on) return S.stopListening();
    b.dataset.on = '1'; b.textContent = 'ฟังอยู่นะ แตะเมื่อพูดจบ';
    try {
      const alts = await S.listen(set.accent[lang], (t) => { out.textContent = t; });
      if (!alts.length) out.textContent = 'ไม่ค่อยได้ยินเลย ลองพูดดังขึ้น หรือเข้าใกล้ไมค์อีกนิดนะ';
      else { const r = C.bestMatch(text, alts, lang); out.replaceChildren(h('p', { class: 'muted' }, `เราได้ยินว่า: ${r.said}`), marked(r.words, lang), h('p', { class: 'score' }, `${label}${r.score}%`)); onScore(r.score, r.said); }
    } catch (e) { out.textContent = e.message; }
    delete b.dataset.on; b.textContent = 'ลองพูดอีกที';
  }, 'mic');
  return [b, out];
}
function recordCompare(text, lang) {
  let rec; const player = h('audio', { controls: true, hidden: true });
  const b = btn('อัดเสียงตัวเองฟัง', async () => {
    try {
      if (!rec) { S.stopSpeaking(); S.abortListening(); rec = await S.capture(); b.textContent = 'พอแล้ว หยุดอัด'; return; }
      const r = await rec.stop(); rec = null; b.textContent = 'อัดใหม่';
      if (player.src) URL.revokeObjectURL(player.src);
      player.src = r.url; player.hidden = false;
      await say(text, lang); player.play();
    } catch (e) { rec = null; b.textContent = 'อัดเสียงตัวเองฟัง'; toast(e.message); }
  }, 'small');
  cleanup.push(() => rec?.stop());
  return h('div', { class: 'row' }, b, player);
}
function speakAct(u) {
  return [h('p', { class: 'muted' }, 'ฟังก่อน แล้วพูดตามได้เลย ได้สัก 80% ก็ผ่านแล้ว'), runner(u.sents, (s, answer) => {
    let best = 0;
    const pass = h('div', { class: 'row' }, btn('ข้ามไปก่อน', () => answer(false), 'quiet small'));
    setTimeout(() => pass.isConnected && say(s.t, u.lang), 200);
    return [target(s.t, u.lang, 'huge'), h('p', {}, s.th), h('div', { class: 'row' }, hearBtn(s.t, u.lang), slowBtn(s.t, u.lang)),
      micCheck(s.t, u.lang, (score) => { best = Math.max(best, score); if (best >= 80) answer(true); }),
      S.canListen() ? recordCompare(s.t, u.lang) : null, pass];
  }, (score) => done(u, 'speak', score))];
}

// พิมพ์
function typeAct(u) {
  const items = [...C.shuffle(u.words).slice(0, 4).map((w) => ({ ...w, hide: true })), ...u.sents.slice(0, 4)];
  return [h('p', { class: 'muted' }, LANG[u.lang].type),
    runner(items, (s, answer) => {
      const inp = h('input', { type: 'text', lang: langTag(u.lang), autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'พิมพ์คำตอบ', placeholder: 'พิมพ์ตรงนี้' });
      const b = h('button', { class: 'btn main' }, 'ดูคำตอบ');
      setTimeout(() => { if (inp.isConnected) { say(s.t, u.lang); inp.focus(); } }, 200);
      return [h('p', { class: 'prompt' }, s.th), h('div', { class: 'row' }, hearBtn(s.t, u.lang), slowBtn(s.t, u.lang)),
        h('form', { class: 'row', onsubmit: (e) => {
          e.preventDefault(); if (!inp.value.trim()) return;
          const r = C.checkTyped(s.t, inp.value, u.lang); inp.readOnly = true; b.disabled = true;
          if (s.hide) { grade(`${u.id}|${s.t}`, r.ok); }
          answer(r.ok, r.note && h('p', {}, r.note), target(s.t, u.lang, 'huge'));
        } }, inp, b)];
    }, (score) => done(u, 'type', score))];
}

// เขียน
function hanziPad(char, onDone, lang = 'zh') {
  const el = h('div', { class: 'hanzi', 'aria-label': `ช่องเขียน ${char}` });
  const msg = h('p', { 'aria-live': 'polite' }, 'ใช้นิ้วลากทีละเส้นได้เลย');
  const css = getComputedStyle(document.documentElement);
  const v = (n) => css.getPropertyValue(n).trim();
  let w;
  setTimeout(() => {
    if (!el.isConnected) return;
    w = HanziWriter.create(el, char, { width: 260, height: 260, padding: 14, strokeColor: v('--ink'), outlineColor: v('--rule'), drawingColor: v('--c'), highlightColor: v('--mark'), drawingWidth: 14, showCharacter: false,
      charDataLoader: (c, ok, no) => strokes(c, lang).then(ok, (e) => { msg.textContent = 'ยังโหลดตัวนี้ไม่ได้ เช็กอินเทอร์เน็ตหน่อยนะ'; no?.(e); }) });
    quiz(true);
  });
  const quiz = (outline) => { outline ? w.showOutline() : w.hideOutline(); w.hideCharacter(); msg.textContent = outline ? 'ใช้นิ้วลากทีละเส้นได้เลย' : 'ลองเขียนจากความจำดู ถ้าติดเดี๋ยวเราใบ้ให้';
    w.quiz({ onComplete: (r) => { msg.textContent = r.totalMistakes ? `เขียนครบแล้ว! พลาดไป ${r.totalMistakes} ครั้ง ลองอีกทีไหม` : 'ถูกทุกเส้นเลย สวยมาก!'; onDone(r.totalMistakes); } }); };
  return h('div', { class: 'pad-box' }, el, msg, h('div', { class: 'row' }, btn('ดูเขาเขียน', () => { w.cancelQuiz(); w.animateCharacter({ onComplete: () => quiz(true) }); }, 'small'), btn('เขียนตามรอย', () => quiz(true), 'small'), btn('เขียนจากความจำ', () => quiz(false), 'small')));
}
const strokeFile = {};
async function strokes(c, lang) {
  strokeFile[lang] ??= fetch(lang === 'ja' ? 'strokes-ja.json' : 'strokes.json').then((r) => { if (!r.ok) throw new Error(); return r.json(); }).catch((e) => { strokeFile[lang] = null; throw e; });
  const all = await strokeFile[lang];
  if (all[c]) return all[c];
  const r = await fetch(`https://cdn.jsdelivr.net/npm/${lang === 'ja' ? '@k1low/hanzi-writer-data-jp@0.8.0' : 'hanzi-writer-data@2.0.1'}/${encodeURIComponent(c)}.json`);
  if (!r.ok) throw new Error('no data');
  return r.json();
}

/** คัดตัวอังกฤษบนเส้นบรรทัด ตรวจว่าทับรอยและไม่ออกนอกเส้น */
function tracePad(text, onDone) {
  const W = 640, H = 220, size = Math.min(130, Math.floor((W - 40) / Math.max(2, text.length * 0.56)));
  const cv = h('canvas', { width: W, height: H, class: 'trace', role: 'img', 'aria-label': `คัดตามรอย ${text}` });
  const msg = h('p', { 'aria-live': 'polite' }, 'ใช้นิ้ว ปากกา หรือเมาส์ คัดตามรอยได้เลย');
  const g = cv.getContext('2d', { willReadFrequently: true });
  const css = getComputedStyle(document.documentElement), v = (n) => css.getPropertyValue(n).trim();
  let lines = [];
  const letters = (ctx, color, grow = 0) => { ctx.font = `500 ${size}px Mali, cursive`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = ctx.strokeStyle = color; ctx.lineJoin = 'round'; ctx.fillText(text, W / 2, 145); if (grow) { ctx.lineWidth = grow; ctx.strokeText(text, W / 2, 145); } };
  const ink = (ctx, color, width) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = 'round'; for (const l of lines) { ctx.beginPath(); l.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (l.length === 1) ctx.lineTo(l[0][0] + 0.1, l[0][1]); ctx.stroke(); } };
  const draw = () => {
    g.clearRect(0, 0, W, H);
    g.strokeStyle = v('--rule'); g.lineWidth = 1.5;
    [145 - size * 0.73, 145 - size * 0.52, 145, 145 + size * 0.25].forEach((y, i) => { g.setLineDash(i === 1 ? [8, 8] : []); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); });
    g.setLineDash([]); letters(g, v('--rule')); ink(g, v('--c'), 8);
  };
  const at = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height]; };
  cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); lines.push([at(e)]); draw(); };
  cv.onpointermove = (e) => { if (e.buttons && lines.length) { lines.at(-1).push(at(e)); draw(); } };
  const mask = (f) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); f(x); return x.getImageData(0, 0, W, H).data; };
  const check = () => {
    if (!lines.length) { msg.textContent = 'ลองลากตามรอยก่อนนะ แล้วเราจะช่วยดูให้'; return; }
    const guide = mask((x) => letters(x, '#000')), wide = mask((x) => letters(x, '#000', 22)), fat = mask((x) => ink(x, '#000', 24)), thin = mask((x) => ink(x, '#000', 6));
    let need = 0, got = 0, all = 0, inside = 0;
    for (let i = 3; i < guide.length; i += 4) { if (guide[i] > 128) { need++; if (fat[i] > 128) got++; } if (thin[i] > 128) { all++; if (wide[i] > 128) inside++; } }
    const cover = got / need, neat = inside / all, score = Math.round(100 * Math.min(cover, 1) * neat);
    msg.textContent = score >= 75 ? `สวยมาก! ได้ ${score}%` : cover < 0.8 ? `ได้ ${score}% ยังเหลือบางส่วนที่ไม่ได้เขียนนะ` : `ได้ ${score}% เส้นออกนอกรอยไปนิด ลองช้าลงหน่อย`;
    if (score >= 75) onDone(0);
  };
  document.fonts.load(`500 ${size}px Mali`).then(draw, draw); draw();
  return h('div', { class: 'pad-box' }, cv, msg, h('div', { class: 'row' }, btn('เสร็จแล้ว ดูให้หน่อย', check, 'main small'), btn('ลบเขียนใหม่', () => { lines = []; draw(); }, 'small')));
}
function writeAct(u) {
  const zh = cjk(u.lang), hand = h('div', {});
  const list = zh ? [...new Set(u.words.flatMap((w) => [...C.clean(w.t, u.lang)].filter((c) => C.isHan(c) || (u.lang === 'ja' && /[\u3041-\u30fa]/.test(c)))))] : u.words.map((w) => C.stem(w.t, u.lang)).filter((t) => t.length <= 13);
  const hit = new Set();
  const open = (t, k) => { say(t, u.lang); hand.replaceChildren((zh ? hanziPad : tracePad)(t, () => { k.classList.add('did'); if (!hit.has(t)) { hit.add(t); addXp(2); } }, u.lang)); hand.scrollIntoView({ block: 'nearest' }); };
  const keys = list.map((t) => h('button', { type: 'button', class: `key ${zh ? 'han' : ''}`, lang: langTag(u.lang), onclick: (e) => open(t, e.currentTarget) }, h('b', {}, t)));
  const key = `songsiang.draft.${u.id}`;
  const ta = h('textarea', { rows: 6, lang: langTag(u.lang), 'aria-label': 'เรื่องของคุณ', placeholder: LANG[u.lang].write, oninput: () => write(key, ta.value) });
  ta.value = read(key, '');
  const out = h('div', { class: 'note', hidden: true, 'aria-live': 'polite' });
  const ask = btn('ให้ Claude ช่วยดู', async () => {
    if (!ta.value.trim()) return toast('เขียนมาสักนิดก่อนนะ แล้วเราจะช่วยดูให้');
    ask.disabled = true; out.hidden = false; out.textContent = 'กำลังอ่านเรื่องของคุณอยู่…';
    try { await AI.feedback({ key: set.apiKey, model: set.model, lang: u.lang, level: u.level, prompt: u.prompt, text: ta.value, onText: (t) => { out.textContent = t; } }); } catch (e) { out.textContent = AI.explain(e); }
    ask.disabled = false;
  });
  return pager([
    () => [h('h2', {}, zh ? 'เขียนตามลำดับเส้น' : 'คัดคำสวยๆ'), h('p', { class: 'muted' }, 'เลือกมาสักสองสามตัว แล้วใช้นิ้วเขียนตามได้เลย'), h('div', { class: `grid ${zh ? '' : 'wide'}` }, keys), hand],
    () => [h('h2', {}, 'เล่าเรื่องของคุณบ้าง'), h('p', {}, u.prompt), h('p', { class: 'muted' }, 'ผิดได้เต็มที่ ไม่มีใครว่า'), ta,
      set.apiKey ? h('div', { class: 'row' }, ask) : h('p', { class: 'muted' }, 'ถ้าอยากให้ Claude ช่วยดู ใส่คีย์ได้ที่หน้า', link('me/ai', '', 'ของฉัน')), out],
  ], 'เขียนเสร็จแล้ว!', () => { if (!hit.size && !ta.value.trim()) return toast('ลองคัดสักคำ หรือแต่งสักประโยคก่อนนะ'); complete(u, 'write'); });
}

// ควิซ
function quizQuestion(q, u, answer) {
  const lang = u.lang;
  const finishQ = (ok) => { if (q.w) { grade(`${u.id}|${q.w.t}`, ok); } answer(ok, q.type === 'order' || q.type === 'cloze' ? target(q.s.t, lang, 'huge') : target(q.w.t, lang, 'huge'), h('p', {}, (q.s ?? q.w).th)); };
  if (q.type === 'order') {
    const line = h('div', { class: 'slot', 'aria-label': 'คำตอบ', lang: langTag(lang) }), pool = h('div', { class: 'pool', lang: langTag(lang) });
    const check = btn('ดูคำตอบ', () => { check.disabled = true; [...line.children, ...pool.children].forEach((b) => { b.disabled = true; }); finishQ([...line.children].map((b) => b.dataset.v).join(' ') === q.answer); }, 'main', { disabled: true });
    q.tiles.forEach((t) => { const b = h('button', { type: 'button', class: 'tile', 'data-v': t, onclick: () => { (b.parentNode === pool ? line : pool).append(b); check.disabled = pool.children.length > 0; } }, glyphs(t, lang)); pool.append(b); });
    return [h('p', { class: 'prompt' }, 'ช่วยเรียงคำให้ได้ความหมายนี้หน่อย'), h('p', { class: 'big-th' }, q.s.th), line, pool, check];
  }
  const opts = h('div', { class: 'choices' });
  q.choices.forEach((c) => { const b = h('button', { type: 'button', class: 'choice', 'data-v': c, lang: q.type === 'mean' ? 'th' : langTag(lang), onclick: () => { [...opts.children].forEach((x) => { x.disabled = true; if (x.dataset.v === q.answer) x.classList.add('right'); }); if (c !== q.answer) b.classList.add('wrong'); finishQ(c === q.answer); } }, q.type === 'mean' ? c : glyphs(c, lang)); opts.append(b); });
  if (q.type === 'listen') setTimeout(() => opts.isConnected && say(q.w.t, lang), 250);
  const head = {
    mean: () => [h('p', { class: 'prompt' }, 'คำนี้แปลว่าอะไรนะ'), target(q.w.t, lang, 'huge')],
    pick: () => [h('p', { class: 'prompt' }, 'คำไหนแปลว่า'), h('p', { class: 'big-th' }, q.w.th)],
    listen: () => [h('p', { class: 'prompt' }, 'ฟังดูนะ ได้ยินคำไหน'), h('div', { class: 'row' }, hearBtn(q.w.t, lang), slowBtn(q.w.t, lang))],
    cloze: () => [h('p', { class: 'prompt' }, q.s.th), h('p', { class: 'target huge', lang: langTag(lang) }, glyphs(q.before, lang), ' ', h('span', { class: 'gap' }, '\u00a0'), glyphs(q.after, lang))],
  }[q.type]();
  return [head, opts];
}
const quizAct = (u) => runner(C.makeQuiz(u), (q, a) => quizQuestion(q, u, a), (score) => done(u, 'quiz', score));

// สนทนาตามบท
function roleAct(u) {
  const box = h('div', {});
  const start = (me) => {
    const log = h('ol', { class: 'chat', 'aria-live': 'polite' }), turn = h('div', { class: 'turn' });
    box.replaceChildren(log, turn);
    let i = 0; const scores = [];
    const bubble = (s, mine, said) => { log.append(h('li', { class: mine ? 'me' : 'them' }, target(said || s.t, u.lang), said && C.compareSpeech(s.t, said, u.lang).score < 100 ? h('div', { class: 'fix' }, h('p', { class: 'muted' }, 'ในบทพูดว่า'), target(s.t, u.lang)) : null, h('p', { class: 'th' }, s.th))); log.lastChild.scrollIntoView({ block: 'nearest' }); };
    const next = async () => {
      if (!box.isConnected) return;
      if (i >= u.dlg.length) { turn.replaceChildren(done(u, 'talk', Math.round(scores.reduce((a, b) => a + b, 0) / scores.length))); turn.scrollIntoView({ block: 'start' }); return; }
      const s = u.dlg[i];
      if (i % 2 !== me) { turn.replaceChildren(); bubble(s, false); i++; await say(s.t, u.lang); return next(); }
      let best = null, words = '';
      const cont = h('div', { class: 'row' });
      const hint = h('div', { hidden: true }, target(s.t, u.lang, 'huge'));
      const ok = (score, said = '') => {
        if (best == null || score >= best) { best = score; words = said; }
        cont.replaceChildren(btn('คุยต่อ', send, 'main'));
        // พูดได้ดีแล้วคุยต่อเองเหมือนคุยกันจริง
        if (said && score >= 80) setTimeout(() => cont.isConnected && send(), 900);
      };
      const send = () => { if (sent) return; sent = true; scores.push(best); bubble(s, true, words); i++; next(); };
      let sent = false;
      const inp = h('input', { type: 'text', lang: langTag(u.lang), autocomplete: 'off', 'aria-label': 'พิมพ์ตอบ', placeholder: 'หรือจะพิมพ์ก็ได้' });
      const typed = h('div', {});
      turn.replaceChildren(h('p', { class: 'prompt' }, 'ตาคุณแล้ว ตอบด้วยคำของตัวเองก็ได้ หรือลองพูดว่า'), h('p', { class: 'big-th' }, s.th), hint,
        h('div', { class: 'row' }, btn('ขอดูบทหน่อย', () => { hint.hidden = !hint.hidden; }, 'small'), hearBtn(s.t, u.lang)), h('div', {}, micCheck(s.t, u.lang, ok, 'ตรงกับบท ')),
        h('form', { class: 'row', onsubmit: (e) => { e.preventDefault(); if (!inp.value.trim()) return; const pin = cjk(u.lang) && !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(inp.value); if (pin) { const good = C.checkTyped(s.t, inp.value, u.lang).ok; typed.textContent = good ? 'ใช่เลย!' : 'ยังไม่ตรงนะ กดขอดูบทได้'; ok(good ? 100 : 30); } else { const r = C.compareSpeech(s.t, inp.value, u.lang); typed.replaceChildren(marked(r.words, u.lang)); ok(r.score, inp.value.trim()); } } }, inp, h('button', { class: 'btn small' }, 'ส่ง')), typed, cont);
      turn.scrollIntoView({ block: 'nearest' });
    };
    next();
  };
  box.append(guide('hi', 'มาคุยกันเถอะ! เราเล่นเป็นคนหนึ่ง คุณเล่นเป็นอีกคน จะพูดหรือพิมพ์ตอบก็ได้', 'รอบแรกแอบดูบทได้เต็มที่ รอบหน้าค่อยลองไม่ดูนะ',
    h('div', { class: 'row' }, btn('ให้เราเริ่มก่อน', () => start(1), 'main'), btn('คุณเริ่มก่อน', () => start(0)))),
    guide('happy', h('p', { class: 'hello' }, 'อยากคุยแบบไม่มีบทไหม'), set.apiKey ? 'พูดอะไรก็ได้ในเรื่องของบทนี้ Claude จะตอบตามที่คุณพูด' : 'มาคุยเรื่องชีวิตประจำวันกัน ตอบด้วยคำของตัวเองได้เลย ฟรี',
      btn(set.apiKey ? 'คุยอิสระเรื่องนี้' : 'เลือกเรื่องคุย', () => go(set.apiKey ? `/talk/free/${encodeURIComponent(u.id)}` : '/talk'))));
  return box;
}

// ---------- ทวนคำ ----------
function reviewPage() {
  const mine = (id) => id.startsWith(set.lang);
  const items = C.dueCards(prog.cards, Date.now()).filter(mine).map((id) => { const [uid, t] = [id.slice(0, id.lastIndexOf('|')), id.slice(id.lastIndexOf('|') + 1)]; const u = findUnit(uid); return { u, w: u?.words.find((w) => w.t === t) }; }).filter((x) => x.w).slice(0, 20);
  const total = Object.keys(prog.cards).filter(mine).length;
  if (!items.length) {
    const next = Object.entries(prog.cards).filter(([id]) => mine(id)).map(([, c]) => c.due).sort((a, b) => a - b)[0];
    return [h('h1', {}, 'ทวนคำ'), total
      ? guide('happy', 'วันนี้ทวนครบแล้ว พักได้เลย!', `คำชุดต่อไปจะพร้อม ${new Date(next).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}`, btn('ไปเรียนบทต่อ', () => go('/learn'), 'main'))
      : guide('think', 'ยังไม่มีคำให้ทวนเลย', 'พอเรียนขั้น "รู้จักคำใหม่" จบ เราจะเก็บคำมาไว้ที่นี่ให้เอง', btn('ไปเรียนบทแรก', () => go('/learn'), 'main'))];
  }
  return [h('h1', {}, 'ทวนคำ'), h('p', { class: 'muted' }, `วันนี้มี ${items.length} คำ คำไหนจำได้แม่น เราจะนานๆ ถามที คำไหนลืม เดี๋ยวพากลับมาเจอกันใหม่`),
    runner(items, ({ u, w }, answer) => {
      const type = pickOne(['mean', 'pick', 'listen']), k = type === 'mean' ? 'th' : 't';
      const others = C.shuffle([...new Set(u.words.map((x) => x[k]))].filter((x) => x !== w[k])).slice(0, 3);
      return quizQuestion({ type, w, answer: w[k], choices: C.shuffle([w[k], ...others]) }, u, answer);
    }, (score) => { addXp(10); return h('div', { class: 'finish' }, buddy(set.lang, 'happy'), h('h2', {}, 'ทวนครบชุดแล้ว!'), h('p', {}, `จำได้ ${score}%${score < 80 ? ' คำที่ลืมจะกลับมาให้ลองใหม่นะ' : ' ความจำดีมาก'}`), btn('ดูว่ามีอีกไหม', render, 'main')); })];
}

// ---------- คุย ----------
const SCENES = [
  ['คุยเล่นทั่วไป', 'You just met at a cafe and are chatting about daily life, food, films, work, whatever comes up.'],
  ['ร้านอาหาร', 'You are a waiter at a busy local restaurant; the learner is a customer.'],
  ['สัมภาษณ์งาน', 'You are a friendly but thorough hiring manager interviewing the learner for a job. Ask what job it is first.'],
  ['ตม. และสนามบิน', 'You are an immigration officer at the airport; the learner has just landed.'],
  ['หาหมอ', 'You are a doctor at a clinic; the learner is a patient describing symptoms.'],
  ['ประชุมงาน', 'You are a colleague in a project meeting. There is a deadline problem and you disagree about how to fix it.'],
  ['โต้วาที', 'You are a friend who enjoys a good debate. Pick an everyday topic, take a clear position and push back on weak arguments.'],
];
function talkPage(mode, unitId) {
  const lang = set.lang;
  if (mode === 'easy' && TOPICS[unitId]) return easyTalk(lang, unitId);
  if (mode === 'free' && set.apiKey) return freeTalk(lang, findUnit(unitId));
  return [h('h1', {}, 'คุยกัน'),
    guide('hi', h('p', { class: 'hello' }, 'อยากคุยเรื่องอะไรดี'), 'เลือกเรื่องแล้วพูดหรือพิมพ์ตอบด้วยคำของตัวเองได้เลย เราจะตอบและถามต่อ ฟรีทั้งหมด', btn('เริ่มคุยเลย', () => go('/talk/easy/feel'), 'main')),
    h('h2', {}, 'เลือกเรื่องคุย'), topicLinks(),
    h('h2', {}, 'ซ้อมคุยตามบท'), h('p', { class: 'muted' }, 'มีบทให้ดู เลือกบทที่อยากซ้อมได้เลย'), h('div', { class: 'rows' }, COURSE[lang].map((u) => link(`unit/${encodeURIComponent(u.id)}/talk`, 'unit-row', h('span', { class: 'u-title' }, `${chapter(u)} ${u.title}`, h('span', { class: 'u-head', lang: langTag(lang) }, C.clean(u.dlg[0].t, lang))), h('span', { class: 'muted' }, prog.done[u.id]?.talk != null ? `${prog.done[u.id].talk}%` : u.level)))),
    h('h2', {}, 'คุยได้ทุกเรื่องกับ Claude'), h('p', { class: 'muted' }, 'เข้าใจทุกเรื่องและช่วยแก้ประโยคให้ แต่ต้องใช้คีย์ของคุณเอง มีค่าใช้จ่าย ไม่ใช้ก็เรียนได้ครบ'), btn(set.apiKey ? 'คุยกับ Claude' : 'ดูวิธีเปิดใช้', () => go(set.apiKey ? '/talk/free' : '/me/ai'), 'small')];
}
/** ห้องแชตที่ใช้ร่วมกัน reply(text, li) คืน {t, th, fix, help, end}; onEnd วาดสิ่งที่แสดงเมื่อคุยจบ */
function chatRoom(box, lang, { opening, reply, helpers = () => null, onEnd, explain = (e) => e.message }) {
  let busy = false, hands = false, alive = true;
  cleanup.push(() => { alive = false; });
  const log = h('ol', { class: 'chat' }), status = h('p', { class: 'muted', 'aria-live': 'polite' }), helpBox = h('div', { class: 'hints' });
  const inp = h('input', { type: 'text', lang: langTag(lang), autocomplete: 'off', 'aria-label': 'พิมพ์ข้อความ', placeholder: LANG[lang].chat });
  const send = async (text, first) => {
    if (busy || !text.trim()) return;
    busy = true; inp.value = ''; S.stopSpeaking();
    if (!first) log.append(h('li', { class: 'me' }, target(text, lang)));
    const li = h('li', { class: 'them' }, '…'); log.append(li); li.scrollIntoView({ block: 'end' });
    status.textContent = 'ขอคิดแป๊บนะ…';
    try {
      const p = await reply(text, li);
      if (!alive || !box.isConnected) return;
      li.replaceChildren(target(p.t, lang), p.th ? h('details', {}, h('summary', {}, 'คำแปล'), p.th) : '', p.fix ? h('p', { class: 'fix' }, p.fix) : '');
      const help = p.end ? null : helpers(p.help, send); helpBox.replaceChildren(...(help ? [help] : []));
      status.textContent = ''; if (!first) addXp(3);
      if (p.end && onEnd) { hands = false; composer.remove(); extra.remove(); helpBox.replaceChildren(onEnd()); }
      (helpBox.firstChild ? helpBox : li).scrollIntoView({ block: 'end' });
      busy = false;
      await say(p.t, lang);
      if (alive && hands && !busy) hear();
    } catch (e) {
      li.remove(); busy = false; hands = false; paint();
      if (!first) { log.lastChild?.remove(); inp.value = text; }
      status.textContent = explain(e);
    }
  };
  const hear = async () => {
    status.textContent = 'ฟังอยู่นะ พูดได้เลย';
    try { const a = await S.listen(set.accent[lang], (t) => { status.textContent = t; }); if (!alive) return; if (a.length) send(a[0]); else { status.textContent = 'ไม่ค่อยได้ยินเลย พร้อมเมื่อไรแตะปุ่มพูดอีกทีนะ'; hands = false; paint(); } } catch (e) { hands = false; paint(); status.textContent = e.message; }
  };
  const handsBtn = btn('', () => { hands = !hands; paint(); if (hands && !busy) hear(); else S.abortListening(); }, 'small');
  const paint = () => { handsBtn.textContent = hands ? 'พอก่อน ขอกดเอง' : 'คุยยาวๆ ไม่ต้องกดปุ่ม'; handsBtn.setAttribute('aria-pressed', String(hands)); };
  paint();
  const composer = h('form', { class: 'row composer', onsubmit: (e) => { e.preventDefault(); send(inp.value); } }, S.canListen() ? btn('พูด', () => !busy && hear(), 'mic') : null, inp, h('button', { class: 'btn' }, 'ส่ง'));
  const extra = S.canListen() ? h('div', { class: 'row' }, handsBtn, btn('เริ่มใหม่', render, 'small quiet')) : h('p', { class: 'muted' }, 'เบราว์เซอร์นี้ยังฟังเสียงไม่ได้ พิมพ์คุยกันไปก่อน หรือลองเปิดด้วย Chrome นะ');
  box.replaceChildren(log, helpBox, status, composer, extra);
  send(opening, true);
}
const TOPICS = { feel: ['วันนี้เป็นไงบ้าง', 'เล่าเรื่องวันนี้และความรู้สึก'], me: ['ทำความรู้จักกัน', 'ชื่อ บ้านเกิด และทำไมถึงเรียนภาษา'], food: ['ของกิน', 'อาหารที่ชอบและของเด็ดบ้านเรา'], free: ['เวลาว่าง', 'งานอดิเรกและสิ่งที่อยากลอง'], travel: ['ไปเที่ยว', 'ทริปที่ผ่านมาและที่อยากไป'], work: ['งานและการเรียน', 'ทำอะไรอยู่ และงานในฝัน'] };
const topicLinks = (skip) => h('div', { class: 'rows' }, Object.entries(TOPICS).filter(([k]) => k !== skip).map(([k, [n, d]]) => link(`talk/easy/${k}`, 'unit-row', h('span', { class: 'u-title' }, n, h('span', { class: 'u-head' }, d)))));
/** คุยฟรี ทำงานในเครื่องทั้งหมด ไม่ต้องใช้คีย์ */
function easyTalk(lang, topic) {
  const st = C.chatStart(CHAT[lang], topic), box = h('div', {});
  const helpers = (open, send) => {
    const q = st.qs[st.i], list = h('div', { class: 'hint-list', hidden: !open }, q.h.map((x) => h('button', { type: 'button', class: 'choice', onclick: () => send(x.t) }, h('span', { lang: langTag(lang) }, glyphs(x.t, lang)), h('small', {}, x.th))));
    const b = btn('ช่วยคิดหน่อย', () => { list.hidden = !list.hidden; if (!list.hidden) list.scrollIntoView({ block: 'nearest' }); }, 'small');
    return h('div', {}, open ? h('p', { class: 'muted' }, 'ลองตอบแบบนี้ก็ได้ แตะเพื่อใช้ หรือพูดเองเลย') : b, list);
  };
  chatRoom(box, lang, {
    opening: '-', helpers,
    reply: async (text, li) => {
      if (text === '-') return st.qs[0].q;
      await new Promise((r) => setTimeout(r, 450));
      if (/[ก-๙]/.test(text)) throw new Error(`ลองตอบเป็นภาษา${LANG[lang].name}ดูนะ ถ้านึกไม่ออกกด "ช่วยคิดหน่อย" ได้เลย`);
      return C.chatTurn(st, text, lang);
    },
    onEnd: () => h('div', {}, guide('happy', h('p', { class: 'hello' }, 'คุยจบเรื่องนี้แล้ว เก่งมาก!'), 'อยากคุยเรื่องอะไรต่อ', btn('คุยเรื่องเดิมอีกรอบ', render, 'small')), topicLinks(topic)),
  });
  return [link('talk', 'back', 'เปลี่ยนเรื่องคุย'), h('h1', {}, TOPICS[topic][0]), box];
}
function freeTalk(lang, unit) {
  const scenes = unit?.lang === lang ? [[`${chapter(unit)} ${unit.title}`, `A casual conversation about "${unit.head}" (${unit.title}). It can start like this: ${unit.dlg.map((d) => C.clean(d.t, lang)).join(' / ')} Don't follow that script; react to what the learner really says.`], ...SCENES] : SCENES;
  const scene = h('select', { id: 'scene' }, scenes.map(([n], i) => h('option', { value: String(i) }, n)));
  const level = h('select', { id: 'level' }, LEVELS[lang].map((l) => h('option', { selected: l === unit?.level }, l)));
  const box = h('div', {});
  const begin = () => {
    const system = AI.chatSystem({ lang, level: level.value, accent: set.accent[lang], scene: scenes[+scene.value][1] });
    const messages = [];
    chatRoom(box, lang, {
      opening: LANG[lang].begin, explain: AI.explain,
      reply: async (text, li) => {
        messages.push({ role: 'user', content: text });
        try {
          const r = await AI.chat({ key: set.apiKey, model: set.model, system, messages, onText: (t) => { li.textContent = C.clean(C.splitReply(t).say, lang) || '…'; } });
          messages.push({ role: 'assistant', content: r.content });
          const p = C.splitReply(r.text);
          return { t: p.say, th: p.th, fix: p.fix };
        } catch (e) { messages.pop(); throw e; }
      },
    });
  };
  box.append(h('div', { class: 'fields' }, h('label', { for: 'scene' }, 'คุยเรื่อง'), scene, h('label', { for: 'level' }, 'ระดับ'), level), btn('เริ่มคุยเลย', begin, 'main'));
  return [link('talk', 'back', 'กลับหน้าคุยกัน'), h('h1', {}, 'คุยกับ Claude'), box];
}

// ---------- สำเนียง ----------
const tile = (hash, title, note) => link(hash, 'tile-link', h('b', {}, title), h('small', {}, note));
function accentPage(sec) {
  const lang = set.lang, my = LANG[lang], list = my.accents, cur = set.accent[lang];
  const parts = {
    voice: ['เลือกสำเนียงที่ชอบ', `ตอนนี้ใช้${list.find(([c]) => c === cur)[1]}`, voicePart],
    ...(lang === 'zh' && { tones: ['ฝึกวรรณยุกต์', 'เห็นเสียงตัวเองเป็นเส้น ขึ้นลงตรงไหนรู้เลย', () => toneLab()] }),
    pairs: ['เสียงที่คนไทยมักสับสน', 'ฟังให้ออก แล้วพูดให้ต่าง', () => [h('p', { class: 'muted' }, 'เลือกมาสักคู่ แล้วลองเล่นเกมทายเสียงดู'), my.pairs.map((p) => pairDrill(p, lang))]],
    rhythm: ['จังหวะและเสียงเชื่อม', 'ความลับที่ทำให้พูดลื่นเหมือนเจ้าของภาษา', () => [h('p', { class: 'muted' }, 'ฟัง แล้วอัดเสียงตัวเอง เราจะเปิดเทียบกันให้ฟัง'), h('ul', { class: 'sents' }, my.rhythm.map(([t, n]) => h('li', {}, target(t, lang), h('p', {}, n), recordCompare(t, lang))))]],
    ...(my.compare && { compare: ['คำเดียวกัน คนละสำเนียง', 'ฟังเล่นๆ ว่าแต่ละที่พูดต่างกันแค่ไหน', () => h('ul', { class: 'sents' }, my.compare.map(([t, n]) => h('li', {}, h('b', { class: 'target', lang: langTag(lang) }, t), h('p', {}, n), h('div', { class: 'row' }, list.map(([c, name]) => btn(name, () => { if (!S.hasVoice(c)) toast(`เครื่องนี้ยังไม่มีเสียง${name} เลยขอใช้เสียงใกล้เคียงแทนนะ`); say(t, lang, 0.8, c); }, 'small'))))))] }),
  };
  const p = parts[sec];
  if (p) return [link('accent', 'back', 'กลับหน้าสำเนียง'), h('h1', {}, p[0]), p[2]()];
  return [h('h1', {}, 'สำเนียง'), guide('hi', 'อยากพูดให้เหมือนเจ้าของภาษาใช่ไหม เลือกฝึกทีละเรื่องนะ ไม่ต้องทำครบในวันเดียว'), h('div', { class: 'tiles' }, Object.entries(parts).map(([k, [t, n]]) => tile(`accent/${k}`, t, n)))];
}
function voicePart() {
  const lang = set.lang, my = LANG[lang], list = my.accents, cur = set.accent[lang], voices = S.voicesFor(cur);
  return [
    h('p', {}, 'เลือกไว้หนึ่งสำเนียงแล้วเลียนแบบให้สุดเลย ทุกเสียงในแอปจะเปลี่ยนตามที่คุณเลือก'),
    h('div', { class: 'row', role: 'group', 'aria-label': 'เลือกสำเนียง' }, list.map(([c, n]) => btn(n, () => { set.accent[lang] = c; saveSet(); render(); setTimeout(() => say(my.hello, lang), 100); }, cur === c ? 'picked' : '', { 'aria-pressed': String(cur === c) }))),
    !S.hasVoice(cur) && h('p', { class: 'warn' }, S.hasLanguage(cur) ? 'เครื่องนี้ยังไม่มีเสียงสำเนียงนี้ เลยขอใช้เสียงใกล้เคียงไปก่อนนะ' : 'เครื่องนี้ยังไม่มีเสียงภาษานี้เลย', ' ถ้าใช้ Android เพิ่มได้ที่ ตั้งค่า > ระบบ > ภาษา > การอ่านออกเสียงข้อความ ส่วนบนคอมลองเปิดด้วย Edge ซึ่งมีเสียงธรรมชาติในตัว'),
    voices.length > 1 && h('div', { class: 'fields' }, h('label', { for: 'voice' }, 'เสียงคนพูด'), h('select', { id: 'voice', onchange: (e) => { set.voice[cur] = e.target.value; saveSet(); say(my.voice, lang); } }, voices.map((v) => h('option', { value: v.name, selected: v.name === set.voice[cur] }, v.name)))),
    h('div', { class: 'fields' }, h('label', { for: 'rate' }, 'พูดช้าหรือเร็ว'), h('input', { id: 'rate', type: 'range', min: '0.5', max: '1.2', step: '0.1', value: String(set.rate), onchange: (e) => { set.rate = +e.target.value; saveSet(); say(my.speed, lang); } })),
  ];
}
function pairDrill(p, lang) {
  const body = h('div', {});
  const listenGame = () => {
    const pair = p.pairs[Math.floor(Math.random() * p.pairs.length)], ans = pair[Math.floor(Math.random() * 2)];
    const msg = h('p', { 'aria-live': 'polite' }, 'เมื่อกี้ได้ยินคำไหนนะ');
    const cs = pair.map((w) => h('button', { type: 'button', class: 'choice', lang: langTag(lang), onclick: () => { cs.forEach((c, i) => { c.disabled = true; if (pair[i] === ans) c.classList.add('right'); }); msg.textContent = w === ans ? 'หูดีมาก ถูกแล้ว!' : `เกือบแล้ว เมื่อกี้คือ ${C.clean(ans, lang)}`; if (w === ans) addXp(1); } }, lang === 'zh' ? `${w} ${C.pinyinOf(w)}` : glyphs(w, lang)));
    body.replaceChildren(msg, h('div', { class: 'choices two' }, cs), h('div', { class: 'row' }, btn('ฟังอีกครั้ง', () => say(ans, lang, 0.8), 'small'), btn('ขอคู่ใหม่', listenGame, 'small'), btn('พอก่อน', table, 'small quiet')));
    say(ans, lang, 0.8);
  };
  const table = () => body.replaceChildren(h('ul', { class: 'pairs' }, p.pairs.map((pr) => h('li', {}, pr.map((w) => target(w, lang, 'word'))))), h('div', { class: 'row' }, btn('เล่นเกมทายเสียง', listenGame, 'small')), recordCompare(p.pairs[0].join(cjk(lang) ? '、' : ', '), lang));
  table();
  return h('details', { class: 'drill' }, h('summary', {}, p.name), h('p', {}, p.how), body);
}
function toneLab() {
  let setI = 0, tone = 1, rec = null, timer;
  const cv = h('canvas', { width: 600, height: 260, class: 'tone', role: 'img', 'aria-label': 'กราฟระดับเสียง เส้นหนาจางคือเป้าหมาย เส้นเข้มคือเสียงคุณ' });
  const msg = h('p', { 'aria-live': 'polite' }), info = h('div', {}), keys = h('div', { class: 'row' });
  const css = getComputedStyle(document.documentElement), v = (n) => css.getPropertyValue(n).trim();
  const plot = (mine) => {
    const g = cv.getContext('2d'); g.clearRect(0, 0, 600, 260); g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = v('--rule'); g.lineWidth = 1.5; for (let i = 1; i <= 5; i++) { g.beginPath(); g.moveTo(0, 260 - i * 45); g.lineTo(600, 260 - i * 45); g.stroke(); }
    const line = (ys, color, w) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); ys.forEach((y, i) => { const x = 40 + (520 * i) / (ys.length - 1); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); };
    const T = C.TONES[tone]; line(T.map((l) => 260 - l * 45), v('--mark'), 20);
    if (mine) { const mid = T.reduce((a, b) => a + b, 0) / T.length, avg = mine.reduce((a, b) => a + b, 0) / mine.length; line(mine.map((s) => Math.max(8, Math.min(252, 260 - (mid + (s - avg) * 0.45) * 45))), v('--c'), 6); }
  };
  const pick = (t) => { tone = t; paint(); say(X.TONE_SETS[setI].items[t - 1], 'zh', 0.7); };
  const paint = () => {
    keys.replaceChildren(...[1, 2, 3, 4].map((t) => { const c = X.TONE_SETS[setI].items[t - 1]; return btn([h('span', { lang: 'zh-Hans' }, c), ` ${C.pinyinOf(c)}`], () => pick(t), tone === t ? 'picked' : '', { 'aria-pressed': String(tone === t) }); }));
    info.replaceChildren(h('h3', {}, X.TONE_INFO[tone][0]), h('p', {}, X.TONE_INFO[tone][1])); msg.textContent = ''; plot();
  };
  const stop = async () => {
    clearTimeout(timer); if (!rec) return; const r = rec; rec = null; b.textContent = 'ลองอีกที'; const { hz, url } = await r.stop(); URL.revokeObjectURL(url);
    const c = C.contour(hz);
    if (!c) { msg.textContent = 'ยังจับเสียงไม่ได้ ลองลากเสียงยาวขึ้น แล้วเข้าใกล้ไมค์อีกนิดนะ'; return; }
    plot(c); const g = C.guessTone(c); if (g === tone) addXp(1);
    msg.textContent = g === tone ? 'ใช่เลย เสียงตรงเป๊ะ!' : `เกือบแล้ว ยังฟังคล้าย${X.TONE_INFO[g][0]}อยู่ ลองลากเสียงตามเส้นสีเหลืองดูนะ`;
  };
  const b = btn('แตะแล้วออกเสียง', async () => { if (rec) return stop(); try { S.stopSpeaking(); S.abortListening(); rec = await S.capture(); b.textContent = 'หยุด'; msg.textContent = 'พูดพยางค์เดียว ลากเสียงสักหนึ่งวินาทีนะ'; timer = setTimeout(stop, 2500); } catch (e) { toast(e.message); } }, 'mic');
  cleanup.push(stop);
  setTimeout(paint);
  return h('section', { class: 'tonelab' }, h('p', {}, 'เส้นสีเหลืองคือเสียงที่ควรเป็น อีกเส้นคือเสียงคุณ ลองทำให้ทาบกันดูนะ'), h('p', { class: 'muted' }, 'กราฟเป็นการประมาณคร่าวๆ และเสียงของคุณไม่ถูกส่งออกไปไหน'),
    h('div', { class: 'row' }, X.TONE_SETS.map((s, i) => btn(s.base, () => { setI = i; paint(); }, 'small'))), keys, info, cv, h('div', { class: 'row' }, b, btn('ฟังตัวอย่าง', () => say(X.TONE_SETS[setI].items[tone - 1], 'zh', 0.7))), msg);
}

// ---------- ของฉัน ----------
let installEvent;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; if (location.hash === '#/me') render(); });
function mePage(sec) {
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); return [d, prog.days[C.dayKey(d)] ?? 0]; });
  const top = Math.max(30, ...days.map((d) => d[1]));
  const id = set.clientId || config.googleClientId;
  const status = h('p', { class: 'muted', 'aria-live': 'polite' }, Sync.connected() ? 'เชื่อมต่อแล้ว เรียนไปได้เลย เราเก็บให้เอง' : id ? 'ตอนนี้ข้อมูลอยู่ในเครื่องนี้เครื่องเดียว' : 'ยังใช้ไม่ได้ ต้องตั้งค่าครั้งแรกตรงด้านล่างก่อนนะ');
  const login = btn(Sync.connected() ? 'ซิงก์ตอนนี้' : 'เข้าสู่ระบบด้วย Google', async () => {
    login.disabled = true; status.textContent = 'กำลังซิงก์ รอแป๊บนะ…';
    try { if (!Sync.connected()) await Sync.connect(id); await doSync(); toast('ซิงก์เรียบร้อย!'); render(); } catch (e) { status.textContent = e.message; login.disabled = false; }
  }, 'main', { disabled: !id });
  const field = (label, el, note) => h('div', { class: 'field' }, h('label', { for: el.id }, label), el, note && h('p', { class: 'muted' }, note));
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => { try { const p = JSON.parse(await file.files[0].text()); if (p.v !== 1) throw new Error(); prog = C.mergeProgress(prog, p); saveProg(); toast('นำข้อมูลเข้ามาแล้ว!'); render(); } catch { toast('ไฟล์นี้ไม่ใช่ไฟล์สำรองของสองเสียง ลองเลือกไฟล์ใหม่นะ'); } } });
  const known = (l) => Object.entries(prog.cards).filter(([k, c]) => k.startsWith(l) && c.box >= 3).length;
  const streak = C.streak(prog.days, new Date());
  const panel = (key, title, note, ...kids) => { const d = h('details', { class: 'panel', open: sec === key }, h('summary', {}, h('b', {}, title), h('small', {}, note)), h('div', { class: 'panel-in' }, kids)); if (sec === key) setTimeout(() => d.isConnected && d.scrollIntoView({ block: 'start' })); return d; };
  const installed = matchMedia('(display-mode: standalone)').matches;
  return [h('h1', {}, 'ของฉัน'),
    guide(streak ? 'happy' : 'hi', streak ? (streak > 1 ? `คุณเรียนมา ${streak} วันติดแล้วนะ!` : 'เริ่มต้นได้ดีเลย พรุ่งนี้แวะมาอีกนะ') : 'เริ่มเรียนวันนี้ แล้วมาดูกราฟค่อยๆ สูงขึ้นด้วยกัน', `จำได้แม่นแล้ว ${Object.entries(LANG).map(([l, x]) => [x.name, known(l)]).filter(([, n], i) => n || i === Object.keys(LANG).indexOf(set.lang)).map(([n, k]) => `${n} ${k} คำ`).join(' ')}`),
    h('div', { class: 'bars', role: 'img', 'aria-label': `แต้ม 14 วันล่าสุด รวม ${days.reduce((a, d) => a + d[1], 0)}` }, days.map(([d, x]) => h('div', { title: `${d.toLocaleDateString('th-TH')}: ${x} แต้ม` }, h('i', { style: `height:${(100 * x) / top}%` }), h('small', {}, String(d.getDate()))))),
    h('h2', {}, 'ตั้งค่า'),
    panel('look', 'หน้าตาแอป', 'สว่าง มืด และคำอ่าน',
      field('โหมดสี', h('select', { id: 'theme', onchange: (e) => { set.theme = e.target.value; saveSet(); applyTheme(); } }, [['auto', 'ตามเครื่อง'], ['light', 'สว่าง'], ['dark', 'มืด']].map(([v, n]) => h('option', { value: v, selected: v === (set.theme ?? 'auto') }, n)))),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: set.pinyin, onchange: (e) => { set.pinyin = e.target.checked; saveSet(); } }), 'โชว์คำอ่านเหนือตัวจีนและคันจิ')),
    panel('app', 'ลงแอปไว้ในเครื่อง', installed ? 'ลงไว้แล้ว' : 'เปิดง่ายเหมือนแอปทั่วไป', installEvent ? btn('ติดตั้งแอป', async () => { installEvent.prompt(); await installEvent.userChoice; installEvent = null; render(); }, 'main')
      : h('p', {}, installed ? 'คุณกำลังใช้แบบแอปอยู่แล้ว' : 'บน Android ให้เปิดหน้านี้ด้วย Chrome แตะเมนูสามจุด แล้วเลือก "ติดตั้งแอป" หรือ "เพิ่มลงในหน้าจอหลัก"')),
    panel('sync', 'เรียนต่อได้ทุกเครื่องด้วย Gmail', Sync.connected() ? 'เชื่อมต่อแล้ว' : 'ยังไม่ได้เชื่อมต่อ', h('p', {}, 'เราเก็บความคืบหน้าไว้ใน Google Drive ของคุณเอง และมองไม่เห็นไฟล์อื่นของคุณเลย'), status, h('div', { class: 'row' }, login, Sync.connected() && btn('ออกจากระบบ', () => { Sync.disconnect(); render(); })),
      h('details', { open: !id }, h('summary', {}, 'ตั้งค่าครั้งแรก (Google Client ID)'), field('Client ID', h('input', { id: 'cid', type: 'text', value: set.clientId, placeholder: config.googleClientId || 'xxxx.apps.googleusercontent.com', onchange: (e) => { set.clientId = e.target.value.trim(); saveSet(); render(); } }), 'ทำครั้งเดียวจบ วิธีสร้างทีละขั้นอยู่ใน README บน GitHub'), h('p', { class: 'muted' }, `ช่อง Authorized JavaScript origins ให้ใส่ ${location.origin}`))),
    panel('ai', 'คุยอิสระกับ Claude', set.apiKey ? 'พร้อมคุยแล้ว' : 'ใส่คีย์เพื่อเริ่มคุย',
      field('คีย์ Claude API', h('input', { id: 'key', type: 'password', autocomplete: 'off', value: set.apiKey, placeholder: 'sk-ant-…', onchange: (e) => { set.apiKey = e.target.value.trim(); saveSet(); toast(set.apiKey ? 'เก็บคีย์ไว้ในเครื่องนี้แล้ว ไปคุยกันได้เลย!' : 'ลบคีย์ให้แล้ว'); } }), 'สร้างคีย์ได้ที่ platform.claude.com มีค่าใช้จ่ายตามที่ใช้ แนะนำให้ตั้งวงเงินไว้ด้วย คีย์อยู่ในเครื่องนี้เท่านั้น ไม่ถูกซิงก์หรือใส่ในไฟล์สำรอง ถ้าใช้เครื่องร่วมกับคนอื่น อย่าใส่นะ'),
      field('รุ่นของ Claude', h('select', { id: 'model', onchange: (e) => { set.model = e.target.value; saveSet(); } }, AI.MODELS.map(([m, n]) => h('option', { value: m, selected: m === set.model }, n))))),
    panel('data', 'ข้อมูลและความเป็นส่วนตัว', 'สำรอง นำเข้า หรือลบ', h('div', { class: 'row' },
      btn('สำรองเป็นไฟล์', () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(prog)], { type: 'application/json' })), download: `songsiang-${C.dayKey(new Date())}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }), btn('นำเข้าไฟล์', () => file.click()), file,
      btn('ลบข้อมูลทั้งหมด', async () => {
        if (!confirm(`จะลบความคืบหน้า เรื่องที่เขียน คีย์ และการตั้งค่าในเครื่องนี้${Sync.connected() ? ' รวมถึงสำเนาใน Google Drive' : ''} ลบแล้วกู้คืนไม่ได้ แน่ใจไหม`)) return;
        try { clearTimeout(syncTimer); if (Sync.connected()) await Sync.eraseCloud(); } catch (e) { return toast(e.message); }
        Object.keys(localStorage).filter((k) => k.startsWith('songsiang.')).forEach((k) => localStorage.removeItem(k)); location.hash = ''; location.reload();
      }, 'danger')),
      h('p', { class: 'muted' }, 'เวลาเราตรวจเสียงพูด Chrome และ Edge อาจส่งเสียงไปประมวลผลที่ Google หรือ Microsoft ส่วนการอัดเสียงเทียบและกราฟวรรณยุกต์ทำในเครื่องคุณทั้งหมด'))];
}

// ---------- เริ่ม ----------
render();
fetch('config.json').then((r) => r.json()).then((c) => { config = c; if (location.hash.startsWith('#/me')) render(); }).catch(() => {});
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
