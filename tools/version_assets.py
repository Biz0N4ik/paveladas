"""Проставляет ?v=<хеш> к styles.css и site.js во всех шести страницах.

Зачем: GitHub Pages отдаёт статику с кешем, и после правок браузер может
продолжать работать со старыми CSS/JS (именно так «пропадала» новая форма —
кнопка уводила в почтовый клиент старым site.js).

Хеш считается по содержимому файла, поэтому любое изменение CSS или JS
автоматически меняет адрес и браузер забирает свежую версию.

Запускать последним: build_en.py → wire_lang.py → version_assets.py
"""
import hashlib
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(ROOT, "docs")
PAGES = [
    "docs/index.html", "docs/cases.html", "docs/cv.html",
    "docs/en/index.html", "docs/en/cases.html", "docs/en/cv.html",
]


def digest(path):
    with open(os.path.join(ROOT, path), "rb") as f:
        return hashlib.sha1(f.read()).hexdigest()[:10]


def main():
    stamps = {"styles.css": digest("docs/styles.css"), "site.js": digest("docs/site.js")}
    changed = 0
    for page in PAGES:
        full = os.path.join(ROOT, page)
        html = open(full, encoding="utf-8").read()
        before = html
        for name, stamp in stamps.items():
            pattern = r'((?:href|src)="(?:\.\./)?' + re.escape(name) + r')(\?v=[0-9a-f]+)?"'
            html = re.sub(pattern, lambda m, s=stamp: m.group(1) + "?v=" + s + '"', html)
        if html != before:
            open(full, "w", encoding="utf-8").write(html)
            changed += 1
    print(f"версии: styles.css {stamps['styles.css']}, site.js {stamps['site.js']}; обновлено страниц: {changed}")


if __name__ == "__main__":
    main()
