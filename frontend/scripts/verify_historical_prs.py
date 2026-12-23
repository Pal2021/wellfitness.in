"""Render actual Progress UI with isolated API fixtures, never live account data."""
import json
from pathlib import Path
import re
import tempfile
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

OUT = Path(tempfile.gettempdir()) / 'wellfitness-historical-prs'
OUT.mkdir(exist_ok=True)
RECORDS = [
    {'id':'live','exerciseName':'Fixture live press','estimated1rm':50,'achievedAt':'2026-01-20T10:00:00','source':'WORKOUT','weightConvention':'TOTAL_LOAD'},
    {'id':'hist-db','exerciseName':'Fixture historical DB','estimated1rm':25.5,'achievedAt':None,'source':'HISTORICAL','weightConvention':'DUMBBELL_PER_HAND'},
    {'id':'hist-bar','exerciseName':'Fixture historical bar','estimated1rm':40,'achievedAt':None,'source':'HISTORICAL','weightConvention':'BARBELL_PLATES_ONLY'},
    {'id':'hist-bw','exerciseName':'Fixture pull-ups','estimated1rm':None,'reps':13,'bodyweight':True,'achievedAt':None,'source':'HISTORICAL','weightConvention':'BODYWEIGHT'},
    {'id':'hist-original','exerciseId':None,'exerciseName':'Overhead rope','estimated1rm':40,'achievedAt':None,'source':'HISTORICAL','weightConvention':'MACHINE_STACK'},
]
errors = []
writes = []


def api(route):
    path = urlsplit(route.request.url).path.split('/api')[-1]
    headers = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'}
    if route.request.method == 'OPTIONS':
        route.fulfill(status=204,headers=headers)
        return
    if route.request.method != 'GET':
        writes.append(path)
    if path == '/profile':
        data = {'id':'fixture','name':'Historical UI fixture','email':'fixture@example.invalid','onboardingComplete':True,'unitsWeight':'KG','unitsHeight':'CM'}
    elif path == '/features':
        data = {'enabled':True,'coach':True,'nutritionEstimation':True,'mealSuggestions':True,'planEnhancement':True}
    elif path == '/prs':
        data = RECORDS
    elif path == '/dashboard':
        data = {'totalWorkouts':0,'streak':{'current':0,'longest':0}}
    else:
        data = []
    route.fulfill(status=200,headers=headers,content_type='application/json',body=json.dumps({'success':True,'data':data,'pagination':{'hasNext':False}}))


with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome',headless=True)
    context = browser.new_context(viewport={'width':390,'height':844})
    context.add_init_script("localStorage.setItem('authToken','isolated-history-fixture')")
    page = context.new_page()
    page.route('**/api/**',api)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('http://127.0.0.1:5174/progress',wait_until='networkidle')
    checks = 0
    for theme in ['dark','light']:
        page.evaluate('(t)=>localStorage.setItem("wellfitness-theme",t)',theme)
        page.reload(wait_until='networkidle')
        expect(page.locator('.insights-record')).to_have_count(5)
        expect(page.locator('.insights-record time')).to_have_count(1)
        expect(page.get_by_text('Date unknown',exact=True)).to_have_count(4)
        expect(page.get_by_text('Historical record',exact=True)).to_have_count(4)
        expect(page.get_by_text('13 reps',exact=True)).to_have_count(1)
        expect(page.get_by_text(re.compile('Plates only.*bar excluded'))).to_have_count(1)
        assert '1970' not in page.locator('main').inner_text()
        checks += 7
        for width in [360,390,768,1440]:
            page.set_viewport_size({'width':width,'height':900})
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            checks += 1
            if width == 390:
                page.get_by_role('heading',name='Personal records',exact=True).scroll_into_view_if_needed()
                page.screenshot(path=str(OUT/f'fixture-prs-{theme}-390.png'),full_page=True,animations='disabled')
    assert not writes and not errors
    browser.close()
    print(json.dumps({'browser_checks':checks+2,'page_errors':errors,'account_writes':writes,'screenshots':str(OUT)}))
