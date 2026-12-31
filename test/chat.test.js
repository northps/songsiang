import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as c from '../src/core.js';

const load = (l) => c.parseChat(readFileSync(new URL(`../src/content/chat-${l}.txt`, import.meta.url), 'utf8'));
const chats = { en: load('en'), zh: load('zh'), ja: load('ja'), de: load('de') };
const at = (l, topic, i) => Object.assign(c.chatStart(chats[l], topic), { i });

for (const [lang, chat] of Object.entries(chats)) test(`คุยฟรี ${lang}: ครบ และทุกคำใบ้คุยต่อได้ตรงเรื่อง`, () => {
  assert.deepEqual(Object.keys(chat.topics), ['me', 'food', 'free', 'travel', 'work', 'feel']);
  assert.equal(chat.any.r.length, 5);
  for (const [topic, qs] of Object.entries(chat.topics)) {
    assert.equal(qs.length, 4, topic);
    qs.forEach((q, i) => {
      assert.ok(q.h.length >= 2 && q.b.length && q.m, q.q.t);
      for (const x of [q.q, q.m, ...q.h, ...q.b]) assert.ok(x.t && /[ก-๙]/.test(x.th), JSON.stringify(x));
      for (const hint of q.h) {
        const st = at(lang, topic, i), r = c.chatTurn(st, hint.t, lang);
        assert.equal(st.i, i + 1, hint.t); assert.ok(!r.t.includes('$'), r.t);
        if (!chat.any.r.every((x) => !r.t.startsWith(x.t))) assert.fail(`ไม่มีคำตอบเฉพาะ: ${topic} ${hint.t}`);
        if (process.env.SHOW) console.log(`${q.q.th} / ${hint.t} => ${r.t}`);
      }
    });
  }
  if (lang === 'ja') for (const x of [...Object.values(chat.topics).flat().flatMap((q) => [q.q, q.m, ...q.h, ...q.b]), ...chat.any.r, ...'ADYME'].map((x) => (typeof x === 'string' ? chat.any[x] : x))) for (const p of c.jaParts(x.t)) assert.ok(!c.isHan(p.c) || p.p, x.t);
});

test('คุยฟรี: ถามกลับ ขอซ้ำ นึกไม่ออก และลา', () => {
  const say = { en: ["I'm from Thailand, and you?", 'Where are you from?', 'Sorry, can you say that again?', "I don't know", 'Bye!'], de: ['Ich komme aus Thailand. Und du?', 'Woher kommst du?', 'Wie bitte?', 'Keine Ahnung', 'Tschüss!'], zh: ['我是泰国人，你呢？', '你是哪里人？', '请再说一遍', '我不知道', '再见！'], ja: ['タイから来ました。あなたは？', 'どこから来ましたか？', 'もう一度お願いします', 'わからないです', 'さようなら'] };
  for (const [l, [both, ask, again, dunno, bye]] of Object.entries(say)) {
    const q = chats[l].topics.me[1];
    let st = at(l, 'me', 1), r = c.chatTurn(st, both, l); assert.equal(st.i, 2, both); assert.ok(r.t.includes(q.m.t) && r.t.includes(q.b[0].t), both);
    st = at(l, 'me', 1); r = c.chatTurn(st, ask, l); assert.equal(st.i, 1, ask); assert.ok(r.t.includes(q.m.t), ask);
    st = at(l, 'me', 1); r = c.chatTurn(st, again, l); assert.equal(st.i, 1, again); assert.ok(r.help && r.t.includes(q.q.t), again);
    st = at(l, 'me', 1); r = c.chatTurn(st, dunno, l); assert.ok(r.help, dunno); assert.equal(st.i, 1); c.chatTurn(st, dunno, l); assert.equal(st.i, 2, dunno);
    assert.ok(c.chatTurn(at(l, 'me', 1), bye, l).end, bye);
  }
});

test('คุยฟรี: ชื่อ คำปฏิเสธ และคำตอบนอกเรื่อง', () => {
  assert.match(c.chatTurn(at('en', 'me', 3), 'People talk too fast', 'en').t, /^Yes, people/);
  assert.match(c.chatTurn(at('en', 'free', 1), "Not often. I'm too busy.", 'en').t, /^Life gets busy/);
  assert.match(c.chatTurn(at('en', 'me', 0), "hi i'm somchai", 'en').t, /Somchai!/);
  assert.match(c.chatTurn(at('ja', 'me', 0), '私はソムチャイです', 'ja').t, /^ソムチャイさん/);
  assert.match(c.chatTurn(at('en', 'food', 1), "No, I don't like it", 'en').t, /More for me/);
  assert.match(c.chatTurn(at('zh', 'food', 1), '我不喜欢', 'zh').t, /没关系/);
  const st = at('en', 'work', 0); assert.ok(c.chatTurn(st, 'zebra', 'en').help); c.chatTurn(st, 'my zebra eats purple clouds', 'en'); assert.equal(st.i, 1);
  for (const l of Object.keys(chats)) for (const t of Object.keys(chats[l].topics)) { const s = c.chatStart(chats[l], t); let n = 0, r; do r = c.chatTurn(s, 'blah blah blah blah', l); while (!r.end && ++n < 9); assert.ok(r.end, l + t); }
});
