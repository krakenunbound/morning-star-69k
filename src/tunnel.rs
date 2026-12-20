//! One temporary URL for the guest listener only. Never forward the host socket.
use std::{
    io::{BufRead, BufReader, Read},
    path::PathBuf,
    process::{Child, Command, Stdio},
    sync::mpsc::{self, Sender},
    time::{Duration, Instant},
};

pub struct Tunnel {
    child: Child,
    #[cfg(windows)]
    _job: std::os::windows::io::OwnedHandle,
    pub url: String,
}

#[cfg(windows)]
fn bind_lifetime(child: &Child) -> std::io::Result<std::os::windows::io::OwnedHandle> {
    use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
    use windows_sys::Win32::System::JobObjects::*;
    // The last handle is owned by this process. Windows also closes it on a crash
    // or a forced exit, preventing orphaned tunnels when Tauri exits directly.
    unsafe {
        let raw = CreateJobObjectW(std::ptr::null(), std::ptr::null());
        if raw.is_null() {
            return Err(std::io::Error::last_os_error());
        }
        let job = OwnedHandle::from_raw_handle(raw);
        let mut info = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
        info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        if SetInformationJobObject(
            raw,
            JobObjectExtendedLimitInformation,
            (&info as *const JOBOBJECT_EXTENDED_LIMIT_INFORMATION).cast(),
            std::mem::size_of_val(&info) as u32,
        ) == 0
            || AssignProcessToJobObject(raw, child.as_raw_handle()) == 0
        {
            return Err(std::io::Error::last_os_error());
        }
        Ok(job)
    }
}

fn address(line: &str) -> Option<String> {
    let (_, tail) = line.split_once("https://")?;
    let name = tail.split_whitespace().next()?.trim_end_matches('|');
    let label = name.strip_suffix(".trycloudflare.com")?;
    if label.is_empty()
        || !label
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
    {
        return None;
    }
    Some(format!("https://{name}"))
}
fn watch(stream: impl Read + Send + 'static, tx: Sender<String>) {
    std::thread::spawn(move || {
        for line in BufReader::new(stream).lines().map_while(Result::ok) {
            if let Some(url) = address(&line) {
                let _ = tx.send(url);
            }
            if line.contains("Registered tunnel connection") {
                let _ = tx.send(String::new());
            }
        }
    });
}
impl Tunnel {
    pub fn open(port: u16) -> Result<Self, &'static str> {
        let base = std::env::var_os("LOCALAPPDATA").ok_or("Internet helper folder unavailable.")?;
        let dir = PathBuf::from(base).join("Morning Star 69K Tools");
        let mut cmd = Command::new(dir.join("cloudflared.exe"));
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000);
        }
        let mut child = cmd
            .current_dir(dir)
            .args([
                "tunnel",
                "--no-autoupdate",
                "--protocol",
                "http2",
                "--url",
                &format!("http://127.0.0.1:{port}"),
            ])
            .stdin(Stdio::null())
            .stderr(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .map_err(|_| "Cloudflared is missing. See Internet play in the game guide.")?;
        #[cfg(windows)]
        let job = bind_lifetime(&child).map_err(|_| {
            let _ = child.kill();
            let _ = child.wait();
            "Cannot supervise the internet helper. Hosting cancelled."
        })?;
        let (tx, rx) = mpsc::channel();
        watch(child.stderr.take().unwrap(), tx.clone());
        watch(child.stdout.take().unwrap(), tx);
        let mut tunnel = Self {
            child,
            #[cfg(windows)]
            _job: job,
            url: String::new(),
        };
        let deadline = Instant::now() + Duration::from_secs(26);
        let mut registered = false;
        while let Ok(message) = rx.recv_timeout(deadline.saturating_duration_since(Instant::now()))
        {
            if message.is_empty() {
                registered = true
            } else {
                tunnel.url = message
            }
            if registered && !tunnel.url.is_empty() {
                return Ok(tunnel);
            }
        }
        Err("Could not connect to Cloudflare. Check your connection and try again or use LAN.")
    }
    pub fn stopped(&mut self) -> bool {
        matches!(self.child.try_wait(), Ok(Some(_)))
    }
}
impl Drop for Tunnel {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
#[cfg(test)]
mod tests {
    #[test]
    fn only_quick_urls() {
        assert_eq!(
            super::address("INF | https://a-blue-hill.trycloudflare.com   |").as_deref(),
            Some("https://a-blue-hill.trycloudflare.com")
        );
        assert!(super::address("https://invalid.trycloudflare.com.example.org").is_none());
        assert!(super::address("https://foo/a.trycloudflare.com").is_none());
    }
}
