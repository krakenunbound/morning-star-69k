use crate::game::{packs::Catalog, roster, Game, Scenario};
use serde_json::{json, Value};
use std::{
    net::{Ipv4Addr, UdpSocket},
    sync::mpsc,
    time::{Duration, Instant},
};
use tiny_http::Server;

const WINDOW: Duration = Duration::from_secs(60);
pub fn default_ip() -> Option<Ipv4Addr> {
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("192.0.2.1:80").ok()?;
    private_ip(&socket.local_addr().ok()?.ip().to_string())
}
fn private_ip(input: &str) -> Option<Ipv4Addr> {
    let ip = input.parse::<Ipv4Addr>().ok()?;
    let [a, b, _, _] = ip.octets();
    (ip.is_private() || (a == 100 && (64..128).contains(&b))).then_some(ip)
}

#[derive(Default)]
struct Check {
    ready: [bool; 2],
    deadline: Option<Instant>,
}
impl Check {
    fn remaining(&self, now: Instant) -> Option<u64> {
        self.deadline.map(|end| {
            end.saturating_duration_since(now)
                .as_millis()
                .div_ceil(1000) as u64
        })
    }
    fn expired(&self, now: Instant) -> bool {
        self.remaining(now) == Some(0)
    }
    fn set(&mut self, side: usize, ready: bool, now: Instant) -> Result<bool, &'static str> {
        if self.expired(now) {
            return Err("The ready check has expired");
        }
        self.ready[side] = ready;
        Ok(self.ready == [true, true] && self.deadline.is_some())
    }
    fn result(&self, now: Instant) -> Option<i8> {
        if !self.expired(now) {
            return None;
        }
        Some(match self.ready {
            [true, false] => 0,
            [false, true] => 1,
            _ => -1,
        })
    }
}

pub enum TunnelState {
    None,
    Connecting(mpsc::Receiver<Result<crate::tunnel::Tunnel, &'static str>>),
    Ready(crate::tunnel::Tunnel),
    Failed(&'static str),
}
pub struct Room {
    pub server: Server,
    pub token: String,
    origin: String,
    publish_at: Option<Instant>,
    pub tunnel: TunnelState,
    player: Option<String>,
    rematch_pending: bool,
    check: Check,
}
pub fn valid_player_id(player: &str) -> bool {
    player.len() == 32 && player.bytes().all(|b| b.is_ascii_hexdigit())
}
impl Room {
    fn new(address: &str, internet: bool) -> Result<Self, &'static str> {
        let (server, origin, publish_at, tunnel) = if internet {
            let server = Server::http("127.0.0.1:0").map_err(|_| "Guest port unavailable")?;
            let port = server
                .server_addr()
                .to_ip()
                .ok_or("No guest address")?
                .port();
            let (tx, rx) = mpsc::channel();
            std::thread::spawn(move || {
                let _ = tx.send(crate::tunnel::Tunnel::open(port));
            });
            (server, String::new(), None, TunnelState::Connecting(rx))
        } else {
            let ip =
                private_ip(address).ok_or("Enter this PC’s private LAN or VPN IPv4 address.")?;
            let server = Server::http((ip, 47821)).map_err(|_| {
                "Cannot host on that address. Check your network or VPN and try again."
            })?;
            (
                server,
                format!("http://{ip}:47821"),
                Some(Instant::now()),
                TunnelState::None,
            )
        };
        Ok(Self {
            origin,
            publish_at,
            tunnel,
            server,
            token: format!("{:032x}", rand::random::<u128>()),
            player: None,
            rematch_pending: false,
            check: Check::default(),
        })
    }
    pub fn is_internet(&self) -> bool {
        !matches!(self.tunnel, TunnelState::None)
    }
    fn poll_tunnel(&mut self, now: Instant) {
        if let TunnelState::Connecting(rx) = &self.tunnel {
            match rx.try_recv() {
                Ok(Ok(tunnel)) => {
                    self.origin = tunnel.url.clone();
                    // An immediate first lookup can cache a negative DNS response for a new hostname.
                    self.publish_at = Some(now + Duration::from_secs(8));
                    self.tunnel = TunnelState::Ready(tunnel);
                }
                Ok(Err(err)) => {
                    self.publish_at = None;
                    self.tunnel = TunnelState::Failed(err);
                }
                Err(mpsc::TryRecvError::Disconnected) => {
                    self.publish_at = None;
                    self.tunnel = TunnelState::Failed(
                        "Could not connect to Cloudflare. Check your connection and try again or use LAN.",
                    );
                }
                Err(mpsc::TryRecvError::Empty) => {}
            }
        }
    }
    fn link(&self) -> String {
        format!("{}/#{}", self.origin, self.token)
    }
    pub fn accepts(&self, player: &str) -> bool {
        valid_player_id(player) && self.player.as_deref().is_none_or(|id| id == player)
    }
}
pub struct Table {
    pub room: Option<Room>,
    pub packs: Catalog,
    game: Option<Game>,
    scenario: Scenario,
    prefer_host: bool,
    generation: u64,
}
impl Table {
    pub fn new(tier: u8, prefer_host: bool, quick: bool) -> Self {
        let mut table = Self {
            room: None,
            packs: Catalog::load(),
            game: None,
            scenario: Scenario::initial(tier),
            prefer_host,
            generation: 0,
        };
        if quick && !prefer_host {
            table.start()
        }
        table
    }
    fn start(&mut self) {
        let mut g = self.packs.deploy(&self.scenario);
        g.rev = self.generation;
        self.game = Some(g);
    }
    pub fn apply(
        &mut self,
        input: &str,
        host: bool,
        player: &str,
        now: Instant,
    ) -> Result<(), &'static str> {
        let data: Value = serde_json::from_str(input).map_err(|_| "Malformed order")?;
        let action = data["action"].as_str().ok_or("Missing action")?;
        if host && action == "closeRoom" && self.room.is_some() {
            self.room = None;
            self.game = None;
            self.generation += 1;
            self.prefer_host = false;
            return Ok(());
        }
        if host && (action == "host" || action == "local" || action == "rematch") {
            let rematch = action == "rematch";
            if rematch != self.room.is_some()
                || (self.game.is_some() && !rematch && action != "host")
            {
                return Err("Table changed. Reload to continue.");
            }
            let mut scenario: Scenario = serde_json::from_value(data["scenario"].clone())
                .map_err(|_| "Incomplete scenario")?;
            if action == "host" {
                scenario.factions[1].clear();
                scenario.squads[1] = Default::default();
            } else if rematch {
                scenario.factions[1].clone_from(&self.scenario.factions[1]);
                scenario.squads[1] = self.scenario.squads[1];
            }
            if !scenario.valid() || scenario.factions.iter().any(|id| !self.packs.available(id)) {
                return Err("Invalid scenario or faction");
            }
            if rematch {
                if self.game.is_none() || data["rev"].as_u64() != self.game.as_ref().map(|g| g.rev)
                {
                    return Err("Table changed. Try again.");
                }
                let room = self.room.as_mut().unwrap();
                room.rematch_pending = room.player.is_some();
                room.check = Check::default();
            } else if action == "host" {
                self.room = Some(Room::new(
                    data["ip"].as_str().unwrap_or(""),
                    data["internet"] == true,
                )?);
            }
            self.generation = self.game.as_ref().map_or(self.generation, |g| g.rev) + 1;
            self.scenario = scenario;
            self.game = None;
            if action == "local" {
                self.start()
            }
            return Ok(());
        }
        if let Some(game) = &mut self.game {
            if action == "reset" && self.room.is_some() {
                return Err("A new match requires both players to ready up.");
            }
            return self.packs.apply(
                game,
                serde_json::from_value(data).map_err(|_| "Malformed order")?,
                host,
                self.room.is_some(),
            );
        }
        let room = self.room.as_mut().ok_or("Set up the battle first")?;
        if data["generation"].as_u64() != Some(self.generation) {
            return Err("Lobby changed. Try again.");
        }
        if room.check.expired(now) {
            return Err("The ready check has expired");
        }
        let side = usize::from(!host);
        if !host && (room.player.is_none() || room.rematch_pending) {
            if action != "join" || !room.accepts(player) {
                return Err(if room.rematch_pending {
                    "Accept the rematch first"
                } else {
                    "Join the lobby first"
                });
            }
            room.player = Some(player.to_owned());
            room.rematch_pending = false;
            room.check.deadline = Some(now + WINDOW);
            return Ok(());
        }
        match action {
            "ready" => {
                if data["ready"] == true {
                    if room.check.ready[side] {
                        return Err("Unlock your squad before making changes.");
                    }
                    let id = data["id"].as_str().ok_or("Choose a faction")?;
                    let squad: roster::Squad = serde_json::from_value(data["squad"].clone())
                        .map_err(|_| "Choose five units.")?;
                    if !self.packs.available(id) || !roster::valid(&squad, id) {
                        return Err("Choose a legal squad within 100 points.");
                    }
                    self.scenario.factions[side] = id.to_owned();
                    self.scenario.squads[side] = squad;
                }
                if room.check.set(
                    side,
                    data["ready"].as_bool().ok_or("Choose a ready state")?,
                    now,
                )? {
                    self.start()
                }
            }
            _ => return Err("Action unavailable in this lobby"),
        }
        Ok(())
    }
    pub fn snapshot(&mut self, host: bool, now: Instant) -> Value {
        if let Some(room) = &mut self.room {
            room.poll_tunnel(now);
        }
        let mut state = json!({"host":host, "shared":self.room.is_some(),"formats":crate::game::FORMATS,"generation":self.generation,
            "invite":self.room.as_ref().filter(|room| host && room.publish_at.is_some_and(|at| now >= at) && !room.origin.is_empty()).map(Room::link)});
        if let Some(room) = &mut self.room {
            if host {
                if let Some(at) = room.publish_at {
                    if now < at {
                        state["publishing"] = json!((at - now).as_millis().div_ceil(1000) as u64);
                    }
                }
            }
            match &mut room.tunnel {
                TunnelState::None => {}
                TunnelState::Connecting(_) => {
                    state["internet"] = json!(true);
                    state["connecting"] = json!(true);
                    state["invite"] = Value::Null;
                }
                TunnelState::Ready(tunnel) => {
                    state["internet"] = json!(true);
                    if tunnel.stopped() {
                        state["offline"] = json!(true);
                        state["invite"] = Value::Null;
                    }
                }
                TunnelState::Failed(err) => {
                    state["internet"] = json!(true);
                    state["offline"] = json!(true);
                    state["tunnelError"] = json!(err);
                    state["invite"] = Value::Null;
                }
            }
        }
        if host && self.room.is_none() {
            state["ip"] = json!(default_ip());
        }
        state["allowances"] = json!(crate::game::duration::allowances());
        state["choices"] = json!(roster::CHOICES);
        state["limit"] = json!(roster::LIMIT);
        if let Some(game) = &self.game {
            state["phase"] = json!("battle");
            state["game"] = self.packs.snapshot(game);
            state["sight"] = json!(game.sight());
            state["destinations"] = json!(game.destinations());
        } else {
            state["scenario"] = json!(self.scenario);
            state["scenario"]["packs"] = self.packs.options();
            if let Some(room) = &self.room {
                state["phase"] = json!("lobby");
                state["joined"] = json!(room.player.is_some());
                state["rematchPending"] = json!(room.rematch_pending);
                state["ready"] = json!(room.check.ready);
                state["seconds"] = json!(room.check.remaining(now));
                state["result"] = json!(room.check.result(now));
            } else {
                state["phase"] = json!("setup");

                state["preferHost"] = json!(self.prefer_host);
            }
        }
        state
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn clock_and_forfeits() {
        let now = Instant::now();
        let mut c = Check::default();
        assert!(!c.set(0, true, now).unwrap());
        assert_eq!(c.remaining(now + WINDOW), None);
        for (flags, winner) in [([true, false], 0), ([false, true], 1), ([false, false], -1)] {
            let mut c = Check {
                deadline: Some(now + WINDOW),
                ready: flags,
            };
            assert_eq!(c.remaining(now), Some(60));
            assert_eq!(c.remaining(now + Duration::from_millis(59999)), Some(1));
            assert_eq!(c.result(now + WINDOW), Some(winner));
            assert!(c.set(1, true, now + WINDOW).is_err());
            assert_eq!(c.result(now + WINDOW + WINDOW), Some(winner));
        }
        c.deadline = Some(now + WINDOW);
        assert!(!c.set(0, false, now).unwrap());
        assert!(!c.set(1, true, now).unwrap());
        assert!(c.set(0, true, now).unwrap());
    }
    #[test]
    fn only_private_interfaces() {
        for ip in [
            "0.0.0.0",
            "127.0.0.1",
            "224.0.0.1",
            "203.0.113.1",
            "100.128.0.1",
        ] {
            assert!(private_ip(ip).is_none())
        }
        for ip in ["10.0.0.1", "172.16.4.5", "192.168.1.2", "100.64.0.3"] {
            assert!(private_ip(ip).is_some())
        }
    }
    #[test]
    fn rematch_waits_for_guest_acceptance_before_timer() {
        let now = Instant::now();
        let ip = default_ip().unwrap_or(Ipv4Addr::new(127, 0, 0, 1));
        if private_ip(&ip.to_string()).is_none() {
            return;
        }
        let mut table = Table::new(0, true, false);
        let scenario = json!({
            "duration": { "mode": "standard", "custom": 10, "scale": true, "sudden": true },
            "tier": 0, "scene": 0, "layout": 0, "mission": 0, "collection": 0,
            "weather": { "kind": "clear", "level": 2, "auto": true },
            "factions": ["", ""],
            "squads": [[0,0,0,0,0],[0,0,0,0,0]]
        });
        let host_req = json!({
            "action": "host",
            "internet": false,
            "ip": ip.to_string(),
            "scenario": scenario
        });
        if table.apply(&host_req.to_string(), true, "", now).is_err() {
            return;
        }
        let guest_id = "0123456789abcdef0123456789abcdef";
        table
            .apply(
                &json!({"action":"join","generation":table.generation}).to_string(),
                false,
                guest_id,
                now,
            )
            .unwrap();
        let ready_host = json!({"action":"ready","generation":table.generation,"ready":true,"id":"","squad":[0,0,0,0,0]});
        let ready_guest = json!({"action":"ready","generation":table.generation,"ready":true,"id":"","squad":[0,0,0,0,0]});
        table.apply(&ready_host.to_string(), true, "", now).unwrap();
        table
            .apply(&ready_guest.to_string(), false, guest_id, now)
            .unwrap();
        let rev = table.game.as_ref().unwrap().rev;
        let rematch = json!({"action":"rematch","rev":rev,"scenario":scenario});
        table.apply(&rematch.to_string(), true, "", now).unwrap();
        let snap = table.snapshot(true, now + Duration::from_secs(120));
        assert_eq!(snap["rematchPending"], json!(true));
        assert!(snap["seconds"].is_null());
        assert!(snap["result"].is_null());
        // Guest cannot skip acceptance to mark ready directly.
        let bad_ready = json!({"action":"ready","generation":table.generation,"ready":true,"id":"","squad":[0,0,0,0,0]});
        assert!(table
            .apply(&bad_ready.to_string(), false, guest_id, now)
            .is_err());
        // Accepting starts the 60s ready check.
        table
            .apply(
                &json!({"action":"join","generation":table.generation}).to_string(),
                false,
                guest_id,
                now,
            )
            .unwrap();
        let snap = table.snapshot(false, now);
        assert_eq!(snap["rematchPending"], json!(false));
        assert_eq!(snap["seconds"], json!(60));
    }
}
