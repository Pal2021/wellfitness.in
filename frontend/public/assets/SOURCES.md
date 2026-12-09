# WellFitness visual assets

All bundled photos are served locally. `sources.json` records each local file,
source URL, author (where available), license URL, attribution requirement, size
and thumbnail. The manifest covers all 55 reused exercise photographs and eight
new category/equipment photographs. Reviewed 2026-12-09.

## Photographs

- **Free Exercise DB**: existing exercise photos and two new equipment demos
  (One-Arm Kettlebell Swings; Band Pull Apart). The upstream repository publishes
  its collection under the [Unlicense](https://github.com/yuhonas/free-exercise-db/blob/main/LICENSE.md),
  allowing commercial reuse without required attribution. Existing source
  mappings and variation notes remain in `public/exercise-images/SOURCES.md` and
  `src/features/exercise/data/exercisePhotoSources.json`.
- **Unsplash License**: six free photos (not Unsplash+), permitting download,
  modification and commercial use. Attribution is not required; photographer
  credits are retained in `sources.json`. [License](https://unsplash.com/license).
  Kelly Sikkema: home equipment; Rick Barrett: gym; Lucas Canino: outdoor running;
  Victoria V: breakfast; Tania Melnyczuk: balanced meal; Mae Mu: fruit.

Photos describe an activity or food category. They are not claims about a user's
body, skill, diet or logged meal. Experience examples are illustrative movements,
not prerequisites. Food images are category thumbnails, never inferred photos of
user-entered meals. No contributor endorsement is implied.

## Branding and icons

- `brand/wellfitness-mark.svg` and `brand/image-unavailable.svg` are original
  WellFitness vectors made for this app. The favicon matches the W mark.
- Functional icons use the existing Lucide React dependency (ISC license).
- Google authentication retains the Google Identity Services rendered button,
  following [Google's official guidelines](https://developers.google.com/identity/branding-guidelines).
  No unofficial Google logo or recoloring is introduced.

## Optimization and maintenance

`scripts/prepare_visual_assets.py` reproduces the WebP collection with Pillow
(maintenance tool only; no new app dependency). Main images are at most 800×600;
thumbnail variants are at most 160×120. Metadata is stripped during conversion.
Components reserve dimensions, decode asynchronously, lazy-load offscreen images
and use a local neutral SVG when missing. Small controls request thumbnails.
Original JPGs remain for compatibility with existing saved URLs; built-in UI uses
the optimized copies. User-supplied photo/video URLs are preserved.

Before replacing an image, review its source license, update the manifest and
verify the subject at the actual crop size. Do not substitute a different
exercise merely because equipment is similar. Exercise demonstrations are still
photographs; they are not video instruction.
