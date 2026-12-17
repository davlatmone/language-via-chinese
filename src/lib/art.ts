/**
 * Иллюстрации: постоянные герои. Корейский курс — 김민준 (M) и 리웨이 (W),
 * японский — 山田 蓮 / Рэн (R, повар, своя раменная в Осаке) и エミリー / Эмили (E, студентка из Канады).
 * Векторные SVG-строки.
 */
type Who = 'M' | 'W' | 'R' | 'E';
const PERS: Record<Who, { shirt: string; hair: string; hc: string; glasses?: boolean; extra: string; skin?: string; neck?: string; back?: string; face?: string; top?: string; brow?: string; mouth?: string }> = {
  M: {
    shirt: '#1d4ea0',
    hair: 'M-38 -2 Q-42 -48 0 -47 Q40 -48 38 -4 Q32 -28 8 -28 Q-12 -24 -30 -16 Z',
    hc: '#1c1c22',
    extra: '<path d="M-15 50 L0 66 L15 50Z" fill="#fff"/><path d="M-5 62 L5 62 L8 96 L0 106 L-8 96Z" fill="#d8402f"/>',
  },
  W: {
    shirt: '#d8402f',
    hair: 'M-39 6 Q-47 -50 2 -48 Q46 -47 39 6 Q37 -14 28 -22 Q12 -10 -12 -20 Q-28 -14 -39 6Z',
    hc: '#2d2420',
    glasses: true,
    extra: '<path d="M-24 52 Q0 70 24 52" stroke="#a82d21" stroke-width="5" fill="none"/><path d="M-8 60 v28 M8 60 v28" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
  },
  // Рэн: белый поварской китель, синяя повязка тэнугуи
  R: {
    shirt: '#ffffff',
    hair: 'M-37 -6 Q-40 -46 0 -46 Q40 -46 37 -6 Q30 -24 0 -24 Q-30 -24 -37 -6Z',
    hc: '#1c1c22',
    top: '<path d="M-39 -20 Q0 -34 39 -20 L39 -8 Q0 -22 -39 -8Z" fill="#1d3f7a"/><path d="M30 -16 l16 -6 l-4 12z" fill="#1d3f7a"/>',
    extra: '<path d="M-62 130 Q-62 54 0 52 Q62 54 62 130Z" fill="none" stroke="#d9dde6" stroke-width="2"/><path d="M-14 52 L6 130" stroke="#d9dde6" stroke-width="3"/><circle cx="16" cy="78" r="3.5" fill="#1d3f7a"/><circle cx="16" cy="98" r="3.5" fill="#1d3f7a"/><circle cx="30" cy="78" r="3.5" fill="#1d3f7a"/><circle cx="30" cy="98" r="3.5" fill="#1d3f7a"/>',
    mouth: 'M-8 20 Q0 25 8 20',
  },
  // Эмили: рыжий хвост, зелёная толстовка, веснушки
  E: {
    shirt: '#2f9e6e',
    hair: 'M-38 4 Q-44 -50 0 -48 Q42 -48 38 2 Q34 -22 14 -30 Q-8 -18 -30 -22 Q-36 -10 -38 4Z',
    hc: '#c8642e',
    skin: '#f6d0b1',
    neck: '#e9bb98',
    back: '<path d="M30 -30 Q62 -20 52 30 Q48 50 40 58 Q46 20 30 -6Z" fill="#c8642e"/>',
    face: '<g fill="#c8642e" opacity=".55"><circle cx="-20" cy="12" r="1.6"/><circle cx="-15" cy="15" r="1.6"/><circle cx="-24" cy="16" r="1.6"/><circle cx="20" cy="12" r="1.6"/><circle cx="15" cy="15" r="1.6"/><circle cx="24" cy="16" r="1.6"/></g>',
    extra: '<path d="M-30 54 Q0 76 30 54" stroke="#257d57" stroke-width="7" fill="none"/><path d="M-6 64 v30 M6 64 v30" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
    brow: '#a54d20',
    mouth: 'M-10 18 Q0 29 10 18',
  },
};
/** Фон аватара по герою */
const AVBG: Record<Who, string> = { M: '#dfe8fb', W: '#fde3df', R: '#dff3ef', E: '#fde3ee' };

export const person = (id: Who) => {
  const p = PERS[id];
  const skin = p.skin || '#f1c6a2';
  return `<path d="M-62 130 Q-62 54 0 52 Q62 54 62 130Z" fill="${p.shirt}"/>${p.extra}
<rect x="-11" y="28" width="22" height="28" rx="8" fill="${p.neck || '#e2b08c'}"/>${p.back || ''}<ellipse cx="-36" cy="4" rx="7" ry="10" fill="${skin}"/><ellipse cx="36" cy="4" rx="7" ry="10" fill="${skin}"/>
<ellipse cx="0" cy="0" rx="36" ry="41" fill="${skin}"/>${p.face || ''}<path d="${p.hair}" fill="${p.hc}"/>${p.top || ''}
<circle cx="-13" cy="5" r="3.8" fill="#1c1c22"/><circle cx="13" cy="5" r="3.8" fill="#1c1c22"/>
<path d="M-20 -7 h12 M8 -7 h12" stroke="${p.brow || p.hc}" stroke-width="3" stroke-linecap="round"/>
<circle cx="-22" cy="17" r="6" fill="#f08f7f" opacity=".45"/><circle cx="22" cy="17" r="6" fill="#f08f7f" opacity=".45"/>
<path d="${p.mouth || 'M-9 19 Q0 27 9 19'}" stroke="#8a3b2a" stroke-width="3" fill="none" stroke-linecap="round"/>
${p.glasses ? '<g fill="none" stroke="#1c1c22" stroke-width="2.5"><circle cx="-13" cy="5" r="10"/><circle cx="13" cy="5" r="10"/><path d="M-3 5h6"/></g>' : ''}`;
};

export const avatar = (id: Who) =>
  `<svg class="av" viewBox="-60 -62 120 120" aria-hidden="true"><rect x="-60" y="-62" width="120" height="120" fill="${AVBG[id]}"/>${person(id)}</svg>`;

const bubble = (x: number, y: number, w: number, txt: string, tail: number, fill: string, col: string) =>
  `<g transform="translate(${x} ${y})"><rect width="${w}" height="54" rx="18" fill="${fill}"/><path d="M${tail} 52 l14 0 l-10 16z" fill="${fill}"/><text x="${w / 2}" y="36" text-anchor="middle" font-family="Noto Sans KR,sans-serif" font-weight="700" font-size="24" fill="${col}">${txt}</text></g>`;

const tile = (x: number, y: number, h: string, k: string, r: number) =>
  `<g transform="translate(${x} ${y}) rotate(${r})"><rect width="92" height="52" rx="12" fill="#fff" stroke="#e3e6ee"/><text x="22" y="36" text-anchor="middle" font-family="Noto Serif TC,serif" font-size="26" fill="#141a2b">${h}</text><text x="48" y="34" font-size="14" fill="#9aa4bb">→</text><text x="74" y="36" text-anchor="middle" font-family="Noto Sans KR,sans-serif" font-weight="700" font-size="24" fill="#1d4ea0">${k}</text></g>`;

/** Сцена знакомства: Минджун и Ли Вэй. h — высота (300 или 420). */
export const scene = (h: number, label = 'Minjun and Li Wei', tiles = true) => `<svg class="scene" viewBox="0 0 560 ${h}" role="img" aria-label="${label}">
<defs><clipPath id="cp${h}"><rect width="560" height="${h}" rx="22"/></clipPath></defs><g clip-path="url(#cp${h})">
<rect width="560" height="${h}" fill="#e9faf6"/>
<circle class="sunc" cx="452" cy="96" r="70" fill="#ffc93c"/>
<path d="M0 ${h - 150} Q90 ${h - 230} 180 ${h - 170} T360 ${h - 190} T560 ${h - 160} V${h} H0Z" fill="#b6ebe2"/>
<path d="M0 ${h - 110} Q120 ${h - 170} 250 ${h - 120} T560 ${h - 130} V${h} H0Z" fill="#7fd9cb"/>
<g fill="none" stroke="#d8402f" stroke-width="3" opacity=".25"><path d="M30 40 q20 -20 40 0 t40 0"/><path d="M30 60 q20 -20 40 0 t40 0"/></g>
${h >= 400 && tiles ? tile(36, 96, '國', '국', -6) + tile(214, 40, '學', '학', 4) + tile(236, 180, '人', '인', -3) : ''}
<g transform="translate(160 ${h - 130}) scale(1.55)"><g class="bob">${person('M')}</g></g>
<g transform="translate(400 ${h - 128}) scale(1.55)"><g class="bob b2">${person('W')}</g></g>
<g class="bub">${bubble(40, Math.max(16, h - 330), 190, '안녕하세요!', 120, '#1d4ea0', '#fff')}
${bubble(290, Math.max(36, h - 310), 230, '만나서 반가워요', 120, '#ffffff', '#d8402f')}</g>
</g></svg>`;
