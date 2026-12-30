// 3D models: KayKit (CC0, Kay Lousberg) characters, weapons, buildings, nature and props.
// Anything without a model (the hammer, the bow) is built in code (figures.js), which is also the fallback if a file fails to load.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { makeFigure, buildWeapon } from "./figures.js";

const CHAR_FILES = { minion: "skeleton_minion", warrior: "skeleton_warrior", rogue: "skeleton_rogue", mage: "skeleton_mage", knight: "knight", hbarb: "barbarian", hmage: "mage", hhood: "rogue_hooded", hrogue: "rogue" };
const WEAPON_FILES = { blade: "Skeleton_Blade", axe: "Skeleton_Axe", crossbow: "Skeleton_Crossbow", shield: "Skeleton_Shield_Small_A", staff_skel: "Skeleton_Staff",
  sword_1handed: "sword_1handed", sword_2handed: "sword_2handed", sword_2handed_color: "sword_2handed_color", axe_1handed: "axe_1handed", axe_2handed: "axe_2handed", dagger: "dagger",
  crossbow_1handed: "crossbow_1handed", crossbow_2handed: "crossbow_2handed", wand: "wand", staff: "staff" };
// scenery: pack folder and file for every prop the island uses
const PROP_FILES = {
  tree_A: "medieval/tree_single_A.gltf", tree_B: "medieval/tree_single_B.gltf", trees_A: "medieval/trees_A_small.gltf", trees_B: "medieval/trees_B_small.gltf",
  rock_A: "medieval/rock_single_A.gltf", rock_B: "medieval/rock_single_B.gltf", rock_C: "medieval/rock_single_C.gltf", rock_D: "medieval/rock_single_D.gltf", rock_E: "medieval/rock_single_E.gltf",
  barrel: "medieval/barrel.gltf", crate_big: "medieval/crate_A_big.gltf", crate_small: "medieval/crate_B_small.gltf", sack: "medieval/sack.gltf", tent: "medieval/tent.gltf", weaponrack: "medieval/weaponrack.gltf",
  wheelbarrow: "medieval/wheelbarrow.gltf", flag_red: "medieval/flag_red.gltf", flag_blue: "medieval/flag_blue.gltf", bucket: "medieval/bucket_water.gltf", lumber: "medieval/resource_lumber.gltf", target: "medieval/target.gltf",
  fence: "medieval/fence_wood_straight.gltf",
  dead_L: "halloween/tree_dead_large.gltf", dead_M: "halloween/tree_dead_medium.gltf", dead_S: "halloween/tree_dead_small.gltf",
  gravestone: "halloween/gravestone.gltf", grave_A: "halloween/grave_A.gltf", gravemarker_A: "halloween/gravemarker_A.gltf", gravemarker_B: "halloween/gravemarker_B.gltf", lantern_post: "halloween/post_lantern.gltf",
  skull: "halloween/skull.gltf", ribcage: "halloween/ribcage.gltf", bone_A: "halloween/bone_A.gltf", candles: "halloween/candle_triple.gltf", crypt: "halloween/crypt.gltf", grave_dirt: "halloween/floor_dirt_grave.gltf",
  chest: "dungeon/chest.glb", chest_gold: "dungeon/chest_gold.glb", coin: "dungeon/coin.gltf.glb", torch: "dungeon/torch_lit.gltf.glb", keg: "dungeon/keg.gltf.glb", crates_stacked: "dungeon/crates_stacked.gltf.glb", barrels: "dungeon/barrel_small_stack.gltf.glb", banner_red: "dungeon/banner_red.gltf.glb", sword_shield: "dungeon/sword_shield.gltf.glb",
};
// monsters from Quaternius (CC0), same chunky low-poly style
const QUAT = ["goblin", "slime", "wolf", "giant", "yeti", "bull", "mimic", "orc_enemy", "tribal", "wizard", "demon", "bat", "ghost", "goleling", "dragon", "spider", "cactus", "mushroom"];
for (const c of ["red", "blue", "yellow"]) for (const n of ["home_A", "home_B", "blacksmith", "well", "tavern", "market", "windmill", "tower_A"]) PROP_FILES[`${n}_${c}`] = `medieval/building_${n}_${c}.gltf`;

const src = {}, weapons = {}, props = {};
const loader = new GLTFLoader();
const load = (url) => new Promise((res, rej) => loader.load(url, res, undefined, rej));
const shadows = (o) => o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
export let modelsOk = false;
export const modelsReady = Promise.all([
  ...Object.entries(CHAR_FILES).map(([k, f]) => load(`./assets/models/${f}.glb`).then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    const box = new THREE.Box3().setFromObject(g.scene); src[k] = { scene: g.scene, clips: g.animations, height: box.max.y - box.min.y };
  })),
  ...QUAT.map((k) => load(`./assets/quaternius/${k}.glb`).then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    g.scene.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(g.scene); src["q_" + k] = { scene: g.scene, clips: g.animations, height: box.max.y - box.min.y, quat: true }; props["q_" + k] = g.scene;
  }).catch(() => console.warn("missing monster", k))),
  ...Object.entries(WEAPON_FILES).map(([k, f]) => load(`./assets/models/weapons/${f}.gltf`).then((g) => { shadows(g.scene); weapons[k] = g.scene; }).catch(() => {})),
  ...Object.entries(PROP_FILES).map(([k, f]) => load(`./assets/kaykit/${f}`).then((g) => { shadows(g.scene); g.scene.updateMatrixWorld(true); props[k] = g.scene; }).catch(() => console.warn("missing prop", k))),
]).then(() => { modelsOk = true; }).catch((e) => { console.warn("Some models could not be loaded; built-in figures are used instead", e); });

// ---------------------------------------------------------------- scenery helpers
export const hasProp = (name) => !!props[name];
// size of a prop as it comes from the file
export function propSize(name) { const p = props[name]; if (!p) return new THREE.Vector3(1, 1, 1); return new THREE.Box3().setFromObject(p).getSize(new THREE.Vector3()); }
// a copy of a prop scaled to a height (or by a factor), standing on the ground at its base
export function prop(name, { height, scale, tint } = {}) {
  const p = props[name]; if (!p) return null;
  const g = p.clone(true), box = new THREE.Box3().setFromObject(p), h = box.max.y - box.min.y;
  const k = scale ?? (height ? height / h : 1); g.scale.setScalar(k); g.position.y = -box.min.y * k;
  if (tint) g.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.multiply(new THREE.Color(tint)); } });
  const wrap = new THREE.Group(); wrap.add(g); wrap.userData.inner = g; return wrap;
}
// the meshes of a prop with their placement baked in, for instancing thousands of trees and rocks
export function propParts(name, height, tint) {
  const p = props[name]; if (!p) return null;
  const box = new THREE.Box3().setFromObject(p), k = height / (box.max.y - box.min.y), base = new THREE.Matrix4().makeScale(k, k, k).premultiply(new THREE.Matrix4().makeTranslation(0, -box.min.y * k, 0));
  const parts = [];
  p.traverse((o) => { if (!o.isMesh) return; const geo = o.geometry.clone(); geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(base, o.matrixWorld)); let mat = o.material; if (tint) { mat = mat.clone(); mat.color.multiply(new THREE.Color(tint)); } parts.push({ geometry: geo, material: mat }); });
  return { parts, radius: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * k / 2 };
}

// ---------------------------------------------------------------- characters and their animations
const MOVES = {
  idle: ["Idle"], walk: ["Walking_D_Skeletons", "Walking_A"], run: ["Running_A"], hit: ["Hit_A"], death: ["Death_A"], jump: ["Jump_Idle"], cheer: ["Cheer"],
  attack: ["1H_Melee_Attack_Chop", "1H_Melee_Attack_Slice_Diagonal"], slash: ["1H_Melee_Attack_Slice_Diagonal", "1H_Melee_Attack_Chop"], heavy: ["2H_Melee_Attack_Chop", "1H_Melee_Attack_Chop"], shoot: ["2H_Ranged_Shoot", "1H_Ranged_Shoot"],
  aim: ["2H_Ranged_Aiming"], cast: ["Spellcast_Shoot"], spawn: ["Spawn_Ground_Skeletons"], throw: ["Throw"],
  sit: ["Sit_Floor_Idle", "Sit_Chair_Idle"], interact: ["Interact"], pickup: ["PickUp"], useitem: ["Use_Item", "Interact"], read: ["Spellcasting"],
};
// Quaternius clip names, matched by pattern
const QMOVES = { idle: /^(Idle|Slime_Idle|Flying_Idle|Bat_Flying|Spider_Idle)$/, walk: /^(Walk|Slime_Walk|Spider_Walk|Fast_Flying|Bat_Flying)$/, run: /^(Run|Gallop|Fast_Flying|Slime_Walk|Spider_Walk|Bat_Flying)$/,
  attack: /^(Attack|Slime_Attack|Bat_Attack|Spider_Attack|Punch|Headbutt|Attack_Headbutt|Bite_Front)$/, heavy: /^(Weapon|Attack_Kick|Headbutt|Punch|Attack)$/, slash: /^(Attack|Punch)$/,
  hit: /^(HitRecieve|HitReact|Hit|Bat_Hit|Idle_HitReact_Left)$/, death: /^(Death|Slime_Death|Bat_Death|Spider_Death)$/, jump: /^(Jump|Spider_Jump)$/, cast: /^(Weapon|Punch|Attack|Headbutt)$/, shoot: /^(Weapon|Punch|Attack)$/, throw: /^(Weapon|Punch|Attack)$/, spawn: /^(Jump|Idle)$/ };
// where in each one-off move the blow lands (as a fraction), so it can be timed to the game
const IMPACT = { attack: 0.45, slash: 0.45, heavy: 0.5 };
const MONSTER_WEAPON = { blade: "blade", axe: "axe", crossbow: "crossbow", shield: "shield", staff: "staff_skel" };
export function makeCharacter(kind, { height = 1.9, weapon, offhand, tint, hide = [], plume } = {}) {
  const s = src[kind];
  if (!s) { // fallback: a figure built in code
    const root = makeFigure(kind, { height, tint, hide, plume });
    const attach = (slot, name) => { const sl = root.getObjectByName(slot); if (sl) { const m = buildWeapon({ kind: name === "staff" ? "wand" : name === "blade" ? "sword" : name, model: name === "staff" ? "staff" : undefined, len: 0.8 }); sl.add(m); } };
    if (weapon) attach("handslot.r", weapon); if (offhand) attach("handslot.l", offhand); return root;
  }
  const model = SkeletonUtils.clone(s.scene), root = new THREE.Group();
  model.rotation.y = Math.PI; model.scale.setScalar(height / s.height); root.add(model);
  for (const name of hide) { const o = model.getObjectByName(name); if (o) o.visible = false; }
  const mats = [];
  model.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); if (tint) o.material.color.multiply(new THREE.Color(tint)); mats.push(o.material); } });
  if (plume) { const cape = model.getObjectByName("Knight_Cape"); if (cape) cape.traverse((o) => { if (o.isMesh) o.material.color.set(plume).lerp(new THREE.Color(1, 1, 1), 0.25); }); }
  const attach = (slot, w) => { const bone = model.getObjectByName(slot), m = weapons[MONSTER_WEAPON[w] || w]; if (bone && m) { const c = m.clone(); if (w === "shield" && kind === "warrior" && offhand === "shield" && weapon === "blade") c.scale.setScalar(1.5); bone.add(c); } };
  if (weapon) attach("handslot.r", weapon);
  if (offhand) attach("handslot.l", offhand);
  const mixer = new THREE.AnimationMixer(model), actions = {};
  for (const [move, names] of Object.entries(MOVES)) {
    let clip = names.map((n) => s.clips.find((c) => c.name === n)).find(Boolean);
    if (!clip && s.quat && QMOVES[move]) clip = s.clips.find((c) => QMOVES[move].test(c.name.split("|").pop()));
    if (clip) actions[move] = mixer.clipAction(clip);
  }
  let current = null, lock = 0;
  const anim = {
    loop(move, speed = 1) {
      const a = actions[move] || actions.idle; if (!a) return;
      a.timeScale = speed; if (lock > 0 || current === a) return;
      a.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.2).play(); if (current) current.fadeOut(0.2); current = a;
    },
    // impactIn: seconds until the blow should land, so the swing matches the game's wind-up
    once(move, { speed = 1, hold = false, impactIn } = {}) {
      const a = actions[move]; if (!a) return 0;
      const dur = a.getClip().duration; if (impactIn && IMPACT[move]) speed = Math.max(0.4, Math.min(3, (dur * IMPACT[move]) / impactIn));
      a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = hold; a.timeScale = speed; a.fadeIn(0.08).play();
      if (current && current !== a) current.fadeOut(0.08); current = a;
      lock = dur / speed - 0.1; return lock;
    },
    update(dt) { lock -= dt; mixer.update(dt); if (lock <= 0 && current && current.loop === THREE.LoopOnce && !current.clampWhenFinished) current = null; },
  };
  root.userData = { mats, mat: mats[0], anim, model, still: !s.clips.length };
  return root;
}

// ---------------------------------------------------------------- weapons
// a bow built in code (no bow model in the packs): a bent stave with a string that is drawn back
export function makeBow(w) {
  const g = new THREE.Group(), s = w.size || 1;
  const wood = new THREE.MeshLambertMaterial({ color: w.color || 0x8b5a2b, emissive: w.glow || 0x000000, flatShading: true });
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.6 * s, 0.03, 5, 20, 2.2), wood); arc.rotation.z = -1.1;
  const endX = 0.6 * s * Math.cos(1.1), endY = 0.6 * s * Math.sin(1.1);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.07), new THREE.MeshLambertMaterial({ color: 0x3a2412 })); grip.position.x = 0.6 * s;
  const string = new THREE.Group(); string.position.x = endX;
  const str = new THREE.Mesh(new THREE.BoxGeometry(0.008, endY * 2, 0.008), new THREE.MeshBasicMaterial({ color: 0xeeeeee })); string.add(str);
  const arrow = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.025, 0.025), new THREE.MeshBasicMaterial({ color: w.glow ? 0x9fe9ff : 0x5a3a1a })); arrow.position.x = 0.375; string.add(arrow);
  const inner = new THREE.Group(); inner.add(arc, grip, string); inner.rotation.y = Math.PI / 2;
  g.add(inner); g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData.bow = { string, endX }; return g;
}
export function makeWeapon(w) {
  if (w.model === "longbow" || w.type === "bow") return makeBow(w);
  const m = weapons[w.model];
  if (!m) return buildWeapon({ ...w, kind: w.type || "sword" });
  const g = m.clone();
  g.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); if (w.tint) o.material.color.multiply(new THREE.Color(w.tint)); if (w.glow) o.material.emissive = new THREE.Color(w.glow); } });
  return g;
}
// put a player's weapon in a character's right hand (replacing what was there)
export function holdWeapon(root, w) {
  const slot = (root.userData.model || root).getObjectByName("handslot.r"); if (!slot) return;
  for (const c of [...slot.children]) if (c.userData.playerWeapon) slot.remove(c);
  const m = makeWeapon(w); if (m) { m.userData.playerWeapon = true; slot.add(m); }
}
