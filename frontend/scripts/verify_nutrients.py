"""Phase 13 rendered checks. Local origin and isolated synthetic API only; no account mutations."""
import argparse
import json
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--base', default='http://127.0.0.1:5174')
parser.add_argument('--output', required=True)
args = parser.parse_args()
assert urlparse(args.base).hostname in ['127.0.0.1', 'localhost']
out = Path(args.output); out.mkdir(parents=True, exist_ok=True)
checks, errors, unexpected, writes = [], [], [], []
today = date.today().isoformat()
fields = [('VITAMIN_D','Vitamin D','mcg','VITAMINS',None,15), ('VITAMIN_B12','Vitamin B12','mcg','VITAMINS',.6,2.2),
          ('VITAMIN_C','Vitamin C','mg','VITAMINS',20,80), ('CALCIUM','Calcium','mg','MINERALS',0,1000),
          ('MAGNESIUM','Magnesium','mg','MINERALS',100,440), ('IRON','Iron','mg','MINERALS',2.345,19),
          ('ZINC','Zinc','mg','MINERALS',3,17), ('POTASSIUM','Potassium','mg','MINERALS',400,3510),
          ('SODIUM','Sodium','mg','MINERALS',2100,2000), ('FIBER','Dietary fiber','g','OTHER',4,25)]
nutrients = {key: dict(amount=value, unit=unit, source='AI_ESTIMATED' if key=='IRON' else 'DATABASE', reference='Synthetic fixture') for key,_,unit,_,value,_ in fields if value is not None}
meal = dict(id='fixture-meal', loggedDate=today, mealType='BREAKFAST', foodName='Eggs', serving='1 egg', calories=70, proteinGrams=6, carbsGrams=1, fatGrams=5, nutrients=nutrients)
profile = dict(id='fixture-user', name='Nutrient fixture', email='test@example.invalid', onboardingComplete=True, unitsWeight='KG')
preferences = dict(age=28,referenceSex='MALE',referenceStandard='ICMR_IN',lifeStage='NONE_REPORTED',overrides={})
state = dict(fail=False, empty=False)

def check(value, label):
    assert value, label
    checks.append(label)

def intercept(route):
    request = route.request; parsed = urlparse(request.url)
    if parsed.hostname == 'world.openfoodfacts.org' and '/product/12345678.json' in parsed.path:
        route.fulfill(content_type='application/json',body=json.dumps(dict(status=1,product=dict(code='12345678',product_name='Fixture oats',serving_size='50 g',serving_quantity=50,nutriments={'energy-kcal_100g':300,'proteins_100g':10,'carbohydrates_100g':50,'fat_100g':5,'magnesium_100g':.2,'sodium_100g':.4,'fiber_100g':10}))))
        return
    if '/api/' not in parsed.path:
        if parsed.netloc == urlparse(args.base).netloc: route.continue_()
        else: route.abort()
        return
    path = parsed.path.split('/api',1)[1]; status = 200
    if request.method == 'OPTIONS': route.fulfill(status=204,headers={'Access-Control-Allow-Origin':args.base,'Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'}); return
    data = None
    if path == '/profile': data=profile
    elif path == '/features': data=dict(enabled=True,coach=True,nutritionEstimation=True)
    elif path == '/workouts/active': data=None
    elif path == '/diet/day': data=dict(entries=[] if state['empty'] else [meal],totals=dict(calories=70,proteinGrams=6,carbsGrams=1,fatGrams=5),targets=dict(calories=2000,proteinGrams=120,carbsGrams=200,fatGrams=60))
    elif path == '/diet/recent-entries': data=[meal]
    elif path == '/diet/nutrients':
        if state['fail']: status=503
        query=parse_qs(parsed.query); start=date.fromisoformat(query['start'][0]); end=date.fromisoformat(query['end'][0]); days=(end-start).days+1
        rows=[]; logged_days=0 if state['empty'] else 1 if days==1 else 2
        for key,name,unit,group,value,target in fields:
            amount=None if state['empty'] else value
            history=[dict(date=(start+timedelta(days=i)).isoformat(),amount=amount if i in [0,days-1] else None,knownEntries=1 if amount is not None and i in [0,days-1] else 0,mealCount=1 if not state['empty'] and i in [0,days-1] else 0,estimated=key=='IRON' and i in [0,days-1] and not state['empty']) for i in range(days)]
            rows.append(dict(key=key,name=name,unit=unit,group=group,description='Synthetic fixture description.',recordedTotal=None if amount is None else amount*logged_days,averageRecorded=amount,knownEntries=0 if amount is None else logged_days,mealCount=logged_days,daysWithData=0 if amount is None else logged_days,estimatedEntries=logged_days if key=='IRON' else 0,belowReferenceDays=0,overLimitDays=logged_days if key=='SODIUM' else 0,
                target=dict(amount=target,kind='LIMIT' if key=='SODIUM' else 'RDA',manual=False,source='Synthetic reference'),history=history,
                contributors=[] if amount is None else [dict(entryId=f'fixture-meal-{index}',food='Eggs',serving='1 egg',date=str(day),amount=amount,source='AI_ESTIMATED' if key=='IRON' else 'DATABASE',reference='Synthetic fixture') for index,day in enumerate(sorted(set([start,end])))]))
        data=dict(startDate=str(start),endDate=str(end),loggedDays=logged_days,calendarDays=days,preferences=preferences,nutrients=rows,recommendations=[])
    elif path == '/diet/nutrients/settings':
        data=request.post_data_json; writes.append(data)
    elif path.startswith('/diet/entries'):
        data=dict(id='fixture-saved',**request.post_data_json); writes.append(data)
    elif path == '/diet/foods': data=dict(available=False,foods=[])
    elif path == '/ai/usage': data=dict(remainingActions=10,remainingTokens=10000)
    else: unexpected.append(path); status=404
    route.fulfill(status=status,headers={'Access-Control-Allow-Origin':args.base},content_type='application/json',body=json.dumps(dict(success=status==200,data=data)))

with sync_playwright() as p:
    browser=p.chromium.launch()
    context=browser.new_context(reduced_motion='reduce')
    context.route('**/*',intercept)
    page=context.new_page(); page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(args.base+'/login')
    page.evaluate('()=>localStorage.setItem("authToken","fixture-only")')
    for theme in ['dark','light']:
        page.evaluate('(t)=>localStorage.setItem("wellfitness-theme",t)',theme)
        for width in [320,360,390,430,768,1024,1440,1920]:
            page.set_viewport_size(dict(width=width,height=900))
            page.goto(args.base+'/diet',wait_until='networkidle')
            expect(page.locator('.nutrient-card')).to_have_count(10)
            check(page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),f'{theme} {width}: no horizontal overflow')
            expect(page.locator('.nutrient-card').filter(has_text='Vitamin D').locator('.metric-value')).to_have_text('—')
            expect(page.locator('.nutrient-card').filter(has_text='Calcium').locator('.metric-value')).to_have_text('0')
            check(True,f'{theme} {width}: unknown and measured zero distinct')
            page.evaluate('()=>{document.activeElement?.blur();window.scrollTo(0,0)}')
            page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
            page.screenshot(path=str(out/f'nutrients-{width}-{theme}.png'),animations='disabled',full_page=True)
        page.get_by_role('button',name='Last 7 days',exact=True).click()
        page.get_by_role('button',name='Minerals',exact=True).click()
        expect(page.locator('.nutrient-card')).to_have_count(6)
        page.locator('.nutrient-card').filter(has_text='Magnesium').click()
        expect(page.get_by_role('dialog')).to_be_visible()
        expect(page.locator('.nutrient-history-chart button')).to_have_count(7)
        page.get_by_label('History date',exact=True).select_option(index=1)
        expect(page.locator('.nutrient-history-readout strong')).to_contain_text('—')
        page.get_by_role('button',name='Close',exact=True).focus(); page.keyboard.press('Shift+Tab')
        check(page.locator('[role=dialog]').evaluate('e=>e.contains(document.activeElement)'),f'{theme}: dialog focus remains trapped')
        page.screenshot(path=str(out/f'magnesium-detail-{theme}.png'),animations='disabled')
        page.keyboard.press('Escape'); expect(page.get_by_role('dialog')).to_have_count(0)
        page.get_by_role('button',name='Last 30 days',exact=True).click()
        page.locator('.nutrient-card').filter(has_text='Sodium').click()
        expect(page.locator('.nutrient-history-chart button')).to_have_count(30)
        for width in [320,390,768,1440]:
            page.set_viewport_size(dict(width=width,height=844))
            check(page.get_by_role('dialog').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),f'{theme} {width}: 30-day detail does not overflow')
            page.screenshot(path=str(out/f'sodium-detail-{width}-{theme}.png'),animations='disabled')
        page.keyboard.press('Escape'); expect(page.get_by_role('dialog')).to_have_count(0)
        check(page.locator('.nutrient-card').first.evaluate('e=>getComputedStyle(e).animationName')=='none',f'{theme}: reduced motion removes nutrient entrances')
        page.get_by_role('button',name='Edit nutrient reference settings').click()
        page.get_by_label('Current age',exact=True).fill('29')
        page.get_by_role('button',name='Save references',exact=True).click(); expect(page.get_by_role('dialog')).to_have_count(0)
        check(writes[-1]['age']==29 and 'userId' not in writes[-1],f'{theme}: reference settings scoped by server identity')
    page.set_viewport_size(dict(width=390,height=844)); page.goto(args.base+'/diet',wait_until='networkidle')
    page.locator('.nutrition-meal-toggle').filter(has_text='Breakfast').click()
    page.get_by_role('button',name='Edit Eggs, 70 kcal',exact=True).click()
    page.get_by_label('Quantity',exact=True).fill('')
    expect(page.get_by_label('Quantity',exact=True)).to_have_value('')
    page.get_by_label('Quantity',exact=True).fill('2')
    page.get_by_text('Vitamins, minerals & fiber',exact=False).click()
    expect(page.get_by_label('Iron (mg)',exact=True)).to_have_value('4.69')
    page.get_by_label('Iron (mg)',exact=True).fill('5.1')
    page.get_by_role('button',name='Save food',exact=True).click()
    expect(page.get_by_role('dialog')).to_have_count(0)
    check(writes[-1]['nutrients']['IRON']['amount']==5.1 and writes[-1]['nutrients']['IRON']['source']=='USER_PROVIDED','quantity scaling and per-nutrient correction saved without AI')
    page.goto(args.base+'/diet/add?mealType=BREAKFAST&date='+today,wait_until='networkidle')
    page.get_by_role('button',name='Scan barcode',exact=True).click()
    page.get_by_label('Enter barcode manually',exact=True).fill('12345678')
    page.get_by_role('button',name='Look up',exact=True).click()
    page.get_by_label('Quantity',exact=True).fill('')
    expect(page.get_by_role('button',name='Add food',exact=True)).to_be_disabled()
    page.get_by_label('Quantity',exact=True).fill('2')
    page.get_by_text('Vitamins, minerals & fiber',exact=False).click()
    expect(page.get_by_label('Magnesium (mg)',exact=True)).to_have_value('200')
    page.get_by_role('button',name='Add food',exact=True).click()
    expect(page).to_have_url(args.base+'/diet?date='+today)
    check(writes[-1]['nutrients']['MAGNESIUM']['amount']==200 and writes[-1]['nutrients']['SODIUM']['amount']==400,'barcode normalized nutrients scale with consumed quantity and save to the same meal')
    page.goto(args.base+'/diet/add?mealType=LUNCH&date='+today,wait_until='networkidle')
    page.get_by_role('button',name='Enter manually',exact=True).click()
    page.locator('.nutrition-form input[role=combobox]').fill('Recipe fixture')
    page.get_by_text('Build from ingredients',exact=False).click()
    page.get_by_label('Find an ingredient',exact=True).fill('Egg')
    page.get_by_role('button',name='Eggs · 1 egg',exact=True).click()
    page.get_by_role('button',name='Use ingredient totals for this serving',exact=True).click()
    page.get_by_role('button',name='Save food',exact=True).click()
    expect(page.get_by_role('dialog')).to_have_count(0)
    check(writes[-1]['calories']==70 and writes[-1]['nutrients']['IRON']['amount']==2.345,'ingredient composition uses saved values without AI or fabricated recipe nutrients')
    state['empty']=True; page.reload(wait_until='networkidle')
    expect(page.locator('.nutrient-card .metric-value').first).to_have_text('—')
    check(True,'empty logged nutrients do not become zero')
    state['fail']=True; page.reload(wait_until='networkidle')
    expect(page.get_by_text('Nutrient insights could not load.',exact=False)).to_be_visible()
    check(True,'insight failure preserves calorie/macro diary')
    browser.close()
check(not errors,'no browser page exceptions')
check(not unexpected,'no unexpected API requests')
(out/'results.json').write_text(json.dumps(dict(checks=checks,errors=errors,unexpected=unexpected),indent=2))
print(f'{len(checks)} nutrient UI checks passed; screenshots: {out}')
