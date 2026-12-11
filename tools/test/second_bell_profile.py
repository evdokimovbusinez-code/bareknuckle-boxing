"""Frame submission sample, NOT device timing. Pass rebuilt repo roots containing gtest.html."""
import asyncio
import functools
import http.server
import json
import os
from pathlib import Path
import sys
import threading
from playwright.async_api import async_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


async def probe(browser, path):
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0),functools.partial(Quiet,directory=path))
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    pg = await browser.new_page(viewport={'width':844, 'height':390}, has_touch=True, is_mobile=True, device_scale_factor=3)
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    try:
        # No Google Fonts request from older releases.
        await pg.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200,content_type='text/css',body=''))
        await pg.add_init_script("""
          let z=617; window.seedMatch=()=>{z=8080};
          Math.random=()=>{z=z*16807%2147483647;return z/2147483647};
          Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>6});
          Object.defineProperty(navigator,'deviceMemory',{get:()=>6});
        """)
        async def seed_match(route):
            text = (Path(path)/'gtest.html').read_text(encoding='utf-8')
            if 'function rollOpponent() {' not in text:
                raise ValueError('Incompatible opponent sampler')
            await route.fulfill(status=200,content_type='text/html',
                body=text.replace('function rollOpponent() {','function rollOpponent() { window.seedMatch();'))
        await pg.route('**/gtest.html',seed_match)
        await pg.goto('http://127.0.0.1:%s/gtest.html'%srv.server_port)
        await pg.wait_for_function("window.__g && document.getElementById('loading').hidden", timeout=120000)
        await pg.evaluate("if(!document.getElementById('tut-ask').hidden)document.getElementById('tut-no').click()")
        frames = await pg.evaluate("""async()=>{
          const g=__g,G=g.G,c=id=>document.getElementById(id).click(),r=g.renderer;
          const probe=label=>{
            __step(1,1/60);const m=r.info.render;
            return {label,calls:m.calls,triangles:m.triangles,state:G.state,width:r.domElement.width,
              height:r.domElement.height,quality:g.GFX.level,opponent:document.getElementById('n2').textContent};
          };
          const out=[probe('menu')]; c('go-quick');c('go');
          for(let i=0;i<40&&G.state!=='fight';i++){g.introSkip();g.cineSkip();__tick(25,1/60);}
          if(G.state!=='fight')throw new Error('Did not enter fight');
          __tick(20,1/60);out.push(probe('fight'));
          g.FX.spawn(g.P1.headNow,new g.THREE.Vector3(1,.02,0),.8);
          g.FX.mist(g.P1.headNow,new g.THREE.Vector3(1,.02,0),.7,.55);
          out.push(probe('fx'));return out;
        }""")
        if errors:
            raise RuntimeError(errors)
        return frames
    finally:
        await pg.close()
        srv.shutdown()
        srv.server_close()


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN', '/usr/bin/google-chrome'),
            args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        report = {path:await probe(browser,path) for path in (sys.argv[1:] or ['.'])}
        await browser.close()
        print(json.dumps(report,indent=2,ensure_ascii=False))


if __name__ == '__main__':
    asyncio.run(main())
