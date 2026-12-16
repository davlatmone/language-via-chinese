/**
 * Вход через GitHub по той же схеме, что была у Decap CMS (worker/index.js не менялся):
 * открываем /api/auth во всплывающем окне, окно пишет «authorizing:github», мы отвечаем тем же,
 * и окно присылает «authorization:github:success:{"token":…}» или «…:error:{"message":…}».
 * Сообщения принимаются только с адреса этого же сайта.
 */
import { token } from './github';

export function loginWithPopup(): Promise<string> {
  return new Promise((resolve, reject) => {
    const w = 520, h = 680;
    const left = Math.max(0, (screen.width - w) / 2), top = Math.max(0, (screen.height - h) / 2);
    const popup = window.open('/api/auth?provider=github&scope=repo', 'uniling-login', `width=${w},height=${h},left=${left},top=${top}`);
    if (!popup) { reject(new Error('Браузер заблокировал окно входа. Разрешите всплывающие окна для этого сайта.')); return; }

    let done = false;
    const finish = (fn: () => void) => { if (done) return; done = true; window.removeEventListener('message', onMsg); clearInterval(timer); fn(); };

    function onMsg(e: MessageEvent) {
      if (e.origin !== location.origin || typeof e.data !== 'string') return;
      if (e.data === 'authorizing:github') {
        (e.source as Window | null)?.postMessage('authorizing:github', location.origin);
        return;
      }
      const m = /^authorization:github:(success|error):(.*)$/s.exec(e.data);
      if (!m) return;
      let payload: any = {};
      try { payload = JSON.parse(m[2]); } catch { /* пусто */ }
      if (m[1] === 'success' && payload.token) {
        finish(() => { token.set(payload.token); resolve(payload.token); });
      } else {
        finish(() => reject(new Error(payload.message || 'Не удалось войти.')));
      }
    }
    window.addEventListener('message', onMsg);
    // окно закрыли без входа
    const timer = setInterval(() => { if (popup.closed) setTimeout(() => finish(() => reject(new Error(''))), 600); }, 500);
  });
}

export function logout() { token.clear(); }
