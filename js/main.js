// Slashing Simulator: survive the days on the island, slash monsters for coins, open chests for power-ups that stack forever.
// Play alone or with friends (peer-to-peer with PeerJS: the host's browser runs the monsters, the others send what they do).
import * as THREE from "three";
import { createWorld, ISLAND_R, SIZE, TOMB_TYPES } from "./world.js";
import { POWERUPS, RARITY, RARITIES, byId, rollPowerup, stats, WEAPONS, MELEE_TYPES, RANGED, RANGED_TYPES, ARMORS, POTION, CHESTS, chestDef, oddsText, DIFFICULTY } from "./powerups.js";
import { breakShield, MOBS, BOSSES, spawnMob, spawnBoss, updateMobs, updateHazards, clearHazards, makeHazard, mobSnapshot, applyMobSnapshot, updatePuppets, splitSlime, dieAnim } from "./mobs.js";
import { initAudio, sfx, setListener, setMusic, toggleMusic, volume, setVolume } from "./audio.js";
import { modelsReady, makeCharacter, makeWeapon, holdWeapon, prop } from "./models.js";
import { WORLDS, unlockedWorlds, unlockWorld } from "./worlds.js";
import { createEnvironment } from "./env.js";
import { createVillage } from "./village.js";

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DAY_LEN = 180, NIGHT_LEN = 100, CYCLE = DAY_LEN + NIGHT_LEN;
const params = new URLSearchParams(location.search);

// ---------------------------------------------------------------- settings (saved in this browser only)
const settings = { sens: 1, quality: "normal", view: "third" };
try { Object.assign(settings, JSON.parse(localStorage.getItem("slash.settings") || "{}")); settings.quality = localStorage.getItem("slash.quality") || settings.quality; } catch (e) {}
const saveSettings = () => { try { localStorage.setItem("slash.settings", JSON.stringify(settings)); localStorage.setItem("slash.quality", settings.quality); } catch (e) {} };

// ---------------------------------------------------------------- renderer and quality
const QUALITY = settings.quality;
const canvas = $("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: QUALITY === "high", powerPreference: "high-performance" });
const maxPR = QUALITY === "low" ? 0.75 : QUALITY === "high" ? Math.min(devicePixelRatio, 2) : 1;
let pixelRatio = maxPR;
renderer.setPixelRatio(pixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = QUALITY !== "low"; renderer.shadowMap.type = QUALITY === "high" ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 700); camera.rotation.order = "YXZ"; scene.add(camera);
scene.fog = new THREE.Fog(0x9fd0f0, 60, QUALITY === "low" ? 170 : 240);
const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x557040, 0.75); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 1.5); sun.castShadow = renderer.shadowMap.enabled;
const SH = QUALITY === "high" ? 2048 : 1024; sun.shadow.mapSize.set(SH, SH);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 }); sun.shadow.bias = -0.0008;
scene.add(sun, sun.target);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();
let fpsT = 0, fpsN = 0, goodRuns = 0;
function adaptResolution(dt) {
  fpsT += dt; fpsN++; if (fpsT < 2) return;
  const fps = fpsN / fpsT; fpsT = 0; fpsN = 0;
  if (fps < 40 && pixelRatio > 0.5) { pixelRatio = Math.max(0.5, pixelRatio - 0.15); renderer.setPixelRatio(pixelRatio); resize(); goodRuns = 0; }
  else if (fps > 57 && pixelRatio < maxPR) { if (++goodRuns >= 3) { pixelRatio = Math.min(maxPR, pixelRatio + 0.1); renderer.setPixelRatio(pixelRatio); resize(); goodRuns = 0; } }
  else goodRuns = 0;
}

// ---------------------------------------------------------------- game state
let world = null, seed = Number(params.get("seed")) || Math.floor(Math.random() * 1e9);
const P = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: Math.PI, pitch: 0, name: "",
  hp: 100, stamina: 100, staminaT: 0, coins: 0, n: {}, weapon: WEAPONS[0], armor: ARMORS[0], owned: { wood: true }, ownedArmor: { none: true }, onGround: true, airLeft: 0,
  attackCd: 0, swingT: -1, swingHit: false, swings: 0, hitCount: 0, iframe: 0, dead: false, potions: 0,
  ranged: null, ownedRanged: {}, charging: false, chargeT: 0, swingType: "slash", pet: null, ownedPets: {}, slot: "melee", specialCd: 0, dash: 0, spin: 0, spinTick: 0, roll: 0, rollDir: new THREE.Vector3(), dashHit: new Set(), lastTap: {},
};
let S = stats(P.n, P.weapon, P.armor);
// relics: lasting bonuses between runs, bought with relic dust (kept in this browser only)
const RELICS = [
  { id: "purse", name: "Startpung", desc: "+30 mønter, når du starter", cost: 20 },
  { id: "heart", name: "Hårdfør", desc: "+6 liv", cost: 25 },
  { id: "edge", name: "Skarp", desc: "+4 % skade", cost: 30 },
  { id: "luck", name: "Heldig", desc: "+5 % mønter", cost: 30 },
];
const RELIC_MAX = 10;
let relics = { dust: 0, lv: {} };
try { relics = Object.assign(relics, JSON.parse(localStorage.getItem("slash.relics") || "{}")); relics.lv ||= {}; } catch (e) {}
const saveRelics = () => { try { localStorage.setItem("slash.relics", JSON.stringify(relics)); } catch (e) {} };
const rl = (id) => relics.lv[id] || 0;
const relicCost = (r) => r.cost * (rl(r.id) + 1);
const restat = () => { const old = S.maxHp; S = stats(P.n, P.weapon, P.armor); S.maxHp += 6 * rl("heart"); S.damage *= 1 + 0.04 * rl("edge"); S.coinMult *= 1 + 0.05 * rl("luck"); if (S.maxHp > old) P.hp += S.maxHp - old; P.hp = Math.min(P.hp, S.maxHp); };
const G = {
  scene, camera, world: null, player: P, mobs: [], hazards: [], time: 0, day: 1, tod: 25, night: false, paused: true, started: false,
  worldIdx: 0, theme: WORLDS[0], mode: "solo", myId: "host", hearts: { got: [], placed: [], lit: false }, diffKey: "normal", diff: DIFFICULTY.normal, remotes: {}, stats: { kills: 0, bosses: 0, chests: 0, coins: 0 },
  get isHost() { return G.mode !== "client"; },
  // monsters grow with the day, the world and (a little) with the strongest player's power-ups, so upgrades still matter but you do not one-shot everything
  mobLevel() { const d = G.day - 1 + (G.night ? 0.6 : 0), w = G.theme.mult, pc = Math.min(120, G.topPowerups()), grow = 1 + 0.012 * pc; return { hp: (1 + 0.45 * d) * G.diff.hp * w * grow, dmg: (1 + 0.2 * d) * G.diff.dmg * (0.6 + 0.4 * w) * (1 + 0.006 * pc), coins: (1 + 0.25 * d) * G.diff.coins * w }; },
  topPowerups() { let top = Object.values(P.n).reduce((a, b) => a + b, 0); for (const r of Object.values(G.remotes)) top = Math.max(top, r.pc || 0); return top; },
  targets() { const list = [{ id: G.myId, pos: P.pos, yaw: P.yaw, alive: !P.dead && G.started }]; for (const [id, r] of Object.entries(G.remotes)) list.push({ id, pos: r.pos, yaw: r.yaw, alive: !r.dead }); return list; },
  posOf(id) { return id === G.myId ? P.pos : G.remotes[id]?.pos; },
};
const online = () => G.mode !== "solo";

// ---------------------------------------------------------------- particles (one instanced mesh of little cubes)
const MAXP = 500, parts = [], pMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), new THREE.MeshBasicMaterial(), MAXP);
pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); pMesh.count = 0; pMesh.frustumCulled = false; scene.add(pMesh);
const pCol = new THREE.Color(), pM4 = new THREE.Matrix4(), pQ = new THREE.Quaternion(), pS = new THREE.Vector3(), pV = new THREE.Vector3();
G.burst = (x, y, z, color, n = 10, speed = 5) => { for (let i = 0; i < n && parts.length < MAXP; i++) parts.push({ x, y, z, vx: (Math.random() - 0.5) * speed, vy: Math.random() * speed, vz: (Math.random() - 0.5) * speed, life: 0.5 + Math.random() * 0.5, color }); };
function updateParticles(dt) {
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; } p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
  parts.forEach((p, i) => { pS.setScalar(Math.min(1, p.life * 2)); pV.set(p.x, p.y, p.z); pM4.compose(pV, pQ, pS); pMesh.setMatrixAt(i, pM4); pMesh.setColorAt(i, pCol.setHex(p.color)); });
  pMesh.count = parts.length; pMesh.instanceMatrix.needsUpdate = true; if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
}
let shakeA = 0, hitStop = 0;
// a split-second freeze when a hard blow lands, so it feels heavy
G.hitStop = (s) => { hitStop = Math.max(hitStop, s); };
G.shake = (a) => { shakeA = Math.max(shakeA, a); };

// ---------------------------------------------------------------- the weapon in your hand
const hand = new THREE.Group(); camera.add(hand); hand.scale.setScalar(0.5);
const handPivot = new THREE.Group(); hand.add(handPivot);
function buildWeapon() {
  handPivot.clear();
  const R = P.ranged;
  if (P.slot === "ranged" && R) {
    const m = makeWeapon(R);
    if (R.type === "bow") { m.position.set(-0.55, 0.45, 0.1); m.rotation.set(0, 0, 0.12); handPivot.add(m); return; }
    if (R.type === "crossbow" && m) { m.rotation.set(0, Math.PI, 0); const box = new THREE.Box3().setFromObject(m), len = box.max.z - box.min.z; m.scale.multiplyScalar(1.6 / len); m.position.set(-0.3, 0.3, 0.2); handPivot.add(m); return; }
    if (R.type === "wand" && m) { const box = new THREE.Box3().setFromObject(m), len = box.max.y - box.min.y; m.scale.multiplyScalar((R.model === "staff" ? 1.9 : 1.0) / len); m.rotation.set(-0.9, 0, 0); m.position.set(-0.2, 0.1, 0); handPivot.add(m); const tip = new THREE.Object3D(); tip.position.set(0, len * 0.95, 0); m.add(tip); handPivot.userData.tip = tip; return; }
    return;
  }
  const w = P.weapon;
  // the real model, scaled so the swing reach looks the same for every weapon; axe and hammer heads turned so the edge leads the blow
  const model = makeWeapon(w);
  if (model) {
    const box = new THREE.Box3().setFromObject(model), len = box.max.y - box.min.y; model.scale.multiplyScalar((w.len + 0.35) / len); model.position.y = -0.1;
    if (w.type === "axe") model.rotation.y = -1.0; // the edge leads the chop, turned just enough that you still see the axe head
    else if (w.type === "hammer") model.rotation.y = -Math.PI / 2;
    handPivot.add(model); return;
  }
  const mat = new THREE.MeshLambertMaterial({ color: w.color, emissive: w.glow || 0x000000, flatShading: true }), grip = new THREE.MeshLambertMaterial({ color: 0x4a2e1a });
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, w.axe ? 0.9 : 0.24, 0.06), grip); handle.position.y = w.axe ? 0.3 : 0; handPivot.add(handle);
  if (w.axe) { const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.05), mat); head.position.set(0.16, 0.7, 0); handPivot.add(head); }
  else {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.08), new THREE.MeshLambertMaterial({ color: 0x6b5a3a })); guard.position.y = 0.14;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, w.len, 0.025), mat); blade.position.y = 0.16 + w.len / 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.057, 0.14, 4), mat); tip.position.y = 0.16 + w.len + 0.07; tip.rotation.y = Math.PI / 4;
    handPivot.add(guard, blade, tip);
  }
}
buildWeapon();
// ---------------------------------------------------------------- a glowing trail behind the blade while you swing
const TRAIL = 14, trailPts = [], trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(TRAIL * 2 * 3), 3));
trailGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(TRAIL * 2 * 3), 3));
{ const idx = []; for (let i = 0; i < TRAIL - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } trailGeo.setIndex(idx); }
const trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
trail.frustumCulled = false; trail.renderOrder = 6; camera.add(trail);
const tipW = new THREE.Vector3(), baseW = new THREE.Vector3();
function updateTrail() {
  const swinging = P.slot === "melee" && (P.swingT >= 0 || P.spin > 0 || P.dash > 0) && !P.dead;
  const w = handPivot.children[0];
  if (swinging && w) {
    const len = (P.weapon.len || 1) * 0.5 + 0.2;
    tipW.set(0, len * 2, 0); baseW.set(0, len * 0.9, 0); w.localToWorld(tipW); w.localToWorld(baseW); camera.worldToLocal(tipW); camera.worldToLocal(baseW);
    trailPts.unshift([tipW.clone(), baseW.clone()]); if (trailPts.length > TRAIL) trailPts.pop();
  } else if (trailPts.length) trailPts.pop();
  const pos = trailGeo.attributes.position.array, col = trailGeo.attributes.color.array, heavy = P.swingType === "heavy";
  const c = heavy ? [1, 0.7, 0.3] : P.weapon.glow ? [0.6, 0.9, 1] : [0.85, 0.9, 1];
  for (let i = 0; i < TRAIL; i++) {
    const p = trailPts[Math.min(i, trailPts.length - 1)], f = trailPts.length ? (1 - i / TRAIL) * (heavy ? 0.9 : 0.55) : 0;
    if (!p) { pos.fill(0); break; }
    pos.set([p[0].x, p[0].y, p[0].z, p[1].x, p[1].y, p[1].z], i * 6); col.set([c[0] * f, c[1] * f, c[2] * f, 0, 0, 0], i * 6);
  }
  trailGeo.attributes.position.needsUpdate = true; trailGeo.attributes.color.needsUpdate = true; trail.visible = trailPts.length > 1;
}
// ---------------------------------------------------------------- third person: your own knight, and a camera over the shoulder
let avatar = null, avatarWid = "", avatarSw = 0, camDist = 4.6;
const camWant = new THREE.Vector3(), camHead = new THREE.Vector3();
function placeThirdCamera(dt) {
  const back = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(P.pitch, P.yaw, 0, "YXZ")), right = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(0, P.yaw, 0));
  camHead.set(P.pos.x, P.pos.y + (P.dead ? 0.8 : 1.75), P.pos.z).addScaledVector(right, 0.55);
  // pull in when a tree, wall or hill is in the way
  let d = 4.6;
  for (let t = 0.4; t <= 4.6; t += 0.3) { camWant.copy(camHead).addScaledVector(back, t); if (world.solidAt(camWant.x, camWant.y, camWant.z) || world.canopyAt(camWant.x, camWant.y, camWant.z) || camWant.y < world.height(camWant.x, camWant.z) + 0.3) { d = Math.max(0.6, t - 0.4); break; } }
  camDist += (d - camDist) * Math.min(1, dt * (d < camDist ? 20 : 4));
  camera.position.copy(camHead).addScaledVector(back, camDist);
  camera.position.x += (Math.random() - 0.5) * shakeA * 0.5; camera.position.y += (Math.random() - 0.5) * shakeA * 0.5;
  camera.rotation.set(P.pitch, P.yaw, 0);
}
function updateAvatar(dt, moving, sprint) {
  const want = settings.view === "third" && G.started;
  if (!want) { if (avatar) avatar.visible = false; return; }
  if (!avatar) { avatar = makeCharacter("knight", { height: 1.85, plume: 0xe0a020 }); scene.add(avatar); avatarWid = ""; }
  avatar.visible = true; if (!avatar.parent) scene.add(avatar); // a new island clears the scene
  const shield = avatar.getObjectByName("Round_Shield"); if (shield) shield.visible = P.armor.id !== "none";
  const wid = P.slot === "ranged" && P.ranged ? P.ranged.id : P.weapon.id;
  if (wid !== avatarWid) { avatarWid = wid; holdWeapon(avatar, P.slot === "ranged" && P.ranged ? P.ranged : P.weapon); }
  avatar.position.set(P.pos.x, P.pos.y, P.pos.z); avatar.rotation.y = P.yaw + (P.spin > 0 ? G.time * 18 : 0);
  const a = avatar.userData.anim;
  if (P.dead) { if (!avatar.userData.down) { avatar.userData.down = true; a.once("death", { hold: true }); } }
  else {
    if (avatar.userData.down) { avatar.userData.down = false; a.once("spawn"); }
    if (P.swings !== avatarSw) { avatarSw = P.swings; a.once(P.slot === "ranged" ? (P.ranged && P.ranged.type === "wand" ? "cast" : "shoot") : P.swingType === "heavy" ? "heavy" : P.swingType === "slash" ? "slash" : "attack", { speed: 1.4 }); }
    if (P.roll > 0 && !avatar.userData.rolling) { avatar.userData.rolling = true; a.once("jump", { speed: 1.7 }); } else if (P.roll <= 0) avatar.userData.rolling = false;
    a.loop(P.charging && P.slot === "ranged" ? "aim" : moving ? (sprint ? "run" : "run") : P.slot === "ranged" ? "aim" : "idle", moving ? (sprint ? 1.4 : 1) : 1);
  }
  a.update(dt);
}
function animateHand(moving) {
  const bob = moving && P.onGround ? Math.sin(G.time * 11) * 0.025 : 0;
  hand.position.set(0.42, -0.38 + bob, -0.7); hand.visible = !P.dead && settings.view !== "third";
  const HEAVY = heavyTime();
  const RT = P.slot === "ranged" && P.ranged ? P.ranged.type : null;
  if (RT === "bow") {
    const b = handPivot.children[0]?.userData.bow, draw = P.charging ? Math.min(1, P.chargeT / P.ranged.draw) : 0;
    if (b) b.string.position.x = b.endX - draw * 0.4;
    handPivot.rotation.set(0, 0, 0); handPivot.position.set(0, 0, draw * 0.1); return;
  }
  if (RT === "wand") { const k = P.attackCd > 0 ? Math.max(0, P.attackCd / rangedTime()) : 0; handPivot.rotation.set(-k * 0.6, 0, 0); handPivot.position.set(0, 0, k * 0.1); return; }
  if (P.charging && P.slot === "melee") {
    // raising the weapon for an overhead blow
    const e = Math.min(1, P.chargeT / HEAVY), full = e >= 1 ? Math.sin(G.time * 30) * 0.02 : 0; // raised over the head
    handPivot.rotation.set(-0.7 + e * 1.3 + full, 0, 0.35 - e * 0.25); handPivot.position.set(-e * 0.2, e * 0.3, e * 0.1); return;
  }
  if (RT === "crossbow") { handPivot.rotation.set(0, 0, 0); handPivot.position.set(0, P.attackCd > 0 ? -0.08 * Math.max(0, P.attackCd / S.attackTime) : 0, 0); return; }
  if (P.spin > 0) { handPivot.rotation.set(-1.5, G.time * 18, 0.4); handPivot.position.set(-0.3, 0, -0.2); return; }
  if (P.dash > 0) { handPivot.rotation.set(-1.6, 0, 0.2); handPivot.position.set(-0.3, 0.1, -0.5); return; }
  if (P.swingT >= 0) {
    const t = P.swingT, k = t < 0.45 ? t / 0.45 : 1 - (t - 0.45) / 0.55, e = 1 - (1 - k) * (1 - k);
    if (P.swingType === "heavy") { handPivot.rotation.set(0.6 - e * 2.9, 0, 0.1); handPivot.position.set(-0.2 + e * 0.05, 0.3 - e * 0.6, 0.1 - e * 0.4); }        // overhead: from high above down in front
    else if (P.swingType === "smash") { handPivot.rotation.set(0.3 - e * 2.6, 0, 0.15); handPivot.position.set(-e * 0.15, 0.25 - e * 0.55, -e * 0.3); }              // hammer: a big blow from above
    else if (P.swingType === "stab") { handPivot.rotation.set(-1.45, 0, 0.1); handPivot.position.set(-0.15, -0.05, -e * 0.7); }                                  // dagger: a quick stab forward
    else if (P.swingType === "chop") { handPivot.rotation.set(-0.2 - e * 2.0, e * 0.2, 0.3 - e * 0.2); handPivot.position.set(-e * 0.2, 0.15 - e * 0.4, -e * 0.25); } // axe: a downward chop
    else { handPivot.rotation.set(-0.7 - e * 1.1, e * 0.5, 0.35 + e * 1.0); handPivot.position.set(-e * 0.5, e * 0.1, -e * 0.25); }                                // sword: a diagonal slash
  } else { handPivot.rotation.set(-0.7, 0, 0.35); handPivot.position.set(0, 0, 0); }
}

// ---------------------------------------------------------------- coins on the ground (each player has their own copy of every drop)
const coinG = new THREE.CylinderGeometry(0.22, 0.22, 0.06, 10); coinG.rotateX(Math.PI / 2);
const coinM = new THREE.MeshLambertMaterial({ color: 0xffcc33, emissive: 0x553300 });
const coins = [];
function dropCoins(x, y, z, value) {
  value = Math.max(1, Math.round(value)); const n = Math.min(8, Math.ceil(value / 4));
  for (let i = 0; i < n; i++) {
    const v = Math.floor(value / n) + (i < value % n ? 1 : 0); if (v <= 0) continue;
    const mesh = prop("coin", { height: 0.42 }) || new THREE.Mesh(coinG, coinM); mesh.position.set(x, y + 1, z); scene.add(mesh);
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
    if (d < S.magnet && c.age > 0.4 && !P.dead) { const sp = 6 + (S.magnet - d) * 4; c.x += (dx / d) * sp * dt; c.y += (dy / d) * sp * dt; c.z += (dz / d) * sp * dt; }
    else { const g = world.height(c.x, c.z) + 0.3; c.vy -= 20 * dt; c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt; if (c.y < g) { c.y = g; c.vy = 0; c.vx *= 0.8; c.vz *= 0.8; } }
    c.mesh.position.set(c.x, c.y + Math.sin(c.t * 3) * 0.08, c.z); c.mesh.rotation.y = c.t * 3;
    if (d < 0.9 && c.age > 0.25 && !P.dead) { P.coins += c.value; G.stats.coins += c.value; scene.remove(c.mesh); coins.splice(i, 1); if (coinSoundT <= 0) { sfx.coin(); coinSoundT = 0.05; } }
    else if (c.age > 120) { scene.remove(c.mesh); coins.splice(i, 1); }
  }
}
// apples: walk over one to eat it (each player has their own apples)
function updateApples() {
  if (P.dead || P.hp >= S.maxHp) return;
  const L = world.appleList;
  for (let i = 0; i < L.length; i++) {
    const a = L[i]; if (a.taken) continue;
    if (Math.abs(a.x - P.pos.x) < 1.1 && Math.abs(a.z - P.pos.z) < 1.1 && Math.abs(a.y - P.pos.y) < 2) {
      world.takeApple(i); const heal = 15 * S.heal; P.hp = Math.min(S.maxHp, P.hp + heal); sfx.eat();
      floatText("+" + Math.round(heal), new THREE.Vector3(P.pos.x, P.pos.y + 1.8, P.pos.z), "#7dff8a"); G.burst(a.x, a.y, a.z, 0xd8302a, 6, 3);
      if (P.hp >= S.maxHp) return;
    }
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

// ---------------------------------------------------------------- hurting monsters (host) and the player (everyone, their own)
const tv = new THREE.Vector3();
G.hurtMob = (m, dmg, opts = {}) => {
  if (m.dead || m.dying || (m.hidden && !opts.dot)) return;
  if (m.def.shield && !m.shieldBroken && opts.from && !opts.dot) {
    const fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw), ax = opts.from[0] - m.x, az = opts.from[1] - m.z, d = Math.hypot(ax, az) || 1;
    if ((ax * fx + az * fz) / d > 0.2) {
      if (opts.heavy) { breakShield(m); sfx.slam([m.x, m.z]); G.burst(m.x, m.y + 1.2, m.z, 0x8a6a4a, 14, 5); if (opts.mine) floatText("Skjoldet knækker!", tv.set(m.x, m.y + m.h + 0.4, m.z), "#ffd23a", true); }
      else { dmg *= 0.1; if (opts.mine) floatText("Blokeret", tv.set(m.x, m.y + m.h + 0.4, m.z), "#9aa3ad"); sfx.deny(); }
    }
  }
  if (m.state === "stunned") dmg *= 1.5;
  m.hp -= dmg; m.aggro = true; if (opts.by) m.target = null;
  if (!opts.dot && !m.boss) {
    // the monster flinches; a heavy blow breaks its wind-up
    m.stagger = opts.heavy ? 0.45 : 0.2;
    const a = m.mesh.userData.anim; if (a && m.state !== "windup") a.once("hit");
    if (opts.heavy && (m.state === "windup" || m.state === "aim") && !m.elite) { m.state = "chase"; m.atkT = m.def.cd * 0.6; }
  }
  if (!opts.dot) { m.flash = 0.12; if (opts.mine) floatText(String(Math.round(dmg)), tv.set(m.x, m.y + m.h + 0.2, m.z), opts.crit ? "#ffd23a" : opts.color || "#fff", opts.crit); sfx.mobHurt([m.x, m.z]); }
  if (m.hp <= 0) G.killMob(m);
};
// host: a monster died; everyone gets coins and sees it fall
G.killMob = (m, opts = {}) => {
  if (m.dead) return; m.dead = true;
  const ev = { e: "kill", id: m.id, x: +m.x.toFixed(2), y: +m.y.toFixed(2), z: +m.z.toFixed(2), c: Math.round(m.coins * (G.blood && !m.boss ? 2 : 1)), b: m.boss ? 1 : 0, bx: opts.exploded ? 1 : 0 };
  if (m.tomb) {
    const kids = splitSlime(G, m); m.tomb.alive += kids.length - 1;
    if (m.tomb.alive <= 0) { const ch = world.addChest(m.tomb.x + 2, m.tomb.z + 2, "reward"); broadcast({ t: "ev", e: "add", chests: [chestSpec(ch)], tombs: [] }); bannerAll(`${TOMB_TYPES[m.tomb.type].name} er besejret!`, "En gylden kiste er dukket op ved graven."); }
  } else splitSlime(G, m);
  if (m.mimicReward) { const ch = world.addChest(m.x, m.z, "reward"); broadcast({ t: "ev", e: "add", chests: [chestSpec(ch)], tombs: [] }); }
  if (m.boss && m.def.final) {
    clearHazards(G); broadcast({ t: "ev", e: "clearhz" });
    dieAnim(G, m, nearestTo(m));
    broadcast({ t: "ev", ...ev }); onKill(ev);
    setTimeout(() => { broadcast({ t: "ev", e: "win" }); win(); }, 2500); return;
  }
  if (m.boss) {
    if (!G.hearts.got.includes(m.type)) { G.hearts.got.push(m.type); const hv = { e: "heart", kind: m.type, got: G.hearts.got }; broadcast({ t: "ev", ...hv }); setTimeout(() => onHeart(hv), 1500); }
    clearHazards(G); broadcast({ t: "ev", e: "clearhz" });
    const a = world.addChest(m.x, m.z, "reward"), b = world.addChest(m.x + 2.5, m.z, "reward");
    broadcast({ t: "ev", e: "add", chests: [chestSpec(a), chestSpec(b)], tombs: [] });
    bannerAll(`${m.def.name} er besejret!`, "To gyldne kister venter.");
  }
  dieAnim(G, m, nearestTo(m));
  broadcast({ t: "ev", ...ev }); onKill(ev);
};
function nearestTo(m) { let best = null, bd = 1e9; for (const t of G.targets()) { const d = Math.hypot(t.pos.x - m.x, t.pos.z - m.z); if (d < bd) { bd = d; best = t.pos; } } return best; }
function onKill(ev) {
  if (!G.isHost) { const m = G.mobs.find((x) => x.id === ev.id); if (m && !m.dying) dieAnim(G, m, nearestTo(m)); }
  dropCoins(ev.x, ev.y, ev.z, ev.c * S.coinMult); G.stats.kills++;
  G.burst(ev.x, ev.y + 0.8, ev.z, ev.b ? 0xffaa33 : 0xdddddd, ev.b ? 60 : 14, ev.b ? 10 : 5); sfx.mobDie([ev.x, ev.z]);
  if (ev.b) { G.stats.bosses++; sfx.victory(); clearHazards(G); }
}
G.hitPlayer = (id, dmg, src, name, cont) => {
  if (typeof id === "string" && id.startsWith("guard:")) { if (G.village) G.village.hurt(Number(id.slice(6)), cont ? dmg : dmg); return; }
  if (id === G.myId) return G.damagePlayer(dmg, src, name, cont);
  if (cont) { pendingHurt[id] = (pendingHurt[id] || 0) + dmg; pendingName[id] = name; return; }
  sendTo(id, { t: "ev", e: "hurt", d: dmg, src: src ? src.id : 0, n: name });
};
const pendingHurt = {}, pendingName = {};
function flushHurt() { for (const id of Object.keys(pendingHurt)) { if (pendingHurt[id] > 0.5) { sendTo(id, { t: "ev", e: "hurt", d: pendingHurt[id], src: 0, n: pendingName[id], c: 1 }); pendingHurt[id] = 0; } } }
G.damagePlayer = (amount, src, name, continuous) => {
  if (P.dead || !G.started || (G.creative && cheats.god)) return;
  if (!continuous && P.iframe > 0) return;
  amount *= S.armor; P.hp -= amount;
  if (!continuous) {
    P.iframe = 0.35; sfx.hurt(); hurtFlash(0.6); G.shake(0.25);
    const srcId = typeof src === "object" && src ? src.id : src;
    if (srcId && S.thorns > 0) hitMob(srcId, S.thorns, { color: "#9be36a" });
  } else hurtFlash(0.25);
  if (P.hp <= 0) {
    if (P.n.phoenix > 0) { P.n.phoenix--; restat(); P.hp = S.maxHp; P.iframe = 2; G.burst(P.pos.x, P.pos.y + 1, P.pos.z, 0xffa030, 50, 9); toast("Fønix-fjeren brænder op, og du rejser dig igen!", "good"); sfx.powerup("legendary"); renderPowerups(); }
    else die(name);
  }
};
let hurtA = 0;
function hurtFlash(a) { hurtA = Math.max(hurtA, a); }
// the local player's hit on a monster: the host applies it straight away, the others send it to the host
function hitMob(id, dmg, opts = {}) {
  const m = G.mobs.find((x) => x.id === id); if (!m) return;
  const from = [P.pos.x, P.pos.z];
  if (G.isHost) G.hurtMob(m, dmg, { ...opts, from, mine: true });
  else { m.flash = 0.12; floatText(String(Math.round(dmg)), tv.set(m.x, m.y + m.h + 0.2, m.z), opts.crit ? "#ffd23a" : opts.color || "#fff", opts.crit); sendHost({ t: "ev", e: "hit", id, d: dmg, fx: +P.pos.x.toFixed(1), fz: +P.pos.z.toFixed(1), hv: opts.heavy ? 1 : 0, f: opts.fire || 0, kx: opts.kx || 0, kz: opts.kz || 0 }); }
  if (opts.fire) { if (G.isHost) { m.burnT = 3; m.burnDps = opts.fire; } }
  if (opts.kx && G.isHost && !m.boss) { m.kx += opts.kx; m.kz += opts.kz; }
}

// ---------------------------------------------------------------- your sword swing
const fwd = new THREE.Vector3();
function attack() {
  if (P.attackCd > 0 || P.dead || !G.started || anyModal() || P.spin > 0 || P.dash > 0) return;
  if (P.slot === "ranged" && P.ranged) {
    if (P.ranged.type === "crossbow") { P.attackCd = rangedTime(); P.swings++; shootArrow(0, P.ranged, 1); sfx.shoot(); }
    else if (P.ranged.type === "wand") { P.attackCd = rangedTime(); P.swings++; castBolt(0); sfx.orb([P.pos.x, P.pos.z]); }
    return;
  }
  if (P.slot !== "melee") return;
  P.attackCd = S.attackTime; P.swingT = 0; P.swingHit = false; P.swings++; P.swingType = { sword: "slash", axe: "chop", hammer: "smash", dagger: "stab" }[P.weapon.type] || "slash"; sfx.swing();
}
const heavyTime = () => Math.max(0.45, S.attackTime * 1.1);
function heavyAttack() {
  if (P.dead || !G.started || anyModal() || P.spin > 0 || P.dash > 0) return;
  P.attackCd = S.attackTime * 1.5; P.swingT = 0; P.swingHit = false; P.swings++; P.swingType = "heavy"; sfx.special();
}
function shootLongbow(power) {
  if (!P.ranged || P.ranged.type !== "bow" || P.attackCd > 0) return;
  P.attackCd = 0.25; P.swings++; shootArrow(0, P.ranged, power); sfx.shoot();
}
function releaseCharge() {
  if (!P.charging) return; P.charging = false;
  if (P.slot === "melee") { if (P.chargeT >= heavyTime()) heavyAttack(); else if (P.attackCd > 0) P.queued = true; else attack(); } // a quick click during a swing comes right after it
  else if (P.slot === "ranged" && P.ranged && P.ranged.type === "bow" && P.chargeT > 0.12) shootLongbow(Math.min(1, P.chargeT / P.ranged.draw));
  P.chargeT = 0;
}
// ---------------------------------------------------------------- crossbow arrows (your own; they hit monsters and stick in trees)
const rangedTime = () => (P.ranged.time || 0.3) / (1 + 0.1 * (P.n.atkspd || 0));
const powerMult = () => 1 + 0.1 * (P.n.dmg || 0) + 0.25 * (P.n.giant || 0);
// ---------------------------------------------------------------- magic from a wand or staff: bolts that seek monsters and burst
const myBolts = [], boltG = new THREE.SphereGeometry(0.18, 8, 6);
// where you are aiming: straight ahead in first person; in third person, from you towards what the crosshair points at
const aimV = new THREE.Vector3(), aimP = new THREE.Vector3();
function aimDir(spread, fromY) {
  const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(P.pitch, P.yaw, 0, "YXZ"));
  if (settings.view === "third") {
    aimP.copy(camera.position);
    for (let i = 0; i < 160; i++) { aimP.addScaledVector(dir, 0.5); if (aimP.y < world.height(aimP.x, aimP.z) || world.solidAt(aimP.x, aimP.y, aimP.z) || G.mobs.some((m) => !m.dying && Math.hypot(m.x - aimP.x, m.z - aimP.z) < m.r + 0.2 && aimP.y > m.y && aimP.y < m.y + (m.hop || 0) + m.h)) break; }
    dir.copy(aimP).sub(aimV.set(P.pos.x, P.pos.y + fromY, P.pos.z)).normalize();
  }
  if (spread) dir.applyEuler(new THREE.Euler((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread * 2, 0));
  return dir;
}
function castBolt(spread) {
  const R = P.ranged, dir = aimDir(spread, 1.5);
  const mesh = new THREE.Mesh(boltG, new THREE.MeshBasicMaterial({ color: R.color })); scene.add(mesh);
  const pos = new THREE.Vector3(P.pos.x, P.pos.y + 1.5, P.pos.z).addScaledVector(dir, 0.8);
  myBolts.push({ pos, vel: dir.multiplyScalar(R.speed), mesh, life: 2.5, def: R, dmg: R.dmg * powerMult() });
}
function burstBolt(b, direct) {
  const R = b.def; G.burst(b.pos.x, b.pos.y, b.pos.z, R.color, 14, 5); sfx.zap([b.pos.x, b.pos.z]);
  const hit = [];
  for (const m of G.mobs) { if (m.dying || m.dead) continue; const d = Math.hypot(m.x - b.pos.x, m.z - b.pos.z); if (d < R.aoe + m.r && Math.abs(m.y + m.h / 2 - b.pos.y) < m.h + 1.5) hit.push(m); }
  for (const m of hit) { const crit = Math.random() < S.crit; hitMob(m.id, b.dmg * (m === direct ? 1 : 0.6) * (crit ? 2 : 1), { crit, fire: R.burn ? R.burn * powerMult() : 0, color: "#bfefff" }); }
  if (R.chain && direct) G.mobs.filter((m) => !m.dying && m !== direct && Math.hypot(m.x - direct.x, m.z - direct.z) < 10).slice(0, R.chain).forEach((m) => { lightning(m); hitMob(m.id, b.dmg * 0.7, { color: "#9fe0ff" }); });
}
function updateBolts(dt) {
  for (let i = myBolts.length - 1; i >= 0; i--) {
    const b = myBolts[i]; b.life -= dt;
    // gently turn towards the closest monster ahead
    let best = null, bd = 22; for (const m of G.mobs) { if (m.dying || m.dead) continue; const dx = m.x - b.pos.x, dz = m.z - b.pos.z, d = Math.hypot(dx, dz); if (d < bd && (dx * b.vel.x + dz * b.vel.z) / (d * Math.hypot(b.vel.x, b.vel.z) + 1e-6) > 0.85) { bd = d; best = m; } }
    if (best) { const sp = b.vel.length(); look3.set(best.x - b.pos.x, best.y + best.h * 0.5 - b.pos.y, best.z - b.pos.z).normalize().multiplyScalar(sp); b.vel.lerp(look3, Math.min(1, dt * 3)); }
    let done = b.life <= 0, direct = null;
    const steps = Math.max(1, Math.ceil((b.vel.length() * dt) / 0.3));
    for (let k = 0; k < steps && !done; k++) {
      b.pos.addScaledVector(b.vel, dt / steps);
      if (b.pos.y < world.height(b.pos.x, b.pos.z) || world.solidAt(b.pos.x, b.pos.y, b.pos.z)) done = true;
      for (const m of G.mobs) if (!m.dying && !m.dead && !m.hidden && m.state !== "under" && Math.hypot(m.x - b.pos.x, m.z - b.pos.z) < m.r + 0.4 && b.pos.y > m.y + (m.hop || 0) - 0.2 && b.pos.y < m.y + (m.hop || 0) + m.h + 0.3) { done = true; direct = m; break; }
    }
    b.mesh.position.copy(b.pos); b.mesh.scale.setScalar(1 + Math.sin(G.time * 30) * 0.2);
    if (done) { if (b.life > 0) burstBolt(b, direct); scene.remove(b.mesh); myBolts.splice(i, 1); }
  }
}
const look3 = new THREE.Vector3();
const myArrows = [], arrowG = new THREE.BoxGeometry(0.05, 0.05, 0.9), arrowM = new THREE.MeshBasicMaterial({ color: 0x5a3a1a }), arrowGlowM = new THREE.MeshBasicMaterial({ color: 0x9fe9ff });
function shootArrow(spread, def = P.ranged, power = 1) {
  const dir = aimDir(spread, 1.55);
  const mesh = new THREE.Mesh(arrowG, def.glow ? arrowGlowM : arrowM); scene.add(mesh);
  const pos = new THREE.Vector3(P.pos.x, P.pos.y + 1.55, P.pos.z).addScaledVector(dir, 0.6);
  const bow = def.draw !== undefined, speed = def.speed * (bow ? 0.4 + 0.6 * power : 1);
  const dmg = def.dmg * powerMult() * (bow ? 0.25 + 0.75 * power * power : 1);
  myArrows.push({ pos, vel: dir.multiplyScalar(speed), mesh, life: 3, stuck: false, hit: new Set(), dmg, grav: def.glow ? 3 : 6 });
}
function updateArrows(dt) {
  for (let i = myArrows.length - 1; i >= 0; i--) {
    const a = myArrows[i]; a.life -= dt;
    if (a.life <= 0) { scene.remove(a.mesh); myArrows.splice(i, 1); continue; }
    if (a.stuck) continue;
    a.vel.y -= a.grav * dt;
    const steps = Math.max(1, Math.ceil((a.vel.length() * dt) / 0.3));
    for (let k = 0; k < steps && !a.stuck; k++) {
      a.pos.addScaledVector(a.vel, dt / steps);
      if (a.pos.y < world.height(a.pos.x, a.pos.z) || world.solidAt(a.pos.x, a.pos.y, a.pos.z)) { a.stuck = true; a.life = 6; sfx.thunk([a.pos.x, a.pos.z]); break; }
      for (const m of G.mobs) {
        if (m.dying || m.dead || a.hit.has(m.id)) continue;
        const my = m.y + (m.hop || 0); if (m.hidden || m.state === "under" || m.state === "rumble") continue;
        if (Math.hypot(m.x - a.pos.x, m.z - a.pos.z) < m.r + 0.35 && a.pos.y > my - 0.2 && a.pos.y < my + m.h + 0.3) {
          a.hit.add(m.id); const crit = Math.random() < S.crit, dmg = a.dmg * (crit ? 2 : 1);
          hitMob(m.id, dmg, { crit }); sfx.hit([m.x, m.z], crit); if (S.lifesteal) P.hp = Math.min(S.maxHp, P.hp + dmg * S.lifesteal);
          G.burst(a.pos.x, a.pos.y, a.pos.z, crit ? 0xffd23a : 0xff5544, 5, 3); a.life = 0; break;
        }
      }
    }
    a.mesh.position.copy(a.pos); a.mesh.lookAt(look3.copy(a.pos).add(a.vel));
  }
}
// ---------------------------------------------------------------- special attacks (right click): sword lunge, axe spin, crossbow volley
const SPECIAL_CD = 6;
function specialName() { if (P.slot === "ranged" && P.ranged) return P.ranged.type === "wand" ? "Magisk ring" : "Pileregn"; return { axe: "Snurretur", hammer: "Jordskælv" }[P.weapon.type] || "Fremstød"; }
function special() {
  if (P.specialCd > 0 || P.dead || anyModal()) return;
  if (P.slot === "ranged" && P.ranged) {
    if (P.ranged.type === "wand") { const y0 = P.yaw; for (let k = 0; k < 10; k++) { P.yaw = y0 + (k / 10) * Math.PI * 2; castBolt(0); } P.yaw = y0; sfx.special(); }
    else { for (let k = 0; k < 6; k++) shootArrow(0.12, P.ranged, 1); sfx.shoot(); }
    P.specialCd = SPECIAL_CD; return;
  }
  const type = P.weapon.type;
  sfx.special(); P.specialCd = SPECIAL_CD + (type === "axe" || type === "hammer" ? 1 : 0); P.swings++;
  if (type === "axe") { P.spin = 1.0; P.spinTick = 0; }
  else if (type === "hammer") {
    // jump and land: everything around is thrown away
    P.vel.y = 7; P.quakeLand = true;
  }
  else { P.dash = type === "dagger" ? 0.22 : 0.28; P.dashHit.clear(); }
}
function updateSpecial(dt) {
  P.specialCd -= dt;
  if (P.spin > 0) {
    P.spin -= dt; P.spinTick -= dt;
    if (P.spinTick <= 0) {
      P.spinTick = 0.2; sfx.swing();
      for (const m of G.mobs) if (!m.dying && !m.dead && Math.hypot(m.x - P.pos.x, m.z - P.pos.z) < S.range + 0.6 + m.r) { const crit = Math.random() < S.crit; hitMob(m.id, S.damage * 0.6 * (crit ? 2 : 1), { crit }); }
      G.burst(P.pos.x, P.pos.y + 1, P.pos.z, 0xdddddd, 6, 6);
    }
  }
  if (P.dash > 0) {
    P.dash -= dt; const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
    P.vel.x = fx * 24; P.vel.z = fz * 24; P.iframe = Math.max(P.iframe, 0.1);
    for (const m of G.mobs) if (!m.dying && !m.dead && !P.dashHit.has(m.id) && Math.hypot(m.x - P.pos.x, m.z - P.pos.z) < 2 + m.r) { P.dashHit.add(m.id); const crit = Math.random() < S.crit; hitMob(m.id, S.damage * 1.6 * (crit ? 2 : 1), { crit, kx: fx * 6, kz: fz * 6 }); sfx.hit([m.x, m.z], crit); }
  }
}
// ---------------------------------------------------------------- companions: a wolf pup that bites, a little dragon that shoots fire
const PETS = [
  { id: "wolfpup", name: "Ulvehvalp", price: 600, dmg: 12, cd: 0.9, range: 1.8, desc: "Løber hen og bider de monstre, du slås med." },
  { id: "dragon", name: "Lille drage", price: 2200, dmg: 26, cd: 1.4, range: 14, desc: "Flyver ved din skulder og skyder ildkugler." },
];
function petMesh(id) {
  const g = new THREE.Group();
  if (id === "wolfpup") {
    const fur = new THREE.MeshLambertMaterial({ color: 0x9a8a78, flatShading: true });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.7), fur); body.position.y = 0.45;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.32), fur); head.position.set(0, 0.6, -0.45);
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: 0x222222 })); eyes.position.set(0, 0.65, -0.62);
    for (const [x, z] of [[-0.12, -0.25], [0.12, -0.25], [-0.12, 0.25], [0.12, 0.25]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.08), fur); l.position.set(x, 0.16, z); g.add(l); }
    g.add(body, head, eyes);
  } else {
    const scale = new THREE.MeshLambertMaterial({ color: 0xc23b2b, flatShading: true }), wingM = new THREE.MeshLambertMaterial({ color: 0xff8a50, side: THREE.DoubleSide });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), scale); body.scale.set(1, 0.9, 1.5);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.3), scale); head.position.set(0, 0.12, -0.38);
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.35), wingM); wl.position.set(-0.4, 0.1, 0); wl.rotation.y = 0.3;
    const wr = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.35), wingM); wr.position.set(0.4, 0.1, 0); wr.rotation.y = -0.3;
    g.add(body, head, wl, wr); g.userData.wings = [wl, wr];
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return g;
}
let pet = null;
function setPet(id) {
  if (pet) scene.remove(pet.mesh);
  P.pet = id; const def = PETS.find((p) => p.id === id);
  pet = { def, mesh: petMesh(id), x: P.pos.x + 1.5, z: P.pos.z + 1.5, y: P.pos.y, cd: 0, t: 0 }; scene.add(pet.mesh);
}
const petBolts = [];
function updatePet(dt) {
  for (let i = petBolts.length - 1; i >= 0; i--) { const b = petBolts[i]; b.t += dt / 0.3; const tm = G.mobs.find((m) => m.id === b.id); const tx = tm ? tm.x : b.tx, tz = tm ? tm.z : b.tz, ty = tm ? tm.y + tm.h * 0.6 : b.ty; b.mesh.position.set(b.x + (tx - b.x) * b.t, b.y + (ty - b.y) * b.t, b.z + (tz - b.z) * b.t); if (b.t >= 1) { scene.remove(b.mesh); petBolts.splice(i, 1); if (tm && !tm.dying) { hitMob(tm.id, b.dmg, { color: "#ffb070" }); G.burst(tx, ty, tz, 0xff7a2a, 8, 3); } } }
  if (!pet) return;
  pet.t += dt; pet.cd -= dt;
  const dmg = pet.def.dmg * (1 + 0.1 * (P.n.dmg || 0)) * G.theme.mult;
  // the closest monster that is fighting near you
  let tgt = null, bd = 14;
  for (const m of G.mobs) { if (m.dying || m.dead) continue; const d = Math.hypot(m.x - P.pos.x, m.z - P.pos.z); if (d < bd && (m.aggro || m.boss || d < 6)) { bd = d; tgt = m; } }
  let gx = P.pos.x + Math.sin(P.yaw + 2.3) * 1.6, gz = P.pos.z + Math.cos(P.yaw + 2.3) * 1.6;
  if (pet.def.id === "wolfpup" && tgt && !P.dead) { gx = tgt.x; gz = tgt.z; if (Math.hypot(tgt.x - pet.x, tgt.z - pet.z) < pet.def.range + tgt.r && pet.cd <= 0) { pet.cd = pet.def.cd; hitMob(tgt.id, dmg, { color: "#d8c8b0" }); sfx.mobHurt([tgt.x, tgt.z]); } }
  if (pet.def.id === "dragon" && tgt && !P.dead && pet.cd <= 0 && Math.hypot(tgt.x - pet.x, tgt.z - pet.z) < pet.def.range) {
    pet.cd = pet.def.cd; const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff8a2a })); scene.add(m);
    petBolts.push({ mesh: m, x: pet.x, y: pet.y, z: pet.z, tx: tgt.x, ty: tgt.y + 1, tz: tgt.z, id: tgt.id, dmg, t: 0 }); sfx.fire([pet.x, pet.z]);
  }
  const dx = gx - pet.x, dz = gz - pet.z, d = Math.hypot(dx, dz), speed = d > 30 ? 60 : 9;
  if (d > 0.4) { const st = Math.min(d, speed * dt); pet.x += (dx / d) * st; pet.z += (dz / d) * st; pet.mesh.rotation.y = Math.atan2(-dx, -dz); }
  pet.y = world.height(pet.x, pet.z) + (pet.def.id === "dragon" ? 2.2 + Math.sin(pet.t * 3) * 0.2 : 0);
  pet.mesh.position.set(pet.x, pet.y, pet.z);
  if (pet.mesh.userData.wings) { const f = Math.sin(pet.t * 14) * 0.6; pet.mesh.userData.wings[0].rotation.z = f; pet.mesh.userData.wings[1].rotation.z = -f; }
  else pet.mesh.position.y += d > 0.4 ? Math.abs(Math.sin(pet.t * 12)) * 0.08 : 0;
}
// ---------------------------------------------------------------- map markers: G marks the spot you look at, for you and your friends
const pings = [];
function placePing() {
  const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(P.pitch, P.yaw, 0, "YXZ")), p = camera.position.clone();
  for (let i = 0; i < 300; i++) { p.addScaledVector(dir, 0.6); if (p.y < world.height(p.x, p.z) || world.solidAt(p.x, p.y, p.z)) break; }
  const ev = { e: "ping", x: +p.x.toFixed(1), z: +p.z.toFixed(1), by: G.myId, name: P.name };
  if (G.mode === "client") sendHost({ t: "ev", ...ev }); else { broadcast({ t: "ev", ...ev }); onPing(ev); }
}
function onPing(ev) {
  const y = world.height(ev.x, ev.z), g = new THREE.Group(); g.position.set(ev.x, y, ev.z);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 40, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0x5fe0ff, transparent: true, opacity: 0.5, depthWrite: false })); beam.position.y = 20;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.08, 6, 20), new THREE.MeshBasicMaterial({ color: 0x5fe0ff })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.2;
  const tag = nameTag(ev.name || "Markør"); tag.position.y = 3; g.add(beam, ring, tag); scene.add(g);
  pings.push({ x: ev.x, z: ev.z, mesh: g, t: 15 }); while (pings.length > 6) { scene.remove(pings[0].mesh); pings.shift(); }
  sfx.pick ? sfx.pick() : sfx.coin(); if (ev.by !== G.myId) toast(`${ev.name} satte en markør (se kortet).`);
}
function updatePings(dt) { for (let i = pings.length - 1; i >= 0; i--) { const p = pings[i]; p.t -= dt; p.mesh.children[1].scale.setScalar(1 + Math.sin(G.time * 6) * 0.2); if (p.t <= 0) { scene.remove(p.mesh); pings.splice(i, 1); } } }
// ---------------------------------------------------------------- dodge roll: Ctrl, or tap a direction twice
function tryRoll(dirKey) {
  if (P.roll > 0 || P.dead || anyModal() || P.stamina < 25 || !P.onGround) return;
  const f = dirKey ? (dirKey === "w" ? 1 : dirKey === "s" ? -1 : 0) : (keys.w ? 1 : 0) - (keys.s ? 1 : 0), s = dirKey ? (dirKey === "d" ? 1 : dirKey === "a" ? -1 : 0) : (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
  P.rollDir.set(s, 0, -f); if (P.rollDir.lengthSq() === 0) P.rollDir.set(0, 0, 1);
  P.rollDir.normalize().applyAxisAngle(THREE.Object3D.DEFAULT_UP, P.yaw);
  P.roll = 0.35; P.stamina -= 25; P.staminaT = 0.9; P.iframe = Math.max(P.iframe, 0.4); sfx.roll();
}
function swingHits() {
  P.swingHit = true;
  fwd.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
  if (P.swingType === "heavy") {
    const wt = P.weapon.type, splashR = wt === "hammer" ? 4 : wt === "axe" ? 3 : wt === "dagger" ? 1.4 : 2.4;
    const ix = P.pos.x + fwd.x * 2, iz = P.pos.z + fwd.z * 2; sfx.slam([ix, iz]); G.shake(wt === "hammer" ? 0.55 : 0.3); G.burst(ix, world.height(ix, iz) + 0.2, iz, 0xc9b48a, wt === "hammer" ? 40 : 22, 7);
    for (const m of G.mobs) {
      if (m.dying || m.dead) continue;
      const dx = m.x - P.pos.x, dz = m.z - P.pos.z, d = Math.hypot(dx, dz), dot = d > 0.01 ? (dx * fwd.x + dz * fwd.z) / d : 1;
      const direct = d < S.range + 0.8 + m.r && dot > 0.55, splash = Math.hypot(m.x - ix, m.z - iz) < splashR + m.r;
      if (!direct && !splash) continue;
      const crit = Math.random() < S.crit, dmg = S.damage * (direct ? 2.6 : 0.9) * (crit ? 2 : 1), kb = m.boss ? 1 : wt === "hammer" ? 14 : 7;
      hitMob(m.id, dmg, { crit, heavy: true, fire: S.fire ? S.fire * (1 + 0.1 * (P.n.dmg || 0)) : 0, kx: (dx / (d || 1)) * kb, kz: (dz / (d || 1)) * kb }); sfx.hit([m.x, m.z], crit);
      if (S.lifesteal) P.hp = Math.min(S.maxHp, P.hp + dmg * S.lifesteal);
    }
    G.hitStop(0.09);
    return;
  }
  const hits = [];
  for (const m of G.mobs) {
    if (m.dying || m.dead) continue;
    const dx = m.x - P.pos.x, dz = m.z - P.pos.z, d = Math.hypot(dx, dz), reach = S.range + m.r;
    if (d > reach) continue;
    const dot = d > 0.01 ? (dx * fwd.x + dz * fwd.z) / d : 1;
    if (dot < 0.45 && d > m.r + 0.6) continue;
    const my = m.y + (m.hop || 0); if (m.hidden || m.state === "under" || m.state === "rumble") continue;
    if (P.pos.y - my > 2.5 || my - P.pos.y > m.h + 1) continue;
    hits.push(m);
  }
  if (!hits.length) return;
  P.hitCount++; G.hitStop(P.weapon.type === "hammer" ? 0.07 : 0.035);
  for (const m of hits) {
    const crit = Math.random() < S.crit, dmg = S.damage * (crit ? 2 : 1), d = Math.hypot(m.x - P.pos.x, m.z - P.pos.z) || 1, kb = (m.type === "troll" || m.type === "guardian" || m.boss ? 1.5 : 5) * (P.weapon.type === "hammer" ? 2.2 : P.weapon.type === "dagger" ? 0.4 : 1);
    hitMob(m.id, dmg, { crit, heavy: P.weapon.type === "hammer", fire: S.fire ? S.fire * (1 + 0.1 * (P.n.dmg || 0)) : 0, kx: ((m.x - P.pos.x) / d) * kb, kz: ((m.z - P.pos.z) / d) * kb });
    sfx.hit([m.x, m.z], crit);
    if (S.lifesteal) P.hp = Math.min(S.maxHp, P.hp + dmg * S.lifesteal);
    G.burst(m.x, m.y + 1, m.z, crit ? 0xffd23a : 0xff5544, crit ? 10 : 5, 4);
  }
  if (S.quake && P.hitCount % 4 === 0) {
    sfx.slam([P.pos.x, P.pos.z]); G.burst(P.pos.x, P.pos.y + 0.2, P.pos.z, 0xb59a6a, 30, 9); G.shake(0.3);
    for (const m of [...G.mobs]) if (!m.dying && Math.hypot(m.x - P.pos.x, m.z - P.pos.z) < 5.5 + m.r) hitMob(m.id, S.damage * 0.6 * S.quake, { color: "#e0b070" });
  }
  if (S.storm && Math.random() < S.storm) {
    const near = G.mobs.filter((m) => !m.dying && Math.hypot(m.x - P.pos.x, m.z - P.pos.z) < 16).sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z)).slice(0, 3);
    for (const m of near) { lightning(m); hitMob(m.id, S.damage * 1.5, { color: "#9fe0ff" }); }
    if (near.length) sfx.zap([P.pos.x, P.pos.z]);
  }
}
const boltM = new THREE.LineBasicMaterial({ color: 0xbfefff }), bolts = [];
function lightning(m) {
  const pts = [];
  for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector3(m.x + (i && i < 8 ? (Math.random() - 0.5) * 1.5 : 0), m.y + 18 - (i / 8) * 18 + (i === 8 ? 0.8 : 0), m.z + (i && i < 8 ? (Math.random() - 0.5) * 1.5 : 0)));
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), boltM); scene.add(line); bolts.push({ line, t: 0.15 });
  G.burst(m.x, m.y + 1, m.z, 0x9fe0ff, 10, 6);
}

// ---------------------------------------------------------------- chests, tombstones and the smiths
const chestPrice = (c) => Math.round(chestDef(c.tier).price * S.chestMult);
const chestSpec = (c) => ({ id: c.id, x: +c.x.toFixed(2), z: +c.z.toFixed(2), tier: c.tier, mm: c.mimic ? 1 : 0 });
const tombSpec = (t) => ({ id: t.id, x: +t.x.toFixed(2), z: +t.z.toFixed(2), type: t.type, used: t.used ? 1 : 0 });
function nearestInteract() {
  let best = null, bd = 2.8;
  for (const c of world.chests) { if (c.open) continue; const d = Math.hypot(c.x - P.pos.x, c.z - P.pos.z); if (d < bd) { bd = d; best = { kind: "chest", c }; } }
  for (const t of world.tombs) { if (t.used) continue; const d = Math.hypot(t.x - P.pos.x, t.z - P.pos.z); if (d < bd + 0.4) { bd = d; best = { kind: "tomb", t }; } }
  for (const s of world.smiths) if (Math.hypot(s.x - P.pos.x, s.z + 0.8 - P.pos.z) < 3.4) best = { kind: "smith" };
  if (online()) for (const st of world.statues) if (Math.hypot(st.x - P.pos.x, st.z - P.pos.z) < 3) best = { kind: "statue", st };
  if (online()) for (const r of Object.values(G.remotes)) if (r.dead && Math.hypot(r.pos.x - P.pos.x, r.pos.z - P.pos.z) < 2.8) best = { kind: "revive", r };
  if (Math.hypot(world.lighthouse.x - P.pos.x, world.lighthouse.z - P.pos.z) < 8.5) best = { kind: "lighthouse" };
  if (merchant && Math.hypot(merchant.x - P.pos.x, merchant.z - P.pos.z) < 3.2) best = { kind: "merchant" };
  return best;
}
function interact() {
  const it = nearestInteract(); if (!it || P.dead) return;
  if (it.kind === "chest") {
    const c = it.c, price = chestPrice(c);
    if (P.coins < price) { sfx.deny(); toast(`Du mangler ${price - P.coins} mønter til ${chestDef(c.tier).name.toLowerCase()}n. Nak nogle monstre!`, "bad"); return; }
    if (G.isHost) hostOpenChest(c.id, G.myId); else sendHost({ t: "ev", e: "open", id: c.id });
  } else if (it.kind === "tomb") {
    if (G.isHost) hostWakeTomb(it.t.id, G.myId); else sendHost({ t: "ev", e: "tomb", id: it.t.id });
  } else if (it.kind === "smith") openShop();
  else if (it.kind === "merchant") openMerchant();
  else if (it.kind === "statue") {
    const down = Object.values(G.remotes).filter((r) => r.dead); if (!down.length) { toast("Der er ingen faldne holdkammerater at genoplive."); return; }
    const price = statuePrice(); if (P.coins < price) { sfx.deny(); toast(`Det koster ${price} mønter at genoplive ved statuen.`, "bad"); return; }
    P.coins -= price; sfx.powerup("rare"); const at = [it.st.v.x, it.st.v.y, it.st.v.z + 4];
    if (G.isHost) hostStatue(at, G.myId); else sendHost({ t: "ev", e: "statue", at });
  }
  else if (it.kind === "lighthouse") { if (G.isHost) hostLighthouse(G.myId); else sendHost({ t: "ev", e: "lh" }); }
}
// ---------------------------------------------------------------- the goal: three boss hearts in the lighthouse call the last boss; beat it to escape
const HEARTS = { colossus: { name: "Stenhjertet", color: 0xff9a2a }, witch: { name: "Skyggehjertet", color: 0xc06bff }, firetroll: { name: "Ildhjertet", color: 0xff4a1a } };
// ---------------------------------------------------------------- bringing fallen team mates back: hold E next to them, or pay at a village statue
const statuePrice = () => 40 + 20 * G.day;
const REVIVE_TIME = 3;
let reviveT = 0, reviveWho = null;
function updateRevive(dt) {
  const it = !P.dead && !anyModal() ? nearestInteract() : null;
  if (it?.kind === "revive" && keys.e) {
    if (reviveWho !== it.r.id) { reviveWho = it.r.id; reviveT = 0; }
    reviveT += dt;
    if (reviveT >= REVIVE_TIME) { reviveT = 0; reviveWho = null; sfx.powerup("epic"); if (G.isHost) hostRevive(it.r.id, G.myId, null); else sendHost({ t: "ev", e: "revive", id: it.r.id }); }
  } else { reviveT = 0; reviveWho = null; }
}
function hostRevive(id, by, at) {
  const ev = { e: "revived", id, by, at };
  if (id === G.myId) onRevived(ev); else sendTo(id, { t: "ev", ...ev });
}
function hostStatue(at, by) {
  for (const t of G.targets()) if (!t.alive && t.id !== by) hostRevive(t.id, by, at);
  bannerAll("Statuen lyser op", `${nameOf(by)} betalte for at bringe de faldne tilbage til landsbyen.`);
}
function onRevived(ev) {
  if (!P.dead) return;
  P.dead = false; P.hp = S.maxHp * 0.4; P.iframe = 3; if (ev.at) P.pos.set(ev.at[0], ev.at[1], ev.at[2]);
  banner("Du er tilbage!", ev.at ? `${nameOf(ev.by)} genoplivede dig ved statuen.` : `${nameOf(ev.by)} hjalp dig op.`); G.burst(P.pos.x, P.pos.y + 1, P.pos.z, 0xffe9a0, 30, 6);
}
function hostLighthouse(by) {
  const H = G.hearts;
  if (H.got.length > H.placed.length) { H.placed = H.got.slice(); const ev = { e: "placed", placed: H.placed, by }; broadcast({ t: "ev", ...ev }); onPlaced(ev); return; }
  if (H.placed.length === 3 && !H.lit && !G.mobs.some((m) => m.def.final)) {
    H.lit = true; const L = world.lighthouse;
    let x = L.x * 0.9, z = L.z * 0.9; for (let t = 0; t < 30 && !world.onLand(x, z, 0.8, 30); t++) { x *= 0.97; z *= 0.97; }
    spawnBoss(G, "warden", 1, x, z);
    const ev = { e: "lit", by }; broadcast({ t: "ev", ...ev }); onLit(ev);
  }
}
function onHeart(ev) {
  G.hearts.got = ev.got; const h = HEARTS[ev.kind];
  banner(`I fik ${h.name}!`, ev.got.length < 3 ? `Bring det til fyrtårnet ved kysten (hvidt på kortet). ${ev.got.length} af 3 hjerter.` : "Alle tre hjerter! Sæt dem i fyrtårnet, og tænd det.");
  sfx.powerup("legendary");
}
function onPlaced(ev) {
  G.hearts.placed = ev.placed; showSockets();
  if (Math.hypot(world.lighthouse.x - P.pos.x, world.lighthouse.z - P.pos.z) < 40) sfx.powerup("epic");
  toast(ev.placed.length < 3 ? `${nameOf(ev.by)} satte hjerterne i fyrtårnet. ${ev.placed.length} af 3.` : "Alle tre hjerter sidder i fyrtårnet. Tænd det, når I er klar til den sidste kamp.", "good");
}
function showSockets() { G.hearts.placed.forEach((k, i) => { const gem = world.lighthouse.sockets[i]; if (gem) { gem.visible = true; gem.material.color.setHex(HEARTS[k].color); } }); }
function onLit() {
  G.hearts.lit = true; const L = world.lighthouse; L.lamp.material.color.setHex(0xfff2a0); L.beam.intensity = 4;
  banner("Fyrtårnet er tændt!", `${bossName("warden")} stiger op af havet. Besejr den, og I slipper væk fra øen.`); sfx.roar([L.x, L.z]);
}
function win() {
  if (!$("dead").hidden) return;
  G.paused = true; document.exitPointerLock(); sfx.victory(); setMusic("off");
  $("dead-title").textContent = "I slap væk!";
  unlockWorld(G.worldIdx + 1);
  const next = WORLDS[G.worldIdx + 1];
  $("dead-by").textContent = `Fyrtårnet lyste jer hjem. Det tog ${G.day} ${G.day === 1 ? "dag" : "dage"} på ${G.diff.name.toLowerCase()}.` + (next ? ` Ny verden låst op: ${next.name}!` : " Du har klaret alle verdener!");
  fillStats(); $("dead").hidden = false; $("hud").hidden = true;
  // the run goes on in the next world with the same character; only the last world ends it
  const canGo = !!next;
  $("b-travel").hidden = !canGo || G.mode === "client"; if (canGo) $("b-travel").textContent = `Rejs videre til ${next.name}`;
  $("b-again").hidden = canGo; $("b-again").textContent = "Til hovedmenuen"; $("b-same").hidden = true;
  if (canGo) $("dead-by").textContent += G.mode === "client" ? " Venter på, at værten rejser videre..." : " Du beholder din karakter, dine power-ups og dit udstyr.";
  else $("dead-by").textContent += ` Du fik ${giveDust(true)} relikviestøv.`;
}
// ---------------------------------------------------------------- travelling to the next world (same game, same character)
function hostTravel() {
  const next = G.worldIdx + 1; if (!WORLDS[next]) return;
  const newSeed = Math.floor(Math.random() * 1e9);
  broadcast({ t: "ev", e: "travel", world: next, seed: newSeed });
  doTravel(next, newSeed, true);
  broadcast({ t: "ev", e: "add", chests: world.chests.map(chestSpec), tombs: world.tombs.map(tombSpec) });
}
function doTravel(idx, newSeed, scatter) {
  clearHazards(G);
  for (const m of G.mobs) scene.remove(m.mesh); G.mobs.length = 0;
  for (const c of coins) scene.remove(c.mesh); coins.length = 0;
  for (const a of myArrows) scene.remove(a.mesh); myArrows.length = 0;
  for (const p of pings) scene.remove(p.mesh); pings.length = 0;
  removeMerchant();
  setTheme(idx); unlockWorld(idx);
  swapWorldTo(newSeed); buildWorld(scatter);
  // things that live in the scene but are not part of the island come back
  for (const r of Object.values(G.remotes)) { scene.add(r.mesh); if (r.petMesh) scene.add(r.petMesh); }
  if (pet) { scene.add(pet.mesh); pet.x = world.villages[0].x + 1.5; pet.z = world.villages[0].z + 5.5; }
  G.day = 1; G.tod = 25; G.night = false; G.blood = false; G.hearts = { got: [], placed: [], lit: false };
  const v = world.villages[0]; P.pos.set(v.x, v.y, v.z + 4); P.vel.set(0, 0, 0); P.yaw = Math.PI; P.dead = false; P.hp = S.maxHp;
  $("dead").hidden = true; $("hud").hidden = false; $("dead-title").textContent = "Du døde"; $("b-travel").hidden = true; G.paused = false; setPaused();
  banner(`Velkommen til ${G.theme.name}`, `${G.theme.desc} Find de tre bosshjerter og tænd fyrtårnet igen.`);
  lockAgain();
}
function hostOpenChest(id, by) {
  const c = world.chests.find((x) => x.id === id); if (!c || c.open) return;
  if (c.mimic) {
    // it was never a chest
    c.open = true; const ev = { e: "mimic", id }; broadcast({ t: "ev", ...ev }); onMimic(ev);
    const mm = spawnMob(G, "mimic", c.x, c.z, { aggro: true }); mm.mimicReward = true; bannerAll("Det var en mimic!", "Kisten bider. Nak den for en gylden belønning.");
    return;
  }
  c.open = true; const ev = { e: "chest", id, by }; broadcast({ t: "ev", ...ev }); onChest(ev);
}
function onMimic(ev) { const i = world.chests.findIndex((x) => x.id === ev.id); if (i >= 0) { scene.remove(world.chests[i].mesh); world.chests.splice(i, 1); } sfx.roar ? sfx.tomb([P.pos.x, P.pos.z]) : 0; G.shake(0.3); }
function onChest(ev) {
  const c = world.chests.find((x) => x.id === ev.id); if (!c) return;
  c.open = true; c.t = 0; if (Math.hypot(c.x - P.pos.x, c.z - P.pos.z) < 30) sfx.chest();
  if (ev.by === G.myId) {
    P.coins = Math.max(0, P.coins - chestPrice(c)); G.stats.chests++;
    setTimeout(() => grantPowerup(rollPowerup(Math.random, c.tier), c), 380);
  }
}
function hostWakeTomb(id, by) {
  const t = world.tombs.find((x) => x.id === id); if (!t || t.used) return;
  t.used = true; t.alive = 3;
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + Math.random(), x = t.x + Math.cos(a) * 5, z = t.z + Math.sin(a) * 5; spawnMob(G, t.type, x, z, { elite: true, aggro: true, tomb: t }); }
  const ev = { e: "tomb", id, by }; broadcast({ t: "ev", ...ev }); onTomb(ev);
}
function onTomb(ev) {
  const t = world.tombs.find((x) => x.id === ev.id); if (!t) return;
  t.used = true; t.rune.material = new THREE.MeshBasicMaterial({ color: 0x2a2030 });
  for (let k = 0; k < 3; k++) G.burst(t.x + Math.cos(k * 2.1) * 5, world.height(t.x, t.z) + 0.5, t.z + Math.sin(k * 2.1) * 5, TOMB_TYPES[t.type].color, 16, 6);
  if (Math.hypot(t.x - P.pos.x, t.z - P.pos.z) < 40) { sfx.tomb([t.x, t.z]); G.shake(0.3); }
  if (ev.by === G.myId) banner(`${TOMB_TYPES[t.type].name} vågner!`, `${TOMB_TYPES[t.type].desc}. Besejr alle tre for en gylden kiste.`);
  else toast(`${nameOf(ev.by)} vækkede ${TOMB_TYPES[t.type].name.toLowerCase()}.`);
}
function onAdd(ev) {
  for (const c of ev.chests) if (!world.chests.some((x) => x.id === c.id)) { const ch = world.addChest(c.x, c.z, c.tier, c.id); ch.mimic = !!c.mm; }
  for (const t of ev.tombs) if (!world.tombs.some((x) => x.id === t.id)) { const tt = world.addTomb(t.x, t.z, t.type, t.id); if (t.used) onTomb({ id: t.id, by: "" }); void tt; }
}
// ---------------------------------------------------------------- creative mode: give yourself anything, spawn and remove monsters, bend the rules
const cheats = { god: true, stamina: true, noSpawn: false };
function openCreative() { if (!G.creative) return; $("creative").hidden = false; setPaused(); document.exitPointerLock(); renderCreative(); }
function closeCreative() { $("creative").hidden = true; setPaused(); lockAgain(); }
function crButton(text, onclick, cls) { const b = document.createElement("button"); b.textContent = text; b.onclick = () => { onclick(); renderCreative(); }; if (cls) b.className = cls; return b; }
function crSection(title) { const sec = document.createElement("div"); sec.className = "cr-sec"; const h = document.createElement("h3"); h.textContent = title; const row = document.createElement("div"); row.className = "cr-row"; sec.append(h, row); $("creative-body").appendChild(sec); return row; }
function spawnNear(fn) { const a = P.yaw, x = P.pos.x - Math.sin(a) * 9, z = P.pos.z - Math.cos(a) * 9; return fn(x, z); }
function removeMob(m) { if (!m) return; if (G.isHost) { m.dead = true; scene.remove(m.mesh); G.mobs.splice(G.mobs.indexOf(m), 1); } }
function renderCreative() {
  const body = $("creative-body"); body.textContent = "";
  $("creative-coins").textContent = `${P.coins} mønter · ${Object.values(P.n).reduce((a, b) => a + b, 0)} power-ups · ${G.mobs.filter((m) => !m.dying).length} monstre`;
  let r = crSection("Regler");
  r.append(crButton(`Udødelig: ${cheats.god ? "til" : "fra"}`, () => { cheats.god = !cheats.god; }, cheats.god ? "primary" : ""),
    crButton(`Uendelig udholdenhed: ${cheats.stamina ? "til" : "fra"}`, () => { cheats.stamina = !cheats.stamina; }, cheats.stamina ? "primary" : ""),
    crButton(`Nye monstre: ${cheats.noSpawn ? "fra" : "til"}`, () => { cheats.noSpawn = !cheats.noSpawn; }, cheats.noSpawn ? "primary" : ""),
    crButton("Fuldt liv", () => { P.hp = S.maxHp; if (P.dead) revive(); }));
  r = crSection("Mønter og eliksir");
  r.append(crButton("+1.000 mønter", () => { P.coins += 1000; }), crButton("+10.000 mønter", () => { P.coins += 10000; }), crButton("+5 livseliksir", () => { P.potions += 5; }));
  r = crSection("Nærkampsvåben");
  for (const w of WEAPONS) r.append(crButton(w.name, () => { P.owned[w.id] = true; P.weapon = w; P.slot = "melee"; restat(); buildWeapon(); }, P.weapon.id === w.id ? "primary" : ""));
  r = crSection("Afstandsvåben");
  for (const w of RANGED) r.append(crButton(w.name, () => { P.ownedRanged[w.id] = true; P.ranged = w; P.slot = "ranged"; buildWeapon(); }, P.ranged && P.ranged.id === w.id ? "primary" : ""));
  r = crSection("Rustning og følgesvend");
  for (const a of ARMORS) r.append(crButton(a.name, () => { P.ownedArmor[a.id] = true; P.armor = a; restat(); }, P.armor.id === a.id ? "primary" : ""));
  for (const c of PETS) r.append(crButton(c.name, () => { P.ownedPets[c.id] = true; setPet(c.id); }, P.pet === c.id ? "primary" : ""));
  r = crSection("Power-ups");
  r.append(crButton("Nulstil alle", () => { P.n = {}; restat(); renderPowerups(); }));
  for (const p of POWERUPS) {
    const wrap = document.createElement("div"); wrap.className = "cr-pw"; const lab = document.createElement("span"); lab.textContent = `${p.name} (${P.n[p.id] || 0})`; lab.style.color = RARITY[p.rarity].color; lab.title = p.desc;
    wrap.append(lab, crButton("+1", () => grantPowerup(p, null)), crButton("+10", () => { for (let i = 0; i < 10; i++) { P.n[p.id] = (P.n[p.id] || 0) + 1; } restat(); renderPowerups(); }), crButton("-1", () => { if (P.n[p.id]) { P.n[p.id]--; restat(); renderPowerups(); } }));
    r.append(wrap);
  }
  if (G.isHost) {
    r = crSection("Kald monstre frem (9 m foran dig)");
    for (const [type, def] of Object.entries(MOBS)) { const look = G.theme.looks[type]; r.append(crButton((look && look.name) || def.name, () => spawnNear((x, z) => { const m = spawnMob(G, type, x, z); m.aggro = true; }))); }
    r = crSection("Kald bosser frem");
    for (const kind of Object.keys(BOSSES)) for (const lvl of [1, 3]) r.append(crButton(`${bossName(kind)}${lvl > 1 ? ` (niveau ${lvl})` : ""}`, () => spawnNear((x, z) => spawnBoss(G, kind, lvl, x, z))));
    r = crSection("Fjern monstre");
    r.append(crButton("Fjern det nærmeste", () => { let best = null, bd = 1e9; for (const m of G.mobs) { if (m.dying) continue; const d = Math.hypot(m.x - P.pos.x, m.z - P.pos.z); if (d < bd) { bd = d; best = m; } } removeMob(best); }),
      crButton("Fjern alle", () => { for (const m of [...G.mobs]) removeMob(m); clearHazards(G); broadcast({ t: "ev", e: "clearhz" }); }),
      crButton("Fjern alle bosser", () => { for (const m of G.mobs.filter((x) => x.boss)) removeMob(m); }));
    r = crSection("Tid og verden");
    r.append(crButton(G.night ? "Gør det til dag" : "Gør det til nat", () => { if (G.night) { G.tod = CYCLE - 0.05; } else { G.tod = DAY_LEN - 0.05; } }),
      crButton("Spring en dag frem", () => { G.tod = CYCLE - 0.05; }),
      crButton("Giv de tre bosshjerter", () => { G.hearts.got = ["colossus", "witch", "firetroll"]; toast("Du har alle tre hjerter. Gå til fyrtårnet.", "good"); }),
      crButton("Gå til fyrtårnet", () => { const L = world.lighthouse; P.pos.set(L.x, world.height(L.x, L.z + 6), L.z + 6); }),
      crButton("Gå til landsbyen", () => { const v = world.villages[0]; P.pos.set(v.x, v.y, v.z + 4); }));
    if (WORLDS[G.worldIdx + 1]) r.append(crButton(`Rejs til ${WORLDS[G.worldIdx + 1].name}`, () => { closeCreative(); hostTravel(); }));
  }
}
$("b-creative-close").onclick = closeCreative;
function grantPowerup(p, chest) {
  P.n[p.id] = (P.n[p.id] || 0) + 1; restat();
  sfx.powerup(p.rarity); showCard(p);
  if (chest) G.burst(chest.x, world.height(chest.x, chest.z) + 1, chest.z, parseInt(RARITY[p.rarity].color.slice(1), 16), 24, 6);
  renderPowerups();
}
function updateChests(dt) {
  for (const c of world.chests) c.mesh.visible = c.open || Math.abs(c.x - P.pos.x) + Math.abs(c.z - P.pos.z) < 140;
  for (const t of world.tombs) t.mesh.visible = Math.abs(t.x - P.pos.x) + Math.abs(t.z - P.pos.z) < 160;
  for (let i = world.chests.length - 1; i >= 0; i--) {
    const c = world.chests[i]; if (!c.open) continue;
    c.t += dt; c.lid.rotation.x = -Math.min(1.9, c.t * 6);
    if (c.t > 2.2) { c.mesh.scale.multiplyScalar(Math.max(0, 1 - dt * 6)); if (c.mesh.scale.x < 0.05) { scene.remove(c.mesh); world.chests.splice(i, 1); } }
  }
  for (const c of world.chests) if (c.mimic && !c.open) c.mesh.scale.y = chestDef(c.tier).size * (1 + Math.sin(G.time * 2 + c.x) * 0.025);
  for (const t of world.tombs) if (!t.used) t.rune.material.color.setHex(TOMB_TYPES[t.type].color).multiplyScalar(0.75 + Math.sin(G.time * 3 + t.x) * 0.25);
}

// ---------------------------------------------------------------- spawning and the day/night cycle (host)
let spawnT = 0;
// who shows up depends on the world, day or night, and how many days have passed
function pickType() {
  const table = (G.night ? G.theme.night : G.theme.day).filter(([, , from]) => !from || G.day >= from);
  let x = Math.random() * table.reduce((s, [, w]) => s + w, 0);
  for (const [type, w] of table) { if (x < w) return type; x -= w; }
  return table[0][0];
}
const bossName = (kind) => (G.theme.bosses[kind] && G.theme.bosses[kind].name) || BOSSES[kind].name;
function updateSpawning(dt) {
  if (G.creative && cheats.noSpawn) return;
  spawnT -= dt; if (spawnT > 0) return; spawnT = G.night ? 0.7 : 1.2;
  const alive = G.targets().filter((t) => t.alive); if (!alive.length) return;
  const cap = Math.min(G.blood ? 90 : 55, (G.night ? 14 + G.day * 4 : 8 + G.day * 2) * (0.6 + 0.4 * alive.length) * (G.blood ? 2 : 1)), normal = G.mobs.filter((m) => !m.boss && !m.elite && !m.dying).length;
  if (normal >= cap) return;
  const who = alive[Math.floor(Math.random() * alive.length)].pos;
  for (let t = 0; t < 12; t++) {
    const a = Math.random() * 6.28, d = 40 + Math.random() * 25, x = who.x + Math.cos(a) * d, z = who.z + Math.sin(a) * d;
    if (Math.hypot(x, z) > ISLAND_R || !world.onLand(x, z, 0.6, 26) || world.nearVillage(x, z, 6)) continue;
    const type = pickType(); if (type === "bat") { for (let k = 0; k < 4; k++) spawnMob(G, "bat", x + Math.random() * 3, z + Math.random() * 3); } else spawnMob(G, type, x, z); return;
  }
}
function bossFor(day) { const kinds = ["colossus", "witch", "firetroll"], k = day - 3; return { kind: kinds[k % 3], level: 1 + Math.floor(k / 3) }; }
function hostNight() {
  G.night = true; let boss = null;
  if (G.day >= 3) {
    const { kind, level } = bossFor(G.day), alive = G.targets().filter((t) => t.alive), who = (alive[0] || G.targets()[0]).pos;
    for (let t = 0; t < 40; t++) { const a = Math.random() * 6.28, d = 28 + Math.random() * 10, x = who.x + Math.cos(a) * d, z = who.z + Math.sin(a) * d; if (world.onLand(x, z, 0.8, 28) && Math.hypot(x, z) < ISLAND_R - 5) { spawnBoss(G, kind, level, x, z); break; } }
    boss = { kind, level };
  }
  const blood = G.day >= 2 && Math.random() < 0.25;
  if (G.day >= 2 && Math.random() < 0.6) hostMerchant();
  const ev = { e: "night", boss, blood }; broadcast({ t: "ev", ...ev }); onNight(ev);
}
function onNight(ev) {
  G.night = true; G.blood = !!ev.blood; sfx.bell();
  if (G.blood) { sfx.bloodmoon(); if (!ev.boss) banner("Blodmåne!", "I nat kommer der dobbelt så mange monstre, men de giver også dobbelt så mange mønter."); else toast("Blodmåne! Dobbelt så mange monstre og dobbelt så mange mønter i nat.", "bad"); }
  else toast("Natten falder på. Monstrene bliver flere og stærkere.", "bad");
  if (ev.boss) { const def = BOSSES[ev.boss.kind]; banner(`${bossName(ev.boss.kind)}${ev.boss.level > 1 ? ` (niveau ${ev.boss.level})` : ""} er kommet!`, def.title); }
}
function hostDay() {
  G.day++; G.night = false;
  const added = world.scatterNew(25, 4);
  broadcast({ t: "ev", e: "add", chests: added.chests.map(chestSpec), tombs: added.tombs.map(tombSpec) });
  const ev = { e: "day", day: G.day }; broadcast({ t: "ev", ...ev }); onDay(ev);
}
// ---------------------------------------------------------------- the travelling merchant: shows up some nights with rare power-ups
let merchant = null;
function hostMerchant() {
  const alive = G.targets().filter((t) => t.alive); if (!alive.length) return;
  const who = alive[Math.floor(Math.random() * alive.length)].pos;
  for (let t = 0; t < 60; t++) {
    const a = Math.random() * 6.28, d = 60 + Math.random() * 80, x = who.x + Math.cos(a) * d, z = who.z + Math.sin(a) * d;
    if (!world.onLand(x, z, 1, 24) || world.nearVillage(x, z, 10) || Math.hypot(x, z) > ISLAND_R - 10) continue;
    const offers = []; const used = new Set();
    while (offers.length < 3) { const p = rollPowerup(Math.random, 3); if (p.rarity === "common" || p.rarity === "rare" || used.has(p.id)) continue; used.add(p.id); offers.push({ id: p.id, price: Math.round((p.rarity === "legendary" ? 1100 : 450) * G.theme.mult) }); }
    const ev = { e: "merchant", x: +x.toFixed(1), z: +z.toFixed(1), offers }; broadcast({ t: "ev", ...ev }); onMerchant(ev); return;
  }
}
function onMerchant(ev) {
  removeMerchant();
  const g = new THREE.Group(), y = world.height(ev.x, ev.z); g.position.set(ev.x, y, ev.z);
  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.6, 8), new THREE.MeshLambertMaterial({ color: 0x3b2a5a, flatShading: true })); cloak.position.y = 0.8;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshLambertMaterial({ color: 0xe0b48f })); head.position.y = 1.75;
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.5, 8), new THREE.MeshLambertMaterial({ color: 0x3b2a5a })); hood.position.y = 2.05;
  const cart = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 1.1), new THREE.MeshLambertMaterial({ color: 0x7a5534, flatShading: true })); cart.position.set(1.6, 0.7, 0);
  const wheelG = new THREE.CylinderGeometry(0.4, 0.4, 0.1, 10); for (const z of [-0.6, 0.6]) { const w = new THREE.Mesh(wheelG, new THREE.MeshLambertMaterial({ color: 0x4a3420 })); w.rotation.x = Math.PI / 2; w.position.set(1.6, 0.4, z); g.add(w); }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a })); lamp.position.set(0.5, 1.4, 0.3);
  const light = new THREE.PointLight(0xffc070, 2, 14, 1.5); light.position.set(0.5, 1.6, 0.3);
  g.add(cloak, head, hood, cart, lamp, light); scene.add(g);
  merchant = { x: ev.x, z: ev.z, offers: ev.offers, mesh: g, bought: new Set() };
  banner("En rejsende købmand er på øen", "Han står et sted på øen i nat (guldstjernen på kortet) og sælger sjældne power-ups.");
}
function removeMerchant() { if (merchant) { scene.remove(merchant.mesh); merchant = null; } }
function openMerchant() {
  $("shop-title").textContent = "Den rejsende købmand"; $("shop").hidden = false; setPaused(); document.exitPointerLock();
  $("shop-coins").textContent = `Du har ${P.coins} mønter. Hver ting kan købes én gang.`;
  const list = $("shop-list"); list.textContent = "";
  merchant.offers.forEach((o, i) => {
    const p = byId[o.id], r = RARITY[p.rarity], sold = merchant.bought.has(i);
    const row = shopRow(`${p.name} (${r.name})`, p.desc, sold ? "Købt" : `Køb (${o.price})`, { primary: !sold, disabled: sold || P.coins < o.price, onclick: () => { if (P.coins < o.price || merchant.bought.has(i)) return; P.coins -= o.price; merchant.bought.add(i); grantPowerup(p, null); openMerchant(); } });
    row.querySelector("b").style.color = r.color; list.appendChild(row);
  });
}
function onDay(ev) {
  G.day = ev.day; G.night = false; G.blood = false; sfx.dawn();
  if (merchant) { removeMerchant(); toast("Købmanden er rejst videre."); }
  banner(`Dag ${G.day}`, G.day === 3 ? "I nat kommer den første boss." : G.day > 3 ? "Der kommer en ny boss i nat." : "Nye kister og gravsten er dukket op.");
  world.spawnApples(Math.round(90 * G.diff.apples));
  if (P.dead && online()) revive();
}
const skyDay = new THREE.Color(0x9fd0f0), skyDusk = new THREE.Color(0xf0a070), skyNight = new THREE.Color(0x0e1630), skyC = new THREE.Color();
const bloodSky = new THREE.Color(0x5a0a0a);
// sky colours, sun and moon for a time of day; the painted sky, fog and lights all follow
const skyTop = new THREE.Color(), skyHor = new THREE.Color(), sunDir = new THREE.Vector3(), moonDir = new THREE.Vector3(), sunCol = new THREE.Color(), cA = new THREE.Color(), cB = new THREE.Color();
let env = null;
function applySky(tod, dt) {
  let night, el;
  const dayTop = cA.copy(skyDay).multiply(new THREE.Color(0.55, 0.72, 1.0)), nightTop = skyNight;
  if (tod < DAY_LEN) {
    const p = tod / DAY_LEN; el = Math.sin(p * Math.PI);
    sunDir.set(Math.cos(p * Math.PI), Math.max(0.02, el), 0.35).normalize();
    const dusk = p > 0.82 ? (p - 0.82) / 0.18 : p < 0.1 ? 1 - p / 0.1 : 0;
    skyHor.copy(skyDay).lerp(new THREE.Color(1, 1, 1), 0.25).lerp(skyDusk, dusk * 0.85); skyTop.copy(dayTop).lerp(cB.setRGB(0.25, 0.3, 0.55), dusk * 0.5);
    sunCol.setRGB(1, 0.93, 0.78).lerp(cB.setRGB(1, 0.55, 0.3), dusk); night = 0;
  } else {
    const p = (tod - DAY_LEN) / NIGHT_LEN, k = Math.min(1, p * 5, (1 - p) * 5); el = 0;
    sunDir.set(-1, -0.2, 0.3).normalize();
    skyHor.copy(skyDusk).lerp(cB.copy(skyNight).multiplyScalar(1.8), k); skyTop.copy(dayTop).lerp(nightTop, Math.max(k, 0.6));
    if (G.blood) skyHor.lerp(bloodSky, k * 0.7);
    sunCol.setRGB(1, 0.6, 0.35); night = k;
  }
  moonDir.set(-Math.cos((tod / CYCLE) * Math.PI * 2), 0.55, -0.4).normalize();
  // the light in the world
  const light = night > 0 ? 0.25 + (1 - night) * 0.3 : 0.4 + el * 1.25;
  sun.intensity = light; sun.target.position.copy(P.pos);
  if (night > 0.5) { sun.position.set(P.pos.x + moonDir.x * 90, P.pos.y + 90, P.pos.z + moonDir.z * 90); sun.color.setHex(G.blood ? 0xff5040 : 0x8aa6ff); }
  else { sun.position.set(P.pos.x + sunDir.x * 100, P.pos.y + sunDir.y * 100 + 10, P.pos.z + sunDir.z * 100); sun.color.copy(sunCol); }
  hemi.color.copy(skyTop).lerp(cB.setRGB(1, 1, 1), 0.4); hemi.groundColor.setHex(G.theme.id === "frost" ? 0x8090a0 : G.theme.id === "desert" ? 0x8a6a40 : 0x557040); hemi.intensity = 0.3 + light * 0.3;
  scene.background = skyHor; scene.fog.color.copy(skyHor);
  if (env) env.update(dt, { top: skyTop, horizon: skyHor, sunDir, moonDir, night, sunColor: sunCol, blood: G.blood });
}
function makeEnv() { env = world ? createEnvironment(scene, camera, world, QUALITY, G.theme) : null; }
function setTheme(i) { G.worldIdx = i; G.theme = WORLDS[i] || WORLDS[0]; skyDay.setHex(G.theme.sky.day); skyDusk.setHex(G.theme.sky.dusk); skyNight.setHex(G.theme.sky.night); }
function updateDayNight(dt) {
  if (G.isHost) {
    const before = G.tod; G.tod += dt;
    if (before < DAY_LEN && G.tod >= DAY_LEN) hostNight();
    if (G.tod >= CYCLE) { G.tod -= CYCLE; hostDay(); }
  } else G.tod = Math.min(CYCLE - 0.01, G.tod + dt);
  applySky(G.tod, dt);
  for (const l of world.villageLights) l.intensity = G.night ? 2.2 : 0;
  for (const l of world.lanterns) l.material.color.setHex(G.night ? 0xffd27a : 0x8a7a5a);
}

// ---------------------------------------------------------------- other players: a knight with a name tag
const KNIGHT_HIDE = ["1H_Sword_Offhand", "Badge_Shield", "Rectangle_Shield", "Spike_Shield", "2H_Sword", "1H_Sword", "Round_Shield"];
function nameTag(text) {
  const c = document.createElement("canvas"), g = c.getContext("2d"); g.font = "bold 40px Segoe UI, sans-serif";
  const w = Math.ceil(g.measureText(text).width) + 30; c.width = w; c.height = 60; g.font = "bold 40px Segoe UI, sans-serif";
  g.fillStyle = "rgba(10,14,22,.7)"; g.fillRect(0, 0, w, 60); g.fillStyle = "#fff"; g.textBaseline = "middle"; g.fillText(text, 15, 32);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); sp.scale.set(w / 120, 0.5, 1); sp.renderOrder = 20; return sp;
}
function remoteFor(id, name) {
  let r = G.remotes[id]; if (r) return r;
  // every friend gets their own plume and cape colour from their name
  let hue = 0; for (const ch of name || "Ven") hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  let mesh = makeCharacter("knight", { height: 1.85, hide: KNIGHT_HIDE, plume: new THREE.Color().setHSL(hue / 360, 0.65, 0.45).getHex() });
  if (!mesh) { mesh = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.2, 0.4), new THREE.MeshLambertMaterial({ color: 0x3b6fb5 })); b.position.y = 0.9; const h = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshLambertMaterial({ color: 0xe0b48f })); h.position.y = 1.7; mesh.add(b, h); }
  const tag = nameTag(name || "Ven"); tag.position.y = 2.35; mesh.add(tag); scene.add(mesh);
  r = G.remotes[id] = { wid: "", id, name, mesh, pos: new THREE.Vector3(), tpos: new THREE.Vector3(), yaw: 0, tyaw: 0, hp: 100, max: 100, dead: false, sw: 0, at: performance.now(), first: true };
  return r;
}
function removeRemote(id) { const r = G.remotes[id]; if (!r) return; scene.remove(r.mesh); if (r.petMesh) scene.remove(r.petMesh); delete G.remotes[id]; }
const nameOf = (id) => (id === G.myId ? P.name : G.remotes[id]?.name || "En ven");
function applyRemoteState(id, s) {
  const r = remoteFor(id, s.n);
  r.aid = s.a; r.pc = s.pc || 0; r.tpos.set(s.x, s.y, s.z); r.tyaw = s.yaw; r.hp = s.hp; r.max = s.max; r.at = performance.now();
  // a shield on the arm once they have bought armour
  const shield = r.mesh.userData.model?.getObjectByName("Round_Shield"); if (shield) shield.visible = !!s.a && s.a !== "none";
  if (s.w && s.w !== r.wid) { r.wid = s.w; const w = WEAPONS.find((x) => x.id === s.w) || RANGED.find((x) => x.id === s.w); if (w) holdWeapon(r.mesh, w); }
  if (r.first) { r.pos.copy(r.tpos); r.yaw = s.yaw; r.first = false; }
  if (s.pt && s.pt !== r.pt) { if (r.petMesh) scene.remove(r.petMesh); r.petMesh = petMesh(s.pt); scene.add(r.petMesh); r.ppos = new THREE.Vector3(s.px, 0, s.pz); }
  if (!s.pt && r.petMesh) { scene.remove(r.petMesh); r.petMesh = null; }
  r.pt = s.pt; if (r.ppos) r.ptarget = new THREE.Vector3(s.px, 0, s.pz);
  const a = r.mesh.userData.anim;
  if (s.dead && !r.dead) a?.once("death", { hold: true });
  if (!s.dead && r.dead) a?.loop("idle");
  r.dead = !!s.dead;
  if (s.sw !== r.sw) { r.sw = s.sw; if (!r.dead) a?.once(s.st === "heavy" ? "heavy" : s.st === "slash" ? "slash" : "attack", { speed: s.st === "heavy" ? 1.1 : 1.6 }); }
}
function updateRemotes(dt) {
  for (const r of Object.values(G.remotes)) {
    const before = r.pos.clone(); r.pos.lerp(r.tpos, Math.min(1, dt * 10));
    let d = r.tyaw - r.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; r.yaw += d * Math.min(1, dt * 10);
    r.mesh.position.copy(r.pos); r.mesh.rotation.y = r.yaw;
    const sp = before.distanceTo(r.pos) / Math.max(dt, 1e-3), a = r.mesh.userData.anim;
    if (a && !r.dead) a.loop(sp > 0.5 ? "run" : "idle", clamp(sp / 6, 0.6, 1.6));
    a?.update(dt);
    if (r.petMesh && r.ptarget) { r.ppos.lerp(r.ptarget, Math.min(1, dt * 8)); r.petMesh.position.set(r.ppos.x, world.height(r.ppos.x, r.ppos.z) + (r.pt === "dragon" ? 2.2 : 0), r.ppos.z); }
  }
}

// ---------------------------------------------------------------- networking (PeerJS)
const PREFIX = "slashsim-v1-";
let peer = null, hostConn = null; const conns = {};
function makeCode() { const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = ""; for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }
G.broadcast = (msg) => broadcast(msg);
function broadcast(msg, except) { if (G.mode !== "host") return; for (const [id, c] of Object.entries(conns)) if (id !== except && c.open) c.send(msg); }
function sendTo(id, msg) { const c = conns[id]; if (c && c.open) c.send(msg); }
function sendHost(msg) { if (hostConn && hostConn.open) hostConn.send(msg); }
function bannerAll(title, sub) { banner(title, sub); broadcast({ t: "ev", e: "banner", title, sub }); }
function myState() { return { n: P.name, x: +P.pos.x.toFixed(2), y: +P.pos.y.toFixed(2), z: +P.pos.z.toFixed(2), yaw: +P.yaw.toFixed(2), hp: Math.round(P.hp), max: Math.round(S.maxHp), dead: P.dead ? 1 : 0, sw: P.swings, pc: Object.values(P.n).reduce((a, b) => a + b, 0), pt: pet ? pet.def.id : 0, px: pet ? +pet.x.toFixed(1) : 0, pz: pet ? +pet.z.toFixed(1) : 0, w: P.slot === "ranged" && P.ranged ? P.ranged.id : P.weapon.id, st: P.swingType, a: P.armor.id }; }
function startHosting() {
  G.code = makeCode(); peer = new Peer(PREFIX + G.code);
  peer.on("open", () => { G.mode = "host"; toast(`Spillet er åbent for venner. Koden er ${G.code}`, "good"); renderCode(); });
  peer.on("error", (e) => { toast("Kunne ikke åbne spillet for venner (" + e.type + "). Du spiller alene.", "bad"); });
  peer.on("connection", (c) => {
    c.on("open", () => { conns[c.peer] = c; });
    c.on("data", (d) => onHostData(c.peer, d));
    c.on("close", () => { delete conns[c.peer]; const n = G.remotes[c.peer]?.name; removeRemote(c.peer); toast(`${n || "En spiller"} forlod spillet.`); renderCode(); });
  });
}
function onHostData(id, d) {
  if (!d) return;
  if (d.t === "hello") {
    const r = remoteFor(id, d.name); r.name = d.name;
    sendTo(id, { t: "welcome", id, seed, world: G.worldIdx, diff: G.diffKey, day: G.day, tod: G.tod, night: G.night, chests: world.chests.filter((c) => !c.open).map(chestSpec), tombs: world.tombs.map(tombSpec), hearts: G.hearts });
    bannerAll(`${d.name} er med!`, ""); renderCode();
  } else if (d.t === "st") applyRemoteState(id, d.s);
  else if (d.t === "ev") {
    if (d.e === "hit") { const m = G.mobs.find((x) => x.id === d.id); if (m) { G.hurtMob(m, d.d, { by: id, heavy: !!d.hv, from: [d.fx, d.fz] }); if (d.f && !m.dead) { m.burnT = 3; m.burnDps = d.f; } if (d.kx && !m.boss && !m.dead) { m.kx += d.kx; m.kz += d.kz; } } }
    else if (d.e === "open") hostOpenChest(d.id, id);
    else if (d.e === "tomb") hostWakeTomb(d.id, id);
    else if (d.e === "lh") hostLighthouse(id);
    else if (d.e === "revive") hostRevive(d.id, id, null);
    else if (d.e === "statue") hostStatue(d.at, id);
    else if (d.e === "ping") { broadcast({ t: "ev", ...d }); onPing(d); }
  }
}
function joinGame(code) {
  G.mode = "client"; G.code = code;
  $("menu-msg").textContent = "Forbinder til " + code + "...";
  peer = new Peer();
  peer.on("open", (id) => {
    G.myId = id; hostConn = peer.connect(PREFIX + code, { reliable: true });
    const fail = setTimeout(() => { if (!hostConn.open) $("menu-msg").textContent = "Fandt ikke noget spil med den kode. Tjek koden, og prøv igen."; }, 10000);
    hostConn.on("open", () => { clearTimeout(fail); sendHost({ t: "hello", name: P.name }); });
    hostConn.on("data", onClientData);
    hostConn.on("close", () => { toast("Forbindelsen til værten blev afbrudt.", "bad"); banner("Forbindelsen er væk", "Værten har forladt spillet. Genindlæs siden for at spille igen."); });
  });
  peer.on("error", (e) => { $("menu-msg").textContent = e.type === "peer-unavailable" ? "Fandt ikke noget spil med den kode." : "Forbindelsesfejl (" + e.type + ")."; });
}
function onClientData(d) {
  if (!d) return;
  if (d.t === "welcome") {
    setTheme(d.world || 0); world = null; seed = -1; swapWorldTo(d.seed);
    seed = d.seed; G.diffKey = d.diff; G.diff = DIFFICULTY[d.diff] || DIFFICULTY.normal; G.day = d.day; G.tod = d.tod; G.night = d.night;
    swapWorldTo(d.seed); buildWorld(false); onAdd({ chests: d.chests, tombs: d.tombs }); G.hearts = d.hearts; showSockets(); if (d.hearts.lit) onLit(); beginPlay();
    banner(`Du er med i ${G.code}`, `Sværhedsgrad: ${G.diff.name}. Dag ${G.day}.`);
  } else if (d.t === "snap") {
    if (!world) return;
    G.day = d.day; if (Math.abs(d.tod - G.tod) > 1.5) G.tod = d.tod; G.night = d.night;
    applyMobSnapshot(G, d.mobs);
    for (const [id, s] of Object.entries(d.pl)) if (id !== G.myId) applyRemoteState(id, s);
    for (const id of Object.keys(G.remotes)) if (!d.pl[id]) removeRemote(id);
  } else if (d.t === "ev") onEvent(d);
}
// events from the host, seen by every guest
function onEvent(d) {
  if (!world) return;
  switch (d.e) {
    case "kill": onKill(d); break;
    case "hz": makeHazard(G, d.h); break;
    case "clearhz": clearHazards(G); break;
    case "guard": if (G.village) G.village.onEvent(d); break;
    case "chest": onChest(d); break;
    case "mimic": onMimic(d); break;
    case "tomb": onTomb(d); break;
    case "add": onAdd(d); break;
    case "night": onNight(d); break;
    case "day": onDay(d); break;
    case "banner": banner(d.title, d.sub); break;
    case "hurt": G.damagePlayer(d.d, d.src || null, d.n, !!d.c); break;
    case "over": gameOver(); break;
    case "heart": setTimeout(() => onHeart(d), 1500); break;
    case "placed": onPlaced(d); break;
    case "lit": onLit(d); break;
    case "win": win(); break;
    case "travel": doTravel(d.world, d.seed, false); break;
    case "revived": onRevived(d); break;
    case "merchant": onMerchant(d); break;
    case "ping": onPing(d); break;
  }
}
G.onEnrage = (m) => { bannerAll(`${m.def.name} bliver rasende!`, "Den er hurtigere og har fået et nyt angreb."); sfx.roar([m.x, m.z]); G.shake(0.6); };
G.hz = (spec) => { makeHazard(G, spec); broadcast({ t: "ev", e: "hz", h: spec }); };
let netT = 0, allDeadT = 0;
function netTick(dt) {
  netT -= dt; if (netT > 0) return; netT = 0.1;
  if (G.mode === "host") {
    const pl = { [G.myId]: myState() }; for (const [id, r] of Object.entries(G.remotes)) pl[id] = { n: r.name, x: +r.tpos.x.toFixed(2), y: +r.tpos.y.toFixed(2), z: +r.tpos.z.toFixed(2), yaw: r.tyaw, hp: r.hp, max: r.max, dead: r.dead ? 1 : 0, sw: r.sw, pc: r.pc || 0, pt: r.pt || 0, px: r.ppos ? r.ppos.x : 0, pz: r.ppos ? r.ppos.z : 0, w: r.wid, a: r.aid };
    broadcast({ t: "snap", day: G.day, tod: +G.tod.toFixed(2), night: G.night, mobs: mobSnapshot(G), pl });
    flushHurt();
    // everyone down at once: the run is over
    if (Object.keys(G.remotes).length) { if (G.targets().every((t) => !t.alive)) { allDeadT += 0.1; if (allDeadT > 1.5) { broadcast({ t: "ev", e: "over" }); gameOver(); } } else allDeadT = 0; }
  } else if (G.mode === "client") sendHost({ t: "st", s: myState() });
}
function renderCode() {
  const el = $("netinfo"); if (!online()) { el.textContent = ""; return; }
  const names = [P.name + " (dig)", ...Object.values(G.remotes).map((r) => r.name)];
  el.textContent = (G.mode === "host" ? `Kode til venner: ${G.code}\n` : `Spil: ${G.code}\n`) + names.join(", ");
}

// ---------------------------------------------------------------- input
const keys = {};
let locked = false, tabOpen = false;
const anyModal = () => !$("creative").hidden || !$("relics").hidden || !$("shop").hidden || !$("settings").hidden || !$("powers-panel").hidden || !$("pause").hidden;
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase(); if (k === "tab") { e.preventDefault(); if (G.started && !tabOpen) { tabOpen = true; openPowers(); } return; }
  keys[k] = true; if (e.repeat || !G.started) return;
  if (k === "escape" && !$("shop").hidden) closeShop();
  if ((k === "escape" || k === "k") && !$("creative").hidden) { closeCreative(); return; }
  if (P.dead || anyModal()) return;
  if (k === "e") interact();
  if (k === "m") { const on = toggleMusic(); toast(on ? "Musik til" : "Musik fra"); }
  if (k === "q") drinkPotion();
  if (k === " ") jump();
  if (k === "f") tryRoll();
  if (k === "g") placePing();
  if (k === "k" && G.creative) openCreative();
  if (k === "v") { settings.view = settings.view === "third" ? "first" : "third"; saveSettings(); toast(settings.view === "third" ? "Tredjeperson" : "Førsteperson"); }
  if (k === "1" && P.slot !== "melee") { P.slot = "melee"; P.charging = false; buildWeapon(); }
  if (k === "2") { if (!P.ranged) toast("Du har intet afstandsvåben endnu. Køb en bue, armbrøst eller tryllestav hos smeden.", "bad"); else if (P.slot !== "ranged") { P.slot = "ranged"; P.charging = false; buildWeapon(); } }
  if ("wasd".includes(k) && k.length === 1) { const now = performance.now(); if (now - (P.lastTap[k] || 0) < 260) tryRoll(k); P.lastTap[k] = now; }
});
addEventListener("contextmenu", (e) => e.preventDefault());
// closing the tab by accident (for example Ctrl+W) asks first while a game is running
addEventListener("beforeunload", (e) => { if (G.started && $("dead").hidden) { e.preventDefault(); e.returnValue = ""; } });
addEventListener("wheel", () => { if (!locked || !P.ranged) return; P.slot = P.slot === "ranged" ? "melee" : "ranged"; P.charging = false; buildWeapon(); });
addEventListener("keyup", (e) => { const k = e.key.toLowerCase(); keys[k] = false; if (k === "tab" && tabOpen) { tabOpen = false; if (pausedFrom !== "panel") closePowers(); } });
addEventListener("mousedown", (e) => {
  if (e.button === 0) { keys.mouse = true; if (locked && !P.dead && !anyModal()) { if (P.slot === "ranged" && P.ranged && P.ranged.type !== "bow") attack(); else { P.charging = true; P.chargeT = 0; } } }
  if (e.button === 2 && locked) special();
});
addEventListener("mouseup", (e) => { if (e.button === 0) { keys.mouse = false; releaseCharge(); } });
addEventListener("mousemove", (e) => { if (!locked) return; const s = 0.0022 * settings.sens; P.yaw -= e.movementX * s; P.pitch = clamp(P.pitch - e.movementY * s, -1.45, 1.45); });
document.addEventListener("pointerlockchange", () => {
  locked = document.pointerLockElement === canvas;
  if (!G.started || $("dead").hidden === false) return;
  if (!locked && !anyModal()) openPause();
});
canvas.addEventListener("click", () => { if (G.started && !anyModal() && $("dead").hidden) canvas.requestPointerLock(); });
function lockAgain() { if (G.started && !anyModal()) canvas.requestPointerLock(); }
function jump() {
  if (P.onGround) { P.vel.y = S.jump; P.onGround = false; P.airLeft = S.airJumps; sfx.jump(); }
  else if (P.airLeft > 0) { P.airLeft--; P.vel.y = S.jump * 0.9; sfx.jump(); G.burst(P.pos.x, P.pos.y, P.pos.z, 0xffffff, 8, 3); }
}
function drinkPotion() {
  if (P.potions <= 0) { toast("Du har ingen livseliksir. Køb dem hos en smed i en landsby.", "bad"); return; }
  if (P.hp >= S.maxHp) return;
  P.potions--; P.hp = Math.min(S.maxHp, P.hp + S.maxHp * POTION.heal * S.heal); sfx.powerup("common"); G.burst(P.pos.x, P.pos.y + 1, P.pos.z, 0xff4466, 14, 4);
}
// pausing only stops the game when you play alone; with friends the island keeps going
let pausedFrom = "";
function setPaused() { G.paused = !online() && anyModal(); }
function openPause() { $("pause").hidden = false; pausedFrom = "pause"; setPaused(); $("pause-note").textContent = online() ? "Spillet kører videre for de andre, mens du står her." : ""; }
function closePause() { $("pause").hidden = true; pausedFrom = ""; setPaused(); lockAgain(); }
$("b-resume").onclick = closePause;
$("b-p-settings").onclick = () => { $("pause").hidden = true; openSettings("pause"); };
$("b-p-creative").onclick = () => { $("pause").hidden = true; openCreative(); };
$("b-p-powers").onclick = () => { $("pause").hidden = true; pausedFrom = "panel"; openPowers(); };
function openPowers() { renderPowerups(); $("powers-panel").hidden = false; setPaused(); }
function closePowers() { $("powers-panel").hidden = true; setPaused(); if (pausedFrom === "panel") { pausedFrom = ""; openPause(); } }
$("b-powers-close").onclick = () => { tabOpen = false; closePowers(); };
for (const b of document.querySelectorAll("[data-ptab]")) b.onclick = () => { document.querySelectorAll("[data-ptab]").forEach((x) => x.classList.toggle("on", x === b)); $("powers-mine").hidden = b.dataset.ptab !== "mine"; $("powers-all").hidden = b.dataset.ptab !== "all"; };

// ---------------------------------------------------------------- settings
let settingsFrom = "";
function openSettings(from) {
  settingsFrom = from; $("settings").hidden = false; setPaused();
  for (const k of ["master", "music", "sfx"]) { $("vol-" + k).value = Math.round(volume[k] * 100); $("vol-" + k + "-v").textContent = Math.round(volume[k] * 100) + " %"; }
  $("sens").value = Math.round(settings.sens * 100); $("sens-v").textContent = settings.sens.toFixed(2) + "x"; $("quality").value = settings.quality; $("view").value = settings.view;
}
function closeSettings() { $("settings").hidden = true; setPaused(); if (settingsFrom === "pause") openPause(); }
for (const k of ["master", "music", "sfx"]) $("vol-" + k).oninput = (e) => { const v = e.target.value / 100; setVolume(k, v); $("vol-" + k + "-v").textContent = e.target.value + " %"; if (k === "sfx") sfx.coin(); };
$("view").onchange = () => { settings.view = $("view").value; saveSettings(); };
$("sens").oninput = (e) => { settings.sens = e.target.value / 100; $("sens-v").textContent = settings.sens.toFixed(2) + "x"; saveSettings(); };
$("quality").onchange = () => { settings.quality = $("quality").value; saveSettings(); $("quality-note").textContent = "Grafikken skifter, næste gang siden indlæses."; };
$("b-settings-close").onclick = closeSettings;
$("b-menu-settings").onclick = () => openSettings("menu");
function renderRelics() {
  $("relic-dust").textContent = `Du har ${relics.dust} relikviestøv. Du får støv hver gang en tur slutter: mere for flere dage, bosser og en sejr.`;
  const list = $("relic-list"); list.textContent = "";
  for (const r of RELICS) {
    const lv = rl(r.id), max = lv >= RELIC_MAX, cost = relicCost(r);
    list.appendChild(shopRow(`${r.name} (niveau ${lv}/${RELIC_MAX})`, `${r.desc} pr. niveau.`, max ? "Fuldt" : `Køb (${cost} støv)`, { primary: !max, disabled: max || relics.dust < cost, onclick: () => { if (relics.dust < cost || max) return; relics.dust -= cost; relics.lv[r.id] = lv + 1; saveRelics(); sfx.buy(); renderRelics(); } }));
  }
}
$("b-relics").onclick = () => { renderRelics(); $("relics").hidden = false; };
$("b-relics-close").onclick = () => { $("relics").hidden = true; };

// ---------------------------------------------------------------- player movement
const mv = new THREE.Vector3();
function updatePlayer(dt) {
  P.attackCd -= dt; P.iframe -= dt;
  if (P.swingT >= 0) { P.swingT += dt / (S.attackTime * (P.swingType === "heavy" ? 1.3 : 1)); if (!P.swingHit && P.swingT >= 0.35) swingHits(); if (P.swingT >= 1) P.swingT = -1; }
  const controls = !P.dead && !anyModal();
  if (controls && P.attackCd <= 0 && keys.mouse && locked && P.slot === "ranged" && P.ranged && P.ranged.type !== "bow") attack(); // crossbows and wands keep shooting while held
  if (P.queued && P.attackCd <= 0) { P.queued = false; if (controls) attack(); }
  if (P.charging) { if (!controls) { P.charging = false; P.chargeT = 0; } else { const before = P.chargeT; P.chargeT += dt; if (P.slot === "melee" && before < heavyTime() && P.chargeT >= heavyTime()) sfx.coin(); } }
  const f = controls ? (keys.w ? 1 : 0) - (keys.s ? 1 : 0) : 0, s = controls ? (keys.d ? 1 : 0) - (keys.a ? 1 : 0) : 0;
  mv.set(s, 0, -f); if (mv.lengthSq() > 0) mv.normalize().applyAxisAngle(THREE.Object3D.DEFAULT_UP, P.yaw);
  const sprint = controls && keys.shift && mv.lengthSq() > 0 && P.stamina > 1;
  if (sprint) { P.stamina -= 28 * dt; P.staminaT = 0.9; } else { P.staminaT -= dt; if (P.staminaT <= 0) P.stamina = Math.min(S.stamina, P.stamina + 30 * dt); }
  const water = world.height(P.pos.x, P.pos.z) < -0.3;
  P.slowT = Math.max(0, (P.slowT || 0) - dt);
  const speed = S.speed * (sprint ? 1.6 : 1) * (water ? 0.55 : 1) * (P.slowT > 0 ? 0.45 : 1), acc = P.onGround ? 14 : 4;
  if (P.roll > 0) { P.roll -= dt; P.vel.x = P.rollDir.x * 15; P.vel.z = P.rollDir.z * 15; }
  else if (P.dash <= 0) { P.vel.x += (mv.x * speed - P.vel.x) * Math.min(1, acc * dt); P.vel.z += (mv.z * speed - P.vel.z) * Math.min(1, acc * dt); }
  const nx = P.pos.x + P.vel.x * dt, nz = P.pos.z + P.vel.z * dt;
  if (world.height(nx, nz) > -2.2 && Math.hypot(nx, nz) < ISLAND_R + 12) { P.pos.x = nx; P.pos.z = nz; }
  const c = world.collide({ x: P.pos.x, z: P.pos.z }, 0.4); P.pos.x = c.x; P.pos.z = c.z;
  for (const m of G.mobs) {
    if (m.dying) continue;
    const dx = P.pos.x - m.x, dz = P.pos.z - m.z, d = Math.hypot(dx, dz), mn = m.r + 0.35;
    if (d < mn && d > 1e-3 && P.pos.y < m.y + m.h * 0.8) { P.pos.x = m.x + (dx / d) * mn; P.pos.z = m.z + (dz / d) * mn; }
  }
  const ground = Math.max(world.height(P.pos.x, P.pos.z), -1.0);
  P.vel.y -= 24 * dt; P.pos.y += P.vel.y * dt;
  if (P.pos.y <= ground) {
    P.pos.y = ground; P.vel.y = 0; if (!P.onGround) { P.onGround = true; P.airLeft = S.airJumps; }
    if (P.quakeLand) { P.quakeLand = false; sfx.slam([P.pos.x, P.pos.z]); G.shake(0.5); G.burst(P.pos.x, P.pos.y + 0.2, P.pos.z, 0xb59a6a, 40, 10); for (const m of G.mobs) { if (m.dying || m.dead) continue; const dx = m.x - P.pos.x, dz = m.z - P.pos.z, d = Math.hypot(dx, dz); if (d < 6 + m.r) { const crit = Math.random() < S.crit; hitMob(m.id, S.damage * 1.4 * (crit ? 2 : 1), { crit, kx: (dx / (d || 1)) * 12, kz: (dz / (d || 1)) * 12, heavy: true }); } } }
  } else if (P.pos.y > ground + 0.05) P.onGround = false;
  if (!P.dead) P.hp = Math.min(S.maxHp, P.hp + S.regen * dt);
  shakeA = Math.max(0, shakeA - dt * 1.8);
  const third = settings.view === "third";
  if (third) placeThirdCamera(dt);
  else {
    const eye = P.dead ? 0.5 : 1.65;
    camera.position.set(P.pos.x + (Math.random() - 0.5) * shakeA * 0.4, P.pos.y + eye + (mv.lengthSq() && P.onGround ? Math.sin(G.time * 11) * 0.04 : 0), P.pos.z + (Math.random() - 0.5) * shakeA * 0.4);
    camera.rotation.set(P.pitch, P.yaw, P.dead ? 0.4 : P.roll > 0 ? Math.sin((P.roll / 0.35) * Math.PI) * 0.25 : 0);
    if (P.roll > 0) camera.position.y -= Math.sin((P.roll / 0.35) * Math.PI) * 0.6;
  }
  hand.visible = !third && !P.dead;
  animateHand(mv.lengthSq() > 0); if (!third) updateTrail(); else trail.visible = false;
  updateAvatar(dt, mv.lengthSq() > 0, sprint);
}

// ---------------------------------------------------------------- the smiths' shop: weapons, armour, potions
function openShop() { $("shop-title").textContent = "Smeden"; $("shop").hidden = false; setPaused(); document.exitPointerLock(); renderShop(); }
function closeShop() { $("shop").hidden = true; setPaused(); lockAgain(); }
$("b-shop-close").onclick = closeShop;
function shopRow(title, desc, btnText, opts) {
  const row = document.createElement("div"); row.className = "shop-row";
  const info = document.createElement("div"); const b = document.createElement("b"); b.textContent = title; const sm = document.createElement("small"); sm.textContent = desc; info.append(b, sm);
  const btn = document.createElement("button"); btn.textContent = btnText; if (opts.primary) btn.className = "primary"; btn.disabled = !!opts.disabled; if (opts.onclick) btn.onclick = opts.onclick;
  row.append(info, btn); return row;
}
function renderShop() {
  $("shop-coins").textContent = `Du har ${P.coins} mønter`;
  const list = $("shop-list"); list.textContent = "";
  const head = (t) => { const h = document.createElement("h3"); h.textContent = t; list.appendChild(h); };
  head("Nærkampsvåben (tast 1)");
  for (const [type, T] of Object.entries(MELEE_TYPES)) {
    const sub = document.createElement("p"); sub.className = "shop-sub"; sub.textContent = `${T.name}: ${T.desc}`; list.appendChild(sub);
    for (const w of WEAPONS.filter((x) => x.type === type)) {
      const desc = `${w.desc} Skade ${w.dmg}, ${(1 / w.time).toFixed(1)} slag i sek., rækkevidde ${w.range} m${w.crit ? `, +${Math.round(w.crit * 100)} % kritisk` : ""}`;
      if (P.weapon.id === w.id) list.appendChild(shopRow(w.name, desc, "I brug", { disabled: true }));
      else if (P.owned[w.id]) list.appendChild(shopRow(w.name, desc, "Brug", { onclick: () => { P.weapon = w; P.slot = "melee"; restat(); buildWeapon(); renderShop(); } }));
      else list.appendChild(shopRow(w.name, desc, `Køb (${w.price})`, { primary: true, disabled: P.coins < w.price, onclick: () => { if (P.coins < w.price) return; P.coins -= w.price; P.owned[w.id] = true; P.weapon = w; P.slot = "melee"; restat(); buildWeapon(); sfx.buy(); renderShop(); } }));
    }
  }
  head("Afstandsvåben (tast 2, uendelig ammunition)");
  for (const [type, T] of Object.entries(RANGED_TYPES)) {
    const sub = document.createElement("p"); sub.className = "shop-sub"; sub.textContent = `${T.name}: ${T.desc}`; list.appendChild(sub);
    for (const b of RANGED.filter((x) => x.type === type)) {
      const desc = `${b.desc} Skade ${b.dmg}${b.draw ? ` fuldt spændt (${b.draw} sek.)` : `, ${(1 / b.time).toFixed(1)} skud i sek.`}${b.aoe ? `, rammer i ${b.aoe} m` : ""}`;
      if (P.ranged && P.ranged.id === b.id) list.appendChild(shopRow(b.name, desc, "I brug", { disabled: true }));
      else if (P.ownedRanged[b.id]) list.appendChild(shopRow(b.name, desc, "Brug", { onclick: () => { P.ranged = b; P.slot = "ranged"; buildWeapon(); renderShop(); } }));
      else list.appendChild(shopRow(b.name, desc, `Køb (${b.price})`, { primary: true, disabled: P.coins < b.price, onclick: () => { if (P.coins < b.price) return; P.coins -= b.price; P.ownedRanged[b.id] = true; P.ranged = b; P.slot = "ranged"; buildWeapon(); sfx.buy(); renderShop(); } }));
    }
  }
  head("Rustning");
  for (const a of ARMORS.slice(1)) {
    const desc = `${a.desc} Tager ${Math.round(a.block * 100)} % mindre skade og giver +${a.hp} liv.`;
    if (P.armor.id === a.id) list.appendChild(shopRow(a.name, desc, "Har den på", { disabled: true }));
    else if (P.ownedArmor[a.id]) list.appendChild(shopRow(a.name, desc, "Tag på", { onclick: () => { P.armor = a; restat(); renderShop(); } }));
    else list.appendChild(shopRow(a.name, desc, `Køb (${a.price})`, { primary: true, disabled: P.coins < a.price, onclick: () => { if (P.coins < a.price) return; P.coins -= a.price; P.ownedArmor[a.id] = true; P.armor = a; restat(); sfx.buy(); renderShop(); } }));
  }
  head("Følgesvende");
  for (const c of PETS) {
    if (P.pet === c.id) list.appendChild(shopRow(c.name, c.desc, "Følger dig", { disabled: true }));
    else if (P.ownedPets[c.id]) list.appendChild(shopRow(c.name, c.desc, "Kald på den", { onclick: () => { setPet(c.id); renderShop(); } }));
    else list.appendChild(shopRow(c.name, c.desc, `Køb (${c.price})`, { primary: true, disabled: P.coins < c.price, onclick: () => { if (P.coins < c.price) return; P.coins -= c.price; P.ownedPets[c.id] = true; setPet(c.id); sfx.buy(); renderShop(); } }));
  }
  head("Eliksir");
  list.appendChild(shopRow(`${POTION.name} (du har ${P.potions})`, POTION.desc + " Drik den med Q.", `Køb (${POTION.price})`, { primary: true, disabled: P.coins < POTION.price, onclick: () => { if (P.coins < POTION.price) return; P.coins -= POTION.price; P.potions++; sfx.buy(); renderShop(); } }));
}

// ---------------------------------------------------------------- HUD
function toast(text, kind) { const d = document.createElement("div"); d.className = "toast " + (kind || ""); d.textContent = text; $("toasts").appendChild(d); setTimeout(() => d.remove(), 4500); }
let bannerT = 0;
function banner(title, sub) { $("banner-title").textContent = title; $("banner-sub").textContent = sub || ""; $("banner").hidden = false; $("banner").classList.remove("show"); void $("banner").offsetWidth; $("banner").classList.add("show"); bannerT = 4; }
let cardT = 0;
function showCard(p) {
  const r = RARITY[p.rarity], el = $("card"); el.style.borderColor = r.color;
  $("card-rarity").textContent = r.name; $("card-rarity").style.color = r.color; $("card-name").textContent = `${p.name}${P.n[p.id] > 1 ? ` x${P.n[p.id]}` : ""}`; $("card-desc").textContent = p.desc;
  el.hidden = false; el.classList.remove("show"); void el.offsetWidth; el.classList.add("show"); cardT = 3.2;
}
function renderPowerups() {
  const box = $("powers"); box.textContent = "";
  const mine = $("powers-mine"), all = $("powers-all"); mine.textContent = ""; all.textContent = "";
  const row = (p, n) => {
    const r = RARITY[p.rarity], d = document.createElement("div"); d.className = "pw-row" + (n ? "" : " missing");
    const ic = document.createElement("span"); ic.className = "pw-ic"; ic.textContent = p.icon; ic.style.color = r.color; ic.style.borderColor = r.color;
    const tx = document.createElement("div"); const nm = document.createElement("b"); nm.textContent = p.name + (n ? ` x${n}` : ""); nm.style.color = r.color;
    const ds = document.createElement("small"); ds.textContent = `${r.name}. ${p.desc}`; tx.append(nm, ds); d.append(ic, tx); return d;
  };
  for (const p of POWERUPS) {
    const n = P.n[p.id] || 0;
    all.appendChild(row(p, n));
    if (!n) continue;
    mine.appendChild(row(p, n));
    const t = document.createElement("div"); t.className = "pw"; t.style.borderColor = RARITY[p.rarity].color; t.title = `${p.name}: ${p.desc}`;
    const ic = document.createElement("span"); ic.textContent = p.icon; ic.style.color = RARITY[p.rarity].color; const ct = document.createElement("small"); ct.textContent = "x" + n; t.append(ic, ct); box.appendChild(t);
  }
  if (!mine.childElementCount) mine.textContent = "Ingen power-ups endnu. Åbn kister for at få dem.";
  const odds = document.createElement("div"); odds.className = "odds";
  const h = document.createElement("b"); h.textContent = "Kisterne"; odds.appendChild(h);
  for (const c of CHESTS) { const p = document.createElement("small"); p.textContent = `${c.name} (${c.price} mønter): ${oddsText(c)}`; odds.appendChild(p); }
  all.appendChild(odds);
  const total = Object.values(P.n).reduce((a, b) => a + b, 0); $("powers-count").textContent = `${total} i alt, ${Object.keys(P.n).filter((k) => P.n[k]).length} af ${POWERUPS.length} slags`;
}
const cache = {};
const txt = (id, v) => { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } };
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
let codeT = 0;
function updateHUD(dt) {
  $("hp-fill").style.width = (clamp(P.hp / S.maxHp, 0, 1) * 100) + "%"; txt("hp-text", `${Math.ceil(Math.max(0, P.hp))} / ${Math.round(S.maxHp)}`);
  $("st-fill").style.width = (clamp(P.stamina / S.stamina, 0, 1) * 100) + "%";
  txt("coins", `${P.coins} mønter`); txt("slot", `${P.slot === "ranged" && P.ranged ? P.ranged.name : P.weapon.name}${P.ranged ? " (1/2 skifter)" : ""}${P.slot === "melee" ? " · Hold venstreklik: overhåndsslag" : ""} · Højreklik: ${specialName()} ${P.specialCd > 0 ? `(${Math.ceil(P.specialCd)} s)` : "klar"}`); txt("potions", P.potions ? `${P.potions} eliksir (Q)` : "");
  txt("day", `Dag ${G.day}${G.creative ? " · KREATIV (K)" : ""}`); if (G.creative && cheats.stamina) P.stamina = S.stamina; txt("goal", G.hearts.lit ? `Mål: besejr ${bossName("warden")}` : `Mål: bosshjerter ${G.hearts.got.length}/3, så fyrtårnet`); txt("clock", G.night ? `Morgen om ${fmt(CYCLE - G.tod)}` : `Nat om ${fmt(DAY_LEN - G.tod)}`);
  $("clock").className = G.night ? "night" : "";
  const it = nearestInteract();
  let pr = "";
  if (it?.kind === "chest") { const d = chestDef(it.c.tier); pr = it.c.golden ? "[E] Åbn den gyldne kiste (gratis)" : `[E] Åbn ${d.name.toLowerCase()}n (${chestPrice(it.c)} mønter)`; }
  else if (it?.kind === "tomb") pr = `[E] Væk ${TOMB_TYPES[it.t.type].name.toLowerCase()}: ${TOMB_TYPES[it.t.type].desc.toLowerCase()}`;
  else if (it?.kind === "smith") pr = "[E] Køb våben og rustning hos smeden";
  else if (it?.kind === "revive") pr = reviveWho ? `Genopliver ${it.r.name}... ${Math.round((reviveT / REVIVE_TIME) * 100)} %` : `Hold [E] nede for at genoplive ${it.r.name}`;
  else if (it?.kind === "merchant") pr = "[E] Se hvad købmanden sælger";
  else if (it?.kind === "statue") { const n = Object.values(G.remotes).filter((r) => r.dead).length; pr = n ? `[E] Genopliv ${n === 1 ? "din faldne holdkammerat" : `${n} faldne holdkammerater`} her (${statuePrice()} mønter)` : "Genoplivningsstatue: her kan faldne holdkammerater bringes tilbage"; }
  else if (it?.kind === "lighthouse") { const H = G.hearts; pr = H.got.length > H.placed.length ? "[E] Sæt bosshjerterne i fyrtårnet" : H.placed.length === 3 && !H.lit ? `[E] Tænd fyrtårnet og kald ${bossName("warden")} frem` : H.lit ? "Fyrtårnet er tændt" : `Fyrtårnet mangler ${3 - H.placed.length} bosshjerter. Bosserne bærer dem.`; }
  txt("prompt", P.dead ? "" : pr);
  const boss = G.mobs.find((m) => m.boss && !m.dying);
  $("bossbar").hidden = !boss;
  if (boss) { txt("boss-name", `${boss.def.name}${boss.level > 1 ? ` (niveau ${boss.level})` : ""}`); $("boss-fill").style.width = (clamp(boss.hp / boss.maxHp, 0, 1) * 100) + "%"; }
  const ch = P.charging ? Math.min(1, P.chargeT / (P.slot === "ranged" && P.ranged && P.ranged.type === "bow" ? P.ranged.draw : heavyTime())) : 0;
  $("cross").style.transform = `scale(${1 + ch * 2.5})`; $("cross").style.background = ch >= 1 ? "#ffd23a" : ch > 0 ? "#ffb070" : "#fff";
  hurtA = Math.max(0, hurtA - dt * 1.5); $("hurt").style.opacity = String(P.dead ? 0.5 : hurtA + (P.hp / S.maxHp < 0.3 ? 0.25 + Math.sin(G.time * 6) * 0.1 : 0));
  $("downed").hidden = !(P.dead && online());
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $("banner").hidden = true; }
  if (cardT > 0) { cardT -= dt; if (cardT <= 0) $("card").hidden = true; }
  codeT -= dt; if (codeT <= 0) { codeT = 1; renderCode(); }
}
const mm = $("minimap").getContext("2d"); let mmT = 0;
function updateMinimap(dt) {
  mmT -= dt; if (mmT > 0) return; mmT = 0.2;
  const W = 170, k = W / SIZE, X = (x) => (x + SIZE / 2) * k, Z = (z) => (z + SIZE / 2) * k;
  mm.drawImage(world.mapCanvas, 0, 0, W, W);
  if (G.night) { mm.fillStyle = "rgba(10,15,40,.35)"; mm.fillRect(0, 0, W, W); }
  if (G.hearts.lit) { mm.fillStyle = "#fff2a0"; mm.beginPath(); mm.arc(X(world.lighthouse.x), Z(world.lighthouse.z), 5, 0, 6.28); mm.fill(); }
  mm.fillStyle = "#fff"; for (const v of world.villages) mm.fillRect(X(v.x) - 3, Z(v.z) - 3, 6, 6);
  const chestCol = ["#c98a4a", "#b0b8c4", "#eef4ff", "#ffd23a"];
  for (const c of world.chests) { if (c.open) continue; mm.fillStyle = c.golden ? "#ff9a1a" : chestCol[c.tier]; const s = c.golden || c.tier >= 2 ? 3 : 2; mm.fillRect(X(c.x) - s / 2, Z(c.z) - s / 2, s, s); }
  for (const t of world.tombs) { if (t.used) continue; mm.fillStyle = "#" + TOMB_TYPES[t.type].color.toString(16).padStart(6, "0"); mm.fillRect(X(t.x) - 2, Z(t.z) - 2, 4, 4); }
  for (const m of G.mobs) { if (m.dying) continue; mm.fillStyle = m.boss ? "#ff2a2a" : m.elite ? "#b060ff" : "rgba(220,40,40,.8)"; const r = m.boss ? 4 : 1.3; mm.beginPath(); mm.arc(X(m.x), Z(m.z), r, 0, 6.28); mm.fill(); }
  if (merchant) { mm.fillStyle = "#ffd23a"; mm.strokeStyle = "#5a3a00"; mm.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.28 - 1.57, rr = k % 2 ? 2.5 : 6; mm.lineTo(X(merchant.x) + Math.cos(a) * rr, Z(merchant.z) + Math.sin(a) * rr); } mm.closePath(); mm.fill(); mm.stroke(); }
  for (const p of pings) { mm.strokeStyle = "#5fe0ff"; mm.lineWidth = 2; mm.beginPath(); mm.arc(X(p.x), Z(p.z), 4 + Math.sin(G.time * 6) * 1.5, 0, 6.28); mm.stroke(); mm.lineWidth = 1; }
  for (const r of Object.values(G.remotes)) { mm.fillStyle = r.dead ? "#888" : "#5fff8a"; mm.beginPath(); mm.arc(X(r.pos.x), Z(r.pos.z), 3, 0, 6.28); mm.fill(); }
  mm.save(); mm.translate(X(P.pos.x), Z(P.pos.z)); mm.rotate(-P.yaw); mm.fillStyle = "#4af"; mm.strokeStyle = "#012"; mm.beginPath(); mm.moveTo(0, -6); mm.lineTo(4, 4); mm.lineTo(-4, 4); mm.closePath(); mm.fill(); mm.stroke(); mm.restore();
}

// ---------------------------------------------------------------- death, reviving and the end of a run
function die(by) {
  P.dead = true; P.hp = 0; sfx.death();
  if (!online()) { gameOver(by); return; }
  toast(`${by || "Noget"} fik ram på dig. En holdkammerat kan hjælpe dig op, eller du rejser dig ved daggry.`, "bad");
}
function revive() {
  P.dead = false; P.hp = S.maxHp * 0.6; const v = world.villages[0]; P.pos.set(v.x, v.y, v.z + 4); P.iframe = 3;
  toast("Du er tilbage! Du vågner i landsbyen.", "good");
}
let deadBy = "";
function gameOver(by) {
  if (!$("dead").hidden) return;
  if (by) deadBy = by;
  G.paused = true; document.exitPointerLock(); setMusic("off");
  $("dead-by").textContent = (online() ? `Hele holdet faldt på dag ${G.day}.` : `${deadBy || "Noget"} fik ram på dig på dag ${G.day}.`) + ` Du fik ${giveDust(false)} relikviestøv. Brug det under Relikvier i menuen.`;
  fillStats();
  $("dead-title").textContent = "Du døde";
  $("b-travel").hidden = true; $("b-same").hidden = true; $("b-again").hidden = false; $("b-again").textContent = "Til hovedmenuen";
  $("dead").hidden = false; $("hud").hidden = true;
}
let dustGiven = false;
function giveDust(won) {
  if (dustGiven || G.creative) return 0; dustGiven = true;
  const d = Math.round((G.day * 4 + G.stats.bosses * 15 + G.stats.kills / 10 + (won ? 120 : 0)) * G.theme.mult);
  relics.dust += d; saveRelics(); return d;
}
function fillStats() {
  const total = Object.values(P.n).reduce((a, b) => a + b, 0);
  const rows = [["Verden", G.theme.name], ["Sværhedsgrad", G.diff.name], ["Dage", G.day], ["Bosshjerter", `${G.hearts.got.length} af 3`], ["Monstre nakket", G.stats.kills], ["Bosser besejret", G.stats.bosses], ["Kister åbnet", G.stats.chests], ["Power-ups", total], ["Mønter samlet", G.stats.coins], ["Våben", P.weapon.name], ["Rustning", P.armor.name]];
  const box = $("dead-stats"); box.textContent = "";
  for (const [a, b] of rows) { const l = document.createElement("span"); l.textContent = a; const v = document.createElement("b"); v.textContent = b; box.append(l, v); }
}
$("b-again").onclick = () => { location.href = location.pathname; };
$("b-travel").onclick = () => { if (!$("b-travel").hidden && G.hearts.lit) hostTravel(); };

// ---------------------------------------------------------------- starting a game
function buildWorld(scatter) {
  if (world) return;
  world = G.world = createWorld(scene, seed, QUALITY, { scatter, theme: G.theme });
  world.spawnApples(Math.round(260 * G.diff.apples)); makeEnv(); G.village = createVillage(G, world, scene);
}
function beginPlay() {
  initAudio(); G.started = true; G.paused = false; $("menu").hidden = true; $("hud").hidden = false;
  const v = world.villages[0]; P.pos.set(v.x, v.y, v.z + 4); P.yaw = Math.PI;
  if (!G.creative) P.coins += 30 * rl("purse"); restat(); P.hp = S.maxHp; $("b-p-creative").hidden = !G.creative;
  renderPowerups(); renderCode(); canvas.requestPointerLock();
}
function readMenu() {
  P.name = ($("name").value.trim() || "Spiller").slice(0, 16);
  try { localStorage.setItem("slash.name", P.name); } catch (e) {}
  G.diffKey = $("difficulty").value; G.diff = DIFFICULTY[G.diffKey]; G.creative = $("mode").value === "creative";
}
function startGame(withFriends) {
  readMenu(); initAudio();
  if (withFriends) { if (typeof Peer === "undefined") { toast("Multiplayer kunne ikke indlæses. Du spiller alene.", "bad"); } else startHosting(); }
  G.tod = 25; beginPlay(); if (G.creative) setTimeout(() => toast("Kreativ tilstand: tryk K for at give dig selv våben, power-ups og kalde monstre frem.", "good"), 1500);
  banner("Dag 1", withFriends ? "Giv dine venner koden til højre. Målet: tre bosshjerter i fyrtårnet." : "Bliv stærk nok til bosserne. Deres tre hjerter tænder fyrtårnet, og så kan du slippe væk.");
}
$("b-solo").onclick = () => startGame(false);
$("b-host").onclick = () => startGame(true);
$("b-join").onclick = () => {
  readMenu(); const code = $("code").value.trim().toUpperCase();
  if (code.length !== 5) { $("menu-msg").textContent = "Koden har 5 tegn."; return; }
  if (typeof Peer === "undefined") { $("menu-msg").textContent = "Multiplayer kunne ikke indlæses. Genindlæs siden."; return; }
  initAudio(); joinGame(code);
};
try { $("name").value = localStorage.getItem("slash.name") || ""; } catch (e) {}
$("difficulty").value = "normal";
{
  const sel = $("world"), open = unlockedWorlds();
  WORLDS.forEach((w, i) => { const o = new Option(i < open ? `${w.name}: ${w.desc}` : `${w.name} (låst: vind ${WORLDS[i - 1].name} først)`, String(i)); o.disabled = i >= open; sel.add(o); });
  sel.value = String(open - 1); setTheme(open - 1);
  $("mode").onchange = () => { const cr = $("mode").value === "creative"; [...sel.options].forEach((o, i) => { o.disabled = !cr && i >= open; o.textContent = i < open || cr ? `${WORLDS[i].name}: ${WORLDS[i].desc}` : `${WORLDS[i].name} (låst: vind ${WORLDS[i - 1].name} først)`; }); if (!cr && Number(sel.value) >= open) { sel.value = String(open - 1); sel.onchange(); } };
  sel.onchange = () => { setTheme(Number(sel.value)); swapWorldTo(-1); menuWorldSeed = seed = Math.floor(Math.random() * 1e9); buildWorldForMenu(); };
}
// the island behind the menu (a guest swaps it for the host's island when they join)
let menuWorldSeed = seed;
$("menu-msg").textContent = "Henter øen og figurerne...";
modelsReady.then(() => {
  $("menu-msg").textContent = ""; buildWeapon(); buildWorldForMenu();
  for (const b of ["b-solo", "b-host", "b-join"]) $(b).disabled = false;
  if (params.get("join")) { $("code").value = params.get("join"); }
});
function buildWorldForMenu() { world = G.world = createWorld(scene, menuWorldSeed, QUALITY, { scatter: true, theme: G.theme }); world.spawnApples(Math.round(260 * G.diff.apples)); makeEnv(); G.village = createVillage(G, world, scene); }
// a guest needs the host's island instead of the menu one
function swapWorldTo(newSeed) {
  if (world && world.seed === newSeed) return;
  const keep = new Set([camera, hemi, sun, sun.target, pMesh]);
  for (const o of [...scene.children]) if (!keep.has(o)) scene.remove(o);
  world = G.world = null; env = null; seed = newSeed;
}

// ---------------------------------------------------------------- main loop
let last = performance.now(), menuA = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const realDt = Math.min(0.1, (now - last) / 1000); last = now;
  adaptResolution(realDt);
  if (!world) { renderer.render(scene, camera); return; } // the models are still loading
  if (!G.started) {
    menuA += realDt * 0.04; const r = 160;
    camera.position.set(Math.cos(menuA) * r, 70, Math.sin(menuA) * r); camera.lookAt(world.village.x, 5, world.village.z);
    applySky(DAY_LEN * 0.32, realDt);
    renderer.render(scene, camera); return;
  }
  let dt = G.paused ? 0 : realDt;
  if (hitStop > 0) { hitStop -= realDt; dt *= 0.06; }
  if (!G.paused) {
    G.time += dt;
    updateSpecial(dt); updatePlayer(dt); updateArrows(dt); updateBolts(dt); updatePet(dt); updatePings(dt); updateDayNight(dt);
    if (G.isHost) { updateSpawning(dt); updateMobs(G, dt); } else updatePuppets(G, dt);
    if (G.village) G.village.update(dt, camera.position);
    updateHazards(G, dt); updateCoins(dt); updateApples(); if (online()) updateRevive(dt); updateChests(dt); updateRemotes(dt);
    for (let i = bolts.length - 1; i >= 0; i--) { bolts[i].t -= dt; if (bolts[i].t <= 0) { scene.remove(bolts[i].line); bolts.splice(i, 1); } }
    setListener(P.pos.x, P.pos.z, P.yaw);
    setMusic(G.mobs.some((m) => m.boss && !m.dying) ? "boss" : G.night ? "night" : "day");
  }
  if (online()) netTick(realDt);
  updateParticles(dt); updateFloaters(realDt); updateHUD(realDt); updateMinimap(realDt);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

if (location.hash === "#debug") window.__slash = { G, P, keys, cheats, openCreative, renderCreative, makeCharacter, holdWeapon, hostTravel, win, RANGED, releaseCharge, heavyAttack, WEAPONS, ARMORS, myBolts, buildWeapon, special, tryRoll, hostNight, myArrows, setPet, hostMerchant, placePing, get merchant() { return merchant; }, get pet() { return pet; }, relics, renderRelics, openMerchant, pings, get world() { return world; }, get S() { return S; }, grantPowerup, rollPowerup, byId, spawnMob, spawnBoss, hostNight, hostDay, interact, nearestInteract, attack, swingHits, renderer, dropCoins, MOBS, startGame, get pixelRatio() { return pixelRatio; } };
