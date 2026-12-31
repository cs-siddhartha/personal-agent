mod agent_bridge;
mod reply_speech;

use std::sync::Mutex;

use tauri::{
    AppHandle, Manager,
    ipc::{InvokeBody, Request},
};
use transcribe::{Recognizer, SAMPLE_RATE};

type DictationModel = Mutex<Option<Recognizer>>;
const MAX_AUDIO_BYTES: usize = 60 * SAMPLE_RATE as usize * size_of::<f32>();

/// Validates the IPC payload before copying audio into the background task.
fn microphone_payload(request: Request<'_>) -> Result<Vec<u8>, String> {
    let InvokeBody::Raw(audio) = request.body() else {
        return Err("Expected microphone PCM audio.".into());
    };
    if audio.is_empty() || audio.len() > MAX_AUDIO_BYTES || audio.len() % size_of::<f32>() != 0 {
        return Err("Invalid microphone recording. Record between 0 and 60 seconds.".into());
    }
    Ok(audio.clone())
}

/// Decodes microphone PCM and runs TinyASR with the model cached for subsequent requests.
fn transcribe_microphone_audio(app: &AppHandle, audio: &[u8]) -> Result<String, String> {
    let audio: Vec<_> = audio
        .chunks_exact(4)
        .map(|bytes| f32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]))
        .collect();
    if audio.iter().any(|sample| !(-1.0..=1.0).contains(sample)) {
        return Err("The microphone recording contains invalid samples.".into());
    }

    let state = app.state::<DictationModel>();
    let mut cached = state
        .lock()
        .map_err(|_| "Could not access the dictation model.")?;
    let recognizer = match &mut *cached {
        Some(recognizer) => recognizer,
        empty @ None => {
            let model_dir = app
                .path()
                .app_data_dir()
                .map_err(|error| error.to_string())?
                .join("models");
            empty.insert(Recognizer::load(
                &model_dir.join("en-ru-uk.tzf"),
                &model_dir.join("silero_vad.onnx"),
            )?)
        }
    };
    Ok(recognizer.transcribe(&audio))
}

/// Runs the transcription off the UI thread so capture controls stay responsive.
#[tauri::command]
async fn transcribe_dictation(app: AppHandle, request: Request<'_>) -> Result<String, String> {
    let audio = microphone_payload(request)?;
    tauri::async_runtime::spawn_blocking(move || transcribe_microphone_audio(&app, &audio))
        .await
        .map_err(|error| format!("Dictation failed: {error}"))?
}

/// Starts the desktop shell that will host the agent interface.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(agent_bridge::AgentBridge::default())
        .manage(DictationModel::default())
        .manage(reply_speech::ReplySpeech::default())
        .invoke_handler(tauri::generate_handler![
            agent_bridge::send_agent_message,
            reply_speech::synthesize_reply,
            transcribe_dictation
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
