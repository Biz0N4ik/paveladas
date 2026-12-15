# CV — Павел Адась · Motion Designer

Одно оформление из трёх страниц: лендинг (заявки) · Кейсы · CV для печати.
Правки сайтов вносятся **только в `docs/`**, PDF пересобирается скриптом.

## Структура проекта

```
cv/
├── docs/                              ← GitHub Pages (корень сайта)
│   ├── index.html                     ЛЕНДИНГ: фриланс-моушен дизайнер — заявки
│   ├── cases.html                     Кейсы: конкретные работы, видео на YouTube
│   ├── cv.html                        CV страница (можно печатать в PDF)
│   ├── styles.css                     общие токены, навигация, футер, анимации
│   ├── site.js                        общий JS: частицы, aurora, reveal, счётчики
│   ├── assets/                        logos/ + photos/
│   └── .nojekyll
├── pdf/
│   └── pavel-adas-cv.pdf              белая версия из cv.html (2 стр.)
├── docx/
│   └── pavel-adas-cv-one-page.docx    строгая одностраничная версия
├── tools/
│   └── build_pdf.py                   сборка PDF из docs/cv.html
├── .gitignore
└── README.md
```

## Публикация на GitHub Pages

1. Создать публичный репозиторий **`ВАШ-ЛОГИН.github.io`**.
2. Залить содержимое `docs/` (Add file → Upload files, или git).
3. Settings → Pages → Source: **Deploy from a branch** → Branch: `main` → Folder: **/docs** → Save.
4. Сайт: `https://ВАШ-ЛОГИН.github.io/` — главная на `/index.html`, кейсы на `/cases.html`, CV на `/cv.html`.

После каждой правки: `git add docs && git commit -m "…" && git push` — автоматически обновится за 1–2 минуты.

## Печать

- На экране всегда тёмный дизайн. На `<html>` стоит класс `light-doc`, который действует
  **только внутри `@media print`** — поэтому печать белая, а сайт тёмный.
- Кнопка **«Скачать PDF»** в шапке CV печатает светлую версию.
- Пересборка файла: `python3 tools/build_pdf.py` (читает `docs/cv.html` → `pdf/pavel-adas-cv.pdf`).

## Кейсы и YouTube

Кейсы с видео — блоки `<div class="case__video" data-youtube="ID">` в `docs/cases.html`.
ID YouTube размещаются прямо в атрибуте (только ID без ссылки и без хеша) — скрипт
внизу страницы встраивает iframe на `www.youtube.com/embed/` автоматически.
Вертикальные креативы (AI-чат) — те же блоки, но в `.vertical-frame`.
Тёмный контур кейсов держит светлый контент, пока видео грузится.

## Что где менять

| Задача | Где |
|---|---|
| Лендинг (текст, услуги, кейсы-превью) | `docs/index.html` |
| Кейсы (нарративы, YouTube-ID) | `docs/cases.html` |
| CV для печати (текст/фото/навиги) | `docs/cv.html` |
| Общий дизайн (навигация, футер, токены) | `docs/styles.css` |
| Общее поведение (частицы, reveal, счётчики) | `docs/site.js` |
| Фидбэк печатей (цвета, шкала, шрифт) | блок `@media print` в `docs/cv.html` |
| Печатная палитра | блок `html.light-doc` в `docs/cv.html` |
| Логотип / фото | `docs/assets/logos/`, `docs/assets/photos/` |

## Проверка после правок

1. Открыть `docs/index.html` / `cases.html` / `cv.html` — всё грузится, без ошибок в консоли.
2. У каждого шага: reveal-анимации появляются при скролле, частицы плывут.
3. `python3 tools/build_pdf.py` — PDF остаётся на 2 страницы.
4. Доверить PDF 👀/печать.
