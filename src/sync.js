// เก็บความคืบหน้าในโฟลเดอร์ลับของแอป (appDataFolder) ใน Google Drive ของผู้ใช้เอง ไม่มีเซิร์ฟเวอร์ของเรา
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const FILE = 'progress.json';
let token = null, expires = 0;

export const connected = () => !!token && Date.now() < expires;

const loadGis = () => new Promise((ok, no) => {
  if (window.google?.accounts) return ok();
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client';
  s.onload = ok; s.onerror = () => no(new Error('ติดต่อ Google ไม่ได้ เช็กอินเทอร์เน็ตแล้วลองใหม่นะ'));
  document.head.append(s);
});

export async function connect(clientId) {
  await loadGis();
  await new Promise((ok, no) => {
    window.google.accounts.oauth2.initTokenClient({
      client_id: clientId, scope: SCOPE,
      callback: (r) => {
        if (r.error) return no(new Error(`Google ไม่อนุญาต: ${r.error}`));
        if (!window.google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return no(new Error('ช่วยติ๊กอนุญาตให้เก็บข้อมูลใน Drive ด้วยนะ ไม่อย่างนั้นจะซิงก์ไม่ได้'));
        token = r.access_token; expires = Date.now() + (r.expires_in - 60) * 1000; ok();
      },
      error_callback: (e) => no(new Error(e.type === 'popup_closed' ? 'หน้าต่าง Google ปิดไปก่อน ลองกดเข้าสู่ระบบอีกทีนะ' : 'เปิดหน้าต่าง Google ไม่ได้ อนุญาตป๊อปอัปแล้วลองใหม่นะ')),
    }).requestAccessToken({ prompt: '' });
  });
}

async function api(url, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { ...opt.headers, Authorization: `Bearer ${token}` } });
  if (r.status === 401) { token = null; throw new Error('หมดเวลาเข้าสู่ระบบแล้ว กดเข้าสู่ระบบอีกทีนะ'); }
  if (!r.ok) throw new Error(`Google Drive มีปัญหา (${r.status}) อีกสักพักค่อยลองใหม่นะ`);
  return r;
}
const find = async () => (await (await api(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id)&orderBy=createdTime&q=${encodeURIComponent(`name='${FILE}'`)}`)).json()).files[0]?.id;

/** ดึงของบนคลาวด์มารวมกับในเครื่องแล้วเขียนกลับ */
export async function syncNow(getLocal, merge, apply) {
  let id = await find();
  const remote = id ? await (await api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`)).json() : null;
  const merged = merge(getLocal(), remote);
  apply(merged);
  if (!id) id = (await (await api('https://www.googleapis.com/drive/v3/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FILE, parents: ['appDataFolder'] }) })).json()).id;
  await api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(merged) });
}
export async function eraseCloud() { const id = await find(); if (id) await api(`https://www.googleapis.com/drive/v3/files/${id}`, { method: 'DELETE' }); }
export function disconnect() { token = null; expires = 0; }
