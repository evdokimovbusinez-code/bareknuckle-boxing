/* Dedicated neutral dressing-room lighting. Keep the live wearables, hair,
   player skin and annotations; leave all ring lighting and purchases intact. */
var FIT_STUDIO={rig:null,bg:new THREE.Color('#8293a2'),hip:new V3(),v:new V3()};
function fittingRoom(){return !!FIT_STUDIO&&G.state==='menu'&&(UI.scr==='shop'||UI.scr==='creator');}
function fittingPlain(f){return f===P1&&fittingRoom()&&(UI.scr==='shop'||UI.cat==='wear'||UI.cat==='body');}
function fittingPose(f){
  for(const b of f.allBones)b.quaternion.copy(f.bindQ.get(b));
  f.hip.position.copy(f.fitHip);f.cc.updateMatrixWorld(true);
  const B=f.limbs(), hip=f.mpos(f.hip,FIT_STUDIO.hip);
  f.rot(f.head,0,-.055,.012);f.cc.updateMatrixWorld(true);
  for(const k of ['L','R']){
    const l=B[k],v=f.mpos(l.upper,FIT_STUDIO.v);
    v.x=(Math.sign(v.x)||1)*Math.max(.24,Math.abs(v.x)+.057);v.y=hip.y-.10;v.z+=.034;
    f.ik(l.upper,l.fore,l.hand,v.clone());f.cc.updateMatrixWorld(true);
  }
}
function fittingRender(){
  const f=P1,L=FIT_STUDIO;
  if(!L.rig){
    const rig=new THREE.Group();
    const soft=(c,p,xyz)=>{const l=new THREE.DirectionalLight(c,p);l.position.set(...xyz);rig.add(l);};
    rig.add(new THREE.HemisphereLight('#f3f8ff','#9ab0c1',1.85));
    soft('#fff2e3',2.25,[2.8,4.2,2.2]);soft('#eaf4ff',.77,[-2.1,2.6,1]);soft('#fbf6f2',1.1,[-1.8,2.3,-2.8]);
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(7,7),new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:'varying vec2 p;void main(){p=(uv-.5)*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 p;void main(){gl_FragColor=vec4(.23,.31,.4,.25*exp(-9.*dot(p,p))*(1.-smoothstep(.7,1.,length(p))));}'
    }));
    floor.rotation.x=-Math.PI*.5;floor.position.y=-.01;rig.add(floor);L.rig=rig;scene.add(rig);rig.visible=false;
  }
  const allow=new Set([L.rig,f.group,f.baseMesh,f.hair.mesh,f.beardMesh,f.shorts.mesh,f.gear.guard,f.gear.hg,BELL_CONTACT.mesh]);
  for(const a of Object.values(f.gear.wear||{}))if(a?.m)allow.add(a.m);
  for(const t of f.tails)allow.add(t.mesh);
  for(const glove of f.gear.gloves||[])allow.add(glove.g);
  for(const pad of [...(f.gear.mmaPads||[]),...(f.gear.knuxPads||[])])allow.add(pad.m);
  const off=[];
  for(const item of scene.children)if(item.visible&&!allow.has(item)){off.push(item);item.visible=false;}
  const bg=scene.background,fog=scene.fog,ex=renderer.toneMappingExposure;
  scene.background=L.bg;scene.fog=null;renderer.toneMappingExposure=.96;L.rig.visible=true;
  try{renderer.render(scene,camera);if(UI.scr==='shop')thStep();}
  finally{scene.background=bg;scene.fog=fog;renderer.toneMappingExposure=ex;L.rig.visible=false;for(const x of off)x.visible=true;}
}
