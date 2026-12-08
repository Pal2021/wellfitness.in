"""Browser checks for usage/countdown UI. All API calls use isolated fixtures."""
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = 'http://127.0.0.1:5173'
OUT = Path(__file__).resolve().parents[1] / 'artifacts' / 'ai-usage'
OUT.mkdir(parents=True, exist_ok=True)
checks = []
errors = []
state = {'used': 3, 'tokens': 18000, 'fail_usage': False, 'reset': None, 'rollover': False}
reset = datetime.now(timezone.utc) + timedelta(days=366, hours=1)


def check(value, label):
    if not value:
        raise AssertionError(label)
    checks.append(label)


def api(route):
    path = route.request.url.split('/api')[-1].split('?')[0]
    headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'}
    if route.request.method == 'OPTIONS':
        route.fulfill(status=204, headers=headers)
        return
    status = 200
    payload = None
    server_now = datetime.now(timezone.utc) + timedelta(days=366)
    if path == '/profile':
        payload = {'id': 'fixture-user', 'name': 'UI fixture', 'email': 'fixture@example.invalid'}
    elif path == '/ai/usage':
        if state['fail_usage']:
            route.fulfill(status=503, headers=headers, content_type='application/json', body='{"message":"Fixture unavailable"}')
            return
        current_reset = state['reset'] or reset
        if state['rollover'] and server_now >= current_reset:
            state.update(used=0, tokens=25000, reset=server_now + timedelta(days=1), rollover=False)
            current_reset = state['reset']
        payload = {'dailyActions': 10, 'usedActions': state['used'], 'remainingActions': 10-state['used'],
                   'dailyTokens': 25000, 'remainingTokens': state['tokens'],
                   'serverNow': server_now.isoformat(), 'resetAt': current_reset.isoformat()}
    elif path == '/coach/ask':
        state['used'] += 1
        state['tokens'] -= 1000
        payload = {'answer': 'Fixture answer. No live AI was called.'}
    elif path == '/diet/day':
        payload = {'entries': [], 'targets': None, 'totals': {'calories': 0, 'proteinGrams': 0, 'carbsGrams': 0, 'fatGrams': 0}}
    elif path == '/diet/suggestions':
        state['used'] += 1
        state['tokens'] -= 1000
        payload = [{'title': 'Fixture meal', 'description': 'Fixture description.'}]
    elif path == '/diet/nutrition-estimate':
        state['used'] = 10
        status = 429
    else:
        status = 404
    result = {'success': status == 200, 'data': payload}
    if status == 429:
        result.update(error='AI_DAILY_LIMIT', message='Your daily AI allowance is exhausted.', data={'resetAt': reset.isoformat()})
    route.fulfill(status=status, headers=headers, content_type='application/json', body=json.dumps(result))


with sync_playwright() as runtime:
    browser = runtime.chromium.launch(headless=True)
    context = browser.new_context(viewport={'width': 390, 'height': 844}, timezone_id='America/New_York')
    page = context.new_page()
    page.set_default_timeout(10000)
    page.route('**/api/**', api)
    page.route('https://accounts.google.com/**', lambda route: route.abort())
    page.add_init_script("localStorage.setItem('authToken','isolated-usage-fixture');")
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(BASE + '/ai-coach', wait_until='networkidle')
    notice = page.get_by_role('complementary', name='Daily AI allowance')
    expect(notice).to_contain_text('7 / 10')
    input_box = page.get_by_label('Ask your AI Coach', exact=True).bounding_box()
    usage_box = notice.bounding_box()
    check(usage_box['y'] + usage_box['height'] <= input_box['y'], 'Coach allowance sits immediately above the question input')
    check(usage_box['height'] <= 44, 'Normal allowance is a compact text row')
    timer = notice.get_by_role('timer')
    before = timer.inner_text()
    check(before.startswith(('00:59:', '01:00:')), 'Countdown uses backend time despite a one-year client/server clock difference')
    expect(timer).not_to_have_text(before, timeout=3500)
    checks.append('Countdown visibly ticks each second')
    page.get_by_label('Ask your AI Coach', exact=True).fill('How is my training?')
    page.get_by_role('button', name='Send question', exact=True).click()
    expect(notice).to_contain_text('6 / 10')
    checks.append('Successful coach request refreshes remaining calls')
    page.reload(wait_until='networkidle')
    expect(notice).to_contain_text('6 / 10')
    checks.append('Reload restores backend count')
    page.goto(BASE + '/diet', wait_until='networkidle')
    expect(notice).to_contain_text('6 / 10')
    suggest_box = page.get_by_role('button', name='Suggest meals', exact=True).bounding_box()
    usage_box = notice.bounding_box()
    check(usage_box['y'] >= suggest_box['y'] + suggest_box['height'], 'Meal allowance sits below the AI suggestion button')
    page.get_by_role('button', name='Suggest meals', exact=True).click()
    expect(notice).to_contain_text('5 / 10')
    checks.append('Nutrition uses the same shared allowance and refreshes after suggestions')
    page.get_by_role('button', name='Log food', exact=True).first.click()
    dialog = page.get_by_role('dialog')
    dialog_notice = dialog.get_by_role('complementary', name='Daily AI allowance')
    expect(dialog_notice).to_contain_text('5 / 10')
    estimate_box = dialog.get_by_role('button', name='Estimate nutrition with AI', exact=True).bounding_box()
    usage_box = dialog_notice.bounding_box()
    check(usage_box['y'] >= estimate_box['y'] + estimate_box['height'], 'Estimate allowance sits below its AI button')
    dialog.get_by_label('Food name', exact=True).fill('Oats')
    dialog.get_by_label('Serving (optional for manual entry)', exact=True).fill('1 bowl')
    dialog.get_by_role('button', name='Estimate nutrition with AI', exact=True).click()
    expect(dialog_notice).to_contain_text('0 / 10')
    expect(dialog_notice).to_contain_text('Daily AI allowance reached')
    expect(dialog.get_by_role('button', name='Save meal', exact=True)).to_be_enabled()
    checks.append('Rejected estimate refreshes both counters while manual saving remains enabled')
    page.goto(BASE + '/ai-coach', wait_until='networkidle')
    state['used'] = 2  # Another device changed usage.
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(notice).to_contain_text('8 / 10')
    checks.append('Returning to the page refreshes usage from another device')
    state['fail_usage'] = True
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(notice).to_contain_text('temporarily unavailable')
    check('8 / 10' not in notice.inner_text(), 'Failed reads do not display an invented or stale allowance')
    state['fail_usage'] = False
    notice.get_by_role('button', name='Retry', exact=True).click()
    expect(notice).to_contain_text('8 / 10')
    checks.append('Usage error supports manual retry')
    state.update(used=10, reset=datetime.now(timezone.utc) + timedelta(days=366, seconds=3), rollover=True)
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(notice).to_contain_text('0 / 10')
    expect(notice).to_contain_text('10 / 10', timeout=8000)
    checks.append('Countdown reaching zero automatically fetches the new daily allowance')
    for width in [320, 390, 1440]:
        page.set_viewport_size({'width': width, 'height': 844})
        check(page.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'Coach usage has no overflow at {width}px')
        page.goto(BASE + '/diet', wait_until='networkidle')
        expect(notice).to_contain_text('10 / 10')
        check(page.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'Nutrition usage has no overflow at {width}px')
        page.goto(BASE + '/ai-coach', wait_until='networkidle')
    page.evaluate("document.body.insertAdjacentHTML('afterbegin', '<div style=\"position:fixed;top:0;left:0;z-index:9999;background:#171820;color:#fbbf24;font:10px sans-serif;padding:4px\">UI TEST FIXTURE - NOT ACCOUNT DATA</div>')")
    page.screenshot(path=str(OUT / 'TEST-FIXTURE-coach-1440.png'), full_page=True)
    page.set_viewport_size({'width': 390, 'height': 844})
    page.screenshot(path=str(OUT / 'TEST-FIXTURE-coach-390.png'), full_page=True)
    check(not errors, 'No JavaScript page errors')
    browser.close()

(OUT / 'browser-results.json').write_text(json.dumps({'passed': len(checks), 'checks': checks, 'pageErrors': errors}, indent=2))
print(json.dumps({'passed': len(checks), 'pageErrors': errors}))
