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
    "assistant": "Ask Sarvam",
}


def check(browser, base, width):
    page = browser.new_page(viewport={"width": width, "height": 850})
    page.add_init_script("""sessionStorage.setItem("bachat.access.v1", '{"mode":"demo"}');""")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base + "/app#dashboard")
    nav = page.get_by_role("navigation", name="Main navigation")
    dialog = page.locator("dialog.workspace-panel")
    expect(page.get_by_role("heading", name=re.compile("^Good (morning|afternoon|evening)"))).to_be_visible(timeout=20000)
    expect(nav.get_by_role("link", name="Home")).to_have_attribute("aria-current", "page")
    add_entry = page.get_by_role("button", name="Add" if width < 821 else "Add entry", exact=True)
    add_entry.click()
    dialog.get_by_role("button", name="Receipt or bill").click()
    expect(dialog.get_by_label("Choose a receipt, bill or payment screenshot")).to_be_visible()
    page.keyboard.press("Escape")
    expect(add_entry).to_be_focused()
    add_entry.click()
    dialog.get_by_role("button", name="Manual expense").click()
    expect(page.locator("dialog.expense-dialog").get_by_role("button", name="Save expense")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("dialog.expense-dialog")).not_to_be_visible()

    nav.get_by_role("link", name=re.compile(r"^Inbox")).click()
    expect(page.get_by_role("heading", name="Inbox", exact=True)).to_be_visible()
    page.get_by_role("button", name="Dismiss", exact=True).click()
    expect(page.get_by_text("You’re all caught up.")).to_be_visible()
    nav.get_by_role("link", name="Home", exact=True).click()
    expect(page.get_by_text("You’re all caught up.")).to_be_visible()
    expect(nav.get_by_role("link", name="Inbox", exact=True)).to_be_visible()
    open_tools = (nav.get_by_role("button", name="More", exact=True) if width < 821
                  else page.get_by_role("button", name="Search", exact=True))
    open_tools.click()
    expect(page).to_have_url(re.compile(r"#(search|tools)$"))

    def check_panel(tool):
        expect(page).to_have_url(re.compile(r"#" + tool + "$"))
        expect(dialog.get_by_role("heading", name=TOOLS[tool], level=2, exact=True)).to_be_focused()
        assert dialog.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), tool

    for tool, label in TOOLS.items():
        dialog.get_by_role("button", name=re.compile("^" + re.escape(label))).click()
        check_panel(tool)
        dialog.get_by_role("button", name="All tools", exact=True).click()
        expect(dialog.get_by_role("heading", name="Explore workspace", exact=True)).to_be_focused()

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

    category = page.locator(".phase-categories li a").first
    amount = category.locator("b").inner_text()
    category.click()
    expect(page.get_by_role("heading", name="Activity", exact=True)).to_be_visible()
    expect(page.get_by_role("link", name="Clear category filter")).to_be_visible()
    expect(page.locator(".activity-screen > p strong")).to_have_text(amount)
    page.go_back()
    expect(page.get_by_role("heading", name=re.compile("^Good (morning|afternoon|evening)"))).to_be_visible()

    page.keyboard.press("Control+k")
    expect(dialog.get_by_role("searchbox")).to_be_focused()
    dialog.get_by_role("searchbox").fill("Bills & budgets")
    dialog.get_by_role("link", name="Bills & budgets").click()
    expect(page.get_by_role("heading", name="Bills & budgets", exact=True)).to_be_visible()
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
    print(f"PASS {width}px: existing tools, capture routes, focus, and navigation")


def check_capture_and_activity(browser, base, width):
    page = browser.new_page(viewport={"width": width, "height": 850})
    page.add_init_script("""sessionStorage.setItem("bachat.access.v1", '{"mode":"demo"}');""")
    page.goto(base + "/app#activity")
    search = page.get_by_role("searchbox", name="Search transactions")
    search.fill("Review smoke cafe")
    expect(page.get_by_text("No transactions match these filters.")).to_be_visible()
    add = page.get_by_role("button", name="Add" if width < 821 else "Add entry", exact=True)
    add.click()
    page.get_by_role("button", name=re.compile("^Voice expense")).click()
    review = page.locator("dialog.expense-dialog")
    review.get_by_role("button", name="Try voice sample").click()
    expect(review.get_by_role("heading", name="Review expense")).to_be_focused()
    expect(review.get_by_label("Amount (₹)")).to_have_value("245.50")
    review.get_by_label("Merchant or payee").fill("Review smoke cafe")
    review.get_by_label("Amount (₹)").fill("250.25")
    expect(page.locator(".activity-day .expense-row")).to_have_count(0)
    review.get_by_role("button", name="Save expense").click()
    row = page.locator(".activity-day .expense-row")
    expect(row).to_have_count(1)
    expect(row).to_contain_text("₹250.25")
    expect(page.locator(".activity-totals").get_by_text("₹250.25", exact=True)).to_be_visible()
    page.get_by_role("button", name="Select entries").click()
    page.get_by_role("checkbox", name=re.compile("Review smoke cafe")).check()
    with page.expect_download() as download:
        page.get_by_role("button", name="Export selected (1)").click()
    csv = download.value.path().read_text(encoding="utf-8-sig")
    assert "Review smoke cafe" in csv and "250.25" in csv and "Swiggy" not in csv
    page.close()
    print(f"PASS {width}px: editable voice review, one confirmed save, Activity search, totals and selected CSV")


def main():
    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000").rstrip("/")
    binary = os.environ.get("PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(**({"executable_path": binary} if binary else {}))
        for width in (1366, 390):
            check(browser, base, width)
            check_capture_and_activity(browser, base, width)
        browser.close()


if __name__ == "__main__":
    main()
