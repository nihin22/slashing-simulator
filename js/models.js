// Animated characters from KayKit (CC0, Kay Lousberg): skeleton enemies and the knight that other players see.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";

const CHAR_FILES = { minion: "skeleton_minion", warrior: "skeleton_warrior", rogue: "skeleton_rogue", mage: "skeleton_mage", knight: "knight" };
const WEAPON_FILES = { blade: "Skeleton_Blade", axe: "Skeleton_Axe", crossbow: "Skeleton_Crossbow", shield: "Skeleton_Shield_Small_A", staff: "Skeleton_Staff",
  sword_1handed: "sword_1handed", sword_2handed: "sword_2handed", sword_2handed_color: "sword_2handed_color", axe_1handed: "axe_1handed", axe_2handed: "axe_2handed", dagger: "dagger", crossbow_1handed: "crossbow_1handed", crossbow_2handed: "crossbow_2handed", arrow: "arrow" };
const src = {}, weapons = {};
const loader = new GLTFLoader();
const load = (url) => new Promise((res, rej) => loader.load(url, res, undefined, rej));
export let modelsOk = false;
export const modelsReady = Promise.all([
  ...Object.entries(CHAR_FILES).map(([k, f]) => load(`./assets/models/${f}.glb`).then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    const box = new THREE.Box3().setFromObject(g.scene); src[k] = { scene: g.scene, clips: g.animations, height: box.max.y - box.min.y };
  })),
  ...Object.entries(WEAPON_FILES).map(([k, f]) => load(`./assets/models/weapons/${f}.gltf`).then((g) => { g.scene.traverse((o) => { if (o.isMesh) o.castShadow = true; }); weapons[k] = g.scene; })),
]).then(() => { modelsOk = true; }).catch((e) => { console.warn("Character models could not be loaded, using simple figures instead", e); });

// clip names used for each move
const MOVES = {
  idle: ["Idle"], walk: ["Walking_D_Skeletons", "Walking_A"], run: ["Running_A"], hit: ["Hit_A"], death: ["Death_A"], jump: ["Jump_Idle"], cheer: ["Cheer"],
  attack: ["1H_Melee_Attack_Chop", "1H_Melee_Attack_Slice_Diagonal"], slash: ["1H_Melee_Attack_Slice_Diagonal", "1H_Melee_Attack_Chop"], heavy: ["2H_Melee_Attack_Chop", "1H_Melee_Attack_Chop"], shoot: ["2H_Ranged_Shoot", "1H_Ranged_Shoot"],
  aim: ["2H_Ranged_Aiming"], cast: ["Spellcast_Shoot"], spawn: ["Spawn_Ground_Skeletons"], throw: ["Throw"],
};

// a bow built in code: a bent stave with a string; "string" and "arrow" are moved when the bow is drawn
export function makeBow(w) {
  const g = new THREE.Group(), s = w.size || 1;
  const wood = new THREE.MeshLambertMaterial({ color: w.color || 0x8b5a2b, emissive: w.glow || 0x000000, flatShading: true });
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.6 * s, 0.03, 5, 20, 2.2), wood); arc.rotation.z = -1.1;
  const endX = 0.6 * s * Math.cos(1.1), endY = 0.6 * s * Math.sin(1.1);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.07), new THREE.MeshLambertMaterial({ color: 0x3a2412 })); grip.position.x = 0.6 * s;
  const string = new THREE.Group(); string.position.x = endX;
  const str = new THREE.Mesh(new THREE.BoxGeometry(0.008, endY * 2, 0.008), new THREE.MeshBasicMaterial({ color: 0xeeeeee })); string.add(str);
  const arrow = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.025, 0.025), new THREE.MeshBasicMaterial({ color: w.glow ? 0x9fe9ff : 0x5a3a1a })); arrow.position.x = 0.375; string.add(arrow);
  const inner = new THREE.Group(); inner.add(arc, grip, string); inner.rotation.y = Math.PI / 2; // the bow bends away from you
  g.add(inner); g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData.bow = { string, endX }; return g;
}
// a player's weapon as a model: tint and glow show what it is made of
export function makeWeapon(w) {
  if (w.model === "longbow") return makeBow(w);
  const src = weapons[w.model]; if (!src) return null;
  const g = src.clone();
  g.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); if (w.tint) o.material.color.multiply(new THREE.Color(w.tint)); if (w.glow) o.material.emissive = new THREE.Color(w.glow); } });
  if (w.scale) g.scale.setScalar(w.scale);
  return g;
}
// put a weapon in a character's right hand (replacing what was there)
export function holdWeapon(root, w) {
  const bone = root.userData.model?.getObjectByName("handslot.r"); if (!bone) return;
  for (const c of [...bone.children]) if (c.userData.playerWeapon) bone.remove(c);
  const m = makeWeapon(w); if (m) { m.userData.playerWeapon = true; bone.add(m); }
}
// a ready-to-use character: root group (faces -z like everything else), mixer and a tiny animation player
export function makeCharacter(kind, { height = 1.9, weapon, offhand, tint, hide = [] } = {}) {
  const s = src[kind]; if (!s) return null;
  const model = SkeletonUtils.clone(s.scene), root = new THREE.Group();
  model.rotation.y = Math.PI; model.scale.setScalar(height / s.height); root.add(model);
  for (const name of hide) { const o = model.getObjectByName(name); if (o) o.visible = false; }
  const mats = [];
  if (tint) model.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.multiply(new THREE.Color(tint)); mats.push(o.material); } });
  else model.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); mats.push(o.material); } });
  const attach = (slot, w) => { const bone = model.getObjectByName(slot); if (bone && weapons[w]) bone.add(weapons[w].clone()); };
  if (weapon) attach("handslot.r", weapon);
  if (offhand) attach("handslot.l", offhand);
  const mixer = new THREE.AnimationMixer(model), actions = {};
  for (const [move, names] of Object.entries(MOVES)) {
    const clip = names.map((n) => s.clips.find((c) => c.name === n)).find(Boolean);
    if (clip) actions[move] = mixer.clipAction(clip);
  }
  let current = null, lock = 0;
  const anim = {
    // a looping move (idle, walk, run); ignored while a one-off move is playing
    loop(move, speed = 1) {
      const a = actions[move] || actions.idle; if (!a) return;
      a.timeScale = speed; if (lock > 0 || current === a) return;
      a.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.2).play(); if (current) current.fadeOut(0.2); current = a;
    },
    // a one-off move (attack, hit, death) that plays to the end
    once(move, { speed = 1, hold = false } = {}) {
      const a = actions[move]; if (!a) return 0;
      a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = hold; a.timeScale = speed; a.fadeIn(0.08).play();
      if (current && current !== a) current.fadeOut(0.08); current = a;
      lock = a.getClip().duration / speed - 0.1; return lock;
    },
    update(dt) { lock -= dt; mixer.update(dt); if (lock <= 0 && current && current.loop === THREE.LoopOnce && !current.clampWhenFinished) { current = null; } },
  };
  root.userData = { mats, mat: mats[0], anim, model };
  return root;
}
