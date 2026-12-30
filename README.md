# Slashing Simulator

A first-person survival roguelike that runs in the browser. You wake up on a random island and try to survive as many days as possible.

**Play:** https://nihin22.github.io/slashing-simulator/

## How it works

- Play alone or **with friends**: press "Spil med venner" and give them the five-letter code. It is peer-to-peer (PeerJS): the host's browser runs the monsters, and the host should keep the game window open and in front.
- **The goal:** each of the three bosses drops its heart (Stone heart, Shadow heart, Fire heart). Put all three in the **lighthouse** on the coast and light it. That calls **Havets Vogter**, the last boss, which knows all the other bosses' tricks. Beat it and you escape the island. The chests, power-ups, weapons and armour are what make you strong enough.
- **Worlds:** winning a world takes you on to the next, harder one in the same game, with the same character, power-ups and gear. The run only ends when you lose, and then you get relic dust for your next character. The worlds: Den Grønne Ø (forest), Ørkenøen (desert: cactuses, scorpions, mummies) and Frostøen (snow: ice wolves, yetis, frost skeletons). Each has its own colours, monsters and versions of the bosses, and pays more coins. Worlds you have reached can also be picked in the menu (remembered in your own browser).
- Pick a **difficulty** (Easy, Normal, Hard, Nightmare) when you start.
- Slash monsters to get **coins**. Monsters only attack when you come within their range. Skeleton archers and mages shoot from a distance, but not very precisely.
- Spend coins on **chests**: 20, 60, 150 or 300 coins. The dearer the chest, the better the odds of rare, epic and legendary **power-ups**. Power-ups stack without limit. Tab shows yours, all power-ups in the game and the chest odds.
- **Tombstones** wake three monsters of one kind: grave guardians (hit hard), ghosts (teleport behind you), bomb skeletons (run in and explode), skeleton archers (shoot from afar) or giant slimes (split when they die). Beat all three for a free golden chest.
- The smiths also sell **crossbows** (hold to keep shooting) and **bows** (hold to draw: the longer, the harder) for shooting from a distance, with endless arrows; they stick in trees too. Tap the attack button for a normal blow, hold it for a heavy **overhead blow**. Every weapon has a **special attack** on right click, and you can **dodge roll**.
- Some nights a **travelling merchant** stands somewhere on the island (gold star on the map) and sells epic and legendary power-ups. The smiths also sell **companions**: a wolf pup that bites and a little dragon that shoots fire.
- **G** puts a **marker** where you look, for you and your friends (beam in the world and a ring on the map).
- When a run ends you get **relic dust**. Spend it under Relikvier in the menu on small lasting bonuses (start coins, health, damage, coins). Kept in your own browser.
- Some nights are a **blood moon**: twice the monsters, twice the coins.
- New monsters: the **Vogterkonstrukt**, a floating stone guardian that aims a thin red line for a moment and then fires a laser beam (the beam stops at trees, rocks and houses, so hide behind them), and the **spear thrower**, a goblin whose spears fly in an arc and stick in trees.
- **Shield bearers** block blows from the front (go round them, or break the shield with a heavy blow). **Boars** show a red lane and charge down it; if they hit a tree they are stunned and take extra damage. **Shamans** hang back and heal and strengthen the monsters around them. A few chests are **mimics** that bite, and drop a golden chest when beaten.
- In the desert a **sand worm** races under the sand (a trail of dust gives it away) and bursts up under you after a warning; it can only be hit while it is up. At night **bats** come in flocks and dive at you. **Bomb goblins** lob bombs at a marked spot. On the frost island the **ice witch** shoots icicles and lays ice that slows you down.
- A monster about to strike glows red and shows a red patch on the ground where the blow will land. Step out of it. Arrows and magic stop at trees, rocks and walls (arrows stay stuck), and archers walk around for a clear shot.
- A fallen team mate can be helped up by holding E next to them, or brought back at the statue in any village for coins. Otherwise they get up at dawn.
- Eat **apples** under the trees for health. The **smiths** in the three villages sell weapons, armour and healing potions.
- Every day is followed by a night with more and stronger monsters. From the third night a **boss** comes every night (stone giant, shadow witch, fire troll), and after that they come back at higher levels.
- **Villages are alive:** the smith hammers at his anvil, and villagers draw water, carry things, rest, pray at the statue and chat. **Crossbow guards** stand at the edge of each village and shoot monsters that come close, so you are fairly safe there, but not completely: monsters fight back, and a fallen guard comes back after a minute.
- **Creative mode** (pick "Kreativ" under Spiltype in the menu) is for trying the game out. Press **K** to give yourself any weapon, armour, companion, power-up or coins, call up any monster or boss in front of you and remove them again, switch dying, stamina use and new monsters on or off, change day and night, get the three boss hearts or travel to the next world. All worlds can be picked, and no relic dust is given.
- Esc opens the pause menu with **settings**: master, music and effects volume, mouse sensitivity and graphics.

## Controls

| Key | Action |
|---|---|
| WASD, mouse | Move, look |
| Shift | Sprint (uses stamina) |
| Space | Jump |
| F, or tap a direction twice | Dodge roll (uses stamina, cannot be hit while rolling) |
| Right click | Special attack: sword lunge, axe spin or crossbow volley |
| 1 / 2 / 3, mouse wheel | Sword, crossbow or bow (hold to draw the bow). Arrows never run out |
| Left click | Slash (axes chop). Hold and release for a heavy overhead blow |
| E | Open chest, wake tombstone, talk to a smith |
| Q | Drink a healing potion |
| Tab | Power-ups |
| G | Put a marker where you look |
| V | Third person (default) or first person |
| M | Music on/off |
| Esc | Pause and settings |

## Tech

- Plain HTML, CSS and JavaScript modules, no build step. 3D with [three.js](https://threejs.org) 0.160 and multiplayer with [PeerJS](https://peerjs.com) 1.5, both from unpkg.
- The island is generated from a seed (`?seed=123` plays a specific island again). Trees, rocks and apples are instanced.
- Characters, weapons, buildings, trees, rocks, props, chests and coins are CC0 KayKit models (Kay Lousberg); trees and rocks are instanced so thousands stay cheap. The sky (sun, moon, clouds, stars), waving grass and flowers, fireflies, snow, dust, birds and rolling water are made in code, as are the monsters the packs do not have. Sound effects are synthesised with the Web Audio API; the music is three CC0 tracks. See [CREDITS.md](CREDITS.md).

## Privacy

- No login, no database, no cookies, no analytics. Nothing about you is stored on a server, shared or sold.
- Only your name, settings, relics and which worlds you have unlocked are kept in your own browser (local storage).
- Multiplayer: PeerJS's free public server is only used to connect the players. After that, names, positions and fights go directly between the players' browsers and are not stored anywhere.
- The page is served by GitHub Pages and three.js and PeerJS by unpkg. Like any website, they can see technical data such as your IP address.

## Licence

MIT.
