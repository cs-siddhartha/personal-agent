use std::{io::Cursor, path::Path};

use hound::{SampleFormat, WavSpec, WavWriter};
use sherpa_onnx::{
    GenerationConfig, OfflineTts, OfflineTtsConfig, OfflineTtsKokoroModelConfig,
    OfflineTtsModelConfig,
};

const ENGLISH_SPEAKER_ID: i32 = 3; // af_heart in the Kokoro 1.0 model pack.

/// Holds a loaded Kokoro model so it can synthesize multiple replies.
pub struct Synthesizer(OfflineTts);

impl Synthesizer {
    /// Loads the Kokoro 1.0 pack with the CPU runtime and the English lexicon.
    pub fn load(model_dir: &Path) -> Result<Self, String> {
        validate_model_pack(model_dir)?;
        let asset = |name: &str| Some(model_dir.join(name).to_string_lossy().into_owned());
        let config = OfflineTtsConfig {
            model: OfflineTtsModelConfig {
                kokoro: OfflineTtsKokoroModelConfig {
                    model: asset("model.onnx"),
                    voices: asset("voices.bin"),
                    tokens: asset("tokens.txt"),
                    lexicon: asset("lexicon-us-en.txt"),
                    data_dir: asset("espeak-ng-data"),
                    ..Default::default()
                },
                num_threads: 2,
                ..Default::default()
            },
            ..Default::default()
        };
        OfflineTts::create(&config)
            .map(Self)
            .ok_or_else(|| "Could not load the Kokoro model.".into())
    }

    /// Generates speech with the English voice and encodes it for local playback.
    pub fn synthesize_wav(&self, text: &str) -> Result<Vec<u8>, String> {
        let config = GenerationConfig {
            sid: ENGLISH_SPEAKER_ID,
            ..Default::default()
        };
        let audio = self
            .0
            .generate_with_config(text, &config, None::<fn(&[f32], f32) -> bool>)
            .ok_or("Kokoro could not generate speech.")?;
        let samples = audio.samples();
        if samples.is_empty() || samples.iter().any(|sample| !sample.is_finite()) {
            return Err("Kokoro returned invalid audio.".into());
        }
        encode_wav(samples, audio.sample_rate() as u32)
            .map_err(|error| format!("Could not encode speech audio: {error}"))
    }
}

/// Checks the local model pack before passing its paths to the native engine.
fn validate_model_pack(model_dir: &Path) -> Result<(), String> {
    for name in [
        "model.onnx",
        "voices.bin",
        "tokens.txt",
        "lexicon-us-en.txt",
    ] {
        let path = model_dir.join(name);
        if !path.is_file() {
            return Err(format!("Missing Kokoro model file: {}", path.display()));
        }
    }
    let data = model_dir.join("espeak-ng-data");
    if !data.is_dir() {
        return Err(format!(
            "Missing phonemizer data directory: {}",
            data.display()
        ));
    }
    Ok(())
}

/// Encodes mono PCM in memory so spoken replies can play without a temporary file.
fn encode_wav(samples: &[f32], sample_rate: u32) -> Result<Vec<u8>, hound::Error> {
    let mut bytes = Cursor::new(Vec::new());
    let spec = WavSpec {
        channels: 1,
        sample_rate,
        bits_per_sample: 16,
        sample_format: SampleFormat::Int,
    };
    let mut writer = WavWriter::new(&mut bytes, spec)?;
    for &sample in samples {
        writer.write_sample((sample.clamp(-1.0, 1.0) * f32::from(i16::MAX)).round() as i16)?;
    }
    writer.finalize()?;
    Ok(bytes.into_inner())
}
