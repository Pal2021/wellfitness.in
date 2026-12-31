"""Cross-feature UI matrix using synthetic fixtures; all outbound traffic is intercepted."""
import argparse
import json
from collections import Counter
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--base', default='http://127.0.0.1:5177')
parser.add_argument('--output', required=True)
parser.add_argument('--stage', default='after')
parser.add_argument('--interactions-only', action='store_true')
parser.add_argument('--assets-only', action='store_true')
parser.add_argument('--motion-only', action='store_true', help='Check meaningful motion/reduced motion and record a local review video')
args = parser.parse_args()
if urlparse(args.base).scheme != 'http' or urlparse(args.base).hostname not in ['127.0.0.1','localhost']:
    raise SystemExit('Use an isolated local HTTP origin, never production.')
out = Path(args.output)
out.mkdir(parents=True, exist_ok=True)
checks, errors, unexpected, overflow, small, requests, console_errors, writes = [], [], [], [], {}, [], [], []
state = {'scenario': 'populated'}
held_coach = []
now = datetime.now()
today = now.strftime('%Y-%m-%d')
exercise = dict(id='fixture-press', name='Bench Press', muscleGroup='CHEST', equipment='BARBELL', difficulty='INTERMEDIATE', description='Fixture exercise description', instructions='Keep your feet planted and lower with control.')
catalog = [exercise, dict(id='fixture-row', name='Cable Row', muscleGroup='BACK', equipment='CABLE', difficulty='BEGINNER')]
profile = dict(id='polish-fixture', name='Test account', email='test@example.invalid', onboardingComplete=True, bodyweightKg=75, heightCm=175, goal='BUILD_MUSCLE', experience='INTERMEDIATE', daysPerWeek=3, unitsWeight='KG', unitsHeight='CM')
days = [dict(id='fixture-day-'+day, dayOfWeek=day, label='Push' if index % 2 == 0 else 'Pull', isRestDay=False, exercises=[dict(exerciseId=exercise['id'], exerciseName='Bench Press', defaultSets=3, defaultReps=8)]) for index, day in enumerate(['MON','TUE','WED','THU','FRI','SAT','SUN'])]
split = dict(id='fixture-split', name='Push / Pull', days=days)
sets = [dict(id=f'fixture-set-{n}', exerciseId=exercise['id'], exerciseName=exercise['name'], setNumber=n, weightKg=60, reps=8, completed=True, isPr=n == 1) for n in [1,2,3]]
sessions = [dict(id=f'fixture-session-{n}', status='COMPLETED', splitDayLabel='Push', startTime=(now-timedelta(days=n+1, minutes=45)).isoformat(), endTime=(now-timedelta(days=n+1)).isoformat(), totalVolumeKg=1440) for n in range(4)]
history = [dict(sessionId=s['id'], startTime=s['startTime'], splitDayLabel='Push', sets=sets, bestWeightKg=60, volumeKg=1440) for s in sessions]
active = dict(id='fixture-active', status='ACTIVE', startTime=(now-timedelta(minutes=12)).isoformat(), splitDayId=days[now.weekday()]['id'], splitDayLabel='Push', elapsedSeconds=720)
targets = dict(calories=2200, proteinGrams=150, carbsGrams=250, fatGrams=65)
meal = dict(id='fixture-meal', loggedDate=today, mealType='BREAKFAST', foodName='Eggs', serving='2 eggs', calories=140, proteinGrams=12, carbsGrams=1, fatGrams=10)
meals = [meal]
weights = [dict(id=f'weight-{i}', loggedDate=(now-timedelta(days=i*7)).strftime('%Y-%m-%d'), weightKg=75+i*.5) for i in range(4)]

def check(value, label):
    assert value, label
    checks.append(label)

def intercept(route):
    request = route.request
    parsed = urlparse(request.url)
    if '/api/' not in parsed.path:
        if parsed.netloc == urlparse(args.base).netloc: route.continue_()
        else: route.abort()
        return
    path = parsed.path.split('/api', 1)[1]
    headers = {'Access-Control-Allow-Origin': args.base, 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'}
    if request.method == 'OPTIONS':
        route.fulfill(status=204, headers=headers)
        return
    requests.append(path)
    if path == '/coach/ask' and state.get('hold_coach'):
        held_coach.append(route)
        return
    status, data, message = 200, None, ''
    empty = state['scenario'] == 'empty'
    if state['scenario'] == 'error' and path != '/profile':
        status, message = 503, 'Synthetic service unavailable. Try again.'
    elif path == '/profile': data = profile
    elif path == '/features': data = dict(enabled=True, coach=True, planEnhancement=True, nutritionEstimation=True)
    elif path == '/profile/deletion': data = {'enabled': False}
    elif path == '/profile/connected-apps': data = {'enabled': True, 'apps': [{'clientId': 'fixture', 'name': 'ChatGPT'}]}
    elif path == '/planning/current': data = {'preferences': {'targetWeightKg': 72, 'goal': 'BUILD_MUSCLE', 'activityLevel': 'MODERATE', 'daysPerWeek': 3, 'dietaryPreferences': 'Vegetarian'}, 'currentTargets': targets, 'currentSplit': split}
    elif path == '/profile/weight-entries': data = [] if empty else weights
    elif path == '/splits/active': data = None if empty else split
    elif path == '/split-templates' or path.startswith('/split-templates/recommended'): data = [{'id': 'fixture-template', 'name': 'Full body', 'frequencyDays': 3, 'difficulty': 'BEGINNER'}]
    elif path.startswith('/split-templates/'): data = days
    elif path == '/dashboard': data = dict(totalWorkouts=0 if empty else 42, streak={'current': 0 if empty else 3, 'longest': 7})
    elif path == '/prs': data = [] if empty else [dict(id='fixture-pr', exerciseName='Bench Press', estimated1rm=76, achievedAt=None, source='HISTORICAL')]
    elif path == '/workouts/active': data = None if empty else active
    elif path == '/workouts/history': data = [] if empty else sessions
    elif path == '/workouts/exercise-progress': data = [] if empty else [dict(exerciseId=exercise['id'], exerciseName=exercise['name'], sessionCount=4, lastPerformedAt=sessions[0]['startTime'])]
    elif path.startswith('/workouts/exercise-progress/'): data = [] if empty else history
    elif path.startswith('/workouts/exercise-history/') and path.endswith('/imported'): data = [] if empty else [dict(id='import-fixture', originalExerciseName='Bench Press', weightKg=30, reps=10, performedAt=None, bodyweight=False, weightConvention='BARBELL_PLATES_ONLY', compatibleWithCurrent=False)]
    elif path.startswith('/workouts/exercise-history/'): data = [] if empty else history
    elif path.startswith('/workouts/') and path.endswith('/sets'): data = sets if 'fixture-session' in path else []
    elif path.startswith('/workouts/'): data = active
    elif path == '/exercises': data = [] if empty else catalog
    elif path.startswith('/exercises/'): data = exercise
    elif path == '/diet/day': data = {'entries': [] if empty else meals, 'targets': None if empty else targets, 'totals': {key: 0 if empty else sum(m.get(key) or 0 for m in meals) for key in ['calories','proteinGrams','carbsGrams','fatGrams']}}
    elif path == '/diet/recent-entries': data = [] if empty else [meal]
    elif path == '/diet/nutrients': data = dict(startDate=today,endDate=today,loggedDays=0 if empty else 1,calendarDays=1,nutrients=[],preferences=dict(age=None,referenceSex='UNSPECIFIED',referenceStandard='UNSPECIFIED',lifeStage='UNSPECIFIED',overrides={}),recommendations=[],recommendationNote='Synthetic macro-only fixture; no micronutrient data.')
    elif path.startswith('/diet/entries') and request.method != 'GET':
        body = request.post_data_json if request.method != 'DELETE' else None
        writes.append(dict(path=path,method=request.method,body=body))
        if request.method == 'POST':
            data = dict(id='synthetic-reused-meal', **body)
            meals.append(data)
        elif request.method == 'PUT':
            data = next(m for m in meals if m['id']==path.split('/')[-1])
            data.update(body)
        elif request.method == 'DELETE': meals[:] = [m for m in meals if m['id']!=path.split('/')[-1]]
    elif path == '/ai/usage': data = dict(dailyActions=10, remainingActions=10, remainingTokens=25000, resetAt='2099-01-01T00:00:00Z', serverNow='2098-12-31T00:00:00Z')
    elif path == '/coach/ask': data = {'answer':'Keep the same load next session. Aim to match all three sets of eight before increasing.'}
    else:
        unexpected.append(path)
        status = 404
    if request.method != 'GET' and path != '/coach/ask' and not path.startswith('/diet/entries'):
        unexpected.append('blocked mutation '+request.method+' '+path)
        status = 405
    route.fulfill(status=status, headers=headers, content_type='application/json', body=json.dumps(dict(success=status == 200, data=data, message=message, pagination={'hasNext': False})))

routes = ['/dashboard','/workout','/splits','/exercises','/exercises/fixture-press','/workout/log','/diet','/diet/add','/progress','/workout/history','/weight','/ai-coach','/profile','/connect/chatgpt','/chatgpt','/support','/privacy','/terms','/']
if args.assets_only: routes = ['/exercises','/exercises/fixture-press','/workout/log']
if args.motion_only: routes = []

with sync_playwright() as p:
    browser = p.chromium.launch()
    context = browser.new_context(**({'record_video_dir': str(out/'recordings'), 'record_video_size': {'width':390,'height':844}} if args.motion_only else {}))
    context.route('**/*', intercept)
    page = context.new_page()
    page.set_default_timeout(10000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: console_errors.append(m.text) if m.type == 'error' and not m.text.startswith('Failed to load resource') else None)
    for theme in ['dark','light']:
        page.goto(args.base + '/login')
        page.evaluate('(t)=>{localStorage.clear();sessionStorage.clear();localStorage.setItem("authToken","synthetic-only");localStorage.setItem("wellfitness-theme",t)}', theme)
        if args.motion_only:
            page.emulate_media(reduced_motion='no-preference')
            page.set_viewport_size({'width':390,'height':844})
            page.goto(args.base+'/dashboard',wait_until='networkidle')
            expect(page.locator('.summary-ring-metric__value').first.locator('.metric-value')).to_have_text('140')
            check(page.locator('.summary-ring-metric__value').first.locator('.metric-value').evaluate('e=>getComputedStyle(e).animationName')=='premium-metric','metric reveals exact stored value '+theme)
            check(page.locator('.summary-rings__progress').first.evaluate('e=>parseFloat(getComputedStyle(e).transitionDuration)>0.5'),'rings transition actual progress '+theme)
            page.wait_for_timeout(900)
            page.screenshot(path=str(out/f'motion-summary-390-{theme}.png'),animations='disabled')
            page.goto(args.base+'/diet',wait_until='networkidle')
            expect(page.get_by_role('progressbar',name='Calorie intake',exact=True)).to_have_attribute('aria-valuenow','140')
            expect(page.locator('.nutrition-energy-ring > span')).to_have_text('6%')
            check(page.locator('.nutrition-meal-visual img').evaluate_all('images=>images.every(i=>!i.src.includes("image-unavailable"))'),'meal category thumbnails use real local assets '+theme)
            check(True,'nutrition ring keeps actual calories and bounded progress '+theme)
            meal_toggle=page.locator('.nutrition-meal-toggle').filter(has_text='Breakfast')
            meal_toggle.click()
            expect(page.get_by_role('button',name='Edit Eggs, 140 kcal',exact=True)).to_be_visible()
            meal_toggle.click()
            expect(page.locator('.nutrition-meal-reveal').first).to_have_attribute('inert','')
            expect(page.get_by_role('button',name='Edit Eggs, 140 kcal',exact=True)).to_have_count(0)
            check(True,'closed meal rows cannot be focused or read; expansion retains saved food '+theme)
            page.get_by_role('button',name='Edit nutrition targets',exact=True).click()
            expect(page.get_by_role('dialog',name='Daily targets',exact=True)).to_be_visible()
            page.keyboard.press('Escape')
            expect(page.get_by_role('dialog')).to_have_count(0)
            check(page.evaluate('document.body.style.overflow!=="hidden"'),'animated dismissal releases scroll lock '+theme)
            page.goto(args.base+'/ai-coach',wait_until='networkidle')
            check(page.locator('.coach-presence:not(.is-processing)').count()==1 and page.locator('.coach-presence.is-processing').count()==0,'idle Coach does not claim processing '+theme)
            state['hold_coach']=True
            page.get_by_role('textbox').fill('Review my recent training')
            page.get_by_role('button',name='Send message',exact=True).click()
            processing=page.locator('.coach-presence.is-processing')
            expect(processing).to_be_visible()
            check(processing.locator('.coach-presence__orbit').evaluate('e=>getComputedStyle(e).animationName')=='premium-orbit','Coach orb moves only during actual pending request '+theme)
            page.wait_for_timeout(1400)
            page.screenshot(path=str(out/f'coach-processing-390-{theme}.png'),animations='disabled')
            page.emulate_media(reduced_motion='reduce')
            check(processing.locator('.coach-presence__orbit').evaluate('e=>getComputedStyle(e).animationName')=='none','processing status remains visible without motion '+theme)
            for route in held_coach:
                route.fulfill(status=200,headers={'Access-Control-Allow-Origin':args.base},content_type='application/json',body=json.dumps({'success':True,'data':{'answer':'Keep the same load next session. Review your completed sets.'}}))
            held_coach.clear();state['hold_coach']=False
            expect(page.locator('.ai-coach-message--assistant p')).to_have_text('Keep the same load next session. Review your completed sets.')
            expect(processing).to_have_count(0)
            check(True,'complete response appears once; no simulated streaming or processing '+theme)
            page.goto(args.base+'/diet',wait_until='networkidle')
            check(page.locator('.metric-value').first.evaluate('e=>getComputedStyle(e).animationName')=='none','reduced motion keeps exact metrics static '+theme)
            page.get_by_role('button',name='Edit nutrition targets',exact=True).click()
            page.keyboard.press('Escape')
            expect(page.get_by_role('dialog')).to_have_count(0)
            check(page.evaluate('document.documentElement.scrollWidth<=innerWidth'),'motion mode fits mobile '+theme)
            page.screenshot(path=str(out/f'reduced-nutrition-390-{theme}.png'),animations='disabled')
        for path in ([] if args.interactions_only else routes):
            start = len(requests)
            page.goto(args.base + path, wait_until='networkidle')
            if path not in ['/connect/chatgpt','/chatgpt','/support','/privacy','/terms','/']:
                check(page.locator('main').count() > 0, path+' renders main content '+theme)
            if args.stage != 'before':
                check(page.locator('h1:visible').count() == 1, path+' has one visible page heading '+theme)
                if path in ['/dashboard','/workout','/diet','/ai-coach']:
                    active_nav = page.locator('.bottom-nav a[aria-current]')
                    check(active_nav.locator('.nav-symbol').count() == 1, path+' active custom symbol has text and current state '+theme)
            for width in [320,360,390,430,768,1024,1440,1920]:
                page.set_viewport_size({'width': width, 'height': 900 if width >= 768 else 844})
                page.wait_for_function('width => innerWidth === width', arg=width)
                page.evaluate("""async () => {
                    await new Promise(requestAnimationFrame);
                    await new Promise(requestAnimationFrame);
                    const workspace = document.querySelector('.app-workspace');
                    if (workspace) await Promise.all(workspace.getAnimations().map(a => a.finished.catch(() => {})));
                }""")
                # Resize can animate the workspace inset. Capture its settled geometry.
                page.wait_for_function("""() => {
                    const nav = document.querySelector('.side-nav');
                    const workspace = document.querySelector('.app-workspace');
                    return !nav || !workspace || getComputedStyle(nav).display === 'none' ||
                        workspace.getBoundingClientRect().left >= nav.getBoundingClientRect().right - 1;
                }""")
                fits = page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                if not fits: overflow.append(dict(path=path, theme=theme, width=width))
                if args.stage != 'before': check(fits, path+f' {theme} {width}px no overflow')
                if width in [390,1440]:
                    name = path.strip('/').replace('/','-') or 'landing'
                    page.screenshot(path=str(out/f'{args.stage}-{name}-{width}-{theme}.png'), full_page=True, animations='disabled')
            for width,height in [(844,390),(390,390)]:
                page.set_viewport_size({'width':width,'height':height})
                fits = page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                if not fits: overflow.append(dict(path=path,theme=theme,width=width,height=height))
                if args.stage!='before': check(fits,path+f' {theme} {width}x{height} no overflow')
            small[path] = page.locator('button:visible,a:visible').evaluate_all('(els)=>els.filter(e=>{const r=e.getBoundingClientRect();return r.height<43||r.width<43}).map(e=>({text:e.getAttribute("aria-label")||e.textContent.trim().slice(0,50),width:Math.round(e.getBoundingClientRect().width),height:Math.round(e.getBoundingClientRect().height)}))')
            check(page.evaluate('(t)=>document.documentElement.style.colorScheme===t',theme),path+' retains '+theme+' theme')
        if args.stage!='before' and not args.assets_only and not args.motion_only:
            page.set_viewport_size({'width':390,'height':844})
            page.goto(args.base+'/ai-coach',wait_until='networkidle')
            page.get_by_label('Ask your AI Coach',exact=True).fill('Review my saved sets')
            page.get_by_role('button',name='Send message',exact=True).click()
            expect(page.get_by_text('Keep the same load next session.',exact=False)).to_be_visible()
            check(True,'coach response and composer '+theme)
            page.goto(args.base+'/workout/history',wait_until='networkidle')
            page.locator('.insights-session-toggle').first.click()
            expect(page.get_by_text('Bench Press',exact=True).first).to_be_visible()
            check(True,'history expands actual exercise sets '+theme)
            page.goto(args.base+'/diet/add?mealType=BREAKFAST',wait_until='networkidle')
            page.locator('.nutrition-add-food-row').filter(has_text='Eggs').first.click()
            page.get_by_label('Quantity',exact=True).fill('2')
            expect(page.locator('.nutrition-detail-calories')).to_contain_text('280')
            for width,height in [(320,844),(390,844),(844,390),(1440,900)]:
                page.set_viewport_size({'width':width,'height':height})
                page.get_by_label('Quantity',exact=True).blur()
                page.get_by_role('button',name='Add food',exact=True).scroll_into_view_if_needed()
                page.evaluate('window.scrollTo({top:document.documentElement.scrollHeight,behavior:"instant"})')
                check(page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'Food details {theme} fits {width}x{height}')
                check(page.locator('.nutrition-detail-add').evaluate('e=>{const n=document.querySelector(".bottom-nav");return !n||getComputedStyle(n).display==="none"||e.getBoundingClientRect().bottom<=n.getBoundingClientRect().top}'),f'Food primary action clear of navigation {width}x{height} {theme}')
                check(page.locator('.nutrition-detail-add').evaluate('e=>document.querySelector(".nutrition-detail-macros").getBoundingClientRect().bottom<=e.getBoundingClientRect().top'),f'Final nutrient rows clear of primary action {width}x{height} {theme}')
                if width in [390,1440]: page.screenshot(path=str(out/f'food-details-{width}-{theme}.png'),animations='disabled')
            page.set_viewport_size({'width':390,'height':844})
            page.get_by_role('button',name='Add food',exact=True).click()
            try:
                expect(page).to_have_url(args.base+'/diet?date='+today)
            except AssertionError:
                page.screenshot(path=str(out/'food-failure.png'),full_page=True)
                print(json.dumps({'unexpected':unexpected,'writes':writes,'alerts':page.get_by_role('alert').all_text_contents(),'errors':errors}))
                raise
            check(writes[-1]['body']['calories']==280 and writes[-1]['body']['proteinGrams']==24,'saved meal quantity scales calories/macros without AI '+theme)
            page.locator('.nutrition-meal-toggle').filter(has_text='Breakfast').click()
            page.get_by_role('button',name='Edit Eggs, 280 kcal',exact=True).click()
            page.get_by_label('Quantity',exact=True).fill('3')
            expect(page.get_by_label('Calories (kcal)',exact=True)).to_have_value('420')
            page.get_by_role('button',name='Save food',exact=True).click()
            expect(page.get_by_role('dialog')).to_have_count(0)
            expect(page.locator('.nutrition-meal-toggle').filter(has_text='Breakfast')).to_contain_text('560')
            if not page.get_by_role('button',name='Edit Eggs, 420 kcal',exact=True).is_visible():
                page.locator('.nutrition-meal-toggle').filter(has_text='Breakfast').click()
            page.get_by_role('button',name='Edit Eggs, 420 kcal',exact=True).click()
            page.get_by_role('button',name='Delete entry',exact=True).click()
            page.get_by_role('button',name='Keep food',exact=True).click()
            check(len(meals)==2,'cancelled deletion preserves meal '+theme)
            page.get_by_role('button',name='Delete entry',exact=True).click()
            page.get_by_role('button',name='Confirm delete',exact=True).click()
            expect(page.get_by_role('dialog')).to_have_count(0)
            check(len(meals)==1 and meals[0]['calories']==140,'edit and confirmed deletion preserve original nutrition '+theme)
    if args.stage!='before' and not args.assets_only and not args.motion_only:
        page.emulate_media(reduced_motion='reduce')
        page.goto(args.base+'/dashboard',wait_until='networkidle')
        check(page.locator('.summary-rings__progress').first.evaluate('e=>getComputedStyle(e).animationName==="none"'),'goal ring respects reduced motion')
        check(page.locator('h1').count()==1,'Summary has one page heading')
        for path in ['/dashboard','/workout','/diet','/progress','/workout/history','/exercises','/weight']:
            for scenario in ['empty','error']:
                state['scenario']=scenario
                page.goto(args.base+path,wait_until='networkidle')
                check(page.locator('main').count()>0,path+' renders '+scenario+' state')
                page.screenshot(path=str(out/f'{scenario}-{path.strip("/").replace("/","-")}-390.png'),full_page=True,animations='disabled')
        check(not unexpected,'no unexpected API calls or account mutations')
        check(not any('/nutrition-estimate' in path for path in requests),'meal reuse and editing never call AI nutrition')
        check(all('503' in message for message in console_errors),'only deliberately failed service responses log console errors')
    check(not errors,'no browser page exceptions')
    if args.motion_only:
        check(not unexpected,'motion fixtures use only existing API contracts')
        context.close()
        page.video.save_as(str(out/'motion-review.webm'))
    browser.close()
result=dict(passed=len(checks),errors=errors,unexpected=unexpected,overflow=overflow,smallTargets=small,requestCounts=dict(Counter(requests)),consoleErrors=console_errors,syntheticWrites=len(writes))
result_name = 'motion-results' if args.motion_only else 'assets-results' if args.assets_only else 'interactions-results' if args.interactions_only else f'{args.stage}-results'
(out/f'{result_name}.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
print(json.dumps(dict(passed=len(checks),errors=errors,unexpected=unexpected,overflow=overflow)))
