/* Paper Pilot: Duel mode. Two planes on a still field, one on each half. Only the drops can eliminate the other plane.
   Loaded after the main game script in paper-pilot.html and before the game starts.
   The left player is the global plane `P` with the global inventory and timers. The right player is `foe`, with the same rules:
   the computer, or a second person in Local PvP (two controllers, see "Controllers"). */
const mainFire = () => fire();                            // `fire` has another meaning inside Duel
window.DU = (() => {
  /* ---------- Rules, in one place for easy tuning ---------- */
  const SIZE = .8;                                        // plane size compared to the other modes
  const BOLT = .8;                                        // Blast speed, in field views per sec
  const SHRINK = { first: 20, every: 12, step: .11, min: .45, warn: 3, move: 1.2 };
  const DROPS = { every: 1.7, max: 3 };                   // one drop per half, this often, up to this many
  const ODDS = { blast: 6, agility: 2, slow: 1.5, magnet: 1.2, bounce: 1, freeze: .8, extra: .8, space: .8, shield: .7, health: .5, swap: .4 };
  const INSET = .9, EDGE = 1.2;                           // in plane lengths. INSET: drops stay this far from the walls. EDGE: how hard the plane can push against its limits
  const TIME = { shield: [5, 10], agility: [5, 10], slow: [2, 4], magnet: [3, 5], space: [2, 4], bounce: [5, 10] }; // sec, from and to
  const BOUNCES = 2;                                      // a shot fired during Bounce comes back from this many walls
  const FADE = 2.5;                                       // a drop flickers and fades for this long before it goes away
  const SLOW = .88;                                       // speed of a slowed plane
  const MAGNET = { reach: 3.5, pull: 2.6 };               // in plane lengths. It pulls only the drops on the half of its owner
  const SPACE = .08;                                      // how far the center line moves, as a part of one half
  const LATE = { shield: 0, health: 0, extra: 0 };        // odds after the last shrink, so that a duel always ends
  // the computer pilot, all times in sec. fly: speed compared to yours. plan: it keeps a decision this long. rest: pause after a drop or a shot
  // slip: part of its decisions that are bad. see: part of your shots it notices, after react sec. use: time between its other drops
  // cd: time between shots. aim: it points at you this long before it fires. err: aim error in radians. bolt: speed of its shots
  const LEVELS = {
    easy: { fly: .55, plan: [.8, 1.5], rest: [.8, 1.9], slip: .42, see: .15, react: [.4, .7], use: [6, 11], cd: [4, 7], aim: .75, err: .28, bolt: .62 },
    normal: { fly: .8, plan: [.38, .78], rest: [.28, .75], slip: .18, see: .45, react: [.24, .46], use: [2.6, 5.2], cd: [1.9, 3.6], aim: .47, err: .14, bolt: .85 },
    hard: { fly: 1, plan: [.2, .42], rest: [.05, .2], slip: .04, see: .76, react: [.13, .27], use: [1.1, 2.6], cd: [.8, 1.7], aim: .28, err: .07, bolt: 1.05 } };
  // the tuning menu of Duel (T): key, label, from, to. 1 = the rules above. With a fifth value: seconds, and that value is the default. All of them apply to both planes
  const TUNE = [['drops', 'Drop density', .5, 2], ['blast', 'Blast share', .5, 2], ['shrink', 'Shrink speed', 0, 3], ['shot', 'Blast speed', .5, 2], ['agility', 'Plane agility', .5, 2], ['life', 'Drop lifetime', 3, 20, 8], ['freeze', 'Freeze time', .5, 5, 2]];
  const tn = Object.fromEntries(TUNE.map(q => [q[0], q[4] || 1])), tn0 = { ...tn };         // now, and the defaults that Reset goes back to
  [['pp-duel-tune0', tn0], ['pp-duel-tune', tn]].forEach(([n, to]) => {
    try { const v = JSON.parse(lsGet(n, '{}')); TUNE.forEach(([k, , a, b]) => { to[k] = v[k] >= a && v[k] <= b ? +v[k] : tn0[k]; }); } catch (e) {}
  });
  // the score of a win against the computer: per sec under `par`, per heart left, per drop still held. A loss scores nothing
  const POINTS = { par: 120, sec: 100, heart: 500, drop: 100 };
  const best = { easy: 0, normal: 0, hard: 0 };
  try { const v = JSON.parse(lsGet('pp-duel-best', '{}')); Object.keys(best).forEach(k => { if (v[k] > 0) best[k] = Math.round(v[k]); }); } catch (e) {}
  const HELP = [
    ['blast', 'Blast', 'The only weapon. It flies where the arrow points.'], ['shield', 'Shield', 'No damage, 5 to 10 sec.'],
    ['slow', 'Slow-mo', 'The other plane is 12% slower, 2 to 4 sec.'], ['magnet', 'Magnet', 'Pulls drops on your half, 3 to 5 sec.'],
    ['space', 'Space', 'Your half gets a bit larger, 2 to 4 sec.'], ['agility', 'Agility', 'Snappier steering, 5 to 10 sec.'],
    ['bounce', 'Bounce', 'Your Blasts bounce off two walls, 5 to 10 sec.'], ['freeze', 'Freeze', 'The other plane stops and cannot use drops. A hit ends it early.'],
    ['swap', 'Swap', 'You and the other plane trade all held drops.'],
    ['extra', 'Extra', 'One more slot, up to 3.'], ['heart', 'Heart', '+1 life.']];
  const TIMED = ['shield', 'slow', 'magnet', 'space', 'agility', 'bounce', 'freeze'];

  let level = lsGet('pp-duel-level', 'normal'), live = false, human = false, foe = null, z = ZN[3], t = 0, st = 0, size = 1, mid = 0, dropT = 0, fullCd = 0, hudSig = '', won = false;
  if (!LEVELS[level]) level = 'normal';
  const on = () => game === 'duel' && live && state !== 'ready';
  const len = () => P.L0 * SIZE;

  /* ---------- Field ---------- */
  const steps = s => s < SHRINK.first ? 0 : 1 + Math.floor((s - SHRINK.first) / SHRINK.every);
  const sizeAt = n => Math.max(SHRINK.min, 1 - SHRINK.step * n);
  const last = () => sizeAt(steps(st)) <= SHRINK.min;
  const field = (s = size) => {                           // the score bar stays above the walls
    const BAND = H * .068;
    const k = KV(), top = (touch ? 48 : human ? 84 : 60) * k - OY() + BAND, bot = H + OY() - BAND - H * .015;
    const w = (VW() / 2 - BAND - H * .015) * s, h = (bot - top) / 2 * s, x = VW() / 2, y = (top + bot) / 2;
    return { x0: x - w, x1: x + w, y0: y - h, y1: y + h, w };
  };
  const line = () => VW() / 2 + mid * field().w;
  const area = right => {
    const f = field(), L = len(), m = line();
    return { minX: (right ? m : f.x0) + L * .55, maxX: (right ? f.x1 : m) - L * .55, minY: f.y0 + L * .24, maxY: f.y1 - L * .24 };
  };
  const inside = (p, B) => {
    if (p.x < B.minX || p.x > B.maxX) { p.x = clamp(p.x, B.minX, B.maxX); p.vx = 0; }
    if (p.y < B.minY || p.y > B.maxY) { p.y = clamp(p.y, B.minY, B.maxY); p.vy = 0; }
  };

  /* ---------- Flight: the same handling as the other modes, for both planes ---------- */
  function fly(p, B, ag, dt, g) {
    const R = H * .3, m = len() * EDGE, dx = p.tx - p.x, dy = p.ty - p.y, k = Math.min(1, R / (Math.hypot(dx, dy) || 1)), px = dx * k, py = dy * k, e = 1 - Math.exp(-dt / .08);
    g.x += (px - g.x) * e; g.y += (py - g.y) * e;
    const a = eff('agility', .2) * ag * tn.agility, wx = a / (.9 * eff('inertia', .1)), wy = a / (.6 * eff('inertia', .1) * eff('vinertia', .1));
    p.vx += (wx * wx * (clamp(p.x + px * GAIN, B.minX - m, B.maxX + m) - p.x) - 2 * wx * p.vx) * dt;
    p.vy += (wy * wy * (clamp(p.y + py * GAIN, B.minY - m, B.maxY + m) - p.y) * cfg.vspeed * eff('vinertia', .1) - 2 * wy * p.vy) * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    inside(p, B);
    p.lift += ((p.y - B.minY) / Math.max(B.maxY - B.minY, 1) - p.lift) * (1 - Math.exp(-dt / .06));
    p.pitch = clamp(py / R, -1, 1);
    const to = (p.pitch < 0 ? -p.pitch * cfg.rotT : p.pitch * cfg.rotB) + 7.5 * cfg.pitch * p.pitch, tau = cfg.rsmooth * .35;
    p.ra = tau > 0 ? (p.ra ?? to) + (to - (p.ra ?? to)) * (1 - Math.exp(-dt / tau)) : to;
    p.a = p.ra * Math.PI / 180;
  }
  const near = (p, dir, x, y, r) => {                     // distance from a point to the plane, nose to tail
    const c = Math.cos(p.a) * dir, s = Math.sin(p.a), L = len(), k = clamp((x - p.x) * c + (y - p.y) * s, -L * .42, L * .42);
    return Math.hypot(x - p.x - c * k, y - p.y - s * k) < r + L * .09;
  };

  /* ---------- Drops ---------- */
  const keysLeft = right => 6 - (right ? foe.cap : open.length);
  const pick = right => {                                 // no key drop if that side has enough of them
    const full = orbs.filter(o => o.k === 'extra' && mine(o, right)).length >= keysLeft(right);
    const w = Object.entries(ODDS).map(([k, v]) => [k, k === 'extra' && full ? 0 : last() && k in LATE ? LATE[k] : k === 'blast' ? v * tn.blast : v]);
    let r = Math.random() * w.reduce((s, q) => s + q[1], 0);
    return (w.find(q => (r -= q[1]) < 0) || w[0])[0];
  };
  const covered = (x, y) => {                             // true if a control on the screen hides this place
    const k = KV(), g = P.L0 * .25 / k, X = x / k, Y = (y + OY()) / k;
    return [itemsEl, joyEl, ui.fs, sndBtn, ...slots].some(e => { const b = e.getBoundingClientRect(); return b.width && X > b.left - g && X < b.right + g && Y > b.top - g && Y < b.bottom + g; });
  };
  const mine = (o, right) => right ? o.x > line() : o.x <= line();
  const zone = right => {                                 // where drops can be: away from the walls and from the center line
    const f = field(), m = line(), a = right ? m : f.x0, b = right ? f.x1 : m, x = Math.min(len() * INSET, (b - a) * .3), y = Math.min(len() * INSET, (f.y1 - f.y0) * .22);
    return { minX: a + x, maxX: b - x, minY: f.y0 + y, maxY: f.y1 - y };
  };
  const timed = k => TIME[k] ? { n: TIME[k][0] + Math.floor(Math.random() * (TIME[k][1] - TIME[k][0] + 1)) } : {};
  function drop(right, k = pick(right)) {
    const B = zone(right), p = right ? foe : P;
    let x, y, n = 0;
    do { x = rand(B.minX, B.maxX); y = rand(B.minY, B.maxY); } while (n++ < 20 && (covered(x, y) || Math.hypot(x - p.x, y - p.y) < len() * 1.3 || orbs.some(o => Math.hypot(x - o.x, y - o.y) < len() * .7)));
    orbs.push({ x, y, k, age: 0, ...timed(k) });
    pops.push({ x, y, t: 0, c: k === 'health' ? '#FF7A7A' : COL[k], r: P.L0 * .21, a: 0 });
  }
  function perish(dt) {                                   // drops do not move with the walls: a wall that reaches one destroys it. The others fade out
    const f = field(), fade = Math.min(FADE, tn.life * .5);
    orbs = orbs.filter(o => {
      const left = tn.life - (o.age = (o.age || 0) + dt), e = Math.min(1, left / fade), out = o.x < f.x0 || o.x > f.x1 || o.y < f.y0 || o.y > f.y1;
      if (out) pops.push({ x: o.x, y: o.y, t: 0, c: o.k === 'health' ? '#FF7A7A' : COL[o.k], r: P.L0 * .21, a: 0 });
      o.al = e < 1 ? Math.max(0, (.15 + .85 * e) * (calm ? 1 : .6 + .4 * Math.cos((fade - left) * 15))) : 1;
      return left > 0 && !out;
    });
  }
  function collect(dt) {
    const r = P.L0 * .22;
    if (fullCd > 0) fullCd -= dt;
    [false, true].forEach(right => trimKeys(keysLeft(right), o => mine(o, right), () => { const k = pick(right); return { k, ...timed(k) }; }));
    orbs = orbs.filter(o => {
      const me = near(P, 1, o.x, o.y, r), it = !me && near(foe, -1, o.x, o.y, r);
      if (!me && !it) return true;
      if (me && !can(o.k)) {
        if (!human && fullCd <= 0 && o.k !== 'extra') { fullCd = 2; toast(o.k === 'health' ? 'lives' : 'full'); }
        return true;
      }
      if (it && !foeCan(o.k)) return true;
      pops.push({ x: o.x, y: o.y, t: 0, c: o.k === 'health' ? '#FF7A7A' : COL[o.k], r: P.L0 * .21, a: rand(0, 6.283) });
      if (it) {
        if (o.k === 'health') foe.lives++; else if (o.k === 'extra') foe.cap++; else foe.owned.push({ k: o.k, n: o.n, slot: [0, 1, 2, 3, 4, 5].find(i => !foe.owned.some(q => q.slot === i)) });
        if (human) music.grab();
        return false;
      }
      music.grab();
      if (o.k === 'health') { lives++; if (!human) toast('health'); }
      else if (o.k === 'extra') {
        const f = [3, 4, 5].filter(i => !open.includes(i)), i = !human && f.includes(o.key) ? o.key : f[0];
        open.push(i); cap = open.length; sig = ''; if (!human) toast('extra', slotName(i));
      } else add(o.k, o.n);
      return false;
    });
  }
  const foeCan = k => k === 'health' ? foe.lives < 3 : k === 'extra' ? foe.cap < 6 : foe.owned.length < foe.cap;
  function pull(p, dt) {
    const R = len() * MAGNET.reach, v = len() * MAGNET.pull * cfg.mstr * dt;
    orbs.forEach(o => {
      const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy);
      if (d < R && d > 1 && mine(o, p === foe) && (p === P ? can(o.k) : foeCan(o.k))) { const m = Math.min(v * (1 - .8 * d / R), d) / d; o.x += dx * m; o.y += dy * m; }
    });
  }

  /* ---------- Power-ups ---------- */
  function shoot(p, dir, by) {                            // the shot flies where the arrow of the plane points. No arrow: straight ahead
    const L = len(), g = by ? foe.G : G, on = Math.hypot(g.x, g.y) >= 4, a = on ? Math.atan2(g.y, g.x) : p.a || 0, ux = Math.cos(a) * (on ? 1 : dir), uy = Math.sin(a);
    bolts.push({ by, x: p.x + L * .5 * ux, y: p.y + L * .5 * uy, ux, uy, d: 0, h0: L * .15, h: L * .15, t: 0, k: by && !human ? LEVELS[level].bolt : 1, ...(p.bounce > 0 ? { n: BOUNCES } : {}) });
    shk = .1;
  }
  function fire(it) {
    if (state !== 'play') return;
    if (P.freeze > 0) { music.thud(); return; }
    music.use(it.k);
    if (it.k === 'blast') shoot(P, 1, 0);
    else if (it.k === 'swap') { /* after it leaves its slot */ }
    else if (it.k === 'bounce') P.bounce = TM.bounce = it.n;
    else if (it.k === 'freeze') freeze(foe);
    else if (it.k === 'slow') { foe.slow = it.n; foe.TM.slow = it.n; }
    else {
      TM[it.k] = it.n; skinK = it.k;
      if (it.k === 'shield') shieldT = it.n; else if (it.k === 'magnet') magnetT = it.n; else if (it.k === 'space') spaceT = it.n; else agilityT = it.n;
    }
    deplete(it);
    if (it.k === 'swap') swap(0);
  }
  function freeze(p) {                                    // the plane stops and cannot use drops, until the time is up or a shot hits it
    p.freeze = (p === P ? TM : foe.TM).freeze = tn.freeze;
    p.vx = p.vy = 0;
    fx.push({ x: p.x, y: p.y, t: 0, c: COL.freeze });
    if (p === P && !human) toast('msg', ['You are frozen', 'freeze']);
  }
  function swap(by) {                                     // both planes trade their held drops. What does not fit stays with its owner
    const a = owned.slice().sort((p, q) => p.slot - q.slot), b = foe.owned.slice().sort((p, q) => p.slot - q.slot);
    const L = b.slice(0, open.length).concat(a.slice(foe.cap)), R = a.slice(0, foe.cap).concat(b.slice(open.length)), keys = open.slice().sort((p, q) => p - q);
    owned = L.map((o, i) => ({ t: 0, ...o, slot: keys[i] })); foe.owned = R.map((o, i) => ({ k: o.k, n: o.n, slot: i }));
    sel = 0; sig = '';
    [P, foe].forEach(p => fx.push({ x: p.x, y: p.y, t: 0, c: COL.swap }));
    if (!human) toast('msg', [by ? 'The computer swapped the drops' : 'Drops swapped', 'swap']);
  }
  const foeUse = k => foeFire(foe.owned.findIndex(o => o.k === k));
  function foeFire(i) {
    if (i < 0 || foe.freeze > 0) return false;
    const it = foe.owned.splice(i, 1)[0], k = it.k;
    if (k === 'blast') { shoot(foe, -1, 1); music.use('blast'); }
    else if (k === 'swap') { music.use('swap'); swap(1); }
    else if (k === 'freeze') { music.use('freeze'); freeze(P); }
    else if (k === 'slow') { slowT = TM.slow = it.n; music.use('slow'); if (!human) toast('msg', ['You are slowed', 'slow']); }
    else { foe[k] = it.n; foe.TM[k] = it.n; if (human) music.use(k); }
    return true;
  }
  function boom(x, y, by) {
    const R = len() * .85;
    waves.push({ x, y, t: 0, R }); shk = .2;
    burst(x, y, TEAM[by ? 'red' : 'blue'][2], 10, W * .25);
    const p = by ? P : foe;
    if (Math.hypot(p.x - x, p.y - y) < R) hurt(by);
  }
  function hurt(by) {
    const p = by ? P : foe;
    if (state !== 'play') return;                         // no immunity after a hit: three shots in a row can win
    p.freeze = 0;                                         // a hit ends Freeze, with or without a shield
    if ((by ? shieldT : foe.shield) > 0) { music.bounce(); fx.push({ x: p.x, y: p.y, t: 0, c: '#95FF80' }); return; }
    burst(p.x, p.y, '#FFFFFF', 18, W * .3); shk = .3; hitT = .12; music.hit();
    p.hurt = HURT;
    if (by) { lives--; dmg(); } else { foe.lives--; foe.rest = foe.plan = 0; foe.goal = null; if (human) dmg(); }
    if (by ? !lives : !foe.lives) end(!by);
  }
  function rebound(b, f) {                                // turns a shot around at a straight wall or at a cut corner
    const sx = b.x < (f.x0 + f.x1) / 2 ? -1 : 1, sy = b.y < (f.y0 + f.y1) / 2 ? -1 : 1, gx = sx < 0 ? b.x - f.x0 : f.x1 - b.x, gy = sy < 0 ? b.y - f.y0 : f.y1 - b.y, to = b.ux * sx + b.uy * sy;
    let hit = false;
    if (gx < 0 && b.ux * sx > 0) { b.ux = -b.ux; hit = true; }
    if (gy < 0 && b.uy * sy > 0) { b.uy = -b.uy; hit = true; }
    if (!hit && gx + gy < H * .07 && to > 0) { b.ux -= to * sx; b.uy -= to * sy; hit = true; }
    b.x = clamp(b.x, f.x0, f.x1); b.y = clamp(b.y, f.y0, f.y1);
    if (!hit) return;
    b.n--; b.d1 = b.d; music.bounce(); fx.push({ x: b.x, y: b.y, t: 0, c: COL.bounce });
  }
  function fireworks(dt) {
    const f = field();
    bolts.forEach(b => {
      const v = VW() * BOLT * tn.shot * (b.k || 1) * dt;
      b.t += dt;
      for (let i = 0; i < 3 && !b.dead; i++) {
        b.x += b.ux * v / 3; b.y += b.uy * v / 3; b.d += v / 3; b.h = b.h0 + b.d * .02;
        if (b.n > 0) rebound(b, f);
        if (b.x < f.x0 || b.x > f.x1 || b.y < f.y0 || b.y > f.y1 || near(b.by ? P : foe, b.by ? 1 : -1, b.x, b.y, b.h * .75)) b.dead = true;
      }
      if (b.dead) boom(b.x, b.y, b.by);
    });
    bolts = bolts.filter(b => !b.dead);
  }

  /* ---------- Computer pilot ---------- */
  function think(dt) {
    const L = len(), B = area(true), v = VW() * BOLT * tn.shot, Q = LEVELS[level], has = k => foe.owned.some(o => o.k === k);
    const stay = () => { foe.tx = foe.x; foe.ty = foe.y; };
    if (foe.freeze > 0) { stay(); return; }
    foe.cd -= dt; foe.useCd -= dt; foe.dodge -= dt;
    if (foe.owned.length + foe.cap !== foe.had) {         // it got or used something: a short pause
      foe.had = foe.owned.length + foe.cap; foe.rest = rand(...Q.rest); foe.goal = null;
    }
    if (foe.aimT > 0) {                                   // it turns its arrow to you, then it fires
      foe.tx = foe.x + foe.ax * H * .3; foe.ty = foe.y + foe.ay * H * .3;
      if ((foe.aimT -= dt) <= 0) { foeUse('blast'); foe.cd = rand(...Q.cd); }
      return;
    }
    if (foe.dodge <= 0) {
      let danger = null;
      bolts.forEach(b => {
        if (b.by || b.ux < .3) return;
        b.seen ??= Math.random() < Q.see ? b.t + rand(...Q.react) : 1e9;
        const s = (foe.x - b.x) / (b.ux * v);
        if (b.t < b.seen || s < -.06) return;
        const y = b.y + b.uy * v * s, need = L * .5 + b.h;
        if (Math.abs(foe.y - y) < need && (!danger || s < danger.s)) danger = { s, y, need };
      });
      if (danger && foe.shield <= 0) {
        let d = foe.y > danger.y ? 1 : -1;
        if (d > 0 ? danger.y + danger.need > B.maxY : danger.y - danger.need < B.minY) d = -d;
        foe.tx = foe.x; foe.ty = danger.y + d * danger.need * 1.6; foe.dodge = .5; foe.goal = null;
        if (danger.s < .4 && Math.random() > Q.slip) foeUse('shield');
      }
    }
    if (foe.dodge > 0) return;
    if ((foe.rest -= dt) > 0) { stay(); return; }
    if ((foe.plan -= dt) <= 0 || !foe.goal) {             // a new decision
      const slip = Math.random() < Q.slip, items = orbs.filter(o => mine(o, true) && foeCan(o.k)).sort((a, b) => rate(a) - rate(b));
      foe.plan = rand(...Q.plan);
      if (has('blast') && foe.cd <= 0 && !slip) {
        const a = Math.atan2(P.y - foe.y, P.x - foe.x) + rand(-Q.err, Q.err);
        foe.aimT = Q.aim; foe.ax = Math.cos(a); foe.ay = Math.sin(a); foe.goal = null;
        return;
      }
      if (foe.useCd <= 0) {
        const k = [...(worth(owned) > worth(foe.owned) + 1 ? ['swap'] : []), ...(has('blast') ? ['bounce', ...(foe.cd < .8 && P.freeze <= 0 ? ['freeze'] : [])] : []), 'magnet', 'space', 'agility', 'slow', ...(foe.lives < 2 ? ['shield'] : [])].find(has) || (!has('blast') && foe.owned.length >= foe.cap && foe.owned[0].k);
        if (k) foeUse(k);
        foe.useCd = rand(...Q.use);
      }
      foe.goal = !slip && items[0] || { x: rand(B.minX, B.maxX), y: rand(B.minY, B.maxY) };
    }
    foe.tx = foe.goal.x; foe.ty = foe.goal.y;
  }
  const worth = l => l.reduce((n, o) => n + (o.k === 'swap' ? 0 : o.k === 'blast' ? 2 : 1), 0);
  const rate = o => Math.hypot(o.x - foe.x, o.y - foe.y) * (o.k === 'blast' ? .6 : o.k === 'health' ? .5 : 1);

  /* ---------- Controllers. Local PvP: the first controller flies the left plane, the second one the right plane.
     All other modes: the controller that you touch takes over from the mouse and the keys, until you use those again ---------- */
  const BTN = [2, 0, 1, 4, 3, 5], MENU = 9, DEAD = .18;   // standard button numbers for the slots A S D Q W E, then Menu / Options
  const seat = [null, null];                              // the controller number of each player. It stays when the other one disconnects
  let mode = lsGet('pp-duel', 'cpu') === 'pvp' ? 'pvp' : 'cpu', was = {}, blocked = false, padSig = '';
  const pvp = () => game === 'duel' && mode === 'pvp', ready = () => seat[0] !== null && seat[1] !== null;
  function plugged() {
    try { blocked = false; return [...navigator.getGamepads()].filter(g => g && g.connected && g.axes.length > 1 && g.buttons.length > 3 && !/motion|touchpad/i.test(g.id)); } catch (e) { blocked = true; return []; }
  }
  function pads() {
    const all = plugged();
    seat.forEach((n, i) => { if (!all.some(g => g.index === n)) seat[i] = null; });
    all.forEach(g => { const i = seat.indexOf(null); if (i >= 0 && !seat.includes(g.index)) seat[i] = g.index; });
    return seat.map(n => n === null ? null : all.find(g => g.index === n));
  }
  const brand = g => /xbox|xinput|045e/i.test(g.id) ? 'Xbox' : /054c|dualsense|dualshock|playstation|wireless controller/i.test(g.id) ? 'PlayStation' : '';
  const optionKey = k => k === 'PlayStation' ? 'Options' : 'Menu';
  const menuKey = () => { const b = new Set(kinds.map(optionKey)); return [...b].join(' or '); };
  let kinds = ['', ''];
  function stick(g) {
    let x = g.axes[0] || 0, y = g.axes[1] || 0;
    const on = i => g.buttons[i] && g.buttons[i].pressed ? 1 : 0, dx = on(15) - on(14), dy = on(13) - on(12), m = Math.hypot(x, y), k = m < DEAD ? 0 : Math.min((m - DEAD) / (.95 - DEAD), 1) / m;
    x *= k; y *= k;
    if (dx || dy) { const l = Math.hypot(dx, dy); x = dx / l; y = dy / l; }
    return [x, y];
  }
  const presses = G => {                                  // the buttons that went down since the last frame
    const now = {}, hits = G.map(g => {
      if (!g) return [];
      const b = now[g.index] = g.buttons.map(q => q.pressed), p = was[g.index] || b;
      return b.map((v, i) => v && !p[i]);
    });
    was = now;
    return hits;
  };
  let solo = -1, kind = '';                               // the controller in use when one person plays
  function single() {
    if (blocked) return;
    const G = plugged(), fresh = G.map(g => !was[g.index] && g.buttons.some(b => b.pressed)), hits = presses(G); // a browser can show a controller only after its first press
    let n = G.findIndex((g, i) => fresh[i] || hits[i].some(Boolean) || Math.hypot(...stick(g)) > .3 && g.index !== solo);
    if (n < 0 && !padIn()) n = G.findIndex(g => Math.hypot(...stick(g)) > .3);
    if (n >= 0 && (!padIn() || G[n].index !== solo)) {    // it takes over
      inp = 'pad'; mvAcc = 0; solo = G[n].index; kind = brand(G[n]); sig = '';
      if (state === 'paused') paused();
    }
    const hint = `Press ${optionKey(kind)} to start`, now = ui.btn.textContent;
    if (state === 'ready' && padIn() && now === 'Start') ui.btn.textContent = hint; else if (!padIn() && now === hint) ui.btn.textContent = 'Start';
    if (!padIn()) { PM.hide(); return; }
    const i = G.findIndex(g => g.index === solo), hit = hits[i];
    if (i < 0) {
      inp = 'mouse'; P.sx = P.sy = 0; sig = '';
      if (state === 'play') pause();
      if (state === 'paused') ui.text.textContent = 'The controller is disconnected. Turn it on and press a button, or press Resume.';
      return;
    }
    [P.sx, P.sy] = stick(G[i]);
    if (hit[MENU]) {
      if (state === 'play') pause(); else if (!ui.panel.hidden && !ui.btn.disabled) ui.btn.click();
      return;
    }
    const menu = !ui.panel.hidden;                        // a press that closes the menu does not use a drop too
    PM.step([G[i]], [hit], stick, true);
    if (menu) return;
    BTN.forEach((b, slot) => {
      if (!hit[b] || state !== 'play' && state !== 'brink') return;
      const j = owned.findIndex(o => o.slot === slot);
      if (j >= 0) { sel = j; mainFire(); }
    });
  }
  function poll() {                                       // once per frame, also while the menu is open
    if (!pvp()) { single(); return; }
    const G = pads(), hits = presses(G);
    G.forEach((g, i) => { if (g) kinds[i] = brand(g); });
    if (state === 'play' && human) {
      if (!ready()) { pause(); return; }
      G.forEach((g, i) => { const p = i ? foe : P, [x, y] = stick(g); p.sx = x; p.sy = y; });
      BTN.forEach((b, i) => {
        if (hits[0][b]) { const it = owned.find(o => o.slot === i); if (it) fire(it); }
        if (hits[1][b] && state === 'play') foeFire(foe.owned.findIndex(o => o.slot === i));
      });
      if (hits.some(h => h[MENU]) && state === 'play') pause();
      PM.step([], [], stick);
      return;
    }
    if (ui.panel.hidden) { PM.step([], [], stick); return; }
    ui.btn.disabled = !ready();
    if (state === 'paused') paused();
    paintPads(G);
    if (hits.some(h => h[MENU]) && ready()) ui.btn.click();
    else PM.step(G.filter(Boolean), hits, stick, state !== 'ready');
  }
  const aim = p => {                                      // the stick pulls the plane, like the joystick on a phone
    p.tx = p.x + (p.sx || 0) * H * .3; p.ty = p.y + (p.sy || 0) * H * .3;
  };
  function paused() {
    if (!pvp()) { ui.text.textContent = `Press ${optionKey(kind)} to keep flying.`; return; }
    const gone = seat.indexOf(null), m = gone < 0 ? `Press ${menuKey()} to continue.` : `The controller of Player ${gone + 1} is disconnected. Turn it on and press a button.`;
    if (ui.text.textContent !== m) ui.text.textContent = m;
  }

  /* ---------- Match ---------- */
  function start() {
    live = true; human = pvp(); inv = P.hurt = 0; won = false; t = st = 0; size = 1; mid = 0; dropT = .8; fullCd = 0; hudSig = '';
    goZone(z); banner = null; state = 'play'; orbs = []; bolts = [];
    P.L = len();
    foe = { x: 0, y: H / 2, vx: 0, vy: 0, tx: 0, ty: 0, a: 0, lift: .5, G: { x: 0, y: 0 }, lives: 3, owned: [], cap: 3, shield: 0, slow: 0, magnet: 0, space: 0, agility: 0, AG: 1, TM: {}, cd: LEVELS[level].cd[0], useCd: LEVELS[level].use[0], bounce: 0, freeze: 0, aimT: 0, ax: 0, ay: 0, had: 3, rest: .6, plan: 0, dodge: 0, goal: null };
    const f = field();
    P.x = P.tx = f.x0 + f.w * .4; foe.x = foe.tx = f.x1 - f.w * .4; P.y = P.ty = foe.y = foe.ty = (f.y0 + f.y1) / 2;
    [false, true].forEach(r => { drop(r, 'blast'); drop(r); });
    P.sx = P.sy = P.bounce = P.freeze = 0;
    paint(); toast('msg', ['Hit the other plane with Blast', 'gold']);
  }
  function result(s) {                                    // the text of a win against the computer. It also keeps the high score
    const T = Math.max(0, POINTS.par - s) * POINTS.sec, H = lives * POINTS.heart, D = owned.length * POINTS.drop, sum = T + H + D, old = best[level], name = level[0].toUpperCase() + level.slice(1);
    if (sum > old) { best[level] = sum; lsSet('pp-duel-best', JSON.stringify(best)); }
    const row = (a, b) => `<span class="flex justify-between gap-4"><span>${a}</span><span class="tabular-nums">${num(b)}</span></span>`;
    return `<span class="mb-2 flex items-baseline justify-between gap-4 font-display text-white"><span class="text-3xl tabular-nums [.touch_&]:text-xl">${num(sum)}</span><span class="text-xs uppercase tracking-wider${sum > old ? ' text-gold' : ''}">${sum > old ? `New high score on ${name}` : `High score on ${name}: ${num(old)}`}</span></span>`
      + row(`${s} sec`, T) + row(`${lives} ${lives === 1 ? 'heart' : 'hearts'} left`, H) + row(`${owned.length} ${owned.length === 1 ? 'drop' : 'drops'} held`, D);
  }
  function end(win) {
    won = win; state = 'over'; music.stopHum(); shieldT = slowT = magnetT = spaceT = agilityT = P.bounce = P.freeze = foe.freeze = 0;
    const p = win ? foe : P, d = win ? 1 : -1;
    ball = { x: p.x, y: p.y, vx: d * W * .16, vy: -H * .55, r: 0, t: 0 };
    if (win || human) music.zone(); else music.die();
    music.fade(); unlock(); stage.classList.remove('cursor-none');
    const b0 = ball, n = win ? lives : foe.lives, h = `${n} ${n === 1 ? 'heart' : 'hearts'}`, s = Math.floor(t);
    paintLevels();
    ui.title.textContent = human ? `Player ${win ? 1 : 2} wins` : win ? 'You win' : 'You lose';
    ui.text.textContent = human ? `${h} left after ${s} sec. Press ${menuKey()} to duel again.` : `The computer had ${h} left after ${s} sec.`;
    if (win && !human) ui.text.innerHTML = result(s);
    ui.btn.textContent = 'Duel again'; menuBtn.hidden = false; setupEl.hidden = false;
    setTimeout(() => { if (state === 'over' && ball === b0) { ui.panel.hidden = false; ui.btn.focus(); } }, calm ? 0 : 1300);
  }
  function update(dt) {
    P.L = len(); cam = { z: 1, ox: 0, oy: 0, e: 1 };
    if (hitT > 0) { hitT -= dt; dt *= .3; }
    if (shk > 0) shk -= dt;
    wt += dt;
    [P, foe].forEach(p => { if (p.hurt > 0) p.hurt -= dt; });
    bits.forEach(b => { b.t += dt; b.vy += H * 1.2 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; });
    bits = bits.filter(b => b.t < b.T);
    [[pops, .28], [waves, .45], [fx, .4]].forEach(([q]) => q.forEach(o => o.t += dt));
    pops = pops.filter(q => q.t < .28); waves = waves.filter(q => q.t < .45); fx = fx.filter(q => q.t < .4);
    if (state === 'over') {
      const b = ball, R = P.L0 * .2, y1 = field().y1 - R * .8;
      b.t += dt; b.vy += H * 2.4 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vx * dt / R;
      b.x = clamp(b.x, field().x0 + R, field().x1 - R); if (b.y > y1) { b.y = y1; b.vy *= -.42; b.vx *= .6; if (Math.abs(b.vy) < H * .08) b.vy = 0; }
      return;
    }
    if (state !== 'play') return;
    const n0 = steps(st); t += dt; st += dt * tn.shrink; flown = t;
    const n = steps(st), to = sizeAt(n);
    if (n !== n0 && sizeAt(n0) > to) music.thud();
    size = Math.max(to, size - SHRINK.step / SHRINK.move * dt);
    const cut = (v, k = dt) => Math.max(0, v - k);
    shieldT = cut(shieldT); slowT = cut(slowT); magnetT = cut(magnetT); spaceT = cut(spaceT); agilityT = cut(agilityT); P.bounce = cut(P.bounce); P.freeze = cut(P.freeze);
    TIMED.forEach(k => foe[k] = cut(foe[k]));
    const q = 1 - Math.exp(-dt / .35);
    AG += ((agilityT > 0 ? 1.5 : 1) - AG) * q; foe.AG += ((foe.agility > 0 ? 1.5 : 1) - foe.AG) * q;
    mid += (((spaceT > 0) - (foe.space > 0)) * SPACE - mid) * q;
    const A = area(false), B = area(true);
    const o = tilting() ? 0 : H * .3;                     // the target can be outside the half, so that the arrow can point at the other plane
    if (human) { aim(P); aim(foe); } else { steerIn(dt, { minX: A.minX - o, maxX: A.maxX + o, minY: A.minY - o, maxY: A.maxY + o }); think(dt); }
    const go = (p, B, ag, k, g) => { if (p.freeze > 0) { p.vx = p.vy = g.x = g.y = 0; inside(p, B); } else fly(p, B, ag, dt * k, g); };
    go(P, A, AG, slowT > 0 ? SLOW : 1, G); go(foe, B, foe.AG, (foe.slow > 0 ? SLOW : 1) * (human ? 1 : LEVELS[level].fly), foe.G);
    if (magnetT > 0) pull(P, dt);
    if (foe.magnet > 0) pull(foe, dt);
    perish(dt); collect(dt); fireworks(dt);
    if (state !== 'play') return;
    if ((dropT -= dt) <= 0) {
      dropT = DROPS.every / tn.drops;
      [false, true].forEach(right => { if (orbs.filter(o => mine(o, right)).length < Math.round(DROPS.max * tn.drops)) drop(right); });
    }
    paintHud();
  }

  /* ---------- Drawing ---------- */
  const frame = (f, g) => {                               // the field shape, with cut corners, `g` px larger than the field
    const c = H * .07 + g * .41, a = f.x0 - g, b = f.y0 - g, d = f.x1 + g, e = f.y1 + g;
    [[a + c, b], [d - c, b], [d, b + c], [d, e - c], [d - c, e], [a + c, e], [a, e - c], [a, b + c]].forEach(([x, y], i) => cx[i ? 'lineTo' : 'moveTo'](x, y));
    cx.closePath();
  };
  function drawFoe() {
    const o = { x: P.x, y: P.y, a: P.a, L: P.L, lift: P.lift }, T = [shieldT, slowT, magnetT, agilityT, TM.slow, P.vy];
    cx.save(); cx.translate(foe.x * 2, 0); cx.scale(-1, 1);
    Object.assign(P, { x: foe.x, y: foe.y, a: foe.a, lift: foe.lift, vy: foe.vy });
    shieldT = foe.shield; slowT = foe.slow; magnetT = foe.magnet; agilityT = foe.agility; TM.slow = foe.TM.slow;
    auraBack(); plane('#07060F', cx, 0, H * .012); plane(0, cx, 0, 0, 'red'); redPulse(foe); auraFront();
    [shieldT, slowT, magnetT, agilityT, TM.slow, P.vy] = T; Object.assign(P, o); cx.restore();
  }
  function ice(p) {                                       // the block of ice around a frozen plane
    if (!(p.freeze > 0)) return;
    const R = P.L * .62;
    cx.save(); cx.translate(p.x, p.y); cx.beginPath();
    for (let i = 0; i < 6; i++) cx[i ? 'lineTo' : 'moveTo'](R * Math.cos(i * Math.PI / 3), R * Math.sin(i * Math.PI / 3) * .8);
    cx.closePath(); cx.lineJoin = 'miter'; cx.lineWidth = P.L * .03; cx.fillStyle = cx.strokeStyle = COL.freeze;
    cx.globalAlpha = .28; cx.fill(); cx.globalAlpha = .95; cx.stroke(); cx.restore();
  }
  function foeGuide() {                                   // the arrow of the other plane
    const p = [P.x, P.y], g = [G.x, G.y];
    P.x = foe.x; P.y = foe.y; G.x = foe.G.x; G.y = foe.G.y;
    guide();
    [P.x, P.y] = p; [G.x, G.y] = g;
  }
  function draw() {
    const f = field(), T = -OY() - 20, B = H + OY() + 20, m = line(), px = Math.max(2, H * .004), all = () => cx.rect(-W, T - 40, VW() + 2 * W, B - T + 80);
    const c = PZ = duo(z); teamK = 1;                     // Carbon copy: blue on your side, red on the other side
    cx.clearRect(0, 0, W, H); cx.save(); cx.scale(1 / KV(), 1 / KV()); cx.translate(0, OY());
    if (shk > 0 && !calm) { const a = P.L * .1 * shk / .3; cx.translate(rand(-a, a), rand(-a, a)); }
    cx.fillStyle = c.air; cx.fillRect(-W, T - 40, VW() + 2 * W, B - T + 80); motif(c);
    if (state === 'play') {
      cx.save(); cx.strokeStyle = '#FFFFFF'; cx.lineWidth = px; cx.setLineDash([H * .025, H * .02]); cx.globalAlpha = .55;
      cx.beginPath(); cx.moveTo(m, f.y0); cx.lineTo(m, f.y1); cx.stroke();
      const nx = sizeAt(steps(st + SHRINK.warn * tn.shrink));
      if (nx < sizeAt(steps(st))) { cx.strokeStyle = '#FFD400'; cx.globalAlpha = .9; cx.beginPath(); frame(field(nx), 0); cx.stroke(); }
      cx.restore();
    }
    [...c.b, c.rock].forEach((q, i) => { cx.fillStyle = q; cx.beginPath(); all(); frame(f, i * H * .017); cx.fill('evenodd'); });
    props(); guide(); foeGuide();
    const lost = state === 'over';
    const s = spaceT; spaceT = 0;                         // the Space effect is the moved center line
    if (!(lost && won)) drawFoe();
    if (!(lost && !won)) { if (!lost) auraBack(); plane(0); redPulse(P); if (!lost) auraFront(); }
    spaceT = s; ice(P); ice(foe);
    if (lost && ball) drawBall();
    cx.restore();
  }

  /* ---------- Score bar and menu ---------- */
  const hud = document.createElement('div'), left = document.getElementById('timer').parentElement, clock = 'ink w-24 text-center font-display text-3xl tabular-nums [.touch_&]:w-16 [.touch_&]:text-xl';
  hud.hidden = true;
  hud.className = 'pointer-events-none absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-4 [.touch_&]:top-1.5 [.touch_&]:gap-2';
  document.getElementById('timers').before(hud);
  const heart = v => `<svg class="h-7 w-7 ${v ? 'text-heart' : 'text-sky/25'} [.touch_&]:h-5 [.touch_&]:w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21 3.8 12.8a5 5 0 0 1 8.2-5.6 5 5 0 0 1 8.2 5.6Z"/></svg>`;
  const icon = (k, c) => `<span class="orb orb-${k} absolute ${c} rounded-full"></span><svg class="relative h-1/2 w-1/2 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square" aria-hidden="true">${ICON[k]}</svg>`;
  const side = (name, n, me, items) => `<div class="relative flex w-60 items-center gap-3 ${me ? 'justify-end' : 'flex-row-reverse justify-end'} [.touch_&]:w-40 [.touch_&]:gap-2"><p class="ink font-display text-xs uppercase tracking-wider [.touch_&]:text-[10px]">${name}</p><p class="flex" aria-label="${name}: ${n} of 3 hearts">${[0, 1, 2].map(i => heart(me ? 2 - i < n : i < n)).join('')}</p>${items ? `<p class="absolute top-full flex gap-1 pt-1 ${me ? 'right-0' : human ? 'left-0' : 'left-0 [.touch_&]:left-auto [.touch_&]:right-0'}" aria-label="${human ? `Active drops of ${name}` : 'Drops of the computer'}">${items.map(o => `<span class="flex items-center gap-1"><span class="relative grid h-6 w-6 place-items-center [.touch_&]:h-5 [.touch_&]:w-5">${icon(o.k, 'inset-0')}</span>${human ? `<span class="ink min-w-5 font-display text-sm tabular-nums">${o.s}</span>` : ''}</span>`).join('')}</p>` : ''}</div>`;
  // the button of each slot, in the order A S D Q W E. The keys of the four main buttons are round, like on a controller
  const MARKS = { Xbox: ['X', 'A', 'B', 'LB', 'Y', 'RB'], PlayStation: ['□', '✕', '○', 'L1', '△', 'R1'] };
  const SHAPES = { '□': 'M6 6h12v12H6z', '✕': 'M6 6l12 12M18 6 6 18', '○': 'M12 5a7 7 0 1 0 .01 0z', '△': 'M12 5l8 14H4z' };
  const mark = (i, k = kind) => MARKS[k === 'PlayStation' ? k : 'Xbox'][i], round = i => i < 3 || i === 4;
  const slotName = i => mark(i) === '△' ? 'Triangle' : mark(i);
  const corner = (i, k = kind) => {                       // the small sign on the top left corner of a slot
    const m = mark(i, k);
    return `<span class="absolute -left-1.5 -top-1.5 z-10 grid h-7 min-w-7 place-items-center border-2 border-sky/40 bg-deep font-display text-xs leading-none text-white [.touch_&]:h-5 [.touch_&]:min-w-5 [.touch_&]:border [.touch_&]:text-[9px] ${round(i) ? 'rounded-full' : 'rounded-md px-1 [.touch_&]:px-0.5'}">${SHAPES[m] ? `<svg class="h-4 w-4 [.touch_&]:h-3 [.touch_&]:w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" aria-hidden="true"><path d="${SHAPES[m]}"/></svg>` : m}</span>`;
  };
  const slots = ['left-6', 'right-6'].map((c, i) => {     // the slots of each player in Local PvP, with the button that uses each one
    const e = document.createElement('div');
    e.hidden = true; e.setAttribute('aria-label', `Slots of Player ${i + 1}`);
    e.className = `pointer-events-none absolute top-3 ${c} flex gap-2 [.touch_&]:bottom-4 [.touch_&]:top-auto`;
    hud.after(e);
    return e;
  });
  const tile = (it, i, k) => `<span class="relative grid h-12 w-12 place-items-center border-2 bg-deep [.touch_&]:h-10 [.touch_&]:w-10 ${round(i) ? 'rounded-full' : 'rounded-xl'} ${it ? 'border-sky' : 'border-sky/30'}">${corner(i, k)}<span class="relative grid h-8 w-8 place-items-center [.touch_&]:h-6 [.touch_&]:w-6">${it ? icon(it.k, 'inset-0') : ''}</span></span>`;
  let slotSig = '';
  function paintHud() {
    const act = human ? [[shieldT, slowT, magnetT, spaceT, agilityT, P.bounce, P.freeze], TIMED.map(k => foe[k])].map(T => TIMED.map((k, i) => ({ k, s: Math.ceil(T[i]) })).filter(o => o.s > 0)) : [null, foe.owned];
    const s = [lives, foe.lives, JSON.stringify(act), Math.floor(t)].join('|');
    if (human) {
      const u = JSON.stringify([owned, foe.owned, open.length, foe.cap, kinds]);
      if (u !== slotSig) {
        slotSig = u;
        [[owned, open.length], [foe.owned, foe.cap]].forEach(([l, n], p) => slots[p].innerHTML = Array.from({ length: n }, (_, i) => tile(l.find(o => o.slot === i), i, kinds[p])).join(''));
      }
    }
    if (s === hudSig) return;
    hudSig = s;
    hud.innerHTML = side(human ? 'Player 1' : 'You', lives, true, act[0]) + `<p class="${clock}">${fmt(Math.floor(t))}</p>` + side(human ? 'Player 2' : 'Computer', foe.lives, false, act[1]);
  }
  const choice = (name, title, grid, items, now) => {    // a row of options in the menu
    const e = document.createElement('fieldset');
    e.className = `grid gap-1 whitespace-nowrap rounded-md border border-sky/30 p-1 ${grid}`;
    e.innerHTML = `<legend class="sr-only">${title}</legend>` + items.map(([v, l]) => `<label class="cursor-pointer"><input type="radio" name="${name}" value="${v}" class="peer sr-only"${v === now ? ' checked' : ''}><span class="${SEG} !text-[11px] !tracking-normal">${l}</span></label>`).join('');
    return e;
  };
  const box = choice('duel', 'Opponent', 'grid-cols-[auto_auto]', [['cpu', 'VS computer'], ['pvp', 'Local PvP']], mode);
  const lvBox = choice('duel-level', 'Difficulty', 'grid-cols-3', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], level);
  const padBox = document.createElement('div'), duoBox = document.createElement('div'), row = (a, b) => `<dt class="font-display text-xs uppercase tracking-wider">${a}</dt><dd class="text-sky">${b}</dd>`;
  padBox.className = 'grid grid-cols-2 gap-1 [.touch_&]:col-span-2 [.touch_&]:gap-2'; padBox.setAttribute('aria-live', 'polite');
  duoBox.className = 'grid gap-2 min-[480px]:grid-cols-2 [.touch_&]:contents'; // one row: the opponent, then the difficulty or the controllers
  duoBox.append(box, lvBox, padBox); skinsEl.before(duoBox);
  lvBox.addEventListener('change', e => { level = e.target.value; lsSet('pp-duel-level', level); if (state === 'ready') paint(); });
  box.addEventListener('change', e => { mode = e.target.value; lsSet('pp-duel', mode); intro(); });
  function paintPads(G) {                                 // a box lights up while its player holds a button
    const s = G.map(g => g ? [brand(g), g.buttons.some(b => b.pressed)].join() : '-').join('|') + blocked;
    if (s === padSig) return;
    padSig = s;
    padBox.innerHTML = blocked ? '<p class="col-span-2 rounded-md border border-sky/30 px-2 py-1 text-xs leading-tight text-sky">This browser blocks controllers. Use Chrome, Edge or Safari.</p>'
      : G.map((g, i) => `<p class="rounded-md border px-2 py-1 text-xs leading-tight transition-colors [.touch_&]:px-3 [.touch_&]:py-1.5 ${g && g.buttons.some(b => b.pressed) ? 'border-white bg-sky/20' : 'border-sky/30'}"><span class="block font-display text-[11px] uppercase">Player ${i + 1}</span><span class="${g ? 'text-gold' : 'text-sky'}">${g ? brand(g) || 'Connected' : 'Press a button'}</span></p>`).join('');
  }
  const tuneBox = document.createElement('div'), tuneAll = [...ui.tune.children], tuneSave = document.getElementById('tuneSave');
  const shared = new Set([tuneAll[0], tuneAll[tuneAll.length - 1], ...['t-mvol', 't-svol'].map(i => document.getElementById(i).closest('label'))]);
  shared.add(document.getElementById('t-mvol').closest('label').previousElementSibling);
  const saveWord = tuneSave.textContent;
  tuneBox.className = 'mt-4 grid gap-4';
  tuneBox.innerHTML = TUNE.map(([k, l, a, b, sec]) => `<label for="d-${k}" class="grid gap-2 text-sm"><span class="flex justify-between"><span>${l}</span><output id="do-${k}" class="tabular-nums text-sky"></output></span><input id="d-${k}" type="range" min="${a}" max="${b}" step="${sec ? .5 : .05}" class="w-full accent-gold"></label>`).join('');
  tuneAll[0].after(tuneBox);
  const paintTune = () => TUNE.forEach(([k, , , , sec]) => { document.getElementById('d-' + k).value = tn[k]; document.getElementById('do-' + k).textContent = sec ? `${tn[k]} sec` : k === 'shrink' && !tn[k] ? 'Off' : Math.round(tn[k] * 100) + '%'; });
  const keepTune = () => { lsSet('pp-duel-tune', JSON.stringify(tn)); paintTune(); };
  tuneBox.addEventListener('input', e => { e.stopPropagation(); tn[e.target.id.slice(2)] = +e.target.value; keepTune(); tuneSave.textContent = 'Save as default'; });
  ui.reset.addEventListener('click', e => {               // in Duel, Reset changes only the settings of Duel
    if (game !== 'duel') return;
    e.stopImmediatePropagation(); Object.assign(tn, tn0); keepTune(); tuneSave.textContent = 'Save as default';
  }, true);
  tuneSave.addEventListener('click', e => {               // in Duel, Save keeps only the settings of Duel
    if (game !== 'duel') return;
    e.stopImmediatePropagation(); Object.assign(tn0, tn); lsSet('pp-duel-tune0', JSON.stringify(tn0)); tuneSave.textContent = 'Saved';
  }, true);
  function tuneFor(duel) {
    tuneAll.forEach(e => e.classList.toggle('hidden', duel && !shared.has(e)));
    tuneBox.classList.toggle('hidden', !duel); tuneSave.textContent = duel ? 'Save as default' : saveWord;
    tuneAll[0].textContent = duel ? 'Duel tuning' : 'Flight tuning';
  }
  paintTune();
  let ctlKeep = null;
  function paintControls(two) {                           // the controls list of the menu
    if (two && ctlKeep === null) {
      ctlKeep = ctrlList.innerHTML;
      ctrlList.innerHTML = row('Left stick', 'Steer. The D-pad works too.') + row('Buttons', 'Use the drop in the slot with that button') + row('Menu, Options', 'Start and pause') + row('In menus', 'Stick or D-pad to move, ✕ or A to select, ○ or B to go back.') + row('F', 'Fullscreen');
    } else if (!two && ctlKeep !== null) {
      ctrlList.innerHTML = ctlKeep; ctlKeep = null;
      if (touch) paintSteer();
    }
  }
  function paint() {
    const duel = game === 'duel';
    tuneFor(duel);
    const two = pvp(), show = duel && live && state !== 'ready';
    left.hidden = duel; hud.hidden = !show;
    duoBox.hidden = !duel; lvBox.hidden = two; padBox.hidden = !two; ui.btn.disabled = two && !ready() || noMaps();
    slots.forEach(e => e.hidden = !(show && human)); itemsEl.hidden = timersEl.hidden = vig.hidden = show && human; // the shading follows Player 1 only
    if (touch) document.querySelector('input[name=msteer]').closest('fieldset').hidden = two;
    paintControls(two); slotSig = padSig = '';
    if (two) paintPads(pads());
    setLives();
    puList.innerHTML = (duel ? HELP : PUPS).map(pupLi).join('');
    if (!hud.hidden) { hudSig = ''; paintHud(); }
    if (!duel) return;
    ui.title.textContent = !two && best[level] ? `Beat ${num(best[level])}` : 'Duel';
    goalEl.textContent = two ? 'Pair both controllers by Bluetooth. Stay on your half, collect drops and hit the other plane with Blast. It flies where your arrow points. The walls close in. Lose three hearts and you are out.' : 'Win fast to score high. Stay on your half, collect drops and hit the computer with Blast. It flies where your arrow points. The walls close in. Lose three hearts and you are out.';
  }
  return {
    on, mine: o => mine(o, false), levels: LEVELS, start, update, draw, paint, fire, poll, kind: () => kind, mark, round, corner, slotName, pvp, ready, paused, zone: () => z, foe: () => foe, t: () => t, stop() { live = false; P.bounce = P.freeze = 0; },
    resize(sx, sy) {
      if (!foe) return;
      foe.x *= sx; foe.y *= sy; foe.tx *= sx; foe.ty *= sy;
      bolts.forEach(b => { b.x *= sx; b.y *= sy; });
    }
  };
})();
