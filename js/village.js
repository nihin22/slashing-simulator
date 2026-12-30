// Life in the villages: the smith at his anvil, villagers busy with small things, and crossbow guards who keep monsters off for a while.
// Everyone sees the same guards; the host decides who they shoot and when they fall, and tells the others.
import * as THREE from "three";
import { makeCharacter, modelsOk } from "./models.js";
import { sfx } from "./audio.js";

// the KayKit adventurers carry all their gear; hide what each one should not hold
const HIDE = {
  smith: ["1H_Axe_Offhand", "Barbarian_Round_Shield", "2H_Axe", "Mug"],
  drinker: ["1H_Axe_Offhand", "Barbarian_Round_Shield", "1H_Axe", "2H_Axe", "Barbarian_Hat"],
  reader: ["1H_Wand", "2H_Staff", "Spellbook"],
  worker: ["Knife_Offhand", "1H_Crossbow", "2H_Crossbow", "Knife", "Throwable"],
  guard: ["Knife_Offhand", "1H_Crossbow", "Knife", "Throwable"],
};
// what villagers do where: the spot (relative to the village centre), which way they face, and the moves they cycle through
const SPOTS = [
  { at: [2.3, 3.2], face: [3.5, 3], moves: ["interact", "pickup", "idle"] }, // drawing water at the well
  { at: [-2.4, -5.2], face: [-2.5, -4.0], moves: ["pickup", "useitem", "idle"] }, // sorting the barrels by the smithy
  { at: [6.6, -7.6], face: [8, -9], moves: ["sit", "sit", "cheer"] }, // resting by the tent
  { at: [-2.2, 5.6], face: [-3.5, 3.2], moves: ["interact", "idle"] }, // praying at the statue
  { at: [1.2, 1.0], face: [-0.6, 1.4], moves: ["cheer", "idle", "idle"] }, // chatting on the square
  { at: [-0.6, 1.4], face: [1.2, 1.0], moves: ["idle", "cheer", "idle"] },
  { at: [-5.4, -3.2], face: [-6, -5], moves: ["useitem", "idle"] }, // by the flag
  { at: [5.2, -1.6], face: [7, -1], moves: ["sit", "idle"] },
];
const PEOPLE = [
  { kind: "hbarb", hide: "drinker", tint: 0xf0d8c0, moves: { sit: "sit" } },
  { kind: "hmage", hide: "reader", tint: 0xe8f0ff },
  { kind: "hhood", hide: "worker", tint: 0xd8f0c8 },
  { kind: "hrogue", hide: "worker", tint: 0xf8e0e8 },
];
const GUARD_R = 15.5, GUARD_RANGE = 26, GUARD_RESPAWN = 60;

const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
function turn(o, yaw, dt, rate = 6) { let d = yaw - o.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); o.rotation.y += Math.sign(d) * Math.min(Math.abs(d), rate * dt); }

export function createVillage(G, world, scene) {
  const people = [], guards = [], bolts = [];
  if (!modelsOk) return { people, guards, update() {}, targets: () => [], hurt() {}, onEvent() {} };
  const R = (() => { let s = (world.seed || 1) % 2147483647; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const ground = (x, z) => world.height(x, z);

  world.villages.forEach((v, vi) => {
    // the smith behind his counter, hammering away
    const smith = makeCharacter("hbarb", { height: 1.95, hide: HIDE.smith });
    if (smith.userData.anim) {
      smith.position.set(v.x, v.y, v.z - 4.7); smith.rotation.y = Math.PI; scene.add(smith);
      people.push({ mesh: smith, v, smith: true, t: R() * 4, job: 0, still: true });
    }
    // villagers wandering between little jobs
    const spots = SPOTS.map((s) => ({ ...s, x: v.x + s.at[0], z: v.z + s.at[1], busy: false }));
    PEOPLE.forEach((p, i) => {
      const mesh = makeCharacter(p.kind, { height: 1.75 + R() * 0.2, hide: HIDE[p.hide], tint: p.tint });
      if (!mesh.userData.anim) return;
      const spot = spots[(i * 3 + vi) % spots.length]; spot.busy = true;
      mesh.position.set(spot.x, ground(spot.x, spot.z), spot.z); scene.add(mesh);
      people.push({ mesh, v, spots, spot, state: "work", t: 4 + R() * 8, move: spot.moves[0], step: 0, book: p.hide === "reader" ? mesh.getObjectByName("Spellbook_open") : null });
    });
    // guards on the edge of the village, between the houses
    for (let i = 0; i < 4; i++) {
      const a = ((i + 0.5) / 5) * Math.PI * 2 + 0.6, x = v.x + Math.cos(a) * GUARD_R, z = v.z + Math.sin(a) * GUARD_R;
      const mesh = makeCharacter("hrogue", { height: 1.9, hide: HIDE.guard, tint: 0xc8d4ff });
      if (!mesh.userData.anim) continue;
      mesh.position.set(x, ground(x, z), z); mesh.rotation.y = yawTo(x - v.x, z - v.z); scene.add(mesh);
      // a little wooden platform marks the post
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.18, 8), new THREE.MeshLambertMaterial({ color: 0x7a5534, flatShading: true }));
      deck.position.set(x, ground(x, z) + 0.02, z); deck.receiveShadow = true; scene.add(deck);
      guards.push({ idx: guards.length, mesh, x, z, home: mesh.rotation.y, alive: true, hp: 1, maxHp: 1, cd: 1 + R() * 2, deadT: 0, aimT: 0, pos: new THREE.Vector3(x, ground(x, z), z) });
    }
  });
  const guardStats = () => { const k = (G.theme ? G.theme.mult : 1) * (1 + 0.12 * Math.max(0, (G.day || 1) - 1)); return { hp: 140 * k, dmg: 16 * k }; };
  for (const g of guards) g.hp = g.maxHp = guardStats().hp;

  // a crossbow bolt flying from a guard toward a monster (or past it on a miss)
  function shoot(g, m, hit) {
    const from = new THREE.Vector3(g.x, g.pos.y + 1.4, g.z), to = new THREE.Vector3(m.x, m.y + m.h * 0.55, m.z);
    if (!hit) to.add(new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 1.5, (Math.random() - 0.5) * 4));
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 4), new THREE.MeshBasicMaterial({ color: 0x5a3a20 }));
    mesh.position.copy(from); mesh.lookAt(to); mesh.rotateX(Math.PI / 2); scene.add(mesh);
    bolts.push({ mesh, from, to, t: 0, dur: Math.max(0.12, from.distanceTo(to) / 45), mob: hit ? m.id : 0, g });
    g.mesh.userData.anim.once("shoot", { speed: 1.4 }); sfx.bow([g.x, g.z]);
  }
  function die(g) { g.alive = false; g.deadT = GUARD_RESPAWN; g.mesh.userData.anim.once("death", { hold: true }); }
  function rise(g) { g.alive = true; g.hp = g.maxHp = guardStats().hp; g.mesh.userData.anim.once("cheer"); }

  function updatePerson(p, dt, near) {
    const a = p.mesh.userData.anim;
    if (p.smith) {
      // hammer, hammer, look at the work, wipe the brow
      p.t -= dt;
      if (p.t <= 0) { p.job = (p.job + 1) % 6; const m = p.job < 3 ? "attack" : p.job === 3 ? "interact" : p.job === 4 ? "idle" : "cheer"; if (m === "idle") { a.loop("idle"); p.t = 2.5; } else p.t = a.once(m, { speed: m === "attack" ? 0.9 : 1 }) + 0.15; if (m === "attack" && near) setTimeout(() => sfx.thunk([p.mesh.position.x, p.mesh.position.z]), 380); }
      a.loop("idle"); return;
    }
    p.t -= dt;
    if (p.state === "walk") {
      const dx = p.spot.x - p.mesh.position.x, dz = p.spot.z - p.mesh.position.z, d = Math.hypot(dx, dz);
      if (d < 0.25) { p.state = "work"; p.t = 6 + Math.random() * 8; p.step = 0; p.move = p.spot.moves[0]; }
      else { const st = Math.min(d, 1.5 * dt); p.mesh.position.x += (dx / d) * st; p.mesh.position.z += (dz / d) * st; p.mesh.position.y = ground(p.mesh.position.x, p.mesh.position.z); turn(p.mesh, yawTo(dx, dz), dt); a.loop("walk", 0.9); }
      if (p.book) p.book.visible = false;
      return;
    }
    turn(p.mesh, yawTo(p.spot.x + (p.spot.face[0] - p.spot.at[0]) - p.mesh.position.x, p.spot.z + (p.spot.face[1] - p.spot.at[1]) - p.mesh.position.z), dt, 3);
    if (p.book) p.book.visible = p.move === "idle";
    // cycle through this spot's moves; one-off moves play once, the rest loop for a while
    p.moveT = (p.moveT || 0) - dt;
    if (p.moveT <= 0) {
      p.move = p.spot.moves[p.step++ % p.spot.moves.length];
      if (p.move === "sit" || p.move === "idle") { a.loop(p.move); p.moveT = 3 + Math.random() * 4; }
      else p.moveT = a.once(p.move) + 0.5 + Math.random();
    }
    if (p.move === "sit" || p.move === "idle") a.loop(p.move);
    if (p.t <= 0) {
      // off to another free spot
      const free = p.spots.filter((s) => !s.busy); if (!free.length) { p.t = 4; return; }
      p.spot.busy = false; p.spot = free[Math.floor(Math.random() * free.length)]; p.spot.busy = true; p.state = "walk"; p.moveT = 0;
    }
  }

  function update(dt, cam) {
    const host = G.isHost !== false, stats = guardStats();
    for (const p of people) {
      const d = Math.hypot(p.mesh.position.x - cam.x, p.mesh.position.z - cam.z);
      p.mesh.visible = d < 130; if (d > 90) continue;
      updatePerson(p, dt, d < 30); p.mesh.userData.anim.update(dt);
    }
    for (const g of guards) {
      const a = g.mesh.userData.anim, d = Math.hypot(g.x - cam.x, g.z - cam.z);
      g.mesh.visible = d < 140;
      if (!g.alive) {
        g.deadT -= dt;
        if (host && g.deadT <= 0) { rise(g); G.broadcast && G.broadcast({ t: "ev", e: "guard", g: g.idx, s: "rise" }); }
        if (d < 90) a.update(dt); continue;
      }
      if (host) {
        // the nearest monster in range that the guard can see
        let tgt = null, bd = GUARD_RANGE;
        for (const m of G.mobs) { if (m.dying || m.dead || m.hidden) continue; const md = Math.hypot(m.x - g.x, m.z - g.z); if (md < bd && !world.lineBlocked(g.x, g.pos.y + 1.4, g.z, m.x, m.y + m.h * 0.5, m.z)) { bd = md; tgt = m; } }
        g.target = tgt ? tgt.id : 0; g.cd -= dt;
        if (tgt && g.cd <= 0 && g.aimT > 0.5) {
          g.cd = 1.6 + Math.random() * 0.5; const hit = Math.random() < 0.75;
          shoot(g, tgt, hit); G.broadcast && G.broadcast({ t: "ev", e: "guard", g: g.idx, s: "shot", m: tgt.id, h: hit ? 1 : 0, dmg: stats.dmg });
          g.pendingDmg = stats.dmg;
        }
      }
      if (!host && g.target && (g.targetT -= dt) <= 0) g.target = 0;
      const tm = g.target ? G.mobs.find((m) => m.id === g.target) : null;
      if (tm) { turn(g.mesh, yawTo(tm.x - g.x, tm.z - g.z), dt, 5); g.aimT += dt; a.loop("aim"); }
      else { turn(g.mesh, g.home, dt, 1.5); g.aimT = 0; a.loop("idle"); }
      if (d < 90) a.update(dt);
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i]; b.t += dt / b.dur; b.mesh.position.lerpVectors(b.from, b.to, Math.min(1, b.t));
      if (b.t >= 1) {
        scene.remove(b.mesh); bolts.splice(i, 1);
        const m = b.mob && G.mobs.find((x) => x.id === b.mob);
        if (m && !m.dying) { G.burst && G.burst(m.x, m.y + m.h * 0.55, m.z, 0xc8a070, 6, 3); if (host) G.hurtMob(m, b.g.pendingDmg || stats.dmg, { from: [b.g.x, b.g.z] }); }
      }
    }
  }
  // the guards count as people monsters can go for
  const targets = () => guards.map((g) => ({ id: "guard:" + g.idx, pos: g.pos, yaw: g.mesh.rotation.y, alive: g.alive, guard: true }));
  function hurt(idx, dmg) {
    const g = guards[idx]; if (!g || !g.alive) return;
    g.hp -= dmg; g.mesh.userData.anim.once("hit");
    if (g.hp <= 0) { die(g); G.broadcast && G.broadcast({ t: "ev", e: "guard", g: idx, s: "die" }); }
  }
  // a client hears what the host's guards did
  function onEvent(d) {
    const g = guards[d.g]; if (!g) return;
    if (d.s === "die") die(g); else if (d.s === "rise") rise(g);
    else if (d.s === "shot") { const m = G.mobs.find((x) => x.id === d.m); g.target = d.m; g.targetT = 3; if (m) shoot(g, m, !!d.h); }
  }
  return { people, guards, update, targets, hurt, onEvent };
}
