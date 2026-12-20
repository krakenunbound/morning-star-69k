mod game;
mod lobby;
mod tunnel;
use std::io::Read;
use std::time::{Duration, Instant};
use tiny_http::{Header, Method, Response, Server};
#[derive(rust_embed::RustEmbed)]
#[folder = "dist/"]
struct Assets;
#[derive(rust_embed::RustEmbed)]
#[folder = "music/"]
struct Music;
fn route_path(url: &str) -> &str {
    url.split(['?', '#'])
        .next()
        .unwrap_or("/")
        .trim_start_matches('/')
}
fn main() {
    let lan = std::env::args().any(|a| a == "--lan");
    let server = Server::http("127.0.0.1:47821")
        .expect("Port 47821 unavailable. Close the other table first.");
    let key = format!("{:032x}", rand::random::<u128>());
    let local = format!("http://127.0.0.1:47821/#{key}");
    println!("Host  {local}");
    let run = move || {
        let mut table = lobby::Table::new(
            if std::env::args().any(|a| a == "--large") {
                2
            } else if std::env::args().any(|a| a == "--medium") {
                1
            } else {
                0
            },
            lan,
            std::env::args().any(|a| a == "--quick"),
        );
        let mut tracks: Vec<_> = Music::iter().filter(|n| n.ends_with(".mp3")).collect();
        tracks.sort();
        loop {
            // Only a hosted session opens a second, private-interface listener.
            let (mut req, local_request) = if let Some(room) = &table.room {
                if let Ok(Some(req)) = server.try_recv() {
                    (req, true)
                } else if let Ok(Some(req)) = room.server.recv_timeout(Duration::from_millis(12)) {
                    (req, false)
                } else {
                    continue;
                }
            } else if let Ok(req) = server.recv() {
                (req, true)
            } else {
                break;
            };
            let path = route_path(req.url());

            let auth = req
                .headers()
                .iter()
                .find(|h| h.field.equiv("X-Table"))
                .map(|h| h.value.as_str())
                .unwrap_or("");
            let player = req
                .headers()
                .iter()
                .find(|h| h.field.equiv("X-Player"))
                .map(|h| h.value.as_str())
                .unwrap_or("")
                .to_owned();
            let host = local_request && auth == key;
            let guest =
                !local_request && table.room.as_ref().is_some_and(|room| auth == room.token);
            let valid = host || guest;
            // A public hostname without the fragment must never expose match data
            // or bundled assets. Admit the browser before it loads the normal client.
            if !local_request {
                let room = table.room.as_ref().unwrap();
                if room.is_internet() {
                    let cookie = format!("__Host-match={}", room.token);
                    if path == "admit" && guest && req.method() == &Method::Post {
                        let _ = req.respond(
                            Response::empty(204)
                                .with_header(
                                    Header::from_bytes(
                                        "Set-Cookie",
                                        format!(
                                            "{cookie}; Path=/; HttpOnly; Secure; SameSite=Strict"
                                        ),
                                    )
                                    .unwrap(),
                                )
                                .with_header(
                                    Header::from_bytes("Cache-Control", "no-store").unwrap(),
                                ),
                        );
                        continue;
                    }
                    let admitted = req.headers().iter().any(|h| {
                        h.field.equiv("Cookie")
                            && h.value.as_str().split(';').any(|c| c.trim() == cookie)
                    });
                    if admitted && path == "admit" {
                        let _ =
                            req.respond(Response::empty(204).with_header(
                                Header::from_bytes("Cache-Control", "no-store").unwrap(),
                            ));
                        continue;
                    }
                    if !admitted {
                        if path.is_empty() && req.method() == &Method::Get {
                            let _ = req.respond(
                                Response::from_string(include_str!("admit.html"))
                                    .with_header(
                                        Header::from_bytes(
                                            "Content-Type",
                                            "text/html; charset=utf-8",
                                        )
                                        .unwrap(),
                                    )
                                    .with_header(
                                        Header::from_bytes("Cache-Control", "no-store").unwrap(),
                                    ),
                            );
                        } else {
                            let _ = req.respond(Response::empty(403));
                        }
                        continue;
                    }
                }
            }
            let (status, mime, bytes) = if let Some(asset) = path.strip_prefix("pack-media/") {
                if !valid {
                    (403, "text/plain", vec![])
                } else if let Some((mime, bytes)) = table.packs.media(asset) {
                    (200, *mime, bytes.clone())
                } else {
                    (404, "text/plain", vec![])
                }
            } else if let Some(index) = path.strip_prefix("music/") {
                if !valid {
                    (403, "text/plain", vec![])
                } else if let Some(file) = index
                    .parse::<usize>()
                    .ok()
                    .and_then(|i| tracks.get(i))
                    .and_then(|name| Music::get(name))
                {
                    (200, "audio/mpeg", file.data.into_owned())
                } else {
                    (404, "text/plain", vec![])
                }
            } else if path == "table" {
                const MAX_BODY: u64 = 8192;
                let (mut status_override, result) = if !valid {
                    (Some(403), Err("Open the complete invitation link"))
                } else if guest && !lobby::valid_player_id(&player) {
                    (
                        Some(400),
                        Err("Missing or invalid player session. Reload the invitation link."),
                    )
                } else if guest && !table.room.as_ref().unwrap().accepts(&player) {
                    (
                        Some(409),
                        Err("The opponent seat is already taken. Reopen the link in the browser that joined."),
                    )
                } else if req.method() == &Method::Post {
                    let mut input = String::new();
                    match req.as_reader().take(MAX_BODY + 1).read_to_string(&mut input) {
                        Err(_) => (Some(400), Err("Could not read order payload")),
                        Ok(_) if input.len() as u64 > MAX_BODY => {
                            (Some(413), Err("Order payload too large"))
                        }
                        Ok(_) => (None, table.apply(&input, host, &player, Instant::now())),
                    }
                } else {
                    (None, Ok(()))
                };
                match result {
                    Ok(()) => {
                        let mut snapshot = table.snapshot(host, Instant::now());
                        snapshot["tracks"] = serde_json::json!(&tracks);
                        (
                            200,
                            "application/json",
                            serde_json::to_vec(&snapshot).unwrap(),
                        )
                    }
                    Err(e) => (
                        status_override.take().unwrap_or(409),
                        "text/plain",
                        e.as_bytes().to_vec(),
                    ),
                }
            } else {
                let path = if path.is_empty() { "index.html" } else { path };
                match Assets::get(path) {
                    Some(f) => (
                        200,
                        match path.rsplit('.').next().unwrap_or("") {
                            "jpg" => "image/jpeg",
                            "png" => "image/png",
                            "ico" => "image/x-icon",
                            "js" => "text/javascript",
                            "css" => "text/css",
                            "html" => "text/html",
                            "woff2" => "font/woff2",
                            "mp3" => "audio/mpeg",
                            "glb" => "model/gltf-binary",
                            _ => "application/octet-stream",
                        },
                        f.data.into_owned(),
                    ),
                    None => (404, "text/plain", vec![]),
                }
            };
            let _ = req.respond(
                Response::from_data(bytes)
                    .with_status_code(status)
                    .with_header(Header::from_bytes("Content-Type", mime).unwrap())
                    .with_header(Header::from_bytes("Referrer-Policy", "no-referrer").unwrap())
                    .with_header(Header::from_bytes("X-Frame-Options", "DENY").unwrap())
                    .with_header(Header::from_bytes("Cache-Control", "no-store").unwrap()),
            );
        }
    };
    #[cfg(feature = "desktop")]
    if !std::env::args().any(|a| a == "--server") {
        std::thread::spawn(run);
        tauri::Builder::default()
            .setup(move |app| {
                tauri::WebviewWindowBuilder::new(
                    app,
                    "battle",
                    tauri::WebviewUrl::External(local.parse()?),
                )
                .title("Morning Star 69K")
                .inner_size(1480., 920.)
                .min_inner_size(960., 640.)
                .build()?;
                Ok(())
            })
            .run(tauri::generate_context!())
            .expect("WebView2 startup failed");
        return;
    }
    run()
}
#[cfg(test)]
mod tests {
    #[test]
    fn strips_query_and_fragment_from_routes() {
        assert_eq!(super::route_path("/"), "");
        assert_eq!(super::route_path("/?fbclid=123"), "");
        assert_eq!(super::route_path("/?a=1#tok"), "");
        assert_eq!(super::route_path("/table?ts=99"), "table");
        assert_eq!(super::route_path("/music/0?v=2"), "music/0");
    }
}
