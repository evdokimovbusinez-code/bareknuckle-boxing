/* ───────── auto quality without the freeze ─────────
   A preset with another rig (gfxRigOf, 00_gfx.js: shadows, number of lights, samples) needs another program or GPU pipeline for every
   material. Made at once in the middle of a bout they stopped the picture for seconds, on the very machine that was already too slow.
   gfxAuto(level) applies the cheap part of the preset now (resolution, AO, bloom, simulation budgets) and prepares the rest a few objects a
   frame: phase 'compile' (the browser links the programs on its own threads; only a few at a time, or a program the fight itself needs
   meanwhile would queue behind all of them) → 'draw' (each object once into a 4 × 4 target with the coming rig: Metal and the phone
   drivers finish a pipeline only at its first draw; a heavy one can still hold a frame, so this waits for the end of the round, or for
   the next verdict «still too slow»: GW.now, lvStep) → the rig is switched. */
const GW_FLY = 3, GW_DRAW = 2, GW_MS = 5, GW_WAIT = 60, GW_LAYER = 31;   // programs being linked at once, objects drawn a frame, ms after which the frame's share ends, s after which the linker is not waited for, the layer the trial draws use
function gfxAuto(level) {
  try { if (level === GFX.detect) localStorage.removeItem('bx_gfx_auto'); else localStorage.setItem('bx_gfx_auto', level); } catch (_) { /* private mode: not remembered */ }
  const a = gfxGetRig(), b = gfxRigOf(level); if (gfxSameRig(a, b) && a.msaa === b.msaa) return applyGfx(level);
  applyGfx(level, true); gfxWarmStart();
}
function gfxWarmStart() {
  scene.traverse(o => { if (o.isLight) o.layers.enable(GW_LAYER); });
  Object.assign(GW, { level: GFX.level, phase: 'compile', loc: LOC_ON, list: gfxWarmList(), i: 0, progs: new Set(), n: 0, t0: G.real, now: false });
}
/* every material × object kind of the current scene; of the hidden ones only those that have been drawn before */
function gfxWarmList() {
  const list = LOC_ON && LOC_ON.group ? locGLList(LOC_ON) : [], seen = new Set(list), groups = new Set(Object.values(LOCS).map(o => o.group).filter(Boolean));
  const walk = o => { if (groups.has(o)) return; if (o.material && !seen.has(o) && [].concat(o.material).some(m => renderer.properties.get(m).programs)) { seen.add(o); list.push(o); } for (const c of o.children) walk(c); };
  walk(scene); return list;
}
/* fn() with the coming rig; the scene goes on being drawn with the old one (its programs stay cached in the materials) */
function gfxWarmAs(objs, rt, fn) {
  const now = gfxGetRig(), prev = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate;
  gfxSetRig(gfxRigOf(GW.level)); renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt);
  try { fn(); } finally { renderer.setRenderTarget(prev); renderer.shadowMap.autoUpdate = auto; gfxSetRig(now); }
  for (const o of objs) for (const m of [].concat(o.material)) m.needsUpdate = true;
}
function gfxWarmCompile(o) {
  const ps = renderer.info.programs, p0 = ps.length;
  gfxWarmAs([o], sceneRT, () => renderer.compile({ traverse: cb => cb(o), traverseVisible() {} }, camera, scene));
  for (let i = p0; i < ps.length; i++) GW.progs.add(ps[i]);
}
function gfxWarmDraw(objs) {
  const { msaa } = gfxRigOf(GW.level), mask = camera.layers.mask, cull = objs.map(o => o.frustumCulled);
  if (!GW.rt || GW.rt.samples !== msaa) { if (GW.rt) GW.rt.dispose(); GW.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: msaa }); }
  for (const o of objs) { o.layers.enable(GW_LAYER); o.frustumCulled = false; }
  camera.layers.set(GW_LAYER);
  try { gfxWarmAs(objs, GW.rt, () => renderer.render(scene, camera)); }
  finally { camera.layers.mask = mask; objs.forEach((o, i) => { o.layers.disable(GW_LAYER); o.frustumCulled = cull[i]; }); }
}
function gfxWarmTick() {
  if (!GW.phase || GLX.lost) return;
  if (GW.loc !== LOC_ON) return gfxWarmStart();   // another place, other materials
  if (GW.phase === 'compile') {
    const t0 = performance.now();
    for (const p of GW.progs) if (p.isReady()) { GW.progs.delete(p); GW.n++; }
    while (GW.i < GW.list.length && GW.progs.size < GW_FLY && performance.now() - t0 < GW_MS) gfxWarmCompile(GW.list[GW.i++]);
    if ((GW.i >= GW.list.length && !GW.progs.size) || G.real - GW.t0 > GW_WAIT) { GW.phase = 'draw'; GW.i = 0; }
  } else if (!GW.now && (G.state === 'fight' || G.state === 'kd')) return;
  else if (GW.i < GW.list.length) { gfxWarmDraw(GW.list.slice(GW.i, GW.i + GW_DRAW)); GW.i += GW_DRAW; }
  else {
    GW.last = { level: GW.level, objs: GW.list.length, progs: GW.n, sec: G.real - GW.t0 }; GW.list = GW.progs = null;
    if (DR.lvUp > DR.lastDown) DR.lvUp = G.real;   // the trial of a climb (LV.trial) starts when the whole preset is in use
    const h = qH; applyGfx(GW.level); if (h !== qH) { qH = Math.min(h, resMax()); applyRes(); }   // the height reached meanwhile stays
    DR.slow = DR.bad = 0; DR.wait = 2;   // the frames of the trial draws are not the speed of the new rig
  }
}
