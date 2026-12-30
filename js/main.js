// Slashing Simulator: survive the days on the island, slash monsters for coins, open chests for power-ups that stack forever.
import * as THREE from "three";
import { createWorld, ISLAND_R, SIZE } from "./world.js";
import { POWERUPS, RARITY, byId, rollPowerup, stats, WEAPONS, POTION } from "./powerups.js";
import { MOBS, BOSSES, spawnMob, spawnBoss, updateMobs, updateHazards, clearHazards } from "./mobs.js";
import { initAudio, sfx, setListener, setMusic, toggleMusic } from "./audio.js";

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DAY_LEN = 180, NIGHT_LEN = 100, CYCLE = DAY_LEN + NIGHT_LEN;

// ---------------------------------------------------------------- renderer and quality
let QUALITY = "normal";
try { QUALITY = localStorage.getItem("slash.quality") || "normal"; } catch (e) {}
const canvas = $("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: QUALITY === "high", powerPreference: "high-performance" });
const maxPR = QUALITY === "low" ? 0.75 : QUALITY === "high" ? Math.min(devicePixelRatio, 2) : 1;
let pixelRatio = maxPR;
renderer.setPixelRatio(pixelRatio);
renderer.shadowMap.enabled = QUALITY !== "low"; renderer.shadowMap.type = QUALITY === "high" ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 600); camera.rotation.order = "YXZ"; scene.add(camera);
scene.fog = new THREE.Fog(0x9fd0f0, 60, QUALITY === "low" ? 170 : 230);
const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x557040, 0.75); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 1.5); sun.castShadow = renderer.shadowMap.enabled;
const SH = QUALITY === "high" ? 2048 : 1024; sun.shadow.mapSize.set(SH, SH);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 }); sun.shadow.bias = -0.0008;
scene.add(sun, sun.target);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();
// lower the resolution a bit when the computer cannot keep up, and raise it again when it can
let fpsT = 0, fpsN = 0, goodRuns = 0;
function adaptResolution(dt) {
  fpsT += dt; fpsN++; if (fpsT < 2) return;
  const fps = fpsN / fpsT; fpsT = 0; fpsN = 0;
  if (fps < 40 && pixelRatio > 0.5) { pixelRatio = Math.max(0.5, pixelRatio - 0.15); renderer.setPixelRatio(pixelRatio); resize(); goodRuns = 0; }
  else if (fps > 57 && pixelRatio < maxPR) { if (++goodRuns >= 3) { pixelRatio = Math.min(maxPR, pixelRatio + 0.1); renderer.setPixelRatio(pixelRatio); resize(); goodRuns = 0; } }
  else goodRuns = 0;
}

// ---------------------------------------------------------------- the world
const seed = Number(new URLSearchParams(location.search).get("seed")) || Math.floor(Math.random() * 1e9);
const world = createWorld(scene, seed, QUALITY);

// ---------------------------------------------------------------- game state
const P = {
  pos: new THREE.Vector3(world.village.x, world.village.y, world.village.z + 4), vel: new THREE.Vector3(), yaw: Math.PI, pitch: 0,
  hp: 100, stamina: 100, staminaT: 0, coins: 0, n: {}, weapon: WEAPONS[0], owned: { wood: true }, onGround: true, airLeft: 0,
  attackCd: 0, swingT: -1, swingHit: false, hitCount: 0, iframe: 0, dead: false, potions: 0,
};
let S = stats(P.n, P.weapon);
const G = {
  scene, camera, world, player: P, mobs: [], hazards: [], time: 0, day: 1, tod: 12, night: false, paused: true, started: false,
  stats: { kills: 0, bosses: 0, chests: 0, coins: 0 }, chestsOpened: 0,
  mobLevel() { const d = G.day - 1 + (G.night ? 0.6 : 0); return { hp: 1 + 0.45 * d, dmg: 1 + 0.2 * d, coins: 1 + 0.25 * d }; },
};

// ---------------------------------------------------------------- particles (one instanced mesh of little cubes)
const MAXP = 500, parts = [], pMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), new THREE.MeshBasicMaterial(), MAXP);
pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); pMesh.count = 0; pMesh.frustumCulled = false; scene.add(pMesh);
const pCol = new THREE.Color(), pM4 = new THREE.Matrix4(), pQ = new THREE.Quaternion(), pS = new THREE.Vector3(), pV = new THREE.Vector3();
G.burst = (x, y, z, color, n = 10, speed = 5) => {
  for (let i = 0; i < n && parts.length < MAXP; i++) parts.push({ x, y, z, vx: (Math.random() - 0.5) * speed, vy: Math.random() * speed, vz: (Math.random() - 0.5) * speed, life: 0.5 + Math.random() * 0.5, color });
};
function updateParticles(dt) {
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; } p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
  parts.forEach((p, i) => { pS.setScalar(Math.min(1, p.life * 2)); pV.set(p.x, p.y, p.z); pM4.compose(pV, pQ, pS); pMesh.setMatrixAt(i, pM4); pMesh.setColorAt(i, pCol.setHex(p.color)); });
  pMesh.count = parts.length; pMesh.instanceMatrix.needsUpdate = true; if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
}
let shakeA = 0;
G.shake = (a) => { shakeA = Math.max(shakeA, a); };

// ---------------------------------------------------------------- the weapon in your hand
const hand = new THREE.Group(); camera.add(hand); hand.position.set(0.42, -0.38, -0.7); hand.scale.setScalar(0.5);
const handPivot = new THREE.Group(); hand.add(handPivot);
function buildWeapon() {
  handPivot.clear(); const w = P.weapon;
  const mat = new THREE.MeshLambertMaterial({ color: w.color, emissive: w.glow || 0x000000, flatShading: true }), grip = new THREE.MeshLambertMaterial({ color: 0x4a2e1a });
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, w.axe ? 0.9 : 0.24, 0.06), grip); handle.position.y = w.axe ? 0.3 : 0;
  handPivot.add(handle);
  if (w.axe) { const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.05), mat); head.position.set(0.16, 0.7, 0); handPivot.add(head); }
  else {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.08), new THREE.MeshLambertMaterial({ color: 0x6b5a3a })); guard.position.y = 0.14;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, w.len, 0.025), mat); blade.position.y = 0.16 + w.len / 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.057, 0.14, 4), mat); tip.position.y = 0.16 + w.len + 0.07; tip.rotation.y = Math.PI / 4;
    handPivot.add(guard, blade, tip);
  }
  handPivot.traverse((o) => { if (o.isMesh) o.renderOrder = 5; });
}
buildWeapon();
function animateHand(dt, moving) {
  const bob = moving && P.onGround ? Math.sin(G.time * 11) * 0.025 : 0;
  hand.position.set(0.42, -0.38 + bob, -0.7);
  if (P.swingT >= 0) {
    const t = P.swingT, k = t < 0.45 ? t / 0.45 : 1 - (t - 0.45) / 0.55, e = 1 - (1 - k) * (1 - k);
    handPivot.rotation.set(-0.7 - e * 1.1, e * 0.5, 0.35 + e * 1.0); handPivot.position.set(-e * 0.5, e * 0.1, -e * 0.25);
  } else { handPivot.rotation.set(-0.7, 0, 0.35); handPivot.position.set(0, 0, 0); }
}

// ---------------------------------------------------------------- coins on the ground
const coinG = new THREE.CylinderGeometry(0.22, 0.22, 0.06, 10); coinG.rotateX(Math.PI / 2);
const coinM = new THREE.MeshLambertMaterial({ color: 0xffcc33, emissive: 0x553300 });
const coins = [];
function dropCoins(x, y, z, value) {
  value = Math.max(1, Math.round(value)); const n = Math.min(8, Math.ceil(value / 4));
  for (let i = 0; i < n; i++) {
    const v = Math.floor(value / n) + (i < value % n ? 1 : 0); if (v <= 0) continue;
    const mesh = new THREE.Mesh(coinG, coinM); mesh.position.set(x, y + 1, z); scene.add(mesh);
    const a = Math.random() * 6.28, s = 1.5 + Math.random() * 2.5;
    coins.push({ x, y: y + 1, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 5 + Math.random() * 3, value: v, mesh, t: Math.random() * 6, age: 0 });
  }
}
let coinSoundT = 0;
function updateCoins(dt) {
  coinSoundT -= dt;
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i]; c.t += dt; c.age += dt;
    const dx = P.pos.x - c.x, dy = P.pos.y + 0.8 - c.y, dz = P.pos.z - c.z, d = Math.hypot(dx, dy, dz);
    if (d < S.magnet && c.age > 0.4) { const sp = 6 + (S.magnet - d) * 4; c.x += (dx / d) * sp * dt; c.y += (dy / d) * sp * dt; c.z += (dz / d) * sp * dt; }
    else {
      const g = world.height(c.x, c.z) + 0.3; c.vy -= 20 * dt; c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt;
      if (c.y < g) { c.y = g; c.vy = 0; c.vx *= 0.8; c.vz *= 0.8; }
    }
    c.mesh.position.set(c.x, c.y + Math.sin(c.t * 3) * 0.08, c.z); c.mesh.rotation.y = c.t * 3;
    if (d < 0.9 && c.age > 0.25) { P.coins += c.value; G.stats.coins += c.value; scene.remove(c.mesh); coins.splice(i, 1); if (coinSoundT <= 0) { sfx.coin(); coinSoundT = 0.05; } }
    else if (c.age > 120) { scene.remove(c.mesh); coins.splice(i, 1); }
  }
}

// ---------------------------------------------------------------- damage numbers
const floaters = [];
function floatText(text, pos, color = "#fff", big = false) {
  if (floaters.length > 40) return;
  const el = document.createElement("div"); el.className = "dmg" + (big ? " big" : ""); el.textContent = text; el.style.color = color; $("floaters").appendChild(el);
  floaters.push({ el, pos: pos.clone(), t: 0, vx: (Math.random() - 0.5) * 0.8 });
}
const fv = new THREE.Vector3();
function updateFloaters(dt) {
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i]; f.t += dt; f.pos.y += dt * 1.6; f.pos.x += f.vx * dt;
    if (f.t > 0.9) { f.el.remove(); floaters.splice(i, 1); continue; }
    fv.copy(f.pos).project(camera);
    if (fv.z > 1) { f.el.style.display = "none"; continue; }
    f.el.style.display = ""; f.el.style.transform = `translate(${((fv.x + 1) / 2) * innerWidth}px, ${((1 - fv.y) / 2) * innerHeight}px) translate(-50%, -50%)`; f.el.style.opacity = String(1 - f.t / 0.9);
  }
}

// ---------------------------------------------------------------- hurting monsters and the player
const tv = new THREE.Vector3();
G.hurtMob = (m, dmg, opts = {}) => {
  if (m.dead) return;
  m.hp -= dmg; m.aggro = true;
  if (!opts.dot) { m.flash = 0.12; floatText(String(Math.round(dmg)), tv.set(m.x, m.y + m.def.h + 0.2, m.z), opts.crit ? "#ffd23a" : opts.color || "#fff", opts.crit); sfx.mobHurt([m.x, m.z]); }
  if (m.hp <= 0) killMob(m);
};
function killMob(m) {
  m.dead = true; scene.remove(m.mesh); const i = G.mobs.indexOf(m); if (i >= 0) G.mobs.splice(i, 1);
  dropCoins(m.x, m.y, m.z, m.coins * S.coinMult); G.stats.kills++;
  G.burst(m.x, m.y + 0.8, m.z, m.boss ? 0xffaa33 : 0xdddddd, m.boss ? 60 : 14, m.boss ? 10 : 5); sfx.mobDie([m.x, m.z]);
  if (m.tomb) { m.tomb.alive--; if (m.tomb.alive <= 0) { world.addChest(m.tomb.x + 2, m.tomb.z + 2, true).min = "rare"; toast("Gravvogterne er besejret. En gylden kiste dukker op ved graven!", "good"); sfx.victory(); } }
  if (m.boss) {
    G.stats.bosses++; sfx.victory(); clearHazards(G);
    const ch = world.addChest(m.x, m.z, true); ch.min = "epic"; const ch2 = world.addChest(m.x + 2.5, m.z, true); ch2.min = "rare";
    banner(`${m.def.name} er besejret!`, "To gyldne kister venter på dig.");
  }
}
G.damagePlayer = (amount, src, name, continuous) => {
  if (P.dead || G.paused) return;
  if (!continuous && P.iframe > 0) return;
  amount *= S.armor; P.hp -= amount;
  if (!continuous) {
    P.iframe = 0.35; sfx.hurt(); hurtFlash(0.6); G.shake(0.25);
    if (src && !src.boss && S.thorns > 0) G.hurtMob(src, S.thorns, { color: "#9be36a" });
    else if (src && src.boss && S.thorns > 0) G.hurtMob(src, S.thorns * 0.5, { color: "#9be36a" });
  } else hurtFlash(0.25);
  if (P.hp <= 0) {
    if (P.n.phoenix > 0) { P.n.phoenix--; S = stats(P.n, P.weapon); P.hp = S.maxHp; P.iframe = 2; G.burst(P.pos.x, P.pos.y + 1, P.pos.z, 0xffa030, 50, 9); toast("Fønix-fjeren brænder op, og du rejser dig igen!", "good"); sfx.powerup("legendary"); renderPowerups(); }
    else die(name);
  }
};
let hurtA = 0;
function hurtFlash(a) { hurtA = Math.max(hurtA, a); }

// ---------------------------------------------------------------- your sword swing
const fwd = new THREE.Vector3();
function attack() {
  if (P.attackCd > 0 || P.dead || G.paused) return;
  P.attackCd = S.attackTime; P.swingT = 0; P.swingHit = false; sfx.swing();
}
function swingHits() {
  P.swingHit = true;
  fwd.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
  const hits = [];
  for (const m of G.mobs) {
    const dx = m.x - P.pos.x, dz = m.z - P.pos.z, d = Math.hypot(dx, dz), reach = S.range + m.r;
    if (d > reach) continue;
    const dot = d > 0.01 ? (dx * fwd.x + dz * fwd.z) / d : 1;
    if (dot < 0.45 && d > m.r + 0.6) continue;
    if (P.pos.y - (m.y + (m.hop || 0)) > 2.5 || (m.y + (m.hop || 0)) - P.pos.y > (m.def.h + 1)) continue;
    hits.push(m);
  }
  if (!hits.length) return;
  P.hitCount++;
  for (const m of hits) {
    const crit = Math.random() < S.crit, dmg = S.damage * (crit ? 2 : 1);
    G.hurtMob(m, dmg, { crit }); sfx.hit([m.x, m.z], crit);
    if (S.lifesteal) P.hp = Math.min(S.maxHp, P.hp + dmg * S.lifesteal);
    if (S.fire && !m.dead) { m.burnT = 3; m.burnDps = S.fire * (1 + 0.1 * (P.n.dmg || 0)); }
    if (!m.boss && !m.dead) { const kb = m.type === "troll" || m.type === "guardian" ? 2 : 5; const d = Math.hypot(m.x - P.pos.x, m.z - P.pos.z) || 1; m.kx += ((m.x - P.pos.x) / d) * kb; m.kz += ((m.z - P.pos.z) / d) * kb; }
    G.burst(m.x, m.y + 1, m.z, crit ? 0xffd23a : 0xff5544, crit ? 10 : 5, 4);
  }
  if (S.quake && P.hitCount % 4 === 0) {
    sfx.slam([P.pos.x, P.pos.z]); G.burst(P.pos.x, P.pos.y + 0.2, P.pos.z, 0xb59a6a, 30, 9); G.shake(0.3);
    for (const m of [...G.mobs]) if (Math.hypot(m.x - P.pos.x, m.z - P.pos.z) < 5.5 + m.r) G.hurtMob(m, S.damage * 0.6 * S.quake, { color: "#e0b070" });
  }
  if (S.storm && Math.random() < S.storm) {
    const near = G.mobs.filter((m) => Math.hypot(m.x - P.pos.x, m.z - P.pos.z) < 16).sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z)).slice(0, 3);
    for (const m of near) { lightning(m); G.hurtMob(m, S.damage * 1.5, { color: "#9fe0ff" }); }
    if (near.length) sfx.zap([P.pos.x, P.pos.z]);
  }
}
const boltM = new THREE.LineBasicMaterial({ color: 0xbfefff }), bolts = [];
function lightning(m) {
  const pts = [], top = new THREE.Vector3(m.x, m.y + 18, m.z);
  for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector3(m.x + (i && i < 8 ? (Math.random() - 0.5) * 1.5 : 0), top.y - (i / 8) * 18 + (i === 8 ? 0.8 : 0), m.z + (i && i < 8 ? (Math.random() - 0.5) * 1.5 : 0)));
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), boltM); scene.add(line); bolts.push({ line, t: 0.15 });
  G.burst(m.x, m.y + 1, m.z, 0x9fe0ff, 10, 6);
}

// ---------------------------------------------------------------- chests, tombstones and the smith
function chestPrice() { return Math.round(20 * Math.pow(1.1, G.chestsOpened) * S.chestMult); }
function nearestInteract() {
  let best = null, bd = 2.6;
  for (const c of world.chests) { if (c.open) continue; const d = Math.hypot(c.x - P.pos.x, c.z - P.pos.z); if (d < bd) { bd = d; best = { kind: "chest", c }; } }
  for (const t of world.tombs) { if (t.used) continue; const d = Math.hypot(t.x - P.pos.x, t.z - P.pos.z); if (d < bd + 0.4) { bd = d; best = { kind: "tomb", t }; } }
  if (Math.hypot(world.smith.x - P.pos.x, world.smith.z + 0.8 - P.pos.z) < 3.4) best = { kind: "smith" };
  return best;
}
function interact() {
  const it = nearestInteract(); if (!it || P.dead) return;
  if (it.kind === "chest") {
    const c = it.c, price = c.golden ? 0 : chestPrice();
    if (P.coins < price) { sfx.deny(); toast(`Du mangler ${price - P.coins} mønter. Nak nogle monstre!`, "bad"); return; }
    P.coins -= price; c.open = true; c.t = 0; if (!c.golden) G.chestsOpened++; G.stats.chests++; sfx.chest();
    setTimeout(() => grantPowerup(rollPowerup(Math.random, c.min || "common"), c), 380);
  } else if (it.kind === "tomb") {
    const t = it.t; t.used = true; t.alive = 3; t.rune.material = new THREE.MeshBasicMaterial({ color: 0x2a2030 });
    sfx.tomb([t.x, t.z]); G.shake(0.3); banner("Gravvogterne vågner!", "Besejr alle tre for at få en gylden kiste.");
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + Math.random(), x = t.x + Math.cos(a) * 5, z = t.z + Math.sin(a) * 5; spawnMob(G, "guardian", x, z, { elite: true, aggro: true, tomb: t }); G.burst(x, world.height(x, z) + 0.5, z, 0x8040c0, 16, 6); }
  } else if (it.kind === "smith") openShop();
}
function grantPowerup(p, chest) {
  P.n[p.id] = (P.n[p.id] || 0) + 1; const oldMax = S.maxHp; S = stats(P.n, P.weapon);
  if (S.maxHp > oldMax) P.hp += S.maxHp - oldMax;
  sfx.powerup(p.rarity); showCard(p);
  if (chest) G.burst(chest.x, world.height(chest.x, chest.z) + 1, chest.z, parseInt(RARITY[p.rarity].color.slice(1), 16), 24, 6);
  renderPowerups();
}
function updateChests(dt) {
  for (let i = world.chests.length - 1; i >= 0; i--) {
    const c = world.chests[i]; if (!c.open) continue;
    c.t += dt; c.lid.rotation.x = -Math.min(1.9, c.t * 6);
    if (c.t > 2.2) { c.mesh.scale.multiplyScalar(Math.max(0, 1 - dt * 6)); if (c.mesh.scale.x < 0.05) { scene.remove(c.mesh); world.chests.splice(i, 1); } }
  }
  for (const t of world.tombs) if (!t.used) t.rune.material.color.setHSL(0.78, 1, 0.55 + Math.sin(G.time * 3 + t.x) * 0.15);
}

// ---------------------------------------------------------------- spawning and the day/night cycle
let spawnT = 0;
function pickType() {
  const r = Math.random(), d = G.day;
  if (G.night) { if (d >= 2 && r < 0.08) return "troll"; if (r < 0.43) return "skeleton"; if (r < 0.75) return "wolf"; if (r < 0.92) return "goblin"; return "slime"; }
  if (d >= 3 && r < 0.05) return "troll"; if (d >= 2 && r < 0.25) return "skeleton"; if (r < 0.62) return "goblin"; return "slime";
}
function updateSpawning(dt) {
  spawnT -= dt; if (spawnT > 0) return; spawnT = G.night ? 0.7 : 1.2;
  const cap = Math.min(45, G.night ? 14 + G.day * 4 : 7 + G.day * 2), normal = G.mobs.filter((m) => !m.boss && !m.elite).length;
  if (normal >= cap) return;
  for (let t = 0; t < 12; t++) {
    const a = Math.random() * 6.28, d = 38 + Math.random() * 25, x = P.pos.x + Math.cos(a) * d, z = P.pos.z + Math.sin(a) * d;
    if (Math.hypot(x, z) > ISLAND_R || !world.onLand(x, z, 0.6, 24) || Math.hypot(x - world.village.x, z - world.village.z) < world.village.r + 4) continue;
    spawnMob(G, pickType(), x, z, { aggro: G.night && Math.random() < 0.6 }); return;
  }
}
function bossFor(day) { const kinds = ["colossus", "witch", "firetroll"], k = day - 3; return { kind: kinds[k % 3], level: 1 + Math.floor(k / 3) }; }
function startNight() {
  G.night = true; sfx.bell(); toast("Natten falder på. Monstrene bliver flere og stærkere.", "bad");
  if (G.day >= 3) {
    const { kind, level } = bossFor(G.day), def = BOSSES[kind];
    for (let t = 0; t < 40; t++) { const a = Math.random() * 6.28, d = 28 + Math.random() * 10, x = P.pos.x + Math.cos(a) * d, z = P.pos.z + Math.sin(a) * d; if (world.onLand(x, z, 0.8, 26) && Math.hypot(x, z) < ISLAND_R - 5) { spawnBoss(G, kind, level, x, z); break; } }
    banner(`${def.name}${level > 1 ? ` (niveau ${level})` : ""} er kommet!`, def.title);
  }
}
function startDay() {
  G.night = false; G.day++; sfx.dawn(); banner(`Dag ${G.day}`, G.day === 3 ? "I nat kommer den første boss." : G.day > 3 ? "Der kommer en ny boss i nat." : "Nye kister og gravsten er dukket op.");
  world.scatter(10, 2);
}
const skyDay = new THREE.Color(0x9fd0f0), skyDusk = new THREE.Color(0xf0a070), skyNight = new THREE.Color(0x0e1630), skyC = new THREE.Color();
function updateDayNight(dt) {
  const before = G.tod; G.tod += dt;
  if (before < DAY_LEN && G.tod >= DAY_LEN) startNight();
  if (G.tod >= CYCLE) { G.tod -= CYCLE; startDay(); }
  // light and sky: sun across the day, a dim blue moon at night
  let light, sky;
  if (G.tod < DAY_LEN) {
    const p = G.tod / DAY_LEN, el = Math.sin(p * Math.PI);
    sun.position.set(P.pos.x + Math.cos(p * Math.PI) * 80, P.pos.y + 15 + el * 90, P.pos.z + 30);
    light = 0.35 + el * 1.25; sky = p > 0.85 ? skyC.copy(skyDay).lerp(skyDusk, (p - 0.85) / 0.15) : p < 0.08 ? skyC.copy(skyDusk).lerp(skyDay, p / 0.08) : skyC.copy(skyDay);
    sun.color.setHex(p > 0.85 || p < 0.08 ? 0xffc08a : 0xfff2d8);
  } else {
    const p = (G.tod - DAY_LEN) / NIGHT_LEN; sun.position.set(P.pos.x - 60, P.pos.y + 90, P.pos.z - 40); sun.color.setHex(0x8aa0ff);
    light = 0.35; const k = Math.min(1, p * 6, (1 - p) * 6); sky = skyC.copy(p < 0.5 ? skyDusk : skyDay).lerp(skyNight, k);
  }
  sun.intensity = light; sun.target.position.copy(P.pos); hemi.intensity = 0.25 + light * 0.32;
  scene.background = sky; scene.fog.color.copy(sky);
  world.villageLight.intensity = G.night ? 2.2 : 0;
  for (const l of world.lanterns) l.material.color.setHex(G.night ? 0xffd27a : 0x8a7a5a);
}

// ---------------------------------------------------------------- input
const keys = {};
let locked = false, tabOpen = false;
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase(); if (k === "tab") { e.preventDefault(); if (!tabOpen && G.started) { tabOpen = true; $("powers-panel").hidden = false; } return; }
  if (e.repeat) { keys[k] = true; return; }
  keys[k] = true;
  if (!G.started || P.dead) return;
  if (k === "e" && !G.paused) interact();
  if (k === "escape" && !$("shop").hidden) closeShop();
  if (k === "m") { const on = toggleMusic(); toast(on ? "Musik til" : "Musik fra"); }
  if (k === "q" && !G.paused) drinkPotion();
  if (k === " " && !G.paused) jump();
});
addEventListener("keyup", (e) => { const k = e.key.toLowerCase(); keys[k] = false; if (k === "tab") { tabOpen = false; $("powers-panel").hidden = true; } });
addEventListener("mousedown", (e) => { if (e.button === 0 && locked) attack(); });
addEventListener("mousemove", (e) => { if (!locked) return; P.yaw -= e.movementX * 0.0022; P.pitch = clamp(P.pitch - e.movementY * 0.0022, -1.45, 1.45); });
document.addEventListener("pointerlockchange", () => {
  locked = document.pointerLockElement === canvas;
  if (!G.started || P.dead) return;
  if (!locked && $("shop").hidden) { G.paused = true; $("pause").hidden = false; }
  if (locked) { G.paused = false; $("pause").hidden = true; }
});
canvas.addEventListener("click", () => { if (G.started && !P.dead && $("shop").hidden) canvas.requestPointerLock(); });
$("pause").addEventListener("click", () => canvas.requestPointerLock());
function jump() {
  if (P.onGround) { P.vel.y = S.jump; P.onGround = false; P.airLeft = S.airJumps; sfx.jump(); }
  else if (P.airLeft > 0) { P.airLeft--; P.vel.y = S.jump * 0.9; sfx.jump(); G.burst(P.pos.x, P.pos.y, P.pos.z, 0xffffff, 8, 3); }
}
function drinkPotion() {
  if (P.potions <= 0) { toast("Du har ingen livseliksir. Køb dem hos smeden i landsbyen.", "bad"); return; }
  if (P.hp >= S.maxHp) return;
  P.potions--; P.hp = Math.min(S.maxHp, P.hp + S.maxHp * POTION.heal); sfx.powerup("common"); G.burst(P.pos.x, P.pos.y + 1, P.pos.z, 0xff4466, 14, 4);
}

// ---------------------------------------------------------------- player movement
const mv = new THREE.Vector3();
function updatePlayer(dt) {
  P.attackCd -= dt; P.iframe -= dt;
  if (P.swingT >= 0) { P.swingT += dt / S.attackTime; if (!P.swingHit && P.swingT >= 0.35) swingHits(); if (P.swingT >= 1) P.swingT = -1; }
  if (P.attackCd <= 0 && keys["mouse"]) attack();
  // walking, sprinting with stamina
  const f = (keys["w"] ? 1 : 0) - (keys["s"] ? 1 : 0), s = (keys["d"] ? 1 : 0) - (keys["a"] ? 1 : 0);
  mv.set(s, 0, -f); if (mv.lengthSq() > 0) mv.normalize().applyAxisAngle(THREE.Object3D.DEFAULT_UP, P.yaw);
  const sprint = keys["shift"] && mv.lengthSq() > 0 && P.stamina > 1;
  if (sprint) { P.stamina -= 28 * dt; P.staminaT = 0.9; } else { P.staminaT -= dt; if (P.staminaT <= 0) P.stamina = Math.min(S.stamina, P.stamina + 30 * dt); }
  const water = world.height(P.pos.x, P.pos.z) < -0.3;
  const speed = S.speed * (sprint ? 1.6 : 1) * (water ? 0.55 : 1), acc = P.onGround ? 14 : 4;
  P.vel.x += (mv.x * speed - P.vel.x) * Math.min(1, acc * dt); P.vel.z += (mv.z * speed - P.vel.z) * Math.min(1, acc * dt);
  const nx = P.pos.x + P.vel.x * dt, nz = P.pos.z + P.vel.z * dt;
  if (world.height(nx, nz) > -2.2 && Math.hypot(nx, nz) < ISLAND_R + 12) { P.pos.x = nx; P.pos.z = nz; }
  const c = world.collide({ x: P.pos.x, z: P.pos.z }, 0.4); P.pos.x = c.x; P.pos.z = c.z;
  // monsters are solid, so you cannot stand inside a boss
  for (const m of G.mobs) {
    const dx = P.pos.x - m.x, dz = P.pos.z - m.z, d = Math.hypot(dx, dz), mn = m.r + 0.35;
    if (d < mn && d > 1e-3 && P.pos.y < m.y + (m.hop || 0) + m.def.h * 0.8) { P.pos.x = m.x + (dx / d) * mn; P.pos.z = m.z + (dz / d) * mn; }
  }
  // gravity and ground (wading in shallow water)
  const ground = Math.max(world.height(P.pos.x, P.pos.z), -1.0);
  P.vel.y -= 24 * dt; P.pos.y += P.vel.y * dt;
  if (P.pos.y <= ground) { P.pos.y = ground; P.vel.y = 0; if (!P.onGround) { P.onGround = true; P.airLeft = S.airJumps; } } else if (P.pos.y > ground + 0.05) P.onGround = false;
  P.hp = Math.min(S.maxHp, P.hp + S.regen * dt);
  // camera
  shakeA = Math.max(0, shakeA - dt * 1.8);
  camera.position.set(P.pos.x + (Math.random() - 0.5) * shakeA * 0.4, P.pos.y + 1.65 + (mv.lengthSq() && P.onGround ? Math.sin(G.time * 11) * 0.04 : 0), P.pos.z + (Math.random() - 0.5) * shakeA * 0.4);
  camera.rotation.set(P.pitch, P.yaw, 0);
  animateHand(dt, mv.lengthSq() > 0);
}
addEventListener("mousedown", (e) => { if (e.button === 0) keys["mouse"] = true; });
addEventListener("mouseup", (e) => { if (e.button === 0) keys["mouse"] = false; });

// ---------------------------------------------------------------- the smith's shop
function openShop() {
  G.paused = true; $("shop").hidden = false; document.exitPointerLock(); renderShop();
}
function closeShop() { $("shop").hidden = true; canvas.requestPointerLock(); }
$("b-shop-close").onclick = closeShop;
function renderShop() {
  $("shop-coins").textContent = `Du har ${P.coins} mønter`;
  const list = $("shop-list"); list.textContent = "";
  for (const w of WEAPONS) {
    const row = document.createElement("div"); row.className = "shop-row";
    const info = document.createElement("div"); const b = document.createElement("b"); b.textContent = w.name; const sm = document.createElement("small"); sm.textContent = `${w.desc} Skade ${w.dmg}, ${(1 / w.time).toFixed(1)} slag i sek., rækkevidde ${w.range} m`; info.append(b, sm);
    const btn = document.createElement("button");
    if (P.weapon.id === w.id) { btn.textContent = "I brug"; btn.disabled = true; }
    else if (P.owned[w.id]) { btn.textContent = "Brug"; btn.onclick = () => { P.weapon = w; S = stats(P.n, P.weapon); buildWeapon(); renderShop(); }; }
    else { btn.textContent = `Køb (${w.price})`; btn.className = "primary"; btn.disabled = P.coins < w.price; btn.onclick = () => { if (P.coins < w.price) return; P.coins -= w.price; P.owned[w.id] = true; P.weapon = w; S = stats(P.n, P.weapon); buildWeapon(); sfx.buy(); renderShop(); }; }
    row.append(info, btn); list.appendChild(row);
  }
  const row = document.createElement("div"); row.className = "shop-row";
  const info = document.createElement("div"); const b = document.createElement("b"); b.textContent = `${POTION.name} (du har ${P.potions})`; const sm = document.createElement("small"); sm.textContent = POTION.desc + " Drik den med Q."; info.append(b, sm);
  const btn = document.createElement("button"); btn.textContent = `Køb (${POTION.price})`; btn.className = "primary"; btn.disabled = P.coins < POTION.price;
  btn.onclick = () => { if (P.coins < POTION.price) return; P.coins -= POTION.price; P.potions++; sfx.buy(); renderShop(); };
  row.append(info, btn); list.appendChild(row);
}

// ---------------------------------------------------------------- HUD
function toast(text, kind) { const d = document.createElement("div"); d.className = "toast " + (kind || ""); d.textContent = text; $("toasts").appendChild(d); setTimeout(() => d.remove(), 4500); }
G.toast = toast;
let bannerT = 0;
function banner(title, sub) { $("banner-title").textContent = title; $("banner-sub").textContent = sub || ""; $("banner").hidden = false; $("banner").classList.remove("show"); void $("banner").offsetWidth; $("banner").classList.add("show"); bannerT = 4; }
let cardT = 0;
function showCard(p) {
  const r = RARITY[p.rarity], el = $("card"); el.style.borderColor = r.color;
  $("card-rarity").textContent = r.name; $("card-rarity").style.color = r.color; $("card-name").textContent = `${p.name}${P.n[p.id] > 1 ? ` x${P.n[p.id]}` : ""}`; $("card-desc").textContent = p.desc;
  el.hidden = false; el.classList.remove("show"); void el.offsetWidth; el.classList.add("show"); cardT = 3.2;
}
function renderPowerups() {
  const box = $("powers"); box.textContent = ""; const panel = $("powers-list"); panel.textContent = "";
  for (const p of POWERUPS) {
    const n = P.n[p.id]; if (!n) continue; const r = RARITY[p.rarity];
    const t = document.createElement("div"); t.className = "pw"; t.style.borderColor = r.color; t.title = `${p.name}: ${p.desc}`;
    const ic = document.createElement("span"); ic.textContent = p.icon; ic.style.color = r.color; const ct = document.createElement("small"); ct.textContent = "x" + n; t.append(ic, ct); box.appendChild(t);
    const row = document.createElement("div"); row.className = "pw-row"; const nm = document.createElement("b"); nm.textContent = `${p.name} x${n}`; nm.style.color = r.color; const ds = document.createElement("span"); ds.textContent = p.desc; row.append(nm, ds); panel.appendChild(row);
  }
  if (!panel.childElementCount) panel.textContent = "Ingen power-ups endnu. Åbn kister for at få dem.";
}
const cache = {};
const txt = (id, v) => { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } };
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
function updateHUD(dt) {
  $("hp-fill").style.width = (clamp(P.hp / S.maxHp, 0, 1) * 100) + "%"; txt("hp-text", `${Math.ceil(Math.max(0, P.hp))} / ${Math.round(S.maxHp)}`);
  $("st-fill").style.width = (clamp(P.stamina / S.stamina, 0, 1) * 100) + "%";
  txt("coins", `${P.coins} mønter`); txt("potions", P.potions ? `${P.potions} eliksir (Q)` : "");
  txt("day", `Dag ${G.day}`); txt("clock", G.night ? `Morgen om ${fmt(CYCLE - G.tod)}` : `Nat om ${fmt(DAY_LEN - G.tod)}`);
  $("clock").className = G.night ? "night" : "";
  const it = nearestInteract();
  let pr = "";
  if (it?.kind === "chest") pr = it.c.golden ? "[E] Åbn den gyldne kiste (gratis)" : `[E] Åbn kisten (${chestPrice()} mønter)`;
  else if (it?.kind === "tomb") pr = "[E] Væk gravvogterne (3 stærke monstre)";
  else if (it?.kind === "smith") pr = "[E] Køb våben hos smeden";
  txt("prompt", pr);
  const boss = G.mobs.find((m) => m.boss);
  $("bossbar").hidden = !boss;
  if (boss) { txt("boss-name", `${boss.def.name}${boss.level > 1 ? ` (niveau ${boss.level})` : ""}`); $("boss-fill").style.width = (clamp(boss.hp / boss.maxHp, 0, 1) * 100) + "%"; }
  hurtA = Math.max(0, hurtA - dt * 1.5); $("hurt").style.opacity = String(hurtA + (P.hp / S.maxHp < 0.3 ? 0.25 + Math.sin(G.time * 6) * 0.1 : 0));
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $("banner").hidden = true; }
  if (cardT > 0) { cardT -= dt; if (cardT <= 0) $("card").hidden = true; }
}
// minimap: island picture, chests, graves, the village, monsters and you
const mm = $("minimap").getContext("2d"); let mmT = 0;
function updateMinimap(dt) {
  mmT -= dt; if (mmT > 0) return; mmT = 0.2;
  const W = 170, k = W / SIZE, X = (x) => (x + SIZE / 2) * k, Z = (z) => (z + SIZE / 2) * k;
  mm.drawImage(world.mapCanvas, 0, 0, W, W);
  if (G.night) { mm.fillStyle = "rgba(10,15,40,.35)"; mm.fillRect(0, 0, W, W); }
  mm.fillStyle = "#fff"; mm.fillRect(X(world.village.x) - 4, Z(world.village.z) - 4, 8, 8);
  for (const c of world.chests) { if (c.open) continue; mm.fillStyle = c.golden ? "#ff9a1a" : "#ffe04a"; mm.fillRect(X(c.x) - 1.5, Z(c.z) - 1.5, 3, 3); }
  for (const t of world.tombs) { if (t.used) continue; mm.fillStyle = "#c27bff"; mm.fillRect(X(t.x) - 2, Z(t.z) - 2, 4, 4); }
  for (const m of G.mobs) { mm.fillStyle = m.boss ? "#ff2a2a" : m.elite ? "#b060ff" : "rgba(220,40,40,.8)"; const r = m.boss ? 4 : 1.5; mm.beginPath(); mm.arc(X(m.x), Z(m.z), r, 0, 6.28); mm.fill(); }
  mm.save(); mm.translate(X(P.pos.x), Z(P.pos.z)); mm.rotate(-P.yaw); mm.fillStyle = "#4af"; mm.strokeStyle = "#012"; mm.beginPath(); mm.moveTo(0, -6); mm.lineTo(4, 4); mm.lineTo(-4, 4); mm.closePath(); mm.fill(); mm.stroke(); mm.restore();
}

// ---------------------------------------------------------------- death and the menu
function die(by) {
  P.dead = true; G.paused = true; document.exitPointerLock(); sfx.death(); setMusic("off");
  $("dead-by").textContent = `${by || "Noget"} fik ram på dig på dag ${G.day}.`;
  const total = Object.values(P.n).reduce((a, b) => a + b, 0);
  const rows = [["Dage overlevet", G.day], ["Monstre nakket", G.stats.kills], ["Bosser besejret", G.stats.bosses], ["Kister åbnet", G.stats.chests], ["Power-ups", total], ["Mønter samlet", G.stats.coins], ["Våben", P.weapon.name]];
  const box = $("dead-stats"); box.textContent = "";
  for (const [a, b] of rows) { const l = document.createElement("span"); l.textContent = a; const v = document.createElement("b"); v.textContent = b; box.append(l, v); }
  $("dead").hidden = false; $("hud").hidden = true;
}
$("b-again").onclick = () => { location.search = ""; };
$("b-same").onclick = () => { location.search = "?seed=" + seed; };
$("quality").value = QUALITY;
$("quality").onchange = () => { try { localStorage.setItem("slash.quality", $("quality").value); } catch (e) {} location.reload(); };
$("b-start").onclick = () => {
  initAudio(); G.started = true; G.paused = false; $("menu").hidden = true; $("hud").hidden = false; canvas.requestPointerLock();
  G.tod = 25; banner("Dag 1", "Nak monstre for mønter, og åbn kister for power-ups. Bosserne kommer fra 3. nat.");
  renderPowerups();
};

// ---------------------------------------------------------------- main loop
let last = performance.now(), menuA = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const realDt = Math.min(0.1, (now - last) / 1000); last = now;
  adaptResolution(realDt);
  if (!G.started) {
    // slow flight around the island behind the menu
    menuA += realDt * 0.05; const r = 95;
    camera.position.set(Math.cos(menuA) * r, 45, Math.sin(menuA) * r); camera.lookAt(world.village.x, 5, world.village.z);
    sun.position.set(80, 100, 30); sun.target.position.set(0, 0, 0); scene.background = skyDay; scene.fog.color.copy(skyDay);
    renderer.render(scene, camera); return;
  }
  const dt = G.paused ? 0 : realDt;
  if (!G.paused) {
    G.time += dt;
    updatePlayer(dt); updateDayNight(dt); updateSpawning(dt); updateMobs(G, dt); updateHazards(G, dt); updateCoins(dt); updateChests(dt);
    for (let i = bolts.length - 1; i >= 0; i--) { bolts[i].t -= dt; if (bolts[i].t <= 0) { scene.remove(bolts[i].line); bolts.splice(i, 1); } }
    setListener(P.pos.x, P.pos.z, P.yaw);
    setMusic(G.mobs.some((m) => m.boss) ? "boss" : G.night ? "night" : "day");
  }
  updateParticles(dt); updateFloaters(realDt); updateHUD(realDt); updateMinimap(realDt);
  world.water.position.y = -0.1 + Math.sin(G.time * 0.8) * 0.05;
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

if (location.hash === "#debug") window.__slash = { G, P, world, get S() { return S; }, grantPowerup, rollPowerup, byId, spawnMob, spawnBoss, startNight, startDay, interact, nearestInteract, attack, swingHits, renderer, killMob, dropCoins, MOBS, get pixelRatio() { return pixelRatio; } };
