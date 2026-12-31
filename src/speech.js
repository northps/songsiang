import { pitchOf } from './core.js';

const synth = window.speechSynthesis;
let voices = [];
const loadVoices = () => { voices = synth?.getVoices() ?? []; };
loadVoices();
synth?.addEventListener?.('voiceschanged', loadVoices);

const code = (v) => v.lang.replace('_', '-').toLowerCase();
const quality = (v) => (/natural|neural|premium|enhanced/i.test(v.name) ? 2 : 0) + (/google|online/i.test(v.name) ? 1 : 0);
export const voicesFor = (accent) => voices.filter((v) => code(v).startsWith(accent.toLowerCase())).sort((a, b) => quality(b) - quality(a));
const fallback = (accent) => voices.filter((v) => code(v).startsWith(accent.slice(0, 2).toLowerCase())).sort((a, b) => quality(b) - quality(a));
export const canSpeak = () => !!synth;
export const hasVoice = (accent) => !voices.length || voicesFor(accent).length > 0;
export const hasLanguage = (accent) => !voices.length || fallback(accent).length > 0;
export const stopSpeaking = () => synth?.cancel();

export function speak(text, accent, { rate = 1, voiceName } = {}) {
  if (!synth) return Promise.resolve();
  synth.cancel();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    const list = voicesFor(accent);
    u.voice = list.find((v) => v.name === voiceName) ?? list[0] ?? fallback(accent)[0] ?? null;
    u.lang = u.voice?.lang.replace('_', '-') ?? accent;
    u.rate = rate;
    // บางเครื่องไม่ส่งเหตุการณ์จบ จึงมีเวลาสำรองไม่ให้บทสนทนาค้าง
    const guard = setTimeout(resolve, 4000 + (text.length * 350) / rate);
    u.onend = u.onerror = () => { clearTimeout(guard); resolve(); };
    speak.current = u; // กันถูกเก็บกวาดก่อนพูดจบใน Chrome
    synth.speak(u);
  });
}

const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = () => !!Rec;
const REASON = {
  'not-allowed': 'เรายังใช้ไมค์ไม่ได้ แตะรูปแม่กุญแจข้างที่อยู่เว็บ แล้วเปิดไมค์ให้หน่อยนะ',
  'service-not-allowed': 'เบราว์เซอร์นี้ปิดระบบฟังเสียงไว้ ลองเปิดด้วย Chrome หรือ Edge',
  'audio-capture': 'หาไมค์ไม่เจอเลย เช็กหน่อยว่าเสียบอยู่ไหม',
  network: 'ตอนฟังเสียงต้องใช้อินเทอร์เน็ต เช็กสัญญาณแล้วลองใหม่นะ',
  'language-not-supported': 'เบราว์เซอร์นี้ฟังภาษานี้ไม่ได้ ลองเปิดด้วย Chrome',
};
let active;
export const stopListening = () => active?.stop();
export const abortListening = () => active?.abort();

/** ฟังหนึ่งช่วงพูด คืนรายการข้อความที่เป็นไปได้ (ว่าง = ไม่ได้ยิน) */
export function listen(accent, onInterim = () => {}) {
  active?.abort();
  stopSpeaking();
  return new Promise((resolve, reject) => {
    const r = new Rec();
    active = r;
    r.lang = accent; r.interimResults = true; r.maxAlternatives = 5;
    let out = [];
    r.onresult = (e) => {
      const last = e.results[e.results.length - 1];
      onInterim([...e.results].map((x) => x[0].transcript).join(''));
      if (last.isFinal) out = [...last].map((x) => x.transcript);
    };
    r.onerror = (e) => { if (!['no-speech', 'aborted'].includes(e.error)) reject(new Error(REASON[e.error] ?? `ฟังเสียงไม่สำเร็จ ลองอีกทีนะ (${e.error})`)); };
    r.onend = () => { if (active === r) active = null; resolve(out); };
    r.start();
  });
}

/** อัดเสียงพร้อมเก็บระดับเสียง ไฟล์อยู่ในหน่วยความจำเท่านั้น ไม่ถูกส่งออก */
export async function capture(onPitch = () => {}) {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
  } catch (e) {
    throw new Error(e.name === 'NotFoundError' ? REASON['audio-capture'] : REASON['not-allowed']);
  }
  const ctx = new AudioContext();
  const an = ctx.createAnalyser();
  an.fftSize = 2048;
  ctx.createMediaStreamSource(stream).connect(an);
  const buf = new Float32Array(an.fftSize);
  const hz = [];
  const timer = setInterval(() => { an.getFloatTimeDomainData(buf); const p = pitchOf(buf, ctx.sampleRate); hz.push(p); onPitch(p); }, 25);
  const mr = new MediaRecorder(stream);
  const parts = [];
  mr.ondataavailable = (e) => parts.push(e.data);
  mr.start();
  return {
    stop: () => new Promise((resolve) => {
      clearInterval(timer);
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        ctx.close();
        resolve({ url: URL.createObjectURL(new Blob(parts, { type: mr.mimeType })), hz });
      };
      mr.stop();
    }),
  };
}
