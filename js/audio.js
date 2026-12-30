// Sound effects are synthesised with the Web Audio API. The music is three CC0 tracks from OpenGameArt (see CREDITS.md).
let ctx = null, master, musicBus, sfxBus, noiseBuf;
let musicOn = true;
const listener = { x: 0, z: 0, yaw: 0 };
// volumes 0..1 from the settings; the music is mixed well under the effects
export const volume = { master: 0.8, music: 0.4, sfx: 0.8 };
try { musicOn = localStorage.getItem("slash.music") !== "off"; Object.assign(volume, JSON.parse(localStorage.getItem("slash.volume") || "{}")); } catch (e) {}
const MUSIC_MIX = 0.45;
export function setVolume(kind, v) {
  volume[kind] = v; try { localStorage.setItem("slash.volume", JSON.stringify(volume)); } catch (e) {}
  if (!ctx) return;
  master.gain.setTargetAtTime(volume.master, ctx.currentTime, 0.05);
  musicBus.gain.setTargetAtTime(musicOn ? volume.music * MUSIC_MIX : 0, ctx.currentTime, 0.05);
  sfxBus.gain.setTargetAtTime(volume.sfx, ctx.currentTime, 0.05);
}

export function initAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = volume.master;
  const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
  musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? volume.music * MUSIC_MIX : 0; musicBus.connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = volume.sfx; sfxBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  loadMusic();
}
export function toggleMusic() { musicOn = !musicOn; try { localStorage.setItem("slash.music", musicOn ? "on" : "off"); } catch (e) {} if (musicBus) musicBus.gain.setTargetAtTime(musicOn ? volume.music * MUSIC_MIX : 0, ctx.currentTime, 0.2); return musicOn; }
export function setListener(x, z, yaw) { listener.x = x; listener.z = z; listener.yaw = yaw; }

const ok = () => ctx && ctx.state === "running";
function out(pos, vol = 1, maxD = 40) {
  const g = ctx.createGain(); g.gain.value = vol;
  if (pos) {
    const dx = pos[0] - listener.x, dz = pos[1] - listener.z, d = Math.hypot(dx, dz);
    g.gain.value *= Math.max(0, 1 - d / maxD) ** 1.5;
    if (ctx.createStereoPanner && d > 0.01) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, ((dx * Math.cos(listener.yaw) - dz * Math.sin(listener.yaw)) / d) * 0.8)); g.connect(p); p.connect(sfxBus); return g; }
  }
  g.connect(sfxBus); return g;
}
function env(g, t0, vol, attack, len) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len); }
function tone({ f = 440, f2, type = "sine", len = 0.2, vol = 0.3, attack = 0.005, delay = 0, dest, lp }) {
  const t0 = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + len);
  env(g, t0, vol, attack, len);
  if (lp) { const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = lp; o.connect(fl); fl.connect(g); } else o.connect(g);
  g.connect(dest); o.start(t0); o.stop(t0 + len + 0.05);
}
function noise({ len = 0.2, vol = 0.3, type = "bandpass", f = 1000, f2, q = 1, delay = 0, attack = 0.003, dest }) {
  const t0 = ctx.currentTime + delay, s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t0); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + len);
  env(g, t0, vol, attack, len); s.connect(fl); fl.connect(g); g.connect(dest); s.start(t0, Math.random()); s.stop(t0 + len + 0.05);
}

export const sfx = {
  swing() { if (!ok()) return; noise({ len: 0.18, vol: 0.22, f: 600, f2: 2400, q: 1.2, attack: 0.03, dest: out() }); },
  hit(pos, crit) { if (!ok()) return; const d = out(pos); noise({ len: 0.09, vol: 0.4, type: "lowpass", f: 1400, dest: d }); tone({ f: crit ? 260 : 180, f2: 70, len: 0.12, vol: 0.35, dest: d }); if (crit) tone({ f: 1400, f2: 900, type: "triangle", len: 0.15, vol: 0.12, dest: d }); },
  coin() { if (!ok()) return; const d = out(undefined, 0.6); tone({ f: 1320, type: "square", len: 0.06, vol: 0.06, lp: 4000, dest: d }); tone({ f: 1760, type: "square", len: 0.12, vol: 0.06, lp: 4000, delay: 0.06, dest: d }); },
  chest() { if (!ok()) return; const d = out(); noise({ len: 0.35, vol: 0.2, f: 300, f2: 180, q: 3, dest: d }); [523, 659, 784].forEach((f, i) => tone({ f, type: "triangle", len: 0.25, vol: 0.12, delay: 0.25 + i * 0.08, dest: d })); },
  powerup(rarity) { if (!ok()) return; const d = out(), notes = { common: [660, 880], rare: [660, 880, 1100], epic: [523, 784, 1047, 1319], legendary: [523, 659, 784, 1047, 1319, 1568] }[rarity]; notes.forEach((f, i) => tone({ f, type: "triangle", len: 0.3, vol: 0.13, delay: i * 0.07, dest: d })); },
  hurt() { if (!ok()) return; const d = out(); tone({ f: 220, f2: 110, type: "sawtooth", len: 0.2, vol: 0.18, lp: 900, dest: d }); noise({ len: 0.12, vol: 0.25, type: "lowpass", f: 800, dest: d }); },
  mobHurt(pos) { if (!ok()) return; tone({ f: 300 + Math.random() * 120, f2: 160, type: "square", len: 0.1, vol: 0.06, lp: 1500, dest: out(pos) }); },
  mobDie(pos) { if (!ok()) return; const d = out(pos); tone({ f: 340, f2: 60, type: "sawtooth", len: 0.35, vol: 0.12, lp: 1200, dest: d }); noise({ len: 0.25, vol: 0.18, type: "lowpass", f: 600, dest: d }); },
  jump() { if (!ok()) return; tone({ f: 260, f2: 420, type: "triangle", len: 0.1, vol: 0.05, dest: out() }); },
  buy() { if (!ok()) return; const d = out(); [880, 1320].forEach((f, i) => tone({ f, type: "square", len: 0.08, vol: 0.07, lp: 3000, delay: i * 0.07, dest: d })); noise({ len: 0.15, vol: 0.15, f: 3000, q: 4, delay: 0.1, dest: d }); },
  deny() { if (!ok()) return; tone({ f: 180, type: "square", len: 0.18, vol: 0.08, lp: 900, dest: out() }); },
  bell() { if (!ok()) return; const d = out(); [0, 1.4].forEach((t) => { tone({ f: 196, type: "sine", len: 2.4, vol: 0.25, delay: t, dest: d }); tone({ f: 392 * 1.2, type: "sine", len: 1.6, vol: 0.08, delay: t, dest: d }); }); },
  dawn() { if (!ok()) return; const d = out(); [392, 494, 587, 784].forEach((f, i) => tone({ f, type: "triangle", len: 0.6, vol: 0.1, delay: i * 0.15, dest: d })); },
  roar(pos) { if (!ok()) return; const d = out(pos, 1.4, 120); tone({ f: 90, f2: 45, type: "sawtooth", len: 1.6, vol: 0.35, lp: 500, attack: 0.15, dest: d }); noise({ len: 1.4, vol: 0.3, type: "lowpass", f: 400, f2: 150, attack: 0.1, dest: d }); },
  slam(pos) { if (!ok()) return; const d = out(pos, 1.3, 80); tone({ f: 70, f2: 30, len: 0.6, vol: 0.6, dest: d }); noise({ len: 0.5, vol: 0.4, type: "lowpass", f: 500, dest: d }); },
  zap(pos) { if (!ok()) return; const d = out(pos, 1, 60); noise({ len: 0.25, vol: 0.35, type: "highpass", f: 2500, dest: d }); tone({ f: 1800, f2: 200, type: "sawtooth", len: 0.2, vol: 0.08, dest: d }); },
  orb(pos) { if (!ok()) return; tone({ f: 500, f2: 900, type: "sine", len: 0.25, vol: 0.12, dest: out(pos, 1, 50) }); },
  fire(pos) { if (!ok()) return; noise({ len: 0.4, vol: 0.2, type: "bandpass", f: 700, q: 0.7, attack: 0.05, dest: out(pos, 1, 50) }); },
  tomb(pos) { if (!ok()) return; const d = out(pos, 1.2, 60); [110, 104, 98].forEach((f, i) => tone({ f, type: "sawtooth", len: 0.7, vol: 0.12, lp: 700, delay: i * 0.25, dest: d })); noise({ len: 1.2, vol: 0.2, type: "lowpass", f: 300, dest: d }); },
  eat() { if (!ok()) return; const d = out(); [0, 0.09].forEach((t) => noise({ len: 0.07, vol: 0.25, f: 2200, q: 2, delay: t, dest: d })); tone({ f: 520, f2: 780, type: "triangle", len: 0.18, vol: 0.08, delay: 0.15, dest: d }); },
  bow(pos) { if (!ok()) return; const d = out(pos, 1, 45); tone({ f: 180, f2: 90, type: "triangle", len: 0.12, vol: 0.2, dest: d }); noise({ len: 0.15, vol: 0.15, f: 2500, f2: 900, q: 2, dest: d }); },
  thunk(pos) { if (!ok()) return; const d = out(pos, 0.8, 30); tone({ f: 260, f2: 120, type: "triangle", len: 0.08, vol: 0.2, dest: d }); noise({ len: 0.05, vol: 0.15, type: "lowpass", f: 900, dest: d }); },
  roll() { if (!ok()) return; noise({ len: 0.25, vol: 0.18, type: "lowpass", f: 500, f2: 200, attack: 0.02, dest: out() }); },
  shoot() { if (!ok()) return; const d = out(); tone({ f: 220, f2: 110, type: "triangle", len: 0.1, vol: 0.18, dest: d }); noise({ len: 0.12, vol: 0.15, f: 2200, f2: 800, q: 2, dest: d }); },
  special() { if (!ok()) return; const d = out(); noise({ len: 0.4, vol: 0.3, f: 300, f2: 2600, q: 1, attack: 0.05, dest: d }); tone({ f: 330, f2: 660, type: "sawtooth", len: 0.3, vol: 0.06, lp: 1500, dest: d }); },
  bloodmoon() { if (!ok()) return; const d = out(); [0, 0.5, 1].forEach((t) => tone({ f: 98, f2: 92, type: "sawtooth", len: 1.2, vol: 0.12, lp: 600, delay: t, dest: d })); },
  victory() { if (!ok()) return; const d = out(); [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone({ f, type: "triangle", len: 0.35, vol: 0.13, delay: i * 0.12, dest: d })); },
  death() { if (!ok()) return; const d = out(); [392, 330, 262, 196].forEach((f, i) => tone({ f, type: "triangle", len: 0.5, vol: 0.13, delay: i * 0.25, dest: d })); },
};

// ---------------------------------------------------------------- music: one looping track per mood, crossfaded
const TRACKS = { day: "./assets/music/day_calm_theme.ogg", night: "./assets/music/night_battle_loop.ogg", boss: "./assets/music/boss_jrpg_battle_loop.mp3" };
const buffers = {}, playing = {};
let mood = "off";
function loadMusic() {
  for (const [k, url] of Object.entries(TRACKS)) fetch(url).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).then((buf) => { buffers[k] = buf; if (mood === k) startTrack(k); }).catch(() => {});
}
function startTrack(k) {
  if (!buffers[k] || playing[k]) return;
  const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buffers[k]; src.loop = true;
  g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 2.5);
  src.connect(g); g.connect(musicBus); src.start(); playing[k] = { src, g };
}
function stopTrack(k) {
  const p = playing[k]; if (!p) return; delete playing[k];
  p.g.gain.cancelScheduledValues(ctx.currentTime); p.g.gain.setValueAtTime(Math.max(0.0001, p.g.gain.value), ctx.currentTime);
  p.g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 2.5); p.src.stop(ctx.currentTime + 2.6);
}
export function setMusic(mode) {
  if (mode === mood) return; mood = mode; if (!ctx) return;
  for (const k of Object.keys(playing)) if (k !== mode) stopTrack(k);
  if (mode !== "off") startTrack(mode);
}
