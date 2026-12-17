# Language via Chinese

Учебный сайт «языки через китайский». Первый курс: **корейский для тех, кто знает китайский**.
Статический сайт на [Astro](https://astro.build), хостинг на Cloudflare (Workers static assets или Pages).

## Команды

| Команда | Что делает |
|---|---|
| `npm install` | установить зависимости (нужен Node.js 22.12+) |
| `npm run dev` | локальный сервер разработки, http://localhost:4321 |
| `npm run build` | сборка в папку `dist/` |
| `npm run preview` | посмотреть собранный сайт |
| `npm run check:data` | проверить JSON уроков (поля и переводы ru/en/zh) |
| `npm run cf:dev` | собрать и запустить локально через Wrangler, как на Cloudflare |
| `npm run deploy` | собрать и выложить на Cloudflare (`wrangler deploy`) |

## Бренд и адреса

Сайт называется **UniLing** («Один подход. Все языки.»). Логотип: `src/components/Logo.astro`, иконка: `public/favicon.svg`.
Изучаемые языки описаны в `src/lib/targets.ts`. Курс в режиме «через китайский» живёт по адресу `/<язык>/via-chinese/<язык курса>/`,
обычный курс по адресу `/<язык>/learn/<язык курса>/`. Старые адреса `/<язык>/korean/…` перенаправляются в `public/_redirects`.

## Структура

```
src/
  data/
    site.json                 название, почта, Telegram, настройки AdSense
    materials.json            бесплатные и платные материалы
    korean/course.json        список тем курса (готовые и «скоро»)
    korean/lessons/*.json     уроки: слова, грамматика, текст, диалог, упражнения
  content/pages/<язык>/*.md   О проекте, Политика конфиденциальности, Контакты
  i18n/<язык>.json            строки интерфейса (ru, en, zh полные; uz, tg черновые)
  pages/                      маршруты: /, /<язык>/, /<язык>/method/, /<язык>/via-chinese/korean/lesson-1/,
                              /<язык>/learn/korean/lesson-1/ (обычный курс, пока тот же урок) …
  views/                      общие шаблоны курса и урока для обоих режимов
  components/LessonShell.astro общая оболочка всех уроков и выжимок: шапка, шаги, меню «Вид», Назад/Далее
  components/PageHead.astro   общая шапка всех страниц: крошки, бейджи, заголовок, описание
  scripts/shell.ts            шаги урока: один блок на экране, прогресс шагов, таймер шага, клавиши ←/→
  scripts/lesson.ts           интерактив урока: карточки, тесты, пары, озвучка, итог урока
  lib/art.ts                  SVG-иллюстрации героев 김민준 и 리웨이
src/pages/admin/, src/admin/  своя админка /admin/ (вход через GitHub, данные читаются и пишутся через GitHub API)
public/uploads/               файлы, загруженные через админку
worker/index.js               воркер Cloudflare: вход в админку через GitHub (/api/auth, /api/callback)
wrangler.jsonc                настройки Cloudflare Workers
```

### Языки

Адреса `/ru/`, `/en/`, `/zh/`, `/uz/`, `/tg/`. Корень `/` отправляет на язык браузера (или на язык,
выбранный раньше). У каждого языка свой цвет (`src/lib/i18n.ts` и `src/styles/global.css`).
Для uz и tg показывается плашка «черновой перевод»: убрать её можно, сняв `draft: true` в `src/lib/i18n.ts`.

### Как добавить урок

1. Скопируйте `src/data/korean/lessons/lesson-01.json` в `lesson-02.json`, поменяйте `id`, `slug`, `number` и содержимое.
2. В `src/data/korean/course.json` у темы 2 поставьте `"status": "ready"` и `"lesson": "lesson-2"`.
3. `npm run check:data && npm run build`.

Переводы хранятся объектами `{ "ru": …, "en": …, "zh": …, "uz": …, "tg": … }`; если перевода нет, показывается английский.
Прогресс ученика хранится в `localStorage` браузера (ключи `lvc_*`).

## Деплой на Cloudflare

### Вариант 1. Workers (static assets), рекомендуется

```bash
npx wrangler login
npm run deploy
```

В панели Cloudflare можно подключить репозиторий: **Workers & Pages → Create → Import a repository**,
команда сборки `npm run build`, команда деплоя `npx wrangler deploy`. Настройки в `wrangler.jsonc`:
файлы из `./dist`, своя страница 404.

### Вариант 2. Cloudflare Pages

**Workers & Pages → Create → Pages → Connect to Git**, затем:

- Framework preset: Astro
- Build command: `npm run build`
- Build output directory: `dist`
- Переменная окружения `NODE_VERSION` = `22`

### Свой домен

В настройках проекта Cloudflare: **Custom domains → Add**. После этого задайте переменную сборки
`SITE_URL=https://ваш-домен` — появятся canonical и hreflang с полными адресами.

## Аккаунты и синхронизация прогресса (Supabase)

Без входа прогресс хранится в браузере. После входа (ссылка на почту или Google) он объединяется с облачным
и одинаков на всех устройствах. Профиль (имя, страна, родной язык, язык интерфейса) необязателен и сохраняется
только с согласием. На странице `/<язык>/account/` можно очистить профиль или удалить аккаунт со всеми данными.
Пока переменные Supabase не заданы, кнопка «Войти» не показывается, а сайт работает как раньше.

### Тестовый вход по логину и паролю (сейчас)

По умолчанию на странице аккаунта показан только вход «логин и пароль». Логин без «@» превращается в почту
`<логин>@uniling.test`, поэтому `user1` входит как `user1@uniling.test`; обычную почту тоже можно ввести.
Пароли в коде и репозитории не хранятся.

1. Authentication → Sign In / Providers → Email: включено; **Confirm email** выключите (для теста).
2. Authentication → Users → Add user → Create new user: почта `user1@uniling.test`, пароль, галочка **Auto Confirm User**.
3. **Перед запуском** удалите тестового пользователя: Authentication → Users → строка `user1@uniling.test` → ⋯ →
   Delete user (его прогресс и профиль удалятся каскадно). Затем включите обратно Confirm email.

Способы входа задаёт переменная сборки `PUBLIC_AUTH_METHODS` (через запятую): `password` (по умолчанию),
`email` (ссылка на почту), `google`. Для запуска с Google и ссылкой: `PUBLIC_AUTH_METHODS=password,email,google`
или `email,google`, если вход по паролю больше не нужен.

### Настройка по шагам

1. **Создайте проект** на [supabase.com](https://supabase.com) → New project. Регион выберите ближе к ученикам (например, Frankfurt).
2. **Создайте таблицы.** SQL Editor → New query → вставьте весь файл
   `supabase/migrations/20261216000000_init.sql` → Run, затем так же `20261216120000_learner_stats.sql`.
   Они создают таблицы `profiles`, `lesson_progress`, `study_days`, `learner_stats`, включают Row Level Security
   (каждый видит только свои строки), функцию удаления аккаунта и выдают права роли `authenticated`
   (новые проекты Supabase с 2026 года не открывают таблицы для сайта автоматически).
3. **Адреса сайта.** Authentication → URL Configuration:
   - Site URL: `https://ваш-домен` (сейчас `https://language-via-chinese.davlat-mone.workers.dev`)
   - Redirect URLs: `https://ваш-домен/*/account/` (и `http://localhost:4321/*/account/` для разработки)
4. **Вход по почте** включён по умолчанию (Authentication → Sign In / Providers → Email). Встроенная почта
   Supabase отправляет мало писем в час; для запуска подключите свой SMTP (Authentication → Emails → SMTP Settings).
5. **Вход через Google.** В [Google Cloud Console](https://console.cloud.google.com/apis/credentials) создайте
   OAuth Client ID (тип Web application), в Authorized redirect URIs добавьте адрес, который Supabase показывает
   в Authentication → Sign In / Providers → Google (`https://<проект>.supabase.co/auth/v1/callback`).
   Client ID и Client Secret вставьте туда же в Supabase и включите провайдер.
6. **Ключи.** Project Settings → API Keys: скопируйте Project URL и **publishable** ключ (`sb_publishable_…`;
   в старых проектах — `anon` public). **Secret / service_role ключ никуда не вставляйте**: сайту он не нужен.
7. **Переменные в Cloudflare.** Подходит любой из двух разделов:
   - **Settings → Variables and Secrets** (переменные воркера): работают сразу после сохранения, без пересборки —
     сайт берёт их через `/api/config`;
   - или Settings → Build → Variables and secrets (переменные сборки), тогда нужна пересборка.

   Подробнее про второй вариант: Workers & Pages → проект → Settings → Build → Variables and secrets
   (переменные **сборки**, тип Text; в Settings → Variables and Secrets воркера они не работают, потому что
   ключи нужны при `npm run build`, а не во время работы воркера). Если сайт выкладывается командой
   `npm run deploy` со своего компьютера, вместо этого положите их в файл `.env`:
   - `PUBLIC_SUPABASE_URL` = `https://<проект>.supabase.co`
   - `PUBLIC_SUPABASE_ANON_KEY` = publishable ключ
   
   Затем Deployments → Retry build. Ключи попадают в код страницы при сборке; это нормально, данные защищают правила RLS.
8. **Локально:** создайте файл `.env` (он в `.gitignore`) с этими же двумя строками и запустите `npm run dev`.

## Реклама (AdSense)

Сейчас на страницах стоят заглушки. После одобрения сайта в AdSense:
1. В `src/data/site.json` поставьте `adsense.enabled: true` и свой `client` (`ca-pub-…`).
2. В `src/components/Ad.astro` и местах вызова `<Ad slot="…">` укажите id рекламных блоков.
3. Добавьте `public/ads.txt` со строкой из кабинета AdSense.
4. Для посетителей из ЕС и Великобритании нужен баннер согласия (в AdSense есть готовый).

## Платные материалы

Магазина нет: у платного материала в `src/data/materials.json` есть поле `payUrl` — ссылка на платёжную
страницу внешнего сервиса (Visa, Mastercard, Google Pay, Apple Pay). Пока `payUrl` пустой, кнопка показывает «Скоро в продаже».
Цены и названия платных материалов сейчас примерные. Перед подключением проверьте, может ли выбранный сервис
выплачивать деньги в вашу страну.

## Своя админка

Адрес: `https://<ваш сайт>/admin/`. Вход через GitHub (см. «Как включить вход» ниже). Старая админка Decap CMS убрана.

| Раздел | Что правится | Файлы |
|---|---|---|
| Уроки | все шаги урока с предпросмотром, таблица слов, «Виден на сайте», новый урок; «Темы курса» | `src/data/korean/lessons/*.json`, `src/data/korean/course.json` |
| «Повторение и тест» | карта, грамматика, текст, диалог, итоговый тест, самопроверка | `src/data/korean/reviews/*.json` |
| Страницы | «О проекте», «Конфиденциальность», «Контакты» на 5 языках | `src/content/pages/<язык>/*.md` |
| Переводы | все надписи сайта таблицей «фраза · RU · EN · UZ · TJ · 中» | `src/i18n/*.json` |
| Файлы | загрузка PDF, картинок, аудио; список материалов (файл, цена, платёжная ссылка) | `public/uploads/`, `src/data/materials.json` |
| Настройки | название сайта, почта, Telegram, AdSense | `src/data/site.json` |


- Код: `src/pages/admin/index.astro` (страница), `src/admin/` (`github.ts` — запросы к GitHub и коммиты, `auth.ts` — окно входа, `data.ts` — сводка, `app.ts` — экраны, `editor.ts` — редактор урока, `schema.ts` — поля урока и «Повторение и тест» по шагам, `form.ts` — форма по схеме, `preview.ts` — предпросмотр, `ui.ts` — подтверждения и защита несохранённых правок, `files.ts` — файлы, материалы, настройки и темы курса, `admin.css`).
- Таблица слов (`src/admin/grid.ts`): клавиши как в Excel, Ctrl+C / Ctrl+V блоками (TSV из Google Таблиц; если первая строка — заголовки «Хангыль», «Латиница», «繁», «简», «Пиньинь», «Перевод», «EN», «UZ», «TJ», «中»…, столбцы раскладываются по ним), Ctrl+Z / Ctrl+Y, перетаскивание строк. На телефоне слова показываются карточками.
- Переводы (`src/admin/translations.ts`): одна таблица «фраза · RU · EN · UZ · TJ · 中» по всем `src/i18n/*.json`, поиск, фильтр «Не переведено», вставка блока из таблицы. Страницы (`src/admin/pages.ts`): заголовок, описание и текст Markdown на каждом языке с предпросмотром; строки шапки файла, которые не правились, сохраняются как были. Черновики — ветки `admin/i18n` и `admin/pages-<страница>` (`session.ts`, `savebar.ts`).
- Файлы загружаются сразу в `main` (`public/uploads/имя`, адрес на сайте `/uploads/имя`): имя переводится в латиницу, размер до 25 МБ (предел Cloudflare). Удаление предупреждает, если файл указан в материале.
- Новое поле урока: добавьте его в `src/admin/schema.ts`. Форма не добавляет пустых ключей, которых не было в файле, поэтому открытие и сохранение без правок не меняют JSON.
- «Опубликовать» обновляет и карточку урока в `src/data/korean/course.json` (ссылка на урок, «готово / скоро»), если она расходится со статусом урока. Перед записью админка сверяет, что файлы на GitHub не менялись с момента открытия; иначе ничего не пишет и предупреждает. Кнопки и цвета берутся из `global.css` сайта.
- Черновики правок опубликованных уроков хранятся в ветках `admin/<путь файла>` (например `admin/korean-lessons-lesson-03`); «Опубликовать» записывает их в `main`. Статус урока `draft` по-прежнему прячет урок с сайта целиком.
- Токен GitHub хранится в браузере (`localStorage`), «Выйти» его удаляет. Локально (`npm run dev`, без Cloudflare) на экране входа можно вставить личный токен GitHub.
- Проверка: `npm run build && npm run test:admin` — открывает админку в Chromium; окно входа отдаёт страницу настоящего `worker/index.js`, GitHub API подменяется файлами репозитория (интернет не нужен). `SHOTS=папка` — ещё и снимки экранов.

### Как включить вход (один раз, ~10 минут)

1. **Узнайте адрес сайта.** Cloudflare → Workers & Pages → `language-via-chinese` → строка «Domains & Routes» (например `https://language-via-chinese.<ваше-имя>.workers.dev` или свой домен). Дальше он обозначен как `АДРЕС`.
2. **Создайте GitHub OAuth App.** GitHub → Settings → Developer settings → OAuth Apps → **New OAuth App**:
   - Application name: `UniLing admin`
   - Homepage URL: `АДРЕС`
   - Authorization callback URL: `АДРЕС/api/callback`
   - нажмите **Register application**, затем **Generate a new client secret**. Скопируйте **Client ID** и **Client secret** (секрет показывается один раз).
3. **Добавьте секреты в Cloudflare.** Workers & Pages → `language-via-chinese` → Settings → **Variables and Secrets** → Add:
   - `GITHUB_CLIENT_ID` = Client ID, тип **Secret**
   - `GITHUB_CLIENT_SECRET` = Client secret, тип **Secret**
   - Тип Secret важен: такие значения не стираются при следующих сборках и не видны в коде.
4. **Кто может входить.** В `wrangler.jsonc` → `vars.ALLOWED_GITHUB_USERS` стоит `davlatmone`. Чтобы добавить помощника, допишите его логин через запятую. Остальным вход закрыт, даже если у них есть аккаунт GitHub.
5. **Перезапустите сборку.** Deployments → у последней сборки **⋯ → Retry deployment** (или просто влейте любой PR в main).
6. Откройте `АДРЕС/admin/` → **Войти через GitHub** → разрешите доступ. Готово.
7. Если сайт переедет на свой домен, поменяйте оба адреса в OAuth App (шаг 2).

Как это устроено: `worker/index.js` обслуживает `/api/auth` и `/api/callback` (всплывающее окно и `postMessage` только на свой адрес; схема та же, что была у Decap CMS), остальные адреса отдаются как обычные файлы. Секретов в коде нет. `/admin/` и `/api/` закрыты от поисковиков (`noindex`, `robots.txt`).

### Проверки

- `npm run test:auth` — вход: перенаправление на GitHub, защита `state`, запрет чужих логинов (GitHub подменяется, интернет не нужен).
- `npm run build && npm run test:admin` — админка в Chromium с подменённым GitHub: открытие и сохранение без правок не меняют файлы, черновики, публикация, конфликты, файлы.
- `npm run check:data` также проверяет, что JSON записан в формате админки (`npm run fmt:data` приводит файлы к этому формату).

## Что ещё не сделано

- Блок 2 (уроки 7+).
- Карта сайта (sitemap) после выбора домена; черновики уроков в неё попадать не должны (берите списки из src/lib/data.ts, там они уже отфильтрованы).
- Проверка узбекских и таджикских переводов носителями.
- Политика конфиденциальности — черновик (раздел про аккаунты добавлен), перед запуском рекламы и продаж её стоит показать юристу.

## Страница «Мой прогресс»

`/<язык>/progress/` строится в браузере.

**Что хранится в localStorage**
- `lvc_log` — результаты упражнений: навык, слово, верно или нет, дата.
- `lvc_srs` — слова на интервальном повторении через 1, 3, 7, 14 и 30 дней.
- `lvc_time` — время занятий.

**Синхронизация с облаком.** Если Supabase настроен, выполните ещё миграцию `supabase/migrations/20261216120000_learner_stats.sql`: она создаёт таблицу `learner_stats`, и данные синхронизируются при входе. Пока миграция не выполнена, этот шаг синхронизации пропускается.

## Идеи на потом

- «Заморозка серии» в награду за приглашённого друга: друг переходит по ссылке с открытки и проходит урок, а пригласившему начисляется один день, который сохраняет серию. Нужен бэкенд (учёт приглашений в Supabase), поэтому пока не сделано.

## Уроки и «Повторение и тест»

- Уроки: `src/data/korean/lessons/lesson-NN.json`. С урока 2 в уроке есть `review` (повторение прошлой темы в разминке), у разделов грамматики поле `via` (параллель с китайским, показывается только в режиме «через китайский»), у карточек правил вместо `after` можно задать `label`, у упражнений — `hint`, у слов-заимствований — `loan`.
- «Повторение и тест» блоков: `src/data/korean/reviews/review-N.json` (`kind: "review"`). Слова собираются автоматически из уроков блока. Страница — `src/views/ReviewPage.astro`, лист для печати — `/{lang}/via-chinese/korean/lesson-6/print/`.
- Обычный курс (`/{lang}/learn/korean/`) строится из тех же данных: без иероглифов, пиньиня, сравнений с китайским и разминки по звукам.
- `npm run check:data` проверяет переводы ru/en/zh и что ответы упражнений есть среди вариантов.
- Шаблоны фраз пишем с пометками `{place}`, `{food}`, `{name}`, `{num}` и т. п. (список в `src/lib/ph.ts`); на странице они показываются как «[место]», «[еда]» на языке интерфейса. К каждому шаблону добавляем короткий пример. Значок «○○» больше не используем.
- Шаги урока берутся из блоков урока (`blocks`): новый блок — это новый `<Step id="…">` в `src/views/LessonPage.astro` или `ReviewPage.astro`, оболочка сама добавит его в полоску шагов.
