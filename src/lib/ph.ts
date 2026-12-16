import type { Lang } from './i18n';

/**
 * Пометки-заготовки в шаблонах фраз: в данных пишем {place}, на странице
 * показываем «[место]» на языке интерфейса. Так шаблон понятен без «○○».
 */
const LABELS: Record<string, Record<Lang, string>> = {
  name: { ru: 'имя', en: 'name', zh: '名字', uz: 'ism', tg: 'ном' },
  country: { ru: 'страна', en: 'country', zh: '国家', uz: 'mamlakat', tg: 'кишвар' },
  job: { ru: 'профессия', en: 'job', zh: '职业', uz: 'kasb', tg: 'касб' },
  family: { ru: 'член семьи', en: 'family member', zh: '家人', uz: 'oila aʼzosi', tg: 'аъзои оила' },
  thing: { ru: 'предмет', en: 'thing', zh: '东西', uz: 'narsa', tg: 'чиз' },
  num: { ru: 'число', en: 'number', zh: '数字', uz: 'son', tg: 'рақам' },
  place: { ru: 'место', en: 'place', zh: '地点', uz: 'joy', tg: 'ҷой' },
  action: { ru: 'действие', en: 'action', zh: '动作', uz: 'harakat', tg: 'амал' },
  food: { ru: 'еда', en: 'food', zh: '食物', uz: 'taom', tg: 'хӯрок' },
  person: { ru: 'человек', en: 'person', zh: '人', uz: 'kishi', tg: 'шахс' },
  transport: { ru: 'транспорт', en: 'transport', zh: '交通工具', uz: 'transport', tg: 'нақлиёт' },
  day: { ru: 'день недели', en: 'day', zh: '星期几', uz: 'hafta kuni', tg: 'рӯзи ҳафта' },
  body: { ru: 'часть тела', en: 'body part', zh: '身体部位', uz: 'tana aʼzosi', tg: 'узви бадан' },
  hobby: { ru: 'хобби', en: 'hobby', zh: '爱好', uz: 'qiziqish', tg: 'шавқ' },
};

const RE = new RegExp(`\\{(${Object.keys(LABELS).join('|')})\\}`, 'g');

/** Заменяет {place} и т. п. на «[место]» для языка l. */
export const ph = (s: string, l: Lang): string =>
  typeof s === 'string' && s.includes('{') ? s.replace(RE, (_, k) => `[${LABELS[k][l] ?? LABELS[k].en}]`) : s;
