/** Лёгкое конфетти без библиотек: ~70 элементов DOM на 2,5 секунды. Учитывает prefers-reduced-motion. */
const COLORS = ['#2bb3a3', '#ff6b5b', '#ffc93c', '#8b5cf6', '#ff5fa2', '#3b6cf6'];
const GLYPHS = ['한', '語', '學', '★'];

export function confetti(n = 70) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div');
  box.className = 'confetti';
  box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    const glyph = i % 9 === 0;
    if (glyph) p.textContent = GLYPHS[i % GLYPHS.length];
    p.className = glyph ? 'g' : i % 3 ? 'r' : 'c';
    p.style.cssText = `left:${Math.random() * 100}%;--c:${COLORS[i % COLORS.length]};--x:${(Math.random() - 0.5) * 240}px;--rot:${Math.random() * 900 - 450}deg;--dur:${1.6 + Math.random() * 1.2}s;--del:${Math.random() * 0.35}s`;
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3400);
}
