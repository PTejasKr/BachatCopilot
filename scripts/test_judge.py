"""Browser regression for the public, credential-free judge walkthrough.

Run with playwright installed and a production frontend serving on port 3000.
Pass another base URL as the first argument to test a deployed build.
"""
import sys
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

def main():
    base = sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:3000"
    with sync_playwright() as p:
        binary=os.environ.get("PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH")
        browser=p.chromium.launch(**({"executable_path":binary} if binary else {}))
        context=browser.new_context(accept_downloads=True)
        page=context.new_page()
        errors=[]
        page.on("pageerror", lambda e: errors.append(str(e)))
        # The walkthrough must work even when all backend APIs are unavailable.
        page.route("**/api/**",lambda route: route.abort())
        page.goto(base+"/judge")
        expect(page.get_by_role("heading",name="Bill Check demo")).to_be_visible()
        for index,name in enumerate(["Scooter repair","AC service","Retail invoice"]):
            page.get_by_label("Sample bill").select_option(label=name)
            for label in ["1. Review estimate","2. Question charges","3. Compare revision"]:
                page.get_by_label("Jump to step").select_option(label=label)
            page.get_by_label("Jump to step").select_option(label="2. Question charges")
            xray = page.get_by_role("region", name="Visual Bill X-Ray")
            flagged = xray.get_by_role("group", name="Charges to check").get_by_role("button")
            expect(flagged).to_have_count([2, 1, 2][index])
            image = xray.get_by_role("img")
            sources = []
            for charge in flagged.all():
                charge.click()
                expect(image).to_be_visible()
                assert image.evaluate("img => img.complete && img.naturalWidth > 0")
                sources.append(image.get_attribute("src"))
            assert len(set(sources)) == len(sources)
            page.get_by_label("Jump to step").select_option(label="5. Record savings")
            expect(page.get_by_role("button",name="Save to demo history",exact=True)).to_be_disabled()
            page.get_by_label("Jump to step").select_option(label="4. Match payment")
            page.get_by_role("button",name="Confirm sample payment match",exact=True).click()
            page.get_by_label("Jump to step").select_option(label="5. Record savings")
            page.get_by_role("button",name="Save to demo history",exact=True).click()
            expect(page.get_by_test_id("history-count")).to_have_text(f"{index+1} cases in demo history")
            page.get_by_role("button",name="Save again",exact=True).click()
            expect(page.get_by_test_id("history-count")).to_have_text(f"{index+1} cases in demo history")
            page.get_by_label("Jump to step").select_option(label="6. Savings goal")
            allocate=page.get_by_role("button",name="Allocate this reduction",exact=True)
            if index<2:
                allocate.click()
            expect(allocate).to_be_disabled()
            page.get_by_label("Jump to step").select_option(label="7. Evidence report")
            with page.expect_download() as download:
                page.get_by_role("link",name="Download sample report").click()
            assert download.value.suggested_filename.endswith("-report.pdf")
        page.get_by_label("Jump to step").select_option(label="5. Record savings")
        expect(page.get_by_test_id("history-totals")).to_contain_text("495.20")
        page.get_by_label("Jump to step").select_option(label="6. Savings goal")
        expect(page.get_by_test_id("goal-progress")).to_contain_text("507.00")
        assert page.evaluate("localStorage.length")==0
        page.set_viewport_size({"width":390,"height":844})
        for index in range(7):
            page.get_by_label("Jump to step").select_option(str(index))
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.get_by_role("button",name="Reset walkthrough",exact=True).click()
        page.get_by_label("Jump to step").select_option(label="5. Record savings")
        expect(page.get_by_test_id("history-count")).to_have_text("0 cases in demo history")
        page.get_by_label("Jump to step").select_option(label="6. Savings goal")
        expect(page.get_by_test_id("goal-progress")).to_contain_text("0.00 allocated")
        assert not errors, errors
        browser.close()
    print("PASS three cases, payment gating, duplicate protection, goals, PDF downloads, reset, mobile layout, no API or storage")

if __name__=="__main__":
    main()
