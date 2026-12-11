/* Second Bell regression. Run in a fresh, disposable gtest context only:
   see docs/SECOND_BELL.md. No live services, no network game or real profile. */
(async()=>{
  const g=window.__g, s=window.__story, shop=window.__shop, G=g.G, profile=shop.PROF;
  const eq=(v,why)=>{if(!v)throw new Error(why);};
  const tick=(n=1)=>__tick(n,1/60), wait=ms=>new Promise(r=>setTimeout(r,ms));
  const by=id=>document.getElementById(id), shots=typeof __shot==='function'?__shot:async()=>{};
  if(!by('tut-ask').hidden)by('tut-no').click();
  const test={items:0,chapters:[],endings:[],gifts:[],replay:0};
  eq(s.STORY.chapters.length===8,'incomplete campaign');
  eq(s.play(7)==='locked','late game should be locked');
  const old=JSON.stringify(shop.LOOK);
  for(const boxer of [g.P1,g.P2]){
    const pelvis=boxer.bones.CC_Base_Pelvis;
    eq(pelvis && !boxer.pairBy.has(pelvis),'review unmapped pelvis test');
    const rest=boxer.bindQ.get(pelvis);
    for(let frame=0;frame<20;frame++){
      pelvis.rotateY(.04);boxer.retarget();
      eq(pelvis.quaternion.angleTo(rest)<.001,'pelvis drift after retarget');
    }
  }
  for(const item of Object.values(shop.ITEMS).filter(i=>i.v===4)){
    const L={...shop.LOOK,street:true,[item.cat]:{id:item.id,color:item.colors[0]}};
    g.P1.applyLook(L);tick(2);
    const gear=g.P1.gear;
    const obj=['head','eyes'].includes(item.cat)?gear.wear[item.cat]?.m:gear.shells[item.cat]?.m;
    eq(obj && obj.visible,'missing mesh '+item.id);
    const pos=obj.geometry.getAttribute('position').array;
    eq(pos.length>10 && pos.every(Number.isFinite),'bad geometry '+item.id);
    test.items++;
  }
  g.P1.applyLook(shop.LOOK);tick(3);
  eq(test.items===33,'registry size: '+test.items);
  const dlg=async choice=>{
    for(let k=0;s.DLG.active && k<28;k++){
      const opts=by('dlg-opts').querySelectorAll('button');
      if(!by('dlg').hidden&&opts.length){
        opts[choice].click();eq(s.DLG.reply,'answer ignored');
      }
      if(s.DLG.lines[s.DLG.i]?.ending) test.endings.push(by('dlg-card-t').textContent);
      s.next(1); tick(1);
    }
    eq(!s.DLG.active,'dialog stuck');
  };
  s.unlock(2);
  for(const [i,choice,win] of [[2,0,true],[3,1,true],[4,0,true],[5,0,true],[6,0,true],[7,0,true],[7,1,true],[6,0,false]]){
    const chapter=s.STORY.chapters[i], before=profile.pts;
    eq(s.play(i)==='talk','cannot start '+chapter.id);
    tick(60);await wait(120);tick(50);
    if(i===2)await shots('intro');
    if(i===3 || (i===7&&!choice)){s.next(1);tick(12);await shots('story'+i);}
    await dlg(choice);
    for(let k=0;G.state!=='fight'&&k<60;k++){g.introSkip();g.cineSkip();tick(20);await wait(20);}
    eq(G.state==='fight','stuck '+chapter.id+' '+G.state);
    tick(5);
    if(i===4||i===7&&!choice)await shots('ch'+i);
    if(i===4){
      const f=g.P2.flesh,at=f.snap(g.T.headV,f.nose.tip.clone());
      const cut=f.wound('cut',at,.41,f.lat.clone(),.016);
      tick(18);const L=cut.L;
      f.reopen(cut,1.3,f.lat);tick(12);
      eq(cut.L>=L&&cut.len>.016&&cut.strikes===2,'reopen regressed');
      for(let j=0;j<10;j++)f.wound('cut',at,.3,f.lat.clone(),.015);
      eq(f.wounds.length===8,'wound cap');
      f.reset();eq(f.wounds.length===0 && f.u.uWP.value.every(v=>v.w===-1e4),'wounds not reset');
    }
    if(i===2){
      G.storyT=34.97;tick(5);
      eq(G.state==='result'||s.DLG.active,'timer not applied');
    }else s.ko(win);
    for(let n=0;n<80 && !s.DLG.active && by('result').hidden;n++){tick(12);s.end();}
    if(s.DLG.active)await dlg(choice);
    for(let n=0;n<30 && by('result').hidden;n++){tick(10);if(s.DLG.active)await dlg(choice);}
    eq(G.state==='result' && !by('result').hidden,'no result '+G.state+' '+chapter.id);
    eq(G.storyWin===win,'wrong winner');
    if(win){
      eq(shop.itemOwned(chapter.gift),'unpaid '+chapter.id);
      eq(s.done>=i+1,'no unlock');
      if(!test.gifts.includes(chapter.gift))test.gifts.push(chapter.gift);
      if(i===7 && choice===1)eq(before===profile.pts,'duplicate points');
      test.chapters.push(chapter.id);
    }else{
      by('r-again').click();tick(3);
      eq(G.story===6 && s.DLG.active,'loss advanced a previously cleared chapter');
      test.replay++;
      break;
    }
    by('r-menu').click();tick(4);
    eq(JSON.stringify(shop.LOOK)===old && !g.P1.storyLook,'outfit leaked');
  }
  eq(test.endings[0]==='Свой зал' && test.endings[1]==='Первый выезд','endings missing '+test.endings.join('/'));
  return test;
})()
