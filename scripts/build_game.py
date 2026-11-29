"""Synchronise les anciens liens et prépare la version portable, sans dépendance."""
from pathlib import Path
import hashlib
import shutil
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'index.html'
ALIASES = [ROOT / 'output' / 'visualisations' / filename for filename in (
    'explorateurs-du-cosmos.html', 'galaxie-des-vingt-lots.html')]


def build():
    import json
    template = (ROOT / 'src/app.html').read_text(encoding='utf-8')
    journey = (ROOT / 'src/journey.js').read_text(encoding='utf-8')
    cloud = (ROOT / 'src/cloud.js').read_text(encoding='utf-8')
    config = json.loads((ROOT / 'content/cloud-config.json').read_text(encoding='utf-8'))
    cloud = cloud.replace('{{CLOUD_CONFIG}}', json.dumps(config, ensure_ascii=False))
    vendor = (ROOT / 'src/vendor/supabase.min.js').read_text(encoding='utf-8')
    data = json.loads((ROOT / 'content/game-data.json').read_text(encoding='utf-8'))
    payload = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    source = template.replace('{{GAME_DATA}}', payload).replace('{{JOURNEY_CODE}}', journey).replace('{{CLOUD_CODE}}', cloud).replace('{{SUPABASE_VENDOR}}', vendor).encode('utf-8')
    assert b'{{GAME_DATA}}' not in source and b'{{JOURNEY_CODE}}' not in source
    SOURCE.write_bytes(source)
    for alias in ALIASES:
        alias.parent.mkdir(parents=True, exist_ok=True)
        alias.write_bytes(source)
    release = ROOT / 'output' / 'Explorateurs-du-cosmos'
    release.mkdir(parents=True, exist_ok=True)
    (release / 'index.html').write_bytes(source)
    shutil.copy2(ROOT / 'content' / 'LISEZ-MOI.txt', release / 'LISEZ-MOI.txt')
    shutil.copy2(ROOT / 'README.md', release / 'INTEGRATION.md')
    archive = ROOT / 'output' / 'Explorateurs-du-cosmos.zip'
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as package:
        for path in sorted(release.iterdir()):
            if path.is_file():
                package.write(path, 'Explorateurs-du-cosmos/' + path.name)
    print('Jeu principal :', SOURCE)
    print('Version portable :', archive)
    print('SHA-256 :', hashlib.sha256(source).hexdigest())


if __name__ == '__main__':
    build()
