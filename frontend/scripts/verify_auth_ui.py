"""Local synthetic auth/UI checks. Blocks every external request; never uses real accounts."""
import argparse
import json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--base', default='http://127.0.0.1:5177')
parser.add_argument('--output', required=True)
parser.add_argument('--stage', default='after')
parser.add_argument('--capture-only', action='store_true')
args = parser.parse_args()
if urlparse(args.base).scheme != 'http' or urlparse(args.base).hostname not in ['127.0.0.1','localhost']:
    raise SystemExit('Use an isolated local HTTP origin, never production.')
out = Path(args.output)
out.mkdir(parents=True, exist_ok=True)
checks, errors, unexpected, writes = [], [], [], []
profile = dict(id='auth-fixture', name='Test account', email='test@example.invalid', onboardingComplete=True,
               bodyweightKg=75, heightCm=175, goal='STAY_FIT', experience='BEGINNER')
state = dict(fail_login=True, fail_verify=True, invalid_redirect=True)

def check(value, label):
    assert value, label
    checks.append(label)

def intercept(route):
    request = route.request
    parsed = urlparse(request.url)
    if parsed.path.startswith('/oauth2/'):
        headers = {'Access-Control-Allow-Origin': args.base, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'authorization,x-csrf-token', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'}
        if request.method == 'OPTIONS': route.fulfill(status=204, headers=headers); return
        if parsed.path == '/oauth2/link/context': data = {'csrf': 'synthetic-csrf'}
        elif parsed.path == '/oauth2/link/session':
            check(request.headers.get('authorization') == 'Bearer synthetic-not-a-real-token' and request.headers.get('x-csrf-token') == 'synthetic-csrf', 'link session sends existing credential and CSRF headers')
            data = {'redirect': 'https://untrusted.example.invalid/oauth2/authorize' if state['invalid_redirect'] else f'{parsed.scheme}://{parsed.netloc}/oauth2/authorize?fixture=1'}
        elif parsed.path == '/oauth2/authorize':
            route.fulfill(status=200, content_type='text/html', body='<h1>Synthetic consent destination</h1>'); return
        else: raise AssertionError('Unexpected OAuth fixture path')
        route.fulfill(status=200, headers=headers, content_type='application/json', body=json.dumps(data)); return
    if '/api/' not in parsed.path:
        if parsed.netloc == urlparse(args.base).netloc:
            route.continue_()
        else:
            route.abort()
        return
    path = parsed.path.split('/api', 1)[1]
    headers = {'Access-Control-Allow-Origin': args.base, 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'}
    if request.method == 'OPTIONS':
        route.fulfill(status=204, headers=headers)
        return
    status, data, message = 200, None, ''
    if request.method != 'GET':
        writes.append(dict(path=path, body=request.post_data_json))
    if path == '/auth/login':
        if state['fail_login']:
            status, message = 401, 'Invalid credentials. Please try again.'
        else:
            data = dict(token='synthetic-not-a-real-token', **profile)
    elif path == '/auth/register': data = {'token': 'synthetic-pending-token'}
    elif path == '/auth/otp/email/verify':
        if state['fail_verify']: status, message = 400, 'Invalid OTP. Try again.'
        else: data = dict(token='synthetic-not-a-real-token', **profile)
    elif path == '/auth/otp/email/send': data = None
    elif path == '/features': data = {'enabled': False}
    elif path == '/profile': data = profile
    elif path == '/planning/current': data = {}
    elif path == '/profile/connected-apps': data = {'enabled': True, 'apps': []}
    elif path == '/profile/deletion': data = {'enabled': False}
    elif path == '/diet/day': data = {'entries': [], 'targets': None, 'totals': {'calories': 0}}
    elif path == '/splits/active': data = None
    elif path == '/dashboard': data = {'totalWorkouts': 0, 'streak': {'current': 0}}
    elif path == '/workouts/active': data = None
    elif path in ['/prs', '/workouts/history', '/exercises', '/body-weight']: data = []
    else:
        unexpected.append(path)
        status = 404
    route.fulfill(status=status, headers=headers, content_type='application/json', body=json.dumps({'success': status == 200, 'data': data, 'message': message, 'pagination': {'hasNext': False}}))

with sync_playwright() as p:
    browser = p.chromium.launch()
    context = browser.new_context()
    context.route('**/*', intercept)
    page = context.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    for theme in ['dark', 'light']:
        page.goto(args.base + '/login')
        page.evaluate('(t)=>{localStorage.clear();sessionStorage.clear();localStorage.setItem("wellfitness-theme",t);localStorage.setItem("pendingEmail","test@example.invalid")}', theme)
        for route in ['/login', '/register', '/verify-otp', '/connect/chatgpt', '/onboarding']:
            if route == '/onboarding':
                page.evaluate('localStorage.setItem("authToken","synthetic-not-a-real-token")')
            page.goto(args.base + route, wait_until='networkidle')
            for width in [320, 360, 390, 430, 768, 1024, 1440, 1920]:
                page.set_viewport_size({'width': width, 'height': 900 if width >= 768 else 844})
                check(page.evaluate('document.documentElement.scrollWidth<=innerWidth'), f'{route} {theme} {width}px no overflow')
                if width in [390, 1440]:
                    page.screenshot(path=str(out / f'{args.stage}-{route.strip("/").replace("/", "-")}-{width}-{theme}.png'), full_page=True, animations='disabled')
            for width, height in [(844, 390), (390, 390)]:
                page.set_viewport_size({'width': width, 'height': height})
                check(page.evaluate('document.documentElement.scrollWidth<=innerWidth'), f'{route} {theme} reduced height {width}x{height}')
            page.evaluate('localStorage.removeItem("authToken")')
    if not args.capture_only:
        page.set_viewport_size({'width': 390, 'height': 844})
        page.goto(args.base + '/login')
        page.get_by_label('Email address', exact=True).fill('test@example.invalid')
        page.get_by_label('Password', exact=True).fill('safe-test-password')
        page.get_by_role('button', name='Show password', exact=True).click()
        expect(page.get_by_label('Password', exact=True)).to_have_attribute('type', 'text')
        page.get_by_role('button', name='Hide password', exact=True).click()
        page.get_by_role('button', name='Log in', exact=True).click()
        expect(page.get_by_role('alert')).to_contain_text('Invalid credentials')
        expect(page.get_by_label('Password', exact=True)).to_have_value('safe-test-password')
        check(True, 'login failure retains draft; password toggle works')
        state['fail_login'] = False
        page.evaluate('sessionStorage.setItem("wellfitness_oauth_resume","1")')
        page.get_by_role('button', name='Log in', exact=True).click()
        expect(page).to_have_url(args.base + '/connect/chatgpt')
        check(True, 'successful login preserves fixed MCP resume destination')
        page.evaluate('localStorage.clear();sessionStorage.clear()')
        page.goto(args.base + '/register')
        page.get_by_role('button', name='Create account', exact=True).click()
        expect(page.locator('[aria-invalid="true"]').first).to_be_focused()
        page.get_by_label('Full name', exact=True).fill('Test account')
        page.get_by_label('Email address', exact=True).fill('test@example.invalid')
        page.get_by_label('Password', exact=True).fill('safe-test-password')
        page.get_by_label('Confirm password', exact=True).fill('different-password')
        page.get_by_role('button', name='Create account', exact=True).click()
        expect(page.get_by_text('Passwords do not match', exact=True)).to_be_visible()
        page.get_by_label('Confirm password', exact=True).fill('safe-test-password')
        page.get_by_role('button', name='Create account', exact=True).click()
        expect(page).to_have_url(args.base + '/verify-otp?type=email')
        check(True, 'registration validates and preserves verification handoff')
        digits = page.locator('.otp-input')
        digits.first.fill('123456')
        page.get_by_role('button', name='Verify email', exact=True).click()
        expect(page.get_by_role('alert')).to_contain_text('Invalid OTP')
        page.wait_for_timeout(200)
        expect(page.get_by_role('alert')).to_contain_text('Invalid OTP')
        check(True, 'OTP autofill accepts full code and failed verification is recoverable')
        state['fail_verify'] = False
        page.get_by_role('button', name='Verify email', exact=True).click()
        expect(page).to_have_url(args.base + '/dashboard')
        check(page.evaluate('!localStorage.getItem("pendingEmail")&&!sessionStorage.getItem("pendingToken")'), 'verification clears pending credentials and resumes app')
        page.goto(args.base + '/connect/chatgpt')
        page.get_by_role('button', name='Continue to permissions', exact=True).click()
        expect(page.get_by_role('alert')).to_contain_text('Invalid authorization destination')
        check(page.url == args.base+'/connect/chatgpt', 'MCP linking rejects an untrusted redirect')
        state['invalid_redirect'] = False
        page.get_by_role('button', name='Continue to permissions', exact=True).click()
        expect(page.get_by_role('heading', name='Synthetic consent destination', exact=True)).to_be_visible()
        check(True, 'MCP linking continues to the trusted authorization origin')
        page.emulate_media(reduced_motion='reduce')
        page.goto(args.base + '/login')
        check(page.locator('h1').count() == 1, 'auth has one semantic page heading')
        page.get_by_label('Email address', exact=True).focus()
        check(page.get_by_label('Email address', exact=True).evaluate('e=>getComputedStyle(e).outlineStyle!=="none"'), 'keyboard focus is visible')
        check(not unexpected, 'no unexpected API contracts')
    check(not errors, 'no JavaScript page exceptions')
    browser.close()
(out / f'{args.stage}-auth-results.json').write_text(json.dumps(dict(passed=len(checks), checks=checks, errors=errors, unexpected=unexpected), indent=2))
print(json.dumps(dict(passed=len(checks), errors=errors, unexpected=unexpected)))
