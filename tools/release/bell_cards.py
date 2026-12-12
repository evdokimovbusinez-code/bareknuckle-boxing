"""Re-render Second Bell's catalogue photos in the game renderer (no production hooks)."""
import asyncio
import base64
import functools
import http.server
import os
from pathlib import Path
import re
import threading
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT/'assets'/'bell-cards'


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


async def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=ROOT))
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    OUT.mkdir(exist_ok=True)
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN','/usr/bin/google-chrome'),
            args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':960,'height':540},has_touch=True)
        async def studio(route):
            html = (ROOT/'gtest.html').read_text(encoding='utf-8')
            extra = """
              window.__portrait = (id) => {
                const it = ITEMS[id];
                if(it.v !== 4) throw new Error('Not a Second Bell photo');
                const e={id,cat:it.cat,k:thKey(it.cat,id)};
                thDraw(e);
                thFinish(e);
                return TH.cv.toDataURL('image/webp',.91);
              };
            """
            await route.fulfill(status=200,content_type='text/html',body=html.replace('window.__shop = {',extra+'window.__shop = {'))
        await pg.route('**/gtest.html',studio)
        await pg.goto('http://127.0.0.1:%s/gtest.html'%srv.server_port)
        await pg.wait_for_function("window.__g && document.getElementById('loading').hidden",timeout=180000)
        ids = await pg.evaluate("""()=>{
            if(!document.getElementById('tut-ask').hidden)document.getElementById('tut-no').click();
            __shop.open('top');__tick(70,1/60);
            __step(1,1/60);
            return Object.values(__shop.ITEMS).filter(it=>it.v===4).map(it=>it.id);
        }""")
        for idx, key in enumerate(ids):
            if not re.fullmatch(r'bell[A-Za-z0-9]+',key): raise ValueError(key)
            url = await pg.evaluate('id=>__portrait(id)',key)
            if not url.startswith('data:image/webp;base64,'): raise ValueError('WebP encoding required')
            (OUT/(key+'.webp')).write_bytes(base64.b64decode(url.split(',')[1], validate=True))
            print(idx+1,key,flush=True)
        await b.close()
    srv.shutdown()
    srv.server_close()


if __name__=='__main__':
    asyncio.run(main())
