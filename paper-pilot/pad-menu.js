/* Paper Pilot: the menu with a controller. Loaded after duel.js, which reads the controllers and calls PM once per frame.
   Left stick or D-pad: move. Cross / A: select. Circle / B: back. Left and right change a slider or a list. Right stick: scroll. */
window.PM = (() => {
  const WAIT = 380, REPEAT = 130, GUARD = 350;            // ms: before a held direction repeats, between repeats, and after the menu opens
  const RING = ['!outline', '!outline-2', '!outline-offset-2', '!outline-white'];
  const byId = id => document.getElementById(id), root = ui.panel;
  let cur = null, lit = null, shown = false, was = false, since = 0, dir = '', next = 0, moved = 0;

  const face = e => e.classList.contains('sr-only') ? e.nextElementSibling : e.type === 'checkbox' ? e.closest('label') || e : e; // the part that you see
  const box = e => face(e).getBoundingClientRect();
  const items = () => [...root.querySelectorAll('button, input, select')].filter(e => !e.disabled && e.id !== 'tuneBtn' && box(e).width > 0);
  function light(e) {
    const f = e && face(e);
    if (lit && lit !== f) lit.classList.remove(...RING);
    if (f && !f.classList.contains(RING[0])) f.classList.add(...RING);
    lit = f;
  }
  function hide() { if (shown) { shown = false; light(null); } }
  function find(all) {                                    // the menu can be painted again while it is open
    if (all.includes(cur)) return cur;
    return cur && all.find(e => cur.name && e.name === cur.name && e.value === cur.value) || all.find(e => e === ui.btn) || all[0];
  }
  function go(e) { cur = e; light(e); face(e).scrollIntoView({ block: 'nearest' }); }
  function nearest(all, x, y) {
    const a = box(cur), gap = (p, q, r, s) => Math.max(0, r - q, p - s);
    let best = null, low = 1e9;
    all.forEach(e => {
      if (e === cur) return;
      const b = box(e), ahead = x ? x * (b.left + b.right - a.left - a.right) / 2 : y * (b.top + b.bottom - a.top - a.bottom) / 2;
      const side = x ? gap(a.top, a.bottom, b.top, b.bottom) : gap(a.left, a.right, b.left, b.right);
      if (ahead < 4 || x && side > 0 || y && gap(a.top, a.bottom, b.top, b.bottom) === 0 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4) return;
      const off = x ? 0 : Math.abs(b.left + b.right - a.left - a.right) / 2, s = ahead + side * 2 + off * .2;
      if (s < low) { low = s; best = e; }
    });
    return best;
  }
  const tell = e => ['input', 'change'].forEach(n => e.dispatchEvent(new Event(n, { bubbles: true })));
  function turn(e, d) {                                   // true if this control has a value to change
    if (e.type === 'range') { const v = e.value; d > 0 ? e.stepUp() : e.stepDown(); if (e.value !== v) tell(e); return true; }
    if (e.tagName === 'SELECT') { const n = e.options.length; e.selectedIndex = (e.selectedIndex + d + n) % n; tell(e); return true; }
    return false;
  }
  function move(all, x, y) {
    if (x && turn(cur, x)) return;
    const to = cur.type === 'range' ? all[all.indexOf(cur) + y] : nearest(all, x, y);
    if (to) go(to);
  }
  function back() {
    if (!byId('pups').hidden) byId('puBtn').click();
    else if (!byId('controls').hidden) byId('ctrlBtn').click();
    else if (state === 'paused') ui.btn.click();
    else if (state === 'over' && !byId('menuBtn').hidden) byId('menuBtn').click();
  }
  /* G: the controllers. hits: the buttons that went down in this frame. stick: reads the left stick or the D-pad. auto: show the ring at once */
  function step(G, hits, stick, auto) {
    const now = performance.now(), open = !root.hidden;
    if (!open) { was = false; hide(); return; }
    if (!was) { was = true; since = now; cur = null; dir = 'wait'; }
    let x = 0, y = 0;
    G.forEach(g => {
      const [a, b] = stick(g), v = g.axes[3] || 0;
      if (!x && !y && Math.hypot(a, b) > .5) { if (Math.abs(a) > Math.abs(b)) x = Math.sign(a); else y = Math.sign(b); }
      if (Math.abs(v) > .25) root.scrollTop += v * 14;
    });
    const all = items(), d = x || y ? x + ',' + y : '', a = hits.some(h => h[0]), b = hits.some(h => h[1]);
    if (!all.length) return;
    if (!shown) {
      if (!auto && !d && !a && !b) return;
      shown = true; moved = 0; dir = d; next = now + WAIT;
      if (document.activeElement) document.activeElement.blur();
      cur = find(all); light(cur);
      return;                                             // the first press only shows where you are
    }
    cur = find(all); light(cur);
    if (dir === 'wait') { if (d) return; dir = ''; }      // a stick that was already held does not move the ring
    if (d !== dir) { dir = d; next = now + WAIT; if (d) move(all, x, y); }
    else if (d && now >= next) { next = now + REPEAT; move(all, x, y); }
    if (now - since < GUARD) return;
    if (a) { if (cur.tagName === 'SELECT') turn(cur, 1); else if (cur.type !== 'range') cur.click(); }
    else if (b) back();
  }
  addEventListener('pointermove', e => { if (shown && (moved += Math.abs(e.movementX) + Math.abs(e.movementY)) > 12) hide(); });
  return { step, hide, now: () => shown ? cur : null };
})();
