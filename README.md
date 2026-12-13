# Ember Banner Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/yangcundong/makefun-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/yangcundong/makefun-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

An original turn-based tactics game built for the make.fun bounty
[Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
on [make.fun](https://make.fun).

Five heroes — knight, spearward, archer, ember mage and cleric — fight a
raider band across three hand-built maps: a river ford, an ambush in the
pines, and the Ember Gate. Every activation runs in speed order, shown on
the turn-order strip at the top of the screen.

- **Forecast before you commit** — hover any foe to see hit chance, damage,
  crit chance, cover bonuses and whether the counterattack would kill you.
  A miss tells you why ("pine forest cover").
- **Terrain that changes the plan** — forests and forts blunt attacks, hills
  extend bow and spell range, the river forces you through the bridge.
- **Five signature abilities** — Shield Bash (shove + stun), Piercing Line,
  Arrow Volley, Ember Nova and Mend, each on its own cooldown.
- **An enemy that thinks** — wolves hunt the wounded, raiders keep their
  distance, and everyone prefers cover; the purple threat overlay (T) shows
  every tile a foe could strike next.
- **A campaign that ends** — three chapters, a growing squad, victory and
  defeat screens with battle statistics.

## Controls

- Mouse — move, attack, abilities, panel buttons
- Arrows / WASD — cursor · Enter — confirm · Esc — back / undo move
- 1 attack · 2 ability · Space wait · Tab next foe · T threat · M mute

All art is drawn in code on a canvas and every sound is synthesized with
WebAudio — no assets, no libraries, no network requests.

## Run it

Static files under `game/`; any static server works:

```sh
node serve.ts        # then open http://localhost:8080
```

`node main.ts` hands the entry in: it copies `game/` and `screenshots/`
to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with
the vendored make.fun library in `vendor/makefun-game.ts`.

Screenshots were taken from the real game in headless Chromium using the
built-in `?shot=battle|nova|enemy|victory&seed=7` staging parameters
(see `shots.json`).

---

<sub>Entered on [make.fun](https://make.fun/?ref=jjjtrhgb&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
