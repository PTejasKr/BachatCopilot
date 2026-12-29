"""Run against a local BachatCopilot preview with a disposable database."""
import os
import re
import sys
from urllib.parse import urlsplit
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright


def check(browser, base):
    assert urlsplit(base).hostname in ("localhost", "127.0.0.1")
    page = browser.new_page()
    chat = page.locator(".assistant-panel-content")
    password = uuid4().hex
    tag = uuid4().hex[:10]

    def sign_in(name, register=True):
        page.goto(base + "/app?account=" + ("register" if register else "signin") + "#assistant")
        if register:
            page.locator("input[name=name]").fill(name)
        page.locator("input[name=email]").fill(name + tag + "@example.test")
        page.locator("input[name=password]").fill(password)
        page.locator(".account-primary").click()
        if register:
            page.get_by_text("Open my workspace", exact=True).click()
        expect(chat).to_be_visible(timeout=20000)

    def leave():
        page.keyboard.press("Escape")
        page.locator('summary[aria-label="Account menu"]').click()
        page.locator(".profile-sign-out").click()
        page.locator("input[name=email]").wait_for()

    def ask(text):
        field = chat.get_by_label("Budget chat")
        field.fill(text)
        field.press("Enter")
        expect(chat.locator(".chat-question")).to_have_text(text)

    def approve():
        chat.get_by_role("button", name=re.compile("^Approve")).click()
        expect(chat.locator(".action-result")).to_contain_text("Approved")

    sign_in("Asha")
    chat.locator(".reply-toggle").click()
    ask("Coffee ₹80, lunch ₹250 and Uber ₹150")
    expect(chat.locator(".chat-line")).to_have_count(3)
    page.reload()
    chat.locator(".chat-line button").first.click()
    chat.locator(".chat-line input").nth(1).fill("90")
    approve()
    expect(chat.locator(".chat-totals")).to_contain_text("₹490")
    page.reload()
    expect(chat.locator(".chat-totals")).to_contain_text("₹490")
    expect(chat.locator(".action-result")).to_contain_text("Approved")
    ask("Create goal Laptop ₹50000")
    approve()
    chat.get_by_text("New chat", exact=True).click()
    expect(chat.get_by_label("Saved chats")).to_be_visible()
    ask("Split ₹600 among 3")
    expect(chat.locator(".chat-reply")).to_contain_text("₹200")
    chat.get_by_role("button", name="Dismiss", exact=True).click()
    expect(chat.locator(".action-result")).to_contain_text("Dismissed")
    leave()
    sign_in("Ria")
    expect(chat.locator(".chat-question")).to_have_count(0)
    expect(chat.get_by_label("Saved chats")).to_have_count(0)
    leave()
    sign_in("Asha", False)
    expect(chat.locator(".action-result")).to_contain_text("Dismissed")
    chat.get_by_label("Saved chats").select_option(index=1)
    expect(chat.locator(".chat-question")).to_have_text("Create goal Laptop ₹50000")
    page.close()


if __name__ == "__main__":
    with sync_playwright() as driver:
        browser = driver.chromium.launch(executable_path=os.getenv("PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH"))
        check(browser, sys.argv[1])
        browser.close()
        print("Chat approvals and account history passed.")
