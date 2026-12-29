/* Paper Pilot: Duel mode. Two planes on a still field, one on each half. Only the drops can eliminate the other plane.
   Loaded after the main game script in paper-pilot.html and before the game starts.
   The player is the global plane `P` with the global inventory and timers. The computer is `foe`, with the same rules. */
window.DU = (() => {
  /* ---------- Rules, in one place for easy tuning ---------- */
  const SIZE = .8;                                        // plane size compared to the other modes
  const BOLT = .8;                                        // Blast speed, in field views per sec
  const SHRINK = { first: 20, every: 12, step: .11, min: .45, warn: 3, move: 1.2 };
  const DROPS = { every: 1.7, max: 3 };                   // one drop per half, this often, up to this many
  const ODDS = { blast: 6, agility: 2, slow: 1.5, magnet: 1.2, extra: .8, space: .8, shield: .7, health: .5 };
  const LATE = { shield: 0, health: 0, extra: 0 };        // odds after the last shrink, so that a duel always ends
  const HELP = [
    ['blast', 'Blast', 'The only weapon. A hit costs one heart.'], ['shield', 'Shield', 'No damage, 5 to 10 sec.'],
    ['slow', 'Slow-mo', 'The other plane moves at half speed.'], ['magnet', 'Magnet', 'Pulls drops, also from the other half.'],
    ['space', 'Space', 'Your half gets larger, 5 to 10 sec.'], ['agility', 'Agility', 'Snappier steering, 5 to 10 sec.'],
    ['extra', 'Extra', 'Extra slot on Q, W, E or R.'], ['heart', 'Heart', '+1 life.']];
  const TIMED = ['shield', 'slow', 'magnet', 'space', 'agility'];
  const ZONES = [0, 2, 6, 4, 5];                          // colors only. Carbon copy is out: the other plane is charcoal too

  let live = false, foe = null, z = ZN[0], t = 0, size = 1, mid = 0, dropT = 0, fullCd = 0, trail = [], hudSig = '', won = false;
  const on = () => game === 'duel' && live && state !== 'ready';
  const len = () => P.L0 * SIZE;

  /* ---------- Field ---------- */
  const steps = s => s < SHRINK.first ? 0 : 1 + Math.floor((s - SHRINK.first) / SHRINK.every);
  const sizeAt = n => Math.max(SHRINK.min, 1 - SHRINK.step * n);
  const last = () => sizeAt(steps(t)) <= SHRINK.min;
  const field = (s = size) => {                           // the score bar stays above the walls
    const BAND = H * .068;
    const k = KV(), top = (touch ? 48 : 60) * k - OY() + BAND, bot = H + OY() - BAND - H * .015;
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
    const R = H * .3, dx = p.tx - p.x, dy = p.ty - p.y, k = Math.min(1, R / (Math.hypot(dx, dy) || 1)), px = dx * k, py = dy * k, e = 1 - Math.exp(-dt / .08);
    g.x += (px - g.x) * e; g.y += (py - g.y) * e;
    const a = eff('agility', .2) * ag, wx = a / (.9 * eff('inertia', .1)), wy = a / (.6 * eff('inertia', .1) * eff('vinertia', .1));
    p.vx += (wx * wx * (clamp(p.x + px * GAIN, B.minX, B.maxX) - p.x) - 2 * wx * p.vx) * dt;
    p.vy += (wy * wy * (clamp(p.y + py * GAIN, B.minY, B.maxY) - p.y) * cfg.vspeed * eff('vinertia', .1) - 2 * wy * p.vy) * dt;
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
  const pick = () => {
    const w = Object.entries(ODDS).map(([k, v]) => [k, last() && k in LATE ? LATE[k] : v]);
    let r = Math.random() * w.reduce((s, q) => s + q[1], 0);
    return (w.find(q => (r -= q[1]) < 0) || w[0])[0];
  };
  const covered = (x, y) => {                             // true if a control on the screen hides this place
    const k = KV(), g = P.L0 * .25 / k, X = x / k, Y = (y + OY()) / k;
    return [itemsEl, joyEl, ui.fs, sndBtn].some(e => { const b = e.getBoundingClientRect(); return b.width && X > b.left - g && X < b.right + g && Y > b.top - g && Y < b.bottom + g; });
  };
  const mine = (o, right) => right ? o.x > line() : o.x <= line();
  function drop(right, k = pick()) {
    const B = area(right), p = right ? foe : P;
    let x, y, n = 0;
    do { x = rand(B.minX, B.maxX); y = rand(B.minY, B.maxY); } while (n++ < 20 && (covered(x, y) || Math.hypot(x - p.x, y - p.y) < len() * 1.3 || orbs.some(o => Math.hypot(x - o.x, y - o.y) < len() * .7)));
    orbs.push({ x, y, k, ...(TIMED.includes(k) ? { n: 5 + Math.floor(Math.random() * 6) } : {}) });
    pops.push({ x, y, t: 0, c: k === 'health' ? '#FF7A7A' : COL[k], r: P.L0 * .21, a: 0 });
  }
  function collect(dt) {
    const r = P.L0 * .22;
    if (fullCd > 0) fullCd -= dt;
    orbs = orbs.filter(o => {
      const me = near(P, 1, o.x, o.y, r), it = !me && near(foe, -1, o.x, o.y, r);
      if (!me && !it) return true;
      if (me && !can(o.k)) {
        if (fullCd <= 0 && o.k !== 'extra') { fullCd = 2; toast(o.k === 'health' ? 'lives' : 'full'); }
        return true;
      }
      if (it && !foeCan(o.k)) return true;
      pops.push({ x: o.x, y: o.y, t: 0, c: o.k === 'health' ? '#FF7A7A' : COL[o.k], r: P.L0 * .21, a: rand(0, 6.283) });
      if (it) {
        if (o.k === 'health') foe.lives++; else if (o.k === 'extra') foe.cap++; else foe.owned.push({ k: o.k, n: o.n });
        return false;
      }
      music.grab();
      if (o.k === 'health') { lives++; toast('health'); }
      else if (o.k === 'extra') {
        const f = [3, 4, 5, 6].filter(i => !open.includes(i)), i = f.includes(o.key) ? o.key : f[0];
        open.push(i); cap = open.length; sig = ''; toast('extra', KEYS[i]);
      } else add(o.k, o.n);
      return false;
    });
  }
  const foeCan = k => k === 'health' ? foe.lives < 3 : k === 'extra' ? foe.cap < 7 : foe.owned.length < foe.cap;
  function pull(p, dt) {
    const R = len() * 5, v = len() * 3.6 * cfg.mstr * dt;
    orbs.forEach(o => {
      const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy);
      if (d < R && d > 1 && (p === P ? can(o.k) : foeCan(o.k))) { const m = Math.min(v * (1 - .8 * d / R), d) / d; o.x += dx * m; o.y += dy * m; }
    });
  }

  /* ---------- Power-ups ---------- */
  function shoot(p, dir, by) {
    const L = len(), a = clamp((p.a || 0) * 1.5, -.52, .52), ux = Math.cos(a) * dir, uy = Math.sin(a);
    bolts.push({ by, x: p.x + L * .5 * ux, y: p.y + L * .5 * uy, ux, uy, d: 0, h0: L * .15, h: L * .15, t: 0 });
    shk = .1;
  }
  function fire(it) {
    if (state !== 'play') return;
    music.use(it.k);
    if (it.k === 'blast') shoot(P, 1, 0);
    else if (it.k === 'slow') { foe.slow = it.n; foe.TM.slow = it.n; }
    else {
      TM[it.k] = it.n; skinK = it.k;
      if (it.k === 'shield') shieldT = it.n; else if (it.k === 'magnet') magnetT = it.n; else if (it.k === 'space') spaceT = it.n; else agilityT = it.n;
    }
    deplete(it);
  }
  function foeUse(k) {
    const i = foe.owned.findIndex(o => o.k === k);
    if (i < 0) return false;
    const it = foe.owned.splice(i, 1)[0];
    if (k === 'blast') { shoot(foe, -1, 1); music.use('blast'); }
    else if (k === 'slow') { slowT = TM.slow = it.n; music.use('slow'); toast('msg', ['You are slowed', 'slow']); }
    else { foe[k] = it.n; foe.TM[k] = it.n; }
    return true;
  }
  function boom(x, y, by) {
    const R = len() * .85;
    waves.push({ x, y, t: 0, R }); shk = .2;
    burst(x, y, z.b[1], 10, W * .25);
    const p = by ? P : foe;
    if (Math.hypot(p.x - x, p.y - y) < R) hurt(by);
  }
  function hurt(by) {
    const p = by ? P : foe;
    if ((by ? inv : foe.inv) > 0) return;
    if ((by ? shieldT : foe.shield) > 0) { music.bounce(); fx.push({ x: p.x, y: p.y, t: 0, c: '#95FF80' }); return; }
    burst(p.x, p.y, '#FFFFFF', 18, W * .3); shk = .3; hitT = .12; music.hit();
    if (by) { inv = 1.4; lives--; dmg(); } else { foe.inv = 1.4; foe.lives--; }
    if (by ? !lives : !foe.lives) end(!by);
  }
  function fireworks(dt) {
    const v = VW() * BOLT * dt, f = field();
    bolts.forEach(b => {
      b.t += dt;
      for (let i = 0; i < 3 && !b.dead; i++) {
        b.x += b.ux * v / 3; b.y += b.uy * v / 3; b.d += v / 3; b.h = b.h0 + b.d * .02;
        if (b.x < f.x0 || b.x > f.x1 || b.y < f.y0 || b.y > f.y1 || near(b.by ? P : foe, b.by ? 1 : -1, b.x, b.y, b.h * .75)) b.dead = true;
      }
      if (b.dead) boom(b.x, b.y, b.by);
    });
    bolts = bolts.filter(b => !b.dead);
  }

  /* ---------- Computer pilot ---------- */
  function think(dt) {
    const L = len(), B = area(true), v = VW() * BOLT, has = k => foe.owned.some(o => o.k === k);
    foe.cd -= dt; foe.useCd -= dt; foe.errT -= dt;
    if (foe.errT <= 0) { foe.errT = rand(.5, 1); foe.err = rand(-1, 1) * L; foe.lead = rand(0, .3); }
    if ((foe.th -= dt) > 0) return;
    foe.th = .08;
    let danger = null;
    bolts.forEach(b => {
      if (b.by) return;
      b.seen ??= Math.random() < .65 ? b.t + rand(.16, .36) : 1e9;
      const s = (foe.x - b.x) / (b.ux * v);
      if (b.t < b.seen || s < -.06) return;
      const y = b.y + b.uy * v * s, need = L * .5 + b.h;
      if (Math.abs(foe.y - y) < need && (!danger || s < danger.s)) danger = { s, y, need };
    });
    if (danger && foe.inv <= 0 && foe.shield <= 0) {
      let d = foe.y > danger.y ? 1 : -1;
      if (d > 0 ? danger.y + danger.need > B.maxY : danger.y - danger.need < B.minY) d = -d;
      foe.ty = danger.y + d * danger.need * 1.6;
      if (danger.s < .4 && Math.abs(foe.y - danger.y) < danger.need * .7) foeUse('shield');
      return;
    }
    const armed = has('blast'), items = orbs.filter(o => mine(o, true) && foeCan(o.k)).sort((a, b) => rate(a) - rate(b)), o = items[0];
    const aim = clamp(P.y + P.vy * foe.lead + foe.err, B.minY, B.maxY);
    if (armed && (foe.hunt += .08) < 1.6) { foe.ty = aim; foe.tx = o ? o.x : B.minX + (B.maxX - B.minX) * .6; }
    else if (o) { foe.tx = o.x; foe.ty = o.y; if (foe.hunt > 2.6) foe.hunt = 0; }
    else { foe.tx = B.minX + (B.maxX - B.minX) * (.5 + .3 * Math.sin(t * .7)); foe.ty = armed ? aim : (B.minY + B.maxY) / 2 + (B.maxY - B.minY) * .35 * Math.sin(t * 1.3); }
    if (armed && foe.cd <= 0 && (shieldT <= 0 || foe.owned.length >= foe.cap)) {
      const y = foe.y + Math.tan(clamp(foe.a * 1.5, -.52, .52)) * (foe.x - P.x);
      if (Math.abs(y - P.y - foe.err) < L * .3) { foeUse('blast'); foe.cd = rand(1, 2.2); foe.hunt = 0; return; }
    }
    if (foe.useCd <= 0) {
      const k = ['magnet', 'space', 'agility', ...(armed && slowT <= 0 ? ['slow'] : []), ...(foe.lives < 2 ? ['shield'] : [])].find(has) || (!armed && foe.owned.length >= foe.cap && foe.owned[0].k);
      if (k) foeUse(k);
      foe.useCd = rand(.8, 2);
    }
  }
  const rate = o => Math.hypot(o.x - foe.x, o.y - foe.y) * (o.k === 'blast' ? .6 : o.k === 'health' ? .5 : 1);

  /* ---------- Match ---------- */
  function start() {
    live = true; won = false; t = 0; size = 1; mid = 0; dropT = .8; fullCd = 0; trail = []; hudSig = '';
    z = ZN[ZONES[Math.floor(Math.random() * ZONES.length)]];
    goZone(z); banner = null; state = 'play'; orbs = []; bolts = [];
    P.L = len();
    foe = { x: 0, y: H / 2, vx: 0, vy: 0, tx: 0, ty: 0, a: 0, lift: .5, G: { x: 0, y: 0 }, lives: 3, owned: [], cap: 3, inv: 0, shield: 0, slow: 0, magnet: 0, space: 0, agility: 0, AG: 1, TM: {}, trail: [], cd: 2.5, useCd: 1, errT: 0, err: 0, lead: 0, th: 0, hunt: 0 };
    const f = field();
    P.x = P.tx = f.x0 + f.w * .4; foe.x = foe.tx = f.x1 - f.w * .4; P.y = P.ty = foe.y = foe.ty = (f.y0 + f.y1) / 2;
    [false, true].forEach(r => { drop(r, 'blast'); drop(r); });
    paint(); toast('msg', ['Hit the other plane with Blast', 'gold']);
  }
  function end(win) {
    won = win; state = 'over'; music.stopHum(); shieldT = slowT = magnetT = spaceT = agilityT = 0;
    const p = win ? foe : P, d = win ? 1 : -1;
    ball = { x: p.x, y: p.y, vx: d * W * .16, vy: -H * .55, r: 0, t: 0 };
    if (win) music.zone(); else music.die();
    music.fade(); unlock(); stage.classList.remove('cursor-none');
    const b0 = ball, n = win ? lives : foe.lives, h = `${n} ${n === 1 ? 'heart' : 'hearts'}`, s = Math.floor(t);
    paintLevels();
    ui.title.textContent = win ? 'You win' : 'You lose';
    ui.text.textContent = `${win ? 'You had' : 'The computer had'} ${h} left after ${s} sec.`;
    ui.btn.textContent = 'Duel again'; menuBtn.hidden = false; setupEl.hidden = false;
    setTimeout(() => { if (state === 'over' && ball === b0) { ui.panel.hidden = false; ui.btn.focus(); } }, calm ? 0 : 1300);
  }
  function update(dt) {
    P.L = len(); cam = { z: 1, ox: 0, oy: 0, e: 1 };
    if (hitT > 0) { hitT -= dt; dt *= .3; }
    if (shk > 0) shk -= dt;
    wt += dt;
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
    const n0 = steps(t); t += dt; flown = t;
    const n = steps(t), to = sizeAt(n);
    if (n !== n0 && sizeAt(n0) > to) music.thud();
    size = Math.max(to, size - SHRINK.step / SHRINK.move * dt);
    const cut = (v, k = dt) => Math.max(0, v - k);
    shieldT = cut(shieldT); slowT = cut(slowT); magnetT = cut(magnetT); spaceT = cut(spaceT); agilityT = cut(agilityT); inv = cut(inv);
    ['shield', 'slow', 'magnet', 'space', 'agility', 'inv'].forEach(k => foe[k] = cut(foe[k]));
    const q = 1 - Math.exp(-dt / .35);
    AG += ((agilityT > 0 ? 1.5 : 1) - AG) * q; foe.AG += ((foe.agility > 0 ? 1.5 : 1) - foe.AG) * q;
    mid += (((spaceT > 0) - (foe.space > 0)) * .3 - mid) * q;
    const A = area(false), B = area(true);
    steerIn(dt, A); think(dt);
    fly(P, A, AG, dt * (slowT > 0 ? .5 : 1), G); fly(foe, B, foe.AG, dt * (foe.slow > 0 ? .5 : 1), foe.G);
    if (magnetT > 0) pull(P, dt);
    if (foe.magnet > 0) pull(foe, dt);
    const f = field(), r = P.L0 * .25;
    orbs.forEach(o => { o.x = clamp(o.x, f.x0 + r, f.x1 - r); o.y = clamp(o.y, f.y0 + r, f.y1 - r); });
    collect(dt); fireworks(dt);
    if (state !== 'play') return;
    if ((dropT -= dt) <= 0) {
      dropT = DROPS.every;
      [false, true].forEach(right => { if (orbs.filter(o => mine(o, right)).length < DROPS.max) drop(right); });
    }
    [[P, trail], [foe, foe.trail]].forEach(([p, T]) => { T.push([p.x, p.y, t]); while (T[0][2] < t - .4) T.shift(); });
    paintHud();
  }

  /* ---------- Drawing ---------- */
  const frame = (f, g) => {                               // the field shape, with cut corners, `g` px larger than the field
    const c = H * .07 + g * .41, a = f.x0 - g, b = f.y0 - g, d = f.x1 + g, e = f.y1 + g;
    [[a + c, b], [d - c, b], [d, b + c], [d, e - c], [d - c, e], [a + c, e], [a, e - c], [a, b + c]].forEach(([x, y], i) => cx[i ? 'lineTo' : 'moveTo'](x, y));
    cx.closePath();
  };
  function tail(T, dir, color) {
    if (T.length < 3) return;
    const L = len(), n = T.length;
    cx.fillStyle = color; cx.globalAlpha = .4;
    [-.07, .07].forEach(k => {
      const h = L * .016, at = ([x, y]) => [x - dir * L * .4, y + k * L];
      cx.beginPath();
      T.forEach((p, i) => { const [x, y] = at(p); cx[i ? 'lineTo' : 'moveTo'](x, y - h * i / n); });
      for (let i = n - 1; i >= 0; i--) { const [x, y] = at(T[i]); cx.lineTo(x, y + h * i / n); }
      cx.fill();
    });
    cx.globalAlpha = 1;
  }
  const blink = v => v > 0 && state === 'play' && Math.floor(v * 10) % 2;
  function drawFoe() {
    const o = { x: P.x, y: P.y, a: P.a, L: P.L, lift: P.lift }, T = [shieldT, slowT, magnetT, agilityT, TM.slow, P.vy];
    cx.save(); cx.translate(foe.x * 2, 0); cx.scale(-1, 1);
    Object.assign(P, { x: foe.x, y: foe.y, a: foe.a, lift: foe.lift, vy: foe.vy });
    shieldT = foe.shield; slowT = foe.slow; magnetT = foe.magnet; agilityT = foe.agility; TM.slow = foe.TM.slow;
    auraBack(); plane(z.rock, cx, 0, H * .012); plane(blink(foe.inv) ? z.b[1] : 0, cx, 0, 0, 'copy'); auraFront();
    [shieldT, slowT, magnetT, agilityT, TM.slow, P.vy] = T; Object.assign(P, o); cx.restore();
  }
  function draw() {
    const f = field(), T = -OY() - 20, B = H + OY() + 20, m = line(), px = Math.max(2, H * .004), all = () => cx.rect(-W, T - 40, VW() + 2 * W, B - T + 80);
    PZ = z;
    cx.clearRect(0, 0, W, H); cx.save(); cx.scale(1 / KV(), 1 / KV()); cx.translate(0, OY());
    if (shk > 0 && !calm) { const a = P.L * .1 * shk / .3; cx.translate(rand(-a, a), rand(-a, a)); }
    cx.fillStyle = z.air; cx.fillRect(-W, T - 40, VW() + 2 * W, B - T + 80); motif(z);
    if (state === 'play') {
      cx.save(); cx.strokeStyle = '#FFFFFF'; cx.lineWidth = px; cx.setLineDash([H * .025, H * .02]); cx.globalAlpha = .55;
      cx.beginPath(); cx.moveTo(m, f.y0); cx.lineTo(m, f.y1); cx.stroke();
      const nx = sizeAt(steps(t + SHRINK.warn));
      if (nx < sizeAt(steps(t))) { cx.strokeStyle = '#FFD400'; cx.globalAlpha = .9; cx.beginPath(); frame(field(nx), 0); cx.stroke(); }
      cx.restore();
    }
    [...z.b, z.rock].forEach((c, i) => { cx.fillStyle = c; cx.beginPath(); all(); frame(f, i * H * .017); cx.fill('evenodd'); });
    props(); guide();
    const lost = state === 'over';
    if (!lost) { tail(trail, 1, skin() ? COL[skin()] : z.b[0]); tail(foe.trail, -1, '#8A92A0'); }
    const s = spaceT; spaceT = 0;                         // the Space effect is the moved center line
    if (!(lost && won)) drawFoe();
    if (!(lost && !won)) { if (!lost) auraBack(); plane(blink(inv) ? z.b[1] : 0); if (!lost) auraFront(); }
    spaceT = s;
    if (lost && ball) drawBall();
    cx.restore();
  }

  /* ---------- Score bar and menu ---------- */
  const hud = document.createElement('div'), left = document.getElementById('timer').parentElement, clock = 'ink w-24 text-center font-display text-3xl tabular-nums [.touch_&]:w-16 [.touch_&]:text-xl';
  hud.hidden = true;
  hud.className = 'pointer-events-none absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-4 [.touch_&]:top-1.5 [.touch_&]:gap-2';
  document.getElementById('timers').before(hud);
  const heart = v => `<svg class="h-7 w-7 ${v ? 'text-heart' : 'text-sky/25'} [.touch_&]:h-5 [.touch_&]:w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21 3.8 12.8a5 5 0 0 1 8.2-5.6 5 5 0 0 1 8.2 5.6Z"/></svg>`;
  const side = (name, n, me, items) => `<div class="relative flex w-60 items-center gap-3 ${me ? 'justify-end' : 'flex-row-reverse justify-end'} [.touch_&]:w-40 [.touch_&]:gap-2"><p class="ink font-display text-xs uppercase tracking-wider [.touch_&]:text-[10px]">${name}</p><p class="flex" aria-label="${name}: ${n} of 3 hearts">${[0, 1, 2].map(i => heart(me ? 2 - i < n : i < n)).join('')}</p>${items ? `<p class="absolute left-0 top-full flex gap-1 pt-1 [.touch_&]:left-auto [.touch_&]:right-0" aria-label="Drops of the computer">${items.map(o => `<span class="relative grid h-6 w-6 place-items-center [.touch_&]:h-5 [.touch_&]:w-5"><span class="orb orb-${o.k} absolute inset-0 rounded-full"></span><svg class="relative h-3 w-3 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square" aria-hidden="true">${ICON[o.k]}</svg></span>`).join('')}</p>` : ''}</div>`;
  function paintHud() {
    const s = [lives, foe.lives, foe.owned.map(o => o.k), Math.floor(t)].join('|');
    if (s === hudSig) return;
    hudSig = s;
    hud.innerHTML = side('You', lives, true) + `<p class="${clock}">${fmt(Math.floor(t))}</p>` + side('Computer', foe.lives, false, foe.owned);
  }
  function paint() {
    const duel = game === 'duel';
    left.hidden = duel; hud.hidden = !(duel && live && state !== 'ready');
    setLives();
    puList.innerHTML = (duel ? HELP : PUPS).map(pupLi).join('');
    if (!hud.hidden) { hudSig = ''; paintHud(); }
    if (!duel) return;
    ui.title.textContent = 'Duel';
    goalEl.textContent = 'Stay on your half, collect drops and hit the computer with Blast. The walls close in. Lose three hearts and you are out.';
  }
  return {
    on, start, update, draw, paint, fire, zone: () => z, foe: () => foe, t: () => t, stop() { live = false; },
    resize(sx, sy) {
      if (!foe) return;
      foe.x *= sx; foe.y *= sy; foe.tx *= sx; foe.ty *= sy; foe.trail = []; trail = [];
      bolts.forEach(b => { b.x *= sx; b.y *= sy; });
    }
  };
})();
