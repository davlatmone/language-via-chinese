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
public/admin/                 заготовка админки Decap CMS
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

### Настройка по шагам

1. **Создайте проект** на [supabase.com](https://supabase.com) → New project. Регион выберите ближе к ученикам (например, Frankfurt).
2. **Создайте таблицы.** SQL Editor → New query → вставьте весь файл
   `supabase/migrations/20261216000000_init.sql` → Run. Он создаёт таблицы `profiles`, `lesson_progress`,
   `study_days`, включает Row Level Security (каждый видит только свои строки) и функцию удаления аккаунта.
3. **Адреса сайта.** Authentication → URL Configuration:
   - Site URL: `https://ваш-домен`
   - Redirect URLs: `https://ваш-домен/*/account/` (и `http://localhost:4321/*/account/` для разработки)
4. **Вход по почте** включён по умолчанию (Authentication → Sign In / Providers → Email). Встроенная почта
   Supabase отправляет мало писем в час; для запуска подключите свой SMTP (Authentication → Emails → SMTP Settings).
5. **Вход через Google.** В [Google Cloud Console](https://console.cloud.google.com/apis/credentials) создайте
   OAuth Client ID (тип Web application), в Authorized redirect URIs добавьте адрес, который Supabase показывает
   в Authentication → Sign In / Providers → Google (`https://<проект>.supabase.co/auth/v1/callback`).
   Client ID и Client Secret вставьте туда же в Supabase и включите провайдер.
6. **Ключи.** Project Settings → API Keys: скопируйте Project URL и **publishable** ключ (`sb_publishable_…`;
   в старых проектах — `anon` public). **Secret / service_role ключ никуда не вставляйте**: сайту он не нужен.
7. **Переменные в Cloudflare.** Workers & Pages → проект → Settings → Build → Variables and secrets
   (переменные сборки, не переменные воркера):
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

## Админка (Decap CMS)

Заготовка лежит в `public/admin/` (страница `/admin/`). Она правит страницы, настройки сайта и материалы через GitHub.
Чтобы вход заработал, нужен OAuth-прокси для GitHub (например, отдельный Cloudflare Worker) и его адрес в
`backend.base_url` файла `public/admin/config.yml`. Уроки пока правятся прямо в JSON-файлах.

## Что ещё не сделано

- Уроки 2–6 (в программе отмечены «скоро»).
- Карта сайта (sitemap) после выбора домена.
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

## Уроки и выжимки

- Уроки: `src/data/korean/lessons/lesson-NN.json`. С урока 2 в уроке есть `review` (повторение прошлой темы в разминке), у разделов грамматики поле `via` (параллель с китайским, показывается только в режиме «через китайский»), у карточек правил вместо `after` можно задать `label`, у упражнений — `hint`, у слов-заимствований — `loan`.
- Выжимки блоков: `src/data/korean/reviews/review-N.json` (`kind: "review"`). Слова собираются автоматически из уроков блока. Страница — `src/views/ReviewPage.astro`, лист для печати — `/{lang}/via-chinese/korean/lesson-6/print/`.
- Обычный курс (`/{lang}/learn/korean/`) строится из тех же данных: без иероглифов, пиньиня, сравнений с китайским и разминки по звукам.
- `npm run check:data` проверяет переводы ru/en/zh и что ответы упражнений есть среди вариантов.
- Шаблоны фраз пишем с пометками `{place}`, `{food}`, `{name}`, `{num}` и т. п. (список в `src/lib/ph.ts`); на странице они показываются как «[место]», «[еда]» на языке интерфейса. К каждому шаблону добавляем короткий пример. Значок «○○» больше не используем.
- Шаги урока берутся из блоков урока (`blocks`): новый блок — это новый `<Step id="…">` в `src/views/LessonPage.astro` или `ReviewPage.astro`, оболочка сама добавит его в полоску шагов.
