/* Resolve a standard solo exchange from both current poses. Special modes
   keep their original contact behavior and the existing network protocol. */
const LIVE_CT={k:new V3(),a:new V3(),b:new V3(),p:new V3(),ctr:new V3(),axis:new V3(),r:new V3()};
function synchronousContact(f){
  return G.state==='fight'&&!NET.role&&!BAG.on&&!window.__tutOn&&!f.gear.baton&&!f.other.gear.baton&&!f.gear.knux&&!f.other.gear.knux;
}
function liveSweep(a,b){
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,c=a.lengthSq()-1;
  if(c<=0)return 0;
  const n=x*x+y*y+z*z,d=a.x*x+a.y*y+a.z*z,h=d*d-n*c;
  if(n<1e-8||d>=0||h<0)return Infinity;
  const t=(-d-Math.sqrt(h))/n;return t>=0&&t<=1?t:Infinity;
}
function liveContact(f,o,key,c,r,inv){
  const s=LIVE_CT,now=s.b.copy(s.k);
  if(inv)now.applyMatrix4(inv);
  now.sub(c).divide(r);
  const hist=f.ctPrev,keyPose=hist[key]||(hist[key]=new V3());
  s.a.copy(keyPose._valid?keyPose:now);
  keyPose.copy(now);keyPose._valid=true;
  if(s.a.distanceToSquared(now)>22)s.a.copy(now); // no sweep across a reset
  const t=liveSweep(s.a,now);if(t===Infinity)return null;
  s.p.lerpVectors(s.a,now,t);
  if(s.p.lengthSq()<1e-8)s.p.set(0,0,1);
  s.p.normalize().multiply(r).add(c);
  if(inv)s.p.applyMatrix4(o.headFrame);
  return {t,pos:s.p.clone()};
}
function sampleLiveContact(f,o){
  if(!synchronousContact(f)||!f.cur||f.resolved||f.rag.on)return null;
  const name=f.cur,P=PUNCH[name],time=f.act[name].time,s=LIVE_CT,R=HEAD.R,pad=f.gear.spar?.055:0;
  if(time<P.impact-.18)return null;
  if(!f.ctPrev)f.ctPrev=Object.create(null);
  f.knuckle(s.k);let c;
  if(f.bodyShot){
    const b=o.ribs[f.ribIdx];s.ctr.copy(b.local).applyMatrix4(b.b.matrixWorld);
    c=liveContact(f,o,'body',s.ctr,s.r.set(.107,.109,.102));
  }else{
    c=liveContact(f,o,'head',s.ctr.set(0,0,0),s.r.set(R.x+.027+pad,R.y+.025+pad,R.z+.028+pad),o.headFrameInv);
    const j=liveContact(f,o,'jaw',JAW.c,s.r.setScalar(JAW.r+.027+pad),o.headFrameInv);
    if(j&&(!c||j.t<c.t))c=j;
  }
  if(o.blockW>.47 && !(o.guardDown>G.t) && !o.cur){
    for(const side of ['L','R']){
      s.axis.setFromMatrixPosition(o.bones['CC_Base_'+side+'_Mid1'].matrixWorld);
      if(f.bodyShot&&Math.abs(s.axis.y-s.k.y)>.15)continue;
      const g=liveContact(f,o,side,s.axis,s.r.setScalar(o.gear.spar?.10:.078));
      if(g&&(!c||g.t<c.t)){g.pos.guard=true;c=g;}
    }
  }
  if(time<P.impact-.125||(!c&&time<P.impact+.085))return null;
  return {att:f,name,c,id:f.punchId,order:c?.t??2};
}
function resolveFrameContacts(){
  const list=[sampleLiveContact(P1,P2),sampleLiveContact(P2,P1)].filter(Boolean).sort((a,b)=>a.order-b.order);
  for(const q of list){
    const f=q.att;if(G.state!=='fight'||q.id!==f.punchId||q.name!==f.cur||f.resolved)continue;
    f.resolved=true;
    if(window.__manual){const log=window.__contactProof||(window.__contactProof=[]);log.push({frame:G.t,player:f===P1,hand:q.name,hit:!!q.c,guard:!!q.c?.pos.guard});if(log.length>120)log.shift();}
    if(q.c){q.c.pos.current=true;resolveHit(f,q.name,q.c.pos);}else whiffPunch(f);
  }
}
