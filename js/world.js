// The island: terrain height, water, trees, rocks, the village, chests and tombstones.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// ---------------------------------------------------------------- seeded random and value noise
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }
function noise2(seed) {
  const hash = (x, z) => { let h = (x * 374761393 + z * 668265263 + seed * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const sm = (t) => t * t * (3 - 2 * t);
  const n = (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), fx = sm(x - xi), fz = sm(z - zi); const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1); return (a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz) * 2 - 1; };
  return (x, z, oct = 4) => { let s = 0, amp = 1, f = 1, norm = 0; for (let i = 0; i < oct; i++) { s += n(x * f, z * f) * amp; norm += amp; amp *= 0.5; f *= 2.03; } return s / norm; };
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const ISLAND_R = 118, SIZE = 280;

export function createWorld(scene, seed, quality) {
  const R = rng(seed), hills = noise2(seed), coast = noise2(seed + 7), detail = noise2(seed + 13);
  const village = { x: 0, z: 0, r: 17, y: 0 };
  function rawHeight(x, z) {
    const d = Math.hypot(x, z) / ISLAND_R + coast(x * 0.02, z * 0.02, 3) * 0.13;
    const m = 1 - smooth(0.62, 1.0, d);
    const n = hills(x * 0.011, z * 0.011) * 0.5 + 0.5;
    const top = 2.5 + Math.pow(n, 1.7) * 26 + detail(x * 0.06, z * 0.06, 2) * 1.2;
    return -7 + (top + 7) * m;
  }
  // the village sits on a low, flat spot not too far from the middle
  let bestScore = Infinity;
  for (let t = 0; t < 120; t++) {
    const x = (R() - 0.5) * 90, z = (R() - 0.5) * 90, h = rawHeight(x, z);
    let slope = 0; for (const [ox, oz] of [[8, 0], [-8, 0], [0, 8], [0, -8]]) slope += Math.abs(rawHeight(x + ox, z + oz) - h);
    const score = Math.abs(h - 5) + slope * 0.8; if (score < bestScore) { bestScore = score; village.x = x; village.z = z; }
  }
  village.y = Math.max(3, rawHeight(village.x, village.z));
  function height(x, z) {
    const h = rawHeight(x, z), dv = Math.hypot(x - village.x, z - village.z);
    if (dv > 26) return h;
    return h + (village.y - h) * (1 - smooth(village.r - 2, 26, dv));
  }

  // ---------------------------------------------------------------- terrain mesh with colours by height and slope
  const seg = quality === "low" ? 110 : 150;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, seg, seg); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = height(x, z); pos.setY(i, y);
    const slope = Math.abs(height(x + 1, z) - y) + Math.abs(height(x, z + 1) - y);
    const v = detail(x * 0.15, z * 0.15, 1) * 0.04;
    if (y < 1.1) c.setRGB(0.86 + v, 0.79 + v, 0.55);                          // sand
    else if (y > 19 || slope > 1.6) c.setRGB(0.47 + v, 0.46 + v, 0.44 + v);  // rock
    else c.setRGB(0.36 + v, 0.6 + v * 2 - y * 0.004, 0.27);                   // grass
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  ground.receiveShadow = true; scene.add(ground);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshPhongMaterial({ color: 0x2f7fb5, transparent: true, opacity: 0.82, shininess: 80, specular: 0x88bbdd }));
  water.rotation.x = -Math.PI / 2; water.position.y = -0.1; scene.add(water);

  // ---------------------------------------------------------------- colliders: circles (trees, rocks) in a grid, boxes (houses)
  const CELL = 8, grid = new Map(), boxes = [];
  const key = (x, z) => Math.floor(x / CELL) + "," + Math.floor(z / CELL);
  function addCircle(x, z, r) { const k = key(x, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push({ x, z, r }); }
  // push a circle (x, z, r) out of everything solid; returns the corrected position
  function collide(p, r) {
    const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const list = grid.get(cx + i + "," + (cz + j)); if (!list) continue;
      for (const o of list) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + r; if (d < m && d > 1e-4) { p.x = o.x + (dx / d) * m; p.z = o.z + (dz / d) * m; } }
    }
    for (const b of boxes) {
      const nx = Math.max(b.x0, Math.min(p.x, b.x1)), nz = Math.max(b.z0, Math.min(p.z, b.z1)), dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz);
      if (d < r) { if (d > 1e-4) { p.x = nx + (dx / d) * r; p.z = nz + (dz / d) * r; } else { p.x = b.x1 + r; } }
    }
    return p;
  }

  const onLand = (x, z, min = 1.2, max = 18) => { const h = height(x, z); return h > min && h < max; };
  const nearVillage = (x, z, pad = 0) => Math.hypot(x - village.x, z - village.z) < village.r + pad;
  function randomLand(min = 1.2, max = 18, avoidVillage = 6) {
    for (let t = 0; t < 200; t++) { const a = R() * Math.PI * 2, d = Math.sqrt(R()) * ISLAND_R * 0.95, x = Math.cos(a) * d, z = Math.sin(a) * d; if (onLand(x, z, min, max) && !nearVillage(x, z, avoidVillage)) return { x, z }; }
    return { x: village.x + 25, z: village.z };
  }

  // ---------------------------------------------------------------- trees and rocks (instanced)
  const nTrees = quality === "low" ? 320 : 480, trunkG = new THREE.CylinderGeometry(0.22, 0.32, 2.2, 6); trunkG.translate(0, 1.1, 0);
  const leafG = mergeGeometries([new THREE.ConeGeometry(1.7, 3.2, 7).translate(0, 3.4, 0), new THREE.ConeGeometry(1.25, 2.4, 7).translate(0, 4.9, 0)]);
  const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshLambertMaterial({ color: 0x6b4a2f, flatShading: true }), nTrees);
  const leaves = new THREE.InstancedMesh(leafG, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), nTrees);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let placed = 0;
  for (let t = 0; t < nTrees * 6 && placed < nTrees; t++) {
    const x = (R() - 0.5) * ISLAND_R * 2, z = (R() - 0.5) * ISLAND_R * 2;
    if (!onLand(x, z, 1.6, 17) || nearVillage(x, z, 7)) continue;
    if (hills(x * 0.03 + 50, z * 0.03) < -0.15 && R() < 0.8) continue; // forests and clearings
    const sc = 0.8 + R() * 0.7; q.setFromAxisAngle(up, R() * 6.28); s3.set(sc, sc * (0.85 + R() * 0.4), sc); p3.set(x, height(x, z) - 0.15, z);
    m4.compose(p3, q, s3); trunks.setMatrixAt(placed, m4); leaves.setMatrixAt(placed, m4);
    leaves.setColorAt(placed, c.setHSL(0.27 + R() * 0.08, 0.5 + R() * 0.2, 0.26 + R() * 0.1));
    addCircle(x, z, 0.45 * sc); placed++;
  }
  trunks.count = leaves.count = placed; trunks.castShadow = leaves.castShadow = true; scene.add(trunks, leaves);
  const nRocks = 140, rockG = new THREE.DodecahedronGeometry(1, 0), rocks = new THREE.InstancedMesh(rockG, new THREE.MeshLambertMaterial({ color: 0x8a8781, flatShading: true }), nRocks);
  let rp = 0;
  for (let t = 0; t < nRocks * 5 && rp < nRocks; t++) {
    const x = (R() - 0.5) * ISLAND_R * 2, z = (R() - 0.5) * ISLAND_R * 2; if (!onLand(x, z, 0.4, 30) || nearVillage(x, z, 4)) continue;
    const sc = 0.4 + R() * R() * 2.2; q.setFromEuler(new THREE.Euler(R(), R() * 6, R())); s3.set(sc * (1 + R() * 0.5), sc * 0.7, sc); p3.set(x, height(x, z), z);
    m4.compose(p3, q, s3); rocks.setMatrixAt(rp, m4); if (sc > 0.9) addCircle(x, z, sc * 0.9); rp++;
  }
  rocks.count = rp; rocks.castShadow = true; scene.add(rocks);

  // ---------------------------------------------------------------- the village: houses around a square, the smith's stall
  const vg = new THREE.Group(); scene.add(vg);
  const wallM = new THREE.MeshLambertMaterial({ color: 0xe8dcc0, flatShading: true }), roofM = new THREE.MeshLambertMaterial({ color: 0xa8432f, flatShading: true }), woodM = new THREE.MeshLambertMaterial({ color: 0x7a5534, flatShading: true });
  const houses = 5;
  for (let i = 0; i < houses; i++) {
    const a = (i / houses) * Math.PI * 2 + 0.6, d = 11.5, x = village.x + Math.cos(a) * d, z = village.z + Math.sin(a) * d, w = 4.2, l = 5;
    const h = new THREE.Group(); h.position.set(x, village.y, z); h.rotation.y = -a + Math.PI / 2;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 2.8, l), wallM); wall.position.y = 1.4; wall.castShadow = wall.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 3.4, 2, 4, 1), roofM); roof.position.y = 3.8; roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 1.25); roof.castShadow = true;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1, 1.8, 0.1), woodM); door.position.set(0, 0.9, l / 2 + 0.03);
    h.add(wall, roof, door); vg.add(h);
    const rr = Math.hypot(w, l) / 2 * 0.95; addCircle(x, z, rr);
  }
  // the smith: a stall with an anvil and a figure behind it
  const smith = { x: village.x, z: village.z - 3.5 };
  const stall = new THREE.Group(); stall.position.set(smith.x, village.y, smith.z);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1, 1), woodM); counter.position.y = 0.5; counter.castShadow = true;
  const awning = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 2.2), new THREE.MeshLambertMaterial({ color: 0x2f6aa8 })); awning.position.set(0, 2.7, -0.4); awning.rotation.x = -0.18;
  const postG = new THREE.CylinderGeometry(0.08, 0.08, 2.7, 5);
  for (const sx of [-1.7, 1.7]) { const p = new THREE.Mesh(postG, woodM); p.position.set(sx, 1.35, 0.4); stall.add(p); }
  const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.35), new THREE.MeshLambertMaterial({ color: 0x333338 })); anvil.position.set(0.8, 1.2, 0);
  const smithBody = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 1.4, 7), new THREE.MeshLambertMaterial({ color: 0x5b3a22, flatShading: true })); smithBody.position.set(0, 1.0, -1.0);
  const smithHead = new THREE.Mesh(new THREE.SphereGeometry(0.33, 8, 6), new THREE.MeshLambertMaterial({ color: 0xe0b48f, flatShading: true })); smithHead.position.set(0, 2.0, -1.0);
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.5, 6), new THREE.MeshLambertMaterial({ color: 0x8a5a2b })); beard.position.set(0, 1.7, -0.75); beard.rotation.x = Math.PI;
  const swords = new THREE.Group();
  for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.03), new THREE.MeshLambertMaterial({ color: [0xb8b8c0, 0x8fd3ff, 0xffc94a][i], emissive: [0, 0x113344, 0x332200][i] })); s.position.set(-1.1 + i * 0.35, 1.6, -0.35); s.rotation.z = 0.15; swords.add(s); }
  stall.add(counter, awning, anvil, smithBody, smithHead, beard, swords); vg.add(stall);
  boxes.push({ x0: smith.x - 1.7, x1: smith.x + 1.7, z0: smith.z - 1.6, z1: smith.z + 0.55 });
  // a well in the middle and a few lanterns
  const well = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.1, 0.9, 10), new THREE.MeshLambertMaterial({ color: 0x9c9890, flatShading: true })); well.position.set(village.x + 3.5, village.y + 0.45, village.z + 3); well.castShadow = true; vg.add(well); addCircle(well.position.x, well.position.z, 1.1);
  const lanterns = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.2, x = village.x + Math.cos(a) * 7, z = village.z + Math.sin(a) * 7;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.6, 5), woodM); pole.position.set(x, village.y + 1.3, z);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.4, 0.35), new THREE.MeshBasicMaterial({ color: 0xffd27a })); lamp.position.set(x, village.y + 2.75, z);
    vg.add(pole, lamp); lanterns.push(lamp);
  }
  const villageLight = new THREE.PointLight(0xffc070, 0, 30, 1.6); villageLight.position.set(village.x, village.y + 4, village.z); scene.add(villageLight);

  // ---------------------------------------------------------------- chests and tombstones
  const chestG = { base: new THREE.BoxGeometry(1.1, 0.6, 0.75), lid: new THREE.BoxGeometry(1.14, 0.25, 0.79), band: new THREE.BoxGeometry(1.16, 0.08, 0.81), lock: new THREE.BoxGeometry(0.18, 0.22, 0.05) };
  const chestM = { wood: new THREE.MeshLambertMaterial({ color: 0x8b5a2b, flatShading: true }), gold: new THREE.MeshLambertMaterial({ color: 0xf2c440, emissive: 0x332200, flatShading: true }), metal: new THREE.MeshLambertMaterial({ color: 0x55585e }) };
  const chests = [];
  function addChest(x, z, golden = false) {
    const g = new THREE.Group(), y = height(x, z);
    const base = new THREE.Mesh(chestG.base, golden ? chestM.gold : chestM.wood); base.position.y = 0.3; base.castShadow = true;
    const lid = new THREE.Group(); lid.position.set(0, 0.6, -0.38);
    const lidM = new THREE.Mesh(chestG.lid, golden ? chestM.gold : chestM.wood); lidM.position.set(0, 0.12, 0.38); lid.add(lidM);
    const band = new THREE.Mesh(chestG.band, golden ? chestM.wood : chestM.metal); band.position.y = 0.45;
    const lock = new THREE.Mesh(chestG.lock, chestM.gold); lock.position.set(0, 0.55, 0.4);
    g.add(base, lid, band, lock); g.position.set(x, y, z); g.rotation.y = R() * 6.28; scene.add(g);
    const ch = { x, z, mesh: g, lid, golden, open: false, t: 0 }; chests.push(ch); return ch;
  }
  const stoneM = new THREE.MeshLambertMaterial({ color: 0x6d6a75, flatShading: true }), runeM = new THREE.MeshBasicMaterial({ color: 0xb06cff });
  const tombs = [];
  function addTomb(x, z) {
    const g = new THREE.Group(), y = height(x, z);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.9, 0.4), stoneM); slab.position.y = 0.95; slab.castShadow = true;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.4, 10, 1, false, 0, Math.PI), stoneM); top.rotation.set(Math.PI / 2, 0, Math.PI / 2); top.position.y = 1.9;
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.05), runeM); rune.position.set(0, 1.2, 0.21); rune.rotation.z = Math.PI / 4;
    const mound = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 2.2), new THREE.MeshLambertMaterial({ color: 0x4f3d2a, flatShading: true })); mound.position.set(0, 0.1, 1.3);
    g.add(slab, top, rune, mound); g.position.set(x, y, z); g.rotation.y = R() * 6.28; scene.add(g);
    addCircle(x, z, 0.8);
    const t = { x, z, mesh: g, rune, used: false }; tombs.push(t); return t;
  }
  function scatter(nChests, nTombs) {
    for (let i = 0; i < nChests; i++) { const p = randomLand(0.8, 22, 4); addChest(p.x, p.z); }
    for (let i = 0; i < nTombs; i++) { const p = randomLand(1.5, 18, 20); addTomb(p.x, p.z); }
  }
  scatter(42, 7);

  // ---------------------------------------------------------------- minimap background, drawn once
  const mapCanvas = document.createElement("canvas"); mapCanvas.width = mapCanvas.height = 200;
  const mg = mapCanvas.getContext("2d"), img = mg.createImageData(200, 200);
  for (let j = 0; j < 200; j++) for (let i = 0; i < 200; i++) {
    const x = (i / 200 - 0.5) * SIZE, z = (j / 200 - 0.5) * SIZE, h = height(x, z), o = (j * 200 + i) * 4;
    const rgb = h < -0.1 ? [47, 110, 160] : h < 1.1 ? [219, 201, 140] : h > 19 ? [130, 128, 124] : [80 - h, 150 - h * 2, 70];
    img.data.set([...rgb, 255], o);
  }
  mg.putImageData(img, 0, 0);

  return { seed, height, collide, addChest, addTomb, scatter, randomLand, onLand, village, smith, chests, tombs, lanterns, villageLight, water, mapCanvas, rand: R };
}
