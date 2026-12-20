# Faction packs

Put a folder such as `tin-union` inside `packs` beside the Windows executable. Restart the application, choose **New Battle**, then choose the faction in either the blue or red slot. The built-in factions remain the defaults. To remove a pack, move its folder out of `packs` while the app is closed. Cargo builds also check the project folder when no pack directory exists next to the binary.

The host supplies the roster and active models and sounds to invited LAN players. Only install assets from trusted sources that you have permission to share. No scripts, installers or online services are needed. Rejected packs are reported in the host console.

## Make a roster

Copy the [Tin Union example](tin-union/faction.json) to a new folder and change its faction name. Tin Union uses an original industrial robot commander and an arc discharge recording synthesized for the game. Its remaining slots use the miniature set chosen for that side. Its union agreement forbids unpaid overtime, except during round five.

Each folder contains a UTF-8 `faction.json` file of up to 16 KiB, plus optional media at the same level. Use lowercase letters, digits, underscores and hyphens for the folder and media stems, up to 48 characters. An example path is `packs/clockwork/leader.glb`. Display names may use English letters, digits, spaces, periods and hyphens.

| Field | Meaning |
| --- | --- |
| `version` | Set to 1. |
| `name` | Faction display name, up to 12 characters. |
| `units` | Four infantry profiles followed by one Armor profile, in deployment order. |

| Unit field | Values |
| --- | --- |
| `name`, `weapon` | A unique unit name up to 14 characters and a weapon name up to 22. |
| `role` | Commander counts twice at relays. Assault gains two dice within 8 inches. Gunner and Marksman use their listed weapon stats. Armor uses vehicle movement, cover and collision rules. |
| `hp` | Integer from 1 through 12. |
| `speed`, `range` | Move distance from 2 through 12 and weapon range from 4 through 40, in tabletop inches. |
| `dice`, `hit` | Attack dice from 1 through 6 and minimum successful roll from 2 through 6, integers. |
| `model` | Optional single-file GLB, up to 24 MiB. Use one static mesh, one primitive, normals, Y up, forward along +Z, with any textures embedded. No external references, skins or animations. The client fits it to the slot and applies its idle and recoil motion. |
| `shot` | Optional short WAV or MP3 weapon sound, up to 2 MiB. |

Omitting a media field keeps the built-in asset. Several profiles may reference one file. The host loads up to 32 packs in directory order and up to 192 MiB of declared media across the catalog. Files outside the active rosters are unavailable to network players. Restart after edits.
