/** Контурные иконки в стиле сайта (currentColor, без брендовых заливок). */
const s = (d: string, size = 18) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICON = {
  share: s('<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5"/>'),
  send: s('<path d="M7 17 17 7M9 7h8v8"/>'),
  tg: s('<path d="M21 4.5 3.5 11.3l5.6 2 2 5.9 3-3.6 4.6 3.4z"/><path d="m9.1 13.3 8-6.1"/>'),
  wa: s('<path d="M4.2 19.8 5.3 16A8.3 8.3 0 1 1 8.2 18.8z"/><path d="M9.2 8.6c.2-.4.5-.5.8-.5l.6 1.4-.6.8a5.4 5.4 0 0 0 2.6 2.5l.8-.6 1.4.6c0 .4-.2.7-.5.9-.6.5-1.6.4-2.8-.3a7.4 7.4 0 0 1-2.5-2.5c-.6-1.1-.4-1.9 0-2.3z"/>', 18),
  dl: s('<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M5 19.5h14"/>'),
  link: s('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
};
