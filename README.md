# Morning Star 69K

An unofficial standalone Windows prototype using original skirmish rules and the supplied miniatures. Requires WebView2 and WebGL 2. No Maelstrom installation or online service is required.

[Asset inventory and rebuild guide](ASSETS.md) · [Player guide](#play) · [Development](#development) · [Screenshots and radio preview](previews/) · [License](#license)

![Tactical fire preview in Cinder Reach](previews/Fire%20Preview.jpg)

| Combat feedback & popups | Battle setup |
| --- | --- |
| ![Floating damage popup and shield pips](previews/Combat%20Popup.jpg) | ![New battle setup screen](previews/Setup.jpg) |

## Version 0.13.0

Added **WASD / Arrow key camera panning** (hold **Shift** for faster movement), tactical fire previews with expected damage and splash counts, floating combat popups, unit/order hotkeys, AI role/Sudden Death/ability fixes, non-blocking internet tunnel startup, and explicit guest **Accept rematch** consent before the ready-check timer starts.

Open **Morning Star 69K.exe** to create a battle. Choose the scenario, miniatures, weather and squads before any battlefield loads. **Local play** offers solo, hotseat and spectator modes. **Host 1v1** opens a lobby for a friend. The circular arrow in battle creates a new engagement.

### Internet play

1. Select **Host 1v1 → Internet** and set the battlefield. Choose **Create lobby**. The Copy button unlocks after a short delay to allow the new address to become available. If the guest gets an address lookup error, wait a minute and reopen the same full invitation.
2. Use **Copy link** and send the complete private invite to one friend. The guest opens it in a current WebGL 2 browser with cookies enabled. The host plays blue. The guest plays orange.
3. The guest previews the mission and presses **Join lobby**. Both players now have 60 seconds to lock their own squad. Press **Ready**. The match starts automatically when both are ready. You may unready before your opponent locks in.
4. At zero, the only ready player wins by forfeit. If neither is ready the lobby expires with no winner. The timer applies to setup only. The host can end hosting from the lobby or the radio button during a game. A proposed rematch starts another ready check for the same two players.

The host runs the match on this PC. Internet mode starts a [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) for the guest listener. This temporary development service depends on Cloudflare availability and routes guest traffic through Cloudflare. Keep the link private. Anyone with it can try to claim the seat before your friend does. A guest reconnects using the same browser profile and original link. The host control link stays local. Closing the host app ends the game and the temporary tunnel. No account or router changes are required for this mode.

The [open-source cloudflared helper](https://github.com/cloudflare/cloudflared/releases) is installed outside the project at `%LOCALAPPDATA%\Morning Star 69K Tools\cloudflared.exe`. This build uses the Windows x64 executable from release 2026.12.2. For a new host PC install the helper there. Guests need only a browser. Removing that separate folder disables internet hosting. Local play and LAN work without it.

For **Local network or VPN**, both devices must share a trusted private network. Use the host's private IPv4 address on the chosen adapter. LAN serves unencrypted HTTP on TCP 47821. The old **Host LAN.cmd** shortcut preselects this option.

### Squad builder

Each built-in army fields one leader, one support model, one precision specialist, one close combat specialist and one vehicle. Select **Edit squad** for either side in local play. In a lobby each player controls their own roster. Pick one of four presets or choose individual profiles within 100 points. Both sides reuse existing miniatures, so check the role and weapon on the unit panel. Faction packs use their own complete five-model rosters at a fixed 100 points.

For example, patrol armor costs five fewer points than heavy armor. Spend those five to replace a gunner with an engineer. The engineer grants each other model one shield point. A medic adds one health to each other infantry model. Signals extends the range of other ranged infantry by two inches. These are one-time deployment bonuses, with no extra actions or recovery each turn.

Damage uses shield, armor, then health. Each filled pip absorbs one damage. Excess carries through. Cover and the Bulwark's passive defense can remove direct hits first. The combat log shows damage by layer. Commanders and vehicles have both layers, while ordinary infantry have one. A model is out at zero health.

**Design references.** The [army-building overview](https://www.warhammer-community.com/en-gb/articles/z6UkH6T3/how-army-building-works-in-the-new-edition-of-warhammer-40000/) and [starter army example](https://www.warhammer-community.com/en-gb/articles/mveiuxck/starting-an-astra-militarum-army-in-warhammer-40000-everything-you-need-to-know-from-painting-to-lore/) illustrate the tradeoff between leadership, movement and fire support. [BattleTech’s damage rules](https://battletech.com/wp-content/uploads/2025/07/BattleTech-A-Game-of-Armored-Combat-Rulebook-1st-SLDF-Print.pdf#page=32) illustrate damage carrying from an outer layer to an inner one. Morning Star uses one set of pips per model and its own costs and abilities. Point values are an initial balance pass.

### Battle length

Standard starts at **10 rounds**. Skirmish starts at 5 and Extended at 20. Custom sets an exact limit from 1 to 99. Annihilation disables objectives, scoring and the round limit. Eliminate the other army to win.

**Adjust for map size** is on by default for presets. The setup screen and guest lobby show the final number of rounds. Switch it off for a fixed 5, 10 or 20 rounds. The allowance estimates how many extra 6-inch infantry moves it takes to reach scoring range compared with the 30-inch battlefield. Siegebreak also accounts for the trip to the opposing HQ. Both players move each round, so the allowance counts one side’s journey. It does not predict terrain detours or individual squad movement.

| Battlefield format | Standard relay or flag | Standard Siegebreak |
| --- | ---: | ---: |
| Kill Team | 10 | 10 |
| Patrol, Combat Patrol | 11 | 11 |
| Breakthrough, Boarding Actions | 11 | 12 |
| Incursion, Strike Force | 12 | 13 |
| Onslaught | 13 | 15 |

**Sudden Death** is on by default for scored missions. A tie at the limit extends play by full rounds until one side leads after orange ends its turn. Scores and flag progress carry forward. With Sudden Death off, a tie ends the battle in a draw. Elimination still wins immediately.

### Missions

| Mission | How to score at round end |
| --- | --- |
| Relay control | 1 VP for each controlled relay |
| Raise the standard | Hold a flag at two consecutive round ends for 2 VP, then earn 2 VP per uninterrupted round. A tie or loss breaks the streak. |
| Siegebreak | Defend HQ 1 as blue or HQ 2 as orange. The central link earns 1 VP. The enemy HQ earns 2 VP, then 4 VP per consecutive hold. |

A majority within three inches controls an objective. A commander counts twice. The outline shows current control and the bar shows consecutive round-end holds. Ties score nothing. Eliminate the opposing force to win immediately, or lead on points after the last round.

**Faction packs** are optional. Keep the [packs folder](packs/README.md) beside the executable to play the Tin Union sample. It includes a custom robot commander, a synthesized discharge, and five profiles. Four profiles use the existing collection models. Drop a new faction folder into packs/ and restart the game. The host supplies the active pack media to invited players. The two built-in sides work without a packs folder.

In **New Battle → Miniatures**, the host can choose Frontline (battle tanks, default), Siege (heavy armor), Outriders (walker and buggy), Ironclad (walker and battlewagon), or Classic (original figures). Both seats see the same collection. These are visual variants. The unit names, weapon rules, movement, collision radii and scoring stay the same even when the visible equipment changes.

**Commanders** are configured in New Battle or from the radio icon on the top bar. Choose either side against the computer, two local players, or Computer vs Computer with independent difficulty settings and Pause / Resume. An open dialog also holds CPU turns. Blue takes the first turn. Local choices persist through a battlefield reload in this session. Hosted battles retain separate human seats.

**Difficulty** changes decision making only. Easy varies its movement and targets and skips blast. Medium advances on assigned relays and looks for weakened enemies. Hard evaluates shot opportunities, cover and contested relays. Magnus compares orders across the force, weighs incoming fire and prioritizes key units. No difficulty changes the dice.

**The balanced preset** includes a commander worth two models at a relay, a four-die gunner, a marksman hitting on 3+, an assault specialist gaining two dice within 8 inches and one armored vehicle per side. Rampart and Scrappa have 1.55-inch collision radii and four-die guns. Anti-tank obstacles stop vehicles. Craters on Gale Steppe and Last Avenue absorb one direct hit for infantry. Only Frostwatch, Last Avenue and Tidebreak use tank traps. The trench model is reserved for future maps. Cinder Reach wrecks block movement and fire. Amber Vault has three river bridges. Water blocks movement and permits shooting.

The new infantry use procedural torso motion and recoil. Their meshes have no skeletons, so legs and walker joints do not step independently. Movement interpolates between hexes. Classic retains separate helmet and turret articulation. Plants respond to wind.

Rain and snow wrap around the camera and fade at the edge of the local precipitation field. Weather blends over eight seconds, including changes interrupted by a new round. Small wind-driven standards mark the two deployment ends, away from the braziers. Objective pennants rise as consecutive holds accumulate. Distant explosions accompany the radio and gunfire ambience. Buildings and trees stay visible when the camera orbits behind them. Use the overhead view if cover obstructs the camera.

**Field radio** plays brief orders at deployment and the first orange turn. Each side can report its first relay capture while it still holds a relay. Both channels are audible to both players. Calls use alternate recordings and a single receiver, with quiet switch clicks around each message. Adjust Radio for calls and clicks. Ambience controls the four rotating traffic loops and a single faint intercepted conversation at the start of round two. Muting or finishing a battle stops all radio audio.

Frostwatch and Amber Vault have continuous terrain. Ridges, rock formations and dense woods block movement and shooting. The two ravines cut into the flanks stop movement but allow shots across them. The remaining playable ground is level. Tank tracks are cosmetic and follow a clear route through the snow.

**Environments** share the approach choices Front line, Reverse flank and Choke points. The first uses the local terrain layout, the second mirrors the cover and the third compresses the lanes. The previews represent a typical deployment.

| Environment | Terrain |
| --- | --- |
| [Cinder Reach](public/scenes/0.jpg) | Industrial wharves, wrecks, refinery tanks and cranes |
| [Amber Vault](public/scenes/1.jpg) | Sandstone ruins, river and three crossings |
| [Frostwatch](public/scenes/2.jpg) | Snowbound outpost with timber bunkers and pines |
| [Sporefall](public/scenes/3.jpg) | Giant fungi, pools and luminous drifting spores |
| [Gale Steppe](public/scenes/4.jpg) | Windswept grass and twisted trees |
| [Basalt Rift](public/scenes/5.jpg) | Volcanic columns and lava channels |
| [Last Avenue](public/scenes/6.jpg) | Shattered high-rises, exposed girders and an open boulevard |
| [Verdant Maw](public/scenes/7.jpg) | Tropical canopy and hanging vines |
| [Ironwood](public/scenes/8.jpg) | Temperate woodland and copper foliage |
| [Tidebreak](public/scenes/9.jpg) | Island runway, radar, supply piers and surf |

**Weather** is the button under the mission name. Auto selects conditions and intensity at deployment and each new round, weighted by environment. The host can switch to clear skies, fog, smoke, rain, thunderstorms or snow without resetting the match. Choose Light, Medium or Heavy when applicable. Conditions are shared by both seats. Particle motion, thunder timing and lightning are rendered locally. Weather affects presentation only. Rain and delayed thunder use the Ambience volume. To suppress lighting flashes, check Reduce lightning flashes on this device or enable reduced motion in your OS.

**Miniatures** use 19 optimized binary glTF 2.0 (.glb) models in public/miniatures. The renderer loads the ten models required for the current battle, adjusts their scale, grounds them on the bases and tints human armor blue. Classic provides a fallback if a model fails to load.

To regenerate the game copies after npm ci, run `node tools/miniatures.mjs` before building. The source folder is only required for regeneration.

**Classic** uses two pipelines. The Orks are static binary glTF 2.0 (.glb) meshes in public/boy.glb and public/boss.glb. Blender converted the supplied STLs. The four armored figures are generated as Three.js BufferGeometry by armor.js. They are not saved as standalone model files. The tabletop adds the bases and paint at runtime.

**Movement** snaps to one-inch hex centers for all players and the CPU. Press **G** or use the hexagon to show or hide the lines. Select Move to preview legal destinations in pale cyan. The hovered hex lights up cyan when legal and red otherwise. Distance and line-of-sight checks use straight tabletop distances. Terrain, occupied bases, the board edge and the unit's remaining movement constrain available choices.

**New battle** offers eight battlefield formats, with the longer dimension horizontal. Kill Team (30 × 22 inches) is the default. Combat Patrol is 44 × 30, Incursion and Strike Force are both 60 × 44, Onslaught is 90 × 44 and Boarding Actions is 55.4 × 47.8. Patrol is 36 × 26 and Breakthrough is 52 × 36. All formats use ten figures. The size selection estimates hexes by area. Partial edge cells and unit footprints reduce the usable center count. Use --medium or --large for Combat Patrol or Incursion at launch.

**Audio** starts on first interaction. The sliders icon beside the speaker opens the mixer. Master, Music, Combat, Voices, Radio, Ambience and Interface levels are independent. The speaker toggles all sound. The mixer also offers a soundtrack selector, pause and next track. The five main tracks play in order followed by their alternates. Each player controls their own music and levels, which persist in that browser. The host embeds the ten supplied music files and serves tracks to players with a valid table link.

The [26 original sound effects and 17 radio files](effects/) include clips and custom mixes from the [ElevenLabs Sound Effects library](https://elevenlabs.io/sound-effects). See [source credits](effects/SOURCES.md). Combat grunts are stock effects. The radio dialogue uses your four designed ElevenLabs voices. The flyover combines jet and science-fiction audio, and the distant battle combines gunfire and artillery. No ElevenLabs connection is needed during play. The music and effects are bundled at build time. Confirm permissions before redistributing the package.

The four Classic armored infantry builds in armor.js replace the Epic-scale figures used in the first prototype. The two supplied Ork sculpts use contour shading and individual paint schemes from ork.js. The dock scenery in foundry.js and water and grid shaders in surface.js run entirely in Three.js. Use F to inspect a selected figure. Terrain stays visible from all angles.

## Play

Open **Morning Star 69K.exe**. Keep its console open. Closing the application ends the in-memory battle.

- The default puts you in charge of the Marines against Medium Orks. Use the radio icon to switch commanders during a local match.
- For two devices, see [Internet play](#internet-play) for internet and private network hosting.
- **WASD / Arrow keys** (hold **Shift** for faster movement) pan across the battlefield. Drag to orbit, right-drag to pan, scroll to zoom. F inspects your miniature and H resets. The right toolbar includes overhead view and marker controls.
- Select Vanguard, click Fire, then hover or click Klaw Boss. The target line previews dice, hit threshold, modifiers, expected damage and splash hits; impacts pop floating damage numbers and the history shows the roll. Choose Move and click a clear point toward B. Each model gets one move and one attack in either order. The two roster dots show remaining actions. End Turn passes control.
- Hotkeys: **Tab / Shift+Tab** or **1–5** select friendly units, **M** Move, **Q** Fire, **B** Blast, **E** End turn, **G** hex grid, **F** inspect miniature, **H** reset camera, **Esc** cancel order.
- The question mark explains victory and splash damage. Click the scroll to review the last 30 actions. The circular arrow offers a confirmed restart.

## Rules and scope

The skirmish uses model centres, 0.445-inch infantry base radii, straight movement with clearance and rectangular obstructions. Loose rubble is decorative. The range circle shows maximum reach. Firing labels check distance and terrain. The CPU samples paths toward designated relays and prioritizes wounded visible targets.

The supplied Core Rules sections 06.01 and 13.07 distinguish model visibility from terrain effects. Inspecting a deployed model from another angle does not grant a shot. The source uses a 1 mm line between parts of models and additional terrain rules. Our centre-line test is a simplification. This prototype omits hidden information, official points and profiles, persistent saves and matchmaking.

For reference play, start with the chosen mission, core rules, applicable updates, and the profiles and army rules for the two forces. Check points and force restrictions if the format uses them. Skip unrelated factions and mission packs. The supplied Universal Rules Updates v1.1 gives 26 August 2026 for matched play. Check the [official downloads](https://www.warhammer-community.com/en-gb/downloads/warhammer-40000/) for newer revisions. Neither PDF is bundled or needed to launch.

## Development

Rust owns match state, dice, seats and revisions in src/game.rs and src/main.rs. An embedded server serves the same Vite bundle to Tauri 2 and browser guests. The web client lives in src/client/. Three.js renders the board in scene.js. main.js binds controls, audio, polling and the HUD.

From the project directory with Node, Rust and Windows Tauri prerequisites installed, run these commands in sequence.

    npm ci
    npm run build
    cargo test
    cargo test --release sample_pacing -- --ignored --nocapture
    cargo build --release
    node tools/collections.mjs target/release/morning-star-69k.exe
    node tools/check.mjs target/release/morning-star-69k.exe
    node tools/sound-grid.mjs target/release/morning-star-69k.exe
    node tools/weather.mjs target/release/morning-star-69k.exe
    node tools/worlds.mjs target/release/morning-star-69k.exe
    node tools/precipitation.mjs target/release/morning-star-69k.exe
    node tools/blend.mjs
    node tools/commanders.mjs target/release/morning-star-69k.exe
    node tools/terrain.mjs target/release/morning-star-69k.exe
    node tools/launch.mjs target/release/morning-star-69k.exe
    node tools/lan.mjs target/release/morning-star-69k.exe

The browser tests use Edge. The LAN test briefly opens the LAN listener and uses two browser contexts on this PC. Use npm start for development. Pass --server for browser-only hosting, --lan to preselect LAN setup or --quick to skip setup for a local default battle. Add --timeout to the LAN test to check a full 60-second forfeit. Add --internet to exercise a real temporary Cloudflare guest link instead of LAN.

## Model credits

The new sets adapt the supplied Orks_vs_Humans models with mesh simplification, texture compression and runtime coloring. See [miniature credits](public/miniatures/CREDITS.txt). The two painted sniper files were excluded because the source notes flag a no-derivatives restriction. Only one copy of each karskin vehicle was imported.

The following licence descriptions come from the supplied archives. Keep credits and applicable licences with adapted geometry. Distribution rights have not been independently verified.

- [Pootmann • Retro 40k Epic Pack](https://www.thingiverse.com/thing:7271286), Creative Commons Attribution ShareAlike. Legacy v0.1 assets only. Single figures isolated from Deathwatch, tactical squad and Terminators, scaled, smoothed and converted to guard, rifle and heavy GLBs.
- [UniForge • PLASMA ORKS Boyzs 001](https://www.thingiverse.com/thing:7345971), Creative Commons Attribution ShareAlike. The boy GLB uses the unsupported print mesh.
- [KolonelCrack • Ultra Hulky Mega Ork Nob](https://www.thingiverse.com/thing:4378737), Creative Commons Attribution. The boss GLB uses Double Klaw Git Nob.
- [karskin • Ork big trakkk](https://www.thingiverse.com/thing:5394430) and [Scrapt Tank](https://www.thingiverse.com/thing:4973645), Creative Commons Attribution NonCommercial.

Both Classic Orks were voxel remeshed, simplified, scaled, smoothed and converted to GLB. The original GLBs receive procedural colours and display bases at runtime. Rebuild via Blender 5.2 in background factory mode with --python tools/convert.py from this folder with the archives in source-assets/print-archives. Fonts are Barlow, Barlow Condensed and IBM Plex Mono. Icons are from Lucide.

## License

The original source code, build scripts, and documentation are released under the [MIT License](LICENSE). Third-party assets included in the repository—miniature models (`public/miniatures/`, `public/*.glb`, including CC BY, CC BY-SA, and CC BY-NC adaptations), sound effects and field radio audio (`effects/`), and music (`music/`)—are **not** covered by the MIT License and retain their respective licenses and restrictions. See [ASSETS.md](ASSETS.md), [public/miniatures/CREDITS.txt](public/miniatures/CREDITS.txt), and [effects/SOURCES.md](effects/SOURCES.md) before redistributing.


