/* A dodge on time makes the punch miss, counts as a dodge and opens the counter; a dodge mashed over and over fades;
   a punch out of reach is thin air, not a dodge. */
(async()=>{
 const {G,P1:A,P2:B,AI}=__g;
 const click=id=>document.getElementById(id).click(), tick=n=>__tick(n,1/60);
 click('go-quick');click('go');
 for(let i=0;i<90&&G.state!=='fight';i++){__g.introSkip();__g.cineSkip();tick(24);}
 if(G.state!=='fight')throw Error('quick fight failed');
 const test=(d,punch,dodge,still)=>{
  A.resetState();B.resetState();A.place(-d/2,Math.PI/2,false);B.place(d/2,-Math.PI/2,true);G.state='fight';G.hitstop=0;A.adv=B.adv=0;A.mark.x=-d/2;B.mark.x=d/2;
  Object.assign(AI,{t:99,combo:0,blockUntil:0,dodgeAt:0,feintAt:0,lat:0,latT:99,seen:A.punchId+1});tick(12);   // he stands there and does not react to this punch
  const hp=B.hp,eva=B.fs.eva;let open=false;__g.press('punch',punch);
  for(let i=0;i<54;i++){if(still)B.dodge={type:dodge,t:.2,k:1,end:.44};   // held in the middle of a dodge, out of reach
   else if(dodge&&!B.dodge&&A.cur&&!A.resolved&&i>1&&A.aImpactIn<.16){B.startDodge(dodge);dodge=null;}tick(1);open=open||B.counterUntil>G.t;}
  return {d,at:+Math.abs(A.group.position.x-B.group.position.x).toFixed(2),punch,hit:B.hp<hp,eva:B.fs.eva-eva,open};
 };
 const plain=test(.98,'cross',null), slip=['slipL','slipR','duck'].map(t=>test(.98,'cross',t)), far=test(2.3,'cross','duck',true);
 if(!plain.hit||plain.eva)throw Error('a plain cross must land '+JSON.stringify(plain));
 if(slip.some(r=>r.hit||r.eva!==1||!r.open))throw Error('a dodge on time must count '+JSON.stringify(slip));
 if(far.eva||far.open)throw Error('a punch out of reach is not a dodge '+JSON.stringify(far));
 A.resetState();const k=[];for(let i=0;i<6;i++){A.startDodge('lean');k.push(+A.dodge.k.toFixed(2));tick(28);}
 tick(240);A.startDodge('lean');const rested=A.dodge.k;
 if(k[0]!==1||k[1]<.75||k[5]>.35||rested!==1)throw Error('mashed dodges must fade '+k+' → '+rested);
 return JSON.stringify({plain,slip,far,k,rested});
})()
