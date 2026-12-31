import HanziWriter from 'hanzi-writer';
import enText from './content/en.txt';
import zhText from './content/zh.txt';
import * as C from './core.js';
import * as S from './speech.js';
import * as X from './sounds.js';
import * as Sync from './sync.js';
import * as AI from './ai.js';

// ---------- ที่เก็บข้อมูลในเครื่อง ----------
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast('บันทึกลงเครื่องไม่ได้ พื้นที่เต็มหรืออยู่ในโหมดส่วนตัว'); } };
const P_KEY = 'songsiang.progress', S_KEY = 'songsiang.settings';
let prog = C.mergeProgress(C.emptyProgress(), read(P_KEY, null));
const set = { lang: 'en', accent: { en: 'en-US', zh: 'zh-CN' }, voice: {}, rate: 0.9, pinyin: true, apiKey: '', model: AI.MODELS[0][0], clientId: '', ...read(S_KEY, {}) };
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

const COURSE = { en: C.parseCourse(enText, 'en'), zh: C.parseCourse(zhText, 'zh') };
const unitsOf = (lang) => [...COURSE[lang], ...Object.values(prog.custom).filter((u) => u.lang === lang)];
const findUnit = (id) => [...COURSE.en, ...COURSE.zh].find((u) => u.id === id) ?? prog.custom[id];
const LEVELS = { en: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], zh: ['HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6'] };
const LEVEL_NOTE = ['เริ่มจากศูนย์', 'คุยเรื่องใกล้ตัว', 'เอาตัวรอดได้', 'คุยและทำงานได้คล่อง', 'ใช้ได้อย่างมีชั้นเชิง', 'ใกล้เจ้าของภาษา'];
const ACT_NAME = { words: 'คำศัพท์', read: 'อ่าน', speak: 'พูด', type: 'พิมพ์', write: 'เขียน', quiz: 'ควิซ', talk: 'สนทนา' };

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
const langTag = (lang) => (lang === 'zh' ? (set.accent.zh === 'zh-TW' ? 'zh-Hant' : 'zh-Hans') : 'en');
const say = (text, lang, rate = set.rate, accent = set.accent[lang]) => {
  if (!S.hasLanguage(accent) && !say.warned) { say.warned = true; toast(`เครื่องนี้ไม่มีเสียงอ่านภาษา${lang === 'zh' ? 'จีน' : 'อังกฤษ'} ดูวิธีเพิ่มในหน้าสำเนียง`); }
  return S.speak(C.clean(text, lang), accent, { rate, voiceName: accent === set.accent[lang] ? set.voice[accent] : undefined });
};
const hearBtn = (text, lang) => btn('ฟัง', () => say(text, lang), 'small');
const slowBtn = (text, lang) => btn('ช้า', () => say(text, lang, 0.55), 'small quiet');

/** ข้อความภาษาเป้าหมาย: จีนมีพินอินกำกับ แตะเพื่อฟัง */
function target(text, lang, cls = '', tap = true) {
  const t = C.clean(text, lang);
  const inner = lang === 'zh' && set.pinyin
    ? C.rubyOf(t).map(({ c, p }) => (p ? h('ruby', {}, c, h('rt', {}, p)) : c))
    : [t];
  return tap
    ? h('button', { type: 'button', class: `target tap ${cls}`, lang: langTag(lang), onclick: () => say(t, lang) }, inner)
    : h('span', { class: `target ${cls}`, lang: langTag(lang) }, inner);
}

// ---------- โครงหน้าและเส้นทาง ----------
const NAV = [['learn', 'เรียน'], ['review', 'ทวน'], ['talk', 'คุย'], ['accent', 'สำเนียง'], ['me', 'ฉัน']];
const go = (hash) => { location.hash = hash; };
const link = (hash, cls, ...kids) => h('a', { href: `#/${hash}`, class: cls }, kids);
let cleanup = [];

function render() {
  cleanup.forEach((f) => f()); cleanup = [];
  S.stopSpeaking(); S.abortListening();
  const [page = 'learn', ...rest] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const unit = page === 'unit' && findUnit(rest[0]);
  if (unit && unit.lang !== set.lang) { set.lang = unit.lang; saveSet(); }
  document.documentElement.dataset.lang = set.lang;
  const due = C.dueCards(prog.cards, Date.now()).filter((id) => id.startsWith(set.lang)).length;
  const view = { learn, base, unit: unitPage, review: reviewPage, talk: talkPage, accent: accentPage, me: mePage }[page] ?? learn;
  document.getElementById('app').replaceChildren(
    h('header', { class: 'top' },
      link('learn', 'brand', 'สองเสียง'),
      h('div', { class: 'langs', role: 'group', 'aria-label': 'ภาษาที่เรียน' }, [['en', 'English'], ['zh', '中文']].map(([l, n]) =>
        h('button', { type: 'button', 'aria-pressed': String(set.lang === l), class: l, lang: l, onclick: () => { set.lang = l; saveSet(); if (page === 'unit') go('/learn'); else render(); } }, n)))),
    h('nav', { class: 'nav', 'aria-label': 'เมนูหลัก' }, NAV.map(([p, n]) => {
      const a = link(p, '', n, p === 'review' && due ? h('b', { class: 'count' }, String(due)) : null);
      if (p === page || (p === 'learn' && ['unit', 'base'].includes(page))) a.setAttribute('aria-current', 'page');
      return a;
    })),
    h('main', { id: 'main', tabIndex: -1 }, view(...rest)),
  );
}
window.addEventListener('hashchange', () => { render(); scrollTo(0, 0); document.getElementById('main').focus({ preventScroll: true }); });

// ---------- แผ่นคัดลายมือ: ภาพจำของแอป ----------
function sheet(text, lang, sub) {
  const zh = lang === 'zh';
  return h('button', { type: 'button', class: `sheet ${lang}`, 'aria-label': `ฟัง ${text}`, onclick: () => say(text, lang) },
    zh ? h('span', { class: 'cells', lang: langTag(lang) }, [...C.clean(text, lang)].slice(0, 6).map((c) => h('span', { class: 'cell' }, c)))
      : h('span', { class: 'line', lang: 'en' }, h('span', {}, text)),
    h('span', { class: 'sheet-sub' }, sub));
}

// ---------- หน้าเรียน ----------
function learn() {
  const lang = set.lang, units = COURSE[lang];
  const next = units.find((u) => C.ACTS.some((a) => prog.done[u.id]?.[a] == null)) ?? units.at(-1);
  const act = C.ACTS.find((a) => prog.done[next.id]?.[a] == null) ?? 'words';
  const today = prog.days[C.dayKey(new Date())] ?? 0;
  const mine = Object.values(prog.custom).filter((u) => u.lang === lang);
  return [
    sheet(next.head, lang, `${next.level}  ${next.title}`),
    h('div', { class: 'row' }, btn(prog.done[next.id] ? `เรียนต่อ: ${ACT_NAME[act]}` : 'เริ่มบทนี้', () => go(`/unit/${encodeURIComponent(next.id)}/${act}`), 'main'),
      h('p', { class: 'muted' }, today ? `วันนี้ ${today} แต้ม เรียนต่อเนื่อง ${C.streak(prog.days, new Date())} วัน` : 'วันนี้ยังไม่ได้เริ่ม แค่บทเดียวก็พอ')),
    link('base', 'unit-row base-row', h('span', { class: 'u-title' }, lang === 'en' ? 'ปูพื้น: ตัวอักษร A–Z' : 'ปูพื้น: พินอินและเส้นพื้นฐาน'), h('span', { class: 'muted' }, 'สำหรับคนเริ่มจากศูนย์')),
    LEVELS[lang].map((lv, i) => h('section', { class: 'level' },
      h('h2', {}, lv, h('small', {}, LEVEL_NOTE[i])),
      h('div', {}, units.filter((u) => u.level === lv).map(unitRow)))),
    h('section', { class: 'level' }, h('h2', {}, 'ของฉัน', h('small', {}, 'บทเรียนที่สร้างเพิ่ม')), h('div', {}, mine.map(unitRow), lessonMaker(lang))),
  ];
}
function unitRow(u) {
  const d = prog.done[u.id] ?? {};
  const n = C.ACTS.filter((a) => d[a] != null).length;
  return link(`unit/${encodeURIComponent(u.id)}/words`, 'unit-row',
    h('span', { class: 'u-title' }, u.title, h('span', { class: 'u-head', lang: langTag(u.lang) }, u.head)),
    h('span', { class: 'ticks', role: 'img', 'aria-label': `ทำแล้ว ${n} จาก 7 กิจกรรม` }, C.ACTS.map((a) => h('i', { class: d[a] != null ? 'on' : '' }))));
}
function lessonMaker(lang) {
  if (!set.apiKey) return h('p', { class: 'muted pad' }, 'อยากได้บทเรียนเรื่องที่คุณสนใจโดยเฉพาะ ใส่คีย์ Claude ใน', link('me', '', 'หน้าฉัน'), 'แล้วสร้างเพิ่มได้ไม่จำกัด');
  const topic = h('input', { type: 'text', required: true, maxlength: '200', placeholder: 'เช่น สัมภาษณ์งานโรงแรม, คุยเรื่องฟุตบอล', 'aria-label': 'หัวข้อบทเรียน' });
  const level = h('select', { 'aria-label': 'ระดับ' }, LEVELS[lang].map((l) => h('option', {}, l)));
  const b = h('button', { class: 'btn' }, 'สร้างบทเรียน');
  return h('form', { class: 'row pad', onsubmit: async (e) => {
    e.preventDefault(); b.disabled = true; b.textContent = 'กำลังเขียนบทเรียน…';
    try {
      const l = await AI.makeLesson({ key: set.apiKey, model: set.model, lang, level: level.value, topic: topic.value, accent: set.accent[lang] });
      const id = `${lang}:my-${Date.now()}`;
      prog.custom[id] = { ...l, id, lang, level: level.value };
      saveProg(); go(`/unit/${encodeURIComponent(id)}/words`);
    } catch (err) { toast(AI.explain(err)); b.disabled = false; b.textContent = 'สร้างบทเรียน'; }
  } }, topic, level, b);
}

// ---------- ปูพื้น ----------
function base() {
  const pad = h('div', {});
  if (set.lang === 'en') {
    const show = (l, w) => { say(`${l}. ${w}`, 'en'); pad.replaceChildren(tracePad(`${l}${l.toLowerCase()}`, () => addXp(2))); };
    return [h('h1', {}, 'ตัวอักษร A–Z'), h('p', {}, 'แตะเพื่อฟังชื่อตัวอักษรกับคำตัวอย่าง แล้วคัดตามในช่องด้านล่าง'),
      h('div', { class: 'grid' }, X.LETTERS.map(([l, w]) => h('button', { type: 'button', class: 'key', lang: 'en', onclick: () => show(l, w) }, h('b', {}, `${l}${l.toLowerCase()}`), h('small', {}, w)))), pad];
  }
  const cell = ([p, c, th]) => h('button', { type: 'button', class: 'key', onclick: () => say(c, 'zh') }, h('b', { lang: 'zh-Latn' }, p), h('small', {}, th));
  return [h('h1', {}, 'พินอินและเส้นพื้นฐาน'),
    h('p', {}, 'พินอินคือตัวเขียนบอกเสียงอ่านของจีน เสียงไทยที่กำกับไว้เป็นแค่จุดเริ่ม ให้เชื่อหูจากเสียงที่ฟังมากกว่า'),
    h('h2', {}, 'พยัญชนะต้น'), h('div', { class: 'grid' }, X.INITIALS.map(cell)),
    h('h2', {}, 'สระและตัวสะกด'), h('div', { class: 'grid' }, X.FINALS.map(cell)),
    h('p', {}, link('accent', '', 'ฝึกวรรณยุกต์สี่เสียงในหน้าสำเนียง')),
    h('h2', {}, 'เส้นพื้นฐาน'), h('p', {}, 'หลักลำดับเส้น: บนก่อนล่าง ซ้ายก่อนขวา นอนก่อนตั้ง กรอบก่อนไส้แล้วปิดท้าย'),
    h('div', { class: 'grid' }, X.RADICALS.map((c) => h('button', { type: 'button', class: 'key han', lang: 'zh-Hans', onclick: () => { say(c, 'zh'); pad.replaceChildren(hanziPad(c, () => addXp(2))); } }, h('b', {}, c)))), pad];
}

// ---------- หน้าบทเรียน ----------
function unitPage(id, act = 'words') {
  const u = findUnit(id);
  if (!u) return [h('h1', {}, 'ไม่พบบทเรียนนี้'), link('learn', '', 'กลับหน้าเรียน')];
  const d = prog.done[u.id] ?? {};
  const view = { words: wordsAct, read: readAct, speak: speakAct, type: typeAct, write: writeAct, quiz: quizAct, talk: roleAct }[act] ?? wordsAct;
  return [
    h('div', { class: 'unit-top' }, link('learn', 'back', 'กลับ'), h('h1', {}, u.title), h('span', { class: 'muted' }, u.level)),
    h('div', { class: 'tabs' }, C.ACTS.map((a) => {
      const l = link(`unit/${encodeURIComponent(u.id)}/${a}`, d[a] != null ? 'did' : '', ACT_NAME[a]);
      if (a === act) l.setAttribute('aria-current', 'page');
      return l;
    })),
    h('div', { class: 'act' }, view(u)),
  ];
}
function done(u, act, score, note) {
  finish(u, act, score);
  const next = C.ACTS[C.ACTS.indexOf(act) + 1];
  return h('div', { class: 'finish' }, h('p', { class: 'big' }, `${score}%`), h('p', {}, note ?? (score >= 80 ? 'ดีมาก ไปต่อได้เลย' : 'ลองอีกรอบ รอบสองมักดีขึ้นชัด')),
    h('div', { class: 'row' }, next && btn(`ต่อไป: ${ACT_NAME[next]}`, () => go(`/unit/${encodeURIComponent(u.id)}/${next}`), 'main'), !next && btn('กลับหน้าเรียน', () => go('/learn'), 'main'), btn('ทำอีกรอบ', render)));
}
/** เดินทีละข้อ; item วาดเนื้อหาแล้วเรียก answer(ok, รายละเอียด) เมื่อตอบ */
function runner(items, draw, end) {
  const box = h('div', { class: 'runner' });
  let i = 0, right = 0;
  const step = () => {
    S.stopSpeaking();
    if (i >= items.length) { box.replaceChildren(end(Math.round((100 * right) / items.length))); return; }
    const after = h('div', { class: 'after', 'aria-live': 'polite' });
    let answered = false;
    const answer = (ok, ...info) => {
      if (answered) return; answered = true;
      if (ok) right++;
      const n = btn(i + 1 < items.length ? 'ข้อต่อไป' : 'ดูผล', () => { i++; step(); }, 'main');
      after.replaceChildren(h('p', { class: ok ? 'ok' : 'no' }, ok ? 'ถูกต้อง' : 'ยังไม่ตรง'), ...info.filter(Boolean), n);
      n.focus({ preventScroll: true }); after.scrollIntoView({ block: 'nearest' });
    };
    box.replaceChildren(h('div', { class: 'meter', role: 'progressbar', 'aria-valuenow': String(i), 'aria-valuemin': '0', 'aria-valuemax': String(items.length), 'aria-label': 'ข้อที่ทำแล้ว' }, h('i', { style: `width:${(100 * i) / items.length}%` })), h('div', { class: 'question' }, draw(items[i], answer)), after);
  };
  step();
  return box;
}

// คำศัพท์
function wordsAct(u) {
  const startCards = () => { u.words.forEach((w) => { const k = `${u.id}|${w.t}`; if (!prog.cards[k]) prog.cards[k] = { box: 0, due: Date.now(), at: Date.now() }; }); };
  return [h('p', { class: 'muted' }, 'แตะคำเพื่อฟัง พูดตามออกเสียงดัง ๆ คำละ 3 ครั้ง'),
    h('ul', { class: 'words' }, u.words.map((w) => {
      const ex = u.sents.find((s) => C.clean(s.t, u.lang).toLowerCase().includes(w.t.toLowerCase()));
      return h('li', {}, h('div', {}, target(w.t, u.lang, 'word'), w.ipa ? h('span', { class: 'ipa' }, `/${w.ipa}/`) : null), h('div', {}, h('p', { class: 'mean' }, w.th), ex && h('p', { class: 'ex' }, target(ex.t, u.lang))), slowBtn(w.t, u.lang));
    })),
    btn('จำได้แล้ว ไปอ่านต่อ', () => { startCards(); finish(u, 'words', 100); go(`/unit/${encodeURIComponent(u.id)}/read`); }, 'main')];
}

// อ่าน
function readAct(u) {
  const box = h('div', { class: 'hide-th' });
  const t = btn('ดูคำแปล', () => { const off = box.classList.toggle('hide-th'); t.textContent = off ? 'ดูคำแปล' : 'ซ่อนคำแปล'; }, 'small');
  let playing = false;
  const play = btn('ฟังทั้งบท', async () => {
    if (playing) { playing = false; S.stopSpeaking(); return; }
    playing = true; play.textContent = 'หยุด';
    for (const l of box.querySelectorAll('.dlg li')) { if (!playing || !l.isConnected) break; l.classList.add('now'); await say(u.dlg[+l.dataset.i].t, u.lang); l.classList.remove('now'); }
    playing = false; play.textContent = 'ฟังทั้งบท';
  }, 'small');
  cleanup.push(() => { playing = false; });
  const line = (s) => [target(s.t, u.lang), h('p', { class: 'th' }, s.th)];
  box.append(h('h2', {}, 'บทสนทนา'), h('ol', { class: 'dlg' }, u.dlg.map((s, i) => h('li', { 'data-i': String(i), class: i % 2 ? 'b' : 'a' }, line(s)))),
    h('h2', {}, 'ประโยคตัวอย่าง'), h('ul', { class: 'sents' }, u.sents.map((s) => h('li', {}, line(s)))));
  return [h('div', { class: 'row' }, play, t), box, h('h2', {}, 'ไวยากรณ์'), h('p', { class: 'note' }, u.grammar), h('h2', {}, 'เคล็ดสำเนียง'), h('p', { class: 'note' }, u.accent),
    btn('อ่านเข้าใจแล้ว ไปฝึกพูด', () => { finish(u, 'read', 100); go(`/unit/${encodeURIComponent(u.id)}/speak`); }, 'main')];
}

// พูด
const marked = (words, lang) => h('p', { class: 'marked', lang: langTag(lang) }, words.map((w, i) => [h('span', { class: w.ok ? 'ok' : 'no' }, w.t), lang === 'en' && i < words.length - 1 ? ' ' : null]));
/** ปุ่มพูดให้ตรวจ ถ้าเบราว์เซอร์ฟังไม่ได้จะให้ฟังเสียงตัวเองแล้วประเมินเอง */
function micCheck(text, lang, onScore) {
  const out = h('div', { class: 'heard', 'aria-live': 'polite' });
  if (!S.canListen()) return [h('p', { class: 'muted' }, 'เบราว์เซอร์นี้ตรวจเสียงให้ไม่ได้ (Chrome และ Edge ทำได้) อัดแล้วเทียบด้วยหูตัวเองแทน'), recordCompare(text, lang), h('div', { class: 'row' }, btn('เหมือนแล้ว', () => onScore(100)), btn('ยังไม่เหมือน', () => onScore(40)))];
  const b = btn('กดแล้วพูด', async () => {
    if (b.dataset.on) return S.stopListening();
    b.dataset.on = '1'; b.textContent = 'กำลังฟัง แตะเพื่อหยุด';
    try {
      const alts = await S.listen(set.accent[lang], (t) => { out.textContent = t; });
      if (!alts.length) out.textContent = 'ไม่ได้ยินเสียง ลองพูดดังขึ้นหรือใกล้ไมค์อีกนิด';
      else { const r = C.bestMatch(text, alts, lang); out.replaceChildren(h('p', { class: 'muted' }, `ได้ยินว่า: ${r.said}`), marked(r.words, lang), h('p', { class: 'score' }, `${r.score}%`)); onScore(r.score, true); }
    } catch (e) { out.textContent = e.message; }
    delete b.dataset.on; b.textContent = 'พูดอีกครั้ง';
  }, 'mic');
  return [b, out];
}
function recordCompare(text, lang) {
  let rec; const player = h('audio', { controls: true, hidden: true });
  const b = btn('อัดเสียงเทียบ', async () => {
    try {
      if (!rec) { S.stopSpeaking(); S.abortListening(); rec = await S.capture(); b.textContent = 'หยุดอัด'; return; }
      const r = await rec.stop(); rec = null; b.textContent = 'อัดใหม่';
      if (player.src) URL.revokeObjectURL(player.src);
      player.src = r.url; player.hidden = false;
      await say(text, lang); player.play();
    } catch (e) { rec = null; b.textContent = 'อัดเสียงเทียบ'; toast(e.message); }
  }, 'small');
  cleanup.push(() => rec?.stop());
  return h('div', { class: 'row' }, b, player);
}
function speakAct(u) {
  return [h('p', { class: 'muted' }, 'ฟังก่อน แล้วพูดตามให้ทันจังหวะ ต้องได้ 80% ขึ้นไปจึงนับว่าผ่าน'), runner(u.sents, (s, answer) => {
    let best = 0;
    const pass = h('div', { class: 'row' });
    setTimeout(() => pass.isConnected && say(s.t, u.lang), 200);
    return [target(s.t, u.lang, 'huge'), h('p', {}, s.th), h('div', { class: 'row' }, hearBtn(s.t, u.lang), slowBtn(s.t, u.lang)),
      micCheck(s.t, u.lang, (score) => { best = Math.max(best, score); if (best >= 80) answer(true); else pass.replaceChildren(btn('ข้ามข้อนี้', () => answer(false), 'quiet small')); }),
      S.canListen() ? recordCompare(s.t, u.lang) : null, pass];
  }, (score) => done(u, 'speak', score))];
}

// พิมพ์
function typeAct(u) {
  const items = [...C.shuffle(u.words).slice(0, 4).map((w) => ({ ...w, hide: true })), ...u.sents.slice(0, 4)];
  return [h('p', { class: 'muted' }, u.lang === 'zh' ? 'ฟังแล้วพิมพ์เป็นอักษรจีน หรือพินอินก็ได้ เช่น ni3hao3' : 'ฟังแล้วพิมพ์ตามที่ได้ยิน ไม่ต้องกังวลเรื่องตัวใหญ่และจุด'),
    runner(items, (s, answer) => {
      const inp = h('input', { type: 'text', lang: langTag(u.lang), autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'พิมพ์คำตอบ', placeholder: 'พิมพ์ที่นี่' });
      const b = h('button', { class: 'btn main' }, 'ตรวจ');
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
function hanziPad(char, onDone) {
  const el = h('div', { class: 'hanzi', 'aria-label': `ช่องเขียน ${char}` });
  const msg = h('p', { 'aria-live': 'polite' }, 'ลากเส้นตามลำดับในช่อง');
  const css = getComputedStyle(document.documentElement);
  const v = (n) => css.getPropertyValue(n).trim();
  let w;
  setTimeout(() => {
    if (!el.isConnected) return;
    w = HanziWriter.create(el, char, { width: 260, height: 260, padding: 14, strokeColor: v('--ink'), outlineColor: v('--rule'), drawingColor: v('--zh'), highlightColor: v('--mark'), drawingWidth: 14, showCharacter: false,
      charDataLoader: (c, ok, no) => strokes(c).then(ok, (e) => { msg.textContent = 'โหลดลำดับเส้นของตัวนี้ไม่ได้ ตรวจอินเทอร์เน็ต'; no?.(e); }) });
    quiz(true);
  });
  const quiz = (outline) => { outline ? w.showOutline() : w.hideOutline(); w.hideCharacter(); msg.textContent = outline ? 'ลากเส้นตามลำดับในช่อง' : 'เขียนจากความจำ ผิด 3 ครั้งจะมีเส้นใบ้';
    w.quiz({ onComplete: (r) => { msg.textContent = r.totalMistakes ? `เขียนครบแล้ว พลาด ${r.totalMistakes} เส้น` : 'ถูกทุกเส้น'; onDone(r.totalMistakes); } }); };
  return h('div', { class: 'pad-box' }, el, msg, h('div', { class: 'row' }, btn('ดูวิธีเขียน', () => { w.cancelQuiz(); w.animateCharacter({ onComplete: () => quiz(true) }); }, 'small'), btn('เขียนตามรอย', () => quiz(true), 'small'), btn('เขียนจากความจำ', () => quiz(false), 'small')));
}
let strokeFile;
async function strokes(c) {
  strokeFile ??= fetch('strokes.json').then((r) => { if (!r.ok) throw new Error(); return r.json(); }).catch((e) => { strokeFile = null; throw e; });
  const all = await strokeFile;
  if (all[c]) return all[c];
  const r = await fetch(`https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1/${encodeURIComponent(c)}.json`);
  if (!r.ok) throw new Error('no data');
  return r.json();
}

/** คัดตัวอังกฤษบนเส้นบรรทัด ตรวจว่าทับรอยและไม่ออกนอกเส้น */
function tracePad(text, onDone) {
  const W = 640, H = 220, size = Math.min(130, Math.floor((W - 40) / Math.max(2, text.length * 0.56)));
  const cv = h('canvas', { width: W, height: H, class: 'trace', role: 'img', 'aria-label': `คัดตามรอย ${text}` });
  const msg = h('p', { 'aria-live': 'polite' }, 'คัดตามรอยด้วยนิ้ว ปากกา หรือเมาส์');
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
    if (!lines.length) { msg.textContent = 'ยังไม่ได้เขียน ลากตามรอยก่อน'; return; }
    const guide = mask((x) => letters(x, '#000')), wide = mask((x) => letters(x, '#000', 22)), fat = mask((x) => ink(x, '#000', 24)), thin = mask((x) => ink(x, '#000', 6));
    let need = 0, got = 0, all = 0, inside = 0;
    for (let i = 3; i < guide.length; i += 4) { if (guide[i] > 128) { need++; if (fat[i] > 128) got++; } if (thin[i] > 128) { all++; if (wide[i] > 128) inside++; } }
    const cover = got / need, neat = inside / all, score = Math.round(100 * Math.min(cover, 1) * neat);
    msg.textContent = score >= 75 ? `${score}% สวยแล้ว` : cover < 0.8 ? `${score}% ยังเขียนไม่ครบทุกส่วน` : `${score}% มีเส้นออกนอกรอย ลองช้าลง`;
    if (score >= 75) onDone(0);
  };
  document.fonts.load(`500 ${size}px Mali`).then(draw, draw); draw();
  return h('div', { class: 'pad-box' }, cv, msg, h('div', { class: 'row' }, btn('ตรวจ', check, 'main small'), btn('ลบ', () => { lines = []; draw(); }, 'small')));
}
function writeAct(u) {
  const hand = h('div', {});
  const list = u.lang === 'zh' ? [...new Set(u.words.flatMap((w) => [...w.t].filter(C.isHan)))] : u.words.map((w) => w.t).filter((t) => t.length <= 13);
  const hit = new Set();
  const keys = list.map((t) => h('button', { type: 'button', class: `key ${u.lang === 'zh' ? 'han' : ''}`, lang: langTag(u.lang), onclick: (e) => { const k = e.currentTarget; open(t, k); } }, h('b', {}, t)));
  const open = (t, k) => { say(t, u.lang); hand.replaceChildren((u.lang === 'zh' ? hanziPad : tracePad)(t, () => { k.classList.add('did'); if (!hit.has(t)) { hit.add(t); addXp(2); } })); };
  const key = `songsiang.draft.${u.id}`;
  const ta = h('textarea', { rows: 6, lang: langTag(u.lang), 'aria-label': 'งานเขียน', placeholder: u.lang === 'zh' ? '用中文写…' : 'Write here…', oninput: () => write(key, ta.value) });
  ta.value = read(key, '');
  const out = h('div', { class: 'note', hidden: true, 'aria-live': 'polite' });
  const ask = btn('ให้ Claude ตรวจ', async () => {
    if (!ta.value.trim()) return toast('เขียนก่อน แล้วค่อยส่งตรวจ');
    ask.disabled = true; out.hidden = false; out.textContent = 'กำลังอ่านงานของคุณ…';
    try { await AI.feedback({ key: set.apiKey, model: set.model, lang: u.lang, level: u.level, prompt: u.prompt, text: ta.value, onText: (t) => { out.textContent = t; } }); } catch (e) { out.textContent = AI.explain(e); }
    ask.disabled = false;
  });
  return [h('h2', {}, u.lang === 'zh' ? 'เขียนตามลำดับเส้น' : 'คัดคำ'), h('p', { class: 'muted' }, 'เลือกคำแล้วเขียนด้วยมือ'), h('div', { class: 'grid' }, keys), hand,
    h('h2', {}, 'แต่งเรื่อง'), h('p', {}, u.prompt), ta,
    h('div', { class: 'row' }, set.apiKey ? ask : h('p', { class: 'muted' }, 'ใส่คีย์ Claude ใน', link('me', '', 'หน้าฉัน'), 'เพื่อให้ตรวจงานเขียน หรือเทียบกับบทสนทนาในแท็บอ่าน')), out,
    btn('เขียนเสร็จแล้ว ไปทำควิซ', () => { if (!hit.size && !ta.value.trim()) return toast('คัดสักคำหรือแต่งสักประโยคก่อน'); finish(u, 'write', 100); go(`/unit/${encodeURIComponent(u.id)}/quiz`); }, 'main')];
}

// ควิซ
function quizQuestion(q, u, answer) {
  const lang = u.lang;
  const finishQ = (ok) => { if (q.w) { grade(`${u.id}|${q.w.t}`, ok); } answer(ok, q.type === 'order' || q.type === 'cloze' ? target(q.s.t, lang, 'huge') : target(q.w.t, lang, 'huge'), h('p', {}, (q.s ?? q.w).th)); };
  if (q.type === 'order') {
    const line = h('div', { class: 'slot', 'aria-label': 'คำตอบ', lang: langTag(lang) }), pool = h('div', { class: 'pool', lang: langTag(lang) });
    const check = btn('ตรวจ', () => { check.disabled = true; [...line.children, ...pool.children].forEach((b) => { b.disabled = true; }); finishQ([...line.children].map((b) => b.textContent).join(' ') === q.answer); }, 'main', { disabled: true });
    q.tiles.forEach((t) => { const b = h('button', { type: 'button', class: 'tile', onclick: () => { (b.parentNode === pool ? line : pool).append(b); check.disabled = pool.children.length > 0; } }, t); pool.append(b); });
    return [h('p', { class: 'prompt' }, 'เรียงคำให้ได้ความว่า'), h('p', { class: 'big-th' }, q.s.th), line, pool, check];
  }
  const opts = h('div', { class: 'choices' });
  q.choices.forEach((c) => { const b = h('button', { type: 'button', class: 'choice', lang: q.type === 'mean' ? 'th' : langTag(lang), onclick: () => { [...opts.children].forEach((x) => { x.disabled = true; if (x.textContent === q.answer) x.classList.add('right'); }); if (c !== q.answer) b.classList.add('wrong'); finishQ(c === q.answer); } }, c); opts.append(b); });
  if (q.type === 'listen') setTimeout(() => opts.isConnected && say(q.w.t, lang), 250);
  const head = {
    mean: () => [h('p', { class: 'prompt' }, 'แปลว่าอะไร'), target(q.w.t, lang, 'huge')],
    pick: () => [h('p', { class: 'prompt' }, 'คำไหนตรงกับ'), h('p', { class: 'big-th' }, q.w.th)],
    listen: () => [h('p', { class: 'prompt' }, 'ได้ยินคำไหน'), h('div', { class: 'row' }, hearBtn(q.w.t, lang), slowBtn(q.w.t, lang))],
    cloze: () => [h('p', { class: 'prompt' }, q.s.th), h('p', { class: 'target huge', lang: langTag(lang) }, C.clean(q.before, lang), ' ', h('span', { class: 'gap' }, '\u00a0'), C.clean(q.after, lang))],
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
    const bubble = (s, mine) => { log.append(h('li', { class: mine ? 'me' : 'them' }, target(s.t, u.lang), h('p', { class: 'th' }, s.th))); log.lastChild.scrollIntoView({ block: 'nearest' }); };
    const next = async () => {
      if (!box.isConnected) return;
      if (i >= u.dlg.length) { turn.replaceChildren(done(u, 'talk', Math.round(scores.reduce((a, b) => a + b, 0) / scores.length))); return; }
      const s = u.dlg[i];
      if (i % 2 !== me) { turn.replaceChildren(); bubble(s, false); i++; await say(s.t, u.lang); return next(); }
      let best = null;
      const cont = h('div', { class: 'row' });
      const hint = h('div', { hidden: true }, target(s.t, u.lang, 'huge'));
      const ok = (score) => { best = Math.max(best ?? 0, score); cont.replaceChildren(btn('พูดต่อ', send, 'main')); };
      const send = () => { scores.push(best); bubble(s, true); i++; next(); };
      const inp = h('input', { type: 'text', lang: langTag(u.lang), autocomplete: 'off', 'aria-label': 'พิมพ์ตอบ', placeholder: 'หรือพิมพ์ตอบ' });
      const typed = h('div', {});
      turn.replaceChildren(h('p', { class: 'prompt' }, 'ตาคุณ พูดว่า'), h('p', { class: 'big-th' }, s.th), hint,
        h('div', { class: 'row' }, btn('ดูบท', () => { hint.hidden = !hint.hidden; }, 'small'), hearBtn(s.t, u.lang)), micCheck(s.t, u.lang, ok),
        h('form', { class: 'row', onsubmit: (e) => { e.preventDefault(); if (!inp.value.trim()) return; const pin = u.lang === 'zh' && ![...inp.value].some(C.isHan); if (pin) { const good = C.checkTyped(s.t, inp.value, 'zh').ok; typed.textContent = good ? 'ตรงแล้ว' : 'ยังไม่ตรงบท ลองกดดูบท'; ok(good ? 100 : 30); } else { const r = C.compareSpeech(s.t, inp.value, u.lang); typed.replaceChildren(marked(r.words, u.lang)); ok(r.score); } } }, inp, h('button', { class: 'btn small' }, 'ส่ง')), typed, cont);
      turn.scrollIntoView({ block: 'nearest' });
    };
    next();
  };
  box.append(h('p', {}, 'แอปจะเล่นเป็นคู่สนทนาและพูดออกเสียง คุณตอบด้วยการพูดหรือพิมพ์'), h('p', { class: 'muted' }, 'รอบแรกลองดูบทไปก่อน รอบสองลองปิดบทแล้วพูดจากความหมายไทย'),
    h('div', { class: 'row' }, btn('รับบทคนที่สอง', () => start(1), 'main'), btn('รับบทคนแรก', () => start(0))));
  return box;
}

// ---------- ทบทวน ----------
function reviewPage() {
  const items = C.dueCards(prog.cards, Date.now()).filter((id) => id.startsWith(set.lang)).map((id) => { const [uid, t] = [id.slice(0, id.lastIndexOf('|')), id.slice(id.lastIndexOf('|') + 1)]; const u = findUnit(uid); return { u, w: u?.words.find((w) => w.t === t) }; }).filter((x) => x.w).slice(0, 20);
  const total = Object.keys(prog.cards).filter((id) => id.startsWith(set.lang)).length;
  if (!items.length) {
    const next = Object.entries(prog.cards).filter(([id]) => id.startsWith(set.lang)).map(([, c]) => c.due).sort((a, b) => a - b)[0];
    return [h('h1', {}, 'ทบทวน'), h('p', {}, total ? `ทวนครบแล้ว รอบถัดไป ${new Date(next).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}` : 'ยังไม่มีคำให้ทวน เรียนแท็บคำศัพท์ของบทแรกก่อน คำจะมาอยู่ที่นี่เอง'), btn('ไปหน้าเรียน', () => go('/learn'), 'main')];
  }
  return [h('h1', {}, 'ทบทวน'), h('p', { class: 'muted' }, `มี ${total} คำในคลัง คำที่ตอบถูกจะกลับมาห่างขึ้นเรื่อย ๆ จนถึง 90 วัน`),
    runner(items, ({ u, w }, answer) => {
      const type = ['mean', 'pick', 'listen'][Math.floor(Math.random() * 3)], k = type === 'mean' ? 'th' : 't';
      const others = C.shuffle([...new Set(u.words.map((x) => x[k]))].filter((x) => x !== w[k])).slice(0, 3);
      return quizQuestion({ type, w, answer: w[k], choices: C.shuffle([w[k], ...others]) }, u, answer);
    }, (score) => { addXp(10); return h('div', { class: 'finish' }, h('p', { class: 'big' }, `${score}%`), btn('ทวนต่อ', render, 'main')); })];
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
function talkPage(mode) {
  const lang = set.lang;
  if (mode === 'free' && set.apiKey) return freeTalk(lang);
  return [h('h1', {}, 'คุย'),
    h('section', { class: 'free' }, h('h2', {}, 'คุยอิสระกับ Claude'), h('p', {}, 'พูดอะไรก็ได้ คู่สนทนาตอบเป็นเสียง ถามกลับ และบอกวิธีพูดให้เหมือนเจ้าของภาษา'),
      set.apiKey ? btn('เริ่มคุย', () => go('/talk/free'), 'main') : [h('p', { class: 'muted' }, 'ส่วนนี้ต้องใช้คีย์ Claude API ของคุณเอง ซึ่งคิดเงินตามการใช้'), btn('ใส่คีย์', () => go('/me'), 'main')]),
    h('h2', {}, 'คุยตามบท ใช้ได้ฟรี'), h('div', {}, COURSE[lang].map((u) => link(`unit/${encodeURIComponent(u.id)}/talk`, 'unit-row', h('span', { class: 'u-title' }, u.title, h('span', { class: 'u-head', lang: langTag(lang) }, u.dlg[0].t)), h('span', { class: 'muted' }, prog.done[u.id]?.talk != null ? `${prog.done[u.id].talk}%` : u.level))))];
}
function freeTalk(lang) {
  const scene = h('select', { id: 'scene' }, SCENES.map(([n], i) => h('option', { value: String(i) }, n)));
  const level = h('select', { id: 'level' }, LEVELS[lang].map((l) => h('option', {}, l)));
  const box = h('div', {});
  const begin = () => {
    const system = AI.chatSystem({ lang, level: level.value, accent: set.accent[lang], scene: SCENES[+scene.value][1] });
    const messages = [];
    let busy = false, hands = false, alive = true;
    cleanup.push(() => { alive = false; });
    const log = h('ol', { class: 'chat' }), status = h('p', { class: 'muted', 'aria-live': 'polite' });
    const inp = h('input', { type: 'text', lang: langTag(lang), autocomplete: 'off', 'aria-label': 'พิมพ์ข้อความ', placeholder: lang === 'zh' ? '说点什么…' : 'Say something…' });
    const send = async (text, first) => {
      if (busy || !text.trim()) return;
      busy = true; inp.value = '';
      if (!first) log.append(h('li', { class: 'me' }, target(text, lang)));
      messages.push({ role: 'user', content: text });
      const li = h('li', { class: 'them' }, '…'); log.append(li); li.scrollIntoView({ block: 'end' });
      status.textContent = 'กำลังคิด…';
      try {
        const r = await AI.chat({ key: set.apiKey, model: set.model, system, messages, onText: (t) => { li.textContent = C.splitReply(t).say || '…'; } });
        messages.push({ role: 'assistant', content: r.content });
        if (!alive) return;
        const p = C.splitReply(r.text);
        li.replaceChildren(target(p.say, lang), p.th ? h('details', {}, h('summary', {}, 'คำแปล'), p.th) : '', p.fix ? h('p', { class: 'fix' }, p.fix) : '');
        li.scrollIntoView({ block: 'end' }); status.textContent = ''; addXp(3); busy = false;
        await say(p.say, lang);
        if (alive && hands && !busy) hear();
      } catch (e) {
        messages.pop(); li.remove(); busy = false; hands = false; paint();
        if (!first) { log.lastChild?.remove(); inp.value = text; }
        status.textContent = AI.explain(e);
      }
    };
    const hear = async () => {
      status.textContent = 'กำลังฟัง พูดได้เลย';
      try { const a = await S.listen(set.accent[lang], (t) => { status.textContent = t; }); if (!alive) return; if (a.length) send(a[0]); else { status.textContent = 'ไม่ได้ยินเสียง กดไมค์เมื่อพร้อม'; hands = false; paint(); } } catch (e) { hands = false; paint(); status.textContent = e.message; }
    };
    const handsBtn = btn('', () => { hands = !hands; paint(); if (hands && !busy) hear(); else S.abortListening(); }, 'small');
    const paint = () => { handsBtn.textContent = hands ? 'หยุดคุยต่อเนื่อง' : 'คุยต่อเนื่องไม่ต้องกด'; handsBtn.setAttribute('aria-pressed', String(hands)); };
    paint();
    box.replaceChildren(log, status, h('form', { class: 'row composer', onsubmit: (e) => { e.preventDefault(); send(inp.value); } }, S.canListen() ? btn('พูด', () => !busy && hear(), 'mic') : null, inp, h('button', { class: 'btn' }, 'ส่ง')), S.canListen() ? h('div', { class: 'row' }, handsBtn, btn('เริ่มใหม่', render, 'small quiet')) : h('p', { class: 'muted' }, 'เบราว์เซอร์นี้ฟังเสียงไม่ได้ พิมพ์คุยแทน หรือเปิดด้วย Chrome'));
    send(lang === 'zh' ? '（开始吧，你先说。）' : '(Start the scene. You speak first.)', true);
  };
  box.append(h('div', { class: 'fields' }, h('label', { for: 'scene' }, 'ฉาก'), scene, h('label', { for: 'level' }, 'ระดับ'), level), btn('เริ่ม', begin, 'main'));
  return [h('div', { class: 'unit-top' }, link('talk', 'back', 'กลับ'), h('h1', {}, 'คุยอิสระ')), box];
}

// ---------- สำเนียง ----------
function accentPage() {
  const lang = set.lang, list = lang === 'en' ? X.EN_ACCENTS : X.ZH_ACCENTS, cur = set.accent[lang];
  const voices = S.voicesFor(cur);
  return [h('h1', {}, 'สำเนียง'),
    h('p', {}, 'เลือกหนึ่งสำเนียงเป็นหลักแล้วเลียนแบบให้สุด เสียงอ่าน การตรวจพูด และคู่สนทนาจะใช้สำเนียงนี้'),
    h('div', { class: 'row', role: 'group', 'aria-label': 'เลือกสำเนียง' }, list.map(([c, n]) => btn(n, () => { set.accent[lang] = c; saveSet(); render(); setTimeout(() => say(lang === 'en' ? 'Nice to meet you. How was your day?' : '你好，很高兴认识你。', lang), 100); }, cur === c ? 'picked' : '', { 'aria-pressed': String(cur === c) }))),
    !S.hasVoice(cur) && h('p', { class: 'warn' }, S.hasLanguage(cur) ? 'เครื่องนี้ไม่มีเสียงของสำเนียงนี้ จึงใช้เสียงใกล้เคียงแทน' : 'เครื่องนี้ไม่มีเสียงภาษานี้เลย', ' เพิ่มได้ที่ Android: ตั้งค่า > ระบบ > ภาษา > การอ่านออกเสียงข้อความ หรือใช้ Edge บนคอมพิวเตอร์ที่มีเสียงธรรมชาติในตัว'),
    voices.length > 1 && h('div', { class: 'fields' }, h('label', { for: 'voice' }, 'เสียงผู้พูด'), h('select', { id: 'voice', onchange: (e) => { set.voice[cur] = e.target.value; saveSet(); say(lang === 'en' ? 'This is how I sound.' : '我的声音是这样的。', lang); } }, voices.map((v) => h('option', { value: v.name, selected: v.name === set.voice[cur] }, v.name)))),
    h('div', { class: 'fields' }, h('label', { for: 'rate' }, 'ความเร็ว'), h('input', { id: 'rate', type: 'range', min: '0.5', max: '1.2', step: '0.1', value: String(set.rate), onchange: (e) => { set.rate = +e.target.value; saveSet(); say(lang === 'en' ? 'Is this speed okay?' : '这个速度可以吗？', lang); } })),
    lang === 'zh' && toneLab(),
    h('h2', {}, 'เสียงที่คนไทยสับสน'), (lang === 'en' ? X.EN_PAIRS : X.ZH_PAIRS).map((p) => pairDrill(p, lang)),
    h('h2', {}, 'จังหวะและเสียงเชื่อม'), h('p', { class: 'muted' }, 'ฟัง อัดเสียงตัวเอง แล้วแอปจะเล่นต้นฉบับตามด้วยเสียงคุณให้เทียบ'),
    h('ul', { class: 'sents' }, (lang === 'en' ? X.RHYTHM_EN : X.RHYTHM_ZH).map(([t, n]) => h('li', {}, target(t, lang), h('p', {}, n), recordCompare(t, lang)))),
    h('h2', {}, 'คำเดียวกัน คนละสำเนียง'), h('ul', { class: 'compare' }, (lang === 'en' ? X.EN_COMPARE : X.ZH_COMPARE).map(([t, n]) => h('li', {}, h('b', { lang: langTag(lang) }, t), h('p', {}, n), h('div', { class: 'row' }, list.map(([c, name]) => btn(name, () => { if (!S.hasVoice(c)) toast(`เครื่องนี้ไม่มีเสียง${name} จึงได้ยินเสียงอื่นแทน`); say(t, lang, 0.8, c); }, 'small')))))),
  ];
}
function pairDrill(p, lang) {
  const body = h('div', {});
  const listenGame = () => {
    const pair = p.pairs[Math.floor(Math.random() * p.pairs.length)], ans = pair[Math.floor(Math.random() * 2)];
    const msg = h('p', { 'aria-live': 'polite' }, 'ได้ยินคำไหน');
    const cs = pair.map((w) => h('button', { type: 'button', class: 'choice', lang: langTag(lang), onclick: () => { cs.forEach((c, i) => { c.disabled = true; if (pair[i] === ans) c.classList.add('right'); }); msg.textContent = w === ans ? 'ถูก' : `คำที่พูดคือ ${ans}`; if (w === ans) addXp(1); } }, lang === 'zh' ? `${w} ${C.pinyinOf(w)}` : w));
    body.replaceChildren(msg, h('div', { class: 'choices two' }, cs), h('div', { class: 'row' }, btn('ฟังอีกครั้ง', () => say(ans, lang, 0.8), 'small'), btn('คู่ใหม่', listenGame, 'small'), btn('จบเกม', table, 'small quiet')));
    say(ans, lang, 0.8);
  };
  const table = () => body.replaceChildren(h('ul', { class: 'pairs' }, p.pairs.map((pr) => h('li', {}, pr.map((w) => target(w, lang, 'word'))))), h('div', { class: 'row' }, btn('ทายจากเสียง', listenGame, 'small')), recordCompare(p.pairs[0].join(lang === 'en' ? ', ' : '，'), lang));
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
    clearTimeout(timer); if (!rec) return; const r = rec; rec = null; b.textContent = 'ออกเสียง'; const { hz, url } = await r.stop(); URL.revokeObjectURL(url);
    const c = C.contour(hz);
    if (!c) { msg.textContent = 'จับระดับเสียงไม่ได้ ลองลากเสียงยาวขึ้นและอยู่ใกล้ไมค์'; return; }
    plot(c); const g = C.guessTone(c); if (g === tone) addXp(1);
    msg.textContent = g === tone ? 'รูปเสียงตรงกับเป้าหมาย' : `รูปเสียงของคุณใกล้${X.TONE_INFO[g][0]}มากกว่า ลองอีกครั้งโดยเลียนแบบเส้นสีเหลือง`;
  };
  const b = btn('ออกเสียง', async () => { if (rec) return stop(); try { S.stopSpeaking(); S.abortListening(); rec = await S.capture(); b.textContent = 'หยุด'; msg.textContent = 'พูดพยางค์เดียว ลากเสียงประมาณหนึ่งวินาที'; timer = setTimeout(stop, 2500); } catch (e) { toast(e.message); } }, 'mic');
  cleanup.push(stop);
  setTimeout(paint);
  return h('section', { class: 'tonelab' }, h('h2', {}, 'ห้องฝึกวรรณยุกต์'), h('p', {}, 'กราฟแสดงว่าเสียงคุณขึ้นลงอย่างไรเทียบกับเป้าหมาย เป็นการประมาณจากรูปเส้น เสียงประมวลผลในเครื่องเท่านั้น'),
    h('div', { class: 'row' }, X.TONE_SETS.map((s, i) => btn(s.base, () => { setI = i; paint(); }, 'small'))), keys, info, cv, h('div', { class: 'row' }, b, btn('ฟังต้นฉบับ', () => say(X.TONE_SETS[setI].items[tone - 1], 'zh', 0.7))), msg);
}

// ---------- ฉัน ----------
let installEvent;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; if (location.hash.startsWith('#/me')) render(); });
function mePage() {
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); return [d, prog.days[C.dayKey(d)] ?? 0]; });
  const top = Math.max(30, ...days.map((d) => d[1]));
  const id = set.clientId || config.googleClientId;
  const status = h('p', { class: 'muted', 'aria-live': 'polite' }, Sync.connected() ? 'เชื่อมต่อแล้ว ซิงก์ให้อัตโนมัติขณะเรียน' : 'ยังไม่ได้เชื่อมต่อ ข้อมูลอยู่ในเครื่องนี้เท่านั้น');
  const login = btn(Sync.connected() ? 'ซิงก์ตอนนี้' : 'เข้าสู่ระบบด้วย Google', async () => {
    login.disabled = true; status.textContent = 'กำลังซิงก์…';
    try { if (!Sync.connected()) await Sync.connect(id); await doSync(); toast('ซิงก์แล้ว'); render(); } catch (e) { status.textContent = e.message; login.disabled = false; }
  }, 'main', { disabled: !id });
  const field = (label, el, note) => h('div', { class: 'field' }, h('label', { for: el.id }, label), el, note && h('p', { class: 'muted' }, note));
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => { try { const p = JSON.parse(await file.files[0].text()); if (p.v !== 1) throw new Error(); prog = C.mergeProgress(prog, p); saveProg(); toast('นำเข้าแล้ว'); render(); } catch { toast('ไฟล์นี้ไม่ใช่ไฟล์สำรองของแอป'); } } });
  const known = (l) => Object.entries(prog.cards).filter(([k, c]) => k.startsWith(l) && c.box >= 3).length;
  return [h('h1', {}, 'ฉัน'),
    h('p', {}, `เรียนต่อเนื่อง ${C.streak(prog.days, new Date())} วัน จำได้แม่นแล้ว อังกฤษ ${known('en')} คำ จีน ${known('zh')} คำ`),
    h('div', { class: 'bars', role: 'img', 'aria-label': `แต้ม 14 วันล่าสุด รวม ${days.reduce((a, d) => a + d[1], 0)}` }, days.map(([d, x]) => h('div', { title: `${d.toLocaleDateString('th-TH')}: ${x} แต้ม` }, h('i', { style: `height:${(100 * x) / top}%` }), h('small', {}, String(d.getDate()))))),
    h('h2', {}, 'ติดตั้งบนเครื่อง'), installEvent ? btn('ติดตั้งแอป', async () => { installEvent.prompt(); await installEvent.userChoice; installEvent = null; render(); }, 'main')
      : h('p', {}, matchMedia('(display-mode: standalone)').matches ? 'ติดตั้งแล้ว' : 'Android: เปิดด้วย Chrome แตะเมนูสามจุด แล้วเลือก "เพิ่มลงในหน้าจอหลัก" หรือ "ติดตั้งแอป"'),
    h('h2', {}, 'ซิงก์ข้ามเครื่องด้วย Gmail'), h('p', {}, 'เก็บความคืบหน้าไว้ในพื้นที่ส่วนตัวของแอปใน Google Drive ของคุณเอง แอปมองไม่เห็นไฟล์อื่น'), status, h('div', { class: 'row' }, login, Sync.connected() && btn('ออกจากระบบ', () => { Sync.disconnect(); render(); })),
    h('details', { open: !id }, h('summary', {}, 'ตั้งค่า Google Client ID'), field('Client ID', h('input', { id: 'cid', type: 'text', value: set.clientId, placeholder: config.googleClientId || 'xxxx.apps.googleusercontent.com', onchange: (e) => { set.clientId = e.target.value.trim(); saveSet(); render(); } }), 'ทำครั้งเดียว วิธีสร้างอยู่ใน README บน GitHub'), h('p', { class: 'muted' }, `ใส่ที่อยู่นี้ในช่อง Authorized JavaScript origins: ${location.origin}`)),
    h('h2', {}, 'คู่สนทนา Claude'),
    field('คีย์ Claude API', h('input', { id: 'key', type: 'password', autocomplete: 'off', value: set.apiKey, placeholder: 'sk-ant-…', onchange: (e) => { set.apiKey = e.target.value.trim(); saveSet(); toast(set.apiKey ? 'เก็บคีย์ไว้ในเครื่องนี้แล้ว' : 'ลบคีย์แล้ว'); } }), 'สร้างคีย์ที่ platform.claude.com และตั้งวงเงินไว้ คีย์อยู่ในเครื่องนี้ ไม่ถูกซิงก์หรือใส่ในไฟล์สำรอง อย่าใส่บนเครื่องที่ใช้ร่วมกับคนอื่น'),
    field('โมเดล', h('select', { id: 'model', onchange: (e) => { set.model = e.target.value; saveSet(); } }, AI.MODELS.map(([m, n]) => h('option', { value: m, selected: m === set.model }, n)))),
    h('h2', {}, 'การแสดงผล'), h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: set.pinyin, onchange: (e) => { set.pinyin = e.target.checked; saveSet(); } }), 'แสดงพินอินเหนือตัวจีน'),
    h('h2', {}, 'ข้อมูลของฉัน'), h('div', { class: 'row' },
      btn('สำรองเป็นไฟล์', () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(prog)], { type: 'application/json' })), download: `songsiang-${C.dayKey(new Date())}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }), btn('นำเข้าไฟล์', () => file.click()), file,
      btn('ลบข้อมูลทั้งหมด', async () => {
        if (!confirm(`ลบความคืบหน้า งานเขียน คีย์ และการตั้งค่าในเครื่องนี้${Sync.connected() ? ' รวมถึงสำเนาใน Google Drive' : ''} กู้คืนไม่ได้`)) return;
        try { clearTimeout(syncTimer); if (Sync.connected()) await Sync.eraseCloud(); } catch (e) { return toast(e.message); }
        Object.keys(localStorage).filter((k) => k.startsWith('songsiang.')).forEach((k) => localStorage.removeItem(k)); location.hash = ''; location.reload();
      }, 'danger')),
    h('p', { class: 'muted' }, 'การตรวจพูดใช้ระบบฟังเสียงของเบราว์เซอร์ ซึ่ง Chrome และ Edge อาจส่งเสียงไปประมวลผลที่ Google หรือ Microsoft ส่วนการอัดเทียบและกราฟวรรณยุกต์ทำในเครื่องทั้งหมด')];
}

// ---------- เริ่ม ----------
render();
fetch('config.json').then((r) => r.json()).then((c) => { config = c; if (location.hash.startsWith('#/me')) render(); }).catch(() => {});
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js');
