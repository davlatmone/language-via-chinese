// Генератор настроек админки Decap CMS: public/admin/decap/config.yml.
// Схема коллекций повторяет структуру JSON-файлов сайта поле в поле, чтобы сохранение
// в админке не стирало и не переставляло данные. Строки интерфейса берутся из src/i18n/ru.json.
//
//   npm run cms:config          — пересобрать config.yml
//   npm run cms:config -- --check — только проверить, что config.yml актуален (для check:data)
import fs from 'node:fs';

const OUT = 'public/admin/decap/config.yml';
const LANGS = ['ru', 'en', 'zh', 'uz', 'tg'];
const LANG_NAMES = { ru: 'Русский', en: 'English', zh: '中文', uz: 'Oʻzbekcha', tg: 'Тоҷикӣ' };

/* ---------- помощники для полей ---------- */
const opt = (f) => ({ ...f, required: false });
const str = (name, label, extra = {}) => opt({ name, label, widget: 'string', ...extra });
const txt = (name, label, extra = {}) => opt({ name, label, widget: 'text', ...extra });
const int = (name, label, extra = {}) => opt({ name, label, widget: 'number', value_type: 'int', ...extra });
const bool = (name, label, extra = {}) => opt({ name, label, widget: 'boolean', ...extra });
const strList = (name, label, extra = {}) => opt({ name, label, widget: 'list', field: { name: 'item', label: 'Значение', widget: 'string' }, ...extra });
/** Текст на 5 языках интерфейса: { ru, en, zh, uz, tg } */
const loc = (name, label, { long = false, ...extra } = {}) => opt({
  name, label, widget: 'object', collapsed: false, ...extra,
  fields: LANGS.map((l) => opt({ name: l, label: LANG_NAMES[l], widget: long ? 'text' : 'string' })),
});
const list = (name, label, fields, extra = {}) => opt({ name, label, widget: 'list', collapsed: true, fields, ...extra });
const obj = (name, label, fields, extra = {}) => opt({ name, label, widget: 'object', collapsed: true, fields, ...extra });

const STATUS = {
  name: 'status', label: 'Статус', widget: 'select', required: true, default: 'draft',
  hint: 'Черновик не показывается на сайте. Чтобы урок появился, выберите «Опубликован».',
  options: [{ label: 'Опубликован', value: 'ready' }, { label: 'Черновик', value: 'draft' }],
};
const BLOCK_IDS = ['warm', 'words', 'gram', 'text', 'rep', 'rest', 'dlg', 'wrap', 'map', 'test', 'self'];
const BLOCK_NAMES = { warm: 'Разминка', words: 'Слова', gram: 'Грамматика', text: 'Текст', rep: 'Повторение', rest: 'Отдых', dlg: 'Диалог', wrap: 'Закрепление', map: 'Карта блока', test: 'Итоговый тест', self: 'Самопроверка' };
const blocks = list('blocks', 'Блоки урока (порядок и минуты)', [
  { name: 'id', label: 'Блок', widget: 'select', options: BLOCK_IDS.map((v) => ({ label: `${BLOCK_NAMES[v]} (${v})`, value: v })) },
  int('minutes', 'Минуты'),
  bool('optional', 'Необязательный (грамматика +30 мин)'),
], { summary: '{{fields.id}} · {{fields.minutes}} мин' });
const blockMap = (name, label, long) => obj(name, label, BLOCK_IDS.map((b) => loc(b, BLOCK_NAMES[b], { long, collapsed: true })));

const word = [
  str('ko', 'Хангыль'), str('rom', 'Латиница'), str('trad', 'Иероглифы 繁'), str('simp', 'Иероглифы 简'), str('pinyin', 'Пиньинь'),
  loc('meaning', 'Перевод'), loc('warning', '⚠ Ложный друг (чем отличается)', { long: true, collapsed: true }),
  loc('note', 'Заметка', { long: true, collapsed: true }), bool('loan', 'Заимствование (не из иероглифов)'), str('suffix', 'Окончание (хвост слова)'),
];
const line = [ // строка текста или диалога
  str('ko', 'Хангыль'), str('rom', 'Латиница'), str('hanja', 'С иероглифами (漢字)'),
  loc('tr', 'Перевод', { long: true }), loc('note', 'Заметка', { long: true, collapsed: true }),
];
const dialogue = obj('dialogue', 'Диалог', [
  obj('speakers', 'Герои', ['M', 'W'].map((k) => obj(k, k === 'M' ? 'Герой M' : 'Герой W', [str('ko', 'Имя по-корейски'), loc('name', 'Имя')]))),
  list('lines', 'Реплики', [{ name: 'speaker', label: 'Кто говорит', widget: 'select', options: ['M', 'W'] }, ...line], { summary: '{{fields.speaker}}: {{fields.ko}}' }),
]);
const rest = obj('rest', 'Отдых', [loc('title', 'Заголовок'), str('headline', 'Крупная строка'), loc('fact', 'Интересный факт', { long: true })]);
const quiz = (extra = []) => [loc('prompt', 'Вопрос', { long: true }), strList('options', 'Варианты'), str('answer', 'Правильный ответ (точно как в вариантах)'), loc('why', 'Пояснение', { long: true }), ...extra];
const RULE_KEYS = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'];
const CMP_KEYS = ['CMP1', 'CMP2', 'CMP3', 'CMP4', 'CMP5', 'CMP6'];
const grammar = obj('grammar', 'Грамматика', [
  list('sections', 'Разделы', [
    loc('title', 'Заголовок'), loc('body', 'Объяснение', { long: true }),
    loc('via', 'Параллель с китайским (только в режиме «через китайский»)', { long: true, collapsed: true }),
    strList('rules', 'Карточки правил (R1, R2…)'), strList('compare', 'Сравнения с китайским (CMP1…)'),
  ], { summary: '{{fields.title.ru}}' }),
  obj('rules', 'Карточки правил', RULE_KEYS.map((k) => list(k, k, [
    { name: 'after', label: 'После', widget: 'select', required: false, options: [{ label: 'после согласной', value: 'consonant' }, { label: 'после гласной', value: 'vowel' }] },
    loc('label', 'Подпись (вместо «после…»)', { collapsed: true }),
    str('form', 'Форма (пометки: {place}, {food}, {name}, {num}…)'), str('examples', 'Примеры'),
  ], { summary: '{{fields.form}}' }))),
  obj('compare', 'Сравнения с китайским', CMP_KEYS.map((k) => obj(k, k, [str('ko', 'Корейский'), str('zh', 'Китайский'), str('order', 'Порядок слов')]))),
  list('examples', 'Примеры', line, { summary: '{{fields.ko}}' }),
  list('exercise', 'Упражнение (вставьте слово)', [
    str('question', 'Предложение с пропуском __'), strList('options', 'Варианты'), str('answer', 'Правильный ответ'),
    loc('why', 'Пояснение', { long: true }), loc('hint', 'Подсказка', { collapsed: true }),
  ], { summary: '{{fields.question}}' }),
]);

/* ---------- урок ---------- */
const lessonFields = [
  { name: 'id', label: 'ID (lesson-07)', widget: 'string', pattern: ['^lesson-\\d{2}$', 'Формат: lesson-07'] },
  { name: 'slug', label: 'Адрес (lesson-7)', widget: 'string', pattern: ['^lesson-\\d+$', 'Формат: lesson-7'] },
  { name: 'number', label: 'Номер урока', widget: 'number', value_type: 'int' },
  STATUS,
  str('hz', 'Иероглифы темы (для карточки)'),
  { ...loc('title', 'Название'), collapsed: false },
  loc('subtitle', 'Описание', { long: true }),
  blocks,
  blockMap('blockTitles', 'Свои названия блоков (если нужно)', false),
  blockMap('blockIntro', 'Вступления к блокам', true),
  list('review', 'Разминка: повторение прошлой темы', quiz(), { summary: '{{fields.answer}}' }),
  list('soundRules', 'Звуковые правила 漢字 → 한글', [str('rule', 'Правило'), list('examples', 'Примеры', [str('hanja', '漢字'), str('pinyin', 'Пиньинь'), str('hangul', '한글')], { summary: '{{fields.hanja}} → {{fields.hangul}}' })], { summary: '{{fields.rule}}' }),
  list('soundQuiz', 'Тест по звукам', [str('hanja', '漢字'), str('pinyin', 'Пиньинь'), str('answer', 'Ответ'), strList('options', 'Варианты')], { summary: '{{fields.hanja}} → {{fields.answer}}' }),
  list('words', 'Слова', word, { summary: '{{fields.ko}} · {{fields.meaning.ru}}' }),
  grammar,
  list('text', 'Текст', line, { summary: '{{fields.ko}}' }),
  dialogue,
  rest,
  obj('wrap', 'Закрепление', [loc('prompt', 'Задание', { long: true }), opt({ name: 'summary', label: 'Что вы теперь умеете', widget: 'list', collapsed: true, field: loc('item', 'Пункт') })]),
];

/* ---------- выжимка блока ---------- */
const reviewFields = [
  { name: 'id', label: 'ID (lesson-06)', widget: 'string' },
  { name: 'slug', label: 'Адрес (lesson-6)', widget: 'string' },
  { name: 'number', label: 'Номер', widget: 'number', value_type: 'int', hint: 'В выжимку попадают уроки с меньшими номерами после прошлой выжимки' },
  STATUS,
  { name: 'kind', label: 'Тип', widget: 'hidden', default: 'review' },
  str('hz', 'Иероглифы темы'),
  { ...loc('title', 'Название'), collapsed: false },
  loc('subtitle', 'Описание', { long: true }),
  blocks,
  blockMap('blockIntro', 'Вступления к блокам', true),
  blockMap('blockTitles', 'Названия блоков', false),
  list('grammarTable', 'Таблица грамматики', [str('pattern', 'Конструкция'), loc('meaning', 'Значение'), str('example', 'Пример'), str('zh', 'Китайская параллель'), int('lesson', 'Урок')], { summary: '{{fields.pattern}}' }),
  list('text', 'Мини-текст', line, { summary: '{{fields.ko}}' }),
  dialogue,
  list('test', 'Итоговый тест', [
    loc('prompt', 'Вопрос', { long: true }), str('ko', 'Корейское слово или фраза в вопросе'),
    strList('options', 'Варианты по-корейски (первый — правильный)'),
    opt({ name: 'optionsL', label: 'Или варианты переводом (первый — правильный)', widget: 'list', collapsed: true, field: loc('item', 'Вариант') }),
    loc('why', 'Пояснение', { long: true }), int('lesson', 'Из урока'),
  ], { summary: '{{fields.lesson}} · {{fields.prompt.ru}}' }),
  list('selfcheck', 'Самопроверка «Я могу…»', [loc('can', 'Я могу…'), str('say', 'Шаблон (пометки {name}, {place}…)'), str('ex', 'Пример'), int('lesson', 'Урок')], { summary: '{{fields.say}}' }),
  rest,
];

/* ---------- строки интерфейса ---------- */
const ru = JSON.parse(fs.readFileSync('src/i18n/ru.json', 'utf8'));
const stringFields = Object.entries(ru).map(([k, v]) => {
  if (typeof v === 'object') {
    return obj(k, `${k} — формы слова «урок» для чисел`, ['zero', 'one', 'two', 'few', 'many', 'other'].map((f) => str(f, f)), { collapsed: false });
  }
  const hint = v.length > 70 ? v.slice(0, 70) + '…' : v;
  return (v.length > 60 || v.includes('\n') ? txt : str)(k, k, { hint: `RU: ${hint}` });
});

/* ---------- сборка ---------- */
const config = {
  backend: { name: 'github', repo: 'davlatmone/language-via-chinese', branch: 'main', auth_endpoint: 'api/auth', commit_messages: { create: 'Админка: создано {{collection}} «{{slug}}»', update: 'Админка: изменено {{collection}} «{{slug}}»', delete: 'Админка: удалено {{collection}} «{{slug}}»', uploadMedia: 'Админка: загружен файл {{path}}', deleteMedia: 'Админка: удалён файл {{path}}' } },
  publish_mode: 'editorial_workflow',
  media_folder: 'public/uploads',
  public_folder: '/uploads',
  locale: 'ru',
  site_url: '/',
  i18n: { structure: 'multiple_folders', locales: LANGS, default_locale: 'ru' },
  collections: [
    {
      name: 'lessons', label: 'Уроки корейского', label_singular: 'урок', folder: 'src/data/korean/lessons', extension: 'json', format: 'json',
      create: true, delete: false, identifier_field: 'id', slug: '{{fields.id}}', summary: '{{fields.number}}. {{fields.title.ru}} ({{fields.status}})', sortable_fields: ['number'], editor: { preview: false },
      description: 'Уроки курса. Новый урок появится на сайте, когда статус «Опубликован» и тема добавлена в «Курс → Темы».',
      fields: lessonFields,
    },
    {
      name: 'reviews', label: 'Выжимки блоков', label_singular: 'выжимка', folder: 'src/data/korean/reviews', extension: 'json', format: 'json',
      create: true, delete: false, identifier_field: 'id', slug: '{{fields.id}}', summary: '{{fields.number}}. {{fields.title.ru}} ({{fields.status}})', editor: { preview: false },
      fields: reviewFields,
    },
    {
      name: 'course', label: 'Курс', editor: { preview: false }, files: [{
        name: 'korean', label: 'Корейский: темы курса', file: 'src/data/korean/course.json', format: 'json',
        fields: [
          { name: 'id', label: 'ID', widget: 'string' }, { name: 'slug', label: 'Адрес', widget: 'string' }, str('color', 'Цвет'),
          str('hz', 'Иероглифы'), str('ko', 'По-корейски'), loc('title', 'Название курса'),
          list('topics', 'Темы', [
            int('number', 'Номер'), str('hz', 'Иероглифы'), str('ko', 'По-корейски'), loc('title', 'Название'),
            str('lesson', 'Адрес урока (lesson-7)'), { name: 'kind', label: 'Тип', widget: 'select', required: false, options: [{ label: 'Выжимка', value: 'review' }] },
            { name: 'status', label: 'Статус', widget: 'select', required: false, options: [{ label: 'Готово', value: 'ready' }, { label: 'Скоро', value: 'soon' }] },
          ], { summary: '{{fields.number}}. {{fields.title.ru}} · {{fields.status}}' }),
        ],
      }],
    },
    {
      name: 'pages', label: 'Страницы', label_singular: 'страница', folder: 'src/content/pages', extension: 'md', format: 'frontmatter',
      create: false, delete: false, i18n: true, identifier_field: 'title', editor: { preview: false },
      fields: [
        { name: 'title', label: 'Заголовок', widget: 'string', i18n: true },
        { name: 'description', label: 'Описание для поиска', widget: 'string', required: false, i18n: true },
        { name: 'body', label: 'Текст', widget: 'markdown', i18n: true },
      ],
    },
    {
      name: 'strings', label: 'Строки интерфейса', editor: { preview: false }, description: 'Все надписи сайта. Имя поля — ключ строки, подсказка — русский текст.',
      files: LANGS.map((l) => ({ name: l, label: `${LANG_NAMES[l]} (${l})`, file: `src/i18n/${l}.json`, format: 'json', fields: '*STRINGS*' })),
    },
    {
      name: 'settings', label: 'Настройки', editor: { preview: false }, files: [
        {
          name: 'materials', label: 'Материалы', file: 'src/data/materials.json', format: 'json',
          fields: [list('items', 'Материалы', [
            { name: 'id', label: 'ID (латиницей, без пробелов)', widget: 'string' },
            { name: 'type', label: 'Тип', widget: 'select', options: [{ label: 'Бесплатно', value: 'free' }, { label: 'Платно', value: 'paid' }] },
            str('course', 'Курс (korean)'), str('format', 'Формат (PDF · A4)'),
            { name: 'file', label: 'Файл (PDF, CSV…)', widget: 'file', required: false, hint: 'Загрузите файл или оставьте пустым' },
            str('page', 'Или страница сайта (materials/…/)'),
            str('price', 'Цена (например 4,99 $)'), str('payUrl', 'Платёжная ссылка (Stripe, Lemon Squeezy…)'),
            loc('title', 'Название'), loc('description', 'Описание', { long: true }),
          ], { summary: '{{fields.title.ru}} · {{fields.type}}' })],
        },
        {
          name: 'site', label: 'Сайт и контакты', file: 'src/data/site.json', format: 'json',
          fields: [
            { name: 'name', label: 'Название сайта', widget: 'string' },
            { name: 'email', label: 'Почта для связи', widget: 'string' },
            str('telegram', 'Telegram (@имя)'), str('instagram', 'Instagram (@имя)'), str('whatsapp', 'WhatsApp (номер с +)'),
            obj('adsense', 'Реклама AdSense', [bool('enabled', 'Включить'), str('client', 'ID клиента (ca-pub-…)')], { collapsed: false }),
          ],
        },
      ],
    },
  ],
};

/* ---------- YAML ---------- */
const needsQuote = (s) => s === '' || /^[\s\-?:,[\]{}#&*!|>'"%@`]|[:#]\s|\s$|^(true|false|null|yes|no|on|off|~|\d[\d.e+-]*)$/i.test(s) || /[\n\t]/.test(s) || s.includes(': ') || s.includes(' #');
const scalar = (v) => (v === '*STRINGS*' ? '*strings' : typeof v === 'string' ? (needsQuote(v) || /[{}[\],\\]/.test(v) ? JSON.stringify(v) : v) : String(v));
const isFlat = (o) => o && typeof o === 'object' && !Array.isArray(o) && Object.values(o).every((v) => typeof v !== 'object' || (Array.isArray(v) && v.every((x) => typeof x !== 'object')));
const flow = (v) => (Array.isArray(v) ? `[${v.map(flow).join(', ')}]` : v && typeof v === 'object' ? `{ ${Object.entries(v).map(([k, x]) => `${k}: ${flow(x)}`).join(', ')} }` : scalar(v));
function yaml(v, ind = 0) {
  const pad = ' '.repeat(ind);
  if (Array.isArray(v)) {
    return v.map((x) => {
      if (x && typeof x === 'object' && !Array.isArray(x)) {
        if (isFlat(x) && flow(x).length < 140) return `${pad}- ${flow(x)}`;
        const body = yaml(x, ind + 2);
        return `${pad}- ${body.slice(ind + 2)}`;
      }
      return `${pad}- ${scalar(x)}`;
    }).join('\n');
  }
  return Object.entries(v).map(([k, x]) => {
    if (x === '*STRINGS*') return `${pad}${k}: *strings`;
    if (Array.isArray(x) && x.every((y) => typeof y !== 'object')) return `${pad}${k}: ${flow(x)}`;
    if (x && typeof x === 'object') {
      if (isFlat(x) && flow(x).length < 120) return `${pad}${k}: ${flow(x)}`;
      if (Array.isArray(x) && x.length === 0) return `${pad}${k}: []`;
      return `${pad}${k}:\n${yaml(x, ind + 2)}`;
    }
    return `${pad}${k}: ${scalar(x)}`;
  }).join('\n');
}

const out = `# Админка Decap CMS. ФАЙЛ СОЗДАН АВТОМАТИЧЕСКИ: правьте scripts/cms-config.mjs и запускайте npm run cms:config.
# Схема полей совпадает с JSON-файлами сайта, поэтому сохранение без правок ничего не меняет (проверка: npm run test:cms).
# Вход через GitHub идёт через /api/auth (worker/index.js), адрес сайта подставляет admin/decap/index.html.

# Поля строк интерфейса (одинаковые для всех языков)
x-strings: &strings
${yaml(stringFields, 2)}

${yaml(config)}
`;

if (process.argv.includes('--check')) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (cur !== out) { console.error(`✗ ${OUT} устарел: запустите npm run cms:config`); process.exit(1); }
  console.log(`✓ ${OUT} актуален`);
} else {
  fs.writeFileSync(OUT, out);
  console.log(`✓ ${OUT}: ${config.collections.length} коллекций, ${stringFields.length} строк интерфейса`);
}
