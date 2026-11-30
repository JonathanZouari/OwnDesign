"""Browser tests of the marble figure on the home page. They need only the static site: no Supabase.

A server of its own on its own port, so it always serves this checkout.
"""

import socket
import subprocess
import sys
import time
from pathlib import Path

import pytest

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"
PORT = 5611
SITE = f"http://127.0.0.1:{PORT}"


@pytest.fixture(scope="module")
def site():
    process = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"],
        cwd=FRONTEND, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    deadline = time.monotonic() + 30
    while True:
        with socket.socket() as probe:
            if probe.connect_ex(("127.0.0.1", PORT)) == 0:
                break
        assert process.poll() is None and time.monotonic() < deadline, "static server did not start"
        time.sleep(0.2)
    yield SITE
    process.terminate()


@pytest.fixture
def errors(page):
    found = []
    page.on("pageerror", lambda error: found.append(str(error)))
    page.on("console", lambda message: message.type == "error" and "favicon" not in message.location.get("url", "") and found.append(message.text))
    return found


def figure(page):
    return page.locator("#marbles")


def wait_state(page, state: str):
    page.locator(f"#marbles[data-state={state}]").wait_for(timeout=6000)


def painted(page) -> int:
    """How many sampled pixels of the canvas have something drawn on them."""
    return page.evaluate(
        """() => {
            const c = document.querySelector('#marbles canvas');
            const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            let n = 0;
            for (let i = 3; i < data.length; i += 4 * 17) if (data[i] > 0) n++;
            return n;
        }"""
    )


def snapshot(page) -> str:
    return page.evaluate("document.querySelector('#marbles canvas').toDataURL()")


def test_figure_is_drawn_next_to_the_existing_content(site, page, errors):
    page.goto(f"{site}/index.html")
    wait_state(page, "idle")
    assert painted(page) > 100
    assert page.get_by_role("button", name="דמות מגולות").is_visible()
    assert page.get_by_role("link", name="התחילו לעצב").is_visible()
    assert errors == []


def test_figure_turns_gently_while_idle(site, page):
    page.goto(f"{site}/index.html")
    wait_state(page, "idle")
    first = snapshot(page)
    page.wait_for_timeout(600)
    assert snapshot(page) != first and figure(page).get_attribute("data-state") == "idle"


def test_click_bursts_rebuilds_and_can_be_repeated(site, page, errors):
    page.goto(f"{site}/index.html")
    wait_state(page, "idle")
    for _ in range(2):
        figure(page).click()
        wait_state(page, "burst")
        figure(page).click()  # a second click mid-animation changes nothing
        wait_state(page, "rebuild")
        figure(page).click()
        assert figure(page).get_attribute("data-state") == "rebuild"
        wait_state(page, "idle")
    assert painted(page) > 100 and errors == []


@pytest.mark.parametrize("key", ["Enter", "Space"])
def test_keyboard_starts_the_animation(site, page, key):
    page.goto(f"{site}/index.html")
    wait_state(page, "idle")
    figure(page).focus()
    page.keyboard.press(key)
    wait_state(page, "burst")
    wait_state(page, "idle")


def test_reduced_motion_keeps_the_figure_still(site, page, errors):
    page.emulate_media(reduced_motion="reduce")
    page.goto(f"{site}/index.html")
    wait_state(page, "idle")
    first = snapshot(page)
    figure(page).click()
    page.wait_for_timeout(600)
    assert figure(page).get_attribute("data-state") == "idle" and snapshot(page) == first
    assert painted(page) > 100 and errors == []


@pytest.mark.parametrize("width", [320, 375, 1280])
def test_no_horizontal_overflow(site, page, width):
    page.set_viewport_size({"width": width, "height": 800})
    page.goto(f"{site}/index.html")
    wait_state(page, "idle")
    assert not page.evaluate("document.documentElement.scrollWidth > window.innerWidth")
    figure(page).click()
    wait_state(page, "rebuild")
    assert not page.evaluate("document.documentElement.scrollWidth > window.innerWidth")


def test_page_still_works_without_canvas(site, page, errors):
    page.add_init_script("HTMLCanvasElement.prototype.getContext = () => null")
    page.goto(f"{site}/index.html")
    page.get_by_role("link", name="התחילו לעצב").wait_for()
    page.wait_for_timeout(300)
    assert not figure(page).is_visible() and errors == []
