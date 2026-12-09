"""Isolated account-deletion UI checks. All API requests are intercepted."""
import argparse
import json
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--base', default='http://127.0.0.1:5174')
base = parser.parse_args().base
checks = []
errors = []
state = {'enabled': True, 'availability_failure': False, 'delete_status': 500}
writes = []
profile = {'id': 'deletion-fixture', 'name': 'Deletion UI fixture', 'email': 'fixture@example.invalid', 'onboardingComplete': True}

def api(route):
    request = route.request
    path = request.url.split('/api')[-1].split('?')[0]
    headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'}
    if request.method == 'OPTIONS':
        route.fulfill(status=204, headers=headers)
        return
    status, data, message = 200, None, ''
    if path == '/profile/deletion':
        status = 503 if state['availability_failure'] else 200
        data = {'enabled': state['enabled']}
    elif path == '/profile' and request.method == 'DELETE':
        writes.append(request.post_data_json)
        status = state['delete_status']
        message = 'Fixture deletion failed; try again.' if status != 200 else 'Account deleted'
    elif path == '/profile':
        data = profile
    elif path == '/features':
        data = {'enabled': False, 'coach': False, 'planEnhancement': False}
    elif path == '/planning/current':
        data = {}
    route.fulfill(status=status, headers=headers, content_type='application/json', body=json.dumps({'success': status == 200, 'data': data, 'message': message}))

with sync_playwright() as p:
    browser = p.chromium.launch()
    context = browser.new_context(viewport={'width': 390, 'height': 844})
    context.add_init_script("if (!sessionStorage.getItem('deletionFixtureSeeded')) { sessionStorage.setItem('deletionFixtureSeeded','true'); localStorage.setItem('authToken','isolated-fixture'); localStorage.setItem('workout_draft_fixture','{}'); }")
    context.route('**/api/**', api)
    page = context.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base + '/profile')
    trigger = page.get_by_role('button', name='Delete account', exact=True)
    expect(trigger).to_be_visible()
    checks.append('enabled option appears under Account')
    trigger.click()
    dialog = page.get_by_role('dialog', name='Delete account?')
    expect(dialog).to_be_visible()
    confirm = dialog.get_by_role('button', name='Delete permanently')
    expect(confirm).to_be_disabled()
    field = dialog.get_by_label('Type DELETE to confirm')
    expect(field).to_be_focused()
    field.fill('delete')
    expect(confirm).to_be_disabled()
    field.fill('DELETE')
    expect(confirm).to_be_enabled()
    checks.append('exact confirmation required and focused')
    page.keyboard.press('Escape')
    expect(dialog).not_to_be_visible()
    expect(trigger).to_be_focused()
    assert not writes
    checks.append('Escape cancels without API mutation and restores focus')
    trigger.click()
    dialog.get_by_role('button', name='Cancel').click()
    assert not writes
    checks.append('Cancel does not delete')
    trigger.click()
    field.fill('DELETE')
    confirm.click()
    expect(dialog.get_by_role('alert')).to_have_text('Fixture deletion failed; try again.')
    expect(field).to_have_value('DELETE')
    assert page.evaluate("localStorage.getItem('authToken')") == 'isolated-fixture'
    checks.append('API failure preserves session and allows retry')
    state['delete_status'] = 200
    confirm.click()
    page.wait_for_url('**/login')
    assert page.evaluate("localStorage.getItem('authToken')") is None
    assert page.evaluate("localStorage.getItem('workout_draft_fixture')") is None
    assert writes == [{'confirmation': 'DELETE'}, {'confirmation': 'DELETE'}]
    checks.append('successful retry clears auth and workout drafts and redirects to login with exact payload')
    state['enabled'] = False
    page.evaluate("localStorage.setItem('authToken','isolated-fixture')")
    page.goto(base + '/profile')
    expect(page.get_by_role('heading', name='Account', exact=True)).to_be_visible()
    expect(trigger).to_have_count(0)
    checks.append('disabled option is hidden')
    state['availability_failure'] = True
    page.reload()
    expect(page.get_by_role('heading', name='Account', exact=True)).to_be_visible()
    expect(trigger).to_have_count(0)
    checks.append('availability failure keeps deletion hidden')
    assert not errors, errors
    checks.append('no browser page errors')
    browser.close()

print(json.dumps({'passed': len(checks), 'checks': checks, 'pageErrors': errors}, indent=2))
