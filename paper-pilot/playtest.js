/* Paper Pilot: Playtest mode. Settings panel, difficulty, the five test-only maps, and the Clouds world.
   Loaded after the main game script in paper-pilot.html and before the game starts.
   Each entry in `maps` owns one world: init, tick, at (collision), bump, blast, draw, motif. */
window.PT = (() => {
  const $ = id => document.getElementById(id);
  const TAU = Math.PI * 2;

  /* ---------- Worlds ---------- */
  const zone = (i, n, air, rock, ft, ...b) => ({
    i, n, air, rock, b,
    gr: [MX(air, ft, .12), ...[.3, .58, .95].map(k => MX(air, b[3], k))],
    far: [.15, .28, .42].map(k => MX(air, ft, k)),
    sh: MX(air, '#000000', .5),
    li: [b[3], b[2], b[1]]
  });
  const ZX = [
    zone(7, 'DVD', '#121319', '#040406', '#3B3E50', '#FFB3BB', '#FF4B5C', '#A6323E', '#4C1A20'),
    zone(8, 'Doors', '#3A1C0B', '#140803', '#A85C22', '#FFE7C2', '#FFB054', '#D2702A', '#74380F'),
    zone(9, 'Snake', '#1B2407', '#080C01', '#5F7316', '#EDFF8A', '#B9D930', '#7F9C16', '#465A0C'),
    zone(10, 'Push notifications', '#0A2733', '#020E14', '#2B7A99', '#FFFFFF', '#8FE3F5', '#3FB3D4', '#1B6A87'),
    zone(11, 'Meteor shower', '#0B0E22', '#02030A', '#454C86', '#FFF1C2', '#FFB020', '#F2541B', '#6E1B2B')
  ];
  const zoneById = i => i > 6 ? ZX[i - 7] : ZN[i];
  Object.assign(HINT, {
    7: 'Stay clear of the logo', 8: 'Find an open door', 9: 'The snake goes for the plus',
    10: 'You have new notifications', 11: 'Meteors incoming'
  });
  music.voices.push({ tr: -5, w: 'triangle', v: 2, off: 1 }, { tr: 2, w: 'square', v: .9, copy: 1 }, { tr: 0, w: 'square', v: 1, arp: 1 },
    { tr: 4, w: 'triangle', v: 2, off: 1, arp: 1 }, { tr: -3, w: 'sawtooth', v: .9, drive: 1 });

  /* ---------- Settings: [key, label, min, max, step, default, format] ---------- */
  const pct = v => Math.round(v * 100) + '%', int = v => String(v), sec = v => v.toFixed(1) + ' sec';
  const PARAMS = {
    6: [['rate', 'Density', .3, 2.5, .1, 1, pct], ['size', 'Size', .5, 2, .1, 1, pct], ['speed', 'Speed', .4, 2, .1, 1, pct],
      ['depth', 'Depth', 0, 1, .05, 1, pct], ['bounce', 'Bounce', .4, 2, .1, 1, pct], ['hot', 'Dizzy time', 0, 5, .5, 2, sec]],
    7: [['speed', 'Speed', .4, 2.5, .1, 1, pct], ['size', 'Size', .5, 2, .1, 1, pct], ['n', 'Logos', 1, 5, 1, 1, int], ['boost', 'Acceleration', 0, .1, .005, .015, v => '+' + (v * 100).toFixed(1) + '%'], ['every', 'New logo', 5, 60, 5, 10, v => v + ' sec']],
    8: [['change', 'Change', 1, 5, .1, 2, sec], ['gap', 'Door size', .7, 1.3, .05, 1, pct], ['room', 'Room length', .6, 2, .1, 1, pct],
      ['rev', 'Revolving', 0, 1, .05, .1, pct], ['cee', 'C doors', 0, 1, .05, .3, pct], ['zoom', 'Zoom out', 1, 2, .1, 1.2, pct]],
    9: [['len', 'Length', 3, 60, 1, 10, int], ['speed', 'Speed', .4, 2.5, .1, 1, pct], ['size', 'Block size', .6, 1.8, .1, 1, pct],
      ['n', 'Plus signs', 1, 8, 1, 2, int], ['grow', 'Growth', 0, 20, 1, 5, int]],
    10: [['rate', 'Frequency', .1, 3, .1, .5, pct], ['size', 'Size', .6, 1.6, .05, 1, pct], ['speed', 'Speed', .4, 2, .1, 1, pct],
      ['stay', 'Alert stays', .5, 6, .5, 2.5, sec], ['types', 'Types', 1, 5, 1, 5, int], ['vary', 'Variability', 0, 1, .05, .5, pct]],
    11: [['rate', 'Density', .3, 3, .1, 1, pct], ['size', 'Size', .4, 2.5, .1, 1, pct], ['speed', 'Speed', .4, 2, .1, 1, pct],
      ['div', 'Divergence', 0, 1, .05, .15, pct], ['vary', 'Variability', 0, 1, .05, .7, pct]]
  };
  const DIFF = { easy: [1, 1, 0], medium: [1.25, 1.4, 0], hard: [1.85, 1, 75] };
  const set = { map: 0, diff: 'easy', inv: false, v: {}, d: {} };
  try { Object.assign(set, JSON.parse(localStorage.getItem('pp-playtest') || '{}')); } catch (e) {}
  if (!CZ.includes(set.map) && !PARAMS[set.map]) set.map = 0;
  if (!set.m) { if (set.v[10]?.types === 4) delete set.v[10].types; set.m = 1; }
  /* Version 225 changed three defaults: drop saved values that only repeat the old ones. */
  if (set.m < 2) {
    [[7, 'boost', .05], [10, 'rate', 1], [11, 'vary', .5]].forEach(([i, k, old]) => ['v', 'd'].forEach(t => { if (set[t][i]?.[k] === old) delete set[t][i][k]; }));
    set.m = 2;
  }
  /* Version 233: the doors change every 2 sec, not every 2.5 sec. */
  if (set.m < 3) { ['v', 'd'].forEach(t => { if (set[t][8]?.change === 2.5) delete set[t][8].change; }); set.m = 3; }
  /* Version 249: revolving doors are less common. */
  if (set.m < 4) { ['v', 'd'].forEach(t => { if (set[t][8]?.rev === .25) delete set[t][8].rev; }); set.m = 4; }
  /* Version 251: Doors zooms out less, so that Foresight shows more. */
  if (set.m < 5) { ['v', 'd'].forEach(t => { if (set[t][8]?.zoom === 1.5) delete set[t][8].zoom; }); set.m = 5; }
  if (!DIFF[set.diff]) set.diff = 'easy';
  const save = () => { try { localStorage.setItem('pp-playtest', JSON.stringify(set)); } catch (e) {} };
  /* `run` is the map whose code is running now. Record uses the saved defaults, Playtest also uses the live sliders. */
  let run = 0;
  const val = k => { const i = run || set.map; return (game === 'playtest' ? set.v[i]?.[k] : undefined) ?? set.d[i]?.[k] ?? PARAMS[i].find(p => p[0] === k)[5]; };
  const as = (i, fn) => { const r = run; run = i; try { return fn(maps[i]); } finally { run = r; } };
  /* Objects speed up less than the cave: GROW .5 is the middle between constant speed (0) and the full speed-up (1).
     DK is the total slowdown from Decel power-ups, it applies in full. flow() is the base speed of fast objects, in px per sec. */
  const GROW = .5, base = () => game === 'playtest' ? DIFF[set.diff][0] : 1;
  const grow = () => clamp(boost / (base() * DK), 1, 4) ** GROW;
  const pace = e => (base() * grow()) ** e, move = e => pace(e) * DK, flow = () => W * .33 * cfg.speed * base() * grow() * DK;

  /* ---------- Settings panel ---------- */
  const box = $('ptBox'), inv = $('ptInv'), saveBox = $('ptSave');
  const card = 'rounded-md border border-sky/30';
  box.innerHTML = `<div data-pre class="flex gap-2"><label class="relative block min-w-0 flex-1"><span class="sr-only">World</span><select id="pt-map" class="h-full w-full cursor-pointer appearance-none ${card} text-ellipsis bg-deep py-3 pl-4 pr-9 font-display text-xs uppercase tracking-wider text-white hover:border-white focus:outline-none [.touch_&]:pl-3 [.touch_&]:pr-7 [.touch_&]:tracking-normal focus-visible:ring-2 focus-visible:ring-white">${[7, 8, 9, 10, 11, ...CZ].map(i => `<option value="${i}">${zoneById(i).n}</option>`).join('')}</select><svg class="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 [.touch_&]:right-2 text-sky" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></label><button type="button" id="pt-reset" class="${card} px-4 font-display text-xs uppercase tracking-wider [.touch_&]:px-2.5 [.touch_&]:tracking-normal text-sky transition-colors hover:border-white hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white">Reset</button></div>
<fieldset data-pre class="grid grid-cols-3 gap-1 p-1 ${card}"><legend class="sr-only">Difficulty</legend>${Object.keys(DIFF).map(d => `<label class="cursor-pointer"><input type="radio" name="pt-diff" value="${d}" class="peer sr-only"><span class="${SEG}">${d}</span></label>`).join('')}</fieldset>
<fieldset id="pt-vals" class="grid grid-cols-2 gap-x-6 gap-y-3 p-4 sm:grid-cols-3 [.touch_&]:col-span-2 [.touch_&]:grid-cols-3 [.touch_&]:gap-x-5 [.touch_&]:gap-y-1 [.touch_&]:px-3 [.touch_&]:py-1.5 ${card}"></fieldset>`;
  const vals = $('pt-vals');
  const BTN = `${card} px-3 py-3 font-display text-xs uppercase tracking-wider text-sky transition-colors hover:border-white hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white [.touch_&]:px-2 [.touch_&]:tracking-normal`;
  saveBox.innerHTML = `<button type="button" id="pt-reset2" class="${BTN}">Reset</button><button type="button" id="pt-save" class="${BTN}" aria-live="polite">Save as default</button>`;
  const slider = ([k, l, a, b, s, d, f]) => `<label${k === 'zoom' ? ' data-pre' : ''} class="grid gap-1.5 text-sm [.touch_&]:gap-0.5 [.touch_&]:text-xs"><span class="flex justify-between gap-2"><span>${l}</span><output class="tabular-nums text-sky">${f(val(k))}</output></span><input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}" value="${val(k)}" class="w-full accent-gold"></label>`;
  function paintVals() {
    const p = PARAMS[set.map];
    vals.hidden = saveBox.hidden = $('pt-reset').hidden = !p;
    $('pt-save').textContent = 'Save as default';
    vals.innerHTML = p ? `<legend class="sr-only">World settings</legend>${p.map(slider).join('')}` : '';
  }
  function paint() {
    const on = game === 'playtest';
    delete setupEl.dataset.live;
    box.hidden = inv.hidden = !on;
    if (!on) saveBox.hidden = true;
    ui.panel.classList.toggle('pt', on);
    if (!on) return;
    $('pt-map').value = set.map;
    box.querySelectorAll('input[name=pt-diff]').forEach(r => r.checked = r.value === set.diff);
    $('pt-inv').checked = set.inv;
    paintVals();
  }
  box.addEventListener('input', e => {
    const k = e.target.dataset.k;
    if (!k) return;
    const p = PARAMS[set.map].find(q => q[0] === k), v = +e.target.value;
    (set.v[set.map] ??= {})[k] = v;
    $('pt-save').textContent = 'Save as default';
    e.target.closest('label').querySelector('output').textContent = p[6](v);
    save();
  });
  box.addEventListener('change', e => {
    if (e.target.id === 'pt-map') { set.map = +e.target.value; paintVals(); goZone(zoneById(set.map)); }
    else if (e.target.name === 'pt-diff') set.diff = e.target.value;
    save();
  });
  /* Reset goes back to the saved default. Pressed again, it goes back to the original settings. */
  const reset = () => {
    const p = PARAMS[set.map], d = set.d[set.map];
    if (d && p.every(([k]) => val(k) === (d[k] ?? val(k)))) delete set.d[set.map];
    delete set.v[set.map]; save(); paintVals();
  };
  $('pt-reset').addEventListener('click', reset);
  $('pt-reset2').addEventListener('click', reset);
  $('pt-save').addEventListener('click', e => {
    set.d[set.map] = Object.fromEntries(PARAMS[set.map].map(([k]) => [k, val(k)]));
    delete set.v[set.map]; save(); e.target.textContent = 'Saved';
  });
  box.addEventListener('keydown', e => { if (e.key !== 'Escape' && !(e.key === ' ' && e.target.type === 'range') && (e.key !== 'Enter' || e.target.id === 'pt-map')) e.stopPropagation(); });
  inv.addEventListener('change', e => { set.inv = e.target.checked; save(); setLives(); });

  /* ---------- Flight setup ---------- */
  function start() {
    const [b, , f] = DIFF[set.diff];
    boost = b; flown = f; left = 1e9; introT = 1.4;
    setZoom(set.map === 8 ? val('zoom') : 1);
  }
  const time = () => Math.max(0, flown - DIFF[set.diff][2]).toFixed(1);

  /* ---------- Shared helpers ---------- */
  /* The Space power-up shrinks every object to 60%. EX eases from 0 to 1 while it is active. */
  const shrink = () => 1 - .4 * EX;
  const top = () => Y0() + H * .012, bot = () => Y1() - H * .012;
  const body = () => {
    const c = Math.cos(P.a), s = Math.sin(P.a), k = .85 * P.L;
    return SHAPE.map(([x, y]) => [P.x + (x * c - y * s) * k, P.y + (x * s + y * c) * k]);
  };
  const inRect = (x, y, a, b, w, h) => x > a && x < a + w && y > b && y < b + h;
  const segDist = (x, y, a, b, c, d) => {
    const k = clamp(((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1), 0, 1);
    return Math.hypot(x - a - (c - a) * k, y - b - (d - b) * k);
  };
  const rects = (color, list) => { cx.fillStyle = color; cx.beginPath(); list.forEach(r => cx.rect(...r)); cx.fill(); };
  const corridor = p => { const x = p.x + W * .22; put(x, Y0() + H * rand(0, .016), Y1() - H * rand(0, .016), Math.random()); drop(p.x, x); };
  const push = (y, cd = .5) => {
    const d = P.y < y ? -1 : 1, soft = shieldT > 0;
    P.vy = d * H * (soft ? .25 : .6); P.bt = d * (soft ? 5 : 12); M.cd = soft ? Math.max(cd, .5) : cd;
  };
  /* A shielded plane only bounces off. It destroys nothing. */
  const crash = f => { if (shieldT <= 0) f(); };
  [7, 9, 10, 11].forEach(i => GENS[i] = corridor);

  /* ---------- DVD ---------- */
  const INKS = ['#FF4B5C', '#FFD23F', '#3FA7FF', '#FF7FD1', '#3CF2B9', '#FF8A3D', '#9B6BFF'];
  const tint = c => {
    const z = ZX[0];
    z.b = [MX(c, '#FFFFFF', .55), c, MX(c, z.rock, .38), MX(c, z.rock, .72)];
    z.li = [z.b[3], z.b[2], z.b[1]];
  };
  /* DVD logo outline, 24 x 24 grid, drawn from x 2 to 21.2 and y 7.5 to 16.5 */
  const LOGO = new Path2D('M11.443 13.76C6.228 13.76 2 14.372 2 15.128S6.228 16.5 11.443 16.5s9.454-.612 9.454-1.368s-4.23-1.372-9.454-1.372m-.334 1.854c-1.2 0-2.158-.207-2.158-.459s.96-.459 2.158-.459s2.15.206 2.15.459s-.958.459-2.15.459M18.765 7.5h-4.088a104 104 0 0 0-1.286 1.557a20 20 0 0 0-1.29 1.743a13 13 0 0 0-.5-1.761s-.123-.36-.51-1.539H3.718l-.256 1.111h2.387c1.242 0 2.001.513 1.789 1.422c-.23.991-1.313 1.413-2.467 1.413h-.432l.555-2.421H3.365l-.819 3.537h2.739c2.062 0 4.018-1.106 4.371-2.529a2.75 2.75 0 0 0-.106-1.3a.4.4 0 0 0-.018-.054c-.008-.009-.017-.072.018-.081c.017-.009.053.027.053.036s.018.045.035.081l1.744 5.032l4.44-5.122l1.879-.014h.458c1.244 0 2.01.513 1.801 1.422c-.229.99-1.32 1.413-2.476 1.413h-.44l.557-2.421h-1.929l-.819 3.537h2.739c2.062 0 4.036-1.106 4.362-2.529S20.844 7.5 18.765 7.5');
  const scale = (o, sx, sy, xs, ys) => { xs.forEach(k => { if (o[k] != null) o[k] *= sx; }); ys.forEach(k => { if (o[k] != null) o[k] *= sy; }); };
  const dvd = {
    resize(sx, sy) { M.o.forEach(o => scale(o, sx, sy, ['x'], ['y', 'w', 'h'])); return M; },
    init() { tint(INKS[0]); return { cd: 0, o: [], n: 0, t: 0, s: 0 }; },
    /* A new logo splits off the one farthest from the plane. With no logo left, it appears at a random place away from the plane. */
    add(split) {
      const far = o => Math.hypot(o.x + (o.w || 0) / 2 - P.x, o.y + (o.h || 0) / 2 - P.y), p = split && M.o.length ? M.o.reduce((a, b) => far(b) > far(a) ? b : a) : null;
      const c = p ? (p.c + 1 + Math.floor(Math.random() * (INKS.length - 1))) % INKS.length : (M.o.length * 2) % INKS.length;
      if (p) { M.o.push({ ...p, dx: -p.dx, dy: -p.dy, u: rand(.75, 1.2), v: rand(.75, 1.2), c, f: .25, hx: 9, hy: 9 }); p.f = .25; }
      else {
        const o = { dx: Math.random() < .5 ? 1 : -1, dy: Math.random() < .5 ? 1 : -1, c, f: split ? .25 : 0, b: 0, u: 1, v: 1, hx: 9, hy: 9 };
        let i = 0; do { o.x = VW() * rand(.1, .8); o.y = rand(top(), bot() - H * .2); } while (i++ < 40 && (far(o) < H * .7 || o.x < P.x + H * .5 && P.x < VW() * .5));
        if (!M.o.length) { M.s = split ? .2 : 0; tint(INKS[c]); }
        M.o.push(o);
      }
      if (split) music.ping(440, 880, .1, .04);
    },
    tick(dt) {
      if (M.n !== val('n')) { const first = !M.n; while (M.o.length < val('n')) dvd.add(!first); M.o.length = M.n = val('n'); }
      if ((M.t += dt) >= val('every')) { M.t = 0; dvd.add(true); }
      const goal = 1 / Math.sqrt(M.o.length || 1); M.s = M.s ? M.s + (goal - M.s) * (1 - Math.exp(-dt / .12)) : goal;
      const w = H * .345 * val('size') * shrink() * M.s, h = w * .468, x1 = VW(), y0 = top(), y1 = bot(), s = val('speed') * move(.6);
      M.o.forEach((o, i) => {
        if (o.w) { o.x += (o.w - w) / 2; o.y += (o.h - h) / 2; }
        Object.assign(o, { w, h }); o.f -= dt; o.hx += dt; o.hy += dt;
        const q = s * Math.min(1 + o.b * val('boost'), 4);
        o.x += o.dx * o.u * dt * q * x1 / 7; o.y += o.dy * o.v * dt * q * (y1 - y0) / 4.1;
        let k = 0;
        if (o.x < 0 && o.dx < 0 || o.x + w > x1 && o.dx > 0) { o.dx *= -1; o.hx = 0; k = 1; }
        if (o.y < y0 && o.dy < 0 || o.y + h > y1 && o.dy > 0) { o.dy *= -1; o.hy = 0; k = 1; }
        o.x = clamp(o.x, 0, x1 - w); o.y = clamp(o.y, y0, y1 - h);
        if (!k) return;
        o.b++;
        o.c = (o.c + 1 + Math.floor(Math.random() * (INKS.length - 1))) % INKS.length; o.f = .14;
        if (!i) tint(INKS[o.c]);
        music.ping(330, 440, .07, .03);
        if (o.hx < .09 && o.hy < .09) {
          o.hx = o.hy = 9;
          INKS.forEach(c => burst(o.dx > 0 ? 0 : x1, o.dy > 0 ? y0 : y1, c, 9, W * .5)); music.zone();
        }
      });
    },
    at: (x, y) => M.o.find(o => o.w && inRect(x, y, o.x + o.w * .05, o.y + o.h * .05, o.w * .9, o.h * .9)),
    pop(o) { burst(o.x + o.w / 2, o.y + o.h / 2, INKS[o.c], 26, W * .28); burst(o.x + o.w / 2, o.y + o.h / 2, '#FFFFFF', 10, W * .22); M.o = M.o.filter(q => q !== o); },
    bump(o) { push(o.y + o.h / 2); crash(() => dvd.pop(o)); },
    blast(X, Y, R) {
      M.o.filter(o => o.w && Math.hypot(clamp(X, o.x, o.x + o.w) - X, clamp(Y, o.y, o.y + o.h) - Y) < R).forEach(dvd.pop);
    },
    draw() {
      M.o.forEach(o => {
        if (!o.w) return;
        const k = o.w / 19.2;
        cx.save(); cx.translate(o.x - 2 * k, o.y - 7.5 * k); cx.scale(k, k);
        cx.fillStyle = o.f > 0 ? '#FFFFFF' : INKS[o.c]; cx.fill(LOGO); cx.restore();
      });
    },
    motif(each, h, T, B, V, z) {
      z.far.slice(0, 2).forEach((c, m) => {
        const l = []; each(H * (m ? .9 : .55), m ? .9 : .5, (x, i) => l.push([x, T, H * (.05 + .2 * h(i, m + 1)), B - T])); rects(c, l);
      });
      const g = H * .03, l = []; for (let y = T; y < B; y += g) l.push([0, y, V, g * .4]); rects(z.air, l);
    }
  };

  /* ---------- Doors ---------- */
  const WALL = () => H * .075, SLIDE = .28;
  const slots = p => { const s = (p.B - p.T) / 3; return [0, 1, 2].map(i => ({ y: p.T + s * (i + .5), h: Math.min(H * .175 * p.g + EX * H * .04, s * .44) })); };
  const wings = p => [0, 1, 2].map(i => { const a = p.a + i * TAU / 3; return [p.x + WALL() / 2, p.cy, p.x + WALL() / 2 + Math.cos(a) * p.R * shrink(), p.cy + Math.sin(a) * p.R * shrink()]; });
  /* The C. p.a points at the middle of its closed side, `half` is half of its arc. The Space power-up makes the opening larger. */
  const ARC = TAU * .22, half = () => ARC * (1 - .3 * EX), rim = p => p.R * .93;
  const inCee = (p, x, y, th) => {
    const dx = x - p.x - WALL() / 2, dy = y - p.cy, da = Math.atan2(dy, dx) - p.a;
    return Math.abs(Math.hypot(dx, dy) - rim(p)) < th && Math.abs(Math.atan2(Math.sin(da), Math.cos(da))) < half();
  };
  /* Door type: 0 basic, 1 revolving, 2 C. The sliders set the shares. A type that was used just before gets a much lower chance:
     a third basic door in a row, or the same special door twice in a row, almost never happens. `h` holds the last three types. */
  const nextType = h => {
    const r = val('rev'), c = val('cee'), n = [0, 1, 2].map(t => { let i = 0; while (h[i] === t) i++; return i; });
    const w = [Math.max(0, 1 - r - c) * [1, .5, .01, .01][n[0]], r * (r > .8 ? 1 : n[1] ? .01 : h.includes(1) ? .3 : 1), c * (c > .8 ? 1 : n[2] ? .05 : 1)];
    let k = Math.random() * (w[0] + w[1] + w[2]);
    const t = w.findIndex(v => (k -= v) < 0);
    return t < 0 ? 0 : t;
  };
  GENS[8] = p => as(8, () => {
    const len = W * 1.9 * val('room') * bkK(), x = p.x + len, T0 = Y0(), B0 = Y1(), g = val('gap');
    [.5, 1].forEach(k => put(p.x + len * k, T0 + H * rand(0, .012), B0 - H * rand(0, .012), Math.random()));
    const q = { x, T: T0 - H * .02, B: B0 + H * .02, g };
    /* `rev` has three wings. `cee` is a C: a round room with one opening. The opening faces the plane when it arrives and turns to the other side while the plane flies through.
       `mid` is the angle of the closed side when the plane is in the middle: above or below it. */
    const st = MN || M, type = nextType(st.h), cee = type === 2;
    st.h = [type, ...st.h].slice(0, 3);
    if (type) {
      const R = Math.min(H * .62 * g, (B0 - T0) * .42), dir = Math.random() < .5 ? 1 : -1;
      Object.assign(q, { rev: 1, cee, R, dir, a: rand(0, TAU), mid: dir * TAU / 4 + rand(-.3, .3), cy: rand(T0 + R + H * .05, B0 - R - H * .05), br: 0 });
    } else {
      const shut = Math.floor(Math.random() * 3);
      Object.assign(q, { shut, dir: Math.random() < .5 ? 1 : -1, t: rand(0, 1.5), k: rand(.8, 1.2), o: [0, 1, 2].map(i => i === shut ? 0 : 1), br: [0, 0, 0] });
    }
    st.p.push(q);
    drop(p.x + len * .15, p.x + len * .8);
  });
  const doors = {
    init: () => ({ cd: 0, p: [], h: [] }),
    resize(sx, sy) { M.p.forEach(p => scale(p, sx, sy, ['x'], ['T', 'B', 'cy', 'R'])); return M; },
    tick(dt, d) {
      const per = val('change'), turn = flow() * dt * .7;
      M.p.forEach(p => {
        p.x -= d;
        if (p.cee) {
          const v = Math.max(d / Math.max(dt, 1e-4), 1), w = Math.min(.8 * Math.PI * v / (2 * p.R), 3.2), dx = p.x + WALL() / 2 - P.x;
          const e = p.mid - p.dir * w * dx / v - p.a, off = Math.atan2(Math.sin(e), Math.cos(e));
          p.a += p.dir * w * dt + (Math.abs(dx) > p.R * .8 ? clamp(off * 3, -w * .7, w * .7) * dt : 0);
          return;
        }
        if (p.rev) { p.a += p.dir * turn / p.R; return; }
        if ((p.t += dt * DK) > per * p.k) { p.t = 0; p.shut = (p.shut + p.dir + 3) % 3; if (p.x > P.x && p.x < VW()) music.ping(180, 120, .08, .04); }
        p.o = p.o.map((o, i) => clamp(o + (i === p.shut && !p.br[i] ? -1 : 1) * dt * DK / SLIDE, 0, 1));
      });
      M.p = M.p.filter(p => p.x > -H);
    },
    at(x, y) {
      const w = WALL(), th = H * .018;
      return M.p.find(p => {
        if (Math.abs(x - p.x) > H) return false;
        const wall = x > p.x && x < p.x + w;
        if (p.rev) return wall && Math.abs(y - p.cy) > p.R + H * .02 || !p.br && (p.cee ? inCee(p, x, y, H * .03) : wings(p).some(q => segDist(x, y, ...q) < th));
        return wall && !slots(p).some((s, i) => Math.abs(y - s.y) < s.h * (p.br[i] ? 1 : p.o[i]));
      });
    },
    bump(p) {
      push(p.rev ? P.y + (P.y - p.cy) : slots(p).reduce((a, s, i) => i !== p.shut && Math.abs(s.y - P.y) < Math.abs(a - P.y) ? s.y : a, 1e9) > P.y ? P.y - 1 : P.y + 1, 1.1);
      burst(p.x, P.y, ZX[1].b[1], 12, W * .2, -speed() * .5);
    },
    blast(X, Y, R) {
      M.p.forEach(p => {
        if (Math.abs(p.x - X) > R * 1.3) return;
        if (p.rev) { if (!p.br && Math.abs(p.cy - Y) < p.R + R) { p.br = 1; burst(p.x, p.cy, ZX[1].b[1], 26, W * .3, -speed() * .5); } return; }
        slots(p).forEach((s, i) => { if (!p.br[i] && Math.abs(s.y - Y) < s.h + R * .5) { p.br[i] = 1; burst(p.x, s.y, ZX[1].b[1], 16, W * .25, -speed() * .5); } });
      });
    },
    draw() {
      const z = ZX[1], w = WALL();
      cx.save(); cx.lineCap = 'butt';
      M.p.forEach(p => {
        if (p.x > VW() + H || p.x < -H) return;
        const c = p.x + w / 2, e = H * .9;
        const solid = p.rev ? [[p.T - e, p.cy - p.R - H * .02], [p.cy + p.R + H * .02, p.B + e]] : [];
        const S = p.rev ? [] : slots(p);
        if (!p.rev) { let y = p.T - e; S.forEach(s => { solid.push([y, s.y - s.h]); y = s.y + s.h; }); solid.push([y, p.B + e]); }
        S.forEach((s, i) => {
          if (p.br[i] || p.o[i] >= 1) return;
          const q = p.o[i] * s.h, a = p.x + w * .2, b = w * .6;
          [[s.y - s.h - q, -1], [s.y + q, 1]].forEach(([y, m]) => {
            rects(z.rock, [[a, y, b, s.h]]); rects(z.b[0], [[a + b * .14, y + H * .004, b * .72, s.h - H * .008]]);
            rects(z.b[1], [[a + b * .14, m < 0 ? y + s.h - H * .022 : y + H * .004, b * .72, H * .018]]);
          });
        });
        rects(z.b[3], solid.map(([a, b]) => [p.x, a, w, b - a]));
        rects(z.b[2], solid.map(([a, b]) => [p.x, a, w * .3, b - a]));
        if (!p.rev) return;
        if (p.cee) {
          if (p.br) return;
          cx.lineCap = 'round';
          [[z.rock, .078], [z.b[0], .058], [z.b[1], .034]].forEach(([k, lw]) => { cx.strokeStyle = k; cx.lineWidth = H * lw; cx.beginPath(); cx.arc(c, p.cy, rim(p), p.a - half(), p.a + half()); cx.stroke(); });
          cx.lineCap = 'butt';
          return;
        }
        if (!p.br) {
          const L = wings(p);
          [[z.rock, H * .045], [z.b[1], H * .026]].forEach(([k, lw]) => { cx.strokeStyle = k; cx.lineWidth = lw; cx.beginPath(); L.forEach(q => { cx.moveTo(q[0], q[1]); cx.lineTo(q[2], q[3]); }); cx.stroke(); });
        }
        [[z.rock, .05], [z.b[0], .034]].forEach(([k, r]) => { cx.fillStyle = k; cx.beginPath(); cx.arc(c, p.cy, H * r, 0, TAU); cx.fill(); });
      });
      cx.restore();
    },
    motif(each, h, T, B, V, z) {
      const l = [], m = [];
      each(H * .62, .6, (x, i) => { const w = H * (.2 + .16 * h(i, 1)), t = H * (.26 + .2 * h(i, 2)), y = H * (.12 + .3 * h(i, 3)); l.push([x, y, w, t]); m.push([x + H * .02, y + H * .02, w - H * .04, t - H * .04]); });
      rects(z.far[1], l); rects(z.far[0], m);
      const f = []; each(H * .16, 1, (x, i) => { if (i & 1) f.push([x, H * .78, H * .16, B - H * .78]); }); rects(z.far[0], f);
    }
  };

  /* ---------- Snake ---------- */
  const PLUS = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]], WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]], FOOD = '#FF6A4D';
  const cellXY = (x, y) => [M.ox + x * M.s, M.oy + y * M.s];
  const bodyCells = () => {
    const f = clamp(M.f, 0, 1), b = M.b, mix2 = (p, q) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
    return [mix2(b[1], b[0]), ...b.slice(1), ...(M.tail ? [mix2(M.tail, b[b.length - 1])] : [])];
  };
  function addPlus() {
    const px = (P.x - M.ox) / M.s, py = (P.y - M.oy) / M.s;
    for (let i = 0; i < 40; i++) {
      const near = Math.random() < .6, x = 2 + Math.floor(Math.random() * (M.cols * (near ? .6 : 1) - 4)), y = 1 + Math.floor(Math.random() * (M.rows - 2));
      if (Math.hypot(x - px, y - py) * M.s < H * .32 || M.food.some(f => Math.hypot(f.x - x, f.y - y) < 5) || M.b.some(b => Math.abs(b[0] - x) + Math.abs(b[1] - y) < 4)) continue;
      M.food.push({ x, y, t: 0 }); return;
    }
  }
  function nextCell() {
    const { cols, rows, b } = M, D = new Int16Array(cols * rows).fill(-1), id = (x, y) => y * cols + x, inside = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows;
    b.slice(0, -1).forEach(([x, y]) => { if (inside(x, y)) D[id(x, y)] = -2; });
    const q = [];
    M.food.forEach(f => PLUS.forEach(([a, c]) => { const x = f.x + a, y = f.y + c; if (inside(x, y) && D[id(x, y)] === -1) { D[id(x, y)] = 0; q.push([x, y]); } }));
    for (let i = 0; i < q.length; i++) { const [x, y] = q[i], n = D[id(x, y)] + 1; WAYS.forEach(([a, c]) => { if (inside(x + a, y + c) && D[id(x + a, y + c)] === -1) { D[id(x + a, y + c)] = n; q.push([x + a, y + c]); } }); }
    const [hx, hy] = b[0], ways = [M.dir, ...WAYS.filter(w => w[0] !== M.dir[0] || w[1] !== M.dir[1])].filter(([a, c]) => inside(hx + a, hy + c));
    const open = ways.filter(([a, c]) => D[id(hx + a, hy + c)] !== -2), reach = open.filter(([a, c]) => D[id(hx + a, hy + c)] >= 0);
    if (reach.length) return reach.reduce((m, w) => D[id(hx + w[0], hy + w[1])] < D[id(hx + m[0], hy + m[1])] ? w : m);
    const room = ([a, c]) => WAYS.filter(([e, g]) => inside(hx + a + e, hy + c + g) && D[id(hx + a + e, hy + c + g)] !== -2).length;
    if (open.length) return open.reduce((m, w) => room(w) > room(m) ? w : m);
    return ways.find(([a, c]) => a !== -M.dir[0] || c !== -M.dir[1]) || M.dir;
  }
  function step() {
    M.dir = nextCell();
    const h = [M.b[0][0] + M.dir[0], M.b[0][1] + M.dir[1]], i = M.food.findIndex(f => Math.abs(f.x - h[0]) + Math.abs(f.y - h[1]) < 2);
    M.b.unshift(h);
    if (M.grow > 0) { M.grow--; M.tail = null; } else M.tail = M.b.pop();
    if (i < 0) return;
    const f = M.food.splice(i, 1)[0], [x, y] = cellXY(f.x + .5, f.y + .5);
    M.grow += Math.min(val('grow'), Math.max(0, Math.floor(M.cols * M.rows * .18) - M.b.length - M.grow));
    burst(x, y, FOOD, 14, W * .16); music.ping(392, 784, .1, .04);
  }
  const grid = () => {
    const s = H * .052 * val('size'), V = W * VB * clamp((cfg.view || 1) * ZG, .5, 2), cols = Math.floor(V / s), rows = Math.floor((bot() - top()) / s);
    return { s, cols, rows, ox: (V - cols * s) / 2, oy: (top() + bot() - rows * s) / 2 };
  };
  const snake = {
    /* Same snake on the new grid: the head keeps its place on the screen and the body follows it. */
    resize() {
      const g = grid(), kx = g.cols / M.cols, ky = g.rows / M.rows, [hx, hy] = M.b[0];
      const dx = clamp(Math.round(hx * kx), 0, g.cols - 1) - hx, dy = clamp(Math.round(hy * ky), 0, g.rows - 1) - hy, move = ([x, y]) => [x + dx, y + dy];
      M.b = M.b.map(move); if (M.tail) M.tail = move(M.tail);
      M.food.forEach(f => { f.x = clamp(Math.round(f.x * kx), 2, g.cols - 3); f.y = clamp(Math.round(f.y * ky), 1, g.rows - 2); });
      return Object.assign(M, g);
    },
    init() {
      const g = grid(), { cols, rows } = g;
      const m = { cd: 0, size: val('size'), len: val('len'), ...g, dir: [-1, 0], f: 1, grow: 0, tail: null, food: [], born: 0, b: [] };
      const y = Math.floor(rows / 2), x = Math.floor(cols * .72);
      let cxx = x, cy = y, dx = 1;
      for (let i = 0; i < val('len'); i++) { m.b.push([cxx, cy]); if (cxx + dx >= cols - 1 || cxx + dx < x && dx < 0) { cy++; dx = -dx; if (cy >= rows) break; } else cxx += dx; }
      return m;
    },
    tick(dt) {
      if (M.size !== val('size') || M.len !== val('len')) M = snake.init();
      while (M.food.length > val('n')) M.food.pop();
      M.food.forEach(f => f.t += dt);
      M.wait = (M.wait || 0) - dt;
      if (M.food.length < val('n') && M.wait <= 0) { addPlus(); M.wait = ++M.born < val('n') ? .3 : 6.6 / val('n'); }
      M.f += dt * .5 * val('speed') * move(.5) * H / M.s;
      let n = 0; while (M.f >= 1 && n++ < 6) { M.f -= 1; step(); }
      M.f = Math.min(M.f, 1);
    },
    at(x, y) {
      const s = M.s, u = (x - M.ox) / s, v = (y - M.oy) / s;
      const f = M.food.find(f => f.t > .5 && PLUS.some(([a, c]) => inRect(f.x + .5 + (u - f.x - .5) / shrink(), f.y + .5 + (v - f.y - .5) / shrink(), f.x + a, f.y + c, 1, 1)));
      if (f) return { food: f, cy: M.oy + (f.y + .5) * s };
      const b = bodyCells().find(c => Math.max(Math.abs(u - c[0] - .5), Math.abs(v - c[1] - .5)) < .46 * shrink());
      return b && { cy: M.oy + (b[1] + .5) * s };
    },
    bump(o) {
      push(o.cy);
      if (o.food && shieldT <= 0) { M.food = M.food.filter(f => f !== o.food); burst(...cellXY(o.food.x + .5, o.food.y + .5), FOOD, 14, W * .2); }
    },
    blast(X, Y, R) {
      const near = ([x, y]) => { const [a, b] = cellXY(x + .5, y + .5); return Math.hypot(a - X, b - Y) < R; };
      M.food = M.food.filter(f => { const k = near([f.x, f.y]); if (k) burst(...cellXY(f.x + .5, f.y + .5), FOOD, 12, W * .2); return !k; });
      const i = M.b.findIndex(near);
      if (i < 0) return;
      M.b.splice(Math.max(3, Math.ceil(M.b.length / 2), i)).forEach(c => burst(...cellXY(c[0] + .5, c[1] + .5), ZX[2].b[1], 3, W * .15)); M.tail = null;
    },
    draw() {
      const z = ZX[2], s = M.s, e = shrink(), g = s * (.5 - .43 * e), cells = bodyCells(), sq = ([x, y], k = 0) => [M.ox + x * s + g + k, M.oy + y * s + g + k, s - g * 2 - k * 2, s - g * 2 - k * 2];
      const foods = f => { const k = f.t < .5 ? s * .5 * (1 - f.t / .5) : 0; return PLUS.map(([a, c]) => sq([f.x + a * e, f.y + c * e], k * e)); };
      M.food.forEach(f => rects(f.t < .5 ? '#FFFFFF' : FOOD, foods(f)));
      rects('#FFD9CF', M.food.filter(f => f.t >= .5).map(f => sq([f.x, f.y], s * .22 * e)));
      rects(z.b[1], cells.slice(1).filter((c, i) => !(i & 1)).map(c => sq(c)));
      rects(z.b[2], cells.slice(1).filter((c, i) => i & 1).map(c => sq(c)));
      const [x, y, w] = sq(cells[0], -s * .07 * e), [a, b] = M.dir;
      rects(z.b[0], [[x, y, w, w]]);
      rects(z.rock, [-1, 1].map(k => [x + w * (.5 + a * .2 + (a ? 0 : k * .24) - .1), y + w * (.5 + b * .2 + (b ? 0 : k * .24) - .1), w * .2, w * .2]));
    },
    motif(each, h, T, B, V, z) {
      const s = H * .052 * val('size'), o = (V - Math.floor(V / s) * s) / 2, n = Math.floor((bot() - top()) / s), y0 = (top() + bot() - n * s) / 2, l = [];
      for (let x = o; x <= V; x += s) l.push([x - 1, T, 2, B - T]);
      for (let i = -3; i <= n + 3; i++) l.push([0, y0 + i * s - 1, V, 2]);
      rects(z.far[0], l);
    }
  };

  /* ---------- Push notifications ---------- */
  const NOTES = [['Mum', 'Are you eating properly?'], ['Bank', 'Payment declined: $4.99'], ['Calendar', 'Stand-up in 5 minutes'], ['Courier', 'You are 9 stops away'],
    ['Battery', '10% remaining'], ['Group chat', '47 new messages'], ['Photos', 'On this day, 3 years ago'], ['Weather', 'Meteors expected tonight'], ['Languages', 'You lost your streak'],
    ['Updates', 'Restart now or tonight?'], ['Fitness', 'Time to stand up'], ['Mail', 'RE: RE: FW: Quick question'], ['Prizes', 'You won a free cruise'], ['Fridge', 'The door is open'],
    ['Landlord', 'Can we talk?'], ['Storage', 'Your phone is almost full'], ['Dentist', 'We miss you'], ['Radio', 'Your song is on now'], ['Neighbour', 'Is that your parcel?'], ['Alarm', 'Snoozed 6 times']];
  const ICO = ['#FF4B5C', '#FF8A3D', '#2FA866', '#2F7BE8', '#8E5BEF', '#D9429C'];
  const noteSize = () => { const k = val('size'); return [H * .62 * k, H * .155 * k]; };
  const noteRects = o => {
    if (o.k === 2) return [-1, 0, 1].map(i => [o.x + (1 - o.q) * (i + 1) * o.h * .1, o.y + i * o.h * (.1 + 1.02 * o.q), o.w, o.h]);
    if (o.k === 3) return [[o.x, o.y - o.h * .35 * o.q, o.w * (.34 + .66 * o.q), o.h * (1 + .7 * o.q)]];
    if (o.k === 4) return [[o.x, o.y, o.w, o.h * 2.4]];
    return [[o.x, o.y, o.w, o.h]];
  };
  const noteMid = o => { const R = noteRects(o), a = R[0], b = R[R.length - 1]; return [(a[0] + b[0] + b[2]) / 2, (a[1] + b[1] + b[3]) / 2]; };
  const inNote = (o, x, y) => {
    const [mx, my] = noteMid(o), k = shrink(), X = mx + (x - mx) / k, Y = my + (y - my) / k;
    return noteRects(o).some(([a, b, w, h]) => inRect(X, Y, a + o.h * .04, b + o.h * .04, w - o.h * .08, h - o.h * .08));
  };
  const text = () => NOTES[Math.floor(Math.random() * NOTES.length)].concat(ICO[Math.floor(Math.random() * ICO.length)]);
  /* The triple (2) and the system update (4) are rare. Each has its own clock, in seconds. */
  const RARE = { 2: [20, 32], 4: [40, 60] }, rareWait = k => rand(...RARE[k]) / Math.sqrt(val('rate') * 2);
  function notify(rare) {
    const [w, h] = noteSize(), y0 = top() + H * .02, y1 = bot() - H * .02, n = Math.max(2, Math.floor((y1 - y0) / (h * 1.3))), gap = (y1 - y0) / n;
    const held = M.o.filter(o => o.k === 1).map(o => o.y), kinds = [0, 1, 3].filter(k => k < val('types') && (k !== 1 || !held.length));
    const k = rare ?? (Math.random() < .4 ? 0 : kinds[Math.floor(Math.random() * kinds.length)]), tall = k === 2 ? 1.15 : k === 3 ? .4 : 0;
    if (k === 4) {
      M.o.push({ k, x: (VW() - w) / 2, y: -OY() - h * 2.6, w, h, q: 0, t: 0, ty: top() + H * .015, s: [text()] });
      [587, 587, 784].forEach((f, i) => setTimeout(() => music.ping(f, f, .11, .022), i * 90));
      return true;
    }
    const lanes = [...Array(n).keys()].map(i => y0 + gap * i + (gap - h) / 2).filter(y => y - h * tall > y0 && y + h * (1 + tall) < y1 && !held.some(q => Math.abs(q - y) < h * (1.1 + tall)) && (k !== 1 || !M.o.some(o => o.k === 4 && y < o.ty + h * 2.6)));
    const free = lanes.filter(y => !M.last.some(q => Math.abs(q - y) < gap * .5)), pool = free.length ? free : lanes;
    if (!pool.length) return false;
    const y = Math.random() < .4 ? pool.reduce((a, b) => Math.abs(b + h / 2 - P.y) < Math.abs(a + h / 2 - P.y) ? b : a) : pool[Math.floor(Math.random() * pool.length)];
    M.last = [y, ...M.last].slice(0, Math.min(2, n - 2));
    const o = { k, x: VW() + H * .02, y, w, h, q: 0, t: 0, m: 0, v: 1 + val('vary') * rand(-.35, .35), tx: VW() * rand(.58, .62) - w / 2, s: [text(), text(), text()] };
    M.o.push(o);
    [[1175, 1175], [880, 1320], [988, 1480], [784, 988]][k].forEach((f, i) => setTimeout(() => music.ping(f, f, .11, .022), i * 90));
    return true;
  }
  const notes = {
    resize(sx, sy) { M.o.forEach(o => scale(o, sx, sy, ['x', 'tx'], ['y', 'w', 'h', 'ty'])); M.last = M.last.map(y => y * sy); return M; },
    init: () => ({ cd: 0, o: [], t: .3, last: [], rare: { 2: rareWait(2) * .5, 4: rareWait(4) * .5 } }),
    tick(dt) {
      [2, 4].forEach(k => {
        if (k >= val('types') || M.o.some(o => o.k === k)) return;
        if ((M.rare[k] -= dt) <= 0) M.rare[k] = notify(k) ? rareWait(k) : 1;
      });
      if ((M.t -= dt) <= 0) { notify(); M.t = 1.3 / val('rate') / pace(.5) * (1 + val('vary') * rand(-.6, .6)); }
      const v = Math.max(flow(), 1) * 1.25 * val('speed'), dk = dt * DK;
      M.o.forEach(o => {
        o.t += dt;
        if (o.k === 4) { o.x = (VW() - o.w) / 2; o.y += (o.ty - o.y) * (1 - Math.exp(-dk / .5)); return; }
        if (o.k !== 1) { o.x -= v * o.v * dt; if ((o.k === 2 || o.k === 3) && o.x < VW() * (o.k === 2 ? .7 : .74)) o.q = Math.min(1, o.q + dk / (o.k === 2 ? .5 : .35)); return; }
        if (o.m === 0) { o.x += (o.tx - o.x) * (1 - Math.exp(-dk / .4)); if (o.x - o.tx < H * .01) { o.m = 1; o.t = 0; } }
        else if (o.m === 1) { if (o.t > val('stay')) { o.m = 2; o.t = 0; } }
        else o.x += W * 3 * o.t * dk;
      });
      M.o = M.o.filter(o => o.x > -o.w * 1.3 && o.x < VW() + H * .1);
    },
    at: (x, y) => M.o.find(o => inNote(o, x, y)),
    pop(o) { noteRects(o).forEach(([x, y, w, h]) => { burst(x + w * .3, y + h / 2, '#FFFFFF', 8, W * .22); burst(x + w * .3, y + h / 2, o.s[0][2], 6, W * .2); }); M.o = M.o.filter(q => q !== o); },
    bump(o) { push(noteMid(o)[1], .2); crash(() => notes.pop(o)); },
    blast(X, Y, R) { M.o.filter(o => noteRects(o).some(([x, y, w, h]) => Math.hypot(clamp(X, x, x + w) - X, clamp(Y, y, y + h) - Y) < R)).forEach(notes.pop); },
    draw() {
      const z = ZX[3], round = (x, y, w, h, r, c) => { cx.fillStyle = c; cx.beginPath(); cx.roundRect(x, y, w, h, r); cx.fill(); };
      const label = (t, x, y, size, c, w, bold) => { cx.fillStyle = c; cx.font = `${bold ? 700 : 500} ${size}px "DM Sans",sans-serif`; cx.fillText(t, x, y, w); };
      const row = ([app, msg, c], [x, y, w, h], ink, soft) => {
        const p = h * .17, i = h - p * 2;
        round(x + p, y + p, i, i, h * .16, c);
        cx.textAlign = 'center'; cx.fillStyle = '#FFFFFF'; cx.font = `900 ${i * .52}px "Pilot Sans",sans-serif`; cx.fillText(app[0], x + p + i / 2, y + p + i * .7); cx.textAlign = 'start';
        const tx = x + h + p * .1, tw = w - h - p * 1.4;
        label(app, tx, y + h * .43, h * .25, ink, tw - h * .5, 1); label(msg, tx, y + h * .74, h * .235, ink, tw);
        cx.textAlign = 'end'; label('now', x + w - p, y + h * .4, h * .18, soft, h * .5); cx.textAlign = 'start';
      };
      cx.save(); cx.textBaseline = 'alphabetic';
      [...M.o].sort((a, b) => (a.k === 4) - (b.k === 4)).forEach(o => {
        const R = noteRects(o), h = o.h, r = h * .24, [mx, my] = noteMid(o), e = shrink();
        cx.save(); cx.translate(mx, my); cx.scale(e, e); cx.translate(-mx, -my);
        if (o.k === 2 && o.q < 1) {
          const [x, y, w] = R[1], c = x + w / 2, a = h * .13, q = h * .05 * Math.sin(o.t * 5);
          cx.strokeStyle = '#FFFFFF'; cx.globalAlpha = .7 * (1 - o.q); cx.lineWidth = H * .006; cx.lineCap = cx.lineJoin = 'round'; cx.beginPath();
          [[y - h * .32 - q, -1], [y + h * 1.32 + q, 1]].forEach(([Y, d]) => { cx.moveTo(c - a, Y - d * a * .5); cx.lineTo(c, Y + d * a * .5); cx.lineTo(c + a, Y - d * a * .5); });
          cx.stroke(); cx.globalAlpha = 1;
        }
        if (o.k === 2) [2, 0, 1].forEach(i => { round(...R[i], r, i === 1 ? '#FFFFFF' : MX('#FFFFFF', z.b[1], .6 * (1 - o.q))); if (i === 1 || o.q > .5) row(o.s[i], R[i], z.rock, z.b[3]); });
        else if (o.k === 3) {
          const [x, y, w, t] = R[0], c = o.s[0][2];
          round(x, y, w, t, r, c); cx.beginPath(); cx.moveTo(x + r, y + t - 2); cx.lineTo(x + r * .3, y + t + h * .2); cx.lineTo(x + r * 2.4, y + t - 2); cx.fill();
          if (o.q < .6) { cx.fillStyle = '#FFFFFF'; cx.beginPath(); [0, 1, 2].forEach(i => { const X = x + o.w * .17 + (i - 1) * h * .3, Y = y + t / 2 - Math.max(0, Math.sin(o.t * 9 - i)) * h * .1; cx.moveTo(X + h * .09, Y); cx.arc(X, Y, h * .09, 0, TAU); }); cx.fill(); }
          else { label(o.s[0][0], x + h * .25, y + t * .36, h * .27, '#FFFFFF', w - h * .5, 1); label(o.s[0][1], x + h * .25, y + t * .7, h * .31, '#FFFFFF', w - h * .5); }
        } else if (o.k === 4) {
          const [x, y, w, t] = R[0], p = h * .2, q = w - p * 2, bh = h * .46;
          round(x, y, w, t, r, '#FFFFFF');
          label('System update', x + p, y + h * .46, h * .28, z.rock, q, 1);
          label('Version 12.4 is ready to install', x + p, y + h * .84, h * .22, z.b[3], q);
          round(x + p, y + h * 1.12, q, h * .14, h * .07, MX('#FFFFFF', z.b[1], .5)); round(x + p, y + h * 1.12, q * Math.min(.96, .2 + o.t * .16), h * .14, h * .07, '#2F7BE8');
          round(x + p, y + h * 1.68, q * .48, bh, h * .12, '#2F7BE8'); round(x + p + q * .52, y + h * 1.68, q * .48, bh, h * .12, MX('#FFFFFF', z.b[1], .5));
          cx.textAlign = 'center'; label('Restart now', x + p + q * .24, y + h * 1.99, h * .22, '#FFFFFF', q * .44, 1); label('Later', x + p + q * .76, y + h * 1.99, h * .22, z.rock, q * .44, 1); cx.textAlign = 'start';
        } else if (o.k === 1) {
          round(...R[0], r, z.rock); cx.strokeStyle = z.b[1]; cx.lineWidth = H * .007; cx.stroke(); row(o.s[0], R[0], '#FFFFFF', z.b[1]);
          const k = o.m === 0 ? 1 : o.m === 1 ? clamp(1 - o.t / val('stay'), 0, 1) : 0;
          round(o.x + h * .2, o.y + h * .87, (o.w - h * .4) * k, h * .055, h * .02, z.b[1]);
        } else { round(...R[0], r, '#FFFFFF'); row(o.s[0], R[0], z.rock, z.b[3]); }
        cx.restore();
      });
      cx.restore();
    },
    motif(each, h, T, B, V, z) {
      [[.55, .3, .15, z.far[0]], [.9, .52, .22, z.far[1]]].forEach(([f, st, s, c], m) => {
        cx.fillStyle = c; cx.beginPath();
        each(H * st, f, (x, i) => { for (let y = T + H * .1, j = 0; y < B; y += H * st, j++) if (h(i * 7 + j, m + 1) > (m ? .72 : .35)) cx.roundRect(x, y, H * s, H * s, H * s * .24); });
        cx.fill();
      });
    }
  };

  /* ---------- Meteor shower ---------- */
  const FALL = .56;
  function launch() {
    const vy = val('vary'), a = FALL + val('div') * rand(-.6, .6), q0 = Math.exp(vy * rand(-1.1, .65)), r = H * .05 * val('size') * q0;
    const c = Math.cos(a), s = Math.sin(a), x1 = VW() + r, y0 = -OY() - r, mx = VW() / 2, my = H / 2, span = (VW() * s + H * KV() * c) / 2;
    let pick = 0, best = -1;
    for (let i = 0; i < 8; i++) { const q = rand(-span, span), room = Math.min(9e9, ...M.last.map(l => Math.abs(l[0] - q) - l[1] - r)); if (room > best) { best = room; pick = q; } if (room > P.L * 1.3) break; }
    M.last = [[pick, r], ...M.last].slice(0, 3);
    const qx = mx + pick * s, qy = my + pick * c, t = Math.min((x1 - qx) / c, (qy - y0) / s);
    const v = Math.max(flow(), W * .1) * 1.65 * val('speed') * (.6 + .4 * q0); /* small means far away, so it moves more slowly, but always faster than the cave, or it seems to drift off its tail */
    const far = .5 * clamp((1 - q0) / .67, 0, 1), z = ZX[4], ink = [z.b[3], z.b[2], z.b[1], z.b[0], '#8A5A4A', '#5E3A33'].map(k => MX(k, z.air, far)); /* far meteors fade into the sky */
    M.o.push({ ink, x: qx + c * t, y: qy - s * t, k: DK, vx: -c * v, vy: s * v, a, r, w: rand(0, TAU), wv: rand(-3, 3), pts: [...Array(9).keys()].map(i => { const k = rand(.82, 1.08), b = i / 9 * TAU; return [Math.cos(b) * k, Math.sin(b) * k]; }) });
  }
  const meteors = {
    resize(sx, sy) { M.o.forEach(o => scale(o, sx, sy, ['x', 'vx', 'vy'], ['y', 'r'])); M.last = M.last.map(l => l.map(v => v * sy)); return M; },
    init: () => ({ cd: 0, o: [], t: 0, last: [] }),
    tick(dt) {
      if ((M.t -= dt) <= 0) { launch(); M.t = .4 / val('rate') / pace(.35) * (1 + val('vary') * rand(-.8, .8)); }
      M.o.forEach(o => { const d = dt * DK / o.k; o.x += o.vx * d; o.y += o.vy * d; o.w += o.wv * d; });
      M.o = M.o.filter(o => {
        if (o.x < -o.r * 5) return false;
        if (o.y + o.r * .5 < caveAt(o.x).b) return o.y < H + OY() + o.r;
        burst(o.x, o.y, ZX[4].b[1], 5, W * .16, -speed() * .4); burst(o.x, o.y, ZX[4].b[2], 5, W * .12, -speed() * .4);
        return false;
      });
    },
    at: (x, y) => M.o.find(o => Math.hypot(x - o.x, y - o.y) < o.r * .9 * shrink()),
    pop(o) { burst(o.x, o.y, ZX[4].b[1], 12, W * .25); burst(o.x, o.y, ZX[4].b[2], 10, W * .2); M.o = M.o.filter(q => q !== o); },
    bump(o) { push(o.y, .1); crash(() => meteors.pop(o)); },
    blast(X, Y, R) { M.o.filter(o => Math.hypot(o.x - X, o.y - Y) < R + o.r).forEach(meteors.pop); },
    draw() {
      [...M.o].sort((a, b) => a.r - b.r).forEach(o => {
        const { x, y, ink } = o, r = o.r * shrink(), c = Math.cos(o.a), s = Math.sin(o.a);
        [[ink[0], 7.5, .95], [ink[1], 5, .78], [ink[2], 3, .56]].forEach(([k, l, w]) => {
          const L = r * l; cx.fillStyle = k; cx.beginPath(); cx.moveTo(x + s * r * w, y + c * r * w); cx.lineTo(x + c * L, y - s * L); cx.lineTo(x - s * r * w, y - c * r * w); cx.fill();
        });
        cx.save(); cx.translate(x, y); cx.rotate(o.w); cx.scale(r, r);
        const shape = k => { cx.beginPath(); o.pts.forEach(([a, b], i) => cx[i ? 'lineTo' : 'moveTo'](a * k, b * k)); cx.closePath(); cx.fill(); };
        cx.fillStyle = ink[3]; shape(1.14); cx.fillStyle = ink[4]; shape(.94);
        cx.fillStyle = ink[5]; cx.beginPath(); [[-.3, -.25, .26], [.35, .1, .2], [-.1, .45, .15]].forEach(([a, b, q]) => { cx.moveTo(a + q, b); cx.arc(a, b, q, 0, TAU); }); cx.fill();
        cx.restore();
      });
    },
    motif(each, h, T, B, V, z) {
      [[.25, .16, .003, z.far[2]], [.5, .3, .006, z.b[3]]].forEach(([f, st, r, c], m) => { cx.fillStyle = c; cx.beginPath(); each(H * st, f, (x, i) => { for (let j = 0; j < 4; j++) { const y = T + (B - T) * h(i * 5 + j, m + 1), q = H * r * (.6 + h(i + j * 9, 4)), X = x + H * st * h(i + j, 6); cx.moveTo(X, y - q * 2.4); cx.lineTo(X + q, y); cx.lineTo(X, y + q * 2.4); cx.lineTo(X - q, y); } }); cx.fill(); });
      cx.fillStyle = z.far[1]; cx.beginPath(); each(H * 2.1, .4, (x, i) => { const r = H * (.1 + .13 * h(i, 1)), y = H * (.2 + .5 * h(i, 2)); cx.moveTo(x + r, y); cx.arc(x, y, r, 0, TAU); }); cx.fill();
    }
  };

  /* ---------- Clouds ---------- */
  /* Open sky. A cloud is a row of circles on a flat base line, in units of its size `s`. `q` is its depth: 0 is far (small, slow, faded), 1 is near.
     A hit removes the circles around the contact point and pushes the plane away. A hit makes the plane dizzy for `hot` sec (M.hot): it flickers. A second hit in that time costs a heart.
     Leaving the screen on any side costs all hearts (main game). */
  const SP = new Map();
  let cid = 0;
  const makePuffs = q => {
    const n = 4 + Math.round(q * 1.4 + Math.random()), lean = rand(-.35, .35), l = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1) * 2 - 1, r = .3 + .24 * Math.cos((t - lean) * 1.35) * rand(.85, 1.1), end = !i || i === n - 1;
      l.push({ x: t * (.72 + n * .07), y: -r * (end ? 1 : rand(.75, 1.05)), r, b: 1 });
    }
    for (let i = 1; i < n - 1; i++) if (Math.random() < .75) { const a = l[i], r = a.r * rand(.68, .88); l.push({ x: a.x + rand(-.12, .12), y: a.y - a.r * rand(.55, .75), r, b: 0 }); }
    return l;
  };
  function cloud(x) {
    const dp = val('depth'), q = clamp(1 - Math.random() ** .8 * dp, 0, 1), s = H * (.1 + .185 * q ** 1.25) * val('size'), y0 = -OY() + s * .4, y1 = H + OY() + s * .3;
    let y = 0, best = -1e9;
    for (let i = 0; i < 7; i++) {
      const Y = rand(y0, y1), room = Math.min(9e9, ...M.o.map(o => Math.hypot((o.x - x) * .7, o.y - Y) - (o.s + s) * 1.1));
      if (room > best) { best = room; y = Y; }
      if (room > P.L * .7) break;
    }
    M.o.push({ id: ++cid, x, y, q, s, v: .42 + .78 * q, k: 9, p: makePuffs(q) });
  }
  const sizeOf = o => o.s * shrink(), GAP = () => W * .31 / val('rate');
  const lit = z => [MX('#FFFFFF', z.b[1], .25), MX(z.b[1], z.b[2], .55)];
  function sprite(o) {                                     // a cloud is painted once, and again only after it lost a circle
    const px = Math.max(8, Math.ceil(o.s * cv.width / (W * KV()) / 8) * 8), key = o.p.length + '|' + px + '|' + H;
    let e = SP.get(o.id);
    if (e && e.key === key) return e;
    if (SP.size > 60) SP.clear();
    const c = document.createElement('canvas'), g = c.getContext('2d'), X = 1.75, T = 1.7;
    c.width = Math.ceil(X * 2 * px); c.height = Math.ceil((T + .02) * px);
    g.scale(px, px); g.translate(X, T);
    g.beginPath(); g.rect(-X, -T, X * 2, T); g.clip();
    const [soft, shade] = lit(ZN[6]), base = o.p.filter(a => a.b).sort((a, b) => a.x - b.x);
    g.fillStyle = soft; g.beginPath();
    base.forEach((a, i) => { const b = base[i + 1]; if (b && b.x - a.x < a.r + b.r) { const h = Math.min(-a.y, -b.y); g.rect(a.x, -h, b.x - a.x, h); } });
    g.fill();
    [...o.p].sort((a, b) => a.b - b.b || a.r - b.r).forEach(a => {
      const f = g.createRadialGradient(a.x - a.r * .28, a.y - a.r * .38, a.r * .15, a.x - a.r * .08, a.y - a.r * .1, a.r * 1.12);
      f.addColorStop(0, '#FFFFFF'); f.addColorStop(.5, '#FFFFFF'); f.addColorStop(.82, soft); f.addColorStop(1, MX(soft, shade, .35));
      g.fillStyle = f; g.beginPath(); g.arc(a.x, a.y, a.r, 0, TAU); g.fill();
    });
    g.globalCompositeOperation = 'source-atop';
    const f = g.createLinearGradient(0, -.55, 0, 0); f.addColorStop(0, shade + '00'); f.addColorStop(1, shade + 'B0');
    g.fillStyle = f; g.fillRect(-X, -.55, X * 2, .55);
    e = { key, c, X, T, w: c.width / px, h: c.height / px }; SP.set(o.id, e);
    return e;
  }
  const clouds = {
    resize(sx, sy) { M.o.forEach(o => scale(o, sx, sy, ['x'], ['y', 's'])); M.f = []; return M; },
    init: () => ({ cd: 0, o: [], f: [], t: 0, first: 1, hot: 0, hurt: 0, safe: 0 }),
    fillSky() { for (let x = VW() * .55; x < VW() * 1.15; x += GAP() * rand(.7, 1.3)) cloud(x); },
    tick(dt) {
      if (M.first) { M.first = 0; if (!Z.n) clouds.fillSky(); }
      const d = flow() * dt * val('speed') * (warp ? 5 : 1);
      if ((M.t -= d) <= 0) { const s = H * .29 * val('size'); cloud(VW() + s * 1.8); M.t = GAP() * rand(.55, 1.45); }
      M.o.forEach(o => { o.x -= d * o.v; o.k += dt; });
      M.o = M.o.filter(o => o.p.length && o.x > -o.s * 1.9);
      M.safe -= dt; M.hot -= dt; M.hurt -= dt;
      M.f.forEach(f => { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; });
      M.f = M.f.filter(f => f.t < f.T);
    },
    at(x, y) {
      for (const o of M.o) {
        const s = sizeOf(o), X = (x - o.x) / s, Y = (y - o.y) / s;
        if (Y > 0 || Y < -1.7 || Math.abs(X) > 1.75) continue;
        const a = o.p.find(a => Math.hypot(X - a.x, Y - a.y) < a.r * .94);
        if (a) return { o, a, X, Y };
      }
    },
    puff(o, gone) {
      const s = sizeOf(o);
      gone.forEach(a => { for (let i = 0; i < 4; i++) { const k = rand(0, TAU), v = H * rand(.1, .32); M.f.push({ x: o.x + (a.x + Math.cos(k) * a.r * .4) * s, y: o.y + (a.y + Math.sin(k) * a.r * .4) * s, r: a.r * s * rand(.35, .6), vx: Math.cos(k) * v - flow() * o.v * .6, vy: Math.sin(k) * v, t: 0, T: rand(.35, .6), al: .5 + .5 * o.q }); } });
      o.p = o.p.filter(a => !gone.includes(a));
      const row = o.p.filter(a => a.b);                    // no circle stays in the air without one under it
      const loose = o.p.filter(a => !a.b && !row.some(b => Math.hypot(a.x - b.x, a.y - b.y) < (a.r + b.r) * .85));
      if (loose.length || o.p.length === 1) clouds.puff(o, o.p.length === 1 ? o.p : loose);
      o.k = 0;
    },
    bump({ o, a, X, Y }) {
      const s = sizeOf(o), under = P.y > o.y - s * .1, nx = P.x - o.x - a.x * s, ny = under ? 1 : P.y - o.y - a.y * s, n = Math.hypot(nx, ny) || 1, d = ny < 0 ? -1 : 1, soft = shieldT > 0;
      const v = clamp(Math.abs(P.vy) * 1.4, H * 1.6, H * 2.6) * val('bounce') * (soft ? .5 : 1);
      P.vy = d * v * Math.max(.55, under ? 1 : Math.abs(ny / n)); P.vx = (under ? -.2 : nx / n) * v * .7;
      P.bt = d * (soft ? 6 : 16); fling = soft ? 0 : .5; M.cd = .28; o.k = 0;
      music.puff();
      crash(() => clouds.puff(o, o.p.filter(b => b === a || Math.hypot(b.x - X, b.y - Y) < b.r * .8 + .12)));
    },
    blast(x, y, R) { M.o.forEach(o => { const s = sizeOf(o), g = o.p.filter(a => Math.hypot(o.x + a.x * s - x, o.y + a.y * s - y) < R + a.r * s * .5); if (g.length) clouds.puff(o, g); }); },
    draw() {
      const k0 = shrink();
      [...M.o].sort((a, b) => a.q - b.q).forEach(o => {
        if (o.x - o.s * 1.9 > VW()) return;
        const e = sprite(o), w = o.k < .6 && !calm ? .05 * Math.sin(o.k * 22) * (1 - o.k / .6) : 0, s = o.s * k0;
        cx.globalAlpha = .58 + .42 * Math.min(1, o.q * 1.5);
        cx.drawImage(e.c, o.x - e.X * s * (1 + w), o.y - e.T * s * (1 - w), e.w * s * (1 + w), e.h * s * (1 - w));
      });
      cx.fillStyle = '#FFFFFF';
      M.f.forEach(f => { const u = f.t / f.T; cx.globalAlpha = (1 - u) * .85 * f.al; cx.beginPath(); cx.arc(f.x, f.y, f.r * (.7 + .6 * u), 0, TAU); cx.fill(); });
      if (!sky()) { cx.globalAlpha = 1; return; }
      const T = -OY(), B = H + OY(), V = VW(), w = H * .16;   // the edge that the plane comes close to turns red
      [[P.y - T, 0, T, 0, T + w, H * .24], [B - P.y, 0, B, 0, B - w, H * .24], [P.x, 0, 0, w, 0, H * .24], [V - P.x, V, 0, V - w, 0, H * .24]].forEach(([m, x0, y0, x1, y1, near]) => {
        const a = clamp(1 - m / near, 0, 1);
        if (!a) return;
        const g = cx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, '#FF4B5C'); g.addColorStop(1, '#FF4B5C00');
        cx.globalAlpha = a * .75; cx.fillStyle = g; cx.fillRect(0, T, V, B - T);
      });
      cx.globalAlpha = 1;
    },
    motif(each, h, T, B, V, z) {
      const g = cx.createLinearGradient(0, T, 0, B); g.addColorStop(0, MX(z.air, z.b[3], .45)); g.addColorStop(.55, z.air); g.addColorStop(1, MX(z.air, z.b[1], .5));
      cx.fillStyle = g; cx.fillRect(-W, T - H * .5, V + W * 2, B - T + H);
    }
  };

  /* ---------- Hooks used by the main game ---------- */
  const maps = { 6: clouds, 7: dvd, 8: doors, 9: snake, 10: notes, 11: meteors };
  let hitO = null, hitS = null;
  /* In Record, two maps can be on screen during a change: M is the current one, MN is the next one (Doors, its walls come with the cave, and Clouds).
     The other maps start when the change is over. use() runs one map with its own state, settings and cave height. */
  const use = (st, fn) => {
    const m = M, z = ZG;
    M = st; ZG = st.zg;
    const r = as(st.i, fn), out = M;
    if (out !== st) { out.i = st.i; out.zg = st.zg; if (MN === st) MN = out; }
    M = m === st ? out : m; ZG = z;
    return r;
  };
  const live = () => [M, MN].filter(Boolean);
  const leaving = st => Z.n && st.i !== gz, coming = st => Z.n && st === MN && st.i === 6;
  const edge = y => Z.x + H * KV() * .2 * (1 - 2 * (y + OY()) / (H + 2 * OY()));
  const find = (x, y) => {
    for (const st of live()) {
      if (leaving(st) && x > edge(y) || coming(st) && x < edge(y)) continue;
      const o = use(st, m => m.at(x, y));
      if (o) { hitO = o; hitS = st; return true; }
    }
    return false;
  };
  const make = i => { const m = as(i, q => q.init()); m.i = i; m.zg = ZG; return m; };
  const zoom = i => i === 8 ? as(8, () => val('zoom')) : 1;
  return {
    set, maps, start, time, paint, make, zoom, zones: ZX,
    zone: () => zoneById(set.map),
    accel: () => DIFF[set.diff][1],
    motif: (i, ...a) => as(i, m => m.motif(...a)),
    cut(x) {
      if (M?.p) M.p = M.p.filter(p => p.x < x);
      if (game !== 'record') return;
      const up = zoom(gz) > ZG;
      ZG = zoom(gz); if (up) paintVig();
      if (gz === 7) tint(INKS[0]);
      MN = gz === 8 || gz === 6 ? make(gz) : null;
    },
    clear(a, b) { live().forEach(st => { if (st.p) st.p = st.p.filter(p => p.x < a || p.x > b); }); },
    resize(sx, sy) { live().forEach(st => use(st, m => { M = m.resize(sx, sy); })); },
    tick(dt, d) {
      if (!Z.n) {
        const i = gz < 0 && Z.c.i === 6 ? 6 : gz;           // the menu shows the clouds too
        if (MN || M && M.i !== i) { M = MN; MN = null; }
        if (!M && i > 5) M = make(i);
      }
      live().forEach(st => use(st, m => { M.cd -= dt; m.tick(dt, d); }));
    },
    hit() { hitO = null; const b = body(); return live().some(st => st.cd > 0) ? false : b.some(([x, y]) => find(x, y)); },
    bump() { use(hitS, m => m.bump(hitO)); },
    shrink,
    /* Look of the plane in Clouds. `dizzy`: flicker after a free hit, the next hit costs a heart. `red`: soft red pulse after a lost heart. */
    cloudy: () => hereZ().i !== 6 || !M || M.i !== 6 ? null : {
      dizzy: shieldT > 0 ? 0 : Math.max(M.hot, 0),
      red: M.hurt > 0 ? calm ? .25 : .05 + .4 * (.5 - .5 * Math.cos((1.6 - M.hurt) * 11.8)) : 0
    },
    /* True if this hit does no damage. The main game asks only when the plane can be damaged. */
    soft: () => hitS.i === 6 && shieldT <= 0 && use(hitS, () => {
      if (M.safe > 0) return true;
      M.safe = .3;
      if (M.hot <= 0) { M.hot = val('hot'); return true; }
      M.hot = 0; M.hurt = 1.6;
      return false;
    }),
    blast(X, Y, R) { live().forEach(st => use(st, m => m.blast(X, Y, R))); },
    draw(under) {                                         // clouds are under the drops, all other objects are over them
      live().forEach(st => {
        if (under !== (st.i === 6)) return;
        cx.save();
        if (leaving(st) || coming(st)) { const a = -OY() - 9, b = H + OY() + 9, x = coming(st) ? VW() + W : -W; cx.beginPath(); cx.moveTo(x, a); cx.lineTo(edge(a), a); cx.lineTo(edge(b), b); cx.lineTo(x, b); cx.clip(); }
        use(st, m => m.draw()); cx.restore();
      });
    },
    shot: s => [-1, -.5, 0, .5, 1].some(k => find(s.x + P.L * .1, s.y + s.h * k))
  };
})();
