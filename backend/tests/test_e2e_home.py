"""Browser tests of the home page and its brick figure (frontend/js/bricks-hero.js).

The figure draws, walks across its box without leaving it, stays still under reduced motion, disappears
cleanly without WebGL, and never widens a phone screen. Chromium renders WebGL in software
(--enable-unsafe-swiftshader, set in conftest.py); where WebGL 2 is still missing, the tests that need a
drawn figure are skipped with that reason. The home page needs no backend and no Supabase, so only the static frontend is
started (on 5500, unless already running). With E2E_SITE_URL set the tests run against that site.
"""

import base64
import sys
import time

import pytest

from tests.test_e2e import FRONTEND, SITE, REMOTE_SITE, _listening, _serve

FIGURE = ".hero-bricks"

# Decodes an element screenshot in the page and counts pixels that differ from the page background.
COUNT_INKED = """async (png) => {
  const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, 0, 0);
  const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
  const [r0, g0, b0] = [data[0], data[1], data[2]];
  let inked = 0;
  let sumX = 0;
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  const colours = new Set();
  for (let i = 0; i < data.length; i += 4) {
    if (Math.abs(data[i] - r0) + Math.abs(data[i + 1] - g0) + Math.abs(data[i + 2] - b0) > 30) {
      const x = (i / 4) % bitmap.width;
      const y = Math.floor(i / 4 / bitmap.width);
      inked++;
      sumX += x;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    colours.add((data[i] >> 4) << 8 | (data[i + 1] >> 4) << 4 | (data[i + 2] >> 4));
  }
  return { share: inked / (data.length / 4), colours: colours.size, centre: inked ? sumX / inked : -1,
           left, right, top, bottom, width: bitmap.width, height: bitmap.height };
}"""

NO_WEBGL = """(() => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    if (/webgl/i.test(String(kind))) return null;
    return original.call(this, kind, ...rest);
  };
})();"""


@pytest.fixture(scope="module")
def site():
    if REMOTE_SITE:
        yield SITE
        return
    if _listening(5500):
        time.sleep(1)  # a server another module just stopped is gone after this
    process = _serve(5500, [sys.executable, "-m", "http.server", "5500", "--bind", "127.0.0.1"], FRONTEND)
    yield SITE
    if process:
        process.terminate()
        process.wait(timeout=10)


@pytest.fixture(scope="module")
def webgl2(site, browser):
    """Skips a test that needs a drawn figure when this browser has no WebGL 2 at all."""
    context = browser.new_context()
    page = context.new_page()
    page.goto(f"{site}/index.html")
    available = page.evaluate("!!document.createElement('canvas').getContext('webgl2')")
    context.close()
    if not available:
        pytest.skip("WebGL 2 is unavailable in this browser, even in software")


def open_paused(page, site, width, height=800):
    """Opens the home page on a paused fake clock, so the test decides how much time passes."""
    page.set_viewport_size({"width": width, "height": height})
    page.clock.install(time=0)
    page.clock.pause_at(1000)
    page.goto(f"{site}/index.html")
    page.clock.run_for(50)
    page.locator(f"{FIGURE}[data-state=running]").wait_for(timeout=15000)


def watch_errors(page) -> list[str]:
    errors: list[str] = []
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.on("pageerror", lambda error: errors.append(str(error)))
    return errors


def inked(page, locator) -> dict:
    png = base64.b64encode(locator.screenshot(animations="disabled")).decode()
    return page.evaluate(COUNT_INKED, png)


def test_home_draws_a_moving_brick_figure_without_errors(site, webgl2, page):
    errors = watch_errors(page)
    page.goto(f"{site}/index.html")
    figure = page.locator(FIGURE)
    page.locator(f"{FIGURE}[data-state=running]").wait_for(timeout=15000)
    canvas = figure.locator("canvas")
    assert canvas.get_attribute("aria-hidden") == "true"
    box = canvas.bounding_box()
    assert box["width"] > 200 and box["height"] > 200

    drawn = inked(page, figure)
    assert drawn["share"] > 0.04, drawn  # the figure covers a fair part of its box
    assert drawn["colours"] > 20, drawn  # lit bricks in several colours, not a flat fill

    # It moves: the walk changes the picture within a second.
    first = figure.screenshot()
    page.wait_for_timeout(1000)
    assert figure.screenshot() != first

    # The headline is still the accessible content of the hero.
    page.get_by_role("heading", name="Plan your home before you meet your designer.").wait_for()
    assert errors == []


def test_reduced_motion_keeps_the_figure_still(site, webgl2, browser):
    context = browser.new_context(reduced_motion="reduce", viewport={"width": 1280, "height": 800})
    page = context.new_page()
    errors = watch_errors(page)
    page.goto(f"{site}/index.html")
    figure = page.locator(FIGURE)
    page.locator(f"{FIGURE}[data-state=static]").wait_for(timeout=15000)
    assert inked(page, figure)["share"] > 0.04
    first = figure.screenshot()
    page.wait_for_timeout(1000)
    assert figure.screenshot() == first
    assert errors == []
    context.close()


def test_without_webgl_the_hero_keeps_its_text_and_drops_the_figure(site, page):
    errors = watch_errors(page)
    page.add_init_script(NO_WEBGL)
    page.goto(f"{site}/index.html")
    page.locator(FIGURE).wait_for(state="detached", timeout=15000)
    assert page.get_by_role("heading", name="Plan your home before you meet your designer.").is_visible()
    assert page.locator(".hero p").is_visible()
    assert page.locator(".hero canvas").count() == 0
    assert errors == []


def test_without_webgl2_only_the_figure_goes(site, page):
    """A browser with WebGL 1 but no WebGL 2 (three.js needs 2) also falls back quietly."""
    errors = watch_errors(page)
    page.add_init_script(NO_WEBGL.replace("/webgl/i", "/webgl2/i"))
    page.goto(f"{site}/index.html")
    page.locator(FIGURE).wait_for(state="detached", timeout=15000)
    assert page.get_by_role("heading", name="Plan your home before you meet your designer.").is_visible()
    assert errors == []


@pytest.mark.parametrize("width", [320, 375, 768, 1280])
def test_home_never_scrolls_sideways(site, page, width):
    page.set_viewport_size({"width": width, "height": 812})
    page.goto(f"{site}/index.html")
    page.locator(f"{FIGURE}[data-state]").wait_for(timeout=15000)
    assert page.evaluate("document.scrollingElement.scrollWidth <= window.innerWidth")
    box = page.locator(FIGURE).bounding_box()
    assert box["x"] >= 0 and box["x"] + box["width"] <= width


def test_phone_stacks_the_figure_under_the_text(site, webgl2, page):
    page.set_viewport_size({"width": 375, "height": 812})
    page.goto(f"{site}/index.html")
    page.locator(f"{FIGURE}[data-state=running]").wait_for(timeout=15000)
    text = page.locator(".hero p").bounding_box()
    figure = page.locator(FIGURE).bounding_box()
    assert figure["y"] >= text["y"] + text["height"] - 1
    assert 200 <= figure["height"] <= 280


def test_desktop_puts_the_figure_beside_the_text(site, webgl2, page):
    page.set_viewport_size({"width": 1280, "height": 800})
    page.goto(f"{site}/index.html")
    page.locator(f"{FIGURE}[data-state=running]").wait_for(timeout=15000)
    heading = page.locator(".hero h1").bounding_box()
    figure = page.locator(FIGURE).bounding_box()
    assert figure["x"] >= heading["x"] + heading["width"] - 1
    assert 320 <= figure["height"] <= 400


def test_hidden_tab_pauses_and_resumes(site, webgl2, page):
    page.goto(f"{site}/index.html")
    figure = page.locator(FIGURE)
    page.locator(f"{FIGURE}[data-state=running]").wait_for(timeout=15000)
    page.evaluate("""() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
    }""")
    page.locator(f"{FIGURE}[data-state=paused]").wait_for(timeout=5000)
    page.evaluate("""() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange'));
    }""")
    page.locator(f"{FIGURE}[data-state=running]").wait_for(timeout=5000)
    assert figure.locator("canvas").count() == 1


def test_scrolled_out_of_view_pauses(site, webgl2, page):
    page.set_viewport_size({"width": 1280, "height": 400})
    page.goto(f"{site}/index.html")
    page.locator(f"{FIGURE}[data-state=running]").wait_for(timeout=15000)
    page.evaluate("document.body.style.paddingBottom = '3000px'; window.scrollTo(0, 2500)")
    page.locator(f"{FIGURE}[data-state=paused]").wait_for(timeout=5000)
    page.evaluate("window.scrollTo(0, 0)")
    page.locator(f"{FIGURE}[data-state=running]").wait_for(timeout=5000)


def test_resizing_keeps_the_canvas_matched_to_its_box(site, webgl2, page):
    page.set_viewport_size({"width": 1280, "height": 800})
    page.goto(f"{site}/index.html")
    page.locator(f"{FIGURE}[data-state=running]").wait_for(timeout=15000)
    for width in (900, 375, 1280):
        page.set_viewport_size({"width": width, "height": 800})
        page.wait_for_function(
            """() => {
                const box = document.querySelector('.hero-bricks');
                const canvas = box.querySelector('canvas');
                const ratio = Math.min(window.devicePixelRatio, 2);
                return Math.abs(canvas.width - Math.round(box.clientWidth * ratio)) <= 2
                    && Math.abs(canvas.height - Math.round(box.clientHeight * ratio)) <= 2;
            }""",
            timeout=5000,
        )


@pytest.mark.parametrize("width", [375, 900, 1280])
def test_the_figure_walks_and_bursts_without_leaving_its_box(site, webgl2, page, width):
    errors = watch_errors(page)
    open_paused(page, site, width)
    figure = page.locator(FIGURE)
    centres = []
    for _ in range(26):  # 10.4 s: more than one burst loop, and a turn at an edge
        page.clock.run_for(400)
        frame = inked(page, figure)
        assert frame["share"] > 0.005, frame
        assert frame["left"] > 0 and frame["right"] < frame["width"] - 1, f"touches a side: {frame}"
        assert frame["top"] > 0 and frame["bottom"] < frame["height"] - 1, f"touches the top or bottom: {frame}"
        centres.append(frame["centre"])
    travel = max(centres) - min(centres)
    assert travel > frame["width"] * 0.2, f"walked only {travel:.0f} px across a {frame['width']} px box"
    assert errors == []


def test_reassembled_figure_is_back_in_one_piece(site, webgl2, page):
    """After a full burst loop the figure is whole again: as compact as before the burst."""
    open_paused(page, site, 1280)
    figure = page.locator(FIGURE)
    page.clock.run_for(1000)
    before = inked(page, figure)
    page.clock.run_for(4000)  # mid-burst
    burst = inked(page, figure)
    page.clock.run_for(3800)  # landed again (loop of 8 s)
    after = inked(page, figure)
    height = lambda f: f["bottom"] - f["top"]
    assert height(burst) > height(before) * 1.05 or (burst["right"] - burst["left"]) > (before["right"] - before["left"]) * 1.2
    assert abs(height(after) - height(before)) <= max(6, height(before) * 0.05), (before, after)
