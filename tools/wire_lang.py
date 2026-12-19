#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Добавляет переключатель языка, hreflang и подпись «сделано с Arena.ai» на все страницы."""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(ROOT, "docs")
BASE = "https://biz0n4ik.github.io/paveladas"

SWITCH_RU = '''  <div class="lang-switch" role="group" aria-label="Язык сайта">
    <span class="lang-switch__item is-active" aria-current="true">RU</span>
    <a class="lang-switch__item" href="{en}" hreflang="en" lang="en">EN</a>
  </div>
'''
SWITCH_EN = '''  <div class="lang-switch" role="group" aria-label="Site language">
    <a class="lang-switch__item" href="{ru}" hreflang="ru" lang="ru">RU</a>
    <span class="lang-switch__item is-active" aria-current="true">EN</span>
  </div>
'''
CREDIT_RU = ('<div class="footer__credit">Сайт создан с помощью AI-агента '
             '<a href="https://arena.ai" target="_blank" rel="noopener noreferrer">Arena.ai</a> и вайб-кодинга</div>')
CREDIT_EN = ('<div class="footer__credit">This site was built with the '
             '<a href="https://arena.ai" target="_blank" rel="noopener noreferrer">Arena.ai</a> AI agent and vibe coding</div>')


def head_links(ru_url, en_url):
    return (f'<link rel="canonical" href="{ru_url}" />\n'
            f'<link rel="alternate" hreflang="ru" href="{ru_url}" />\n'
            f'<link rel="alternate" hreflang="en" href="{en_url}" />\n'
            f'<link rel="alternate" hreflang="x-default" href="{ru_url}" />')


def process(path, is_en, alt_hrefs):
    html = open(path, encoding="utf-8").read()
    name = os.path.basename(path)

    # 1. переключатель языка — перед кнопкой в навигации
    if 'class="lang-switch"' not in html:
        sw = (SWITCH_EN if is_en else SWITCH_RU).format(**alt_hrefs)
        m = re.search(r'[ \t]*<(?:button|a) class="nav__cta"', html)
        if not m:
            print(f"  !! не найдена кнопка nav__cta в {path}")
        else:
            html = html[:m.start()] + sw + html[m.start():]

    # 2. подпись в футере
    if 'footer__credit' not in html:
        credit = "  " + (CREDIT_EN if is_en else CREDIT_RU) + "\n"
        idx = html.rfind("</footer>")
        html = html[:idx] + credit + html[idx:]

    # 3. hreflang / canonical
    if 'hreflang="x-default"' not in html:
        ru_url = f"{BASE}/{name}"
        en_url = f"{BASE}/en/{name}"
        links = head_links(ru_url, en_url)
        marker = '<meta name="theme-color" content="#060814" />'
        if marker in html:
            html = html.replace(marker, marker + "\n" + links, 1)
        else:
            html = html.replace("</head>", links + "\n</head>", 1)

    open(path, "w", encoding="utf-8").write(html)
    print(f"обновлён {os.path.relpath(path, ROOT)}")


for name in ["index.html", "cases.html", "cv.html"]:
    process(os.path.join(DOCS, name), False, {"en": f"en/{name}"})
    process(os.path.join(DOCS, "en", name), True, {"ru": f"../{name}"})
