"""Hidden account-deletion regression. Local fixtures only; blocks outbound requests."""
import argparse
import json
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--base', default='http://127.0.0.1:5174')
base = parser.parse_args().base.rstrip('/')
if urlparse(base).scheme != 'http' or urlparse(base).hostname not in ['127.0.0.1', 'localhost']:
    raise SystemExit('Use an isolated local HTTP origin, never production.')
checks, errors, writes, availability_requests = [], [], [], []
state = {'enabled': True, 'availability_failure': False}
profile = {'id': 'deletion-fixture', 'name': 'Deletion UI fixture', 'email': 'fixture@example.invalid', 'onboardingComplete': True}


def intercept(route):
    request = route.request
    parsed = urlparse(request.url)
    if '/api/' not in parsed.path:
        if parsed.netloc == urlparse(base).netloc:
            route.continue_()
        else:
            route.abort()
        return
    path = parsed.path.split('/api', 1)[1]
    headers = {'Access-Control-Allow-Origin': base, 'Access-Control-Allow-Headers': 'authorization,content-type',
               'Access-Control-Allow-Methods': 'GET,OPTIONS'}
    if request.method == 'OPTIONS':
        route.fulfill(status=204, headers=headers)
        return
    if request.method != 'GET':
        writes.append({'path': path, 'method': request.method})
    status, data = 200, None
    if path == '/profile/deletion':
        availability_requests.append(path)
        status = 503 if state['availability_failure'] else 200
        data = {'enabled': state['enabled']}
    elif path == '/profile':
        data = profile
    elif path == '/features':
        data = {'enabled': False, 'coach': False, 'planEnhancement': False}
    elif path == '/profile/connected-apps':
        route.fulfill(status=200, headers=headers, content_type='application/json', body=json.dumps({'enabled': True, 'apps': []}))
        return
    elif path == '/diet/day':
        data = {'entries': [], 'targets': None, 'totals': {'calories': 0}}
    route.fulfill(status=status, headers=headers, content_type='application/json', body=json.dumps({'success': status == 200, 'data': data}))


with sync_playwright() as p:
    browser = p.chromium.launch()
    for theme in ['dark', 'light']:
        context = browser.new_context(viewport={'width': 390, 'height': 844})
        context.route('**/*', intercept)
        context.add_init_script("localStorage.setItem('authToken','isolated-fixture'); localStorage.setItem('wellfitness-theme','%s');" % theme)
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        for enabled, failed in [(True, False), (False, False), (True, True)]:
            state.update(enabled=enabled, availability_failure=failed)
            page.goto(base + '/profile')
            expect(page.get_by_role('heading', name='Account', exact=True)).to_be_visible()
            expect(page.get_by_role('button', name='Delete account', exact=False)).to_have_count(0)
            expect(page.get_by_role('dialog', name='Delete account?', exact=True)).to_have_count(0)
            expect(page.get_by_role('button', name='Sign out', exact=True)).to_be_enabled()
            assert page.evaluate("localStorage.getItem('authToken')") == 'isolated-fixture'
            checks.append(f'{theme}: deletion hidden, sign-out available, session preserved ({enabled=}, {failed=})')
        page.get_by_role('button', name='Sign out', exact=True).click()
        page.get_by_role('dialog', name='Sign out?', exact=True).get_by_role('button', name='Cancel', exact=True).click()
        expect(page.get_by_role('button', name='Sign out', exact=True)).to_be_focused()
        assert not writes and not availability_requests
        checks.append(f'{theme}: cancel restores focus; no writes or deletion-availability requests')
        context.close()
    browser.close()
assert not errors, errors
print(json.dumps({'passed': len(checks), 'pageErrors': errors, 'writes': writes}))
