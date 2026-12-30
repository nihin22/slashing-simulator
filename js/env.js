// The atmosphere: a painted sky with sun, moon, clouds and stars; waving grass and flowers near you;
// fireflies, pollen, snow or dust in the air; birds; rolling water; far-away islands on the horizon.
import * as THREE from "three";

// ---------------------------------------------------------------- the sky dome
const skyVert = `varying vec3 vDir; void main() { vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`;
const skyFrag = `
uniform vec3 uTop, uHorizon, uSunDir, uSunColor, uMoonDir; uniform float uNight, uTime, uCloud, uBlood;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += noise(p) * a; p *= 2.03; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir); float h = d.y;
  vec3 col = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55));
  col = mix(col, uHorizon * 0.8, clamp(-h * 3.0, 0.0, 1.0));
  // sun: a bright disc with a soft halo, warmer near the horizon
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSunColor * (pow(sd, 900.0) * 6.0 + pow(sd, 18.0) * 0.35 + pow(sd, 4.0) * 0.12) * (1.0 - uNight);
  // moon and stars at night
  float md = max(dot(d, uMoonDir), 0.0);
  col += vec3(0.85, 0.9, 1.0) * (pow(md, 1600.0) * 3.0 + pow(md, 30.0) * 0.15) * uNight;
  vec3 sc = d * 220.0, cell = floor(sc), fr = fract(sc) - 0.5; float st = hash(cell.xy + cell.z * 17.0);
  float tw = 0.6 + 0.4 * sin(uTime * 3.0 + st * 40.0), dot_ = smoothstep(0.42, 0.0, length(fr));
  col += vec3(1.0, 0.97, 0.9) * 1.6 * step(0.975, st) * dot_ * tw * uNight * clamp(h * 4.0, 0.0, 1.0);
  // clouds drifting across the sky, lit by the sun
  if (h > 0.0) {
    vec2 uv = d.xz / (h + 0.12) * 1.4 + vec2(uTime * 0.012, uTime * 0.004);
    float c = smoothstep(0.48 - uCloud * 0.12, 0.8, fbm(uv));
    vec3 lit = mix(vec3(1.0), uSunColor, 0.35) * (1.0 - uNight * 0.8) + uHorizon * 0.2;
    vec3 cloudCol = mix(lit, uTop * 0.6, smoothstep(0.6, 1.0, fbm(uv + 3.7)));
    col = mix(col, cloudCol, c * smoothstep(0.0, 0.25, h) * 0.85);
  }
  col = mix(col, col * vec3(1.4, 0.5, 0.45), uBlood * 0.6);
  gl_FragColor = vec4(col, 1.0);
}`;

export function createEnvironment(scene, camera, world, quality, theme) {
  const env = {};
  const skyU = { uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 0.9, 0.7) }, uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uNight: { value: 0 }, uTime: { value: 0 }, uCloud: { value: theme.id === "desert" ? 0 : theme.id === "frost" ? 1 : 0.5 }, uBlood: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false, fog: false }));
  sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

  // ---------------------------------------------------------------- far-away islands on the horizon
  const farM = new THREE.MeshLambertMaterial({ color: theme.id === "frost" ? 0xb8c8d8 : theme.id === "desert" ? 0xb89060 : 0x4f7a5a, flatShading: true, fog: true });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + Math.random() * 0.4, r = 420 + Math.random() * 90, s = 20 + Math.random() * 40;
    const isl = new THREE.Mesh(new THREE.ConeGeometry(s, s * (0.4 + Math.random() * 0.5), 7), farM); isl.position.set(Math.cos(a) * r, -2, Math.sin(a) * r); isl.rotation.y = Math.random() * 6; scene.add(isl);
  }

  // ---------------------------------------------------------------- grass and flowers around you (rebuilt as you move), swaying in the wind
  const wind = { value: 0 };
  const sway = (shader) => { shader.uniforms.uWind = wind; shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uWind;").replace("#include <begin_vertex>", `#include <begin_vertex>
    vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float bend = position.y * position.y * 0.6;
    transformed.x += sin(uWind * 1.7 + wp.x * 0.35 + wp.z * 0.2) * 0.12 * bend;
    transformed.z += cos(uWind * 1.3 + wp.z * 0.3) * 0.08 * bend;`); };
  const dense = theme.id === "desert" ? 0.25 : theme.id === "frost" ? 0.35 : 1;
  const GR = quality === "low" ? 34 : quality === "high" ? 62 : 50, CELL = 4, PER = Math.round((quality === "low" ? 8 : 14) * dense);
  const cells = Math.ceil(GR / CELL) * 2 + 1, MAXG = cells * cells * PER;
  const bladeG = new THREE.BufferGeometry();
  { const v = [], c = [];
    // a tuft: seven thin blades leaning different ways, dark at the root and light at the tip
    for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2 + k, r = 0.05 + (k % 3) * 0.04, bx = Math.cos(a) * r, bz = Math.sin(a) * r, w = 0.025, lean = 0.12 + (k % 2) * 0.1, hgt = 0.32 + (k % 4) * 0.07;
      v.push(bx - w * Math.sin(a), 0, bz + w * Math.cos(a), bx + w * Math.sin(a), 0, bz - w * Math.cos(a), bx + Math.cos(a) * lean, hgt, bz + Math.sin(a) * lean); c.push(0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 1.2, 1.2, 1.2); }
    bladeG.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); bladeG.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); bladeG.computeVertexNormals(); }
  const grassM = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); grassM.onBeforeCompile = sway;
  const grass = new THREE.InstancedMesh(bladeG, grassM, Math.max(1, MAXG)); grass.instanceMatrix.setUsage(THREE.DynamicDrawUsage); grass.count = 0; grass.frustumCulled = false; grass.receiveShadow = true; scene.add(grass);
  const flowerG = new THREE.OctahedronGeometry(0.07, 0); flowerG.scale(1, 0.5, 1); flowerG.translate(0, 0.42, 0);
  const flowerM = new THREE.MeshLambertMaterial({ emissive: 0x111111 }); flowerM.onBeforeCompile = sway;
  const flowers = new THREE.InstancedMesh(flowerG, flowerM, Math.max(1, Math.round(MAXG / 6))); flowers.instanceMatrix.setUsage(THREE.DynamicDrawUsage); flowers.count = 0; flowers.frustumCulled = false; scene.add(flowers);
  const grassCol = theme.id === "desert" ? [0.75, 0.62, 0.35] : theme.id === "frost" ? [0.75, 0.85, 0.82] : [0.36, 0.62, 0.25];
  const flowerCols = theme.id === "frost" ? [0xbfe8ff, 0xffffff] : theme.id === "desert" ? [0xff7a4a, 0xffd04a] : [0xffe14d, 0xff6a8a, 0xb07aff, 0xffffff, 0x6ab0ff];
  const h2 = (x, z, k) => { const s = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  let lastGX = 1e9, lastGZ = 1e9;
  function rebuildGrass(px, pz) {
    const cx0 = Math.floor(px / CELL), cz0 = Math.floor(pz / CELL), half = Math.ceil(GR / CELL);
    let n = 0, f = 0;
    for (let i = -half; i <= half; i++) for (let j = -half; j <= half; j++) {
      const cx = cx0 + i, cz = cz0 + j; if ((i * i + j * j) * CELL * CELL > GR * GR) continue;
      for (let k = 0; k < PER; k++) {
        const x = (cx + h2(cx, cz, k)) * CELL, z = (cz + h2(cz, cx, k + 9)) * CELL, y = world.height(x, z);
        if (y < 1.0 || y > 21 || world.nearVillage(x, z, -6) || world.solidAt(x, y + 0.3, z)) continue;
        const r = h2(cx, cz, k + 31), s = 0.7 + r * 0.9;
        q.setFromAxisAngle(up, r * 6.28); sc.set(s, s * (0.8 + h2(cz, cx, k + 5) * 0.8), s); ps.set(x, y - 0.03, z); m4.compose(ps, q, sc);
        if (r > 0.93 && f < flowers.instanceMatrix.count) { flowers.setMatrixAt(f, m4); flowers.setColorAt(f, col.setHex(flowerCols[Math.floor(h2(x, z, 3) * flowerCols.length)])); f++; }
        grass.setMatrixAt(n, m4); const v = h2(x, z, 7) * 0.18; grass.setColorAt(n, col.setRGB(grassCol[0] + v, grassCol[1] + v, grassCol[2] + v * 0.5)); n++;
      }
    }
    grass.count = n; flowers.count = f; grass.instanceMatrix.needsUpdate = true; flowers.instanceMatrix.needsUpdate = true;
    if (grass.instanceColor) grass.instanceColor.needsUpdate = true; if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- floating things: fireflies at night, pollen by day, snow on the frost island, dust in the desert
  const NP = quality === "low" ? 160 : 420, pPos = new Float32Array(NP * 3), pSeed = new Float32Array(NP);
  for (let i = 0; i < NP; i++) { pPos.set([(Math.random() - 0.5) * 60, Math.random() * 14, (Math.random() - 0.5) * 60], i * 3); pSeed[i] = Math.random(); }
  const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute("seed", new THREE.BufferAttribute(pSeed, 1));
  const pU = { uTime: { value: 0 }, uColor: { value: new THREE.Color(1, 0.95, 0.6) }, uSize: { value: 6 }, uAlpha: { value: 0.8 }, uFlicker: { value: 1 } };
  const pMat = new THREE.ShaderMaterial({ uniforms: pU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float seed; uniform float uTime, uSize; varying float vS; void main() { vS = seed; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(uSize * (20.0 / -mv.z), uSize * 1.6); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uTime, uAlpha, uFlicker; varying float vS; void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; float f = mix(1.0, 0.5 + 0.5 * sin(uTime * (2.0 + vS * 4.0) + vS * 30.0), uFlicker); gl_FragColor = vec4(uColor, (1.0 - d * 2.0) * uAlpha * f); }` });
  const motes = new THREE.Points(pGeo, pMat); motes.frustumCulled = false; scene.add(motes);
  const snow = theme.id === "frost", dust = theme.id === "desert";

  // ---------------------------------------------------------------- birds circling in the sky during the day
  const birdM = new THREE.MeshBasicMaterial({ color: 0x1a1a22, side: THREE.DoubleSide, fog: false });
  const birds = [];
  for (let f = 0; f < 3; f++) {
    const flock = { cx: (Math.random() - 0.5) * 200, cz: (Math.random() - 0.5) * 200, r: 30 + Math.random() * 40, y: 45 + Math.random() * 25, a: Math.random() * 6.28, sp: 0.15 + Math.random() * 0.1, list: [] };
    for (let b = 0; b < 5; b++) {
      const g = new THREE.Group(), wl = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.25), birdM), wr = wl.clone(); wl.position.x = -0.45; wr.position.x = 0.45; g.add(wl, wr);
      g.userData = { wl, wr, off: b, ph: Math.random() * 6 }; scene.add(g); flock.list.push(g);
    }
    birds.push(flock);
  }

  // ---------------------------------------------------------------- the sea: gentle rolling waves
  const water = world.water;
  water.geometry.dispose(); water.geometry = new THREE.PlaneGeometry(2400, 2400, 160, 160);
  const waveT = { value: 0 };
  water.material = new THREE.MeshPhongMaterial({ color: theme.water || 0x2f7fb5, transparent: true, opacity: 0.86, shininess: 110, specular: 0xbfe0ff, flatShading: true });
  water.material.onBeforeCompile = (shader) => { shader.uniforms.uT = waveT; shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;").replace("#include <begin_vertex>", `#include <begin_vertex>
    transformed.z += sin(position.x * 0.06 + uT * 1.1) * 0.35 + cos(position.y * 0.05 + uT * 0.8) * 0.3;`); };

  // ---------------------------------------------------------------- per frame
  const sunCol = new THREE.Color(), tmp = new THREE.Color();
  env.update = (dt, s) => {
    const t = (skyU.uTime.value += dt); wind.value = t; waveT.value = t;
    sky.position.copy(camera.position);
    skyU.uTop.value.copy(s.top); skyU.uHorizon.value.copy(s.horizon); skyU.uSunDir.value.copy(s.sunDir); skyU.uMoonDir.value.copy(s.moonDir);
    skyU.uNight.value = s.night; skyU.uBlood.value = s.blood ? s.night : 0; skyU.uSunColor.value.copy(s.sunColor);
    // grass around you
    const px = camera.position.x, pz = camera.position.z;
    if (Math.hypot(px - lastGX, pz - lastGZ) > CELL * 1.5) { lastGX = px; lastGZ = pz; rebuildGrass(px, pz); }
    // floating particles wrap around you
    const arr = pGeo.attributes.position.array;
    for (let i = 0; i < NP; i++) {
      let x = arr[i * 3], y = arr[i * 3 + 1], z = arr[i * 3 + 2]; const sd = pSeed[i];
      if (snow) { y -= dt * (1.2 + sd); x += Math.sin(t + sd * 10) * dt * 0.4; }
      else if (dust) { x += dt * (3 + sd * 3); y += Math.sin(t * 2 + sd * 20) * dt * 0.3; }
      else { x += Math.sin(t * 0.5 + sd * 20) * dt * 0.5; y += Math.cos(t * 0.7 + sd * 13) * dt * 0.3; z += Math.cos(t * 0.4 + sd * 7) * dt * 0.5; }
      const gx = camera.position.x, gz = camera.position.z, gy = camera.position.y;
      if (x - gx > 30) x -= 60; if (x - gx < -30) x += 60; if (z - gz > 30) z -= 60; if (z - gz < -30) z += 60;
      if (y - gy > 12) y -= 15; if (y - gy < -3) y += 15;
      arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z;
    }
    pGeo.attributes.position.needsUpdate = true; pU.uTime.value = t;
    if (snow) { pU.uColor.value.set(0xffffff); pU.uSize.value = 5; pU.uAlpha.value = 0.9; pU.uFlicker.value = 0; pMat.blending = THREE.NormalBlending; }
    else if (dust) { pU.uColor.value.set(0xe8c890); pU.uSize.value = 3; pU.uAlpha.value = 0.35; pU.uFlicker.value = 0; }
    else if (s.night > 0.5) { pU.uColor.value.set(0xd8ff7a); pU.uSize.value = 7; pU.uAlpha.value = 0.95 * s.night; pU.uFlicker.value = 1; }       // fireflies
    else { pU.uColor.value.set(0xfff6c8); pU.uSize.value = 1.6; pU.uAlpha.value = 0.22 * (1 - s.night); pU.uFlicker.value = 0.3; }             // pollen
    // birds by day
    for (const f of birds) {
      f.a += dt * f.sp; const vis = s.night < 0.3;
      f.list.forEach((g) => {
        const o = g.userData.off, a = f.a - o * 0.05, r = f.r + o * 1.2;
        g.visible = vis; g.position.set(f.cx + Math.cos(a) * r, f.y + Math.sin(t + o) * 0.5 + o * 0.4, f.cz + Math.sin(a) * r); g.rotation.y = -a;
        const flap = Math.sin(t * 9 + g.userData.ph) * 0.6; g.userData.wl.rotation.z = flap; g.userData.wr.rotation.z = -flap;
      });
    }
  };
  env.dispose = () => { scene.remove(sky, grass, flowers, motes); for (const f of birds) for (const g of f.list) scene.remove(g); };
  return env;
}
