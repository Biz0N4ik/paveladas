"""
Сборка PDF из index.html.

  python3 tools/build_pdf.py

Собирает единственный PDF — светлую версию для печати и отправки.
Светлая версия = html.light-doc + @media print (на экране остаётся тёмный дизайн).
"""
import os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = "file://" + os.path.join(ROOT, "docs", "index.html")
OUT = os.path.join(ROOT, "pdf", "pavel-adas-cv.pdf")
MARGINS = {"top": "12mm", "bottom": "14mm", "left": "13mm", "right": "13mm"}


def build(page, url, out):
    page.goto(url)
    page.wait_for_timeout(900)          # шрифты, картинки, подгонка ленты
    page.emulate_media(media="print")
    page.wait_for_timeout(300)
    page.pdf(path=out, format="A4", print_background=True, margin=MARGINS)
    print("готово:", os.path.relpath(out, ROOT), f"({os.path.getsize(out)//1024} КБ)")


def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1100, "height": 1400}, device_scale_factor=2)
        build(page, SRC, OUT)
        browser.close()


if __name__ == "__main__":
    main()
