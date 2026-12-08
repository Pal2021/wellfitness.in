"""Browser regressions against the local Vite server. Test fixtures never reach the API.
Run: python frontend/scripts/verify_redesign.py (requires Python Playwright/Chromium).
"""
from pathlib import Path
import json
import os
from playwright.sync_api import sync_playwright
os.environ['PW_TEST_SCREENSHOT_NO_FONTS_READY'] = '1'

BASE = 'http://127.0.0.1:5173'
OUT = Path(__file__).resolve().parents[1] / 'artifacts' / 'redesign'
OUT.mkdir(parents=True, exist_ok=True)
WIDTHS = [320, 360, 390, 430, 768, 1024, 1440, 1920]
ROUTES = ['/', '/login', '/register', '/dashboard', '/workout', '/diet', '/ai-coach', '/profile', '/splits', '/exercises', '/progress', '/workout/history']
results = []
errors = []

def check(condition, label):
    if not condition: raise AssertionError(label)
    results.append(label)

with sync_playwright() as runtime:
    browser = runtime.chromium.launch(headless=True)
    page = browser.new_page()
    page.set_default_timeout(10000)
    page.route('https://accounts.google.com/**', lambda route: route.abort())
    page.on('pageerror', lambda error: errors.append(str(error)))
    for width in WIDTHS:
        page.set_viewport_size({'width': width, 'height': 900 if width >= 768 else 844})
        for route in ROUTES:
            page.goto(BASE + route, wait_until='networkidle')
            check(page.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'No horizontal overflow: {width}px {route}')
        if width in [390, 1440]:
            for route, name in [('/', 'landing'), ('/dashboard','home-demo'),('/diet','nutrition-demo')]:
                page.goto(BASE + route, wait_until='networkidle')
                page.screenshot(path=str(OUT / f'{name}-{width}.png'), full_page=True)
    page.set_viewport_size({'width':390,'height':844})
    for route in ['/workout/log','/workout/history','/exercises','/exercises/example','/splits','/progress']:
        page.goto(BASE + route, wait_until='networkidle')
        if route == '/workout/log':
            check('/register' in page.url,'Guest workout write redirects to registration')
        else:
            check(page.locator('.bottom-nav a[aria-current="page"]').inner_text() == 'Workout',f'Workout tab selected: {route}')
    page.goto(BASE+'/dashboard',wait_until='networkidle')
    check(page.locator('.bottom-nav a').count()==4,'Exactly four mobile tabs')
    trigger=page.get_by_role('button',name='Open profile and account menu')
    trigger.click()
    check(page.get_by_role('dialog').is_visible(),'Avatar opens account sheet')
    first=page.get_by_role('dialog').locator('button,a').first
    first.focus();page.keyboard.press('Shift+Tab')
    check(page.evaluate('document.querySelector("[role=dialog]").contains(document.activeElement)'),'Account sheet traps keyboard focus')
    page.keyboard.press('Escape')
    check(not page.get_by_role('dialog').count(),'Escape closes account sheet')
    check(trigger.evaluate('(el)=>document.activeElement===el'),'Account sheet restores trigger focus')
    trigger.click();page.get_by_role('button',name='Appearance: Dark').click();page.keyboard.press('Escape')
    check(page.evaluate('document.documentElement.classList.contains("light-theme")'),'Light theme preserved')
    page.screenshot(path=str(OUT/'home-demo-light-390.png'),full_page=True)
    page.reload(wait_until='networkidle')
    check(page.evaluate('document.documentElement.classList.contains("light-theme")'),'Theme preference survives refresh')
    page.set_viewport_size({'width':1440,'height':1000})
    check(not page.locator('.bottom-nav').is_visible(),'Desktop hides mobile tabs')
    page.get_by_role('button',name='Collapse sidebar',exact=True).click()
    check(page.locator('.side-nav').evaluate('(el)=>Math.round(el.getBoundingClientRect().width)')==72,'Desktop collapsed width is 72px')
    page.reload(wait_until='networkidle')
    check(page.locator('.side-nav').evaluate('(el)=>Math.round(el.getBoundingClientRect().width)')==72,'Sidebar preference survives refresh')
    # Offline failure is real UI behavior; no successful backend operation is simulated here.
    page.goto(BASE+'/login',wait_until='networkidle')
    page.route('**/api/auth/login',lambda route:route.abort())
    page.get_by_label('Email address').fill('test@example.invalid')
    page.get_by_label('Password',exact=True).fill('sample-password')
    page.locator('button[type=submit]').click()
    page.get_by_role('alert').wait_for()
    check(page.get_by_role('alert').is_visible(),'Login reports a failed network request')
    check(page.get_by_label('Email address').input_value()=='test@example.invalid','Login preserves input after failure')
    check(not errors, f'No JavaScript render errors: {errors}')
    browser.close()

report={'passed':len(results),'checks':results,'pageErrors':errors,'scope':'Actual public/guest views and network failure; no authenticated backend success claim.'}
(OUT/'browser-results.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps({'passed':len(results),'screenshots':str(OUT),'pageErrors':errors}))
