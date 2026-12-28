// Draws the game and handles input. The rules live in engine.js.
const $ = id => document.getElementById(id);
const all = selector => [...document.querySelectorAll(selector)];
const POSITION_NAMES = { PG: "Point guard", SG: "Shooting guard", SF: "Small forward", PF: "Power forward", C: "Center" };
const TRAIT_NAMES = { shoot: "Shooter", rim: "Rim", def: "Stopper", create: "Playmaker", iso: "Scorer" };
const TEAM_TEXT = ["text-one", "text-two"];
const TEAM_FILL = ["bg-one", "bg-two"];
const WARN_MS = 2500;
const TAP_GUARD_MS = 350;
const REEL_LENGTH = 22;
const COIN = '<svg class="h-[.8em] w-[.8em] shrink-0" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="#FFD400" stroke="#120A26" stroke-width="2"/><circle cx="10" cy="10" r="4.5" fill="none" stroke="#A66A00" stroke-width="2"/></svg>';
const reducedMotion = matchMedia("(prefers-reduced-motion:reduce)");

let game = null;
let drawn = "";
let turnStart = 0;
let pausedAt = 0;
let peeking = -1;

const escapeHTML = text => text.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const splitName = name => { const i = name.indexOf(" "); return [name.slice(0, i), name.slice(i + 1)]; };
const lastName = player => splitName(player.n)[1];
const nameOf = team => game.names[team];
const plural = coins => `${coins} coin${coins === 1 ? "" : "s"}`;
const signed = value => (value < 0 ? "−" : "+") + Math.abs(value);

function show(id) {
  ["home", "draft", "final"].forEach(s => { $(s).hidden = s !== id; });
  if (id === "home") $("stage").dataset.side = -1;
}

/* Rosters */
function compactTeam(team) {
  const slots = POSITIONS.map(pos => {
    const player = game.rosters[team][pos];
    const live = pos === game.pos ? "ring-2 ring-gold" : "";
    return player
      ? `<span class="rounded-sm py-1 text-ink ${TEAM_FILL[team]} ${live}">${player.r}</span>`
      : `<span class="rounded-sm bg-white/15 py-1 text-white/70 ${live}">${pos}</span>`;
  }).join("");
  return `<span class="flex items-center justify-between gap-1 font-display font-bold leading-none"><span class="truncate text-sm ${TEAM_TEXT[team]}">${escapeHTML(nameOf(team))}</span><span class="flex items-center gap-1 text-lg tabular-nums ${game.coins[team] < 0 ? "text-warn" : ""}">${COIN}${game.coins[team]}</span></span>
<span class="mt-2 grid grid-cols-5 gap-1 text-center text-xs font-bold leading-none tabular-nums">${slots}</span><span class="sr-only">Show roster</span>`;
}

function fullTeam(team) {
  const fit = fitOf(game.rosters[team]);
  const slots = POSITIONS.map(pos => {
    const player = game.rosters[team][pos];
    const live = pos === game.pos ? "bg-white/15" : "";
    const body = player
      ? `<span class="min-w-0"><span class="block truncate font-bold">${player.n}</span><span class="block truncate text-xs text-white/70">${player.t.map(t => TRAIT_NAMES[t]).join(", ")}</span></span><span class="text-right"><span class="block font-display font-bold ${TEAM_TEXT[team]}">${player.r}</span><span class="block text-xs text-white/70">${plural(player.cost)}</span></span>`
      : `<span class="col-span-2 text-white/50">Open</span>`;
    return `<li class="grid min-h-[2.75rem] grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2 rounded px-2 py-1 text-sm ${live}"><span class="font-display text-xs font-bold text-white/70">${pos}</span>${body}</li>`;
  }).join("");
  const bars = ["spacing", "defense", "creation", "chemistry"].map(key =>
    `<div class="grid grid-cols-[5rem_1fr] items-center gap-2"><dt class="capitalize text-white/70">${key}</dt><dd class="h-2 bg-white/15"><span class="block h-full origin-left ${TEAM_FILL[team]}" style="transform:scaleX(${fit[key] / 10})"></span><span class="sr-only">${fit[key]} of 10</span></dd></div>`).join("");
  return `<div class="flex items-center justify-between gap-2 font-display font-black"><h3 class="truncate text-xl uppercase ${TEAM_TEXT[team]}">${escapeHTML(nameOf(team))}</h3><p class="flex items-center gap-1.5 text-2xl tabular-nums ${game.coins[team] < 0 ? "text-warn" : ""}">${COIN}${game.coins[team]}</p></div>
<ul class="-mx-2 mt-2 grid gap-0.5">${slots}</ul>
<dl class="mt-3 grid gap-1.5 border-t border-white/20 pt-3 text-xs">${bars}</dl>
<p class="mt-3 flex justify-between text-sm"><span class="text-white/70">Fit <b class="text-white">×${fit.multiplier.toFixed(2)}</b></span><span class="text-white/70">Score <b class="text-white">${game.scoreOf(team)}</b></span></p>`;
}

function drawTeams() {
  [0, 1].forEach(team => {
    document.querySelector(`[data-peek="${team}"]`).innerHTML = compactTeam(team);
    document.querySelector(`[data-roster="${team}"]`).innerHTML = fullTeam(team);
  });
  drawPeek();
}

function drawPeek() {
  $("peek").hidden = peeking < 0;
  if (peeking >= 0) $("peek").innerHTML = fullTeam(peeking);
  all("[data-peek]").forEach(b => b.setAttribute("aria-expanded", +b.dataset.peek === peeking));
}

/* Player on the block */
function drawReel() {
  const pool = PLAYERS[game.pos];
  const names = Array.from({ length: REEL_LENGTH }, () => pool[Math.floor(Math.random() * pool.length)].n);
  names[REEL_LENGTH - 2] = game.player.n;
  const list = $("names");
  const row = $("reel").clientHeight / 3;
  list.innerHTML = names.map(n => `<li class="flex items-center justify-center whitespace-nowrap" style="height:${row}px">${n}</li>`).join("");
  list.animate([{ transform: "none" }, { transform: `translateY(${-row * (REEL_LENGTH - 3)}px)` }],
    { duration: TIMES.reel, fill: "forwards", easing: reducedMotion.matches ? "steps(1,end)" : "cubic-bezier(.2,.6,.15,1)" });
}

function drawLot() {
  const reeling = game.phase === "reel";
  $("reel").hidden = !reeling;
  $("card").hidden = reeling;
  $("posName").textContent = POSITION_NAMES[game.pos];
  $("era").textContent = reeling ? "" : game.player.e;
  if (reeling) return drawReel();
  const [first, last] = splitName(game.player.n);
  $("first").textContent = first;
  $("last").textContent = last;
  $("last").style.setProperty("--n", Math.max(6, last.length));
  $("rating").textContent = game.player.r;
  $("traits").innerHTML = game.player.t.map(t => `<li class="rounded-sm bg-white/20 px-2 py-1 text-sm font-bold leading-none">${TRAIT_NAMES[t]}</li>`).join("");
}

/* Bid dock */
function hintText() {
  const { phase, turn, leader, bid, pos, player, sale } = game;
  const position = POSITION_NAMES[pos].toLowerCase();
  if (phase === "reel") return `${nameOf(game.opener)} bids first.`;
  if (phase === "discard") return `No bids. ${player.n} goes undrafted.`;
  if (phase === "sold") {
    return sale.old
      ? `${sale.old.n} goes to ${nameOf(1 - sale.winner)} for ${plural(sale.old.cost)}.`
      : `${player.n} signs for ${plural(sale.price)}.`;
  }
  if (game.isCpuTurn) return "Thinking.";
  const own = game.rosters[turn][pos];
  if (own) return `You have ${own.n}. Win, and ${lastName(own)} goes to ${nameOf(1 - turn)} for ${plural(own.cost)}.`;
  return leader < 0 ? `You need a ${position}. Open the bidding or pass.` : `Raise, or pass and ${nameOf(leader)} signs ${lastName(player)} for ${bid}.`;
}

function drawDock() {
  const { phase, turn, sale } = game;
  const team = phase === "sold" ? sale.winner : phase === "bid" ? turn : -1;
  const canBid = phase === "bid" && !game.isCpuTurn;
  $("stage").dataset.side = team;
  $("who").textContent = team >= 0 ? nameOf(team) : phase === "reel" ? "Next up" : "No sale";
  $("purse").innerHTML = team >= 0 ? `${COIN}${game.coins[team]}<span class="sr-only"> coins</span>` : "";
  $("hint").textContent = hintText();
  $("bids").classList.toggle("invisible", phase === "sold");
  $("nextBtn").hidden = phase !== "sold";
  $("nextBtn").textContent = game.isLastRound ? "See the result" : "Next round";
  $("clock").style.visibility = phase === "bid" ? "" : "hidden";
  $("passBtn").setAttribute("aria-disabled", !canBid);
  all("[data-raise]").forEach(button => {
    const total = game.bid + +button.dataset.raise;
    const debt = phase === "bid" ? total - game.coins[turn] : 0;
    button.setAttribute("aria-disabled", !canBid);
    button.querySelector("[data-total]").textContent = debt > 0 ? `Debt ${debt}` : `Bid ${total}`;
  });
  if (team >= 0) replay($("who"), "hand");
}

function drawBall() {
  const { leader, bid, phase, sale } = game;
  const at = sale ? sale.winner : leader;
  $("ball").style.setProperty("--at", at < 0 ? 0 : at ? 1 : -1);
  $("bid").textContent = at < 0 ? "" : bid;
  $("lead").innerHTML = at < 0 ? "" : `<span class="truncate">${escapeHTML(nameOf(at))}</span> <span class="text-b0">${phase === "sold" ? "wins" : "leads"}</span>`;
  $("stamp").hidden = !sale;
  $("stamp").textContent = sale && sale.old ? "Poached" : "Signed";
}

function replay(node, name) {
  node.classList.remove(name);
  void node.offsetWidth;
  node.classList.add(name);
}

function draw(now) {
  const { phase, round, turn, bid, discards } = game;
  const key = [phase, round, turn, bid, discards].join();
  if (key === drawn) return;
  const newPhase = !drawn.startsWith(phase);
  drawn = key;
  turnStart = now;
  if (phase === "over") return drawFinal();
  $("round").textContent = `${round + 1}/${game.rounds.length}`;
  if (phase === "reel" || newPhase) drawLot();
  if (phase === "bid" && newPhase) replay($("card"), "land");
  if (phase === "reel" || phase === "sold") { peeking = -1; drawTeams(); }
  drawBall();
  drawDock();
  if (phase === "sold") $("nextBtn").focus({ preventScroll: true });
}

function drawClock(now) {
  if (game.phase !== "bid") return;
  const left = game.deadline - now;
  $("clock").style.setProperty("--t", Math.max(0, Math.min(1, left / TIMES.turn)));
  $("clock").classList.toggle("bg-gold", left >= WARN_MS);
  $("clock").classList.toggle("bg-warn", left < WARN_MS);
}

/* Result */
function drawFinal() {
  const { teams, winner, upset } = game.results();
  const row = (label, cells, style = "") => `<tr class="border-t border-white/20 ${style}"><th scope="row" class="py-2 pr-2 font-medium text-white/70">${label}</th>${cells.map(c => `<td class="py-2 pr-2.5 sm:pr-8">${c}</td>`).join("")}</tr>`;
  const players = POSITIONS.map(pos => row(pos, game.rosters.map((r, t) => `<span class="flex justify-between gap-1"><span class="min-w-0 truncate">${lastName(r[pos])}</span><b class="${TEAM_TEXT[t]}">${r[pos].r}</b></span>`))).join("");
  const title = winner < 0 ? "Tie game" : `${nameOf(winner)} wins`;
  $("stage").dataset.side = winner;
  $("winner").textContent = title;
  $("winner").style.setProperty("--n", Math.max(8, title.length));
  $("upset").textContent = upset ? `Upset. ${nameOf(1 - winner)} was ahead until luck stepped in.` : "";
  $("sheet").innerHTML = `<colgroup><col class="w-12 sm:w-16"><col><col></colgroup>
<thead><tr><td></td>${[0, 1].map(t => `<th scope="col" class="truncate pb-1 pr-2 font-display ${TEAM_TEXT[t]}">${escapeHTML(nameOf(t))}</th>`).join("")}</tr>
<tr><th scope="row" class="font-medium text-white/70">Final</th>${teams.map((t, i) => `<td class="pb-4 font-display text-4xl font-black tabular-nums sm:text-5xl ${winner === 1 - i ? "text-white/60" : "text-gold"}">${t.final}</td>`).join("")}</tr></thead>
<tbody>${players}${row("Skill", teams.map(t => t.skill), "!border-t-2 !border-white")}${row("Fit", teams.map(t => `×${t.fit.toFixed(2)}`))}${row("Coins", teams.map(t => signed(t.coins)))}${row("Luck", teams.map(t => `${signed(+((t.luck - 1) * 100).toFixed(1))}%`))}</tbody>`;
  show("final");
}

/* Flow */
function start(names, vsCPU) {
  game = new Game(names, vsCPU);
  drawn = "";
  peeking = -1;
  show("draft");
  game.spin(performance.now());
  draw(performance.now());
}

function frame() {
  requestAnimationFrame(frame);
  if (!game || pausedAt) return;
  const now = performance.now();
  game.tick(now);
  draw(now);
  drawClock(now);
}

// Both players use the same buttons, so a tap just after a handover is ignored.
function act(move) {
  const now = performance.now();
  if (!game || pausedAt || now - turnStart < TAP_GUARD_MS) return;
  move(now);
  draw(now);
}

function setPaused(paused) {
  const now = performance.now();
  if (paused && !pausedAt) pausedAt = now;
  else if (!paused && pausedAt) {
    if (game) game.shiftClock(now - pausedAt);
    turnStart += now - pausedAt;
    pausedAt = 0;
  }
  $("names").getAnimations().forEach(a => a.playState !== "finished" && (paused ? a.pause() : a.play()));
}

$("setup").addEventListener("submit", event => {
  event.preventDefault();
  const vsCPU = event.target.mode.value === "cpu";
  start([$("name1").value.trim() || "Player 1", vsCPU ? "CPU" : $("name2").value.trim() || "Player 2"], vsCPU);
});
all("[name=mode]").forEach(input => input.addEventListener("change", () => { $("field2").hidden = input.value === "cpu"; }));
all("[data-raise]").forEach(b => b.addEventListener("click", () => act(now => !game.isCpuTurn && game.raise(game.turn, +b.dataset.raise, now))));
$("passBtn").addEventListener("click", () => act(now => !game.isCpuTurn && game.pass(game.turn, now)));
$("nextBtn").addEventListener("click", () => act(now => game.next(now)));
all("[data-peek]").forEach(b => b.addEventListener("click", () => { peeking = peeking === +b.dataset.peek ? -1 : +b.dataset.peek; drawPeek(); }));
$("peek").addEventListener("click", () => { peeking = -1; drawPeek(); });
all("[data-open]").forEach(b => b.addEventListener("click", () => { setPaused(true); $(b.dataset.open).showModal(); }));
all("dialog").forEach(dialog => {
  dialog.addEventListener("click", event => { if (event.target === dialog || event.target.closest("[data-close]")) dialog.close(); });
  dialog.addEventListener("close", () => { if (!document.querySelector("dialog[open]")) setPaused(false); });
});
all("[data-do]").forEach(b => b.addEventListener("click", () => {
  const { names, vsCPU } = game;
  game = null;
  all("dialog[open]").forEach(d => d.close());
  pausedAt = 0;
  if (b.dataset.do === "again") start(names, vsCPU);
  else show("home");
}));
frame();
