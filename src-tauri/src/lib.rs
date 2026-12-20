use std::sync::Arc;
use tauri::Manager;
use tauri_plugin_deep_link::DeepLinkExt;

mod agent_api;

fn focus_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
        focus_main_window(app);
    }));

    builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            agent_api::agent_api_ready,
            agent_api::agent_api_reply,
        ])
        .setup(|app| {
            #[cfg(any(windows, target_os = "linux"))]
            if let Err(err) = app.deep_link().register_all() {
                eprintln!("[jForge] failed to register jforge:// scheme: {err}");
            }

            let handle = app.handle().clone();
            app.deep_link().on_open_url(move |_event| {
                focus_main_window(&handle);
            });

            match agent_api::start(app.handle()) {
                Ok(state) => {
                    app.manage(state);
                }
                Err(err) => {
                    eprintln!("[jForge] failed to start agent API: {err}");
                }
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building jForge")
        .run(|app, event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = event {
                focus_main_window(app);
            }
            if let tauri::RunEvent::Exit = event {
                if let Some(state) = app.try_state::<Arc<agent_api::AgentApiState>>() {
                    agent_api::cleanup(&state);
                }
            }
        });
}
