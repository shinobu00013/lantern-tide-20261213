// Loaded after data.js, audio.js and art.js as classic scripts (no modules,
// so index.html also plays straight from file://). Their top-level names
// are shared globals here.
//
// Lantern Tide — fish from a lantern-lit houseboat as dusk melts into
// night. Hold to charge a cast, release to throw, strike when the bobber
// dives, then reel against a living tension meter: hold to gain line,
// ease off when the fish surges or the line will snap. Every catch is
// counted, logged by species, and sold at the market stall to fund better
// rods, bait and lanterns before the evening runs out.


const canvas = document.getElementById("lake");
const ctx = canvas.getContext("2d");
const audio = new LakeAudio();
const params = new URLSearchParams(location.search);
const SHOT = params.get("shot");

// Seeded RNG so screenshot poses (and ?seed= runs) are reproducible.
let seed = Number(params.get("seed") || (SHOT ? 20261213 : Date.now() % 2147483647));
function rand() {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const randRange = (lo, hi) => lo + rand() * (hi - lo);

const S = {
  phase: "title", // title | idle | charging | casting | waiting | bite | reeling | caught
  panel: null, // null | log | shop | help
  paused: false,
  time: 0,
  day: 1,
  evening: 0.08, // 0 first dusk -> 1 deep night
  dayLength: 270, // seconds of evening before lantern upgrades
  coins: 24,
  caughtToday: 0,
  caughtTotal: 0,
  basket: [], // {speciesId, weight}
  soldTodayCount: 0,
  soldTodayValue: 0,
  target: 180,
  log: {}, // speciesId -> {count, best}
  upgrades: { rod: 0, bait: 0, lantern: 0 },
  aimX: 880,
  power: 0,
  powerDir: 1,
  bobber: { x: 880, y: WATER_Y, vx: 0, vy: 0 },
  castFrom: { x: 430, y: 300 },
  castTo: { x: 880, y: WATER_Y },
  castT: 0,
  biteTimer: 0,
  biteWindow: 0,
  approaching: null, // ambient fish swimming to the bobber
  hooked: null, // {species, weight}
  tension: 0,
  strain: 0,
  progress: 0,
  surging: false,
  fightTimer: 0,
  holding: false,
  caughtTimer: 0,
  lastCatch: null,
  message: "",
  messageT: 0,
  banner: "",
  bannerT: 0,
  pendingDayEnd: false,
  fish: [],
  particles: [],
  ripples: [],
  floaters: [],
  clickables: [],
  mouse: { x: 880, y: 360, down: false },
  muted: false,
  reelTickT: 0,
  creakT: 0,
};

for (const sp of SPECIES) S.log[sp.id] = { count: 0, best: 0 };

function upgradeEffect(id) {
  const tier = S.upgrades[id];
  if (tier <= 0) return {};
  return UPGRADES.find((u) => u.id === id).tiers[tier - 1].effect;
}
const rodCast = () => upgradeEffect("rod").cast || 1;
const rodTension = () => upgradeEffect("rod").tension || 1;
const baitBite = () => upgradeEffect("bait").bite || 1;
const baitLuck = () => upgradeEffect("bait").luck || 1;
const lanternGlow = () => upgradeEffect("lantern").glow || 1;
const lanternEvening = () => upgradeEffect("lantern").evening || 1;

function basketValue() {
  return S.basket.reduce((sum, entry) => sum + priceOf(entry), 0);
}
function dayWorth() {
  return S.soldTodayValue + basketValue();
}
function phaseLabel() {
  const e = S.evening;
  if (e < 0.22) return "Dusk";
  if (e < 0.45) return "Golden hour";
  if (e < 0.68) return "Twilight";
  if (e < 0.88) return "Night";
  return "Deep night";
}

function say(message, seconds = 3.2) {
  S.message = message;
  S.messageT = seconds;
}
function banner(message, seconds = 2.6) {
  S.banner = message;
  S.bannerT = seconds;
}

// ---------------------------------------------------------------- fish AI
function speciesWeight(sp) {
  const [lo, hi] = sp.window;
  if (S.evening < lo - 0.08 || S.evening > hi + 0.08) return 0;
  const center = (lo + hi) / 2;
  const closeness = 1 - Math.min(1, Math.abs(S.evening - center) / Math.max(0.2, (hi - lo) / 2 + 0.08));
  const rarityBase = { Common: 10, Uncommon: 5.2, Rare: 2.4, Legendary: 0.8 }[sp.rarity];
  const luck = sp.rarity === "Common" ? 1 : baitLuck();
  return rarityBase * (0.25 + closeness) * luck;
}

function pickSpecies(depthBias = null) {
  let total = 0;
  const weights = SPECIES.map((sp) => {
    let w = speciesWeight(sp);
    if (depthBias !== null) w *= 1.6 - Math.abs(sp.depth - depthBias) * 1.5;
    total += Math.max(0, w);
    return Math.max(0, w);
  });
  if (total <= 0) return SPECIES[0];
  let roll = rand() * total;
  for (let i = 0; i < SPECIES.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return SPECIES[i];
  }
  return SPECIES[0];
}

function spawnSwimmer(anywhere = false) {
  const sp = pickSpecies();
  const dir = rand() < 0.62 ? -1 : 1;
  return {
    species: sp,
    x: anywhere ? randRange(430, 1240) : (dir < 0 ? randRange(1180, 1300) : randRange(400, 520)),
    y: WATER_Y + 34 + sp.depth * 190 + randRange(-16, 16),
    dir,
    speed: randRange(14, 34) * (sp.pattern === "eel" ? 1.25 : 1),
    len: 52 * sp.size * randRange(0.8, 1.25),
    wobble: randRange(0, Math.PI * 2),
  };
}
for (let i = 0; i < 15; i++) S.fish.push(spawnSwimmer(true));

function updateSwimmers(dt) {
  for (const f of S.fish) {
    if (S.approaching === f && (S.phase === "waiting" || S.phase === "bite")) {
      const tx = S.bobber.x, ty = WATER_Y + 30 + f.species.depth * 60;
      const dx = tx - f.x, dy = ty - f.y;
      const dist = Math.hypot(dx, dy) || 1;
      const speed = S.phase === "bite" ? 130 : 74;
      f.x += (dx / dist) * speed * dt;
      f.y += (dy / dist) * speed * dt;
      f.dir = dx >= 0 ? 1 : -1;
      continue;
    }
    f.wobble += dt;
    f.x += f.dir * f.speed * dt;
    f.y += Math.sin(f.wobble * 1.7) * 7 * dt;
    const homeY = WATER_Y + 34 + f.species.depth * 190;
    f.y += (homeY - f.y) * 0.12 * dt;
    if ((f.dir < 0 && f.x < 372) || (f.dir > 0 && f.x > 1320)) {
      Object.assign(f, spawnSwimmer(false));
    }
  }
  // Species drift in and out with the light: occasionally swap a swimmer
  // whose window has closed for one that feeds now.
  if (rand() < dt * 0.22) {
    const stale = S.fish.find((f) => speciesWeight(f.species) === 0 && f !== S.approaching);
    if (stale) Object.assign(stale, spawnSwimmer(true));
  }
}

// ------------------------------------------------------------- particles
function splash(x, y, count = 22, power = 1) {
  for (let i = 0; i < count; i++) {
    S.particles.push({
      x, y,
      vx: randRange(-70, 70) * power,
      vy: randRange(-190, -40) * power,
      life: randRange(0.35, 0.8),
      t: 0,
      r: randRange(1.4, 3.6),
      color: "210,235,255",
    });
  }
  S.ripples.push({ x, y: y + 2, r: 6, t: 0, life: 1.5 });
  S.ripples.push({ x, y: y + 2, r: 2, t: -0.22, life: 1.5 });
}
function sparkle(x, y, count = 16, color = "255,220,150") {
  for (let i = 0; i < count; i++) {
    const ang = rand() * Math.PI * 2;
    const sp = randRange(24, 110);
    S.particles.push({
      x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 34,
      life: randRange(0.5, 1.1), t: 0, r: randRange(1.4, 3), color,
    });
  }
}
function floater(x, y, str, color = "#ffe3a3", size = 20) {
  S.floaters.push({ x, y, str, color, size, t: 0, life: 1.7 });
}
function updateParticles(dt) {
  for (const p of S.particles) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 420 * dt;
  }
  S.particles = S.particles.filter((p) => p.t < p.life);
  for (const r of S.ripples) { r.t += dt; r.r += 46 * dt; }
  S.ripples = S.ripples.filter((r) => r.t < r.life);
  for (const f of S.floaters) { f.t += dt; f.y -= 30 * dt; }
  S.floaters = S.floaters.filter((f) => f.t < f.life);
}

// -------------------------------------------------------------- game flow
function startGame() {
  if (S.phase !== "title") return;
  S.phase = "idle";
  S.panel = null;
  say("Aim with the mouse. Hold mouse or Space to charge your cast, release to throw.", 4.5);
  audio.ensure();
  audio.ui();
}

function beginCharge() {
  if (S.phase !== "idle" || S.panel || S.paused) return;
  S.phase = "charging";
  S.power = 0;
  S.powerDir = 1;
}

function landingX() {
  const reach = (S.aimX - 349) * rodCast();
  return clamp(349 + reach * (0.3 + 0.7 * (S.power / 100)), 500, 1235);
}

function releaseCast() {
  if (S.phase !== "charging") return;
  S.phase = "casting";
  S.castT = 0;
  S.castFrom = { x: 430, y: 292 };
  S.castTo = { x: landingX(), y: WATER_Y };
  S.bobber = { x: S.castFrom.x, y: S.castFrom.y, vx: 0, vy: 0 };
  audio.cast();
}

function scheduleBite() {
  const depthBias = clamp((S.bobber.x - 520) / 700, 0, 1);
  S.biteTimer = randRange(2.4, 5.6) * baitBite() * (1.12 - depthBias * 0.2);
  S.approaching = null;
}

function startBite() {
  S.phase = "bite";
  S.biteWindow = 0.95;
  audio.bite();
  splash(S.bobber.x, WATER_Y, 10, 0.6);
}

function strike() {
  if (S.phase === "waiting") {
    // Struck at shadows: the fish spooks and the wait restarts.
    say("Too soon — you spooked it. Wait for the bobber to dive.", 2.6);
    audio.plip();
    splash(S.bobber.x, WATER_Y, 8, 0.5);
    scheduleBite();
    S.biteTimer += 1.4;
    return;
  }
  if (S.phase !== "bite") return;
  const depthBias = clamp((S.bobber.x - 520) / 700, 0, 1);
  const species = S.approaching ? S.approaching.species : pickSpecies(depthBias);
  const weight = Math.round(randRange(species.weight[0], species.weight[1]) * 10) / 10;
  S.hooked = { species, weight };
  S.phase = "reeling";
  S.tension = 34;
  S.strain = 0;
  S.progress = 14;
  S.surging = false;
  S.fightTimer = randRange(1.1, 2.0);
  audio.hook();
  splash(S.bobber.x, WATER_Y, 30, 1.25);
  banner(`Hooked: ${species.name}!`, 1.6);
}

function missBite() {
  S.phase = "waiting";
  say("It slipped the hook. Keep the bobber in the water…", 2.8);
  audio.plip();
  scheduleBite();
  S.biteTimer += 0.8;
}

function landCatch() {
  const { species, weight } = S.hooked;
  const entry = { speciesId: species.id, weight };
  const value = priceOf(entry);
  S.basket.push(entry);
  S.caughtToday += 1;
  S.caughtTotal += 1;
  const record = S.log[species.id];
  const isRecord = weight > record.best;
  record.count += 1;
  record.best = Math.max(record.best, weight);
  S.lastCatch = { species, weight, value, isRecord };
  S.phase = "caught";
  S.caughtTimer = 3.0;
  S.hooked = null;
  S.approaching = null;
  audio.caught(species.rarity === "Rare" || species.rarity === "Legendary");
  audio.splash(true);
  splash(428, WATER_Y, 34, 1.3);
  sparkle(428, WATER_Y - 66, species.rarity === "Common" ? 14 : 30);
  floater(428, WATER_Y - 128, `+${value} coins`, "#ffd166", 23);
  banner(`Caught ${species.name} — ${weight.toFixed(1)} kg · ${value} coins`, 3.0);
  if (isRecord && record.count > 1) say(`New personal best ${species.name}!`, 3);
}

function snapLine() {
  S.phase = "idle";
  S.hooked = null;
  S.approaching = null;
  S.tension = 0;
  audio.snap();
  banner("The line snapped!", 2.2);
  say("Ease off when it surges — a singing line is about to break.", 3.4);
}

function endDay() {
  const worth = dayWorth();
  const met = S.soldTodayValue >= S.target;
  audio.dayEnd();
  banner(met ? `Target met! Day ${S.day} was worth ${worth} coins.` : `Day ${S.day} ends — worth ${worth} coins.`, 4);
  S.day += 1;
  S.evening = 0.04;
  S.caughtToday = 0;
  S.soldTodayCount = 0;
  S.soldTodayValue = 0;
  S.target = Math.round(S.target * 1.35 + 40);
  S.pendingDayEnd = false;
  say(`A new dusk. Sell ${S.target} coins of fish before deep night.`, 4);
}

function sellAll() {
  if (S.basket.length === 0) {
    say("The basket is empty — catch something first.", 2.4);
    audio.denied();
    return;
  }
  const value = basketValue();
  const count = S.basket.length;
  S.coins += value;
  S.soldTodayValue += value;
  S.soldTodayCount += count;
  S.basket = [];
  audio.coin();
  floater(640, 210, `Sold ${count} fish for ${value} coins`, "#ffd166", 24);
  say(`Sold ${count} fish for ${value} coins. The stall keeper nods approvingly.`, 3);
}

function buyUpgrade(id) {
  const ladder = UPGRADES.find((u) => u.id === id);
  const tier = S.upgrades[id];
  if (tier >= ladder.tiers.length) { say(`${ladder.name} is already the finest there is.`, 2.4); return; }
  const next = ladder.tiers[tier];
  if (S.coins < next.cost) {
    say(`Need ${next.cost} coins for the ${next.name} — you have ${S.coins}.`, 2.8);
    audio.denied();
    return;
  }
  S.coins -= next.cost;
  S.upgrades[id] += 1;
  audio.buy();
  sparkle(640, 300, 24);
  say(`${next.name} bought. ${ladder.blurb}`, 3.4);
}

function restartRun() {
  S.day = 1;
  S.evening = 0.08;
  S.coins = 24;
  S.caughtToday = 0;
  S.caughtTotal = 0;
  S.basket = [];
  S.soldTodayCount = 0;
  S.soldTodayValue = 0;
  S.target = 180;
  S.upgrades = { rod: 0, bait: 0, lantern: 0 };
  for (const sp of SPECIES) S.log[sp.id] = { count: 0, best: 0 };
  S.phase = "idle";
  S.panel = null;
  S.hooked = null;
  banner("A fresh evening on Lantern Tide", 2.6);
}

// ---------------------------------------------------------------- update
function update(dt) {
  S.time += dt;
  if (S.messageT > 0) S.messageT -= dt;
  if (S.bannerT > 0) S.bannerT -= dt;
  updateParticles(dt);
  audio.ambient(dt, S.evening);
  if (S.paused || S.phase === "title" || SHOT) {
    updateSwimmers(SHOT ? dt * 0.35 : dt * 0.4);
    return;
  }

  // The evening always moves, even while you browse the log or shop —
  // but more slowly, so reading never ruins a day.
  const eveningRate = (S.panel ? 0.35 : 1) / (S.dayLength * lanternEvening());
  S.evening += dt * eveningRate;
  if (S.evening >= 1) {
    S.evening = 1;
    if (S.phase === "reeling" || S.phase === "bite") S.pendingDayEnd = true;
    else endDay();
  }

  updateSwimmers(dt);
  if (S.panel) return;

  if (S.phase === "charging") {
    S.power += S.powerDir * 88 * dt;
    if (S.power >= 100) { S.power = 100; S.powerDir = -1; }
    if (S.power <= 0) { S.power = 0; S.powerDir = 1; }
  } else if (S.phase === "casting") {
    S.castT += dt / 0.78;
    const t = Math.min(1, S.castT);
    S.bobber.x = lerp(S.castFrom.x, S.castTo.x, t);
    S.bobber.y = lerp(S.castFrom.y, S.castTo.y, t) - Math.sin(t * Math.PI) * 150;
    if (S.castT >= 1) {
      S.phase = "waiting";
      S.bobber.y = WATER_Y;
      audio.splash(false);
      splash(S.bobber.x, WATER_Y, 18, 0.85);
      scheduleBite();
      say("Bobber down. Watch it — strike the moment it dives.", 2.8);
    }
  } else if (S.phase === "waiting") {
    S.biteTimer -= dt;
    if (S.biteTimer < 1.25 && !S.approaching) {
      const depthBias = clamp((S.bobber.x - 520) / 700, 0, 1);
      const wanted = pickSpecies(depthBias);
      let best = null, bestScore = Infinity;
      for (const f of S.fish) {
        const score = Math.abs(f.x - S.bobber.x) + (f.species === wanted ? -260 : 0);
        if (score < bestScore) { bestScore = score; best = f; }
      }
      if (best) { best.species = wanted; S.approaching = best; }
    }
    if (S.biteTimer <= 0) startBite();
  } else if (S.phase === "bite") {
    S.biteWindow -= dt;
    if (S.biteWindow <= 0) missBite();
  } else if (S.phase === "reeling" && S.hooked) {
    const fight = S.hooked.species.fight;
    S.fightTimer -= dt;
    if (S.fightTimer <= 0) {
      S.surging = !S.surging;
      S.fightTimer = S.surging ? randRange(0.75, 1.35) : randRange(1.15, 2.3) / (0.7 + fight * 0.5);
      if (S.surging) { audio.strain(); splash(fishOnLineX(), WATER_Y, 16, 1); }
    }
    if (S.holding) {
      const gain = (15.5 - fight * 4.6) * (S.surging ? 0.42 : 1);
      S.progress += gain * dt;
      S.tension += (24 + fight * 21) * (S.surging ? 2.15 : 1) * rodTension() * dt;
      S.reelTickT -= dt;
      if (S.reelTickT <= 0) { S.reelTickT = 0.09; audio.reelTick(); }
    } else {
      S.tension -= 40 * dt;
      S.progress -= (2.2 + fight * 2.4) * (S.surging ? 1.7 : 1) * dt;
    }
    S.tension = clamp(S.tension, 0, 100);
    S.progress = clamp(S.progress, 0, 100);
    if (S.tension >= 99.5) {
      S.strain += dt;
      S.creakT -= dt;
      if (S.creakT <= 0) { S.creakT = 0.22; audio.strain(); }
      if (S.strain > 0.55) { snapLine(); return; }
    } else {
      S.strain = Math.max(0, S.strain - dt * 1.6);
    }
    if (rand() < dt * (S.surging ? 7 : 2.4)) splash(fishOnLineX(), WATER_Y, 7, 0.8);
    if (S.progress >= 100) landCatch();
  } else if (S.phase === "caught") {
    S.caughtTimer -= dt;
    if (S.caughtTimer <= 0) {
      S.phase = "idle";
      if (S.pendingDayEnd) endDay();
    }
  }
  if (S.pendingDayEnd && S.phase === "idle") endDay();
}

function fishOnLineX() {
  // The hooked fish is drawn in from the bobber toward the boat.
  return lerp(S.bobber.x, 452, clamp(S.progress / 100, 0, 1));
}

// ---------------------------------------------------------------- render
function rodTip(hand) {
  // Rod angle follows the action; the tip bends under tension.
  let ang = -0.62;
  if (S.phase === "charging") ang = -0.62 - (S.power / 100) * 0.55;
  else if (S.phase === "casting") ang = lerp(-1.15, -0.28, Math.min(1, S.castT));
  else if (S.phase === "waiting" || S.phase === "bite") ang = -0.42;
  else if (S.phase === "reeling") ang = -0.55 - (S.tension / 100) * 0.3;
  else if (S.phase === "caught") ang = -0.85;
  const len = 196;
  const bend = S.phase === "reeling" ? (S.tension / 100) * 46 : S.phase === "charging" ? S.power * 0.22 : 7;
  const tip = {
    x: hand.x + Math.cos(ang) * len,
    y: hand.y + Math.sin(ang) * len + bend * 0.55,
  };
  const mid = {
    x: hand.x + Math.cos(ang) * len * 0.55,
    y: hand.y + Math.sin(ang) * len * 0.55 + bend * 0.18,
  };
  return { tip, mid, ang };
}

function drawRodAndLine(hand) {
  const { tip, mid } = rodTip(hand);
  // Rod: cork grip, then a tapered blank through the bend.
  ctx.strokeStyle = "#8a5a34";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(hand.x - 26, hand.y + 17);
  ctx.lineTo(hand.x + 8, hand.y - 4);
  ctx.stroke();
  const blank = ctx.createLinearGradient(hand.x, hand.y, tip.x, tip.y);
  blank.addColorStop(0, "#5d4230");
  blank.addColorStop(1, "#a8741f");
  ctx.strokeStyle = blank;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(hand.x, hand.y);
  ctx.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(mid.x, mid.y);
  ctx.quadraticCurveTo((mid.x + tip.x) / 2, (mid.y + tip.y) / 2 + 3, tip.x, tip.y);
  ctx.stroke();
  // Reel spool.
  ctx.beginPath(); ctx.arc(hand.x + 2, hand.y + 9, 8, 0, Math.PI * 2);
  ctx.fillStyle = "#c9a86a"; ctx.fill();
  ctx.strokeStyle = "#6e521f"; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(hand.x + 2, hand.y + 9, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = "#3a2c14"; ctx.fill();

  const showLine = ["casting", "waiting", "bite", "reeling"].includes(S.phase);
  if (showLine) {
    const end = S.phase === "reeling"
      ? { x: fishOnLineX(), y: WATER_Y + 6 }
      : { x: S.bobber.x, y: S.bobber.y + (S.phase === "bite" ? 13 : 0) };
    const sag = S.phase === "reeling" ? 8 + (100 - S.tension) * 0.22 : 42;
    ctx.strokeStyle = S.phase === "reeling" && S.tension > 82
      ? "rgba(255,120,90,0.95)"
      : "rgba(245,240,220,0.88)";
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + end.x) / 2, Math.max(tip.y, end.y) + sag * 0.4, end.x, end.y);
    ctx.stroke();
  }
  return tip;
}

function drawBobber() {
  if (!["casting", "waiting", "bite"].includes(S.phase)) return;
  const dip = S.phase === "bite" ? 13 : Math.sin(S.time * 2.3) * 2.2;
  const x = S.bobber.x, y = S.bobber.y + dip;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(S.time * 1.9) * 0.16);
  ctx.beginPath(); ctx.arc(0, 0, 9, Math.PI, Math.PI * 2);
  ctx.fillStyle = "#e23b2e"; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI);
  ctx.fillStyle = "#fff6e8"; ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "#3a2c14"; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(0, -19); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -21, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = "#ffd166"; ctx.fill();
  ctx.restore();
  if (S.phase === "bite") {
    const pulse = 1 + Math.sin(S.time * 16) * 0.16;
    ctx.save();
    ctx.translate(x, y - 58);
    ctx.scale(pulse, pulse);
    ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fillStyle = "#e23b2e"; ctx.fill();
    ctx.strokeStyle = "#ffe3a3"; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, "!", 0, 1, { size: 30, color: "#ffffff", align: "center", weight: "bold" });
    ctx.restore();
    text(ctx, "STRIKE!", x, y - 92, { size: 21, color: "#ffd166", align: "center", weight: "bold" });
  }
}

function drawAimAndPower(hand) {
  if (S.phase !== "idle" && S.phase !== "charging") return;
  const lx = landingX();
  // Landing ring on the water.
  const pulse = 1 + Math.sin(S.time * 3.4) * 0.08;
  ctx.save();
  ctx.strokeStyle = "rgba(255,211,130,0.9)";
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.ellipse(lx, WATER_Y + 4, 34 * pulse, 9 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.ellipse(lx, WATER_Y + 4, 5, 2.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,211,130,0.9)";
  ctx.fill();
  ctx.restore();
  const depthWord = lx < 700 ? "shallow water" : lx < 950 ? "mid water" : "deep water";
  text(ctx, depthWord, lx, WATER_Y + 30, { size: 14, color: "rgba(255,227,170,0.92)", align: "center", weight: "bold" });

  if (S.phase === "charging") {
    // Dotted trajectory preview.
    ctx.fillStyle = "rgba(255,240,210,0.75)";
    for (let i = 1; i < 14; i++) {
      const t = i / 14;
      const x = lerp(430, lx, t);
      const y = lerp(292, WATER_Y, t) - Math.sin(t * Math.PI) * 150;
      ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    // Power meter beside the fisher.
    panel(ctx, 392, 196, 208, 58, { r: 12 });
    text(ctx, "CAST POWER", 496, 214, { size: 13, color: "#ffd9a0", align: "center", weight: "bold" });
    meter(ctx, 408, 228, 176, 14, S.power / 100, { from: "#ffd166", to: "#ff7847" });
  }
}

function drawUnderwater() {
  // Weed beds and rocks along the lake floor.
  ctx.fillStyle = "rgba(6,18,30,0.55)";
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, H - 26 - Math.sin(x / 130) * 12 - ((x * 7) % 13));
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 26; i++) {
    const wx = 400 + ((i * 173) % 860);
    const wh = 44 + ((i * 37) % 58);
    const sway = Math.sin(S.time * 0.9 + i * 1.6) * 7;
    ctx.strokeStyle = `rgba(38,110,84,${0.5 + (i % 3) * 0.14})`;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(wx, H - 18);
    ctx.quadraticCurveTo(wx + sway * 0.4, H - 18 - wh * 0.6, wx + sway, H - 18 - wh);
    ctx.stroke();
  }
  // Plankton sparkles drifting in the lantern light.
  for (let i = 0; i < 42; i++) {
    const px = (i * 211 + Math.sin(S.time * 0.4 + i) * 18 + W) % W;
    const py = WATER_Y + 22 + ((i * 67) % 220) + Math.cos(S.time * 0.5 + i * 2) * 6;
    ctx.fillStyle = `rgba(200,230,255,${0.1 + (i % 5) * 0.05})`;
    ctx.beginPath(); ctx.arc(px, py, 1.5, 0, Math.PI * 2); ctx.fill();
  }
  // Ambient swimmers, dimmer with depth, brighter near the lanterns.
  const sorted = [...S.fish].sort((a, b) => a.y - b.y);
  for (const f of sorted) {
    if (S.phase === "reeling" && S.approaching === f) continue;
    const depthFrac = clamp((f.y - WATER_Y) / 240, 0, 1);
    const nearLantern = clamp(1 - Math.abs(f.x - 260) / 620, 0, 1);
    const alpha = clamp(0.96 - depthFrac * 0.34 + nearLantern * 0.18 * lanternGlow(), 0.4, 1);
    drawFish(ctx, f.x, f.y, f.len, f.dir, f.species, S.time + f.wobble, { alpha });
  }
}

function drawHookedFish() {
  if (S.phase === "reeling" && S.hooked) {
    const x = fishOnLineX();
    const thrash = S.surging ? 1 : 0.45;
    const y = WATER_Y + 16 + Math.sin(S.time * 9) * 7 * thrash;
    const len = 74 * S.hooked.species.size + S.hooked.weight * 7;
    drawFish(ctx, x, y, len, -1, S.hooked.species, S.time, { struggle: thrash });
    // Spray around the fight.
    ctx.strokeStyle = "rgba(220,240,255,0.75)";
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(x, WATER_Y + 5, 30 + i * 17 + Math.sin(S.time * 7 + i) * 5, 7 + i * 3.4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (S.phase === "caught" && S.lastCatch) {
    // The prize held up beside the boat, still dripping.
    const sp = S.lastCatch.species;
    const len = 84 * sp.size + S.lastCatch.weight * 8;
    const lift = Math.sin(clamp((3 - S.caughtTimer) / 0.5, 0, 1) * Math.PI * 0.5);
    const x = 428, y = lerp(WATER_Y - 6, WATER_Y - 78, lift) + Math.sin(S.time * 6) * 3;
    const glow = ctx.createRadialGradient(x, y, 6, x, y, 110);
    glow.addColorStop(0, "rgba(255,220,150,0.5)");
    glow.addColorStop(1, "rgba(255,220,150,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - 115, y - 115, 230, 230);
    drawFish(ctx, x, y, len, 1, sp, S.time, { struggle: 0.8 });
    text(ctx, `${sp.name} · ${S.lastCatch.weight.toFixed(1)} kg`, x, y - len * 0.34 - 22,
      { size: 19, color: RARITY_COLOR[sp.rarity], align: "center", weight: "bold" });
  }
}

function drawParticles() {
  for (const r of S.ripples) {
    if (r.t < 0) continue;
    const a = 0.5 * (1 - r.t / r.life);
    ctx.strokeStyle = `rgba(220,240,255,${a.toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r, r.r * 0.26, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const p of S.particles) {
    const a = 1 - p.t / p.life;
    ctx.fillStyle = `rgba(${p.color},${(a * 0.95).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  for (const f of S.floaters) {
    const a = clamp(1 - f.t / f.life, 0, 1);
    text(ctx, f.str, f.x, f.y, { size: f.size, color: f.color, align: "center", weight: "bold", alpha: a });
  }
}

function button(x, y, w, h, label, action, { active = false, size = 15 } = {}) {
  const hover = S.mouse.x >= x && S.mouse.x <= x + w && S.mouse.y >= y && S.mouse.y <= y + h;
  roundRect(ctx, x, y, w, h, 9);
  ctx.fillStyle = active ? "rgba(255,179,92,0.92)" : hover ? "rgba(70,92,140,0.95)" : "rgba(24,36,66,0.92)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,211,150,0.65)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, {
    size, align: "center", weight: "bold",
    color: active ? "#2a1c08" : "#ffe9c4",
  });
  S.clickables.push({ x, y, w, h, action });
}

function drawHud() {
  // Top bar.
  panel(ctx, 14, 12, W - 28, 62, { r: 14, fill: "rgba(8,13,30,0.82)" });
  text(ctx, "LANTERN TIDE", 32, 33, { size: 21, color: "#ffd98f", weight: "bold" });
  text(ctx, `Day ${S.day} · ${phaseLabel()}`, 32, 57, { size: 13.5, color: "#b9c8e8" });
  // Evening meter.
  text(ctx, "EVENING", 196, 26, { size: 11, color: "#93a7cf", weight: "bold" });
  meter(ctx, 196, 36, 168, 12, S.evening, { from: "#ffb35c", to: "#7a6cff" });
  text(ctx, S.evening < 0.5 ? "dusk" : S.evening < 0.85 ? "night" : "deep night", 196, 60, { size: 12, color: "#b9c8e8" });

  const stats = [
    [`CAUGHT ${S.caughtToday}`, `today · ${S.caughtTotal} all time`],
    [`COINS ${S.coins}`, `basket worth ${basketValue()}`],
    [`DAY'S WORTH ${dayWorth()}`, `target: sell ${S.target}`],
  ];
  stats.forEach(([big, small], i) => {
    const x = 392 + i * 196;
    text(ctx, big, x, 33, { size: 18, color: i === 2 ? "#ffd166" : "#f6e7c8", weight: "bold" });
    text(ctx, small, x, 57, { size: 12.5, color: "#b9c8e8" });
  });
  // Target progress tick.
  meter(ctx, 784, 64, 168, 6, clamp(S.soldTodayValue / S.target, 0, 1), { from: "#8fe3b0", to: "#ffd166" });

  button(972, 24, 82, 38, "Log [L]", () => togglePanel("log"), { active: S.panel === "log" });
  button(1062, 24, 92, 38, "Shop [B]", () => togglePanel("shop"), { active: S.panel === "shop" });
  button(1162, 24, 44, 38, S.paused ? "▶" : "❚❚", () => { S.paused = !S.paused; }, { size: 14 });
  button(1212, 24, 44, 38, S.muted ? "Muted" : "Sound", () => toggleMute(), { size: 12 });

  // Bottom hint bar.
  panel(ctx, 14, H - 48, W - 28, 36, { r: 11, fill: "rgba(8,13,30,0.78)" });
  const hint = S.panel
    ? "Click a button, or press L / B / Esc to close. The evening drifts on, slowly."
    : S.phase === "idle"
      ? "Aim: mouse or ← →   ·   Hold mouse / Space: charge cast, release to throw   ·   L log · B shop · P pause · M mute · H help"
      : S.phase === "charging"
        ? "Release to cast — fuller power lands nearer your aim ring. Farther water hides deeper fish."
        : S.phase === "waiting"
          ? "Watch the bobber… strike (click / Space) the instant it dives. Too early spooks the fish."
          : S.phase === "bite"
            ? "STRIKE NOW — click or press Space!"
            : S.phase === "reeling"
              ? S.surging
                ? "IT'S SURGING — release to ease the tension, or the line snaps!"
                : "Hold mouse / Space to reel. Ease off when it surges; keep tension out of the red."
              : "Space / click: continue · L logbook · B market stall";
  text(ctx, hint, W / 2, H - 30, { size: 15.5, color: "#e8ddc2", align: "center" });

  if (S.messageT > 0 && S.message && !S.panel) {
    const w = Math.min(860, 34 + S.message.length * 8.6);
    panel(ctx, (W - w) / 2, 88, w, 40, { r: 12, fill: "rgba(10,16,34,0.85)" });
    text(ctx, S.message, W / 2, 108, { size: 16.5, color: "#ffe9c4", align: "center" });
  }
  if (S.bannerT > 0 && S.banner && !S.panel) {
    const a = clamp(S.bannerT / 0.5, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    const w = Math.min(920, 60 + S.banner.length * 13.5);
    panel(ctx, (W - w) / 2, 140, w, 54, { r: 14, fill: "rgba(38,24,10,0.88)", stroke: "rgba(255,209,102,0.8)" });
    text(ctx, S.banner, W / 2, 167, { size: 24, color: "#ffd98f", align: "center", weight: "bold" });
    ctx.restore();
  }
  if (S.paused) {
    ctx.fillStyle = "rgba(4,6,16,0.55)";
    ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 190, H / 2 - 74, 380, 148, { r: 18 });
    text(ctx, "Paused", W / 2, H / 2 - 34, { size: 34, color: "#ffd98f", align: "center", weight: "bold" });
    text(ctx, "The lanterns wait with you.", W / 2, H / 2 + 2, { size: 16, color: "#b9c8e8", align: "center" });
    button(W / 2 - 80, H / 2 + 22, 160, 40, "Resume [P]", () => { S.paused = false; });
  }
}

function drawReelMeters() {
  if (S.phase !== "reeling" || !S.hooked) return;
  const x = 440, y = 556, w = 400;
  panel(ctx, x - 18, y - 44, w + 36, 104, { r: 14, fill: "rgba(8,13,30,0.88)" });
  text(ctx, `${S.hooked.species.name} · ${S.hooked.weight.toFixed(1)} kg`, x + w / 2, y - 26,
    { size: 17, color: RARITY_COLOR[S.hooked.species.rarity], align: "center", weight: "bold" });
  text(ctx, "LINE IN", x, y + 2, { size: 12, color: "#93a7cf", weight: "bold" });
  meter(ctx, x + 64, y - 5, w - 64, 13, S.progress / 100, { from: "#8fe3b0", to: "#3fae8a" });
  text(ctx, "TENSION", x, y + 30, { size: 12, color: S.tension > 82 ? "#ff9a7a" : "#93a7cf", weight: "bold" });
  meter(ctx, x + 64, y + 23, w - 64, 13, S.tension / 100, {
    from: "#ffd166", to: "#e23b2e",
    back: S.tension > 82 ? "rgba(226,59,46,0.3)" : "rgba(255,255,255,0.14)",
  });
  // Danger zone marker.
  const dangerX = x + 64 + (w - 64) * 0.82;
  ctx.strokeStyle = "rgba(255,120,90,0.9)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(dangerX, y + 20); ctx.lineTo(dangerX, y + 39); ctx.stroke();
  if (S.surging) {
    text(ctx, "SURGING — EASE OFF!", x + w / 2, y + 52, { size: 15, color: "#ff9a7a", align: "center", weight: "bold" });
  } else if (S.tension > 82) {
    text(ctx, "The line is singing…", x + w / 2, y + 52, { size: 15, color: "#ffb35c", align: "center", weight: "bold" });
  }
}

function togglePanel(name) {
  S.panel = S.panel === name ? null : name;
  audio.ui();
}
function toggleMute() {
  S.muted = !S.muted;
  audio.setMuted(S.muted);
  say(S.muted ? "Sound off. Just the water now." : "Sound on.", 1.8);
}

function drawLogPanel() {
  const x = 240, y = 96, w = 800, h = 528;
  panel(ctx, x, y, w, h, { r: 18 });
  text(ctx, "Catch Logbook", x + 34, y + 40, { size: 29, color: "#ffd98f", weight: "bold" });
  text(ctx, `Caught today: ${S.caughtToday}   ·   All time: ${S.caughtTotal}   ·   Day's worth: ${dayWorth()} coins (sold ${S.soldTodayValue} + basket ${basketValue()})`,
    x + 34, y + 72, { size: 15.5, color: "#b9c8e8" });
  const discovered = SPECIES.filter((sp) => S.log[sp.id].count > 0).length;
  text(ctx, `Species found: ${discovered} / ${SPECIES.length}`, x + w - 34, y + 40,
    { size: 16, color: "#8fe3b0", align: "right", weight: "bold" });
  ctx.strokeStyle = "rgba(255,211,150,0.35)";
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x + 30, y + 90); ctx.lineTo(x + w - 30, y + 90); ctx.stroke();

  SPECIES.forEach((sp, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const cx = x + 34 + col * 386, cy = y + 122 + row * 76;
    const rec = S.log[sp.id];
    const known = rec.count > 0;
    roundRect(ctx, cx - 8, cy - 30, 372, 66, 11);
    ctx.fillStyle = known ? "rgba(255,255,255,0.055)" : "rgba(255,255,255,0.025)";
    ctx.fill();
    drawFish(ctx, cx + 44, cy + 2, 76 * sp.size, 1, sp, S.time, { alpha: known ? 1 : 0.5, silhouette: !known });
    text(ctx, known ? sp.name : "Unknown species", cx + 104, cy - 12,
      { size: 17.5, color: known ? RARITY_COLOR[sp.rarity] : "#7d8db0", weight: "bold" });
    const windowWord = sp.window[1] <= 0.55 ? "dusk feeder" : sp.window[0] >= 0.45 ? "night feeder" : "all evening";
    const depthWord = sp.depth < 0.35 ? "shallow" : sp.depth < 0.68 ? "mid water" : "deep";
    text(ctx, `${sp.rarity} · ${windowWord} · ${depthWord}`, cx + 104, cy + 9, { size: 13, color: "#93a7cf" });
    text(ctx, known ? `caught ×${rec.count} · best ${rec.best.toFixed(1)} kg` : "not yet caught — keep casting",
      cx + 104, cy + 27, { size: 13.5, color: known ? "#e8ddc2" : "#64769c" });
  });
  button(x + w - 150, y + h - 56, 116, 40, "Close [L]", () => togglePanel("log"));
}

function drawShopPanel() {
  const x = 190, y = 92, w = 900, h = 536;
  panel(ctx, x, y, w, h, { r: 18 });
  // Stall awning stripes.
  ctx.save();
  roundRect(ctx, x, y, w, 64, 18);
  ctx.clip();
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = i % 2 ? "#7e2f26" : "#b8a888";
    ctx.fillRect(x + i * (w / 18), y, w / 18, 64);
  }
  ctx.fillStyle = "rgba(10,10,24,0.55)";
  ctx.fillRect(x, y, w, 64);
  ctx.restore();
  text(ctx, "Market Stall — sell the day's catch", x + 34, y + 33, { size: 26, color: "#fff3da", weight: "bold" });
  text(ctx, `Coins: ${S.coins}`, x + w - 34, y + 33, { size: 20, color: "#ffd166", align: "right", weight: "bold" });

  // Basket summary: the day's worth, itemized.
  text(ctx, `Basket: ${S.basket.length} fish worth ${basketValue()} coins`, x + 34, y + 92,
    { size: 18, color: "#f6e7c8", weight: "bold" });
  text(ctx, `Day's worth so far: ${dayWorth()} coins  (sold ${S.soldTodayCount} fish for ${S.soldTodayValue} + basket ${basketValue()})  ·  Target: sell ${S.target}`,
    x + 34, y + 118, { size: 15, color: "#b9c8e8" });
  if (S.basket.length === 0) {
    text(ctx, "The basket is empty. The stall keeper polishes a scale and waits.", x + 34, y + 148,
      { size: 15, color: "#93a7cf" });
  } else {
    const bySpecies = new Map();
    for (const entry of S.basket) {
      const row = bySpecies.get(entry.speciesId) || { count: 0, value: 0, weight: 0 };
      row.count += 1; row.value += priceOf(entry); row.weight += entry.weight;
      bySpecies.set(entry.speciesId, row);
    }
    let line = 0;
    for (const [id, row] of [...bySpecies.entries()].slice(0, 4)) {
      const sp = speciesById(id);
      drawFish(ctx, x + 62, y + 150 + line * 34, 58 * sp.size, 1, sp, S.time, {});
      text(ctx, `${sp.name} ×${row.count} · ${row.weight.toFixed(1)} kg`, x + 116, y + 150 + line * 34,
        { size: 15.5, color: RARITY_COLOR[sp.rarity] });
      text(ctx, `${row.value} coins`, x + 430, y + 150 + line * 34, { size: 15.5, color: "#ffd166", align: "right" });
      line += 1;
    }
    if (bySpecies.size > 4) {
      text(ctx, `…and ${bySpecies.size - 4} more species in the basket`, x + 116, y + 150 + line * 34,
        { size: 14, color: "#93a7cf" });
    }
  }
  button(x + 560, y + 132, 306, 46, S.basket.length ? `Sell all for ${basketValue()} coins` : "Sell all (basket empty)",
    () => sellAll(), { size: 17 });
  const toTarget = Math.max(0, S.target - S.soldTodayValue);
  text(ctx, toTarget > 0 ? `Sell ${toTarget} more coins to meet today's target` : "Today's target is met — fine fishing!",
    x + 560, y + 202, { size: 15, color: toTarget > 0 ? "#b9c8e8" : "#8fe3b0", weight: "bold" });
  meter(ctx, x + 560, y + 216, 306, 12, clamp(S.soldTodayValue / S.target, 0, 1), { from: "#8fe3b0", to: "#ffd166" });
  text(ctx, "Keeper's tip: deep casts after dark find the heavy,", x + 560, y + 252, { size: 14, color: "#93a7cf" });
  text(ctx, "valuable fish — but they surge hardest on the line.", x + 560, y + 272, { size: 14, color: "#93a7cf" });

  ctx.strokeStyle = "rgba(255,211,150,0.35)";
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x + 30, y + 300); ctx.lineTo(x + w - 30, y + 300); ctx.stroke();
  text(ctx, "Upgrades for tomorrow's evening", x + 34, y + 326, { size: 18, color: "#ffd98f", weight: "bold" });

  UPGRADES.forEach((ladder, i) => {
    const cx = x + 34 + i * 290, cy = y + 352, cw = 272, ch = 122;
    roundRect(ctx, cx, cy, cw, ch, 13);
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,211,150,0.3)";
    ctx.stroke();
    const tier = S.upgrades[ladder.id];
    text(ctx, ladder.name, cx + 16, cy + 24, { size: 18, color: "#f6e7c8", weight: "bold" });
    // Tier pips.
    for (let p = 0; p < 3; p++) {
      ctx.beginPath();
      ctx.arc(cx + cw - 62 + p * 22, cy + 24, 7, 0, Math.PI * 2);
      ctx.fillStyle = p < tier ? "#ffd166" : "rgba(255,255,255,0.16)";
      ctx.fill();
    }
    text(ctx, tier === 0 ? "Not yet bought" : `Owned: ${ladder.tiers[tier - 1].name}`, cx + 16, cy + 48,
      { size: 13.5, color: "#8fe3b0" });
    text(ctx, ladder.blurb, cx + 16, cy + 68, { size: 13, color: "#93a7cf" });
    if (tier < ladder.tiers.length) {
      const next = ladder.tiers[tier];
      button(cx + 16, cy + 80, cw - 32, 34,
        `Buy ${next.name} — ${next.cost} coins`, () => buyUpgrade(ladder.id), { size: 14.5 });
    } else {
      text(ctx, "Finest on the lake.", cx + cw / 2, cy + 97, { size: 14.5, color: "#ffd166", align: "center", weight: "bold" });
    }
  });
  button(x + w - 150, y + h - 56, 116, 40, "Close [B]", () => togglePanel("shop"));
}

function drawHelpPanel() {
  const x = 300, y = 108, w = 680, h = 504;
  panel(ctx, x, y, w, h, { r: 18 });
  text(ctx, "How to fish Lantern Tide", x + w / 2, y + 42, { size: 27, color: "#ffd98f", align: "center", weight: "bold" });
  const lines = [
    ["Aim", "Move the mouse (or ← →) to place the landing ring."],
    ["", "Shallow water: small dusk fish. Deep water: heavy night fish."],
    ["Cast", "Hold mouse / Space to charge power, release to throw."],
    ["Strike", "When the bobber dives and “!” appears, click / Space fast."],
    ["Reel", "Hold to gain line. Release when the fish surges —"],
    ["", "tension in the red for long means a snapped line."],
    ["Evening", "Dusk melts into deep night; species change with the light."],
    ["", "Sell the basket at the stall (B) before the day ends."],
    ["Log", "L opens the logbook: every species, count and best weight."],
    ["Keys", "P pause · M mute · R restart the run · H this help."],
  ];
  lines.forEach(([head, body], i) => {
    const ly = y + 92 + i * 34;
    if (head) text(ctx, head, x + 56, ly, { size: 17, color: "#ffd166", weight: "bold" });
    text(ctx, body, x + 150, ly, { size: 16.5, color: "#e8ddc2" });
  });
  text(ctx, "Meet the coin target each day, and the next dusk asks a little more.",
    x + w / 2, y + h - 74, { size: 15.5, color: "#b9c8e8", align: "center" });
  button(x + w / 2 - 90, y + h - 56, 180, 40, "Back to the lake", () => { S.panel = null; });
}

function drawTitle() {
  ctx.fillStyle = "rgba(5,8,20,0.38)";
  ctx.fillRect(0, 0, W, H);
  const x = W / 2 - 360, y = 118, w = 720, h = 402;
  panel(ctx, x, y, w, h, { r: 22, fill: "rgba(9,14,32,0.9)" });
  text(ctx, "LANTERN TIDE", W / 2, y + 66, { size: 58, color: "#ffd98f", align: "center", weight: "bold" });
  text(ctx, "a dusk-to-night fishing game", W / 2, y + 108, { size: 19, color: "#b9c8e8", align: "center" });
  const blurb = [
    "Fish from your lantern-lit houseboat as the light fails.",
    "Charge a cast, strike when the bobber dives, and reel",
    "against the tension — ease off when the fish surges.",
    "Log every species, sell the day's catch at the market",
    "stall, and buy a better rod before deep night.",
  ];
  blurb.forEach((line, i) => {
    text(ctx, line, W / 2, y + 152 + i * 27, { size: 17.5, color: "#e8ddc2", align: "center" });
  });
  button(W / 2 - 130, y + 302, 260, 54, "Start fishing", () => startGame(), { size: 21 });
  text(ctx, "Mouse + keyboard · sound on for splashes · H for help", W / 2, y + 376,
    { size: 14, color: "#93a7cf", align: "center" });
}

function render() {
  S.clickables = [];
  drawSky(ctx, S.evening, S.time);
  drawShore(ctx, S.evening);
  drawWater(ctx, S.evening, S.time, lanternGlow());
  drawUnderwater();
  drawReeds(ctx, S.time, S.evening);
  const lean = S.phase === "charging" ? -S.power * 0.0011
    : S.phase === "reeling" ? 0.05 + S.tension * 0.0006
    : Math.sin(S.time * 1.1) * 0.012;
  const boat = drawBoat(ctx, S.time, S.evening, lanternGlow(), lean);
  drawAimAndPower(boat);
  drawRodAndLine({ x: boat.handX, y: boat.handY });
  drawBobber();
  drawHookedFish();
  drawParticles();
  drawFireflies(ctx, S.time, S.evening, lanternGlow());
  if (S.phase !== "title") {
    drawHud();
    drawReelMeters();
  }
  if (S.panel === "log") drawLogPanel();
  else if (S.panel === "shop") drawShopPanel();
  else if (S.panel === "help") drawHelpPanel();
  if (S.phase === "title") drawTitle();
}

// ----------------------------------------------------------------- input
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height),
  };
}

function pressAction() {
  audio.ensure();
  if (S.phase === "title") { startGame(); return; }
  if (S.paused || S.panel) return;
  if (S.phase === "idle") beginCharge();
  else if (S.phase === "waiting" || S.phase === "bite") strike();
  else if (S.phase === "caught") { S.caughtTimer = Math.min(S.caughtTimer, 0.05); }
}

canvas.addEventListener("pointermove", (event) => {
  const pos = canvasPos(event);
  S.mouse.x = pos.x;
  S.mouse.y = pos.y;
  if (S.phase === "idle" || S.phase === "charging") {
    S.aimX = clamp(pos.x, 540, 1225);
  }
});
canvas.addEventListener("pointerdown", (event) => {
  const pos = canvasPos(event);
  S.mouse.x = pos.x;
  S.mouse.y = pos.y;
  S.mouse.down = true;
  S.holding = true;
  // Buttons first: a click on the HUD or a panel never casts.
  for (const c of [...S.clickables].reverse()) {
    if (pos.x >= c.x && pos.x <= c.x + c.w && pos.y >= c.y && pos.y <= c.y + c.h) {
      audio.ensure();
      c.action();
      return;
    }
  }
  pressAction();
});
window.addEventListener("pointerup", () => {
  S.mouse.down = false;
  S.holding = false;
  if (S.phase === "charging") releaseCast();
});
canvas.addEventListener("contextmenu", (event) => event.preventDefault());

const heldKeys = new Set();
window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if ([" ", "arrowleft", "arrowright", "arrowup", "arrowdown"].includes(key)) event.preventDefault();
  if (event.repeat) return;
  heldKeys.add(key);
  audio.ensure();
  if (key === " " || key === "enter") {
    S.holding = true;
    pressAction();
  } else if (key === "arrowleft" || key === "a") S.aimX = clamp(S.aimX - 36, 540, 1225);
  else if (key === "arrowright" || key === "d") S.aimX = clamp(S.aimX + 36, 540, 1225);
  else if (key === "l") { if (S.phase !== "title") togglePanel("log"); }
  else if (key === "b") { if (S.phase !== "title") togglePanel("shop"); }
  else if (key === "h") togglePanel("help");
  else if (key === "p" || key === "escape") {
    if (S.panel) S.panel = null;
    else S.paused = !S.paused;
  } else if (key === "m") toggleMute();
  else if (key === "r") { if (S.phase !== "title") restartRun(); }
});
window.addEventListener("keyup", (event) => {
  const key = event.key.toLowerCase();
  heldKeys.delete(key);
  if (key === " ") {
    S.holding = S.mouse.down;
    if (S.phase === "charging") releaseCast();
  }
});

// ------------------------------------------------------- screenshot poses
// ?shot=cast|reel|log|shop stages a real, deterministic moment of the game
// (same renderer, seeded state) so screenshots are honest renders.
function stageShot(name) {
  S.phase = "idle";
  S.day = 2;
  S.coins = 137;
  S.caughtToday = 7;
  S.caughtTotal = 19;
  S.soldTodayCount = 4;
  S.soldTodayValue = 112;
  S.target = 220;
  S.basket = [
    { speciesId: "lantern-koi", weight: 1.6 },
    { speciesId: "mist-carp", weight: 3.1 },
    { speciesId: "honey-drum", weight: 2.2 },
  ];
  const caught = {
    "ember-minnow": [6, 0.5], "glass-perch": [4, 1.0], "honey-drum": [3, 2.4],
    "mist-carp": [3, 3.8], "lantern-koi": [2, 1.6], "cinder-pike": [1, 4.4],
  };
  for (const [id, [count, best]] of Object.entries(caught)) S.log[id] = { count, best };
  S.upgrades = { rod: 1, bait: 1, lantern: 0 };

  if (name === "cast") {
    S.evening = 0.18;
    S.phase = "waiting";
    S.aimX = 905;
    S.bobber = { x: 905, y: WATER_Y, vx: 0, vy: 0 };
    S.message = "Bobber down. Watch it — strike the moment it dives.";
    S.messageT = 99;
    const koi = S.fish[0];
    koi.species = speciesById("lantern-koi");
    koi.x = 812; koi.y = WATER_Y + 74; koi.dir = 1; koi.len = 86;
    S.approaching = koi;
    splash(905, WATER_Y, 14, 0.8);
  } else if (name === "reel") {
    S.evening = 0.58;
    S.phase = "reeling";
    S.bobber = { x: 958, y: WATER_Y, vx: 0, vy: 0 };
    S.hooked = { species: speciesById("moonfin-trout"), weight: 2.7 };
    S.progress = 56;
    S.tension = 68;
    S.surging = false;
    S.message = "";
    splash(fishOnLineX(), WATER_Y, 26, 1.15);
  } else if (name === "log") {
    S.evening = 0.74;
    S.panel = "log";
    S.banner = "Caught Lantern Koi — 1.6 kg · 67 coins";
    S.bannerT = 99;
  } else if (name === "shop") {
    S.evening = 0.86;
    S.panel = "shop";
  }
  S.time = 12.4;
}
if (SHOT) stageShot(SHOT);

// Exposed for automated play-testing (state inspection + the same actions
// the keyboard and mouse call). Not used by the game itself.
window.__LT = {
  state: S,
  startGame, beginCharge, releaseCast, strike, sellAll, buyUpgrade,
  togglePanel, restartRun, basketValue, dayWorth, landingX,
  species: SPECIES,
};

// ------------------------------------------------------------------ loop
let lastStamp = performance.now();
function frame(stamp) {
  const dt = clamp((stamp - lastStamp) / 1000, 0, 0.05);
  lastStamp = stamp;
  if (heldKeys.has("arrowleft") || heldKeys.has("a")) S.aimX = clamp(S.aimX - 340 * dt, 540, 1225);
  if (heldKeys.has("arrowright") || heldKeys.has("d")) S.aimX = clamp(S.aimX + 340 * dt, 540, 1225);
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
