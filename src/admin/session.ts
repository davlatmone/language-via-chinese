/**
 * Черновик и публикация для набора файлов (переводы — 5 файлов, страница — 5 языков).
 * Та же схема, что у уроков: «Сохранить черновик» → ветка admin/<имя>, «Опубликовать» → один коммит в main.
 * Перед записью сверяется, что файлы на GitHub не менялись с момента открытия.
 */
import { readFile, branchHead, createBranch, deleteBranch, commitFiles, blobSha, gh, GitHubError, MAIN, REPO, DRAFT_PREFIX } from './github';

export interface Snapshot { [path: string]: string | null } // null — файла нет

async function readMaybe(path: string, ref: string): Promise<{ sha: string | null; text: string | null }> {
  try { const f = await readFile(path, ref); return { sha: f.sha, text: f.text }; } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return { sha: null, text: null };
    throw e;
  }
}

export class FileSet {
  branch: string;
  main: Snapshot = {};
  mainSha: Record<string, string | null> = {};
  draft: Snapshot | null = null;
  draftSha: Record<string, string | null> = {};
  draftDate = '';

  /** normalize — привести текст к формату, в котором его пишет админка (чтобы «без правок» = «без отличий») */
  constructor(public name: string, public paths: string[], private normalize: (t: string) => string = (t) => t) { this.branch = DRAFT_PREFIX + name; }

  /** Загрузить main и черновик (если есть). Возвращает то, что открыть в редакторе. */
  async load(): Promise<Snapshot> {
    const [mains, head] = await Promise.all([Promise.all(this.paths.map((p) => readMaybe(p, MAIN))), branchHead(this.branch)]);
    this.paths.forEach((p, i) => { this.main[p] = mains[i].text === null ? null : this.normalize(mains[i].text!); this.mainSha[p] = mains[i].sha; });
    this.draft = null;
    if (head) {
      const [ds, c] = await Promise.all([Promise.all(this.paths.map((p) => readMaybe(p, this.branch))), gh<any>(`/repos/${REPO}/git/commits/${head}`)]);
      const draft: Snapshot = {};
      this.paths.forEach((p, i) => { draft[p] = ds[i].text === null ? null : this.normalize(ds[i].text!); this.draftSha[p] = ds[i].sha; });
      if (this.paths.some((p) => draft[p] !== this.main[p])) { this.draft = draft; this.draftDate = c.committer?.date || ''; }
      else deleteBranch(this.branch).catch(() => {});
    }
    return { ...(this.draft || this.main) };
  }
  base(): Snapshot { return this.draft || this.main; }
  /** Какие файлы отличаются от сохранённой версии */
  diff(cur: Snapshot, against = this.base()): string[] { return this.paths.filter((p) => (cur[p] ?? null) !== (against[p] ?? null)); }

  async saveDraft(cur: Snapshot, message: string) {
    const changed = this.diff(cur);
    if (!changed.length) return false;
    let shas = this.draft ? this.draftSha : this.mainSha;
    if (!(await branchHead(this.branch))) {
      await createBranch(this.branch, (await branchHead(MAIN))!);
      shas = this.mainSha;
    }
    await commitFiles(this.branch, changed.map((p) => ({ path: p, text: cur[p], expect: shas[p] })), message);
    const draft: Snapshot = { ...(this.draft || this.main) };
    for (const p of changed) { draft[p] = cur[p]; this.draftSha[p] = cur[p] === null ? null : await blobSha(cur[p]!); }
    for (const p of this.paths) if (!changed.includes(p)) this.draftSha[p] = shas[p];
    this.draft = draft;
    this.draftDate = new Date().toISOString();
    return true;
  }

  async publish(cur: Snapshot, message: string) {
    const changed = this.diff(cur, this.main);
    if (changed.length) {
      await commitFiles(MAIN, changed.map((p) => ({ path: p, text: cur[p], expect: this.mainSha[p] })), message);
      for (const p of changed) { this.main[p] = cur[p]; this.mainSha[p] = cur[p] === null ? null : await blobSha(cur[p]!); }
    }
    if (this.draft) { await deleteBranch(this.branch); this.draft = null; }
    return changed.length > 0;
  }

  async dropDraft() { await deleteBranch(this.branch); this.draft = null; }
}
