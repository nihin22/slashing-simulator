// The island: terrain height, water, trees, rocks, apples, villages with smiths, chests and tombstones.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CHESTS, chestDef } from "./powerups.js";
import { WORLDS } from "./worlds.js";

// ---------------------------------------------------------------- seeded random and value noise
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }
function noise2(seed) {
  const hash = (x, z) => { let h = (x * 374761393 + z * 668265263 + seed * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const sm = (t) => t * t * (3 - 2 * t);
  const n = (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), fx = sm(x - xi), fz = sm(z - zi); const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1); return (a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz) * 2 - 1; };
  return (x, z, oct = 4) => { let s = 0, amp = 1, f = 1, norm = 0; for (let i = 0; i < oct; i++) { s += n(x * f, z * f) * amp; norm += amp; amp *= 0.5; f *= 2.03; } return s / norm; };
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const ISLAND_R = 235, SIZE = 540;
// the kinds of grave: waking one brings three of the same kind
export const TOMB_TYPES = {
  guardian: { name: "Gravvogtere", desc: "Tunge riddere, der slår hårdt", color: 0xb06cff },
  ghost: { name: "Spøgelser", desc: "Hurtige og teleporterer om bag dig", color: 0x9fe8ff },
  bomber: { name: "Sprængskeletter", desc: "Løber hen til dig og eksploderer", color: 0xff6a2a },
  archer: { name: "Skeletbueskytter", desc: "Holder afstand og skyder med pile", color: 0x9be36a },
  bigslime: { name: "Kæmpeslim", desc: "Deler sig i mindre slim, når de dør", color: 0x5fcf5a },
  construct: { name: "Vogterkonstrukter", desc: "Sigter længe og skyder en laser: gem dig bag træer og sten", color: 0x5fe0ff },
};

export function createWorld(scene, seed, quality, { scatter = true, theme = WORLDS[0] } = {}) {
  const T = theme;
  const R = rng(seed), hills = noise2(seed), coast = noise2(seed + 7), detail = noise2(seed + 13);
  function rawHeight(x, z) {
    const d = Math.hypot(x, z) / ISLAND_R + coast(x * 0.012, z * 0.012, 3) * 0.12;
    const m = 1 - smooth(0.7, 1.0, d);
    const n = hills(x * 0.008, z * 0.008) * 0.5 + 0.5;
    const top = 2.5 + Math.pow(n, 1.7) * 30 + detail(x * 0.06, z * 0.06, 2) * 1.2;
    return -7 + (top + 7) * m;
  }
  // three villages on low, flat spots, spread over the island
  const villages = [];
  const spots = [[0, 0, 70], [0, 0, 190], [0, 0, 190]];
  for (const [, , spread] of spots) {
    let best = null, bestScore = Infinity;
    for (let t = 0; t < 160; t++) {
      const x = (R() - 0.5) * spread * 2, z = (R() - 0.5) * spread * 2; if (Math.hypot(x, z) > ISLAND_R * 0.75) continue;
      const h = rawHeight(x, z); if (h < 2.5) continue;
      let slope = 0; for (const [ox, oz] of [[8, 0], [-8, 0], [0, 8], [0, -8]]) slope += Math.abs(rawHeight(x + ox, z + oz) - h);
      const far = villages.reduce((m, v) => Math.min(m, Math.hypot(v.x - x, v.z - z)), 1e9);
      if (far < 130) continue;
      const score = Math.abs(h - 5) + slope * 0.8; if (score < bestScore) { bestScore = score; best = { x, z }; }
    }
    if (best) villages.push({ x: best.x, z: best.z, r: 17, y: Math.max(3, rawHeight(best.x, best.z)) });
  }
  const village = villages[0];
  function height(x, z) {
    let h = rawHeight(x, z);
    for (const v of villages) { const dv = Math.hypot(x - v.x, z - v.z); if (dv < 26) h += (v.y - h) * (1 - smooth(v.r - 2, 26, dv)); }
    return h;
  }

  // ---------------------------------------------------------------- terrain mesh with colours by height and slope
  const seg = quality === "low" ? 170 : 230;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, seg, seg); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = height(x, z); pos.setY(i, y);
    const slope = Math.abs(height(x + 1.5, z) - y) + Math.abs(height(x, z + 1.5) - y);
    const v = detail(x * 0.15, z * 0.15, 1) * 0.04;
    const [sr, sg, sb] = T.ground.sand, [gr, gg, gb] = T.ground.grass, [rr, rg, rb] = T.ground.rock;
    if (y < 1.1) c.setRGB(sr + v, sg + v, sb);
    else if (y > 22 || slope > 2.2) c.setRGB(rr + v, rg + v, rb + v);
    else c.setRGB(gr + v, gg + v * 2 - y * 0.004, gb + v);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  ground.receiveShadow = true; scene.add(ground);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshPhongMaterial({ color: T.water, transparent: true, opacity: 0.82, shininess: 80, specular: 0x88bbdd }));
  water.rotation.x = -Math.PI / 2; water.position.y = -0.1; scene.add(water);

  // ---------------------------------------------------------------- colliders: circles (trees, rocks) in a grid, boxes (stalls)
  const CELL = 8, grid = new Map(), boxes = [];
  const key = (x, z) => Math.floor(x / CELL) + "," + Math.floor(z / CELL);
  // a solid round thing; h is how tall it is, so arrows can fly over low rocks but not through trees
  function addCircle(x, z, r, h = 3) { const k = key(x, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push({ x, z, r, y0: height(x, z), h }); }
  // is this point inside a tree, rock, house or stall?
  function solidAt(x, y, z) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const list = grid.get(cx + i + "," + (cz + j)); if (!list) continue;
      for (const o of list) if (y < o.y0 + o.h && y > o.y0 - 0.5 && Math.hypot(x - o.x, z - o.z) < o.r + 0.1) return true;
    }
    for (const b of boxes) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y < (b.top ?? 99)) return true;
    return false;
  }
  // is there something solid on the straight line between two points?
  function lineBlocked(x0, y0, z0, x1, y1, z1) {
    const d = Math.hypot(x1 - x0, y1 - y0, z1 - z0), n = Math.ceil(d / 0.7);
    for (let i = 1; i < n; i++) { const t = i / n; if (solidAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t)) return true; }
    return false;
  }
  function collide(p, r) {
    const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const list = grid.get(cx + i + "," + (cz + j)); if (!list) continue;
      for (const o of list) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + r; if (d < m && d > 1e-4) { p.x = o.x + (dx / d) * m; p.z = o.z + (dz / d) * m; } }
    }
    for (const b of boxes) {
      const nx = Math.max(b.x0, Math.min(p.x, b.x1)), nz = Math.max(b.z0, Math.min(p.z, b.z1)), dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz);
      if (d < r) { if (d > 1e-4) { p.x = nx + (dx / d) * r; p.z = nz + (dz / d) * r; } else p.x = b.x1 + r; }
    }
    return p;
  }
  const onLand = (x, z, min = 1.2, max = 22) => { const h = height(x, z); return h > min && h < max; };
  const nearVillage = (x, z, pad = 0) => villages.some((v) => Math.hypot(x - v.x, z - v.z) < v.r + pad);
  function randomLand(min = 1.2, max = 22, avoidVillage = 6) {
    for (let t = 0; t < 300; t++) { const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * ISLAND_R * 0.95, x = Math.cos(a) * d, z = Math.sin(a) * d; if (onLand(x, z, min, max) && !nearVillage(x, z, avoidVillage)) return { x, z }; }
    return { x: village.x + 25, z: village.z };
  }

  // ---------------------------------------------------------------- trees and rocks (instanced)
  const nTrees = quality === "low" ? 1100 : 1700;
  let trunkG = new THREE.CylinderGeometry(0.22, 0.32, 2.2, 6); trunkG.translate(0, 1.1, 0);
  let leafG = mergeGeometries([new THREE.ConeGeometry(1.7, 3.2, 7).translate(0, 3.4, 0), new THREE.ConeGeometry(1.25, 2.4, 7).translate(0, 4.9, 0)]);
  let trunkColor = 0x6b4a2f;
  if (T.tree === "cactus") {
    // a cactus: a tall green body and two arms
    trunkG = new THREE.CylinderGeometry(0.45, 0.5, 4.2, 8); trunkG.translate(0, 2.1, 0); trunkColor = 0x3f8a3a;
    leafG = mergeGeometries([new THREE.CylinderGeometry(0.28, 0.3, 1.6, 7).translate(0.9, 2.8, 0), new THREE.CylinderGeometry(0.3, 0.3, 0.9, 7).rotateZ(Math.PI / 2).translate(0.5, 2.1, 0), new THREE.CylinderGeometry(0.26, 0.28, 1.3, 7).translate(-0.85, 2.3, 0), new THREE.CylinderGeometry(0.28, 0.28, 0.8, 7).rotateZ(Math.PI / 2).translate(-0.45, 1.7, 0)]);
  } else if (T.tree === "snow") {
    // a pine with snow on it
    leafG = mergeGeometries([new THREE.ConeGeometry(1.7, 3.2, 7).translate(0, 3.4, 0), new THREE.ConeGeometry(1.25, 2.4, 7).translate(0, 4.9, 0), new THREE.ConeGeometry(0.75, 1.2, 7).translate(0, 6.0, 0)]);
  }
  const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshLambertMaterial({ color: trunkColor, flatShading: true }), nTrees);
  const leaves = new THREE.InstancedMesh(leafG, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), nTrees);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const treeSpots = [];
  let placed = 0;
  for (let t = 0; t < nTrees * 6 && placed < nTrees; t++) {
    const x = (R() - 0.5) * ISLAND_R * 2, z = (R() - 0.5) * ISLAND_R * 2;
    if (!onLand(x, z, 1.6, 20) || nearVillage(x, z, 7)) continue;
    if (hills(x * 0.03 + 50, z * 0.03) < -0.15 && R() < 0.8) continue; // forests and clearings
    const sc = 0.8 + R() * 0.7; q.setFromAxisAngle(up, R() * 6.28); s3.set(sc, sc * (0.85 + R() * 0.4), sc); p3.set(x, height(x, z) - 0.15, z);
    m4.compose(p3, q, s3); trunks.setMatrixAt(placed, m4); leaves.setMatrixAt(placed, m4);
    const [lh, lhv, ls, ll] = T.leaf; leaves.setColorAt(placed, T.tree === "snow" && R() < 0.6 ? c.setRGB(0.88 + R() * 0.1, 0.92 + R() * 0.06, 0.98) : c.setHSL(lh + R() * lhv, ls + R() * 0.2, ll + R() * 0.1));
    addCircle(x, z, 0.45 * sc, 6 * sc); treeSpots.push([x, z]); placed++;
  }
  trunks.count = leaves.count = placed; trunks.castShadow = leaves.castShadow = true; scene.add(trunks, leaves);
  const nRocks = 420, rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x8a8781, flatShading: true }), nRocks);
  let rp = 0;
  for (let t = 0; t < nRocks * 5 && rp < nRocks; t++) {
    const x = (R() - 0.5) * ISLAND_R * 2, z = (R() - 0.5) * ISLAND_R * 2; if (!onLand(x, z, 0.4, 34) || nearVillage(x, z, 4)) continue;
    const sc = 0.4 + R() * R() * 2.2; q.setFromEuler(new THREE.Euler(R(), R() * 6, R())); s3.set(sc * (1 + R() * 0.5), sc * 0.7, sc); p3.set(x, height(x, z), z);
    m4.compose(p3, q, s3); rocks.setMatrixAt(rp, m4); if (sc > 0.9) addCircle(x, z, sc * 0.9, sc * 1.1); rp++;
  }
  rocks.count = rp; rocks.castShadow = true; scene.add(rocks);

  // ---------------------------------------------------------------- apples under the trees: walk over one to eat it
  const MAX_APPLES = 420, appleG = new THREE.SphereGeometry(0.2, 8, 6);
  const apples = new THREE.InstancedMesh(appleG, new THREE.MeshLambertMaterial({ color: 0xd8302a, emissive: 0x220000 }), MAX_APPLES);
  apples.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const appleList = [], hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  function placeApple(i) {
    for (let t = 0; t < 20; t++) {
      const [tx, tz] = treeSpots[Math.floor(Math.random() * treeSpots.length)] || [village.x + 5, village.z + 5];
      const a = Math.random() * 6.28, d = 1 + Math.random() * 1.6, x = tx + Math.cos(a) * d, z = tz + Math.sin(a) * d;
      if (!onLand(x, z, 0.8, 24)) continue;
      const y = height(x, z) + 0.18; appleList[i] = { x, z, y, taken: false };
      m4.makeTranslation(x, y, z); apples.setMatrixAt(i, m4); apples.instanceMatrix.needsUpdate = true; return;
    }
  }
  function spawnApples(n) { let k = 0; for (let i = 0; i < MAX_APPLES && k < n; i++) if (!appleList[i] || appleList[i].taken) { placeApple(i); k++; } }
  function takeApple(i) { appleList[i].taken = true; apples.setMatrixAt(i, hidden); apples.instanceMatrix.needsUpdate = true; }
  for (let i = 0; i < MAX_APPLES; i++) { appleList[i] = { taken: true }; apples.setMatrixAt(i, hidden); }
  scene.add(apples);

  // ---------------------------------------------------------------- villages: houses around a square, a smith's stall, a well, lanterns
  const wallM = new THREE.MeshLambertMaterial({ color: 0xe8dcc0, flatShading: true }), roofM = new THREE.MeshLambertMaterial({ color: 0xa8432f, flatShading: true }), woodM = new THREE.MeshLambertMaterial({ color: 0x7a5534, flatShading: true });
  const smiths = [], lanterns = [], villageLights = [], statues = [];
  for (const v of villages) {
    const vg = new THREE.Group(); scene.add(vg);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.6, d = 11.5, x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d, w = 4.2, l = 5;
      const h = new THREE.Group(); h.position.set(x, v.y, z); h.rotation.y = -a + Math.PI / 2;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 2.8, l), wallM); wall.position.y = 1.4; wall.castShadow = wall.receiveShadow = true;
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 3.4, 2, 4, 1), roofM); roof.position.y = 3.8; roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 1.25); roof.castShadow = true;
      const door = new THREE.Mesh(new THREE.BoxGeometry(1, 1.8, 0.1), woodM); door.position.set(0, 0.9, l / 2 + 0.03);
      h.add(wall, roof, door); vg.add(h); addCircle(x, z, (Math.hypot(w, l) / 2) * 0.95, 4.8);
    }
    const smith = { x: v.x, z: v.z - 3.5 }; smiths.push(smith);
    const stall = new THREE.Group(); stall.position.set(smith.x, v.y, smith.z);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1, 1), woodM); counter.position.y = 0.5; counter.castShadow = true;
    const awning = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 2.2), new THREE.MeshLambertMaterial({ color: 0x2f6aa8 })); awning.position.set(0, 2.7, -0.4); awning.rotation.x = -0.18;
    const postG = new THREE.CylinderGeometry(0.08, 0.08, 2.7, 5);
    for (const sx of [-1.7, 1.7]) { const p = new THREE.Mesh(postG, woodM); p.position.set(sx, 1.35, 0.4); stall.add(p); }
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.35), new THREE.MeshLambertMaterial({ color: 0x333338 })); anvil.position.set(0.8, 1.2, 0);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 1.4, 7), new THREE.MeshLambertMaterial({ color: 0x5b3a22, flatShading: true })); body.position.set(0, 1.0, -1.0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.33, 8, 6), new THREE.MeshLambertMaterial({ color: 0xe0b48f, flatShading: true })); head.position.set(0, 2.0, -1.0);
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.5, 6), new THREE.MeshLambertMaterial({ color: 0x8a5a2b })); beard.position.set(0, 1.7, -0.75); beard.rotation.x = Math.PI;
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 10), new THREE.MeshLambertMaterial({ color: 0x8a8f99 })); shield.rotation.x = Math.PI / 2; shield.position.set(1.3, 1.7, -0.4);
    for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.03), new THREE.MeshLambertMaterial({ color: [0xb8b8c0, 0x8fd3ff, 0xffc94a][i], emissive: [0, 0x113344, 0x332200][i] })); s.position.set(-1.1 + i * 0.35, 1.6, -0.35); s.rotation.z = 0.15; stall.add(s); }
    stall.add(counter, awning, anvil, body, head, beard, shield); vg.add(stall);
    boxes.push({ x0: smith.x - 1.7, x1: smith.x + 1.7, z0: smith.z - 1.6, z1: smith.z + 0.55, top: v.y + 2.8 });
    const well = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.1, 0.9, 10), new THREE.MeshLambertMaterial({ color: 0x9c9890, flatShading: true })); well.position.set(v.x + 3.5, v.y + 0.45, v.z + 3); well.castShadow = true; vg.add(well); addCircle(well.position.x, well.position.z, 1.1);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.2, x = v.x + Math.cos(a) * 7, z = v.z + Math.sin(a) * 7;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.6, 5), woodM); pole.position.set(x, v.y + 1.3, z);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.4, 0.35), new THREE.MeshBasicMaterial({ color: 0xffd27a })); lamp.position.set(x, v.y + 2.75, z);
      vg.add(pole, lamp); lanterns.push(lamp);
    }
    // a statue where fallen team mates can be brought back for coins
    {
      const sx = v.x - 3.5, sz = v.z + 3.2, stone = new THREE.MeshLambertMaterial({ color: 0xcfcac0, flatShading: true });
      const st = new THREE.Group(); st.position.set(sx, v.y, sz);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.6, 1.4), stone); plinth.position.y = 0.3;
      const fig = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 1.6, 7), stone); fig.position.y = 1.4;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), stone); head.position.y = 2.45;
      const wingG = new THREE.BoxGeometry(0.1, 1.1, 0.7);
      const wl = new THREE.Mesh(wingG, stone); wl.position.set(-0.35, 1.7, 0.25); wl.rotation.z = 0.5; const wr = new THREE.Mesh(wingG, stone); wr.position.set(0.35, 1.7, 0.25); wr.rotation.z = -0.5;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 6, 16), new THREE.MeshBasicMaterial({ color: 0xffe9a0 })); halo.position.y = 2.85; halo.rotation.x = Math.PI / 2;
      st.add(plinth, fig, head, wl, wr, halo); st.traverse((o) => { if (o.isMesh) o.castShadow = true; }); vg.add(st);
      addCircle(sx, sz, 0.8, 3); statues.push({ x: sx, z: sz, v });
    }
    const light = new THREE.PointLight(0xffc070, 0, 30, 1.6); light.position.set(v.x, v.y + 4, v.z); scene.add(light); villageLights.push(light);
  }

  // ---------------------------------------------------------------- the lighthouse on the coast: put the three boss hearts in it to call the last boss
  let lh = null, lhScore = Infinity;
  for (let t = 0; t < 400; t++) {
    const a = R() * Math.PI * 2, d = ISLAND_R * (0.55 + R() * 0.4), x = Math.cos(a) * d, z = Math.sin(a) * d, h = height(x, z);
    if (h < 2 || h > 9 || nearVillage(x, z, 40)) continue;
    let slope = 0; for (const [ox, oz] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) slope += Math.abs(height(x + ox, z + oz) - h);
    const sea = height(x * 1.12, z * 1.12) < 0 ? 0 : 6; // right by the sea
    const score = slope + sea + Math.abs(h - 4) * 0.3; if (score < lhScore) { lhScore = score; lh = { x, z }; }
  }
  if (!lh) lh = { x: village.x + 60, z: village.z };
  const lighthouse = { x: lh.x, z: lh.z, y: height(lh.x, lh.z), sockets: [] };
  {
    const g = new THREE.Group(); g.position.set(lighthouse.x, lighthouse.y, lighthouse.z); scene.add(g);
    const white = new THREE.MeshLambertMaterial({ color: 0xf2efe6, flatShading: true }), red = new THREE.MeshLambertMaterial({ color: 0xc23b2b, flatShading: true }), dark = new THREE.MeshLambertMaterial({ color: 0x3a3f47, flatShading: true });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 1.2, 10), dark); base.position.y = 0.6; base.receiveShadow = base.castShadow = true; g.add(base);
    for (let i = 0; i < 6; i++) { const seg = new THREE.Mesh(new THREE.CylinderGeometry(2.0 - i * 0.18, 2.18 - i * 0.18, 2.4, 10), i % 2 ? red : white); seg.position.y = 1.2 + 1.2 + i * 2.4; seg.castShadow = true; g.add(seg); }
    const top = 1.2 + 6 * 2.4;
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.3, 10), dark); deck.position.y = top + 0.15; g.add(deck);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), new THREE.MeshBasicMaterial({ color: 0x555555 })); lamp.position.y = top + 1.1; g.add(lamp);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.4, 10), red); roof.position.y = top + 2.4; g.add(roof);
    // three sockets on the plinth by the door, one per heart
    const sockG = new THREE.CylinderGeometry(0.35, 0.45, 1.1, 8);
    for (let i = 0; i < 3; i++) {
      const a = -0.5 + i * 0.5, x = Math.sin(a) * 4.2, z = Math.cos(a) * 4.2;
      const pillar = new THREE.Mesh(sockG, dark); pillar.position.set(x, 0.55, z); pillar.castShadow = true; g.add(pillar);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), new THREE.MeshBasicMaterial({ color: 0x222222 })); gem.position.set(x, 1.45, z); gem.visible = false; g.add(gem);
      lighthouse.sockets.push(gem);
    }
    lighthouse.lamp = lamp; lighthouse.door = { x: lighthouse.x + Math.sin(0) * 4.2, z: lighthouse.z + 4.2 };
    lighthouse.beam = new THREE.PointLight(0xfff2a0, 0, 120, 1.2); lighthouse.beam.position.set(lighthouse.x, lighthouse.y + top + 1.1, lighthouse.z); scene.add(lighthouse.beam);
    // clear trees and rocks off the spot
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    treeSpots.forEach(([x, z], i) => { if (Math.hypot(x - lighthouse.x, z - lighthouse.z) < 9) { trunks.setMatrixAt(i, zero); leaves.setMatrixAt(i, zero); } });
    for (const [k, list] of grid) grid.set(k, list.filter((o) => Math.hypot(o.x - lighthouse.x, o.z - lighthouse.z) > 9));
    addCircle(lighthouse.x, lighthouse.z, 3.4, 20);
  }

  // ---------------------------------------------------------------- chests (four price levels plus the free golden reward) and tombstones
  const chestG = { base: new THREE.BoxGeometry(1.1, 0.6, 0.75), lid: new THREE.BoxGeometry(1.14, 0.25, 0.79), band: new THREE.BoxGeometry(1.16, 0.08, 0.81), lock: new THREE.BoxGeometry(0.18, 0.22, 0.05) };
  const lockM = new THREE.MeshLambertMaterial({ color: 0xf2c440, emissive: 0x332200 }), chestMats = new Map();
  const mat = (hex, glow) => { const k = hex + ":" + glow; if (!chestMats.has(k)) chestMats.set(k, new THREE.MeshLambertMaterial({ color: hex, emissive: glow || 0, flatShading: true })); return chestMats.get(k); };
  const chests = [], tombs = [];
  let nextId = 1;
  function addChest(x, z, tier, id) {
    const def = chestDef(tier), g = new THREE.Group(), y = height(x, z), shiny = tier === 3 || tier === "reward";
    const body = mat(def.color, shiny ? 0x3a2800 : 0), band = mat(def.band, 0);
    const base = new THREE.Mesh(chestG.base, body); base.position.y = 0.3; base.castShadow = true;
    const lid = new THREE.Group(); lid.position.set(0, 0.6, -0.38);
    const lidM = new THREE.Mesh(chestG.lid, body); lidM.position.set(0, 0.12, 0.38); lid.add(lidM);
    const bandM = new THREE.Mesh(chestG.band, band); bandM.position.y = 0.45;
    const lock = new THREE.Mesh(chestG.lock, lockM); lock.position.set(0, 0.55, 0.4);
    g.add(base, lid, bandM, lock); g.scale.setScalar(def.size); g.position.set(x, y, z); g.rotation.y = ((x * 7.13 + z * 3.7) % 6.28); scene.add(g);
    const ch = { id: id || nextId++, x, z, tier, golden: tier === "reward", mesh: g, lid, open: false, t: 0 };
    nextId = Math.max(nextId, ch.id + 1); chests.push(ch); return ch;
  }
  const stoneM = new THREE.MeshLambertMaterial({ color: 0x6d6a75, flatShading: true }), moundM = new THREE.MeshLambertMaterial({ color: 0x4f3d2a, flatShading: true });
  function addTomb(x, z, type, id) {
    const g = new THREE.Group(), y = height(x, z);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.9, 0.4), stoneM); slab.position.y = 0.95; slab.castShadow = true;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.4, 10, 1, false, 0, Math.PI), stoneM); top.rotation.set(Math.PI / 2, 0, Math.PI / 2); top.position.y = 1.9;
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.05), new THREE.MeshBasicMaterial({ color: TOMB_TYPES[type].color })); rune.position.set(0, 1.2, 0.21); rune.rotation.z = Math.PI / 4;
    const mound = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 2.2), moundM); mound.position.set(0, 0.1, 1.3);
    g.add(slab, top, rune, mound); g.position.set(x, y, z); g.rotation.y = ((x * 5.1 + z * 2.3) % 6.28); scene.add(g);
    addCircle(x, z, 0.8, 2.2);
    const t = { id: id || nextId++, x, z, type, mesh: g, rune, used: false, alive: 0 };
    nextId = Math.max(nextId, t.id + 1); tombs.push(t); return t;
  }
  const tierRoll = () => { const r = Math.random(); return r < 0.5 ? 0 : r < 0.78 ? 1 : r < 0.93 ? 2 : 3; };
  const typeKeys = Object.keys(TOMB_TYPES);
  // new chests and graves; returns what was added so the host can tell the other players
  function scatterNew(nChests, nTombs) {
    const added = { chests: [], tombs: [] };
    for (let i = 0; i < nChests; i++) { const p = randomLand(0.8, 26, 4), c = addChest(p.x, p.z, tierRoll()); c.mimic = Math.random() < 0.06; added.chests.push(c); }
    for (let i = 0; i < nTombs; i++) { const p = randomLand(1.5, 22, 22); added.tombs.push(addTomb(p.x, p.z, typeKeys[Math.floor(Math.random() * typeKeys.length)])); }
    return added;
  }
  if (scatter) scatterNew(130, 20);

  // ---------------------------------------------------------------- minimap background, drawn once
  const mapCanvas = document.createElement("canvas"); mapCanvas.width = mapCanvas.height = 256;
  const mg = mapCanvas.getContext("2d"), img = mg.createImageData(256, 256);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const x = (i / 256 - 0.5) * SIZE, z = (j / 256 - 0.5) * SIZE, h = height(x, z), o = (j * 256 + i) * 4;
    const rgb = Math.hypot(x - lighthouse.x, z - lighthouse.z) < 3.5 ? [255, 255, 255] : h < -0.1 ? [47, 110, 160] : h < 1.1 ? T.ground.sand.map((v) => v * 255) : h > 22 ? T.ground.rock.map((v) => v * 255) : T.ground.grass.map((v) => v * 230 - h);
    img.data.set([...rgb, 255], o);
  }
  mg.putImageData(img, 0, 0);

  return { seed, theme: T, lighthouse, height, collide, solidAt, lineBlocked, addChest, addTomb, scatterNew, spawnApples, takeApple, appleList, randomLand, onLand, nearVillage, village, villages, smiths, statues, chests, tombs, lanterns, villageLights, water, mapCanvas, CHESTS };
}
