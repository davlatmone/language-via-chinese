export type Word = { ko: string; rom: string; trad?: string; simp?: string; pinyin?: string; suffix?: string; [k: string]: any };

/** Иероглифы слова: 繁 и 简 (если отличаются) + корейский суффикс. */
export const hzOf = (w: Word) => {
  if (!w.trad) return '';
  const sf = w.suffix ? `<span class="ko" style="font-size:.6em">${w.suffix}</span>` : '';
  if (w.trad === w.simp || !w.simp) return `<span class="tc">${w.trad}</span>${sf}`;
  return `<span class="tc tc-i">${w.trad}</span><span class="sc-i"> <small class="sc">${w.simp}</small></span>${sf}`;
};
