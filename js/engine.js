// Game rules only. No DOM in this file. The page calls tick(now) on every frame and draws `game`.
const POSITIONS = ["PG", "SG", "SF", "PF", "C"];
const START_COINS = 25;
const TIMES = { reel: 3300, turn: 8000, discard: 1700, cpuMin: 700, cpuMax: 1500 };
const SCORE = { coin: 2, debt: 4, fitMax: 0.25, luckLow: 0.97, luckHigh: 1.03 };
const CPU = { avgSpend: 5, ratingToCoin: 0.8 };
const MAX_DISCARDS = 6;
const CPU_TEAM = 1;

const average = list => list.reduce((sum, p) => sum + p.r, 0) / list.length;
const AVERAGE_RATING = Object.fromEntries(POSITIONS.map(pos => [pos, average(PLAYERS[pos])]));

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function fitOf(roster) {
  const count = { shoot: 0, rim: 0, def: 0, create: 0, iso: 0 };
  Object.values(roster).forEach(p => p && p.t.forEach(trait => count[trait]++));
  const cap = value => Math.min(10, value);
  const spacing = [0, 4, 7, 9, 10, 10][count.shoot];
  const defense = cap(count.rim * 4 + count.def * 2);
  const creation = cap(count.create * 3.5 + count.iso * 2);
  const covered = [count.shoot >= 2, count.rim >= 1, count.def >= 1, count.create >= 1, count.iso >= 1];
  const chemistry = covered.filter(Boolean).length * 2;
  const total = spacing + defense + creation + chemistry;
  return { spacing, defense, creation, chemistry, total, multiplier: 1 + SCORE.fitMax * (total / 40) };
}

const skillOf = roster => Object.values(roster).reduce((sum, p) => sum + (p ? p.r : 0), 0);
const coinScore = coins => coins * (coins >= 0 ? SCORE.coin : SCORE.debt);

class Game {
  constructor(names, vsCPU) {
    this.names = names;
    this.vsCPU = vsCPU;
    this.coins = [START_COINS, START_COINS];
    this.rosters = [0, 1].map(() => Object.fromEntries(POSITIONS.map(pos => [pos, null])));
    this.rounds = shuffle([...POSITIONS, ...POSITIONS]);
    this.decks = Object.fromEntries(POSITIONS.map(pos => [pos, shuffle([...PLAYERS[pos]])]));
    this.round = 0;
    this.opener = 0;
    this.discards = 0;
    this.phase = "ready";
  }

  get pos() { return this.rounds[this.round]; }
  get isLastRound() { return this.round === this.rounds.length - 1; }
  get isCpuTurn() { return this.phase === "bid" && this.vsCPU && this.turn === CPU_TEAM; }
  scoreOf(team) { return Math.round(skillOf(this.rosters[team]) * fitOf(this.rosters[team]).multiplier + coinScore(this.coins[team])); }

  // Phases: reel -> bid -> sold (or discard -> reel) -> ... -> over
  spin(now) {
    const deck = this.decks[this.pos];
    if (!deck.length) deck.push(...shuffle([...PLAYERS[this.pos]]));
    this.player = deck.shift();
    this.phase = "reel";
    this.deadline = now + TIMES.reel;
    this.bid = 0;
    this.leader = -1;
    this.turn = this.opener;
    this.passed = [false, false];
    this.sale = null;
  }

  tick(now) {
    if (this.isCpuTurn && now >= this.cpuAt) this.cpuMove(now);
    else if (now < this.deadline) return;
    else if (this.phase === "reel") this.startTurn(this.opener, now);
    else if (this.phase === "bid") this.pass(this.turn, now);
    else if (this.phase === "discard") this.spin(now);
  }

  startTurn(team, now) {
    this.phase = "bid";
    this.turn = team;
    this.deadline = now + TIMES.turn;
    this.cpuAt = now + TIMES.cpuMin + Math.random() * (TIMES.cpuMax - TIMES.cpuMin);
  }

  // Bids can go past the coin balance. Debt costs points at the end.
  raise(team, amount, now) {
    if (this.phase !== "bid" || this.turn !== team) return;
    this.bid += amount;
    this.leader = team;
    const rival = 1 - team;
    if (this.passed[rival]) this.sell(team, this.bid);
    else this.startTurn(rival, now);
  }

  pass(team, now) {
    if (this.phase !== "bid" || this.turn !== team) return;
    this.passed[team] = true;
    const rival = 1 - team;
    if (this.leader >= 0) this.sell(this.leader, this.bid);
    else if (this.passed[rival]) this.discard(now);
    else this.startTurn(rival, now);
  }

  discard(now) {
    this.discards++;
    if (this.discards > MAX_DISCARDS) return this.sell(this.neediest(), 0);
    this.phase = "discard";
    this.deadline = now + TIMES.discard;
  }

  neediest() {
    const [a, b] = this.rosters.map(roster => roster[this.pos]);
    if (!a && !b) return this.opener;
    return a ? 1 : 0;
  }

  // A winner who already holds the position keeps the new player and sells the old one to the rival at cost.
  sell(winner, price) {
    const rival = 1 - winner;
    const old = this.rosters[winner][this.pos];
    this.coins[winner] -= price;
    this.rosters[winner][this.pos] = { ...this.player, cost: price };
    if (old) {
      this.coins[rival] -= old.cost;
      this.coins[winner] += old.cost;
      this.rosters[rival][this.pos] = old;
    }
    this.sale = { winner, price, player: this.player, old };
    this.phase = "sold";
    this.deadline = Infinity;
  }

  next(now) {
    if (this.phase !== "sold") return;
    if (this.isLastRound) { this.phase = "over"; return; }
    this.round++;
    this.discards = 0;
    this.opener = 1 - this.opener;
    this.spin(now);
  }

  shiftClock(ms) {
    this.deadline += ms;
    this.cpuAt += ms;
  }

  results() {
    const teams = [0, 1].map(team => {
      const base = this.scoreOf(team);
      const luck = SCORE.luckLow + Math.random() * (SCORE.luckHigh - SCORE.luckLow);
      return {
        skill: skillOf(this.rosters[team]),
        fit: fitOf(this.rosters[team]).multiplier,
        coins: coinScore(this.coins[team]),
        base,
        luck,
        final: Math.round(base * luck),
      };
    });
    const [a, b] = teams;
    const winner = a.final === b.final ? -1 : a.final > b.final ? 0 : 1;
    return { teams, winner, upset: winner >= 0 && teams[winner].base < teams[1 - winner].base };
  }

  cpuMove(now) {
    const limit = this.cpuLimit();
    const gap = limit - this.bid;
    if (gap > 0) this.raise(CPU_TEAM, gap >= 6 ? 3 : gap >= 3 ? 2 : 1, now);
    else this.pass(CPU_TEAM, now);
  }

  // The most coins the CPU pays for the player on the block. 0 means it does not want the player.
  cpuLimit() {
    const { player, pos } = this;
    const roster = this.rosters[CPU_TEAM];
    const own = roster[pos];
    const coins = this.coins[CPU_TEAM];
    const fitGain = fitOf({ ...roster, [pos]: player }).total - fitOf(roster).total;
    let value;
    if (own) {
      const upgrade = player.r - own.r;
      if (upgrade <= 0 && fitGain <= 2) return 0;
      value = upgrade * CPU.ratingToCoin + Math.max(0, fitGain) * 0.4 + own.cost * 0.5;
    } else {
      const open = POSITIONS.filter(p => !roster[p]).length;
      const pace = Math.max(0.7, Math.min(2, coins / open / CPU.avgSpend));
      value = CPU.avgSpend + (player.r - AVERAGE_RATING[pos]) * CPU.ratingToCoin + Math.min(2, Math.max(0, fitGain) * 0.15);
      value *= pace;
    }
    value += Math.random() * 2 - 1;
    return Math.max(1, Math.min(Math.round(value), coins));
  }
}
