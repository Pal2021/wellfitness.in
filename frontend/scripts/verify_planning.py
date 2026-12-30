"""Isolated UI fixtures: no live auth, AI calls, or account writes."""
import argparse
import json
from datetime import datetime
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

parser=argparse.ArgumentParser()
parser.add_argument('--base',default='http://127.0.0.1:5173')
parser.add_argument('--output',help='Optional artifact directory, outside tracked files for local runs')
parser.add_argument('--nutrition-only',action='store_true',help='Run the focused onboarding nutrition regression checks')
parser.add_argument('--ui-matrix',action='store_true',help='Capture all seven steps, both themes and eight widths without activation')
args=parser.parse_args()
BASE=args.base
OUT=Path(args.output) if args.output else Path(__file__).resolve().parents[1]/'artifacts'/'planning'
OUT.mkdir(parents=True,exist_ok=True)
WEEK=['MON','TUE','WED','THU','FRI','SAT','SUN']
TEMPLATE='11111111-1111-1111-1111-111111111111'
ALTERNATIVE='22222222-2222-2222-2222-222222222222'
EX1='33333333-3333-3333-3333-333333333333'
EX2='44444444-4444-4444-4444-444444444444'
catalog=[{'id':EX1,'name':'Fixture push-up','equipment':'BODYWEIGHT','muscleGroup':'CHEST','difficulty':'BEGINNER'},
         {'id':EX2,'name':'Fixture dumbbell row','equipment':'DUMBBELL','muscleGroup':'BACK','difficulty':'BEGINNER'}]
profile={'id':'55555555-5555-5555-5555-555555555555','name':'UI fixture','email':'fixture@example.invalid','bodyweightKg':80,'heightCm':180,'goal':'STAY_FIT','experience':'BEGINNER','onboardingComplete':False}
state={'preferences':None,'targets':None,'split':None,'activated':False,'fail_activation':True,'ai_enabled':False,'features_fail':False,'ai_result':'success'}
writes=[]
errors=[]
checks=[]

def check(value,label):
    if not value: raise AssertionError(label)
    checks.append(label)

def preview(input):
    schedule=[{'dayOfWeek':day,'label':'Training' if day in input['weekdays'] else 'Rest','restDay':day not in input['weekdays'],
               'exercises':[{'exerciseId':EX1,'name':'Fixture push-up','sets':3,'reps':10}] if day in input['weekdays'] and input['mode']!='MANUAL' else []} for day in WEEK]
    eligible=input['age']>=18 and input['specialContext']=='NONE_REPORTED'
    energy=eligible and input['metabolicSex']!='UNSPECIFIED'
    return {'rulesVersion':'UI-FIXTURE-NOT-ACCOUNT-DATA','assessment':{'bmi':24.7 if input['age']>=18 else None,'bmr':1780 if energy else None,'tdee':2136 if energy else None,'eligible':eligible,'explanation':'Fixture assessment; backend calculations are covered by Java integration tests.'},
            'recommendedGoal':input['goal'],'nutrition':{'calories':2100,'proteinGrams':150,'carbsGrams':240,'fatGrams':60} if energy and input['mode']!='MANUAL' else None,
            'training':{'templateId':input.get('templateId') or TEMPLATE,'name':'Fixture training plan','sessionMinutes':input['sessionMinutes'],'schedule':schedule,'alternatives':[{'id':TEMPLATE,'name':'Fixture full body','frequencyDays':3},{'id':ALTERNATIVE,'name':'Fixture alternative','frequencyDays':3}],'availableExercises':catalog},
            'minimumWeeks':10,'maximumWeeks':20,'explanations':['Fixture explanation: no live AI used.'],'warnings':[] if eligible else ['Generic recommendations are withheld.']}

def api(route):
    path=route.request.url.split('/api')[-1].split('?')[0]
    method=route.request.method
    headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'}
    if method=='OPTIONS': route.fulfill(status=204,headers=headers);return
    status=200; data=None; error=None
    if method not in ['GET','HEAD']:
        writes.append({'path':path,'body':route.request.post_data_json})
    if path=='/features':
        status=503 if state['features_fail'] else 200
        data={'enabled':state['ai_enabled'],'coach':state['ai_enabled'],'nutritionEstimation':state['ai_enabled'],'planEnhancement':state['ai_enabled']}
    elif path=='/profile/deletion': data={'enabled':False}
    elif path=='/profile/connected-apps': data={'enabled':True,'apps':[]}
    elif path=='/profile':
        if method=='PUT': profile.update(route.request.post_data_json)
        data=profile
    elif path=='/planning/current': data={'preferences':state['preferences'],'currentTargets':state['targets'],'currentSplit':state['split'],'activationId':'66666666-6666-6666-6666-666666666666' if state['activated'] else None}
    elif path in ['/planning/preview','/planning/recalculate']: data=preview(route.request.post_data_json)
    elif path=='/planning/activate':
        body=route.request.post_data_json
        if state['fail_activation']:
            state['fail_activation']=False;status=500;error='Fixture save failure. Your selections are preserved.'
        else:
            state['preferences']=body['preferences'];state['activated']=True
            if not body['keepCurrentTargets']: state['targets']=body['nutrition']
            if not body['keepCurrentTraining']:
                state['split']={'id':'split-fixture','name':'Fixture approved plan','days':[{'id':f'day-{index}', 'dayOfWeek':day['dayOfWeek'],'label':day['label'],'isRestDay':day['restDay'],'exercises':[{'exerciseId':item['exerciseId'],'exerciseName':item['name'],'defaultSets':item['sets'],'defaultReps':item['reps']} for item in day['exercises']]} for index,day in enumerate(body['schedule'])]}
            profile.update(goal=body['preferences']['goal'],onboardingComplete=True,
                           bodyweightKg=body['preferences']['weightKg'],heightCm=body['preferences']['heightCm'],
                           unitsWeight='LB' if body['preferences'].get('measurementSystem')=='US' else 'KG',
                           unitsHeight='IN' if body['preferences'].get('measurementSystem')=='US' else 'CM')
            data={'preferences':state['preferences'],'currentTargets':state['targets'],'currentSplit':state['split']}
    elif path=='/planning/enhance':
        if state['ai_result']=='timeout': route.abort('timedout');return
        if state['ai_result']=='http': status=503;error='Fixture AI unavailable'
        elif state['ai_result']=='quota': status=429;error='Fixture daily quota exceeded'
        else: data={'enhanced':state['ai_result']=='success','explanation':'Fixture personalized AI guidance' if state['ai_result']=='success' else 'Fixture deterministic fallback'}
    elif path=='/splits/active':
        data=state['split']
        if data is None: status=404
    elif path=='/diet/day': data={'entries':[],'targets':state['targets'],'totals':{'calories':0,'proteinGrams':0,'carbsGrams':0,'fatGrams':0}}
    elif path=='/dashboard': data={'totalWorkouts':0,'streak':{'current':0}}
    elif path in ['/prs','/workouts/history','/workouts/exercise-progress']: data=[]
    elif path=='/workouts/active': data=state.get('activeWorkout')
    elif path.startswith('/workouts/exercise-history/'): data=[]
    elif path.startswith('/workouts/') and path.endswith('/sets'):
        data=[] if method=='GET' else {'setId':'fixture-set','exerciseName':'Fixture dumbbell row','isPr':False,**route.request.post_data_json}
    elif path=='/exercises': data=catalog
    elif path=='/coach/ask': status=503;error='Fixture temporary outage.'
    elif path=='/ai/usage': data={'dailyActions':10,'remainingActions':10,'remainingTokens':25000,'resetAt':'2099-01-01T00:00:00Z','serverNow':'2098-12-31T00:00:00Z'}
    else: status=404
    result={'success':status==200,'data':data,'pagination':{'hasNext':False}}
    if status>=400: result.update(message=error or 'Fixture unavailable')
    route.fulfill(status=status,headers=headers,content_type='application/json',body=json.dumps(result))

def mark(page):
    page.evaluate("document.querySelector('#fixture-label')?.remove();document.body.insertAdjacentHTML('afterbegin','<div id=\"fixture-label\" style=\"position:fixed;top:0;left:0;z-index:9999;background:#171820;color:#fbbf24;font:10px sans-serif;padding:4px;pointer-events:none\">UI TEST FIXTURE - NOT ACCOUNT DATA</div>')")

def responsive(page,label):
    for width in [320,390,768,1440]:
        page.set_viewport_size({'width':width,'height':900})
        check(page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'{label} fits {width}px')
    check(page.evaluate("document.querySelector('form > fieldset').getBoundingClientRect().bottom <= document.querySelector('footer').getBoundingClientRect().top + 1"),f'{label} content stays clear of sticky actions')
    page.set_viewport_size({'width':390,'height':844})

def choose(page,title,value):
    control=page.get_by_label(title,exact=True)
    if control.evaluate("element => element.tagName")=='FIELDSET':
        control.locator('input[value="'+str(value)+'"]').check()
    elif control.evaluate("element => element.tagName")=='SELECT':
        control.select_option(value)
    else:
        control.click()
        page.get_by_role('listbox').locator('[data-value="'+str(value)+'"]').click()

def advance(page):
    previous=page.locator('main h1').inner_text()
    page.get_by_role('button',name='Continue',exact=True).click()
    try:
        expect(page.locator('main h1')).not_to_have_text(previous)
    except AssertionError:
        page.screenshot(path=str(OUT/'last-step-failure.png'),full_page=True)
        print(json.dumps({'step':previous,'alerts':page.get_by_role('alert').all_text_contents()}))
        raise

def edit_training(page):
    page.get_by_role('button',name='Edit preferences',exact=True).click()
    page.get_by_text('Customize training',exact=True).click()

def review_from_schedule(page):
    for _ in range(2): page.get_by_role('button',name='Continue',exact=True).click()
    page.get_by_role('button',name='Preview my plan',exact=True).click()
    expect(page.get_by_role('heading',name='Review your plan',exact=True)).to_be_visible()

def continue_to_review(page,mode='SMART',expect_review=True,equation='MALE',screening='NONE_REPORTED'):
    expect(page.get_by_role('heading',name='Personal information',exact=True)).to_be_visible()
    page.get_by_role('button',name='Metric (kg, cm)',exact=True).click()
    page.get_by_label('Age (years)',exact=True).fill('30')
    choose(page,'Metabolic equation input (optional)',equation)
    advance(page)
    choose(page,'Fitness goal','LOSE_WEIGHT')
    advance(page)
    advance(page)
    advance(page)
    choose(page,'Specialized guidance (optional)',screening)
    page.get_by_label('Dietary preferences (optional)',exact=True).fill('Vegetarian')
    advance(page)
    expect(page.get_by_role('heading',name='Choose your planning method',exact=True)).to_be_visible()
    page.locator(f'input[name="planningMethod"][value="{mode}"]').check()
    page.get_by_role('button',name='Preview my plan',exact=True).click()
    if expect_review and mode!='MANUAL' and (screening=='UNSPECIFIED' or (equation=='UNSPECIFIED' and screening=='NONE_REPORTED')):
        expect(page.get_by_role('heading',name='Complete nutrition details',exact=True)).to_be_visible()
        page.get_by_role('button',name='Preview without calculated nutrition',exact=True).click()
    if expect_review: expect(page.get_by_role('heading',name='Review your plan',exact=True)).to_be_visible()

def verify_nutrition_autofill(page):
    for mode,theme in [('SMART','dark'),('AI_ENHANCED','light')]:
        state.update(preferences=None,targets=None,split=None,activated=False,ai_enabled=True,ai_result='success',fail_activation=False)
        page.goto(BASE+'/onboarding',wait_until='networkidle')
        page.evaluate('(theme)=>localStorage.setItem("wellfitness-theme",theme)',theme)
        page.reload(wait_until='networkidle')
        before=len(writes)
        continue_to_review(page,mode,False,equation='UNSPECIFIED',screening='UNSPECIFIED')
        expect(page.get_by_role('heading',name='Complete nutrition details',exact=True)).to_be_visible()
        check(not any(write['path'] in ['/planning/preview','/planning/enhance','/planning/activate'] for write in writes[before:]),f'{mode} requests missing nutrition answers before generating or saving a plan')
        responsive(page,mode+' nutrition details')
        mark(page)
        page.get_by_role('heading',name='Complete nutrition details',exact=True).evaluate('element=>element.scrollIntoView({block:"start"})')
        page.screenshot(path=str(OUT/f'nutrition-details-{mode}-{theme}.png'),full_page=True,animations='disabled')
        choose(page,'Metabolic equation input (optional)','FEMALE')
        page.get_by_role('button',name='Preview my plan',exact=True).click()
        expect(page.get_by_role('heading',name='Complete nutrition details',exact=True)).to_be_visible()
        choose(page,'Specialized guidance (optional)','NONE_REPORTED')
        page.get_by_role('button',name='Preview my plan',exact=True).click()
        expect(page.get_by_role('heading',name='Review your plan',exact=True)).to_be_visible()
        for title,value in [('Calories (kcal)','2100'),('Protein (g)','150'),('Carbs (g)','240'),('Fat (g)','60')]:
            expect(page.get_by_label(title,exact=True)).to_have_value(value)
        request=[write['body'] for write in writes if write['path']=='/planning/preview'][-1]
        check(request['mode']==mode and request['metabolicSex']=='FEMALE' and request['specialContext']=='NONE_REPORTED' and request['dietaryPreferences']=='Vegetarian',f'{mode} fills all four server-derived targets with the completed profile and preferences')
        responsive(page,mode+' populated review')
        page.get_by_role('heading',name='Daily nutrition targets',exact=True).evaluate('element=>element.scrollIntoView({block:"start"})')
        page.screenshot(path=str(OUT/f'nutrition-review-{mode}-{theme}.png'),full_page=True,animations='disabled')
        page.get_by_role('button',name='Edit targets',exact=True).click()
        page.get_by_label('Calories (kcal)',exact=True).fill('2000')
        page.get_by_label('Carbs (g)',exact=True).fill('215')
        page.get_by_role('button',name='Edit goal',exact=True).click()
        choose(page,'Fitness goal','GET_STRONGER')
        for _ in range(4): page.get_by_role('button',name='Continue',exact=True).click()
        page.get_by_role('button',name='Preview my plan',exact=True).click()
        expect(page.get_by_label('Calories (kcal)',exact=True)).to_have_value('2000')
        expect(page.get_by_label('Carbs (g)',exact=True)).to_have_value('215')
        page.get_by_role('button',name='Activate my plan',exact=True).click()
        page.wait_for_url('**/dashboard')
        check(state['targets']['calories']==2000 and state['targets']['carbsGrams']==215,f'{mode} preserves and submits explicitly edited targets across recalculation')
        page.goto(BASE+'/onboarding',wait_until='networkidle')
        continue_to_review(page,mode)
        expect(page.get_by_label('Keep current nutrition targets',exact=True)).to_be_checked()
        expect(page.get_by_label('Calories (kcal)',exact=True)).to_have_value('2000')
        expect(page.get_by_label('Calories (kcal)',exact=True)).to_be_disabled()
        checks.append(mode+' preserves existing saved targets by default')
    for mode in ['SMART','AI_ENHANCED','MANUAL']:
        state.update(preferences=None,targets=None,split=None,activated=False)
        page.goto(BASE+'/onboarding',wait_until='networkidle')
        continue_to_review(page,mode,equation='UNSPECIFIED',screening='UNSPECIFIED')
        expect(page.get_by_label('Calories (kcal)',exact=True)).to_have_value('')
        checks.append(mode+' allows explicit skipping or manual setup without invented targets')
    state.update(preferences=None,targets=None,split=None,activated=False)
    page.goto(BASE+'/onboarding',wait_until='networkidle')
    continue_to_review(page,screening='MEDICAL_GUIDANCE')
    expect(page.get_by_label('Calories (kcal)',exact=True)).to_have_value('')
    checks.append('Specialist-guidance answers continue to withhold automatic targets')

with sync_playwright() as runtime:
    browser=runtime.chromium.launch(headless=True)
    context=browser.new_context(viewport={'width':390,'height':844},timezone_id='Asia/Kolkata')
    page=context.new_page();page.set_default_timeout(10000)
    page.route('**/api/**',api)
    page.route('https://accounts.google.com/**',lambda route:route.abort())
    page.add_init_script("localStorage.setItem('authToken','isolated-planning-fixture');")
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(BASE+'/onboarding',wait_until='networkidle')
    if args.ui_matrix:
        for theme in ['dark','light']:
            page.evaluate('(t)=>localStorage.setItem("wellfitness-theme",t)',theme)
            page.reload(wait_until='networkidle')
            page.get_by_label('Age (years)',exact=True).fill('30')
            choose(page,'Metabolic equation input (optional)','MALE')
            for step in range(7):
                if step==4: choose(page,'Specialized guidance (optional)','NONE_REPORTED')
                for width in [320,360,390,430,768,1024,1440,1920]:
                    page.set_viewport_size({'width':width,'height':900 if width>=768 else 844})
                    check(page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'Step {step+1} {theme} fits {width}px')
                    check(page.evaluate("document.querySelector('form > fieldset').getBoundingClientRect().bottom<=document.querySelector('footer').getBoundingClientRect().top+1"),f'Step {step+1} {theme} content clear of actions at {width}px')
                    if width in [390,1440]: page.screenshot(path=str(OUT/f'step-{step+1}-{width}-{theme}.png'),animations='disabled')
                page.set_viewport_size({'width':844,'height':390})
                check(page.get_by_role('button',name='Activate my plan' if step==6 else 'Preview my plan' if step==5 else 'Continue',exact=True).is_visible(),f'Step {step+1} {theme} action visible in landscape')
                page.set_viewport_size({'width':390,'height':844})
                if step<6:
                    page.get_by_role('button',name='Preview my plan' if step==5 else 'Continue',exact=True).click()
                    expect(page.get_by_role('heading',name=['Fitness goals','Training preferences','Schedule and equipment','Lifestyle and nutrition','Choose your planning method','Review your plan'][step],exact=True)).to_be_visible()
        check(not writes or all(w['path']=='/planning/preview' for w in writes),'Matrix previews never activate or mutate an account')
        check(not errors,'No JavaScript page errors')
        browser.close()
        (OUT/'matrix-results.json').write_text(json.dumps({'passed':len(checks),'checks':checks,'pageErrors':errors},indent=2))
        print(json.dumps({'passed':len(checks),'pageErrors':errors}))
        raise SystemExit(0)
    if args.nutrition_only:
        verify_nutrition_autofill(page)
        check(not errors,'No JavaScript page errors')
        browser.close()
        (OUT/'browser-results.json').write_text(json.dumps({'passed':len(checks),'checks':checks,'pageErrors':errors,'scope':'Isolated API fixtures; backend calculations covered separately by Java tests.'},indent=2))
        print(json.dumps({'passed':len(checks),'pageErrors':errors}))
        raise SystemExit(0)
    page.get_by_role('button',name='Continue',exact=True).click()
    expect(page.get_by_label('Age (years)',exact=True)).to_have_attribute('aria-invalid','true')
    expect(page.get_by_role('alert')).to_contain_text('Required.')
    check(page.locator('label').filter(has_text='Age (years)').inner_text().endswith('*'),'Required labels show a visible asterisk and inline errors')
    page.get_by_label('Age (years)',exact=True).fill('30')
    page.get_by_role('button',name='US (lb, ft/in)',exact=True).click()
    expect(page.get_by_label('Weight (lb)',exact=True)).to_have_value('176.37')
    expect(page.get_by_label('Height (ft)',exact=True)).to_have_value('5')
    page.get_by_label('Height (ft)',exact=True).fill('')
    expect(page.get_by_label('Height (in)',exact=True)).to_have_value('10.9')
    page.get_by_label('Height (ft)',exact=True).fill('5')
    page.get_by_role('button',name='Metric (kg, cm)',exact=True).click()
    # Editing the displayed feet explicitly uses the displayed tenth-inch precision.
    page.get_by_label('Height (cm)',exact=True).fill('180')
    for _ in range(3):
        page.get_by_role('button',name='US (lb, ft/in)',exact=True).click()
        page.get_by_role('button',name='Metric (kg, cm)',exact=True).click()
    expect(page.get_by_label('Height (cm)',exact=True)).to_have_value('180')
    expect(page.get_by_label('Weight (kg)',exact=True)).to_have_value('80')
    checks.append('Unit switches preserve canonical measurements and clearing feet preserves inches')
    for system in ['US (lb, ft/in)','Metric (kg, cm)']:
        page.get_by_role('button',name=system,exact=True).click();mark(page)
        page.screenshot(path=str(OUT/f'TEST-FIXTURE-measurements-{system[:2]}.png'),full_page=True)
    equation=page.get_by_role('combobox',name='Metabolic equation input (optional)',exact=True)
    equation.focus();equation.press('Space');equation.press('Home');equation.press('ArrowDown');equation.press('Enter')
    expect(equation).to_contain_text('Female equation')
    equation.press('ArrowDown');equation.press('End');equation.press('Escape')
    expect(equation).to_contain_text('Female equation')
    equation.press('f');equation.press('Enter')
    equation.click()
    page.set_viewport_size({'width':320,'height':700})
    popup=page.get_by_role('listbox')
    box=popup.bounding_box()
    check(box['x']>=0 and box['x']+box['width']<=320,'Dropdown popup stays inside the mobile viewport')
    check(popup.get_by_role('option').first.evaluate("element=>getComputedStyle(element).fontSize")=='14px','Dropdown options use the app typography instead of browser-default sizing')
    mark(page);page.screenshot(path=str(OUT/'TEST-FIXTURE-dropdown-320.png'))
    page.get_by_label('Age (years)',exact=True).click()
    expect(equation).to_have_attribute('aria-expanded','false')
    checks.append('Dropdown supports arrows, Home/End, typeahead, Enter, Escape and outside dismissal')
    page.set_viewport_size({'width':390,'height':844})
    choose(page,'Metabolic equation input (optional)','MALE')
    responsive(page,'Personal information')
    page.get_by_role('button',name='Continue',exact=True).click()
    choose(page,'Fitness goal','LOSE_WEIGHT')
    page.get_by_label('Target weight (kg, optional)',exact=True).fill('75')
    responsive(page,'Goals')
    page.get_by_role('button',name='Back',exact=True).click()
    expect(page.get_by_label('Age (years)',exact=True)).to_have_value('30')
    checks.append('Back navigation preserves personal inputs')
    page.get_by_role('button',name='Continue',exact=True).click()
    expect(page.get_by_label('Target weight (kg, optional)',exact=True)).to_have_value('75')
    page.get_by_role('button',name='Continue',exact=True).click()
    expect(page.get_by_text('Simple, repeatable routines make learning easier.',exact=True)).to_be_visible()
    choose(page,'Training experience','INTERMEDIATE')
    expect(page.get_by_text('Use a structured routine and increase load or reps gradually.',exact=True)).to_be_visible()
    choose(page,'Training experience','ADVANCED')
    expect(page.get_by_text('Customize exercise selection and progression to your goals.',exact=True)).to_be_visible()
    choose(page,'Training experience','BEGINNER')
    checks.append('Experience selection updates compact training guidance')
    responsive(page,'Training preferences')
    page.get_by_role('button',name='Continue',exact=True).click()
    expect(page.get_by_text('Optional starting point: 2–3 training days per week.',exact=True)).to_be_visible()
    expect(page.get_by_text('Try 30–45 minutes and leave time to recover.',exact=True)).to_be_visible()
    checks.append('Schedule shows frequency and duration guidance without changing selections')
    page.get_by_label('Session duration (minutes)',exact=True).fill('60')
    page.get_by_label('Dumbbell',exact=True).check()
    choose(page,'Training days per week','4')
    page.get_by_role('button',name='Continue',exact=True).click()
    expect(page.get_by_role('heading',name='Schedule and equipment',exact=True)).to_be_visible()
    expect(page.get_by_role('alert').first).to_contain_text('4')
    choose(page,'Training days per week','3')
    choose(page,'Training location','HOME')
    check(page.get_by_label('Machine',exact=True).count()==0,'Home equipment excludes gym machines')
    choose(page,'Training location','GYM')
    page.get_by_label('Machine',exact=True).check()
    choose(page,'Training location','OUTDOOR')
    check(page.get_by_label('Machine',exact=True).count()==0 and page.get_by_label('Barbell',exact=True).count()==0,'Outdoor equipment hides incompatible selections')
    choose(page,'Training location','HOME')
    page.get_by_label('Bodyweight',exact=True).uncheck()
    page.get_by_label('Dumbbell',exact=True).uncheck()
    page.get_by_role('button',name='Continue',exact=True).click()
    expect(page.get_by_role('heading',name='Schedule and equipment',exact=True)).to_be_visible()
    checks.append('Frequency mismatch and missing equipment block Continue')
    page.get_by_label('Bodyweight',exact=True).check()
    page.get_by_label('Dumbbell',exact=True).check()
    responsive(page,'Equipment and schedule')
    page.get_by_role('button',name='Continue',exact=True).click()
    choose(page,'Specialized guidance (optional)','NONE_REPORTED')
    responsive(page,'Lifestyle preferences')
    page.get_by_role('button',name='Continue',exact=True).click()
    responsive(page,'Planning method')
    for width in [390,1440]:
        page.set_viewport_size({'width':width,'height':900});mark(page)
        page.screenshot(path=str(OUT/f'TEST-FIXTURE-method-{width}.png'),full_page=True)
    page.set_viewport_size({'width':390,'height':844})
    expect(page.locator('input[value="AI_ENHANCED"]')).to_be_disabled()
    expect(page.locator('input[value="SMART"]')).to_be_checked()
    expect(page.locator('input[value="MANUAL"]')).to_be_enabled()
    checks.append('Disabled AI remains visible, Smart is recommended and Manual stays accessible')
    page.get_by_role('button',name='Preview my plan',exact=True).click()
    expect(page.get_by_role('heading',name='Review your plan',exact=True)).to_be_visible()
    expect(page.get_by_label('Calories (kcal)',exact=True)).to_have_value('2100')
    expect(page.get_by_label('Protein (g)',exact=True)).to_have_value('150')
    check(page.get_by_role('heading',name='Training plan',exact=True).count()==0,'Review hides the training section while calculated nutrition is populated automatically')
    responsive(page,'Plan review')
    check(not any(write['path']=='/planning/activate' for write in writes),'Preview does not activate or save preferences')
    edit_training(page)
    choose(page,'Training template',ALTERNATIVE)
    expect(page.get_by_role('combobox',name='Training template',exact=True)).to_contain_text('Fixture alternative')
    choose(page,'Add exercise to MON',EX2)
    expect(page.get_by_label('MON Fixture dumbbell row sets',exact=True)).to_be_visible()
    review_from_schedule(page)
    page.get_by_role('button',name='Edit targets',exact=True).click()
    page.get_by_label('Calories (kcal)',exact=True).fill('2000')
    page.get_by_role('button',name='Activate my plan',exact=True).click()
    expect(page.get_by_role('alert')).to_contain_text('within 10 kcal')
    check(not any(write['path']=='/planning/activate' for write in writes),'Inconsistent calorie and macro targets are rejected before activation')
    page.get_by_label('Calories (kcal)',exact=True).fill('2100')
    page.get_by_label('Protein (g)',exact=True).fill('170')
    page.get_by_label('Carbs (g)',exact=True).fill('220')
    page.get_by_role('button',name='Edit goal',exact=True).click()
    choose(page,'Fitness goal','GET_STRONGER')
    for _ in range(4): page.get_by_role('button',name='Continue',exact=True).click()
    page.get_by_role('button',name='Preview my plan',exact=True).click()
    expect(page.get_by_label('Protein (g)',exact=True)).to_have_value('170')
    checks.append('Smart Plan manual nutrition overrides survive recalculation')
    checks.append('Review allows alternative templates, exercises and macro customization')
    page.get_by_role('button',name='Activate my plan',exact=True).click()
    expect(page.get_by_role('alert')).to_contain_text('Fixture save failure')
    expect(page.get_by_label('Protein (g)',exact=True)).to_have_value('170')
    page.get_by_role('button',name='Activate my plan',exact=True).click()
    page.wait_for_url('**/dashboard')
    activations=[write['body'] for write in writes if write['path']=='/planning/activate']
    check(len(activations)==2 and activations[0]['activationId']==activations[1]['activationId'],'Failed activation retry preserves input and activation identifier')
    check(state['targets']['proteinGrams']==170 and state['preferences']['sessionMinutes']==60,'Activation submits approved custom targets and duration')
    check(state['preferences']['trainingLocation']=='HOME' and 'MACHINE' not in state['preferences']['equipment'],'Approved preferences retain location and compatible equipment')
    nav=page.get_by_role('navigation',name='Main navigation')
    expect(nav.get_by_role('link',name='AI Coach',exact=True)).to_be_visible()
    check(nav.get_by_role('link').count()==4,'Four primary destinations remain stable with AI disabled')
    page.goto(BASE+'/diet',wait_until='networkidle')
    expect(page.get_by_role('progressbar',name='Calorie intake')).to_have_attribute('aria-valuemax','2100')
    expect(page.get_by_role('button',name='Add breakfast food',exact=True)).to_be_visible()
    checks.append('Approved targets appear in Nutrition with AI disabled')
    page.goto(BASE+'/workout',wait_until='networkidle')
    expect(page.get_by_text('Fixture approved plan',exact=True).first).to_be_visible()
    checks.append('Approved training appears in Workout')
    page.goto(BASE+'/profile',wait_until='networkidle')
    expect(page.get_by_role('button',name='Edit personal plan',exact=True)).to_be_visible()
    page.get_by_role('button',name='Fitness goal',exact=False).click()
    choose(page,'Current goal','GET_STRONGER')
    page.get_by_role('button',name='Save changes',exact=True).click()
    expect(page.get_by_role('button',name='Keep current targets',exact=True)).to_be_visible()
    page.get_by_role('button',name='Keep current targets',exact=True).click()
    check(state['targets']['proteinGrams']==170,'Profile changes offer keeping targets without overwriting them')
    page.goto(BASE+'/onboarding',wait_until='networkidle')
    expect(page.get_by_label('Age (years)',exact=True)).to_have_value('30')
    checks.append('Existing plan preferences reload for editing')
    # Capture actual UI with explicit fixture labeling.
    continue_to_review(page)
    expect(page.get_by_label('Keep current nutrition targets',exact=True)).to_be_checked()
    expect(page.get_by_label('Protein (g)',exact=True)).to_be_disabled()
    checks.append('Existing custom targets are kept by default')
    for width in [390,1440]:
        page.set_viewport_size({'width':width,'height':900}); mark(page)
        page.screenshot(path=str(OUT/f'TEST-FIXTURE-review-{width}.png'),full_page=True)
    # Manual plan works without metabolic input or AI requests.
    state['preferences']=None;state['targets']=None;state['activated']=False;state['split']=None
    page.goto(BASE+'/onboarding',wait_until='networkidle')
    continue_to_review(page,'MANUAL')
    expect(page.get_by_label('Set nutrition targets with this plan',exact=True)).not_to_be_checked()
    checks.append('Manual mode does not invent targets')
    check(not any(write['path'] in ['/coach/ask','/diet/nutrition-estimate','/planning/enhance'] for write in writes),'No AI endpoint is called during Smart or Manual onboarding')
    # Manual editing is available immediately; suggestions require explicit application.
    edit_training(page)
    choose(page,'Training template',ALTERNATIVE)
    choose(page,'Add exercise to MON',EX2)
    review_from_schedule(page)
    page.get_by_label('Set nutrition targets with this plan',exact=True).check()
    for title,value in [('Calories (kcal)','1800'),('Protein (g)','120'),('Carbs (g)','195'),('Fat (g)','60')]:
        page.get_by_label(title,exact=True).fill(value)
    page.get_by_role('button',name='Show calculated suggestions',exact=True).click()
    expect(page.get_by_role('button',name='Use suggested targets',exact=True)).to_be_enabled()
    expect(page.get_by_label('Calories (kcal)',exact=True)).to_have_value('1800')
    checks.append('Manual suggestions leave custom targets untouched until explicitly applied')
    page.get_by_role('button',name='Use suggested targets',exact=True).click()
    expect(page.get_by_label('Calories (kcal)',exact=True)).to_have_value('2100')
    edit_training(page)
    choose(page,'Training template',TEMPLATE)
    review_from_schedule(page)
    expect(page.get_by_label('Calories (kcal)',exact=True)).to_have_value('2100')
    checks.append('Manual custom targets survive training template changes')
    page.get_by_role('button',name='Activate my plan',exact=True).click()
    page.wait_for_url('**/dashboard')
    check(state['preferences']['mode']=='MANUAL' and state['targets']['calories']==2100,'Manual Setup explicitly approves and activates selected targets')
    # Missing optional calculation inputs can still be explicitly skipped.
    state.update(preferences=None,targets=None,split=None,activated=False)
    page.goto(BASE+'/onboarding',wait_until='networkidle')
    continue_to_review(page,equation='UNSPECIFIED')
    expect(page.get_by_label('Calories (kcal)',exact=True)).to_have_value('')
    expect(page.get_by_role('button',name='Add equation input',exact=True)).to_be_visible()
    checks.append('Skipped equation input leaves nutrition unset with an actionable explanation')
    page.get_by_role('button',name='Edit targets',exact=True).click()
    for title,value in [('Calories (kcal)','1800'),('Protein (g)','120'),('Carbs (g)','195'),('Fat (g)','60')]: page.get_by_label(title,exact=True).fill(value)
    page.get_by_role('button',name='Activate my plan',exact=True).click()
    page.wait_for_url('**/dashboard')
    check(state['targets']['calories']==1800,'Manual nutrition overrides activate successfully when optional energy inputs are missing')
    state.update(preferences=None,targets=None,split=None,activated=False)
    page.goto(BASE+'/onboarding',wait_until='networkidle')
    continue_to_review(page,screening='UNSPECIFIED')
    expect(page.get_by_label('Calories (kcal)',exact=True)).to_have_value('')
    expect(page.get_by_role('button',name='Complete health screening',exact=True)).to_be_visible()
    expect(page.get_by_role('button',name='Use Manual Setup',exact=True)).to_be_visible()
    checks.append('Skipped health screening retains the safeguard and offers explicit manual setup')
    # Enabled AI must complete before review. Its quantitative plan remains calculated.
    state.update(preferences=None,targets=None,split=None,activated=False,ai_enabled=True,ai_result='success')
    page.goto(BASE+'/onboarding',wait_until='networkidle')
    continue_to_review(page,'AI_ENHANCED')
    expect(page.get_by_role('heading',name='AI guidance',exact=True)).to_be_visible()
    page.get_by_text('AI guidance',exact=True).click()
    expect(page.get_by_text('Fixture personalized AI guidance',exact=True)).to_be_visible()
    expect(page.get_by_label('Calories (kcal)',exact=True)).to_have_value('2100')
    edit_training(page)
    page.get_by_label('MON Fixture push-up sets',exact=True).fill('4')
    review_from_schedule(page)
    page.get_by_role('button',name='Activate my plan',exact=True).click()
    page.wait_for_url('**/dashboard')
    check(state['preferences']['mode']=='AI_ENHANCED' and state['split']['days'][0]['exercises'][0]['defaultSets']==4,'AI-powered Plan supports guidance, customization and explicit activation')
    for failure in ['fallback','http','quota','timeout']:
        state.update(preferences=None,targets=None,split=None,activated=False,ai_result=failure)
        page.goto(BASE+'/onboarding',wait_until='networkidle')
        continue_to_review(page,'AI_ENHANCED',False)
        expect(page.get_by_role('alert')).to_contain_text('AI could not complete')
        expect(page.locator('input[value="AI_ENHANCED"]')).to_be_checked()
        check(page.get_by_role('button',name='Activate my plan',exact=True).count()==0,f'AI {failure} does not silently switch modes or allow activation')
        before=[write['body'] for write in writes if write['path']=='/planning/enhance'][-1]
        destination='MANUAL' if failure=='quota' else 'SMART'
        page.get_by_role('button',name='Use Manual Setup' if destination=='MANUAL' else 'Use Smart Plan',exact=True).click()
        page.get_by_role('button',name='Preview my plan',exact=True).click()
        expect(page.get_by_role('heading',name='Review your plan',exact=True)).to_be_visible()
        after=[write['body'] for write in writes if write['path']=='/planning/preview'][-1]
        check(all(before[key]==after[key] for key in before if key!='mode'),f'AI {failure} preserves all answers when explicitly choosing {destination}')
    state.update(preferences=None,targets=None,split=None,activated=False,ai_result='http')
    page.goto(BASE+'/onboarding',wait_until='networkidle')
    continue_to_review(page,'AI_ENHANCED',False)
    expect(page.get_by_role('alert')).to_contain_text('AI could not complete')
    state['ai_result']='success'
    page.get_by_role('button',name='Preview my plan',exact=True).click()
    expect(page.get_by_role('heading',name='Review your plan',exact=True)).to_be_visible()
    page.get_by_text('AI guidance',exact=True).click()
    expect(page.get_by_text('Fixture personalized AI guidance',exact=True)).to_be_visible()
    checks.append('AI can be retried successfully without restarting onboarding')
    # US activation persists profile units and still sends metric values to existing APIs.
    state.update(preferences=None,targets=None,split=None,activated=False)
    page.goto(BASE+'/onboarding',wait_until='networkidle')
    page.get_by_label('Age (years)',exact=True).fill('35')
    page.get_by_role('button',name='US (lb, ft/in)',exact=True).click()
    page.get_by_label('Height (ft)',exact=True).fill('5')
    page.get_by_label('Height (in)',exact=True).fill('10')
    page.get_by_label('Weight (lb)',exact=True).fill('176.37')
    choose(page,'Metabolic equation input (optional)','MALE')
    page.get_by_role('button',name='Continue',exact=True).click()
    choose(page,'Fitness goal','STAY_FIT')
    page.get_by_label('Target weight (lb, optional)',exact=True).fill('150')
    page.get_by_role('button',name='Continue',exact=True).click()
    page.get_by_role('button',name='Continue',exact=True).click()
    choose(page,'Training location','OUTDOOR')
    page.get_by_label('Session duration (minutes)',exact=True).fill('40')
    page.get_by_role('button',name='Continue',exact=True).click()
    choose(page,'Specialized guidance (optional)','NONE_REPORTED')
    page.get_by_role('button',name='Continue',exact=True).click()
    page.locator('input[value="SMART"]').check()
    page.get_by_role('button',name='Preview my plan',exact=True).click()
    expect(page.get_by_role('heading',name='Review your plan',exact=True)).to_be_visible()
    metric=[write['body'] for write in writes if write['path']=='/planning/preview'][-1]
    check(metric['weightKg']==80 and metric['heightCm']==178 and metric['targetWeightKg']==68.04,'US weight, height and optional target are converted to the existing metric API contract')
    page.get_by_role('button',name='Activate my plan',exact=True).click()
    page.wait_for_url('**/dashboard')
    check(profile['unitsWeight']=='LB' and profile['unitsHeight']=='IN','US approval persists existing profile unit fields')
    page.goto(BASE+'/profile',wait_until='networkidle')
    expect(page.get_by_text('176.4 lb',exact=True)).to_be_visible()
    expect(page.get_by_text('5 ft 10.1 in',exact=True)).to_be_visible()
    checks.append('Profile displays approved US measurements as pounds and feet/inches')
    page.goto(BASE+'/onboarding',wait_until='networkidle')
    expect(page.get_by_role('button',name='US (lb, ft/in)',exact=True)).to_have_attribute('aria-pressed','true')
    expect(page.get_by_label('Weight (lb)',exact=True)).to_have_value('176.37')
    checks.append('Preferred units survive reloading onboarding')
    state['activeWorkout']={'id':'fixture-session','status':'IN_PROGRESS','startTime':datetime.now().isoformat(),'splitDayId':None}
    page.goto(BASE+'/workout/log?exerciseId='+EX2,wait_until='networkidle')
    page.get_by_label('Set 1 weight in lb',exact=True).fill('100')
    page.get_by_label('Set 1 repetitions',exact=True).fill('10')
    page.get_by_role('button',name='Complete set 1',exact=True).click()
    expect(page.get_by_role('button',name='Complete set 2',exact=True)).to_be_visible()
    logged=[write['body'] for write in writes if write['path'].endswith('/sets')][-1]
    check(logged['weightKg']==45.36,'Workout entry honors pounds while saving metric weight')
    state['activeWorkout']=None
    state.update(preferences=None,targets=None,split=None,activated=False,features_fail=True)
    page.goto(BASE+'/onboarding',wait_until='networkidle')
    continue_to_review(page,'MANUAL')
    checks.append('Feature configuration outage leaves Manual Setup accessible')
    state['features_fail']=False
    # A temporary provider outage keeps the AI destination and preserves core data.
    state['ai_enabled']=True
    page.set_viewport_size({'width':390,'height':844})
    page.goto(BASE+'/ai-coach',wait_until='networkidle')
    page.get_by_label('Ask your AI Coach',exact=True).fill('Review my plan')
    page.get_by_role('button',name='Send message',exact=True).click()
    expect(page.get_by_role('alert')).to_contain_text('Fixture temporary outage')
    expect(nav.get_by_role('link',name='AI Coach',exact=True)).to_be_attached()
    checks.append('Temporary AI outage retains AI Coach navigation')
    check(not errors,'No JavaScript page errors')
    browser.close()

(OUT/'browser-results.json').write_text(json.dumps({'passed':len(checks),'checks':checks,'pageErrors':errors,'scope':'API fixtures only; calculations and persistence verified separately by Java tests.'},indent=2))
print(json.dumps({'passed':len(checks),'pageErrors':errors}))
