/* ───────── story: «История» instead of the career ladder (issue #51, part 1: the frame + chapter «Бар») ─────────
   The rise from the bottom, Punch-Club style. STORY.chapters is a flat list; a chapter is one flow:
     intro dialog  →  one fight (no rounds, to the knockout)  →  outro dialog  →  the purse (payOut/purse) and the followers (socFight).
   CHAPTER FORMAT (parts 2–3 only add data here and a fight rule where needed):
     { id, title, sub,                       // sub: one line in the «История» list
       todo: true,                           // a chapter not implemented yet: the list shows «скоро», it is not playable
       intro: [line, …], outro: [line, …], outroLose: [line, …],
       hero: { top, bottom, shoes, … },       // what the player's man wears in the chapter (wardrobe fields over LOOK; LOOK itself is
                                             // never touched, toMenu → storyUndress puts LOOK back on him)
       fight: { loc, nm, st, diff, lvl, speed, drunk, look },   // place, the name on the HUD, STYLES key, level, P2 stat level (0-5),
                                                                 // P2 speed ×, the drunk sway, his fixed look (04d_street clothes, like LADDER)
       reward: { win, ko } }                 // ₽ lines of the purse (07b_economy.js); a win also gives pts fighter points
   LINE FORMAT: { who: 'p' | 'o' | 'n' | 'a name', text, card, opt: [{ t, r, a }] }
     who — who speaks: 'p' the hero (camera closes on his face), 'o' the opponent (camera on his), 'n' or a name — off screen (wide shot);
     card — a title plate instead of the dialog box («Три года спустя»): any tap / Enter moves on;
     opt — 1–2 answers; route/from select a later line from the saved choice.
   State: dialogs run while G.state === 'talk' (camUpdate → talkCam); the fighters just stand, the crowd murmurs.
   Progress: PROF.story = { done: cleared chapters, mig, pick: { chapterId: choice } } — it lives in the 'ko-ring' save.
   Entry: the menu item «ИСТОРИЯ» (14_screens.js) → the screen #story (buildStory) → «Играть». The old ladder stays under «Лестница».
   Debug: __story.play(0) · __story.skip() · __story.next() · __story.ko(true) · __story.end() */
const STORY = { chapters: [
  { id: 'bar', title: 'Бар', sub: 'Ночь. Ты задержался на один бокал после смены.',
    intro: [
      { card: 'Бар' },
      { who: 'p', text: 'Последняя смена на неделе. Задержался на один бокал — и, как назло, в баре уже кто-то был.' },
      { who: 'o', text: 'Э, малой. Ты мне подножку поставил, когда заходил. Или как это у вас называется?' },
      { who: 'p', text: 'На ногах ты держишься плохо. Извинись — или держись за стойку.', opt: [
        { t: 'Извини. Садись, допивай и остывай.', r: 'Пёс молча кивает и тянет табурет. Кажется, он именно этого и ждал. Но за его спиной уже собрались завсегдатаи — им скучно.', a: 1 },
        { t: 'Иди домой, дед. Тут не твоё время.', r: 'Пёс усмехается и ставит стакан на стойку. Домой он сегодня точно не пойдёт.', a: -1 } ] },
      { who: 'n', text: 'Бармен не вмешался. Он просто вытер стакан и стал ждать, когда начнётся.' },
      { who: 'o', text: 'Давай, чемпион. Развлеки старика. Кто упал — тот и прав.' } ],
    hero: { top: { id: 'tee', color: 'black' }, bottom: { id: 'jeans', color: 'indigo' }, shoes: { id: 'sneak', color: 'white' }, belt: { id: 'beltFrame', color: 'black' } },   // after the shift: tee, jeans, trainers
    fight: { loc: 'bar', nm: 'Пёс', st: 'drunk', diff: 'easy', lvl: 0, speed: 0.88, drunk: true,
      look: { skin: 'tan', hair: 'bald', beard: 'stubble', top: 'tank', bottom: 'sweatG', shoes: 'sneakB', wraps: 'white', hands: 'wraps', guard: 'clear', shorts: 'black', tats: [] } },
    outro: [
      { who: 'n', text: 'В зале стало тише обычного. Даже холодильник за стойкой будто перестал гудеть.' },
      { who: 'o', text: 'Не по голове… Вставай. Садись. С тебя следующий, но без фанатизма.' },
      { who: 'n', text: 'Уже на улице догнала сирена. Мутный вечер: в баре дрались, а запись в журнал ляжет на тебя.' } ],
    outroLose: [
      { who: 'n', text: 'Очнулся ты у стойки. Перед тобой стоит полный бокал — кто-то умеет ухаживать за проигравшими.' },
      { who: 'o', text: 'Лежи, чемпион. Лежать тебе пока полезнее, чем драться.' } ],
    reward: { win: 700, ko: 300 }, pts: 2 },
  /* R-18: the patrol. The yard at dusk under the blue / red light bar of the patrol car (LOCS.yard.sync, `siren`); the sergeant
     has a baton in his lead hand (look.weapon → 04k_baton.js: +0.25 m reach, ×1.3 damage, a slower wind-up) and stands off on
     the end of it (STYLES.cop). The rule (`hold` / `drop`): stay on your feet for 60 s — or put him down once; either is a win. */
  { id: 'patrol', title: 'Патруль', sub: 'На шум приезжает полиция. Дубинка бьёт далеко и сильно.',
    intro: [
      { card: 'Патруль' },
      { who: 'n', text: 'Сирена догнала тебя у подъезда. Синий, красный, синий — по стенам панелек. Весь двор прилип к окнам.' },
      { who: 'o', text: 'Стоять, гражданин. В баре на Заводской человека уложил — ты?' },
      { who: 'p', text: 'Он сам полез. Бармен видел.', opt: [
        { t: 'Я не бегу. Поехали, разберёмся.', r: 'Сержант кивает, но дубинку с пояса уже снял. «Разберёмся», — говорит он. И понятно, что не в отделе.', a: 1 },
        { t: 'Ты меня с кем-то путаешь, начальник.', r: 'Сержант улыбается одними губами и перехватывает дубинку поудобнее. — Сейчас проверим, путаю или нет.', a: -1 } ] },
      { who: 'Сосед', text: 'Э, служивый! Он же без ничего! Давай по-честному!' },
      { who: 'o', text: 'По-честному? Минута, герой. Устоишь — свободен. Ляжешь — поедешь со мной.' },
      { who: 'n', text: 'Дубинка длиннее руки. Не стой на её конце: заходи вплотную или уходи с линии. Минуту на ногах — или урони его.' } ],
    hero: { top: { id: 'tee', color: 'black' }, bottom: { id: 'jeans', color: 'indigo' }, shoes: { id: 'sneak', color: 'white' }, belt: { id: 'beltFrame', color: 'black' } },   // the same night: still in what he wore in the bar
    fight: { loc: 'yard', nm: 'Сержант', st: 'cop', diff: 'normal', lvl: 1, speed: 1, siren: true, hold: 60, drop: true,
      look: { skin: 'light', hair: 'brown', hairStyle: 'classic', beard: 'stubble', head: { id: 'cap', color: 'navy' }, top: { id: 'vest', color: 'black' }, bottom: { id: 'jeans', color: 'navy' },
        belt: { id: 'beltMil', color: 'black' }, shoes: { id: 'boots', color: 'black' }, wraps: 'black', hands: 'wraps', guard: 'clear', shorts: 'black', tats: [], weapon: 'baton' } },
    outro: [   // he went down
      { who: 'n', text: 'Сержант на асфальте, фуражка укатилась под ноги толпе. Двор молчит — и вдруг кто-то хлопает.' },
      { who: 'o', text: 'Ты… ты сам себе срок намотал. Понял?' },
      { who: 'n', text: 'Через десять минут во двор въехали ещё две машины. Дальше — наручники, отдел, суд. Три года.' } ],
    outroHeld: [   // the minute ran out with the hero on his feet
      { who: 'n', text: 'Минута вышла. Сержант дышит тяжело, дубинка опущена. Двор смотрит на него.' },
      { who: 'o', text: 'Ладно. Слово дал — свободен. Пока.' },
      { who: 'n', text: 'А утром в дверь позвонили. Тот, из бара, написал заявление. Дальше — отдел, суд. Три года.' } ],
    outroLose: [
      { who: 'n', text: 'Асфальт холодный. Наручники — ещё холоднее.' },
      { who: 'o', text: 'Я же предупреждал, герой. Поехали.' } ],
    reward: { win: 900, ko: 400 }, pts: 2 },
  ...bellChapters(),
] };

/* the drunk: heavy loops and overhands from far, almost no defence, long pauses between swings — «размашистый, медленный» */
STYLES.drunk = { label: 'пьяный', gap: 1.65, w: { jab: 1, cross: 1.3, hookL: 3.4, hookR: 3.1, upperL: 0.5, upperR: 0.8, over: 4.2 }, dodge: 0.16, block: 0.25, combo: 0.3, trade: 0.6, feint: 0, body: 0.12, adv: 0.02, counter: 0.08 };
/* R-18 the patrolman: stands off on the end of his baton (adv −0.2 → he wants 1.33 m, 0.2 m farther than the others) and works the
   lead hand that holds it (jab / lead hook); the rear hand only now and then. Blocks more than he slips — a uniform does not duck */
STYLES.cop = { label: 'с дубинкой', gap: 1.0, w: { jab: 4, cross: 1.2, hookL: 3.4, hookR: 0.9, upperL: 0.4, upperR: 0.3, over: 0.8 }, dodge: 0.35, block: 0.85, combo: 0.35, trade: 0.3, feint: 0.08, body: 0.15, adv: -0.2, counter: 0.3 };
/* the bar joins the quick-fight list only after chapter 1 (15_social.js checks LOC_LOCK in locOpen) */
LOC_LOCK.bar = () => storyDone() >= 1;
/* old saves: whoever climbed the ladder has walked this road already — chapter 1 counts as cleared, plus a gift */
if (!PROF.story) PROF.story = { done: 0, mig: 0, pick: {} };
else { PROF.story.done = PROF.story.done | 0; PROF.story.pick = PROF.story.pick || {}; }
if (!PROF.story.mig) { PROF.story.mig = 1; if (G.career > 0 || PROF.champ > 0) { PROF.story.done = Math.max(PROF.story.done, 1); PROF.cash += 1000; save(); } }

const storyCh = (i = G.story) => STORY.chapters[i];
const storyDone = () => Math.max(0, PROF.story.done | 0);
const storyPlayable = i => !!STORY.chapters[i] && !STORY.chapters[i].todo && i <= storyDone();
const STORY_TIME = 3600;   // s: a story bout has no rounds — the clock is only there so endRound() can never catch it
function storyClear(i = G.story) { PROF.story.done = Math.max(storyDone(), i + 1); save(); }
function storyPick(lineId, k) { PROF.story.pick[storyCh().id + (lineId ? '#' + lineId : '')] = k; save(); }
function storyMenuLbl() {
  const d = storyDone(), ch = STORY.chapters[d];
  if (!ch) return `пройдено глав: ${d}`;
  if (d === 0) return `глава 1 · ${ch.title}`;
  return ch.todo ? `дальше: «${ch.title}» — скоро` : `дальше: глава ${d + 1} · ${ch.title}`;
}

/* ── the dialog: one plate over the scene, G.state 'talk' ── */
const DLG = { lines: [], i: 0, after: null, active: false, reply: false, kicker: '', who: 'n', camWho: null };
function storyTalk(lines, after) {
  DLG.lines = lines || []; DLG.i = 0; DLG.after = after || null; DLG.reply = false;
  if (!DLG.lines.length) { const A = DLG.after; DLG.after = null; A && A(); return; }
  G.state = 'talk'; DLG.active = true; DLG.camWho = null;
  show('hud', false); show('pad', false); show('vs', false); show('result', false); show('rec', false);
  $('dlg').hidden = true; $('dlg-card').hidden = true;
  dlgDraw();
}
function dlgCur() { return DLG.lines[DLG.i] || null; }
function dlgName(L) {
  if (L.who === 'p') return myName();
  if (L.who === 'o') { const ch = storyCh(); return ch ? ch.fight.nm : 'Соперник'; }
  if (L.who && L.who !== 'n') return L.who;   // a named off-screen voice: its own name
  return '';
}
function dlgDraw() {
  const L = dlgCur(); if (!L) return dlgDone();
  DLG.reply = false; DLG.who = L.who || 'n';
  const cut = DLG.camWho !== DLG.who || !!L.card; DLG.camWho = L.card ? 'card' : DLG.who; if (cut) camCut = true;
  const card = !!L.card, box = $('dlg'), pl = $('dlg-card');
  box.hidden = card; pl.hidden = !card;
  if (card) { bellCard(L); return; }
  $('dlg-k').textContent = DLG.kicker;
  const nm = dlgName(L), ne = $('dlg-n'); ne.hidden = !nm; ne.textContent = nm;
  $('dlg-t').textContent = L.route ? L.route[bellRoute(L.from)] : L.text || '';
  const op = $('dlg-opts'); op.textContent = '';
  for (const o of L.opt || []) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.textContent = o.t;
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); dlgChoose(o); });
    b.addEventListener('click', e => { e.stopPropagation(); if (!DLG.reply) dlgChoose(o); });
    op.appendChild(b); }
  $('dlg-hint').textContent = (L.opt && !DLG.reply) ? 'выбери ответ' : 'далее — тап или Enter';
}
function dlgChoose(o) {
  if (DLG.reply) return;
  DLG.reply = true; storyPick(DLG.i, (dlgCur().opt || []).indexOf(o));
  $('dlg-t').textContent = o.r || ''; $('dlg-opts').textContent = ''; $('dlg-hint').textContent = 'далее — тап или Enter';
}
function dlgNext() {
  if (!DLG.active) return;
  const L = dlgCur(); if (L && L.opt && !DLG.reply) return;   // an answer must be picked first
  DLG.i++; if (DLG.i >= DLG.lines.length) return dlgDone();
  dlgDraw();
}
function dlgDone() {
  DLG.active = false; DLG.lines = []; DLG.i = 0; $('dlg').hidden = true; $('dlg-card').hidden = true;
  const A = DLG.after; DLG.after = null; A && A();
}
/* Enter / Space / a tap — the next card; Esc — skip the whole dialog (12_ui.js routes it here first) */
function storyTalkKey(e) {
  if (!DLG.active) return false;
  if (e.key === 'Escape') { dlgDone(); return true; }
  if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') { dlgNext(); return true; }
  return false;
}
/* the camera of a dialog line: the speaker's head and shoulders from ~1 m, the lens at his eye level, 3/4 from his front side,
   the face in the upper half of the frame (the dialog box covers the lower third); a wide shot for off-screen voices.
   Was (#51) 0.52 m from the head in near profile: the face was cut and the other man's hand filled the corner (mode-story-dlg2.jpg).
   From (f·0.38, 1.02) — 1.09 m — the other man's lead hand is ~38° off the lens axis, outside the 28° (vertical, 48° wide) lens.
   The aim 0.13 m under the eyes puts the crown at ~10 % and the chin at ~55 % of the frame height (above the box with answers, 64 %). */
/* Issue 81: that 1.09 m still cut the face under the box (desk-modes-story-dlg2; on a phone the box is half the frame). Now the shot is
   fitted to the box: the span crown (head bone + crown) … chest (head bone − chest) goes between NDC top and the box's real top edge
   (+ gap), which gives the distance (min … max m); the lens looks level (no tilt: the man stays upright), 3/4 from his front side
   (ang rad off +z towards the other man), and the look point is shifted so his head sits at NDC x = −f·lead — the room on the screen is
   on the side he talks to */
const TALK_CAM = { ang: 0.42, crown: 0.17, chest: 0.4, top: 0.84, gap: 0.08, lead: 0.3, min: 1.2, max: 3.4 };
function talkBoxNdc() {   // NDC y of the top of the dialog box (−0.4 when no box is up)
  const st = $('stage'), b = document.querySelector('#dlg .dlg-box'), d = $('dlg');
  if (!st || !b || d.hidden || !st.offsetHeight) return -0.4;
  return 1 - 2 * (d.offsetTop + b.offsetTop) / st.offsetHeight;
}
function talkCam() {
  if (DLG.who === 'p' || DLG.who === 'o') {
    const F = DLG.who === 'p' ? P1 : P2, h = F.headNow, f = Math.sign(F.other.headNow.x - h.x) || 1, C = TALK_CAM;
    const t = Math.tan(camera.fov * Math.PI / 360), yb = Math.min(0.2, talkBoxNdc() + C.gap);
    const D = clamp((C.crown + C.chest) / ((C.top - yb) * t), C.min, C.max), s = Math.sin(C.ang), c = Math.cos(C.ang);
    const y = h.y + C.crown - C.top * D * t, sh = f * C.lead * D * t * camera.aspect;   // lens height; sideways shift of the aim (m)
    _cp.set(h.x + f * s * D, y, h.z + c * D); _cl.set(h.x + c * sh, y, h.z - f * s * sh); return 6;
  }
  const mx = (P1.headNow.x + P2.headNow.x) * 0.5;
  _cp.set(mx, 1.16, 3.1); _cl.set(mx, 0.94, 0); return 2.6;
}
{ const box = $('dlg'), card = $('dlg-card');
  for (const el of [box, card]) el.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('button') && !e.target.closest('.dlg-skip')) return; e.preventDefault(); dlgNext(); });
  $('dlg-skip').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); dlgDone(); }); }

/* ── the chapter flow ── */
function storyPlay(i) {
  const ch = STORY.chapters[i];
  if (!ch || !storyPlayable(i)) return false;
  G.mode = 'story'; G.story = i; G.storyOut = false; G.storyWin = false; G.storyGift = null; G.storyHeldAt = 0;
  if (!G.storyHome || G.state === 'menu') G.storyHome = G.loc;   // the place the menu was showing; toMenu puts it back (a rematch from the result keeps it)
  G.prev = { diff: G.userDiff, loc: G.storyHome };       // toMenu → socLeave() restores the level and the place
  G.loc = ch.fight.loc; G.diff = ch.fight.diff || 'easy';
  UI.from = null; uiShow(null); show('result', false); show('rec', false);
  DLG.kicker = `глава ${i + 1} · ${ch.title}`;
  const go = () => {
    setLocation(ch.fight.loc, 'wait');   // a cold place: the loading screen until it is ready (17_loc_load.js)
    showP2(true); P2.applyLook({ ...ch.fight.look, street: true });
    storyDress(ch);   // R-17: the hero in the chapter's clothes
    AI.style = STYLES[ch.fight.st] || STYLES.brawler; $('n2').textContent = ch.fight.nm;
    const sl = $('st2'); if (sl) sl.textContent = AI.style.label;
    P1.resetState(); P2.resetState(); sfx.unlock();
    storyTalk(ch.intro, storyFightGo);
  };
  go();
  return true;
}
/* the hero's outfit for the chapter: a copy of LOOK with the chapter's clothes over it (skin, hair, tattoos stay his own) */
function storyDress(ch) {
  if (!ch.hero) return storyUndress();
  P1.applyLook({ ...LOOK, street: true, head: { id: 'none' }, eyes: { id: 'none' }, belt: { id: 'none' }, hands: LOOK.hands === 'mma' ? 'wraps' : LOOK.hands, ...ch.hero });
  P1.storyLook = ch.id;
}
/* back to the player's own look (toMenu calls it; the creator and the shop re-apply LOOK themselves anyway) */
function storyUndress() { if (!P1.storyLook) return; P1.storyLook = null; P1.applyLook(LOOK); if (P1.gear.spar !== UI.spar) P1.sparGear(UI.spar); }
function storyFightGo() {
  startFight(true); G.storyT = 0; G.storyHeldAt = 0;   // R-18: the chapter's own clock (fight time only) for the `hold` rule
  if (LOC.noFly) msg(LOC.label, 'place');   // the bar gets no fly-round — the dialogue already showed the place
}
/* the end of the bout: the story intercepts endReplay() with its outro; the result screen comes after the dialog */
function storyOut(win, held) {
  if (G.mode !== 'story') return false;
  const ch = storyCh(); if (!ch) return false;
  if (G.storyOut) return false;
  G.storyOut = true;
  const lines = [...(win ? (held && ch.outroHeld) || ch.outro : ch.outroLose)];
  if (G.storyGift) lines.splice(lines[lines.length-1]?.ending ? lines.length-1 : lines.length,0,
    {who:'Раздевалка', text:'В коллекцию добавлено: '+ITEMS[G.storyGift].label+'. Примерь в разделе «Боец».'});
  storyTalk(lines, () => { G.state = 'result'; camCut = true; resultOpen(); });
  return true;
}
/* «Реванш / Дальше» on the result screen (r-again routes here through startFight's dispatch) */
function storyAgain() {
  const i = G.story;
  if (G.storyWin && storyDone() > i) {                       // the chapter is cleared: on to the next, or back to the «История» screen
    if (storyPlayable(i + 1)) return storyPlay(i + 1);
    toMenu(); return uiShow('story', 'st-back');
  }
  storyPlay(i);                                // a loss: the same chapter again, from its dialog
}
/* the drunk: he never fully stops swaying, and now and then one leg gives out (Fighter's wobble drives the pose) */
function storyTick(dt) {
  const ch = storyCh(); if (!ch || !ch.fight) return;
  if (ch.fight.hold) storyHoldTick(ch, dt);
  if (!ch.fight.drunk) return;
  const F = P2; if (!F || F.ko || (F.rag && F.rag.on) || F.gu) return;
  if (G.state !== 'fight' && G.state !== 'talk' && G.state !== 'intro' && G.state !== 'break') return;
  F.drunkT = (F.drunkT || 0) + dt;
  F.wobble = Math.max(F.wobble, 0.3 + 0.16 * Math.sin(F.drunkT * 1.6 + (F.ph || 0)));
  if (F.drunkT > (F.drunkNext || 4)) { F.drunkNext = F.drunkT + 3 + rr() * 4.5; if (G.state === 'fight') F.wobble = Math.max(F.wobble, 0.9 + rr() * 0.5); }
}

/* ── R-18: chapter rules ──
   drop — his first knockdown ends the bout as a knockout (knockdown() → knockout(…, forced), 07);
   hold — the HUD counts `hold` s of fighting down (the clock stands while a man is on the canvas); the hero still up at 0 wins (storyHeld) */
const storyDrop = def => G.mode === 'story' && def === P2 && !!(storyCh() || {}).fight?.drop;
function storyHoldTick(ch, dt) {
  if (G.state === 'fight') { G.storyT = (G.storyT || 0) + dt * G.slow; if (G.storyT >= ch.fight.hold && !P1.ko && !P1.doomed && !P2.ko) storyHeld(ch); }
  else if (G.state === 'result' && G.storyHeldAt && G.real >= G.storyHeldAt) { G.storyHeldAt = 0; storyOut(true, true); }   // a breath on the two of them, then the outro
}
function storyHeld(ch) {
  G.state = 'result'; $('pad').hidden = true; Q.length = 0;
  for (const F of [P1, P2]) { F.cancelPunch(); F.dodge = null; F.blocking = false; }
  G.winner = P1; G.loser = P2; celStart(null);   // nobody is down: no victory walk-off
  fightOver(true, false, 'dec');
  $('r-title').textContent = 'Победа'; $('r-title').className = 'rt win';
  $('r-sub').textContent = `устоял ${ch.fight.hold} с · счёт ${G.wins} : ${G.losses}`; $('r-replay').hidden = true;   // no knockout to replay (startFight shows the button again)
  msg('Устоял!', 'ko'); sfx.clap(); EVT.emit('round');
  G.storyHeldAt = G.real + 1.6;
}
/* the HUD plate of a story bout (hudUpdate, 10_camera_layout.js): [label, clock] */
function storyHud() {
  const ch = storyCh(), f = (ch && ch.fight) || {}, mmss = s => `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`;
  if (f.hold) return [f.drop ? 'УСТОЙ ИЛИ УРОНИ' : 'ПРОДЕРЖИСЬ', mmss(Math.max(0, Math.ceil(f.hold - (G.storyT || 0))))];
  return [f.drop ? 'ДО НОКДАУНА' : 'ДО НОКАУТА', mmss(Math.max(0, Math.floor(STORY_TIME - G.roundT)))];
}

/* ── the «История» screen: a vertical timeline of the chapters ── */
function buildStory() {
  const box = $('st-list'); if (!box) return;
  box.textContent = '';
  STORY.chapters.forEach((ch, i) => {
    const done = i < storyDone(), cur = storyPlayable(i) && !done, next = !done && !cur && i === storyDone();   // next: reached, but its content is not in yet («скоро»)
    const row = document.createElement('div'); row.className = 'stc ' + (done ? 'done' : cur ? 'cur' : next ? 'cur soon' : 'lock');
    row.innerHTML = `<i class="dot"></i><div class="stc-b"><b>${i + 1}. ${esc(ch.title)}</b><small>${esc(ch.sub || '')}</small></div>`;
    if (ch.gift) {
      const item = ITEMS[ch.gift], tag=document.createElement('small'); tag.className='story-gift';
      tag.textContent = (itemOwned(ch.gift) ? '✓ ' : 'За победу: ') + item.label; row.querySelector('.stc-b').appendChild(tag);
    }
    if (done || cur) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm' + (cur ? ' pri' : ''); b.textContent = done ? 'Ещё раз' : 'Играть';
      if (cur) b.id = 'st-play'; b.onclick = () => storyPlay(i); row.appendChild(b); }
    else { const s = document.createElement('span'); s.className = 'stc-lock'; s.textContent = ch.todo ? 'скоро' : '🔒'; row.appendChild(s); }
    box.appendChild(row);
  });
  const active = box.querySelector('.cur');
  if(active) requestAnimationFrame(()=>{ if(active.isConnected && active.offsetHeight) {
    const page=box.parentElement; page.scrollTop += active.getBoundingClientRect().top - page.getBoundingClientRect().top - Math.max(0,(page.clientHeight-active.offsetHeight)/2);
  }});
}
/* debug / screenshot hook: play a chapter, drive the dialog, finish the bout without the long cinematic */
window.__story = {
  STORY, DLG,
  get done() { return storyDone(); },
  unlock(n) { PROF.story.done = Math.max(storyDone(), n); save(); return storyDone(); },   // R-18 test: open chapters up to n + 1
  get hold() { return +(G.storyT || 0).toFixed(2); },
  play(i = storyDone()) { return storyPlay(i) ? G.state : 'locked'; },
  next(n = 1) { for (let k = 0; k < n && DLG.active; k++) { const L = dlgCur(); if (L && L.opt && !DLG.reply) dlgChoose(L.opt[0]); dlgNext(); } return DLG.active ? DLG.i + '/' + DLG.lines.length : 'done'; },
  skip() { if (DLG.active) dlgDone(); return G.state + ':' + G.mode; },
  begin(i) { if (storyPlay(i ?? storyDone())) { while (DLG.active && G.state === 'talk') { const L = dlgCur(); if (L.opt && !DLG.reply) dlgChoose(L.opt[0]); dlgNext(); } } return G.state; },
  ko(win = true) {
    if (G.state === 'talk' || G.state === 'intro') return 'not fighting yet: ' + G.state;
    if (G.state !== 'fight') return 'not fighting: ' + G.state;
    const att = win ? P1 : P2, def = win ? P2 : P1;
    def.lastContact = def.headNow.clone(); window.__fall = 'back';
    knockout(att, def, new V3(1, 0.2, 0).normalize(), 1.3, 'cross', 1, true, false);
    delete window.__fall;
    if (window.__tick) __tick(95, 1 / 60);   // let the fall itself get into the replay buffer, then cut it short
    this.end(); return G.state;
  },
  end() {   // skip the rest of the KO cinematic: replay only the very last frames, then endReplay → outro/result
    if (G.state === 'ko') { G.koTitle = true; startReplay(); }
    if (G.state === 'replay' && REC.frames.length > 3) { const t1 = REC.frames[REC.frames.length - 1].t;
      RP.segs = [{ from: Math.max(REC.frames[0].t, t1 - 0.06), to: t1, rate: 14, cam: 'wide' }]; RP.seg = -1; nextSeg(); }
    return G.state;
  },
};
