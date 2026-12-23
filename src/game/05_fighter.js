/* ───────── fighter ───────── */
// scratch for the per-frame fighter code (walk, ik, pose, plantFeet, armClear): nothing there allocates
const _walkQ = [], _ik1 = new Quat(), _ik2 = new Quat(), _ik3 = new Quat(), _po1 = new V3(), _po2 = new V3(), _po3 = new V3(), _po4 = new V3(), _poq1 = new Quat(), _poq2 = new Quat();
const _pf1 = new V3(), _pf2 = new V3(), _pf3 = new V3(), _pf4 = new V3(), _pfq = new Quat();
/* R-12 stance (plantFeet): ankle to ankle along the fight line lenMin…lenMax, across it widMin…widMax, never more than gapMax
   apart (was unbounded: p95 1.12 m, max 1.35 m in docs/audit/scenarios/stance.js); a step takes `step` s (the first `liftT` of
   it only lifts the foot), the second foot may leave the canvas once the first is `overlap` of the way down, or at once when it
   is `urgent` m off its spot. restDrop: how far the procedural layer of pose() may sit the hips down when he is not dodging
   (was up to 0.26 m + guard + daze + rubber legs) */
const STANCE = { lenMin: 0.55, lenMax: 0.80, widMin: 0.25, widMax: 0.40, gapMax: 0.82, step: 0.18, liftT: 0.12, overlap: 0.8, urgent: 0.25, restDrop: 0.08 };
/* #83 the walk (plantFeet): while his root travels over the canvas faster than `on` m/s (ring frame; off below `off`) the feet step
   on a cycle instead of catching up when stretched: a stride (how far each foot moves per cycle) of s0 + sK·v m, ≤ sMax, so a
   cycle lasts T = stride / v (length × cadence = speed); the first foot leaves at the start of the cycle, the other `lag` of it
   later; a step takes `ts` of the cycle (tsMin…tsMax s) and lands v·(T − step)/2 ahead of its spot, so the planted foot is
   centred under him while he passes over it. Off the cycle (he stopped) a foot more than `settle` m off its spot steps into the
   stance for `settleT` s. A planted foot keeps its ball (ToeBase) and its heading on the canvas; one turned more than `yawMax` rad
   by the ring (circled round) steps. While walking the stance box (STANCE) stretches so a cycle can move the pair a stride (+ room
   m): its minimum goes down (not below lenLo / widLo), the rest is added to its maximum (≤ up m; a stride that does not fit
   even so is shortened, the cadence goes up). A step has travelled by `land` of its
   time (the foot is still ~4 cm up), the rest it only comes down onto a spot that no longer moves. acc / dec: s from standing to full speed and back (the player's walk; was ~0.25 s, ease) */
const GAIT = { on: 0.2, off: 0.1, s0: 0.2, sK: 0.14, sMax: 0.44, lag: 0.5, ts: 0.48, tsMin: 0.13, tsMax: 0.2, settle: 0.03, settleT: 0.45, yawMax: 0.3, acc: 0.12, dec: 0.12, room: 0.04, lenLo: 0.36, widLo: 0.1, up: 0.04, land: 0.82 };
// v moved toward w by at most `rate` (a linear ramp: the walk speeds up and stops in GAIT.acc / dec s, not instantly)
const ramp = (v, w, rate) => v + clamp(w - v, -rate, rate);
// pinned points of a cloth / strand set follow their targets (used on the frames where the solver is skipped)
// a skipped frame (GFX.simSkip = 2) carries the free hair points rigidly with the head instead of leaving them behind:
// left where they were, they trailed every quick head move by a frame and then jumped — the hair looked like it ran at half rate
const _hcM = new M4(), _hcI = new M4(), _hcV = new V3();
// scratch for the pole-aware guard IK (kept apart from ik()'s own scratch so neither can clobber the other)
const _bkA = new V3(), _bkB = new V3(), _bkC = new V3(), _bkD = new V3(), _bkE = new V3(), _bkF = new V3(), _bkG = new V3(), _bkP = new V3();
const _bkQ1 = new Quat(), _bkQ2 = new Quat();
// orienting the fist on the wrist in the high guard (issue 41): measured hand basis → target basis → one delta quaternion.
// The hand is turned by its bone DIRECTIONS (finger, thumb side, palm), never by guessing the bone's local axes.
const _ghHp = new V3(), _ghEp = new V3(), _ghM = new V3(), _ghI = new V3(), _ghPk = new V3();
const _ghY = new V3(), _ghT = new V3(), _ghZ = new V3(), _ghX = new V3();
const _ghYt = new V3(), _ghZt = new V3(), _ghXt = new V3(), _ghTo = new V3();
const _ghMc = new M4(), _ghMt = new M4(), _ghQd = new Quat(), _ghQc = new Quat(), _ghQn = new Quat();
// extra knuckle curl (the fight clips leave the fingers half open): one delta quaternion per hand, shared by its four fingers
const _clQ = new Quat(), _clQc = new Quat(), _clQn = new Quat();
/* R-23: the trunks' render mesh as an indexed geometry — one vertex per (cloth particle, uv) pair instead of three per triangle.
   ShortsCloth.render copies map.length vertices every frame and the GPU buffers are uploaded again: several times less of both.
   Same triangles, same per-particle normals — the picture does not change. */
function clothIndex(S) {
  const uv0 = S.geo.attributes.uv, m0 = S.map, nv = m0.length, key = new Map(), part = [], uv = [], idx = new Uint32Array(nv);
  for (let i = 0; i < nv; i++) {
    const u = uv0.getX(i), v = uv0.getY(i), k = m0[i] + '|' + u + '|' + v; let id = key.get(k);
    if (id === undefined) { id = part.length; key.set(k, id); part.push(m0[i]); uv.push(u, v); }
    idx[i] = id;
  }
  const g = new THREE.BufferGeometry(), n = part.length;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? idx : new Uint16Array(idx), 1));
  S.nv0 = nv; S.map = Int32Array.from(part); S.geo = g; S.mesh.geometry = g; S.render();
}
/* R-23: on the low preset the hair cards have no physics — the cut keeps its rest shape on the head. The cards are then built in the
   head's own frame (again every 30 frames and on a reset, in case the cut changed) and the mesh rides the head matrix.
   Was: every card derived again in world space each frame (3 square roots a point). Other presets: as before, world space. */
const _hI = new M4();
function hairDraw(H, still, reset) {
  const m = H.mesh;
  if (!still) { if (H.loc) { H.loc = false; m.matrix.identity(); m.matrixAutoUpdate = true; m.matrixWorldNeedsUpdate = true; } renderHair(H); return; }
  if (!H.loc || reset || (H.locN = (H.locN | 0) + 1) % 30 === 0) {
    const p = H.ps.p, f = H.frame; H.ps.p = H.ps.L; H.frame = _hI; try { renderHair(H); } finally { H.ps.p = p; H.frame = f; }
    H.loc = true; m.matrixAutoUpdate = false;
  }
  m.matrix.copy(H.frame); m.matrixWorldNeedsUpdate = true;
}
function simCarry(S, M) { for (const A of [S.p, S.o]) for (let k = 0; k < A.length; k += 3) { _hcV.fromArray(A, k).applyMatrix4(M).toArray(A, k); } }
function simPin(S) { const p = S.p, t = S.t, inv = S.inv; for (let i = 0, n = inv.length; i < n; i++) if (inv[i] === 0) { const k = 3 * i; p[k] = t[k]; p[k + 1] = t[k + 1]; p[k + 2] = t[k + 2]; } }
/* ── the high block (issue 41) ──────────────────────────────────────────────────────────────────────────────
   One place for the numbers the stance (pose, here) and the hit resolution (resolveHit, 07_state_replay_hits.js)
   both need. Stamina is 0…100, distances are metres, times seconds. */
const BLK = {
  sagSta: 20,        // below this the gloves sag from the eyes to the chin and up to ×2 damage leaks through
  breakSta: 35,      // below this a power shot or a hook breaks the guard
  downT: 0.6,        // the guard is unavailable this long after a break — the next punch lands clean
  flyT: 0.4,         // the hands are flung apart for this long
  recoilMax: 0.10,   // the gloves give 4…10 cm back onto the face, on a spring
  holdDrain: 1.5,    // stamina / s just for holding the guard up
  onRate: 30,        // guard rises / drops in ~0.1 s (was dt * 16, ≈0.25 s — a visible jerk)
  guardX: 0.078,     // glove offset from the head bone: half-width (was 0.088 — a finger's width tighter, eyes show in the gap)
  guardY: -0.04,     // the WRIST sits below the eye line (was +0.018, on the crown): the fist now ends at cheek/temple level
  guardZ: 0.20,      // out in front of the face (was 0.135 = the fingers folded back onto the hair): ~6-8 cm of air
  poleIn: 0.05, poleDown: 0.32, poleFwd: -0.08,  // elbow hint: in, down to the ribs, BEHIND the wrist (was +0.10 = forearm leant back into the face)
  chinLift: 0.20,    // rad: the head/neck nod back up in the guard so the eyes look at the opponent over the gloves (was ~23° down)
  palmIn: 0.5,       // how much of the palm's turn is toward the centre line (a little toward each other) vs straight back at the face
};
const blkSag = F => clamp((BLK.sagSta - F.stamina) / BLK.sagSta, 0, 1);   // 0 at 20 % stamina, 1 at empty
class Fighter {
  constructor(isPlayer) {
    this.isPlayer = isPlayer;
    const g = this.group = new THREE.Group(); scene.add(g);
    this.cc = SkeletonUtils.clone(T.cc); g.add(this.cc);
    const B = this.bones = firstBones(this.cc);
    this.cc.traverse(o => { if (o.name === 'CC_Base_Body') this.body = o; });
    this.u = { uHair: { value: new THREE.Color() }, uHairAmt: { value: 1 }, uDmg: { value: 0 }, uHS: { value: new THREE.Vector4(1, 1, 9, -9) }, uRows: { value: new THREE.Vector2(0, 1) }, uGloss: { value: 0 }, uBeard: { value: new V3(0, 0.3, 0.3) }, uBeardC: { value: new THREE.Color() } };   // head shader: hair colour, cut, beard (04g_hair.js)
    this.skinMats = []; this.hairCol = new THREE.Color();
    this.flesh = new Flesh(this); Object.assign(this.flesh.u, skinUniforms());   // + skin tone, tattoo atlas (04h_skin_tattoo.js)
    this.body.material = T.matNames.map(n => {
      const key = { Std_Skin_Head: 'head', Std_Skin_Body: 'body', Std_Skin_Arm: 'arm', Std_Skin_Leg: 'leg' }[n];
      if (!key) return n === 'Std_Nails' ? nailMatFor(this.flesh.u) : T.hiddenMat;
      const m = new THREE.MeshPhysicalMaterial({ map: T.tex[key + '_d'], normalMap: T.tex[key + '_n'], roughness: key === 'head' ? 0.48 : 0.52, specularIntensity: 0.5, clearcoat: 0.08, clearcoatRoughness: 0.4, sheen: 0.15, sheenColor: new THREE.Color('#ff9b80'), sheenRoughness: 0.6, envMapIntensity: 0.6 });
      m.userData = { skinKey: key, rough0: m.roughness, uTatR: { value: new THREE.Vector4() }, uTatB: { value: new THREE.Vector4(0, 0, 1, 1) } };
      this.skinMats.push(m); return skinify(m, key === 'head' ? this.u : null, this.flesh.u);
    });
    g.updateMatrixWorld(true);
    this.hip = B.CC_Base_Hip; this.fitHip=this.hip.position.clone(); this.head = B.CC_Base_Head; this.boneRoot = B.CC_Base_BoneRoot;
    this.rootQ0 = this.boneRoot.parent.getWorldQuaternion(new Quat()); this.BRinv = this.boneRoot.matrixWorld.clone().invert();
    this.rb = RJ.map(n => B['CC_Base_' + n]);
    this.allBones = []; this.cc.traverse(o => { if (o.isBone) this.allBones.push(o); });
    this.bindQ = new Map(this.allBones.map(b => [b, b.quaternion.clone()]));
    // palm-normal sign per hand, once, from the bind pose (where the palms look down = palm normal has −y). guardHand()
    // rebuilds the palm normal from measured bone directions as sign · (finger × thumb-side) — no guessing local axes.
    this.palmSign = {};
    for (const S of ['L', 'R']) {
      const H = B[`CC_Base_${S}_Hand`], M = B[`CC_Base_${S}_Mid1`], I = B[`CC_Base_${S}_Index1`], Pk = B[`CC_Base_${S}_Pinky1`];
      const fw = new V3().setFromMatrixPosition(M.matrixWorld).sub(new V3().setFromMatrixPosition(H.matrixWorld));
      const lat = new V3().setFromMatrixPosition(I.matrixWorld).sub(new V3().setFromMatrixPosition(Pk.matrixWorld));
      this.palmSign[S] = fw.cross(lat).y > 0 ? -1 : 1;
    }
    // forearm twist rig: the hand's roll about the forearm is spread over the CC twist bones (no candy-wrapper wrist)
    this.twist = ['L', 'R'].map(S => { const fa = B[`CC_Base_${S}_Forearm`], h = B[`CC_Base_${S}_Hand`], ax = h.position.clone().normalize();
      // Twist02 hangs under Twist01: each gets its share of the roll, expressed in its own parent chain (0.3 + 0.35 = 0.65 at the wrist end)
      const bones = []; let acc = new Quat();
      for (const [b, f] of [[B[`CC_Base_${S}_ForearmTwist01`], 0.3], [B[`CC_Base_${S}_ForearmTwist02`], 0.35]]) {
        if (!b) continue; acc = acc.clone().multiply(b.quaternion); bones.push({ b, f, q0: b.quaternion.clone(), axL: ax.clone().applyQuaternion(acc.clone().invert()) });
      }
      return { h, ax, bones }; });
    // shoulder: the upper-arm twist bones share the humerus roll (deltoid does not candy-wrap); the clavicle carries the shoulder girdle
    this.chestBind = this.mquat(B.CC_Base_Spine02, new Quat());
    this.shoulder = ['L', 'R'].map(S => {
      const cl = B[`CC_Base_${S}_Clavicle`], ua = B[`CC_Base_${S}_Upperarm`], fa = B[`CC_Base_${S}_Forearm`], t1 = B[`CC_Base_${S}_UpperarmTwist01`], t2 = B[`CC_Base_${S}_UpperarmTwist02`];
      const ax = fa.position.clone().normalize(), o = { cl, ua, fa, ax, ua0: ua.quaternion.clone(), tw: [] };
      o.clDir = this.mpos(ua, new V3()).sub(this.mpos(cl, new V3())).normalize();   // bind: clavicle → shoulder joint (chest bind frame = model bind)
      let acc = new Quat();
      for (const [b, f] of [[t1, -0.5], [t2, 0.25]]) { if (!b) continue; acc = acc.clone().multiply(b.quaternion); o.tw.push({ b, f, q0: b.quaternion.clone(), axL: ax.clone().applyQuaternion(acc.clone().invert()) }); }
      return o;
    });
    this.handBones = this.allBones.filter(b => /_(L|R)_(Hand|Thumb|Index|Mid|Ring|Pinky)\d?$/.test(b.name));

    // wraps (skinned) + shorts (cloth)
    // bare-knuckle wraps soak up the blood they land on: knuckle centres in the wraps' bind space, tint per hand
    const wmat = this.wmat = T.wrapMat.clone(); this.wrapU = { uWB: { value: new THREE.Vector2() }, uKL: { value: new V3() }, uKR: { value: new V3() }, uWS: { value: 100 } };
    wmat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.wrapU);
      sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP = position;');
      sh.fragmentShader = 'varying vec3 vWP;\nuniform vec2 uWB;\nuniform vec3 uKL;\nuniform vec3 uKR;\nuniform float uWS;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
 { float dl = distance( vWP, uKL ) / uWS, dr = distance( vWP, uKR ) / uWS, n = fract( sin( dot( floor( vWP / uWS * 160.0 ), vec3( 12.99, 78.23, 37.72 ) ) ) * 43758.5 );
   float b = max( smoothstep( 0.1, 0.03, dl * ( 0.8 + 0.4 * n ) ) * uWB.x, smoothstep( 0.1, 0.03, dr * ( 0.8 + 0.4 * n ) ) * uWB.y );
   diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.32, 0.03, 0.04 ), clamp( b, 0.0, 0.9 ) ); }`);
    };
    wmat.customProgramCacheKey = () => 'wraps-blood';
    const wm = this.wrapMesh = new THREE.SkinnedMesh(T.wraps.geo, wmat); g.add(wm); wm.updateMatrixWorld(true);
    wm.bind(new THREE.Skeleton(T.wraps.names.map(n => B[n] || this.boneRoot)), T.wraps.bind.clone());
    { const bi = wm.bindMatrix.clone().invert(); this.wrapU.uWS.value = 1 / (wm.matrixWorld.getMaxScaleOnAxis() * wm.bindMatrix.getMaxScaleOnAxis());
      this.wrapU.uKL.value.setFromMatrixPosition(B.CC_Base_L_Mid1.matrixWorld).applyMatrix4(bi); this.wrapU.uKR.value.setFromMatrixPosition(B.CC_Base_R_Mid1.matrixWorld).applyMatrix4(bi); }
    wm.frustumCulled = false; wm.castShadow = wm.receiveShadow = true;
    this.shortsCanvas = document.createElement('canvas'); this.shortsCanvas.width = 256; this.shortsCanvas.height = 512;
    this.shortsTex = new THREE.CanvasTexture(this.shortsCanvas); this.shortsTex.colorSpace = THREE.SRGBColorSpace; this.shortsTex.anisotropy = 8;
    this.shortsMat = new THREE.MeshPhysicalMaterial({ map: this.shortsTex, normalMap: T.shortsNormal, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.46, sheen: 0.85, sheenRoughness: 0.34, sheenColor: new THREE.Color('#d8404a'), specularIntensity: 0.5, side: THREE.DoubleSide, envMapIntensity: 0.6 });
    // the part of the trunks under a top is not drawn (uTopV: from this v of their texture up; set in dress): the cloth of the trunks is simulated, the top is not, and lying down they would come through it
    this.shortsU = { uTopV: { value: 9 } }; this.shortsMat.onBeforeCompile = s => { s.uniforms.uTopV = this.shortsU.uTopV; s.fragmentShader = 'uniform float uTopV;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if ( vMapUv.y > uTopV ) discard;'); };
    const ssm = new THREE.SkinnedMesh(T.shortsGeo, this.shortsMat); ssm.bind(new THREE.Skeleton(this.body.skeleton.bones), new M4());

    // colliders
    this.ATT = []; this.headFrame = new M4(); this.headFrameInv = new M4();
    const C = this.COL = { thighL: capC(0.07), thighR: capC(0.07), neck: capC(0.052), chest: sphC(0.15), chestFront: capC(0.12), hipBar: capC(0.11) };
    this.chestPt = this.attach('CC_Base_Spine02', new V3(0, 1.43, -0.06));
    this.cfA = this.attach('CC_Base_Spine02', new V3(-0.09, 1.36, 0.03)); this.cfB = this.attach('CC_Base_Spine02', new V3(0.09, 1.36, 0.03));
    this.frontAtt = this.attach('CC_Base_Spine02', new V3(0, 1.33, 0.16));
    this.ribs = [this.attach('CC_Base_Spine01', new V3(0.115, 1.2, 0.075)), this.attach('CC_Base_Spine01', new V3(-0.115, 1.2, 0.075))];
    C.head = { t: 2, M: this.headFrame, I: this.headFrameInv, ax: HEAD.R.x + 0.006, ay: HEAD.R.y + 0.006, az: HEAD.R.z + 0.006 };
    this.tails = [this.makeTail('L'), this.makeTail('R')];
    gearSetup(this); this.gear = { shells: {}, guard: guardMesh(), gloves: null, hg: null, spar: false };
    this.updateColliders();
    this.shorts = new ShortsCloth(ssm, this); clothIndex(this.shorts);
    this.hair = buildHair(T.simRoots, { kind: 'hair', frame: this.headFrame, COL: C, np: 5 }); this.hair.frame = this.headFrame;
    for (let i = 0; i < this.hair.width.length; i++) this.hair.width[i] *= 1.35;
    scene.add(this.hair.mesh);
    this.baseMesh = new THREE.Mesh(T.baseGeo, hairMat('hair')); this.beardMesh = new THREE.Mesh(T.beardGeo, hairMat('beard'));
    for (const m of [this.baseMesh, this.beardMesh]) { m.matrixAutoUpdate = false; m.frustumCulled = false; m.castShadow = true; scene.add(m); }
    this.jigs = ['L', 'R'].map(s => B[`CC_Base_${s}_Breast`]).filter(Boolean).map(b => new Jig(b, 1100, 52, 0.005));   // pectorals are muscle on the ribs: a stiff, well-damped few millimetres, not a bounce

    // animation source rig + retarget pairs (all maths in model space, so the group may be mirrored)
    this.src = T.src.clone(true); this.src.updateMatrixWorld(true);
    const sb = firstBones(this.src), pw = (b, v) => v.setFromMatrixPosition(b.matrixWorld);
    this.pairs = []; this.pairBy = new Map();
    for (const [s, c] of Object.entries(MAP)) {
      const S = sb[s], Cb = B[c]; if (!S || !Cb) continue;
      const pr = { S, C: Cb, qsRestInv: S.getWorldQuaternion(new Quat()).invert(), qcRest: Cb.getWorldQuaternion(new Quat()), R0: new Quat(), tw: new Quat() };
      const cs = CHILD[s];
      if (cs && sb[cs] && B[MAP[cs]]) pr.R0.setFromUnitVectors(pw(B[MAP[cs]], new V3()).sub(pw(Cb, new V3())).normalize(), pw(sb[cs], new V3()).sub(pw(S, new V3())).normalize());
      this.pairs.push(pr); this.pairBy.set(Cb, pr);
    }
    this.srcHip = sb.mixamorigHips; this.hipRatio = pw(this.hip, new V3()).y / pw(this.srcHip, new V3()).y; this.hipModel = new V3();
    this.mixer = new THREE.AnimationMixer(this.src); this.act = {}; this.w = {};
    this.act.idle = this.mixer.clipAction(T.clips.idle); this.act.idle.play(); this.act.idle.time = isPlayer ? 0 : 0.9;
    // two players per punch: throwing the same punch again starts the second copy from the top while the first one fades out —
    // restarting a single action jumps the arm back to its first frame (the "teleport" on a double hook)
    this.inst = {}; this.wA = new Map(); T.clips2 = T.clips2 || {};
    for (const k of PN) { const cl2 = T.clips2[k] || (T.clips2[k] = T.clips[k].clone()); this.inst[k] = [T.clips[k], cl2].map(c => { const a = this.mixer.clipAction(c); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; this.wA.set(a, 0); return a; }); this.act[k] = this.inst[k][0]; this.w[k] = 0; }

    // bk: the guard recoil — a stiff, well-damped spring that carries the gloves back after a shot lands on them (issue 41)
    this.sp = { hp: new Spring(170, 7), hy: new Spring(150, 8), hr: new Spring(170, 7), sp: new Spring(90, 8), sr: new Spring(90, 8), hz: new Spring(120, 13), bk: new Spring(900, 34), land: new Spring(510, 24), counter: new Spring(310, 23) };
    this.jp = Array.from({ length: 17 }, () => new V3()); this.jo = Array.from({ length: 17 }, () => new V3()); this.jdt = 1 / 60;
    this.headNow = new V3(0, 1.6, 0); this.headNeutral = new V3(0, 1.6, 0); this.aimV = new V3(); this.aimTarget = null; this.aimW = 0; this.aimArm = 'L';
    this.rag = new Ragdoll(this); this.face = new Face(this); this.ph = rr() * 6; this.speed = 1.5; this.simReset = true; this.rootZ = 1;
    this.resetState();
  }
  resetState() {
    this.fs = { thr: 0, land: 0, pow: 0, blk: 0, dmg: 0, kd: 0, eva: 0, sig: 0 }; this.hold = null; this.ftOff = null; this.gest = null; this.shellT = 0; this.shakeT = -9; this.hitLog = []; this.heavy = false; this.powerNext = false; this.fatK = 1; this.punchK = 1;
    this.hp = 100; this.hpCap = 100; this.hitT = -9; this.stamina = 100; this.staT = 0; this.cur = null; this.release = false; this.resolved = false; this.whiff = false; this.punchId = 0;
    if (this.wrapU) this.wrapU.uWB.value.set(0, 0);
    this.gu = null; this.wobble = 0; this.kdCount = 0; this.cutLook = false; this.doomed = null; this.liver = null; this.wind = 0; this.adv = 0; this.advV = 0; this.knock = 0; this.dmgMul = 1; if (this.mark) { this.group.position.copy(this.mark); this.slide = null; }
    this.dodge = null; this.dgHeat = this.dgT = 0; this.stunUntil = 0; this.counterUntil = 0; this.ko = false; this.frozen = false; this.rag.stop(); this.aimW = 0; this.bodyShot = false; this.blocking = false; this.blockW = 0; this.daze = 0; this.wantBody = false;
    this.guardDown = 0; this.brkT0 = -9;   // a broken guard: down until guardDown, hands flung apart from brkT0 (issue 41)
    // issue 44 — reaction state: the series counter, the deferred trunk impulse, the body-shot fold / deflate
    this.rxN = 0; this.rxLast = -9; this.rxFollow = null; this.deflateT = -9; this.foldPt = null; this.foldSide = 0; this.rxLog = null;
    for (const k of PN) { this.w[k] = 0; for (const a of this.inst[k]) { a.stop(); this.wA.set(a, 0); } this.act[k] = this.inst[k][0]; }
    for (const s of Object.values(this.sp)) s.zero();
    this.u.uDmg.value = 0; this.dmgShow = 0; if (this.flesh) this.flesh.reset(); if (this.face) this.face.reset(); this.simReset = true; for (const j of this.jigs) j.init = false;
  }
  place(x, rotY, mirror) {
    const g = this.group; g.position.set(x, 0, 0); g.rotation.y = rotY; this.mir0 = !!mirror; this.stanceSet(false);
    g.updateMatrixWorld(true); this.simReset = true;
  }
  // a southpaw is his own mirror image: the whole group flips in x on top of the side's own mirror (P2 is placed mirrored)
  stanceSet(upd = true) { const g = this.group, s = (this.mir0 ? -1 : 1) * (((this.gear && this.gear.look) || {}).stance === 'south' ? -1 : 1); if (g.scale.x !== s) { g.scale.x = s; this.simReset = true; } if (upd) g.updateMatrixWorld(true); }
  attach(name, worldRest) { const b = this.bones[name]; const a = { b, local: b.worldToLocal(worldRest.clone()), w: new V3() }; this.ATT.push(a); return a; }
  bpos(name, v) { return v.setFromMatrixPosition(this.bones[name].matrixWorld); }
  mpos(bone, v) { v.setFromMatrixPosition(bone.matrixWorld); return this.group.worldToLocal(v); }
  mquat(bone, q) { q.identity(); for (let b = bone; b && b !== this.group; b = b.parent) q.premultiply(b.quaternion); return q; }
  setMQuat(bone, q) { this.mquat(bone.parent, _qp).invert(); bone.quaternion.copy(_qp).multiply(q); }
  setHip(model) { this.hip.position.copy(model).applyMatrix4(this.BRinv); }

  /* ── knockdown poses and the get-up ──
     Key poses are written in the same anatomical joint angles as the ragdoll (flex, side, twist in degrees, mirrored for the right side)
     and turned into model-space rotations by forward kinematics from a pitched pelvis. The get-up blends ragdoll pose → hands-and-knees /
     kneel → one knee → the live idle animation, limb by limb with offsets (hands push first, head lags), while a ground lock keeps the
     knees and feet on the canvas. */
  keyPose(spec, pitch) {
    const R = this.rag, out = new Map(), pel = R.defs[0];
    out.set(pel, new Quat().setFromAxisAngle(_v1.set(1, 0, 0), pitch * D2R).multiply(pel.qBind));
    for (const d of R.defs) {
      if (!d.p) continue; const a = spec[d.key] || [0, 0, 0], m = d.right ? -1 : 1;
      const v = new V3().addScaledVector(d.ax[0], a[0] * D2R).addScaledVector(d.ax[1], a[1] * m * D2R).addScaledVector(d.ax[2], a[2] * m * D2R), l = v.length();
      const Rt = l > 1e-6 ? new Quat().setFromAxisAngle(v.multiplyScalar(1 / l), l) : new Quat();
      out.set(d, out.get(d.p).clone().multiply(d.qPbind.clone().invert()).multiply(Rt).multiply(d.qBind));
    }
    return out;
  }
  /* hands on the canvas: swing each whole arm about the shoulder (elbow bend kept) until the palm meets the floor, keeping the
     arm's heading — a man on hands and knees leans on his hands, they don't hover */
  plantHands(k) {
    for (const sd of ['L', 'R']) {
      const ua = this.bones[`CC_Base_${sd}_Upperarm`], S = this.mpos(ua, new V3()), H = this.mpos(this.bones[`CC_Base_${sd}_Hand`], new V3());
      const v = H.clone().sub(S), len = v.length(), drop = S.y - 0.045; if (H.y < 0.05 || drop < 0.08 || len < 0.1) continue;
      const hd = _v1.set(v.x, 0, v.z); if (hd.lengthSq() < 1e-6) hd.set(0, 0, 1); hd.normalize();
      const t = len > drop ? hd.multiplyScalar(Math.sqrt(len * len - drop * drop)).setY(-drop) : _v1.set(0, -1, 0);
      const q = _qb.setFromUnitVectors(v.normalize(), t.normalize()); _qc.identity().slerp(q, clamp(k, 0, 1));
      this.setMQuat(ua, _qc.multiply(this.mquat(ua, _qd))); ua.updateMatrixWorld(true);
    }
  }
  capturePose() { const out = new Map(); for (const d of this.rag.defs) out.set(d, this.mquat(d.bone, new Quat())); return { q: out, hip: this.mpos(this.hip, new V3()) }; }
  // write a blend of two poses (w: per-joint weight function), then let the ground lock settle the hips so the supports touch the canvas
  blendPose(A, B, hipA, hipB, w, gl, hands = 0, plant = hands, swing = null) {
    const R = this.rag, hp = _v6.lerpVectors(hipA, hipB, w(R.defs[0]));
    for (const d of R.defs) {
      if (!d.p) this.setHip(hp);
      this.setMQuat(d.bone, _qa.copy(A.get(d)).slerp(B.get(d), w(d))); d.bone.updateMatrixWorld(true);
    }
    if (gl > 0) {
      const B2 = this.bones; let lo = 9;
      for (const [n, c] of [['L_Calf', 0.055], ['R_Calf', 0.055], ['L_Foot', 0.075], ['R_Foot', 0.075], ['L_ToeBase', 0.025], ['R_ToeBase', 0.025]]) if (n[0] !== swing) lo = Math.min(lo, this.mpos(B2['CC_Base_' + n], _v5).y - c);   // a leg in mid-step carries no weight
      if (hands > 0) for (const n of ['L_Hand', 'R_Hand']) lo = Math.min(lo, this.mpos(B2['CC_Base_' + n], _v5).y - 0.035 + (1 - hands) * 0.3);
      hp.y -= lo * gl; this.setHip(hp); this.cc.updateMatrixWorld(true);
    }
    if (plant > 0) this.plantHands(plant);
    this.scapula(); this.spreadTwist(); this.cc.updateMatrixWorld(true);
    return hp;
  }
  takeKnee(kind = 'knee') {   // takes a knee: drops onto the rear knee, front foot planted, a glove on the front thigh (liver: both knees, folded over)
    const S = this.capturePose(); this.cur = null;
    this.gu = { mode: 'knee', stage: 'drop', t: 0, A: S.q, hipA: S.hip, B: kind === 'liver' ? POSES.liver(this) : POSES.oneKnee(this), hipB: S.hip.clone().setY(0.55), off: new V3(), slow: kind === 'liver' };
  }
  startGetUp(mode) {
    // from the canvas: first a powered-ragdoll phase (roll onto the front, plant hands and knees, push up), then the kinematic rise
    if (mode === 'fall' && this.rag.on) { this.rag.prof.getup = { t0: this.rag.t }; return; }
    const S = this.capturePose();
    if (this.rag.on) { for (const S2 of this.shoulder) if (S2.clBase) S2.cl.quaternion.copy(S2.clBase); this.rag.stop(); }
    const g = this.gu = { mode, t: 0, A: S.q, hipA: S.hip, off: new V3(S.hip.x - this.hipModel.x, 0, S.hip.z - this.hipModel.z) };
    // (issue 46) a knee is not a teleport: one hand goes down to the canvas, he pushes off it, THEN rises.
    if (mode === 'knee') { g.stage = 'push'; g.B = POSES.push(this); g.hipB = S.hip.clone(); }
    else if (mode === 'fours') { g.stage = 'up0'; g.B = POSES.fours(this); g.hipB = S.hip.clone().setY(0.5); }
    else { g.stage = 'up1'; g.B = POSES.kneel(this); g.hipB = S.hip.clone().setY(0.45); }
  }
  collapse() { this.gu = null; this.rag.start(new V3(0, -0.3, 0), null, 'drop', null); }
  /* what keyframes leave out: a hurt man breathing hard (chest heaving ~0.6 Hz), his head and trunk drifting (dizzy, low-frequency
     sway, bigger the worse the knockdown), the head going down while he pushes (effort) and coming up after; per get-up random
     tempo so no two look the same */
  lifeLayer(g, effort) {
    if (!g.ph) g.ph = [rr() * 6, rr() * 6, rr() * 6, rr() * 6];
    const t = G.t, P = g.ph, dz = clamp(0.35 + (this.daze || 0) * 0.6 + (g.sev || 0) * 0.2, 0, 1), B = this.bones;
    const br = Math.sin(t * 3.8), sw1 = Math.sin(t * 1.3 + P[0]) + 0.5 * Math.sin(t * 2.3 + P[1]), sw2 = Math.sin(t * 0.9 + P[2]) + 0.4 * Math.sin(t * 3.1 + P[3]);
    this.rot(B.CC_Base_Spine02, 0.045 * br + 0.08 * effort, 0.03 * dz * sw2, 0.05 * dz * sw1);
    this.rot(B.CC_Base_Waist, 0.02 * br + 0.06 * effort, 0, 0.03 * dz * sw1);
    this.rot(B.CC_Base_NeckTwist01, 0.25 * effort + 0.05 * br, 0.08 * dz * sw2, 0.07 * dz * sw1);
    this.rot(this.head, 0.2 * effort + 0.04 * Math.sin(t * 2.6 + P[1]) * dz, 0.12 * dz * Math.sin(t * 0.8 + P[3]), 0.1 * dz * sw2);
    for (const S of ['L', 'R']) this.rot(B[`CC_Base_${S}_Clavicle`] || B[`CC_Base_${S}_Upperarm`], 0, 0, (S === 'L' ? 1 : -1) * 0.04 * br);
    this.cc.updateMatrixWorld(true);
  }
  getUpStep(dt) {
    const g = this.gu; if (g.tempo == null) { g.tempo = 0.8 + rr() * 0.45; g.pause = rr() < 0.6 ? 0.25 + rr() * 0.5 : 0; } g.t += dt / g.tempo; const L = (d, lead) => sstep(0, 1, clamp(g.t / g.T * 1.15 - lead, 0, 1));
    const lead = d => d.key.startsWith('uarm') || d.key.startsWith('farm') ? (g.stage === 'up1' ? 0.0 : 0.12) : d.key === 'neck' || d.key === 'head' ? -0.12 : d.leg ? 0 : -0.04;
    const w = d => L(d, lead(d));
    if (g.stage === 'drop') { g.T = g.slow ? 0.8 : 0.34; this.blendPose(g.A, g.B, g.hipA, g.hipB, w, 1); if (g.t >= g.T) { g.stage = 'hold'; g.t = 0; } return; }
    if (g.stage === 'hold') {   // on one knee: breathing hard, head down then up, a little sway — listening to the count
      const P = this.capturePose(); this.blendPose(g.B, g.B, g.hipB, g.hipB, () => 1, 1);
      this.rot(this.head, 0.18 + 0.06 * Math.sin(G.t * 2.1), 0.05 * Math.sin(G.t * 0.7), 0); this.lifeLayer(g, 0.3);
      return;
    }
    if (g.stage === 'push') {   // (issue 46) one hand plants on the canvas, he pushes up off it before standing
      g.T = 0.5; this.blendPose(g.A, g.B, g.hipA, g.hipB, w, sstep(0, 0.5, g.t / g.T), 0.6, 0.6);
      this.lifeLayer(g, 0.55 * Math.sin(Math.PI * clamp(g.t / g.T, 0, 1)));
      if (g.t >= g.T) { g.stage = 'rise'; g.t = 0; g.B = null; g.riseFrom = this.capturePose(); }
      return;
    }
    if (g.stage === 'up0') {   // whatever the physics left him in → hands and knees
      g.T = 0.7; this.blendPose(g.A, g.B, g.hipA, g.hipB, w, sstep(0, 0.4, g.t / g.T), 1, sstep(0.15, 0.7, g.t / g.T)); this.lifeLayer(g, Math.sin(Math.PI * clamp(g.t / g.T, 0, 1)));
      if (g.t >= g.T) { g.stage = 'up1'; g.t = 0; g.A = g.B; g.hipA = this.mpos(this.hip, new V3()); g.B = POSES.kneel(this); g.hipB = g.hipA.clone(); g.fromFours = true; } return;
    }
    if (g.stage === 'up1') { g.T = g.fromFours ? 0.75 : 1.15; this.blendPose(g.A, g.B, g.hipA, g.hipB, w, g.fromFours ? 1 : sstep(0.1, 0.7, g.t / g.T), g.fromFours ? 1 - sstep(0.2, 0.6, g.t / g.T) : 0); this.lifeLayer(g, 0.6 * Math.sin(Math.PI * clamp(g.t / g.T, 0, 1)));
      if (g.t >= g.T && g.pause > 0 && !g.paused) { g.paused = true; g.t = g.T; g.holdT = g.pause; }
      if (g.holdT > 0) { g.holdT -= dt; g.t = g.T - 1e-4; return; }   // a breath on the knee before the last push
      if (g.t >= g.T) { g.stage = 'up2'; g.t = 0; g.A = g.B; g.hipA = this.mpos(this.hip, new V3()); g.B = POSES.oneKnee(this); g.hipB = g.hipA.clone(); } return; }
    if (g.stage === 'up2') {   // stepping the front foot up: the knee lifts and the foot clears the canvas, then it is planted
      g.T = 0.8; if (!g.M) g.M = POSES.step(this); const u = g.t / g.T;
      if (u < 0.5) { const k = sstep(0, 1, u * 2); this.blendPose(g.A, g.M, g.hipA, g.hipB, d => d.key.endsWith('L') && d.leg ? k : k * 0.5, 1, 0, 0, 'L'); }
      else { const k = sstep(0, 1, (u - 0.5) * 2); this.blendPose(g.M, g.B, g.hipA, g.hipB, d => d.key.endsWith('L') && d.leg ? k : 0.5 + 0.5 * k, 1, 0, 0, k < 0.8 ? 'L' : null); }
      this.lifeLayer(g, 0.5 * Math.sin(Math.PI * clamp(u, 0, 1))); if (g.t >= g.T) { g.stage = 'rise'; g.t = 0; } return; }
    if (g.stage === 'hold' || g.stage === 'rise') {
      if (!g.B) { g.B = POSES.oneKnee(this); }
      if (!g.riseFrom) { g.riseFrom = this.capturePose(); }
      g.T = 1.05;
      // the live idle animation is the target: the hand-off at the end is seamless
      this.animate(dt); this.retarget(); this.cc.updateMatrixWorld(true);
      const I = this.capturePose(), hipI = I.hip.clone().add(g.off);
      this.blendPose(g.riseFrom.q, I.q, g.riseFrom.hip, hipI, w, 1 - sstep(0.6, 1, g.t / g.T));
      { const u = clamp(g.t / g.T, 0, 1); this.lifeLayer(g, 0.7 * Math.sin(Math.PI * Math.min(1, u * 1.6)) * (1 - u)); }
      if (g.t >= g.T) {   // standing: move the whole fighter to where he got up, then he shuffles back to his mark
        if (!this.mark) this.mark = this.group.position.clone();
        const o = this.group.localToWorld(g.off.clone()).sub(this.group.localToWorld(new V3()));
        this.slide = { t: 0, from: this.group.position.clone().add(o) }; this.group.position.copy(this.slide.from); this.group.updateMatrixWorld(true);
        this.gu = null; this.daze = Math.max(this.daze, 0.7); this.wobble = 1.8; this.stunUntil = G.t + 0.4;   // (issue 46) ~2 s of wobble; the guard comes back up as it fades
        if (G.kd) G.kd.done = G.t + 0.7;
      }
    }
  }

  makeTail(side) {
    const B = this.bones, hand = B[`CC_Base_${side}_Hand`], fore = B[`CC_Base_${side}_Forearm`];
    const Hp = this.bpos(`CC_Base_${side}_Hand`, new V3()), Ep = this.bpos(`CC_Base_${side}_Forearm`, new V3()), dir = Hp.clone().sub(Ep).normalize();
    const frame = new M4(), restInv = hand.matrixWorld.clone().invert(), rows = 5, ps = new PS(rows * 2, frame);
    const rootP = Hp.clone().addScaledVector(dir, -0.065).add(new V3(0, -0.01, -0.036));
    for (let r = 0; r < rows; r++) for (let c = 0; c < 2; c++) {
      const i = r * 2 + c; ps.setL(i, rootP.x + dir.x * (c ? 0.013 : -0.013), rootP.y - 0.023 * r + dir.y * (c ? 0.013 : -0.013), rootP.z - 0.002 * r);
      if (r === 0) ps.inv[i] = 0; else ps.sm[i] = 0.01;
    }
    for (let r = 0; r < rows; r++) {
      ps.link(2 * r, 2 * r + 1, 1);
      if (r < rows - 1) { ps.link(2 * r, 2 * r + 2, 1); ps.link(2 * r + 1, 2 * r + 3, 1); ps.link(2 * r, 2 * r + 3, 0.6); ps.link(2 * r + 1, 2 * r + 2, 0.6); }
      if (r < rows - 2) { ps.link(2 * r, 2 * r + 4, 0.3); ps.link(2 * r + 1, 2 * r + 5, 0.3); }
    }
    ps.build(); ps.damp = 0.94; ps.iters = 3; ps.thick = 0.004;
    const cap = capC(0.04), sph = sphC(0.05); ps.cols = [cap, sph];
    const geo = new THREE.BufferGeometry(), idx = []; for (let r = 0; r < rows - 1; r++) idx.push(2 * r, 2 * r + 2, 2 * r + 1, 2 * r + 1, 2 * r + 2, 2 * r + 3);
    geo.setAttribute('position', new THREE.BufferAttribute(ps.p, 3).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, T.tailMat); mesh.frustumCulled = false; mesh.castShadow = true; scene.add(mesh);
    return { ps, frame, restInv, hand, fore, cap, sph, geo, mesh, mid: B[`CC_Base_${side}_Mid1`] };
  }
  updateColliders() {
    for (const a of this.ATT) a.w.copy(a.local).applyMatrix4(a.b.matrixWorld);
    const C = this.COL;
    setCap(C.thighL, this.bpos('CC_Base_L_Thigh', _ca), this.bpos('CC_Base_L_Calf', _cb));
    setCap(C.thighR, this.bpos('CC_Base_R_Thigh', _ca), this.bpos('CC_Base_R_Calf', _cb));
    setCap(C.hipBar, this.bpos('CC_Base_L_Thigh', _ca), this.bpos('CC_Base_R_Thigh', _cb));
    setCap(C.neck, this.bpos('CC_Base_NeckTwist01', _ca), this.bpos('CC_Base_Head', _cb));
    C.chest.x = this.chestPt.w.x; C.chest.y = this.chestPt.w.y; C.chest.z = this.chestPt.w.z;
    setCap(C.chestFront, this.cfA.w, this.cfB.w);
    this.headFrame.multiplyMatrices(this.head.matrixWorld, HEAD.restInvT); this.headFrameInv.copy(this.headFrame).invert();
    for (const t of this.tails) {
      t.frame.multiplyMatrices(t.hand.matrixWorld, t.restInv);
      setCap(t.cap, _ca.setFromMatrixPosition(t.fore.matrixWorld), _cb.setFromMatrixPosition(t.hand.matrixWorld));
      _ca.setFromMatrixPosition(t.mid.matrixWorld).add(_cb).multiplyScalar(0.5); t.sph.x = _ca.x; t.sph.y = _ca.y; t.sph.z = _ca.z;
    }
  }
  applyLook(L) {
    hairApply(this, L);   // cut, hair colour, beard (04g_hair.js); handGear, called from dress below, decides what of it shows (hairVis)
    skinApply(this, L); tatApply(this, L);   // skin tone, tattoos (04h_skin_tattoo.js)
    if (this.wmat) this.wmat.color.set((WRAPS_LOOKS.find(x => x.id === L.wraps) || WRAPS_LOOKS[0]).c);
    this.dress(L); this.stanceSet();
  }
  dress(L) {
    const G2 = this.gear, U = this.flesh.u.uGear.value, W = wearDress(this, L), bt = W.bottom, tp = W.top, sh = W.shoes;   // 04e_wardrobe.js: the meshes of what he wears (model + colour from the registry)
    // loose trousers / long shorts are their own mesh (04d_street.js) and cover the hips completely: the boxing trunks (cloth) are hidden under them
    G2.pants = bt.cut ? G2.shells.bottom.m : null; G2.top = tp.cut ? G2.shells.top.m : null; const cov = !!(bt.cut || W.clothBottom); if (this.shorts.mesh.visible === cov) this.simReset = true; this.shorts.mesh.visible = !cov;   // (a Blender bottom covers them too, issue 86) (R-23: hidden trunks are not simulated — re-seat them when they come back)
    if (!bt.cut) { const S0 = wearShorts(bt); paintShorts(this.shortsCanvas, S0); if (this.isPlayer) socPatch(this.shortsCanvas); this.shortsTex.needsUpdate = true; this.shortsMat.sheenColor.set(S0.sheen); }
    U.set(bt.cut ? PANT_CUTS[bt.cut].skin : 0, sh.top || 0,   /* x: the legs' skin is not drawn above this height (cm) */ G2.top ? G2.top.userData.D.skinHi : tp.tex ? GEAR.neck - 1 : 0, G2.top ? G2.top.userData.D.skinA : tp.sleeve || 0);   // z: the trunk's skin is not drawn below this height, w: the arm's up to this `a` (04f_tops.js)
    this.flesh.u.uGearT.value = G2.top ? G2.top.userData.D.skinLo : 0;
    this.shortsU.uTopV.value = G2.top ? (G2.top.userData.D.skinLo / 100 - SHORTS.hemY) / (SHORTS.waistY - SHORTS.hemY) : 9;
    G2.guard.material.color.set((GUARDS.find(x => x.id === L.guard) || GUARDS[0]).c);
    { const c = (GUARDS.find(x => x.id === L.guard) || GUARDS[0]).c; G2.guard.material.emissive.set(c); }
    G2.look = L; this.handGear();
  }
  sparGear(on) { this.gear.spar = on; this.handGear(); }   // sparring: 16 oz gloves and headgear, always
  // what is on the hands and head: sparring → boxing gloves + headgear; otherwise wraps or 4 oz MMA gloves (look.hands)
  handGear() {
    const G2 = this.gear, L = G2.look || {}, box = G2.spar, mma = !box && L.hands === 'mma', mine = LOOK.gloves || 'red';
    const knux = !box && !mma && L.hands === 'knux' && weaponOn();   // issue 52: the metal only in a bout that allows weapons
    const gc = GLOVES.find(x => x.id === (this.isPlayer ? mine : L.gloves || (mine === 'blue' ? 'red' : 'blue'))) || GLOVES[0];   // the opponent never wears the player's colour
    if ((box || mma) && !G2.mat) { G2.mat = leatherMat(gc.c); G2.trim = new THREE.MeshPhysicalMaterial({ color: gc.trim, roughness: 0.6 }); }
    if (box && !G2.gloves) { G2.gloves = ['L', 'R'].map(S => gloveMesh(this, S, G2.mat, G2.trim)); G2.hg = headgearMesh(this, G2.mat, G2.trim); }
    if (mma && !G2.mma) { G2.mma = mmaShell(this, G2.mat); G2.mmaPads = mmaPads(this, G2.mat); }
    if (knux && !G2.knuxPads) G2.knuxPads = knuxPads(this, G2.knuxMat || (G2.knuxMat = knuxMat()));
    G2.knux = knux;   // read by resolveHit (07): damage, cuts, guard break, metallic sound
    const baton = !box && L.weapon === 'baton' && G.mode === 'story';   // R-18: the patrolman's baton (04k_baton.js), only in his story bout
    if (baton && !G2.batonM) G2.batonM = batonMesh(this);
    G2.baton = baton; if (G2.batonM) G2.batonM.m.visible = baton;   // read by knuckle(), startPunch, aimFor and resolveHit
    if (G2.mat) { G2.mat.color.set(gc.c); G2.trim.color.set(gc.trim); }
    if (G2.gloves) { for (const gl of G2.gloves) gl.g.visible = box; G2.hg.visible = box; }
    if (G2.mma) { G2.mma.visible = mma; G2.mma.material.color.set(gc.c); for (const pd of G2.mmaPads) pd.m.visible = mma; }
    if (G2.knuxPads) for (const pd of G2.knuxPads) pd.m.visible = knux;
    this.flesh.u.uGlv.value = box ? 1 : mma ? 2 : 0;   // the hand inside a boxing glove / the skin under an MMA glove is not drawn
    this.wrapMesh.visible = !box && !mma; for (const t of this.tails) t.mesh.visible = !box && !mma;   // the wraps stay on under the knux
    hairVis(this);   // long hair is tucked under the headgear, the short layer shows through the open crown
  }

  /* —— actions —— */
  canAct() { return !this.ko && !this.doomed && !breakOn() &&!(this.wind > G.t) && G.t >= this.stunUntil && !this.cur && (!this.dodge || this.dodge.t > 0.46); }
  // a combo: the next punch may start as soon as the current one has landed (switching hands is quicker)
  canChain(next) { if (!this.cur || this.ko || G.t < this.stunUntil || !this.resolved) return false; const P = PUNCH[this.cur]; return this.act[this.cur].time >= P.impact + (next && PUNCH[next] && PUNCH[next].arm === P.arm ? 0.07 : 0); }
  /* range: a few tens of centimetres of in-and-out on the line between the two (no walking cycle — the idle bounce carries it):
     you step in behind your punches, big shots knock you back, a pressure fighter keeps walking forward, a counter-puncher drifts off */
  footwork(dt) {
    if (!this.mark) this.mark = this.group.position.clone();
    if (this.slide || dt <= 0 || this.rag.on || this.ko || this.gu) return;
    if (BAG.on && this === P2) return;   // the bag hangs where it hangs
    const o = this.other, fight = G.state === 'fight' || (this === P1 && followOK(this) && this.moveDir), fwd = Math.sign(o.mark ? o.mark.x - this.mark.x : -this.mark.x) || 1;
    if (G.state === 'intro' && G.stareT && G.introT >= 0) {   // the stare-down (09b_cine.js): both walk in face to face, then back to their marks
      this.hold = null; this.advV = 0; this.adv += (G.stare * STARE_ADV - this.adv) * Math.min(1, dt * 7);
      this.group.position.x = this.mark.x + fwd * this.adv; this.group.updateMatrixWorld(true); return;
    }
    const dist = Math.abs(o.group.position.x - this.group.position.x), tiredK = 0.65 + 0.35 * clamp(this.stamina / 40, 0, 1);
    let a = this.adv || 0, cw = null;
    const brk = breakOn();   // R-14: a clinch is being broken (10b_close.js) — both back off, whatever the stick says
    if ((this === P1 || (NET.host && this === P2)) && fight && (this.moveDir || 0) !== 0 && !brk) {   // issue 49: the guest's feet drive P2 as well
      // the player walks: ~1.5 m/s in and out (a step takes you out of his reach), slower punching or tired
      const v = this.moveDir * 1.5 * tiredK * (this.cur ? 0.45 : 1) * (this.blocking ? 0.55 : 1);
      // #83: full speed in GAIT.acc s, a linear ramp (was an ease, advV += (v − advV)·12·dt: 0.25 s to 95 %); turning round brakes at the GAIT.dec rate
      this.advV = ramp(this.advV, v, 1.5 / (v * this.advV < 0 || Math.abs(v) < Math.abs(this.advV) ? GAIT.dec : GAIT.acc) * dt); this.hold = null;
    } else {
      let tgt;
      if (!fight) tgt = 0;
      else if (this === P2 && !NET.host) {   // he keeps his range (a P2P guest's man holds where the guest left him — he was pulled back to 1.13 m): closes if you back off (a little slower than you can retreat), steps off if crowded
        // R-10: AI.open — the man never defends: he stays in his face instead of giving ground (08_ai_flow.js, AI_MEM.oIn)
        const op = AI.open || 0, want = 1.13 - AI.style.adv - (this.cur && !this.release ? 0.08 : 0) + (this.daze > 0.5 ? 0.12 * this.daze : 0) + (AI.backT > G.t ? 0.45 * (1 - op) : 0) - AI_MEM.oIn * op;
        tgt = a + (dist - want);
      } else { if (this.hold == null) this.hold = a; tgt = this.hold + (this.cur && !this.release ? 0.09 : 0); }
      if (G.state === 'kd' && G.kd && G.kd.att === this) tgt = a + (dist - 1.6);   // the referee sends him away while the other man is counted
      cw = celWalk(this, a, fwd); if (cw != null) tgt = cw;   // R-13: the winner walks off the man on the floor (09b_cine.js; was: back to his mark, often onto him)
      if (followOK(this)) tgt = a + Math.max(0, Math.abs(o.headNow.x - this.group.position.x) - 0.62);   // he goes after the falling man
      if (brk) { tgt = breakAdv(this, a); this.hold = null; }
      if (fight && this.daze > 0.5 && this === P1) tgt -= 0.1 * this.daze;
      const vmax = cw != null ? CEL.v : brk ? 1.2 : (this === P2 && !NET.host ? 1.15 : 1.5) * tiredK;
      this.advV += (clamp((tgt - a) * 6, -vmax, vmax) - this.advV) * Math.min(1, dt * 8);
    }
    if (this.knock) { this.advV -= this.knock * 0.9; this.knock = 0; }
    a += this.advV * dt;
    // how far in the two may come together past their marks: 0.1 m vs the AI (it keeps its range anyway); in a P2P bout both are
    // people and one standing still must not freeze the other at ~1.05 m — down to 0.9 m apart, the body spheres below do the rest
    const sumMax = NET.role && o.mark ? Math.abs(o.mark.x - this.mark.x) - 0.9 : 0.1;
    const sum = a + (o.adv || 0); if (sum > sumMax && !(o.rag.on && o.rag.mode === 'ko') && cw == null) { a -= sum - sumMax; this.advV = Math.min(this.advV, 0); }   // can't walk through him
    // bodies never share space: torso, head, knees and elbows of both men as spheres (from the posed skeleton, so the lunge
    // of a punch animation counts); the overlap along the fight line is taken out — half each, all of it if he can't move
    if (!(window.__tw || {}).noSep && !o.ko && !o.gu && o.jp[15].y > 1.2) { const pen = BAG.on ? bagBodyPen(this, fwd) : bodyOverlap(this, o, fwd); if (pen > 0) { const share = o.rag.on || o.slide ? 1 : 0.5; a -= Math.min(0.08, pen * share); this.advV = Math.min(this.advV, 0); } }
    const x = this.mark.x + fwd * a;
    if (!inRing(_v5.set(x, 0, this.group.position.z)) && a < (this.adv || 0)) { a = this.adv || 0; this.advV = 0; }   // backed onto the ropes
    this.adv = clamp(a, -2.4, 1.2);
    this.group.position.x = this.mark.x + fwd * this.adv; this.group.updateMatrixWorld(true);
    // sideways: circling around the other man (the ring frame turns about him)
    let lat = 0;
    if (fight && (this === P1 || (NET.host && this === P2))) lat = (this.moveLat || 0) * 1.15 * tiredK * (this.cur ? 0.4 : 1) * (this.blocking ? 0.55 : 1);
    if (fight && this === P2 && !(NET.host && (this.moveLat || 0) !== 0)) lat = (AI.lat || 0) * tiredK;
    this.latV = ramp(this.latV || 0, lat, 1.15 / (Math.abs(lat) < Math.abs(this.latV || 0) ? GAIT.dec : GAIT.acc) * dt);   // #83: linear, 0.12 s to full (was an ease, ×10·dt)
    if (Math.abs(this.latV) > 0.01 && !circleStep(this, this.latV * dt)) this.latV *= 0.5;
  }
  cancelPunch() { if (!this.cur) return; this.release = true; this.relN = this.cur; this.resolved = true; this.whiff = true; this.cur = null; this.aimW = 0; }
  startPunch(n) {
    this.dmgMul = 1;
    if (this.wA.get(this.act[n]) > 0.01) this.act[n] = this.inst[n][this.act[n] === this.inst[n][0] ? 1 : 0];   // same punch still on: use the other copy
    const P = PUNCH[n], a = this.act[n]; this.tired = this.stamina < P.sta; this.release = false; this.relN = null;
    // power shot: sits down on it — slower, heavier, costs more breath; and the arms get heavy as the tank empties: the more
    // you throw on empty, the slower and softer every punch gets
    this.heavy = !!this.powerNext; this.powerNext = false;
    this.fatK = 0.88 + 0.12 * sstep(0, 55, this.stamina); this.punchK = lerp(REACT.gas, 1, sstep(0, 45, this.stamina)) * (this.heavy ? 1.45 : 1);   // R-10: REACT.gas, the floor on empty (was 0.45)
    // (fatigue was 0.42…1 and daze −30 %: a tired cross took 0.7 s to land; now tiredness mostly costs power and accuracy — punchK, aimJit)
    this.tsBase = this.speed * this.fatK * (this.heavy ? 0.9 : 1) * (P.slow || 1) * (1 - 0.1 * this.daze) * (this.sig && sigOf(n) === this.sig ? 1.08 : 1);
    const wind = (P.impact - P.start) / (PUNCH_T[n] || (P.impact - P.start)); this.tsWind = (1 + (wind - 1) * (this === P1 ? 1 : AI_SNAP)) * (batonArm(this, n) ? BATON.slow : 1);   // R-18: the baton winds up slower
    a.reset(); a.time = P.start; a.setEffectiveTimeScale(this.tsBase * this.tsWind); a.play();
    if (this === P1 && !BAG.on) sfx.whoosh(0.3);   // instant feedback on the press, long before the impact
    if (this.fs) this.fs.thr++;
    // out of gas: the fist travels wide and lands roughly where it was meant to
    const ex = this.tired ? 1 : clamp((25 - this.stamina) / 25, 0, 1) * 0.5;
    this.aimJit = (this.aimJit || new V3()).set((rr() - 0.5) * 0.14, (rr() - 0.5) * 0.12, (rr() - 0.5) * 0.1).multiplyScalar(ex); this.wide = ex;
    this.cur = n; this.release = false; this.resolved = false; this.whiff = false; this.slipped = false; this.punchId++; this.ctPrev=null; this.dodge = null; this.aimArm = P.arm;
    this.bodyShot = (P.type === 'straight' || P.type === 'hook') && this.wantBody; this.wantBody = false;
    if (this.bodyShot) { const kn = this.knuckle(_v1), o = this.other.ribs; this.ribIdx = o[0].w.distanceTo(kn) < o[1].w.distanceTo(kn) ? 0 : 1; }
    this.stamina = Math.max(0, this.stamina - P.sta * (1 - 0.05 * SK(this, 'sta')) * (this.heavy ? 1.7 : 1)); this.staT = G.t + 0.55 + (this.stamina < 10 ? 0.35 : 0);
  }
  startDodge(type) {
    // people only: the AI rolls dice for every punch it sees (DIFFS.dodge), it has no button to mash
    const heat = this === P2 && !NET.role ? 0 : clamp(this.dgHeat - Math.max(0, G.t - this.dgT) * DODGE.cool, 0, DODGE.max), k = Math.max(DODGE.min, 1 - DODGE.fade * heat);
    this.dodge = { type, t: 0, k, end: DODGE.from + (DODGE.to - DODGE.from) * k }; this.dgHeat = heat + 1; this.dgT = G.t;
    this.stamina = Math.max(0, this.stamina - DODGE.sta * (1 + heat)); this.staT = G.t + 0.3;
  }
  knuckle(v) {
    if (this.gear.baton && this.aimArm === BATON.arm) return v.copy(GEAR.batonHit).applyMatrix4(this.bones[`CC_Base_${BATON.arm}_Hand`].matrixWorld);   // R-18: the striking point on the shaft
    return v.setFromMatrixPosition(this.bones[`CC_Base_${this.aimArm}_Mid1`].matrixWorld);
  }
  takeHit(dirWorld, power, name, contact, body, blocked, rx) {
    const g = this.group, hp = contact, P = PUNCH[name], type = P.type, s = this.sp;

    /* A shot that landed on the guard keeps the block reaction from 1.2 verbatim (do not touch it here). */
    if (blocked) {
      this.face.hit(body ? power * 0.4 : power, !body && (type === 'hook' || type === 'upper'), hp);
      const dm = _v1.copy(hp).add(dirWorld); g.worldToLocal(dm); dm.sub(g.worldToLocal(_v2.copy(hp)));
      const cm = g.worldToLocal(contact.clone()), speed = (body ? 0.8 : 1.1) + 1.6 * Math.min(power, 1.3);
      if (!body) {
        const dl = contact.distanceTo(_v3.setFromMatrixPosition(this.bones.CC_Base_L_Hand.matrixWorld)), dr = contact.distanceTo(_v3.setFromMatrixPosition(this.bones.CC_Base_R_Hand.matrixWorld));
        this.rag.blockArm = dl < dr ? 'farmL' : 'farmR';
        this.rag.hit(dm.clone().normalize().multiplyScalar(2.2 + 2.4 * Math.min(power / 0.35, 1.3)), cm, 'block', power / 0.35);
      } else this.rag.hit(dm.clone().normalize().multiplyScalar(speed), cm, 'body', power);
      const k = (0.55 + power) * 0.45, kt = 0.25;
      if (body) { s.sp.v += 1.0 * (0.6 + power); s.hz.v -= 0.15; }
      s.hp.v += (dm.z * 6.0 - dm.y * 5.0) * k; s.hr.v -= dm.x * 6.5 * k; s.hy.v += dm.x * 7.5 * k;
      s.sp.v += (dm.z * 2.4 - dm.y * 1.2) * k * kt; s.sr.v -= dm.x * 2.2 * k * kt; s.hz.v += dm.z * 1.5 * k * kt;
      if (this.cur && !this.resolved) this.cur = null;
      this.stunUntil = G.t + (name === 'jab' ? 0.14 : 0.27) * (1 + this.daze) * (rx?.stunK ?? 1);   // R-10: stunK — a punch thrown on empty staggers less (resolveHit)
      return;
    }

    /* ── clean hit (issue 44): where it landed, how hard, and how many in a row all shape the recoil ── */
    const mult = rx ? rx.mult : 1, heavy = !!(rx && rx.heavy), combo = rx ? rx.combo : 1;
    const rawP = rx ? rx.power : power;
    const eff = power * mult;                             // the series compounds a clean shot
    const light = !body && !heavy && rawP < REACT.light;  // a feeler jab: only a nod + a blink

    // face: a power-scaled pain grimace + blink; the 4th+ of a series unfocuses the gaze and buckles the legs («поплыл»)
    this.face.hit((body ? eff * 0.4 : eff) * (light ? 0.45 : 1), !body && (type === 'hook' || type === 'upper'), hp);
    if (combo >= REACT.dazeAt && (rx?.stunK ?? 1) >= 0.6) {   // R-10: a gassed man's arm punches (stunK) don't buckle the legs, however many
      this.daze = Math.min(1, Math.max(this.daze, 0.5 + 0.08 * (combo - REACT.dazeAt)));
      this.wobble = Math.max(this.wobble, 0.6 + 0.1 * (combo - REACT.dazeAt));
    }

    // the punch direction in this man's own frame: z = away from the opponent (back), x = across, y = up
    const dm = _v1.copy(hp).add(dirWorld); g.worldToLocal(dm); dm.sub(g.worldToLocal(_v2.copy(hp)));
    const cm = g.worldToLocal(contact.clone());
    const k = (0.55 + eff) * 0.45;

    // standing ragdoll: the struck part goes soft, the muscles pull it back (a series leaves them softer for longer)
    if (!light) {
      const speed = (body ? 0.8 : 1.1) + 1.6 * Math.min(eff, 1.3);
      this.rag.hit(dm.clone().normalize().multiplyScalar(speed), cm, body ? 'body' : 'head', eff, rx);
    }

    // pose springs — the head flies in the punch's direction: a straight snaps it back, a hook twists it to the side,
    // an uppercut lifts the chin. Before stage 1.4 these coefficients were the same for every punch (all 1.0).
    const back = type === 'straight' || type === 'over' ? 1 : 0.55;
    const side = type === 'hook' ? 1.5 : 0.55;
    const up   = type === 'upper' ? 1.55 : 1;
    const amp  = light ? 0.32 : 1;                       // a feeler jab only nods
    const dHP = (dm.z * 6.0 * back - dm.y * 5.0 * up) * k * amp;   // head pitch (back / chin up)
    const dHR = (-dm.x * 6.5 + dm.z * 1.0 * (side - 1)) * k * amp; // head roll (side)
    const dHY = ( dm.x * 7.5 * side) * k * amp;                     // head yaw (twist)
    s.hp.v += dHP; s.hr.v += dHR; s.hy.v += dHY;
    // head shots: the trunk catches up a beat later — this delay is what reads as whiplash instead of a rigid shove
    if (!light && !body) this.rxFollow = { t: G.t + REACT.follow, dm: dm.clone(), eff };

    if (body) {
      s.sp.v += 1.0 * (0.6 + eff); s.hz.v -= 0.15;      // fold at the waist, hips tuck
      this.deflateT = G.t + REACT.deflate;              // winded: hands drop, a short hunch, ~0.5 s
      this.foldSide = rx ? (rx.rib | 0) : 0;
      this.foldPt = cm.clone();                         // struck ribs (model space) for the elbow tuck
      if (typeof sfx !== 'undefined' && sfx.exhale) sfx.exhale(eff);   // short forced breath out
    }

    // debug log (issue 44): type, force, series multiplier, head departure angle, trunk shift, step.
    // bodyDeg is THIS hit's trunk kick, not the instantaneous s.sp.v: for a head shot the trunk is kicked by
    // rxFollow ~65 ms later, so reading the spring here would wrongly report 0. wB = 1/ω of the trunk spring (k≈90).
    const wH = 1 / 12.7, wB = 1 / 9.5, kt = 0.25;
    const dSP = body ? 1.0 * (0.6 + eff) : light ? 0 : (dm.z * 2.4 - dm.y * 1.2) * k * kt;
    this.rxLog = {
      kind: name, type, body: !!body, blocked: false, heavy, light, power: +rawP.toFixed(2),
      mult: +mult.toFixed(2), combo, eff: +eff.toFixed(2),
      headDeg: +(Math.hypot(dHP, dHY, dHR) * wH * 57.3).toFixed(1),
      bodyDeg: +(Math.abs(dSP) * wB * 57.3).toFixed(1),
      step: +(this.knock || 0).toFixed(2),
    };
    if (this.cur && !this.resolved && !rx?.keep) this.cur = null;   // R-10: rx.keep — his punch was nearly there, it lands weakened (resolveHit)
    this.stunUntil = G.t + (name === 'jab' ? 0.14 : 0.27) * (1 + this.daze) * (rx?.stunK ?? 1);   // R-10: see the blocked branch
  }

  /* —— per-frame —— */
  animate(dt) {
    let sum = 0;
    for (const n of PN) { let wn = 0; for (const a of this.inst[n]) { let w = this.wA.get(a); const tgt = this.cur === n && this.act[n] === a && !(this.release && this.relN === n) ? 1 : 0;
      w = tgt > w ? Math.min(tgt, w + dt / (this===P1&&synchronousContact(this)&&!this.heavy?.06:.08)) : Math.max(tgt, w - dt / 0.24); this.wA.set(a, w); sum += w; wn += w; } this.w[n] = wn; }
    const k = sum > 1 ? 1 / sum : 1; this.rootZ = 1;
    for (const n of PN) for (const a of this.inst[n]) { const w = this.wA.get(a) * k; a.setEffectiveWeight(w); if (w <= 0 && !(this.cur === n && this.act[n] === a) && a.isRunning()) a.stop(); this.rootZ += w * (PUNCH[n].rootZ - 1); }
    this.act.idle.setEffectiveWeight(Math.max(0.0001, 1 - Math.min(1, sum)));
    this.mixer.update(dt);
  }
  retarget() {
    this.src.updateMatrixWorld(true);
    for (const p of this.pairs) { p.S.getWorldQuaternion(p.tw); p.tw.multiply(p.qsRestInv).multiply(p.R0).multiply(p.qcRest); }
    // The source animation maps Hips to CC_Base_Hip, not to its Pelvis
    // helper. Leaving last frame's procedural yaw on this unmapped bone
    // accumulates over a combo and corkscrews the waistband and thighs.
    const pelvis=this.bones.CC_Base_Pelvis;
    if(pelvis && !this.pairBy.has(pelvis)) pelvis.quaternion.copy(this.bindQ.get(pelvis));
    this.walk(this.boneRoot, this.rootQ0);
    this.hipModel.setFromMatrixPosition(this.srcHip.matrixWorld).multiplyScalar(this.hipRatio); this.hipModel.z = Math.min(this.hipModel.z * this.rootZ, 0.36);
    this.setHip(this.hipModel);
  }
  walk(bone, parentQ, depth = 0) {   // one scratch quaternion per tree depth (siblings are walked one after another)
    const p = this.pairBy.get(bone), wq = _walkQ[depth] || (_walkQ[depth] = new Quat());
    if (p) { wq.copy(p.tw); bone.quaternion.copy(parentQ).invert().multiply(wq); } else wq.copy(parentQ).multiply(bone.quaternion);
    const ch = bone.children; for (let i = 0; i < ch.length; i++) if (ch[i].isBone) this.walk(ch[i], wq, depth + 1);
  }
  /* arm / leg bones by side, looked up once (the per-frame code used to build the bone names every time) */
  limbs() {
    if (this.limbB) return this.limbB; const B = this.bones, o = {};
    for (const S of ['L', 'R']) o[S] = { thigh: B[`CC_Base_${S}_Thigh`], calf: B[`CC_Base_${S}_Calf`], foot: B[`CC_Base_${S}_Foot`], toe: B[`CC_Base_${S}_ToeBase`], upper: B[`CC_Base_${S}_Upperarm`], fore: B[`CC_Base_${S}_Forearm`], hand: B[`CC_Base_${S}_Hand`], mid1: B[`CC_Base_${S}_Mid1`] };
    return this.limbB = o;
  }
  rot(bone, pitch, yaw, roll) { _qb.setFromEuler(_e1.set(pitch, yaw, roll, 'YXZ')); this.mquat(bone, _qa); this.setMQuat(bone, _qb.multiply(_qa)); }
  ik(A, Bn, Cn, t) {   // two-bone IK in model space
    const a = this.mpos(A, _v1), b = this.mpos(Bn, _v2), c = this.mpos(Cn, _v3);
    const lab = a.distanceTo(b), lcb = b.distanceTo(c), lat = clamp(a.distanceTo(t), 0.05, lab + lcb - 0.004);
    const ac = _v4.subVectors(c, a).normalize(), ab = _v5.subVectors(b, a).normalize(), at = _v6.subVectors(t, a).normalize();
    const ac_ab_0 = acosc(ac.dot(ab)), ba_bc_0 = acosc(_j1.subVectors(a, b).normalize().dot(_j2.subVectors(c, b).normalize())), ac_at_0 = acosc(ac.dot(at));
    const ac_ab_1 = acosc((lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat)), ba_bc_1 = acosc((lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb));
    const ax0 = _j1.crossVectors(ac, ab); if (ax0.lengthSq() < 1e-8) ax0.set(1, 0, 0); ax0.normalize();
    const r0 = _qb.setFromAxisAngle(ax0, ac_ab_1 - ac_ab_0), r1 = _qc.setFromAxisAngle(ax0, ba_bc_1 - ba_bc_0);
    const ax1 = _j2.crossVectors(ac, at), r2 = _ik1.identity(); if (ax1.lengthSq() > 1e-10) r2.setFromAxisAngle(ax1.normalize(), ac_at_0);
    const Ag = this.mquat(A, _ik2), Bg = this.mquat(Bn, _ik3);
    const base = r2.multiply(r0);            // bend in the limb's own plane, then swing the whole limb onto the target
    this.setMQuat(A, Ag.premultiply(base));
    this.setMQuat(Bn, Bg.premultiply(r1).premultiply(base));
  }
  /* Two-bone IK with an elbow pole (the high guard, issue 41). ik() takes its bend plane from the arm's current
     pose: lifting the hands just makes that plane steeper, so the elbows flare out to the sides. Here the elbow is
     put at the point of the usual two-bone circle nearest to `pole` (model space, near the ribs), which tucks it in
     and leaves the forearm vertical under the glove. All scratch is local to this method. */
  ikPole(A, Bn, Cn, t, pole) {
    const a = this.mpos(A, _bkA), b = this.mpos(Bn, _bkB), c = this.mpos(Cn, _bkC);
    const lab = a.distanceTo(b), lcb = b.distanceTo(c);
    const dir = _bkD.subVectors(t, a), lat = clamp(dir.length(), 0.05, lab + lcb - 0.004);
    dir.normalize();
    const tEff = _bkE.copy(a).addScaledVector(dir, lat);       // the hand can only reach the clamped distance
    const d = (lab * lab - lcb * lcb + lat * lat) / (2 * lat), h = Math.sqrt(Math.max(0, lab * lab - d * d));
    const ap = _bkF.subVectors(pole, a); ap.addScaledVector(dir, -ap.dot(dir));
    if (ap.lengthSq() < 1e-8) ap.set(0, -1, 0).addScaledVector(dir, dir.y);
    ap.normalize();
    const elbow = _bkG.copy(a).addScaledVector(dir, d).addScaledVector(ap, h);
    const u0 = _bkB.subVectors(b, a).normalize(), u1 = _bkF.subVectors(elbow, a).normalize();
    const qA = _bkQ1.setFromUnitVectors(u0, u1);
    this.setMQuat(A, this.mquat(A, _bkQ2).premultiply(qA));
    const c1 = _bkD.subVectors(c, a).applyQuaternion(qA).add(a);   // the hand rode along with the upper arm
    const v0 = _bkB.subVectors(c1, elbow).normalize(), v1 = _bkF.subVectors(tEff, elbow).normalize();
    const qB = _bkQ1.setFromUnitVectors(v0, v1);
    this.setMQuat(Bn, this.mquat(Bn, _bkQ2).premultiply(qB));
  }
  /* The idle clip keeps the wrist bent, so once ikPole() stands the forearm up the curled fist just folds back onto the
     forehead — "grabbing the head". Straighten it: rotate CC_Base_{S}_Hand so the fingers run on along the forearm
     (elbow→wrist, knuckles up-forward) and the palm looks back at the face. The rotation comes from bone DIRECTIONS
     measured in model space — finger = Mid1−Hand, thumb side = Index1−Pinky1, palm = their cross product with a
     per-hand sign fixed once in the bind pose — never from the bone's local axes. Blended in by the guard weight. */
  guardHand(S, H, Fn, hc, w) {
    const B = this.bones, M = B[`CC_Base_${S}_Mid1`], I = B[`CC_Base_${S}_Index1`], Pk = B[`CC_Base_${S}_Pinky1`];
    const BT = window.__blkTune || {};
    const Hp = this.mpos(H, _ghHp), Ep = this.mpos(Fn, _ghEp);
    this.mpos(M, _ghM); this.mpos(I, _ghI); this.mpos(Pk, _ghPk);
    // current frame: finger axis Y, palm-outward normal Z, and X = Y × Z to keep the basis right-handed
    const Y = _ghY.subVectors(_ghM, Hp).normalize();                              // where the fingers point now
    const T = _ghT.subVectors(_ghI, _ghPk); T.addScaledVector(Y, -T.dot(Y)).normalize();   // thumb side, ⊥ to the fingers
    const Z = _ghZ.crossVectors(Y, T).multiplyScalar(this.palmSign[S]);          // palm outward normal
    const X = _ghX.crossVectors(Y, Z);
    // target frame: fingers run on along the forearm, the palm looks back toward the face (slightly toward the centre line)
    const Yt = _ghYt.subVectors(Hp, Ep).normalize();                             // elbow → wrist
    _ghTo.subVectors(hc, Hp); _ghTo.x *= BT.palmIn ?? BLK.palmIn;               // toward the head centre, only a little inward
    const Zt = _ghZt.copy(_ghTo).addScaledVector(Yt, -_ghTo.dot(Yt));           // ⊥ to the finger axis
    if (Zt.lengthSq() < 1e-8) { Zt.set(0, 0, -1); Zt.addScaledVector(Yt, -Zt.dot(Yt)); }
    Zt.normalize();
    const Xt = _ghXt.crossVectors(Yt, Zt);
    // one delta rotation from the measured frame to the target frame, applied to the hand bone's model quaternion
    _ghMc.makeBasis(X, Y, Z).transpose(); _ghMt.makeBasis(Xt, Yt, Zt);
    _ghQd.setFromRotationMatrix(_ghMt.multiply(_ghMc));
    const qc = this.mquat(H, _ghQc); _ghQn.copy(_ghQd).multiply(qc);
    qc.slerp(_ghQn, w); this.setMQuat(H, qc);
    // (the fingers: a full fist is folded on every frame by fistPose, 05b_motion.js — #87, replaces BLK.clench 0.78 rad)
  }
  tick(dt) {
    // the trunk catches the head's impulse ~65 ms later (issue 44): a whiplash, not a rigid shove. Timed on G.t
    // so hitstop freezes the delay too and the debug ticker steps it deterministically.
    if (this.rxFollow && G.t >= this.rxFollow.t) {
      const q = this.rxFollow, dm = q.dm, k = (0.55 + q.eff) * 0.45, kt = 0.25, s = this.sp;
      this.rxFollow = null;
      s.sp.v += (dm.z * 2.4 - dm.y * 1.2) * k * kt; s.sr.v -= dm.x * 2.2 * k * kt; s.hz.v += dm.z * 1.5 * k * kt;
    }
    if (G.t > this.staT) this.stamina = Math.min(100, this.stamina + 26 * dt * (1 + 0.08 * SK(this, 'sta')) * injSta(this));   // issue 88: a bleeding / broken nose, bruised ribs (INJ)
    // holding the guard costs a little breath; keep the regen paused while it is up so the drain is net (issue 41)
    if (G.state === 'fight' && this.blockW > 0.55 && !this.cur && !(this.guardDown > G.t)) {
      this.stamina = Math.max(0, this.stamina - BLK.holdDrain * dt);
      if (this.staT < G.t + 0.1) this.staT = G.t + 0.1;
    }
    if (this.cur) {
      const P = PUNCH[this.cur], t = this.act[this.cur].time, sc = (this.tsBase || 1) * (t < P.impact ? (this.tsWind || 1) : FOLLOW_K); this.act[this.cur].setEffectiveTimeScale(sc); this.aImpactIn = (P.impact - t) / Math.max(0.3, sc);
      // the punch lands when the knuckles actually touch the face (or ribs); if they never do, it is decided at the end of the window
      if (!synchronousContact(this) && !this.resolved && t >= P.impact - 0.14) { noteSlip(this, this.cur); const c = contactTest(this, this.other); if (c || t >= P.impact + 0.06) { this.resolved = true;
        // no touch by the end of the swing: a graze if the knuckles were within a few cm, otherwise it is thin air
        // (R-25: a P2P guest only predicts the swing of his own man — whether it landed is the host's call, here it just times the recovery)
        if (NET.guest) this.whiff = !(c || (this.other.ko || grazes(this, this.cur)) && !this.slipped);
        else if (BAG.on) { if (c || bagMiss(this) < 0.14) resolveHit(this, this.cur, c); else whiffPunch(this); }
        else landPunch(this, this.cur, c); } }
      if (this.cur && this.resolved) { if (!this.release && t >= P.impact + (this.whiff ? (synchronousContact(this)?.20:.30) : .13)) { this.release = true; this.relN = this.cur; } if (this.release && this.relN === this.cur && t >= P.impact + (this.whiff ? (synchronousContact(this)?.37:.52) : .24)) this.cur = null; }
    }
    if (this.daze > 0) { this.daze = Math.max(this.hp < 25 ? 0.5 : 0, this.daze - dt * 0.1);
    }
    let aim = 0; if (this.cur) { const P = PUNCH[this.cur], t = this.act[this.cur].time; if (t > P.impact - 0.16 && t < P.impact + 0.06) aim = 1; }
    this.aimW += (aim - this.aimW) * Math.min(1, dt * (aim ? 22 : 12));
  }
  pose(dt) {
    let duck = 0, lean = 0, slip = 0;
    if (this.dodge) { const d = this.dodge; d.t += dt; const a = d.k * sstep(0, 0.09, d.t) * (1 - sstep(0.36, 0.6, d.t)); if (d.type === 'duck') duck = a; else if (d.type === 'lean') lean = a; else slip = a * (d.type === 'slipL' ? 1 : -1); if (d.t > 0.6) this.dodge = null; }
    // guard state (issue 41): a break locks it out for BLK.downT; the hands are flung apart for the first BLK.flyT of that.
    // The button may still be held — the target is 0 until the lockout ends, then the guard rises again on its own.
    const broken = (this.guardDown || 0) > G.t, bt = G.t - (this.brkT0 ?? -9);
    const fly = broken ? sstep(0, 0.06, bt) * (1 - sstep(BLK.flyT - 0.14, BLK.flyT, bt)) : 0;
    const rc = clamp(this.sp.bk.x, 0, BLK.recoilMax);   // how far the last shot drove the gloves back
    const sag = blkSag(this), sagDrop = Math.min(1, sag * 1.9);   // the gloves are down at the chin by ~10 % stamina
    const shell = this.shellT > G.t;
    // a body shot leaves him winded for ~0.5 s: a quick 60 ms attack, then a linear fade (issue 44)
    const dT = this.deflateT || 0;
    const defl = clamp(Math.min((G.t - (dT - REACT.deflate)) / 0.06, (dT - G.t) / REACT.deflate), 0, 1);
    const guardTgt = (this.blocking || shell) && !this.cur && !broken ? 1 : 0;
    this.blockW += (guardTgt - this.blockW) * Math.min(1, dt * BLK.onRate);
    const guardW = Math.max(this.blockW, fly);   // the hands still get posed while they are being flung apart
    const BT = window.__blkTune || {};
    // in the guard the head/neck nod back up: the idle clip plus the hunched trunk used to leave the eyes ~23° down,
    // buried behind the gloves — halve that so the fighter looks at the opponent over the fists (issue 41 review)
    const chin = BLK.chinLift * (BT.chin ?? 1) * this.blockW;
    // "his legs went": rubber legs — the knees dip and give, the hips swim sideways (cerebellar ataxia after a hard shot)
    if (this.wobble > 0) this.wobble = Math.max(0, this.wobble - dt);
    const wb = sstep(0, 0.6, this.wobble), dip = wb * (0.55 + 0.45 * Math.sin(G.t * 6.3 + this.ph)) * (0.7 + 0.3 * Math.sin(G.t * 2.9));
    const dz = Math.max(this.daze, wb), tt = G.t, sw = dz * Math.sin(tt * 1.9 + this.ph) + 1.8 * wb * Math.sin(tt * 2.6 + this.ph), sw2 = dz * Math.sin(tt * 1.3 + this.ph * 2);
    duck = Math.max(duck, 0.42 * dip, this.wind > G.t ? 0.55 : 0, this.liver ? 0.4 : 0, shell ? 0.32 : 0, 0.16 * defl);   // covering up: chin down, elbows in, hunched behind the gloves; a body shot folds him at the waist
    // #87 (05b_motion.js): the punch's drive from the legs, the stance rhythm
    const FP = formPunch(this, _fmP), RY = formRhythm(this, dz, _fmR); this.heelUp = FP.heel;
    const s = this.sp; let live = duck + lean + Math.abs(slip) + guardW + dz + FP.any + Math.abs(RY.y) + Math.abs(RY.z);   // s.bk (the recoil) also feeds live below
    for (const k in s) { const q = s[k]; if (dt > 0) q.step(dt); live += Math.abs(q.x) + Math.abs(q.v) * 0.01; }
    const B = this.bones;
    if (live > 1e-4) {
      const fL = B.CC_Base_L_Foot, fR = B.CC_Base_R_Foot;
      const tL = this.mpos(fL, _po1), tR = this.mpos(fR, _po2), qL = this.mquat(fL, _poq1), qR = this.mquat(fR, _poq2);
      // R-12: out of a dodge the hips sit down at most STANCE.restDrop (guard + shell + daze + rubber legs used to stack to ~0.2 m)
      const drop = -0.26 * duck - 0.04 * lean - (0.05 + FORM.slipDrop) * Math.abs(slip) - 0.06 * this.blockW - 0.07 * dz + 0.015 * sw2 + RY.y + FP.load + clamp(s.land.x,-0.016,0.004);
      _v1.copy(this.hipModel); _v1.y = formHipY(this, _v1.y, FP, dt);
      this.setHip(_v1.add(_v2.set(0.09 * slip + 0.03 * sw, this.dodge ? drop : Math.max(drop, -STANCE.restDrop), -0.11 * duck - 0.13 * lean + clamp(s.hz.x, -0.12, 0.12) + RY.z + FP.fwd)));
      // #87: the hips turn into a punch (the legs follow by IK below, the feet stay planted)
      if (B.CC_Base_Pelvis && FP.yaw) this.rot(B.CC_Base_Pelvis, 0, 0.45 * FP.yaw, 0);
      // a shot on the guard rocks the trunk back behind the gloves (the recoil spring), on top of the standing reactions
      this.rot(B.CC_Base_Waist, 0.22 * duck - 0.20 * lean + 0.06 * this.blockW + 0.4 * s.sp.x + 0.07 * sw2 - 0.5 * rc + FORM.slipBend * Math.abs(slip) + 0.6 * FP.pitch, 0.55 * FP.yaw + RY.yaw + clamp(s.counter.x,-0.038,0.038), 0.4 * s.sr.x - 0.2 * slip - 0.12 * sw);
      this.rot(B.CC_Base_Spine01, 0.16 * duck - 0.18 * lean + 0.08 * this.blockW - 0.7 * rc + 0.4 * FP.pitch, 0.45 * FP.yaw, -0.14 * slip);
      // issue 90: no nose-dive into a punch — the waist takes back the chest's pitch above FORM.pitchMax
      if (FORM.on && FP.any > 0.01) { const ex = chestPitch(this) - FORM.pitchMax; if (ex > 0) this.rot(B.CC_Base_Waist, -ex * Math.min(1, FP.any), 0, 0); }
      this.rot(B.CC_Base_Spine02, 0.10 * duck - 0.14 * lean + 0.6 * s.sp.x - 0.9 * rc, 0, 0.6 * s.sr.x - 0.1 * slip - 0.06 * sw);
      this.rot(B.CC_Base_NeckTwist01, -0.25 * duck + 0.2 * lean + 0.45 * s.hp.x - 0.3 * rc - 0.6 * chin, 0.4 * s.hy.x - RY.yaw*0.42 - s.counter.x*0.5, 0.45 * s.hr.x);
      // shaking it off: a hard one landed, half a second later the head shakes (5–6 Hz, three swings) — "I'm fine"
      const sk = G.t - (this.shakeT ?? -9), shake = sk > 0.35 && sk < 1.0 ? 0.16 * Math.sin((sk - 0.35) * 34) * (1 - (sk - 0.35) / 0.65) : 0;
      // the chin tucks a little in the high guard and nods back on the recoil — with the guard lift above, the eyes stay on the opponent
      this.rot(this.head, s.hp.x + 0.12 * dz + 0.03 * this.blockW - 0.6 * rc - 0.4 * chin + (FORM.on ? FORM.chin * (1 - Math.min(1, FP.any)) * (1 - this.blockW) * (1 - Math.min(1, dz)) : 0), s.hy.x + shake, s.hr.x + 0.15 * sw);
      // Breathing is staggered across shoulders and guard; never move the
      // punching hand at contact or shift the planted feet.
      for (const side of ['L','R']) {
        const shoulder=B['CC_Base_'+side+'_Clavicle'];
        const direction=side==='L'?1:-1;
        if(shoulder) this.rot(shoulder,0,0,direction*(RY.breath+FP.coil*direction));
      }
      // shoulders come up round the tucked chin — a symmetric, mirrored lift of the shoulder girdle
      if (this.blockW > 0.02) for (const S of ['L', 'R']) {
        const cl = B[`CC_Base_${S}_Clavicle`]; if (cl) this.rot(cl, 0, 0, (S === 'L' ? 1 : -1) * 0.055 * this.blockW);
      }
      this.cc.updateMatrixWorld(true);
      this.ik(B.CC_Base_L_Thigh, B.CC_Base_L_Calf, fL, tL); this.setMQuat(fL, qL);
      this.ik(B.CC_Base_R_Thigh, B.CC_Base_R_Calf, fR, tR); this.setMQuat(fR, qR);
    }
    /* High guard (issue 41): symmetric gloves at the temples at eye height, a little in front of the face; the nearly
       vertical forearms cover it with the elbows tucked onto the ribs. It used to cross both gloves low over the mouth
       (±0.065, −0.075 from the head bone) with the elbows flared out. The target is still built off the head bone, so a
       duck / slip / step carries the guard with it. */
    const tiredSag = Math.min(1, clamp((35 - this.stamina) / 35, 0, 1) * (this.cur ? 0 : 1) + 0.7 * defl);   // winded by a body shot: the hands come down as if the tank were empty
    const stareDown = G.state === 'intro' ? G.stare || 0 : 0;   // the stare-down: the hands drop from the face (09b_cine.js)
    const gx = BT.x ?? BLK.guardX, gy = BT.y ?? BLK.guardY, gz = BT.z ?? BLK.guardZ;
    for (const S of ['L', 'R']) {
      if (this.aimW > 0.05 && this.aimArm === S) continue;
      // #87 stance guard (FORM.lead / rear): on whenever no block is held; an arm lets go of it while its punch clip plays
      const stW = FORM.on ? (1 - Math.min(1, FP[S])) * (1 - stareDown) * (1 - 0.5 * tiredSag) : 0;
      if (!(guardW > 0.02 || stW > 0.02 || dz > 0.02 || tiredSag > 0.02 || stareDown > 0.02)) continue;
      const side = S === 'L' ? 1 : -1;
      const H = B[`CC_Base_${S}_Hand`], hand = this.mpos(H, _po3), hc = this.group.worldToLocal(this.head.getWorldPosition(_v3));   // the guard follows the head where it is now (ducked / slipped), not where it stands upright
      const g = _v4.set(side * gx, gy, gz).add(hc);
      g.y -= 0.115 * sagDrop;                       // an empty tank: the gloves slide down from the eyes to the chin
      g.y -= 0.06 * defl;                          // a body shot drops them another 6 cm even with a full guard up
      g.z -= 0.35 * rc; g.y -= 0.65 * rc;          // a shot drives them 4…10 cm back / down onto the face, on a spring
      g.x += side * 0.27 * fly; g.y -= 0.17 * fly; g.z -= 0.05 * fly;   // broken: flung out to the sides
      const W = Math.max(guardW, stW);
      if (stW > guardW) g.lerp(_fmS.fromArray(S === 'L' ? FORM.lead : FORM.rear).add(hc), 1 - guardW / W);   // the stance guard under the block (the block alone at guardW = 1)
      if(stW>0) {
        const drift=stW*(1-this.blockW);
        g.y+=drift*(RY.breath*0.48+side*RY.yaw*.078);
        g.z+=drift*side*RY.survey;
      }
      hand.lerp(g, W).add(_v5.set(0, (-0.2 * dz - 0.11 * tiredSag - 0.34 * stareDown) * (1 - guardW), 0.03 * dz - 0.03 * tiredSag - 0.06 * stareDown));   // dazed or out of breath: the hands come down
      const A = B[`CC_Base_${S}_Upperarm`], Fn = B[`CC_Base_${S}_Forearm`];
      // elbow hint: down at the ribs, a little in and forward of the shoulder; the forearm ends up vertical
      this.mpos(A, _bkP); _bkP.x -= side * (BT.in ?? BLK.poleIn); _bkP.y -= (BT.down ?? BLK.poleDown); _bkP.z += (BT.fwd ?? BLK.poleFwd);
      this.ikPole(A, Fn, H, hand, _bkP);
      // the fist is a straight continuation of the forearm, palm to the face (not folded back onto the hair):
      // ikPole only moved the arm, so refresh the matrices before measuring the hand bone's directions
      this.cc.updateMatrixWorld(true);
      this.guardHand(S, H, Fn, hc, W);
    }
    /* A clean body shot tucks the near elbow onto the struck ribs for ~0.5 s (issue 44). The hand is pulled toward
       the contact point in the man's own frame, with the elbow hinted down/in so it folds rather than reaching. */
    if (defl > 0.02 && !this.cur && this.foldPt) {
      const S = this.foldSide === 0 ? 'L' : 'R', side = S === 'L' ? 1 : -1;
      const H = B[`CC_Base_${S}_Hand`], hand = this.mpos(H, _po3);
      const tgt = _v4.copy(this.foldPt).add(_v5.set(side * 0.10, -0.06, 0.10));
      hand.lerp(tgt, 0.6 * defl);
      const A = B[`CC_Base_${S}_Upperarm`], Fn = B[`CC_Base_${S}_Forearm`];
      this.mpos(A, _bkP); _bkP.x -= side * 0.12; _bkP.y -= 0.24; _bkP.z += 0.10;
      this.ikPole(A, Fn, H, hand, _bkP);
      this.cc.updateMatrixWorld(true);
    }
    if (this.aimW > 0.02 && this.aimTarget) {
      const S = this.aimArm, H = B[`CC_Base_${S}_Hand`], hand = this.mpos(H, _po3), kn = this.mpos(B[`CC_Base_${S}_Mid1`], _po4);
      const d = this.group.worldToLocal(_v1.copy(this.aimTarget)).sub(kn).clampLength(0, this.bodyShot ? 0.5 : PUNCH[this.cur] && PUNCH[this.cur].type === 'upper' ? FORM.aimUp : 0.42).multiplyScalar(this.aimW);
      this.ik(B[`CC_Base_${S}_Upperarm`], B[`CC_Base_${S}_Forearm`], H, hand.add(d));
    }
    this.cc.updateMatrixWorld(true);
    // a gesture: the glove goes to the face — wiping the blood from the nose, pushing it out of the eye from a cut on the brow
    if (this.gest && !this.cur) {
      const g = this.gest; g.t += dt; const u = g.t / g.T; if (u >= 1) this.gest = null; else {
        const wgt = Math.pow(Math.sin(Math.PI * u), 0.6), S = g.S, H = B[`CC_Base_${S}_Hand`], hand = this.mpos(H, _po3);
        const p = _v1.copy(g.pt).add(_v2.set((S === 'L' ? 1 : -1) * 0.035 * Math.sin(u * Math.PI * 4), 0, 0)).applyMatrix4(this.headFrame);
        const fw = _v2.set(0, 0, 1).transformDirection(this.headFrame); p.addScaledVector(fw, 0.07).add(_v3.set(0, -0.05, 0));
        this.ik(B[`CC_Base_${S}_Upperarm`], B[`CC_Base_${S}_Forearm`], H, hand.lerp(this.group.worldToLocal(p), wgt));
        this.cc.updateMatrixWorld(true);
      }
    } else if (this.cur) this.gest = null;
    this.plantFeet(dt);
  }
  /* feet stay on the canvas while the body travels: the drawn foot lags the moving body until it is ~9 cm behind, then steps
     (lift ~6 cm, 0.18 s) to catch up, so walking in and out is a boxer's shuffle, not a skate.
     R-12: where a foot may land is the animation's foot clamped into the stance box measured from the other foot (STANCE:
     0.55–0.80 m along the fight line, 0.25–0.40 m across it, ≤ 0.84 m apart) — a lunge or a step-in no longer leaves the rear
     foot pinned 1.1–1.3 m behind (the splits): the rear foot steps up behind the front one instead (step-drag). The foot that
     is further off its spot steps first; the other may follow as the first comes down (or at once, if it is far off), so a
     man walking at full speed keeps his feet under him instead of dragging a stretched leg over the canvas.
     #83: (1) a planted foot is held by the ball (ToeBase), not the ankle, and keeps the heading it came down with on the canvas
     (it turns with the ring when the men circle): the ankle hangs off the pinned ball as the animation has the foot, so a heel
     coming up or a pivot turns about the ball (the ankle was pinned and the foot kept its animated heading: the ball slid 2.2 cm
     on average, up to 8 cm, over a stance — docs/audit/scenarios/walk.js). (2) While he travels, the feet step on a cycle
     from his speed (GAIT: stride × cadence = speed): forward the front foot goes first, back the rear one, sideways the one on
     that side, the other half a cycle later, each landing ahead so it is under him in the middle of its stance. (3) When he
     stops, a foot off its spot by more than GAIT.settle steps into the stance. */
  plantFeet(dt) {
    // (R-12: a frame of hit-stop or pause, dt = 0, no longer lets go of the planted feet — every landed punch used to drop both
    // to the animation's stance for a frame and pin them there, the lunge included)
    if ((window.__tw || {}).noPlant || !this.ftOff || this.rag.on || this.gu || this.ko || this.slide || dt < 0 || G.state === 'menu' || G.state === 'replay' || (BAG.on && this === P2)) { const F0 = this.ftOff; if (F0) { F0.L = F0.R = F0.sL = F0.sR = F0.bL = F0.bR = F0.rp = F0.gp = null; } else this.ftOff = { L: null, R: null, sL: null, sR: null }; return; }
    const cel = G.cel && G.cel.W === this && G.cel.walking;   // R-13: the winner backs off in a few long steps, not the fight shuffle
    const F = this.ftOff, LB = this.limbs();
    // scratch only: this runs for four feet every frame (a step itself still allocates its start point)
    const X = this._pf || (this._pf = { W: [new V3(), new V3()], N: [new V3(), new V3()], D: [new V3(), new V3()], B: [new V3(), new V3()], ax: new V3(), lat: new V3(), o: new V3(), q: new Quat(), up: new V3(0, 1, 0) });
    const W = X.W, N = X.N, D = X.D, Bw = X.B, K = ['L', 'R'], SK = ['sL', 'sR'], BK = ['bL', 'bR'], YK = ['yL', 'yR'];
    let fresh = false;
    for (let i = 0; i < 2; i++) {
      this.group.localToWorld(this.mpos(LB[K[i]].foot, W[i])); ringPt(W[i], N[i]);   // where the animation puts the foot, in the ring frame
      Bw[i].setFromMatrixPosition(LB[K[i]].toe.matrixWorld);   // …and the ball of that foot (world)
      if (!F[K[i]]) { F[K[i]] = N[i].clone(); F[BK[i]] = null; fresh = true; }
    }
    // #83: his speed over the canvas (ring frame: circling turns the ring under him), from the root, smoothed over ~3 frames
    const gp = this.group.position, rp = ringPt(gp, _pf2), v = F.v || (F.v = new V3());
    if (!F.rp) { F.rp = rp.clone(); v.set(0, 0, 0); }
    else if (dt > 0) { const d = _pf1.subVectors(rp, F.rp); d.y = 0; if (d.lengthSq() < 0.04) v.lerp(d.multiplyScalar(1 / dt), Math.min(1, dt * 20)); F.rp.copy(rp); }
    if (fresh) return;
    // the fight line (to the other man) and the line across it, in the ring frame (the ring turns when the men circle)
    const fwd = Math.sign(this.other.group.position.x - gp.x) || 1;
    const ax = ringPt(_pf1.set(gp.x + fwd, gp.y, gp.z), X.ax).sub(ringPt(gp, _pf2)); ax.y = 0; ax.normalize();
    const lat = X.lat.set(-ax.z, 0, ax.x);
    // which foot leads and to which side the rear one sits: from the animation, with some hysteresis
    const dl = _pf1.subVectors(N[0], N[1]), al = dl.dot(ax);
    if (F.lead == null || Math.abs(al) > 0.1) F.lead = al >= 0 ? 0 : 1;
    const dw = dl.dot(lat) * (F.lead ? -1 : 1); if (F.latS == null || Math.abs(dw) > 0.08) F.latS = dw >= 0 ? 1 : -1;
    // #83 the walking cycle (GAIT): on while he travels; `go` = the foot it sends off this frame
    const sp = Math.hypot(v.x, v.z), walk = !cel && sp > (F.gp != null ? GAIT.off : GAIT.on);
    let go = -1, Ts = 0, ant = 0; const bx = X.bx || (X.bx = {}); Object.assign(bx, STANCE);
    if (walk) {
      const va = Math.abs(v.dot(ax)) / sp, vl = Math.abs(v.dot(lat)) / sp;
      // the stride, ≤ what the stretched stance box lets one cycle move the pair (else a shorter stride, quicker steps)
      const S = Math.min(GAIT.sMax, GAIT.s0 + GAIT.sK * sp, (STANCE.lenMax + GAIT.up - GAIT.lenLo - GAIT.room) / Math.max(va, 1e-3), (STANCE.widMax + GAIT.up - GAIT.widLo - GAIT.room) / Math.max(vl, 1e-3)), T = S / sp;
      Ts = clamp(GAIT.ts * T, GAIT.tsMin, GAIT.tsMax); ant = Math.max(0, (T - Ts) / 2);
      // first: along the line the front foot going forward, the rear one going back; across it the foot on that side
      const first = va >= vl ? (v.dot(ax) > 0 ? F.lead : 1 - F.lead) : ((F.L.x - F.R.x) * lat.x + (F.L.z - F.R.z) * lat.z) * v.dot(lat) >= 0 ? 0 : 1;
      if (F.gp == null) { F.gp = 0; go = F.first = first; }
      else { const g0 = F.gp; F.gp += dt / T; if (F.gp >= 1) { F.gp -= 1; go = F.first = first; } else if (g0 < GAIT.lag && F.gp >= GAIT.lag) go = 1 - F.first; }
      F.setT = GAIT.settleT;
      // the stance box stretches by the stride: the first foot steps out past its usual limit, the other closes up nearer than
      // usual (a cycle moves the pair by a stride; inside 0.55–0.80 / 0.25–0.40 m it could only move 0.25 / 0.15 m)
      // (the nearer limit gives first, the far one ≤ GAIT.up: R-12's 0.85 m p95 between the feet still holds)
      const ea = Math.max(0, S * va + GAIT.room - (STANCE.lenMax - STANCE.lenMin)), el = Math.max(0, S * vl + GAIT.room - (STANCE.widMax - STANCE.widMin));
      bx.lenMin = Math.max(GAIT.lenLo, STANCE.lenMin - ea); bx.lenMax = STANCE.lenMax + ea - (STANCE.lenMin - bx.lenMin);
      bx.widMin = Math.max(GAIT.widLo, STANCE.widMin - el); bx.widMax = STANCE.widMax + el - (STANCE.widMin - bx.widMin);
      bx.gapMax = STANCE.gapMax + Math.max(bx.lenMax - STANCE.lenMax, bx.widMax - STANCE.widMax);
    } else { F.gp = null; F.setT = Math.max(0, (F.setT || 0) - dt); }
    // where each foot should stand: its own spot, kept inside the stance box measured from the other foot. One way only: a foot
    // in the air (the earlier one, if both are) measures from where the other stands; the other one from where the first lands
    // (measured both ways, from each other's landing spot, the two targets pushed each other back and forth 10+ cm a frame)
    const p = F.sL && (!F.sR || F.sL.t >= F.sR.t) ? 0 : F.sR ? 1 : -1;
    for (const i of p === 1 ? [1, 0] : [0, 1]) {
      const A = p >= 0 && i !== p ? D[p] : F[K[1 - i]];
      if (cel) { D[i].copy(N[i]); continue; }
      const sg = F.lead === i ? 1 : -1, rel = _pf1.subVectors(N[i], A), sti = F[SK[i]];
      if (sti && sti.ant) rel.addScaledVector(v, sti.ant);   // #83: a walking step lands ahead of the spot (GAIT)
      let a = clamp(sg * rel.dot(ax), bx.lenMin, bx.lenMax), b = clamp(sg * F.latS * rel.dot(lat), bx.widMin, bx.widMax);
      const gm = bx.gapMax * bx.gapMax; if (a * a + b * b > gm) { a = Math.max(bx.lenMin, Math.sqrt(Math.max(0, gm - b * b))); if (a * a + b * b > gm) b = Math.sqrt(Math.max(0, gm - a * a)); }
      D[i].copy(A).addScaledVector(ax, sg * a).addScaledVector(lat, sg * F.latS * b); D[i].y = N[i].y;
    }
    // which foot steps: the cycle's; else the one further off its spot first, the second as the first comes down, or at once if far
    // off (walking: only that — the cycle moves the feet; just stopped: a few cm off is enough to step into the stance)
    const reach = cel ? CEL.reach : walk ? STANCE.urgent : F.setT > 0 ? GAIT.settle : this === P1 && (this.moveDir || this.moveLat) ? 0.07 : 0.09;
    const ry = ARENA.rotation.y, yaw = i => F[YK[i]] == null ? 0 : Math.atan2(Math.sin(ry - F[YK[i]]), Math.cos(ry - F[YK[i]]));   // how far the ring turned the planted foot
    const dr0 = F[SK[0]] ? -1 : Math.hypot(D[0].x - F.L.x, D[0].z - F.L.z), dr1 = F[SK[1]] ? -1 : Math.hypot(D[1].x - F.R.x, D[1].z - F.R.z);
    for (const i of dr0 >= dr1 ? [0, 1] : [1, 0]) {
      const dr = i ? dr1 : dr0, so = F[SK[1 - i]]; if (dr < 0) continue;
      if (i === go || ((dr > reach || (!cel && Math.abs(yaw(i)) > GAIT.yawMax)) && (cel ? !so : (!so || so.t >= STANCE.overlap || dr > STANCE.urgent))))
        F[SK[i]] = { t: 0, from: F[K[i]].clone(), T: cel ? CEL.step : walk ? Ts : STANCE.step, ant: walk ? ant : 0, d0: yaw(i) };
    }
    for (let i = 0; i < 2; i++) {
      const S = K[i], sK = SK[i], L = LB[S], foot = L.foot, st = F[sK];
      const pinned = _v4; let dY = 0, hl = false;   // the ankle's target (world) and how far the foot is turned off its animated heading (about y); hl: #87 heel lift
      if (st) {   // stepping: the foot travels from where it stood to where it should stand, lifting off the canvas on the way
        // R-12: the foot comes off the canvas first and only then travels (it used to skate the first few cm at floor height)
        st.t += dt / st.T;
        const phase=Math.min(1,st.t), k=sstep(STANCE.liftT,GAIT.land,phase);
        // Keep a 55 mm base arc for toe clearance even on short lateral pivots.
        if(st.arc==null) st.arc=clamp(st.from.distanceTo(D[i])*0.065+0.048,0.055,0.074);
        const arc=phase+.012*Math.sin(Math.PI*phase);
        const lift=st.arc*Math.pow(Math.max(0,Math.sin(Math.PI*arc)),.56);
        // #83: the spot is fixed once the foot has got there (GAIT.land of the step) — it comes down onto it, it does not chase the
        // moving spot over the last few millimetres above the canvas (it slid ~2 cm a frame into the stance at full speed)
        if (st.t >= GAIT.land && !st.to) st.to = D[i].clone();
        const to = st.to || D[i];
        pinned.copy(st.from).lerp(to, k); pinned.y = N[i].y + lift; pinned.applyMatrix4(ARENA.matrixWorld);
        dY = st.d0 * (1 - k);   // #83: the heading it had on the canvas turns back to the animation's in the air
        if (st.t >= 1) {
          if(!cel && G.state==='fight'){
            const plant=clamp(st.arc/.055,0.4,1.2);
            this.sp.land.v=clamp(this.sp.land.v-.28*plant,-.53,.2);
            this.sp.counter.v=clamp(this.sp.counter.v+(i?1:-1)*.61*plant,-.95,.95);
          }
          F[S].copy(to); F[sK] = null; F[BK[i]] = null; }
      } else {   // #83 planted: the ball stays where it came down; the ankle hangs off it as animated, turned with the canvas
        const o = X.o.subVectors(Bw[i], W[i]);   // ankle → ball as the animation has it (world)
        if (!F[BK[i]]) { F[BK[i]] = ringPt(_pf3.copy(F[S]).applyMatrix4(ARENA.matrixWorld).add(o), new V3()); F[YK[i]] = ry; }
        dY = yaw(i); if (dY) o.applyAxisAngle(X.up, dY);
        if (S === 'R' && this.heelUp > 0.005 && !cel) hl = heelLift(this, o, this.heelUp);   // #87: a rear-hand punch turns the rear foot on its ball
        pinned.copy(F[BK[i]]); pinned.y = ringPt(Bw[i], _pf3).y; pinned.applyMatrix4(ARENA.matrixWorld).sub(o);
        ringPt(pinned, F[S]);   // (the ankle's spot: the stance box measures from it, a step starts from it)
      }
      if (pinned.distanceToSquared(W[i]) < 1e-6 && Math.abs(dY) < 1e-4 && !hl) continue;
      // (the group only turns about y: model y = world y; P2's is mirrored, scale.x = −1, so a turn about it goes the other way)
      const sc = this.group.scale; let q = this.mquat(foot, _pfq); if (dY) q = X.q.setFromAxisAngle(X.up, sc.x * sc.y * sc.z < 0 ? -dY : dY).multiply(q);
      if (hl) q = heelFoot(this, q);
      const t = this.group.worldToLocal(_pf4.copy(pinned));   // not a shared _v*: ik() uses those itself
      this.ik(L.thigh, L.calf, foot, t); this.setMQuat(foot, q); if (hl) heelToe(this, L.toe);
    }
    this.cc.updateMatrixWorld(true);
  }
  /* fists and forearms never go through the other man: his head (the same ellipsoid the hits are tested against) and torso
     spheres push the hand out to the skin; the punching fist may sink a centimetre or two (that is the impact), no deeper */
  armClear() {
    const o = this.other; if (!o || !o.headFrameInv || o.ko || (o.rag.on && o.rag.mode === 'ko') || this.rag.on || G.state === 'menu' || (window.__tw || {}).noClear) return;
    const LB = this.limbs();
    for (let i = 0; i < 2; i++) {
      const S = i ? 'R' : 'L', L = LB[S], H = L.hand, kn = _v1.setFromMatrixPosition(L.mid1.matrixWorld), el = _v2.setFromMatrixPosition(L.fore.matrixWorld), hw = _v3.setFromMatrixPosition(H.matrixWorld);
      const punching = this.cur && this.aimArm === S, push = _v4.set(0, 0, 0);
      clearPt(o, kn, 0.035, punching ? 0.86 : 1, push, punching && !o.blocking);   // a punch that gets through the guard is not stopped by his forearms
      clearPt(o, _v5.lerpVectors(el, hw, 0.45), 0.045, 1, push); clearPt(o, _v5.lerpVectors(el, hw, 0.75), 0.045, 1, push);
      // R-14: the whole fist (wrist → knuckles) and the forearm as capsules against his spine / shoulder / hip capsules (10b_close.js)
      clearPt(o, hw, 0.035, 1, push, true); clearSeg(o, hw, kn, 0.035, punching ? 0.02 : 0, push); clearSeg(o, el, hw, 0.04, 0, push);
      clearUpper(o, _v5.setFromMatrixPosition(L.upper.matrixWorld), el, hw, push); clearHead(o, hw, kn, 0.035, punching ? 0.02 : 0, push);
      if (push.lengthSq() < 1e-6) continue;
      if (window.__acN) window.__acN.push(+push.length().toFixed(3));
      const t = this.group.worldToLocal(_pf4.copy(hw).add(push)); this.ik(L.upper, L.fore, H, t);
      this.cc.updateMatrixWorld(true);
    }
  }
  spreadTwist() {
    for (const T of this.twist) {
      const q = T.h.quaternion, d = q.x * T.ax.x + q.y * T.ax.y + q.z * T.ax.z;   // swing–twist: roll of the hand about the forearm axis
      let ang = 2 * Math.atan2(d, q.w); if (ang > Math.PI) ang -= 2 * Math.PI; if (ang < -Math.PI) ang += 2 * Math.PI;
      for (const t of T.bones) t.b.quaternion.copy(t.q0).multiply(_qb.setFromAxisAngle(t.axL, ang * t.f));
    }
    for (const S of this.shoulder) {   // humerus roll since bind, about its own axis: half of it is taken back at the shoulder, a quarter at mid-arm
      const q = _qa.copy(S.ua0).invert().multiply(S.ua.quaternion), d = q.x * S.ax.x + q.y * S.ax.y + q.z * S.ax.z;
      let ang = 2 * Math.atan2(d, q.w); if (ang > Math.PI) ang -= 2 * Math.PI; if (ang < -Math.PI) ang += 2 * Math.PI;
      for (const t of S.tw) t.b.quaternion.copy(t.q0).multiply(_qb.setFromAxisAngle(t.axL, ang * t.f));
    }
  }
  /* scapulohumeral rhythm (ragdoll only): past ~30° of elevation the shoulder girdle takes about a third of the movement,
     so a raised arm lifts and rotates the shoulder instead of tearing the deltoid out of the chest */
  scapula() {
    if (this.noScap) return;
    const D = this.mquat(this.bones.CC_Base_Spine02, _qc).multiply(_qp.copy(this.chestBind).invert()), Di = _j3q.copy(D).invert();
    for (const S of this.shoulder) {
      if (!S.clBase) continue;
      S.cl.quaternion.copy(S.clBase); S.cl.updateMatrixWorld(true);
      const u = this.mpos(S.fa, _v2).sub(this.mpos(S.ua, _v1)).normalize().applyQuaternion(Di);   // humerus direction in the chest's bind frame
      const elev = Math.acos(clamp(-u.y, -1, 1)), a = clamp((elev - 0.52) / 3, 0, 0.4);
      if (a <= 0.002) continue;
      const w = _v3.set(u.x, u.y + 1, u.z).normalize(), ax = _v4.crossVectors(S.clDir, w); if (ax.lengthSq() < 1e-6) continue; ax.normalize();
      const Qu = this.mquat(S.ua, _j4q), qm = _qb.setFromAxisAngle(ax, a).premultiply(D).multiply(Di);
      this.setMQuat(S.cl, this.mquat(S.cl, _qa).premultiply(qm)); S.cl.updateMatrixWorld(true);
      this.setMQuat(S.ua, Qu);
    }
  }
  joints(out) {
    for (let i = 0; i < 15; i++) out[i].setFromMatrixPosition(this.rb[i].matrixWorld);
    out[15].setFromMatrixPosition(_m1.multiplyMatrices(this.head.matrixWorld, HEAD.restInvT));
    out[16].copy(this.frontAtt.local).applyMatrix4(this.frontAtt.b.matrixWorld);
  }
  afterPose(dt) { if (this.cur) { if (!this.kPrev) { this.kPrev = new V3(); this.kOld = new V3(); } this.kOld.copy(this.kPrev); this.kPrev.copy(this.knuckle(_v4)); } const t = this.jo; this.jo = this.jp; this.jp = t; this.joints(this.jp); if (dt > 0) this.jdt = dt; this.headNow.copy(this.jp[15]); }
  update(dt) {
    if (this.frozen) return;
    if (this.gu) { this.getUpStep(dt); fistPose(this); this.afterPose(dt); return; }
    // between exchanges a fighter recovers part of what he took (breath, legs, head clears) — but the damage that stays (swelling,
    // cuts, the brain's accumulated shake) lowers the ceiling he can come back to
    if (G.state === 'fight' && !this.ko && G.t - this.hitT > 1.6 && this.hp < this.hpCap) this.hp = Math.min(this.hpCap, this.hp + dt * (this.stamina > 40 ? 2 : 1));
    if (this.liver && G.t >= this.liver.t && G.state === 'fight') { const L = this.liver; this.liver = null; knockdown(L.att, this, L.dir, 0.5, L.name, L.fwd, 1.2, 'liver'); if (G.kdHit && G.kdHit.def === this && L.t0 != null) G.kdHit.t = L.t0; }   // R-15: a count-out replays the liver punch, not the fold
    if (this.liver) { this.wobble = Math.max(this.wobble, 0.6); }
    if (this.doomed && G.t >= this.doomed.t && G.state === 'fight') { const D = this.doomed; this.lastContact = this.headNow.clone(); knockout(D.att, this, D.dir, 0.4, D.name, D.fwd, true); }
    if (this.doomed && !this.ko) { this.knock = (this.knock || 0) + dt * 0.25; this.wobble = Math.max(this.wobble, 2); }   // backing up on rubber legs
    this.footwork(dt);
    if (this.slide) {   // after a knockdown he shuffles back to his mark
      this.slide.t += dt; const k = sstep(0, 1, this.slide.t / 1.1); this.group.position.lerpVectors(this.slide.from, this.mark, k); this.group.updateMatrixWorld(true);
      if (this.slide.t > 1.1) this.slide = null;
    }
    if (this.rag.on) {
      this.rag.step(dt); this.rag.apply(); if (this.rag.mode !== 'ko') fistPose(this); this.cc.updateMatrixWorld(true); this.afterPose(dt);
      const gp = this.rag.prof && this.rag.prof.getup;
      if (gp) { const R = this.rag, t = R.t - gp.t0; if (t > 0.6 && (R.fours > 0.6 || t > 2.6)) this.startGetUp('fours'); }
      return;
    }
    this.tick(dt);
    this.animate(dt); this.retarget(); this.cc.updateMatrixWorld(true);
    this.headNeutral.setFromMatrixPosition(_m1.multiplyMatrices(this.head.matrixWorld, HEAD.restInvT));
    if(fittingPlain(this))fittingPose(this);else this.pose(dt);
    // stare-down lean / heavy breathing / the winner's short gesture after a KO (09b_cine.js)
    if ((G.stare > 0.001 && G.state === 'intro') || (this.pant > 0.001 && G.state === 'rend')
      || ((G.state === 'ko' || G.state === 'result') && G.winner === this && !this.rag.on)) this.cineLayer();
    if (breakOn()) breakLayer(this);   // R-14: the forearms push off the other man's chest
    if (this.rag.hitOn) this.rag.hitStep(dt);
    this.spreadTwist(); this.cc.updateMatrixWorld(true); fistPose(this);   // #87: a closed fist over every layer
    this.afterPose(dt);
  }
  simulate(dt) {
    this.group.updateMatrixWorld(true);
    this.flesh.tick(dt); this.face.update(dt);
    for (const j of this.jigs) j.update(dt);
    this.updateColliders();
    const HS = this.hsim || null;   // the simulated strands of the current cut (the classic cut, dreadlocks, pony tail, mullet) or none
    // the head jumped (a replay cut, a fall faster than the strands can follow): re-seat the hair instead of stretching it
    { const hp = _v1.setFromMatrixPosition(this.head.matrixWorld); if (this.lastHeadP && hp.distanceTo(this.lastHeadP) > (dt > 0 ? Math.max(0.12, 9 * dt) : 0.12)) this.simReset = true; (this.lastHeadP || (this.lastHeadP = new V3())).copy(hp); }
    const SV = this.shorts.mesh.visible;   // R-23: trunks hidden under street trousers / long shorts — no targets, no solver, no redraw
    if (SV) this.shorts.targets(); if (HS) HS.ps.targets(); for (const t of this.tails) t.ps.targets();
    const still = GFX.level === 'low', hReset = this.simReset; let keepN = false;   // keepN (R-23): a frame the cloth solver skips redraws the trunks with the normals of the solved one
    if (this.simReset) {
      this.shorts.p.set(this.shorts.t); this.shorts.o.set(this.shorts.t); if (HS) HS.ps.reset(); for (const t of this.tails) t.ps.reset(); this.simReset = false;
    } else if (dt > 0) {
      // GFX.simSkip = 2 (low preset): shorts cloth and hair are solved every other frame (the two men on alternate frames) with one
      // step of the summed time; in between only the pinned points follow the body and the cloth is kept off the legs
      this.simAcc = (this.simAcc || 0) + dt; this.simN = (this.simN || 0) + 1;
      if (GFX.simSkip < 2 || ((this.simN + (this.isPlayer ? 0 : 1)) & 1) === 0) {
        const sd = Math.min(this.simAcc, 0.05), steps = sd > (GFX.simSkip < 2 ? 0.02 : 0.04) ? 2 : 1, h = sd / steps; this.simAcc = 0;
        if (SV) { const n = sd > 0.04 ? 2 : 1; for (let s = 0; s < n; s++) this.shorts.step(sd / n); }   // one step down to 25 FPS: a second one on a slow frame made it slower still
        for (let s = 0; s < steps; s++) { if (!still) { if (HS) HS.ps.step(h); for (const t of this.tails) t.ps.step(h); } }
      } else { if (SV) { simPin(this.shorts); this.shorts.constrain(); } keepN = true;
        if (!still && this._hfP && (HS || this.tails.length)) { _hcM.multiplyMatrices(this.headFrame, _hcI.copy(this._hfP).invert()); if (HS) simCarry(HS.ps, _hcM); for (const t of this.tails) simCarry(t.ps, _hcM); }
        if (HS) simPin(HS.ps); for (const t of this.tails) simPin(t.ps); }
    }
    (this._hfP || (this._hfP = new M4())).copy(this.headFrame);
    // GFX low: no hair physics at all — the cut sits on the head in its rest shape (saves the solver on weak phones)
    if (still) { if (HS) { HS.ps.p.set(HS.ps.t); HS.ps.o.set(HS.ps.t); } for (const t of this.tails) { t.ps.p.set(t.ps.t); t.ps.o.set(t.ps.t); } }
    if (SV) this.shorts.render(keepN); if (HS) { if (HS.tube) renderTubes(HS); else hairDraw(HS, still, hReset); }
    for (const t of this.tails) { t.geo.attributes.position.needsUpdate = true; t.geo.computeVertexNormals(); }
    _m1.multiplyMatrices(this.head.matrixWorld, HEAD.restInv);
    this.baseMesh.matrix.copy(_m1); this.beardMesh.matrix.copy(_m1); this.baseMesh.matrixWorldNeedsUpdate = this.beardMesh.matrixWorldNeedsUpdate = true;
    { const G2 = this.gear, hf = _m1.multiplyMatrices(this.head.matrixWorld, HEAD.restInvT); G2.guard.matrix.copy(hf); G2.guard.matrixWorldNeedsUpdate = true; wearPose(this, hf);
      if (G2.spar && G2.gloves) { G2.hg.matrix.copy(hf); G2.hg.matrixWorldNeedsUpdate = true; for (const gl of G2.gloves) { gl.g.matrix.multiplyMatrices(gl.h.matrixWorld, gl.rel); gl.g.matrixWorldNeedsUpdate = true; } }
      if (G2.pants) pantsTick(this, G2.pants, 1 / 60); if (G2.top) topTick(this, G2.top, 1 / 60);
      if (G2.mma && G2.mma.visible) for (const pd of G2.mmaPads) { pd.m.matrix.multiplyMatrices(pd.b.matrixWorld, pd.rel); pd.m.matrixWorldNeedsUpdate = true; }
      if (G2.knux) for (const pd of G2.knuxPads) { pd.m.matrix.multiplyMatrices(pd.b.matrixWorld, pd.rel); pd.m.matrixWorldNeedsUpdate = true; }
      if (G2.baton) { const bt = G2.batonM; bt.m.matrix.copy(bt.b.matrixWorld); bt.m.matrixWorldNeedsUpdate = true; } }
  }
  capture(arr) { const b = this.allBones, n = b.length; for (let i = 0; i < n; i++) { const q = b[i].quaternion, k = 4 * i; arr[k] = q.x; arr[k + 1] = q.y; arr[k + 2] = q.z; arr[k + 3] = q.w; } const p = this.hip.position; arr[4 * n] = p.x; arr[4 * n + 1] = p.y; arr[4 * n + 2] = p.z; const L = this.flesh.u.uLid.value; arr[4 * n + 3] = L.x; arr[4 * n + 4] = L.y; arr.set(this.flesh.u.uFW.value, 4 * n + 5); }   // + the face shape weights
  restore(a, b2, t) {
    const b = this.allBones, n = b.length;
    for (let i = 0; i < n; i++) {
      const k = 4 * i; let s = a[k] * b2[k] + a[k + 1] * b2[k + 1] + a[k + 2] * b2[k + 2] + a[k + 3] * b2[k + 3]; s = s < 0 ? -1 : 1;
      b[i].quaternion.set(a[k] + (b2[k] * s - a[k]) * t, a[k + 1] + (b2[k + 1] * s - a[k + 1]) * t, a[k + 2] + (b2[k + 2] * s - a[k + 2]) * t, a[k + 3] + (b2[k + 3] * s - a[k + 3]) * t).normalize();
    }
    const k = 4 * n; { const L = this.flesh.u.uLid.value; L.x = a[k + 3] + (b2[k + 3] - a[k + 3]) * t; L.y = a[k + 4] + (b2[k + 4] - a[k + 4]) * t; L.z = L.x * 0.6; L.w = L.y * 0.6; }
    { const W = this.flesh.u.uFW.value; for (let i = 0, j = k + 5; i < W.length; i++, j++) W[i] = a[j] + (b2[j] - a[j]) * t; }
    this.hip.position.set(a[k] + (b2[k] - a[k]) * t, a[k + 1] + (b2[k + 1] - a[k + 1]) * t, a[k + 2] + (b2[k + 2] - a[k + 2]) * t);
    this.cc.updateMatrixWorld(true);
  }
}

