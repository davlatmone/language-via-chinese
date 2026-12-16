// Приводит JSON-файлы сайта к формату админки Decap CMS (отступ 2 пробела, перевод строки в конце),
// чтобы правки из админки и из редактора давали чистый diff. Запуск: npm run fmt:data
import fs from 'node:fs';
const dirs = ['src/data/korean/lessons', 'src/data/korean/reviews', 'src/i18n'];
const files = ['src/data/korean/course.json', 'src/data/materials.json', 'src/data/site.json',
  ...dirs.filter((d) => fs.existsSync(d)).flatMap((d) => fs.readdirSync(d).filter((x) => x.endsWith('.json')).map((x) => `${d}/${x}`))];
let n = 0;
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  const out = JSON.stringify(JSON.parse(s), null, 2) + '\n';
  if (s !== out) { fs.writeFileSync(f, out); n++; console.log('✎ ' + f); }
}
console.log(`✓ Готово, изменено файлов: ${n}`);
