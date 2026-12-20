use super::FORMATS;
use serde::{Deserialize, Serialize};

// A typical infantry lane starts 8" from midfield on the 30" board.
// Compare moves to the 3" control radius, not total board area. Both
// sides advance in a round, so count one side's trip only.
fn travel(width: f32, assault: bool) -> u32 {
    let distance = width * (8. / 30. + if assault { 0.29 } else { 0. });
    ((distance - 3.) / 6.).ceil() as u32
}
pub fn allowance(tier: u8, mission: u8) -> u32 {
    let width = FORMATS[tier as usize].1[0];
    let extra = |hq| travel(width, hq).saturating_sub(travel(FORMATS[0].1[0], hq));
    if mission == 2 {
        extra(true).max(extra(false))
    } else {
        extra(false)
    }
}
pub fn allowances() -> Vec<[u32; 3]> {
    (0..FORMATS.len() as u8)
        .map(|tier| std::array::from_fn(|m| allowance(tier, m as u8)))
        .collect()
}
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    Skirmish,
    Standard,
    Extended,
    Custom,
    Annihilation,
}
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(default)]
pub struct Duration {
    pub mode: Mode,
    pub custom: u32,
    pub scale: bool,
    pub sudden: bool,
}
impl Default for Duration {
    fn default() -> Self {
        Self {
            mode: Mode::Standard,
            custom: 10,
            scale: true,
            sudden: true,
        }
    }
}
impl Duration {
    pub fn valid(self) -> bool {
        (1..=99).contains(&self.custom)
    }
    // Zero denotes an elimination-only match. No objective score or overtime.
    pub fn limit(self, tier: u8, mission: u8) -> u32 {
        let base = match self.mode {
            Mode::Skirmish => 5,
            Mode::Standard => 10,
            Mode::Extended => 20,
            Mode::Custom => return self.custom,
            Mode::Annihilation => return 0,
        };
        base + if self.scale {
            allowance(tier, mission)
        } else {
            0
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn preset_lengths_and_travel() {
        let mut d = Duration::default();
        assert_eq!(
            allowances(),
            vec![
                [0, 0, 0],
                [1, 1, 1],
                [2, 2, 3],
                [2, 2, 3],
                [3, 3, 5],
                [1, 1, 2],
                [1, 1, 1],
                [1, 1, 2]
            ]
        );
        for (mode, base) in [
            (Mode::Skirmish, 5),
            (Mode::Standard, 10),
            (Mode::Extended, 20),
        ] {
            d.mode = mode;
            d.scale = true;
            assert_eq!(d.limit(0, 1), base);
            assert_eq!(d.limit(4, 0), base + 3);
            assert_eq!(d.limit(4, 2), base + 5);
            d.scale = false;
            assert_eq!(d.limit(4, 2), base);
        }
        d.mode = Mode::Custom;
        d.scale = true;
        d.custom = 99;
        assert_eq!(d.limit(4, 2), 99);
        for custom in [0, 100] {
            d.custom = custom;
            assert!(!d.valid())
        }
        d.mode = Mode::Annihilation;
        assert_eq!(d.limit(4, 2), 0);
    }
}
