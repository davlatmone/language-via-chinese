/**
 * Небольшой клиент GitHub REST API для админки.
 * Все данные сайта лежат в репозитории; админка читает и пишет их от имени вошедшего пользователя.
 */
export const REPO = 'davlatmone/language-via-chinese';
export const MAIN = 'main';
/** Ветки черновиков правок: admin/<путь файла без расширения, / → -> */
export const DRAFT_PREFIX = 'admin/';

const API = 'https://api.github.com';
const TOKEN_KEY = 'uniling_admin_token';

export class GitHubError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export const token = {
  get: (): string => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } },
  set: (v: string) => { try { localStorage.setItem(TOKEN_KEY, v); } catch { /* приватный режим */ } },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* ничего */ } },
};

export async function gh<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const t = token.get();
  if (!t) throw new GitHubError('Нужно войти', 401);
  let r: Response;
  try {
    r = await fetch(path.startsWith('http') ? path : API + path, {
      ...init,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${t}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers || {}),
      },
    });
  } catch {
    throw new GitHubError('Нет связи с GitHub. Проверьте интернет и попробуйте ещё раз.', 0);
  }
  if (r.status === 204) return undefined as T;
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = r.status === 401 ? 'Вход устарел, войдите ещё раз.'
      : r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0' ? 'GitHub временно ограничил запросы. Подождите минуту.'
      : data?.message || `Ошибка GitHub ${r.status}`;
    throw new GitHubError(msg, r.status);
  }
  return data as T;
}

/* ---------- текст в base64 и обратно (UTF-8) ---------- */
export function fromB64(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
export function toB64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/* ---------- чтение ---------- */
export interface GhUser { login: string; name: string | null; avatar_url: string }
export const me = () => gh<GhUser>('/user');

export interface DirEntry { name: string; path: string; sha: string; size: number; type: 'file' | 'dir' }
export async function listDir(path: string, ref = MAIN): Promise<DirEntry[]> {
  try {
    return await gh<DirEntry[]>(`/repos/${REPO}/contents/${encodePath(path)}?ref=${encodeURIComponent(ref)}`);
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return [];
    throw e;
  }
}

export interface RepoFile { path: string; sha: string; text: string }
export async function readFile(path: string, ref = MAIN): Promise<RepoFile> {
  const f = await gh<{ path: string; sha: string; content?: string; encoding?: string; download_url?: string }>(
    `/repos/${REPO}/contents/${encodePath(path)}?ref=${encodeURIComponent(ref)}`,
  );
  // файлы больше 1 МБ приходят без содержимого — берём через blobs
  const text = f.content && f.encoding === 'base64'
    ? fromB64(f.content)
    : fromB64((await gh<{ content: string }>(`/repos/${REPO}/git/blobs/${f.sha}`)).content);
  return { path: f.path, sha: f.sha, text };
}
export async function readJson<T = any>(path: string, ref = MAIN): Promise<RepoFile & { data: T }> {
  const f = await readFile(path, ref);
  return { ...f, data: JSON.parse(f.text) as T };
}

export interface Commit { sha: string; html_url: string; commit: { message: string; author: { name: string; date: string } } }
export const recentCommits = (n = 8) => gh<Commit[]>(`/repos/${REPO}/commits?sha=${MAIN}&per_page=${n}`);

export interface Branch { name: string; commit: { sha: string } }
/** Черновики правок: ветки admin/… */
export async function draftBranches(): Promise<string[]> {
  const out: string[] = [];
  for (let page = 1; page <= 5; page++) {
    const list = await gh<Branch[]>(`/repos/${REPO}/branches?per_page=100&page=${page}`);
    out.push(...list.map((b) => b.name).filter((n) => n.startsWith(DRAFT_PREFIX)));
    if (list.length < 100) break;
  }
  return out;
}
/** Имя ветки черновика для файла: src/data/korean/lessons/lesson-01.json → admin/korean-lessons-lesson-01 */
export function draftBranch(path: string): string {
  const p = path.replace(/^src\/(data|content)\//, '').replace(/\.[a-z]+$/i, '');
  return DRAFT_PREFIX + p.replace(/[^a-zA-Z0-9_-]+/g, '-');
}

function encodePath(p: string) { return p.split('/').map(encodeURIComponent).join('/'); }

/* ---------- запись: коммит одного или нескольких файлов ---------- */
export class ConflictError extends Error {
  constructor(public path: string) { super(`Файл ${path} изменился на GitHub после того, как вы его открыли.`); }
}

/** sha последнего коммита ветки или null, если ветки нет */
export async function branchHead(branch: string): Promise<string | null> {
  try {
    const r = await gh<{ object: { sha: string } }>(`/repos/${REPO}/git/ref/heads/${encodePath(branch)}`);
    return r.object.sha;
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return null;
    throw e;
  }
}
export async function createBranch(branch: string, fromSha: string) {
  await gh(`/repos/${REPO}/git/refs`, { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: fromSha }) });
}
export async function deleteBranch(branch: string) {
  try { await gh(`/repos/${REPO}/git/refs/heads/${encodePath(branch)}`, { method: 'DELETE' }); } catch (e) {
    if (!(e instanceof GitHubError && (e.status === 404 || e.status === 422))) throw e;
  }
}
/** sha файла в ветке (null — файла нет) */
export async function fileSha(path: string, ref: string): Promise<string | null> {
  try {
    const f = await gh<{ sha: string }>(`/repos/${REPO}/contents/${encodePath(path)}?ref=${encodeURIComponent(ref)}`);
    return f.sha;
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return null;
    throw e;
  }
}

export interface FileChange {
  path: string;
  /** новый текст файла; null — удалить файл */
  text: string | null;
  /** вместо text: содержимое двоичного файла (PDF, картинка, аудио) в base64 */
  b64?: string;
  /** sha, который файл имел, когда его открыли (null — файла не было). Если на GitHub другой — ConflictError. */
  expect?: string | null;
}
/**
 * Записывает файлы одним коммитом в ветку. Перед записью сверяет, что файлы на GitHub
 * не изменились с момента открытия (поле expect), иначе ничего не пишет и бросает ConflictError.
 */
export async function commitFiles(branch: string, changes: FileChange[], message: string): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const head = await branchHead(branch);
    if (!head) throw new GitHubError(`Ветка ${branch} не найдена`, 404);
    for (const c of changes) {
      if (c.expect === undefined) continue;
      const now = await fileSha(c.path, head);
      if (now !== c.expect) throw new ConflictError(c.path);
    }
    const commit = await gh<{ tree: { sha: string } }>(`/repos/${REPO}/git/commits/${head}`);
    const blobs: Record<string, string> = {};
    for (const c of changes) {
      if (c.b64 === undefined) continue;
      blobs[c.path] = (await gh<{ sha: string }>(`/repos/${REPO}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: c.b64, encoding: 'base64' }) })).sha;
    }
    const tree = await gh<{ sha: string }>(`/repos/${REPO}/git/trees`, {
      method: 'POST',
      body: JSON.stringify({
        base_tree: commit.tree.sha,
        tree: changes.map((c) => (blobs[c.path]
          ? { path: c.path, mode: '100644', type: 'blob', sha: blobs[c.path] }
          : c.text === null
          ? { path: c.path, mode: '100644', type: 'blob', sha: null }
          : { path: c.path, mode: '100644', type: 'blob', content: c.text })),
      }),
    });
    const created = await gh<{ sha: string }>(`/repos/${REPO}/git/commits`, {
      method: 'POST', body: JSON.stringify({ message, tree: tree.sha, parents: [head] }),
    });
    try {
      await gh(`/repos/${REPO}/git/refs/heads/${encodePath(branch)}`, { method: 'PATCH', body: JSON.stringify({ sha: created.sha, force: false }) });
      return created.sha;
    } catch (e) {
      // ветку успели сдвинуть между чтением и записью — проверяем всё ещё раз
      if (e instanceof GitHubError && e.status === 422 && attempt === 0) continue;
      throw e;
    }
  }
  throw new GitHubError('Не удалось сохранить: ветка всё время меняется. Попробуйте ещё раз.', 409);
}

/** sha файла так, как его считает git (blob), — без запроса к GitHub, который может отдать устаревший ответ */
export async function blobSha(text: string | Uint8Array): Promise<string> {
  const body = typeof text === 'string' ? new TextEncoder().encode(text) : text;
  const head = new TextEncoder().encode(`blob ${body.length}\0`);
  const all = new Uint8Array(head.length + body.length);
  all.set(head); all.set(body, head.length);
  const h = await crypto.subtle.digest('SHA-1', all);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
