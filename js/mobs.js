// Monsters, bosses and their attacks (hazards). The game object G comes from main.js.
import * as THREE from "three";
import { sfx } from "./audio.js";

const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; return o; };
const ball = (r, m, x = 0, y = 0, z = 0, seg = 7) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)), m); o.position.set(x, y, z); o.castShadow = true; return o; };
const glow = (c) => new THREE.MeshBasicMaterial({ color: c });
// a limb that swings from its top: a pivot group holding a box hanging down
function limb(w, h, d, m, x, y, z) { const p = new THREE.Group(); p.position.set(x, y, z); const b = box(w, h, d, m, 0, -h / 2, 0); p.add(b); return p; }

// ---------------------------------------------------------------- normal monsters
export const MOBS = {
  slime: { name: "Slim", hp: 28, dmg: 8, speed: 3.2, coins: 3, r: 0.6, reach: 1.4, cd: 1.2, wind: 0.35, h: 1.0 },
  goblin: { name: "Nisse", hp: 40, dmg: 9, speed: 4.6, coins: 4, r: 0.45, reach: 1.6, cd: 1.0, wind: 0.35, h: 1.4 },
  skeleton: { name: "Skelet", hp: 65, dmg: 13, speed: 3.7, coins: 7, r: 0.45, reach: 1.8, cd: 1.2, wind: 0.4, h: 1.9 },
  wolf: { name: "Ulv", hp: 50, dmg: 11, speed: 6.4, coins: 6, r: 0.6, reach: 1.7, cd: 0.9, wind: 0.3, h: 1.1 },
  troll: { name: "Trold", hp: 260, dmg: 24, speed: 3.0, coins: 26, r: 1.1, reach: 2.7, cd: 1.6, wind: 0.7, h: 3.2 },
  guardian: { name: "Gravvogter", hp: 420, dmg: 22, speed: 4.1, coins: 45, r: 0.9, reach: 2.5, cd: 1.3, wind: 0.5, h: 2.8 },
};
const MESH = {
  slime() {
    const g = new THREE.Group(), m = lam(0x5fcf5a, { transparent: true, opacity: 0.88 });
    const body = ball(0.62, m, 0, 0.55, 0, 8); body.scale.set(1, 0.85, 1);
    const eyeM = glow(0x111111); body.add(ball(0.09, eyeM, -0.2, 0.15, -0.55, 5), ball(0.09, eyeM, 0.2, 0.15, -0.55, 5));
    g.add(body); g.userData = { body, mat: m }; return g;
  },
  goblin() {
    const g = new THREE.Group(), skin = lam(0x6aa84f), cloth = lam(0x7a4b2a);
    const body = box(0.6, 0.6, 0.4, cloth, 0, 0.75, 0), head = ball(0.32, skin, 0, 1.25, 0);
    head.add(new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 4), skin).translateX(-0.35).rotateZ(1.3), new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 4), skin).translateX(0.35).rotateZ(-1.3));
    head.add(ball(0.06, glow(0xffe14d), -0.12, 0.05, -0.28, 4), ball(0.06, glow(0xffe14d), 0.12, 0.05, -0.28, 4));
    const armL = limb(0.16, 0.5, 0.16, skin, -0.4, 1.0, 0), armR = limb(0.16, 0.5, 0.16, skin, 0.4, 1.0, 0), legL = limb(0.2, 0.45, 0.2, cloth, -0.16, 0.45, 0), legR = limb(0.2, 0.45, 0.2, cloth, 0.16, 0.45, 0);
    const club = box(0.12, 0.6, 0.12, lam(0x5a3a1f), 0, -0.55, -0.15); armR.add(club);
    g.add(body, head, armL, armR, legL, legR); g.userData = { body, head, armL, armR, legL, legR, mat: cloth }; return g;
  },
  skeleton() {
    const g = new THREE.Group(), bone = lam(0xe9e4d4);
    const body = box(0.5, 0.75, 0.25, bone, 0, 1.25, 0), head = box(0.4, 0.4, 0.4, bone, 0, 1.85, 0);
    head.add(box(0.1, 0.1, 0.05, glow(0xff3b3b), -0.1, 0.03, -0.2), box(0.1, 0.1, 0.05, glow(0xff3b3b), 0.1, 0.03, -0.2));
    const armL = limb(0.12, 0.7, 0.12, bone, -0.33, 1.58, 0), armR = limb(0.12, 0.7, 0.12, bone, 0.33, 1.58, 0), legL = limb(0.14, 0.85, 0.14, bone, -0.13, 0.86, 0), legR = limb(0.14, 0.85, 0.14, bone, 0.13, 0.86, 0);
    armR.add(box(0.07, 0.9, 0.04, lam(0x9aa0a8), 0, -0.9, -0.2));
    g.add(body, head, armL, armR, legL, legR); g.userData = { body, head, armL, armR, legL, legR, mat: bone }; return g;
  },
  wolf() {
    const g = new THREE.Group(), fur = lam(0x5d5f66);
    const body = box(0.55, 0.5, 1.2, fur, 0, 0.75, 0), head = box(0.4, 0.4, 0.5, fur, 0, 0.95, -0.75);
    head.add(box(0.22, 0.2, 0.3, fur, 0, -0.08, -0.35), new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 4), fur).translateY(0.28).translateX(-0.12), new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 4), fur).translateY(0.28).translateX(0.12));
    head.add(box(0.07, 0.06, 0.05, glow(0xffd23a), -0.11, 0.06, -0.25), box(0.07, 0.06, 0.05, glow(0xffd23a), 0.11, 0.06, -0.25));
    const legL = limb(0.14, 0.55, 0.14, fur, -0.2, 0.55, -0.45), legR = limb(0.14, 0.55, 0.14, fur, 0.2, 0.55, -0.45), armL = limb(0.14, 0.55, 0.14, fur, -0.2, 0.55, 0.45), armR = limb(0.14, 0.55, 0.14, fur, 0.2, 0.55, 0.45);
    const tail = box(0.12, 0.12, 0.6, fur, 0, 0.9, 0.85); tail.rotation.x = 0.5;
    g.add(body, head, legL, legR, armL, armR, tail); g.userData = { body, head, armL, armR, legL, legR, mat: fur, quad: true }; return g;
  },
  troll() {
    const g = new THREE.Group(), skin = lam(0x7d8f6a), cloth = lam(0x5a4632);
    const body = box(1.6, 1.5, 1.0, skin, 0, 2.0, 0), head = box(0.8, 0.7, 0.75, skin, 0, 3.0, -0.15);
    head.add(box(0.15, 0.1, 0.05, glow(0xff8a1a), -0.2, 0.08, -0.38), box(0.15, 0.1, 0.05, glow(0xff8a1a), 0.2, 0.08, -0.38), box(0.2, 0.25, 0.2, skin, 0, -0.05, -0.45));
    const armL = limb(0.45, 1.5, 0.45, skin, -1.05, 2.6, 0), armR = limb(0.45, 1.5, 0.45, skin, 1.05, 2.6, 0), legL = limb(0.55, 1.25, 0.55, cloth, -0.45, 1.25, 0), legR = limb(0.55, 1.25, 0.55, cloth, 0.45, 1.25, 0);
    armR.add(box(0.35, 1.4, 0.35, lam(0x6b4a2a), 0, -1.6, -0.3));
    g.add(body, head, armL, armR, legL, legR); g.userData = { body, head, armL, armR, legL, legR, mat: skin }; return g;
  },
  guardian() {
    const g = new THREE.Group(), armor = lam(0x3b3f4a), bone = lam(0xd8d2c0);
    const body = box(1.0, 1.1, 0.6, armor, 0, 1.75, 0), head = box(0.55, 0.6, 0.55, armor, 0, 2.6, 0);
    head.add(box(0.4, 0.08, 0.05, glow(0xc06bff), 0, 0.03, -0.29));
    const armL = limb(0.25, 1.0, 0.25, armor, -0.65, 2.2, 0), armR = limb(0.25, 1.0, 0.25, armor, 0.65, 2.2, 0), legL = limb(0.3, 1.2, 0.3, bone, -0.25, 1.2, 0), legR = limb(0.3, 1.2, 0.3, bone, 0.25, 1.2, 0);
    armR.add(box(0.1, 1.6, 0.06, lam(0x9b7bd6, { emissive: 0x2a1050 }), 0, -1.4, -0.3));
    armL.add(box(0.1, 0.9, 0.7, armor, -0.15, -0.8, 0));
    g.add(body, head, armL, armR, legL, legR); g.userData = { body, head, armL, armR, legL, legR, mat: armor }; return g;
  },
};

// ---------------------------------------------------------------- bosses
export const BOSSES = {
  colossus: { name: "Stenkolossen", hp: 1800, dmg: 30, speed: 3.3, coins: 260, r: 2.2, reach: 4.8, h: 6.5, title: "Kæmpen af sten. Hop over hans chokbølger!" },
  witch: { name: "Skyggeheksen", hp: 1400, dmg: 18, speed: 4.4, coins: 300, r: 1.0, reach: 3, h: 3.6, title: "Hun teleporterer og skyder med kugler, der følger efter dig." },
  firetroll: { name: "Ildtrolden", hp: 2400, dmg: 32, speed: 4.3, coins: 380, r: 2.0, reach: 5, h: 5.5, title: "Ild fra munden og spring der efterlader flammer." },
};
const BOSS_MESH = {
  colossus() {
    const g = new THREE.Group(), stone = lam(0x8d8a84), moss = lam(0x5b7a3a), eye = glow(0xff9a2a);
    const body = box(3.0, 2.8, 2.0, stone, 0, 4.1, 0); body.add(box(3.05, 0.5, 2.05, moss, 0, 1.2, 0));
    const head = box(1.4, 1.2, 1.3, stone, 0, 6.1, -0.2); head.add(box(0.3, 0.2, 0.05, eye, -0.35, 0.1, -0.66), box(0.3, 0.2, 0.05, eye, 0.35, 0.1, -0.66));
    const armL = limb(1.0, 3.2, 1.0, stone, -2.1, 5.2, 0), armR = limb(1.0, 3.2, 1.0, stone, 2.1, 5.2, 0);
    armL.add(box(1.4, 1.2, 1.4, stone, 0, -3.4, 0)); armR.add(box(1.4, 1.2, 1.4, stone, 0, -3.4, 0));
    const legL = limb(1.1, 2.7, 1.1, stone, -0.8, 2.7, 0), legR = limb(1.1, 2.7, 1.1, stone, 0.8, 2.7, 0);
    g.add(body, head, armL, armR, legL, legR); g.userData = { body, head, armL, armR, legL, legR, mat: stone }; return g;
  },
  witch() {
    const g = new THREE.Group(), robe = lam(0x4a2a6e), skin = lam(0x9fc28a), hatM = lam(0x1d1a24);
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.4, 8), robe); body.position.y = 1.4; body.castShadow = true;
    const head = ball(0.42, skin, 0, 2.85, 0); head.add(ball(0.07, glow(0xd07bff), -0.14, 0.05, -0.38, 4), ball(0.07, glow(0xd07bff), 0.14, 0.05, -0.38, 4), new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.35, 4), skin).translateZ(-0.45).rotateX(-1.5));
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.06, 12), hatM); brim.position.y = 3.2; const hat = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.2, 8), hatM); hat.position.set(0, 3.8, 0.1); hat.rotation.x = 0.2;
    const armL = limb(0.2, 1.0, 0.2, robe, -0.6, 2.3, 0), armR = limb(0.2, 1.0, 0.2, robe, 0.6, 2.3, 0);
    const staff = box(0.08, 2.6, 0.08, lam(0x3d2a1a), 0, -0.6, -0.2); staff.add(ball(0.22, glow(0xc06bff), 0, 1.4, 0, 8)); armR.add(staff);
    g.add(body, head, brim, hat, armL, armR); g.userData = { body, head, armL, armR, mat: robe, float: true }; return g;
  },
  firetroll() {
    const g = new THREE.Group(), skin = lam(0x7a2e1e), crack = glow(0xffa030), horn = lam(0xe8dcc0);
    const body = box(2.6, 2.2, 1.6, skin, 0, 3.3, 0); body.add(box(0.3, 1.6, 0.05, crack, -0.5, 0, -0.81), box(0.25, 1.2, 0.05, crack, 0.6, 0.2, -0.81));
    const head = box(1.3, 1.1, 1.2, skin, 0, 5.0, -0.3); head.add(box(0.28, 0.16, 0.05, crack, -0.3, 0.1, -0.61), box(0.28, 0.16, 0.05, crack, 0.3, 0.1, -0.61));
    const hornG = new THREE.ConeGeometry(0.18, 0.9, 6); head.add(new THREE.Mesh(hornG, horn).translateX(-0.55).translateY(0.6).rotateZ(0.5), new THREE.Mesh(hornG, horn).translateX(0.55).translateY(0.6).rotateZ(-0.5));
    const armL = limb(0.8, 2.6, 0.8, skin, -1.8, 4.2, 0), armR = limb(0.8, 2.6, 0.8, skin, 1.8, 4.2, 0), legL = limb(0.9, 2.2, 0.9, skin, -0.7, 2.2, 0), legR = limb(0.9, 2.2, 0.9, skin, 0.7, 2.2, 0);
    const breath = new THREE.Mesh(new THREE.ConeGeometry(4, 11, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    breath.rotation.x = -Math.PI / 2; breath.position.set(0, 0, -6); breath.visible = false; head.add(breath);
    g.add(body, head, armL, armR, legL, legR); g.userData = { body, head, armL, armR, legL, legR, mat: skin, breath }; return g;
  },
};

// ---------------------------------------------------------------- health bars over monsters
const barG = new THREE.PlaneGeometry(1, 0.12), barBg = new THREE.MeshBasicMaterial({ color: 0x220000, depthTest: false }), barFg = new THREE.MeshBasicMaterial({ color: 0xe23b3b, depthTest: false });
function addBar(m) {
  const g = new THREE.Group(), bg = new THREE.Mesh(barG, barBg), fg = new THREE.Mesh(barG, barFg);
  fg.position.z = 0.001; bg.renderOrder = fg.renderOrder = 10; g.add(bg, fg); g.position.y = m.def.h + 0.4; g.visible = false; m.mesh.add(g); m.bar = g; m.barFg = fg;
  const w = Math.max(0.9, m.def.r * 1.6); g.scale.set(w, 1, 1);
}

export function spawnMob(G, type, x, z, opts = {}) {
  const def = MOBS[type], lvl = G.mobLevel(), boost = opts.elite ? 1.4 : 1;
  const mesh = MESH[type](), shared = MESH_SHARED_MAT(mesh); // its own body material, so it can flash when hit
  const m = { type, def, mesh, x, z, y: G.world.height(x, z), vy: 0, hp: def.hp * lvl.hp * boost, maxHp: def.hp * lvl.hp * boost, dmg: def.dmg * lvl.dmg, speed: def.speed * (0.92 + Math.random() * 0.16), r: def.r, atkT: 1, state: "idle", t: Math.random() * 10, kx: 0, kz: 0, burnT: 0, burnDps: 0, flash: 0, yaw: Math.random() * 6.28, wanderT: 0, wx: x, wz: z, aggro: opts.aggro || false, coins: def.coins * lvl.coins * boost, elite: opts.elite, tomb: opts.tomb, hitBy: 0, flashMats: shared };
  mesh.position.set(x, m.y, z); G.scene.add(mesh); addBar(m); G.mobs.push(m);
  return m;
}
// collect the materials of the creature's main colour and replace them with one per-creature copy
function MESH_SHARED_MAT(mesh) {
  const base = mesh.userData.mat, own = base.clone(), list = [own];
  mesh.traverse((o) => { if (o.isMesh && o.material && o.material.color && o.material.color.equals(base.color) && o.material.type === base.type) o.material = own; });
  mesh.userData.mat = own; return list;
}

export function spawnBoss(G, kind, level, x, z) {
  const def = BOSSES[kind], mesh = BOSS_MESH[kind](), mult = 1 + 0.7 * (level - 1);
  const shared = MESH_SHARED_MAT(mesh);
  const m = { type: kind, def, mesh, boss: true, level, x, z, y: G.world.height(x, z), vy: 0, hp: def.hp * mult, maxHp: def.hp * mult, dmg: def.dmg * (1 + 0.25 * (level - 1)), speed: def.speed, r: def.r, atkT: 2.5, state: "chase", st: 0, t: 0, kx: 0, kz: 0, burnT: 0, burnDps: 0, flash: 0, yaw: 0, aggro: true, coins: def.coins * level, flashMats: shared, summonT: 8, sub: 0 };
  mesh.position.set(x, m.y, z); G.scene.add(mesh); G.mobs.push(m);
  sfx.roar([x, z]);
  return m;
}

// ---------------------------------------------------------------- hazards: shockwave rings, impact markers, orbs, fire pools
const ringG = new THREE.TorusGeometry(1, 0.22, 6, 40), ringM = new THREE.MeshBasicMaterial({ color: 0xffb070, transparent: true, opacity: 0.85 });
const markG = new THREE.RingGeometry(0.85, 1, 32), markFillG = new THREE.CircleGeometry(1, 32);
const markM = new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }), markFillM = new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
const orbG = new THREE.SphereGeometry(0.4, 10, 8), orbM = new THREE.MeshBasicMaterial({ color: 0xc46bff }), rockG = new THREE.DodecahedronGeometry(0.9, 0), rockM = lam(0x8d8a84);
const poolM = new THREE.MeshBasicMaterial({ color: 0xff6a10, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
function flat(G, geo, mat, x, z, r) { const o = new THREE.Mesh(geo, mat); o.rotation.x = -Math.PI / 2; o.position.set(x, G.world.height(x, z) + 0.12, z); o.scale.setScalar(r); G.scene.add(o); return o; }

function addRing(G, x, z, y, dmg, speed = 13, max = 30) { const mesh = new THREE.Mesh(ringG, ringM); mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, y + 0.35, z); G.scene.add(mesh); G.hazards.push({ kind: "ring", x, z, r: 1, speed, max, dmg, hit: false, mesh }); }
function addMarker(G, x, z, radius, delay, dmg, from, after) {
  const ring = flat(G, markG, markM, x, z, radius), fill = flat(G, markFillG, markFillM, x, z, 0.01);
  const h = { kind: "marker", x, z, radius, t: delay, total: delay, dmg, ring, fill, after };
  if (from) { h.rock = new THREE.Mesh(rockG, rockM); h.rock.scale.setScalar(1.1); h.from = from.clone(); h.rock.position.copy(from); G.scene.add(h.rock); }
  G.hazards.push(h); return h;
}
function addOrb(G, pos, vel, dmg, homing = 0, life = 6) { const mesh = new THREE.Mesh(orbG, orbM); mesh.position.copy(pos); G.scene.add(mesh); G.hazards.push({ kind: "orb", pos: pos.clone(), vel, dmg, homing, life, mesh }); }
function addPool(G, x, z, radius, life, dps) { const mesh = flat(G, markFillG, poolM, x, z, radius); G.hazards.push({ kind: "pool", x, z, radius, life, dps, mesh }); }

const tmp = new THREE.Vector3();
export function updateHazards(G, dt) {
  const P = G.player.pos, onGround = P.y - G.world.height(P.x, P.z) < 0.45;
  for (let i = G.hazards.length - 1; i >= 0; i--) {
    const h = G.hazards[i]; let done = false;
    if (h.kind === "ring") {
      h.r += h.speed * dt; h.mesh.scale.setScalar(h.r); h.mesh.material.opacity = 0.85 * (1 - h.r / h.max);
      const d = Math.hypot(P.x - h.x, P.z - h.z);
      if (!h.hit && onGround && Math.abs(d - h.r) < 0.9) { h.hit = true; G.damagePlayer(h.dmg, null, "Chokbølgen"); }
      done = h.r >= h.max;
    } else if (h.kind === "marker") {
      h.t -= dt; const k = 1 - Math.max(0, h.t) / h.total; h.fill.scale.setScalar(Math.max(0.01, h.radius * k));
      if (h.rock) { tmp.set(h.x, G.world.height(h.x, h.z) + 0.5, h.z); h.rock.position.lerpVectors(h.from, tmp, k); h.rock.position.y += Math.sin(k * Math.PI) * 9; h.rock.rotation.x += dt * 5; }
      if (h.t <= 0) {
        if (Math.hypot(P.x - h.x, P.z - h.z) < h.radius + 0.3 && P.y - G.world.height(P.x, P.z) < 2.2) G.damagePlayer(h.dmg, null, "Et nedslag");
        sfx.slam([h.x, h.z]); G.burst(h.x, G.world.height(h.x, h.z) + 0.3, h.z, h.rock ? 0x8d8a84 : 0xff7a2a, 14);
        if (h.after) h.after(h); done = true;
      }
    } else if (h.kind === "orb") {
      h.life -= dt;
      if (h.homing) { tmp.set(P.x, P.y + 1.1, P.z).sub(h.pos).normalize().multiplyScalar(h.vel.length()); h.vel.lerp(tmp, Math.min(1, h.homing * dt)); }
      h.pos.addScaledVector(h.vel, dt); h.mesh.position.copy(h.pos); h.mesh.scale.setScalar(1 + Math.sin(G.time * 20) * 0.15);
      if (h.pos.distanceTo(tmp.set(P.x, P.y + 1.0, P.z)) < 0.95) { G.damagePlayer(h.dmg, null, "En skyggekugle"); done = true; }
      if (h.pos.y < G.world.height(h.pos.x, h.pos.z)) done = true;
      if (h.life <= 0) done = true;
    } else if (h.kind === "pool") {
      h.life -= dt; h.mesh.material.opacity = 0.35 + Math.sin(G.time * 8 + h.x) * 0.1;
      if (onGround && Math.hypot(P.x - h.x, P.z - h.z) < h.radius) G.damagePlayer(h.dps * dt, null, "Ilden", true);
      done = h.life <= 0;
    }
    if (done) { for (const k of ["mesh", "ring", "fill", "rock"]) if (h[k]) G.scene.remove(h[k]); G.hazards.splice(i, 1); }
  }
}
export function clearHazards(G) { for (const h of G.hazards) for (const k of ["mesh", "ring", "fill", "rock"]) if (h[k]) G.scene.remove(h[k]); G.hazards.length = 0; }

// ---------------------------------------------------------------- behaviour
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
function face(m, tx, tz, dt, rate = 8) { const want = Math.atan2(-(tx - m.x), -(tz - m.z)); m.yaw += angDiff(want, m.yaw) * Math.min(1, dt * rate); }
function moveToward(G, m, tx, tz, speed, dt) {
  const dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz); if (d < 0.01) return;
  const step = Math.min(d, speed * dt), nx = m.x + (dx / d) * step, nz = m.z + (dz / d) * step;
  if (G.world.height(nx, nz) < -0.6 && !m.boss) return; // stay out of deep water
  m.x = nx; m.z = nz;
}
function animate(m, moving, dt) {
  const u = m.mesh.userData; m.t += dt * (moving ? m.speed * 1.6 : 2);
  const s = moving ? Math.sin(m.t) * 0.7 : 0;
  if (u.legL) { u.legL.rotation.x = s; u.legR.rotation.x = -s; }
  if (u.armL && m.state !== "windup") { u.armL.rotation.x = u.quad ? -s : -s * 0.8; u.armR.rotation.x = u.quad ? s : s * 0.8; }
  if (m.type === "slime") { const k = Math.abs(Math.sin(m.t * 0.8)); u.body.position.y = 0.55 + k * (moving ? 0.5 : 0.1); u.body.scale.set(1 + (1 - k) * 0.15, 0.85 - (1 - k) * 0.15, 1 + (1 - k) * 0.15); }
  if (u.float) m.mesh.position.y += 1.2 + Math.sin(m.t * 0.6) * 0.3;
}

export function updateMobs(G, dt) {
  const P = G.player.pos, cam = G.camera;
  for (let i = G.mobs.length - 1; i >= 0; i--) {
    const m = G.mobs[i];
    if (m.burnT > 0) { m.burnT -= dt; G.hurtMob(m, m.burnDps * dt, { dot: true }); if (m.dead) continue; }
    const dx = P.x - m.x, dz = P.z - m.z, dist = Math.hypot(dx, dz);
    let moving = false;
    if (m.boss) moving = bossThink(G, m, dt, dist);
    else {
      const aggroR = G.night ? 42 : 26;
      if (dist < aggroR || m.aggro) m.aggro = dist < aggroR * 1.6 || m.elite;
      m.atkT -= dt;
      if (m.state === "windup") {
        m.st -= dt; const u = m.mesh.userData;
        if (u.armR) { u.armR.rotation.x = -2.4 * (1 - Math.max(0, m.st) / m.def.wind); if (!u.quad && u.armL) u.armL.rotation.x = -1.2 * (1 - Math.max(0, m.st) / m.def.wind); }
        if (u.body && m.type !== "slime") u.body.rotation.x = 0.15;
        if (m.type === "slime") u.body.scale.y = 0.6;
        face(m, P.x, P.z, dt, 4);
        if (m.st <= 0) {
          m.state = "chase"; m.atkT = m.def.cd; if (u.body) u.body.rotation.x = 0;
          if (m.type === "wolf" || m.type === "slime") { m.kx -= Math.sin(m.yaw) * 7; m.kz -= Math.cos(m.yaw) * 7; } // lunge
          if (dist < m.def.reach + m.r + 0.7 && Math.abs(P.y - m.y) < 2.5) G.damagePlayer(m.dmg, m, m.def.name);
        }
      } else if (m.aggro) {
        face(m, P.x, P.z, dt);
        if (dist > m.def.reach + m.r * 0.5) { moveToward(G, m, P.x, P.z, m.speed * (G.night ? 1.1 : 1), dt); moving = true; }
        else if (m.atkT <= 0) { m.state = "windup"; m.st = m.def.wind; }
      } else {
        // wander about
        m.wanderT -= dt; if (m.wanderT <= 0) { m.wanderT = 3 + Math.random() * 4; const a = Math.random() * 6.28; m.wx = m.x + Math.cos(a) * 8; m.wz = m.z + Math.sin(a) * 8; }
        if (Math.hypot(m.wx - m.x, m.wz - m.z) > 0.5 && G.world.height(m.wx, m.wz) > 0.5) { face(m, m.wx, m.wz, dt, 3); moveToward(G, m, m.wx, m.wz, m.speed * 0.35, dt); moving = true; }
      }
    }
    // knockback, keep apart from each other, trees, ground
    m.x += m.kx * dt; m.z += m.kz * dt; const damp = Math.exp(-dt * 6); m.kx *= damp; m.kz *= damp;
    for (const o of G.mobs) { if (o === m) continue; const ox = m.x - o.x, oz = m.z - o.z, od = Math.hypot(ox, oz), mn = m.r + o.r; if (od < mn && od > 1e-3) { const push = ((mn - od) / od) * (o.boss ? 1 : 0.5); m.x += ox * push; m.z += oz * push; } }
    if (!m.boss) { const p = G.world.collide({ x: m.x, z: m.z }, m.r * 0.8); m.x = p.x; m.z = p.z; }
    const ground = G.world.height(m.x, m.z);
    if (m.air) { m.vy -= 30 * dt; m.y += m.vy * dt; if (m.y <= ground) { m.y = ground; m.air = false; } } else m.y = ground;
    m.mesh.position.set(m.x, m.y + (m.hop || 0), m.z); m.mesh.rotation.y = m.yaw;
    animate(m, moving, dt);
    // hit flash
    if (m.flash > 0) { m.flash -= dt; for (const mt of m.flashMats) mt.emissive.setHex(m.flash > 0 ? 0x993322 : 0x000000); }
    if (m.bar) { m.bar.visible = m.hp < m.maxHp; if (m.bar.visible) { m.bar.quaternion.copy(cam.quaternion); m.barFg.scale.x = Math.max(0.001, m.hp / m.maxHp); m.barFg.position.x = -(1 - m.barFg.scale.x) / 2; } }
    // far away and not chasing: remove (they come back as new spawns)
    if (!m.boss && !m.elite && dist > 110) { G.scene.remove(m.mesh); G.mobs.splice(i, 1); }
  }
}

// ---------------------------------------------------------------- boss brains: each picks an attack, winds up, does it, recovers
function bossThink(G, b, dt, dist) {
  const P = G.player.pos, u = b.mesh.userData; let moving = false;
  b.st -= dt; b.atkT -= dt; b.summonT -= dt;
  if (b.type === "witch") return witchThink(G, b, dt, dist);
  if (b.state === "chase") {
    face(b, P.x, P.z, dt, 3);
    if (dist > b.def.reach * 0.8) { moveToward(G, b, P.x, P.z, b.speed, dt); moving = true; }
    if (b.atkT <= 0) {
      const opts = b.type === "colossus" ? (dist < b.def.reach + 1 ? ["punch", "slam"] : dist < 22 ? ["slam", "boulders"] : ["boulders"]) : (dist < b.def.reach + 1 ? ["swipe", "breath"] : dist < 12 ? ["breath", "leap"] : ["leap"]);
      b.state = opts[Math.floor(Math.random() * opts.length)];
      b.st = { punch: 0.6, slam: 1.1, boulders: 0.8, swipe: 0.55, breath: 0.7, leap: 0.6 }[b.state]; b.sub = 0;
    }
  } else if (b.state === "punch" || b.state === "swipe") {
    face(b, P.x, P.z, dt, 2.5);
    u.armR.rotation.x = -2.6 * (1 - Math.max(0, b.st) / 0.6);
    if (b.st <= 0) {
      const ang = Math.abs(angDiff(Math.atan2(-(P.x - b.x), -(P.z - b.z)), b.yaw));
      if (dist < b.def.reach + 1 && ang < (b.state === "swipe" ? 1.0 : 0.7)) G.damagePlayer(b.dmg, b, b.def.name);
      sfx.slam([b.x, b.z]); u.armR.rotation.x = 0.4; b.state = "recover"; b.st = 0.7;
    }
  } else if (b.state === "slam") {
    u.armL.rotation.x = u.armR.rotation.x = -3.0 * (1 - Math.max(0, b.st) / 1.1);
    if (b.st <= 0 && b.sub === 0) {
      b.sub = 1; u.armL.rotation.x = u.armR.rotation.x = 0.3; sfx.slam([b.x, b.z]); G.shake(0.6);
      addRing(G, b.x, b.z, b.y, b.dmg * 0.9); G.burst(b.x, b.y + 0.3, b.z, 0x9c9488, 24);
      if (b.level >= 2) setTimeout(() => { if (!b.dead) addRing(G, b.x, b.z, b.y, b.dmg * 0.9, 11); }, 650);
      b.state = "recover"; b.st = 1.0;
    }
  } else if (b.state === "boulders") {
    u.armR.rotation.x = -2.8 * (1 - Math.max(0, b.st) / 0.8);
    if (b.st <= 0) {
      const n = 2 + Math.min(4, b.level), from = new THREE.Vector3(b.x, b.y + b.def.h, b.z);
      for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, off = k === 0 ? 0 : 3 + Math.random() * 5; addMarker(G, P.x + Math.cos(a) * off, P.z + Math.sin(a) * off, 3, 1.3 + k * 0.12, b.dmg * 0.9, from); }
      u.armR.rotation.x = 0.4; b.state = "recover"; b.st = 1.2;
    }
  } else if (b.state === "breath") {
    if (b.sub === 0) { face(b, P.x, P.z, dt, 3); u.head.rotation.x = -0.3; if (b.st <= 0) { b.sub = 1; b.st = 2.2 + 0.3 * b.level; u.breath.visible = true; sfx.fire([b.x, b.z]); } }
    else {
      face(b, P.x, P.z, dt, 0.9); u.head.rotation.x = 0.15; u.breath.scale.setScalar(0.9 + Math.sin(G.time * 30) * 0.1);
      const ang = Math.abs(angDiff(Math.atan2(-(P.x - b.x), -(P.z - b.z)), b.yaw));
      if (dist < 12.5 && ang < 0.38) G.damagePlayer(b.dmg * 0.9 * dt, b, "Ilden", true);
      if (Math.random() < dt * 4) sfx.fire([b.x, b.z]);
      if (b.st <= 0) { u.breath.visible = false; u.head.rotation.x = 0; b.state = "recover"; b.st = 0.9; }
    }
  } else if (b.state === "leap") {
    if (b.sub === 0) {
      face(b, P.x, P.z, dt, 4); b.mesh.scale.y = 0.85;
      if (b.st <= 0) {
        b.sub = 1; b.mesh.scale.y = 1; b.tx = P.x; b.tz = P.z; b.fx = b.x; b.fz = b.z; b.st = 1.0;
        addMarker(G, b.tx, b.tz, 4.5, 1.0, b.dmg * 1.1, null, (h) => { addPool(G, h.x, h.z, 3.6, 6, 14 * (1 + 0.3 * (b.level - 1))); G.shake(0.7); });
      }
    } else {
      const k = 1 - Math.max(0, b.st); b.x = b.fx + (b.tx - b.fx) * k; b.z = b.fz + (b.tz - b.fz) * k;
      b.hop = Math.sin(k * Math.PI) * 10;
      if (b.st <= 0) { b.hop = 0; b.state = "recover"; b.st = 1.0; }
    }
  } else if (b.state === "recover") {
    if (u.armL) u.armL.rotation.x *= 0.9; if (u.armR) u.armR.rotation.x *= 0.9;
    if (b.st <= 0) { b.state = "chase"; b.atkT = Math.max(0.6, 2.2 - b.level * 0.25); }
  }
  return moving;
}
function witchThink(G, b, dt, dist) {
  const P = G.player.pos, u = b.mesh.userData; let moving = false;
  face(b, P.x, P.z, dt, 4);
  if (b.state === "chase") {
    // keep a middle distance
    if (dist < 9) { moveToward(G, b, b.x - (P.x - b.x), b.z - (P.z - b.z), b.speed, dt); moving = true; }
    else if (dist > 16) { moveToward(G, b, P.x, P.z, b.speed, dt); moving = true; }
    else { b.orbit = (b.orbit || 1); const a = Math.atan2(b.z - P.z, b.x - P.x) + b.orbit * dt * 0.4; moveToward(G, b, P.x + Math.cos(a) * dist, P.z + Math.sin(a) * dist, b.speed, dt); moving = true; }
    if (b.atkT <= 0) {
      const opts = ["orbs", "orbs", "burst", "teleport"]; if (b.summonT <= 0) opts.push("summon");
      b.state = opts[Math.floor(Math.random() * opts.length)]; b.st = { orbs: 0.5, burst: 0.8, teleport: 0.5, summon: 1.0 }[b.state];
    }
  } else {
    u.armR.rotation.x = -2.2; u.armL.rotation.x = b.state === "burst" || b.state === "summon" ? -2.2 : 0;
    if (b.st <= 0) {
      const from = new THREE.Vector3(b.x, b.y + 4.2, b.z);
      if (b.state === "orbs") { const n = 2 + b.level; for (let k = 0; k < n; k++) { const a = b.yaw + (k - (n - 1) / 2) * 0.4; addOrb(G, from, new THREE.Vector3(-Math.sin(a) * 7, 1.5, -Math.cos(a) * 7), b.dmg, 1.4 + 0.2 * b.level); } sfx.orb([b.x, b.z]); }
      if (b.state === "burst") { const n = 12 + 4 * b.level; from.y = b.y + 2.2; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; addOrb(G, from, new THREE.Vector3(Math.cos(a) * 9, 0, Math.sin(a) * 9), b.dmg * 0.8, 0, 4); } sfx.orb([b.x, b.z]); }
      if (b.state === "teleport") { G.burst(b.x, b.y + 2, b.z, 0x8040c0, 20); for (let t = 0; t < 30; t++) { const a = Math.random() * 6.28, d = 11 + Math.random() * 5, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; if (G.world.height(x, z) > 0.5) { b.x = x; b.z = z; break; } } G.burst(b.x, b.y + 2, b.z, 0x8040c0, 20); sfx.zap([b.x, b.z]); }
      if (b.state === "summon") { b.summonT = 15; for (let k = 0; k < 2 + b.level; k++) { const a = (k / (2 + b.level)) * 6.28; const m = spawnMob(G, "skeleton", b.x + Math.cos(a) * 3, b.z + Math.sin(a) * 3, { aggro: true }); G.burst(m.x, m.y + 0.5, m.z, 0x8040c0, 10); } sfx.tomb([b.x, b.z]); }
      u.armR.rotation.x = u.armL.rotation.x = 0; b.state = "chase"; b.atkT = Math.max(0.8, 2.4 - b.level * 0.25);
    }
  }
  return moving;
}
