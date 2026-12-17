/** Изучаемые языки. uz и tg — только языки интерфейса и объяснений, их изучать нельзя. */
export type Target = {
  id: 'korean' | 'chinese' | 'japanese' | 'vietnamese';
  /** ключ названия в src/i18n */
  key: string;
  /** крупный знак на карточке */
  glyph: string;
  /** самоназвание языка */
  native: string;
  cc: string;
  cc2: string;
  status: 'ready' | 'soon';
  /** есть ли режим «через китайский» (у готового курса: показать ссылку, у «скоро»: пометку) */
  via: boolean;
  /** режим «через китайский» ещё не готов: под кнопкой пометка «скоро» */
  viaSoon?: boolean;
  /** ключ строки под названием готового курса */
  meta?: string;
  latin?: boolean;
};

export const TARGETS: Target[] = [
  { id: 'korean', key: 'c_ko', glyph: '한', native: '한국어', cc: '#ff6b5b', cc2: '#ff9a3c', status: 'ready', via: true, meta: 'c_ko_p' },
  { id: 'chinese', key: 'c_zh', glyph: '中', native: '中文', cc: '#e8364a', cc2: '#ffb12e', status: 'soon', via: false },
  { id: 'japanese', key: 'c_ja', glyph: 'あ', native: '日本語', cc: '#ff5fa2', cc2: '#a55cf6', status: 'ready', via: true, viaSoon: true, meta: 'c_ja_p' },
  { id: 'vietnamese', key: 'c_vi', glyph: 'Việt', native: 'Tiếng Việt', cc: '#12b5a6', cc2: '#3b8cf6', status: 'soon', via: true, latin: true },
];

/** Примеры для блока «Через китайский»: одно слово «студент» в трёх языках. */
export const VIA_EXAMPLES = [
  { tag: 'KO', hz: '學生', py: 'xuéshēng', word: '학생', rd: 'hakseng', cls: 'ko', cc: '#ff6b5b' },
  { tag: 'JA', hz: '学生', py: 'xuéshēng', word: '学生', rd: 'がくせい · gakusei', cls: 'ja', cc: '#ff5fa2' },
  { tag: 'VI', hz: '學生', py: 'xuéshēng', word: 'học sinh', rd: '', cls: 'vi', cc: '#12b5a6' },
];
