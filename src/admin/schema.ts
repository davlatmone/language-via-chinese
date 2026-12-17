/**
 * Поля редактора урока и «Повторения и теста», разложенные по шагам урока.
 * Поля повторяют JSON-файлы сайта поле в поле,
 * поэтому сохранение не стирает и не переставляет данные. Технических имён на экране нет.
 */

export type FieldType =
  | 'str' | 'txt' | 'int' | 'num' | 'bool' | 'sel' // num: число с дробью (номера блока 0: 0.1…)
  | 'loc' | 'locTxt' // текст на 5 языках, показывается язык из вкладок
  | 'lines'          // список строк, по одной на строке
  | 'list'           // список объектов
  | 'locList'        // список текстов на 5 языках
  | 'obj'            // вложенный объект
  | 'note'           // пояснение без поля
  | 'grid';          // таблица слов (на телефоне — карточки)

export interface Field {
  k: string;            // путь в JSON (через точку), относительно текущего объекта
  t: FieldType;
  label: string;
  hint?: string;
  ko?: boolean;         // корейский шрифт
  zh?: boolean;         // китайский шрифт
  wide?: boolean;       // во всю ширину
  opts?: [string, string][]; // для sel: [значение, подпись]
  of?: Field[];         // для list/obj
  sum?: (item: any) => string; // подпись свёрнутого элемента списка
  open?: boolean;       // элементы списка раскрыты сразу
  add?: string;         // подпись кнопки «+ …»
  blank?: () => any;    // новый элемент списка
  inline?: boolean;     // поля элемента в одну строку
  suggest?: () => string[]; // для str: подсказки при вводе (например загруженные файлы)
}

export interface Step { id: string; title: string; block?: string; fields: Field[] }

const L = ['ru', 'en', 'zh', 'uz', 'tg']; // порядок как в файлах сайта
export const emptyLoc = () => Object.fromEntries(L.map((l) => [l, '']));
const ru = (x: any) => (x && typeof x === 'object' ? x.ru || x.en || '' : x || '');
const strip = (s: string) => String(s || '').replace(/<[^>]+>/g, '');

/* ---------- общие куски ---------- */
const intro = (b: string): Field => ({ k: `blockIntro.${b}`, t: 'locTxt', label: 'Вступление к шагу', hint: 'Короткий абзац под заголовком шага: что делать и зачем.' });
const ownTitle = (b: string): Field => ({ k: `blockTitles.${b}`, t: 'loc', label: 'Своё название шага (необязательно)', hint: 'Если пусто, будет стандартное название.' });

const line: Field[] = [
  { k: 'ko', t: 'str', label: 'По-корейски', ko: true },
  { k: 'rom', t: 'str', label: 'Латиница' },
  { k: 'tr', t: 'loc', label: 'Перевод' },
  { k: 'hanja', t: 'str', label: 'С иероглифами (漢字 в <em>…</em>)', hint: 'Для режима «через китайский». Иероглифы оберните в <em>…</em>.', zh: true },
  { k: 'note', t: 'locTxt', label: 'Заметка (необязательно)' },
];
const lineSum = (x: any) => `${x.ko || '…'}  ·  ${strip(ru(x.tr))}`;
const lineBlank = () => ({ ko: '', rom: '', tr: emptyLoc() });

const dialogue: Field[] = [
  { k: 'dialogue.speakers.M.ko', t: 'str', label: 'Первый герой: имя по-корейски', ko: true },
  { k: 'dialogue.speakers.M.name', t: 'loc', label: 'Первый герой: имя' },
  { k: 'dialogue.speakers.W.ko', t: 'str', label: 'Второй герой: имя по-корейски', ko: true },
  { k: 'dialogue.speakers.W.name', t: 'loc', label: 'Второй герой: имя' },
  {
    k: 'dialogue.lines', t: 'list', label: 'Реплики', add: 'Реплика', open: true,
    of: [{ k: 'speaker', t: 'sel', label: 'Кто говорит', opts: [['M', 'Первый герой'], ['W', 'Второй герой']] }, ...line],
    sum: (x) => `${x.speaker === 'W' ? '②' : '①'} ${x.ko || '…'}`, blank: () => ({ speaker: 'M', ...lineBlank() }),
  },
];
const rest: Field[] = [
  { k: 'rest.title', t: 'loc', label: 'Заголовок' },
  { k: 'rest.headline', t: 'str', label: 'Крупная строка (иероглифы, хангыль)', zh: true },
  { k: 'rest.fact', t: 'locTxt', label: 'Интересный факт' },
];
const quiz: Field[] = [
  { k: 'prompt', t: 'locTxt', label: 'Вопрос' },
  { k: 'options', t: 'lines', label: 'Варианты ответа (каждый с новой строки)', ko: true },
  { k: 'answer', t: 'str', label: 'Правильный ответ (точно как в вариантах)', ko: true },
  { k: 'why', t: 'locTxt', label: 'Пояснение' },
];
const blocksField = (ids: [string, string][]): Field => ({
  k: 'blocks', t: 'list', label: 'Шаги урока: порядок и минуты', add: 'Шаг', inline: true, open: true,
  of: [
    { k: 'id', t: 'sel', label: 'Шаг', opts: ids },
    { k: 'minutes', t: 'int', label: 'Минут' },
    { k: 'optional', t: 'bool', label: 'По желанию' },
  ],
  sum: (x) => `${ids.find((i) => i[0] === x.id)?.[1] || x.id} · ${x.minutes} мин`,
  blank: () => ({ id: ids[0][0], minutes: 5, optional: false }),
});

export const BLOCK_NAMES: Record<string, string> = {
  warm: 'Разминка', words: 'Слова', gram: 'Грамматика', text: 'Текст', rep: 'Повторение', rest: 'Отдых', dlg: 'Диалог', wrap: 'Закрепление',
  map: 'Карта блока', test: 'Итоговый тест', self: 'Самопроверка',
};
const mainFields = (kind: 'lesson' | 'review'): Field[] => [
  { k: 'title', t: 'loc', label: 'Название', hint: kind === 'lesson' ? 'Например: «Урок 7. Погода»' : undefined },
  { k: 'subtitle', t: 'locTxt', label: 'Описание (под названием и в карточке курса)' },
  { k: 'hz', t: 'str', label: 'Иероглифы темы для карточки', zh: true },
  { k: 'track', t: 'sel', label: 'В каких курсах', opts: [['', 'В обоих курсах'], ['learn', 'Только в обычном курсе (без китайского)']], hint: 'Блок 0 «Хангыль и звуки» — только в обычном курсе: в курсе «через китайский» будет своя фонетика.' },
  { k: 'number', t: 'num', label: 'Номер урока', hint: 'Обычно 1, 2, 3… Уроки блока 0 «Хангыль и звуки» — 0.1–0.6, они идут перед уроком 1.' },
  blocksField(Object.entries(BLOCK_NAMES).filter(([id]) => (kind === 'lesson' ? !['map', 'test', 'self'].includes(id) : !['warm', 'rep', 'wrap'].includes(id))) as [string, string][]),
];

/* ---------- слово (карточка на телефоне; на компьютере — таблица grid.ts) ---------- */
const WORD_FIELDS: Field[] = [
  { k: 'ko', t: 'str', label: 'Хангыль', ko: true },
  { k: 'rom', t: 'str', label: 'Латиница' },
  { k: 'meaning', t: 'loc', label: 'Перевод' },
  { k: 'trad', t: 'str', label: 'Иероглифы 繁', zh: true },
  { k: 'simp', t: 'str', label: 'Иероглифы 简', zh: true },
  { k: 'pinyin', t: 'str', label: 'Пиньинь' },
  { k: 'warning', t: 'locTxt', label: '⚠ Ложный друг: чем отличается' },
  { k: 'note', t: 'locTxt', label: 'Заметка' },
  { k: 'suffix', t: 'str', label: 'Окончание (хвост слова)', ko: true },
  { k: 'loan', t: 'bool', label: 'Заимствование (не из иероглифов)' },
];

/* ---------- урок ---------- */
const grammar: Field[] = [
  ownTitle('gram'), intro('gram'),
  {
    k: 'letters', t: 'list', label: 'Буквы по группам (блок 0 «Хангыль»)', add: 'Группа',
    hint: 'Ученик сначала видит 2–3 карточки группы, потом два вопроса только по ним, в конце — карточки «знаю / ещё нет». Если вопросы не заданы, сайт составит их сам из карточек.',
    sum: (x) => (x.items || []).map((i: any) => i.ch).join(' ') || 'Группа',
    blank: () => ({ note: emptyLoc(), items: [], tasks: [] }),
    of: [
      { k: 'note', t: 'locTxt', label: 'Вступление к группе' },
      {
        k: 'items', t: 'list', label: 'Карточки (2–3)', add: 'Карточка', open: true, sum: (x) => `${x.ch || '…'} · ${x.rom || ''}`,
        blank: () => ({ ch: '', rom: '', say: '', hint: emptyLoc(), img: emptyLoc(), ex: '', exRom: '', exTr: emptyLoc() }),
        of: [
          { k: 'ch', t: 'str', label: 'Буква или слово', ko: true },
          { k: 'rom', t: 'str', label: 'Звук латиницей' },
          { k: 'say', t: 'str', label: 'Что озвучить по ▶ (слог, например 아)', ko: true },
          { k: 'hint', t: 'loc', label: 'Подсказка на родном языке (на что похож звук)' },
          { k: 'img', t: 'locTxt', label: 'Образ, чтобы запомнить форму' },
          { k: 'ex', t: 'str', label: 'Пример', ko: true },
          { k: 'exRom', t: 'str', label: 'Пример латиницей' },
          { k: 'exTr', t: 'loc', label: 'Перевод примера' },
        ],
      },
      {
        k: 'tasks', t: 'list', label: 'Два вопроса после группы (необязательно)', add: 'Вопрос', sum: (x) => strip(ru(x.prompt)) || x.answer || '…',
        blank: () => ({ prompt: emptyLoc(), options: [], answer: '', why: emptyLoc() }),
        of: [...quiz.slice(0, 1), { k: 'say', t: 'str', label: 'Озвучить по ▶ (необязательно)', ko: true }, ...quiz.slice(1)],
      },
    ],
  },
  {
    k: 'grammar.sections', t: 'list', label: 'Разделы объяснения', add: 'Раздел', sum: (x) => strip(ru(x.title)) || 'Раздел',
    blank: () => ({ title: emptyLoc(), body: emptyLoc(), rules: [], compare: [] }),
    of: [
      { k: 'title', t: 'loc', label: 'Заголовок' },
      { k: 'body', t: 'locTxt', label: 'Объяснение', hint: 'Можно выделять: <b>жирный</b>.' },
      { k: 'via', t: 'locTxt', label: 'Параллель с китайским (только в режиме «через китайский»)' },
      { k: 'rules', t: 'lines', label: 'Карточки правил в этом разделе (R1, R2… по одной на строке)' },
      { k: 'compare', t: 'lines', label: 'Сравнения с китайским (CMP1…)' },
    ],
  },
  ...['R1', 'R2', 'R3', 'R4', 'R5', 'R6'].map((r): Field => ({
    k: `grammar.rules.${r}`, t: 'list', label: `Карточка правила ${r}`, add: 'Форма', inline: true, open: true,
    of: [
      { k: 'after', t: 'sel', label: 'Когда', opts: [['', '—'], ['consonant', 'после согласной'], ['vowel', 'после гласной']] },
      { k: 'form', t: 'str', label: 'Форма', ko: true },
      { k: 'examples', t: 'str', label: 'Примеры', ko: true },
    ],
    sum: (x) => x.form, blank: () => ({ form: '', examples: '' }),
  })),
  ...['CMP1', 'CMP2', 'CMP3'].map((c): Field => ({
    k: `grammar.compare.${c}`, t: 'obj', label: `Сравнение с китайским ${c}`,
    of: [{ k: 'ko', t: 'str', label: 'По-корейски', ko: true }, { k: 'zh', t: 'str', label: 'По-китайски', zh: true }, { k: 'order', t: 'str', label: 'Порядок слов' }],
  })),
  { k: 'grammar.examples', t: 'list', label: 'Примеры', add: 'Пример', of: line, sum: lineSum, blank: lineBlank },
  {
    k: 'grammar.exercise', t: 'list', label: 'Упражнение «вставьте слово»', add: 'Задание', sum: (x) => x.question || '…',
    blank: () => ({ question: '', options: [], answer: '', why: emptyLoc() }),
    of: [
      { k: 'question', t: 'str', label: 'Предложение с пропуском __', ko: true },
      { k: 'options', t: 'lines', label: 'Варианты (каждый с новой строки)', ko: true },
      { k: 'answer', t: 'str', label: 'Правильный ответ', ko: true },
      { k: 'why', t: 'locTxt', label: 'Пояснение' },
      { k: 'hint', t: 'loc', label: 'Подсказка (необязательно)' },
    ],
  },
];

export const LESSON_STEPS: Step[] = [
  { id: 'main', title: 'Основное', fields: mainFields('lesson') },
  {
    id: 'warm', block: 'warm', title: 'Разминка', fields: [
      ownTitle('warm'), intro('warm'),
      { k: 'review', t: 'list', label: 'Повторение прошлой темы (вопросы)', add: 'Вопрос', of: quiz, sum: (x) => strip(ru(x.prompt)) || x.answer || '…', blank: () => ({ prompt: emptyLoc(), options: [], answer: '', why: emptyLoc() }) },
      {
        k: 'soundRules', t: 'list', label: 'Звуковые правила 漢字 → 한글', add: 'Правило', sum: (x) => x.rule || '…',
        blank: () => ({ rule: '', examples: [] }),
        of: [
          { k: 'rule', t: 'str', label: 'Правило' },
          { k: 'examples', t: 'list', label: 'Примеры', add: 'Пример', inline: true, open: true, sum: (x) => `${x.hanja} → ${x.hangul}`, blank: () => ({ hanja: '', pinyin: '', hangul: '' }),
            of: [{ k: 'hanja', t: 'str', label: '漢字', zh: true }, { k: 'pinyin', t: 'str', label: 'Пиньинь' }, { k: 'hangul', t: 'str', label: '한글', ko: true }] },
        ],
      },
      {
        k: 'soundQuiz', t: 'list', label: 'Тест по звукам', add: 'Вопрос', inline: true, sum: (x) => `${x.hanja} → ${x.answer}`,
        blank: () => ({ hanja: '', pinyin: '', answer: '', options: [] }),
        of: [{ k: 'hanja', t: 'str', label: '漢字', zh: true }, { k: 'pinyin', t: 'str', label: 'Пиньинь' }, { k: 'answer', t: 'str', label: 'Ответ', ko: true }, { k: 'options', t: 'lines', label: 'Варианты', ko: true }],
      },
    ],
  },
  { id: 'words', block: 'words', title: 'Слова', fields: [ownTitle('words'), intro('words'), { k: 'words', t: 'grid', label: 'Слова', of: WORD_FIELDS }] },
  { id: 'gram', block: 'gram', title: 'Грамматика', fields: grammar },
  { id: 'text', block: 'text', title: 'Текст', fields: [ownTitle('text'), intro('text'), { k: 'text', t: 'list', label: 'Строки текста', add: 'Строка', open: true, of: line, sum: lineSum, blank: lineBlank }] },
  { id: 'rep', block: 'rep', title: 'Повторение', fields: [ownTitle('rep'), intro('rep'), { k: '', t: 'note', label: 'Задания повторения сайт собирает сам из слов урока.' }] },
  { id: 'rest', block: 'rest', title: 'Отдых', fields: [ownTitle('rest'), intro('rest'), ...rest] },
  { id: 'dlg', block: 'dlg', title: 'Диалог', fields: [ownTitle('dlg'), intro('dlg'), ...dialogue] },
  {
    id: 'wrap', block: 'wrap', title: 'Закрепление', fields: [
      ownTitle('wrap'), intro('wrap'),
      { k: 'wrap.prompt', t: 'locTxt', label: 'Задание', hint: 'Пометки вроде {name}, {place} сайт покажет как [имя], [место].' },
      { k: 'wrap.summary', t: 'locList', label: 'Что вы теперь умеете', add: 'Пункт' },
    ],
  },
];

/* ---------- повторение и тест ---------- */
export const REVIEW_STEPS: Step[] = [
  { id: 'main', title: 'Основное', fields: mainFields('review') },
  { id: 'map', block: 'map', title: 'Карта блока', fields: [ownTitle('map'), intro('map'), { k: '', t: 'note', label: 'Карту сайт строит сам из уроков блока.' }] },
  { id: 'words', block: 'words', title: 'Слова', fields: [ownTitle('words'), intro('words'), { k: '', t: 'note', label: 'Слова собираются из уроков блока.' }] },
  {
    id: 'gram', block: 'gram', title: 'Грамматика', fields: [
      ownTitle('gram'), intro('gram'),
      { k: 'tableCols.pat', t: 'loc', label: 'Подпись 1-го столбца (необязательно)', hint: 'Если пусто — «Конструкция».' },
      { k: 'tableCols.mean', t: 'loc', label: 'Подпись 2-го столбца (необязательно)', hint: 'Если пусто — «Значение».' },
      { k: 'tableCols.ex', t: 'loc', label: 'Подпись 3-го столбца (необязательно)', hint: 'Если пусто — «Пример».' },
      {
        k: 'grammarTable', t: 'list', label: 'Таблица грамматики', add: 'Строка', sum: (x) => `${x.pattern} · ${strip(ru(x.meaning))}`,
        blank: () => ({ pattern: '', meaning: emptyLoc(), example: '', zh: '', lesson: 1 }),
        of: [{ k: 'pattern', t: 'str', label: 'Конструкция', ko: true }, { k: 'meaning', t: 'loc', label: 'Значение' }, { k: 'example', t: 'str', label: 'Пример', ko: true }, { k: 'zh', t: 'str', label: 'Китайская параллель', zh: true }, { k: 'lesson', t: 'num', label: 'Из урока' }],
      },
    ],
  },
  { id: 'text', block: 'text', title: 'Текст', fields: [ownTitle('text'), intro('text'), { k: 'text', t: 'list', label: 'Строки текста', add: 'Строка', open: true, of: line, sum: lineSum, blank: lineBlank }] },
  { id: 'dlg', block: 'dlg', title: 'Диалог', fields: [ownTitle('dlg'), intro('dlg'), ...dialogue] },
  { id: 'rest', block: 'rest', title: 'Отдых', fields: [ownTitle('rest'), intro('rest'), ...rest] },
  {
    id: 'test', block: 'test', title: 'Итоговый тест', fields: [
      ownTitle('test'), intro('test'),
      {
        k: 'test', t: 'list', label: 'Вопросы', add: 'Вопрос', sum: (x) => `${x.lesson ? `Ур. ${x.lesson} · ` : ''}${strip(ru(x.prompt))}`,
        blank: () => ({ prompt: emptyLoc(), options: [], why: emptyLoc(), lesson: 1 }),
        of: [
          { k: 'prompt', t: 'locTxt', label: 'Вопрос' },
          { k: 'ko', t: 'str', label: 'Корейское слово или фраза в вопросе', ko: true },
          { k: 'options', t: 'lines', label: 'Варианты по-корейски (первый — правильный, сайт перемешает)', ko: true },
          { k: 'optionsL', t: 'locList', label: 'Или варианты переводом (первый — правильный)', add: 'Вариант' },
          { k: 'why', t: 'locTxt', label: 'Пояснение' },
          { k: 'lesson', t: 'num', label: 'Из урока' },
        ],
      },
    ],
  },
  {
    id: 'self', block: 'self', title: 'Самопроверка', fields: [
      ownTitle('self'), intro('self'),
      {
        k: 'selfcheck', t: 'list', label: '«Я могу…»', add: 'Пункт', sum: (x) => strip(ru(x.can)) || '…',
        blank: () => ({ can: emptyLoc(), say: '', ex: '', lesson: 1 }),
        of: [{ k: 'can', t: 'loc', label: 'Я могу…' }, { k: 'say', t: 'str', label: 'Шаблон (пометки {name}, {place}…)', ko: true }, { k: 'ex', t: 'str', label: 'Пример', ko: true }, { k: 'lesson', t: 'num', label: 'Урок' }],
      },
    ],
  },
];

/* ---------- новый урок ---------- */
export function newLesson(number: number, title: string): any {
  const n2 = String(number).padStart(2, '0');
  const t = { ...emptyLoc(), ru: `Урок ${number}. ${title}` };
  return {
    id: `lesson-${n2}`, slug: `lesson-${number}`, number, status: 'draft', hz: '',
    title: t, subtitle: emptyLoc(),
    blocks: [
      { id: 'warm', minutes: 5, optional: false }, { id: 'words', minutes: 10, optional: false },
      { id: 'gram', minutes: 30, optional: true }, { id: 'text', minutes: 15, optional: false },
      { id: 'rep', minutes: 5, optional: false }, { id: 'rest', minutes: 5, optional: false },
      { id: 'dlg', minutes: 15, optional: false }, { id: 'wrap', minutes: 5, optional: false },
    ],
    blockTitles: {}, blockIntro: {},
    review: [], words: [],
    grammar: { sections: [], rules: {}, compare: {}, examples: [], exercise: [] },
    text: [],
    dialogue: {
      speakers: {
        M: { ko: '김민준', name: { ru: 'Минджун', en: 'Minjun', zh: '民俊', uz: 'Minjun', tg: 'Минҷун' } },
        W: { ko: '리웨이', name: { ru: 'Ли Вэй', en: 'Li Wei', zh: '李伟', uz: 'Li Vey', tg: 'Ли Вей' } },
      },
      lines: [],
    },
    rest: { title: emptyLoc(), headline: '', fact: emptyLoc() },
    wrap: { prompt: emptyLoc(), summary: [] },
  };
}
