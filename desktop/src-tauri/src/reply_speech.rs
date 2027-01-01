use std::{path::PathBuf, sync::Mutex};

use synthesize::Synthesizer;
use tauri::{AppHandle, Manager, ipc::Response};

/// Serializes synthesis and keeps the loaded voice model available for later replies.
#[derive(Default)]
pub struct ReplySpeech(Mutex<Option<Synthesizer>>);

impl ReplySpeech {
    /// Loads the model on demand and returns a WAV using the cached engine.
    fn synthesize(&self, app: &AppHandle, text: &str) -> Result<Vec<u8>, String> {
        let mut cached = self
            .0
            .lock()
            .map_err(|_| "Could not access the Kokoro model.")?;
        let model = match &mut *cached {
            Some(model) => model,
            empty @ None => empty.insert(Synthesizer::load(&model_directory(app)?)?),
        };
        model.synthesize_wav(text)
    }
}

fn model_directory(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map(|dir| dir.join("models/kokoro-multi-lang-v1_0"))
        .map_err(|error| format!("Could not locate the Kokoro model directory: {error}"))
}

/// Generates audio off the UI thread and passes the WAV directly to the WebView.
#[tauri::command]
pub async fn synthesize_reply(app: AppHandle, text: String) -> Result<Response, String> {
    if text.trim().is_empty() {
        return Err("There is no reply to read aloud.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        app.state::<ReplySpeech>()
            .synthesize(&app, text.trim())
            .map(Response::new)
    })
    .await
    .map_err(|error| format!("Speech synthesis failed: {error}"))?
}
