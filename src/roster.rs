use super::Game;
pub type Squad = [u8; 5];
pub const LIMIT: u16 = 100;
pub const CHOICES: [&[(&str, u16, &str)]; 5] = [
    &[
        ("Commander", 20, "Counts twice on objectives."),
        (
            "Marshal",
            23,
            "3 control · 4 HP · 5″ move · 12″ sidearm, 3 dice on 4+.",
        ),
        (
            "Raider",
            17,
            "2 control · 3 HP · 9″ move · 10″ pistol, 3 dice on 4+.",
        ),
    ],
    &[
        ("Gunner", 17, "Four attack dice at medium range."),
        (
            "Flamer",
            16,
            "Ignores cover · 3 HP · 6″ move · 8″ spray, 5 dice on 4+.",
        ),
        (
            "Bulwark",
            21,
            "Shield stops one direct hit · 4 HP · 5″ move · 10″ carbine, 3 dice on 4+.",
        ),
        (
            "Medic",
            19,
            "Other infantry gain 1 HP · 3 HP · 6″ move · 12″ pistol, 2 dice on 4+.",
        ),
        (
            "Engineer",
            22,
            "Other allies gain 1 shield · 3 HP · 5″ move · 10″ riveter, 3 dice on 4+.",
        ),
        (
            "Signals",
            20,
            "Other ranged infantry gain 2″ range · 3 HP · 6″ move · 14″ carbine, 2 dice on 4+.",
        ),
    ],
    &[
        ("Marksman", 17, "Three attack dice, hits on 3+."),
        (
            "Scout",
            13,
            "Fast flanker · 3 HP · 10″ move · 14″ rifle, 2 dice on 4+.",
        ),
        (
            "Sharpshooter",
            22,
            "One extra die before moving · 3 HP · 5″ move · 26″ rifle, 3 dice on 3+.",
        ),
    ],
    &[
        ("Assault", 16, "Two extra dice within 8″."),
        (
            "Duelist",
            14,
            "Melee specialist · 4 HP · 8″ move · 3″ blade, 6 dice on 3+.",
        ),
        (
            "Sapper",
            19,
            "Two extra dice against armor · 3 HP · 7″ move · 12″ launcher, 3 dice on 4+.",
        ),
    ],
    &[
        (
            "Heavy armor",
            30,
            "Full-strength vehicle with a four-die cannon.",
        ),
        (
            "Patrol armor",
            25,
            "5 HP · 9″ move · 19″ autocannon, 4 dice on 4+.",
        ),
        (
            "Scout armor",
            20,
            "4 HP · 11″ move · 15″ repeater, 3 dice on 4+.",
        ),
    ],
];
pub fn valid(squad: &Squad, pack: &str) -> bool {
    if !pack.is_empty() {
        return *squad == [0; 5];
    }
    squad
        .iter()
        .enumerate()
        .try_fold(0u16, |cost, (slot, &pick)| {
            Some(cost + CHOICES[slot].get(pick as usize)?.1)
        })
        .is_some_and(|cost| cost <= LIMIT)
}
pub fn equip(game: &mut Game, squads: [Squad; 2]) {
    game.squads = squads;
    for u in &mut game.units {
        let slot = match u.role {
            "Commander" => 0,
            "Gunner" => 1,
            "Marksman" => 2,
            "Assault" => 3,
            _ => 4,
        };
        let pick = squads[u.team][slot] as usize;
        let (hp, speed, range, dice, hit, weapon) = match (slot, pick) {
            (0, 1) => (4, 5., 12., 3, 4, "Signal pistol"),
            (0, 2) => (3, 9., 10., 3, 4, "Rush pistol"),
            (1, 1) => (3, 6., 8., 5, 4, "Cinder spray"),
            (1, 2) => (4, 5., 10., 3, 4, "Shield carbine"),
            (1, 3) => (3, 6., 12., 2, 4, "Field pistol"),
            (1, 4) => (3, 5., 10., 3, 4, "Arc riveter"),
            (1, 5) => (3, 6., 14., 2, 4, "Relay carbine"),
            (2, 1) => (3, 10., 14., 2, 4, "Trail rifle"),
            (2, 2) => (3, 5., 26., 3, 3, "Rail rifle"),
            (3, 1) => (4, 8., 3., 6, 3, "Arc blade"),
            (3, 2) => (3, 7., 12., 3, 4, "Breach launcher"),
            (4, 1) => (5, 9., 19., 4, 4, "Patrol autocannon"),
            (4, 2) => (4, 11., 15., 3, 4, "Scout repeater"),
            _ => continue,
        };
        u.role = CHOICES[slot][pick].0;
        u.weapon = weapon.into();
        u.hp = hp;
        u.max = hp;
        u.speed = speed;
        u.range = range;
        u.dice = dice;
        u.hit = hit;
    }
    // Resolve after the host has installed all pack and loadout profiles.
    // These are deployment bonuses, not recurring heals or live auras.
    for u in &mut game.units {
        let (mut shield, armor) = super::Unit::defenses(u.role, u.mesh);
        match squads[u.team][1] {
            3 if u.mesh != "tank" && u.role != "Medic" => {
                u.max += 1;
                u.hp = u.max;
            }
            4 if u.role != "Engineer" => shield += 1,
            5 if u.mesh != "tank" && !matches!(u.role, "Signals" | "Duelist") => u.range += 2.,
            _ => {}
        }
        u.shield = shield;
        u.max_shield = shield;
        u.armor = armor;
        u.max_armor = armor;
    }
    game.update_control()
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn support_costs_and_deployment_bonuses() {
        // Swapping heavy for patrol armor frees exactly five points.
        assert!(valid(&[0, 4, 0, 0, 1], ""));
        assert!(!valid(&[0, 4, 1, 0, 0], "")); // 101
        assert!(!valid(&[0, 6, 0, 0, 2], ""));
        assert!(!valid(&[0, 3, 0, 0, 2], "tin-union"));
        let mut g = Game::new();
        equip(&mut g, [[0, 3, 0, 0, 1], [0, 4, 0, 0, 1]]);
        let unit = |i: usize| &g.units[i];
        assert_eq!(unit(1).role, "Medic");
        assert_eq!((unit(1).hp, unit(1).max), (3, 3));
        assert_eq!((unit(0).hp, unit(0).max), (5, 5));
        assert_eq!(unit(2).hp, 4);
        assert_eq!(unit(8).hp, 5);
        assert_eq!(unit(4).hp, 5);
        assert_eq!(unit(6).role, "Engineer");
        assert_eq!(unit(6).shield, 1);
        assert_eq!((unit(9).shield, unit(9).max_shield), (2, 2));
        assert_eq!((unit(4).shield, unit(4).armor), (2, 1));
        assert_eq!(unit(0).shield, 1);

        let mut g = Game::new();
        equip(&mut g, [[0, 5, 0, 1, 1], [0; 5]]);
        assert_eq!(g.units[1].role, "Signals");
        assert_eq!(g.units[1].range, 14.);
        assert_eq!(g.units[0].range, 20.);
        assert_eq!(g.units[2].range, 22.);
        assert_eq!(g.units[3].range, 3.); // Duelist
        assert_eq!(g.units[8].range, 19.);
        assert_eq!(g.units[4].range, 16.);
    }
    #[test]
    fn roster_cost_and_profiles() {
        assert!(valid(&[0; 5], ""));
        assert!(!valid(&[1, 0, 0, 0, 0], ""));
        assert!(!valid(&[255, 0, 0, 0, 0], ""));
        assert!(!valid(&[0, 0, 0, 0, 2], "tin-union"));
        let choices = [1, 1, 2, 2, 2];
        assert!(valid(&choices, ""));
        let mut g = Game::new();
        equip(&mut g, [choices; 2]);
        for side in 0..2 {
            let get = |role: &str| {
                g.units
                    .iter()
                    .find(|u| u.team == side && u.role == role)
                    .unwrap()
            };
            assert_eq!(get("Marshal").control(), 3);
            assert_eq!(get("Sharpshooter").attack_dice(get("Marshal")), 4);
            assert_eq!(get("Sapper").attack_dice(get("Scout armor")), 5);
            assert_eq!(get("Flamer").range, 8.);
            assert_eq!(get("Scout armor").max, 4);
        }
    }
}
