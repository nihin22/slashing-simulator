// The worlds you can unlock. Beating a world's last boss opens the next one, which is harder and pays better.
// "looks" renames and recolours monsters for the world; the spawn tables say who shows up by day and by night.
export const WORLDS = [
  {
    id: "green", name: "Den Grønne Ø", desc: "Skove, enge og skeletter.", mult: 1,
    ground: { sand: [0.86, 0.79, 0.55], grass: [0.36, 0.6, 0.27], rock: [0.47, 0.46, 0.44] }, water: 0x2f7fb5,
    sky: { day: 0x9fd0f0, dusk: 0xf0a070, night: 0x0e1630 }, tree: "pine", leaf: [0.27, 0.08, 0.5, 0.26],
    day: [["slime", 32], ["goblin", 30], ["archer", 10], ["spear", 8], ["skeleton", 15, 2], ["troll", 5, 3], ["construct", 3, 3], ["boar", 7], ["shieldbearer", 6, 2], ["shaman", 3, 2], ["bombgob", 4, 2]],
    night: [["skeleton", 25], ["wolf", 20], ["archer", 12], ["spear", 8], ["mage", 10, 2], ["goblin", 12], ["slime", 8], ["troll", 7, 2], ["construct", 5, 2], ["shieldbearer", 8], ["shaman", 4], ["boar", 5], ["bat", 8], ["bombgob", 5, 2]],
    looks: {},
    bosses: { colossus: { name: "Stenkolossen" }, witch: { name: "Skyggeheksen" }, firetroll: { name: "Ildtrolden" }, warden: { name: "Havets Vogter" } },
  },
  {
    id: "desert", name: "Ørkenøen", desc: "Sand, kaktusser, skorpioner og mumier.", mult: 2.4,
    ground: { sand: [0.9, 0.78, 0.52], grass: [0.84, 0.66, 0.42], rock: [0.62, 0.42, 0.3] }, water: 0x2fa7a0,
    sky: { day: 0xf2d6a2, dusk: 0xf08a50, night: 0x1a1430 }, tree: "cactus", leaf: [0.3, 0.06, 0.45, 0.32],
    day: [["scorpion", 32], ["goblin", 15], ["spear", 10], ["archer", 12], ["skeleton", 22], ["troll", 5, 3], ["construct", 4], ["boar", 6], ["shieldbearer", 7], ["shaman", 4], ["sandworm", 6], ["bombgob", 5]],
    night: [["skeleton", 28], ["scorpion", 22], ["archer", 12], ["spear", 8], ["mage", 12], ["wolf", 8], ["troll", 8, 2], ["construct", 6], ["shieldbearer", 8], ["shaman", 5], ["boar", 4], ["sandworm", 7], ["bat", 8], ["bombgob", 5]],
    looks: { boar: { name: "Ørkensvin", tint: 0xd8a870 }, skeleton: { name: "Mumie", tint: 0xe8d7a8 }, goblin: { name: "Sandnisse", tint: 0xd9b56a }, wolf: { name: "Hyæne", tint: 0xc9a26a }, troll: { name: "Sandtrold", tint: 0xd8b07a }, slime: { name: "Kviksand", tint: 0xd9b56a }, mage: { name: "Mumiepræst", tint: 0xe8d7a8 } },
    bosses: { colossus: { name: "Sandkolossen", tint: 0xe0c08a }, witch: { name: "Ørkenheksen", tint: 0xe6a35a }, firetroll: { name: "Lavatrolden", tint: 0xff6a2a }, warden: { name: "Ørkenens Vogter", tint: 0xe0b060 } },
  },
  {
    id: "frost", name: "Frostøen", desc: "Sne, is, yetier og isulve.", mult: 4.5,
    ground: { sand: [0.82, 0.86, 0.9], grass: [0.9, 0.93, 0.96], rock: [0.55, 0.6, 0.68] }, water: 0x3d6f9a,
    sky: { day: 0xdfeaf4, dusk: 0xc8a0d8, night: 0x0a1222 }, tree: "snow", leaf: [0.4, 0.06, 0.35, 0.32],
    day: [["wolf", 28], ["slime", 22], ["archer", 13], ["spear", 8], ["skeleton", 18], ["troll", 10, 2], ["construct", 5], ["boar", 7], ["shieldbearer", 7], ["shaman", 4], ["icewitch", 7], ["bombgob", 4]],
    night: [["wolf", 28], ["skeleton", 22], ["archer", 13], ["spear", 8], ["mage", 12], ["troll", 12], ["construct", 7], ["shieldbearer", 9], ["shaman", 5], ["boar", 4], ["icewitch", 9], ["bat", 8], ["bombgob", 5]],
    looks: { boar: { name: "Pelssvin", tint: 0xe8e0d8 }, wolf: { name: "Isulv", tint: 0xe8f2ff }, troll: { name: "Yeti", tint: 0xf4f8ff }, skeleton: { name: "Frostskelet", tint: 0x9fd0ff }, slime: { name: "Isslim", tint: 0x9fd8ff }, goblin: { name: "Snenisse", tint: 0xcfe8ff }, mage: { name: "Frostmagiker", tint: 0x9fd0ff }, archer: { name: "Frostbueskytte", tint: 0x9fd0ff } },
    bosses: { colossus: { name: "Iskolossen", tint: 0xbfe0ff }, witch: { name: "Frostheksen", tint: 0x8fb0ff }, firetroll: { name: "Istrolden", tint: 0x7fd0ff }, warden: { name: "Frostens Vogter", tint: 0xcfefff } },
  },
];
export function unlockedWorlds() { try { return Math.max(1, Math.min(WORLDS.length, Number(localStorage.getItem("slash.worlds")) || 1)); } catch (e) { return 1; } }
export function unlockWorld(i) { try { if (i + 1 > unlockedWorlds()) localStorage.setItem("slash.worlds", String(Math.min(WORLDS.length, i + 1))); } catch (e) {} }
