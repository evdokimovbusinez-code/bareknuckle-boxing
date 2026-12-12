// Soft contact, independent of the direction of the key light. One batch for
// both fighters: two soles, the weight at the centre of mass, shoulders and
// head when grounded. No screen-space depth read or extra shadow pass.
const BELL_CONTACT = (()=>{
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    vertexShader:`varying vec2 vFoot; varying float fade;
    void main(){
      vFoot=uv*2.-1.; fade=instanceColor.r;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
    fragmentShader:`varying vec2 vFoot; varying float fade;
    void main(){
      float k=1.-min(1.,dot(vFoot,vFoot));
      gl_FragColor=vec4(.002,.004,.01,k*k*k*fade);
    }`
  });
  const plane=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const mesh=new THREE.InstancedMesh(plane,mat,10);
  mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=-2;
  mesh.setColorAt(0,new THREE.Color(1,1,1));
  for(const a of [mesh.instanceMatrix,mesh.instanceColor])a.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);
  const a=new V3(),b=new V3(),p=new V3(),sc=new V3(),axis=new V3(0,1,0),q=new Quat(),m=new M4(),c=new THREE.Color();
  let count=0;
  function spot(x,z,sx,sz,yaw,alpha){
    if(alpha<.012)return;
    mesh.setMatrixAt(count,m.compose(p.set(x,.004,z),q.setFromAxisAngle(axis,yaw),sc.set(sx,1,sz)));
    mesh.setColorAt(count++,c.setRGB(Math.min(.66,alpha),0,0));
  }
  function fighter(f) {
    if(!f || !f.group.visible || !f.bones)return;
    const B=f.bones, k=renderer.shadowMap.enabled?.81:1;
    for(const side of ['L','R']){
      const foot=B['CC_Base_'+side+'_Foot'], toe=B['CC_Base_'+side+'_ToeBase'];
      if(!foot || !toe)continue;
      a.setFromMatrixPosition(foot.matrixWorld);b.setFromMatrixPosition(toe.matrixWorld);
      const lift=clamp(Math.min(a.y-.082,b.y-.027)*5,0,1);
      spot((a.x+b.x)*.5,(a.z+b.z)*.5,.29+lift*.15,.55+lift*.2,Math.atan2(b.x-a.x,b.z-a.z),k*.64*(1-lift));
    }
    if(!f.jp)return;
    const hip=f.jp[0], head=f.jp[15];
    if(!hip||!head)return;
    spot(hip.x,hip.z,1.62,1.2,0,k*(.21+.27*clamp(1-hip.y,0,1)));
    if(head.y<.8){
      const ang=Math.atan2(head.x-hip.x,head.z-hip.z), fade=clamp(1-head.y/.8,0,1);
      spot(lerp(hip.x,head.x,.58),lerp(hip.z,head.z,.58),.84,1.34,ang,.62*k*fade);
      spot(head.x,head.z,.48,.55,ang,.61*k*fade);
    }
  }
  const update=()=>{count=0;fighter(P1);if(!fittingRoom())fighter(P2);mesh.count=count;mesh.visible=count>0;
    if(count){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
  };
  update.mesh=mesh;return update;
})();
// Screen-printed, worn-in double bell crest. The floor must read from either
// corner, including the reverse replay angle. No text that could be mirrored.
function bellMat(g,w,h) {
  g.save(); g.translate(w/2,h/2);
  const r=g.createRadialGradient(0,0,95,0,0,620);
  r.addColorStop(0,'rgba(74,99,142,.15)');r.addColorStop(1,'rgba(0,4,13,.53)');
  g.fillStyle=r;g.fillRect(-w/2,-h/2,w,h);
  g.strokeStyle='#efe2c933';g.fillStyle='#efe2c933';
  for(let i=0;i<60;i++){
    g.rotate(Math.PI/30);g.fillRect(-1.5,197,3,i%5===0?17:7);
  }
  for(let k=0;k<2;k++){
    g.rotate(Math.PI);
    for(let j=0;j<3;j++){
      g.lineWidth=j===0?6:2;
      g.beginPath();g.arc(0,0,170+j*8,.12,Math.PI-.12);g.stroke();
    }
    for(let i=0;i<6;i++){
      g.beginPath();g.moveTo(-410+i*23,-394);g.lineTo(-407+i*23,-414);g.lineTo(-394+i*23,-414);g.lineTo(-397+i*23,-394);g.closePath();g.fill();
    }
    g.fillStyle=k===0?'#d8443947':'#6caaf55c';g.fillRect(-450,428,900,10);g.fillStyle='#efe2c933';
  }
  g.save();g.transform(1,0,-.25,1,0,0);
  for(const i of [-1,1]){
    g.beginPath();g.moveTo(i*15,-105);g.lineTo(i*60,-79);g.lineTo(i*60,79);g.lineTo(i*15,105);g.closePath();g.fill();
    g.fillRect(i*90-8,-46,16,92);
  }
  g.restore();
  // Seam pairs and distressed ink laid down at bake time.
  g.lineWidth=1.2;g.setLineDash([4,5]);g.strokeStyle='#efebd743';
  for(const i of [-366,366]){g.beginPath();g.moveTo(i,-470);g.lineTo(i,470);g.stroke();}
  for(let i=1;i<1650;i++){const a=i*2.39996,b=228*Math.sqrt(i/1650);g.fillStyle='#1c223655';g.fillRect(b*Math.cos(a),b*Math.sin(a),1+i%5,1);}
  g.restore();
}
