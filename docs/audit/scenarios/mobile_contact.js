/* A controlled standard solo bout: sweep hit must yield one HP event,
   a distant jab must not damage the other boxer. */
(async()=>{
 const {G,P1:A,P2:B}=__g;
 const click=id=>document.getElementById(id).click(), tick=n=>__tick(n,1/60);
 click('go-quick');click('go');
 for(let i=0;i<90&&G.state!=='fight';i++){__g.introSkip();__g.cineSkip();tick(24);}
 if(G.state!=='fight')throw Error('quick fight failed');
 const test=(d,n)=>{
  A.resetState();B.resetState();A.place(-d/2,Math.PI/2,false);B.place(d/2,-Math.PI/2,true);B.frozen=true;G.state='fight';G.hitstop=0;
  tick(40);window.__contactProof=[];window.__dmgLog=[];
  const hp=B.hp;__g.press('punch',n);tick(54);
  return {d,damage:__dmgLog.filter(e=>e[0]===2),hp,after:B.hp,checks:__contactProof.filter(e=>e.player)};
 };
 const miss=test(2.3,'jab'), pass=[.88,.98,1.02,1.07,1.15,1.22].map(d=>test(d,'cross'));
 if(miss.hp!==miss.after||miss.checks.length!==1||miss.checks[0].hit||miss.damage.length)throw Error('far miss regression');
 if(!pass.some(r=>r.damage.length===1&&r.checks.length===1&&r.checks[0].hit)||pass.some(r=>r.damage.length>1||r.checks.length!==1))
   throw Error('incorrect collision count '+JSON.stringify(pass));
 return {miss,pass};
})()
