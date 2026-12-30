use std::{fs, path::Path};

pub use tinyasr::SAMPLE_RATE;
use tinyasr::{DEFAULT_BEAM, Files, Models, Transcription};

/// Holds the loaded TinyASR models so multiple recordings can reuse them.
pub struct Recognizer(Models);

impl Recognizer {
    /// Loads the local model files and checks that the recognition pack supports English.
    pub fn load(model_path: &Path, vad_path: &Path) -> Result<Self, String> {
        let asr = fs::read(model_path)
            .map_err(|error| format!("Could not read {}: {error}", model_path.display()))?;
        let vad = fs::read(vad_path)
            .map_err(|error| format!("Could not read {}: {error}", vad_path.display()))?;
        let models = Models::load(Files {
            asr: &asr,
            vad: &vad,
        })
        .map_err(|error| format!("Could not load TinyASR models: {error}"))?;
        if !models.langs().contains(&"en") {
            return Err("The TinyASR model must support English (en).".into());
        }
        Ok(Self(models))
    }

    /// Decodes a complete 16 kHz mono recording and preserves the model's word spacing.
    pub fn transcribe(&self, audio: &[f32]) -> String {
        let transcription = Transcription::new(&self.0, audio, &["en"], DEFAULT_BEAM);
        let mut text = String::new();
        for word in transcription.flatten() {
            if !text.is_empty() && !word.join {
                text.push(' ');
            }
            text.push_str(&word.text);
        }
        text
    }
}
