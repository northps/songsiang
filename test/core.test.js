import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as c from '../src/core.js';
import { CAN_DO } from '../src/content/cando.js';

const load = (l) => c.parseCourse(readFileSync(new URL(`../src/content/${l}.txt`, import.meta.url), 'utf8'), l);
const courses = { en: load('en'), zh: load('zh'), ja: load('ja'), de: load('de') };

for (const [lang, units] of Object.entries(courses)) test(`เนื้อหา ${lang} ครบ`, () => {
  assert.equal(units.length, 18);
  assert.equal(new Set(units.map((u) => u.id)).size, 18);
  for (const u of units) {
    assert.deepEqual([u.words.length, u.sents.length, u.dlg.length], [10, 6, 6], u.id);
    for (const x of [...u.words, ...u.sents, ...u.dlg]) assert.ok(x.t && /[ก-๙]/.test(x.th), `${u.id} ${x.t}`);
    if (lang === 'en' || lang === 'de') for (const w of u.words) assert.ok(w.ipa, w.t);
    assert.ok(u.grammar && u.accent && u.prompt);
    assert.equal(new Set(u.words.map((w) => w.th)).size, 10, `คำแปลซ้ำ ${u.id}`);
  }
});

test('ควิซทุกบทมีคำตอบอยู่ในตัวเลือก', () => {
  for (const u of Object.values(courses).flat()) {
    const q = c.makeQuiz(u);
    assert.ok(q.length >= 10, u.id);
    for (const x of q) {
      if (x.type === 'order') assert.deepEqual([...x.tiles].sort(), x.answer.split(' ').sort());
      else { assert.equal(x.choices.length, 4); assert.ok(x.choices.includes(x.answer)); }
    }
  }
});

test('ให้คะแนนการพูด', () => {
  assert.equal(c.compareSpeech('I usually wake up at six thirty.', 'I usually wake up at 6:30', 'en').score, 100);
  const r = c.compareSpeech('I like rice.', 'I like lice', 'en');
  assert.equal(r.score, 67); assert.deepEqual(r.words.map((w) => w.ok), [true, true, false]);
  assert.equal(c.compareSpeech('他 今年 二十 岁 。', '她今年20岁', 'zh').score, 100);
  assert.equal(c.compareSpeech('现在 八 点 半 。', '现在8:30', 'zh').score, 100);
  assert.ok(c.compareSpeech('我 想 买 茶', '我想卖茶', 'zh').score < 100);
  assert.equal(c.compareSpeech('hello', '', 'en').score, 0);
  assert.equal(c.bestMatch('right', ['light', 'right'], 'en').said, 'right');
});

test('ตรวจพิมพ์', () => {
  assert.ok(c.checkTyped("I'm from Thailand.", 'i’m from thailand', 'en').ok);
  assert.ok(!c.checkTyped("I'm from Thailand.", 'I from Thailand', 'en').ok);
  for (const ok of ['你好', 'ni hao', 'ni3hao3', 'nǐ hǎo', 'Nǐhǎo']) assert.ok(c.checkTyped('你好', ok, 'zh').ok, ok);
  for (const no of ['', 'ni2hao3', 'ní hǎo', 'ni ha', '你号']) assert.ok(!c.checkTyped('你好', no, 'zh').ok, no);
  assert.ok(c.checkTyped('绿', 'lv4', 'zh').ok); assert.ok(c.checkTyped('绿', 'lǜ', 'zh').ok);
  assert.ok(c.checkTyped('妈妈', 'ma1ma', 'zh').ok); assert.ok(c.checkTyped('妈妈', 'ma1ma5', 'zh').ok);
});

test('พินอินที่แก้เอง', () => {
  for (const [h, p] of [['你的中文说得很好', 'shuō de hěn'], ['在大城市', 'dà chéng'], ['我受不了了', 'liǎo le'], ['一步一步', 'yí bù yí bù'], ['在委婉地拒绝', 'wǎn de jù'], ['谢谢你', 'xiè xie nǐ'], ['离这儿远吗', 'zhè r yuǎn']]) assert.ok(c.pinyinOf(h).includes(p), c.pinyinOf(h));
  for (const x of ['bu2shi4', 'bu4shi4', 'bú shì']) assert.ok(c.checkTyped('不是', x, 'zh').ok, x);
});

test('ทบทวนและรวมข้อมูล', () => {
  const a = c.review(undefined, true, 1000);
  assert.equal(a.box, 1); assert.equal(a.due, 1000 + 864e5);
  assert.equal(c.review({ box: 5 }, false, 1).box, 0);
  const p = { ...c.emptyProgress(), done: { x: { quiz: 80 } }, cards: { k: { box: 1, due: 1, at: 5 } }, days: { '2026-01-01': 10 } };
  const q = { ...c.emptyProgress(), done: { x: { quiz: 60, read: 100 } }, cards: { k: { box: 0, due: 9, at: 9 } }, days: { '2026-01-01': 30 } };
  const m = c.mergeProgress(p, q);
  assert.deepEqual(m, c.mergeProgress(q, p));
  assert.deepEqual(m.done.x, { quiz: 80, read: 100 }); assert.equal(m.cards.k.box, 0); assert.equal(m.days['2026-01-01'], 30);
  assert.deepEqual(c.mergeProgress(p, null).done, p.done);
  assert.equal(c.streak({ '2026-12-30': 5, '2026-12-29': 5 }, new Date(2026, 11, 31)), 2);
});

test('แยกคำตอบ AI ระหว่างสตรีม', () => {
  assert.deepEqual(c.splitReply('Hi there!\n[TH]\nสวัสดี\n[FIX]\nลอง...'), { say: 'Hi there!', th: 'สวัสดี', fix: 'ลอง...' });
  assert.equal(c.splitReply('Hi there!\n[T').say, 'Hi there!');
});

const wave = (f, n = 2048, sr = 48000) => { let ph = 0; return Float32Array.from({ length: n }, () => { ph += (2 * Math.PI * f) / sr; return 0.3 * Math.sin(ph) + 0.2 * Math.sin(2 * ph) + 0.1 * Math.sin(3 * ph); }); };
test('จับระดับเสียงและเดาวรรณยุกต์', () => {
  for (const f of [90, 120, 200, 310, 440]) assert.ok(Math.abs(c.pitchOf(wave(f), 48000) - f) < f * 0.02, `${f}: ${c.pitchOf(wave(f), 48000)}`);
  assert.equal(c.pitchOf(new Float32Array(2048), 48000), 0);
  for (const [tone, shape] of Object.entries(c.TONES)) {
    const hz = Array.from({ length: 24 }, (_, i) => { const p = (i / 23) * 4, k = Math.min(3, Math.floor(p)); return 130 * 2 ** (((shape[k] + (shape[k + 1] - shape[k]) * (p - k)) * 2) / 12); });
    assert.equal(c.guessTone(c.contour(hz)), +tone);
  }
  assert.equal(c.contour([0, 0, 200]), null);
});

test('ทุกบทบอกได้ว่าเรียนจบแล้วทำอะไรได้', () => {
  assert.deepEqual(Object.keys(CAN_DO).sort(), Object.values(courses).flat().map((u) => u.id).sort());
});

test('ญี่ปุ่น: คันจิมีคำอ่านครบทุกตัว', () => {
  for (const u of courses.ja) for (const x of [...u.words, ...u.sents, ...u.dlg]) {
    for (const p of c.jaParts(x.t)) assert.ok(!c.isHan(p.c) || p.p, `${u.id} ${x.t}`);
    assert.ok(!/[\[\]]/.test(c.clean(x.t, 'ja')), x.t);
  }
});

test('ญี่ปุ่น: ตรวจพูดและพิมพ์', () => {
  const s = '私[わたし] は 学生[がくせい] です 。';
  for (const ok of ['私は学生です', 'わたしは学生です。', 'わたしはがくせいです']) { assert.equal(c.compareSpeech(s, ok, 'ja').score, 100, ok); assert.ok(c.checkTyped(s, ok, 'ja').ok, ok); }
  for (const ok of ['watashi wa gakusei desu', 'watasi ha gakusei desu', 'Watashiwa gakusei desu.']) assert.ok(c.checkTyped(s, ok, 'ja').ok, ok);
  for (const no of ['', 'watashi wa sensei desu', '私は先生です']) assert.ok(!c.checkTyped(s, no, 'ja').ok, no);
  assert.ok(c.compareSpeech(s, '私は先生です', 'ja').score < 90);
  assert.equal(c.compareSpeech('毎日[まいにち] 七時[しちじ] に 起[お]きます 。', '毎日7時に起きます', 'ja').score, 100);
  assert.equal(c.compareSpeech('水[みず] を 二[ふた]つ ください 。', '水を二つ下さい', 'ja').score, 100);
  assert.equal(c.romajiOf('ちょっと 待[ま]って ください 。'), 'chotto matte kudasai');
  assert.equal(c.romajiOf('こんにちは'), 'konnichiwa'); assert.equal(c.romajiOf('母[はは]'), 'haha');
  assert.ok(c.checkTyped('こんにちは', 'konnichiwa', 'ja').ok); assert.ok(c.checkTyped('切符[きっぷ]', 'kippu', 'ja').ok); assert.ok(!c.checkTyped('切符[きっぷ]', 'kipu', 'ja').ok);
  const long = c.checkTyped('昨日[きのう]', 'kino', 'ja'); assert.ok(long.ok && long.note);
  for (const lang of ['ja', 'de']) for (const u of courses[lang]) for (const x of [...u.words, ...u.sents, ...u.dlg]) { assert.equal(c.compareSpeech(x.t, c.clean(x.t, lang), lang).score, 100, x.t); assert.ok(c.checkTyped(x.t, c.clean(x.t, lang), lang).ok, x.t); }
  for (const u of courses.ja) for (const x of [...u.words, ...u.sents]) if (!/ABC/.test(x.t)) assert.ok(c.checkTyped(x.t, c.romajiOf(x.t), 'ja').ok, x.t);
});

test('เยอรมัน: ตรวจพูดและพิมพ์', () => {
  assert.equal(c.compareSpeech('Ich stehe um sieben Uhr auf.', 'ich stehe um 7:00 Uhr auf', 'de').score, 100);
  assert.equal(c.compareSpeech('Um halb sieben.', 'um halb 7', 'de').score, 100);
  for (const ok of ['Ich möchte schließen', 'ich moechte schliessen']) assert.ok(c.checkTyped('Ich möchte schließen.', ok, 'de').ok, ok);
  const u = c.checkTyped('Das ist schön.', 'Das ist schon', 'de'); assert.ok(!u.ok && u.note);
  const n = c.checkTyped('Mein Name ist Nida.', 'mein name ist nida', 'de'); assert.ok(n.ok && n.note);
  assert.equal(c.stem('der Name', 'de'), 'Name');
});
