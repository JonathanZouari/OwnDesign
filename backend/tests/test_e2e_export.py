"""Browser tests of exporting a plan from the editor. A guest with a local draft: no Supabase, no backend.

A static server of its own serves this checkout, and the Supabase settings file is replaced by made-up values.
"""

import json
import re
import socket
import struct
import subprocess
import sys
import time
from pathlib import Path

import pytest

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"
PORT = 5613
SITE = f"http://127.0.0.1:{PORT}"
CONFIG = """export const config = { apiUrl: "http://127.0.0.1:1", supabaseUrl: "http://127.0.0.1:1",
  supabasePublishableKey: "sb_publishable_test" };"""

NAME = "הדירה <b>שלי</b> / ניסיון"
PLAN = {
    "schema": 1,
    "units": "cm",
    "rooms": [{"id": "r1", "name": "<img src=x onerror=alert(1)>", "type": "living",
               "outline": [[0, 0], [600, 0], [600, 400], [0, 400]]}],
    "walls": [
        {"id": "w1", "x1": 0, "y1": 0, "x2": 600, "y2": 0, "thickness": 20, "kind": "exterior"},
        {"id": "w2", "x1": 600, "y1": 0, "x2": 600, "y2": 400, "thickness": 10, "kind": "partition"},
    ],
    "openings": [{"id": "o1", "wallId": "w1", "type": "door", "offset": 160, "width": 80}],
    "furniture": [{"id": "f1", "type": "sofa", "x": 300, "y": 250, "w": 200, "d": 90, "rotation": 30}],
}
EMPTY = {"schema": 1, "units": "cm", "rooms": [], "walls": [], "openings": [], "furniture": []}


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
    page.on("console", lambda m: m.type == "error" and "favicon" not in m.location.get("url", "") and found.append(m.text))
    page.on("dialog", lambda dialog: (found.append(f"alert: {dialog.message}"), dialog.dismiss()))
    return found


def open_editor(page, site, plan=PLAN):
    page.route("**/js/config.js", lambda route: route.fulfill(content_type="text/javascript", body=CONFIG))
    draft = json.dumps({"name": NAME, "property_type": "existing", "plan": plan})
    page.add_init_script(f"localStorage.setItem('od.draft', {json.dumps(draft)});"
                         "window.printed = 0; window.print = () => { window.printed++; };")
    page.goto(f"{site}/editor.html")
    page.locator("#tools button").first.wait_for()


def export(page, format_: str, paper: str = "A4"):
    page.get_by_role("button", name="ייצוא התוכנית").click()
    page.locator(f"#export-dialog input[value={format_}]").check()
    if format_ != "dxf":
        page.locator(f"#export-dialog input[value={paper}]").check()
    page.locator("#export-go").click()


def download(page, format_: str, paper: str = "A4"):
    with page.expect_download(timeout=30000) as info:
        export(page, format_, paper)
    item = info.value
    return item.suggested_filename, Path(item.path()).read_bytes()


@pytest.mark.parametrize("paper,size", [("A4", (3508, 2480)), ("A3", (4961, 3508))])
def test_png_has_the_page_size_at_300_dpi_and_a_drawing(site, page, errors, paper, size):
    open_editor(page, site)
    name, data = download(page, "png", paper)
    assert re.fullmatch(r"הדירה b שלי b ניסיון-\d{4}-\d{2}-\d{2}\.png", name), name
    assert data[:8] == b"\x89PNG\r\n\x1a\n"
    assert struct.unpack(">II", data[16:24]) == size  # landscape: the plan is wider than tall
    assert data[37:41] == b"pHYs" and struct.unpack(">I", data[41:45])[0] == 11811
    assert len(data) > 30_000, "a blank page compresses far smaller"
    assert errors == []


def test_dxf_download_holds_the_layers_and_no_names(site, page, errors):
    open_editor(page, site)
    name, data = download(page, "dxf")
    text = data.decode("ascii")
    assert name.endswith(".dxf") and text.endswith("0\r\nEOF\r\n")
    for layer in ("WALLS", "OPENINGS", "FURNITURE", "NOTES"):
        assert f"8\r\n{layer}\r\n" in text
    assert "onerror" not in text and errors == []


def test_pdf_prints_one_page_with_only_the_plan(site, page, errors):
    open_editor(page, site)
    export(page, "pdf")
    page.wait_for_function("window.printed === 1")
    sheet = page.locator("#print-sheet")
    shown = sheet.locator("text").all_text_contents()
    assert "<img src=x onerror=alert(1)>" in shown and NAME in shown
    assert any("לא לביצוע" in t for t in shown) and any("אינו מובטח" in t for t in shown)
    assert any("טיוטה" in t for t in shown) and sheet.locator("img, .grid-major, .handle").count() == 0
    pdf = page.pdf(prefer_css_page_size=True, print_background=True)
    assert len(re.findall(rb"/Type\s*/Page[^s]", pdf)) == 1
    box = re.search(rb"/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]", pdf)
    assert float(box[1]) > float(box[2]) and abs(float(box[1]) - 842) < 3
    page.evaluate("window.dispatchEvent(new Event('afterprint'))")
    assert sheet.count() == 0 and page.locator("body.printing-plan").count() == 0
    assert errors == []


def test_repeated_exports_work_and_leave_nothing_behind(site, page, errors):
    open_editor(page, site)
    first = download(page, "dxf")[1]
    assert download(page, "dxf")[1] == first
    export(page, "pdf")
    export(page, "pdf")
    page.wait_for_function("window.printed === 2")
    assert page.locator("#print-sheet").count() == 1 and errors == []


def test_empty_plan_says_so_and_opens_nothing(site, page):
    open_editor(page, site, EMPTY)
    page.get_by_role("button", name="ייצוא התוכנית").click()
    page.get_by_text("אין עדיין מה לייצא").wait_for()
    assert not page.locator("#export-dialog").is_visible()


def test_cancel_and_escape_export_nothing(site, page):
    open_editor(page, site)
    downloads = []
    page.on("download", lambda item: downloads.append(item))
    download(page, "dxf")
    for close in (lambda: page.locator("#export-cancel").click(), lambda: page.keyboard.press("Escape")):
        page.get_by_role("button", name="ייצוא התוכנית").click()
        close()
        page.locator("#export-dialog").wait_for(state="hidden")
    page.wait_for_timeout(500)
    assert len(downloads) == 1


def test_paper_is_off_for_dxf_and_the_keyboard_works(site, page, errors):
    open_editor(page, site)
    page.get_by_role("button", name="ייצוא התוכנית").focus()
    page.keyboard.press("Enter")
    page.locator("#export-dialog input[value=dxf]").check()
    assert page.locator("#export-paper input").first.is_disabled()
    page.locator("#export-dialog input[value=pdf]").check()
    assert page.locator("#export-paper input").first.is_enabled() and "ההדפסה" in page.locator("#export-go").inner_text()
    page.locator("#export-dialog input[value=dxf]").check()
    with page.expect_download() as info:
        page.locator("#export-go").press("Enter")
    assert info.value.suggested_filename.endswith(".dxf") and errors == []


@pytest.mark.parametrize("width", [320, 375])
def test_narrow_screens_reach_the_export_button(site, page, width):
    page.set_viewport_size({"width": width, "height": 720})
    open_editor(page, site)
    for selector in ("#export", "#save"):
        box = page.locator(selector).bounding_box()
        assert box["x"] >= 0 and box["x"] + box["width"] <= width, (selector, box)
    download(page, "dxf")
