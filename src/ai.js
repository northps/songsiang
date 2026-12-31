import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';

export const MODELS = [
  ['claude-opus-5-6', 'Opus 5.6 ละเอียดที่สุด ($4 / $20 ต่อล้านโทเคน)'],
  ['claude-sonnet-5-6', 'Sonnet 5.6 สมดุล ($2 / $10)'],
  ['claude-haiku-5-5', 'Haiku 5.5 เร็วและถูกที่สุด ($0.10 / $0.50)'],
];
// แอปนี้ไม่มีเซิร์ฟเวอร์: ผู้ใช้ใส่คีย์ของตัวเอง คีย์อยู่ในเครื่องและส่งตรงถึง api.anthropic.com เท่านั้น
const client = (key) => new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
const guard = (model) => (model.includes('haiku') ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });

export function explain(e) {
  if (e instanceof Anthropic.AuthenticationError) return 'คีย์นี้ใช้ไม่ได้ ลองเช็กอีกทีที่หน้า "ของฉัน" นะ';
  if (e instanceof Anthropic.PermissionDeniedError) return 'คีย์นี้ใช้ Claude รุ่นที่เลือกไม่ได้ ลองเปลี่ยนรุ่นที่หน้า "ของฉัน" นะ';
  if (e instanceof Anthropic.RateLimitError) return 'คุยกันถี่ไปนิด พักสักครู่แล้วส่งใหม่นะ';
  if (e instanceof Anthropic.APIConnectionError) return 'ติดต่อ Claude ไม่ได้ เช็กอินเทอร์เน็ตแล้วลองใหม่นะ';
  if (e instanceof Anthropic.BadRequestError) return `Claude ไม่รับคำขอ: ${e.message}`;
  if (e instanceof Anthropic.APIError) return `Claude ขัดข้องชั่วคราว (${e.status}) อีกสักพักค่อยลองใหม่นะ`;
  return e.message;
}

const LANG = { en: 'English', zh: 'Mandarin Chinese (simplified characters)', ja: 'Japanese', de: 'German' };
const ACCENT = { 'en-US': 'American', 'en-GB': 'British', 'en-AU': 'Australian', 'en-IN': 'Indian', 'zh-CN': 'Mainland', 'zh-TW': 'Taiwanese', 'ja-JP': 'Tokyo', 'de-DE': 'German (Germany)', 'de-AT': 'Austrian', 'de-CH': 'Swiss (speaking Standard German)' };
// ให้ญี่ปุ่นมีคำอ่านกำกับแบบเดียวกับบทเรียน
const FURIGANA = 'give the reading of every kanji group in square brackets straight after it, okurigana outside, like 学生[がくせい] and 食[た]べ物[もの]';

export const chatSystem = ({ lang, level, accent, scene }) => `You are a warm, quick-witted native speaker of ${LANG[lang]} from a ${ACCENT[accent]} background, having a real spoken conversation with a Thai learner at level ${level}.

Scene: ${scene}

Your words are read aloud by a speech engine, and the learner's messages come from speech recognition or typing, so ignore missing punctuation and odd capitalisation. Talk the way people actually talk in that variety: contractions, fillers, reactions, opinions and small details of your own. Keep each turn to one to three short sentences, use vocabulary the learner's level can handle with one slightly harder phrase now and then, and usually leave something for them to respond to. Stay in the scene, and don't act like a teacher in the spoken part.

Write every reply in exactly this layout, as plain text without markdown or emoji:
<what you say, in ${LANG[lang]}${lang === 'ja' ? `; ${FURIGANA}` : ''}>
[TH]
<natural Thai translation of what you said>
[FIX]
<in Thai: if the learner's last message had a mistake or sounded unnatural, show how a native would say it in ${LANG[lang]} and why, in one or two sentences>

Leave out [FIX] and what follows when their message was fine.`;

export async function chat({ key, model, system, messages, onText }) {
  const stream = client(key).beta.messages.stream({
    model, max_tokens: 16000, system, messages,
    cache_control: { type: 'ephemeral' },
    output_config: { effort: 'low' },
    ...guard(model),
  });
  let text = '';
  stream.on('text', (d) => { text += d; onText(text); });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error('เรื่องนี้ Claude ขอไม่คุยนะ ลองเปลี่ยนเรื่องดู');
  // เก็บ content ทั้งก้อนกลับเข้าประวัติ เพราะบล็อกความคิดต้องส่งคืนโดยไม่แก้
  return { text, content: msg.content };
}

export function feedback({ key, model, lang, level, prompt, text, onText }) {
  return chat({
    key, model, onText,
    system: `You are a ${LANG[lang]} writing coach for a Thai learner at level ${level}. Reply in Thai, in plain text with no markdown symbols. Cover, in this order and briefly: what works well; the mistakes that matter most, each as original, corrected version and reason; then a full version of their text as an educated native would write it, keeping their ideas and voice.`,
    messages: [{ role: 'user', content: `Task: ${prompt}\n\nLearner's text:\n${text}` }],
  });
}

const pair = z.object({ t: z.string(), th: z.string() });
const Lesson = z.object({
  title: z.string().describe('Short lesson title in Thai'),
  head: z.string().describe('Lesson title in the target language, at most 4 words'),
  words: z.array(z.object({ t: z.string(), ipa: z.string().describe('IPA for English and German; empty string for Chinese and Japanese'), th: z.string() })),
  sents: z.array(pair), dlg: z.array(pair),
  grammar: z.string(), accent: z.string(), prompt: z.string(),
});

export async function makeLesson({ key, model, lang, level, topic, accent }) {
  const msg = await client(key).beta.messages.parse({
    model, max_tokens: 16000,
    output_config: { effort: 'medium', format: betaZodOutputFormat(Lesson) },
    messages: [{ role: 'user', content: `Write one ${LANG[lang]} lesson for a Thai learner at level ${level}, using natural ${ACCENT[accent]} usage. Topic: ${topic}

Include 10 words or set phrases, 6 sentences that reuse those words, and a 6-line two-person dialogue alternating speakers without speaker names. Translations, grammar (the one pattern that matters most here, with examples), accent (a pronunciation or intonation tip aimed at Thai speakers) and prompt (a writing task) are in Thai.${lang === 'zh' ? ' In sents only, put a space between words and around punctuation; write no pinyin anywhere in words, sents or dlg.' : ''}${lang === 'ja' ? ` In words, sents and dlg (not head), ${FURIGANA}. In sents and dlg, put a space between words, particles and punctuation.` : ''}${lang === 'de' ? ' Give nouns in words with their article.' : ''}` }],
    ...guard(model),
  });
  const l = msg.parsed_output;
  if (msg.stop_reason !== 'end_turn' || !l || l.words.length < 4 || !l.sents.length || l.dlg.length < 2) throw new Error('บทเรียนยังมาไม่ครบ ลองกดสร้างอีกทีนะ');
  return l;
}
