#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Генератор англоязычной версии сайта: docs/en/*.html из docs/*.html."""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(ROOT, "docs")
EN = os.path.join(DOCS, "en")
BASE = "https://biz0n4ik.github.io/paveladas"

# ---------------------------------------------------------------- утилиты
def flex(old):
    """regex: любые пробельные прогоны в old -> \\s+, остальное экранируется."""
    parts = re.split(r"\s+", old.strip())
    return r"\s+".join(re.escape(p) for p in parts)


def replace_block(html, old, new, label=""):
    rx = re.compile(flex(old))
    if not rx.search(html):
        print(f"  !! блок не найден: {label or old[:60]}")
        return html
    return rx.sub(lambda m: new, html, count=1)


def replace_all(html, mapping):
    """mapping: список (ru, en), применяем длинные ключи первыми."""
    errors = []
    for ru in sorted(mapping, key=len, reverse=True):
        en = mapping[ru]
        rx = re.compile(flex(ru))
        html, n = rx.subn(lambda m, e=en: e, html)
        if n == 0:
            errors.append(ru)
    for e in errors:
        print(f"  !! строка не найдена: {e[:80]}")
    return html


# ---------------------------------------------------------------- блоки (RU -> EN)
BLOCKS = {
"index.html": [
 ('<h1>Делаю<br /><span class="grad-text">motion,</span><br />который <span class="grad-text">запоминается</span></h1>',
  '<h1>I make<br /><span class="grad-text">motion,</span><br />people <span class="grad-text">remember</span></h1>'),
 ('''<p class="hero__sub">
        Motion-дизайнер <strong>performance-креативов</strong> и <strong>2D-анимации</strong> для приложений и игр —
        от идеи до финальной сборки.
      </p>''',
  '''<p class="hero__sub">
        Motion designer for <strong>performance creatives</strong> and <strong>2D animation</strong> in apps and games —
        from the first idea to the final render.
      </p>'''),
],
"cases.html": [
 # кейс 1
 ('''<p>Разработчик пришёл с просьбой сделать серию креативов для AI-приложения чата — эти два вертикальных ролика — два из многих. Материалы (отснятые сцены с актёрами, части сценариев) предоставил заказчик, а само приложение на тот момент ещё не было готово — интерфейс и функции пришлось собрать <strong>с нуля в After Effects</strong>: анимации, трекинг, сборка. AI использовано минимально — только генерация изображений, не видео.</p>''',
  '''<p>The developer asked for a series of creatives for an AI chat app — these two vertical videos are two of many. The client provided the footage (shot scenes with actors, parts of the scripts), while the app itself was not ready yet — the interface and its features had to be built <strong>from scratch in After Effects</strong>: animation, tracking, assembly. AI was used minimally — still image generation only, no video.</p>'''),
 # TDI
 ('''<p>Linza Group в Минске обратились с просьбой сделать рекламный ролик для TDI. Всю раскадровку предоставили сами TDI — в <strong>Adobe Illustrator</strong>. По ТЗ я сделал анимации всех сцен <strong>за неделю</strong> и вместе с заказчиком пришёл к финальному решению — после 2 итераций правок и согласованной музыки.</p>''',
  '''<p>Linza Group in Minsk asked me to produce a commercial for TDI. TDI supplied the full storyboard — in <strong>Adobe Illustrator</strong>. Following the brief, I animated every scene <strong>in a week</strong> and, together with the client, landed the final version after 2 rounds of edits and approved music.</p>'''),
 # Choice of Life
 ('''<p>Разработчики игры <strong>Choice of Life: Floors</strong> обратились с просьбой сделать трейлер. Иллюстрации, музыка и идеи того, как это должно выглядеть, — у них были; геймплей они записывали сами и скидывали мне. Музыкальную тему пела одна из разработчиков. Сначала сцены строили медленнее под музыку, но заказчик захотел <strong>больше геймплея и ускорения сцен</strong> — работа получилась живой: множество мелких анимаций, всё в After Effects и частично в Adobe Illustrator.</p>''',
  '''<p>The developers of <strong>Choice of Life: Floors</strong> asked me to make a trailer. Illustrations, music and the visual direction came from them; they recorded the gameplay themselves and sent it over. The theme song was sung by one of the developers. At first the scenes were built slower to follow the music, but the client wanted <strong>more gameplay and faster cuts</strong> — the result feels alive: lots of small animations, all in After Effects and partly in Adobe Illustrator.</p>'''),
 # Gus
 ('''<p>Linza Group в 2023 году пришла ко мне с просьбой сделать внутренний ролик для бренда пива <strong>Zatecky Gus</strong> — динамичный для внутренней презентации. Сложность — <strong>огромное количество анимированных хмелей</strong>. AI вообще не использовался — всё сделано в After Effects, сценарий писался совместно с Linza Group.</p>''',
  '''<p>In 2023 Linza Group asked me for an internal video for the beer brand <strong>Zatecky Gus</strong> — a dynamic piece for an internal presentation. The challenge: <strong>a huge number of animated hop cones</strong>. No AI was used at all — everything is built in After Effects, and the script was written together with Linza Group.</p>'''),
 # J&J
 ('''<p>Johnson &amp; Johnson — международная компания. Linza Group обратилась ко мне с просьбой сделать креатив. Всё сделано полностью в After Effects: ТЗ выглядело как документ doc, никаких ассетов не было — все анимации нарисованы шейпами. Кропотливая работа, но результат оказался <strong>супер</strong>. AI не использовалась.</p>''',
  '''<p>Johnson &amp; Johnson is a global company. Linza Group asked me to create a piece for them. Everything is made entirely in After Effects: the brief was just a doc file and there were no assets at all — every animation is drawn with shapes. Painstaking work, but the result turned out <strong>great</strong>. No AI was involved.</p>'''),
 # Едим ТВ
 ('''<p>Заказчик — YouTube-канал <strong>Едим ТВ</strong> (Edim TV). Это полноценный <strong>выпуск на 31 минуту</strong>, а не короткий ролик: я сделал <strong>полный монтаж с 4 камер</strong> — синхронизация, переключение планов и отбор лучших ракурсов по ходу разговора, — а также <strong>всё графическое оформление</strong>: титры, плашки, перебивки, обложка. Основной инструмент — <strong>Premiere Pro</strong>.</p>''',
  '''<p>The client is the YouTube channel <strong>Edim TV</strong>. This is a full <strong>31-minute episode</strong> rather than a short clip: I did the <strong>complete multi-camera edit from 4 angles</strong> — syncing, switching between cameras and picking the best shot as the conversation unfolds — plus <strong>all of the graphics</strong>: titles, lower thirds, inserts, thumbnail. The main tool was <strong>Premiere Pro</strong>.</p>'''),
],
"cv.html": [
 ('''<p class="about">
      Motion-дизайнер с <strong>6+ годами опыта</strong> в performance-креативах для мобильных приложений и игр
      (Health&nbsp;&amp;&nbsp;Fitness, Gaming, AI). Делаю полный цикл: <strong>идея → сценарий → 2D-анимация и типографика
      → адаптации под все форматы → финальная сборка</strong>. Год назад добавил в процесс нейросети: генерация футажей,
      AI-озвучка, объёмные AI-визуалы — это заметно расширило скорость и вариативность производства.
      <br /><br />
      Работал с продуктами уровня <strong>Flo</strong> и <strong>Playgendary</strong>, веду проекты с заказчиками из
      Польши, Литвы, Грузии и Великобритании. Держу высокий темп без потери качества: в Organic Apps выпускал
      <strong>до 300 креативов в месяц</strong>, и многие из них оставались в топах <strong>6+ месяцев</strong>.
    </p>''',
  '''<p class="about">
      Motion designer with <strong>6+ years of experience</strong> in performance creatives for mobile apps and games
      (Health&nbsp;&amp;&nbsp;Fitness, Gaming, AI). I cover the full cycle: <strong>idea → script → 2D animation and typography
      → adaptations for every format → final assembly</strong>. A year ago I brought AI into the process: footage generation,
      AI voiceover, 3D-style AI visuals — a noticeable boost to both speed and variety.
      <br /><br />
      I have worked with products such as <strong>Flo</strong> and <strong>Playgendary</strong>, and I run projects with clients from
      Poland, Lithuania, Georgia and the UK. I keep a high pace without losing quality: at Organic Apps I shipped
      <strong>up to 300 creatives a month</strong>, and many of them stayed in the top for <strong>6+ months</strong>.
    </p>'''),
],
}

# ---------------------------------------------------------------- текстовые словари (RU -> EN)
T = {
"index.html": {
 "Главная": "Home",
 "Кейсы": "Work",
 "Описать заказ": "Describe your project",
 "Заявка с сайта": "New request from the site",
 "Павел Адась — Motion Designer · Калинковичи, Беларусь": "Pavel Adas — Motion Designer · Kalinkovichi, Belarus",
 "Павел Адась — фриланс motion-дизайнер: рекламные performance-креативы, 2D-анимация, AI-пайплайн. Калинковичи, Беларусь.":
   "Pavel Adas — freelance motion designer: performance ad creatives, 2D animation, AI pipeline. Kalinkovichi, Belarus.",
 "Основная навигация": "Main navigation",
 "Павел Адась": "Pavel Adas",
 "Оставить заявку": "Start a project",
 "Подробнее обо мне": "More about me",
 "Смотреть кейсы": "See my work",
 "Анимированная сцена: киновареная хлопушка": "Animated scene: a clapperboard",
 "Павел Адась — Motion Designer": "Pavel Adas — Motion Designer",
 "Motion Designer · Калинковичи, Беларусь": "Motion Designer · Kalinkovichi, Belarus",
 "лет в motion-дизайне": "years in motion design",
 "креативов в месяц на пике": "creatives a month at peak",
 "креативы держались в топах": "creatives stayed in the top charts",
 "стран-клиентов на аутсорсе": "client countries on outsourcing",
 "+ мес.": "+ mo.",
 "Чем я могу быть полезен": "How I can help",
 "Vertical-ролики, честные хук-креативы, тестирование гипотез — идеи от идеи до финальной сборки.":
   "Vertical videos, honest hook-driven creatives, hypothesis testing — ideas taken from concept to final assembly.",
 "2D-анимация": "2D animation",
 "Персонажная анимация, интерактивные сценарии, интерьерные эпизоды под закупку в финальные файлы.":
   "Character animation, interactive scenarios, in-app episodes prepared for final delivery.",
 "AI-пайплайн": "AI pipeline",
 "Генерация футажей, AI-оснастка, объёмные визуализации — концепция, идея и сборка в один цикл.":
   "AI-generated footage, AI tooling, 3D-style visuals — concept, idea and assembly in a single loop.",
 "Типографика и гифы": "Typography &amp; GIFs",
 "Анимированная типографика, Lottie/JSON, Endcard/CTA-плашки, субтитры и локализации.":
   "Animated typography, Lottie/JSON, end cards and CTAs, subtitles and localisations.",
 "Режиссёр прямых трансляций": "Live stream director",
 "Веду эфир целиком: сценарий, планы камер, смена ракурсов и ритм — аудитория не отрывается от экрана.":
   "I run the whole broadcast: script, camera plan, angle switching and pacing — the audience stays glued to the screen.",
 "Создание любого образа": "Any look, any frame",
 "Любой образ в любом кадре — от косплея и арт-перформанса до иллюстраций и персонажей: концепция, одежда, реквизит, свет и кадр, который запоминается.":
   "Any look in any frame — from cosplay and art performance to illustrations and characters: concept, wardrobe, props, light and a frame that sticks.",
 "Выбранные работы": "Selected work",
 "6 проектов, один подход: качество": "6 projects, one standard: quality",
 "Тизер &laquo;Choice of Life: Floors&raquo;": "Teaser &laquo;Choice of Life: Floors&raquo;",
 "Тизер Choice of Life: Floors": "Choice of Life: Floors teaser",
 "Смотреть видео: Choice of Life: Floors": "Watch video: Choice of Life: Floors",
 "Внутренний ролик Zatecky Gus": "Internal video for Zatecky Gus",
 "Смотреть видео: Zatecky Gus": "Watch video: Zatecky Gus",
 "Креатив Johnson &amp; Johnson": "Creative for Johnson &amp; Johnson",
 "Смотреть видео: Johnson & Johnson": "Watch video: Johnson & Johnson",
 "Рекламный ролик TDI": "TDI commercial",
 "Смотреть видео: TDI": "Watch video: TDI",
 "Performance-креативы для AI-чата": "Performance creatives for an AI chat app",
 "Смотреть видео: AI-чат": "Watch video: AI chat",
 "AI-чат": "AI chat",
 "Две вертикальные работы · 2022": "Two vertical videos · 2022",
 "Выпуск для Едим ТВ": "Episode for Edim TV",
 "Едим ТВ · 2022": "Edim TV · 2022",
 "Premiere Pro · 4 камеры": "Premiere Pro · 4 cameras",
 "Выпуск Едим ТВ: монтаж с 4 камер": "Edim TV episode: 4-camera edit",
 "Едим ТВ — выпуск «Ресторатор пьёт безалкогольные коктейли»": "Edim TV — «Restaurateur tries non-alcoholic cocktails»",
 "Смотреть видео: Выпуск для Едим ТВ": "Watch video: Episode for Edim TV",
 "Не воспроизводится? Открыть на YouTube ↗": "Not playing? Open on YouTube ↗",
 "Предыдущая работа": "Previous project",
 "Следующая работа": "Next project",
 "Выбор работы": "Choose a project",
 "Работа 1": "Project 1", "Работа 2": "Project 2", "Работа 3": "Project 3",
 "Работа 4": "Project 4", "Работа 5": "Project 5", "Работа 6": "Project 6",
 "Я работал с": "I have worked with",
 "Стримфест": "Streamfest",
 "Game/Дни": "Game/Days",
 "Едим ТВ": "Edim TV",
 "Президентский спортивный клуб РБ": "Presidential Sports Club of Belarus",
 "ГАИ Республики Беларусь": "Traffic Police of Belarus",
 "Твой бренд здесь": "Your brand here",
 "Сердечко": "Heart",
 "Давай начнём": "Let's talk",
 "Нужна моя помощь?": "Need a hand?",
 "Опишите задачу — расскажу срок, цену и что входит в проект. Работаю с российскими и международными командами, отвечаю в течение 24 часов.":
   "Tell me about the task — I will come back with the timeline, the price and what is included. I work with international teams and reply within 24 hours.",
 "Павел Адась · Motion Designer · Калинковичи, Беларусь · УНП: EB1687237 ·":
   "Pavel Adas · Motion Designer · Kalinkovichi, Belarus · UNP: EB1687237 ·",
 "Заполните обязательные поля — почта и имя нужны, чтобы заказ дошёл до меня и я смог ответить.":
   "Fill in the required fields — your email and name are needed so the request reaches me and I can reply.",
 "Закрыть": "Close",
 "Почта для обратной связи": "Your email",
 "Имя по которому обращаться": "Your name",
 "Контактный номер или Telegram": "Phone or Telegram",
 "Описание задачи": "Project details",
 "Ожидаемая стоимость": "Expected budget",
 "Отправить заявку": "Send request",
 "Отправить ещё одну": "Send another one",
 "Форма отправляется через сервис FormSubmit — ответ придёт на указанную почту.":
   "The form is delivered by FormSubmit — I will reply to the email you provide.",
 "Ваше имя": "Your name",
 "Расскажите о проекте — формат, сроки, задачи": "Tell me about the project — format, deadlines, goals",
 "Например: до 500 BYN": "e.g. up to 500 BYN",
 "+375 ... или @username": "+375 ... or @username",
 "Видео кейса": "Project video",
 "Сайт создан с помощью AI-агента": "This site was built with the",
 "и вайб-кодинга": "AI agent and vibe coding",
},

"cases.html": {
 "Кейсы": "Work",
 "Кейсы — Павел Адась · Motion Designer": "Work — Pavel Adas · Motion Designer",
 "Кейсы: монтаж выпусков и мультикамерных роликов, performance-креативы, 2D-анимация, AI-пайплайн.":
   "Work: episode and multi-camera editing, performance creatives, 2D animation, AI pipeline.",
 "Основная навигация": "Main navigation",
 "Павел Адась": "Pavel Adas",
 "Главная": "Home",
 "Оставить заявку": "Start a project",
 "Разные задачи,": "Different tasks,",
 "один подход": "one approach",
 "Шесть кейсов — разные задачи, единый стандарт качества.":
   "Six projects, six different tasks — one quality standard.",
 "Видео проекта": "Project video",
 "Видео": "Video",
 "Вертикальный · AI-чат": "Vertical · AI chat",
 "Реклама приложения чата с AI-помощником": "Ad creatives for an AI assistant chat app",
 "Рекламные ролики": "Commercials",
 "Рекламный ролик для проекта TDI": "Commercial for the TDI project",
 "Тизер игры": "Game teaser",
 "Тизер игры &laquo;Choice of Life: Floors&raquo;": "Teaser for &laquo;Choice of Life: Floors&raquo;",
 "Внутренний ролик": "Internal video",
 "Внутренний ролик для бренда пива Zatecky Gus": "Internal video for the Zatecky Gus beer brand",
 "Ролик J&amp;J": "J&amp;J video",
 "Креатив для Johnson &amp; Johnson": "Creative for Johnson &amp; Johnson",
 "Выпуск · 4 камеры": "Episode · 4 cameras",
 "Монтаж": "Editing",
 "4 камеры": "4 cameras",
 "Графика": "Graphics",
 "Выпуск «Ресторатор пьёт безалкогольные коктейли» для Едим ТВ":
   "Episode «Restaurateur tries non-alcoholic cocktails» for Edim TV",
 "Едим ТВ — выпуск «Ресторатор пьёт безалкогольные коктейли»": "Edim TV — «Restaurateur tries non-alcoholic cocktails»",
 "Копия Fosa RU_Fill": "Fosa RU_Fill copy",
 "Копия GUS_FINAL_RUS": "GUS_FINAL_RUS copy",
 "Хочешь обсудить свой проект?": "Want to discuss your project?",
 "Павел Адась · Motion Designer · Калинковичи, Беларусь · УНП: EB1687237 ·":
   "Pavel Adas · Motion Designer · Kalinkovichi, Belarus · UNP: EB1687237 ·",
 "Описать заказ": "Describe your project",
 "Заполните форму — письмо откроется в вашем почтовом клиенте.":
   "Fill in the form — your email client will open with the message ready to send.",
 "Закрыть": "Close",
 "Почта для обратной связи": "Your email",
 "Имя по которому обращаться": "Your name",
 "Контактный номер или Telegram": "Phone or Telegram",
 "Описание задачи": "Project details",
 "Ожидаемая стоимость": "Expected budget",
 "Отправить письмо": "Send the email",
 "Ваше имя": "Your name",
 "Расскажите о проекте — формат, сроки, задачи": "Tell me about the project — format, deadlines, goals",
 "Например: до 500 BYN": "e.g. up to 500 BYN",
 "+375 ... или @username": "+375 ... or @username",
 "Не воспроизводится? Открыть на YouTube ↗": "Not playing? Open on YouTube ↗",
},

"cv.html": {
 "Павел Адась — Motion Designer · CV": "Pavel Adas — Motion Designer · CV",
 "Павел Адась — motion-дизайнер: performance-креативы для мобильных приложений и игр, 2D-анимация, типографика, AI-пайплайн.":
   "Pavel Adas — motion designer: performance creatives for mobile apps and games, 2D animation, typography, AI pipeline.",
 "Основная навигация": "Main navigation",
 "Главная": "Home",
 "Кейсы": "Work",
 "Скачать PDF": "Download PDF",
 "Павел": "Pavel",
 "Адась": "Adas",
 "Motion-дизайнер: рекламные креативы для приложений и игр, 2D-анимация, типографика, AI-пайплайн":
   "Motion designer: ad creatives for apps and games, 2D animation, typography, AI pipeline",
 "Калинковичи, Беларусь": "Kalinkovichi, Belarus",
 "· удалённая работа и аутсорс-проекты · готов к переговорам":
   "· remote work and outsourcing projects · open to conversations",
 "Портфолио": "Portfolio",
 "О себе": "About",
 "лет в motion-дизайне": "years in motion design",
 "креативов в месяц на пике": "creatives a month at peak",
 "6+ мес.": "6+ mo.",
 "креативы держались в топах": "creatives stayed in the top charts",
 "стран-клиентов на аутсорсе": "client countries on outsourcing",
 "Избранные кейсы": "Selected projects",
 "Performance-креативы для Health&nbsp;&amp;&nbsp;Fitness приложения":
   "Performance creatives for a Health&nbsp;&amp;&nbsp;Fitness app",
 "Серия коротких вертикальных роликов под разные сегменты аудитории: боль, результат, привычка.\n        Идеи предлагал сам, тестировались пачками адаптаций под все каналы.":
   "A series of short vertical videos for different audience segments: pain, result, habit.\n        I proposed the ideas myself; they were tested in batches of adaptations across all channels.",
 "Organic Apps · 2022–2024 · до 300 креативов/мес.": "Organic Apps · 2022–2024 · up to 300 creatives/mo.",
 "Креативы для AI-приложения фотокниг": "Creatives for an AI photo book app",
 "Продукт собирает фотокниги из галереи пользователя — задача показать магию результата за 3–5 секунд.\n        Визуал строился вокруг превращения обычных фото в готовый продукт.":
   "The product builds photo books from the user's gallery — the goal was to show the magic of the result in 3–5 seconds.\n        The visuals were built around turning ordinary photos into a finished product.",
 "Аутсорс · 2024–2025 · сценарий + анимация": "Outsourcing · 2024–2025 · script + animation",
 "AI-пайплайн в производстве креативов": "AI pipeline in creative production",
 "Генерация футажей и озвучек нейросетями вместо съёмок и стоков: быстрее гипотезы, больше вариаций\n        в одном тесте, меньше бюджета на продакшен.":
   "AI-generated footage and voiceovers instead of shoots and stock: faster hypotheses, more variations\n        in a single test, a smaller production budget.",
 "2024–наст. время · внедрил в личный процесс": "2024–present · built into my own workflow",
 "Персонажная 2D-анимация и ригинг": "Character 2D animation and rigging",
 "Анимация персонажей с ригами (Duik Bassel) и экспорт в Lottie для внутриигровых и интерфейсных сценариев —\n        от раскадровки до готового к интеграции файла.":
   "Character animation with rigs (Duik Bassel) and Lottie export for in-game and interface scenarios —\n        from storyboard to a file ready for integration.",
 "Проекты для игр и приложений · 2019–2024": "Game and app projects · 2019–2024",
 "Опыт работы": "Experience",
 "Аутсорс-проекты (Flo и др.)": "Outsourcing projects (Flo, etc.)",
 "май 2024 — наст. время": "May 2024 — present",
 "Короткие рекламные видео для приложений в доменах Health&nbsp;&amp;&nbsp;Fitness, Gaming, AI — от идеи до финального рендера.":
   "Short ad videos for apps in the Health&nbsp;&amp;&nbsp;Fitness, Gaming and AI domains — from idea to final render.",
 "Самостоятельно предлагаю гипотезы креативов, защищаю их перед заказчиком и дорабатываю по фидбеку.":
   "I propose creative hypotheses on my own, defend them in front of the client and refine them based on feedback.",
 "Разбираю креативы конкурентов, чтобы находить работающие механики и переносить их в свои ролики.":
   "I break down competitors' creatives to find what works and bring those mechanics into my own videos.",
 "Использую нейросети для генерации футажей и озвучек — быстрее и дешевле, чем съёмка и стоки.":
   "I use AI to generate footage and voiceovers — faster and cheaper than shoots and stock footage.",
 "авг 2022 — мар 2024": "Aug 2022 — Mar 2024",
 "Performance-креативы для приложений домена Health&nbsp;&amp;&nbsp;Fitness: Man's, Fit, Dance.":
   "Performance creatives for apps in the Health&nbsp;&amp;&nbsp;Fitness domain: Man's, Fit, Dance.",
 "Работа в связке с графическим дизайнером и креативным менеджером: идея → продакшен → тесты.":
   "Worked alongside a graphic designer and a creative manager: idea → production → tests.",
 "Пиковая нагрузка —": "Peak load —",
 "до 300 креативов в месяц": "up to 300 creatives a month",
 "; многие лидировали в тестах": "; many of them led in tests for",
 "6+ месяцев": "6+ months",
 "Анализ конкурентов и генерация идей под конкретные сегменты аудитории.":
   "Competitor analysis and idea generation for specific audience segments.",
 "июн 2020 — фев 2021": "Jun 2020 — Feb 2021",
 "Монтаж рекламных креативов для Facebook / Instagram.": "Editing ad creatives for Facebook / Instagram.",
 "Анимация для мобильных приложений: интерфейсные и промо-сцены.":
   "Animation for mobile apps: interface and promo scenes.",
 "июн 2018 — авг 2018": "Jun 2018 — Aug 2018",
 "Рекламные ролики для мобильных игр под Google / Facebook / Instagram.":
   "Ad videos for mobile games across Google / Facebook / Instagram.",
 "Промо-материалы по играм: от статики до анимированных баннеров.":
   "Game promo materials: from static assets to animated banners.",
 "сен 2018 — фев 2019": "Sep 2018 — Feb 2019",
 "Ролики для Google / Facebook / Instagram и GIF-анимации для приложений.":
   "Videos for Google / Facebook / Instagram and GIF animation for apps.",
 "Разработка и редизайн UI, концепты мобильных приложений.":
   "UI development and redesign, mobile app concepts.",
 "Точные решения, ОДО": "Tochnye Resheniya, LLC",
 "июл 2019 — сен 2019": "Jul 2019 — Sep 2019",
 "Рекламные ролики для каналов Google / Facebook / Instagram.":
   "Ad videos for Google / Facebook / Instagram channels.",
 "Навыки и софт": "Skills &amp; tools",
 "Основной стек": "Core stack",
 "Техники и направления": "Techniques &amp; directions",
 "2D-анимация": "2D animation",
 "Анимация персонажей": "Character animation",
 "Ригинг (Duik Bassel)": "Rigging (Duik Bassel)",
 "Моушн-графика": "Motion graphics",
 "Типографика": "Typography",
 "Векторная графика": "Vector graphics",
 "Видеомонтаж": "Video editing",
 "Цветокоррекция / Keying": "Color grading / keying",
 "UI-анимация и редизайн": "UI animation &amp; redesign",
 "AI и нейросети": "AI &amp; neural networks",
 "Генерация футажей": "Footage generation",
 "AI-озвучка": "AI voiceover",
 "Объёмные AI-визуалы": "3D-style AI visuals",
 "Смежные / soft skills": "Adjacent / soft skills",
 "Performance-маркетинг": "Performance marketing",
 "Анализ конкурентов": "Competitor analysis",
 "Генерация гипотез": "Hypothesis generation",
 "Реклама в соцсетях": "Social media advertising",
 "Управление проектами": "Project management",
 "Коммуникация с заказчиком": "Client communication",
 "Косплей: работа с образом": "Cosplay: building a character",
 "Персонаж, который читается с первого кадра": "A character that reads from the first frame",
 "Косплей — это персонажный дизайн, доведённый до физического результата: силуэт, цвет, грим, свет\n        и поза собираются в образ, который читается за секунду без подписи. Ту же задачу я решаю в motion —\n        удержать внимание в первые 1–3 секунды ролика.":
   "Cosplay is character design pushed into a physical result: silhouette, colour, make-up, light\n        and pose assembled into a look that reads in a second without a caption. I solve the same problem in motion —\n        holding attention through the first 1–3 seconds of a video.",
 "Что это даёт в работе:": "What it brings to the work:",
 "продумывать визуальный язык персонажа до анимации — пропорции,\n        характер движения, пластику и мимику, а не «дорисовывать» их по ходу. Плюс опыт публичной подачи:\n        защищать идею и образ перед аудиторией, а не только перед арт-директором.":
   "to design a character's visual language before animating — proportions,\n        movement style, body language and facial expression — instead of improvising them along the way. Plus public-facing experience:\n        defending an idea and a look in front of an audience, not just in front of an art director.",
 "Косплей-проекты в Instagram": "Cosplay projects on Instagram",
 "Косплей Битлджуса и Лидии в сценарном свете": "Beetlejuice and Lydia cosplay under cinematic light",
 "Режиссура прямых трансляций": "Live stream directing",
 "Эфир как монтаж в реальном времени": "A broadcast as real-time editing",
 "Работа без права на второй дубль: переключение планов, тайминг, порядок событий и управление\n        вниманием зрителя — здесь и сейчас. По сути тот же монтаж, только решения принимаются в моменте\n        и сразу уходят в эфир.":
   "Work with no second take: switching cameras, timing, the order of events and control\n        over the viewer's attention — right here and right now. Essentially the same editing, only decisions are made on the spot\n        and go live immediately.",
 "чувство ритма и удержания внимания,\n        понимание композиции кадра и того, как событие разворачивается во времени. В motion это прямой перенос:\n        выстраивание драматургии ролика, акценты, пауза и смена плана в нужную секунду — плюс опыт вести проект\n        и координировать команду в реальном времени.":
   "a feel for rhythm and holding attention,\n        an understanding of frame composition and of how an event unfolds in time. In motion this transfers directly:\n        building the drama of a video, accents, a pause and a cut at exactly the right second — plus experience running a project\n        and coordinating a team in real time.",
 "Режиссёрский пульт прямого эфира: мониторы с превью и микшер":
   "Live broadcast control desk: preview monitors and a switcher",

 "Мероприятия, на которых был режиссёром прямых трансляций": "Events I directed live broadcasts for",
 "Мероприятия, где был режиссёром трансляций": "Events I directed live broadcasts for",
 "Фестиваль GameДни": "Game/Days festival",
 "Фестиваль Стримфест": "Streamfest festival",
 "Фестиваль Игропром": "Igroprom festival",
 "Форматы, с которыми работаю": "Formats I work with",
 "Вертикаль 9:16": "Vertical 9:16",
 "1:1 и 4:5": "1:1 and 4:5",
 "Playable-ролики": "Playable ads",
 "Endcard и CTA-плашки": "End cards &amp; CTAs",
 "Субтитры и локализации": "Subtitles &amp; localisation",
 "Пакет адаптаций под каналы": "Adaptation packs per channel",
 "Шоурил и презентации": "Showreel &amp; presentations",
 "Образование и языки": "Education &amp; languages",
 "Образование": "Education",
 "Гомельский государственный политехнический колледж": "Gomel State Polytechnic College",
 "Механик · 2011 — 2015": "Mechanic · 2011 — 2015",
 "Языки": "Languages",
 "Русский": "Russian",
 "Родной": "Native",
 "· Motion Designer · Калинковичи, Беларусь · УНП: EB1687237":
   "· Motion Designer · Kalinkovichi, Belarus · UNP: EB1687237",
 "Павел Адась · Motion Designer": "Pavel Adas · Motion Designer",
 "УНП: EB1687237": "UNP: EB1687237",
 "Портфолио — по ссылке выше": "Portfolio — via the link above",
},
}

SWITCH_RU = '''  <div class="lang-switch" role="group" aria-label="Язык сайта">
    <span class="lang-switch__item is-active" aria-current="true">RU</span>
    <a class="lang-switch__item" href="{en_href}" hreflang="en" lang="en">EN</a>
  </div>
'''

SWITCH_EN = '''  <div class="lang-switch" role="group" aria-label="Site language">
    <a class="lang-switch__item" href="{ru_href}" hreflang="ru" lang="ru">RU</a>
    <span class="lang-switch__item is-active" aria-current="true">EN</span>
  </div>
'''

CREDIT_RU = 'Сайт создан с помощью AI-агента <a href="https://arena.ai" target="_blank" rel="noopener noreferrer">Arena.ai</a> и вайб-кодинга'
CREDIT_EN = 'This site was built with the <a href="https://arena.ai" target="_blank" rel="noopener noreferrer">Arena.ai</a> AI agent and vibe coding'


def add_head_alternates(html, ru_url, en_url):
    links = (f'<link rel="alternate" hreflang="ru" href="{ru_url}" />\n'
             f'<link rel="alternate" hreflang="en" href="{en_url}" />\n'
             f'<link rel="alternate" hreflang="x-default" href="{ru_url}" />\n')
    marker = '<meta name="theme-color" content="#060814" />'
    if marker in html:
        return html.replace(marker, marker + "\n" + links.rstrip("\n"), 1)
    return html.replace("</head>", links + "</head>", 1)


def main():
    os.makedirs(EN, exist_ok=True)
    pages = [("index.html", "index.html"), ("cases.html", "cases.html"), ("cv.html", "cv.html")]
    for name, _ in pages:
        src = os.path.join(DOCS, name)
        html = open(src, encoding="utf-8").read()

        for old, new in BLOCKS.get(name, []):
            html = replace_block(html, old, new, label=old[:50])
        html = replace_all(html, T[name])

        # пути к общим ресурсам — на уровень выше
        html = re.sub(r'href="styles\.css(\?[^"]*)?"', r'href="../styles.css\1"', html)
        html = re.sub(r'src="site\.js(\?[^"]*)?"', r'src="../site.js\1"', html)
        html = re.sub(r'(src|href)="assets/', r'\1="../assets/', html)

        # язык документа
        html = html.replace('<html lang="ru"', '<html lang="en"', 1)

        # переключатель и подпись пересоберутся заново (wire_lang.py)
        html = re.sub(r'[ \t]*<div class="lang-switch".*?</div>\n', '', html, flags=re.S)
        html = re.sub(r'[ \t]*<div class="footer__credit">.*?</div>\n', '', html, flags=re.S)

        out = os.path.join(EN, name)
        open(out, "w", encoding="utf-8").write(html)
        print(f"создан docs/en/{name}")

        left = [t.strip() for t in re.findall(r'>([^<>]+)<', re.sub(r'<script\b.*?</script>|<style\b.*?</style>', '', html, flags=re.S))
                if re.search("[А-Яа-яЁё]", t)]
        if left:
            print(f"  !! осталось кириллицы ({len(set(left))}): " + " | ".join(sorted(set(left))[:12]))


if __name__ == "__main__":
    main()
