"""Exercise the running Streamlit and FastAPI applications in Chromium."""

import base64
import os
from pathlib import Path

import httpx
from playwright.sync_api import expect, sync_playwright

from tests.test_paycurve import PROFILE

WEB = os.environ.get("PAYCURVE_TEST_WEB", "http://127.0.0.1:8501")
API = os.environ.get("PAYCURVE_TEST_API", "http://127.0.0.1:8000")
OFFLINE = os.environ.get("PAYCURVE_TEST_OFFLINE")
SHOTS = Path(__file__).resolve().parents[1] / "docs" / "screenshots"
VIEWPORTS = (
    (1920, 1080), (1440, 900), (1366, 768), (1280, 720), (1024, 768),
    (768, 1024), (430, 932), (390, 844), (375, 812), (320, 568),
)
PAGES = (
    ("Dashboard", "Salary Intelligence Dashboard", "dashboard"),
    ("Salary Predictor", "Salary Predictor", "salary-predictor"),
    ("Career Growth", "Career Growth Simulator", "career-growth"),
    ("Role Explorer", "Role & Salary Explorer", "role-explorer"),
    ("Compensation Analytics", "Compensation Analytics", "compensation-analytics"),
    ("Model Intelligence", "Model Intelligence", "model-intelligence"),
)
FRAME = "iframe[title$='.paycurve_ui']"


def record_errors(page, errors):
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.on("response", lambda response: errors.append(f"{response.status} {response.url}")
            if response.status >= 400 else None)


def open_app(page, url=WEB):
    page.goto(url, wait_until="domcontentloaded")
    return page.frame_locator(FRAME)


def navigate(frame, name, heading, small=False):
    if small:
        frame.get_by_role("button", name="Open navigation").click()
    frame.get_by_role("navigation").get_by_role("button", name=name, exact=True).click()
    expect(frame.get_by_role("heading", name=heading, exact=True)).to_be_visible()
    if small:
        expect(frame.get_by_role("navigation")).to_be_hidden()


def snapshot(page, name):
    if os.environ.get("PAYCURVE_CAPTURE_SCREENSHOTS") == "1":
        SHOTS.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=SHOTS / f"{name}.jpg", type="jpeg", quality=86, animations="disabled")


def scroll_top(frame):
    frame.locator(".app-shell").evaluate("(shell) => shell.scrollTo({top: 0, behavior: 'instant'})")


def desktop_checks(page, frame, api):
    expect(frame.get_by_text("Backend connected", exact=True)).to_be_visible(timeout=80_000)
    expect(page).to_have_title("PayCurve | Salary Intelligence")
    for icon in (page.locator('head link[rel~="icon"]').last, frame.locator('head link[rel~="icon"]').last):
        url = icon.evaluate("(element) => element.href")
        if url.startswith("data:image/svg+xml;base64,"):
            svg = base64.b64decode(url.split(",", 1)[1]).decode()
        else:
            response = page.request.get(url)
            assert response.ok, url
            svg = response.text()
        assert 'viewBox="0 0 44 44"' in svg
    if os.environ.get("PAYCURVE_TEST_DARK_HOST") == "1":
        expect(frame.locator("body")).to_have_css("background-color", "rgb(14, 17, 23)")
    expect(frame.get_by_text("6,698", exact=True)).to_be_visible()
    expect(frame.locator(".recharts-bar-rectangle path").first).to_be_visible()
    snapshot(page, PAGES[0][2])
    frame.get_by_role("button", name="Dataset information").click()
    expect(frame.get_by_role("dialog")).to_contain_text("6,704")
    frame.get_by_role("button", name="Close", exact=True).click()
    frame.get_by_role("button", name="Application information").click()
    expect(frame.get_by_role("dialog")).to_contain_text("About PayCurve")
    page.keyboard.press("Escape")
    expect(frame.get_by_role("dialog")).to_be_hidden()

    prediction = api.post("/predict", json=PROFILE)
    prediction.raise_for_status()
    expected = f"{prediction.json()['predicted_salary']:,.0f}"
    frame.get_by_role("button", name="Predict Salary", exact=True).click()
    expect(frame.locator(".quick-result")).to_contain_text(expected)

    navigate(frame, *PAGES[1][:2])
    frame.get_by_label("Age", exact=True).fill("99")
    frame.get_by_role("button", name="Generate Salary Estimate").click()
    expect(frame.locator(".prediction-result")).to_have_count(0)
    assert not frame.get_by_label("Age", exact=True).evaluate("(input) => input.validity.valid")
    frame.get_by_label("Age", exact=True).fill("25")
    frame.get_by_label("Years of experience", exact=True).fill("30")
    frame.get_by_role("button", name="Generate Salary Estimate").click()
    expect(frame.get_by_role("alert")).to_contain_text("starting age")
    frame.get_by_role("button", name="Reset form").click()
    expect(frame.get_by_label("Age", exact=True)).to_have_value("34")
    frame.locator("#role").click()
    frame.get_by_role("textbox", name="Search job titles").fill("no matching role")
    expect(frame.get_by_text("No matching job titles")).to_be_visible()
    page.keyboard.press("Escape")
    expect(frame.get_by_role("textbox", name="Search job titles")).to_have_count(0)
    frame.get_by_role("button", name="Generate Salary Estimate").click()
    expect(frame.locator(".prediction-result")).to_contain_text(expected)
    scroll_top(frame)
    snapshot(page, PAGES[1][2])

    navigate(frame, *PAGES[2][:2])
    expect(frame.locator(".scenario-card")).to_have_count(3, timeout=12_000)
    expect(frame.locator(".recharts-area-area")).to_be_visible()
    expect(frame.locator(".profile-stat")).to_contain_text(expected)
    scroll_top(frame)
    snapshot(page, PAGES[2][2])
    frame.get_by_label("Experience", exact=True).fill("12")
    frame.get_by_role("button", name="Recalculate").click()
    scenario = api.post("/career-scenarios", json={**PROFILE, "years_of_experience": 12}).json()
    expect(frame.locator(".profile-stat")).to_contain_text(f"{scenario['baseline']['predicted_salary']:,.0f}")

    navigate(frame, *PAGES[3][:2])
    expect(frame.locator(".role-hero")).to_contain_text("Software Engineer", timeout=12_000)
    expect(frame.locator(".recharts-scatter-symbol").first).to_be_visible()
    scroll_top(frame)
    snapshot(page, PAGES[3][2])
    frame.locator("#explorer-role").click()
    frame.get_by_role("textbox", name="Search job titles").fill("Data Analyst")
    frame.locator(".search-options").get_by_role("button", name="Data Analyst", exact=True).click()
    expect(frame.locator(".role-hero")).to_contain_text("Data Analyst")
    frame.get_by_label("Gender (descriptive)").select_option("Female")
    frame.get_by_label("Minimum Experience range", exact=True).fill("5")
    frame.locator(".role-chips").get_by_role("button", name="Software Engineer", exact=True).click()
    results = api.get("/roles", params=[
        ("job_title", "Data Analyst"), ("gender", "Female"), ("experience_min", "5"),
        ("compare", "Data Analyst"), ("compare", "Data Scientist"),
    ]).json()
    expect(frame.locator(".role-metrics div").first.locator("strong")).to_have_text(
        str(results["selected"]["record_count"]))
    expect(frame.get_by_text(f"Data Analyst ({results['selected']['record_count']} records)", exact=False)).to_be_visible()

    navigate(frame, *PAGES[4][:2])
    expect(frame.locator(".filter-summary")).to_contain_text("6,698")
    expect(frame.locator(".recharts-line-curve").first).to_be_visible()
    scroll_top(frame)
    snapshot(page, PAGES[4][2])
    frame.get_by_label("Education level", exact=True).select_option("Master's")
    frame.get_by_label("Minimum Experience range", exact=True).fill("2")
    frame.get_by_role("button", name="Apply filters").click()
    filtered = api.get("/analytics", params={"education_level": "Master's", "experience_min": 2}).json()
    expect(frame.locator(".filter-summary")).to_contain_text(f"{filtered['record_count']:,}")
    expect(frame.locator(".insight-list")).to_contain_text(f"{filtered['record_count']:,} records")
    frame.get_by_label("Minimum Age range", exact=True).fill("21")
    frame.get_by_label("Maximum Age range", exact=True).fill("21")
    frame.get_by_label("Minimum Experience range", exact=True).fill("30")
    frame.get_by_role("button", name="Apply filters").click()
    expect(frame.get_by_role("heading", name="No matching records")).to_be_visible()
    expect(frame.locator(".analytics-grid")).to_have_count(0)
    frame.get_by_role("button", name="Reset filters").click()
    expect(frame.locator(".filter-summary")).to_contain_text("6,698")

    navigate(frame, *PAGES[5][:2])
    expect(frame.get_by_text("0.782", exact=True)).to_be_visible()
    expect(frame.locator(".recharts-scatter-symbol")).to_have_count(678)
    scroll_top(frame)
    snapshot(page, PAGES[5][2])


def responsive_checks(page, frame):
    for width, height in VIEWPORTS:
        page.set_viewport_size({"width": width, "height": height})
        expect(page.locator(FRAME)).to_have_css("height", f"{height}px")
        for name, heading, _ in PAGES:
            navigate(frame, name, heading, width <= 1024)
            if name == "Career Growth":
                expect(frame.locator(".scenario-card")).to_have_count(3)
            if name == "Role Explorer":
                expect(frame.locator(".role-hero")).to_be_visible()
            expect(frame.locator(".app-shell")).to_have_css("background-color", "rgb(247, 249, 252)")
            expect(frame.get_by_role("heading", level=1)).to_have_css("color", "rgb(20, 37, 61)")
            frame.locator("body").evaluate("() => document.fonts.ready")
            dimensions = frame.locator(".app-shell").evaluate("""(shell) => ({
                width: shell.clientWidth,
                scrollWidth: shell.scrollWidth,
                height: shell.scrollHeight,
                viewport: window.innerHeight
            })""")
            assert dimensions["scrollWidth"] <= dimensions["width"] + 1, (width, height, name, dimensions)
            assert dimensions["viewport"] == height, (width, height, name, dimensions)
            assert page.evaluate("document.scrollingElement.scrollHeight === window.innerHeight"), (width, height)
            if dimensions["height"] > height:
                frame.locator(".app-shell").evaluate("""(shell) => new Promise((resolve) => {
                    requestAnimationFrame(() => {
                        shell.scrollTo({top: shell.scrollHeight, behavior: 'instant'});
                        requestAnimationFrame(resolve);
                    });
                })""")
                remaining = frame.locator(".app-shell").evaluate(
                    "(shell) => shell.scrollHeight - shell.clientHeight - shell.scrollTop"
                )
                assert abs(remaining) <= 2, (width, height, name, remaining)
                assert abs(frame.locator(".topbar").evaluate("(bar) => bar.getBoundingClientRect().top")) <= 1
        if width == 390:
            navigate(frame, *PAGES[1][:2], small=True)
            snapshot(page, "mobile")
        print(f"Verified six pages at {width} × {height}")


def input_scroll_checks(browser, page, frame):
    page.set_viewport_size({"width": 1440, "height": 900})
    navigate(frame, *PAGES[0][:2])
    page.mouse.move(270, 500)
    page.mouse.wheel(0, 500)
    wait_for_scroll(page)
    mobile = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True)
    app = open_app(mobile)
    expect(app.get_by_text("Backend connected", exact=True)).to_be_visible()
    app.get_by_role("button", name="Open navigation").tap()
    app.get_by_role("navigation").get_by_role("button", name="Salary Predictor").tap()
    app.locator("#role").tap()
    app.get_by_role("textbox", name="Search job titles").fill("Data Analyst")
    app.locator(".search-options").get_by_role("button", name="Data Analyst", exact=True).tap()
    expect(app.locator("#role")).to_contain_text("Data Analyst")
    touch = mobile.context.new_cdp_session(mobile)
    touch.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": 8, "y": 650}]})
    for y in (600, 550, 500, 450, 350, 250):
        touch.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": 8, "y": y}]})
    touch.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    wait_for_scroll(mobile)
    mobile.close()
    print("Desktop wheel, mobile drawer and dropdown taps, and mobile swipe passed.")


def wait_for_scroll(page):
    page.wait_for_function(
        "(selector) => document.querySelector(selector).contentDocument.querySelector('.app-shell').scrollTop > 0",
        arg=FRAME,
        timeout=5_000,
    )
    assert page.evaluate("window.scrollY") == 0


def main():
    launch = {"channel": os.environ["PAYCURVE_BROWSER_CHANNEL"]} if "PAYCURVE_BROWSER_CHANNEL" in os.environ else {}
    with sync_playwright() as playwright, httpx.Client(base_url=API) as api:
        with playwright.chromium.launch(**launch) as browser:
            page = browser.new_page(
                viewport={"width": 1440, "height": 900}, device_scale_factor=1,
                color_scheme=os.environ.get("PAYCURVE_TEST_COLOR_SCHEME", "light"),
            )
            errors = []
            record_errors(page, errors)
            frame = open_app(page)
            desktop_checks(page, frame, api)
            responsive_checks(page, frame)
            input_scroll_checks(browser, page, frame)
            if OFFLINE:
                offline_page = browser.new_page()
                record_errors(offline_page, errors)
                offline = open_app(offline_page, OFFLINE)
                expect(offline.get_by_role("heading", name="Backend unavailable")).to_be_visible(timeout=12_000)
                expect(offline.get_by_role("alert")).to_contain_text("could not reach the backend")
                offline.get_by_role("button", name="Retry").click()
                expect(offline.get_by_role("alert")).to_contain_text("could not reach the backend")
                expect(offline.locator(".prediction-result, .quick-result")).to_have_count(0)
                print("Verified unavailable backend and retry")
            assert errors == [], errors
            print("Six-page interaction suite passed with no browser errors or failed resource requests.")


if __name__ == "__main__":
    main()
