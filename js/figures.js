// Every character and weapon is built here in code, with its own animations: no downloaded models.
// A figure faces -z. Limbs hang down; a positive x rotation swings a limb forward.
import * as THREE from "three";

const M = new Map();
// shared flat-shaded materials, one per colour (a figure that needs to flash gets its own copies)
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!M.has(key)) M.set(key, new THREE.MeshLambertMaterial({ color, flatShading: true, ...opts }));
  return M.get(key);
}
const glow = (c) => new THREE.MeshBasicMaterial({ color: c });
const mesh = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; return o; };
const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
const cyl = (r1, r2, h, m, x, y, z, seg = 7) => mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m, x, y, z);
const ball = (r, m, x, y, z, seg = 8) => mesh(new THREE.SphereGeometry(r, seg, Math.max(5, seg - 2)), m, x, y, z);
const group = (x = 0, y = 0, z = 0, name) => { const g = new THREE.Group(); g.position.set(x, y, z); if (name) g.name = name; return g; };

// ---------------------------------------------------------------- weapons
function shapeGeo(points, depth) {
  const s = new THREE.Shape(); s.moveTo(points[0][0], points[0][1]); for (const [x, y] of points.slice(1)) s.lineTo(x, y); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.4, bevelSize: depth * 0.4, bevelSegments: 1 }); g.translate(0, 0, -depth / 2); return g;
}
function metal(w, fallback) { return mat(w.color || fallback, w.glow ? { emissive: w.glow } : {}); }
const gripM = () => mat(0x3a2414), leatherM = () => mat(0x5a3a22), goldM = () => mat(0xc9a040);
// all weapons point along +y from the grip at the origin (crossbows point along +z)
export function buildWeapon(w) {
  const g = new THREE.Group(), kind = w.kind || w.type, L = w.len || 1;
  if (kind === "sword" || kind === "blade") {
    const m = metal(w, 0xc8ccd4), wide = w.model === "sword_2handed" || w.model === "sword_2handed_color" ? 1.35 : 1;
    const blade = mesh(shapeGeo([[-0.045 * wide, 0], [0.045 * wide, 0], [0.04 * wide, L * 0.88], [0, L], [-0.04 * wide, L * 0.88]], 0.012), m, 0, 0.13, 0);
    const fuller = box(0.012, L * 0.7, 0.03, mat(0x7a7f88), 0, 0.13 + L * 0.4, 0);
    const guard = box(0.26 * wide, 0.04, 0.06, w.glow ? goldM() : mat(0x6b5a3a), 0, 0.12, 0);
    const grip = cyl(0.025, 0.028, 0.2, gripM(), 0, 0.01, 0, 6);
    const pommel = ball(0.04, w.glow ? goldM() : mat(0x6b5a3a), 0, -0.1, 0, 6);
    g.add(blade, fuller, guard, grip, pommel);
    if (w.glow) { const gem = ball(0.03, glow(w.color || 0x9fe9ff), 0, 0.12, 0.035, 6); g.add(gem); }
  } else if (kind === "axe") {
    const m = metal(w, 0x8a8f99), two = w.model === "axe_2handed";
    const handle = cyl(0.03, 0.035, L + 0.2, mat(0x5a3a1f), 0, (L + 0.2) / 2 - 0.15, 0, 6);
    const edge = shapeGeo([[0, -0.1], [-0.12, -0.17], [-0.3, -0.22], [-0.36, -0.05], [-0.36, 0.08], [-0.3, 0.24], [-0.12, 0.17], [0, 0.1]], 0.03);
    const head = mesh(edge, m, 0, L - 0.05, 0); g.add(handle, head);
    if (two) { const back = mesh(edge, m, 0, L - 0.05, 0); back.rotation.y = Math.PI; g.add(back); }
    else g.add(box(0.1, 0.12, 0.06, m, 0.05, L - 0.05, 0));
    g.add(cyl(0.04, 0.04, 0.08, leatherM(), 0, 0.05, 0, 6));
    if (w.glow) g.add(ball(0.035, glow(0xffd24a), 0, L - 0.05, 0.04, 6));
  } else if (kind === "hammer") {
    const m = metal(w, 0x7d838c);
    g.add(cyl(0.035, 0.04, L + 0.25, mat(0x4a2e1a), 0, (L + 0.25) / 2 - 0.2, 0, 6));
    g.add(box(0.44, 0.26, 0.26, m, 0, L, 0), box(0.46, 0.06, 0.28, mat(0x3a3a40), 0, L, 0), box(0.06, 0.3, 0.3, mat(0x3a3a40), 0.16, L, 0), box(0.06, 0.3, 0.3, mat(0x3a3a40), -0.16, L, 0));
    const spike = mesh(new THREE.ConeGeometry(0.06, 0.22, 5), m, 0, L + 0.24, 0); g.add(spike);
    if (w.glow) for (let i = 0; i < 3; i++) g.add(box(0.02, 0.2, 0.27, glow(w.glow ? 0x9fd0ff : 0xffffff), -0.08 + i * 0.08, L, 0));
  } else if (kind === "dagger") {
    const m = metal(w, 0xb8bcc4);
    g.add(mesh(shapeGeo([[-0.035, 0], [0.035, 0], [0.012, L * 0.8], [0, L], [-0.03, L * 0.75]], 0.01), m, 0, 0.1, 0));
    g.add(box(0.14, 0.03, 0.05, mat(0x4a3a2a), 0, 0.09, 0), cyl(0.022, 0.025, 0.16, gripM(), 0, 0.0, 0, 6), ball(0.03, mat(0x4a3a2a), 0, -0.09, 0, 6));
  } else if (kind === "wand") {
    const staff = w.model === "staff", len = staff ? 1.9 : 0.75, wood = mat(staff ? 0x5a3a22 : 0x6b4a2f);
    g.add(cyl(staff ? 0.035 : 0.022, staff ? 0.04 : 0.028, len, wood, 0, len / 2 - (staff ? 0.6 : 0.1), 0, 6));
    const top = len - (staff ? 0.6 : 0.1);
    const crystal = mesh(new THREE.OctahedronGeometry(staff ? 0.13 : 0.06), new THREE.MeshLambertMaterial({ color: w.color || 0x9fe9ff, emissive: w.color || 0x9fe9ff, emissiveIntensity: 0.6, flatShading: true }), 0, top + (staff ? 0.12 : 0.05), 0);
    g.add(crystal);
    if (staff) for (let i = 0; i < 3; i++) { const c = cyl(0.015, 0.02, 0.22, wood, Math.cos(i * 2.1) * 0.08, top + 0.06, Math.sin(i * 2.1) * 0.08, 5); c.rotation.z = Math.cos(i * 2.1) * 0.5; c.rotation.x = -Math.sin(i * 2.1) * 0.5; g.add(c); }
    g.userData.crystal = crystal;
  } else if (kind === "crossbow") {
    const wood = mat(w.color || 0x6b4a2f, w.glow ? { emissive: w.glow } : {}), big = w.model === "crossbow_2handed" ? 1.25 : 1;
    g.add(box(0.08, 0.08, 0.9 * big, wood, 0, 0, 0.35 * big));
    const limbG = new THREE.BoxGeometry(0.42 * big, 0.04, 0.05);
    const l = mesh(limbG, mat(0x4a3420), -0.2 * big, 0, 0.74 * big); l.rotation.y = 0.35; const r = mesh(limbG, mat(0x4a3420), 0.2 * big, 0, 0.74 * big); r.rotation.y = -0.35;
    g.add(l, r, box(0.82 * big, 0.008, 0.008, glow(0xdddddd), 0, 0.01, 0.62 * big), box(0.03, 0.03, 0.55, mat(0x3a2414), 0, 0.06, 0.55 * big), box(0.05, 0.1, 0.08, gripM(), 0, -0.09, 0.15));
  } else if (kind === "shield") {
    const rim = mat(0x6a6f78), wood = mat(w.color || 0x7a5534);
    const face = cyl(0.36, 0.36, 0.06, wood, 0, 0, 0, 12); face.rotation.x = Math.PI / 2;
    const ring = mesh(new THREE.TorusGeometry(0.36, 0.035, 5, 16), rim); const boss = ball(0.09, rim, 0, 0, 0.04, 8);
    g.add(face, ring, boss);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------------------------------------------------------------- humanoids
// presets: what each kind of figure is made of and wears
const PRESETS = {
  minion: { body: "bone" },
  warrior: { body: "bone", helmet: "iron", pauldrons: true, broad: 1.15 },
  rogue: { body: "bone", hood: 0x3a3f2a, quiver: true },
  mage: { body: "bone", hood: 0x3a2a5a, robe: 0x3a2a5a },
  knight: { body: "armor", helmet: "knight", cape: true, broad: 1.1 },
};
export function makeFigure(kind, { height = 1.9, tint, plume = 0xc23b2b, armor = 0x9aa3ad, hide = [] } = {}) {
  const P = PRESETS[kind] || PRESETS.minion, H = height / 1.9, broad = P.broad || 1;
  const t = (hex) => (tint ? new THREE.Color(hex).multiply(new THREE.Color(tint)).getHex() : hex);
  const bone = mat(t(0xe9e4d4)), boneDark = mat(t(0xb8b2a0)), steel = mat(t(armor)), steelDark = mat(t(0x5f666f)), cloth = mat(t(0x3a3f4a)), skin = mat(0xe0b48f);
  const root = new THREE.Group(), inner = group(), body = group(0, 0.95, 0);
  root.add(inner); inner.add(body);
  const isBone = P.body === "bone";
  // hips and legs
  body.add(isBone ? box(0.34 * broad, 0.14, 0.18, bone, 0, 0, 0) : box(0.42 * broad, 0.2, 0.26, steelDark, 0, 0, 0));
  const legs = [];
  for (const side of [-1, 1]) {
    const hip = group(side * 0.12 * broad, -0.05, 0), knee = group(0, -0.42, 0), foot = group(0, -0.42, 0);
    hip.add(isBone ? cyl(0.035, 0.03, 0.42, bone, 0, -0.21, 0, 5) : box(0.15, 0.42, 0.17, steel, 0, -0.21, 0));
    knee.add(isBone ? ball(0.045, boneDark, 0, 0, 0, 6) : box(0.17, 0.08, 0.19, steelDark, 0, 0, 0.02));
    knee.add(isBone ? cyl(0.03, 0.025, 0.42, bone, 0, -0.21, 0, 5) : box(0.14, 0.42, 0.16, steel, 0, -0.21, 0));
    foot.add(isBone ? box(0.08, 0.05, 0.18, bone, 0, -0.02, -0.04) : box(0.16, 0.08, 0.26, steelDark, 0, -0.03, -0.05));
    knee.add(foot); hip.add(knee); body.add(hip); legs.push({ hip, knee });
  }
  // spine, chest and head
  const spine = group(0, 0.07, 0); body.add(spine);
  if (isBone) {
    spine.add(cyl(0.03, 0.03, 0.5, boneDark, 0, 0.25, 0.05, 5));
    for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.15 - i * 0.012, 0.022, 4, 10, Math.PI * 1.4), bone); r.rotation.set(Math.PI / 2, 0, Math.PI * 0.8); r.position.set(0, 0.24 + i * 0.075, 0); r.scale.set(broad, 1, 0.85); r.castShadow = true; spine.add(r); }
    spine.add(box(0.32 * broad, 0.05, 0.12, bone, 0, 0.53, 0));
  } else {
    spine.add(box(0.46 * broad, 0.56, 0.3, steel, 0, 0.3, 0), box(0.36 * broad, 0.3, 0.06, mat(t(0xc8d0d8)), 0, 0.38, -0.16), box(0.48 * broad, 0.07, 0.32, mat(0x4a3420), 0, 0.04, 0));
  }
  if (P.robe) { const robe = mesh(new THREE.CylinderGeometry(0.2, 0.42, 0.9, 9, 1, true), mat(t(P.robe), { side: THREE.DoubleSide }), 0, 0.05, 0); spine.add(robe); }
  if (P.cape) { const cape = box(0.44 * broad, 0.85, 0.03, mat(plume), 0, 0.12, 0.17); cape.name = "cape"; spine.add(cape); }
  if (P.quiver) { const q = cyl(0.06, 0.06, 0.45, mat(0x5a3a22), 0.1, 0.35, 0.14, 6); q.rotation.z = 0.4; spine.add(q); for (let i = 0; i < 3; i++) spine.add(box(0.015, 0.12, 0.015, mat(0xdddddd), 0.04 + i * 0.03, 0.62, 0.14)); }
  const neck = group(0, 0.6, 0), head = group(0, 0.06, 0); spine.add(neck); neck.add(head);
  let eyeMat = null;
  if (isBone) {
    head.add(ball(0.15, bone, 0, 0.12, 0, 8), box(0.17, 0.08, 0.14, bone, 0, 0.0, -0.03));
    const sock = mat(0x1a1410); head.add(ball(0.04, sock, -0.055, 0.12, -0.12, 5), ball(0.04, sock, 0.055, 0.12, -0.12, 5));
    eyeMat = glow(tint ? 0x9fe9ff : 0xff4a3a); head.add(ball(0.018, eyeMat, -0.055, 0.12, -0.15, 4), ball(0.018, eyeMat, 0.055, 0.12, -0.15, 4));
    const jaw = box(0.13, 0.04, 0.1, boneDark, 0, -0.05, -0.05); jaw.name = "jaw"; head.add(jaw);
  } else head.add(ball(0.14, skin, 0, 0.1, 0, 8));
  if (P.helmet === "iron") { const hm = mesh(new THREE.SphereGeometry(0.17, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), steelDark, 0, 0.13, 0); head.add(hm, box(0.03, 0.12, 0.03, steelDark, 0, 0.05, -0.17)); }
  if (P.helmet === "knight") {
    head.add(cyl(0.17, 0.16, 0.3, steel, 0, 0.12, 0, 9), mesh(new THREE.SphereGeometry(0.17, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), steel, 0, 0.27, 0), box(0.24, 0.025, 0.02, glow(0x111111), 0, 0.14, -0.165));
    const plumeM = mesh(new THREE.ConeGeometry(0.05, 0.35, 5), mat(plume), 0, 0.5, 0.05); plumeM.rotation.x = 0.5; head.add(plumeM);
  }
  if (P.hood) { const hood = mesh(new THREE.ConeGeometry(0.21, 0.42, 8), mat(t(P.hood)), 0, 0.22, 0.03); head.add(hood); }
  // arms with a slot in each hand for weapons and shields
  const arms = [];
  for (const side of [-1, 1]) {
    const sh = group(side * 0.24 * broad, 0.52, 0), elbow = group(0, -0.32, 0), hand = group(0, -0.3, 0);
    if (P.pauldrons || !isBone) sh.add(ball(isBone ? 0.09 : 0.11, steelDark, 0, 0.02, 0, 6));
    sh.add(isBone ? cyl(0.028, 0.025, 0.32, bone, 0, -0.16, 0, 5) : box(0.12, 0.32, 0.13, steel, 0, -0.16, 0));
    elbow.add(isBone ? cyl(0.025, 0.022, 0.3, bone, 0, -0.15, 0, 5) : box(0.11, 0.3, 0.12, steel, 0, -0.15, 0));
    hand.add(isBone ? box(0.06, 0.08, 0.04, boneDark, 0, -0.03, 0) : box(0.11, 0.1, 0.12, steelDark, 0, -0.04, 0));
    const slot = group(0, -0.05, 0, side > 0 ? "handslot.r" : "handslot.l"); slot.rotation.x = -Math.PI / 2; hand.add(slot);
    elbow.add(hand); sh.add(elbow); spine.add(sh); arms.push({ sh, elbow, hand, slot });
  }
  if (kind === "knight") { const sh = buildWeapon({ kind: "shield", color: plume }); sh.name = "Round_Shield"; sh.visible = false; sh.position.set(-0.05, 0, 0.05); sh.rotation.y = Math.PI / 2; arms[0].slot.add(sh); }
  for (const n of hide) { const o = root.getObjectByName(n); if (o) o.visible = false; }
  root.scale.setScalar(H);
  const mats = []; root.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshLambertMaterial) { o.material = o.material.clone(); mats.push(o.material); } });
  const rig = { inner, body, spine, neck, head, legs, arms, jaw: root.getObjectByName("jaw"), cape: root.getObjectByName("cape") };
  root.userData = { mats, mat: mats[0], anim: animator(rig, height), model: root, rig };
  return root;
}

// ---------------------------------------------------------------- the animator: walking, running and one-off moves, all in code
// one-off moves: how long they take, and when the blow lands (as a fraction)
const ONCE = { attack: [0.75, 0.62], slash: [0.6, 0.55], heavy: [0.9, 0.6], shoot: [0.45, 0.2], cast: [0.8, 0.6], throw: [0.7, 0.6], hit: [0.35, 0], death: [1.0, 0], spawn: [1.1, 0], cheer: [1.2, 0], jump: [0.6, 0] };
const ease = (t) => t * t * (3 - 2 * t);
function animator(R, height) {
  let loopMove = "idle", loopSpeed = 1, t = Math.random() * 10, one = null, oneT = 0, oneDur = 1, hold = false;
  const set = (o, x = 0, y = 0, z = 0) => o.rotation.set(x, y, z);
  function pose(dt) {
    t += dt * loopSpeed;
    const [L, Rl] = R.legs, [AL, AR] = R.arms;
    // base: idle, walk or run
    let bob = 0, lean = 0;
    if (loopMove === "walk" || loopMove === "run") {
      const run = loopMove === "run", p = t * (run ? 11 : 7.5), a = run ? 0.95 : 0.6, s = Math.sin(p), c = Math.cos(p);
      set(L.hip, s * a); set(Rl.hip, -s * a);
      set(L.knee, -Math.max(0, -c) * a * 1.4); set(Rl.knee, -Math.max(0, c) * a * 1.4);
      set(AL.sh, -s * a * 0.8, 0, -0.08); set(AR.sh, s * a * 0.8, 0, 0.08); set(AL.elbow, 0.3 + (run ? 0.6 : 0)); set(AR.elbow, 0.3 + (run ? 0.6 : 0));
      bob = Math.abs(Math.sin(p)) * (run ? 0.07 : 0.04); lean = run ? -0.22 : -0.05;
      set(R.spine, lean, Math.sin(p) * 0.08, 0); set(R.neck, -lean * 0.6, -Math.sin(p) * 0.05, 0);
    } else if (loopMove === "aim") {
      set(L.hip, 0.1); set(Rl.hip, -0.15); set(L.knee, -0.15); set(Rl.knee, -0.1);
      set(AL.sh, 1.45, 0, 0.25); set(AR.sh, 1.4, 0, -0.1); set(AL.elbow, 0.1); set(AR.elbow, 0.25); set(R.spine, 0.02, 0.15, 0); set(R.neck, 0, -0.1, 0);
    } else {
      const b = Math.sin(t * 2.2);
      set(L.hip, 0.04); set(Rl.hip, -0.04); set(L.knee, -0.05); set(Rl.knee, -0.05);
      set(AL.sh, 0.08 + b * 0.04, 0, -0.12); set(AR.sh, 0.12 + b * 0.04, 0, 0.12); set(AL.elbow, 0.25); set(AR.elbow, 0.35);
      set(R.spine, b * 0.025, 0, 0); set(R.neck, 0, Math.sin(t * 0.7) * 0.25, 0); bob = b * 0.01;
    }
    R.body.position.y = 0.95 + bob; R.inner.rotation.set(0, 0, 0); R.inner.position.set(0, 0, 0);
    if (R.jaw) R.jaw.rotation.x = Math.max(0, Math.sin(t * 3)) * 0.15;
    if (R.cape) R.cape.rotation.x = 0.1 + Math.abs(lean) * 1.5 + Math.sin(t * 3) * 0.04;
    // one-off move on top
    if (!one) return;
    oneT += dt; const k = Math.min(1, oneT / oneDur), [, hitAt] = ONCE[one] || [1, 0.5];
    if (one === "attack" || one === "slash") {
      // wind up high to the side, then a big diagonal swing down across the body
      const w = k < hitAt ? ease(k / hitAt) : 1, s = k < hitAt ? 0 : ease(Math.min(1, (k - hitAt) / (1 - hitAt) * 2)), back = k > 0.85 ? (k - 0.85) / 0.15 : 0;
      set(AR.sh, 2.5 * w - 2.3 * s - 0.2 * back * 0, 0, -0.9 * w + 1.3 * s); set(AR.elbow, 0.9 * w - 0.7 * s);
      set(R.spine, -0.1 * s + 0.08 * w, 0.55 * w - 1.0 * s, 0); set(AL.sh, 0.4 * w, 0, -0.4 * w);
    } else if (one === "heavy") {
      // both hands far over the head, then slammed down
      const w = k < hitAt ? ease(k / hitAt) : 1, s = k < hitAt ? 0 : ease(Math.min(1, (k - hitAt) / 0.18));
      set(AR.sh, 2.9 * w - 2.0 * s, 0, 0.1); set(AL.sh, 2.9 * w - 2.0 * s, 0, -0.1); set(AR.elbow, 0.6 * w - 0.4 * s); set(AL.elbow, 0.6 * w - 0.4 * s);
      set(R.spine, 0.25 * w - 0.6 * s, 0, 0); set(L.hip, -0.3 * s); set(Rl.hip, 0.4 * s); set(Rl.knee, -0.5 * s);
    } else if (one === "shoot") {
      const r = k < hitAt ? 0 : Math.sin(Math.min(1, (k - hitAt) / 0.3) * Math.PI);
      set(AL.sh, 1.45, 0, 0.25); set(AR.sh, 1.4 - r * 0.3, 0, -0.1); set(R.spine, r * 0.15, 0.15, 0);
    } else if (one === "cast" || one === "throw") {
      const w = k < hitAt ? ease(k / hitAt) : 1, s = k < hitAt ? 0 : ease(Math.min(1, (k - hitAt) / 0.2));
      set(AR.sh, 2.9 * w - 1.6 * s, 0, -0.2 * w); set(AR.elbow, 1.2 * w - 1.2 * s); set(R.spine, 0.2 * w - 0.35 * s, 0.3 * w - 0.4 * s, 0);
      if (one === "cast") set(AL.sh, 1.2 * w, 0, -0.5 * w);
    } else if (one === "hit") {
      const f = Math.sin(k * Math.PI); set(R.spine, 0.45 * f, 0.15 * f, 0); set(R.neck, 0.3 * f, 0, 0); set(AL.sh, 0.7 * f, 0, -0.5 * f); set(AR.sh, 0.7 * f, 0, 0.5 * f);
    } else if (one === "death") {
      // knees give way and the body falls backwards
      const f = ease(k); R.inner.rotation.x = 1.45 * f; R.inner.position.y = -0.05 * f; R.inner.position.z = 0.15 * f;
      set(L.knee, -0.8 * f); set(Rl.knee, -0.4 * f); set(AL.sh, 2.2 * f, 0, -0.6 * f); set(AR.sh, 1.6 * f, 0, 0.8 * f); set(R.neck, 0.5 * f, 0.3, 0);
    } else if (one === "spawn") {
      // climbing out of the ground
      const f = ease(k); R.inner.position.y = -height * 0.95 * (1 - f); set(AL.sh, 2.6 * (1 - f), 0, -0.3); set(AR.sh, 2.6 * (1 - f), 0, 0.3); set(R.spine, -0.5 * (1 - f), 0, 0);
    } else if (one === "cheer") {
      const f = Math.sin(k * Math.PI); set(AL.sh, 2.8 * f, 0, -0.5 * f); set(AR.sh, 2.8 * f, 0, 0.5 * f); R.body.position.y += 0.15 * Math.abs(Math.sin(k * Math.PI * 2));
    } else if (one === "jump") {
      const f = Math.sin(k * Math.PI); set(L.hip, 0.8 * f); set(Rl.hip, 0.5 * f); set(L.knee, -1.2 * f); set(Rl.knee, -1.0 * f); set(AL.sh, 1.2 * f, 0, -0.6 * f); set(AR.sh, 1.2 * f, 0, 0.6 * f);
    }
    if (k >= 1 && !hold) one = null;
  }
  return {
    loop(move, speed = 1) { loopMove = move === "idle" || move === "walk" || move === "run" || move === "aim" ? move : "idle"; loopSpeed = speed; },
    // impactIn: seconds until the blow should land, so the swing matches the game's timing
    once(move, { speed = 1, hold: h = false, impactIn } = {}) {
      const [dur, hitAt] = ONCE[move] || ONCE.attack; one = ONCE[move] ? move : "attack"; oneT = 0; hold = h;
      oneDur = impactIn && hitAt ? Math.max(0.15, impactIn / hitAt) : dur / speed; return oneDur;
    },
    update(dt) { pose(dt); },
  };
}
