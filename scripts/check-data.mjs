// Проверка данных уроков: обязательные поля и переводы на ru/en/zh. Запуск: npm run check:data
import fs from 'node:fs';
// все курсы: src/data/<курс>/course.json + lessons/ + reviews/
const COURSES = fs.readdirSync('src/data').filter((d) => fs.existsSync(`src/data/${d}/course.json`));
const jsonIn = (d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((x) => x.endsWith('.json')) : []);
const FULL = ['ru', 'en', 'zh'];
let errors = 0;
const need = (cond, msg) => { if (!cond) { errors++; console.error('✗ ' + msg); } };
const loc = (o, where) => FULL.forEach((l) => need(o && o[l], `${where}: нет перевода ${l}`));
const managed = [];
for (const C of COURSES) {
const dir = `src/data/${C}/lessons`;
const rdir = `src/data/${C}/reviews`;
managed.push(`src/data/${C}/course.json`, ...jsonIn(dir).map((x) => `${dir}/${x}`), ...jsonIn(rdir).map((x) => `${rdir}/${x}`));
for (const f of jsonIn(dir)) {
  const L = JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'));
  for (const k of ['id', 'slug', 'number', 'title', 'blocks', 'words']) need(L[k] !== undefined, `${f}: нет поля ${k}`);
  loc(L.title, `${f} title`);
  L.words.forEach((w, i) => { need(w.ko && w.rom, `${f} words[${i}]: нет ko/rom`); loc(w.meaning, `${f} words[${i}] ${w.ko}`); });
  (L.text || []).forEach((x, i) => loc(x.tr, `${f} text[${i}]`));
  (L.dialogue?.lines || []).forEach((x, i) => { need(L.dialogue.speakers[x.speaker], `${f} dialogue[${i}]: неизвестный герой ${x.speaker}`); loc(x.tr, `${f} dialogue[${i}]`); });
  (L.review || []).forEach((x, i) => { loc(x.prompt, `${f} review[${i}]`); need(x.options.includes(x.answer), `${f} review[${i}]: ответа нет среди вариантов`); });
  (L.grammar?.exercise || []).forEach((x, i) => { need(x.options.includes(x.answer) && x.question.includes('__'), `${f} exercise[${i}]: ответ/пропуск`); loc(x.why, `${f} exercise[${i}] why`); });
  (L.grammar?.sections || []).forEach((s, i) => { loc(s.title, `${f} grammar[${i}] title`); loc(s.body, `${f} grammar[${i}] body`); (s.rules || []).forEach((k) => need(L.grammar.rules[k], `${f} grammar[${i}]: нет правила ${k}`)); (s.compare || []).forEach((k) => need(L.grammar.compare[k], `${f} grammar[${i}]: нет сравнения ${k}`)); });
  // блок 0: буквы по группам (2–3 карточки), вопросы группы только из показанного, ответ среди вариантов
  (L.letters || []).forEach((g, i) => {
    need(g.items?.length >= 1 && g.items.length <= 3, `${f} letters[${i}]: в группе должно быть 1–3 карточки`);
    (g.items || []).forEach((it, j) => { need(it.ch && it.rom, `${f} letters[${i}].items[${j}]: нет ch/rom`); loc(it.hint, `${f} letters[${i}].items[${j}] hint`); if (it.img) loc(it.img, `${f} letters[${i}].items[${j}] img`); if (it.ex) loc(it.exTr, `${f} letters[${i}].items[${j}] exTr`); });
    (g.tasks || []).forEach((q, j) => { loc(q.prompt, `${f} letters[${i}].tasks[${j}]`); need(q.options.includes(q.answer) && new Set(q.options).size === q.options.length, `${f} letters[${i}].tasks[${j}]: ответ/варианты`); });
  });
  (L.soundQuiz || []).forEach((x, i) => need(x.options.includes(x.answer), `${f} soundQuiz[${i}]: ответа нет среди вариантов`));
  console.log(`${f}: ${L.words.length} слов, ${(L.text || []).length} фраз текста, ${(L.dialogue?.lines || []).length} реплик`);
}
// «Повторение и тест» блоков
for (const f of jsonIn(rdir)) {
  const R = JSON.parse(fs.readFileSync(`${rdir}/${f}`, 'utf8'));
  for (const k of ['id', 'slug', 'number', 'title', 'blocks', 'grammarTable', 'text', 'dialogue', 'test', 'selfcheck']) need(R[k] !== undefined, `${f}: нет поля ${k}`);
  loc(R.title, `${f} title`);
  R.blocks.forEach((b) => { loc(R.blockIntro?.[b.id], `${f} blockIntro.${b.id}`); });
  R.grammarTable.forEach((g, i) => loc(g.meaning, `${f} grammarTable[${i}]`));
  R.text.forEach((x, i) => loc(x.tr, `${f} text[${i}]`));
  R.dialogue.lines.forEach((x, i) => { need(R.dialogue.speakers[x.speaker], `${f} dialogue[${i}]: герой`); loc(x.tr, `${f} dialogue[${i}]`); });
  R.test.forEach((q, i) => { loc(q.prompt, `${f} test[${i}]`); loc(q.why, `${f} test[${i}] why`); const o = q.optionsL || q.options || []; need(!(q.optionsL && q.options), `${f} test[${i}]: и options, и optionsL`); need(o.length >= 2 && new Set(o.map((x) => JSON.stringify(x))).size === o.length, `${f} test[${i}]: варианты`); (q.optionsL || []).forEach((x, j) => loc(x, `${f} test[${i}] optionsL[${j}]`)); });
  R.selfcheck.forEach((c, i) => loc(c.can, `${f} selfcheck[${i}]`));
  console.log(`${f}: тест ${R.test.length} вопросов, текст ${R.text.length}, диалог ${R.dialogue.lines.length}`);
}
}
// формат файлов: ровно как сохраняет админка (JSON, отступ 2 пробела, перевод строки в конце)
managed.push(
  'src/data/materials.json', 'src/data/site.json',
  ...fs.readdirSync('src/i18n').filter((x) => x.endsWith('.json')).map((x) => `src/i18n/${x}`),
);
for (const p of managed) {
  const s = fs.readFileSync(p, 'utf8');
  need(s === JSON.stringify(JSON.parse(s), null, 2) + '\n', `${p}: формат не как у админки (npm run fmt:data)`);
}
// статус уроков: ready (опубликован) или draft (черновик)
for (const p of managed.filter((x) => x.includes('/lessons/') || x.includes('/reviews/'))) {
  const st = JSON.parse(fs.readFileSync(p, 'utf8')).status;
  need(st === 'ready' || st === 'draft', `${p}: status должен быть ready или draft`);
}
if (errors) { console.error(`Ошибок: ${errors}`); process.exit(1); } else console.log('✓ Данные в порядке');
