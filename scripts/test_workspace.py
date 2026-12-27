"""Check workspace navigation against a local or deployed production build."""

import os
import re
import sys

from playwright.sync_api import expect, sync_playwright


TOOLS = {
    "intake": "Universal input",
    "buy-smart": "Buy Smart",
    "bills": "Bill calendar",
    "split": "Split a bill",
    "xray": "Bill Check",
    "savings": "Savings history",
    "goals": "Savings goals",
    "assistant": "Voiced Assistant",
}


def check(browser, base, width):
    page = browser.new_page(viewport={"width": width, "height": 850})
    page.add_init_script("""sessionStorage.setItem("bachat.access.v1", '{"mode":"demo"}');""")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base + "/app#dashboard")
    nav = page.get_by_role("navigation", name="Main navigation")
    dialog = page.locator("dialog.workspace-panel")
    expect(page.get_by_role("heading", name="Overview", exact=True)).to_be_visible(timeout=20000)
    expect(nav.get_by_role("link", name="Overview")).to_have_attribute("aria-current", "page")
    open_tools = (nav.get_by_role("button", name="Tools", exact=True) if width < 821
                  else page.get_by_role("button", name="All tools", exact=True))
    open_tools.click()
    expect(page).to_have_url(re.compile(r"#tools$"))

    def check_panel(tool):
        expect(page).to_have_url(re.compile(r"#" + tool + "$"))
        expect(dialog.get_by_role("heading", name=TOOLS[tool], level=2, exact=True)).to_be_focused()
        assert dialog.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), tool

    for tool, label in TOOLS.items():
        dialog.get_by_role("button", name=re.compile("^" + re.escape(label))).click()
        check_panel(tool)
        dialog.get_by_role("button", name="All tools", exact=True).click()
        expect(dialog.get_by_role("heading", name="Tools", exact=True)).to_be_focused()

    dialog.get_by_role("button", name=re.compile("^Universal input")).click()
    product = "https://example.com/items/headphones"
    dialog.get_by_label("Type or paste a request").fill(product)
    dialog.get_by_role("button", name="Review input").click()
    dialog.get_by_role("button", name="Compare prices in Buy Smart").click()
    check_panel("buy-smart")
    expect(dialog.get_by_label("Product link")).to_have_value(product)
    page.go_back()
    expect(dialog).not_to_be_visible()
    expect(page).to_have_url(re.compile(r"#dashboard$"))
    expect(open_tools).to_be_focused()

    nav.get_by_role("link", name="Transactions").click()
    expect(page.get_by_role("heading", name="Transactions", exact=True)).to_be_visible()
    nav.get_by_role("link", name="Budgets").click()
    expect(page.get_by_role("heading", name="Budgets", exact=True)).to_be_visible()
    page.get_by_role("button", name="Savings goals", exact=True).last.click()
    check_panel("goals")
    dialog.get_by_role("button", name="Open savings history").click()
    check_panel("savings")
    dialog.get_by_role("button", name="Open savings goals").click()
    check_panel("goals")
    page.keyboard.press("Escape")
    expect(dialog).not_to_be_visible()
    expect(page).to_have_url(re.compile(r"#budgets$"))

    # A fresh tab exercises a bookmarked link without an originating workspace tab.
    page.close()
    page = browser.new_page(viewport={"width": width, "height": 850})
    page.add_init_script("""sessionStorage.setItem("bachat.access.v1", '{"mode":"demo"}');""")
    page.on("pageerror", lambda error: errors.append(str(error)))
    dialog = page.locator("dialog.workspace-panel")
    page.goto(base + "/app#xray")
    check_panel("xray")
    dialog.get_by_role("button", name="Close panel").click()
    expect(dialog).not_to_be_visible()
    expect(page).to_have_url(re.compile(r"#dashboard$"))
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors, errors
    page.close()
    print(f"PASS {width}px: eight tools, URL and focus, input handoff, savings links and dashboard tabs")


def main():
    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000").rstrip("/")
    binary = os.environ.get("PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(**({"executable_path": binary} if binary else {}))
        for width in (1366, 390):
            check(browser, base, width)
        browser.close()


if __name__ == "__main__":
    main()
