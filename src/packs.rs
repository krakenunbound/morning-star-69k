use super::{Game, Order};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{collections::BTreeMap, fs, io, path::Path};

// Only the host reads local files. Guests receive the evaluated profiles and
// can request only declared, validated media from the two active rosters.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Manifest {
    version: u8,
    name: String,
    units: [Profile; 5],
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Profile {
    name: String,
    role: Role,
    weapon: String,
    hp: i32,
    speed: f32,
    range: f32,
    dice: i32,
    hit: i32,
    model: Option<String>,
    shot: Option<String>,
}

#[derive(Deserialize, Copy, Clone, PartialEq)]
enum Role {
    Commander,
    Gunner,
    Marksman,
    Assault,
    Armor,
}
impl Role {
    fn label(self) -> &'static str {
        match self {
            Self::Commander => "Commander",
            Self::Gunner => "Gunner",
            Self::Marksman => "Marksman",
            Self::Assault => "Assault",
            Self::Armor => "Armor",
        }
    }
}

#[derive(Deserialize)]
pub struct Request {
    squads: Option<[super::roster::Squad; 2]>,
    factions: Option<[String; 2]>,
    #[serde(flatten)]
    order: Order,
}

type Media = (&'static str, Vec<u8>);
struct Pack {
    data: Manifest,
    files: BTreeMap<String, Media>,
}

#[derive(Default)]
pub struct Catalog {
    packs: BTreeMap<String, Pack>,
    active: [String; 2],
    art: Vec<String>,
}

fn label(s: &str, max: usize) -> bool {
    !s.is_empty()
        && s.len() <= max
        && s.trim() == s
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b" .-".contains(&b))
}

fn slug(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 48
        && s.bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b"-_".contains(&b))
}

fn check(ok: bool, reason: &'static str) -> io::Result<()> {
    if ok {
        Ok(())
    } else {
        Err(io::Error::new(io::ErrorKind::InvalidData, reason))
    }
}

fn file(dir: &Path, name: &str, max: usize) -> io::Result<Vec<u8>> {
    let path = dir.join(name);
    let meta = path.symlink_metadata()?;
    check(
        meta.is_file() && path.canonicalize()?.parent() == Some(dir),
        "media must be a plain file inside its pack",
    )?;
    check(meta.len() <= max as u64, "file exceeds pack budget")?;
    fs::read(path)
}

// A GLB can reference external URLs even if it looks like one binary file.
// Require one self-contained, static, single-primitive mesh.
fn valid_glb(bytes: &[u8]) -> bool {
    if bytes.len() < 20
        || &bytes[..8] != b"glTF\x02\0\0\0"
        || &bytes[16..20] != b"JSON"
        || u32::from_le_bytes(bytes[8..12].try_into().unwrap()) as usize != bytes.len()
    {
        return false;
    }
    let n = u32::from_le_bytes(bytes[12..16].try_into().unwrap()) as usize;
    if n > 1024 * 1024 || n + 20 > bytes.len() {
        return false;
    }
    let Ok(v) = serde_json::from_slice::<Value>(&bytes[20..20 + n]) else {
        return false;
    };
    fn embedded(v: &Value) -> bool {
        match v {
            Value::Object(o) => !o.contains_key("uri") && o.values().all(embedded),
            Value::Array(a) => a.iter().all(embedded),
            _ => true,
        }
    }
    embedded(&v)
        && v["meshes"].as_array().is_some_and(|a| a.len() == 1)
        && v["meshes"][0]["primitives"]
            .as_array()
            .is_some_and(|a| a.len() == 1)
        && v["meshes"][0]["primitives"][0]["attributes"]["NORMAL"].is_number()
        && v.get("skins").is_none()
}

fn load_pack(dir: &Path, mut budget: usize) -> io::Result<Pack> {
    let data: Manifest = serde_json::from_slice(&file(dir, "faction.json", 16384)?)?;
    check(
        data.version == 1 && label(&data.name, 12),
        "unsupported version or invalid faction name",
    )?;
    let mut files = BTreeMap::new();
    for (i, profile) in data.units.iter().enumerate() {
        check(
            (i == 4) == (profile.role == Role::Armor),
            "only the last unit can be Armor and it must be Armor",
        )?;
        check(
            label(&profile.name, 14)
                && label(&profile.weapon, 22)
                && !data.units[..i].iter().any(|u| u.name == profile.name)
                && (1..=12).contains(&profile.hp)
                && (2.0..=12.0).contains(&profile.speed)
                && (4.0..=40.0).contains(&profile.range)
                && (1..=6).contains(&profile.dice)
                && (2..=6).contains(&profile.hit),
            "invalid profile label, duplicate unit name or stat out of bounds",
        )?;
        for (media, is_model) in [(&profile.model, true), (&profile.shot, false)] {
            let Some(name) = media else { continue };
            let (stem, ext) = name.split_once('.').unwrap_or_default();
            check(
                slug(stem)
                    && if is_model {
                        ext == "glb"
                    } else {
                        matches!(ext, "wav" | "mp3")
                    },
                "invalid media filename",
            )?;
            if files.contains_key(name) {
                continue;
            }
            let bytes = file(
                dir,
                name,
                budget.min(if is_model { 24 << 20 } else { 2 << 20 }),
            )?;
            budget -= bytes.len();
            let mime = match ext {
                "glb" if valid_glb(&bytes) => "model/gltf-binary",
                "wav" if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WAVE") => {
                    "audio/wav"
                }
                "mp3"
                    if bytes.starts_with(b"ID3")
                        || (bytes.first() == Some(&255)
                            && bytes.get(1).is_some_and(|x| x & 224 == 224)) =>
                {
                    "audio/mpeg"
                }
                _ => {
                    return Err(io::Error::new(
                        io::ErrorKind::InvalidData,
                        "invalid or unsupported media",
                    ))
                }
            };
            files.insert(name.clone(), (mime, bytes));
        }
    }
    Ok(Pack { data, files })
}

impl Catalog {
    pub fn load() -> Self {
        let Ok(exe) = std::env::current_exe() else {
            return Self::default();
        };
        let Some(dir) = exe.parent() else {
            return Self::default();
        };
        let adjacent = dir.join("packs");
        // Development builds normally run from target/debug or target/release.
        if !adjacent.is_dir()
            && dir
                .parent()
                .and_then(Path::file_name)
                .is_some_and(|n| n == "target")
        {
            if let Some(root) = dir
                .ancestors()
                .nth(2)
                .filter(|p| p.join("Cargo.toml").is_file())
            {
                return Self::scan(&root.join("packs"));
            }
        }
        Self::scan(&adjacent)
    }
    fn scan(dir: &Path) -> Self {
        let mut catalog = Self::default();
        let Ok(root) = dir.canonicalize() else {
            return catalog;
        };
        let Ok(entries) = root.read_dir() else {
            return catalog;
        };
        let mut paths: Vec<_> = entries
            .flatten()
            .filter(|e| e.file_type().is_ok_and(|t| t.is_dir()))
            .map(|e| e.path())
            .collect();
        paths.sort();
        let mut budget = 192 << 20;
        for path in paths {
            let Some(id) = path.file_name().and_then(|s| s.to_str()) else {
                continue;
            };
            if !slug(id) || catalog.packs.len() >= 32 || !path.join("faction.json").is_file() {
                continue;
            }
            let Ok(dir) = path.canonicalize() else {
                continue;
            };
            if dir.parent() != Some(root.as_path()) {
                continue;
            }
            match load_pack(&dir, budget) {
                Ok(pack) => {
                    for (_, bytes) in pack.files.values() {
                        budget -= bytes.len();
                    }
                    catalog.packs.insert(id.to_owned(), pack);
                }
                Err(e) => eprintln!("Skipping faction {id} ({e})"),
            }
        }
        catalog
    }
    pub fn media(&self, key: &str) -> Option<&Media> {
        let (id, name) = key.split_once('/')?;
        if !self.active.iter().any(|a| a == id) {
            return None;
        }
        self.packs.get(id)?.files.get(name)
    }
    pub fn apply(
        &mut self,
        game: &mut Game,
        request: Request,
        host: bool,
        lan: bool,
    ) -> Result<(), &'static str> {
        let reset = host && request.order.action == "reset";
        let selection = request.factions.as_ref().unwrap_or(&self.active);
        if reset
            && selection
                .iter()
                .any(|id| !id.is_empty() && !self.packs.contains_key(id))
        {
            return Err("Faction unavailable. Choose an installed pack.");
        }
        let mut squads = request.squads.unwrap_or(game.squads);
        if request.squads.is_none() {
            for i in 0..2 {
                if !selection[i].is_empty() {
                    squads[i] = [0; 5];
                }
            }
        }
        if reset && !(0..2).all(|i| super::roster::valid(&squads[i], &selection[i])) {
            return Err("Choose a legal squad within 100 points.");
        }
        game.apply(request.order, host, lan)?;
        if !reset {
            return Ok(());
        }
        if let Some(ids) = request.factions {
            self.active = ids;
        }
        self.equip(game);
        super::roster::equip(game, squads);
        Ok(())
    }
    pub fn available(&self, id: &str) -> bool {
        id.is_empty() || self.packs.contains_key(id)
    }
    pub fn deploy(&mut self, scenario: &super::Scenario) -> Game {
        let mut game = scenario.deploy();
        self.active = scenario.factions.clone();
        self.equip(&mut game);
        super::roster::equip(&mut game, scenario.squads);
        game
    }
    fn equip(&mut self, game: &mut Game) {
        self.art = game.units.iter().map(|u| u.name.clone()).collect();
        for (team, id) in self.active.iter().enumerate() {
            let Some(pack) = self.packs.get(id) else {
                continue;
            };
            for (u, p) in game
                .units
                .iter_mut()
                .filter(|u| u.team == team)
                .zip(&pack.data.units)
            {
                u.name.clone_from(&p.name);
                u.role = p.role.label();
                u.weapon.clone_from(&p.weapon);
                u.hp = p.hp;
                u.max = p.hp;
                u.dice = p.dice;
                u.hit = p.hit;
                u.speed = p.speed;
                u.range = p.range;
            }
        }
        if let Some(pack) = self.packs.get(&self.active[0]) {
            game.log[0] = format!("Deployment complete · {} advance first", pack.data.name);
        }
        game.update_control();
    }
    pub fn options(&self) -> Value {
        Value::Array(
            self.packs
                .iter()
                .map(|(id, p)| json!({"id":id,"name":p.data.name}))
                .collect(),
        )
    }
    pub fn snapshot(&self, game: &Game) -> Value {
        let mut state = json!(game);
        state["factions"] = json!(self.active);
        state["packs"] = self.options();
        for (team, id) in self.active.iter().enumerate() {
            let Some(pack) = self.packs.get(id) else {
                continue;
            };
            for ((i, _), p) in game
                .units
                .iter()
                .enumerate()
                .filter(|(_, u)| u.team == team)
                .zip(&pack.data.units)
            {
                let view = &mut state["units"][i];
                view["art"] = json!(self.art[i]);
                for (field, media) in [("packModel", &p.model), ("packShot", &p.shot)] {
                    if let Some(name) = media {
                        view[field] = json!(format!("/pack-media/{id}/{name}"));
                    }
                }
            }
        }
        state
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn reset(rev: u64, a: &str, b: &str) -> Request {
        serde_json::from_value(json!({"action":"reset","rev":rev,"factions":[a,b]})).unwrap()
    }

    #[test]
    fn bundled_example_loads_if_installed() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("packs");
        if !dir.join("tin-union/faction.json").exists() {
            return;
        }
        let mut catalog = Catalog::scan(&dir);
        let mut game = Game::new();
        let rev = game.rev;
        catalog
            .apply(&mut game, reset(rev, "tin-union", ""), true, false)
            .unwrap();
        assert_eq!(game.units[0].name, "Foreman IX");
        assert_eq!(
            catalog.media("tin-union/foreman.glb").unwrap().0,
            "model/gltf-binary"
        );
        assert_eq!(catalog.media("tin-union/arc.wav").unwrap().0, "audio/wav");
    }

    #[test]
    fn reject_bad_ids_and_injection() {
        for bad in ["..", "../x", "file:", r"a\b", "a.b", "A"] {
            assert!(!slug(bad));
        }
        for bad in ["<tag>", "quote\"", "&amp;", "new\nline", ""] {
            assert!(!label(bad, 14));
        }
        assert!(!valid_glb(b"glTF"));
        let mut game = Game::new();
        let mut table = Catalog::default();
        let rev = game.rev;
        assert!(table
            .apply(&mut game, reset(rev, "bad", ""), true, false)
            .is_err());
        assert_eq!(game.rev, rev);
    }

    #[test]
    fn roster_is_host_controlled_and_reset_restores_defaults() {
        let mut catalog = Catalog::default();
        let data = Manifest {
            version: 1,
            name: "Gears".into(),
            units: std::array::from_fn(|i| Profile {
                name: format!("Drone {i}"),
                role: if i == 4 { Role::Armor } else { Role::Assault },
                weapon: "Arc".into(),
                hp: 6,
                speed: 6.,
                range: 19.,
                dice: 4,
                hit: 3,
                model: None,
                shot: Some("test.wav".into()),
            }),
        };
        let files = BTreeMap::from([("test.wav".into(), ("audio/wav", vec![0]))]);
        catalog.packs.insert("gears".into(), Pack { data, files });
        let mut game = Game::new();
        let rev = game.rev;
        assert!(catalog.media("gears/test.wav").is_none());
        assert!(catalog
            .apply(&mut game, reset(rev, "gears", ""), false, true)
            .is_err());
        catalog
            .apply(&mut game, reset(rev, "", "gears"), true, true)
            .unwrap();
        assert_eq!(game.units[0].name, "Vanguard");
        assert_eq!(game.units[4].name, "Drone 0");
        assert_eq!(game.units[4].role, "Assault");
        assert_eq!((game.units[4].shield, game.units[4].armor), (0, 1));
        assert_eq!((game.units[9].shield, game.units[9].armor), (1, 1));
        assert_eq!(game.units[9].role, "Armor");
        assert_eq!(game.units[9].max, 6);
        assert_eq!(
            catalog.snapshot(&game)["units"][4]["packShot"],
            "/pack-media/gears/test.wav"
        );
        assert!(catalog.media("gears/test.wav").is_some());
        assert!(catalog.media("gears/../test.wav").is_none());
        catalog
            .apply(&mut game, reset(rev + 1, "", ""), true, true)
            .unwrap();
        assert_eq!(game.units[4].name, "Klaw Boss");
        assert_eq!((game.units[4].shield, game.units[4].armor), (1, 1));
        assert!(catalog.media("gears/test.wav").is_none());
    }
    #[test]
    fn reset_without_squads_preserves_custom_squads() {
        let mut catalog = Catalog::default();
        let mut game = Game::new();
        let custom = [[0, 4, 0, 0, 1], [0, 3, 0, 0, 1]];
        let req: Request = serde_json::from_value(json!({
            "action": "reset",
            "rev": game.rev,
            "squads": custom
        }))
        .unwrap();
        catalog.apply(&mut game, req, true, false).unwrap();
        assert_eq!(game.squads, custom);
        assert_eq!(game.units[1].role, "Engineer");
        let rev = game.rev;
        catalog
            .apply(&mut game, reset(rev, "", ""), true, false)
            .unwrap();
        assert_eq!(game.squads, custom);
        assert_eq!(game.units[1].role, "Engineer");
    }
}
