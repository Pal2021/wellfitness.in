"""Isolated visual checks against a local frontend; all account APIs are mocked."""
import argparse
import json
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--base', default='http://127.0.0.1:5176')
base = parser.parse_args().base
root = Path(__file__).resolve().parents[1]
out = root / 'artifacts/visuals'
out.mkdir(parents=True, exist_ok=True)
manifest = json.loads((root / 'public/assets/sources.json').read_text())
checks, errors = [], []

def check(value, label):
    assert value, label
    checks.append(label)

for asset in manifest:
    for file in [asset['file'], asset['thumbnail']['file']]:
        with Image.open(root / 'public' / file.lstrip('/')) as image:
            image.verify()
check(len(manifest) == 63, '63 licensed photos plus 63 thumbnail variants decode correctly')
check(all(a.get('source', '').startswith('https://') and a.get('licenseUrl') for a in manifest), 'every photograph has source and license metadata')

catalog = [
    {'id': 'fixture-bench', 'name': 'Barbell Bench Press', 'muscleGroup': 'CHEST', 'equipment': 'BARBELL', 'difficulty': 'BEGINNER'},
    {'id': 'fixture-squat', 'name': 'Barbell Squat', 'muscleGroup': 'QUADS', 'equipment': 'BARBELL', 'difficulty': 'INTERMEDIATE'},
    {'id': 'fixture-custom', 'name': 'Custom fixture', 'userId': 'fixture-user', 'imageUrl': '/assets/intentionally-missing.webp', 'muscleGroup': 'BACK'},
]
profile = {'id': 'fixture-user', 'name': 'Visual fixture', 'email': 'fixture@example.invalid', 'onboardingComplete': True}
totals = {'calories': 0, 'proteinGrams': 0, 'carbsGrams': 0, 'fatGrams': 0}
templates = [{'id': 'fixture-template', 'name': 'Push Pull Legs', 'frequencyDays': 3, 'difficulty': 'BEGINNER'}]

def api(route):
    path = route.request.url.split('/api')[-1].split('?')[0]
    headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'}
    if route.request.method == 'OPTIONS':
        route.fulfill(status=204, headers=headers)
        return
    assert route.request.method == 'GET', 'Visual audit must not mutate account data'
    data = None
    if path == '/profile': data = profile
    elif path == '/features': data = {'enabled': True, 'coach': True, 'nutritionEstimation': False, 'mealSuggestions': False, 'planEnhancement': False}
    elif path == '/exercises': data = catalog
    elif path.startswith('/exercises/'): data = next((e for e in catalog if e['id'] == path.split('/')[-1]), None)
    elif path == '/planning/current': data = {}
    elif path == '/diet/day': data = {'entries': [], 'targets': None, 'totals': totals}
    elif path == '/split-templates': data = templates
    elif path == '/ai/usage': data = {'dailyActions': 10, 'remainingActions': 10, 'remainingTokens': 25000, 'resetAt': '2099-01-01T00:00:00Z', 'serverNow': '2098-12-31T00:00:00Z'}
    route.fulfill(status=200, headers=headers, content_type='application/json', body=json.dumps({'success': True, 'data': data}))

def screenshot(page, name):
    page.evaluate("document.querySelector('#visual-fixture-label')?.remove();document.body.insertAdjacentHTML('beforeend','<div id=\"visual-fixture-label\" style=\"position:fixed;top:0;left:0;z-index:9999;background:#171820;color:#60A5FA;font:10px sans-serif;padding:4px;pointer-events:none\">VISUAL TEST FIXTURE</div>')")
    page.screenshot(path=str(out / (name + '.png')), full_page=True)

def check_images(page):
    images = page.locator('img[src^="/assets/"]')
    for image in images.all():
        if not image.is_visible():
            continue
        image.scroll_into_view_if_needed()
        expect(image).to_have_js_property('complete', True)
        expect(image).not_to_have_js_property('naturalWidth', 0)

with sync_playwright() as p:
    browser = p.chromium.launch()
    context = browser.new_context(viewport={'width': 390, 'height': 844})
    context.route('**/api/**', api)
    page = context.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    for route in ['/', '/login', '/register']:
        page.goto(base + route)
        expect(page.locator('img[src="/assets/brand/wellfitness-mark.svg"]').first).to_be_visible()
        check_images(page)
        check(page.evaluate('document.documentElement.scrollWidth <= innerWidth'), route + ' fits mobile with shared logo')
    page.evaluate("localStorage.setItem('authToken','isolated-visual-fixture')")
    for route, title in [('/exercises', 'Exercise Library'), ('/diet', 'Nutrition'), ('/splits', 'Your training plan'), ('/ai-coach', 'AI Coach')]:
        page.goto(base + route)
        page.wait_for_load_state('networkidle')
        check_images(page)
        for width in [320, 390, 1440]:
            page.set_viewport_size({'width': width, 'height': 900})
            check(page.evaluate('document.documentElement.scrollWidth <= innerWidth'), route + f' fits {width}px')
        page.set_viewport_size({'width': 390, 'height': 844})
        if route == '/exercises':
            expect(page.locator('img[src$="barbell-bench-press-thumb.webp"]')).to_be_visible()
            page.get_by_role('button', name='My custom', exact=True).click()
            expect(page.locator('img[src="/assets/brand/image-unavailable.svg"]')).to_be_visible()
            check(True, 'missing custom photo uses local fallback')
            page.get_by_role('button', name='Library', exact=True).click()
        if route == '/diet': check(page.locator('img[src*="/assets/photos/"]').count() == 4, 'all four nutrition categories show local photos')
        if route == '/splits':
            page.get_by_role('button', name='Browse split templates').click()
            expect(page.locator('img[src$="gym-thumb.webp"]')).to_be_visible()
            check_images(page)
            check(True, 'split template has relevant training thumbnail')
        screenshot(page, route.strip('/') + '-390')
    page.goto(base + '/exercises/fixture-bench')
    expect(page.locator('img[src$="barbell-bench-press.webp"]')).to_be_visible()
    check_images(page)
    check(True, 'exercise detail uses full-size local demonstration')
    screenshot(page, 'exercise-detail-390')
    page.goto(base + '/onboarding')
    page.get_by_label('Age (years)', exact=True).fill('25')
    page.get_by_label('Height (cm)', exact=True).fill('173')
    page.get_by_label('Weight (kg)', exact=True).fill('75')
    page.get_by_role('button', name='Continue', exact=True).click()
    goal = page.get_by_role('combobox', name='Fitness goal', exact=True)
    goal.click()
    check_images(page)
    check(page.get_by_role('listbox').locator('img').count() == 5, 'all goal options have local photo thumbnails')
    screenshot(page, 'onboarding-goals-390')
    page.get_by_role('option', name='Build muscle', exact=True).click()
    page.get_by_role('button', name='Continue', exact=True).click()
    experience = page.get_by_role('combobox', name='Training experience', exact=True)
    experience.click()
    check_images(page)
    check(page.get_by_role('listbox').locator('img').count() == 3, 'experience options show activity examples')
    page.get_by_role('option', name='Intermediate', exact=True).click()
    page.get_by_role('button', name='Continue', exact=True).click()
    check_images(page)
    for width in [320, 390, 1440]:
        page.set_viewport_size({'width': width, 'height': 844})
        check(page.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'equipment photo controls fit {width}px')
    page.set_viewport_size({'width': 390, 'height': 844})
    screenshot(page, 'onboarding-equipment-390')
    check(not errors, 'no browser page errors')
    browser.close()

result = {'passed': len(checks), 'checks': checks, 'pageErrors': errors}
(out / 'results.json').write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps(result, indent=2))
