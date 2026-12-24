"""Capture the light theme from a local demo build using fictitious answers."""
import argparse
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:5852/#/"


def shoot(name, delay=380):
    page.wait_for_timeout(delay)
    page.evaluate("document.fonts.ready")
    page.screenshot(path=str(args.output / (name + ".png")), animations="disabled", caret="hide")
    print(name, flush=True)


def visit(path):
    page.goto(URL + path, timeout=60000)
    page.wait_for_selector("#root > *")
    page.wait_for_timeout(650)


def next_step():
    page.locator(".tabbar__create:not([data-action=plus])").last.click()
    page.wait_for_timeout(500)


def launch(path):
    visit(path)
    page.locator(".settings-actions").first.wait_for()
    if path == "tasks/smer":
        page.get_by_text("Вести дневник", exact=True).first.click()
        page.wait_for_timeout(500)
    page.wait_for_timeout(380)
    page.locator('.tabbar [aria-label="Отправить"]').click()
    # Choose the local run action without selecting a recipient.
    page.get_by_label("Пройти", exact=True).last.click()
    page.wait_for_timeout(750)
    next_step()


def library():
    visit("")
    page.locator('.tabbar [aria-label="Диагностика"]').last.click()
    shoot("tests", 950)
    field = page.locator(".library-page .search-field input, .library-page .search-field textarea").first
    field.click()
    page.wait_for_timeout(550)
    field.fill("тревожность")
    shoot("search", 850)

    page.reload()
    page.wait_for_timeout(1000)
    page.locator('.tabbar [aria-label="Задания"]').last.click()
    shoot("tasks", 950)
    page.locator(".library-page__page").evaluate_all("""els => {
        const active = els.find(el => Math.abs(el.getBoundingClientRect().x) < 1)
        active.scrollTop = 629
    }""")
    shoot("tasks2", 650)


def test():
    launch("tests/gad7")
    for i, answer in enumerate([1, 1, 2, 1, 0, 1, 1]):
        shoot(f"q{i}", 220)
        page.locator(".test-run label.blank-answer").nth(answer).click()
        # The selected option is visible briefly before automatic navigation.
        shoot(f"a{i}", 42)
        page.wait_for_timeout(550)
    next_step()
    page.locator(".cc-scale").first.wait_for()
    page.wait_for_timeout(1000)
    page.locator(".cc-scale").first.evaluate("""el => {
        let box = el.parentElement
        while (box.scrollHeight <= box.clientHeight || !['auto','scroll'].includes(getComputedStyle(box).overflowY)) {
            box = box.parentElement
        }
        box.scrollTop += el.getBoundingClientRect().top - 159
    }""")
    shoot("score", 850)


def diary():
    launch("tasks/smer")
    responses = [
        "Завтра я выступаю перед командой.",
        "А если я всё забуду?",
        "Тревога",
        "Сердце забилось быстрее. Я ещё раз просмотрела слайды.",
    ]
    for i, answer in enumerate(responses):
        shoot(f"d{i}")
        field = page.locator(".exercise-stage .prose-editor").first
        field.click()
        page.keyboard.insert_text(answer)
        field.blur()
        shoot(f"w{i}")
        if i == 2:
            slider = page.locator(".exercise-stage input[type=range]").first
            for value in range(2, 8):
                slider.fill(str(value))
                shoot(f"r{value}", 250)
        if i < 3:
            next_step()


scenes = {"library": library, "test": test, "diary": diary}
parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
parser.add_argument("--scene", choices=scenes)
args = parser.parse_args()
args.output.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for name, capture in scenes.items():
        if args.scene and name != args.scene:
            continue
        page = browser.new_page(viewport={"width": 390, "height": 816}, device_scale_factor=2,
                                reduced_motion="reduce", locale="ru-RU", color_scheme="light")
        page.add_init_script("localStorage.setItem('seans-bg-color','white')")
        page.set_default_timeout(15000)
        capture()
        page.context.close()
    browser.close()
