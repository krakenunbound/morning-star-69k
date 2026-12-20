# Morning Star 69K · Asset and rebuild guide

Version 0.10.0 · [Play and controls](README.md#play) · [Armor comparison](previews/Armor%20Scale.jpg) · [Wide storm](previews/Wide%20Storm.jpg)

## What to keep

For play, open **Morning Star 69K.exe** on a Windows machine with WebView2 and WebGL 2. Keep **Host LAN.cmd** beside it for two-device play. Keep the optional [packs/](packs/README.md) folder next to the executable for add-on rosters and their media. The executable contains the browser client, miniatures, sounds and music. A running host serves the game to the invited browser.

For a complete project backup, copy this folder including **source-assets**, packs/, both checksum files, the source code, lockfiles and build configuration. **source-assets is ignored by Git.** A repository checkout alone will omit those originals. The private archive contains 518 files (3.58 GB), including restricted artwork and reference documents. Keep it out of public releases and outside public/ and dist/. Previous executables are in work/releases/.

## Game assets

| Path | Contents | Used by |
| --- | --- | --- |
| public/miniatures/ | 19 optimized binary glTF 2.0 models and credits | miniatures.js loads the selected set with Meshopt decoding |
| public/boss.glb and public/boy.glb | Two Classic Orks | scene.js and ork.js, including fallback |
| public/guard.glb, heavy.glb and rifle.glb | Legacy infantry | Preserved for comparison. Classic humans use armor.js |
| effects/ | 43 MP3 clips and source notes | audio.js and radio.js |
| music/ | Five main tracks and five alternates | Embedded separately in src/main.rs |
| public/scenes/ | Ten in-engine map previews | New battle |
| icons/, public/morning-star.png and public/favicon.ico | Application and browser icons | Tauri and Vite |

The client modules listed above live in src/client/. Three.js generates the Classic vehicles, terrain, weather, flags and fire from project code. npm supplies the bundled fonts, icons and rendering libraries. Vite places the web client and public assets in dist/. Rust embeds dist/ and music/. No external art folder, Blender installation or ElevenLabs session is required to play.

## Original files

All of these paths are under **source-assets/**. The original files outside the project were left in place.

| Folder | Files | Purpose |
| --- | ---: | --- |
| Orks_vs_Humans | 426 | Both collections, all 23 source GLBs, Blender scenes and backups, STLs, textures, renders, scripts and supplied credits. Excludes OptiX and Python caches |
| print-archives | 8 | Original Thingiverse ZIPs including both halves of the Epic pack |
| paint-references | 20 | Project-specific ComfyUI input PNGs, including clay renders and paint references |
| effects | 45 | Downloaded source clips including alternate takes and mix ingredients |
| radio | 9 | Original switch, intercept and distant traffic MP3s |
| dialogue | 8 | Two takes of each of four recorded directives |
| rules | 2 | Supplied core rules and update PDFs for private reference |

The archived third-party authoring scripts retain their original machine paths. Some require external AI workflows or Blender. They are preserved for provenance. The project importers in tools/ start from the finished GLBs or print archives and use local paths.

## Check a backup

Run from the project root with Node installed. The first command checks 94 game asset files. The second also checks the private archive. Each file is read and compared with its SHA-256 entry. Extra, missing or changed files fail the check.

    node tools/assets.mjs
    node tools/assets.mjs --sources

If a check fails, inspect the reported path and restore it from a known good copy. After deliberate asset changes, review the files before running `node tools/assets.mjs --record` to refresh assets.sha256. Add `--sources` only when deliberately updating the private inventory as well. The manifests cover public/, icons/, music/, effects/ and the private archive. They exclude optional packs, code, executables, work files and installed dependencies.

## Build or replace a miniature

1. Install Node, Rust and the Windows Tauri build prerequisites. Run `npm ci` in this folder.
2. For a normal build, skip conversion. To regenerate all 19 optimized miniatures, run `node tools/miniatures.mjs`. For a single model, run `node tools/miniatures.mjs source-assets/Orks_vs_Humans human_tank`. The importer overwrites the corresponding public/miniatures GLBs. Keep the source copies intact.
3. For a new sculpt, use a single textured mesh with normals and a base-color map. Add its source name in tools/miniatures.mjs, assign it to a unit in miniatures.js and set an infantry height if applicable. Check the front direction, base contact, paint, bounding box and credits. The current renderer applies procedural motion to a single mesh.
4. Only to regenerate Classic and legacy GLBs, run `blender --background --factory-startup --python tools/convert.py` from this directory using Blender 5.2. This overwrites five public GLBs.
5. Run `npm run build`, then `cargo test`, then `cargo build --release`. Close any running table before running tests that use port 47821. Run `node tools/collections.mjs target/release/morning-star-69k.exe` and `node tools/weather.mjs target/release/morning-star-69k.exe` separately. Inspect the resulting screenshots in work/.
6. After validation, back up the previous executable and copy target/release/morning-star-69k.exe to Morning Star 69K.exe. Refresh the affected asset inventory after reviewing intentional changes.

## Scale and weather

One hex center to its neighbor measures one tabletop inch. Infantry bases are 0.89 inches across. Armor uses a 3.10-inch circular movement footprint. The longest horizontal dimension of a tank model can reach 3.60 inches including its gun. Barrels and accessories may extend past the ring. These are gameplay approximations. The Rust host checks clearance, and the renderer uses the same radius for its rings. Changing art sets leaves weapon profiles and clearance unchanged.

Rain and snow repeat in world space around the camera. Their opacity fades before the particles wrap. Splash rings stay on the playable surface. For a visual check, select Heavy Storm, wait eight seconds, tilt toward the horizon and zoom out. Rain should continue across the foreground water and sky.

## Credits and restrictions

Read [model credits](public/miniatures/CREDITS.txt), the [supplied art notes](source-assets/Orks_vs_Humans/README.md) and [sound sources](effects/SOURCES.md) before sharing. The game excludes the two sniper variants and two duplicate vehicle exports. The sniper originals remain private. The supplied notes identify noncommercial vehicle assets and share-alike Ork models. Review permissions for the complete package before distribution.
