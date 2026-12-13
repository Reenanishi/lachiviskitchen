// Builds 360x270 -sm.webp companions next to each web/public/food/<slug>.webp (skips files already named *-sm.webp).
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../web/public/food');
const files = readdirSync(dir).filter((f) => f.endsWith('.webp') && !f.endsWith('-sm.webp'));
const py = `
from PIL import Image
from pathlib import Path
d = Path(${JSON.stringify(dir)})
for name in ${JSON.stringify(files)}:
    im = Image.open(d / name).convert('RGB').resize((360, 270), Image.Resampling.LANCZOS)
    im.save(d / (Path(name).stem + '-sm.webp'), 'WEBP', quality=72, method=6)
print(len(${JSON.stringify(files)}))
`;
const r = spawnSync('python3', ['-c', py], { encoding: 'utf8' });
if (r.status) { console.error(r.stderr || r.stdout); process.exit(r.status ?? 1); }
console.log(`wrote ${r.stdout.trim()} food *-sm.webp variants in web/public/food/`);
