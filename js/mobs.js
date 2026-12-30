// Monsters, bosses and their attacks (hazards). G is the game object from main.js.
// The host runs every monster's brain; the other players get "puppets" that copy the host's snapshots.
import * as THREE from "three";
import { sfx } from "./audio.js";
import { makeCharacter, modelsOk } from "./models.js";

const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; return o; };
const ball = (r, m, x = 0, y = 0, z = 0, seg = 7) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)), m); o.position.set(x, y, z); o.castShadow = true; return o; };
const glow = (c) => new THREE.MeshBasicMaterial({ color: c });
function limb(w, h, d, m, x, y, z) { const p = new THREE.Group(); p.position.set(x, y, z); p.add(box(w, h, d, m, 0, -h / 2, 0)); return p; }

// ---------------------------------------------------------------- the monsters
// ai: melee (walk up and hit), ranged (keep away and shoot, not very precisely), ghost (blinks behind you), bomber (runs in and explodes)
export const MOBS = {
  slime: { name: "Slim", hp: 28, dmg: 8, speed: 3.2, coins: 3, r: 0.6, reach: 1.4, cd: 1.2, wind: 0.55, h: 1.0, aggro: 14 , model: { kind: "q_slime" } },
  goblin: { name: "Nisse", hp: 40, dmg: 9, speed: 4.6, coins: 4, r: 0.45, reach: 1.6, cd: 1.0, wind: 0.5, h: 1.4, aggro: 18 , model: { kind: "q_goblin" } },
  skeleton: { name: "Skelet", hp: 65, dmg: 13, speed: 3.7, coins: 7, r: 0.45, reach: 1.8, cd: 1.2, wind: 0.55, h: 1.9, aggro: 18, model: { kind: "minion", weapon: "blade" } },
  archer: { name: "Skeletbueskytte", hp: 50, dmg: 11, speed: 3.4, coins: 8, r: 0.45, reach: 24, cd: 2.4, wind: 0.8, h: 1.9, aggro: 24, ai: "ranged", spread: 3.2, arrow: 21, model: { kind: "rogue", weapon: "crossbow" } },
  mage: { name: "Skeletmagiker", hp: 55, dmg: 14, speed: 3.2, coins: 9, r: 0.45, reach: 20, cd: 3.0, wind: 0.9, h: 2.0, aggro: 22, ai: "ranged", spread: 2.2, arrow: 11, orb: true, model: { kind: "mage", weapon: "staff" } },
  wolf: { name: "Ulv", hp: 50, dmg: 11, speed: 6.4, coins: 6, r: 0.6, reach: 1.7, cd: 0.9, wind: 0.5, h: 1.1, aggro: 22 , model: { kind: "q_wolf" } },
  troll: { name: "Trold", hp: 260, dmg: 24, speed: 3.0, coins: 26, r: 1.1, reach: 2.7, cd: 1.6, wind: 0.7, h: 3.2, aggro: 16 , model: { kind: "q_giant", tint: 0xb8d0a0 } },
  guardian: { name: "Gravvogter", hp: 420, dmg: 24, speed: 4.1, coins: 45, r: 0.9, reach: 2.5, cd: 1.3, wind: 0.55, h: 2.8, aggro: 40, model: { kind: "warrior", weapon: "axe", offhand: "shield" }, heavy: true },
  ghost: { name: "Spøgelse", hp: 170, dmg: 15, speed: 6.0, coins: 32, r: 0.5, reach: 1.7, cd: 0.9, wind: 0.5, h: 2.0, aggro: 40, ai: "ghost", float: 0.5 , model: { kind: "q_ghost" } },
  bomber: { name: "Sprængskelet", hp: 90, dmg: 42, speed: 5.4, coins: 28, r: 0.5, reach: 2.2, cd: 1, wind: 1.0, h: 1.6, aggro: 40, ai: "bomber", model: { kind: "minion", tint: 0xff9a8a } },
  construct: { name: "Vogterkonstrukt", float: 0.4, hp: 380, dmg: 30, speed: 2.2, coins: 42, r: 1.0, reach: 28, cd: 5.5, wind: 1.6, h: 2.9, aggro: 30, ai: "laser" , model: { kind: "q_goleling" } },
  spear: { name: "Spydkaster", hp: 55, dmg: 18, speed: 4.0, coins: 8, r: 0.45, reach: 21, cd: 2.8, wind: 0.9, h: 1.4, aggro: 22, ai: "ranged", spread: 2.2, arrow: 19, spear: true , model: { kind: "q_orc_enemy" } },
  shieldbearer: { name: "Skjoldbærer", hp: 150, dmg: 16, speed: 3.4, coins: 14, r: 0.55, reach: 1.9, cd: 1.3, wind: 0.6, h: 2.0, aggro: 20, shield: true, model: { kind: "warrior", weapon: "blade", offhand: "shield" } },
  boar: { name: "Stormtyr", hp: 120, dmg: 28, speed: 3.5, coins: 12, r: 0.8, reach: 17, cd: 4.5, wind: 1.0, h: 1.3, aggro: 22, ai: "charge" , model: { kind: "q_bull" } },
  shaman: { name: "Shaman", hp: 70, dmg: 6, speed: 3.8, coins: 16, r: 0.45, reach: 16, cd: 5, wind: 1.0, h: 1.5, aggro: 22, ai: "shaman" , model: { kind: "q_tribal" } },
  mimic: { name: "Mimic", hp: 260, dmg: 22, speed: 4.6, coins: 30, r: 0.75, reach: 1.7, cd: 1.0, wind: 0.45, h: 1.1, aggro: 40 , model: { kind: "q_mimic" } },
  sandworm: { name: "Sandorm", hp: 320, dmg: 32, speed: 6.5, coins: 32, r: 1.1, reach: 2.5, cd: 4, wind: 1.1, h: 4.2, aggro: 32, ai: "worm" },
  bat: { name: "Flagermus", hp: 18, dmg: 7, speed: 7.5, coins: 3, r: 0.35, reach: 1.4, cd: 1.6, wind: 0.5, h: 0.6, aggro: 28, ai: "bat" , model: { kind: "q_bat" } },
  bombgob: { name: "Bombenisse", hp: 45, dmg: 26, speed: 4.2, coins: 9, r: 0.45, reach: 18, cd: 3.4, wind: 0.8, h: 1.4, aggro: 22, ai: "ranged", spread: 2.5, arrow: 12, bomb: true , model: { kind: "q_goblin", tint: 0xffc890 } },
  icewitch: { name: "Isheks", float: 0.6, hp: 140, dmg: 15, speed: 3.6, coins: 22, r: 0.5, reach: 18, cd: 3.0, wind: 0.8, h: 2.3, aggro: 24, ai: "ranged", spread: 1.6, arrow: 20, ice: true , model: { kind: "q_wizard", tint: 0xc8ecff } },
  scorpion: { name: "Ørkenedderkop", hp: 45, dmg: 12, speed: 5.0, coins: 6, r: 0.65, reach: 1.7, cd: 1.1, wind: 0.5, h: 0.9, aggro: 18 , model: { kind: "q_spider", tint: 0xe0b080 } },
  bigslime: { name: "Kæmpeslim", hp: 300, dmg: 18, speed: 3.0, coins: 14, r: 1.3, reach: 2.2, cd: 1.4, wind: 0.45, h: 2.2, aggro: 40, split: true , model: { kind: "q_slime", tint: 0xa070ff } },
};
const SLIME_SIZE = [0.45, 0.7, 1]; // big slimes split into smaller ones: size 2 -> 1 -> 0

const MESH = {
  slime(color = 0x5fcf5a) {
    const g = new THREE.Group(), m = lam(color, { transparent: true, opacity: 0.88 });
    const body = ball(0.62, m, 0, 0.55, 0, 8); body.scale.set(1, 0.85, 1);
    const eyeM = glow(0x111111); body.add(ball(0.09, eyeM, -0.2, 0.15, -0.55, 5), ball(0.09, eyeM, 0.2, 0.15, -0.55, 5));
    g.add(body); g.userData = { body, mat: m, slime: true }; return g;
  },
  bigslime() { return MESH.slime(0x8a4fd6); },
  goblin() {
    const g = new THREE.Group(), skin = lam(0x6aa84f), cloth = lam(0x7a4b2a);
    const body = box(0.6, 0.6, 0.4, cloth, 0, 0.75, 0), head = ball(0.32, skin, 0, 1.25, 0);
    head.add(new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 4), skin).translateX(-0.35).rotateZ(1.3), new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 4), skin).translateX(0.35).rotateZ(-1.3));
    head.add(ball(0.06, glow(0xffe14d), -0.12, 0.05, -0.28, 4), ball(0.06, glow(0xffe14d), 0.12, 0.05, -0.28, 4));
    const armL = limb(0.16, 0.5, 0.16, skin, -0.4, 1.0, 0), armR = limb(0.16, 0.5, 0.16, skin, 0.4, 1.0, 0), legL = limb(0.2, 0.45, 0.2, cloth, -0.16, 0.45, 0), legR = limb(0.2, 0.45, 0.2, cloth, 0.16, 0.45, 0);
    armR.add(box(0.12, 0.6, 0.12, lam(0x5a3a1f), 0, -0.55, -0.15));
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
    const body = box(1.0, 1.1, 0.6, armor, 0, 1.75, 0), head = box(0.55, 0.6, 0.55, armor, 0, 2.6, 0); head.add(box(0.4, 0.08, 0.05, glow(0xc06bff), 0, 0.03, -0.29));
    const armL = limb(0.25, 1.0, 0.25, armor, -0.65, 2.2, 0), armR = limb(0.25, 1.0, 0.25, armor, 0.65, 2.2, 0), legL = limb(0.3, 1.2, 0.3, bone, -0.25, 1.2, 0), legR = limb(0.3, 1.2, 0.3, bone, 0.25, 1.2, 0);
    armR.add(box(0.1, 1.6, 0.06, lam(0x9b7bd6, { emissive: 0x2a1050 }), 0, -1.4, -0.3));
    g.add(body, head, armL, armR, legL, legR); g.userData = { body, head, armL, armR, legL, legR, mat: armor }; return g;
  },
  ghost() {
    const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: 0xdff6ff, emissive: 0x335566, transparent: true, opacity: 0.6, flatShading: true });
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.8, 9, 1, true), m); body.position.y = 1.0; body.rotation.x = Math.PI;
    const head = ball(0.45, m, 0, 1.85, 0, 9); head.add(ball(0.09, glow(0x0a1a2a), -0.15, 0.05, -0.4, 5), ball(0.09, glow(0x0a1a2a), 0.15, 0.05, -0.4, 5), ball(0.12, glow(0x0a1a2a), 0, -0.18, -0.4, 5));
    const armL = limb(0.14, 0.7, 0.14, m, -0.55, 1.6, 0), armR = limb(0.14, 0.7, 0.14, m, 0.55, 1.6, 0);
    g.add(body, head, armL, armR); g.userData = { body, head, armL, armR, mat: m, float: 0.4 }; return g;
  },
  // a giant sand worm: segments, a ring of teeth; it lives under the sand
  sandworm() {
    const g = new THREE.Group(), skin = lam(0xc89a5a), dark = lam(0x8a6a3a), tooth = lam(0xf0e8d0);
    const body = new THREE.Group(); g.add(body);
    for (let i = 0; i < 6; i++) { const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.75 - i * 0.03, 0.8 - i * 0.03, 0.75, 9), i % 2 ? dark : skin); seg.position.y = 0.37 + i * 0.7; seg.castShadow = true; body.add(seg); }
    const mouth = new THREE.Group(); mouth.position.y = 4.4; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; mouth.add(new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 4), tooth).translateX(Math.cos(a) * 0.5).translateZ(Math.sin(a) * 0.5).rotateZ(-Math.cos(a) * 0.6).rotateX(Math.sin(a) * 0.6)); }
    mouth.add(new THREE.Mesh(new THREE.CircleGeometry(0.45, 10), glow(0x3a0a0a)).rotateX(-Math.PI / 2)); body.add(mouth);
    g.userData = { body, mat: skin, worm: true }; return g;
  },
  // a bat: a little dark body with flapping wings
  bat() {
    const g = new THREE.Group(), fur = lam(0x2a2430), wingM = new THREE.MeshLambertMaterial({ color: 0x3a3040, side: THREE.DoubleSide, flatShading: true });
    const body = ball(0.18, fur, 0, 0.3, 0, 6); body.scale.set(1, 1, 1.3); body.add(ball(0.03, glow(0xff3030), -0.06, 0.06, -0.17, 4), ball(0.03, glow(0xff3030), 0.06, 0.06, -0.17, 4));
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.3), wingM); wl.position.set(-0.3, 0.3, 0); const wr = wl.clone(); wr.position.x = 0.3;
    g.add(body, wl, wr); g.userData = { body, wl, wr, mat: fur, batWings: true }; return g;
  },
  // a goblin with a bag of bombs and one in its hand
  bombgob() {
    const g = MESH.goblin(), u = g.userData;
    u.armR.clear(); u.armR.add(box(0.16, 0.5, 0.16, lam(0x6aa84f), 0, -0.25, 0)); const bomb = ball(0.16, lam(0x1a1a1e), 0, -0.6, 0, 7); bomb.add(ball(0.04, glow(0xffa030), 0, 0.17, 0, 4)); u.armR.add(bomb);
    u.body.add(box(0.35, 0.35, 0.2, lam(0x6b4a2f), 0, 0, 0.28)); u.bombProp = bomb; return g;
  },
  // a frost witch, floating, in pale blue
  icewitch() {
    const g = BOSS_MESH.witch(); g.scale.setScalar(0.62); g.userData.mat.color.setHex(0xbfe0ff);
    g.traverse((o) => { if (o.isMesh && o.material && o.material.color && o.material.color.getHex() === 0x1d1a24) { o.material = o.material.clone(); o.material.color.setHex(0xe8f6ff); } });
    return g;
  },
  // a wild boar with tusks, built low and heavy for charging
  boar() {
    const g = new THREE.Group(), fur = lam(0x5a3a28), dark = lam(0x2a1a10), tusk = lam(0xf0e8d0);
    const body = box(0.8, 0.75, 1.4, fur, 0, 0.75, 0); body.add(box(0.5, 0.25, 1.0, dark, 0, 0.45, 0.05));
    const head = box(0.55, 0.5, 0.55, fur, 0, 0.8, -0.85); head.add(box(0.3, 0.25, 0.25, lam(0x7a5040), 0, -0.1, -0.33), box(0.06, 0.06, 0.05, glow(0xff5a2a), -0.15, 0.08, -0.28), box(0.06, 0.06, 0.05, glow(0xff5a2a), 0.15, 0.08, -0.28));
    const tg = new THREE.ConeGeometry(0.05, 0.3, 5); head.add(new THREE.Mesh(tg, tusk).translateX(-0.17).translateY(-0.05).translateZ(-0.38).rotateX(-1.1), new THREE.Mesh(tg, tusk).translateX(0.17).translateY(-0.05).translateZ(-0.38).rotateX(-1.1));
    const legL = limb(0.16, 0.45, 0.16, dark, -0.25, 0.45, -0.45), legR = limb(0.16, 0.45, 0.16, dark, 0.25, 0.45, -0.45), armL = limb(0.16, 0.45, 0.16, dark, -0.25, 0.45, 0.45), armR = limb(0.16, 0.45, 0.16, dark, 0.25, 0.45, 0.45);
    const stars = new THREE.Group(); stars.position.y = 1.5; for (let i = 0; i < 3; i++) stars.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.09), glow(0xffe14d)).translateX(Math.cos(i * 2.1) * 0.35).translateZ(Math.sin(i * 2.1) * 0.35)); stars.visible = false;
    g.add(body, head, legL, legR, armL, armR, stars); g.userData = { body, head, armL, armR, legL, legR, mat: fur, quad: true, stars }; return g;
  },
  // a goblin shaman with a mask and a glowing staff
  shaman() {
    const g = MESH.goblin(), u = g.userData;
    u.head.add(box(0.42, 0.42, 0.06, lam(0xe8dcc0), 0, 0.02, -0.3), box(0.08, 0.08, 0.03, glow(0x7dff8a), -0.1, 0.06, -0.34), box(0.08, 0.08, 0.03, glow(0x7dff8a), 0.1, 0.06, -0.34));
    for (let i = 0; i < 3; i++) u.head.add(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 4), lam([0xd84a3a, 0x3a8ad8, 0xe8c040][i])).translateX(-0.12 + i * 0.12).translateY(0.35));
    u.armR.clear(); u.armR.add(box(0.16, 0.5, 0.16, lam(0x6aa84f), 0, -0.25, 0));
    const st = new THREE.Group(); st.position.y = -0.5; st.add(box(0.05, 1.4, 0.05, lam(0x5a3a22), 0, 0.3, 0), ball(0.12, glow(0x7dff8a), 0, 1.0, 0, 6)); st.rotation.x = -0.4; u.armR.add(st);
    return g;
  },
  // a chest that was never a chest: lid for a mouth, teeth and a tongue
  mimic() {
    const g = new THREE.Group(), wood = lam(0x8b5a2b), band = lam(0x55585e), tooth = lam(0xf0ead8);
    const body = new THREE.Group(); body.position.y = 0.35;
    body.add(box(1.1, 0.6, 0.75, wood, 0, 0, 0), box(1.16, 0.08, 0.81, band, 0, 0.15, 0), box(0.6, 0.05, 0.4, lam(0xc23b5a), 0, 0.32, -0.05));
    for (let i = 0; i < 6; i++) body.add(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 4), tooth).translateX(-0.45 + i * 0.18).translateY(0.36).translateZ(-0.34));
    const lid = new THREE.Group(); lid.position.set(0, 0.3, 0.37);
    lid.add(box(1.14, 0.25, 0.79, wood, 0, 0.12, -0.38)); for (let i = 0; i < 6; i++) lid.add(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 4), tooth).translateX(-0.45 + i * 0.18).translateY(-0.02).translateZ(-0.72).rotateX(Math.PI));
    lid.add(ball(0.06, glow(0xffe14d), -0.25, 0.28, -0.6, 5), ball(0.06, glow(0xffe14d), 0.25, 0.28, -0.6, 5));
    body.add(lid); g.add(body); g.userData = { body, lid, mat: wood, mimic: true }; return g;
  },
  // a floating stone guardian with one great eye and stones circling it
  construct() {
    const g = new THREE.Group(), stone = lam(0x8a8478), dark = lam(0x4a4640), rune = glow(0x5fe0ff);
    const body = new THREE.Group(); body.position.y = 1.5;
    body.add(box(1.1, 1.0, 0.9, stone, 0, 0, 0), box(1.3, 0.25, 1.0, dark, 0, -0.55, 0), box(0.9, 0.2, 0.7, dark, 0, 0.6, 0));
    body.add(box(0.12, 0.6, 0.02, rune, -0.35, 0, -0.46), box(0.12, 0.6, 0.02, rune, 0.35, 0, -0.46));
    const head = new THREE.Group(); head.position.set(0, 1.05, -0.05);
    head.add(ball(0.5, stone, 0, 0, 0, 7));
    const eyeM = new THREE.MeshBasicMaterial({ color: 0x5fe0ff }); const eye = ball(0.2, eyeM, 0, 0, -0.42, 8); head.add(eye, box(0.7, 0.12, 0.2, dark, 0, 0.28, -0.32));
    body.add(head);
    const ring = new THREE.Group(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ring.add(box(0.3, 0.3, 0.3, stone, Math.cos(a) * 1.15, 0, Math.sin(a) * 1.15)); } body.add(ring);
    const armL = new THREE.Group(), armR = new THREE.Group(); armL.position.set(-0.8, 0.1, 0); armR.position.set(0.8, 0.1, 0);
    armL.add(box(0.35, 0.8, 0.35, stone, 0, -0.35, 0)); armR.add(box(0.35, 0.8, 0.35, stone, 0, -0.35, 0)); body.add(armL, armR);
    g.add(body); g.userData = { body, head, armL, armR, eye, eyeM, ring, mat: stone, float: 0.5, construct: true }; return g;
  },
  // a goblin with a spear over its shoulder
  spear() {
    const g = MESH.goblin(), u = g.userData;
    u.armR.clear(); u.armR.add(box(0.16, 0.5, 0.16, lam(0x6aa84f), 0, -0.25, 0));
    const sp = new THREE.Group(); sp.position.set(0, -0.5, 0); sp.add(box(0.05, 1.7, 0.05, lam(0x6b4a2f), 0, 0.3, 0), new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.25, 4), lam(0x9aa0a8)).translateY(1.27)); sp.rotation.x = -1.4; u.armR.add(sp);
    u.spearProp = sp; return g;
  },
  scorpion() {
    const g = new THREE.Group(), shell = lam(0x8a4a2a), dark = lam(0x4a2614);
    const body = box(0.7, 0.3, 1.0, shell, 0, 0.45, 0), head = box(0.5, 0.25, 0.4, shell, 0, 0.45, -0.65);
    head.add(box(0.07, 0.07, 0.05, glow(0xff3b3b), -0.12, 0.05, -0.2), box(0.07, 0.07, 0.05, glow(0xff3b3b), 0.12, 0.05, -0.2));
    const armL = limb(0.14, 0.5, 0.14, shell, -0.35, 0.55, -0.6), armR = limb(0.14, 0.5, 0.14, shell, 0.35, 0.55, -0.6);
    armL.rotation.x = armR.rotation.x = -1.2; armL.add(box(0.22, 0.18, 0.3, dark, 0, -0.55, 0)); armR.add(box(0.22, 0.18, 0.3, dark, 0, -0.55, 0));
    const tail = new THREE.Group(); tail.position.set(0, 0.55, 0.5);
    let seg = tail; for (let i = 0; i < 4; i++) { const p = new THREE.Group(); p.position.set(0, i ? 0.28 : 0, i ? 0.05 : 0); p.rotation.x = -0.55; p.add(box(0.18, 0.3, 0.18, shell, 0, 0.15, 0)); seg.add(p); seg = p; }
    seg.add(new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.3, 5), dark).translateY(0.4).rotateX(-0.6));
    const legL = limb(0.08, 0.45, 0.08, dark, -0.4, 0.45, 0), legR = limb(0.08, 0.45, 0.08, dark, 0.4, 0.45, 0);
    legL.rotation.z = 0.7; legR.rotation.z = -0.7;
    g.add(body, head, armL, armR, tail, legL, legR); g.userData = { body, head, armL, armR, legL, legR, tail, mat: shell, quad: true }; return g;
  },
  archer() { return MESH.skeleton(); },
  mage() { return MESH.skeleton(); },
  bomber() { const g = MESH.skeleton(); g.userData.mat.color.setHex(0xff9a8a); return g; },
};

// ---------------------------------------------------------------- bosses
export const BOSSES = {
  colossus: { name: "Stenkolossen", hp: 1800, dmg: 30, speed: 3.3, coins: 260, r: 2.2, reach: 4.8, h: 6.5, title: "Hans chokbølger kan du hoppe over, rulle igennem (F) eller undgå ved at løbe hen til et hul i dem." },
  witch: { name: "Skyggeheksen", hp: 1400, dmg: 18, speed: 4.4, coins: 300, r: 1.0, reach: 3, h: 3.6, title: "Hun teleporterer og skyder med kugler, der følger efter dig." },
  firetroll: { name: "Ildtrolden", hp: 2400, dmg: 32, speed: 4.3, coins: 380, r: 2.0, reach: 5, h: 5.5, title: "Ild fra munden og spring der efterlader flammer." },
  warden: { name: "Havets Vogter", hp: 9000, dmg: 34, speed: 4.0, coins: 1500, r: 2.6, reach: 5.5, h: 8, final: true, title: "Øens sidste vogter. Besejr den, og I slipper væk." },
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
    g.add(body, head, brim, hat, armL, armR); g.userData = { body, head, armL, armR, mat: robe, float: 1.2 }; return g;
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
  warden() {
    const g = new THREE.Group(), shell = lam(0x1f4f63), coral = lam(0x2f8f8a), eye = glow(0x7ff6ff), crown = lam(0xd9c27a, { emissive: 0x3a2a00 });
    const body = box(3.4, 3.2, 2.2, shell, 0, 5.0, 0); body.add(box(3.45, 0.6, 2.25, coral, 0, -1.2, 0), box(0.4, 2.4, 0.06, eye, 0, 0.2, -1.12));
    const head = box(1.6, 1.4, 1.5, shell, 0, 7.3, -0.2); head.add(box(0.36, 0.22, 0.05, eye, -0.4, 0.15, -0.76), box(0.36, 0.22, 0.05, eye, 0.4, 0.15, -0.76));
    for (let i = 0; i < 5; i++) head.add(box(0.22, 0.7, 0.22, crown, -0.7 + i * 0.35, 1.0, 0));
    const armL = limb(1.1, 3.6, 1.1, shell, -2.4, 6.3, 0), armR = limb(1.1, 3.6, 1.1, shell, 2.4, 6.3, 0);
    armR.add(box(0.3, 5.0, 0.3, crown, 0, -4.2, -0.8)); armR.add(box(1.6, 0.25, 0.25, crown, 0, -6.3, -0.8));
    const legL = limb(1.2, 3.4, 1.2, coral, -0.9, 3.4, 0), legR = limb(1.2, 3.4, 1.2, coral, 0.9, 3.4, 0);
    g.add(body, head, armL, armR, legL, legR); g.userData = { body, head, armL, armR, legL, legR, mat: shell }; return g;
  },
};

// ---------------------------------------------------------------- building a monster (shared by the host's real ones and the puppets)
const barG = new THREE.PlaneGeometry(1, 0.12), barBg = new THREE.MeshBasicMaterial({ color: 0x220000, depthTest: false }), barFg = new THREE.MeshBasicMaterial({ color: 0xe23b3b, depthTest: false });
function addBar(m) {
  const g = new THREE.Group(), bg = new THREE.Mesh(barG, barBg), fg = new THREE.Mesh(barG, barFg);
  fg.position.z = 0.001; bg.renderOrder = fg.renderOrder = 10; g.add(bg, fg); g.position.y = m.h + 0.4; g.visible = false; m.mesh.add(g); m.bar = g; m.barFg = fg;
  g.scale.set(Math.max(0.9, m.r * 1.6), 1, 1);
}
function ownMaterial(mesh) {
  const base = mesh.userData.mat; if (!base) return [];
  const own = base.clone();
  mesh.traverse((o) => { if (o.isMesh && o.material && o.material.color && o.material.color.equals(base.color) && o.material.type === base.type) o.material = own; });
  mesh.userData.mat = own; return [own];
}
export const lookOf = (G, type) => (G.theme && G.theme.looks[type]) || {};
function buildMob(type, size = 2, look = {}) {
  const def = MOBS[type]; let mesh = null;
  if (def.model && modelsOk) { mesh = makeCharacter(look.model || def.model.kind, { height: def.h, weapon: def.model.weapon, offhand: def.model.offhand, tint: look.model ? look.tint : look.tint || def.model.tint }); if (mesh && def.float) mesh.userData.float = def.float; }
  if (!mesh) { mesh = MESH[type](); mesh.userData.flashMats = ownMaterial(mesh); if (look.tint && mesh.userData.mat) mesh.userData.mat.color.multiply(new THREE.Color(look.tint)).lerp(new THREE.Color(look.tint), 0.5); }
  else mesh.userData.flashMats = mesh.userData.mats.filter((m) => m.emissive);
  const k = def.split ? SLIME_SIZE[size] : 1; mesh.scale.setScalar(k);
  return { mesh, h: def.h * k, r: def.r * k };
}

let nextMobId = 1;
export function spawnMob(G, type, x, z, opts = {}) {
  const def = MOBS[type], lvl = G.mobLevel(), boost = opts.elite ? 1.4 : 1, size = opts.size ?? 2;
  const k = def.split ? [0.15, 0.4, 1][size] : 1;
  const look = lookOf(G, type), { mesh, h, r } = buildMob(type, size, look);
  const hp = def.hp * lvl.hp * boost * k;
  const m = { id: nextMobId++, type, def: look.name ? { ...def, name: look.name } : def, mesh, h, r, size, x, z, y: G.world.height(x, z), hp, maxHp: hp, dmg: def.dmg * lvl.dmg * (def.split ? 0.6 + 0.2 * size : 1), speed: def.speed * (0.92 + Math.random() * 0.16) * (def.split ? 1.3 - 0.15 * size : 1),
    atkT: 1 + Math.random(), state: "idle", t: Math.random() * 10, kx: 0, kz: 0, burnT: 0, burnDps: 0, flash: 0, yaw: Math.random() * 6.28, wanderT: 0, wx: x, wz: z,
    aggro: !!opts.aggro, target: null, coins: def.coins * lvl.coins * boost * (def.split ? 0.5 + 0.25 * size : 1), elite: opts.elite, tomb: opts.tomb, act: 0, actName: "", blinkT: 3 + Math.random() * 3 };
  mesh.position.set(x, m.y, z); G.scene.add(mesh); addBar(m); G.mobs.push(m);
  if (def.model && mesh.userData.anim && opts.elite) startAct(m, "spawn");
  return m;
}
const BOSS_MODEL = { colossus: { kind: "q_giant", tint: 0xc0bcb4 }, witch: { kind: "q_wizard", tint: 0xc090ff, float: 1.2 }, firetroll: { kind: "q_demon" }, warden: { kind: "q_dragon", tint: 0x9fe0e8 } };
function bossMesh(kind, def, bl) {
  const bm = BOSS_MODEL[kind]; let mesh = bm && modelsOk ? makeCharacter(bm.kind, { height: def.h, tint: bl.tint || bm.tint }) : null;
  if (mesh) {
    mesh.userData.flashMats = mesh.userData.mats.filter((m) => m.emissive); if (bm.float) mesh.userData.float = bm.float;
    if (kind === "firetroll") { const breath = new THREE.Mesh(new THREE.ConeGeometry(4, 11, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); breath.rotation.x = -Math.PI / 2; breath.position.set(0, def.h * 0.8, -6.5); breath.visible = false; mesh.add(breath); mesh.userData.breath = breath; }
    return mesh;
  }
  mesh = BOSS_MESH[kind](); if (bl.tint && mesh.userData.mat) mesh.userData.mat.color.multiply(new THREE.Color(bl.tint)).lerp(new THREE.Color(bl.tint), 0.35);
  mesh.userData.flashMats = ownMaterial(mesh); return mesh;
}
export function spawnBoss(G, kind, level, x, z) {
  // tougher with more players, so friends still have to work for it
  const bl = (G.theme && G.theme.bosses[kind]) || {}, def = { ...BOSSES[kind], name: bl.name || BOSSES[kind].name }, mesh = bossMesh(kind, def, bl), players = G.targets().length;
  const wm = G.theme ? G.theme.mult : 1, grow = 1 + 0.012 * Math.min(120, G.topPowerups ? G.topPowerups() : 0), mult = (1 + 0.7 * (level - 1)) * G.diff.hp * wm * grow * (1 + 0.5 * (players - 1));
  const m = { id: nextMobId++, type: kind, def, mesh, h: def.h, r: def.r, boss: true, level, x, z, y: G.world.height(x, z), hp: def.hp * mult, maxHp: def.hp * mult, dmg: def.dmg * (1 + 0.25 * (level - 1)) * G.diff.dmg * (0.6 + 0.4 * wm), speed: def.speed,
    atkT: 2.5, state: "chase", st: 0, t: 0, kx: 0, kz: 0, burnT: 0, burnDps: 0, flash: 0, yaw: 0, aggro: true, coins: def.coins * level * wm, summonT: 8, sub: 0, act: 0, actName: "" };
  mesh.position.set(x, m.y, z); G.scene.add(mesh); G.mobs.push(m);
  sfx.roar([x, z]);
  return m;
}
// a one-off animation (attack, shot, spell); the count lets the puppets notice it and play it too
function startAct(m, name) { m.act++; m.actName = name; playAct(m, name); }
function playAct(m, name) {
  const a = m.mesh.userData.anim;
  // the swing is timed so the blow lands when the wind-up ends
  if (a) a.once(name === "attack" && m.def.heavy ? "heavy" : name, name === "attack" ? { impactIn: m.def.wind || 0.5 } : {});
}

// ---------------------------------------------------------------- hazards: shockwave rings, impact markers, orbs and arrows, fire pools
// A hazard is plain data, so the host can send it to the other players; everyone simulates it and checks only their own player.
const RING_SEGS = 90, ringSegG = new THREE.BoxGeometry(0.5, 1.1, 0.35), ringSegM = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.9 });
const ringM4 = new THREE.Matrix4(), ringQ = new THREE.Quaternion(), ringS = new THREE.Vector3(1, 1, 1), ringP = new THREE.Vector3(), ringZero = new THREE.Vector3(0, 0, 0), UP = new THREE.Vector3(0, 1, 0);
const inGap = (gaps, a) => gaps.some((g) => { let d = a - g; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return Math.abs(d) < 0.32; });
const markG = new THREE.RingGeometry(0.85, 1, 32), markFillG = new THREE.CircleGeometry(1, 32);
const markM = new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }), markFillM = new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
const orbG = new THREE.SphereGeometry(0.4, 10, 8), orbM = new THREE.MeshBasicMaterial({ color: 0xc46bff }), rockG = new THREE.DodecahedronGeometry(0.9, 0), rockM = lam(0x8d8a84);
const arrowG = new THREE.BoxGeometry(0.05, 0.05, 0.8), arrowM = new THREE.MeshBasicMaterial({ color: 0x4a3420 });
const spearG = new THREE.BoxGeometry(0.07, 0.07, 1.8), spearM = new THREE.MeshBasicMaterial({ color: 0x6b4a2f });
const beamG = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), beamM = new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const segP = new THREE.Vector3(), segQ = new THREE.Vector3();
const bombG = new THREE.SphereGeometry(0.4, 8, 6), bombM = lam(0x1a1a1e), iceG = new THREE.ConeGeometry(0.1, 0.9, 5), iceM = new THREE.MeshBasicMaterial({ color: 0xbfefff });
iceG.rotateX(Math.PI / 2);
const icePoolM = new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
const laneG = new THREE.PlaneGeometry(1, 1), laneM = new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
const poolM = new THREE.MeshBasicMaterial({ color: 0xff6a10, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
function flat(G, geo, mat, x, z, r) { const o = new THREE.Mesh(geo, mat); o.rotation.x = -Math.PI / 2; o.position.set(x, G.world.height(x, z) + 0.12, z); o.scale.setScalar(r); G.scene.add(o); return o; }
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
export function makeHazard(G, s) {
  const h = { ...s };
  if (s.kind === "ring") {
    // a wall of glowing stones that rolls outwards along the ground; the gaps in it are safe
    h.r = 1; h.hit = false; h.mesh = new THREE.InstancedMesh(ringSegG, ringSegM.clone(), RING_SEGS); h.mesh.frustumCulled = false; G.scene.add(h.mesh);
  }
  else if (s.kind === "marker") {
    h.t = s.delay; h.ring = flat(G, markG, markM, s.x, s.z, s.radius); h.fill = flat(G, markFillG, markFillM, s.x, s.z, 0.01);
    if (s.from) { h.rock = new THREE.Mesh(s.bomb ? bombG : rockG, s.bomb ? bombM : rockM); if (s.bomb) h.rock.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 4, 3), new THREE.MeshBasicMaterial({ color: 0xffa030 })).translateY(0.42)); h.rock.scale.setScalar(1.1); h.fromV = V(s.from); h.rock.position.copy(h.fromV); G.scene.add(h.rock); }
  } else if (s.kind === "orb") {
    h.pos = V(s.p); h.vel = V(s.v);
    h.mesh = new THREE.Mesh(s.spear ? spearG : s.ice ? iceG : s.arrow ? arrowG : orbG, s.spear ? spearM : s.ice ? iceM : s.arrow ? arrowM : orbM); h.mesh.position.copy(h.pos); G.scene.add(h.mesh);
  } else if (s.kind === "pool") h.mesh = flat(G, markFillG, s.ice ? icePoolM : poolM, s.x, s.z, s.radius);
  else if (s.kind === "lane") {
    h.mesh = new THREE.Mesh(laneG, laneM.clone()); h.mesh.renderOrder = 3;
    const cx = s.x + s.dx * s.len / 2, cz = s.z + s.dz * s.len / 2; h.mesh.position.set(cx, G.world.height(cx, cz) + 0.3, cz); h.mesh.rotation.set(-Math.PI / 2, 0, Math.atan2(s.dx, s.dz)); h.mesh.scale.set(1.6, s.len, 1); G.scene.add(h.mesh);
  }
  else if (s.kind === "beam") {
    // the beam stops at the first tree, rock or wall in its way, so you can hide behind them
    h.t = 0; h.o = V(s.o); h.dir = V(s.d).normalize(); h.len = 40;
    const p = h.o.clone();
    for (let d = 0.5; d < 40; d += 0.4) { p.copy(h.o).addScaledVector(h.dir, d); if (p.y < G.world.height(p.x, p.z) || G.world.solidAt(p.x, p.y, p.z)) { h.len = d; break; } }
    h.mesh = new THREE.Mesh(beamG, beamM.clone()); h.mesh.renderOrder = 4; G.scene.add(h.mesh);
    h.mesh.position.copy(h.o).addScaledVector(h.dir, h.len / 2); h.mesh.quaternion.setFromUnitVectors(UP, h.dir); h.mesh.scale.set(0.15, h.len, 0.15);
    h.end = h.o.clone().addScaledVector(h.dir, h.len);
  }
  G.hazards.push(h); return h;
}
const hz = (G, spec) => G.hz(spec);

const tmp = new THREE.Vector3(), look = new THREE.Vector3();
export function updateHazards(G, dt) {
  const P = G.player.pos, alive = !G.player.dead, onGround = P.y - G.world.height(P.x, P.z) < 0.45;
  for (let i = G.hazards.length - 1; i >= 0; i--) {
    const h = G.hazards[i]; let done = false;
    if (h.kind === "ring") {
      h.r += h.speed * dt;
      const gaps = h.gaps || [];
      for (let k = 0; k < RING_SEGS; k++) {
        const a = (k / RING_SEGS) * Math.PI * 2, x = h.x + Math.cos(a) * h.r, z = h.z + Math.sin(a) * h.r;
        ringP.set(x, G.world.height(x, z) + 0.45, z); ringQ.setFromAxisAngle(UP, -a);
        ringM4.compose(ringP, ringQ, inGap(gaps, a) ? ringZero : ringS); h.mesh.setMatrixAt(k, ringM4);
      }
      h.mesh.instanceMatrix.needsUpdate = true; h.mesh.material.opacity = 0.9 * (1 - (h.r / h.max) ** 2);
      // jump over it, roll through it, or run to a gap
      const d = Math.hypot(P.x - h.x, P.z - h.z), pa = Math.atan2(P.z - h.z, P.x - h.x);
      if (alive && !h.hit && onGround && Math.abs(d - h.r) < 0.6 && !inGap(gaps, pa)) { h.hit = true; G.damagePlayer(h.dmg, null, "Chokbølgen"); }
      done = h.r >= h.max;
    } else if (h.kind === "marker") {
      h.t -= dt; const k = 1 - Math.max(0, h.t) / h.delay; h.fill.scale.setScalar(Math.max(0.01, h.radius * k));
      if (h.rock) { tmp.set(h.x, G.world.height(h.x, h.z) + 0.5, h.z); h.rock.position.lerpVectors(h.fromV, tmp, k); h.rock.position.y += Math.sin(k * Math.PI) * 9; h.rock.rotation.x += dt * 5; }
      if (h.t <= 0) {
        if (alive && Math.hypot(P.x - h.x, P.z - h.z) < h.radius + 0.3 && P.y - G.world.height(P.x, P.z) < 2.2) G.damagePlayer(h.dmg, null, h.name || "Et nedslag");
        sfx.slam([h.x, h.z]); G.burst(h.x, G.world.height(h.x, h.z) + 0.3, h.z, h.bomb ? 0xff8a2a : h.rock ? 0x8d8a84 : 0xff7a2a, h.bomb ? 30 : 16, h.bomb ? 8 : 5);
        if (h.pool) makeHazard(G, { kind: "pool", x: h.x, z: h.z, ...h.pool });
        if (h.shake && Math.hypot(P.x - h.x, P.z - h.z) < 25) G.shake(h.shake);
        done = true;
      }
    } else if (h.kind === "orb") {
      h.life -= dt;
      if (h.stuck) { done = h.life <= 0; if (done) { for (const k of ["mesh"]) if (h[k]) G.scene.remove(h[k]); G.hazards.splice(i, 1); } continue; }
      if (h.homing) { const tp = G.posOf(h.target) || P; tmp.set(tp.x, tp.y + 1.1, tp.z).sub(h.pos).normalize().multiplyScalar(h.vel.length()); h.vel.lerp(tmp, Math.min(1, h.homing * dt)); }
      if (h.arrow) h.vel.y -= (h.spear ? 7 : 4) * dt;
      // small steps, so a fast arrow on a slow computer cannot skip through a thin trunk
      const steps = Math.max(1, Math.ceil((h.vel.length() * dt) / 0.3));
      for (let k = 0; k < steps; k++) {
        h.pos.addScaledVector(h.vel, dt / steps);
        if (h.pos.y < G.world.height(h.pos.x, h.pos.z) || G.world.solidAt(h.pos.x, h.pos.y, h.pos.z)) break;
      }
      h.mesh.position.copy(h.pos);
      if (h.arrow) h.mesh.lookAt(look.copy(h.pos).add(h.vel)); else h.mesh.scale.setScalar(1 + Math.sin(G.time * 20) * 0.15);
      if (alive && h.pos.distanceTo(tmp.set(P.x, P.y + 1.0, P.z)) < (h.arrow ? 0.7 : 0.95)) { G.damagePlayer(h.dmg, null, h.name || "En skyggekugle"); done = true; }
      if (!done && (h.pos.y < G.world.height(h.pos.x, h.pos.z) || G.world.solidAt(h.pos.x, h.pos.y, h.pos.z))) {
        if (h.arrow) { h.stuck = true; h.life = 8; h.pos.addScaledVector(h.vel, 0.02); h.mesh.position.copy(h.pos); sfx.thunk([h.pos.x, h.pos.z]); }
        else { G.burst(h.pos.x, h.pos.y, h.pos.z, 0xc46bff, 6, 3); done = true; }
      }
      if (h.life <= 0) done = true;
    } else if (h.kind === "lane") {
      h.life -= dt; h.mesh.material.opacity = 0.2 + Math.abs(Math.sin(G.time * 12)) * 0.3; done = h.life <= 0;
    } else if (h.kind === "beam") {
      h.t += dt;
      if (h.t < h.charge) {
        // aiming: a thin red line that flickers faster and faster
        const k = h.t / h.charge; h.mesh.scale.x = h.mesh.scale.z = 0.04 + 0.03 * Math.sin(h.t * (20 + k * 60)); h.mesh.material.color.setHex(0xff3a2a); h.mesh.material.opacity = 0.35 + k * 0.4;
      } else {
        // firing: a thick, bright beam that burns whoever stands in it
        if (!h.fired) { h.fired = true; sfx.zap([h.o.x, h.o.z]); G.shake(0.2); }
        h.mesh.material.color.setHex(0x30c8ff); h.mesh.scale.x = h.mesh.scale.z = 0.32 + Math.sin(h.t * 60) * 0.05; h.mesh.material.opacity = 0.5;
        if (Math.random() < dt * 30) G.burst(h.end.x, h.end.y, h.end.z, 0x9ff6ff, 2, 4);
        segP.set(P.x, P.y + 1, P.z).sub(h.o); const along = segP.dot(h.dir);
        if (alive && along > 0 && along < h.len) { segQ.copy(h.o).addScaledVector(h.dir, along); if (segQ.distanceTo(tmp.set(P.x, P.y + 1, P.z)) < 0.85) G.damagePlayer(h.dps * dt, null, "Laserstrålen", true); }
        done = h.t > h.charge + h.dur;
      }
    } else if (h.kind === "pool") {
      h.life -= dt; h.mesh.material.opacity = 0.35 + Math.sin(G.time * 8 + h.x) * 0.1;
      if (alive && onGround && Math.hypot(P.x - h.x, P.z - h.z) < h.radius) { if (h.ice) G.player.slowT = 0.3; else G.damagePlayer(h.dps * dt, null, "Ilden", true); }
      done = h.life <= 0;
    }
    if (done) { for (const k of ["mesh", "ring", "fill", "rock"]) if (h[k]) G.scene.remove(h[k]); G.hazards.splice(i, 1); }
  }
}
export function clearHazards(G) { for (const h of G.hazards) for (const k of ["mesh", "ring", "fill", "rock"]) if (h[k]) G.scene.remove(h[k]); G.hazards.length = 0; }

// ---------------------------------------------------------------- moving and animating
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
function face(m, tx, tz, dt, rate = 8) { const want = Math.atan2(-(tx - m.x), -(tz - m.z)); m.yaw += angDiff(want, m.yaw) * Math.min(1, dt * rate); }
function moveToward(G, m, tx, tz, speed, dt) {
  const dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz); if (d < 0.01) return;
  const step = Math.min(d, speed * dt), nx = m.x + (dx / d) * step, nz = m.z + (dz / d) * step;
  if (G.world.height(nx, nz) < -0.6 && !m.boss) return; // stay out of deep water
  m.x = nx; m.z = nz;
}
// the pose: model monsters use their animation clips, the simple ones swing their limbs
function animate(m, moving, dt) {
  const u = m.mesh.userData;
  if (u.anim) {
    if (m.dying) { u.anim.update(dt); return; }
    if (m.boss && m.state !== m.animState) { m.animState = m.state; if (BOSS_ATTACKS.has(m.state)) u.anim.once(m.state === "slam" || m.state === "quake" || m.state === "leap" ? "heavy" : m.state === "breath" || m.state === "orbs" || m.state === "burst" || m.state === "rain" || m.state === "summon" ? "cast" : "attack", { speed: 1.1 }); }
    if (m.type === "boar" && m.state === "charging") u.anim.loop("run", 1.6);
    else u.anim.loop(moving ? (m.speed > 4.5 ? "run" : "walk") : m.state === "aim" ? "aim" : "idle", moving ? Math.max(0.7, m.speed / 3.6) : 1);
    u.anim.update(dt); m.t += dt;
    if (u.float) m.mesh.position.y += u.float + Math.sin(m.t * 1.5) * 0.25;
    if (u.still) { const hop = moving ? Math.abs(Math.sin(m.t * 6)) * 0.3 : Math.sin(m.t * 2) * 0.03; m.mesh.position.y += hop; if (m.state === "windup") m.mesh.rotation.x = -0.25; }
    if (m.boss && u.breath) u.breath.visible = m.state === "breath1";
    return;
  }
  m.t += dt * (moving ? m.speed * 1.6 : 2);
  const s = moving ? Math.sin(m.t) * 0.7 : 0, wind = m.state === "windup" || m.state === "fuse";
  if (u.legL) { u.legL.rotation.x = s; u.legR.rotation.x = -s; }
  if (u.armL && !wind && !m.boss) { u.armL.rotation.x = u.quad ? -s : -s * 0.8; u.armR.rotation.x = u.quad ? s : s * 0.8; }
  if (wind && u.armR && !m.boss) { u.armR.rotation.x = -2.3; if (!u.quad && u.armL) u.armL.rotation.x = -1.1; }
  if (u.spearProp) { const aim = m.state === "aim"; u.armR.rotation.x = aim ? 2.8 : 0.3; u.armR.rotation.z = aim ? 0.3 : 0; u.spearProp.visible = !(m.atkT > m.def.cd - 0.6 && !aim); }
  if (u.worm) {
    const st = m.state, k = st === "surface" ? Math.min(1, (3.2 - m.st) / 0.4) : st === "burrow" ? Math.max(0, m.st / 0.8) : 0;
    m.mesh.visible = st === "surface" || st === "burrow"; u.body.position.y = -4.4 * (1 - k); u.body.rotation.z = Math.sin(m.t * 2) * 0.12; u.body.rotation.x = Math.cos(m.t * 1.7) * 0.1;
  }
  if (u.batWings) { const f = Math.sin(m.t * 18) * 0.9; u.wl.rotation.z = f; u.wr.rotation.z = -f; }
  if (u.bombProp) u.bombProp.visible = m.atkT < m.def.cd - 0.5;
  if (u.mimic) { const chomp = Math.abs(Math.sin(m.t * (moving ? 6 : 2))); u.lid.rotation.x = -(0.2 + chomp * (m.state === "windup" ? 1.1 : 0.5)); u.body.position.y = 0.35 + (moving ? Math.abs(Math.sin(m.t * 5)) * 0.35 : 0); }
  if (u.stars) { u.stars.visible = m.state === "stunned"; u.stars.rotation.y += dt * 6; if (m.state === "charging") { u.legL.rotation.x = Math.sin(m.t * 3) * 1.2; u.legR.rotation.x = -Math.sin(m.t * 3) * 1.2; } if (m.state === "aimcharge") u.head.rotation.x = 0.3 + Math.sin(m.t * 4) * 0.1; else u.head.rotation.x = 0; }
  if (m.buffT > 0 && m.flash <= 0) for (const mt of u.flashMats || []) if (mt.emissive) mt.emissive.setRGB(0, 0.25 + Math.sin(m.t * 6) * 0.1, 0.05);
  if (u.construct) { u.ring.rotation.y += dt * (m.state === "charge" ? 6 : 1.2); u.eyeM.color.setHex(m.state === "charge" ? (Math.sin(m.t * 30) > 0 ? 0xff3a2a : 0xffb0a0) : 0x5fe0ff); u.head.rotation.x = m.state === "charge" ? 0.15 : 0; }
  if (u.slime) { const k = Math.abs(Math.sin(m.t * 0.8)); u.body.position.y = 0.55 + k * (moving ? 0.5 : 0.1); u.body.scale.set(1 + (1 - k) * 0.15, (wind ? 0.6 : 0.85) - (1 - k) * 0.15, 1 + (1 - k) * 0.15); }
  if (u.float) m.mesh.position.y += u.float + Math.sin(m.t * 0.6) * 0.3;
  if (m.boss) bossPose(m, u);
}
function bossPose(m, u) {
  const s = m.state;
  if (u.armR) {
    const up = s === "punch" || s === "swipe" ? -2.6 : s === "slam" ? -3.0 : s === "boulders" ? -2.8 : s === "orbs" || s === "burst" || s === "summon" || s === "teleport" || s === "leap" ? -2.2 : null;
    if (up !== null) { u.armR.rotation.x = up; if (s === "slam" || s === "burst" || s === "summon") u.armL.rotation.x = up; } else { u.armR.rotation.x *= 0.85; if (u.armL) u.armL.rotation.x *= 0.85; }
  }
  if (u.breath) u.breath.visible = s === "breath1";
}
// reacting to blows: a hit knocks the body back for a moment; an enraged boss pulses red
function reactPose(G, m, dt) {
  if (m.mesh.userData.anim && m.type === "construct" && m.flash <= 0) for (const mt of m.mesh.userData.flashMats || []) if (mt.emissive) mt.emissive.setHex(m.state === "charge" ? (Math.sin(G.time * 30) > 0 ? 0x992010 : 0x330000) : 0);
  if (m.state === "stunned") m.mesh.rotation.z = Math.sin(G.time * 12) * 0.15; else if (m.mesh.rotation.z) m.mesh.rotation.z = 0;
  if (m.mesh.userData.worm && (m.state === "under" || m.state === "rumble") && Math.random() < dt * (m.state === "rumble" ? 40 : 10)) G.burst(m.x + (Math.random() - 0.5), G.world.height(m.x, m.z) + 0.2, m.z + (Math.random() - 0.5), 0xd8b070, 3, m.state === "rumble" ? 5 : 2);
  if (m.stagger > 0) { m.stagger -= dt; const k = Math.sin(Math.min(1, m.stagger / 0.3) * Math.PI) * (m.boss ? 0.05 : 0.35); m.mesh.rotation.x = -k; }
  else if (!m.dying) m.mesh.rotation.x = 0;
  if (m.enraged && m.flash <= 0) for (const mt of m.mesh.userData.flashMats || []) if (mt.emissive) mt.emissive.setRGB(0.35 + Math.sin(G.time * 8) * 0.2, 0.02, 0);
}
// a red patch on the ground in front of a monster that is about to hit, and a red glow, so you can see the blow coming
const telG = new THREE.CircleGeometry(1, 20, Math.PI / 2 - 0.75, 1.5); telG.rotateX(-Math.PI / 2);
const telM = new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide });
function telegraph(G, m) {
  const on = !m.dying && (m.state === "windup" || m.state === "punch" || m.state === "swipe");
  if (!on) { if (m.tel) m.tel.visible = false; return; }
  if (!m.tel) { m.tel = new THREE.Mesh(telG, telM.clone()); m.tel.position.y = 0.08; m.tel.renderOrder = 3; m.mesh.add(m.tel); }
  const reach = (m.boss ? m.def.reach + 1 : m.def.reach + m.r + 0.4) / (m.mesh.scale.x || 1);
  m.tel.visible = true; m.tel.scale.setScalar(reach); m.tel.material.opacity = 0.3 + Math.abs(Math.sin(G.time * 14)) * 0.35;
  for (const mt of m.mesh.userData.flashMats || []) if (mt.emissive && m.flash <= 0) mt.emissive.setHex(Math.sin(G.time * 20) > 0 ? 0x661100 : 0x220000);
}
const BOSS_ATTACKS = new Set(["punch", "swipe", "slam", "boulders", "breath", "leap", "orbs", "burst", "summon", "teleport", "quake", "meteor", "rain"]);
function finishMesh(G, m, moving, dt) {
  m.mesh.position.set(m.x, m.y + (m.hop || 0), m.z); m.mesh.rotation.y = m.yaw;
  animate(m, moving, dt);
  reactPose(G, m, dt);
  if (m.flash > 0) { m.flash -= dt; for (const mt of m.mesh.userData.flashMats || []) if (mt.emissive) mt.emissive.setHex(m.flash > 0 ? 0x993322 : (m.state === "fuse" && Math.sin(G.time * 30) > 0 ? 0x992200 : 0x000000)); }
  else if (m.state === "fuse") for (const mt of m.mesh.userData.flashMats || []) if (mt.emissive) mt.emissive.setHex(Math.sin(G.time * 30) > 0 ? 0xaa2200 : 0);
  if (m.bar) { m.bar.visible = m.hp < m.maxHp && !m.dying && !m.hidden; if (m.bar.visible) { m.bar.quaternion.copy(G.camera.quaternion); m.barFg.scale.x = Math.max(0.001, m.hp / m.maxHp); m.barFg.position.x = -(1 - m.barFg.scale.x) / 2; } }
  const wasTel = m.tel && m.tel.visible; telegraph(G, m);
  if (wasTel && !m.tel.visible && m.flash <= 0) for (const mt of m.mesh.userData.flashMats || []) if (mt.emissive) mt.emissive.setHex(0);
}

// ---------------------------------------------------------------- the host's monster brains
function pickTarget(G, m) {
  const R = (m.def.aggro || 18) * (G.night ? 1.35 : 1);
  let best = null, bd = Infinity;
  // village guards count too, except for ghosts who only haunt the living players
  const list = G.village && m.def.ai !== "ghost" ? G.targets().concat(G.village.targets()) : G.targets();
  for (const t of list) { if (!t.alive) continue; const d = Math.hypot(t.pos.x - m.x, t.pos.z - m.z); if (d < bd) { bd = d; best = t; } }
  // only chase someone who came within the monster's radius; give up when they get far away
  if (m.aggro) { if (!best || bd > R * 2.2) { m.aggro = false; return null; } return best; }
  if (best && bd < R) { m.aggro = true; return best; }
  return null;
}
export function updateMobs(G, dt) {
  for (let i = G.mobs.length - 1; i >= 0; i--) {
    const m = G.mobs[i];
    if (m.dying) { m.dying -= dt; dyingStep(G, m, dt); if (m.dying <= 0) { G.scene.remove(m.mesh); G.mobs.splice(i, 1); } continue; }
    if (m.burnT > 0) { m.burnT -= dt; G.hurtMob(m, m.burnDps * dt, { dot: true }); if (m.dead) continue; }
    m.atkT -= dt; if (m.buffT > 0) m.buffT -= dt;
    const tgt = pickTarget(G, m); m.target = tgt;
    let moving = false;
    if (m.boss) {
      if (!m.enraged && m.hp < m.maxHp * 0.5) { m.enraged = true; m.speed *= 1.3; if (G.onEnrage) G.onEnrage(m); }
      if (tgt) moving = bossThink(G, m, dt, tgt);
    }
    else if (m.state === "windup") {
      m.st -= dt; face(m, tgt ? tgt.pos.x : m.x, tgt ? tgt.pos.z : m.z, dt, 4);
      if (m.st <= 0) {
        m.state = "chase"; m.atkT = m.def.cd;
        if (m.type === "wolf" || m.type === "slime" || m.type === "bigslime") { m.kx -= Math.sin(m.yaw) * 7; m.kz -= Math.cos(m.yaw) * 7; } // lunge
        if (tgt && Math.hypot(tgt.pos.x - m.x, tgt.pos.z - m.z) < (m.type === "boar" ? 2.4 : m.def.reach) + m.r + 0.7 && Math.abs(tgt.pos.y - m.y) < 2.5) G.hitPlayer(tgt.id, m.dmg * (m.buffT > 0 ? 1.35 : 1), m, m.def.name);
      }
    } else if (m.state === "aim") {
      m.st -= dt; if (tgt) face(m, tgt.pos.x, tgt.pos.z, dt, 6);
      if (m.st <= 0) { m.state = "chase"; m.atkT = m.def.cd * (0.8 + Math.random() * 0.4); if (tgt) shoot(G, m, tgt); }
    } else if (m.state === "rumble") {
      m.st -= dt; m.hidden = true; m.x += (m.wx - m.x) * Math.min(1, dt * 4); m.z += (m.wz - m.z) * Math.min(1, dt * 4);
      if (m.st <= 0) { m.state = "surface"; m.st = 3.2; m.hidden = false; m.atkT = m.def.cd; }
    } else if (m.state === "surface") {
      m.st -= dt; if (m.st <= 0) { m.state = "burrow"; m.st = 0.8; }
    } else if (m.state === "burrow") {
      m.st -= dt; if (m.st <= 0) { m.state = "under"; m.hidden = true; }
    } else if (m.state === "dive") {
      m.st -= dt; const k = 1 - Math.max(0, m.st) / 0.9;
      if (tgt) { moveToward(G, m, tgt.pos.x, tgt.pos.z, m.speed * 1.6, dt); m.hop = 3.2 * (1 - Math.sin(k * Math.PI)) + 0.6 * Math.sin(k * Math.PI); if (!m.dv && k > 0.45 && Math.hypot(tgt.pos.x - m.x, tgt.pos.z - m.z) < 1.6) { m.dv = true; G.hitPlayer(tgt.id, m.dmg, m, m.def.name); } }
      if (m.st <= 0) { m.state = "chase"; m.atkT = m.def.cd * (0.8 + Math.random() * 0.5); }
      moving = true;
    } else if (m.state === "aimcharge") {
      m.st -= dt; if (m.st <= 0) { m.state = "charging"; m.st = 1.4; m.hitSet = new Set(); }
    } else if (m.state === "charging") {
      m.st -= dt; m.yaw = Math.atan2(-m.cdx, -m.cdz);
      const nx = m.x + m.cdx * 15 * dt, nz = m.z + m.cdz * 15 * dt; moving = true;
      if (G.world.solidAt(nx + m.cdx * 0.8, G.world.height(nx, nz) + 0.8, nz + m.cdz * 0.8)) { m.state = "stunned"; m.st = 2.5; sfx.slam([m.x, m.z]); G.burst(m.x, m.y + 1, m.z, 0xc9b48a, 16, 5); }
      else { m.x = nx; m.z = nz; }
      for (const t of G.targets()) { if (!t.alive || m.hitSet.has(t.id)) continue; if (Math.hypot(t.pos.x - m.x, t.pos.z - m.z) < 1.5) { m.hitSet.add(t.id); G.hitPlayer(t.id, m.dmg, m, m.def.name); } }
      if (m.st <= 0 && m.state === "charging") { m.state = "chase"; m.atkT = m.def.cd; }
    } else if (m.state === "stunned") {
      m.st -= dt; if (m.st <= 0) { m.state = "chase"; m.atkT = m.def.cd; }
    } else if (m.state === "charge") {
      m.st -= dt; if (m.st <= 0) m.state = "chase";
    } else if (m.state === "fuse") {
      m.st -= dt; m.mesh.scale.setScalar(1 + (1 - m.st / m.def.wind) * 0.25);
      if (m.st <= 0) { G.burst(m.x, m.y + 1, m.z, 0xff7a2a, 30, 9); G.killMob(m, { exploded: true }); continue; }
    } else if (tgt) {
      const dx = tgt.pos.x - m.x, dz = tgt.pos.z - m.z, dist = Math.hypot(dx, dz), ai = m.def.ai;
      face(m, tgt.pos.x, tgt.pos.z, dt);
      if (ai === "ranged") {
        // keep a middle distance and shoot when ready
        if (dist > m.def.reach * 0.75) { moveToward(G, m, tgt.pos.x, tgt.pos.z, m.speed, dt); moving = true; }
        else if (dist < 8) { moveToward(G, m, m.x - dx, m.z - dz, m.speed * 0.8, dt); moving = true; }
        if (m.strafeT > 0) { m.strafeT -= dt; moveToward(G, m, m.x + dz / dist * m.strafeDir * 3, m.z - dx / dist * m.strafeDir * 3, m.speed, dt); moving = true; }
        else if (m.atkT <= 0 && dist < m.def.reach) {
          if (G.world.lineBlocked(m.x, m.y + m.h * 0.75, m.z, tgt.pos.x, tgt.pos.y + 1, tgt.pos.z)) { m.strafeT = 1.2 + Math.random(); m.strafeDir = Math.random() < 0.5 ? 1 : -1; m.atkT = 0.3; }
          else { m.state = "aim"; m.st = m.def.wind; }
        }
      } else if (ai === "worm") {
        // under the sand it races towards you; it surfaces right under you after a warning
        if (m.state === "chase" || m.state === "idle" || !m.state) m.state = "under";
        if (m.state === "under") { m.hidden = true; if (dist > 1.5) { moveToward(G, m, tgt.pos.x, tgt.pos.z, m.speed, dt); moving = true; } if (dist < 3 && m.atkT <= 0) { m.state = "rumble"; m.st = m.def.wind; hz(G, { kind: "marker", x: tgt.pos.x, z: tgt.pos.z, radius: 3, delay: m.def.wind, dmg: m.dmg, name: "Sandormen", shake: 0.6 }); m.wx = tgt.pos.x; m.wz = tgt.pos.z; } }
      } else if (ai === "bat") {
        // circle overhead, then dive
        m.orb = (m.orb || Math.random() * 6) + dt * 1.6; m.hop = 3.2 + Math.sin(m.t * 3) * 0.3;
        const ox = tgt.pos.x + Math.cos(m.orb) * 5, oz = tgt.pos.z + Math.sin(m.orb) * 5; moveToward(G, m, ox, oz, m.speed, dt); moving = true;
        if (m.atkT <= 0 && dist < 9) { m.state = "dive"; m.st = 0.9; m.dv = false; }
      } else if (ai === "charge") {
        if (dist > 7 && dist < m.def.reach && m.atkT <= 0) {
          m.state = "aimcharge"; m.st = m.def.wind; m.cdx = dx / dist; m.cdz = dz / dist;
          hz(G, { kind: "lane", x: m.x, z: m.z, dx: m.cdx, dz: m.cdz, len: 20, life: m.def.wind + 0.3 });
          sfx.mobHurt([m.x, m.z]);
        } else if (dist > 2.2) { moveToward(G, m, tgt.pos.x, tgt.pos.z, m.speed, dt); moving = true; }
        else if (m.atkT <= 0) { m.state = "windup"; m.st = 0.5; }
      } else if (ai === "shaman") {
        // stay behind the others, and every few seconds heal and strengthen them
        if (dist < 12) { moveToward(G, m, m.x - dx, m.z - dz, m.speed, dt); moving = true; } else if (dist > 18) { moveToward(G, m, tgt.pos.x, tgt.pos.z, m.speed * 0.7, dt); moving = true; }
        if (m.atkT <= 0) {
          m.atkT = m.def.cd; sfx.powerup("rare"); G.burst(m.x, m.y + 1.6, m.z, 0x7dff8a, 20, 5);
          for (const o of G.mobs) { if (o.dying || o.dead || Math.hypot(o.x - m.x, o.z - m.z) > 13) continue; o.hp = Math.min(o.maxHp, o.hp + o.maxHp * (o.boss ? 0.04 : 0.3)); if (!o.boss) o.buffT = 6; G.burst(o.x, o.y + 1, o.z, 0x7dff8a, 6, 3); }
        }
      } else if (ai === "laser") {
        if (dist > 22) { moveToward(G, m, tgt.pos.x, tgt.pos.z, m.speed, dt); moving = true; }
        else if (dist < 9) { moveToward(G, m, m.x - dx, m.z - dz, m.speed, dt); moving = true; }
        if (m.atkT <= 0 && dist < m.def.reach && !G.world.lineBlocked(m.x, m.y + 2.6, m.z, tgt.pos.x, tgt.pos.y + 1, tgt.pos.z)) {
          const o = [m.x - Math.sin(m.yaw) * 0.6, m.y + 2.6, m.z - Math.cos(m.yaw) * 0.6], d = [tgt.pos.x - o[0], tgt.pos.y + 1 - o[1], tgt.pos.z - o[2]];
          hz(G, { kind: "beam", o, d, charge: m.def.wind, dur: 1.3, dps: m.dmg * 1.6 });
          m.state = "charge"; m.st = m.def.wind + 1.3; m.atkT = m.def.cd; sfx.orb([m.x, m.z]);
        }
      } else if (ai === "bomber" && dist < m.def.reach + m.r) {
        m.state = "fuse"; m.st = m.def.wind; sfx.fire([m.x, m.z]);
        hz(G, { kind: "marker", x: m.x, z: m.z, radius: 3.6, delay: m.def.wind, dmg: m.dmg, name: "Et sprængskelet", shake: 0.5 });
      } else {
        if (ai === "ghost") {
          m.blinkT -= dt;
          if (m.blinkT <= 0 && dist < 22) {
            // vanish and appear just behind the player
            m.blinkT = 4 + Math.random() * 3; G.burst(m.x, m.y + 1.2, m.z, 0xdff6ff, 14, 5);
            const bx = tgt.pos.x + Math.sin(tgt.yaw) * 2.4, bz = tgt.pos.z + Math.cos(tgt.yaw) * 2.4;
            if (G.world.height(bx, bz) > 0) { m.x = bx; m.z = bz; } G.burst(m.x, m.y + 1.2, m.z, 0xdff6ff, 14, 5); sfx.zap([m.x, m.z]);
            m.state = "windup"; m.st = 0.7; startAct(m, "attack");
          }
        }
        if (m.state !== "windup") {
          if (dist > m.def.reach + m.r * 0.5) { moveToward(G, m, tgt.pos.x, tgt.pos.z, m.speed * (G.night ? 1.1 : 1) * (m.stagger > 0 ? 0.25 : 1), dt); moving = true; }
          else if (m.atkT <= 0) { m.state = "windup"; m.st = m.def.wind; startAct(m, "attack"); }
        }
      }
    } else {
      // nobody near: wander about
      m.state = "idle"; m.wanderT -= dt;
      if (m.wanderT <= 0) { m.wanderT = 3 + Math.random() * 4; const a = Math.random() * 6.28; m.wx = m.x + Math.cos(a) * 8; m.wz = m.z + Math.sin(a) * 8; }
      if (Math.hypot(m.wx - m.x, m.wz - m.z) > 0.5 && G.world.height(m.wx, m.wz) > 0.5) { face(m, m.wx, m.wz, dt, 3); moveToward(G, m, m.wx, m.wz, m.speed * 0.35, dt); moving = true; }
    }
    // knockback, keep apart from each other, trees, ground
    m.x += m.kx * dt; m.z += m.kz * dt; const damp = Math.exp(-dt * 6); m.kx *= damp; m.kz *= damp;
    for (const o of G.mobs) { if (o === m || o.dying) continue; const ox = m.x - o.x, oz = m.z - o.z, od = Math.hypot(ox, oz), mn = m.r + o.r; if (od < mn && od > 1e-3) { const push = ((mn - od) / od) * (o.boss ? 1 : 0.5); m.x += ox * push; m.z += oz * push; } }
    if (!m.boss) { const p = G.world.collide({ x: m.x, z: m.z }, m.r * 0.8); m.x = p.x; m.z = p.z; }
    m.y = G.world.height(m.x, m.z);
    m.moving = moving;
    finishMesh(G, m, moving, dt);
    // far from every player and not chasing: remove (new ones spawn near the players)
    if (!m.boss && !m.elite && !m.aggro && G.targets().every((t) => Math.hypot(t.pos.x - m.x, t.pos.z - m.z) > 110)) { G.scene.remove(m.mesh); G.mobs.splice(i, 1); }
  }
}
// archers and mages are not very good shots: they aim at where you are, give or take a few metres
function shoot(G, m, tgt) {
  if (m.def.bomb) {
    const ax = tgt.pos.x + (Math.random() - 0.5) * m.def.spread * 2, az = tgt.pos.z + (Math.random() - 0.5) * m.def.spread * 2;
    hz(G, { kind: "marker", x: ax, z: az, radius: 2.6, delay: 1.2, dmg: m.dmg, from: [m.x, m.y + 1.6, m.z], bomb: true, name: "En bombe", shake: 0.35 }); sfx.swing(); return;
  }
  if (m.def.ice && (m.iceTurn = !m.iceTurn)) { hz(G, { kind: "pool", x: tgt.pos.x, z: tgt.pos.z, radius: 3.6, life: 6, dps: 0, ice: true }); sfx.zap([m.x, m.z]); G.burst(tgt.pos.x, tgt.pos.y + 0.3, tgt.pos.z, 0xbfefff, 16, 4); return; }
  const d = m.def, from = [m.x - Math.sin(m.yaw) * 0.5, m.y + m.h * 0.75, m.z - Math.cos(m.yaw) * 0.5];
  const ax = tgt.pos.x + (Math.random() - 0.5) * d.spread * 2, az = tgt.pos.z + (Math.random() - 0.5) * d.spread * 2, ay = tgt.pos.y + 1 + (Math.random() - 0.5) * 1.2;
  const dx = ax - from[0], dy = ay - from[1], dz = az - from[2], dist = Math.hypot(dx, dy, dz) || 1, t = dist / d.arrow;
  const v = [(dx / dist) * d.arrow, (dy / dist) * d.arrow + (d.orb ? 0 : 2 * t), (dz / dist) * d.arrow];
  hz(G, { kind: "orb", p: from, v, dmg: m.dmg, homing: 0, life: 4, arrow: !d.orb, spear: !!d.spear, ice: !!d.ice, name: d.orb ? "En magikugle" : d.spear ? "Et spyd" : "En pil" });
  startAct(m, d.orb ? "cast" : "shoot");
  if (d.orb) sfx.orb([m.x, m.z]); else sfx.bow([m.x, m.z]);
}
// big slimes split in two when they die (host only)
// a shield bearer's shield flies off after a heavy blow
export function breakShield(m) {
  m.shieldBroken = true; const slot = m.mesh.getObjectByName("handslot.l"); if (slot) slot.visible = false;
}
export function splitSlime(G, m) {
  if (!m.def.split || m.size <= 0) return [];
  const kids = [];
  for (let k = 0; k < 2; k++) { const a = Math.random() * 6.28; const c = spawnMob(G, m.type, m.x + Math.cos(a) * 1.2, m.z + Math.sin(a) * 1.2, { elite: m.elite, aggro: true, tomb: m.tomb, size: m.size - 1 }); c.kx = Math.cos(a) * 5; c.kz = Math.sin(a) * 5; kids.push(c); }
  return kids;
}
// a model monster falls over before it disappears
export function dieAnim(G, m, from) {
  const a = m.mesh.userData.anim; if (m.bar) m.bar.visible = false; if (m.tel) m.tel.visible = false;
  // thrown away from whoever struck the last blow
  let dx = m.x - (from ? from.x : m.x + 0.01), dz = m.z - (from ? from.z : m.z); const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
  if (m.boss) { m.dying = 2.6; m.sink = true; return true; }
  if (a) { a.once("death", { hold: true }); m.dying = 1.6; m.fling = { vx: dx * 3, vz: dz * 3, vy: 1.5, spin: 0 }; return true; }
  m.dying = 1.0; m.fling = { vx: dx * 7, vz: dz * 7, vy: 5, spin: (Math.random() < 0.5 ? -1 : 1) * 7 }; return true;
}
function dyingStep(G, m, dt) {
  animate(m, false, dt);
  if (m.sink) { m.mesh.position.y -= dt * 2.2; m.mesh.rotation.z = Math.sin(G.time * 20) * 0.05; if (Math.random() < dt * 20) G.burst(m.x + (Math.random() - 0.5) * m.r * 2, m.y + 0.3, m.z + (Math.random() - 0.5) * m.r * 2, 0x8d7a5a, 2, 4); return; }
  const f = m.fling; if (!f) return;
  m.x += f.vx * dt; m.z += f.vz * dt; f.vx *= Math.exp(-dt * 2); f.vz *= Math.exp(-dt * 2);
  f.vy -= 20 * dt; m.y += f.vy * dt; const g = G.world.height(m.x, m.z); if (m.y < g) { m.y = g; f.vy = 0; f.spin *= 0.5; }
  m.mesh.position.set(m.x, m.y, m.z); m.mesh.rotation.x += f.spin * dt;
  if (m.dying < 0.3) m.mesh.scale.multiplyScalar(Math.max(0.01, 1 - dt * 6));
}

// ---------------------------------------------------------------- boss brains: each picks an attack, winds up, does it, recovers
function bossThink(G, b, dt, tgt) {
  const P = tgt.pos, dist = Math.hypot(P.x - b.x, P.z - b.z), u = b.mesh.userData; let moving = false;
  b.st -= dt; b.summonT -= dt;
  if (b.type === "witch") return witchThink(G, b, dt, tgt, dist);
  if (b.state === "chase") {
    face(b, P.x, P.z, dt, 3);
    if (dist > b.def.reach * 0.8) { moveToward(G, b, P.x, P.z, b.speed, dt); moving = true; }
    if (b.atkT <= 0 && b.type === "warden") {
      // the last boss knows every trick: shockwaves, boulders, a ring of orbs, a leap of fire, and guardians from the sea
      const opts = dist < b.def.reach + 1 ? ["punch", "slam", "burst"] : dist < 14 ? ["slam", "leap", "burst", "boulders"] : ["boulders", "leap", "burst"];
      if (b.summonT <= 0) opts.push("summon"); if (b.enraged) opts.push("quake", "meteor");
      b.state = opts[Math.floor(Math.random() * opts.length)]; b.st = { punch: 0.6, slam: 1.0, boulders: 0.8, leap: 0.6, burst: 0.8, summon: 1.0, quake: 1.0, meteor: 0.9 }[b.state]; b.sub = 0;
    } else if (b.atkT <= 0) {
      const opts = b.type === "colossus" ? (dist < b.def.reach + 1 ? ["punch", "slam"] : dist < 22 ? ["slam", "boulders"] : ["boulders"]) : (dist < b.def.reach + 1 ? ["swipe", "breath"] : dist < 12 ? ["breath", "leap"] : ["leap"]);
      if (b.enraged) opts.push(b.type === "colossus" ? "quake" : "meteor");
      b.state = opts[Math.floor(Math.random() * opts.length)];
      b.st = { punch: 0.6, slam: 1.1, boulders: 0.8, swipe: 0.55, breath: 0.7, leap: 0.6, quake: 1.0, meteor: 0.9 }[b.state]; b.sub = 0;
    }
  } else if (b.state === "punch" || b.state === "swipe") {
    face(b, P.x, P.z, dt, 2.5);
    if (b.st <= 0) {
      for (const t of G.targets()) { if (!t.alive) continue; const d = Math.hypot(t.pos.x - b.x, t.pos.z - b.z), ang = Math.abs(angDiff(Math.atan2(-(t.pos.x - b.x), -(t.pos.z - b.z)), b.yaw)); if (d < b.def.reach + 1 && ang < (b.state === "swipe" ? 1.0 : 0.7)) G.hitPlayer(t.id, b.dmg, b, b.def.name); }
      sfx.slam([b.x, b.z]); b.state = "recover"; b.st = 0.7;
    }
  } else if (b.state === "slam") {
    if (b.st <= 0 && b.sub === 0) {
      b.sub = 1; sfx.slam([b.x, b.z]);
      const gaps = () => { const n = 3, o = Math.random() * 6.28; return Array.from({ length: n }, (_, i) => +(o + (i / n) * Math.PI * 2).toFixed(2)); };
      hz(G, { kind: "ring", x: b.x, z: b.z, y: b.y, dmg: b.dmg * 0.9, speed: 9, max: 30, gaps: gaps() }); G.burst(b.x, b.y + 0.3, b.z, 0x9c9488, 24);
      if (b.level >= 2) setTimeout(() => { if (!b.dead) hz(G, { kind: "ring", x: b.x, z: b.z, y: b.y, dmg: b.dmg * 0.9, speed: 8, max: 30, gaps: gaps() }); }, 900);
      b.state = "recover"; b.st = 1.0;
    }
  } else if (b.state === "boulders") {
    if (b.st <= 0) {
      const n = 2 + Math.min(4, b.level), from = [b.x, b.y + b.def.h, b.z];
      for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, off = k === 0 ? 0 : 3 + Math.random() * 5; hz(G, { kind: "marker", x: P.x + Math.cos(a) * off, z: P.z + Math.sin(a) * off, radius: 3, delay: 1.3 + k * 0.12, dmg: b.dmg * 0.9, from, name: "En kampesten" }); }
      b.state = "recover"; b.st = 1.2;
    }
  } else if (b.state === "breath" || b.state === "breath1") {
    if (b.state === "breath") { face(b, P.x, P.z, dt, 3); if (u.head) u.head.rotation.x = -0.3; if (b.st <= 0) { b.state = "breath1"; b.st = 2.2 + 0.3 * b.level; sfx.fire([b.x, b.z]); } }
    else {
      face(b, P.x, P.z, dt, 0.9); if (u.head) u.head.rotation.x = 0.15; if (u.breath) u.breath.scale.setScalar(0.9 + Math.sin(G.time * 30) * 0.1);
      for (const t of G.targets()) { if (!t.alive) continue; const d = Math.hypot(t.pos.x - b.x, t.pos.z - b.z), ang = Math.abs(angDiff(Math.atan2(-(t.pos.x - b.x), -(t.pos.z - b.z)), b.yaw)); if (d < 12.5 && ang < 0.38) G.hitPlayer(t.id, b.dmg * 0.9 * dt, b, "Ilden", true); }
      if (Math.random() < dt * 4) sfx.fire([b.x, b.z]);
      if (b.st <= 0) { if (u.head) u.head.rotation.x = 0; b.state = "recover"; b.st = 0.9; }
    }
  } else if (b.state === "leap") {
    if (b.sub === 0) {
      face(b, P.x, P.z, dt, 4);
      if (b.st <= 0) {
        b.sub = 1; b.tx = P.x; b.tz = P.z; b.fx = b.x; b.fz = b.z; b.st = 1.0;
        hz(G, { kind: "marker", x: b.tx, z: b.tz, radius: 4.5, delay: 1.0, dmg: b.dmg * 1.1, name: b.def.name, shake: 0.7, pool: { radius: 3.6, life: 6, dps: 14 * (1 + 0.3 * (b.level - 1)) } });
      }
    } else {
      const k = 1 - Math.max(0, b.st); b.x = b.fx + (b.tx - b.fx) * k; b.z = b.fz + (b.tz - b.fz) * k; b.hop = Math.sin(k * Math.PI) * 10;
      if (b.st <= 0) { b.hop = 0; b.state = "recover"; b.st = 1.0; }
    }
  } else if (b.state === "quake") {
    // three shockwaves one after another, each with its own gaps
    if (b.st <= 0) {
      for (let k = 0; k < 3; k++) setTimeout(() => { if (b.dead) return; const o = Math.random() * 6.28; hz(G, { kind: "ring", x: b.x, z: b.z, y: b.y, dmg: b.dmg * 0.8, speed: 9, max: 28, gaps: [0, 1, 2].map((i) => +(o + (i / 3) * Math.PI * 2).toFixed(2)) }); sfx.slam([b.x, b.z]); G.shake(0.4); }, k * 700);
      b.state = "recover"; b.st = 2.4;
    }
  } else if (b.state === "meteor") {
    // burning rocks rain down around the target
    if (b.st <= 0) {
      for (let k = 0; k < 7; k++) { const a = Math.random() * 6.28, r = k === 0 ? 0 : 3 + Math.random() * 9; hz(G, { kind: "marker", x: P.x + Math.cos(a) * r, z: P.z + Math.sin(a) * r, radius: 2.8, delay: 1.2 + k * 0.18, dmg: b.dmg * 0.8, from: [b.x + (Math.random() - 0.5) * 30, b.y + 40, b.z + (Math.random() - 0.5) * 30], name: "En meteor", pool: { radius: 2.2, life: 3, dps: b.dmg * 0.3 } }); }
      b.state = "recover"; b.st = 1.6;
    }
  } else if (b.state === "burst") {
    if (b.st <= 0) { const n = 20; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; hz(G, { kind: "orb", p: [b.x, b.y + 3, b.z], v: [Math.cos(a) * 10, 0, Math.sin(a) * 10], dmg: b.dmg * 0.7, homing: 0, life: 4, name: "En havkugle" }); } sfx.orb([b.x, b.z]); b.state = "recover"; b.st = 0.8; }
  } else if (b.state === "summon") {
    if (b.st <= 0) { b.summonT = 20; for (let k = 0; k < 2; k++) { const a = Math.random() * 6.28; const m = spawnMob(G, "guardian", b.x + Math.cos(a) * 5, b.z + Math.sin(a) * 5, { aggro: true }); G.burst(m.x, m.y + 0.5, m.z, 0x7ff6ff, 14); } sfx.tomb([b.x, b.z]); b.state = "recover"; b.st = 1.0; }
  } else if (b.state === "recover") {
    if (b.st <= 0) { b.state = "chase"; b.atkT = Math.max(0.6, 2.2 - b.level * 0.25); }
  }
  return moving;
}
function witchThink(G, b, dt, tgt, dist) {
  const P = tgt.pos; let moving = false;
  face(b, P.x, P.z, dt, 4);
  if (b.state === "chase") {
    if (dist < 9) { moveToward(G, b, b.x - (P.x - b.x), b.z - (P.z - b.z), b.speed, dt); moving = true; }
    else if (dist > 16) { moveToward(G, b, P.x, P.z, b.speed, dt); moving = true; }
    else { const a = Math.atan2(b.z - P.z, b.x - P.x) + dt * 0.4; moveToward(G, b, P.x + Math.cos(a) * dist, P.z + Math.sin(a) * dist, b.speed, dt); moving = true; }
    if (b.atkT <= 0) {
      const opts = ["orbs", "orbs", "burst", "teleport"]; if (b.summonT <= 0) opts.push("summon"); if (b.enraged) opts.push("rain", "rain");
      b.state = opts[Math.floor(Math.random() * opts.length)]; b.st = { orbs: 0.5, burst: 0.8, teleport: 0.5, summon: 1.0, rain: 0.9 }[b.state];
    }
  } else if (b.st <= 0) {
    const from = [b.x, b.y + 4.2, b.z];
    if (b.state === "orbs") { const n = 2 + b.level; for (let k = 0; k < n; k++) { const a = b.yaw + (k - (n - 1) / 2) * 0.4; hz(G, { kind: "orb", p: from, v: [-Math.sin(a) * 7, 1.5, -Math.cos(a) * 7], dmg: b.dmg, homing: 1.4 + 0.2 * b.level, life: 6, target: tgt.id }); } sfx.orb([b.x, b.z]); }
    if (b.state === "burst") { const n = 12 + 4 * b.level; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; hz(G, { kind: "orb", p: [b.x, b.y + 2.2, b.z], v: [Math.cos(a) * 9, 0, Math.sin(a) * 9], dmg: b.dmg * 0.8, homing: 0, life: 4 }); } sfx.orb([b.x, b.z]); }
    if (b.state === "rain") { for (let k = 0; k < 9; k++) { const a = Math.random() * 6.28, r = Math.random() * 8; hz(G, { kind: "marker", x: P.x + Math.cos(a) * r, z: P.z + Math.sin(a) * r, radius: 2, delay: 0.9 + k * 0.12, dmg: b.dmg * 0.9, name: "Skyggeregnen" }); } sfx.orb([b.x, b.z]); }
    if (b.state === "teleport") { G.burst(b.x, b.y + 2, b.z, 0x8040c0, 20); for (let t = 0; t < 30; t++) { const a = Math.random() * 6.28, d = 11 + Math.random() * 5, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; if (G.world.height(x, z) > 0.5) { b.x = x; b.z = z; break; } } G.burst(b.x, b.y + 2, b.z, 0x8040c0, 20); sfx.zap([b.x, b.z]); }
    if (b.state === "summon") { b.summonT = 15; const n = 2 + b.level; for (let k = 0; k < n; k++) { const a = (k / n) * 6.28; const m = spawnMob(G, "skeleton", b.x + Math.cos(a) * 3, b.z + Math.sin(a) * 3, { aggro: true }); G.burst(m.x, m.y + 0.5, m.z, 0x8040c0, 10); } sfx.tomb([b.x, b.z]); }
    b.state = "chase"; b.atkT = Math.max(0.8, 2.4 - b.level * 0.25);
  }
  return moving;
}

// ---------------------------------------------------------------- snapshots for the other players, and their puppets
const r2 = (v) => Math.round(v * 100) / 100;
export function mobSnapshot(G) {
  return G.mobs.filter((m) => !m.dying).map((m) => ({ i: m.id, rg: m.enraged ? 1 : 0, sb: m.shieldBroken ? 1 : 0, bf: m.buffT > 0 ? 1 : 0, t: m.type, x: r2(m.x), z: r2(m.z), y: r2(m.y + (m.hop || 0)), r: r2(m.yaw), h: Math.round(m.hp), m: Math.round(m.maxHp), s: m.state, a: m.act, an: m.actName, z2: m.size, l: m.level || 0, e: m.elite ? 1 : 0, mv: m.moving ? 1 : 0 }));
}
export function applyMobSnapshot(G, list) {
  const seen = new Set();
  for (const s of list) {
    seen.add(s.i);
    let m = G.mobs.find((x) => x.id === s.i);
    if (!m) {
      if (BOSSES[s.t]) {
        const bl = (G.theme && G.theme.bosses[s.t]) || {}, def = { ...BOSSES[s.t], name: bl.name || BOSSES[s.t].name }, mesh = bossMesh(s.t, def, bl);
        m = { id: s.i, type: s.t, def, mesh, h: def.h, r: def.r, boss: true, level: s.l, x: s.x, z: s.z, y: s.y, yaw: s.r, t: 0, state: s.s, act: s.a, puppet: true }; sfx.roar([s.x, s.z]);
      } else {
        const look = lookOf(G, s.t), { mesh, h, r } = buildMob(s.t, s.z2, look);
        m = { id: s.i, type: s.t, def: look.name ? { ...MOBS[s.t], name: look.name } : MOBS[s.t], mesh, h, r, size: s.z2, x: s.x, z: s.z, y: s.y, yaw: s.r, t: Math.random() * 10, state: s.s, act: s.a, elite: !!s.e, puppet: true, speed: MOBS[s.t].speed }; addBar(m);
      }
      m.mesh.position.set(s.x, s.y, s.z); G.scene.add(m.mesh); G.mobs.push(m);
    }
    if (m.dying) continue;
    if (s.h < m.hp - 0.5) m.flash = 0.12;
    if (s.h < m.hp - 0.5) { m.stagger = 0.25; if (m.mesh.userData.anim && m.state !== "windup" && !m.boss) m.mesh.userData.anim.once("hit"); }
    if (s.sb && !m.shieldBroken) breakShield(m); m.buffT = s.bf ? 1 : 0;
    m.enraged = !!s.rg; m.tx = s.x; m.tz = s.z; m.ty = s.y; m.tyaw = s.r; m.hp = s.h; m.maxHp = s.m; m.state = s.s; m.moving = !!s.mv;
    if (s.a !== m.act) { m.act = s.a; playAct(m, s.an); }
  }
  for (let i = G.mobs.length - 1; i >= 0; i--) { const m = G.mobs[i]; if (!seen.has(m.id) && !m.dying) { G.scene.remove(m.mesh); G.mobs.splice(i, 1); } }
}
export function updatePuppets(G, dt) {
  const k = Math.min(1, dt * 10);
  for (let i = G.mobs.length - 1; i >= 0; i--) {
    const m = G.mobs[i];
    if (m.dying) { m.dying -= dt; dyingStep(G, m, dt); if (m.dying <= 0) { G.scene.remove(m.mesh); G.mobs.splice(i, 1); } continue; }
    if (m.tx === undefined) continue;
    m.x += (m.tx - m.x) * k; m.z += (m.tz - m.z) * k; m.y += (m.ty - m.y) * k; m.yaw += angDiff(m.tyaw, m.yaw) * k;
    m.mesh.position.set(m.x, m.y, m.z); m.mesh.rotation.y = m.yaw;
    animate(m, m.moving, dt); reactPose(G, m, dt);
    if (m.flash > 0) { m.flash -= dt; for (const mt of m.mesh.userData.flashMats || []) if (mt.emissive) mt.emissive.setHex(m.flash > 0 ? 0x993322 : 0); }
    if (m.bar) { m.bar.visible = m.hp < m.maxHp; if (m.bar.visible) { m.bar.quaternion.copy(G.camera.quaternion); m.barFg.scale.x = Math.max(0.001, m.hp / m.maxHp); m.barFg.position.x = -(1 - m.barFg.scale.x) / 2; } }
    const wasTel = m.tel && m.tel.visible; telegraph(G, m);
    if (wasTel && !m.tel.visible && m.flash <= 0) for (const mt of m.mesh.userData.flashMats || []) if (mt.emissive) mt.emissive.setHex(0);
  }
}
