from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = "http://127.0.0.1:5500/"
AUTH = '''export const auth = {}, googleProvider = {};
export function onAuthStateChanged(_, next) { window.testSignOut = () => next(null); queueMicrotask(() => next({ email: "test@example.test" })); }
export async function signInWithPopup() {}
export async function signOut() { window.testSignOut(); }
export const db = {};'''

with TemporaryDirectory(prefix="couple-expense-layout-") as capture_dir, sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    context = browser.new_context(service_workers="block")
    context.route("**/js/firebase.js", lambda route: route.fulfill(body=AUTH, content_type="text/javascript"))
    context.route("https://www.gstatic.com/firebasejs/**", lambda route: route.fulfill(path=str(ROOT / "tests/mock-firestore.js"), content_type="text/javascript"))
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("dialog", lambda dialog: dialog.accept())
    page.goto(URL)
    page.wait_for_selector("#appArea:not(.hidden)")
    page.wait_for_selector("#walletList .wallet-card", state="attached")
    routes = ["entry", "wallet", "budget", "records", "income", "transfer", "topup", "adjustment", "ledger", "credit", "stats", "more"]
    def go(view):
        page.evaluate("view => location.hash = view", view)
        page.wait_for_selector(f'[data-view="{view}"].active-view', state="visible")
    def fits():
        return page.evaluate('''() => document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll('input, select, button, dialog[open]')].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').every(e => {
            const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1;
          })''')
    captures = Path(capture_dir)
    assert page.locator('#walletId option[value="credit:card1"]').count() == 1
    assert page.locator('#transactionWalletId option[value="credit:card1"]').count() == 0
    assert page.locator('#budgetWalletChecklist input[value="credit:card1"]').count() == 1
    for width in [360, 390, 430, 1280]:
        page.set_viewport_size({"width": width, "height": 900})
        for theme in ["capybara", "dragon"]:
            page.evaluate("async mode => (await import('/js/ui.js')).applyTheme(mode)", theme)
            for view in routes:
                go(view)
                assert page.locator(".app-view.active-view").count() == 1, view
                assert fits(), f"Overflow: {width}/{theme}/{view}"
            go("budget")
            page.locator("#newBudgetBtn").click()
            assert page.locator("#budgetDialog").evaluate("e => e.open")
            assert fits(), f"Budget modal overflow {width}"
            page.screenshot(path=str(captures / f"budget-{width}-{theme}.png"))
            page.locator("#budgetDialog [data-close-dialog]").click()
            go("wallet")
            page.get_by_role("button", name="新增錢包", exact=True).click()
            assert fits()
            page.locator("#walletDialog [data-close-dialog]").click()
            go("credit")
            if page.locator(".credit-card-link").is_visible():
                page.locator(".credit-card-link").click()
            assert "800" in page.locator('[data-card-summary]').inner_text()
            assert page.locator('[data-payment-list] article').count() == 1
            for name, selector in [("新增還款", "payment"), ("編輯信用卡", "card")]:
                page.get_by_role("button", name=name, exact=True).click()
                assert page.locator(f"#credit-{selector}-dialog").evaluate("e => e.open")
                assert fits(), f"Credit modal overflow {width}/{selector}"
                if selector == "payment":
                    assert page.locator('[data-payment-form] [name="date"]').input_value() == ""
                page.screenshot(path=str(captures / f"credit-{selector}-{width}-{theme}.png"))
                page.locator(f"#credit-{selector}-dialog [data-close-dialog]").click()
    go("income")
    page.locator("#walletTransactionAmount").fill("123")
    go("transfer")
    assert page.locator("#walletTransactionAmount").input_value() == ""
    page.locator("#walletTransactionAmount").fill("456")
    go("income")
    assert page.locator("#walletTransactionAmount").input_value() == "123"
    go("wallet")
    page.locator('[data-action="topup-wallet"]').click()
    assert page.locator('[data-view="topup"]').is_visible()
    assert page.locator("#transactionToWalletId").input_value() == "shared"
    page.go_back()
    page.wait_for_selector('[data-view="wallet"].active-view')
    go("credit")
    page.get_by_text("舊帳單與還款歷史", exact=True).click()
    assert "7,000" in page.locator('[data-bill-summary]').inner_text()
    page.get_by_text("舊帳單與還款歷史", exact=True).click()
    page.get_by_role("button", name="新增還款", exact=True).click()
    page.locator('[data-payment-form] [name="amount"]').fill("1234")
    page.locator('[data-payment-form] [name="date"]').fill("2026-12-07")
    page.get_by_role("button", name="儲存還款", exact=True).click()
    page.wait_for_selector('#credit-payment-dialog [data-form-error]:not(.hidden)')
    assert page.locator('[data-payment-form] [name="amount"]').input_value() == "1234"
    assert page.locator('#credit-payment-dialog').evaluate("e => e.open")
    page.locator('#credit-payment-dialog [data-close-dialog]').click()
    go("stats")
    page.reload()
    page.wait_for_selector('[data-view="stats"].active-view')
    page.evaluate("location.hash = 'nonsense'")
    page.wait_for_selector('[data-view="entry"].active-view')
    page.evaluate("window.testSignOut()")
    assert page.locator("#appArea").evaluate("e => e.classList.contains('hidden')")
    assert not page.locator("dialog[open]").count()
    assert not errors, errors
    page.goto(URL + "tests/index.html")
    page.wait_for_function("document.getElementById('result').textContent !== 'Running...'")
    result = page.locator("#result").inner_text()
    assert "assertions passed" in result and "layout assertions passed" in result and "Error" not in result, result
    print(result)
    print("PASS: 96 page/theme/viewport cases, 32 modal checks, credit selection, debt summary, history isolation, empty repayment date, routing, drafts, failure retention, logout")
    browser.close()
