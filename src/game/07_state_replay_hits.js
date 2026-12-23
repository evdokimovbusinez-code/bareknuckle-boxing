/* ───────── game state ───────── */
/* damage per landed punch is scaled so a fight lasts: ~25–35 clean head shots to empty a full bar, so cuts and swelling
   have time to show (BKFC bouts that end inside the distance mostly end in rounds 1–3, not in the first ten seconds) */
const DMG_K = 0.16;   // issue 89: 0.18 → 0.16 — no bout went the distance (100 % KO); now a share of them reaches the cards
/* issue 52 — brass knuckles (04i_knux.js): one object for the whole mechanic. A punch from a worn,
   allowed knux does ×KNUX.dmg damage, opens cuts (Flesh.onHit, 03) ×KNUX.cut as often, and breaks
   the guard at BLK.breakSta × KNUX.brk stamina, i.e. earlier. 06_fx_sound.js adds the metallic ring. */
const KNUX = { dmg: 1.4, cut: 2.5, brk: 1.6 };
/* issue 44 — hit reactions: read the place, the force and the series off the recoil (metres / seconds).
   Before this stage every clean shot drove the same springs at the same instant: no series, no per-punch direction,
   no light/heavy split, head and trunk together. These are the tuned values the reactions now use. */
const REACT = {
  gap: 1.0,        // s: a clean hit within this of the last one keeps the combo alive (else the series resets)
  step: 0.3,       // reaction multiplier added per extra consecutive hit → ×1.0 / ×1.3 / ×1.6
  max: 1.6,        // cap of the series multiplier
  dazeAt: 4,       // 4th+ consecutive clean hit: «поплыл» — legs buckle, gaze unfocused
  follow: 0.065,   // s: the trunk takes the impulse this long AFTER the head (head leads, body catches up)
  light: 0.55,     // power at/below which a non-power shot is just a nod + a blink (a feeler jab)
  deflate: 0.5,    // s: a body shot leaves him winded, hands down, elbow tucked this long
  backStep: 0.14,  // extra knock-back per hit from the 2nd one on (he starts retreating)
  tired: 0.1,      // R-10: stun after a punch thrown on empty (punchK 0.45) — × this; fresh (punchK ≥ 0.85) × 1. Was × 1 for all; issue 89: 0.35 → 0.1 (the masher's gassed arm punches no longer stun-lock the AI)
  kdCaught: 0.2,   // R-10: knockdown severity added when he walked onto the punch (was 0); issue 89: 0.45 → 0.2 (the AI, always trading into the masher's volume, was «caught» on 4 of 5 knockdown rolls)
  kdGassed: 0.3,  // R-10: … and when his tank is empty (0 → this as stamina 20 → 0; was 0); issue 89: 0.45 → 0.3 (bench probe: vs the masher it is the AI that runs empty — and the AI can't mash its way up off the canvas)
  gas: 0.03,      // R-10: punchK (power) of a punch thrown at 0 stamina, rising to 1 at 45 (Fighter.startPunch; was 0.45); issue 89: 0.2 → 0.045 — the lever that decides the masher on normal: 0.1 → 100 % wins, 0.055 → 75 %, 0.045 → 25 %, 0.04 → 0 %. Issue 90 (upright punches, FORM.pitchMax, land more: masher accuracy 42 → 50 %): 0.045 → 0.03 (0.04 → 67 %, 0.035 → 62 %, 0.03 → 17 %, normal.toMe 0.6)
};
/* issue 89: the knockdown roll of a clean head shot (resolveHit): odds = clamp((sev − at) · k, 0, max); up = the base of the count
   he needs before he can rise (knockdown). Were the inline numbers 1.2 / 0.65 / 0.5 / 2; now at 1.4 (fewer knockdowns from a fresh
   man's single shot), up 1 (the AI, who doesn't mash, got counted out of almost every fight it was dropped in) */
const KDR = { at: 1.4, k: 0.65, max: 0.5, up: 1 };
/* issue 89 (R-02 bench, docs/balance/): toMe was 0.75 / 1 / 1.15 → 0.53 / 0.7 / 0.8 — on normal the AI landed 40–55 % and dropped
   the bot 7–10 times a fight, a mover lost every bout; hard read 0.86 → 0.8, dodge 0.6 → 0.5 (a mover won 0 % on hard) */
// issue 90: normal.toMe 0.7 → 0.6 — upright punches (FORM.pitchMax) land more for both men; the mover, jabs only, gained nothing (50 → 12 % wins)
const DIFFS = { easy: { label: 'Лёгкий', dodge: 0.18, read: 0.5, gap: 1.9, speed: 1.0, toAI: 1.45, toMe: 0.53 }, normal: { label: 'Норм', dodge: 0.33, read: 0.7, gap: 1.35, speed: 1.15, toAI: 1.2, toMe: 0.55 }, hard: { label: 'Жёсткий', dodge: 0.43, read: 0.8, gap: 0.95, speed: 1.3, toAI: 1, toMe: 0.8 } };
const G = { state: 'load', t: 0, real: 0, hitstop: 0, slow: 1, slowT: 0, shake: 0, koT: 0, koCine: 0, koTitle: false, introT: 0, winner: null, loser: null, wins: 0, losses: 0, diff: 'normal', fallSnd: false };
/* issue 46 — the knockout / knockdown cutscene, in seconds and fractions of speed.
   was: KO hitstop 0.09 / 0.3× for 0.75 s, the «Нокаут!» plate at the punch, the replay at koT + 2.3 s;
   KD had no freeze and 0.5× for 0.35 s. Now a 0.1 s freeze + 0.35× for 0.7 s, the camera pushes in over 0.7 s
   and holds the man on the canvas, then the plate and the replay. `koT` still anchors the replay to the punch. */
const KO_CINE = { freeze: 0.1, slow: 0.35, slowT: 0.7, kdFreeze: 0.055, kdSlow: 0.6, kdSlowT: 0.28, push: 0.7, hold: 2.9, title: 2.4 };
let P1, P2, VW = 1, VH = 1, inp = null;
/* game events other systems listen to (the crowd): EVT.on((type, e) => …); types: 'hit' { pos, power, blocked, replay }, 'kd', 'ko', 'up' { pos }, 'round' */
const EVT = { subs: [], on(f) { this.subs.push(f); }, emit(type, e) { for (const f of this.subs) f(type, e || {}); } };
const LOOK = { hair: 'brown', skin: 'light', beard: false, bottom: { id: 'shorts', color: 'red' }, guard: 'clear' };   // clothes: { id, color } per category of the registry (04e_wardrobe.js)
try { const s = JSON.parse(localStorage.getItem('ko-ring') || 'null'); if (s) { Object.assign(LOOK, s.look || {}); G.diff = DIFFS[s.diff] ? s.diff : 'normal'; G.wins = s.wins | 0; G.losses = s.losses | 0; } } catch (e) {}
G.mode = 'quick'; G.career = 0; G.bagBest = 0; G.userDiff = G.diff; G.loc = 'gym';
const OPT = { vol: 1, sfxVol: 1, musicVol: 0.7, musicFight: true, shake: true, keys: true, cine: true, touchMode: 'buttons' };   // settings: master / effects / music volume, music during a fight, camera shake, key hints, cutscenes
const PROF = { name: '', nick: '', sig: null, stats: { pow: 0, spd: 0, chin: 0, sta: 0 }, pts: 1, champ: 0, cash: 0, own: {}, eco: 0, soc: null };   // cash, own (bought items), eco (the money system has seen this save): 07b_economy.js
try { const s = JSON.parse(localStorage.getItem('ko-ring') || 'null'); if (s) { G.career = s.career | 0; G.bagBest = s.bagBest | 0; if (typeof s.loc === 'string') G.loc = s.loc; if (s.opt) { OPT.vol = clamp(+s.opt.vol || 0, 0, 1); OPT.sfxVol = clamp(s.opt.sfxVol === undefined ? 1 : +s.opt.sfxVol, 0, 1); OPT.musicVol = clamp(s.opt.musicVol === undefined ? 0.7 : +s.opt.musicVol, 0, 1); OPT.musicFight = s.opt.musicFight !== false; OPT.shake = s.opt.shake !== false; OPT.keys = s.opt.keys !== false; OPT.cine = s.opt.cine !== false;OPT.touchMode=s.opt.touchMode==='gestures'?'gestures':'buttons'; } if (s.prof) Object.assign(PROF, s.prof, { stats: Object.assign(PROF.stats, s.prof.stats || {}) }); } } catch (e) {}
wearMigrate(LOOK);   // old saves kept plain ids (top: 'teeB', shorts: 'red')
let savedLookOverride=null;
const save = () => { try { localStorage.setItem('ko-ring', JSON.stringify({ look: savedLookOverride || LOOK, diff: G.mode === 'career' || G.prev ? G.userDiff : G.diff, wins: G.wins, losses: G.losses, career: G.career, bagBest: G.bagBest, prof: PROF, loc: G.prev ? G.prev.loc : G.loc, opt: OPT })); } catch (e) {} };
const careerWins = () => G.career + PROF.champ * LADDER.length;   // wraps unlock by career wins ever
/* career: a ladder of eight men, each tougher than the last — beat one to get the next; the last one holds the belt.
   The road of a street fighter: the yard (1–2) → tyres and fire (3–4) → the underground parking (5–6) → the warehouse cage (7),
   and the title fight (8) in the same cage with the whole crowd in (crowd = the share of the place's crowd that came, CROWD.fill).
   name / nm: his name and the nickname he fights under; legend: one line for the card before the fight (fightCard, 09_bag.js);
   look: what he always wears — a street outfit of 04d_street.js fixed per man (startCareer), not a random one */
const LADDER = [
  { nm: 'Лом', name: 'Гена Рыжов', st: 'brawler', diff: 'easy', loc: 'yard', legend: 'Гроза своего подъезда. Бьёт размашисто и ждёт, что ты испугаешься раньше, чем он устанет.',
    look: { skin: 'light', hair: 'bald', beard: 'stubble', tats: ['neck'], bottom: 'sweatS', top: 'tank', shoes: 'sneak', wraps: 'white', hands: 'wraps', guard: 'clear', shorts: 'black' } },
  { nm: 'Кабан', name: 'Толя Брагин', st: 'brawler', diff: 'easy', loc: 'yard', legend: 'Грузчик с овощной базы. Сто десять кило идут вперёд и не знают, как это — назад.',
    look: { skin: 'olive', hair: 'dbrown', hairStyle: 'crew', beard: 'boxed', tats: ['band'], bottom: 'cargo', top: 'teeG', shoes: 'boots', wraps: 'white', hands: 'wraps', guard: 'black', shorts: 'green' } },
  { nm: 'Грек', name: 'Костя Маврин', st: 'counter', diff: 'normal', loc: 'tires', legend: 'Недоучился на хирурга. Знает, где у человека печень, и спокойно ждёт твоей ошибки.',
    look: { skin: 'tan', hair: 'black', hairStyle: 'slick', beard: 'goatee', tats: ['chest', 'sleeve'], bottom: 'jeansB', top: 'none', shoes: 'keds', wraps: 'black', hands: 'wraps', guard: 'clear', shorts: 'blue' } },
  { nm: 'Шрам', name: 'Вадим Чернов', st: 'pressure', diff: 'normal', loc: 'tires', legend: 'Шрам через бровь — память о первом бое у бочек. С тех пор огонь видел только его победы.',
    look: { skin: 'light', hair: 'bleach', hairStyle: 'mohawk', beard: 'none', tats: ['face', 'knuckles', 'ribs'], bottom: 'jeansL', top: 'tankB', shoes: 'sneakB', wraps: 'red', hands: 'wraps', guard: 'red', shorts: 'red' } },
  { nm: 'Молот', name: 'Руслан Гатин', st: 'brawler', diff: 'normal', loc: 'parking', legend: 'Днём правит кузова кувалдой, ночью — челюсти правой. На минус втором этаже его ставка всегда первая.',
    look: { skin: 'deep', hair: 'black', hairStyle: 'dreads', beard: 'strap', bottom: 'jeans', top: 'teeB', shoes: 'sneakB', wraps: 'white', hands: 'mma', guard: 'black', shorts: 'black' } },
  { nm: 'Седой', name: 'Аркадий Вершин', st: 'counter', diff: 'hard', loc: 'parking', legend: 'Двадцать лет в подвалах и гаражах. Быстрых он не боится — он их пересиживает.',
    look: { skin: 'light', hair: 'grey', hairStyle: 'classic', beard: 'full', bottom: 'pants', top: 'teeW', shoes: 'keds', wraps: 'white', hands: 'wraps', guard: 'clear', shorts: 'white' } },
  { nm: 'Бизон', name: 'Тимур Салаев', st: 'pressure', diff: 'hard', loc: 'warehouse', crowd: 0.55, legend: 'Вернулся с северной вахты злым. В клетке вжимает в сетку и не даёт вдохнуть.',
    look: { skin: 'dark', hair: 'black', hairStyle: 'rows', beard: 'boxed', tats: ['back', 'band'], bottom: 'sweatG', top: 'none', shoes: 'boots', wraps: 'black', hands: 'mma', guard: 'blue', shorts: 'purple' } },
  { nm: 'Кувалда', name: 'Захар Громов', st: 'brawler', diff: 'hard', loc: 'warehouse', crowd: 1, champ: true, legend: 'Хозяин склада и пояса. Из тех, кто вышел против него, своими ногами не ушёл никто.',
    look: { skin: 'brown', hair: 'bald', beard: 'full', tats: ['chest', 'back', 'sleeve', 'neck'], bottom: 'jeansB', top: 'none', shoes: 'boots', wraps: 'gold', hands: 'wraps', guard: 'gold', shorts: 'black' } }];
const careerLoc = () => { const id = LADDER[Math.min(G.career, LADDER.length - 1)].loc; return LOCS[id] ? id : G.loc; };
// «Склад · аншлаг»: the place of career fight i as the menu, the card and the result screen name it
const careerPlace = (i = G.career) => { const L = LADDER[Math.min(i, LADDER.length - 1)]; return (LOCS[L.loc] ? LOCS[L.loc].label : LOC.label) + (L.champ ? ' · аншлаг' : ''); };
function fightOver(win, draw, how = 'dec') {   // how: 'dec' (judges) | 'ko' | 'tko' (the doctor stops it) — the purse depends on it
  G.res = null;   // R-09: the big numbers of the result card (07c_result.js)
  if (NET.role) { NET.over = { win, draw, how }; return; }   // issue 49: a P2P bout pays nothing and does not touch the career
  fightTable();
  const stage = Math.min(G.career, LADDER.length - 1), before = careerWins(), held = G.career >= LADDER.length;   // held: a rematch with the belt already won
  if (draw) { const p = payOut(false, true, how, stage, before, held); p.soc = socFight(false, true, how, stage); payShow(p); G.res = resOf(p, 0); save(); return; }
  if (win) G.wins++; else G.losses++;
  let t = '', pts = 0;
  if (G.mode === 'story') { const ch = storyCh();   // issue 51: a story chapter — clear it, the purse is in purse(), the outro comes after the replay
    G.storyWin = win;
    if (win) {
      const first = storyDone() <= G.story;
      if (ch.gift && ITEMS[ch.gift] && !itemOwned(ch.gift)) { PROF.own[ch.gift] = 1; G.storyGift = ch.gift; }
      storyClear(); pts = first ? (ch.pts ?? 2) : 0; t = `глава «${ch.title}» пройдена`; }
    else t = `глава «${ch.title}» не пройдена — попробуй ещё`;
  } else if (G.mode === 'career') {
    if (held) { pts = win ? 1 : 0; t = win ? 'пояс защищён' : 'реванш проигран, пояс остаётся у тебя'; }
    else if (win) { G.career = Math.min(LADDER.length, G.career + 1); pts = 2; if (G.career >= LADDER.length) { PROF.champ++; pts += 3; t = 'ЧЕМПИОН! Пояс твой'; } else t = `карьера ${G.career}/${LADDER.length} · следующий: ${LADDER[G.career].nm} — ${careerPlace()}`; }
    else t = `карьера ${G.career}/${LADDER.length} · ${LADDER[G.career].nm} ещё стоит на пути — ${careerPlace()}`;
  } else if (win) pts = 1;
  if (pts) { PROF.pts += pts; t += (t ? ' · ' : '') + `+${pts} ${pts === 1 ? 'очко' : 'очка'} бойцу`; }
  { const p = payOut(win, false, how, stage, before, held); p.soc = socFight(win, false, how, stage); payShow(p); G.res = resOf(p, pts); }   // the purse (07b_economy.js) and the followers (15_social.js) onto the result screen
  save(); const c = $('r-car'); if (c) c.textContent = t;
  const a = $('r-again'); if (a) a.textContent = G.mode === 'story' ? (win ? 'Дальше' : 'Ещё раз') : G.mode === 'career' && win && G.career < LADDER.length ? 'Следующий бой' : G.mode === 'career' && !win ? 'Ещё раз' : 'Реванш';
}
// R-09: what the three big numbers of the result card count up to (07c_result.js); a mode that pays nothing shows no ₽
const resOf = (p, pts) => ({ cash: ['career', 'quick', 'story'].includes(G.mode) ? p.total : null, fans: p.soc ? p.soc.total : null, pts });
const D_SEP = 1.15;

const elMsg = $('msg'), elPops = $('pops');
function msg(text, cls = '') { elMsg.className = 'msg ' + cls; elMsg.textContent = text; void elMsg.offsetWidth; elMsg.classList.add('show'); }
/* R-05: captions over the fight without the noise. A caption belongs to the man it is nearest to (world x — the men stand on the
   x line); at most POP.per live on one man (so ≤ 4 on screen): a new one takes the place of the oldest of its own kind there
   (a number replaces a number, a word a word) that matters no more than itself, else of the oldest that matters no more than itself,
   else a new number still replaces the oldest number, anything else is dropped. Priority by class: `dodge` (мимо, блок, уклон,
   по корпусу, сбил — small and pale) 0, `hit` (a plain damage number) 1, `crit` (events; a power shot's number — gold, bigger) and
   `ctr` (a counter's number — red-orange, biggest) 2. The same text twice is shown once (the old one goes). A caption that would
   cover a live one goes under it instead.
   No caption flies above the bottom of #hud + POP.gap px: the whole flight counts (the `fly` keyframes lift the box's top edge up to
   1.875 of its height above where it starts — POP.rise). Damage under POP.min is not shown at all (resolveHit). */
const POP = { per: 2, life: 820, gap: 8, rise: 1.9, min: 3, live: [] };
const POP_PRIO = { dodge: 0, hit: 1, crit: 2, ctr: 2 };
const elHud = $('hud');
function popRemove(p) { const i = POP.live.indexOf(p); if (i >= 0) POP.live.splice(i, 1); p.el.remove(); }
function popup(pos, text, cls) {
  if (NET.host) netCapturePopup(pos, text, cls);   // issue 49: captions are sent with the next snapshot
  const who = P1 && P2 && Math.abs(pos.x - P2.group.position.x) < Math.abs(pos.x - P1.group.position.x) ? 1 : 0;
  const num = /^\d/.test(text), prio = POP_PRIO[cls] != null ? POP_PRIO[cls] : 1;
  const same = POP.live.find(p => p.el.textContent === text); if (same) popRemove(same);   // «блок пробит» twice = once, the fresh one
  const mine = POP.live.filter(p => p.who === who);   // oldest first
  if (mine.length >= POP.per) {
    const old = mine.find(p => p.num === num && p.prio <= prio) || mine.find(p => p.prio <= prio) || (num && mine.find(p => p.num));
    if (!old) return;
    popRemove(old);
  }
  const v = _v6.copy(pos).project(camera), el = document.createElement('div');
  el.className = 'popn ' + cls; el.textContent = text; elPops.appendChild(el);
  const w = el.offsetWidth, h = el.offsetHeight;
  const top = elHud.hidden ? 0 : elHud.offsetTop + elHud.offsetHeight;
  let x = (v.x * 0.5 + 0.5) * VW, y = Math.max((1 - (v.y * 0.5 + 0.5)) * VH - 26, top + POP.gap + POP.rise * h);
  x = Math.min(Math.max(x, w * 0.5), VW - w * 0.5);
  // in flight a box covers about [top − h, top] (keyframe 35 %): if that meets a live caption (either man's — the contact point
  // is between them), go just under it (only ever down, so the #hud clamp above holds)
  for (let k = 0, moved = true; moved && k < 4; k++) { moved = false;
    for (const o of POP.live) if (Math.abs(o.x - x) < (o.w + w) * 0.5 && y > o.y - o.h && y - h < o.y) { y = o.y + h + 2; moved = true; } }
  y = Math.min(y, VH - h);
  el.style.left = x.toFixed(0) + 'px'; el.style.top = y.toFixed(0) + 'px';
  const p = { el, who, num, prio, x, y, w, h }; POP.live.push(p);
  setTimeout(() => popRemove(p), POP.life);
}
const flashEl = $('flash');
function flash() { flashEl.classList.remove('on'); void flashEl.offsetWidth; flashEl.classList.add('on'); }

/* ───────── replay buffer ───────── */
const REC = { frames: [], pool: [], events: [], N: 0 };
function recFrame() {
  const f = REC.pool.pop() || { t: 0, d: [new Float32Array(REC.N), new Float32Array(REC.N)] };
  f.t = G.t; P1.capture(f.d[0]); P2.capture(f.d[1]); (f.gx || (f.gx = [0, 0]))[0] = P1.group.position.x; f.gx[1] = P2.group.position.x; f.ar =[ARENA.position.x, ARENA.position.z, ARENA.rotation.y];
  const r = f.r || (f.r = new Float32Array(ROPES.length * 4)); ROPES.forEach((R, i) => { r[i * 4] = R.cur.x; r[i * 4 + 1] = R.cur.y; r[i * 4 + 2] = R.cur.z; r[i * 4 + 3] = R.s; });
  // keep the last 14 s whatever the frame rate (640 frames was only 5.3 s on a 120 Hz screen), but never more than 2000 frames
  REC.frames.push(f); while (REC.frames.length > 2000 || (REC.frames.length > 4 && REC.frames[0].t < G.t - 14)) REC.pool.push(REC.frames.shift());
}
const RP = { seg: 0, tau: 0, i: 0, segs: [], cut: false, hl: false };   // hl: the segments are the end-of-round highlights (09b_cine.js), not the knockout
function startReplay() {
  if (REC.frames.length < 4) return endReplay();
  G.state = 'replay'; RP.hl = false; const F = REC.frames, t0 = F[0].t, t1 = F[F.length - 1].t;
  // the knockout from several cameras, like a broadcast: tight on the face, from the canvas looking up, straight down from
  // the lighting rig, over the winner's shoulder, then a wide dolly — each a little longer, so the fall is seen to the end
  const S = (a, b, rate, cam) => ({ from: Math.max(t0, G.koT + a), to: Math.min(t1, G.koT + b), rate, cam });
  // was 4 shots at 0.27–0.6× (~19 s, mostly a body lying still in slow motion — it read as a frozen screen); now 3 shots, ~10 s
  const mid = [S(-0.35, 1.3, 0.55, 'low'), S(-0.2, 1.6, 0.65, 'top'), S(-0.5, 1.4, 0.5, 'shoulder')].sort(() => rr() - 0.5);
  // R-15: the first shot is the punch itself — from the side its fist did not come from, the loser's face and the fist in frame,
  // a stop on the contact, then 0.2× → 1× (RPK). Without a known punch (an old save / a story cut) the old close-up on the head.
  const H = G.koHit && G.koHit.def === G.loser && G.koHit.t > t0 + 0.05 && G.koHit.t < t1 ? G.koHit : null;
  const first = H ? { from: Math.max(t0, H.t - RPK.pre), to: Math.min(t1, H.t + RPK.post), rate: RPK.rate, cam: 'impact', hit: H.t, H } : S(-0.6, 0.9, 0.35, 'close');
  RP.segs = [first, mid[0], S(-0.3, 2.0, 0.8, 'wide')].filter(g => g.to > g.from + 0.15);
  if (!RP.segs.length) return endReplay();   // e.g. a count-out: the knockdown is older than the buffer
  if (RP.segs[0].H) rpImpactCam(RP.segs[0]);   // poses them at the contact and picks the camera there (rpImpactCam, below)
  RP.seg = -1; RP.wd = 0; nextSeg();
  $('rec').hidden = false; $('bar-t').hidden = $('bar-b').hidden = false; $('hud').hidden = true; $('pad').hidden = true; $('result').hidden = true;
  rpCaption(H);
}
function nextSeg() {
  RP.seg++; if (RP.seg >= RP.segs.length) return endReplay();
  if (RP.segs[RP.seg].enter) RP.segs[RP.seg].enter();   // a segment may announce itself (the highlights' plate)
  P1.simReset = P2.simReset = true;   // a cut back in time: hair and shorts start from the pose, not from where they were
  RP.tau = RP.segs[RP.seg].from; RP.i = 0; RP.hold = 0; RP.ramp = -1; FX.clearAir(); wearSeek(RP.tau); P1.simReset = P2.simReset = true; RP.cut = true;
  stepReplay(0);   // pose the fighters before the camera cuts to them
}
/* R-15: the knockout punch in the replay. RPK: the shot runs from `pre` s before the contact to `post` after it; up to the contact at
   `rate`; on the contact frame the clock stops for `freeze` s (real time; a longer recorded hit-stop wins), then the rate eases from
   `r0` to 1 over `ramp` s of real time. */
const RPK = { pre: 0.6, post: 1.0, rate: 0.5, freeze: 0.25, r0: 0.2, ramp: 1.0 };
// the punch that ended it (knockout / knockdown → countOut): who hit whom, with what, when (sim time — a REC frame time)
function koMark(att, def, name, body, t) { return { att, def, name, arm: PUNCH[name] ? PUNCH[name].arm : 'R', body: !!body, t, round: G.round }; }
// the top plate of the replay (#rp-cap in the top letterbox bar): «НОКАУТ · Хук правой · раунд 2 · твой удар»
function rpCaption(H) {
  const el = $('rp-cap'); if (!H) { el.textContent = ''; return; }
  const P = PUNCH[H.name], what = (P ? P.label : 'Удар') + (H.body ? ' в корпус' : '');
  el.innerHTML = `<b>Нокаут</b><span>${what}${H.round && G.mode !== 'story' ? ' · раунд ' + H.round : ''} · ${H.att === P1 ? 'твой удар' : 'удар соперника'}</span>`;
}
// both men (and the ring, the ropes) as they were at replay time tau of the frames F; RP.i = the frame index found (a hint for the next call)
function rpPose(F, tau, sdt) {
  if (F[RP.i] && F[RP.i].t > tau) RP.i = 0;
  while (RP.i < F.length - 2 && F[RP.i + 1].t <= tau) RP.i++;
  const a = F[RP.i], b = F[RP.i + 1] || a, k = clamp((tau - a.t) / Math.max(1e-5, b.t - a.t), 0, 1);
  if (a.gx && b.gx) { P1.group.position.x = a.gx[0] + (b.gx[0] - a.gx[0]) * k; P2.group.position.x = a.gx[1] + (b.gx[1] - a.gx[1]) * k; P1.group.updateMatrixWorld(true); P2.group.updateMatrixWorld(true); }   // a highlight is from earlier in the round: they stood somewhere else then
  P1.restore(a.d[0], b.d[0], k); P2.restore(a.d[1], b.d[1], k); P1.afterPose(sdt); P2.afterPose(sdt);
  if (a.ar && b.ar) { ARENA.position.set(a.ar[0] + (b.ar[0] - a.ar[0]) * k, 0, a.ar[1] + (b.ar[1] - a.ar[1]) * k); ARENA.rotation.y = a.ar[2] + (b.ar[2] - a.ar[2]) * k; }
  if (a.r && b.r) ROPES.forEach((R, i) => { const j = i * 4; R.hit = (R.hit || new V3()).set(a.r[j] + (b.r[j] - a.r[j]) * k, a.r[j + 1] + (b.r[j + 1] - a.r[j + 1]) * k, a.r[j + 2] + (b.r[j + 2] - a.r[j + 2]) * k); R.s = a.r[j + 3] + (b.r[j + 3] - a.r[j + 3]) * k; });
}
/* where the camera of the punch stands (s.ic = { p: camera, l: look point, back: unit vector look → camera }). Posed at the contact,
   the search tries a ring of camera yaws about the point between the loser's head and the fist (RPC.yaw steps × RPC.d × RPC.h)
   and takes the cheapest:
   - the loser's face towards the lens: f = his head's forward · direction head → camera; f < RPC.fMin costs a lot (the test wants
     > 0.2), and f away from RPC.fWant (≈ 57° off his face line: three-quarter face, the fist beside it) a little;
   - the side opposite the punching arm (its shoulder's side across the fight line): the other side costs RPC.side — the punch then
     turns his face towards the lens, not away;
   - head and fist inside ±RPC.ndc of the frame (the test: 10 % margins = ±0.8; letterbox bars are 9 %);
   - R-03's cover test on the winner: his head, neck, shoulders, chest and the guard arm (not the punching forearm / fist) nearer
     the lens than the loser's head / the fist and within RPC.r metres of it on screen (RPC.cov per unit of cover);
   - the 4 corner posts across the sight lines (ccGap < CC_R), the camera height inside RPC.y;
   - f past RPC.fMax (straight down his face line = over the winner's shoulder, whose back then hides the fall) costs extra. */
const RPC = { yaw: 48, d: [1.7, 2.05, 2.45], h: [0.12, 0.28, -0.04], fMin: 0.32, fWant: 0.55, fMax: 0.78, side: 1.2, ndc: 0.58, r: 0.13, cov: 9, y: [0.7, 2.1],
  after: [[0.35, 0.7], [0.7, 0.5]] };   // after: [s past the contact, weight] of the cover test as he goes down
const _rpM = new M4(), _rpA = new V3(), _rpB = new V3(), _rpC = new V3();
function rpFist(A, arm, out) { return out.setFromMatrixPosition(A.bones[`CC_Base_${arm}_Mid1`].matrixWorld); }
function rpHeadFwd(D, out) { return out.setFromMatrixColumn(_rpM.multiplyMatrices(D.head.matrixWorld, HEAD.restInvT), 2).normalize(); }
function rpImpactCam(s) {
  const H = s.H, A = H.att, D = H.def, F = REC.frames, L = H.arm === 'L', tEnd = F[F.length - 1].t;
  // R-03's cover test, over the shot: at the contact (the head and the fist) and as he goes (RPC.after: his head, then his chest).
  // The winner's points that may hide it: head, neck, both shoulders, chest, pelvis, the guard arm's forearm and hand (at the
  // contact the punching forearm / fist is the subject, not a cover; later all of him counts)
  const occOf = all => [A.jp[15], A.jp[4], A.jp[2], A.jp[3], new V3().addVectors(A.jp[2], A.jp[3]).multiplyScalar(0.5), new V3().addVectors(A.jp[0], A.jp[1]).multiplyScalar(0.5),
    A.jp[L ? 7 : 5], A.jp[L ? 8 : 6], ...(all ? [A.jp[L ? 5 : 7], A.jp[L ? 6 : 8]] : [])].map(v => v.clone());
  const smp = []; let head, fist, fwd, look, away;
  for (const [dt, w] of [[0, 1], ...RPC.after]) {
    RP.i = 0; rpPose(F, Math.min(tEnd, H.t + dt), 0);
    if (!dt) {
      head = D.headNow.clone(); fist = rpFist(A, H.arm, new V3()); fwd = rpHeadFwd(D, new V3());
      look = head.clone().lerp(fist, 0.5); look.y -= 0.03;   // the middle of head and fist (a body shot: half a metre apart)
      const sh = A.jp[L ? 2 : 3], so = A.jp[L ? 3 : 2]; away = -(Math.sign(sh.z - so.z) || 1);   // z side opposite the punching arm
      smp.push({ tg: [[head, 1], [fist, 0.6]], occ: occOf(false), frame: true });
    } else smp.push({ tg: [[D.headNow.clone(), w], [new V3().addVectors(D.jp[2], D.jp[3]).multiplyScalar(0.5), w * 0.5]], occ: occOf(true) });
  }
  const posts = RINGSET.visible ? ccPostsWorld() : [], ty = Math.tan(camera.fov * Math.PI / 360);
  let best = null, bc = Infinity;
  for (let i = 0; i < RPC.yaw; i++) for (const d of RPC.d) for (const h of RPC.h) {
    const a = i / RPC.yaw * Math.PI * 2, cp = _rpA.set(look.x + Math.sin(a) * d, look.y + h, look.z + Math.cos(a) * d);
    const f = fwd.dot(_rpB.subVectors(cp, head).normalize());
    let c = (f < RPC.fMin ? 30 + (RPC.fMin - f) * 40 : 0) + 2 * Math.abs(f - RPC.fWant) + (f > RPC.fMax ? 4 * (f - RPC.fMax) : 0)
      + (Math.sign(cp.z - look.z) !== away ? RPC.side : 0) + 0.25 * (d - RPC.d[0]);
    if (cp.y < RPC.y[0] || cp.y > RPC.y[1]) c += 5;
    for (const S of smp) for (const [t, w] of S.tg) {
      const n = ccNdc(t, cp, look, _rpC), tx = n.x, tyN = n.y, tz = n.z, o = Math.max(Math.abs(n.x), Math.abs(n.y));
      if (S.frame && o > RPC.ndc) c += 40 * (o - RPC.ndc);
      for (const q of S.occ) { const m = ccNdc(q, cp, look, _rpC); if (m.z >= tz - 0.04) continue;
        const rN = RPC.r / (Math.max(0.05, m.z) * ty), cov = 1 - Math.hypot((m.x - tx) * camera.aspect, m.y - tyN) / rN; if (cov > 0) c += RPC.cov * w * cov; }
      for (const p of posts) { const g = ccGap(p.w, cp, t); if (g < CC_R) c += 10 * w * (1 - g / CC_R); }
    }
    if (c < bc) { bc = c; best = cp.clone(); }
  }
  s.ic = { p: best, l: look, back: best.clone().sub(look).normalize(), cost: bc };
}
function stepReplay(dtReal) {
  if (RP.hold > 0 && dtReal > 0) { RP.hold -= dtReal; dtReal = 0; }   // R-04: a recorded hit-stop freezes the replay too (dtReal = 0 also keeps the watchdog quiet)
  const s = RP.segs[RP.seg], F = s.F || REC.frames, prev = RP.tau;
  // s.F: a clip of its own (highlights); s.rf: a rate that follows the replay time (slow motion at the impact); s.hit: R-15's stop + ease-in
  let rate = s.rf ? s.rf(RP.tau) : s.rate;
  if (s.hit != null && RP.ramp >= 0) { rate = RPK.r0 + (1 - RPK.r0) * sstep(0, RPK.ramp, RP.ramp); RP.ramp += dtReal; }
  RP.tau = Math.min(s.to, RP.tau + dtReal * rate);
  if (s.hit != null && RP.ramp < 0 && prev < s.hit && RP.tau >= s.hit) { RP.tau = s.hit; RP.hold = Math.max(RP.hold || 0, RPK.freeze); RP.ramp = 0; }   // the contact frame: stop there
  const sdt = RP.tau - prev; rpPose(F, RP.tau, sdt);
  for (const e of REC.events) if (e.t > prev && e.t <= RP.tau) {
    if (e.wear) { wearEvent(e); continue; }   // a hat flies off / glasses break again (04e_wardrobe.js)
    const F = e.who ? P2 : P1; FX.spawn(e.pos, e.dir, e.power); if (e.dent) F.flesh.dent(...e.dent); if (e.mist) FX.mist(e.pos, e.dir, e.power, e.mist);
    if (e.spray) F.flesh.spray(e.spray.map(i => F.flesh.wounds[i]).filter(Boolean), e.dir, e.power, F);
    if (e.blocked) sfx.block(clamp(e.power * 2, 0.3, 1.4)); else sfx.thud(e.power * 0.7);
    if (e.knux) sfx.knux(e.power * 0.7, e.blocked);   // issue 52: the metal rings again in the replay
    // R-04: the same kick, lens push, flash and freeze as when it happened (the freeze holds the replay clock, RP.hold)
    shakeHit(e.sh ?? 0.01 + 0.02 * e.power, e.dir, !!e.fov); FX.flash(e.fp || e.pos, e.dir, e.bf || e.power, !!e.blocked); if (e.hs) RP.hold = Math.max(RP.hold || 0, e.hs);
    EVT.emit('hit', { pos: e.pos, power: e.power, replay: true }); }
  RP.wd = sdt > 1e-6 || dtReal === 0 ? 0 : (RP.wd || 0) + dtReal;   // a replay whose clock stopped (bad segment) must not hang the game
  if (RP.tau >= s.to) nextSeg(); else if (RP.wd > 1.5 && !s.enter) { RP.wd = 0; endReplay(); }
  return sdt;
}
function endReplay() {
  if (RP.hl) return endHighlights();
  rpCaption(null); const F = REC.frames; if (F.length) { const l = F[F.length - 1]; P1.restore(l.d[0], l.d[0], 0); P2.restore(l.d[1], l.d[1], 0); if (l.gx) { P1.group.position.x = l.gx[0]; P2.group.position.x = l.gx[1]; P1.group.updateMatrixWorld(true); P2.group.updateMatrixWorld(true); } }
  G.loser.frozen = true; G.loser.rag.on = false; G.winner.simReset = true; G.loser.simReset = true;
  if (NET.role) { $('rec').hidden = true; $('bar-t').hidden = $('bar-b').hidden = true; return netResult(); }   // P2P: the host played the replay (streamed to the guest), then the shared result
  G.state = 'result'; $('rec').hidden = true; $('bar-t').hidden = $('bar-b').hidden = true;
  const win = G.winner === P1; $('r-title').textContent = win ? 'Победа' : 'Нокаут'; $('r-title').className = 'rt ' + (win ? 'win' : 'lose');
  $('r-sub').textContent = `${win ? 'соперник на полу' : 'ты на полу'} · счёт ${G.wins} : ${G.losses}`;
  if (!storyOut(win)) resultOpen();   // issue 51: a story bout plays its outro dialog first, the result screen after it
}

/* ───────── hits ───────── */
/* R-04 — the weight of a hit: the freeze, the camera, the flash.
   was: G.hitstop = min(0.04, 0.012 + 0.03·(power − 0.55)) and only on a clean shot with power > 0.55 (jab / cross: no freeze at all,
   the biggest hook 0.04 s), nothing on a block; the camera jittered at random on both axes; no lens push, no flash.
   now: a clean hit 0.03 → 0.11 s over power 0.3 → 1.4 (eased, ^0.75, so a clean cross ≈ 0.065 s reads as a hit, not a tap),
   a counter or a power shot ×1.2; a block 0.006 → 0.02 s by the raw force (≤ 0.02); a flurry keeps it short: the freezes of the
   last 2 s (real time, both men's hits) share a budget of 0.2 s, so 4 quick hits never stop the game longer than ≈ 0.22 s together
   (the loop rounds each freeze to whole frames: ± half a frame a hit).
   fovP / fov / fovT: a clean hit above power 0.8 narrows the lens by 2° for 80 ms (camKick). */
const HITK = { p0: 0.3, p1: 1.4, hs0: 0.03, hs1: 0.11, ease: 0.75, bonus: 1.2, blk0: 0.006, blk1: 0.014, blkMax: 0.02, win: 2, budget: 0.2, fovP: 0.8, fov: 2, fovT: 0.08 };
const HS_LOG = [];   // [G.real, seconds granted] of the recent freezes
function hitStop(power, blocked, bonus) {
  let hs = blocked ? Math.min(HITK.blkMax, HITK.blk0 + HITK.blk1 * clamp(power / 1.6, 0, 1))
    : (HITK.hs0 + (HITK.hs1 - HITK.hs0) * Math.pow(clamp((power - HITK.p0) / (HITK.p1 - HITK.p0), 0, 1), HITK.ease)) * (bonus ? HITK.bonus : 1);
  while (HS_LOG.length && (HS_LOG[0][0] < G.real - HITK.win || HS_LOG[0][0] > G.real)) HS_LOG.shift();
  const used = HS_LOG.reduce((a, e) => a + e[1], 0);
  hs = clamp(HITK.budget - used, 0, hs); if (hs > 0) HS_LOG.push([G.real, hs]);
  return hs;
}
const EV_AIM = new V3();
const dodging = d => !!d && d.t > DODGE.from && d.t < d.end;
const evades = (att, n, d) => !!d && (att.bodyShot ? d.type === 'lean' : EV[n].includes(d.type));
/* R-18: with the baton (04k_baton.js) the knuckle() point is on the shaft, but the IK (Fighter.pose) moves the middle knuckle —
   so the hand's target is pulled back by the shaft's offset and the shaft, not the fist, arrives on the face */
function aimFor(att, def) { const a = aimAt(att, def); if (a && att.gear.baton && att.aimArm === BATON.arm) a.sub(batonOff(att, _v4)); return a; }
function aimAt(att, def) {
  if (!att.cur) return null; const n = att.cur, d = def.dodge;
  if (BAG.on) return def === P2 ? bagAim(att) : null;   // the heavy bag: the leather, wherever it has swung to
  if (att.bodyShot) return att.aimV.copy(def.ribs[att.ribIdx].w);
  // aimed at the spot he has left while the dodge holds, then the fist finds the head again
  const ev = d && d.t > 0.03 && evades(att, n, d), c = ev ? EV_AIM.lerpVectors(def.headNeutral, def.headNow, sstep(d.end, d.end + 0.1, d.t)) : def.headNow, kn = att.knuckle(_v5);
  // a point 2 cm inside the face on the side the fist comes from (uppercut: under the chin)
  const dir = _v6.copy(kn).sub(c); dir.y *= 0.35; dir.normalize();
  const P = PUNCH[n], gp = att.gear.spar ? 0.06 : 0;   // boxing gloves: the padding is in front of the knuckles, so the hand stops that much earlier (bare fists: 0)
  if (P.type === 'upper') return att.aimV.copy(c).addScaledVector(dir, 0.04 + gp).add(_v4.set(0, -0.1, 0));
  if (P.type === 'over') { const k = clamp((att.act[n].time - P.impact + 0.16) / 0.16, 0, 1); return att.aimV.copy(c).addScaledVector(dir, 0.07 + gp).add(_v4.set(0, 0.26 * (1 - k), 0)); }   // loops over the top
  att.aimV.copy(c).addScaledVector(dir, 0.07 + gp);
  if (att.wide > 0) {   // tired: loops out wide early, then misses by a few centimetres
    const k = clamp((att.act[n].time - P.impact + 0.16) / 0.16, 0, 1), side = _v4.set(0, 0, 1).transformDirection(att.group.matrixWorld).multiplyScalar(P.arm === 'L' ? 1 : -1);
    att.aimV.addScaledVector(side, 0.18 * att.wide * (1 - k)).add(att.aimJit);
  }
  return att.aimV;
}
const JAW = { c: new V3(0, -0.115, 0.035), r: 0.06 };   // jaw/chin in the head frame (m)
function nearMiss(att, def) {   // how far (m) the knuckles are from his skin (head or the target rib)
  const kn = att.knuckle(_v5);
  if (att.bodyShot) return Math.max(0, kn.distanceTo(def.ribs[att.ribIdx].w) - 0.1);
  const l = _v6.copy(kn).applyMatrix4(def.headFrameInv), R = HEAD.R, q = Math.sqrt((l.x / R.x) ** 2 + (l.y / R.y) ** 2 + (l.z / R.z) ** 2);
  return Math.max(0, Math.min((q - 1) * R.z, l.distanceTo(JAW.c) - JAW.r - 0.03));
}
const grazes = (att, name) => nearMiss(att, att.other) < (PUNCH[name].type === 'upper' ? DODGE.grazeUp : DODGE.graze);
/* he dodged this punch: it went through the place his head (or rib) has just left. Without touch there is nothing for resolveHit to see */
function noteSlip(att, name) {
  const def = att.other; if (att.slipped || BAG.on || !dodging(def.dodge) || !evades(att, name, def.dodge)) return;
  att.slipped = att.bodyShot ? nearMiss(att, def) < DODGE.slipBody : att.knuckle(_v5).distanceTo(def.headNeutral) < DODGE.slip;
}
/* the end of a swing in either contact mode: a touch, a dodge, a graze or thin air */
function landPunch(att, name, contact) {
  if (contact || att.other.ko) resolveHit(att, name, contact);
  else if (att.slipped) slipPunch(att, att.knuckle(new V3()));
  else if (grazes(att, name)) resolveHit(att, name, null);
  else whiffPunch(att);
}
function slipPunch(att, pos) {
  const def = att.other, fresh = def.counterUntil <= G.t;
  att.whiff = true; def.counterUntil = G.t + 1.0; popup(pos, 'уклон', 'dodge'); sfx.whoosh(); if (def.fs) def.fs.eva++;
  if (def === P1 && fresh) { G.slow = 0.4; G.slowT = 0.3; }   // one slow beat per opening, not one per punch of his combo
}
function whiffPunch(att) {
  att.whiff = true; att.fs && 0; sfx.whoosh(); att.stamina = Math.max(0, att.stamina - 3);   // a missed punch costs more than a landed one
  if (att === P1) popup(att.knuckle(new V3()), 'мимо', 'dodge');
}
function contactTest(att, def) {
  if (BAG.on) return bagContact(att);
  const kn = att.knuckle(_v5);
  if (att.bodyShot) { const r = def.ribs[att.ribIdx].w; return kn.distanceTo(r) < 0.1 ? r.clone() : null; }
  const l = _v6.copy(kn).applyMatrix4(def.headFrameInv), R = HEAD.R, gm = att.gear.spar ? 0.07 : 0,   /* boxing glove: ≈ 4 cm of padding in front of the knuckles + his headgear */ x = l.x / (R.x + 0.032 + gm), y = l.y / (R.y + 0.028 + gm), z = l.z / (R.z + 0.032 + gm), q = x * x + y * y + z * z;   // the knuckle bone sits ~3 cm inside the fist's skin
  if (q >= 1) {   // the jaw hangs below the skull ellipsoid: a hook or uppercut finds it there
    const dj = l.distanceTo(JAW.c); if (dj > JAW.r + 0.032) return null;
    return l.sub(JAW.c).setLength(JAW.r).add(JAW.c).applyMatrix4(def.headFrame);
  }
  l.multiplyScalar(0.92 / Math.sqrt(q)); return l.applyMatrix4(def.headFrame);   // contact on the skin under the knuckles
}
/* follow-up shots: while he is going down (the first second of a knockdown or knockout, head still above the waist of a standing
   man) the punches you already had loaded can still land — the ragdoll takes the impulse, the face takes the damage */
function followOK(att) {
  const def = att.other, ko = G.state === 'ko' && G.winner === att, kd = G.state === 'kd' && G.kd && G.kd.att === att && !G.kd.down;
  if (!(ko || kd) || BAG.on || !def.rag.on || !def.rag.world) return false;
  return G.t - (ko ? G.koT : G.kd.t0) < 1.3 && def.headNow.y > 0.6;
}
function followHit(att, name, contact) {
  const def = att.other, P = PUNCH[name], knux = !!att.gear.knux;
  if (!contact && nearMiss(att, def) > 0.08) return whiffPunch(att);
  const pos = contact ? contact.clone() : def.headNow.clone(), power = clamp(P.dmg / 18, 0.3, 1.2) * Math.min(1.3, att.punchK ?? 1);
  const dir = _v1.copy(def.headNow).sub(att.headNow).setY(P.type === 'upper' ? 0.5 : P.type === 'over' ? -0.3 : 0.05).normalize().clone();
  // impulse into the ragdoll's head and neck (the ragdoll lives in his group's frame)
  const R = def.rag, qi = _qa.copy(def.group.quaternion).invert(), pl = def.group.worldToLocal(pos.clone());
  for (const [k, J] of [['head', 9 + 9 * power], ['neck', 3 * power], ['chest', 2 * power]]) { const d = R.by[k]; if (!d || !d.body || !d.body.invMass) continue;
    const b = d.body, Jl = _v2.copy(dir).applyQuaternion(qi).multiplyScalar(J), r = _v3.set(pl.x - b.position.x, pl.y - b.position.y, pl.z - b.position.z).multiplyScalar(k === 'head' ? 1 : 0); b.applyImpulse(Jl, r); }
  const fr = def.flesh.onHit(pos, dir, power, name, false, def, knux), ev = { t: G.t, pos: fr.skin, dir, power, who: def === P1 ? 0 : 1, dent: fr.dent, knux: knux ? 1 : 0 };
  const sp = def.flesh.wounds.filter(w => w.p.distanceTo(fr.dent[0]) < 0.06 * def.flesh.U); if (sp.length || fr.spray.length) { const s2 = fr.spray.length ? fr.spray : sp; def.flesh.spray(s2, dir, power, def); ev.spray = s2.map(w => def.flesh.wounds.indexOf(w)); }
  def.face.hit && def.face.hit(power, true, fr.skin); FX.spawn(fr.skin, dir, power); { const bl = Math.min(1, def.flesh.wounds.reduce((a, x) => a + x.sev, 0) * 0.8); if (bl > 0.12) { FX.mist(fr.skin, dir, power, bl); ev.mist = bl; } } REC.events.push(ev);
  const fd = P.dmg * DMG_K * (knux ? KNUX.dmg : 1) * (batonArm(att, name) ? BATON.dmg : 1);
  if (att.fs) { att.fs.land++; att.fs.dmg += fd; } if (G.state === 'kd') { def.hp = Math.max(0, def.hp - fd); G.kd.up += 0.8; }
  att.lastLand = G.t; sfx.thud(power, false); if (knux) sfx.knux(power, false); EVT.emit('hit', { pos, power }); G.hitstop = 0.02 + 0.02 * power;
  ev.sh = Math.round((0.02 + 0.03 * power) * 1000) / 1000; shakeHit(ev.sh, dir, false); FX.flash(fr.skin, dir, power, false);   // R-04: the kick along the punch + the flash
  popup(fr.skin.clone().add(_v4.set(0, 0.15, 0)), 'добил', 'crit');
}
function resolveHit(att, name, contact) {
  if (window.__tutOn) return;   // (issue 45) the tutorial: nobody takes damage, no cuts / knockdown / KO
  const def = att.other; if (def.ko || G.state !== 'fight') { if (followOK(att)) followHit(att, name, contact); return; }
  if (BAG.on) { if (att === P1) bagHit(att, name, contact); return; }
  const P = PUNCH[name], d = def.dodge, evading = dodging(d), body = att.bodyShot, knux = !!att.gear.knux;
  const blind = injEye(def, att, name);   // issue 88: his eye on that side is closing (INJ, 03_flesh_face.js)
  const evaded = evading && evades(att, name, d) && !(blind > 0 && rr() < INJ.eyeEva * blind);
  // contactTest hands back the shared temp _v6 (overwritten in takeHit before a block's sweat / flash / replay event used it): copy it
  let pos = contact ? contact.clone() : (body ? def.ribs[att.ribIdx].w.clone() : def.headNow.clone().add(_v3.copy(att.knuckle(_v4)).sub(def.headNow).setLength(0.1)));
  if (evaded) { slipPunch(att, pos); return; }
  let dmg = P.dmg * (att.dmgMul || 1) * (1 + 0.06 * SK(att, 'pow')) * (att.sig && sigOf(name) === att.sig ? 1.12 : 1) * (1 - 0.05 * SK(def, 'chin')); const counter = att.counterUntil > G.t; if (counter) { dmg *= 1.5; att.counterUntil = 0; }
  // walking onto a punch: the target's own momentum adds to the impact (a man hit while throwing is hit hardest)
  const caught = def.cur && !def.resolved && !(def.blockW > 0.55); if (caught) dmg *= 1.25;
  if (att.adv > 0.04) dmg *= 1.08;   // stepping in behind it
  dmg *= att.punchK ?? 1; if (evading) dmg *= 1.35; if (body) dmg *= 0.8;
  if (knux) dmg *= KNUX.dmg;   // issue 52: a punch with the knux on hits harder (only when worn and allowed)
  if (batonArm(att, name)) dmg *= BATON.dmg;   // R-18: the patrolman's baton (04k_baton.js)
  const stamBefore = def.stamina;
  const guardBroken = (def.guardDown || 0) > G.t;   // the next punch after a break gets through clean (issue 41)
  const blocked = !guardBroken && (contact?.guard || (def.blockW > 0.55 && (!def.cur || def.dodge)));   // a raised guard covers him wherever the fist gets between the gloves: judged by the glove alone, half the punches went through it
  // The raw force of the shot before the guard eats it: it drives the recoil, the breath it costs, the nod and the break.
  // `power` below is computed from the reduced damage, so without this every block would read as the same light jab.
  const bforce = clamp(P.dmg / 18 * (att.punchK ?? 1) * (att.dmgMul || 1) * (counter ? 1.5 : 1), 0.25, 1.6);
  const isPow = !!att.heavy, isHook = P.type === 'hook';
  const breakIt = blocked && def.stamina < BLK.breakSta * (knux ? KNUX.brk : 1) && (isPow || isHook);   // issue 52: the metal gets through the guard sooner
  const sag = blocked ? blkSag(def) : 0;   // < 20 % stamina: gloves at the chin, up to ×2 damage leaks through
  if (blocked) {
    dmg *= (body ? 0.6 : P.type === 'upper' ? 0.55 : 0.18) * (1 + sag) * (body ? 1 : 1 + INJ.eyeLeak * blind);   // was a flat ×0.18 / ×0.55 / ×0.6; issue 88: he doesn't see it coming round on his blind side
    def.stamina = Math.max(0, def.stamina - clamp(1.5 + 6.5 * bforce, 3, 12));   // was a flat 7, now ∝ the shot, 3…12
    def.sp.bk.v += (0.5 + bforce) * 1.9;   // gloves spring back onto the face; the head / trunk follow in pose()
    if (isPow) def.knock = (def.knock || 0) + 0.7 * bforce;   // a power shot takes a short step back
    if (breakIt) { def.guardDown = G.t + BLK.downT; def.brkT0 = G.t; def.blockW = 0; }
  }
  dmg *= (att === P1 ? DIFFS[G.diff].toAI : DIFFS[G.diff].toMe) * ((window.__tw || {}).dmgK ?? DMG_K) * (sparOn() ? 0.6 : 1) * (pvp('glass') ? 2.2 : pvp('blood') ? 1.25 : 1);   // 16 oz and a helmet; P2P modes (00a_net_state.js)
  if (window.__dmgLog) window.__dmgLog.push([def === P1 ? 1 : 2, +dmg.toFixed(1), name, counter ? 'C' : '', caught ? 'K' : '', blocked ? 'B' : '', evading ? 'E' : '', +G.t.toFixed(1)]);
  if (att === P2) aiMemHit(blocked);   // R-10: three in a row on his guard → the AI waits for his counter (08_ai_flow.js)
  if (att.fs) { if (blocked) att.fs.blk++; else { att.fs.land++; if (P.type !== 'straight' || name === 'cross') att.fs.pow++; if (att.sig && sigOf(name) === att.sig) att.fs.sig++; } att.fs.dmg += dmg; }
  def.hp = Math.max(0, def.hp - dmg); def.hpCap = Math.max(def.hp, def.hpCap - dmg * (blocked ? 0.15 : 0.4)); def.hitT = G.t; if (G.rd) G.rd[att === P1 ? 0 : 1] += blocked ? dmg * 0.3 : dmg;
  const fwd = Math.sign(def.group.position.x - att.group.position.x), dir = new V3(fwd, 0.15, 0);
  if (P.type === 'hook') { dir.copy(_v1.set(P.arm === 'L' ? -1 : 1, 0.1, 0.35).transformDirection(att.group.matrixWorld)); }
  else if (P.type === 'upper') dir.set(fwd * 0.4, 1, 0);
  else if (P.type === 'over') dir.set(fwd, -0.45, 0);
  dir.normalize();
  const power = clamp(dmg / (18 * ((window.__tw || {}).dmgK ?? DMG_K)), 0.2, 1.6), blood = !blocked && (def.hp < 62 || dmg >= 14 || pvp('blood'));
  // ── issue 44: the series + the reaction descriptor handed to takeHit ──
  // A clean hit inside REACT.gap of the last one compounds (×1.0 → ×1.3 → ×1.6); a block keeps its own 1.2 recoil.
  let combo = 0, mult = 1;
  if (!blocked) {
    if (G.t - (def.rxLast ?? -9) <= REACT.gap) def.rxN = (def.rxN || 0) + 1; else def.rxN = 1;
    def.rxLast = G.t; combo = def.rxN;
    mult = Math.min(1 + REACT.step * (combo - 1), REACT.max);
  }
  // R-10: a punch thrown on an empty tank (punchK 0.45 at 0 stamina, 05_fighter.js startPunch) staggers less — the stun after it is
  // ×REACT.tired … ×1 (punchK 0.45 … 0.85). Was ×1 always: a gassed man mashing arm punches stun-locked a fresh one
  const rx = { mult, combo, heavy: !!isPow, power, rib: att.ribIdx | 0, stunK: lerp(((window.__tw || {}).tired ?? REACT.tired), 1, sstep(REACT.gas, 0.85, att.punchK ?? 1)) };
  // a feeler jab (light, clean, no power): a nod + a blink only — it must not rock him back a step (issue 44 / req. 4)
  const light = !blocked && !body && !isPow && power < REACT.light;
  if (!blocked) { const was = def.daze; def.daze = Math.min(1, def.daze + power * 0.13 + (def.hp < 30 ? 0.1 : 0)); if (was < 0.55 && def.daze >= 0.55) popup(_v4.copy(def.headNow).add(_v5.set(0, 0.25, 0)), 'поплыл', 'crit'); }
  if (breakIt) popup(_v4.copy(pos).add(_v5.set(0, 0.18, 0)), 'блок пробит', 'crit');
  else if (blocked) popup(pos, 'блок', 'dodge');
  // direction: how the knuckles were travelling at contact
  { const kn = att.knuckle(_v4); if (att.kOld) { _v3.copy(kn).sub(att.kOld); if (_v3.lengthSq() > 1e-6) dir.lerp(_v3.normalize(), 0.6).normalize(); } }
  // R-10: a body shot thrown on an empty tank takes about half the breath (×0.5 at stunK 0.35; was 18 always)
  if (body) { def.stamina = Math.max(0, def.stamina - 18 * Math.min(1, rx.stunK + 0.15)); popup(pos, 'по корпусу', 'dodge'); }
  if (body && !blocked && def.flesh.ribs + INJ.ribHit * power > 0.45 && !def.flesh.said.ribs) { def.flesh.said.ribs = true; popup(_v4.copy(def.headNow).add(_v5.set(0, 0.3, 0)), 'рёбра отбиты', 'crit'); }   // issue 88 (onHit adds the ribs below)
  // debug hook (issue 41): one row per punch that lands on a guard
  if (blocked && window.__blk && window.__blk.log) window.__blk.log.push({
    kind: name, pow: !!isPow, dmg: +dmg.toFixed(2),
    stamBefore: +stamBefore.toFixed(1), stamAfter: +def.stamina.toFixed(1), broken: !!breakIt });
  def.lastContact = pos.clone();
  if (caught) {   // his own punch: knocked off line if it was early, landing weakened if it was nearly there
    const dp = PUNCH[def.cur], td = def.act[def.cur].time;
    // R-10: an arm punch thrown on empty (rx.stunK < 0.6) no longer knocks his punch off line or weakens it; and the «nearly there» one really
    // goes on now (rx.keep) — takeHit used to drop every unresolved punch, so the ×0.55 below never landed
    if (rx.stunK < 0.6) rx.keep = true;   // a gassed arm punch: his own goes through as it was
    else if (td < dp.impact - 0.1 || power > 1.0) { def.cancelPunch(); popup(_v4.copy(def.headNow).add(_v5.set(0, 0.2, 0)), 'сбил', 'dodge'); }
    else { def.dmgMul = 0.55; rx.keep = true; }
  }
  if (G.t - (att.lastLand || -9) < 0.2 || G.t - (def.lastLand || -9) < 0.2) { if (!G.tradeT || G.t - G.tradeT > 1) { G.tradeT = G.t; popup(_v4.lerpVectors(att.headNow, def.headNow, 0.5).add(_v5.set(0, 0.3, 0)), 'размен!', 'crit'); G.slow = 0.3; G.slowT = 0.35; } }
  // the step back grows with the series (a clean shot is scaled by `mult`); from the 2nd hit on he also starts retreating.
  // A light jab takes no step at all (only a nod + a blink); a power / series shot does.
  att.lastLand = G.t; def.knock = (def.knock || 0) + (blocked ? 0.25 : light ? 0 : mult) * power * (body ? 0.6 : 1) + (combo >= 2 ? REACT.backStep * (combo - 1) : 0);
  def.takeHit(dir, blocked ? power * 0.35 : power, name, pos, body, blocked, rx);
  // how a man reacts depends on what hit him: a single hard one → a step back and a head shake; three landing inside ~1.5 s →
  // he stops punching, covers up and gets out of the corner of it (sideways, back)
  if (!blocked) {
    def.hitLog = (def.hitLog || []).filter(t => G.t - t < 1.6); def.hitLog.push(G.t);
    if (power > 0.85 && !body && rr() < 0.7) def.shakeT = G.t;
    if (def === P2) {
      // R-10: against a man who never defends (aiOpen, 08_ai_flow.js) shelling up under his volume loses — he fires back instead
      const open = aiOpen() * aiRead();
      if (def.hitLog.length >= 3 && open > 0.3) { if (rr() < open * AI_MEM.oShell) AI.t = Math.min(AI.t, 0.1); }
      else if (def.hitLog.length >= 3 && rr() < 0.75) { const T = 0.8 + rr() * 0.7; def.shellT = G.t + T; AI.blockUntil = Math.max(AI.blockUntil, G.t + T); AI.backT = G.t + T + 0.3; AI.lat = (rr() < 0.5 ? -1 : 1) * 0.9; AI.latT = T; AI.t = Math.max(AI.t, T); }
      else if (power > 0.9) AI.backT = G.t + 0.5 + rr() * 0.4;
    } else if (def.hitLog.length >= 3) def.shellT = G.t + 0.45;
  }
  const ev = { t: G.t, pos, dir, power, who: def === P1 ? 0 : 1, blocked, knux: knux ? 1 : 0 };
  if (!blocked && !body) wearHit(def, pos, dir, power);   // hats fly off, glasses crack (04e_wardrobe.js)
  if (!blocked) {
    const fr = def.flesh.onHit(pos, dir, power, name, body, def, knux); ev.dent = fr.dent; ev.pos = pos = fr.skin;
    // blood comes out of the wounds (an old cut reopens, the nose runs) — never out of thin air
    const sp = blood || fr.cut || fr.nose ? fr.spray.length ? fr.spray : def.flesh.wounds.filter(w => w.p.distanceTo(fr.dent[0]) < 0.05 * def.flesh.U) : [];
    if (sp.length) { def.flesh.spray(sp, dir, power, def); ev.spray = sp.map(w => def.flesh.wounds.indexOf(w)); }
    { const bl = body ? 0 : Math.min(1, def.flesh.wounds.reduce((a, x) => a + x.sev, 0) * 0.8); if (bl > 0.12 && power > 0.35) { FX.mist(fr.skin, dir, power, bl); ev.mist = bl; } }
    // his blood on your hand: a punch that lands on a bleeding face comes back red (bare knuckle)
    const bleeding = def.flesh.wounds.some(w => w.p.distanceTo(fr.dent[0]) < 0.06 * def.flesh.U) || sp.length;
    if (bleeding && !body) {
      const A = P.arm, Fl = att.flesh, hb = att.bones[`CC_Base_${A}_Mid1`], hw = _v4.setFromMatrixPosition(hb.matrixWorld);
      const hi = att.body.skeleton.bones.findIndex(b => b.name === `CC_Base_${A}_Hand`); if (hi >= 0) Fl.smear(Fl.skinAt(hw, hi, T.bodyV).p, 0.35, Fl.downIn(hi), 0.012);
      att.wrapU.uWB.value[A === 'L' ? 'x' : 'y'] = Math.min(1, att.wrapU.uWB.value[A === 'L' ? 'x' : 'y'] + 0.22);
    }
    // issue 88: the first time an injury shows, one caption names it (later cuts: the short one)
    const said = def.flesh.said, cap = t => popup(_v4.copy(pos).add(_v5.set(0, 0.12, 0)), t, 'crit');
    if (fr.cut) { cap(said.cut ? 'рассечение' : fr.brow ? 'рассечение над глазом' : 'рассечена скула'); said.cut = true; }
    else if (fr.broke) cap('сломан нос');
    else if (fr.nose && !said.nose) { said.nose = true; cap('разбит нос'); }
    else if (fr.eye) cap('глаз заплывает');
  }
  // the flash: on the skin for a clean hit, at the knuckles for a block (the point on his head is behind the gloves)
  // (a block's flash goes by the raw force of the shot, bforce: its `power` is what got through the guard)
  const fp = blocked ? att.knuckle(new V3()) : pos; if (blocked) { ev.fp = fp; ev.bf = Math.round(bforce * 1000) / 1000; }
  FX.spawn(pos, dir, blocked ? power * 0.4 : power); FX.flash(fp, dir, blocked ? bforce : power, blocked); REC.events.push(ev);
  // R-04: the freeze follows the weight of the shot (hitStop above), a breath of slow motion only on the really big ones;
  // the camera kicks along the punch, a big clean one also pushes the lens in 2° (shakeHit, 10_camera_layout.js)
  const hs = hitStop(blocked ? bforce : power, blocked, counter || isPow); G.hitstop = Math.max(G.hitstop, hs);
  if (!blocked && power > 1.05 && G.slowT <= 0.02) { G.slow = 0.6; G.slowT = 0.06; }
  const sh = 0.012 + 0.03 * power + (breakIt ? 0.02 : 0), fov = !blocked && power > HITK.fovP;
  shakeHit(sh, dir, fov);
  ev.hs = Math.round(hs * 1000) / 1000; ev.sh = Math.round(sh * 1000) / 1000; if (fov) ev.fov = 1;   // the same values for the replay and the P2P guest
  if (window.__hsLog) window.__hsLog.push({ att: att === P1 ? 1 : 2, t: +G.t.toFixed(3), real: +G.real.toFixed(3), name, power: +power.toFixed(3), blocked, counter, pow: isPow, hs: ev.hs, sh: ev.sh, fov });
  if (blocked) sfx.block(bforce, breakIt ? 1.8 : 1); else sfx.thud(power, body);   // dull/short on gloves, louder on a break
  if (knux) sfx.knux(power, blocked);   // issue 52: the brass ring over the punch
  EVT.emit('hit', { pos, power, blocked });
  // R-05: chip damage (< 3, mostly into the guard) has no number; a counter is red and the biggest, a clean power shot gold
  if (Math.round(dmg) >= POP.min) popup(pos, String(Math.round(dmg)), counter ? 'ctr' : isPow && !blocked ? 'crit' : 'hit');
  // feel it: the screen edge flushes red when you are hit, the phone kicks on what you land and harder on what you take
  if (def === P1 && !blocked) { const h = $('hurt'); if (h) { h.style.setProperty('--k', power); h.classList.remove('on'); void h.offsetWidth; h.classList.add('on'); } }
  try { if (navigator.vibrate) navigator.vibrate(blocked ? 8 : def === P1 ? 25 + 40 * power : 10 + 18 * power); } catch (e) {}
  const hb = $(def === P1 ? 'hpb1' : 'hpb2'); hb.classList.remove('hit'); void hb.offsetWidth; hb.classList.add('hit');
  if (def.hp <= 0) return knockout(att, def, dir, power, name, fwd, false, body);
  // to the body: a hook into the liver (right side, i.e. his left hook) shuts him down a beat later — vagal reflex, legs go, he folds
  // and can't get his breath; a straight shot into the solar plexus knocks the wind out of him (bent over a second or two)
  if (body && !blocked && G.state === 'fight' && !window.__noKD) {
    const liverSide = name === 'hookL' || (name === 'jab' && rr() < 0.3);
    if (liverSide && rr() < clamp((power - 0.55) * 0.6 + (1 - def.hp / 100) * 0.25 + (counter ? 0.15 : 0), 0, 0.45)) { def.liver = { t: G.t + 0.5 + rr() * 0.7, t0: G.t, att, dir: dir.clone(), name, fwd }; def.cancelPunch(); def.flesh.ribs = Math.min(1, def.flesh.ribs + 2 * INJ.ribHit); popup(_v4.copy(def.headNow).add(_v5.set(0, 0.25, 0)), 'печень', 'crit'); }
    else if (P.type === 'straight' && rr() < 0.3 * power) { def.wind = G.t + 1.0 + rr() * 1.2; def.cancelPunch(); }
  }
  // knockdowns and "his legs went": a clean shot to an already shaken, tiring man can put him down without putting him out
  if (!blocked && !body && G.state === 'fight' && !window.__noKD) {
    // a fresh man is very rarely dropped by one shot: knockdowns come from accumulated damage (or a clean counter)
    // R-10: + walking onto it (caught) and + an empty tank (no legs left under him) — REACT.kdCaught / kdGassed (were 0)
    const sev = power * 0.85 + def.daze * 0.55 + (counter ? 0.3 : 0) + (1 - def.hp / 100) * 0.45 + (evading ? 0.2 : 0) - 0.6 * (def.hp / 100) ** 2 - 0.05 * SK(def, 'chin')
      + (caught ? REACT.kdCaught : 0) + REACT.kdGassed * (1 - sstep(0, 20, def.stamina));
    if (rr() < clamp((sev - KDR.at) * KDR.k, 0, KDR.max)) return knockdown(att, def, dir, power, name, fwd, sev);
    if (sev > 0.85 && rr() < 0.55) { def.wobble = Math.max(def.wobble, 0.9 + 0.9 * rr()); popup(_v4.copy(def.headNow).add(_v5.set(0, 0.25, 0)), 'повело', 'crit'); }
  }
}
/* (issue 46) which way he goes down is read off the punch, not rolled afresh: an uppercut snaps the head back
   and he lands on his back, a hook twists him onto his side, an overhand / a body shot folds him forward.
   Deterministic so the count and the camera push-in are the same for a given punch; the ragdoll adds the variation. */
function koFall(name, body) {
  const T = (PUNCH[name] || {}).type || 'straight';
  if (body) return 'fwd';
  if (T === 'upper') return 'back';
  if (T === 'hook') return 'side';
  if (T === 'over') return 'fwd';
  return 'back';
}
/* 0…1 for the get-up bar: the count that has passed plus the player's mashing, over how long he is out (07b/12_ui.js) */
function kdProgress(K) {
  const frac = K.n > 0 ? clamp(G.t - (K.nT - 1), 0, 1) : 0;
  return clamp((K.n + frac + K.mash) / K.up, 0, 1);
}
/* knockdown: down but conscious — a knee taken, or a flash fall. The referee counts (BKFC: 10 s to stand; the other man to a neutral spot) */
function knockdown(att, def, dir, power, name, fwd, sev, kind, bodyArg) {
  if (pvp('kd1') || storyDrop(def)) return knockout(att, def, dir, power, name, fwd, true, bodyArg);   // P2P «Первый нокдаун»: the first fall ends it; R-18: so does the story rule «уронить»
  if (att.fs) att.fs.kd++;
  G.state = 'kd'; def.kdCount = (def.kdCount || 0) + 1; if (G.rkd) G.rkd[def === P1 ? 0 : 1]++;
  const body = !!bodyArg || kind === 'liver';
  const type = kind || window.__kdType || (body ? 'liver' : (sev > 1.8 || rr() < 0.4 ? 'fall' : 'knee'));
  // how long he stays down: the harder the shot and the more knockdowns already, the longer; past 9 he won't beat the count
  let up = KDR.up + (sev - 1) * 3 + (def.kdCount - 1) * 1.5 + (1 - def.hp / 100) * 3.2 + rr() * 1.5;
  if (type === 'knee') up = Math.min(up, 7.5);
  if (type === 'liver') up = 5 + (1 - def.hp / 100) * 4 + rr() * 3.5;   // a liver shot often keeps a man down past ten
  G.kdHit = koMark(att, def, name, body, G.t);   // R-15: a count-out replays this punch
  AI.fol = 0; G.kd = { def, att, t0: G.t, type, n: 0, nT: 0, down: false, fallSnd: false, up: clamp(up, 2, 11.5), mash: 0, done: false };
  def.cur = null; def.dodge = null; def.blocking = false; Q.length = 0; def.daze = Math.max(def.daze, 0.8);
  if (type === 'fall') {
    const imp = dir.clone().multiplyScalar(0.9 + 0.5 * power); imp.y = Math.min(imp.y, 0.2);
    def.rag.start(imp, def.lastContact, window.__fall || koFall(name, body), new V3(-fwd, 0, 0), true);
  } else def.takeKnee(type === 'liver' ? 'liver' : 'knee');
  // a shorter, softer version of the KO beat: no long slow motion, just a breath of it and a dull thud under the fall.
  // KD keeps his hands out to break the fall (rag.start(..., true)); the KO below switches them off.
  G.hitstop = KO_CINE.kdFreeze; G.slow = KO_CINE.kdSlow; G.slowT = KO_CINE.kdSlowT; G.shake = 0.035; sfx.koHit(0.7);
  msg('Нокдаун', 'ko'); EVT.emit('kd', { pos: def.headNow });
  if (def === P1) setTimeout(() => { if (G.state === 'kd' && G.kd.def === P1 && !P1.gu) msg('Жми удары — вставай!', 'tip kdp'); }, 900);
}
function kdTick(dt) {
  const K = G.kd, D = K.def;
  if (!K.fallSnd && D.headNow.y < 0.3) { K.fallSnd = true; sfx.fall(); }   // the thump when he actually reaches the canvas
  if (!K.down) { if (G.t - K.t0 > (K.type === 'knee' ? 0.55 : 0.9)) { K.down = true; K.nT = G.t + 0.4; } return; }
  const rising = (D.gu && D.gu.stage !== 'hold' && D.gu.stage !== 'drop') || (D.rag.on && D.rag.prof && D.rag.prof.getup);
  if (K.done) { if (!D.gu && G.t > K.done) { G.state = 'fight'; G.kd = null; msg('Бой!'); EVT.emit('up', { pos: D.headNow }); } return; }
  if (rising) return;
  if (G.t >= K.nT) {
    K.n++; K.nT = G.t + 1.0; msg(String(K.n), 'count'); sfx.count(K.n);
    EVT.emit('count', { n: K.n, pos: D.headNow });   // the crowd holds its breath, then hums a little louder each digit
    if (K.n >= 10) return countOut(K);
  }
  if (kdProgress(K) >= 1) D.startGetUp(K.type === 'fall' ? 'fall' : 'knee');
}
function countOut(K) {
  const D = K.def, A = K.att; D.ko = true; G.state = 'ko'; G.koT = K.t0; G.koCine = G.t; G.koTitle = false;
  G.koHit = G.kdHit && G.kdHit.def === D ? G.kdHit : null;   // R-15: the knockdown punch, ten seconds ago (koT is its time too)
  G.winner = A; G.loser = D; G.fallSnd = true; G.kd = null; celStart(A, 0.3);   // R-13: the man has been down ten seconds — no follow-up window to wait for
  if (D.rag.on) D.rag.prof.conscious = false;   // he stops trying
  else D.collapse();
  fightOver(A === P1, false, 'ko');
  EVT.emit('ko', { pos: D.headNow }); $('pad').hidden = true; Q.length = 0;
}
function knockout(att, def, dir, power, name, fwd, forced, bodyArg) {
  // the delayed knockout (rare, but it happens — Barboza–Burgos): still on his feet, he backs up on rubber legs for a second or three and
  // then goes. Another clean shot meanwhile finishes it at once.
  if (!forced && !def.doomed && PUNCH[name].type !== 'upper' && power < 1.15 && rr() < (window.__koVar === 'stagger' ? 1 : window.__koVar ? 0 : 0.14)) {
    def.doomed = { t: G.t + 1.1 + rr() * 1.8, t0: G.t, att, dir: dir.clone(), name, fwd }; def.wobble = 4; def.daze = 1; def.cancelPunch(); def.dodge = null; def.blocking = false;
    popup(_v4.copy(def.headNow).add(_v5.set(0, 0.25, 0)), 'поплыл', 'crit'); return;
  }
  const body = !!bodyArg;
  G.koHit = koMark(att, def, name, body, forced && def.doomed ? def.doomed.t0 : G.t);   // R-15: a delayed knockout replays the punch, not the fall
  def.doomed = null;
  def.ko = true; G.state = 'ko'; G.koT = G.t; G.koCine = G.t; G.koTitle = false;
  AI.fol = 0; G.winner = att; G.loser = def; G.fallSnd = false; celStart(att);   // R-13: he backs off and celebrates (09b_cine.js)
  // keep the fall in the side-on plane: mostly away from the attacker, a little toward/away from camera
  // momentum check: a punch (~5–9 kg effective mass at 8–10 m/s) can give the 5 kg head several m/s, but the whole 80 kg body well under 1 m/s.
  // The fall itself comes from the legs giving way under the body's own lean; the punch only tips it and whips the head.
  // issue 42: was 0.9 for an uppercut — that much vertical impulse on the head/contact lever whipped the whole
  // body up and over into a backflip. 0.45 still snaps the head up under the chin; the fall stays a sag, not a toss.
  const T = PUNCH[name].type, imp = dir.clone().multiplyScalar(1.5 + 0.9 * power); imp.y = T === 'upper' ? 0.45 : Math.max(-0.6, Math.min(imp.y, 0.3));
  const along = imp.x * fwd, minAlong = T === 'hook' ? 0.3 + 0.4 * power : T === 'over' ? 0 : 0.9 + 0.6 * power; if (along < minAlong) imp.x += fwd * (minAlong - along);
  // frozen knockout: out on his feet — locked in place for a few tenths of a second (tonic), then he goes over like a tree
  const frozen = !forced && (window.__koVar === 'frozen' || (!window.__koVar && rr() < 0.15));
  // issue 46: the fall follows the punch (koFall); one time in five he simply drops or tips the other way, so a whole
  // fight never reads as one animation. A body-shot KO folds forward with the hands switched off (no bracing, see rag.start below).
  const base = koFall(name, body), u = rr();
  const fall = window.__fall || (forced ? (rr() < 0.5 ? 'fwd' : 'drop') : frozen ? (rr() < 0.65 ? 'back' : 'fwd')
    : u < 0.8 ? base : u < 0.9 ? 'drop' : base === 'back' ? 'fwd' : 'back');
  def.rag.start(forced ? imp.multiplyScalar(0.3) : imp, def.lastContact, fall, new V3(-fwd, 0, 0), false, frozen ? 0.35 + rr() * 0.5 : 0);
  G.hitstop = KO_CINE.freeze; G.slow = KO_CINE.slow; G.slowT = KO_CINE.slowT; G.shake = 0.06; flash(); sfx.koHit(1.2);
  if (def.flesh.wounds.length) def.flesh.spray(def.flesh.wounds, dir, 1.4, def);
  fightOver(att === P1, false, 'ko');
  // the «Нокаут!» plate and the bell now come after the camera has held the downed man (stateTick, 09_bag.js)
  EVT.emit('ko', { pos: def.headNow });
  $('pad').hidden = true; Q.length = 0;
}

/* ── debug hook for the block work (issue 41) ───────────────────────────────────────────────────────────────
   guard(true) raises P1's guard at once and keeps the AI quiet; throwAt(kind, pow) has P2 throw that punch into it.
   __tick / __step then advance the swing. Every punch that lands on a guard is appended to __blk.log as
   { kind, pow, dmg, stamBefore, stamAfter, broken } (written in resolveHit above). Set P1.stamina before a throw
   to look at the sag / the break — throwAt never resets the defender's state. */
window.__blk = {
  log: [],
  quiet() {
    G.state = 'fight'; G.introT = 9; G.stareT = 0;
    if (typeof AI !== 'undefined' && AI) { AI.t = 99; AI.blockUntil = 0; AI.backT = 0; AI.lat = 0; }
    if (P2 && !P2._blkQuiet) { P2._blkQuiet = true; P2.startDodge = () => {}; }
    if (P2) { P2.blocking = false; P2.blockW = 0; }
  },
  guard(on) {
    if (!P1 || !P2) return;
    if (G.state === 'menu' || G.state === 'result') startFight(true);
    this.quiet();
    P1.blocking = !!on; P1.blockW = on ? 1 : 0; P1.guardDown = 0; P1.brkT0 = -9;
    return { blocking: P1.blocking, blockW: P1.blockW };
  },
  throwAt(kind, pow) {
    const name = PUNCH[kind] ? kind : 'jab';
    if (G.state === 'menu' || G.state === 'result') startFight(true);
    this.quiet();
    P2.cancelPunch(); P2.powerNext = !!pow; P2.wantBody = false; P2.startPunch(name);
    return name;
  },
};

/* ── debug hook for the hit reactions (issue 44) ───────────────────────────────────────────────────────────
   hit('hookL', { body: true, pow: true }) has P1 land that punch clean on P2 and returns the row P2.rxLog:
   { kind, type, body, heavy, power, mult, combo, eff, headDeg, bodyDeg, step }. __tick / __step then advance
   the springs to the peak of the recoil. series(n, kind, opts) lands n clean hits 0.2 s apart (inside REACT.gap)
   and returns all n rows — watch ×1.0 → ×1.3 → ×1.6 and «поплыл» from the 4th one on.
   The hits are resolved straight through resolveHit (a real swing takes too long to fit a 4-hit series), with
   the knockdown / knockout of stage 1.5 disabled and a synthetic contact point. Same path for the player and the AI. */
window.__react = {
  log: [],
  quiet() {
    G.state = 'fight'; G.introT = 9; G.stareT = 0; G.stare = 0; G.paused = false;
    G.hitstop = 0; G.slow = 1; G.slowT = 0; G.shake = 0; G.tradeT = 0;
    window.__noKD = true;                       // stage 1.5: no knockdown / knockout while probing reactions
    if (typeof AI !== 'undefined' && AI) { AI.t = 99; AI.blockUntil = 0; AI.backT = 0; AI.lat = 0; AI.latT = 0; }
    if (P2 && !P2._rxQuiet) { P2._rxQuiet = true; P2.startDodge = () => {}; }
    if (P2) { P2.blocking = false; P2.blockW = 0; P2.guardDown = 0; P2.dodge = null; P2.cur = null; P2.ko = false; P2.rag.stop(); }
    Q.length = 0;
  },
  _hit(kind, opts, reset) {
    const o = opts || {}, name = PUNCH[kind] ? kind : 'jab';
    if (!P1 || !P2 || !P1.other) return null;
    if (G.state !== 'fight') startFight(true);
    this.quiet();
    if (window.__tick) window.__tick(6, 1 / 60);   // seat the bones, headNow and the rib colliders first
    this.quiet();
    if (reset !== false) {
      P2.rxN = 0; P2.rxLast = -9; P2.rxFollow = null; P2.deflateT = -9; P2.foldPt = null;
      P2.daze = 0; P2.wobble = 0; P2.shellT = 0; P2.wind = 0; P2.liver = null; P2.hitLog = []; P2.knock = 0;
      for (const k in P2.sp) P2.sp[k].zero();
      P2.rag.stop(); P2.rxLog = null;
    }
    P2.hp = 100; P2.hpCap = 100; P2.stamina = 100;
    P1.heavy = !!o.pow; P1.punchK = o.pow ? 1.45 : 1; P1.dmgMul = 1; P1.sig = null; P1.adv = 0;
    P1.counterUntil = 0; P1.cur = null; P1.resolved = false; P1.kOld = null; P1.lastLand = -9; P1.whiff = false;
    P1.bodyShot = !!o.body; P1.wantBody = false; P1.ribIdx = 0;
    const pos = o.body ? P2.ribs[0].w.clone() : P2.headNow.clone();
    resolveHit(P1, name, pos);
    G.hitstop = 0; G.slow = 1; G.slowT = 0;
    const L = P2.rxLog ? { ...P2.rxLog } : null;
    if (L) this.log.push(L);
    return L;
  },
  hit(kind, opts) { return this._hit(kind, opts, true); },
  series(n, kind, opts) {
    const out = [], N = Math.max(1, n | 0 || 1), name = kind || 'cross', o = opts || {};
    for (let i = 0; i < N; i++) {
      if (i && window.__tick) window.__tick(12, 1 / 60);   // 0.2 s BETWEEN hits — well inside REACT.gap (1 s);
      const r = this._hit(name, o, i === 0);              // no trailing tick: the last hit is left at t=0 of its recoil,
      if (r) out.push(r);                                 // so __tick(n) can step it to the peak for a screenshot
    }
    return out;
  },
};

/* ── debug hook (issue 46): down(kind) / out(kind) — P1 immediately puts P2 in a knockdown / knockout with
   'upperR', 'hookL', 'cross' or 'body'. The intro, the AI and leftovers from a previous shot are quieted and the
   fall direction is pinned to the punch, so the impact / mid-fall / floor / count / get-up frames are repeatable.
   Then __tick(n, 1/60) advances the sim: 6 = impact, 30 = mid-fall, 75 = on the canvas, 150 = count "2", ... */
window.__kd = {
  _setup() {
    if (!P1 || !P2) return false;
    if (G.state === 'menu' || G.state === 'result' || G.state === 'load') startFight(true);
    G.state = 'fight'; G.introT = 9; G.stareT = 0; G.stare = 0; G.stareOn = false; G.paused = false;
    G.hitstop = 0; G.slow = 1; G.slowT = 0; G.shake = 0; G.tradeT = 0;
    show('hud', true); show('bar-t', false); show('bar-b', false);   // startFight's stare-down may have left the letterbox on
    window.__noKD = false; window.__koVar = 'none'; window.__fall = null; window.__kdType = null;
    delete window.__camHold;
    if (typeof AI !== 'undefined' && AI) { AI.t = 99; AI.blockUntil = 0; AI.backT = 0; AI.lat = 0; AI.latT = 0; AI.fol = 0; AI.folT = 0; }
    if (P2 && !P2._kdQuiet) { P2._kdQuiet = true; P2.startDodge = () => {}; }
    for (const F of [P1, P2]) {
      F.ko = false; F.frozen = false; F.gu = null; F.doomed = null; F.liver = null; F.wind = 0; F.daze = 0; F.wobble = 0;
      F.cur = null; F.dodge = null; F.blocking = false; F.blockW = 0; F.slide = null; F.hp = 100; F.hpCap = 100; F.stamina = 100;
      F.rag.stop();
    }
    Q.length = 0;
    if (window.__tick) window.__tick(8, 1 / 60);   // seat the bones, headNow and the rib colliders
    return true;
  },
  _punch(kind) {
    const body = kind === 'body';
    return { body, name: PUNCH[kind] ? kind : body ? 'hookL' : 'cross' };
  },
  down(kind = 'cross') {
    if (!this._setup()) return null;
    const { body, name } = this._punch(kind), fall = koFall(name, body);
    P2.lastContact = P2.headNow.clone();
    window.__fall = fall;   // pin the fall for a repeatable frame; consumed by rag.start inside knockdown
    knockdown(P1, P2, new V3(1, 0.2, 0).normalize(), 1.2, name, 1, 1.9, body ? 'liver' : 'fall', body);
    delete window.__fall;
    return { kind, name, type: G.kd.type, fall, up: +G.kd.up.toFixed(2), state: G.state };
  },
  out(kind = 'cross') {
    if (!this._setup()) return null;
    const { body, name } = this._punch(kind), fall = koFall(name, body);
    P2.lastContact = P2.headNow.clone();
    window.__fall = fall;
    knockout(P1, P2, new V3(1, 0.2, 0).normalize(), 1.3, name, 1, false, body);
    delete window.__fall;
    return { kind, name, fall, state: G.state, koT: +G.koT.toFixed(2) };
  },
};

/* ── debug hook (R-15): a knockout by a real punch, then its replay up to the contact frame (docs/audit/scenarios/replay.js).
   ko(kind, who): kind = jab | cross | hookL | hookR | upperL | upperR | bodyL | bodyR (a hook to the body), who = 1 → P1 knocks
   out P2, 2 → P2 knocks out P1; the loser is at 0.5 hp, the punch is thrown and the sim runs until it lands.
   contact(): plays the KO cine out, starts the replay and steps it to the stop on the contact frame. metrics(): the test's numbers
   from the real camera — f = the loser's head forward · direction head → camera, NDC of his head and the fist, ok = f > 0.2 and
   both inside ±0.8 (10 % margins). */
window.__rp = {
  RPK, RPC,
  ko(kind = 'cross', who = 1, tries = 3) {
    if (P1 && G.state !== 'fight' && G.state !== 'menu') { rpCaption(null); startFight(true); }   // a fresh bout after the last replay
    if (!window.__kd._setup()) return null;
    const A = who === 2 ? P2 : P1, D = A.other, body = /^body/.test(kind), name = body ? (kind === 'bodyL' ? 'hookL' : 'hookR') : PUNCH[kind] ? kind : 'cross';
    if (A === P2 && !P1._kdQuiet) { P1._kdQuiet = true; P1.startDodge = () => {}; }
    // 1.0 m apart (a fresh bout may start at 1.08 m, where a short hook to the body whiffs)
    { const sx = Math.sign(D.group.position.x - A.group.position.x) || 1, dx = (Math.abs(D.group.position.x - A.group.position.x) - 1.0) * sx;
      if (A.mark) A.mark.x += dx; A.group.position.x += dx; A.group.updateMatrixWorld(true); window.__tick(4, 1 / 60); }
    D.hp = 0.5; D.hpCap = 100; A.cur = null; A.powerNext = true; A.wantBody = body; A.startPunch(name); G.koHit = null;
    for (let i = 0; i < 90 && G.state === 'fight'; i++) window.__tick(1, 1 / 60);
    // the first bout of a fresh page may still be settling in (the location loading), or the punch fell short: a fresh bout, once more
    if (G.state !== 'ko' && tries > 1) { startFight(true); return this.ko(kind, who, tries - 1); }
    return { kind, name, who, state: G.state, hit: G.koHit ? { name: G.koHit.name, arm: G.koHit.arm, body: G.koHit.body } : null,
      hp: +D.hp.toFixed(2), gap: +Math.abs(D.group.position.x - A.group.position.x).toFixed(2), whiff: !!A.whiff, cur: A.cur };
  },
  contact() {
    if (G.state !== 'ko' && G.state !== 'replay') return null;
    for (let i = 0; i < 400 && G.state === 'ko'; i++) window.__tick(1, 1 / 60);   // the KO cine (KO_CINE.hold) starts the replay itself
    if (G.state !== 'replay') startReplay();
    const s = RP.segs[0]; if (!s || s.hit == null) return { state: G.state, impact: false };
    for (let i = 0; i < 400 && G.state === 'replay' && !(RP.seg === 0 && RP.ramp === 0 && RP.hold > 0); i++) window.__tick(1, 1 / 60);
    return this.metrics();
  },
  metrics() {
    const s = RP.segs[RP.seg]; if (!s || !s.H) return null;
    camera.updateMatrixWorld(true);
    const H = s.H, D = H.def, head = D.headNow.clone(), fist = rpFist(H.att, H.arm, new V3()), fwd = rpHeadFwd(D, new V3());
    const f = fwd.dot(new V3().subVectors(camera.position, head).normalize());
    const nh = head.clone().project(camera), nf = fist.clone().project(camera), m = v => Math.max(Math.abs(v.x), Math.abs(v.y));
    const r = x => +x.toFixed(3);
    return { name: H.name, arm: H.arm, body: H.body, who: H.att === P1 ? 1 : 2, f: r(f), head: [r(nh.x), r(nh.y)], fist: [r(nf.x), r(nf.y)], gap: r(head.distanceTo(fist)),
      cam: camera.position.toArray().map(r), cost: r(s.ic.cost), tau: r(RP.tau - s.hit), hold: r(RP.hold), ok: f > 0.2 && m(nh) <= 0.8 && m(nf) <= 0.8 && nh.z < 1 && nf.z < 1 };
  },
};

