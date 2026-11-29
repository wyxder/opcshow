"""Rebuild responsive media: python scripts/generate-media.py (Pillow required)."""
from pathlib import Path
import hashlib
import json
from PIL import Image, ImageOps

root = Path(__file__).resolve().parents[1]
public = root / 'public'
output = public / 'media-derived'
output.mkdir(exist_ok=True)
catalog = {}
for folder in ['images', 'image']:
    for path in sorted((public / folder).rglob('*')):
        if path.suffix.lower() not in ['.png', '.jpg', '.jpeg'] or path.stat().st_size < 150_000:
            continue
        url = '/' + path.relative_to(public).as_posix()
        key = hashlib.sha256(url.encode()).hexdigest()[:12]
        with Image.open(path) as original:
            source = ImageOps.exif_transpose(original).convert('RGB')
            variants = []
            for width in [480, 960]:
                image = source.copy()
                image.thumbnail((width, 10000), Image.Resampling.LANCZOS)
                target = output / f'{key}-{width}.webp'
                image.save(target, 'WEBP', quality=78, method=6)
                variants.append(f'/media-derived/{target.name} {image.width}w')
            catalog[url] = dict(src=f'/media-derived/{key}-960.webp', srcSet=', '.join(variants), sizes='(max-width: 640px) 100vw, 480px', width=source.width, height=source.height, alt=path.stem, kind='photo', source='real')
(root / 'src/data/media.generated.json').write_text(json.dumps(catalog, ensure_ascii=False), encoding='utf-8')
print(f'{len(catalog)} images; {sum(p.stat().st_size for p in output.glob("*.webp"))} derivative bytes')
