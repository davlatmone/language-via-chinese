// Бесплатный файл: слова урока 1 для импорта в Anki (генерируется при сборке).
import type { APIRoute } from 'astro';
import { lessonBySlug } from '../../lib/data';

export const GET: APIRoute = () => {
  const l = lessonBySlug('lesson-1')!;
  const q = (s = '') => `"${String(s).replace(/"/g, '""')}"`;
  const rows = [
    ['#separator:semicolon'],
    ['#html:false'],
    ['#columns:Korean;Romanization;Traditional;Simplified;Pinyin;Russian;English;Chinese'],
    ...l.words.map((w: any) => [w.ko, w.rom, w.trad || '', w.simp || '', w.pinyin || '', w.meaning?.ru || '', w.meaning?.en || '', w.meaning?.zh || ''].map(q)),
  ];
  return new Response(rows.map((r) => r.join(';')).join('\n') + '\n', {
    headers: { 'Content-Type': 'text/csv; charset=utf-8' },
  });
};
