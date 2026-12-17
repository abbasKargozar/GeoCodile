#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::io::{BufRead, BufReader};
use std::net::TcpStream;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;
use tauri::Manager;
use tauri::webview::{DownloadEvent, WebviewWindowBuilder};

struct Backend(Mutex<Child>);

#[cfg(target_os = "linux")]
fn choose_download_path(destination: &std::path::Path) -> Option<std::path::PathBuf> {
    use gtk::prelude::*;

    let dialog = gtk::FileChooserNative::new(
        Some("Save file"), None::<&gtk::Window>, gtk::FileChooserAction::Save,
        Some("Save"), Some("Cancel"),
    );
    if let Some(name) = destination.file_name().and_then(|value| value.to_str()) {
        dialog.set_current_name(name);
    }
    dialog.set_do_overwrite_confirmation(true);
    if destination.extension().and_then(|value| value.to_str()) == Some("clutch") {
        let filter = gtk::FileFilter::new();
        filter.set_name(Some("GeoCodile project (*.clutch)"));
        filter.add_pattern("*.clutch");
        dialog.add_filter(filter);
    }
    let selected = if dialog.run() == gtk::ResponseType::Accept { dialog.filename() } else { None };
    dialog.destroy();
    selected
}

#[cfg(not(target_os = "linux"))]
fn choose_download_path(destination: &std::path::Path) -> Option<std::path::PathBuf> {
    let name = destination.file_name().and_then(|value| value.to_str()).unwrap_or("download");
    let mut dialog = rfd::FileDialog::new().set_file_name(name);
    if destination.extension().and_then(|value| value.to_str()) == Some("clutch") {
        dialog = dialog.add_filter("GeoCodile project", &["clutch"]);
    }
    dialog.save_file()
}

#[cfg(target_os = "linux")]
fn create_desktop_shortcut(app: &tauri::AppHandle, executable: &std::path::Path) {
    use std::io::Write;
    use std::os::unix::fs::PermissionsExt;

    if executable != std::path::Path::new("/usr/bin/geocodile") {
        return;
    }
    let Ok(desktop) = app.path().desktop_dir() else { return };
    if !desktop.is_dir() {
        return;
    }
    let shortcut = desktop.join("GeoCodile Proterozoic.desktop");
    let Ok(mut file) = std::fs::OpenOptions::new().write(true).create_new(true).open(&shortcut) else { return };
    let content = "[Desktop Entry]\nType=Application\nName=GeoCodile Proterozoic\nComment=Geochemical data analysis\nExec=/usr/bin/geocodile\nIcon=geocodile\nTerminal=false\nCategories=Education;Science;\n";
    if file.write_all(content.as_bytes()).is_ok() {
        let _ = std::fs::set_permissions(&shortcut, std::fs::Permissions::from_mode(0o755));
        let _ = Command::new("gio").arg("set").arg(&shortcut).args(["metadata::trusted", "true"]).status();
    }
}

fn main() {
    let app = tauri::Builder::default()
        .setup(|app| {
            let app_data = app.path().app_data_dir()?;
            std::fs::create_dir_all(&app_data)?;
            let current_executable = std::env::current_exe()?;
            #[cfg(target_os = "linux")]
            create_desktop_shortcut(app.handle(), &current_executable);
            let executable = current_executable
                .parent().ok_or("Cannot locate application directory")?
                .join(if cfg!(windows) { "geocodile-backend.exe" } else { "geocodile-backend" });
            let mut command = Command::new(executable);
            command.env("GEOCODILE_NEST_DIR", app_data.join("nest"))
                .env("GEOCODILE_WATCH_STDIN", "1")
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .stderr(Stdio::null());
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                command.creation_flags(0x08000000);
            }
            let mut child = command.spawn()?;
            let stdout = child.stdout.take().ok_or("Cannot read backend startup output")?;
            app.manage(Backend(Mutex::new(child)));
            let window_config = app.config().app.windows.first().ok_or("Main window configuration is missing")?;
            let window = WebviewWindowBuilder::from_config(app, window_config)?
                .on_download(|_window, event| {
                    if let DownloadEvent::Requested { destination, .. } = event {
                        match choose_download_path(destination) {
                            Some(path) => *destination = path,
                            None => return false,
                        }
                    }
                    true
                })
                .build()?;
            std::thread::spawn(move || {
                let mut lines = BufReader::new(stdout).lines();
                let port = lines.by_ref().find_map(|line| {
                    line.ok()?.strip_prefix("GEOCODILE_PORT=")?.parse::<u16>().ok()
                });
                if let Some(port) = port {
                    for _ in 0..300 {
                        if TcpStream::connect(("127.0.0.1", port)).is_ok() {
                            if let Ok(url) = format!("http://127.0.0.1:{port}/").parse() {
                                let _ = window.navigate(url);
                            }
                            for _ in lines {}
                            return;
                        }
                        std::thread::sleep(Duration::from_millis(100));
                    }
                }
                let _ = window.eval("document.querySelector('p').textContent = 'GeoCodile could not start. Please restart the application.'");
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Failed to start GeoCodile");
    app.run(|handle, event| {
        if let tauri::RunEvent::Exit = event {
            if let Some(backend) = handle.try_state::<Backend>() {
                if let Ok(mut child) = backend.0.lock() {
                    drop(child.stdin.take());
                    let _ = child.kill();
                    let _ = child.wait();
                }
            }
        }
    });
}
