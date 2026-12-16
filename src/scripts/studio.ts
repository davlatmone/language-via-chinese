// Рисование открытки урока на canvas. Шрифты с хангылем и иероглифами подгружаются до отрисовки.
import { streak } from './progress';

type W = { ko: string; rom: string; hz: string; mean: string };
type Data = { words: W[]; lessonId: string; nWords: number; title: string; url: string; t: Record<string, string> };

const STYLES: Record<string, { bg: [string, string]; ink: string; sub: string; glass: string; word: string; blob: string }> = {
  coral: { bg: ['#ff7a63', '#ffa24d'], ink: '#ffffff', sub: 'rgba(255,255,255,.86)', glass: 'rgba(255,255,255,.2)', word: '#ffffff', blob: 'rgba(255,255,255,.14)' },
  ocean: { bg: ['#2f7fd8', '#1fb3a1'], ink: '#ffffff', sub: 'rgba(255,255,255,.86)', glass: 'rgba(255,255,255,.18)', word: '#ffffff', blob: 'rgba(255,255,255,.12)' },
  berry: { bg: ['#7a5cf0', '#ff5fa2'], ink: '#ffffff', sub: 'rgba(255,255,255,.86)', glass: 'rgba(255,255,255,.18)', word: '#ffffff', blob: 'rgba(255,255,255,.12)' },
  night: { bg: ['#141a2b', '#262b52'], ink: '#edf0f7', sub: 'rgba(237,240,247,.7)', glass: 'rgba(255,255,255,.08)', word: '#5fd8c8', blob: 'rgba(95,216,200,.10)' },
};
const KO = '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const TC = '"Noto Serif TC", "PMingLiU", serif';
const UI = '"Noto Sans", system-ui, sans-serif';
const HD = '"Unbounded", "Noto Sans", sans-serif';

const fontsReady = (d: Data) => {
  const all = d.words.map((w) => w.ko).join('') + 'UniLing';
  const hz = d.words.map((w) => w.hz).join('') + '語';
  return Promise.all([
    document.fonts.load(`900 100px "Noto Sans KR"`, all),
    document.fonts.load(`700 100px "Noto Sans KR"`, all),
    document.fonts.load(`600 100px "Noto Serif TC"`, hz),
    document.fonts.load(`800 100px "Unbounded"`, 'UniLing0123456789'),
    document.fonts.load(`600 100px "Noto Sans"`, d.title + d.t.words + d.t.streak + d.t.slogan),
  ]).catch(() => {});
};

const rr = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const fit = (c: CanvasRenderingContext2D, text: string, font: (s: number) => string, max: number, start: number) => {
  let s = start; c.font = font(s); while (c.measureText(text).width > max && s > 20) { s -= 6; c.font = font(s); } return s;
};

function logo(c: CanvasRenderingContext2D, x: number, y: number, k: number, ink: string) {
  c.save(); c.translate(x, y); c.scale(k, k);
  c.fillStyle = '#2bb3a3';
  c.fill(new Path2D('M14 6h36a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H30l-12 9v-9h-4A10 10 0 0 1 4 40V16A10 10 0 0 1 14 6z'));
  c.fillStyle = '#fff'; c.font = `600 28px ${TC}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText('語', 32, 39);
  c.restore();
  c.fillStyle = ink; c.font = `800 ${46 * k / 1.4}px ${HD}`; c.textAlign = 'left'; c.textBaseline = 'middle';
  c.fillText('UniLing', x + 72 * k, y + 32 * k);
}

export function drawCard(cv: HTMLCanvasElement, d: Data, w: W, style: string, story: boolean) {
  const W = 1080, H = story ? 1920 : 1350; cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!; const S = STYLES[style] || STYLES.coral;
  const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, S.bg[0]); g.addColorStop(1, S.bg[1]);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = S.blob;
  c.beginPath(); c.arc(W - 120, 160, 300, 0, 7); c.fill();
  c.beginPath(); c.arc(80, H - 200, 260, 0, 7); c.fill();
  // огромный иероглиф на фоне
  c.save(); c.globalAlpha = .09; c.fillStyle = '#fff'; c.font = `600 ${story ? 760 : 620}px ${TC}`; c.textAlign = 'right'; c.textBaseline = 'alphabetic';
  c.fillText(w.hz[0] || '語', W + 60, H * (story ? .62 : .66)); c.restore();

  const top = story ? 150 : 90;
  logo(c, 80, top, 1.4, S.ink);
  // подпись урока
  c.fillStyle = S.sub; c.font = `700 34px ${UI}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillText(d.title.toUpperCase(), 84, top + (story ? 230 : 190));

  // слово
  const cy = story ? 820 : 640;
  const ws = fit(c, w.ko, (s) => `900 ${s}px ${KO}`, W - 170, story ? 330 : 300);
  c.fillStyle = S.word; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.shadowColor = 'rgba(0,0,0,.15)'; c.shadowOffsetY = 8; c.shadowBlur = 0;
  c.fillText(w.ko, 80, cy); c.shadowColor = 'transparent';
  c.fillStyle = S.ink; c.font = `600 76px ${TC}`; const hzW = c.measureText(w.hz).width;
  c.fillText(w.hz, 84, cy + 30 + 90);
  c.fillStyle = S.sub; c.font = `600 44px ${UI}`;
  c.fillText(`${w.rom} · ${w.mean}`, 84 + (hzW ? hzW + 30 : 0), cy + 30 + 84);
  void ws;

  // плашки со статистикой
  const by = story ? 1320 : 890, bh = 190, bw = (W - 160 - 30) / 2;
  const stat = (x: number, n: string, label: string) => {
    c.fillStyle = S.glass; rr(c, x, by, bw, bh, 36); c.fill();
    c.fillStyle = S.ink; c.font = `800 92px ${HD}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(n, x + 40, by + 110);
    c.fillStyle = S.sub; c.font = `600 36px ${UI}`; c.fillText(label, x + 40, by + 162);
  };
  stat(80, String(d.nWords), d.t.words);
  stat(80 + bw + 30, '🔥 ' + Math.max(1, streak()), d.t.streak);

  // низ: призыв и ссылка
  const fy = H - (story ? 200 : 110);
  c.fillStyle = S.ink; c.font = `700 40px ${UI}`; c.textAlign = 'left'; c.fillText(d.t.learn, 84, fy - 56);
  c.fillStyle = S.sub; c.font = `600 34px ${UI}`;
  c.fillText(location.host + d.url, 84, fy);
}

export function initStudios() {
  document.querySelectorAll<HTMLElement>('.studio').forEach(async (box) => {
    const d: Data = JSON.parse(box.dataset.studio || '{}');
    const cv = box.querySelector('canvas')!;
    const msg = box.querySelector<HTMLElement>('.st-msg')!;
    let wi = Math.min(1, d.words.length - 1), style = 'coral', story = false;
    const pageUrl = () => { const u = new URL(d.url, location.origin); u.searchParams.set('utm_source', 'card'); return u.href; };
    const draw = () => { drawCard(cv, d, d.words[wi], style, story); box.classList.toggle('story', story); };
    const say = (m: string) => { msg.textContent = m; msg.classList.add('on'); setTimeout(() => msg.classList.remove('on'), 3500); };
    const blob = () => new Promise<Blob>((res) => cv.toBlob((b) => res(b!), 'image/png'));
    const fname = () => `uniling-${d.lessonId}-${d.words[wi].rom}${story ? '-story' : ''}.png`;
    const download = async () => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(await blob()); a.download = fname();
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); say(d.t.saved);
    };
    const links = () => {
      const url = pageUrl(), text = d.t.text;
      box.querySelector<HTMLAnchorElement>('[data-a=tg]')!.href = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
      box.querySelector<HTMLAnchorElement>('[data-a=wa]')!.href = `https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}`;
    };
    // Web Share с файлом: проверяем заранее на пробном файле
    const probe = new File([new Blob(['x'], { type: 'image/png' })], 'x.png', { type: 'image/png' });
    const canFile = !!(navigator.canShare && navigator.canShare({ files: [probe] }));
    const main = box.querySelector<HTMLButtonElement>('[data-a=send]')!;
    // на компьютере без отправки файлов основная кнопка скачивает картинку
    if (!canFile) { main.querySelector('span')!.textContent = main.dataset.dl || ''; main.querySelector('svg')!.outerHTML = box.querySelector('[data-a=dl] svg')!.outerHTML; main.dataset.mode = 'dl'; box.querySelector<HTMLElement>('[data-a=dl]')!.hidden = true; }
    main.addEventListener('click', async () => {
      if (main.dataset.mode === 'dl') return download();
      const file = new File([await blob()], fname(), { type: 'image/png' });
      try { await navigator.share({ files: [file], text: d.t.text + ' ' + pageUrl() }); } catch (e) { if ((e as Error).name !== 'AbortError') download(); }
    });
    box.querySelector('[data-a=dl]')!.addEventListener('click', download);
    box.querySelectorAll<HTMLButtonElement>('[data-w]').forEach((b) => b.addEventListener('click', () => { wi = +b.dataset.w!; box.querySelectorAll('[data-w]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
    box.querySelectorAll<HTMLButtonElement>('[data-s]').forEach((b) => b.addEventListener('click', () => { style = b.dataset.s!; box.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
    box.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((b) => b.addEventListener('click', () => { story = b.dataset.f === 'story'; box.querySelectorAll('[data-f]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
    links();
    draw();
    await fontsReady(d);
    draw();
    window.addEventListener('lvc:progress', draw);
  });
}
