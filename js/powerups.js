// Power-ups stack without limit. Each one is a counter; the player's stats are worked out from the counters.
export const RARITY = {
  common: { name: "Almindelig", color: "#e8e8e8", weight: 60 },
  rare: { name: "Sjælden", color: "#4aa8ff", weight: 28 },
  epic: { name: "Episk", color: "#b46cff", weight: 10 },
  legendary: { name: "Legendarisk", color: "#ffb02e", weight: 2 },
};
export const POWERUPS = [
  { id: "dmg", name: "Styrkeprotein", rarity: "common", icon: "STY", desc: "+10 % skade" },
  { id: "speed", name: "Løbesko", rarity: "common", icon: "LØB", desc: "+8 % fart" },
  { id: "hp", name: "Ekstra hjerte", rarity: "common", icon: "HJT", desc: "+20 liv" },
  { id: "regen", name: "Plaster", rarity: "common", icon: "PLA", desc: "+0,6 liv i sekundet" },
  { id: "atkspd", name: "Hurtige hænder", rarity: "common", icon: "HUR", desc: "+10 % angrebsfart" },
  { id: "jump", name: "Fjedre", rarity: "common", icon: "FJD", desc: "+15 % hoppehøjde" },
  { id: "coins", name: "Heldig mønt", rarity: "rare", icon: "MØN", desc: "+15 % flere mønter" },
  { id: "crit", name: "Skarp kant", rarity: "rare", icon: "KRT", desc: "+8 % chance for dobbelt skade" },
  { id: "armor", name: "Rustning", rarity: "rare", icon: "RUS", desc: "Tager 11 % mindre skade (stabler)" },
  { id: "lifesteal", name: "Vampyrtand", rarity: "rare", icon: "VMP", desc: "Får 3 % af din skade tilbage som liv" },
  { id: "magnet", name: "Magnet", rarity: "rare", icon: "MAG", desc: "Samler mønter op 3 m længere væk" },
  { id: "stamina", name: "Lunger af stål", rarity: "rare", icon: "LUN", desc: "+30 % udholdenhed til at løbe" },
  { id: "thorns", name: "Tornerustning", rarity: "epic", icon: "TRN", desc: "Monstre der slår dig, tager 15 skade" },
  { id: "airjump", name: "Ekstra hop", rarity: "epic", icon: "HOP", desc: "Ét hop mere i luften" },
  { id: "fire", name: "Ildklinge", rarity: "epic", icon: "ILD", desc: "Dine slag sætter ild: 5 skade i sekundet i 3 sek." },
  { id: "quake", name: "Jordskælv", rarity: "epic", icon: "SKL", desc: "Hvert 4. slag rammer alt omkring dig" },
  { id: "phoenix", name: "Fønix-fjer", rarity: "legendary", icon: "FØN", desc: "Du genopstår én gang, når du dør" },
  { id: "storm", name: "Stormens vrede", rarity: "legendary", icon: "LYN", desc: "15 % chance for lyn, der rammer 3 monstre" },
  { id: "discount", name: "Gyldne nøgle", rarity: "legendary", icon: "NØG", desc: "Kister koster 10 % mindre" },
];
export const byId = Object.fromEntries(POWERUPS.map((p) => [p.id, p]));

// pick a random power-up; minRarity lets golden chests skip the common ones
export function rollPowerup(rand, minRarity = "common") {
  const order = ["common", "rare", "epic", "legendary"], allowed = order.slice(order.indexOf(minRarity));
  const total = allowed.reduce((s, r) => s + RARITY[r].weight, 0);
  let x = rand() * total, rarity = allowed[allowed.length - 1];
  for (const r of allowed) { if (x < RARITY[r].weight) { rarity = r; break; } x -= RARITY[r].weight; }
  const pool = POWERUPS.filter((p) => p.rarity === rarity);
  return pool[Math.floor(rand() * pool.length)];
}

// the player's numbers from the stack counts n[id] and the weapon
export function stats(n, weapon) {
  const k = (id) => n[id] || 0;
  return {
    damage: weapon.dmg * (1 + 0.1 * k("dmg")),
    attackTime: weapon.time / (1 + 0.1 * k("atkspd")),
    range: weapon.range,
    speed: 6.2 * (1 + 0.08 * k("speed")),
    maxHp: 100 + 20 * k("hp"),
    regen: 0.4 + 0.6 * k("regen"),
    jump: 7.2 * Math.sqrt(1 + 0.15 * k("jump")),
    coinMult: 1 + 0.15 * k("coins"),
    crit: Math.min(0.9, 0.05 + 0.08 * k("crit")),
    armor: 1 / (1 + 0.12 * k("armor")),
    lifesteal: 0.03 * k("lifesteal"),
    magnet: 3.5 + 3 * k("magnet"),
    stamina: 100 * (1 + 0.3 * k("stamina")),
    thorns: 15 * k("thorns"),
    airJumps: k("airjump"),
    fire: 5 * k("fire"),
    quake: k("quake"),
    storm: Math.min(0.8, 0.15 * k("storm")),
    chestMult: Math.pow(0.9, k("discount")),
  };
}

// weapons sold by the smith in the village
export const WEAPONS = [
  { id: "wood", name: "Træsværd", dmg: 10, time: 0.55, range: 2.6, price: 0, color: 0x9b6b3d, len: 1.0, desc: "Det du startede med." },
  { id: "iron", name: "Jernsværd", dmg: 19, time: 0.52, range: 2.8, price: 120, color: 0xb8bcc4, len: 1.15, desc: "Solidt og stabilt." },
  { id: "axe", name: "Stridsøkse", dmg: 38, time: 0.85, range: 3.0, price: 350, color: 0x8a8f99, len: 1.2, axe: true, desc: "Langsom, men slår hårdt." },
  { id: "steel", name: "Stålklinge", dmg: 33, time: 0.42, range: 3.0, price: 800, color: 0xdfe6ee, len: 1.3, desc: "Hurtig og skarp." },
  { id: "crystal", name: "Krystalsværd", dmg: 60, time: 0.48, range: 3.3, price: 2000, color: 0x8fe3ff, len: 1.45, glow: 0x1a5a77, desc: "Lyser blåt i mørket." },
  { id: "dragon", name: "Dragedræber", dmg: 110, time: 0.55, range: 3.6, price: 5500, color: 0xff7a2e, len: 1.65, glow: 0x6a1a00, desc: "Lavet af en drages tand." },
];
export const POTION = { name: "Livseliksir", price: 40, heal: 0.5, desc: "Giver halvdelen af dit liv tilbage." };
