# CV — Павел Адась · Motion Designer

Резюме в трёх форматах из одного источника. Правки вносятся **только в `docs/index.html`**
и пересобираются PDF и сайт — так версии не расходятся.

## Структура проекта

```
cv/
├── docs/                              ← GitHub Pages (корень сайта)
│   ├── index.html                     единственный источник правды (дизайн + контент + печать)
│   ├── assets/
│   │   ├── logos/                     логотипы мероприятий (PNG, прозрачный фон)
│   │   │   ├── gamedni.png            GameДни (маскот)
│   │   │   ├── streamfest.png         Стримфест
│   │   │   ├── igroprom.png           Игропром
│   │   │   ├── vkfest2025.png         VK Fest 2025
│   │   │   └── fsc.png                FSC Party
│   │   └── photos/
│   │       ├── portrait.jpg           фото для шапки (2:3)
│   │       ├── cosplay.jpg            косплей (9:16)
│   │       └── stream.jpg             режиссёрский пульт (4:3)
│   └── .nojekyll                      отключает обработку Jekyll (GitHub Pages)
├── pdf/
│   └── pavel-adas-cv.pdf              белая версия для печати и отправки (2 стр.)
├── docx/
│   └── pavel-adas-cv-one-page.docx    строгая одностраничная версия
├── tools/
│   └── build_pdf.py                   сборка PDF
├── .gitignore
└── README.md
```

## Публикация на GitHub Pages

1. Зарегистрироваться на [github.com](https://github.com) (бесплатно).
2. Создать репозиторий с именем **`ВАШ-ЛОГИН.github.io`**, оформить его **публичным**.
   Так сайт открывается по корневому адресу `https://ВАШ-ЛОГИН.github.io/`
   (репозиторий без `.github.io` даёт адрес `/репо/index.html`, тоже работает).
3. Выложить содержимое папки `cv/` в репозиторий — два варианта:
   - через веб-интерфейс: правка → Add file → Upload files → перетащить `docs/` целиком;
   - через git: скопировать `cv/` в локальную папку, затем
     `git init && git add . && git commit -m "site" && git remote add origin git@github.com:ВАШ-ЛОГИН/ВАШ-ЛОГИН.github.io.git && git push`.
4. Settings → Pages → Source: **Deploy from a branch** → Branch: `main` → Folder: **/docs** → Save.
5. Через 1–2 минуты сайт: `https://ВАШ-ЛОГИН.github.io/`

После каждой правки в `docs/index.html` — `git add docs && git commit -m "…" && git push`.
Сайт обновится автоматически за 1–2 минуты.

## Печать

- На экране всегда тёмный дизайн. На `<html>` стоит класс `light-doc`, который действует
  **только внутри `@media print`** — поэтому печать белая, а сайт тёмный.
- Кнопка **«Скачать PDF»** печатает светлую версию: `Ctrl/Cmd + P` → «Сохранить как PDF».
- Пересборка файла из консоли: `python3 tools/build_pdf.py` (PDF кладётся в `pdf/`).
- Требуется `playwright` + Chromium (`python3 -m playwright install chromium`).

## Что где менять

| Задача | Где |
|---|---|
| Текст, должности, навыки | `docs/index.html`, разметка внутри `<section>` |
| Фото | заменить файл в `docs/assets/photos/`, пропорции сохранить |
| Логотип мероприятия | заменить файл в `docs/assets/logos/` (PNG, прозрачный фон, высота ≥ 2× отображения) |
| Печатные размеры и цвета | блок `@media print` в конце `<style>` |
| Светлая палитра | блок `html.light-doc` после `@media print` |

## Проверка после правок

1. Открыть `docs/index.html` локально — экран тёмный, лента едет без рывков.
2. `python3 tools/build_pdf.py` — PDF должен остаться на 2 страницы.
3. Просмотреть `pdf/pavel-adas-cv.pdf`: не должно быть пустых полос,
   разорванных карточек и обрезанных заголовков.
4. Собрать сайт в браузере из `docs/index.html` — всё должно работать без ошибок в консоли.
