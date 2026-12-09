"""Rebuild local optimized visuals. Requires Pillow; never runs in the app build.

Sources and license details are written beside the assets. No runtime hotlinks.
"""
from io import BytesIO
import json
from pathlib import Path
from urllib.request import Request, urlopen
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'assets'
OUT.mkdir(parents=True, exist_ok=True)
sources = []

def fetch(url):
    with urlopen(Request(url, headers={'User-Agent': 'WellFitness asset preparation/1.0'}), timeout=45) as response:
        return response.read(), response.url

def save(data, name, size=(800, 600)):
    image = ImageOps.exif_transpose(Image.open(BytesIO(data))).convert('RGB')
    image.thumbnail(size, Image.Resampling.LANCZOS)
    dest = OUT / name
    dest.parent.mkdir(parents=True, exist_ok=True)
    image.save(dest, 'WEBP', quality=78, method=6)
    original = {'file': '/assets/' + name, 'width': image.width, 'height': image.height, 'bytes': dest.stat().st_size}
    image.thumbnail((160, 120), Image.Resampling.LANCZOS)
    thumbnail = dest.with_stem(dest.stem + '-thumb')
    image.save(thumbnail, 'WEBP', quality=76, method=6)
    return {**original, 'thumbnail': {'file': '/assets/' + str(thumbnail.relative_to(OUT)).replace('\\', '/'), 'bytes': thumbnail.stat().st_size}}

mapping = json.loads((ROOT / 'src/features/exercise/data/exercisePhotoSources.json').read_text())
for name, original in mapping.items():
    import re
    slug = re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')
    local = ROOT / 'public/exercise-images' / (slug + '.jpg')
    info = save(local.read_bytes(), f'exercises/{slug}.webp')
    sources.append({**info, 'source': f'https://github.com/yuhonas/free-exercise-db/blob/main/exercises/{original}', 'license': 'Unlicense', 'licenseUrl': 'https://github.com/yuhonas/free-exercise-db/blob/main/LICENSE.md', 'attributionRequired': False, 'reusedExistingAsset': True})

# Each entry is a free Unsplash photograph, not an Unsplash+ asset.
photos = [
    ('home', 'IZOAOjvwhaM', 'Kelly Sikkema', 'photo-1584735935682-2f2b69dff9d2'),
    ('gym', '3K7OhJYhkQ0', 'Ambitious Studio / Rick Barrett', 'photo-1685633225090-6b93b9b739b6'),
    ('outdoor', 'MFCzJQoFXzc', 'Lucas Canino', 'photo-1699959381686-2bb76f9a64c7'),
    ('breakfast', 'RF4uFHkCQ0s', 'Victoria V', 'photo-1702648982253-8b851013e81f'),
    ('balanced-meal', 'xeTv9N2FjXA', 'Tania Melnyczuk', 'photo-1607532941433-304659e8198a'),
    ('fruit', '9002s2VnOAY', 'Mae Mu', 'photo-1580052614034-c55d20bfee3b'),
]
for name, photo, author, image_id in photos:
    data, resolved = fetch(f'https://images.unsplash.com/{image_id}?w=800&q=80&fit=max&fm=jpg')
    info = save(data, f'photos/{name}.webp')
    sources.append({**info, 'source': f'https://unsplash.com/photos/{photo}', 'download': resolved, 'author': author, 'license': 'Unsplash License', 'licenseUrl': 'https://unsplash.com/license', 'attributionRequired': False})

dataset, _ = fetch('https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json')
exercises = json.loads(dataset)
for name, match in [('kettlebell', 'One-Arm Kettlebell Swings'), ('resistance-band', 'Band Pull Apart')]:
    exercise = next(ex for ex in exercises if ex['name'] == match)
    original = exercise['images'][0]
    url = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/' + original
    data, _ = fetch(url)
    info = save(data, f'photos/{name}.webp')
    sources.append({**info, 'source': 'https://github.com/yuhonas/free-exercise-db/blob/main/exercises/' + original, 'license': 'Unlicense', 'licenseUrl': 'https://github.com/yuhonas/free-exercise-db/blob/main/LICENSE.md', 'attributionRequired': False})

(OUT / 'sources.json').write_text(json.dumps(sources, indent=2) + '\n', encoding='utf-8')
print(json.dumps({'files': len(sources), 'optimizedBytes': sum(s['bytes'] for s in sources)}, indent=2))
