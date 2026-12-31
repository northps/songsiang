import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { RADICALS, HIRAGANA, KATAKANA } from './src/sounds.js';
import { clean } from './src/core.js';

rmSync('dist', { recursive: true, force: true });
cpSync('public', 'dist', { recursive: true });
mkdirSync('dist/fonts');
await build({ entryPoints: { app: 'src/main.js' }, bundle: true, minify: true, format: 'esm', target: 'es2022', outdir: 'dist', loader: { '.txt': 'text' }, legalComments: 'linked', logLevel: 'warning' });
writeFileSync('dist/app.css', readFileSync('src/app.css'));
for (const [pkg, weights] of [['mali', [500, 700]], ['mitr', [300, 400, 500]]])
  for (const w of weights) for (const s of ['thai', 'latin']) copyFileSync(`node_modules/@fontsource/${pkg}/files/${pkg}-${s}-${w}-normal.woff2`, `dist/fonts/${pkg}-${s}-${w}-normal.woff2`);

// รวมลำดับเส้นเฉพาะตัวที่ใช้ในบทเรียน เพื่อให้เขียนได้แม้ออฟไลน์
const chars = new Set(RADICALS);
for (const l of readFileSync('src/content/zh.txt', 'utf8').split('\n')) if (l.startsWith('w ')) for (const c of l.slice(2).split('|')[0]) if (/\p{Script=Han}/u.test(c)) chars.add(c);
const strokes = {};
for (const c of chars) { const { strokes: s, medians } = JSON.parse(readFileSync(`node_modules/hanzi-writer-data/${c}.json`, 'utf8')); strokes[c] = { strokes: s, medians }; }
writeFileSync('dist/strokes.json', JSON.stringify(strokes));
copyFileSync('node_modules/hanzi-writer-data/ARPHICPL.TXT', 'dist/ARPHICPL.TXT');
const ja = new Set([...HIRAGANA, ...KATAKANA]);
for (const l of readFileSync('src/content/ja.txt', 'utf8').split('\n')) if (l.startsWith('w ')) for (const c of clean(l.slice(2).split('|')[0], 'ja')) if (/[\p{Script=Han}\u3041-\u30fa]/u.test(c)) ja.add(c);
const jaStrokes = {};
for (const c of ja) { const { strokes: s, medians } = JSON.parse(readFileSync(`node_modules/@k1low/hanzi-writer-data-jp/${c}.json`, 'utf8')); jaStrokes[c] = { strokes: s, medians }; }
writeFileSync('dist/strokes-ja.json', JSON.stringify(jaStrokes));
cpSync('node_modules/@k1low/hanzi-writer-data-jp/licenses', 'dist/licenses-ja', { recursive: true });

const files = readdirSync('dist', { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.replaceAll('\\', '/').replace(/^dist\//, '')).filter((f) => !/LEGAL|ARPHIC|licenses-ja/.test(f)).sort();
const hash = createHash('sha256');
files.forEach((f) => hash.update(readFileSync(`dist/${f}`)));
writeFileSync('dist/sw.js', readFileSync('src/sw.js', 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace("'__FILES__'", JSON.stringify(['./', ...files])));
console.log(`${files.length} ไฟล์, ${chars.size} ตัวอักษรจีน ${ja.size} ตัวอักษรญี่ปุ่น`);
