"""Core mobile flow for same-origin main or a local release. Uses isolated Chromium contexts."""
import argparse, asyncio, functools, http.server, json, os, threading, urllib.error, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--live', default='')
parser.add_argument('--out', type=Path, default=Path('/tmp/mobile-main'))
args=parser.parse_args()
args.out.mkdir(parents=True, exist_ok=True)

class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass

async def setup(type_name):
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path=os.environ.get('CHROME_BIN','/usr/bin/google-chrome'),
      args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
  g=await browser.new_context(viewport={'width':844,'height':390},has_touch=True,is_mobile=True,device_scale_factor=1)
  pg=await g.new_page(); ev=await g.new_cdp_session(pg); errs=[]
  pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.on('console',lambda m:errs.append(m.text[:290]) if m.type=='error' else None)
  pg.on('response',lambda r:errs.append(r.url+' '+str(r.status)) if r.status>=400 and not r.url.endswith('favicon.ico') else None)
  def network(url):
   req=urllib.request.Request(url,headers={'Accept-Encoding':'identity'})
   try:
    with urllib.request.urlopen(req,timeout=45) as response:
     if not response.url.startswith(BASE):raise ValueError('unexpected redirect')
     return response.status,response.headers.get_content_type(),response.read()
   except urllib.error.HTTPError as err:return err.code,err.headers.get_content_type(),err.read()
  async def route(r):
   url=r.request.url
   if not url.startswith(BASE):await r.abort();return
   if args.live:
    status,ctype,data=await asyncio.to_thread(network,url)
    await r.fulfill(status=status,content_type=ctype,body=data)
   else:await r.continue_()
  await pg.route('**/*', route)
  # Model an established pre-update save, not the actual owner's local data.
  await pg.add_init_script("""(()=>{
   let z=617;Math.random=()=>{z=z*16807%2147483647;return z/2147483647};
   Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>6});
   Object.defineProperty(navigator,'deviceMemory',{get:()=>6});
   if(!localStorage.getItem('ko-ring'))localStorage.setItem('ko-ring', JSON.stringify({
     look:{hair:'brown',skin:'light',bottom:{id:'shorts',color:'red'},street:true},
     loc:'gym', diff:'normal', wins:7,losses:2,career:3,bagBest:211,
     prof:{eco:1,cash:1200,own:{},story:{done:2,pick:{},mig:1},stats:{sta:2},name:'Тест профиля'},
     opt:{cine:false,keys:false}
   }));localStorage.setItem('bk2-preview:ko-ring','other-version');
  })()""")
  await pg.goto(BASE+('gtest.html' if type_name=='debug' else ''),timeout=100000)
  await pg.wait_for_function("window.__shop && document.getElementById('loading').hidden",timeout=120000)
  async def shot(tag):
   await pg.screenshot(path=args.out/(tag+'.jpg'),quality=91,scale='css',timeout=85000)
  async def click(sel):
   await pg.locator(sel).evaluate('e=>e.click()')
  async def step(n=30):
   if type_name=='debug':await pg.evaluate("n=>{__tick(n,1/60);__step(1,1/60)}",n)
   else:await pg.wait_for_timeout(450)
  if await pg.locator('#tut-ask').is_visible():await click('#tut-no')
  await pg.evaluate("""()=>{
   if(__shop.PROF.cash!==1200||__shop.PROF.stats.sta!==2||__story.done!==2)throw Error('old save failed');
   for(const id of ['go-story','go-quick','go-train','go-fighter','go-shop','go-social','go-set','go-net'])
    if(!document.getElementById(id))throw Error('missing entry '+id);
  }""")
  await click('#go-story')
  assert await pg.evaluate("document.querySelectorAll('#st-list .stc').length===8 && !document.querySelectorAll('#st-list .stc')[2].classList.contains('lock')")
  await click('#st-back')
  # A preview must survive a menu redraw but must not silently alter a saved profile.
  await click('#go-shop');await click('#o-sitems [data-item=bellRail]');await step(35)
  assert await pg.evaluate("__shop.LOOK.top.id==='bellRail' && JSON.parse(localStorage.getItem('ko-ring')).look.top?.id!=='bellRail'")
  await shot('main-fitting')
  await click('#sh-undo')
  assert await pg.evaluate("__shop.LOOK.top?.id!=='bellRail' && __shop.PROF.cash===1200")
  await click('#o-sitems [data-item=bellRail]');await click('#sh-buy')
  assert await pg.evaluate("""()=>{
    const v=JSON.parse(localStorage.getItem('ko-ring'));
    return v.prof.cash===320 && v.prof.own.bellRail && v.look.top.id==='bellRail'
      && v.prof.story.done===2 && v.wins===7 && v.bagBest===211
      && localStorage.getItem('bk2-preview:ko-ring')==='other-version';
  }""")
  await click('#shop-back')
  await click('#go-set')
  await click('#o-touchmode button:nth-child(2)')
  assert await pg.evaluate("!document.getElementById('stage').classList.contains('direct-controls')")
  await click('#o-touchmode button:nth-child(1)')
  assert await pg.evaluate("document.getElementById('stage').classList.contains('direct-controls')")
  await click('#set-back')
  await click('#go-quick');await click('#go')
  if type_name=='debug':
   await pg.evaluate("""()=>{for(let i=0;i<90&&__g.G.state!=='fight';i++){__g.introSkip();__g.cineSkip();__tick(25,1/60);}__step(1,1/60);}""")
  else:
   await pg.wait_for_function("document.getElementById('loc-load').hidden",timeout=100000)
   await pg.keyboard.press('Enter')
  await pg.wait_for_function("!document.getElementById('pad').hidden",timeout=140000)
  await shot('main-fight')
  pxy=await pg.evaluate("""()=>Object.fromEntries(['#move-pad','[data-strike=jab]','[data-body]','#direct-block'].map(s=>{
   const r=document.querySelector(s).getBoundingClientRect();return[s,[r.x+r.width/2,r.y+r.height/2,r.width,r.height]];}))""")
  assert all(min(x[2:])>=44 for x in pxy.values()),pxy
  def point(k,i,dx=0,dy=0):x,y,*_=pxy[k];return dict(x=x+dx,y=y+dy,id=i)
  async def touch(kind,pts):await ev.send('Input.dispatchTouchEvent',dict(type=kind,touchPoints=pts))
  L=point('#move-pad',1);LM=point('#move-pad',1,31,-22);J=point('[data-strike=jab]',2);C=point('[data-body]',3);B=point('#direct-block',4)
  await touch('touchStart',[L]);await touch('touchMove',[LM]);await touch('touchStart',[LM,J])
  assert await pg.evaluate("__ctl.last.at(-1).name==='jab' && !__ctl.last.at(-1).pow && !__ctl.last.at(-1).body && document.querySelector('#move-pad .knob').style.transform!==''")
  await touch('touchCancel',[])
  assert await pg.evaluate("__ctl.last.length===1 && document.querySelector('#move-pad .knob').style.transform===''")
  await touch('touchStart',[L]);await touch('touchMove',[LM]);await touch('touchStart',[LM,C]);await touch('touchEnd',[])
  assert await pg.evaluate("__ctl.last.length===2 && __ctl.last.at(-1).name==='cross' && __ctl.last.at(-1).body && !__ctl.last.at(-1).pow")
  await touch('touchStart',[B]);assert await pg.evaluate("document.getElementById('direct-block').classList.contains('on')")
  await touch('touchCancel',[]);assert not await pg.evaluate("document.getElementById('direct-block').classList.contains('on')")
  print('PASS',type_name,'existing save, 8 chapters and original entries, shop preview/purchase, switch gestures, match, independent touch points.',flush=True)
  print('Console/HTTP',errs,flush=True)
  assert not errs
  await browser.close()

srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=srv.serve_forever,daemon=True).start()
BASE=args.live or f'http://127.0.0.1:{srv.server_port}/'
asyncio.run(setup('production' if args.live or os.environ.get('MAIN_PROD') else 'debug'))
