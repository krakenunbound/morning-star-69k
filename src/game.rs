#[path = "duration.rs"]
pub mod duration;
use duration::Duration;
#[path = "packs.rs"]
pub mod packs;
#[path = "roster.rs"]
pub mod roster;
use serde::{Deserialize, Serialize};
type Point = [f32; 2];
// Long edge runs along X. Distances remain Euclidean inches.
pub const FORMATS: [(&str, Point); 8] = [
    ("Kill Team", [30., 22.]),
    ("Combat Patrol", [44., 30.]),
    ("Incursion", [60., 44.]),
    ("Strike Force", [60., 44.]),
    ("Onslaught", [90., 44.]),
    ("Boarding Actions", [55.4, 47.8]),
    ("Patrol", [36., 26.]),
    ("Breakthrough", [52., 36.]),
];
const INFANTRY_RADIUS: f32 = 0.445;
const ARMOR_RADIUS: f32 = 1.55;
const ROW: f32 = 0.866_025_4;
fn centers([w, h]: Point) -> impl Iterator<Item = Point> {
    let rows = ((h / 2. - 1.) / ROW).floor() as i32;
    let cols = (w / 2.).ceil() as i32;
    (-rows..=rows)
        .flat_map(move |r| {
            (-cols..=cols).map(move |q| [q as f32 + (r & 1) as f32 * 0.5, r as f32 * ROW])
        })
        .filter(move |p| p[0].abs() <= w / 2. - 1.)
}
fn snap(size: Point, p: Point) -> Point {
    centers(size)
        .min_by(|a, b| dist(*a, p).total_cmp(&dist(*b, p)))
        .unwrap()
}
// Centre and half extents of solid structures, in tabletop inches.
const WALLS: [[f32; 4]; 6] = [
    [-5., -4., 2., 0.65],
    [5., 4., 2., 0.65],
    [-4., 5., 0.65, 1.6],
    [4., -5., 0.65, 1.6],
    [-10., 1., 1., 1.],
    [10., -1., 1., 1.],
];
#[derive(Clone, Serialize)]
pub struct Unit {
    name: String,
    mesh: &'static str,
    role: &'static str,
    weapon: String,
    dice: i32,
    hit: i32,
    radius: f32,
    team: usize,
    p: Point,
    shield: i32,
    max_shield: i32,
    armor: i32,
    max_armor: i32,
    hp: i32,
    max: i32,
    speed: f32,
    range: f32,
    moved: bool,
    fired: bool,
}
impl Unit {
    fn defenses(role: &str, mesh: &str) -> (i32, i32) {
        if mesh == "tank" || matches!(role, "Commander" | "Marshal" | "Raider") {
            (1, 1)
        } else if matches!(
            role,
            "Marksman" | "Scout" | "Sharpshooter" | "Medic" | "Engineer" | "Signals"
        ) {
            (1, 0)
        } else {
            (0, 1)
        }
    }
    fn durability(&self) -> i32 {
        self.shield + self.armor + self.hp
    }
    // Direct and splash damage use the same finite pools. Return actual loss,
    // excluding overkill, so the log always agrees with the remaining pips.
    fn take_damage(&mut self, mut hits: i32) -> String {
        let mut losses = Vec::new();
        for (pool, label) in [
            (&mut self.shield, "shield"),
            (&mut self.armor, "armor"),
            (&mut self.hp, "HP"),
        ] {
            let lost = hits.min(*pool);
            if lost > 0 {
                *pool -= lost;
                hits -= lost;
                losses.push(format!("−{lost} {label}"));
            }
        }
        losses.join(", ")
    }
    fn control(&self) -> i32 {
        match self.role {
            "Commander" | "Raider" => 2,
            "Marshal" => 3,
            _ => 1,
        }
    }
    fn attack_dice(&self, target: &Unit) -> i32 {
        self.dice
            + match self.role {
                "Assault" if dist(self.p, target.p) <= 8. => 2,
                "Sharpshooter" if !self.moved => 1,
                "Sapper" if target.mesh == "tank" => 2,
                _ => 0,
            }
    }
}
#[derive(Clone, Copy, Serialize, Deserialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Condition {
    Clear,
    Fog,
    Smoke,
    Rain,
    Storm,
    Snow,
}
#[derive(Clone, Copy, Serialize, Deserialize)]
pub struct Weather {
    pub kind: Condition,
    pub level: u8,
    pub auto: bool,
}
impl Weather {
    fn roll(scene: u8) -> Self {
        use Condition::*;
        let choices = match scene {
            1 => [Clear, Clear, Fog, Smoke, Smoke, Storm],
            2 => [Clear, Fog, Fog, Snow, Snow, Storm],
            3 | 7 => [Clear, Fog, Fog, Rain, Rain, Storm],
            6 => [Clear, Smoke, Smoke, Fog, Rain, Storm],
            9 => [Clear, Clear, Clear, Rain, Rain, Storm],
            4 => [Clear, Clear, Clear, Fog, Rain, Storm],
            5 => [Clear, Clear, Smoke, Smoke, Smoke, Storm],
            _ => [Clear, Fog, Smoke, Rain, Rain, Storm],
        };
        Self {
            kind: choices[rand::random_range(0..choices.len())],
            level: rand::random_range(1..=3),
            auto: true,
        }
    }
    fn choose(request: Option<Self>, scene: u8) -> Self {
        match request {
            Some(mut w) if !w.auto => {
                w.level = w.level.clamp(1, 3);
                w
            }
            _ => Self::roll(scene),
        }
    }
}
#[derive(Clone, Serialize, Deserialize)]
pub struct Scenario {
    #[serde(default)]
    pub duration: Duration,
    pub tier: u8,
    pub scene: u8,
    pub layout: u8,
    pub mission: u8,
    pub collection: u8,
    pub weather: Weather,
    pub factions: [String; 2],
    #[serde(default)]
    pub squads: [roster::Squad; 2],
}
impl Scenario {
    pub fn initial(tier: u8) -> Self {
        Self {
            tier,
            duration: Duration::default(),
            scene: 0,
            layout: 0,
            mission: 0,
            collection: 0,
            weather: Weather {
                kind: Condition::Clear,
                level: 2,
                auto: true,
            },
            factions: Default::default(),
            squads: Default::default(),
        }
    }
    pub fn valid(&self) -> bool {
        (self.tier as usize) < FORMATS.len()
            && self.scene < 10
            && self.layout < 3
            && self.mission < 3
            && self.collection < 5
            && self.duration.valid()
            && (0..2).all(|i| roster::valid(&self.squads[i], &self.factions[i]))
    }
    pub fn deploy(&self) -> Game {
        let mut game = Game::operation(self.tier, self.scene, self.layout, self.mission);
        game.collection = self.collection;
        game.configure_duration(self.duration);
        if !self.weather.auto {
            game.weather = Weather::choose(Some(self.weather), self.scene);
        }
        game
    }
}

#[derive(Serialize)]
pub struct Game {
    pub rev: u64,
    squads: [roster::Squad; 2],
    scene: u8,
    weather: Weather,
    pub turn: usize,
    round: u32,
    score: [u64; 2],
    units: Vec<Unit>,
    size: Point,
    tier: u8,
    layout: u8,
    mission: u8,
    duration: Duration,
    rounds: u32,
    // Signed consecutive round majorities. Blue is negative, orange positive.
    hold: [i8; 3],
    collection: u8,
    walls: Vec<[f32; 4]>,
    ground: Vec<(&'static str, [f32; 4])>,
    features: Vec<&'static str>,
    goals: [Point; 3],
    control: [i8; 3],
    blast: [bool; 2],
    winner: Option<i8>,
    log: Vec<String>,
    shot: Option<(Point, Point, bool, Vec<i32>)>,
}
#[derive(Deserialize)]
pub struct Order {
    duration: Option<Duration>,
    #[serde(default)]
    difficulty: Option<u8>,
    collection: Option<u8>,
    tier: Option<u8>,
    layout: Option<u8>,
    mission: Option<u8>,
    scene: Option<u8>,
    weather: Option<Weather>,
    rev: u64,
    action: String,
    #[serde(default)]
    unit: usize,
    #[serde(default)]
    target: usize,
    #[serde(default)]
    p: Point,
}
fn dist(a: Point, b: Point) -> f32 {
    (a[0] - b[0]).hypot(a[1] - b[1])
}
fn segment(a: Point, b: Point, c: Point) -> f32 {
    let [x, y] = [b[0] - a[0], b[1] - a[1]];
    let t = (((c[0] - a[0]) * x + (c[1] - a[1]) * y) / (x * x + y * y).max(0.00001)).clamp(0., 1.);
    dist(c, [a[0] + t * x, a[1] + t * y])
}
fn blocked(walls: &[[f32; 4]], a: Point, b: Point, r: f32) -> bool {
    walls.iter().any(|w| {
        let (mut lo, mut hi) = (0.0_f32, 1.0_f32);
        for i in 0..2 {
            let d = b[i] - a[i];
            let c = w[i] - a[i];
            let h = w[i + 2] + r;
            if d.abs() < 0.00001 {
                if c.abs() > h {
                    return false;
                }
            } else {
                let (x, y) = ((c - h) / d, (c + h) / d);
                lo = lo.max(x.min(y));
                hi = hi.min(x.max(y));
            }
        }
        lo <= hi
    })
}
impl Game {
    pub fn sight(&self) -> Vec<Vec<bool>> {
        self.units
            .iter()
            .map(|u| {
                self.units
                    .iter()
                    .map(|v| {
                        u.hp > 0
                            && v.hp > 0
                            && u.team != v.team
                            && dist(u.p, v.p) <= u.range
                            && !blocked(self.cover(), u.p, v.p, 0.)
                    })
                    .collect()
            })
            .collect()
    }
    #[cfg(test)]
    pub fn new() -> Self {
        Self::generate(0)
    }
    #[cfg(test)]
    pub fn generate(tier: u8) -> Self {
        Self::landscape(tier, 0)
    }
    #[cfg(test)]
    fn landscape(tier: u8, scene: u8) -> Self {
        Self::operation(tier, scene, 0, 0)
    }
    fn operation(tier: u8, scene: u8, layout: u8, mission: u8) -> Self {
        let scene = scene.min(9);
        let mission = mission.min(2);
        let layout = layout.min(2);
        let tier = tier.min((FORMATS.len() - 1) as u8);
        let size = FORMATS[tier as usize].1;
        let k = [0., 1., 2., 2., 3., 2., 1., 2.][tier as usize];
        let outer = (size[1] * 0.32 / (2. * ROW)).round() * 2. * ROW;
        let mut goals = [[0., -outer], [0., 0.], [0., outer]];
        let mut walls = match scene {
            1 => vec![
                [-4., -3.46, 0.7, 1.24],
                [4., 3.46, 0.7, 1.24],
                [-6., 4.1, 2., 0.62],
                [6., -4.1, 2., 0.62],
                [-11., 5.6, 1., 1.],
                [11., -5.6, 1., 1.],
                [-3.3, 2.8, 1.45, 0.55],
                [3.3, -2.8, 1.45, 0.55],
            ],
            2 => vec![
                [-5., -5.8, 0.78, 1.8],
                [5., 5.8, 0.78, 1.8],
                [-8., -0.95, 1.65, 0.55],
                [8., 0.95, 1.65, 0.55],
                [-2.5, 4.7, 1., 1.],
                [2.5, -4.7, 1., 1.],
                [-11., 5.5, 0.68, 1.65],
                [11., -5.5, 0.68, 1.65],
            ],
            3 => vec![
                [-3.6, -4.1, 1.2, 1.55],
                [3.6, 4.1, 1.2, 1.55],
                [-7.9, 3., 1.85, 0.68],
                [7.9, -3., 1.85, 0.68],
                [-10., -2.6, 1., 1.],
                [10., 2.6, 1., 1.],
                [-3.3, 5.6, 1.1, 1.4],
                [3.3, -5.6, 1.1, 1.4],
            ],
            4 => vec![
                [-6., 4.4, 2.2, 0.68],
                [6., -4.4, 2.2, 0.68],
                [-3.6, -3.3, 0.72, 1.68],
                [3.6, 3.3, 0.72, 1.68],
                [-10., -5., 1., 1.],
                [10., 5., 1., 1.],
                [-8.3, -0.1, 1.18, 0.77],
                [8.3, 0.1, 1.18, 0.77],
            ],
            5 => vec![
                [-4.6, -2.8, 2.16, 0.87],
                [4.6, 2.8, 2.16, 0.87],
                [-8., 2.5, 0.72, 1.8],
                [8., -2.5, 0.72, 1.8],
                [-4., 6.7, 1., 1.],
                [4., -6.7, 1., 1.],
                [-10., -5., 1.18, 1.36],
                [10., 5., 1.18, 1.36],
            ],
            6 => vec![
                [-4.6, -3.8, 2., 0.7],
                [4.6, 3.8, 2., 0.7],
                [-8., 4., 1.5, 0.8],
                [8., -4., 1.5, 0.8],
                [-11., -5.9, 1., 1.],
                [11., 5.9, 1., 1.],
                [-3., 5.3, 0.68, 1.45],
                [3., -5.3, 0.68, 1.45],
            ],
            7 => vec![
                [-4., -3., 1.33, 0.9],
                [4., 3., 1.33, 0.9],
                [-8., 1.2, 0.66, 1.6],
                [8., -1.2, 0.66, 1.6],
                [-9., -6., 1., 1.],
                [9., 6., 1., 1.],
                [-5., 5.8, 1.5, 0.94],
                [5., -5.8, 1.5, 0.94],
            ],
            8 => vec![
                [-8., -2.8, 1.3, 1.2],
                [8., 2.8, 1.3, 1.2],
                [-4.4, 4.6, 1.75, 0.72],
                [4.4, -4.6, 1.75, 0.72],
                [-10., 4., 1., 1.],
                [10., -4., 1., 1.],
                [-3.25, -4.8, 0.9, 1.8],
                [3.25, 4.8, 0.9, 1.8],
            ],
            9 => vec![
                [-5., -4., 2., 0.65],
                [5., 4., 2., 0.65],
                [-7., 3.8, 1.2, 0.85],
                [7., -3.8, 1.2, 0.85],
                [-10., -4.3, 1., 1.],
                [10., 4.3, 1., 1.],
                [-3.1, 4.9, 0.72, 1.14],
                [3.1, -4.9, 0.72, 1.14],
            ],
            _ => WALLS.to_vec(),
        };
        // Same relay routes, different lines of fire. Keep both approaches symmetric.
        if layout == 2 {
            for pair in walls.chunks_exact_mut(2) {
                for wall in pair {
                    if wall[2] != wall[3] && scene != 1 && scene != 0 {
                        wall.swap(2, 3);
                    }
                    wall[0] *= if scene == 1 { 1.05 } else { 0.91 };
                    wall[1] *= 0.83;
                }
            }
        }
        for wall in &mut walls {
            wall[0] *= size[0] / 30.;
            wall[1] *= size[1] / 22.;
        }
        // Each additional band adds a pair of mirrored approaches to the outer relays.
        for j in 0..k as i32 {
            for sign in [-1., 1.] {
                let x = sign * (if scene == 1 { 7.1 } else { 5. } + 6. * j as f32);
                let z = sign * (outer + 1.);
                walls.push([x, z, 1.64, 0.65]);
                walls.push([-x, z, 0.65, 1.45]);
            }
        }

        if layout == 1 {
            for wall in &mut walls {
                wall[1] *= -1.;
            }
        }
        let mut features = vec!["structure"; walls.len()];
        if scene != 0 {
            features[..2].fill("ridge");
            features[6..8].fill(if matches!(scene, 2..=4 | 7..=9) {
                "grove"
            } else {
                "rocks"
            });
            for i in 8..walls.len() {
                features[i] = if i % 2 == 0 {
                    "ridge"
                } else if matches!(scene, 2..=4 | 7..=9) {
                    "grove"
                } else {
                    "rocks"
                };
            }
            // The wild groves have no power station or man-made towers.
            if matches!(scene, 3 | 7 | 8) {
                features[4..6].fill("grove");
            }
            if scene == 9 {
                features[..2].fill("structure");
                features[2..4].fill("rocks");
                features[8..].fill("rocks");
            }
            if scene == 6 {
                features.fill("structure");
                features[..2].fill("wreck");
            }
            // Keep open depressions last so only movement checks include them.
            if !matches!(scene, 6 | 9) {
                for sign in [-1., 1.] {
                    let length = 1.45 + k;
                    walls.push([
                        sign * (size[0] * 0.5 - length),
                        sign * size[1] * 0.32,
                        length,
                        1.35,
                    ]);
                    features.push("ravine");
                }
            }
        }
        // Only bridge decks interrupt the river. Water blocks travel, never sight.
        if scene == 1 {
            let mut bank = -size[1] * 0.5;
            for edge in [-outer - 2.35, -2.35, outer - 2.35, size[1] * 0.5] {
                walls.push([0., (bank + edge) * 0.5, 1.42, (edge - bank) * 0.5]);
                features.push("water");
                bank = edge + 4.7;
            }
        }
        if scene == 0 {
            features[0] = "wreck";
            features[1] = "wreck";
        }
        if mission == 2 {
            // Pick open, symmetric base pads. Reserve both pads before placing fieldworks.
            let anchor = [size[0] * 0.29, 0.];
            let base = centers(size)
                .filter(|&p| p[0] >= 5. && !blocked(&walls, p, p, 1.65))
                .min_by(|a, b| dist(*a, anchor).total_cmp(&dist(*b, anchor)))
                .unwrap();
            goals = [[-base[0], -base[1]], [0., 0.], base];
        }
        let mut units = vec![];
        for (name, mesh, team, p, hp, speed, range) in [
            ("Vanguard", "guard", 0, [-7., 1.], 4, 6., 18.),
            ("Sentinel", "heavy", 0, [-8., -7.], 4, 5., 17.),
            ("Lancer", "rifle", 0, [-10., -4.], 3, 7., 20.),
            ("Warden", "rifle", 0, [-8., 7.], 3, 7., 20.),
            ("Klaw Boss", "boss", 1, [7., -1.], 5, 7., 16.),
            ("Rippa", "boy", 1, [8., 7.], 3, 7., 18.),
            ("Grotfang", "boy", 1, [10., 4.], 3, 7., 18.),
            ("Skorcha", "boy", 1, [8., -7.], 3, 7., 14.),
            ("Rampart", "tank", 0, [-12.5, -1.7], 7, 8., 25.),
            ("Scrappa", "tank", 1, [12.5, 1.7], 8, 8., 22.),
        ] {
            let (role, weapon, dice, hit) = match name {
                "Vanguard" => ("Commander", "Pulse carbine", 3, 4),
                "Klaw Boss" => ("Commander", "Klaw cannon", 3, 4),
                "Sentinel" => ("Gunner", "Rotary gun", 4, 4),
                "Grotfang" => ("Gunner", "Twin sluggers", 4, 4),
                "Lancer" => ("Marksman", "Long rifle", 3, 3),
                "Rippa" => ("Marksman", "Scoped rifle", 3, 3),
                "Warden" => ("Assault", "Burst carbine", 3, 4),
                "Skorcha" => ("Assault", "Burner", 3, 4),
                "Rampart" => ("Armor", "Siege cannon", 4, 4),
                _ => ("Armor", "Twin boom guns", 4, 4),
            };
            let radius = if mesh == "tank" {
                ARMOR_RADIUS
            } else {
                INFANTRY_RADIUS
            };
            let anchor = [p[0] * size[0] / 30., p[1] * size[1] / 22.];
            let spawn = centers(size)
                .filter(|&v| {
                    v[0].abs() + radius <= size[0] * 0.5
                        && v[1].abs() + radius <= size[1] * 0.5
                        && !blocked(&walls, v, v, radius)
                        && units
                            .iter()
                            .all(|u: &Unit| dist(u.p, v) >= radius + u.radius)
                })
                .min_by(|a, b| dist(*a, anchor).total_cmp(&dist(*b, anchor)))
                .unwrap();
            let (shield, armor) = Unit::defenses(role, mesh);
            units.push(Unit {
                name: name.into(),
                role,
                weapon: weapon.into(),
                dice,
                hit,
                radius,
                mesh,
                team,
                p: spawn,
                shield,
                max_shield: shield,
                armor,
                max_armor: armor,
                hp,
                max: hp,
                speed,
                range,
                moved: false,
                fired: false,
            });
        }
        // Only author fieldworks with a local purpose. No plank-lined trenches
        // on these maps. Keep a lane clear if its intended obstacle cannot fit.
        let mut ground: Vec<(&str, [f32; 4])> = vec![];
        let sites: &[(&str, Point, f32, f32)] = match scene {
            2 => &[("trap", [-3.8, -7.2], 1.15, 0.58)], // Snow outpost approach
            4 => &[("crater", [-5., -1.], 1.46, 1.46)], // Shelled grassland
            6 => &[
                ("crater", [-4.3, -0.65], 1.46, 1.46),
                ("trap", [-6.4, 2.25], 1.15, 0.58),
            ], // Avenue barricades
            9 => &[("trap", [-8.2, -6.5], 1.15, 0.58)], // Outside the radar bunkers
            _ => &[],
        };
        for &(kind, anchor, w, d) in sites {
            let target = [
                anchor[0] * size[0] / 30.,
                anchor[1] * size[1] / 22. * if layout == 1 { -1. } else { 1. },
            ];
            let clear = |p: Point| {
                if scene == 9 && p[1].abs() < size[1] * 0.05 + 2. + d {
                    return false;
                }
                let overlaps = |a: &[f32; 4]| {
                    (p[0] - a[0]).abs() < w + a[2] + 0.24 && (p[1] - a[1]).abs() < d + a[3] + 0.24
                };
                p[0].abs() + w < size[0] * 0.5
                    && p[1].abs() + d < size[1] * 0.5
                    && !walls.iter().any(overlaps)
                    && !ground.iter().any(|(_, a)| overlaps(a))
                    && !goals.iter().any(|a| overlaps(&[a[0], a[1], 1.5, 1.5]))
                    && !units
                        .iter()
                        .any(|u| overlaps(&[u.p[0], u.p[1], u.radius, u.radius]))
            };
            if let Some([x, z]) = centers(size)
                .filter(|&p| {
                    p[0] < -w && dist(p, target) <= 2.75 && clear(p) && clear([-p[0], -p[1]])
                })
                .min_by(|a, b| dist(*a, target).total_cmp(&dist(*b, target)))
            {
                for sign in [-1., 1.] {
                    ground.push((kind, [sign * x, sign * z, w, d]));
                }
            }
        }
        Self {
            ground,
            rev: 0,
            squads: Default::default(),
            scene,
            weather: Weather::roll(scene),
            turn: 0,
            round: 1,
            score: [0; 2],
            units,
            size,
            tier,
            layout,
            mission,
            duration: Duration::default(),
            rounds: Duration::default().limit(tier, mission),
            hold: [0; 3],
            collection: 0,
            walls,
            features,
            goals,
            control: [-1; 3],
            blast: [true; 2],
            winner: None,
            log: vec!["Deployment complete · Marines advance first".into()],
            shot: None,
        }
    }
    fn configure_duration(&mut self, duration: Duration) {
        self.duration = duration;
        self.rounds = duration.limit(self.tier, self.mission);
    }
    fn cover(&self) -> &[[f32; 4]] {
        let count = self
            .features
            .iter()
            .take_while(|&&kind| !matches!(kind, "ravine" | "water"))
            .count();
        &self.walls[..count]
    }
    fn update_control(&mut self) {
        if self.rounds == 0 {
            return;
        }
        for (i, p) in self.goals.iter().enumerate() {
            let mut n = [0; 2];
            for u in &self.units {
                if u.hp > 0 && dist(u.p, *p) <= 3. {
                    n[u.team] += u.control()
                }
            }
            self.control[i] = if n[0] == n[1] {
                -1
            } else {
                (n[1] > n[0]) as i8
            };
        }
    }
    fn score_objectives(&mut self) {
        for (i, c) in self.control.into_iter().enumerate() {
            if c < 0 {
                self.hold[i] = 0;
                continue;
            }
            let sign = if c == 0 { -1 } else { 1 };
            self.hold[i] = sign * (self.hold[i] * sign + 1).clamp(1, 2);
            let secure = self.hold[i].abs() == 2;
            self.score[c as usize] += match self.mission {
                1 => {
                    if secure {
                        2
                    } else {
                        0
                    }
                }
                2 if i == 1 => 1,
                2 if i == 2 * c as usize => 0,
                2 => {
                    if secure {
                        4
                    } else {
                        2
                    }
                }
                _ => 1,
            }
        }
    }
    pub fn destinations(&self) -> Vec<Vec<Point>> {
        self.units
            .iter()
            .enumerate()
            .map(|(i, u)| {
                if self.winner.is_some() || u.team != self.turn || u.hp == 0 || u.moved {
                    return vec![];
                }
                centers(self.size)
                    .filter(|&p| self.can_move(i, p))
                    .collect()
            })
            .collect()
    }
    fn can_move(&self, i: usize, p: Point) -> bool {
        let u = &self.units[i];
        p[0].abs() <= self.size[0] * 0.5 - u.radius
            && p[1].abs() <= self.size[1] * 0.5 - u.radius
            && p != u.p
            && dist(u.p, p) <= u.speed + 0.0001
            && !blocked(&self.walls, u.p, p, u.radius)
            && !(u.mesh == "tank"
                && self.ground.iter().any(|(k, a)| {
                    *k == "trap" && blocked(std::slice::from_ref(a), u.p, p, u.radius)
                }))
            && !self.units.iter().enumerate().any(|(j, v)| {
                j != i && v.hp > 0 && segment(u.p, p, v.p) < u.radius + v.radius - 0.0001
            })
    }
    fn sheltered(&self, u: &Unit, p: Point) -> bool {
        u.mesh != "tank"
            && self.ground.iter().any(|(kind, [x, z, w, d])| {
                let a = (p[0] - x) / w;
                let b = (p[1] - z) / d;
                match *kind {
                    "crater" => a * a + b * b <= 1.,
                    "trench" => a.abs() <= 1. && b.abs() <= 1.,
                    _ => false,
                }
            })
    }
    fn role_slot(role: &str) -> usize {
        match role {
            "Commander" | "Marshal" | "Raider" => 0,
            "Gunner" | "Flamer" | "Bulwark" | "Medic" | "Engineer" | "Signals" => 1,
            "Marksman" | "Scout" | "Sharpshooter" => 2,
            "Assault" | "Duelist" | "Sapper" => 3,
            _ => 4,
        }
    }
    fn preferred_goal(&self, u: &Unit) -> usize {
        let slot = Self::role_slot(u.role);
        if self.mission == 2 {
            match slot {
                1 | 4 => 1,
                2 => 2 * u.team,
                _ => 2 - 2 * u.team,
            }
        } else {
            match slot {
                1 => 2,
                2 => 0,
                _ => 1,
            }
        }
    }
    // One legal action per tick. Higher levels use more information, never bonus dice.
    fn computer_order(&self, level: u8) -> Order {
        let mut order = Order {
            rev: self.rev,
            duration: None,
            collection: None,
            tier: None,
            layout: None,
            mission: None,
            scene: None,
            weather: None,
            difficulty: None,
            action: "end".into(),
            unit: 0,
            target: 0,
            p: [0.; 2],
        };
        let visible =
            |p: Point, q: Point, r: f32| dist(p, q) <= r && !blocked(self.cover(), p, q, 0.);
        let mut priority = f32::NEG_INFINITY;
        for (i, u) in self
            .units
            .iter()
            .enumerate()
            .filter(|(_, v)| v.hp > 0 && v.team == self.turn)
        {
            let enemies = || {
                self.units
                    .iter()
                    .enumerate()
                    .filter(|(_, v)| v.hp > 0 && v.team != u.team)
            };
            let preferred = self.preferred_goal(u);
            let sudden = self.rounds != 0 && self.round > self.rounds;
            let hunt = self.rounds == 0;
            let tactical = level >= 2;
            let rank = |p: Point| {
                if hunt {
                    // Close on a live opponent and seek firing lanes, not empty objectives.
                    return enemies()
                        .map(|(_, v)| {
                            let distance = dist(p, v.p);
                            if visible(p, v.p, u.range) {
                                let assault_bonus =
                                    if u.role == "Assault" && distance <= 8. { 12. } else { 0. };
                                self.size[0] + u.range - distance * 0.1 + assault_bonus
                            } else {
                                -distance
                            }
                        })
                        .fold(f32::NEG_INFINITY, f32::max);
                }
                let mut value = -dist(p, self.goals[preferred]).max(1.3);
                if !tactical && !sudden {
                    return value;
                }
                value = self
                    .goals
                    .iter()
                    .enumerate()
                    .map(|(j, &q)| {
                        let d = dist(p, q);
                        let held = self.control[j] == u.team as i8;
                        let urgency = if sudden { 6. } else { 0. };
                        -d.max(1.5)
                            + if !held { 4. + urgency } else { 0. }
                            + if self.mission == 2 && j == preferred {
                                self.size[0]
                            } else if self.mission == 1 && held && self.hold[j] != 0 {
                                7.
                            } else if j == preferred {
                                2.
                            } else {
                                0.
                            }
                            + if d <= 3. { 5. + urgency } else { 0. }
                    })
                    .fold(f32::NEG_INFINITY, f32::max);
                let mut threat = 0.;
                let mut shot: f32 = 0.;
                for (_, v) in enemies() {
                    if visible(p, v.p, u.range) && !u.fired {
                        let bonus = if u.role == "Assault" && dist(p, v.p) <= 8. {
                            1.2
                        } else if u.role == "Sapper" && v.mesh == "tank" {
                            1.4
                        } else {
                            0.
                        };
                        shot = shot.max((if v.durability() <= 2 { 4. } else { 2.5 }) + bonus);
                    }
                    if level == 3 && visible(p, v.p, v.range) {
                        threat += v.attack_dice(u) as f32 * 0.32;
                    }
                }
                let safe = self.sheltered(u, p);
                let steady = if u.role == "Sharpshooter" && p == u.p && !u.fired {
                    1.6
                } else {
                    0.
                };
                value + shot + steady + if safe { 2.2 } else { 0. }
                    - threat * if safe { 0.45 } else { 1. }
            };
            let assault_wants_close = u.role == "Assault"
                && enemies().any(|(_, v)| visible(u.p, v.p, u.range) && dist(u.p, v.p) > 8.);
            if !u.moved
                && (!(hunt && enemies().any(|(_, v)| visible(u.p, v.p, u.range)))
                    || assault_wants_close)
            {
                let here = rank(u.p);
                let mut best = here + 0.05;
                let mut dest = None;
                for p in centers(self.size).filter(|&p| self.can_move(i, p)) {
                    let score = rank(p)
                        + if level == 0 && !hunt {
                            rand::random_range(-3.5..1.)
                        } else {
                            0.
                        };
                    if score > best {
                        best = score;
                        dest = Some(p);
                    }
                }
                if let Some(p) = dest {
                    let score = if level == 3 { best - here } else { 20. };
                    if score > priority {
                        priority = score;
                        order.unit = i;
                        order.action = "move".into();
                        order.p = p;
                    }
                }
            }
            if !u.fired {
                for (j, v) in enemies().filter(|(_, v)| visible(u.p, v.p, u.range)) {
                    let sheltered = u.role != "Flamer" && self.sheltered(v, v.p);
                    let direct_block = i32::from(sheltered) + i32::from(v.role == "Bulwark");
                    let dice = u.attack_dice(v);
                    let expected_hits = dice as f32 * (7 - u.hit) as f32 / 6.;
                    let splash: i32 = self
                        .units
                        .iter()
                        .filter(|w| {
                            w.hp > 0 && dist(w.p, v.p) <= 4. && !blocked(self.cover(), v.p, w.p, 0.)
                        })
                        .map(|w| if w.team == u.team { -2 } else { 1 })
                        .sum();
                    let blast = level > 0
                        && self.blast[u.team]
                        && splash >= 2
                        && expected_hits > direct_block as f32;
                    let mut score = if level == 0 {
                        rand::random_range(0.0..4.0)
                    } else {
                        8. - v.durability() as f32
                    };
                    if tactical {
                        if blast {
                            score += 3.;
                        }
                        if sheltered {
                            score -= 2.;
                        }
                        if v.role == "Bulwark" {
                            score -= 1.5;
                        }
                        if self.rounds != 0 && self.goals.iter().any(|&g| dist(v.p, g) <= 3.) {
                            score += 3.;
                        }
                        if level == 3 {
                            score += dice as f32 * 0.5
                                + if v.durability() <= 2 { 4. } else { 0. }
                                + if v.control() > 1 { 2. } else { 0. };
                        }
                    }
                    if score > priority {
                        priority = score;
                        order.unit = i;
                        order.target = j;
                        order.action = if blast { "blast" } else { "fire" }.into();
                    }
                }
            }
            if level < 3 && order.action != "end" {
                break;
            }
        }
        order
    }

    pub fn apply(&mut self, o: Order, host: bool, shared: bool) -> Result<(), &'static str> {
        if o.rev != self.rev {
            return Err("Table changed. Try again.");
        }
        if o.action == "weather" && host {
            self.weather = Weather::choose(o.weather, self.scene);
            return Ok(());
        }
        if o.action == "reset" && host {
            let duration = o.duration.unwrap_or(self.duration);
            if !duration.valid() {
                return Err("Custom battles must last 1 to 99 rounds.");
            }
            let rev = self.rev + 1;
            let collection = o.collection.unwrap_or(self.collection).min(4);
            *self = Self::operation(
                o.tier.unwrap_or(self.tier),
                o.scene.unwrap_or(self.scene),
                o.layout.unwrap_or(self.layout),
                o.mission.unwrap_or(self.mission),
            );
            self.collection = collection;
            self.configure_duration(duration);
            self.weather = Weather::choose(o.weather, self.scene);
            self.rev = rev;
            return Ok(());
        }
        if self.winner.is_some() || (shared && host != (self.turn == 0)) {
            return Err("Wait for your turn");
        }
        if o.action == "cpu" && host && !shared {
            return self.apply(
                self.computer_order(o.difficulty.unwrap_or(1).min(3)),
                true,
                false,
            );
        }
        let side = self.turn;
        let mut shot = None;
        let message = match o.action.as_str() {
            "end" => {
                self.turn = 1 - side;
                for u in &mut self.units {
                    u.fired = false;
                    u.moved = false
                }
                if side == 1 {
                    if self.rounds != 0 {
                        self.update_control();
                        self.score_objectives();
                        if self.round >= self.rounds {
                            self.winner = match self.score[0].cmp(&self.score[1]) {
                                std::cmp::Ordering::Greater => Some(0),
                                std::cmp::Ordering::Less => Some(1),
                                std::cmp::Ordering::Equal if self.duration.sudden => None,
                                std::cmp::Ordering::Equal => Some(-1),
                            };
                        }
                    }
                    if self.winner.is_none() {
                        self.round = self.round.saturating_add(1);
                        if self.weather.auto {
                            self.weather = Weather::roll(self.scene)
                        }
                    }
                }
                if self.rounds == 0 {
                    format!("Round {} · Annihilation", self.round)
                } else if self.round > self.rounds {
                    format!(
                        "Sudden death {} · {} / {} VP",
                        self.round - self.rounds,
                        self.score[0],
                        self.score[1]
                    )
                } else {
                    format!(
                        "Round {} · {} / {} VP",
                        self.round, self.score[0], self.score[1]
                    )
                }
            }
            "move" | "fire" | "blast" => {
                let u = self.units.get(o.unit).ok_or("Unknown model")?.clone();
                if u.team != side || u.hp <= 0 {
                    return Err("Choose an active friendly model");
                }
                if o.action == "move" {
                    if u.moved {
                        return Err("Already moved");
                    }
                    let dest = snap(self.size, o.p);
                    if dist(dest, o.p) > 1.155 || !self.can_move(o.unit, dest) {
                        return Err("Out of reach or obstructed path");
                    }
                    self.units[o.unit].p = dest;
                    self.units[o.unit].moved = true;
                    format!("{} moved {:.1}″", u.name, dist(u.p, dest))
                } else {
                    let t = self.units.get(o.target).ok_or("Unknown target")?.clone();
                    if u.fired || t.team == side || t.hp <= 0 {
                        return Err("Invalid attack");
                    }
                    if dist(u.p, t.p) > u.range {
                        return Err("Beyond weapon range");
                    }
                    if blocked(self.cover(), u.p, t.p, 0.) {
                        return Err("Line of sight blocked");
                    }
                    let blast = o.action == "blast";
                    if blast && !self.blast[side] {
                        return Err("Blast charge spent");
                    }
                    if blast {
                        self.blast[side] = false
                    }
                    self.units[o.unit].fired = true;
                    let count = u.attack_dice(&t);
                    let dice: Vec<i32> = (0..count).map(|_| rand::random_range(1..=6)).collect();
                    let rolled = dice.iter().filter(|&&d| d >= u.hit).count() as i32;
                    let cover_save = i32::from(u.role != "Flamer" && self.sheltered(&t, t.p));
                    let guard = i32::from(t.role == "Bulwark");
                    let hits = (rolled - cover_save - guard).max(0);
                    let cover = &self.walls[..self.cover().len()];
                    let mut result = format!("{} → {}   {:?}", u.name, t.name, dice);
                    if hits == 0 {
                        result.push_str(if rolled == 0 { "   Miss" } else { "   Blocked" });
                    } else {
                        result.push_str("   ");
                        result.push_str(&self.units[o.target].take_damage(hits));
                    }
                    for (j, v) in self.units.iter_mut().enumerate() {
                        if blast
                            && hits > 0
                            && j != o.target
                            && v.hp > 0
                            && dist(t.p, v.p) <= 4.
                            && !blocked(cover, t.p, v.p, 0.)
                        {
                            let loss = v.take_damage(1);
                            result.push_str(&format!(" · Splash {} {loss}", v.name));
                        }
                    }
                    shot = Some((u.p, t.p, blast, dice.clone()));
                    result
                }
            }
            _ => return Err("Unknown order"),
        };
        self.rev += 1;
        self.shot = shot;
        self.log.insert(0, message);
        self.log.truncate(30);
        self.update_control();
        for side in 0..2 {
            if self.units.iter().all(|u| u.team != side || u.hp == 0) {
                self.winner = Some((1 - side) as i8)
            }
        }
        Ok(())
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn generated_maps() {
        for mission in 0..=2 {
            for layout in 0..=2 {
                for scene in 0..=9 {
                    for tier in 0..FORMATS.len() as u8 {
                        let mut g = Game::operation(tier, scene, layout, mission);
                        assert_eq!(g.features.len(), g.walls.len());
                        for u in &g.units {
                            if u.mesh != "tank" {
                                assert!(u.radius < 0.5);
                            }
                        }
                        for (&[x, z, _, _], kind) in g
                            .walls
                            .iter()
                            .zip(&g.features)
                            .filter(|(_, k)| **k == "ravine")
                        {
                            assert_eq!(*kind, "ravine");
                            assert!(blocked(&g.walls, [x, z - 2.], [x, z + 2.], 1.));
                            assert!(!blocked(g.cover(), [x, z - 2.], [x, z + 2.], 0.));
                        }
                        for (p, radius) in g
                            .units
                            .iter()
                            .map(|u| (u.p, u.radius))
                            .chain(g.goals.map(|p| (p, 1.)))
                        {
                            assert_eq!(p, snap(g.size, p));
                            assert!(!blocked(&g.walls, p, p, radius), "blocked {tier} {p:?}");
                        }
                        if scene == 1 {
                            for [_, z] in g.goals {
                                assert!(
                                    !blocked(&g.walls, [-3., z], [3., z], ARMOR_RADIUS),
                                    "tank crossing {tier} {z}"
                                );
                            }
                        }
                        let water = g.features.iter().filter(|&&k| k == "water").count();
                        assert_eq!(water, if scene == 1 { 4 } else { 0 });
                        for (kind, [_, z, _, d]) in &g.ground {
                            match *kind {
                                "trap" => assert!(matches!(scene, 2 | 6 | 9)),
                                "crater" => assert!(matches!(scene, 4 | 6)),
                                other => panic!("Unplanned fieldwork {other} on scene {scene}"),
                            }
                            if scene == 9 {
                                assert!(z.abs() > d + 2.);
                            }
                        }
                        if matches!(scene, 3 | 7 | 8) {
                            assert_eq!(&g.features[4..6], &["grove", "grove"]);
                        }
                        for side in 0..2 {
                            g.turn = side;
                            let moves = g.destinations();
                            for (i, u) in g.units.iter().enumerate().filter(|(_, u)| u.team == side)
                            {
                                assert!(!moves[i].is_empty(), "immobile {scene} {tier} {}", u.name);
                            }
                        }
                        let size = g.size;
                        g.apply(order(&g, "reset"), true, false).unwrap();
                        assert_eq!(size, g.size);
                        assert_eq!(tier, g.tier);
                        assert_eq!(scene, g.scene);
                        assert_eq!(layout, g.layout);
                        assert_eq!(mission, g.mission);
                    }
                }
            }
        }
    }
    #[test]
    fn flag_and_siege_progress() {
        let mut g = Game::operation(0, 0, 0, 1);
        g.control = [0, -1, 1];
        g.score_objectives();
        assert_eq!(g.score, [0, 0]);
        g.control = [0, 1, -1];
        g.score_objectives();
        assert_eq!(g.score, [2, 0]);
        assert_eq!(g.hold, [-2, 1, 0]);
        g.control = [1, 0, 1];
        g.score_objectives();
        assert_eq!(g.hold, [1, -1, 1]);
        let mut g = Game::operation(0, 0, 0, 2);
        g.control = [0, 1, 0];
        g.score_objectives();
        assert_eq!(g.score, [2, 1]);
        g.score_objectives();
        assert_eq!(g.score, [6, 2]);
    }
    #[test]
    fn weather_preserves_orders() {
        let mut g = Game::new();
        let mut w = order(&g, "weather");
        w.weather = Some(Weather {
            kind: Condition::Rain,
            level: 4,
            auto: false,
        });
        assert!(g.apply(order(&g, "weather"), false, true).is_err());
        g.apply(w, true, true).unwrap();
        assert_eq!(g.rev, 0);
        for _ in 0..2 {
            g.apply(order(&g, "end"), true, false).unwrap()
        }
        assert_eq!(g.weather.kind, Condition::Rain);
        assert_eq!(g.weather.level, 3);
    }
    #[test]
    fn grid_alignment() {
        let mut g = Game::new();
        for (p, radius) in g
            .units
            .iter()
            .map(|u| (u.p, u.radius))
            .chain(g.goals.map(|p| (p, 1.)))
        {
            assert!(!blocked(&g.walls, p, p, radius));
            assert_eq!(p, snap(g.size, p))
        }
        for (i, u) in g.units.iter().enumerate() {
            assert!(!blocked(&g.walls, u.p, u.p, u.radius));
            assert!(!g.can_move(i, u.p))
        }
        let mut m = order(&g, "move");
        m.p = [-2.17, 0.23];
        assert!(g.destinations()[0].contains(&[-2., 0.]));
        g.apply(m, true, false).unwrap();
        assert_eq!(g.units[0].p, [-2., 0.]);
        assert!(g.destinations()[0].is_empty());
    }
    #[test]
    fn autonomous_battle_terminates() {
        for mission in 0..=2 {
            for level in 0..=3 {
                for scene in 0..=9 {
                    let mut g =
                        Game::operation(if scene == 1 { 2 } else { 0 }, scene, level % 3, mission);
                    g.duration.sudden = false;
                    for _ in 0..(22 * g.rounds as usize) {
                        if g.winner.is_some() {
                            break;
                        }
                        let mut step = order(&g, "cpu");
                        step.difficulty = Some(level);
                        g.apply(step, true, false).unwrap();
                        for (i, u) in g.units.iter().enumerate().filter(|(_, u)| u.hp > 0) {
                            assert!(!blocked(&g.walls, u.p, u.p, u.radius));
                            assert!(g.units[..i].iter().all(
                                |v| v.hp == 0 || dist(v.p, u.p) >= v.radius + u.radius - 0.0001
                            ));
                        }
                    }
                    assert!(g.winner.is_some(), "level {level}, scene {scene}");
                    assert!(g.units.iter().all(|u| snap(g.size, u.p) == u.p));
                }
            }
        }
    }
    #[test]
    fn terrain_and_specialists() {
        let g = Game::landscape(0, 1);
        assert!(!blocked(&g.walls, [-2., 0.], [2., 0.], ARMOR_RADIUS));
        assert!(blocked(&g.walls, [-2., 3.5], [2., 3.5], 1.));
        assert!(!blocked(g.cover(), [-1., 3.5], [1., 3.5], 0.));
        let mut g = Game::landscape(0, 6);
        assert!(g.ground.iter().any(|(k, _)| *k == "crater"));
        for (kind, [x, z, _, _]) in &g.ground {
            assert_eq!(g.sheltered(&g.units[1], [*x, *z]), *kind != "trap");
            assert!(!g.sheltered(&g.units[8], [*x, *z]));
        }
        g.walls.clear();
        g.features.clear();
        g.ground = vec![("trap", [0., 0., 0.7, 0.45])];
        for u in &mut g.units {
            u.hp = 0;
        }
        g.units[8].p = [-3., 0.];
        g.units[8].hp = 7;
        assert!(!g.can_move(8, [3., 0.]));
        g.units[8].hp = 0;
        g.units[0].hp = 4;
        g.units[0].p = [-3., 0.];
        assert!(g.can_move(0, [3., 0.]));
        g.units[5].hp = 3;
        g.units[5].p = [2., 0.];
        g.update_control();
        assert_eq!(g.control[1], 0);
        assert!(g.apply(order(&g, "cpu"), true, true).is_err());
        assert!(g.apply(order(&g, "cpu"), false, false).is_err());
    }
    #[test]
    fn host_selects_miniatures() {
        let mut g = Game::new();
        assert_eq!(g.collection, 0);
        for host in [false, true] {
            let mut reset = order(&g, "reset");
            reset.collection = Some(3);
            assert_eq!(g.apply(reset, host, true).is_ok(), host);
            assert_eq!(g.collection, if host { 3 } else { 0 });
        }
        g.apply(order(&g, "reset"), true, true).unwrap();
        assert_eq!(g.collection, 3);
    }

    fn order(g: &Game, a: &str) -> Order {
        Order {
            rev: g.rev,
            duration: None,
            difficulty: None,
            collection: None,
            tier: None,
            layout: None,
            mission: None,
            scene: None,
            weather: None,
            action: a.into(),
            unit: 0,
            target: 4,
            p: [-2., 0.],
        }
    }
    #[test]
    fn seats() {
        let mut g = Game::new();
        let o = order(&g, "end");
        assert!(g.apply(order(&g, "move"), false, true).is_err());
        g.apply(order(&g, "end"), true, true).unwrap();
        assert!(g.apply(o, false, true).is_err());
        assert!(g.apply(order(&g, "reset"), false, true).is_err())
    }
    #[test]
    fn geometry() {
        let g = Game::new();
        assert!(!g.can_move(0, [-5., -5.]));
        assert!(!g.can_move(0, [-10., 1.]));
        assert!(blocked(&g.walls, [-5., -7.], [-5., 0.], 0.));
        assert!(!blocked(&g.walls, [-7., 1.], [7., -1.], 0.))
    }
    #[test]
    fn shields_armor_and_health_absorb_in_order() {
        let mut g = Game::new();
        let u = &mut g.units[0];
        assert_eq!(u.take_damage(1), "−1 shield");
        assert_eq!((u.shield, u.armor, u.hp), (0, 1, 4));
        assert_eq!(u.take_damage(2), "−1 armor, −1 HP");
        assert_eq!((u.shield, u.armor, u.hp), (0, 0, 3));
        assert_eq!(u.take_damage(8), "−3 HP");
        assert_eq!((u.max_shield, u.max_armor, u.max), (1, 1, 4));
        assert_eq!(u.durability(), 0);
    }
    #[test]
    fn splash_spends_defenses_and_logs_actual_damage() {
        let mut g = Game::new();
        g.units[0].hit = 1; // deterministic three-hit volley
        g.units[5].p = [7., 0.];
        g.units[6].p = [7., 1.];
        g.apply(order(&g, "blast"), true, false).unwrap();
        let target = &g.units[4];
        assert_eq!((target.shield, target.armor, target.hp), (0, 0, 4));
        assert_eq!((g.units[5].shield, g.units[5].hp), (0, 3));
        assert_eq!((g.units[6].armor, g.units[6].hp), (0, 3));
        assert!(g.log[0].contains("−1 shield, −1 armor, −1 HP"));
        assert!(g.log[0].contains("Splash Rippa −1 shield"));
        assert!(g.log[0].contains("Splash Grotfang −1 armor"));
    }
    #[test]
    fn full_round_tiebreaks() {
        use duration::Mode;
        for sudden in [false, true] {
            let mut g = Game::new();
            assert_eq!(g.rounds, 10);
            g.configure_duration(Duration {
                mode: Mode::Custom,
                custom: 1,
                sudden,
                ..Default::default()
            });
            for _ in 0..2 {
                g.apply(order(&g, "end"), true, false).unwrap();
            }
            if !sudden {
                assert_eq!(g.winner, Some(-1));
                continue;
            }
            assert_eq!((g.winner, g.round), (None, 2));
            for _ in 0..2 {
                g.apply(order(&g, "end"), true, false).unwrap();
            }
            assert_eq!((g.winner, g.round), (None, 3));
            g.apply(order(&g, "move"), true, false).unwrap();
            g.apply(order(&g, "end"), true, false).unwrap();
            assert_eq!((g.winner, g.turn, g.score), (None, 1, [0, 0]));
            g.apply(order(&g, "end"), true, false).unwrap();
            assert_eq!((g.winner, g.score), (Some(0), [1, 0]));
        }
    }
    #[test]
    fn unlimited_elimination_only() {
        let mut g = Game::new();
        g.configure_duration(Duration {
            mode: duration::Mode::Annihilation,
            ..Default::default()
        });
        g.apply(order(&g, "move"), true, false).unwrap();
        for _ in 0..600 {
            g.apply(order(&g, "end"), true, false).unwrap();
        }
        assert_eq!((g.round, g.score, g.winner), (301, [0, 0], None));
        for unit in g.units.iter_mut().filter(|u| u.team == 1) {
            unit.hp = 0;
        }
        g.units[4].hp = 1;
        g.units[0].hit = 1;
        g.apply(order(&g, "fire"), true, false).unwrap();
        assert_eq!(g.winner, Some(0));
    }
    #[test]
    fn restart_keeps_rules_and_rejects_invalid_duration() {
        let mut g = Game::new();
        let mut reset = order(&g, "reset");
        reset.duration = Some(Duration {
            custom: 0,
            ..Default::default()
        });
        assert!(g.apply(reset, true, false).is_err());
        assert_eq!(g.rev, 0);
        reset = order(&g, "reset");
        reset.tier = Some(4);
        reset.mission = Some(2);
        g.apply(reset, true, false).unwrap();
        assert_eq!(g.rounds, 15);
        g.apply(order(&g, "reset"), true, false).unwrap();
        assert_eq!(g.rounds, 15);
    }
    #[test]
    #[ignore = "balance sample across 320 battles with random dice"]
    fn sample_pacing() {
        for tier in 0..8 {
            let mut fights = vec![];
            let mut scores = vec![];
            let mut stalled = [0; 4];
            for scene in 0..10 {
                for mode in 0..4 {
                    let mut g = Game::operation(tier, scene, scene % 3, mode.min(2));
                    if mode == 3 {
                        g.configure_duration(Duration {
                            mode: duration::Mode::Annihilation,
                            ..Default::default()
                        })
                    }
                    let mut first = false;
                    let mut scored = false;
                    while g.winner.is_none() && g.round <= 40 {
                        let before = g.round;
                        let mut step = order(&g, "cpu");
                        step.difficulty = Some(1);
                        g.apply(step, true, false).unwrap();
                        if !first && g.shot.is_some() {
                            first = true;
                            fights.push(before);
                        }
                        if !scored && g.score != [0, 0] {
                            scored = true;
                            scores.push(before);
                        }
                    }
                    if g.winner.is_none() {
                        stalled[mode as usize] += 1;
                    }
                }
            }
            fights.sort();
            scores.sort();
            println!(
                "{}: median first shot {} / first VP {} / unresolved at 40 {:?}",
                FORMATS[tier as usize].0,
                fights[fights.len() / 2],
                scores[scores.len() / 2],
                stalled
            );
        }
    }
    #[test]
    fn round() {
        let mut g = Game::new();
        g.apply(order(&g, "move"), true, false).unwrap();
        assert!(g.apply(order(&g, "move"), true, false).is_err());
        g.apply(order(&g, "blast"), true, false).unwrap();
        assert!(!g.blast[0]);
        assert!(g.apply(order(&g, "fire"), true, false).is_err());
        for _ in 0..2 * g.rounds {
            g.apply(order(&g, "end"), true, false).unwrap()
        }
        assert_eq!(g.score, [10, 0]);
        assert_eq!(g.winner, Some(0))
    }
    #[test]
    fn ai_symmetric_goals_and_sudden_death_objectives() {
        for mission in 0..=2 {
            let g = Game::operation(0, 0, 0, mission);
            for role in ["Commander", "Gunner", "Marksman", "Assault", "Armor"] {
                let blue = g.units.iter().find(|u| u.team == 0 && u.role == role).unwrap();
                let orange = g.units.iter().find(|u| u.team == 1 && u.role == role).unwrap();
                let expected = if mission == 2 {
                    2 - g.preferred_goal(blue)
                } else {
                    g.preferred_goal(blue)
                };
                assert_eq!(
                    g.preferred_goal(orange),
                    expected,
                    "mission {mission} role {role}"
                );
            }
        }
        // In Sudden Death, an Easy/Medium AI should advance onto an unheld objective
        // even when far from enemies.
        let mut g = Game::new();
        g.walls.clear();
        g.features.clear();
        g.ground.clear();
        g.rounds = 1;
        g.round = 2; // Sudden Death
        g.turn = 0;
        for u in &mut g.units {
            u.hp = 0;
        }
        g.units[0].hp = 4;
        g.units[0].p = [-5., 0.];
        g.units[4].hp = 5;
        g.units[4].p = [13., 0.];
        let step = g.computer_order(2);
        assert_eq!(step.action, "move");
        assert!(dist(step.p, g.goals[1]) < dist(g.units[0].p, g.goals[1]));
    }
    #[test]
    fn ai_respects_flamer_and_bulwark_and_assault_range() {
        let mut g = Game::landscape(0, 6);
        g.walls.clear();
        g.features.clear();
        // Put a crater under the target unit so non-Flamers take a cover penalty.
        let [cx, cz, _, _] = g.ground[0].1;
        for u in &mut g.units {
            u.hp = 0;
        }
        // Flamer ignores cover; test that AI does not skip blast because of cover for Flamer.
        g.units[1].hp = 3;
        g.units[1].role = "Flamer";
        g.units[1].range = 8.;
        g.units[1].dice = 5;
        g.units[1].hit = 4;
        g.units[1].p = [cx - 4., cz];
        g.units[4].hp = 3;
        g.units[4].p = [cx, cz];
        g.units[5].hp = 3;
        g.units[5].p = [cx + 2., cz];
        g.units[1].moved = true;
        let step = g.computer_order(2);
        assert_eq!(step.action, "blast");
        assert!(matches!(step.target, 4 | 5));

        // Bulwark blocks 1 direct hit; a 1-die 6+ shot should not waste blast.
        g.units[1].role = "Gunner";
        g.units[1].dice = 1;
        g.units[1].hit = 6;
        g.units[4].role = "Bulwark";
        g.units[5].role = "Bulwark";
        g.units[4].p = [cx, cz];
        let step = g.computer_order(2);
        assert_eq!(step.action, "fire");

        // In Annihilation, Assault closes distance when enemy is visible beyond 8".
        g.rounds = 0;
        g.units[1].hp = 0;
        g.units[5].hp = 0;
        g.units[3].hp = 3;
        g.units[3].moved = false;
        g.units[3].fired = false;
        g.units[3].p = [-10., 0.];
        g.units[4].role = "Commander";
        g.units[4].p = [2., 0.];
        let step = g.computer_order(3);
        assert_eq!(step.action, "move");
        assert!(dist(step.p, g.units[4].p) < dist(g.units[3].p, g.units[4].p));
    }
}
