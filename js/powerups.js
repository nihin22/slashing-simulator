// Power-ups stack without limit. Each one is a counter; the player's stats are worked out from the counters.
export const RARITY = {
  common: { name: "Almindelig", color: "#e8e8e8" },
  rare: { name: "Sjælden", color: "#4aa8ff" },
  epic: { name: "Episk", color: "#b46cff" },
  legendary: { name: "Legendarisk", color: "#ffb02e" },
};
export const RARITIES = ["common", "rare", "epic", "legendary"];
export const POWERUPS = [
  { id: "dmg", name: "Styrkeprotein", rarity: "common", icon: "STY", desc: "+10 % skade" },
  { id: "speed", name: "Løbesko", rarity: "common", icon: "LØB", desc: "+8 % fart" },
  { id: "hp", name: "Ekstra hjerte", rarity: "common", icon: "HJT", desc: "+20 liv" },
  { id: "regen", name: "Plaster", rarity: "common", icon: "PLA", desc: "+0,6 liv i sekundet" },
  { id: "atkspd", name: "Hurtige hænder", rarity: "common", icon: "HUR", desc: "+10 % angrebsfart" },
  { id: "jump", name: "Fjedre", rarity: "common", icon: "FJD", desc: "+15 % hoppehøjde" },
  { id: "apple", name: "Æblekurv", rarity: "common", icon: "ÆBL", desc: "Æbler og eliksirer heler 30 % mere" },
  { id: "coins", name: "Heldig mønt", rarity: "rare", icon: "MØN", desc: "+15 % flere mønter" },
  { id: "crit", name: "Skarp kant", rarity: "rare", icon: "KRT", desc: "+8 % chance for dobbelt skade" },
  { id: "armor", name: "Hård hud", rarity: "rare", icon: "HUD", desc: "Tager 11 % mindre skade (stabler)" },
  { id: "lifesteal", name: "Vampyrtand", rarity: "rare", icon: "VMP", desc: "Får 3 % af din skade tilbage som liv" },
  { id: "magnet", name: "Magnet", rarity: "rare", icon: "MAG", desc: "Samler mønter op 3 m længere væk" },
  { id: "stamina", name: "Lunger af stål", rarity: "rare", icon: "LUN", desc: "+30 % udholdenhed til at løbe" },
  { id: "thorns", name: "Tornerustning", rarity: "epic", icon: "TRN", desc: "Monstre der slår dig, tager 15 skade" },
  { id: "airjump", name: "Ekstra hop", rarity: "epic", icon: "HOP", desc: "Ét hop mere i luften" },
  { id: "fire", name: "Ildklinge", rarity: "epic", icon: "ILD", desc: "Dine slag sætter ild: 5 skade i sekundet i 3 sek." },
  { id: "quake", name: "Jordskælv", rarity: "epic", icon: "SKL", desc: "Hvert 4. slag rammer alt omkring dig" },
  { id: "reach", name: "Lang arm", rarity: "epic", icon: "ARM", desc: "+0,5 m rækkevidde på dine slag" },
  { id: "phoenix", name: "Fønix-fjer", rarity: "legendary", icon: "FØN", desc: "Du genopstår én gang, når du dør" },
  { id: "storm", name: "Stormens vrede", rarity: "legendary", icon: "LYN", desc: "15 % chance for lyn, der rammer 3 monstre" },
  { id: "discount", name: "Gyldne nøgle", rarity: "legendary", icon: "NØG", desc: "Kister koster 10 % mindre" },
  { id: "giant", name: "Kæmpens bælte", rarity: "legendary", icon: "KÆM", desc: "+25 % skade og +40 liv" },
];
export const byId = Object.fromEntries(POWERUPS.map((p) => [p.id, p]));

// chests come in four price levels; the dearer the chest, the better the odds. "reward" is the free golden chest.
export const CHESTS = [
  { name: "Trækiste", price: 20, odds: [70, 25, 4.5, 0.5], color: 0x8b5a2b, band: 0x55585e, size: 1.0 },
  { name: "Jernkiste", price: 60, odds: [45, 38, 14, 3], color: 0x7d8590, band: 0x3a3d42, size: 1.1 },
  { name: "Sølvkiste", price: 150, odds: [20, 45, 28, 7], color: 0xd6dde6, band: 0x6a7380, size: 1.2 },
  { name: "Guldkiste", price: 300, odds: [5, 35, 42, 18], color: 0xf2c440, band: 0x7a4b10, size: 1.35 },
];
export const REWARD_CHEST = { name: "Gylden belønning", price: 0, odds: [0, 40, 42, 18], color: 0xffd23a, band: 0xb0391f, size: 1.3 };
export const chestDef = (tier) => (tier === "reward" ? REWARD_CHEST : CHESTS[tier]);
export const oddsText = (def) => RARITIES.map((r, i) => `${RARITY[r].name} ${def.odds[i]} %`).filter((_, i) => def.odds[i] > 0).join(", ");

export function rollPowerup(rand, tier) {
  const odds = chestDef(tier).odds, total = odds.reduce((a, b) => a + b, 0);
  let x = rand() * total, rarity = "legendary";
  for (let i = 0; i < 4; i++) { if (x < odds[i]) { rarity = RARITIES[i]; break; } x -= odds[i]; }
  const pool = POWERUPS.filter((p) => p.rarity === rarity);
  return pool[Math.floor(rand() * pool.length)];
}

// the player's numbers from the stack counts n[id], the weapon and the armour
export function stats(n, weapon, armor) {
  const k = (id) => n[id] || 0;
  return {
    damage: weapon.dmg * (1 + 0.1 * k("dmg") + 0.25 * k("giant")),
    attackTime: weapon.time / (1 + 0.1 * k("atkspd")),
    range: weapon.range + 0.5 * k("reach"),
    speed: 6.2 * (1 + 0.08 * k("speed")),
    maxHp: 100 + 20 * k("hp") + 40 * k("giant") + armor.hp,
    regen: 0.5 + 0.6 * k("regen"),
    jump: 7.2 * Math.sqrt(1 + 0.15 * k("jump")),
    coinMult: 1 + 0.15 * k("coins"),
    crit: Math.min(0.9, 0.05 + 0.08 * k("crit")),
    armor: (1 - armor.block) / (1 + 0.12 * k("armor")),
    lifesteal: 0.03 * k("lifesteal"),
    magnet: 3.5 + 3 * k("magnet"),
    stamina: 100 * (1 + 0.3 * k("stamina")),
    thorns: 15 * k("thorns"),
    airJumps: k("airjump"),
    fire: 5 * k("fire"),
    quake: k("quake"),
    storm: Math.min(0.8, 0.15 * k("storm")),
    chestMult: Math.pow(0.9, k("discount")),
    heal: 1 + 0.3 * k("apple"),
  };
}

// weapons and armour sold by the smiths in the villages
export const WEAPONS = [
  { id: "wood", name: "Træsværd", dmg: 10, time: 0.55, range: 2.6, price: 0, color: 0x9b6b3d, len: 1.0, model: "sword_1handed", tint: 0xb08050, desc: "Det du startede med." },
  { id: "iron", name: "Jernsværd", dmg: 19, time: 0.52, range: 2.8, price: 120, color: 0xb8bcc4, len: 1.15, model: "sword_1handed", desc: "Solidt og stabilt." },
  { id: "axe", name: "Stridsøkse", dmg: 38, time: 0.85, range: 3.0, price: 350, color: 0x8a8f99, len: 1.2, axe: true, model: "axe_2handed", desc: "Langsom, men slår hårdt." },
  { id: "steel", name: "Stålklinge", dmg: 33, time: 0.42, range: 3.0, price: 800, color: 0xdfe6ee, len: 1.3, model: "sword_2handed", desc: "Hurtig og skarp." },
  { id: "crystal", name: "Krystalsværd", dmg: 60, time: 0.48, range: 3.3, price: 2000, color: 0x8fe3ff, len: 1.45, glow: 0x1a5a77, model: "sword_2handed_color", tint: 0x9fe9ff, desc: "Lyser blåt i mørket." },
  { id: "dragon", name: "Dragedræber", dmg: 110, time: 0.55, range: 3.6, price: 5500, color: 0xff7a2e, len: 1.65, glow: 0x6a1a00, model: "sword_2handed_color", tint: 0xff8a50, desc: "Lavet af en drages tand." },
];
// crossbows: a second weapon slot (key 2) for shooting from a distance
export const BOWS = [
  { id: "hunt", name: "Jagtarmbrøst", dmg: 14, time: 0.8, speed: 48, price: 200, model: "crossbow_1handed", desc: "Let og hurtig at lade." },
  { id: "heavy", name: "Tung armbrøst", dmg: 36, time: 0.95, speed: 55, price: 900, model: "crossbow_2handed", desc: "Langsom, men pilene slår hårdt." },
  { id: "crystalbow", name: "Krystalarmbrøst", dmg: 72, time: 0.75, speed: 62, price: 2600, model: "crossbow_2handed", tint: 0x9fe9ff, glow: 0x1a5a77, desc: "Skyder lysende pile." },
];
// bows: hold the button to draw; the longer you draw, the harder and further the arrow flies. Arrows never run out.
export const LONGBOWS = [
  { id: "short", name: "Kortbue", dmg: 22, speed: 60, draw: 0.7, price: 150, model: "longbow", color: 0x8b5a2b, desc: "Hurtig at spænde." },
  { id: "long", name: "Langbue", dmg: 48, speed: 70, draw: 0.95, price: 700, model: "longbow", color: 0x6b4423, size: 1.2, desc: "Rækker langt og slår hårdt." },
  { id: "elven", name: "Alferbue", dmg: 95, speed: 80, draw: 0.85, price: 2200, model: "longbow", color: 0xd8f4ff, glow: 0x2a6a88, size: 1.15, desc: "Pilene lyser og flyver næsten lige." },
];
export const ARMORS = [
  { id: "none", name: "Ingen rustning", block: 0, hp: 0, price: 0, desc: "Bare dit tøj." },
  { id: "leather", name: "Læderrustning", block: 0.1, hp: 10, price: 80, desc: "Let og billig." },
  { id: "chain", name: "Ringbrynje", block: 0.2, hp: 25, price: 300, desc: "Små jernringe, der tager imod slagene." },
  { id: "plate", name: "Pladerustning", block: 0.32, hp: 50, price: 900, desc: "Tung stålrustning." },
  { id: "crystal", name: "Krystalrustning", block: 0.42, hp: 80, price: 2400, desc: "Hård som diamant." },
  { id: "dragon", name: "Dragerustning", block: 0.52, hp: 120, price: 6000, desc: "Lavet af dragens skæl." },
];
export const POTION = { name: "Livseliksir", price: 40, heal: 0.5, desc: "Giver halvdelen af dit liv tilbage." };

// difficulty, picked when the game starts
export const DIFFICULTY = {
  easy: { name: "Let", hp: 0.7, dmg: 0.55, coins: 1.2, apples: 1.4 },
  normal: { name: "Normal", hp: 1, dmg: 1, coins: 1, apples: 1 },
  hard: { name: "Svær", hp: 1.4, dmg: 1.4, coins: 1, apples: 0.8 },
  nightmare: { name: "Mareridt", hp: 2, dmg: 1.9, coins: 1.1, apples: 0.6 },
};
