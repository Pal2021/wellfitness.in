"""Isolated browser integration tests. All /api traffic is intercepted; no real writes.
Fixtures verify UI behavior, not backend authentication or persistence.
"""
import json
import sys
from datetime import datetime
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE='http://127.0.0.1:5173'
OUT=Path(__file__).resolve().parents[1]/'artifacts'/'redesign'
OUT.mkdir(parents=True,exist_ok=True)
now=datetime.now().isoformat()
today=datetime.now().strftime('%a').upper()
exercise={'id':'exercise-test','name':'Browser test bench press','muscleGroup':'CHEST','equipment':'BARBELL','difficulty':'BEGINNER'}
day={'id':'day-test','dayOfWeek':today,'label':'Upper body','isRestDay':False,'exercises':[{'exerciseId':'exercise-test','exerciseName':exercise['name'],'defaultSets':3,'defaultReps':10}]}
profile={'id':'user-test','name':'Browser test user','email':'ui-test@example.invalid','goal':'BUILD_MUSCLE','daysPerWeek':3,'experience':'BEGINNER','bodyweightKg':70,'heightCm':175}
active=None
saved=[]
writes=[]
errors=[]
checks=[]

def check(value,label):
    if not value: raise AssertionError(label)
    checks.append(label)

def api(route):
    global active, saved
    request=route.request
    path=request.url.split('/api')[-1].split('?')[0]
    method=request.method
    headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'}
    if method=='OPTIONS': route.fulfill(status=204,headers=headers);return
    status=200
    payload=None
    if method not in ['GET','HEAD']:
        writes.append({'path':path,'method':method,'body':request.post_data_json})
    if path=='/profile': payload=profile
    elif path=='/dashboard': payload={'totalWorkouts':0,'streak':{'current':0}}
    elif path=='/splits/active': payload={'id':'split-test','name':'Test training plan','days':[day]}
    elif path=='/workouts/active': payload=active
    elif path=='/workouts/history': payload=[]
    elif path=='/prs': payload=[]
    elif path=='/exercises': payload=[exercise]
    elif path=='/exercises/exercise-test': payload=exercise
    elif path.startswith('/workouts/exercise-history'): payload=[]
    elif path=='/workouts/exercise-progress': payload=[]
    elif path=='/workouts/session-test/sets':
        if method=='POST':
            body=request.post_data_json
            record={'id':f'set-{len(saved)+1}','exerciseName':exercise['name'],**body}
            saved.append(record)
            payload={'setId':record['id'],**record}
        else: payload=saved
    elif path=='/diet/day': payload={'entries':[],'targets':None,'totals':{'calories':0,'proteinGrams':0,'carbsGrams':0,'fatGrams':0}}
    elif path=='/diet/nutrition-estimate': status=503
    elif path=='/diet/entries': route.abort();return
    elif path=='/split-templates': payload=[]
    elif path=='/coach/ask': status=503
    else: status=404
    result={'data':payload,'pagination':{'hasNext':False}}
    if status>=400: result={'message':'Test service unavailable. Enter values manually or try again.'}
    route.fulfill(status=status,content_type='application/json',headers=headers,body=json.dumps(result))

with sync_playwright() as runtime:
    browser=runtime.chromium.launch(headless=True)
    page=browser.new_page(viewport={'width':390,'height':844})
    page.set_default_timeout(10000)
    page.route('**/api/**',api)
    page.route('https://accounts.google.com/**',lambda route:route.abort())
    page.add_init_script("localStorage.setItem('authToken','browser-test-fixture');")
    page.on('pageerror',lambda error:errors.append(str(error)))
    routes=['/dashboard','/workout','/diet','/ai-coach','/profile','/splits','/exercises','/exercises/exercise-test','/progress','/workout/history','/workout/log','/onboarding']
    for width in ([390,1440] if '--quick' in sys.argv else [320,360,390,430,768,1024,1440,1920]):
        page.set_viewport_size({'width':width,'height':844 if width<768 else 1000})
        for path in routes:
            page.goto(BASE+path,wait_until='networkidle')
            check(page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'Authenticated fixture no overflow: {width}px {path}')
    page.set_viewport_size({'width':390,'height':844})
    page.goto(BASE+'/dashboard',wait_until='networkidle')
    check(page.get_by_role('link',name='Start workout',exact=True).count()==1,'Scheduled dashboard shows Start workout')
    day['isRestDay']=True
    page.reload(wait_until='networkidle')
    check(page.get_by_role('link',name='View training plan',exact=True).count()==1,'Rest-day dashboard offers training plan')
    day['isRestDay']=False
    active={'id':'session-test','splitDayId':'day-test','splitDayLabel':'Upper body','startTime':now,'status':'ACTIVE'}
    page.goto(BASE+'/dashboard',wait_until='networkidle')
    check(page.get_by_role('link',name='Resume workout',exact=True).count()==1,'Active dashboard offers resume')
    page.goto(BASE+'/workout/log',wait_until='networkidle')
    check(page.get_by_role('button',name='Finish workout',exact=True).is_visible(),'Session has top finish action')
    page.get_by_label('Weight (kg)').fill('42.5')
    page.get_by_label('Reps',exact=True).fill('8')
    page.reload(wait_until='networkidle')
    check(page.get_by_label('Weight (kg)').input_value()=='42.5','Workout draft weight survives refresh')
    check(page.get_by_label('Reps',exact=True).input_value()=='8','Workout draft reps survive refresh')
    page.get_by_role('button',name='Complete set 1',exact=True).click()
    page.get_by_role('button',name='Complete set 2',exact=True).wait_for()
    check(len([write for write in writes if write['path']=='/workouts/session-test/sets'])==1,'One completion creates one API request')
    page.reload(wait_until='networkidle')
    check(page.get_by_role('button',name='Complete set 2',exact=True).is_visible(),'Saved sets reload from API on refresh')
    check(page.get_by_text('Rest timer',exact=True).is_visible(),'Rest timer survives refresh')
    page.goto(BASE+'/diet',wait_until='networkidle')
    check(page.get_by_text('No meals logged for this day.',exact=True).is_visible(),'Nutrition empty state uses accurate language')
    check(page.get_by_role('button',name='Set nutrition targets',exact=True).is_visible(),'No default nutrition targets fabricated')
    page.get_by_role('button',name='Log food',exact=True).first.click()
    dialog=page.get_by_role('dialog')
    dialog.get_by_label('Food name',exact=True).fill('Test oats')
    # Find by label prefix because the serving field may include explanatory text.
    dialog.get_by_label('Serving',exact=False).fill('1 bowl')
    dialog.get_by_role('button',name='Estimate nutrition with AI',exact=False).click()
    dialog.get_by_role('alert').wait_for()
    check(dialog.get_by_label('Food name',exact=True).input_value()=='Test oats','AI failure preserves meal input')
    dialog.get_by_label('Calories (kcal)',exact=True).fill('250')
    dialog.get_by_role('button',name='Save meal',exact=True).click()
    dialog.get_by_role('alert').wait_for()
    check(dialog.get_by_label('Calories (kcal)',exact=True).input_value()=='250','Failed meal save preserves manual values')
    check(len([write for write in writes if write['path']=='/diet/entries'])==1,'Meal save sends exactly one request')
    page.goto(BASE+'/ai-coach',wait_until='networkidle')
    page.get_by_label('Ask your AI Coach',exact=True).fill('Review my training')
    page.get_by_role('button',name='Send question').click()
    page.get_by_role('alert').wait_for()
    check(page.get_by_label('Ask your AI Coach',exact=True).input_value()=='Review my training','Coach failure restores question for retry')
    page.goto(BASE+'/profile',wait_until='networkidle')
    page.get_by_role('button',name='Edit profile',exact=True).click()
    check(page.get_by_role('dialog').is_visible(),'Profile editor opens')
    page.keyboard.press('Escape')
    check(not page.get_by_role('dialog').count(),'Profile editor closes with Escape')
    check(not errors,f'Authenticated fixture render errors: {errors}')
    for width in [390,1440]:
        page.set_viewport_size({'width':width,'height':844 if width<768 else 1000})
        for path,name in [('/dashboard','home'),('/workout/log','workout-log'),('/diet','nutrition'),('/ai-coach','coach'),('/profile','profile')]:
            page.goto(BASE+path,wait_until='networkidle')
            page.evaluate('''() => { const label=document.createElement('div'); label.textContent='UI TEST FIXTURE · NOT ACCOUNT DATA'; Object.assign(label.style,{position:'fixed',top:'0',left:'0',zIndex:'9999',background:'#171820',color:'#FBBF24',fontSize:'10px',padding:'3px 6px',pointerEvents:'none'});document.body.append(label); }''')
            page.screenshot(path=str(OUT/f'TEST-FIXTURE-{name}-{width}.png'),full_page=True)
    browser.close()

(OUT/('authenticated-followup-results.json' if '--quick' in sys.argv else 'authenticated-results.json')).write_text(json.dumps({'passed':len(checks),'checks':checks,'scope':'API-intercepted UI regression only; no live backend writes or authentication verification.','pageErrors':errors},indent=2),encoding='utf-8')
print(json.dumps({'passed':len(checks),'pageErrors':errors}))
