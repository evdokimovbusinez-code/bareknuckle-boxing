#!/usr/bin/env python3
"""Pack the current production index with local Three/Cannon modules. No live profile or debug hooks."""
from pathlib import Path
import json
import sys
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[2]
VERSIONS = {'three':'0.160.0','cannon-es':'0.20.0'}
# Static dependencies of the import map in index.html (run an offline boot
# after changing imports). Keep the optional Basis worker for KTX2 clothes.
MODULES = """
cannon-es/dist/cannon-es.js
three/build/three.module.js
three/examples/jsm/curves/NURBSCurve.js
three/examples/jsm/curves/NURBSUtils.js
three/examples/jsm/environments/RoomEnvironment.js
three/examples/jsm/libs/fflate.module.js
three/examples/jsm/libs/ktx-parse.module.js
three/examples/jsm/libs/meshopt_decoder.module.js
three/examples/jsm/libs/zstddec.module.js
three/examples/jsm/loaders/FBXLoader.js
three/examples/jsm/loaders/GLTFLoader.js
three/examples/jsm/loaders/KTX2Loader.js
three/examples/jsm/math/SimplexNoise.js
three/examples/jsm/postprocessing/EffectComposer.js
three/examples/jsm/postprocessing/GTAOPass.js
three/examples/jsm/postprocessing/MaskPass.js
three/examples/jsm/postprocessing/OutputPass.js
three/examples/jsm/postprocessing/Pass.js
three/examples/jsm/postprocessing/RenderPass.js
three/examples/jsm/postprocessing/ShaderPass.js
three/examples/jsm/postprocessing/UnrealBloomPass.js
three/examples/jsm/shaders/CopyShader.js
three/examples/jsm/shaders/FXAAShader.js
three/examples/jsm/shaders/GTAOShader.js
three/examples/jsm/shaders/LuminosityHighPassShader.js
three/examples/jsm/shaders/OutputShader.js
three/examples/jsm/shaders/PoissonDenoiseShader.js
three/examples/jsm/utils/BufferGeometryUtils.js
three/examples/jsm/utils/SkeletonUtils.js
three/examples/jsm/utils/WorkerPool.js
three/examples/jsm/libs/basis/README.md
three/examples/jsm/libs/basis/basis_transcoder.js
three/examples/jsm/libs/basis/basis_transcoder.wasm
three/LICENSE
cannon-es/LICENSE
""".split()

def pack(dst):
    modules = ROOT/'node_modules'
    html = (ROOT/'index.html').read_text(encoding='utf-8')
    for dep, version in VERSIONS.items():
        meta = json.loads((modules/dep/'package.json').read_text(encoding='utf-8'))
        if meta['version'] != version:
            raise ValueError(f'Install {dep}@{version}')
        prefix = f'https://cdn.jsdelivr.net/npm/{dep}@{version}/'
        if prefix not in html and f'./vendor/{dep}/' not in html:
            raise ValueError(f'Outdated import map for {dep}')
        html = html.replace(prefix, f'./vendor/{dep}/')
    if 'window.__manual = true' in html or 'window.__g = {' in html:
        raise ValueError('Debug build cannot be released')
    files = [ROOT/'manifest.webmanifest',ROOT/'assets/pack.glb']
    for f in sorted((ROOT/'assets').rglob('*')):
        # .fbx.txt + .jpg are the development backup for a *missing* pack.glb.
        if not f.is_file() or f in files or f.name.startswith('.') or f.name.endswith(('.fbx.txt','.jpg')): continue
        if f.is_symlink(): raise ValueError(str(f))
        if f.suffix.lower() in ('.woff2','.css','.png','.webp','.ogg','.m4a','.glb','.md','.json') or f.name.endswith('-OFL.txt'):
            files.append(f)
    if len([f for f in files if f.parent.name == 'bell-cards']) != 33:
        raise FileNotFoundError('Run tools/release/bell_cards.py before packaging')
    if any(not f.is_file() for f in files+[modules/f for f in MODULES]):
        raise FileNotFoundError('Missing assets or npm dependencies')
    with ZipFile(dst,'w',ZIP_DEFLATED,compresslevel=7) as z:
        z.writestr('index.html',html)
        for f in files: z.write(f,f.relative_to(ROOT))
        for f in MODULES: z.write(modules/f,'vendor/'+f)
        z.writestr('START.txt',"""BARE KNUCKLE • ВТОРОЙ ГОНГ

Распакуй архив. В терминале, в папке с index.html:
  python3 -m http.server 8000 --bind 127.0.0.1

Открой http://127.0.0.1:8000/ в браузере на этом же компьютере.
Из файла двойным кликом игра не загрузится: нужен HTTP.
Для iPhone размести СОДЕРЖИМОЕ архива в отдельной папке на своём
HTTPS-хостинге и открой ссылку в Safari. Поверни телефон горизонтально.
Настройки → Графика: Авто. Магазин → сортировка «II гонг».
Сюжет: шесть новых глав после первых двух, по одному предмету за главу.
Это не IPA. Одиночная игра автономна, сетевой режим требует интернета.
Ничего не публиковалось и не менялось в твоём основном сохранении.
""")
    with ZipFile(dst) as z:
        if z.testzip(): raise RuntimeError('Bad CRC')
    print(f'{dst}: {dst.stat().st_size:,} bytes')

if __name__ == '__main__':
    if len(sys.argv)!=2: sys.exit('python3 tools/release/second_bell.py release.zip')
    pack(Path(sys.argv[1]))
