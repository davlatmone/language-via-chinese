// Проверка данных уроков: обязательные поля и переводы на ru/en/zh. Запуск: npm run check:data
import fs from 'node:fs';
const dir = 'src/data/korean/lessons';
const FULL = ['ru', 'en', 'zh'];
let errors = 0;
const need = (cond, msg) => { if (!cond) { errors++; console.error('✗ ' + msg); } };
const loc = (o, where) => FULL.forEach((l) => need(o && o[l], `${where}: нет перевода ${l}`));
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
  const L = JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'));
  for (const k of ['id', 'slug', 'number', 'title', 'blocks', 'words']) need(L[k] !== undefined, `${f}: нет поля ${k}`);
  loc(L.title, `${f} title`);
  L.words.forEach((w, i) => { need(w.ko && w.rom, `${f} words[${i}]: нет ko/rom`); loc(w.meaning, `${f} words[${i}] ${w.ko}`); });
  (L.text || []).forEach((x, i) => loc(x.tr, `${f} text[${i}]`));
  (L.dialogue?.lines || []).forEach((x, i) => { need(L.dialogue.speakers[x.speaker], `${f} dialogue[${i}]: неизвестный герой ${x.speaker}`); loc(x.tr, `${f} dialogue[${i}]`); });
  console.log(`${f}: ${L.words.length} слов, ${(L.text || []).length} фраз текста, ${(L.dialogue?.lines || []).length} реплик`);
}
if (errors) { console.error(`Ошибок: ${errors}`); process.exit(1); } else console.log('✓ Данные в порядке');
