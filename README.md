# Slashing Simulator

A first-person survival roguelike that runs in the browser. You wake up on a random island and try to survive as many days as possible.

**Play:** https://nihin22.github.io/slashing-simulator/

## How it works

- Slash monsters with your sword to get **coins**.
- Spend the coins on **chests**. Every chest gives a random **power-up**, and power-ups stack without limit. Each chest costs a little more than the last.
- **Tombstones** (purple on the map): press E to wake three grave guardians. Beat all three and a free golden chest appears.
- The **smith** in the village sells better weapons and healing potions. No gathering, no crafting.
- Every day is followed by a night with more and stronger monsters. From the third night a **boss** comes every night:
  - Night 3: **Stenkolossen**, a stone giant that sends shockwaves along the ground (jump over them), throws boulders and punches.
  - Night 4: **Skyggeheksen**, a witch who teleports, fires homing orbs and rings of orbs, and summons skeletons.
  - Night 5: **Ildtrolden**, a fire troll that breathes fire and leaps onto you, leaving burning ground.
  - After that the three come back in turn at a higher level, with more health, harder hits and bigger attacks.
- Beating a boss gives two golden chests.

## Controls

| Key | Action |
|---|---|
| WASD, mouse | Move, look |
| Shift | Sprint (uses stamina) |
| Space | Jump (more air jumps with the "Ekstra hop" power-up) |
| Left click | Slash (hold to keep slashing) |
| E | Open chest, wake tombstone, talk to the smith |
| Q | Drink a healing potion |
| Tab | Show your power-ups |
| M | Music on/off |
| Esc | Pause |

## Power-ups

19 power-ups in four rarities (common, rare, epic, legendary), for example more damage, attack speed, speed, health, regeneration, crit chance, armour, lifesteal, a bigger coin magnet, thorns, extra air jumps, a fire blade, a ground-quake every fourth hit, chain lightning, a revive feather and cheaper chests.

## Tech

- Plain HTML, CSS and JavaScript modules, no build step. 3D with [three.js](https://threejs.org) 0.160 from unpkg.
- Everything is made in code: the island (seeded noise), trees and rocks (instanced), monsters, bosses, sounds and music (Web Audio API). No downloaded models, textures or sound files.
- Graphics setting in the menu (Low, Normal, High), and the game lowers its own resolution if the computer cannot keep up.
- `?seed=123` in the address plays a specific island again.

## Privacy

- No login, no database, no cookies, no analytics. Nothing about you is stored on a server, shared or sold.
- Only the graphics setting and whether music is on are kept in your own browser (local storage).
- The page is served by GitHub Pages and three.js by unpkg. Like any website, they can see technical data such as your IP address.

## Licence

MIT.
