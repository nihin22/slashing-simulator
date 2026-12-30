// Characters and weapons for the game, all built in code (see figures.js). No model files are downloaded.
import * as THREE from "three";
import { makeFigure, buildWeapon } from "./figures.js";

export const modelsOk = true;
export const modelsReady = Promise.resolve();

// a bow built in code: a bent stave with a string; "string" is moved when the bow is drawn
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

// what kind of weapon each model name is
const KIND = { blade: "sword", axe: "axe", shield: "shield", crossbow: "crossbow", staff: "wand" };
export function makeWeapon(w) {
  if (w.model === "longbow" || w.type === "bow") return makeBow(w);
  return buildWeapon({ ...w, kind: w.type || KIND[w.model] || "sword" });
}
const MONSTER_WEAPON = { blade: { kind: "sword", len: 0.75, color: 0x9a8f7a }, axe: { kind: "axe", len: 0.9, color: 0x7a7f88 }, crossbow: { kind: "crossbow", color: 0x5a3a22 }, staff: { kind: "wand", model: "staff", color: 0xc06bff }, shield: { kind: "shield", color: 0x5a4a3a } };
export function makeCharacter(kind, { height = 1.9, weapon, offhand, tint, hide = [], plume } = {}) {
  const root = makeFigure(kind, { height, tint, hide, plume });
  const attach = (slot, name) => { const s = root.getObjectByName(slot), w = MONSTER_WEAPON[name]; if (s && w) { const m = buildWeapon(w); if (name === "shield") { m.rotation.y = Math.PI / 2; m.scale.setScalar(1.6); } s.add(m); } };
  if (weapon) attach("handslot.r", weapon);
  if (offhand) attach("handslot.l", offhand);
  return root;
}
// put a player's weapon in a character's right hand (replacing what was there)
export function holdWeapon(root, w) {
  const slot = root.getObjectByName("handslot.r"); if (!slot) return;
  for (const c of [...slot.children]) if (c.userData.playerWeapon) slot.remove(c);
  const m = makeWeapon(w); if (m) { m.userData.playerWeapon = true; if (w.type === "crossbow") m.rotation.x = Math.PI / 2; slot.add(m); }
}
