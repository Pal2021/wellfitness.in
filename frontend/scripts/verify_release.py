"""Release workout regression against real UI and isolated, in-memory API fixtures."""
import argparse
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--base', default='http://127.0.0.1:5174')
parser.add_argument('--output', required=True)
parser.add_argument('--lock-only', action='store_true', help='Simulate suspended callbacks, resume and offline recovery')
args = parser.parse_args()
if urlparse(args.base).scheme != 'http' or urlparse(args.base).hostname not in ['127.0.0.1', 'localhost']:
    raise SystemExit('Use an isolated local HTTP origin, never production.')
out = Path(args.output)
out.mkdir(parents=True, exist_ok=True)
checks, errors, unexpected, writes = [], [], [], []
profile = dict(id='release-fixture', name='Release fixture', email='test@example.invalid', onboardingComplete=True, unitsWeight='KG')
catalog = [dict(id='fixture-press', name='Bench Press', muscleGroup='CHEST', equipment='BARBELL'),
           dict(id='fixture-row', name='Cable Row', muscleGroup='BACK', equipment='CABLE')]
day = dict(id='fixture-push', label='Push', dayOfWeek='MON', isRestDay=False,
           exercises=[dict(exerciseId='fixture-press', exerciseName='Bench Press', defaultSets=3, defaultReps=8)])
state = dict(session=None, sets=[], elapsed_offset=0, fail_clock=False, clock_reads=0)


def now():
    return datetime.now(timezone.utc).isoformat()


def saved_session():
    seconds = int((datetime.now(timezone.utc) - datetime.fromisoformat(state['session']['startTime'])).total_seconds())
    return dict(state['session'], elapsedSeconds=min(10800, seconds + state['elapsed_offset']))


def intercept(route):
    request = route.request
    parsed = urlparse(request.url)
    if '/api/' not in parsed.path:
        if parsed.netloc == urlparse(args.base).netloc:
            route.continue_()
        else:
            route.abort()
        return
    path = parsed.path.split('/api', 1)[1]
    headers = {'Access-Control-Allow-Origin': args.base, 'Access-Control-Allow-Headers': 'authorization,content-type',
               'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'}
    if request.method == 'OPTIONS':
        route.fulfill(status=204, headers=headers)
        return
    data, status = None, 200
    if path == '/profile':
        data = profile
    elif path == '/features':
        data = dict(enabled=False, coach=False, planEnhancement=False)
    elif path == '/exercises':
        data = catalog
    elif path == '/splits/active':
        data = dict(id='fixture-plan', name='Push / Pull', days=[day])
    elif path == '/workouts/active':
        if state['session'] and state['session']['status'] != 'COMPLETED':
            data = saved_session()
    elif path == '/workouts/start' and request.method == 'POST':
        assert state['session'] is None
        state['session'] = dict(id='release-session', splitDayId=day['id'], splitDayLabel='Push', status='ACTIVE', startTime=now(), elapsedSeconds=0)
        data = state['session']
    elif path == '/workouts/release-session/sets':
        if request.method == 'POST':
            body = request.post_data_json
            assert not any(s['exerciseId'] == body['exerciseId'] and s['setNumber'] == body['setNumber'] for s in state['sets'])
            data = dict(body, id='release-set', completed=True, exerciseName='Bench Press')
            state['sets'].append(data)
        else:
            data = state['sets']
    elif path == '/workouts/release-session/end' and request.method == 'POST':
        assert state['session']['status'] != 'COMPLETED'
        state['session'].update(status='COMPLETED', endTime=now(), totalVolumeKg=sum(s['weightKg'] * s['reps'] for s in state['sets']))
        data = state['session']
    elif path == '/workouts/release-session':
        state['clock_reads'] += 1
        status = 503 if state['fail_clock'] else 200
        data = None if state['fail_clock'] else saved_session()
    elif path.startswith('/workouts/exercise-history/') or path.startswith('/workouts/exercise-progress/'):
        # Existing previous-performance reads have no data for this synthetic new account.
        if request.method != 'GET':
            unexpected.append(request.method + ' ' + path)
            status = 405
        data = []
    else:
        unexpected.append(request.method + ' ' + path)
        status = 404
    if request.method != 'GET':
        writes.append(path)
    route.fulfill(status=status, headers=headers, content_type='application/json', body=json.dumps(dict(success=status == 200, data=data)))


with sync_playwright() as p:
    browser = p.chromium.launch()
    for theme in ['dark', 'light']:
        state.update(session=None, sets=[], elapsed_offset=0, fail_clock=False, clock_reads=0)
        writes.clear()
        context = browser.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
        context.route('**/*', intercept)
        context.add_init_script("if (!sessionStorage.getItem('release-seeded')) {sessionStorage.setItem('release-seeded','true'); localStorage.setItem('authToken','synthetic-release'); localStorage.setItem('wellfitness-theme','%s');}" % theme)
        if args.lock_only:
            context.add_init_script("""
                const wallNow = Date.now.bind(Date);
                window.fixtureClockOffset = 0;
                Date.now = () => wallNow() + window.fixtureClockOffset;
                const interval = window.setInterval.bind(window);
                window.fixtureSuspended = false;
                window.setInterval = (callback, delay, ...args) => interval(() => {
                    if (!window.fixtureSuspended) callback(...args);
                }, delay);
            """)
        page = context.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(args.base + '/workout/log', wait_until='networkidle')
        expect(page.get_by_label('Training day')).to_contain_text('Push')
        page.get_by_label('Training day').select_option(day['id'])
        page.get_by_role('button', name='Start session', exact=True).click()
        page.get_by_role('dialog', name='Start workout?').get_by_role('button', name='Cancel', exact=True).click()
        assert state['session'] is None and not writes
        checks.append(theme + ': cancel creates no workout; actual split name shown')
        page.get_by_role('button', name='Start session', exact=True).click()
        page.get_by_role('dialog', name='Start workout?').get_by_role('button', name='Start workout', exact=True).click()
        expect(page.locator('.session-elapsed')).to_have_text('00:00')
        checks.append(theme + ': timer appears immediately at 00:00')
        if args.lock_only:
            reads = state['clock_reads']
            page.evaluate("window.fixtureSuspended = true; Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); window.fixtureClockOffset = 3600000")
            assert state['clock_reads'] == reads
            state['elapsed_offset'] = 3600
            page.evaluate("Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('pageshow'))")
            expect(page.locator('.session-elapsed')).to_have_text(re.compile(r'^1:00:\d{2}$'))
            page.wait_for_load_state('networkidle')
            assert state['clock_reads'] == reads + 1
            checks.append(theme + ': one-hour lock gap counts without interval callbacks; resume events coalesce')
            state['elapsed_offset'] = 7200
            page.evaluate("window.dispatchEvent(new Event('pageshow'))")
            expect(page.locator('.session-elapsed')).to_have_text(re.compile(r'^2:00:\d{2}$'))
            checks.append(theme + ': server corrects underreported time on page-cache restore')
            page.reload(wait_until='networkidle')
            expect(page.locator('.session-elapsed')).to_have_text(re.compile(r'^2:00:\d{2}$'))
            checks.append(theme + ': refresh retains authoritative two-hour duration')
            state['fail_clock'] = True
            page.evaluate("window.fixtureSuspended = true; window.fixtureClockOffset = 600000; window.dispatchEvent(new Event('pageshow'))")
            page.wait_for_load_state('networkidle')
            expect(page.locator('.session-elapsed')).to_have_text(re.compile(r'^2:10:\d{2}$'))
            assert writes == ['/workouts/start']
            checks.append(theme + ': offline resume keeps wall-clock progress; no extra workout mutations')
            context.close()
            continue
        page.get_by_label('Set 1 weight in kg', exact=True).fill('60')
        page.get_by_label('Set 1 repetitions', exact=True).fill('8')
        page.get_by_role('button', name='Complete set 1', exact=True).click()
        expect(page.get_by_label('Set 1: 60 kg, 8 repetitions, saved', exact=True)).to_be_visible()
        deadline = page.evaluate("localStorage.getItem('workout_rest_release-session')")
        assert deadline and int(deadline) > 0 and len(state['sets']) == 1
        checks.append(theme + ': one saved set starts timestamp-based rest')
        elapsed_before = page.locator('.session-elapsed').inner_text()
        page.reload(wait_until='networkidle')
        expect(page.get_by_label('Set 1: 60 kg, 8 repetitions, saved', exact=True)).to_be_visible()
        expect(page.get_by_role('timer', name='Rest time remaining')).not_to_have_text('00:00')
        assert page.evaluate("localStorage.getItem('workout_rest_release-session')") == deadline
        assert page.locator('.session-elapsed').inner_text() >= elapsed_before
        checks.append(theme + ': elapsed time, saved sets and rest deadline survive refresh')
        for width in [320, 390, 768, 1440]:
            page.set_viewport_size(dict(width=width, height=900 if width >= 768 else 844))
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            if width in [390, 1440]:
                page.screenshot(path=str(out / f'workout-rest-{width}-{theme}.png'), full_page=True, animations='disabled')
            checks.append(f'{theme}: active workout fits {width}px')
        page.get_by_role('button', name='Add 15 seconds of rest', exact=True).click()
        assert int(page.evaluate("localStorage.getItem('workout_rest_release-session')")) == int(deadline) + 15000
        page.get_by_role('button', name='Skip rest', exact=True).click()
        expect(page.get_by_role('button', name='Skip rest', exact=True)).not_to_be_visible()
        assert page.evaluate("localStorage.getItem('workout_rest_release-session')") in [None, '0']
        checks.append(theme + ': rest adjustment and skip work')
        page.get_by_role('button', name='Add exercise', exact=True).click()
        picker = page.get_by_role('dialog', name='Add exercise', exact=True)
        picker.get_by_label('Search exercises to log').fill('Cable')
        picker.get_by_role('button', name='Cable Row', exact=False).click()
        try:
            expect(page.get_by_role('heading', name='Cable Row', exact=True)).to_be_visible()
        except AssertionError:
            page.screenshot(path=str(out / 'exercise-selection-failure.png'), full_page=True)
            print(json.dumps({'headings': page.get_by_role('heading').all_text_contents(), 'dialogs': page.get_by_role('dialog').all_text_contents()}))
            raise
        checks.append(theme + ': exercise search adds an existing catalog exercise')
        page.get_by_role('button', name='Finish', exact=True).click()
        page.get_by_role('dialog', name='Finish workout?').get_by_role('button', name='Keep training', exact=True).click()
        assert state['session']['status'] != 'COMPLETED'
        page.get_by_role('button', name='Finish', exact=True).click()
        page.get_by_role('dialog', name='Finish workout?').get_by_role('button', name='Finish workout', exact=True).click()
        expect(page.get_by_role('heading', name='Workout Complete', exact=True)).to_be_visible()
        assert state['session']['totalVolumeKg'] == 480 and len(state['sets']) == 1
        assert writes.count('/workouts/start') == writes.count('/workouts/release-session/sets') == writes.count('/workouts/release-session/end') == 1
        page.screenshot(path=str(out / f'workout-complete-{theme}.png'), full_page=True, animations='disabled')
        checks.append(theme + ': cancel/confirm finish preserves sets, volume and one completion')
        context.close()
    browser.close()
assert not errors and not unexpected, (errors, unexpected)
result = dict(passed=len(checks), checks=checks, pageErrors=errors, unexpected=unexpected)
(out / ('lock-results.json' if args.lock_only else 'results.json')).write_text(json.dumps(result, indent=2))
print(json.dumps(result))
