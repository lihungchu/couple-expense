from pathlib import Path
from tempfile import TemporaryDirectory
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
AUTH = '''export const auth = {}, googleProvider = {}, db = {};
export function onAuthStateChanged(_, next) { queueMicrotask(() => next({email: "test@example.test"})); }
export async function signInWithPopup() {} export async function signOut() {}'''
with TemporaryDirectory(prefix="couple-expense-daily-") as capture_dir, sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    context = browser.new_context(service_workers="block", timezone_id="Asia/Taipei")
    context.route("**/js/firebase.js", lambda route: route.fulfill(body=AUTH, content_type="text/javascript"))
    context.route("https://www.gstatic.com/firebasejs/**", lambda route: route.fulfill(path=str(ROOT / "tests/mock-firestore.js"), content_type="text/javascript"))
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.clock.install(time=datetime(2026, 12, 8, 4, 0, tzinfo=timezone.utc))
    page.goto("http://127.0.0.1:5500/")
    page.wait_for_selector("#dailyBudgetMetrics:not(.hidden)")
    page.evaluate('''async () => {
      window.mock = await import('https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js');
      window.sampleBudget = {id: 'daily', name: '今日預算', walletIds: ['personal', 'credit:card1'], amount: 3000, startDate: '2026-12-01', endDate: '2026-12-17'};
      mock.publishFixture('budgets', [sampleBudget, {...sampleBudget, id: 'later', name: '另一個預算', amount: 6000, endDate: '2026-12-27'}]);
      mock.publishFixture('expenses', [{id: 'today', date: '2026-12-08', walletId: 'personal', amount: 100, category: '餐飲'}]);
    }''')
    def value(suffix):
        return page.locator('#dailyBudget' + suffix).inner_text().replace('$', '').replace(',', '').strip()
    assert value('Available') == '300' and value('Spent') == '100' and value('Remaining') == '200'
    assert page.locator('#dailyBudgetSelect').input_value() == 'daily'
    page.locator('#dailyBudgetSelect').select_option('later')
    page.locator('#date').fill('2025-01-01')
    page.locator('#walletId').select_option('credit:card1')
    page.evaluate("location.hash = 'budget'")
    page.wait_for_selector('[data-view="budget"].active-view')
    page.locator('#budgetMonthFilter').fill('2025-01')
    page.evaluate("location.hash = 'entry'")
    page.wait_for_selector('[data-view="entry"].active-view')
    assert page.locator('#dailyBudgetSelect').input_value() == 'later'
    assert value('Remaining') == '200'
    page.evaluate("mock.publishFixture('budgets', [sampleBudget])")
    assert page.locator('#dailyBudgetSelect').input_value() == 'daily'
    page.evaluate("mock.publishFixture('expenses', [{id:'today', date:'2026-12-08', walletId:'credit:card1', amount:350}])")
    assert value('Remaining') == '0' and '50' in page.locator('#dailyBudgetWarning').inner_text()
    page.evaluate("mock.publishFixture('expenses', [])")
    assert value('Remaining') == '300'
    page.evaluate("mock.publishFixture('expenses', [{id:'past', date:'2026-12-07', walletId:'personal', amount:1000}])")
    assert value('Available') == '200'
    page.evaluate("mock.publishFixture('walletTransactions', [{id:'payment', type:'creditCardPayment', date:'2026-12-08', walletId:'personal', amount:1000, affectsBudget:true}])")
    assert value('Spent') == '0'
    page.evaluate("mock.publishFixture('expenses', [{id:'today', date:'2026-12-08', walletId:'personal', amount:100}])")
    captures = Path(capture_dir)
    for width in [360, 390, 430, 1280]:
        page.set_viewport_size({'width': width, 'height': 900})
        for theme in ['capybara', 'dragon']:
            page.evaluate("async mode => (await import('/js/ui.js')).applyTheme(mode)", theme)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.screenshot(path=str(captures / f'entry-{width}-{theme}.png'))
    page.clock.fast_forward(12 * 60 * 60 * 1000 + 200)
    assert page.locator('#dailyBudgetDate').inner_text() == '2026-12-09'
    assert value('Spent') == '0' and value('Available') == '322'
    page.evaluate("mock.publishFixture('budgets', [])")
    assert page.locator('#dailyBudgetSelect').is_disabled()
    assert page.locator('#dailyBudgetLink').is_visible()
    assert not page.locator('#dailyBudgetMetrics').is_visible()
    assert not page.locator('#addBtn').is_disabled()
    assert not errors, errors
    browser.close()
    print('PASS: daily allocation, selection persistence, independent filters, live edits/deletes, repayment exclusion, midnight, empty state, eight theme/viewport screenshots')
