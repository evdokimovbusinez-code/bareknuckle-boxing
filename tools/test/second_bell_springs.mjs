// Compare identical damped recoil at 30/60/120 Hz for every spring pair used by the fighter.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const file = name => fs.readFileSync(new URL('../../src/game/'+name+'.js', import.meta.url), 'utf8');
const src = file('00_looks_templates_punches');
const Spring = vm.runInNewContext('('+src.match(/class Spring \{[\s\S]*?\n\}/)[0]+')');
const pairs = Array.from(file('05_fighter').matchAll(/new Spring\((\d+), (\d+)\)/g), m => [+m[1], +m[2]]);
assert(pairs.length >= 9);
for(const [k,c] of [...pairs,[100,20],[80,30]]) {
  function sample(fps) {
    const s=new Spring(k,c);
    s.x=0.27; s.v=-1.6;
    for(let i=0;i<fps*0.4;i++) s.step(1/fps);
    return [s.x,s.v];
  }
  const ref = sample(120);
  for(const hz of [30,60]) assert(sample(hz).every((v,i)=>Number.isFinite(v)&&Math.abs(v-ref[i])<1e-8),
    'Diverged: '+[k,c,hz].join('/'));
}
console.log('Recoil OK: '+pairs.length+' live springs, critical and overdamped cases, 30/60/120 Hz.');
