"""Phase 9 browser fixtures. Every API call is intercepted; never touches a real account."""
import argparse
import json
import os
import re
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--base', default='http://127.0.0.1:5174')
parser.add_argument('--output', default=str(Path(os.environ['TEMP']) / 'wellfitness-phase9'))
parser.add_argument('--before', action='store_true')
args = parser.parse_args()
if args.base != 'http://127.0.0.1:5174':
    raise SystemExit('Use the isolated local origin http://127.0.0.1:5174')
output = Path(args.output)
output.mkdir(parents=True, exist_ok=True)
checks, errors, unexpected, writes, held = [], [], [], [], []
profile = dict(id='phase9-fixture', name='Alex Morgan', email='alex@example.invalid', goal='BUILD_MUSCLE',
               experience='INTERMEDIATE', daysPerWeek=4, bodyweightKg=72.5, heightCm=175,
               unitsWeight='KG', unitsHeight='CM', notificationTime='18:30', onboardingComplete=True, profilePhotoUrl='')
targets = dict(calories=2200, proteinGrams=130, carbsGrams=260, fatGrams=71)
state = dict(profile_failure=False, fail_save=False, apps_failure=False, fail_disconnect=False,
             connected=True, apps_enabled=True, deletion_enabled=True, fail_delete=True, empty=False, loading=False)
preferences = dict(sessionMinutes=60, weekdays=['MON', 'TUE', 'THU', 'FRI'], activityLevel='MODERATELY_ACTIVE',
                   dietaryPreferences='Vegetarian', physicalLimitations='', trainingLocation='GYM')
original_profile, original_targets = dict(profile), dict(targets)

def intercept(route):
    request = route.request
    parsed = urlparse(request.url)
    if '/api/' not in parsed.path:
        if request.url.startswith(args.base + '/'):
            route.continue_()
        else:
            route.abort()
        return
    path = parsed.path.split('/api', 1)[1]
    headers = {'Access-Control-Allow-Origin': args.base, 'Access-Control-Allow-Headers': 'authorization,content-type',
               'Access-Control-Allow-Methods': 'GET,PUT,POST,DELETE,OPTIONS'}
    if request.method == 'OPTIONS':
        route.fulfill(status=204, headers=headers)
        return
    if state.get('hold_profile') and path == '/profile' and request.method == 'GET':
        held.append(route)
        return
    status, data, message = 200, None, ''
    if request.method != 'GET':
        writes.append(dict(path=path, method=request.method, data=request.post_data_json))
    if path == '/profile' and request.method == 'GET':
        if state['profile_failure']:
            status, message = 503, 'Profile refresh unavailable.'
        else:
            data = profile
    elif path == '/profile' and request.method == 'PUT':
        if state['fail_save']:
            state['fail_save'] = False
            status, message = 503, 'Save failed. Please try again.'
        else:
            profile.update(request.post_data_json)
            data = profile
    elif path == '/profile' and request.method == 'DELETE':
        if state['fail_delete']:
            status, message = 503, 'Fixture deletion failed; try again.'
        else:
            message = 'Account deleted'
    elif path == '/profile/deletion':
        data = {'enabled': state['deletion_enabled']}
    elif path == '/profile/connected-apps':
        if state['apps_failure']:
            status, message = 503, 'Connected applications unavailable.'
        else:
            data = {'enabled': state['apps_enabled'], 'apps': [{'name': 'ChatGPT', 'clientId': 'fixture'}] if state['connected'] else []}
    elif path == '/profile/connected-apps/chatgpt' and request.method == 'DELETE':
        if state['fail_disconnect']:
            state['fail_disconnect'] = False
            status, message = 503, 'Could not disconnect.'
        else:
            state['connected'] = False
    elif path == '/features':
        data = {'enabled': True, 'coach': True, 'nutritionEstimate': True, 'planEnhancement': True}
    elif path == '/splits/active':
        data = None if state['empty'] else {'id': 'fixture-split', 'name': 'Upper / Lower', 'days': []}
    elif path == '/planning/current':
        if state.get('plan_failure'):
            status, message = 503, 'Plan unavailable'
        else:
            data = None if state['empty'] else {'preferences': preferences}
    elif path == '/diet/day':
        if state.get('targets_failure'):
            status, message = 503, 'Targets unavailable'
        else:
            data = {'entries': [], 'targets': None if state['empty'] else targets, 'totals': {'calories': 0}}
    elif path == '/diet/targets' and request.method == 'PUT':
        if state['fail_save']:
            state['fail_save'] = False
            status, message = 503, 'Targets could not save. Please retry.'
        else:
            targets.update(request.post_data_json)
            data = targets if any(v is not None for v in targets.values()) else None
    elif path == '/ai/usage':
        data = {'unlimited': False, 'remainingActions': 10, 'dailyActions': 10}
    elif path == '/coach/ask' and request.method == 'POST':
        data = {'answer': 'Synthetic coach answer. Review your saved training before increasing the next load.'}
    else:
        unexpected.append((request.method, path))
        status, message = 503, 'Unexpected fixture request'
    route.fulfill(status=status, headers=headers, content_type='application/json',
                  body=json.dumps({'success': status == 200, 'data': data, 'message': message})
                  if path != '/profile/connected-apps' or status != 200 else json.dumps(data))

def exercise_settings(page, theme):
    page.set_viewport_size({'width': 390, 'height': 844})
    page.get_by_role('button', name='Edit profile', exact=True).click()
    dialog = page.get_by_role('dialog', name='Edit profile', exact=True)
    expect(dialog.get_by_label('Display name')).to_be_focused()
    page.screenshot(path=str(output / f'edit-390-{theme}.png'))
    dialog.get_by_role('button', name='Save changes').focus()
    page.keyboard.press('Tab')
    expect(dialog.get_by_role('button', name='Close dialog')).to_be_focused()
    assert dialog.get_by_role('button', name='Close dialog').evaluate("el => getComputedStyle(el).outlineStyle != 'none'")
    page.keyboard.press('Shift+Tab')
    expect(dialog.get_by_role('button', name='Save changes')).to_be_focused()
    count = len(writes)
    page.keyboard.press('Escape')
    expect(page.get_by_role('button', name='Edit profile', exact=True)).to_be_focused()
    assert len(writes) == count
    checks.append(f'{theme}: sheet traps focus; Escape cancels and restores focus')

    page.get_by_role('button', name='Edit profile', exact=True).click()
    dialog.get_by_label('Display name').fill('Alex Updated')
    state['fail_save'] = True
    dialog.get_by_role('button', name='Save changes').click()
    expect(dialog.get_by_role('alert')).to_contain_text('Save failed')
    expect(dialog.get_by_label('Display name')).to_have_value('Alex Updated')
    page.screenshot(path=str(output / f'failed-save-390-{theme}.png'))
    dialog.get_by_role('button', name='Save changes').click()
    expect(dialog).not_to_be_visible()
    expect(page.get_by_role('heading', name='Alex Updated')).to_be_visible()
    assert writes[-1]['data'] == {'name': 'Alex Updated', 'profilePhotoUrl': ''}
    page.reload(wait_until='domcontentloaded')
    expect(page.get_by_role('heading', name='Alex Updated')).to_be_visible()
    checks.append(f'{theme}: failed save retains draft; retry and refresh preserve identity')

    page.get_by_role('button', name=re.compile(r'^Fitness goal')).click()
    goal = page.get_by_role('dialog', name='Fitness goal', exact=True)
    goal.get_by_label('Current goal').select_option('GET_STRONGER')
    goal.get_by_role('button', name='Save changes').click()
    expect(goal).not_to_be_visible()
    assert writes[-1]['data'] == {'goal': 'GET_STRONGER'}
    page.get_by_role('button', name='Keep current targets').click()
    assert targets == original_targets
    checks.append(f'{theme}: goal edit does not automatically recalculate nutrition')

    page.get_by_role('button', name=re.compile(r'^Training preferences')).click()
    training = page.get_by_role('dialog', name='Training preferences', exact=True)
    training.get_by_label('Experience level').select_option('ADVANCED')
    training.get_by_label('Training days per week').select_option('5')
    training.get_by_role('button', name='Save changes').click()
    expect(training).not_to_be_visible()
    assert writes[-1]['data'] == {'experience': 'ADVANCED', 'daysPerWeek': 5}
    checks.append(f'{theme}: supported training fields preserve their API payload')

    switch = page.get_by_role('switch', name='Dark appearance')
    old_theme = page.evaluate("localStorage.getItem('wellfitness-theme')")
    switch.click()
    expect(switch).to_have_attribute('aria-checked', 'false' if old_theme == 'dark' else 'true')
    page.reload(wait_until='domcontentloaded')
    expect(switch).to_have_attribute('aria-checked', 'false' if old_theme == 'dark' else 'true')
    switch.click()
    checks.append(f'{theme}: appearance persists across refresh with accessible switch state')

    page.get_by_role('button', name=re.compile(r'^Measurement units')).click()
    units = page.get_by_role('dialog', name='Measurement units', exact=True)
    units.get_by_label('Weight', exact=True).select_option('LB')
    units.get_by_label('Height', exact=True).select_option('IN')
    units.get_by_role('button', name='Save changes').click()
    expect(units).not_to_be_visible()
    assert writes[-1]['data'] == {'unitsWeight': 'LB', 'unitsHeight': 'IN'}
    page.reload(wait_until='domcontentloaded')
    expect(page.get_by_role('button', name=re.compile(r'^Body weight'))).to_contain_text('159.8 lb')
    page.get_by_role('button', name=re.compile(r'^Body weight')).click()
    weight = page.get_by_role('dialog', name='Body weight', exact=True)
    weight.get_by_label('Body weight (lb)').fill('1')
    count = len(writes)
    weight.get_by_role('button', name='Save changes').click()
    expect(weight.get_by_role('alert')).to_contain_text('20 and 500 kg')
    assert len(writes) == count
    weight.get_by_label('Body weight (lb)').fill('165')
    weight.get_by_role('button', name='Save changes').click()
    expect(weight).not_to_be_visible()
    assert writes[-1]['data'] == {'bodyweightKg': 74.84}
    page.get_by_role('button', name=re.compile(r'^Height')).click()
    height = page.get_by_role('dialog', name='Height', exact=True)
    height.get_by_label('Height (ft)').fill('5')
    height.get_by_label('Height (in)').fill('9')
    height.get_by_role('button', name='Save changes').click()
    expect(height).not_to_be_visible()
    assert writes[-1]['data'] == {'heightCm': 175}
    checks.append(f'{theme}: units persist; invalid weight blocked; lb and ft/in save canonical metric values')

    page.get_by_role('button', name=re.compile(r'^Preferred workout time')).click()
    time = page.get_by_role('dialog', name='Workout time', exact=True)
    time.get_by_label('Preferred workout time').fill('06:45')
    time.get_by_role('button', name='Save changes').click()
    expect(time).not_to_be_visible()
    assert writes[-1]['data'] == {'notificationTime': '06:45'}
    page.get_by_role('button', name=re.compile(r'^Preferred workout time')).click()
    time.get_by_role('button', name='Clear time').click()
    time.get_by_role('button', name='Save changes').click()
    expect(time).not_to_be_visible()
    assert writes[-1]['data'] == {'notificationTime': ''}
    checks.append(f'{theme}: workout time and clearing work without fake notification controls')

    page.get_by_role('button', name='Edit targets', exact=True).click()
    nutrition = page.get_by_role('dialog', name='Daily targets', exact=True)
    for name, value in [('Calories (kcal)', '2400'), ('Protein (g)', '140'), ('Carbs (g)', '280'), ('Fat (g)', '70')]:
        nutrition.get_by_label(name, exact=True).fill(value)
    nutrition.get_by_role('button', name='Save targets').click()
    expect(nutrition).not_to_be_visible()
    assert writes[-1]['data'] == dict(calories=2400, proteinGrams=140, carbsGrams=280, fatGrams=70)
    page.get_by_role('button', name='Edit targets', exact=True).click()
    nutrition.get_by_label('Calories (kcal)', exact=True).fill('2500')
    state['fail_save'] = True
    nutrition.get_by_role('button', name='Save targets').click()
    expect(nutrition.get_by_role('alert')).to_contain_text('could not save')
    expect(nutrition.get_by_label('Calories (kcal)', exact=True)).to_have_value('2500')
    nutrition.get_by_role('button', name='Cancel').click()
    checks.append(f'{theme}: shared target sheet saves exact values and retains failed drafts')

    page.get_by_text('Permissions & privacy', exact=True).click()
    expect(page.get_by_text('Only the permissions you approved apply.', exact=False)).to_be_visible()
    disconnect = page.get_by_role('button', name='Disconnect', exact=True)
    disconnect.click()
    confirmation = page.get_by_role('dialog', name='Disconnect ChatGPT?', exact=True)
    count = len(writes)
    confirmation.get_by_role('button', name='Cancel').click()
    assert len(writes) == count
    expect(disconnect).to_be_focused()
    disconnect.click()
    state['fail_disconnect'] = True
    confirmation.get_by_role('button', name='Disconnect ChatGPT', exact=True).click()
    expect(confirmation.get_by_role('alert')).to_contain_text('Could not disconnect')
    confirmation.get_by_role('button', name='Disconnect ChatGPT', exact=True).click()
    expect(confirmation).not_to_be_visible()
    expect(page.get_by_role('button', name='Connection guide')).to_be_visible()
    checks.append(f'{theme}: disconnect cancellation, error and retry use existing endpoint only')

    state['apps_failure'] = True
    page.reload(wait_until='domcontentloaded')
    expect(page.get_by_role('button', name='Retry connected apps')).to_be_visible()
    state['apps_failure'] = False
    page.get_by_role('button', name='Retry connected apps').click()
    expect(page.get_by_role('button', name='Connection guide')).to_be_visible()
    checks.append(f'{theme}: failed connection status remains unknown and retry recovers')

    page.get_by_role('button', name='Edit targets', exact=True).click()
    for name in ['Calories (kcal)', 'Protein (g)', 'Carbs (g)', 'Fat (g)']:
        nutrition.get_by_label(name, exact=True).fill('')
    nutrition.get_by_role('button', name='Save targets').click()
    expect(nutrition).not_to_be_visible()
    expect(page.get_by_role('heading', name='No daily targets yet')).to_be_visible()
    assert all(v is None for v in writes[-1]['data'].values())
    checks.append(f'{theme}: clearing all targets preserves existing removal behavior')

    page.get_by_role('button', name='Delete account', exact=False).click()
    deletion = page.get_by_role('dialog', name='Delete account?', exact=True)
    field = deletion.get_by_label('Type DELETE to confirm')
    expect(field).to_be_focused()
    field.fill('delete')
    expect(deletion.get_by_role('button', name='Delete permanently')).to_be_disabled()
    page.keyboard.press('Escape')
    expect(deletion).not_to_be_visible()
    page.get_by_role('button', name='Delete account', exact=False).click()
    field.fill('DELETE')
    deletion.get_by_role('button', name='Delete permanently').click()
    expect(deletion.get_by_role('alert')).to_contain_text('Fixture deletion failed')
    assert page.evaluate("localStorage.getItem('authToken')") == 'phase9-isolated-fixture'
    page.screenshot(path=str(output / f'delete-error-390-{theme}.png'))
    deletion.get_by_role('button', name='Cancel').click()
    checks.append(f'{theme}: exact deletion confirmation; failure preserves account and focus behavior')
    state['deletion_enabled'] = False
    page.reload(wait_until='domcontentloaded')
    expect(page.get_by_role('heading', name='Account', exact=True)).to_be_visible()
    expect(page.get_by_role('button', name='Delete account', exact=False)).to_have_count(0)
    checks.append(f'{theme}: account deletion remains feature-gated')
    page.get_by_role('button', name='Sign out', exact=True).click()
    page.get_by_role('dialog', name='Sign out?', exact=True).get_by_role('button', name='Cancel').click()
    assert page.evaluate("localStorage.getItem('authToken')") == 'phase9-isolated-fixture'
    checks.append(f'{theme}: cancel sign-out preserves authentication')

    state['empty'] = True
    page.reload(wait_until='domcontentloaded')
    expect(page.get_by_role('heading', name='No personal plan yet')).to_be_visible()
    expect(page.get_by_role('heading', name='No daily targets yet')).to_be_visible()
    page.screenshot(path=str(output / f'empty-390-{theme}.png'), full_page=True)
    checks.append(f'{theme}: empty plan and nutrition provide real setup paths')
    state['empty'] = False

    page.get_by_role('button', name='Help & support', exact=True).click()
    expect(page).to_have_url(args.base + '/support')
    expect(page.locator('.public-info')).to_be_visible()
    state['hold_profile'] = True
    page.go_back(wait_until='domcontentloaded')
    expect(page.get_by_role('status', name='Loading profile settings')).to_be_visible()
    page.screenshot(path=str(output / f'loading-390-{theme}.png'), full_page=True)
    state['hold_profile'] = False
    for route in held:
        route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': args.base},
                      body=json.dumps({'success': True, 'data': profile}))
    held.clear()
    expect(page.get_by_role('heading', name='Health details', exact=True)).to_be_visible()
    checks.append(f'{theme}: support navigation, Browser Back and real pending-request skeleton')

    page.get_by_role('button', name='Help & support', exact=True).click()
    expect(page.locator('.public-info')).to_be_visible()
    state['profile_failure'] = True
    page.go_back(wait_until='domcontentloaded')
    expect(page.get_by_role('button', name='Retry profile')).to_be_visible()
    expect(page.get_by_role('heading', name='Alex Updated')).to_be_visible()
    page.screenshot(path=str(output / f'profile-error-390-{theme}.png'), full_page=True)
    state['profile_failure'] = False
    page.get_by_role('button', name='Retry profile').click()
    expect(page.get_by_role('button', name='Retry profile')).not_to_be_visible()
    checks.append(f'{theme}: profile refresh failure retains saved details and retry recovers')

    state.update(plan_failure=True, targets_failure=True)
    page.reload(wait_until='domcontentloaded')
    expect(page.get_by_role('button', name='Retry plan details')).to_be_visible()
    expect(page.get_by_role('button', name='Retry targets')).to_be_visible()
    state.update(plan_failure=False, targets_failure=False)
    page.get_by_role('button', name='Retry plan details').click()
    page.get_by_role('button', name='Retry targets').click()
    expect(page.get_by_role('button', name='Retry plan details')).not_to_be_visible()
    expect(page.get_by_role('button', name='Retry targets')).not_to_be_visible()
    checks.append(f'{theme}: plan and nutrition errors recover independently')

    # Destructive actions only touch these in-memory fixtures. Existing logout behavior is exercised unchanged.
    state['deletion_enabled'] = True
    page.reload(wait_until='domcontentloaded')
    page.get_by_role('button', name='Delete account', exact=True).click()
    state['fail_delete'] = False
    page.get_by_role('dialog', name='Delete account?', exact=True).get_by_label('Type DELETE to confirm').fill('DELETE')
    page.get_by_role('dialog', name='Delete account?', exact=True).get_by_role('button', name='Delete permanently').click()
    page.wait_for_url('**/login')
    assert page.evaluate("localStorage.getItem('authToken')") is None
    checks.append(f'{theme}: synthetic deletion succeeds and invokes existing logout')
    page.evaluate("localStorage.setItem('authToken','phase9-isolated-fixture')")
    page.goto(args.base + '/profile', wait_until='domcontentloaded')
    page.get_by_role('button', name='Sign out', exact=True).click()
    page.get_by_role('dialog', name='Sign out?', exact=True).get_by_role('button', name='Sign out', exact=True).click()
    page.wait_for_url('**/login')
    assert page.evaluate("localStorage.getItem('authToken')") is None
    checks.append(f'{theme}: synthetic sign-out succeeds without changing authentication code')

with sync_playwright() as p:
    browser = p.chromium.launch()
    for theme in ['dark', 'light']:
        profile.clear(); profile.update(original_profile)
        targets.clear(); targets.update(original_targets)
        state.update(connected=True, deletion_enabled=True, apps_failure=False, empty=False, fail_delete=True,
                     profile_failure=False, plan_failure=False, targets_failure=False)
        context = browser.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
        context.route('**/*', intercept)
        context.add_init_script("""if (!sessionStorage.getItem('phase9-seeded')) {
          sessionStorage.setItem('phase9-seeded','true'); localStorage.setItem('authToken','phase9-isolated-fixture');
          localStorage.setItem('wellfitness-theme', '%s'); }""" % theme)
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(args.base + '/profile', wait_until='domcontentloaded')
        expect(page.get_by_text('alex@example.invalid', exact=True).first).to_be_visible()
        for width in ([390, 1440] if args.before else [320, 360, 390, 430, 768, 1024, 1440, 1920]):
            page.set_viewport_size({'width': width, 'height': 900 if width >= 768 else 844})
            page.evaluate('window.scrollTo(0,0)')
            page.wait_for_timeout(400)
            page.screenshot(path=str(output / f'{"before" if args.before else "profile"}-{width}-{theme}.png'), full_page=True)
            if not args.before:
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'Overflow {width}/{theme}'
                assert page.get_by_role('heading', name='Profile', exact=True).count() == 1
                small = page.locator('.profile-page').evaluate("""el => [...el.querySelectorAll('button,summary,a')].filter(n => {
                  const r=n.getBoundingClientRect(); return r.width && r.height && (r.height < 43.9 || r.width < 43.9);
                }).map(n => n.textContent.trim())""")
                assert not small, (width, theme, small)
                page.get_by_role('button', name='Edit profile', exact=True).click()
                sheet = page.get_by_role('dialog', name='Edit profile', exact=True)
                expect(sheet).to_be_visible()
                assert sheet.evaluate('el => el.scrollWidth <= el.clientWidth'), f'Sheet overflow {width}/{theme}'
                assert sheet.evaluate("el => getComputedStyle(el).animationName") == 'none'
                if width in [390, 1440]:
                    page.screenshot(path=str(output / f'edit-{width}-{theme}.png'))
                page.keyboard.press('Escape')
                expect(sheet).not_to_be_visible()
                checks.append(f'{width}px {theme}: no overflow; one page heading')
        if not args.before:
            try:
                exercise_settings(page, theme)
            except Exception:
                page.screenshot(path=str(output / 'last-failure.png'), full_page=True)
                print(json.dumps({'url': page.url, 'statuses': page.get_by_role('status').all_text_contents(),
                                  'held_requests': len(held), 'headings': page.get_by_role('heading').all_text_contents()}))
                raise
        context.close()
    if not args.before:
        for theme in ['dark', 'light']:
            for width in [390, 1440]:
                context = browser.new_context(viewport={'width': width, 'height': 900}, reduced_motion='reduce')
                context.route('**/*', intercept)
                context.add_init_script("localStorage.setItem('authToken','phase9-isolated-fixture'); localStorage.setItem('wellfitness-theme','%s');" % theme)
                page = context.new_page()
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.goto(args.base + '/ai-coach', wait_until='domcontentloaded')
                expect(page.get_by_role('heading', name='AI Coach', exact=True)).to_be_visible()
                page.get_by_role('textbox').fill('What should I focus on this week?')
                page.get_by_role('button', name='Send message', exact=True).click()
                expect(page.locator('.ai-coach-message--assistant').filter(has_text='Synthetic coach answer')).to_be_visible()
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                checks.append(f'Phase 8 regression: {width}px {theme} conversation still works')
                context.close()
    browser.close()
print(json.dumps({'passed': len(checks), 'pageErrors': errors, 'unexpected': unexpected, 'screenshots': str(output)}, indent=2))
assert not errors and not unexpected
