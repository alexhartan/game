// The end screen. Two towers grow while skill, fit, coins and luck are counted.
const PAPER = [["#FFC2B5", "#FF6B5E", "#D92340", "#8E1236"], ["#BFE9FF", "#5FB4F2", "#2F74D6", "#1E4BAA"]];
const PART_COLORS = { fit: "#3CF2B9", coins: "#FFD400", luck: "#C9A6FF" };
const INK = "#120A26";
const FACTORS = ["spacing", "defense", "creation", "chemistry"];
const PACE = { drop: 0.35, player: 0.75, factor: 0.5, coinRain: 1.5, wobble: 2, climb: 3.2 };

const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const easeOut = x => 1 - (1 - clamp(x)) ** 3;
const spring = x => { const p = clamp(x); return 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2; };

class Finale {
  constructor(game) {
    this.game = game;
    this.canvas = $("towers");
    this.context = this.canvas.getContext("2d");
    this.time = 0;
    this.shake = 0;
    this.bits = [];
    this.done = false;
    this.act = "";
    this.side = null;
    this.span = 260;
    this.floor = 0;

    const { teams, winner, upset } = game.results();
    this.winner = winner;
    this.upset = upset;
    this.teams = teams.map((team, i) => {
      const roster = game.rosters[i];
      const fit = fitOf(roster);
      const gain = team.base - team.coins - team.skill;
      return {
        ...team,
        players: POSITIONS.map(pos => ({ name: splitName(roster[pos].n)[1].toUpperCase(), value: roster[pos].r })),
        factors: FACTORS.map(name => ({ name, value: fit.total ? gain * fit[name] / fit.total : 0 })),
        purse: game.coins[i],
        points: { skill: team.skill, fit: gain, coins: team.coins, luck: team.final - team.base },
      };
    });
    this.leader = this.teams[1].base > this.teams[0].base ? 1 : 0;
    this.schedule();
    this.setUpPage();
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) this.skip();
  }

  schedule() {
    const at = this.at = { skill: 0.2 };
    this.playerLands = POSITIONS.map((_, i) => 1.1 + i * PACE.player);
    at.fit = this.playerLands[4] + 0.9;
    this.factorStarts = FACTORS.map((_, i) => at.fit + 0.7 + i * PACE.factor);
    at.coins = this.factorStarts[3] + 1.1;
    const most = Math.max(1, ...this.teams.map(team => Math.abs(team.purse)));
    const gap = Math.min(0.18, PACE.coinRain / most);
    this.coinLands = Array.from({ length: most }, (_, i) => at.coins + 0.9 + i * gap);
    at.luck = this.coinLands[most - 1] + 0.9;
    at.wobble = at.luck + 0.9;
    at.lock = at.wobble + PACE.wobble;
    at.climb = at.lock + 0.9;
    at.end = at.climb + PACE.climb + 0.5;
    this.events = [
      ...this.playerLands.map(time => ({ time, run: () => { this.shake = 9; this.each(i => this.burst(i, PAPER[i], 10)); } })),
      ...this.factorStarts.map(time => ({ time, run: () => this.each(i => this.burst(i, [PART_COLORS.fit], 5)) })),
      { time: at.lock, run: () => { this.shake = 8; this.burst(this.leader, [PART_COLORS.luck, "#fff"], 16); } },
      { time: at.end, run: () => this.finish() },
    ];
  }

  setUpPage() {
    this.scoreNodes = all("[data-score]");
    all("[data-name]").forEach((node, i) => { node.textContent = this.game.names[i]; });
    this.scoreNodes.forEach(node => { node.className = node.className.replace(/ (text-gold|text-white\/50|stamp)/g, ""); });
    all("[data-act]").forEach(row => {
      const key = row.dataset.act;
      row.classList.add("invisible");
      [row.cells[0], row.cells[2]].forEach((cell, i) => {
        const points = this.teams[i].points[key];
        cell.textContent = key === "skill" ? points : (points < 0 ? "−" : "+") + Math.abs(points);
      });
    });
    all("[data-end]").forEach(button => { button.hidden = true; });
    $("skipBtn").hidden = false;
    $("act").classList.remove("fit-name");
    $("act").textContent = $("note").textContent = "";
  }

  each(run) { [0, 1].forEach(run); }

  skip() {
    if (this.done) return;
    this.time = this.at.end;
    this.events = [];
    this.bits = [];
    this.finish();
  }

  step(seconds) {
    this.time += seconds;
    while (this.events.length && this.time >= this.events[0].time) this.events.shift().run();
    this.updatePage();
    this.moveCamera(seconds);
    this.shake *= Math.exp(-seconds * 9);
    this.bits = this.bits.filter(bit => (bit.life -= seconds) > 0);
    this.bits.forEach(bit => {
      bit.speedY += 900 * bit.weight * seconds;
      bit.x += bit.speedX * seconds;
      bit.y += bit.speedY * seconds;
      bit.turn += bit.spin * seconds;
    });
    this.draw();
  }

  /* Values at the current time */
  landed(team, i) { return this.teams[team].players[i].value * easeOut((this.time - this.playerLands[i]) / 0.18); }
  grown(team, i) { return this.teams[team].factors[i].value * spring((this.time - this.factorStarts[i]) / 0.45); }

  coinPoints(team) {
    const { purse, coins } = this.teams[team];
    const count = this.coinLands.filter((time, i) => i < Math.abs(purse) && this.time >= time).length;
    return purse ? coins * count / Math.abs(purse) : 0;
  }

  // The team in front locks first. The other team then climbs from its worst luck, with a score to beat.
  luckPoints(team) {
    const { at, time } = this;
    const { base, points } = this.teams[team];
    const range = base * 0.03;
    if (time < at.wobble) return 0;
    const p = clamp((time - at.wobble) / PACE.wobble);
    const swing = Math.sin(p * p * 9 + p * 16 + team * 2) - Math.sin(team * 2) * (1 - p);
    if (team === this.leader) return swing * range * 0.8 * (1 - p) + points.luck * p * p;
    const drift = swing * range * 0.8 * (1 - p);
    if (time < at.lock) return drift;
    if (time < at.climb) return -range * easeOut((time - at.lock) / (at.climb - at.lock));
    return -range + (points.luck + range) * easeOut((time - at.climb) / PACE.climb);
  }

  // Blocks from the ground up. Lost points cut the top of the tower.
  blocks(team) {
    const { players, factors } = this.teams[team];
    const list = [
      ...players.map((p, i) => ({ kind: "skill", text: p.name, number: p.value, value: this.landed(team, i) })),
      ...factors.map((f, i) => ({ kind: "fit", text: f.name.toUpperCase(), value: this.grown(team, i) })),
    ];
    [["coins", this.coinPoints(team)], ["luck", this.luckPoints(team)]].forEach(([kind, value]) => {
      if (value >= 0) return list.push({ kind, text: kind.toUpperCase(), value });
      let cut = -value;
      for (let i = list.length - 1; i >= 0 && cut > 0; i--) {
        const part = Math.min(cut, list[i].value);
        list[i].value -= part;
        cut -= part;
      }
    });
    return list.filter(block => block.value > 0.01);
  }

  total(team) { return this.blocks(team).reduce((sum, block) => sum + block.value, 0); }

  /* Page text */
  updatePage() {
    const { at, time } = this;
    const totals = this.totals = [this.total(0), this.total(1)];
    this.scoreNodes.forEach((node, i) => { node.textContent = Math.round(totals[i]); });
    if (this.done) return;
    const act = ["luck", "coins", "fit", "skill"].find(key => time >= at[key]);
    if (act && act !== this.act) {
      this.act = act;
      $("act").innerHTML = `<span class="stamp block text-5xl tiny:text-4xl short:text-3xl">${act}</span>`;
      document.querySelector(`[data-act="${act}"]`).classList.remove("invisible");
      if (act === "luck") this.hideRow("luck");
    }
    if (time >= at.climb + PACE.climb) this.showRow("luck");
    $("note").textContent = this.noteText();
    const lead = Math.round(totals[0]) - Math.round(totals[1]);
    const side = !lead || (time >= at.wobble && time < at.lock) ? -1 : lead > 0 ? 0 : 1;
    if (side !== this.side) $("stage").dataset.side = this.side = side;
  }

  hideRow(key) { document.querySelector(`[data-act="${key}"]`).classList.add("invisible"); }
  showRow(key) { document.querySelector(`[data-act="${key}"]`).classList.remove("invisible"); }

  noteText() {
    const { at, time } = this;
    const current = starts => starts.filter(start => time >= start - PACE.drop).length - 1;
    if (this.act === "skill") return POSITION_NAMES[POSITIONS[Math.max(0, current(this.playerLands))]];
    if (this.act === "fit") return "How well the five play together";
    if (this.act === "coins") return this.teams.some(team => team.purse < 0) ? "Savings pay, debt costs" : "Every coin saved pays";
    if (time < at.lock) return "Up to 3% either way";
    return `${this.game.names[1 - this.leader]} needs ${this.teams[this.leader].final}`;
  }

  finish() {
    this.done = true;
    const { winner, teams } = this;
    const title = winner < 0 ? "Tie game" : `${this.game.names[winner]} wins`;
    $("stage").dataset.side = this.side = winner;
    $("act").classList.add("fit-name");
    $("act").style.setProperty("--n", Math.max(9, title.length));
    $("act").innerHTML = `<span class="stamp block">${escapeHTML(title)}</span>`;
    const margin = Math.abs(teams[0].final - teams[1].final);
    $("note").textContent = winner < 0 ? "Nobody blinked" : this.upset ? `Upset! Luck flips it by ${margin}` : `By ${margin} point${margin === 1 ? "" : "s"}`;
    this.scoreNodes.forEach((node, i) => { if (winner >= 0) node.className += i === winner ? " text-gold stamp" : " text-white/50"; });
    all("[data-act]").forEach(row => row.classList.remove("invisible"));
    all("[data-end]").forEach(button => { button.hidden = false; });
    $("skipBtn").hidden = true;
    $("pauseBtn").hidden = true;
    this.shake = 14;
    this.confetti = winner >= 0 && !matchMedia("(prefers-reduced-motion:reduce)").matches;
  }

  /* Camera: it climbs with the towers, closes in for luck, then pulls back */
  moveCamera(seconds) {
    const { at, time, totals } = this;
    const bases = this.teams.map(team => team.base);
    const low = Math.min(...bases) * 0.97, high = Math.max(...bases) * 1.03;
    let span = 260, floor = Math.max(0, Math.max(...totals) - 175);
    if (this.done) { span = Math.max(...this.teams.map(team => team.final)) * 1.12; floor = 0; }
    else if (time >= at.luck) { span = (high - low) * 1.7; floor = low - (high - low) * 0.4; }
    const follow = 1 - Math.exp(-seconds * (this.done ? 3.5 : 5));
    this.span += (span - this.span) * follow;
    this.floor += (floor - this.floor) * follow;
  }

  measure() {
    const box = this.canvas.getBoundingClientRect();
    const ratio = Math.min(2, devicePixelRatio || 1);
    const width = Math.round(box.width * ratio), height = Math.round(box.height * ratio);
    if (this.canvas.width !== width || this.canvas.height !== height) Object.assign(this.canvas, { width, height });
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const field = $("field").getBoundingClientRect();
    this.view = { width: box.width, height: box.height, top: field.top + 28, bottom: field.bottom };
    this.columns = this.scoreNodes.map(node => { const b = node.getBoundingClientRect(); return b.left + b.width / 2; });
    this.towerWidth = clamp(box.width * 0.25, 80, 168);
  }

  heightOf(points) { return points * (this.view.bottom - this.view.top) / this.span; }
  yOf(points) { return this.view.bottom - this.heightOf(points - this.floor); }

  /* Drawing */
  text(words, x, y, size, color, { align = "center", outline = 4, max } = {}) {
    const c = this.context;
    c.font = `900 ${size}px "Pilot Sans", sans-serif`;
    const width = c.measureText(words).width;
    if (max && width > max) c.font = `900 ${size * max / width}px "Pilot Sans", sans-serif`;
    c.textAlign = align;
    c.textBaseline = "middle";
    if (outline) {
      c.lineJoin = "round";
      c.lineWidth = outline;
      c.strokeStyle = INK;
      c.strokeText(words, x, y);
    }
    c.fillStyle = color;
    c.fillText(words, x, y);
  }

  draw() {
    this.measure();
    const c = this.context, { width, height, top, bottom } = this.view;
    c.clearRect(0, 0, width, height);
    c.save();
    c.translate(Math.sin(this.time * 90) * this.shake * 0.5, Math.cos(this.time * 70) * this.shake);
    c.save();
    c.beginPath();
    c.rect(0, top - 24, width, bottom - top + 24);
    c.clip();
    this.drawScale();
    this.each(team => this.drawTower(team));
    this.each(team => { this.drawFallingPlayer(team); this.drawCoins(team); });
    this.drawTarget();
    c.restore();
    c.fillStyle = "#fff";
    c.fillRect(this.columns[0] - this.towerWidth / 2 - 14, bottom, this.columns[1] - this.columns[0] + this.towerWidth + 28, 3);
    c.restore();
    this.drawLead();
    this.drawBits();
  }

  drawScale() {
    const c = this.context;
    const step = this.span > 400 ? 100 : this.span > 120 ? 50 : 10;
    const left = this.columns[0] - this.towerWidth / 2 - 14, right = this.columns[1] + this.towerWidth / 2 + 14;
    c.fillStyle = "rgb(255 255 255/.16)";
    for (let mark = Math.ceil(this.floor / step) * step; mark < this.floor + this.span; mark += step) {
      if (mark > 0) c.fillRect(left, this.yOf(mark), right - left, 2);
    }
  }

  drawBlock(team, block, y, height, shade) {
    const c = this.context, w = this.towerWidth, x = this.columns[team] - w / 2;
    c.fillStyle = PART_COLORS[block.kind] || PAPER[team][shade % 2 ? 1 : 2];
    c.fillRect(x, y, w, Math.max(1, height - 2));
    if (height < 15) return;
    const middle = clamp(y + height / 2, y + 12, y + height - 10);
    const size = clamp(height * 0.42, 11, 20);
    if (block.kind !== "skill") return this.text(block.text, x + w / 2, middle, size * 0.85, INK, { outline: 0, max: w - 16 });
    if (height < 64) {
      this.text(block.text, x + 9, middle, size * 0.8, "#fff", { align: "left", max: w - 52 });
      return this.text(block.number, x + w - 9, middle, size * 0.8, "#fff", { align: "right" });
    }
    this.text(block.text, x + w / 2, y + height / 2 - 15, 17, "#fff", { max: w - 16 });
    this.text(block.number, x + w / 2, y + height / 2 + 14, 30, "#fff");
  }

  drawTower(team) {
    const c = this.context, w = this.towerWidth, x = this.columns[team] - w / 2;
    const { bottom } = this.view, top = this.yOf(this.totals[team]);
    const lost = this.done && this.winner === 1 - team;
    c.globalAlpha = lost ? 0.4 : 1;
    [3, 2].forEach((shade, i) => {
      const shift = i ? 5 : 10;
      c.fillStyle = PAPER[team][shade];
      c.fillRect(x + shift, top + shift, w, Math.max(0, bottom - top));
    });
    let sum = 0;
    this.blocks(team).forEach((block, i) => {
      sum += block.value;
      const y = this.yOf(sum), height = this.heightOf(block.value);
      c.fillStyle = INK;
      c.fillRect(x, y, w, height + 1);
      this.drawBlock(team, block, y, height, i);
    });
    if (this.totals[team] > 1) {
      c.strokeStyle = this.done && this.winner === team ? "#FFD400" : "#fff";
      c.lineWidth = this.done && this.winner === team ? 5 : 3;
      c.strokeRect(x, top, w, bottom - top + 20);
    }
    c.globalAlpha = 1;
  }

  drawFallingPlayer(team) {
    this.playerLands.forEach((time, i) => {
      const p = 1 - (time - this.time) / PACE.drop;
      if (p <= 0 || p >= 1) return;
      const { name, value } = this.teams[team].players[i];
      const height = this.heightOf(value), end = this.yOf(this.totals[team]) - height;
      this.drawBlock(team, { kind: "skill", text: name, number: value }, end - (end + height) * (1 - p * p), height, i);
    });
  }

  // A saved coin drops on the tower. A coin of debt is knocked off it.
  drawCoins(team) {
    const { purse } = this.teams[team];
    const x = this.columns[team], top = this.yOf(this.totals[team]);
    this.coinLands.slice(0, Math.abs(purse)).forEach((time, i) => {
      const spread = Math.sin(i * 2.4) * this.towerWidth * 0.32;
      const age = this.time - time;
      if (purse > 0 && age < 0 && age > -0.4) this.drawCoin(x + spread, top - (top - this.view.top + 40) * (1 - (1 + age / 0.4) ** 2), "#FFD400");
      if (purse < 0 && age > 0 && age < 0.9) this.drawCoin(x + spread * (1 + age * 4), top - 160 * age + 520 * age * age, "#FF7A7A");
    });
  }

  drawCoin(x, y, color) {
    const c = this.context;
    c.beginPath();
    c.arc(x, y, 12, 0, 7);
    c.fillStyle = color;
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = INK;
    c.stroke();
    c.beginPath();
    c.arc(x, y, 5.5, 0, 7);
    c.stroke();
  }

  drawTarget() {
    if (this.time < this.at.lock || this.done) return;
    const c = this.context, y = this.yOf(this.teams[this.leader].final);
    const left = this.columns[0] - this.towerWidth / 2 - 14, right = this.columns[1] + this.towerWidth / 2 + 14;
    c.setLineDash([14, 8]);
    [[9, INK], [4, "#FFD400"]].forEach(([size, color]) => {
      c.beginPath();
      c.moveTo(left, y);
      c.lineTo(right, y);
      c.lineWidth = size;
      c.strokeStyle = color;
      c.stroke();
    });
    c.setLineDash([]);
  }

  drawLead() {
    const lead = Math.round(this.totals[0]) - Math.round(this.totals[1]);
    const settling = this.time >= this.at.wobble && this.time < this.at.lock;
    if (!lead || settling || this.done) return;
    const team = lead > 0 ? 0 : 1, c = this.context;
    const x = this.columns[team], y = Math.max(this.view.top - 12, this.yOf(this.totals[team]) - 20);
    c.save();
    c.translate(x, y);
    c.transform(1, 0, -0.2, 1, 0, 0);
    c.fillStyle = "#fff";
    c.fillRect(-34, -14, 68, 28);
    c.fillStyle = PAPER[team][2];
    c.fillRect(-31, -11, 62, 22);
    c.restore();
    this.text(`+${Math.abs(lead)}`, x, y + 1, 16, "#fff");
  }

  burst(team, colors, count) {
    if (!this.view) return;
    const y = this.yOf(this.totals[team]);
    for (let i = 0; i < count; i++) {
      const away = Math.random() < 0.5 ? -1 : 1;
      this.addBit(this.columns[team] + away * this.towerWidth / 2, y, away * (60 + Math.random() * 220), -60 - Math.random() * 240, colors, 0.7, 1);
    }
  }

  addBit(x, y, speedX, speedY, colors, life, weight) {
    this.bits.push({ x, y, speedX, speedY, life, weight, color: colors[Math.floor(Math.random() * colors.length)], size: 6 + Math.random() * 8, turn: Math.random() * 6, spin: Math.random() * 12 - 6 });
  }

  drawBits() {
    const c = this.context;
    if (this.confetti) {
      this.confetti = false;
      const colors = [...PAPER[this.winner], "#FFD400", "#fff"];
      for (let i = 0; i < 110; i++) this.addBit(Math.random() * this.view.width, -20 - Math.random() * this.view.height * 0.7, Math.random() * 80 - 40, 160 + Math.random() * 160, colors, 4, 0.12);
    }
    this.bits.forEach(bit => {
      c.save();
      c.globalAlpha = clamp(bit.life * 3);
      c.translate(bit.x, bit.y);
      c.rotate(bit.turn);
      c.fillStyle = bit.color;
      c.fillRect(-bit.size / 2, -bit.size / 4, bit.size, bit.size / 2);
      c.restore();
    });
  }
}
